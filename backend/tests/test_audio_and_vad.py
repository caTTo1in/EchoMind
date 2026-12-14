from __future__ import annotations

import io
import math
import struct
import wave
from pathlib import Path

import pytest

from app.services import audio_recorder as ar_mod
from app.services.audio_importer import decode_audio_to_16k_mono_pcm16, segment_audio_pcm16


def _make_wav_bytes(
    sample_rate: int = 44100,
    channels: int = 2,
    duration_sec: float = 1.5,
    tone_freq: float = 440.0,
) -> bytes:
    buf = io.BytesIO()
    n_frames = int(sample_rate * duration_sec)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(n_frames):
            t = i / sample_rate
            amp = 9000 if 0.2 <= t <= duration_sec - 0.2 else 0
            val = int(amp * math.sin(2.0 * math.pi * tone_freq * t))
            for _ in range(channels):
                frames += struct.pack("<h", val)
        wf.writeframes(bytes(frames))
    return buf.getvalue()


def test_decode_stereo_44k_wav_to_16k_mono_pcm16() -> None:
    raw = _make_wav_bytes(sample_rate=44100, channels=2, duration_sec=1.0)
    pcm = decode_audio_to_16k_mono_pcm16("lecture.wav", raw)
    # 1.0s at 16000 Hz * 2 bytes/sample = ~32000 bytes
    assert 31000 <= len(pcm) <= 33000


def test_decode_rejects_unsupported_extension() -> None:
    with pytest.raises(ValueError, match="暂不支持的音频格式"):
        decode_audio_to_16k_mono_pcm16("recording.xyz", b"invalid")


def test_segment_audio_returns_non_empty_chunks() -> None:
    raw = _make_wav_bytes(sample_rate=16000, channels=1, duration_sec=1.6)
    pcm = decode_audio_to_16k_mono_pcm16("clip.wav", raw)
    chunks = segment_audio_pcm16(pcm)
    assert len(chunks) >= 1
    assert all(len(c) > 0 for c in chunks)


def test_dual_track_audio_recorder_mixes_and_saves_wav(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(ar_mod, "DATA_DIR", tmp_path)
    rec = ar_mod.SessionAudioRecorder(sample_rate=16000)

    # 0.5s of speaker + 0.5s of self
    n_samples = 8000
    spk = struct.pack(f"<{n_samples}h", *([4000] * n_samples))
    mic = struct.pack(f"<{n_samples}h", *([3000] * n_samples))

    rec.append_dual_track("sess-mix", spk, "speaker")
    rec.append_dual_track("sess-mix", mic, "self")
    dur = rec.flush_and_close("sess-mix")

    wav_path = tmp_path / "sess-mix.wav"
    assert wav_path.exists()
    assert dur >= 0.45
    with wave.open(str(wav_path), "rb") as wf:
        assert wf.getnchannels() == 1
        assert wf.getframerate() == 16000
        assert wf.getnframes() >= 7500
