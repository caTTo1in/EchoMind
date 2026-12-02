from __future__ import annotations

import io
import wave
from typing import Any, Dict

import httpx

from app.services.asr.base import BaseASRProvider


def pcm16_to_wav_bytes(pcm_bytes: bytes, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


class CloudWhisperASRProvider(BaseASRProvider):
    """
    OpenAI-compatible /audio/transcriptions cloud ASR provider.
    Works out of the box with SiliconFlow (FunAudioLLM/SenseVoiceSmall), OpenAI Whisper, Groq, etc.
    """

    provider_id = "cloud_whisper"
    display_name = "云端 API 语音识别 (OpenAI 兼容 / 硅基流动 SenseVoice)"

    def __init__(self, api_key: str, base_url: str, model: str) -> None:
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.model = model

    async def transcribe_pcm16(self, pcm_bytes: bytes, sample_rate: int = 16000) -> str:
        if not self.api_key:
            raise RuntimeError("未配置云端 ASR API Key，请在设置中填写或切换为本地免费 ASR。")

        wav_bytes = pcm16_to_wav_bytes(pcm_bytes, sample_rate)
        url = f"{self.base_url}/audio/transcriptions"
        headers = {"Authorization": f"Bearer {self.api_key}"}
        files = {"file": ("utterance.wav", wav_bytes, "audio/wav")}
        data = {"model": self.model}

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, headers=headers, files=files, data=data)
            resp.raise_for_status()
            payload = resp.json()
            return (payload.get("text") or "").strip()

    def status_info(self) -> Dict[str, Any]:
        ready = bool(self.api_key and self.base_url and self.model)
        hint = (
            f"就绪（{self.model} @ {self.base_url}）"
            if ready
            else "请在设置中填写 ASR API Key（推荐硅基流动免费/低价 SenseVoice 或 OpenAI Whisper）"
        )
        return {
            "provider": self.provider_id,
            "name": self.display_name,
            "ready": ready,
            "hint": hint,
        }


class MockASRProvider(BaseASRProvider):
    """Zero-dependency text-simulation mode for testing Agent logic without microphone/ASR."""

    provider_id = "mock"
    display_name = "纯文本演示/调试模式 (无需语音模型)"

    async def transcribe_pcm16(self, pcm_bytes: bytes, sample_rate: int = 16000) -> str:
        return ""

    def status_info(self) -> Dict[str, Any]:
        return {
            "provider": self.provider_id,
            "name": self.display_name,
            "ready": True,
            "hint": "已启用文本调试模式：可直接在下方输入框模拟老师/面试官发言，或切换为本地/云端 ASR",
        }
