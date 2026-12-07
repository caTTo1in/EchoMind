from __future__ import annotations

import json
import re
from typing import AsyncGenerator, Dict, List, Optional, Tuple

import httpx
from openai import AsyncOpenAI

from app.config import AppSettings

# Module-level AsyncOpenAI connection pool keyed by (base_url, api_key)
# Reusing keep-alive HTTP/TLS connections saves ~150-300ms handshake latency per request.
_CLIENT_POOL: Dict[Tuple[str, str], AsyncOpenAI] = {}


def _get_pooled_client(base_url: str, api_key: str) -> AsyncOpenAI:
    key = (base_url.strip().rstrip("/"), api_key.strip())
    client = _CLIENT_POOL.get(key)
    if client is None:
        # Cap pool size cleanly if user switches keys repeatedly
        if len(_CLIENT_POOL) >= 6:
            _CLIENT_POOL.clear()
        http_client = httpx.AsyncClient(
            timeout=httpx.Timeout(60.0, connect=10.0),
            limits=httpx.Limits(max_connections=20, max_keepalive_connections=10, keepalive_expiry=60.0),
        )
        client = AsyncOpenAI(
            api_key=key[1],
            base_url=key[0],
            http_client=http_client,
        )
        _CLIENT_POOL[key] = client
    return client


async def close_llm_clients() -> None:
    for client in list(_CLIENT_POOL.values()):
        try:
            await client.close()
        except Exception:
            pass
    _CLIENT_POOL.clear()


class LLMClient:
    """Async OpenAI-compatible LLM wrapper with persistent HTTP/TLS connection pooling."""

    def __init__(self, settings: AppSettings) -> None:
        self.settings = settings
        self._client: Optional[AsyncOpenAI] = None
        if settings.llm_api_key:
            self._client = _get_pooled_client(settings.llm_base_url, settings.llm_api_key)

    @property
    def is_configured(self) -> bool:
        return self._client is not None

    async def chat_json(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.2,
        max_tokens: int = 600,
    ) -> Dict:
        if not self._client:
            raise RuntimeError("尚未配置 LLM API Key（DeepSeek / OpenAI 兼容），请先在右上角「设置」中填写。")

        target_model = model or self.settings.llm_fast_model
        kwargs = {
            "model": target_model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        # DeepSeek chat & OpenAI models support json_object; reasoner models may reject response_format
        if "reasoner" not in target_model.lower() and "r1" not in target_model.lower():
            kwargs["response_format"] = {"type": "json_object"}

        resp = await self._client.chat.completions.create(**kwargs)
        content = (resp.choices[0].message.content or "").strip()
        return _extract_json(content)

    async def stream_chat(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.4,
        max_tokens: int = 1200,
    ) -> AsyncGenerator[str, None]:
        if not self._client:
            raise RuntimeError("尚未配置 LLM API Key（DeepSeek / OpenAI 兼容），请先在右上角「设置」中填写。")

        target_model = model or self.settings.llm_fast_model
        stream = await self._client.chat.completions.create(
            model=target_model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
            stream=True,
        )
        async for chunk in stream:
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta
            if delta and getattr(delta, "content", None):
                yield delta.content

    async def complete_text(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.4,
        max_tokens: int = 3000,
    ) -> str:
        if not self._client:
            raise RuntimeError("尚未配置 LLM API Key（DeepSeek / OpenAI 兼容），请先在右上角「设置」中填写。")

        target_model = model or self.settings.llm_deep_model
        resp = await self._client.chat.completions.create(
            model=target_model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        return (resp.choices[0].message.content or "").strip()


def _extract_json(text: str) -> Dict:
    if not text:
        return {}
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, flags=re.DOTALL)
    if match:
        try:
            return json.loads(match.group(1))
        except json.JSONDecodeError:
            pass
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end > start:
        try:
            return json.loads(text[start : end + 1])
        except json.JSONDecodeError:
            pass
    return {}
