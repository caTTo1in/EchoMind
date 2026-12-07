from __future__ import annotations

import threading
import wave
from pathlib import Path
from typing import Dict

import numpy as np

from app.config import DATA_DIR


class SessionAudioRecorder:
    """
    Appends live 16kHz mono PCM16 audio into a persistent per-session WAV file
    (`data/sessions/{session_id}.wav`), supporting both single-track browser
    streams and real-time dual-track (system loopback + microphone) mixing so
    saved replays include both the teacher/interviewer and the user.
    """

    def __init__(self, sample_rate: int = 16000) -> None:
        self.sample_rate = sample_rate
        self._lock = threading.Lock()
        self._handles: Dict[str, wave.Wave_write] = {}
        self._dual_buffers: Dict[str, Dict[str, bytearray]] = {}

    def audio_path(self, session_id: str) -> Path:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        return DATA_DIR / f"{session_id}.wav"

    def _ensure_writer_locked(self, session_id: str) -> wave.Wave_write:
        wf = self._handles.get(session_id)
        if wf is not None:
            return wf
        path = self.audio_path(session_id)
        existing_frames = b""
        if path.exists() and path.stat().st_size > 44:
            try:
                with wave.open(str(path), "rb") as rf:
                    existing_frames = rf.readframes(rf.getnframes())
            except Exception:
                existing_frames = b""
        wf = wave.open(str(path), "wb")
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(self.sample_rate)
        if existing_frames:
            wf.writeframes(existing_frames)
        self._handles[session_id] = wf
        return wf

    def append_pcm16(self, session_id: str, pcm_bytes: bytes) -> None:
        if not pcm_bytes:
            return
        with self._lock:
            wf = self._ensure_writer_locked(session_id)
            wf.writeframes(pcm_bytes)

    def append_dual_track(self, session_id: str, pcm_bytes: bytes, track: str) -> None:
        """Thread-safe mixer for simultaneous 'speaker' (loopback) and 'self' (mic) tracks."""
        if not pcm_bytes:
            return
        role = "speaker" if track == "speaker" else "self"
        with self._lock:
            tracks = self._dual_buffers.setdefault(
                session_id, {"speaker": bytearray(), "self": bytearray()}
            )
            tracks[role].extend(pcm_bytes)

            spk_buf = tracks["speaker"]
            mic_buf = tracks["self"]

            # 1) Whenever both tracks have aligned samples, mix without clipping
            common = min(len(spk_buf), len(mic_buf))
            common -= common % 2
            if common >= 640:  # >= 20ms
                a = np.frombuffer(bytes(spk_buf[:common]), dtype=np.int16).astype(np.int32)
                b = np.frombuffer(bytes(mic_buf[:common]), dtype=np.int16).astype(np.int32)
                mixed = np.clip(a + b, -32768, 32767).astype(np.int16).tobytes()
                del spk_buf[:common]
                del mic_buf[:common]
                wf = self._ensure_writer_locked(session_id)
                wf.writeframes(mixed)

            # 2) Prevent drift/bloat if one track is muted or absent (> 0.6s lag)
            max_lag_bytes = int(self.sample_rate * 2 * 0.6)
            for active_buf in (spk_buf, mic_buf):
                if len(active_buf) > max_lag_bytes:
                    drain = len(active_buf) - (max_lag_bytes // 2)
                    drain -= drain % 2
                    if drain > 0:
                        wf = self._ensure_writer_locked(session_id)
                        wf.writeframes(bytes(active_buf[:drain]))
                        del active_buf[:drain]

    def _drain_dual_buffers_locked(self, session_id: str) -> None:
        tracks = self._dual_buffers.pop(session_id, None)
        if not tracks:
            return
        spk_buf = tracks["speaker"]
        mic_buf = tracks["self"]
        common = min(len(spk_buf), len(mic_buf))
        common -= common % 2
        if common > 0:
            a = np.frombuffer(bytes(spk_buf[:common]), dtype=np.int16).astype(np.int32)
            b = np.frombuffer(bytes(mic_buf[:common]), dtype=np.int16).astype(np.int32)
            mixed = np.clip(a + b, -32768, 32767).astype(np.int16).tobytes()
            del spk_buf[:common]
            del mic_buf[:common]
            wf = self._ensure_writer_locked(session_id)
            wf.writeframes(mixed)

        # Flush whichever tail remains
        for tail in (spk_buf, mic_buf):
            n = len(tail) - (len(tail) % 2)
            if n > 0:
                wf = self._ensure_writer_locked(session_id)
                wf.writeframes(bytes(tail[:n]))

    def flush_and_close(self, session_id: str) -> float:
        with self._lock:
            self._drain_dual_buffers_locked(session_id)
            wf = self._handles.pop(session_id, None)
            if wf is not None:
                try:
                    wf.close()
                except Exception:
                    pass
        return self.duration_seconds(session_id)

    def duration_seconds(self, session_id: str) -> float:
        path = self.audio_path(session_id)
        if not path.exists() or path.stat().st_size <= 44:
            return 0.0
        try:
            with wave.open(str(path), "rb") as rf:
                frames = rf.getnframes()
                rate = rf.getframerate() or self.sample_rate
                return round(frames / float(rate), 1)
        except Exception:
            return round(max(0, path.stat().st_size - 44) / float(self.sample_rate * 2), 1)

    def delete(self, session_id: str) -> None:
        self.flush_and_close(session_id)
        path = self.audio_path(session_id)
        if path.exists():
            path.unlink(missing_ok=True)


audio_recorder = SessionAudioRecorder()
