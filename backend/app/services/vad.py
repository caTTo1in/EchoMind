from __future__ import annotations

from collections import deque
from pathlib import Path
from typing import Deque, Dict, List, Optional

import numpy as np


def _find_silero_vad_model() -> Optional[Path]:
    from app.config import BUNDLED_MODELS_DIR, MODELS_DIR

    root = Path(__file__).resolve().parents[3]
    candidates = [
        MODELS_DIR / "silero_vad.onnx",
        BUNDLED_MODELS_DIR / "silero_vad.onnx",
        root / "models" / "silero_vad.onnx",
        root / "backend" / "models" / "silero_vad.onnx",
        Path("models/silero_vad.onnx"),
    ]
    for c in candidates:
        if c.is_file() and c.stat().st_size > 100_000:
            return c
    return None


def vad_status_info() -> Dict[str, object]:
    model_path = _find_silero_vad_model()
    try:
        import sherpa_onnx  # type: ignore  # noqa: F401
        has_sherpa = hasattr(sherpa_onnx, "VoiceActivityDetector")
    except ImportError:
        has_sherpa = False

    if has_sherpa and model_path is not None:
        return {
            "engine": "silero_neural",
            "ready": True,
            "model_path": str(model_path),
            "hint": "Silero 神经网络人声检测已就绪",
        }
    return {
        "engine": "adaptive_rms",
        "ready": True,
        "model_path": str(model_path) if model_path else "",
        "hint": "自适应底噪 VAD（运行 download_local_asr.py 可升级 Silero 神经 VAD）",
    }


