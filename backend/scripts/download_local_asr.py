"""
One-click downloader for EchoMind's free offline audio models:
  1. SenseVoiceSmall int8 ONNX ASR model (~228 MB)
  2. Silero VAD ONNX neural voice-activity detector (~1.8 MB)
Uses httpx with redirect support (HTTP 308 safe) via HuggingFace Mirror, with GitHub fallback.
Usage:
    python backend/scripts/download_local_asr.py
"""
from __future__ import annotations

import sys
import tarfile
from pathlib import Path

import httpx

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        try:
            _stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

MODEL_NAME = "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17"
HF_MIRROR_BASE = f"https://hf-mirror.com/csukuangfj/{MODEL_NAME}/resolve/main"
GITHUB_ARCHIVE_URL = (
    f"https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/{MODEL_NAME}.tar.bz2"
)

SILERO_VAD_URLS = [
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx",
    "https://hf-mirror.com/k2-fsa/sherpa-onnx-silero-vad/resolve/main/silero_vad.onnx",
]


def _download_file(url: str, dest: Path, label: str) -> None:
    print(f"正在下载 {label}: {url}", flush=True)
    with httpx.Client(follow_redirects=True, timeout=60.0) as client:
        with client.stream("GET", url, headers={"User-Agent": "EchoMind-Downloader/1.0"}) as resp:
            resp.raise_for_status()
            total = int(resp.headers.get("Content-Length") or 0)
            downloaded = 0
            last_pct = -5
            with open(dest, "wb") as out:
                for chunk in resp.iter_bytes(chunk_size=1024 * 256):
                    out.write(chunk)
                    downloaded += len(chunk)
                    if total > 0:
                        pct = int(downloaded * 100 / total)
                        if pct >= last_pct + 5 or pct == 100:
                            last_pct = pct
                            print(
                                f"  {label}: {pct}% ({downloaded / 1048576:.1f}/{total / 1048576:.1f} MB)",
                                flush=True,
                            )


def download_silero_vad(models_dir: Path) -> None:
    vad_path = models_dir / "silero_vad.onnx"
    if vad_path.exists() and vad_path.stat().st_size > 100_000:
        print(f"[OK] Silero 神经网络 VAD 模型已存在: {vad_path}")
        return

    for url in SILERO_VAD_URLS:
        try:
            tmp = models_dir / "silero_vad.onnx.part"
            _download_file(url, tmp, "silero_vad.onnx")
            if tmp.stat().st_size > 100_000:
                tmp.replace(vad_path)
                print(f"[OK] Silero 神经网络 VAD 模型已就绪: {vad_path}")
                return
            tmp.unlink(missing_ok=True)
        except Exception as exc:
            print(f"Silero VAD 源下载失败 ({exc})，尝试备用源...", flush=True)
    print("[WARN] 未能自动下载 silero_vad.onnx，将自动回退使用自适应底噪 VAD。")


def main() -> None:
    root = Path(__file__).resolve().parents[2]
    models_dir = root / "models"
    target_dir = models_dir / MODEL_NAME
    target_dir.mkdir(parents=True, exist_ok=True)

    # 1. Always ensure Silero neural VAD is downloaded (~1.8 MB)
    download_silero_vad(models_dir)

    # 2. Clean up partial big archive if any
    stale_archive = models_dir / f"{MODEL_NAME}.tar.bz2"
    if stale_archive.exists():
        stale_archive.unlink(missing_ok=True)

    model_path = target_dir / "model.int8.onnx"
    tokens_path = target_dir / "tokens.txt"

    if model_path.exists() and model_path.stat().st_size > 50_000_000 and tokens_path.exists():
        print(f"[OK] 本地 SenseVoice 模型已存在: {target_dir}")
        return

    try:
        if not tokens_path.exists() or tokens_path.stat().st_size < 100:
            _download_file(f"{HF_MIRROR_BASE}/tokens.txt", tokens_path, "tokens.txt")
        if not model_path.exists() or model_path.stat().st_size < 50_000_000:
            tmp = target_dir / "model.int8.onnx.part"
            _download_file(f"{HF_MIRROR_BASE}/model.int8.onnx", tmp, "model.int8.onnx")
            tmp.replace(model_path)
        print(f"[OK] 本地免费 SenseVoice 模型已就绪: {target_dir}")
        return
    except Exception as exc:
        print(f"镜像直连下载失败 ({exc})，尝试 GitHub Release 压缩包...", flush=True)

    archive_path = models_dir / f"{MODEL_NAME}.tar.bz2"
    _download_file(GITHUB_ARCHIVE_URL, archive_path, f"{MODEL_NAME}.tar.bz2")
    print("下载完成，正在解压...", flush=True)
    with tarfile.open(archive_path, "r:bz2") as tar:
        tar.extractall(path=models_dir)
    archive_path.unlink(missing_ok=True)
    print(f"[OK] 本地免费 SenseVoice 模型已就绪: {target_dir}")


if __name__ == "__main__":
    main()
