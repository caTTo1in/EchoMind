from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]

# In packaged Electron builds, ECHOMIND_DATA_DIR points to a writable userData folder
# (e.g. %APPDATA%\EchoMind) so Program Files stays read-only and data survives upgrades.
_ENV_DATA_DIR = os.getenv("ECHOMIND_DATA_DIR", "").strip()
APP_HOME = Path(_ENV_DATA_DIR).resolve() if _ENV_DATA_DIR else ROOT_DIR

CONFIG_LOCAL_PATH = APP_HOME / "config.local.json"
DATA_DIR = APP_HOME / "data" / "sessions"
MODELS_DIR = APP_HOME / "models"
BUNDLED_MODELS_DIR = (
    Path(os.environ["ECHOMIND_BUNDLED_MODELS_DIR"]).resolve()
    if os.getenv("ECHOMIND_BUNDLED_MODELS_DIR", "").strip()
    else ROOT_DIR / "models"
)
FRONTEND_DIST_DIR = (
    Path(os.environ["ECHOMIND_FRONTEND_DIST"]).resolve()
    if os.getenv("ECHOMIND_FRONTEND_DIST", "").strip()
    else ROOT_DIR / "frontend" / "dist"
)
DEFAULT_SHERPA_MODEL_DIR = (
    MODELS_DIR / "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17"
)

load_dotenv(APP_HOME / ".env")
if APP_HOME != ROOT_DIR:
    load_dotenv(ROOT_DIR / ".env")


class AppSettings(BaseModel):
    # LLM settings (OpenAI-compatible; defaults to DeepSeek)
    llm_api_key: str = Field(default_factory=lambda: os.getenv("LLM_API_KEY", ""))
    llm_base_url: str = Field(
        default_factory=lambda: os.getenv("LLM_BASE_URL", "https://api.deepseek.com")
    )
    llm_fast_model: str = Field(
        default_factory=lambda: os.getenv("LLM_FAST_MODEL", "deepseek-chat")
    )
    llm_deep_model: str = Field(
        default_factory=lambda: os.getenv("LLM_DEEP_MODEL", "deepseek-chat")
    )

    # Pluggable ASR settings
    asr_provider: str = Field(
        default_factory=lambda: os.getenv("ASR_PROVIDER", "local_sherpa")
    )  # local_sherpa | cloud_whisper | mock
    sherpa_model_dir: str = Field(
        default_factory=lambda: os.getenv(
            "SHERPA_MODEL_DIR", str(DEFAULT_SHERPA_MODEL_DIR)
        )
    )
    asr_api_key: str = Field(default_factory=lambda: os.getenv("ASR_API_KEY", ""))
    asr_api_base_url: str = Field(
        default_factory=lambda: os.getenv(
            "ASR_API_BASE_URL", "https://api.siliconflow.cn/v1"
        )
    )
    asr_api_model: str = Field(
        default_factory=lambda: os.getenv(
            "ASR_API_MODEL", "FunAudioLLM/SenseVoiceSmall"
        )
    )

    # Agent behavior tuning
    question_sensitivity: float = 0.65  # 0.0 (strict) -> 1.0 (sensitive)
    critique_sensitivity: float = 0.6  # 0.0 (rare) -> 1.0 (active)
    summary_interval_utterances: int = 4
    vad_rms_threshold: float = 0.012
    vad_silence_ms: int = 750

    # Audio device preferences (empty string = auto system default)
    audio_loopback_device: str = ""
    audio_mic_device: str = ""
    # In Interview HUD: silently capture user mic for AI follow-up context & debrief (never shown in live HUD subtitles)
    interview_capture_mic: bool = True

    # Domain glossary / ASR typo correction dictionary (one rule or term per line)
    glossary_terms: str = ""


class SettingsManager:
    def __init__(self) -> None:
        self._settings = self._load()

    def _load(self) -> AppSettings:
        base = AppSettings()
        if CONFIG_LOCAL_PATH.exists():
            try:
                raw = json.loads(CONFIG_LOCAL_PATH.read_text(encoding="utf-8"))
                merged = base.model_dump()
                for k, v in raw.items():
                    if k in merged and v is not None:
                        merged[k] = v
                return AppSettings(**merged)
            except Exception:
                return base
        return base

    @property
    def current(self) -> AppSettings:
        return self._settings

    def update(self, patch: dict) -> AppSettings:
        data = self._settings.model_dump()
        for k, v in patch.items():
            if k in data and v is not None:
                # Preserve existing secret if frontend sends masked placeholder
                if k in ("llm_api_key", "asr_api_key") and v == "********":
                    continue
                data[k] = v
        self._settings = AppSettings(**data)
        CONFIG_LOCAL_PATH.write_text(
            json.dumps(self._settings.model_dump(), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        return self._settings

    def public_dict(self) -> dict:
        data = self._settings.model_dump()
        data["llm_api_key_configured"] = bool(data["llm_api_key"])
        data["asr_api_key_configured"] = bool(data["asr_api_key"])
        data["llm_api_key"] = "********" if data["llm_api_key"] else ""
        data["asr_api_key"] = "********" if data["asr_api_key"] else ""
        return data


settings_manager = SettingsManager()