class UtteranceSegmenter:
    """
    Dual-mode real-time Voice Activity Detection (VAD) segmenter with periodic
    interim snapshots for word-by-word streaming captions:
      1. Primary: Silero neural VAD via sherpa-onnx (if `models/silero_vad.onnx` exists)
      2. Fallback: Adaptive ambient noise-floor energy VAD with soft tail hysteresis
    Accepts mono 16kHz 16-bit PCM chunks.
    """

    def __init__(
        self,
        sample_rate: int = 16000,
        rms_threshold: float = 0.012,
        silence_ms: int = 700,
        min_speech_ms: int = 350,
        max_utterance_ms: int = 16000,
        pre_roll_chunks: int = 4,
        interim_interval_ms: int = 420,
    ) -> None:
        self.sample_rate = sample_rate
        self.rms_threshold = rms_threshold
        self.silence_ms = silence_ms
        self.min_speech_ms = min_speech_ms
        self.max_utterance_ms = max_utterance_ms
        self.interim_interval_ms = interim_interval_ms

        # Shared streaming interim buffers
        self._pre_roll: Deque[bytes] = deque(maxlen=pre_roll_chunks)
        self._buffer = bytearray()
        self._in_speech = False
        self._speech_ms = 0.0
        self._silence_accum_ms = 0.0
        self._since_last_interim_ms = 0.0

        # Adaptive noise floor for fallback energy VAD
        self._noise_floor = 0.004

        # Try initializing Silero neural VAD
        self._silero_vad = None
        self._silero_window = 512
        self._silero_pending = np.zeros(0, dtype=np.float32)
        self.engine = "adaptive_rms"
        self._init_silero()

    def _init_silero(self) -> None:
        model_path = _find_silero_vad_model()
        if model_path is None:
            return
        try:
            import sherpa_onnx  # type: ignore

            cfg = sherpa_onnx.VadModelConfig()
            cfg.silero_vad.model = str(model_path)
            cfg.silero_vad.threshold = 0.45
            cfg.silero_vad.min_silence_duration = max(0.35, self.silence_ms / 1000.0)
            cfg.silero_vad.min_speech_duration = max(0.20, self.min_speech_ms / 1000.0)
            cfg.silero_vad.max_speech_duration = max(6.0, self.max_utterance_ms / 1000.0)
            cfg.silero_vad.window_size = self._silero_window
            cfg.sample_rate = self.sample_rate
            cfg.num_threads = 1
            cfg.provider = "cpu"
            cfg.debug = False
            self._silero_vad = sherpa_onnx.VoiceActivityDetector(cfg, buffer_size_in_seconds=30.0)
            self.engine = "silero_neural"
        except Exception:
            self._silero_vad = None
            self.engine = "adaptive_rms"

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
        if self._silero_vad is not None:
            return self._push_silero(pcm_bytes, samples, rms)
        return self._push_adaptive_rms(pcm_bytes, samples, rms)

    def _push_silero(
        self, pcm_bytes: bytes, samples: np.ndarray, rms: float
    ) -> tuple[List[bytes], Optional[bytes], float]:
        vad = self._silero_vad
        chunk_ms = (samples.size / self.sample_rate) * 1000.0
        emitted: List[bytes] = []
        interim: Optional[bytes] = None

        self._silero_pending = np.concatenate([self._silero_pending, samples])
        while self._silero_pending.size >= self._silero_window:
            frame = self._silero_pending[: self._silero_window]
            self._silero_pending = self._silero_pending[self._silero_window :]
            vad.accept_waveform(frame)

        # Drain any completed speech segments from Silero VAD
        while not vad.empty():
            seg_samples = np.asarray(vad.front.samples, dtype=np.float32)
            vad.pop()
            if seg_samples.size >= int(self.sample_rate * 0.2):
                pcm_out = np.clip(seg_samples * 32768.0, -32768, 32767).astype(np.int16).tobytes()
                emitted.append(pcm_out)
            self._reset_interim()

        # Maintain smooth live interim preview while Silero detects ongoing speech
        if vad.is_speech_detected():
            if not self._in_speech:
                self._in_speech = True
                self._buffer.clear()
                for pre in self._pre_roll:
                    self._buffer.extend(pre)
                self._speech_ms = 0.0
                self._since_last_interim_ms = 0.0

            self._buffer.extend(pcm_bytes)
            self._speech_ms += chunk_ms
            self._since_last_interim_ms += chunk_ms

            max_bytes = int(self.sample_rate * 2 * (self.max_utterance_ms / 1000.0))
            if len(self._buffer) > max_bytes:
                del self._buffer[: len(self._buffer) - max_bytes]

            if (
                not emitted
                and self._speech_ms >= 350
                and self._since_last_interim_ms >= self.interim_interval_ms
            ):
                interim = bytes(self._buffer)
                self._since_last_interim_ms = 0.0
        else:
            if not emitted:
                self._pre_roll.append(pcm_bytes)
            if self._in_speech and emitted:
                self._reset_interim()

        return emitted, interim, rms

    def _push_adaptive_rms(
        self, pcm_bytes: bytes, samples: np.ndarray, rms: float
    ) -> tuple[List[bytes], Optional[bytes], float]:
        chunk_ms = (samples.size / self.sample_rate) * 1000.0
        emitted: List[bytes] = []
        interim: Optional[bytes] = None

        # Adaptive trigger threshold tracks room ambient noise floor cleanly
        start_threshold = max(self.rms_threshold * 0.75, min(0.06, self._noise_floor * 2.8))
        keep_threshold = start_threshold * 0.65
        active_threshold = keep_threshold if self._in_speech else start_threshold

        if rms >= active_threshold:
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
                self._reset_interim()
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
                    self._reset_interim()
            else:
                # Update ambient noise floor EMA during silence
                self._noise_floor = max(0.002, min(0.035, self._noise_floor * 0.94 + rms * 0.06))
                self._pre_roll.append(pcm_bytes)

        return emitted, interim, rms

    def flush(self) -> bytes:
        if self._silero_vad is not None:
            vad = self._silero_vad
            if self._silero_pending.size > 0:
                padded = np.zeros(self._silero_window, dtype=np.float32)
                padded[: self._silero_pending.size] = self._silero_pending
                vad.accept_waveform(padded)
                self._silero_pending = np.zeros(0, dtype=np.float32)
            vad.flush()
            chunks = []
            while not vad.empty():
                seg_samples = np.asarray(vad.front.samples, dtype=np.float32)
                vad.pop()
                if seg_samples.size >= int(self.sample_rate * 0.2):
                    chunks.append(
                        np.clip(seg_samples * 32768.0, -32768, 32767).astype(np.int16).tobytes()
                    )
            self._reset_interim()
            return b"".join(chunks)

        if self._in_speech and self._speech_ms >= self.min_speech_ms:
            data = bytes(self._buffer)
            self._reset_interim()
            return data
        self._reset_interim()
        return b""

    def _reset_interim(self) -> None:
        self._buffer.clear()
        self._in_speech = False
        self._speech_ms = 0.0
        self._silence_accum_ms = 0.0
        self._since_last_interim_ms = 0.0
