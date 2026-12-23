from __future__ import annotations

from typing import Optional

from app.config import AppSettings
from app.services.asr.base import BaseASRProvider
from app.services.asr.cloud_whisper import CloudWhisperASRProvider, MockASRProvider
from app.services.asr.local_sherpa import LocalSherpaASRProvider


class ASRRegistry:
    """Caches active provider instance and rebuilds when settings change."""

    def __init__(self) -> None:
        self._signature: Optional[tuple] = None
        self._provider: Optional[BaseASRProvider] = None

    def get(self, settings: AppSettings) -> BaseASRProvider:
        sig = (
            settings.asr_provider,
            settings.sherpa_model_dir,
            settings.asr_api_key,
            settings.asr_api_base_url,
            settings.asr_api_model,
        )
        if self._provider is not None and self._signature == sig:
            return self._provider

        if settings.asr_provider == "local_sherpa":
            self._provider = LocalSherpaASRProvider(settings.sherpa_model_dir)
        elif settings.asr_provider == "cloud_whisper":
            self._provider = CloudWhisperASRProvider(
                api_key=settings.asr_api_key,
                base_url=settings.asr_api_base_url,
                model=settings.asr_api_model,
            )
        else:
            self._provider = MockASRProvider()

        self._signature = sig
        return self._provider


    def invalidate(self) -> None:
        self._signature = None
        self._provider = None


asr_registry = ASRRegistry()
