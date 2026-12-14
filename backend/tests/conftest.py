from __future__ import annotations

import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture()
def isolated_app(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """
    Provides an isolated FastAPI TestClient backed by a temporary directory and
    mock ASR provider so tests never touch user config/data and run fast on CI.
    """
    from fastapi.testclient import TestClient

    from app import config as cfg_mod
    from app import main as main_mod
    from app.services import audio_recorder as ar_mod
    from app.services import session_store as ss_mod

    tmp_sessions = tmp_path / "data" / "sessions"
    tmp_sessions.mkdir(parents=True, exist_ok=True)
    tmp_cfg = tmp_path / "config.local.json"
    tmp_cfg.write_text('{"asr_provider": "mock", "llm_api_key": ""}', encoding="utf-8")

    monkeypatch.setattr(cfg_mod, "CONFIG_LOCAL_PATH", tmp_cfg)
    monkeypatch.setattr(cfg_mod, "DATA_DIR", tmp_sessions)
    monkeypatch.setattr(ss_mod, "DATA_DIR", tmp_sessions)
    monkeypatch.setattr(ss_mod, "FOLDERS_PATH", tmp_sessions.parent / "folders.json")
    monkeypatch.setattr(ss_mod, "GLOBAL_MEMO_PATH", tmp_sessions.parent / "private_memo.txt")
    monkeypatch.setattr(ar_mod, "DATA_DIR", tmp_sessions)

    # Refresh settings & session store with isolated paths
    main_mod.settings_manager._settings = main_mod.settings_manager._load()
    isolated_store = ss_mod.SessionStore()
    monkeypatch.setattr(main_mod, "session_store", isolated_store)

    with TestClient(main_mod.app) as client:
        yield client
