from __future__ import annotations

import io
import shutil
import subprocess
import wave
from pathlib import Path
from typing import List

import numpy as np

from app.services.system_audio import _resample_to_16k_mono_pcm16
from app.services.vad import UtteranceSegmenter

SUPPORTED_AUDIO_EXTS = {".wav", ".mp3", ".m4a", ".aac", ".ogg", ".flac", ".webm", ".mp4"}


def _decode_wav_bytes(data: bytes) -> bytes:
    with wave.open(io.BytesIO(data), "rb") as wf:
        channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        framerate = wf.getframerate()
        raw_frames = wf.readframes(wf.getnframes())

    if not raw_frames:
        return b""

    if sampwidth == 2:
        pcm16 = raw_frames
    elif sampwidth == 1:
        arr = (np.frombuffer(raw_frames, dtype=np.uint8).astype(np.int16) - 128) * 256
        pcm16 = arr.astype(np.int16).tobytes()
    elif sampwidth == 4:
        arr = (np.frombuffer(raw_frames, dtype=np.int32) >> 16).astype(np.int16)
        pcm16 = arr.tobytes()
    elif sampwidth == 3:
        raw_u8 = np.frombuffer(raw_frames, dtype=np.uint8).reshape(-1, 3)
        signed = (
            raw_u8[:, 0].astype(np.int32)
            | (raw_u8[:, 1].astype(np.int32) << 8)
            | (raw_u8[:, 2].astype(np.int32) << 16)
        )
        signed = np.where(signed >= 0x800000, signed - 0x1000000, signed)
        pcm16 = (signed >> 8).astype(np.int16).tobytes()
    else:
        raise ValueError(f"不支持的 WAV 位深: {sampwidth * 8}-bit")

    return _resample_to_16k_mono_pcm16(pcm16, channels, framerate)


def decode_audio_to_16k_mono_pcm16(filename: str, data: bytes) -> bytes:
    """
    Decodes uploaded audio into 16kHz mono 16-bit PCM.
    - .wav is decoded natively with Python stdlib + numpy (zero external dependencies)
    - .mp3/.m4a/.ogg/.flac/.webm/.mp4 use ffmpeg if available on PATH
    """
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_AUDIO_EXTS:
        raise ValueError(f"暂不支持的音频格式: {ext}，支持 .wav / .mp3 / .m4a / .ogg / .flac / .webm")

    if ext == ".wav":
        return _decode_wav_bytes(data)

    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise ValueError(
            f"导入 {ext} 格式需要本机安装 ffmpeg（或先转换为 .wav 后直接导入，.wav 原生免依赖支持）。"
        )

    proc = subprocess.run(
        [
            ffmpeg_bin,
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            "pipe:0",
            "-f",
            "s16le",
            "-acodec",
            "pcm_s16le",
            "-ac",
            "1",
            "-ar",
            "16000",
            "pipe:1",
        ],
        input=data,
        capture_output=True,
        timeout=120,
    )
    if proc.returncode != 0 or not proc.stdout:
        err = proc.stderr.decode("utf-8", errors="ignore").strip()
        raise ValueError(f"ffmpeg 音频解码失败: {err or '未知错误'}")
    return proc.stdout


def segment_audio_pcm16(pcm16: bytes, max_utterance_ms: int = 16000) -> List[bytes]:
    """Splits a 16kHz mono PCM16 recording into clean speech chunks using Silero neural VAD."""
    if not pcm16:
        return []
    segmenter = UtteranceSegmenter(
        sample_rate=16000,
        silence_ms=650,
        min_speech_ms=300,
        max_utterance_ms=max_utterance_ms,
    )
    chunks: List[bytes] = []
    step = 3200  # 100ms @ 16kHz 16-bit mono
    for i in range(0, len(pcm16), step):
        emitted, _ = segmenter.push_pcm16(pcm16[i : i + step])
        if emitted:
            chunks.extend(emitted)
    tail = segmenter.flush()
    if tail:
        chunks.append(tail)

    # Fallback: if VAD found nothing on a very quiet recording, split into 10s chunks
    if not chunks and len(pcm16) >= 6400:
        ten_sec = 16000 * 2 * 10
        for i in range(0, len(pcm16), ten_sec):
            part = pcm16[i : i + ten_sec]
            if len(part) >= 6400:
                chunks.append(part)
    return chunks
