from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Dict, Any


class BaseASRProvider(ABC):
    """Unified pluggable interface for local & cloud Speech-to-Text providers."""

    provider_id: str = "base"
    display_name: str = "Base ASR"

    @abstractmethod
    async def transcribe_pcm16(self, pcm_bytes: bytes, sample_rate: int = 16000) -> str:
        """Transcribe a complete speech utterance encoded as mono 16-bit signed PCM."""

    @abstractmethod
    def status_info(self) -> Dict[str, Any]:
        """Return availability and setup hints for UI display."""
