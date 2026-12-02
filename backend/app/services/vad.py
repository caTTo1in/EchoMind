from __future__ import annotations

from collections import deque
from typing import Deque, List, Optional

import numpy as np


class UtteranceSegmenter:
    """
    Lightweight energy-based Voice Activity Detection (VAD) segmenter with
    periodic interim snapshots for real-time word-by-word streaming captions.
    Accepts mono 16kHz 16-bit PCM chunks.
    """

    def __init__(
        self,
        sample_rate: int = 16000,
        rms_threshold: float = 0.012,
        silence_ms: int = 750,
        min_speech_ms: int = 400,
        max_utterance_ms: int = 14000,
        pre_roll_chunks: int = 4,
        interim_interval_ms: int = 420,
    ) -> None:
        self.sample_rate = sample_rate
        self.rms_threshold = rms_threshold
        self.silence_ms = silence_ms
        self.min_speech_ms = min_speech_ms
        self.max_utterance_ms = max_utterance_ms
        self.interim_interval_ms = interim_interval_ms

        self._pre_roll: Deque[bytes] = deque(maxlen=pre_roll_chunks)
        self._buffer = bytearray()
        self._in_speech = False
        self._speech_ms = 0.0
        self._silence_accum_ms = 0.0
        self._since_last_interim_ms = 0.0

    def push_pcm16(self, pcm_bytes: bytes) -> tuple[List[bytes], float]:
        emitted, _, rms = self.push_pcm16_streaming(pcm_bytes)
        return emitted, rms

    def push_pcm16_streaming(
        self, pcm_bytes: bytes
    ) -> tuple[List[bytes], Optional[bytes], float]:
        if not pcm_bytes:
            return [], None, 0.0

        samples = np.frombuffer(pcm_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        if samples.size == 0:
            return [], None, 0.0

        rms = float(np.sqrt(np.mean(samples * samples)))
        chunk_ms = (samples.size / self.sample_rate) * 1000.0
        emitted: List[bytes] = []
        interim: Optional[bytes] = None

        if rms >= self.rms_threshold:
            if not self._in_speech:
                self._in_speech = True
                self._buffer.clear()
                for pre in self._pre_roll:
                    self._buffer.extend(pre)
                self._speech_ms = 0.0
                self._silence_accum_ms = 0.0
                self._since_last_interim_ms = 0.0

            self._buffer.extend(pcm_bytes)
            self._speech_ms += chunk_ms
            self._silence_accum_ms = 0.0
            self._since_last_interim_ms += chunk_ms

            if self._speech_ms >= self.max_utterance_ms:
                emitted.append(bytes(self._buffer))
                self._reset()
            elif (
                self._speech_ms >= 350
                and self._since_last_interim_ms >= self.interim_interval_ms
            ):
                interim = bytes(self._buffer)
                self._since_last_interim_ms = 0.0
        else:
            if self._in_speech:
                self._buffer.extend(pcm_bytes)
                self._silence_accum_ms += chunk_ms
                self._since_last_interim_ms += chunk_ms
                if self._silence_accum_ms >= self.silence_ms:
                    if self._speech_ms >= self.min_speech_ms:
                        emitted.append(bytes(self._buffer))
                    self._reset()
            else:
                self._pre_roll.append(pcm_bytes)

        return emitted, interim, rms

    def flush(self) -> bytes:
        if self._in_speech and self._speech_ms >= self.min_speech_ms:
            data = bytes(self._buffer)
            self._reset()
            return data
        self._reset()
        return b""

    def _reset(self) -> None:
        self._buffer.clear()
        self._in_speech = False
        self._speech_ms = 0.0
        self._silence_accum_ms = 0.0
        self._since_last_interim_ms = 0.0
