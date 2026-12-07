from __future__ import annotations

import asyncio
import threading
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np

from app.services.asr.base import BaseASRProvider


class LocalSherpaASRProvider(BaseASRProvider):
    """
    Free, offline, CPU-friendly local ASR powered by sherpa-onnx + SenseVoiceSmall.
    Thread-safe lazy loading + background startup warmup eliminates first-utterance cold start.
    """

    provider_id = "local_sherpa"
    display_name = "本地免费离线识别 (sherpa-onnx SenseVoice)"

    def __init__(self, model_dir: str) -> None:
        raw_path = Path(model_dir)
        if not raw_path.is_absolute() and not raw_path.exists():
            root_candidate = Path(__file__).resolve().parents[4] / raw_path
            self.model_dir = root_candidate if root_candidate.exists() else raw_path
        else:
            self.model_dir = raw_path
        self._recognizer = None
        self._load_lock = threading.Lock()
        self._load_error: Optional[str] = None

    def _model_files(self) -> tuple[Optional[Path], Optional[Path]]:
        tokens = self.model_dir / "tokens.txt"
        model_int8 = self.model_dir / "model.int8.onnx"
        model_fp32 = self.model_dir / "model.onnx"
        model_file = model_int8 if model_int8.exists() else (model_fp32 if model_fp32.exists() else None)
        return (model_file, tokens if tokens.exists() else None)

    def _ensure_loaded(self):
        if self._recognizer is not None:
            return self._recognizer

        with self._load_lock:
            if self._recognizer is not None:
                return self._recognizer

            try:
                import sherpa_onnx  # type: ignore
            except ImportError as exc:
                self._load_error = "未安装 sherpa-onnx，请运行: pip install sherpa-onnx"
                raise RuntimeError(self._load_error) from exc

            model_file, tokens_file = self._model_files()
            if not model_file or not tokens_file:
                self._load_error = (
                    f"未找到本地 SenseVoice 模型文件 ({self.model_dir})。"
                    "请运行 `python backend/scripts/download_local_asr.py` 一键下载，或切换为云端 ASR / 纯文本模拟模式。"
                )
                raise RuntimeError(self._load_error)

            self._recognizer = sherpa_onnx.OfflineRecognizer.from_sense_voice(
                model=str(model_file),
                tokens=str(tokens_file),
                num_threads=4,
                use_itn=True,
                debug=False,
            )
            self._load_error = None
            return self._recognizer

    async def warmup(self) -> bool:
        """Pre-loads the ONNX model in a worker thread on app startup to avoid first-word freeze."""
        try:
            await asyncio.to_thread(self._ensure_loaded)
            return True
        except Exception:
            return False

    def _transcribe_sync(self, pcm_bytes: bytes, sample_rate: int) -> str:
        recognizer = self._ensure_loaded()
        samples = np.frombuffer(pcm_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        if samples.size < sample_rate * 0.2:
            return ""
        stream = recognizer.create_stream()
        stream.accept_waveform(sample_rate, samples)
        recognizer.decode_stream(stream)
        return (stream.result.text or "").strip()

    async def transcribe_pcm16(self, pcm_bytes: bytes, sample_rate: int = 16000) -> str:
        return await asyncio.to_thread(self._transcribe_sync, pcm_bytes, sample_rate)

    def status_info(self) -> Dict[str, Any]:
        try:
            import sherpa_onnx  # type: ignore  # noqa: F401
            pkg_installed = True
        except ImportError:
            pkg_installed = False

        model_file, tokens_file = self._model_files()
        model_ready = bool(model_file and tokens_file)
        ready = pkg_installed and model_ready
        hint = "就绪（纯本地离线免费识别）"
        if not pkg_installed:
            hint = "未安装 sherpa-onnx（运行 pip install sherpa-onnx）"
        elif not model_ready:
            hint = "缺少 SenseVoice 模型（运行 python backend/scripts/download_local_asr.py 下载）"

        return {
            "provider": self.provider_id,
            "name": self.display_name,
            "ready": ready,
            "loaded": self._recognizer is not None,
            "hint": hint,
            "model_dir": str(self.model_dir),
        }
