"""
Standalone entry point for PyInstaller-packaged EchoMind backend executable.
"""
from __future__ import annotations

import multiprocessing
import os
import sys
from pathlib import Path

import uvicorn

# Ensure `app` package is importable both in source mode and PyInstaller frozen mode
if getattr(sys, "frozen", False):
    _BASE = Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
else:
    _BASE = Path(__file__).resolve().parent

if str(_BASE) not in sys.path:
    sys.path.insert(0, str(_BASE))

from app.main import app  # noqa: E402


def main() -> None:
    multiprocessing.freeze_support()
    host = os.getenv("ECHOMIND_HOST", "127.0.0.1")
    port = int(os.getenv("ECHOMIND_PORT", "8000"))
    uvicorn.run(
        app,
        host=host,
        port=port,
        log_level="info",
        access_log=False,
    )


if __name__ == "__main__":
    main()
