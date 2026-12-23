from __future__ import annotations

import tarfile
import threading
from pathlib import Path
from typing import Any, Dict

import httpx

from app.config import DEFAULT_SHERPA_MODEL_DIR, MODELS_DIR, settings_manager
from app.services.asr.factory import asr_registry

MODEL_NAME = "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17"
HF_MIRROR_BASE = f"https://hf-mirror.com/csukuangfj/{MODEL_NAME}/resolve/main"
GITHUB_ARCHIVE_URL = (
    f"https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/{MODEL_NAME}.tar.bz2"
)
SILERO_VAD_URLS = [
    "https://hf-mirror.com/k2-fsa/sherpa-onnx-silero-vad/resolve/main/silero_vad.onnx",
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx",
]


class ModelDownloadManager:
    """
    In-app background downloader for EchoMind's free local SenseVoice ASR model
    and Silero neural VAD so packaged .exe users never need a terminal.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._state: Dict[str, Any] = {
            "status": "idle",  # idle | downloading | extracting | done | error
            "progress_pct": 0,
            "downloaded_mb": 0.0,
            "total_mb": 0.0,
            "current_file": "",
            "message": "",
            "error": "",
            "model_dir": str(DEFAULT_SHERPA_MODEL_DIR),
        }

    def status(self) -> Dict[str, Any]:
        with self._lock:
            return dict(self._state)

    def _set(self, **kwargs: Any) -> None:
        with self._lock:
            self._state.update(kwargs)

    def start(self) -> Dict[str, Any]:
        with self._lock:
            if self._state["status"] in ("downloading", "extracting"):
                return dict(self._state)
            self._state.update(
                {
                    "status": "downloading",
                    "progress_pct": 0,
                    "downloaded_mb": 0.0,
                    "total_mb": 0.0,
                    "current_file": "准备下载...",
                    "message": "正在连接高速镜像源...",
                    "error": "",
                    "model_dir": str(DEFAULT_SHERPA_MODEL_DIR),
                }
            )
        t = threading.Thread(target=self._run, name="echomind-model-dl", daemon=True)
        t.start()
        return self.status()

    def _stream_to_file(self, url: str, dest: Path, label: str) -> None:
        self._set(
            status="downloading",
            current_file=label,
            message=f"正在下载 {label}...",
            progress_pct=0,
            downloaded_mb=0.0,
            total_mb=0.0,
        )
        with httpx.Client(follow_redirects=True, timeout=60.0) as client:
            with client.stream(
                "GET", url, headers={"User-Agent": "EchoMind-Installer/1.0"}
            ) as resp:
                resp.raise_for_status()
                total = int(resp.headers.get("Content-Length") or 0)
                downloaded = 0
                dest.parent.mkdir(parents=True, exist_ok=True)
                with open(dest, "wb") as out:
                    for chunk in resp.iter_bytes(chunk_size=1024 * 256):
                        out.write(chunk)
                        downloaded += len(chunk)
                        pct = int(downloaded * 100 / total) if total > 0 else 0
                        self._set(
                            progress_pct=min(99, pct),
                            downloaded_mb=round(downloaded / 1048576.0, 1),
                            total_mb=round(total / 1048576.0, 1) if total > 0 else 0.0,
                        )

    def _ensure_silero(self, models_dir: Path) -> None:
        vad_path = models_dir / "silero_vad.onnx"
        if vad_path.exists() and vad_path.stat().st_size > 100_000:
            return
        for url in SILERO_VAD_URLS:
            tmp = models_dir / "silero_vad.onnx.part"
            try:
                self._stream_to_file(url, tmp, "silero_vad.onnx")
                if tmp.stat().st_size > 100_000:
                    tmp.replace(vad_path)
                    return
                tmp.unlink(missing_ok=True)
            except Exception:
                tmp.unlink(missing_ok=True)

    def _run(self) -> None:
        models_dir = MODELS_DIR
        target_dir = DEFAULT_SHERPA_MODEL_DIR
        target_dir.mkdir(parents=True, exist_ok=True)

        model_path = target_dir / "model.int8.onnx"
        tokens_path = target_dir / "tokens.txt"

        try:
            self._ensure_silero(models_dir)

            if not (
                model_path.exists()
                and model_path.stat().st_size > 50_000_000
                and tokens_path.exists()
            ):
                mirror_ok = False
                try:
                    if not tokens_path.exists() or tokens_path.stat().st_size < 100:
                        self._stream_to_file(
                            f"{HF_MIRROR_BASE}/tokens.txt", tokens_path, "tokens.txt"
                        )
                    if not model_path.exists() or model_path.stat().st_size < 50_000_000:
                        tmp = target_dir / "model.int8.onnx.part"
                        self._stream_to_file(
                            f"{HF_MIRROR_BASE}/model.int8.onnx",
                            tmp,
                            "SenseVoice 离线语音模型 (~228 MB)",
                        )
                        tmp.replace(model_path)
                    mirror_ok = True
                except Exception:
                    mirror_ok = False

                if not mirror_ok:
                    archive_path = models_dir / f"{MODEL_NAME}.tar.bz2"
                    self._stream_to_file(
                        GITHUB_ARCHIVE_URL,
                        archive_path,
                        f"{MODEL_NAME}.tar.bz2 (备用源)",
                    )
                    self._set(
                        status="extracting",
                        progress_pct=99,
                        message="下载完成，正在解压模型文件...",
                    )
                    with tarfile.open(archive_path, "r:bz2") as tar:
                        tar.extractall(path=models_dir)
                    archive_path.unlink(missing_ok=True)

            # Activate local SenseVoice immediately in settings & clear ASR cache
            settings_manager.update(
                {
                    "asr_provider": "local_sherpa",
                    "sherpa_model_dir": str(target_dir),
                }
            )
            asr_registry.invalidate()

            self._set(
                status="done",
                progress_pct=100,
                current_file="",
                message="本地免费 SenseVoice 语音模型与 Silero VAD 已就绪！",
                error="",
                model_dir=str(target_dir),
            )
        except Exception as exc:
            self._set(
                status="error",
                message="模型下载失败，请检查网络或稍后重试。",
                error=str(exc)[:220],
            )


model_download_manager = ModelDownloadManager()
