from __future__ import annotations

import threading
import wave
from pathlib import Path
from typing import Dict

from app.config import DATA_DIR


class SessionAudioRecorder:
    """
    Appends live 16kHz mono PCM16 audio into a persistent per-session WAV file
    (`data/sessions/{session_id}.wav`) so every recorded lecture or interview
    can be replayed with seeking right inside EchoMind.
    """

    def __init__(self, sample_rate: int = 16000) -> None:
        self.sample_rate = sample_rate
        self._lock = threading.Lock()
        self._handles: Dict[str, wave.Wave_write] = {}

    def audio_path(self, session_id: str) -> Path:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        return DATA_DIR / f"{session_id}.wav"

    def append_pcm16(self, session_id: str, pcm_bytes: bytes) -> None:
        if not pcm_bytes:
            return
        with self._lock:
            wf = self._handles.get(session_id)
            if wf is None:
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
            wf.writeframes(pcm_bytes)

    def flush_and_close(self, session_id: str) -> float:
        with self._lock:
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
            # Handle currently-open WAV being written by estimating from raw size
            return round(max(0, path.stat().st_size - 44) / float(self.sample_rate * 2), 1)

    def delete(self, session_id: str) -> None:
        self.flush_and_close(session_id)
        path = self.audio_path(session_id)
        if path.exists():
            path.unlink(missing_ok=True)


audio_recorder = SessionAudioRecorder()
