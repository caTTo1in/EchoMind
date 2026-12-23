from __future__ import annotations

import io
import math
import struct
import wave


def _make_sample_wav(duration_sec: float = 1.5) -> bytes:
    sr = 16000
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        for i in range(int(sr * duration_sec)):
            t = i / sr
            amp = 8000 if 0.2 <= t <= 1.2 else 0
            frames += struct.pack("<h", int(amp * math.sin(2.0 * math.pi * 440.0 * t)))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


def test_health_and_audio_devices_endpoints(isolated_app) -> None:
    r = isolated_app.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert "asr" in body and "vad" in body

    r_dev = isolated_app.get("/api/audio-devices")
    assert r_dev.status_code == 200
    dev = r_dev.json()
    assert isinstance(dev["available"], bool)
    assert isinstance(dev["speakers"], list)
    assert isinstance(dev["mics"], list)

    r_dl = isolated_app.get("/api/asr/download-status")
    assert r_dl.status_code == 200
    dl = r_dl.json()
    assert dl["status"] in ("idle", "downloading", "extracting", "done", "error")
    assert "progress_pct" in dl


def test_settings_update_and_test_llm_validation(isolated_app) -> None:
    r_put = isolated_app.put(
        "/api/settings",
        json={
            "audio_loopback_device": "Mock Speaker Loopback",
            "audio_mic_device": "Mock Studio Mic",
            "llm_fast_model": "deepseek-chat",
        },
    )
    assert r_put.status_code == 200
    settings = r_put.json()["settings"]
    assert settings["audio_loopback_device"] == "Mock Speaker Loopback"
    assert settings["audio_mic_device"] == "Mock Studio Mic"

    # Without an API key, /test-llm should fail gracefully with actionable message
    r_test = isolated_app.post("/api/settings/test-llm", json={"llm_api_key": ""})
    assert r_test.status_code == 200
    assert r_test.json()["ok"] is False
    assert "API Key" in r_test.json()["error"]


def test_session_lifecycle_folders_documents_and_offline_audio_import(isolated_app) -> None:
    # Create session
    r_create = isolated_app.post(
        "/api/sessions", json={"title": "分布式系统第3讲", "mode": "classroom"}
    )
    assert r_create.status_code == 200
    sid = r_create.json()["id"]

    # Create folder & archive session into it
    r_folder = isolated_app.post("/api/folders", json={"name": "计算机系统"})
    assert r_folder.status_code == 200
    assert "计算机系统" in r_folder.json()

    r_patch = isolated_app.patch(
        f"/api/sessions/{sid}",
        json={"folder": "计算机系统", "archived": True, "answer_language": "en"},
    )
    assert r_patch.status_code == 200
    patched = r_patch.json()
    assert patched["folder"] == "计算机系统"
    assert patched["archived"] is True
    assert patched["answer_language"] == "en"

    # Attach text courseware
    r_doc = isolated_app.post(
        f"/api/sessions/{sid}/documents/text",
        json={
            "title": "缓存专题.md",
            "category": "slides",
            "content": "[Slide 4]\n使用 SingleFlight 防止缓存击穿。",
        },
    )
    assert r_doc.status_code == 200
    assert r_doc.json()["title"] == "缓存专题.md"

    # Import offline WAV recording
    r_imp = isolated_app.post(
        f"/api/sessions/{sid}/audio/import",
        files={"file": ("lecture.wav", _make_sample_wav(), "audio/wav")},
    )
    assert r_imp.status_code == 200
    imp = r_imp.json()
    assert imp["imported"] is True
    assert imp["duration_sec"] >= 1.4

    # Playback WAV exists
    r_wav = isolated_app.get(f"/api/sessions/{sid}/audio")
    assert r_wav.status_code == 200
    assert len(r_wav.content) > 1000

    # Invalid extension returns clean 400
    r_bad = isolated_app.post(
        f"/api/sessions/{sid}/audio/import",
        files={"file": ("bad.xyz", b"junk", "application/octet-stream")},
    )
    assert r_bad.status_code == 400

    # Delete session cleanly
    r_del = isolated_app.delete(f"/api/sessions/{sid}")
    assert r_del.status_code == 200
    assert r_del.json()["deleted"] is True
