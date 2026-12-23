from __future__ import annotations

import asyncio
import json
import time
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Deque, Dict, List, Optional, Set, Tuple
from urllib.parse import quote

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse, Response

from app.config import FRONTEND_DIST_DIR, settings_manager
from app.models.schemas import (
    AddTextDocRequest,
    ChatRequest,
    ContextDocument,
    CreateFolderRequest,
    CreateSessionRequest,
    DocCategory,
    MockEvaluateRequest,
    SettingsUpdateRequest,
    SimulateUtteranceRequest,
    TestLLMRequest,
    UpdateMemoRequest,
    UpdateNotesRequest,
    UpdateSelfIntroRequest,
    UpdateSessionRequest,
    UpdateStarCardsRequest,
    UpdateTranscriptRequest,
)
from app.services.agent_engine import agent_engine
from app.services.asr.factory import asr_registry
from app.services.audio_importer import decode_audio_to_16k_mono_pcm16, segment_audio_pcm16
from app.services.audio_recorder import audio_recorder
from app.services.doc_parser import parse_file_bytes
from app.services.glossary import apply_glossary_corrections
from app.services.llm_client import close_llm_clients
from app.services.model_downloader import model_download_manager
from app.services.session_store import session_store
from app.services.system_audio import (
    WindowsDualTrackCapturer,
    check_system_audio_support,
    list_audio_devices,
)
from app.services.vad import UtteranceSegmenter, vad_status_info


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    # Pre-warm local SenseVoice ONNX model in the background to eliminate first-word freeze
    settings = settings_manager.current
    asr = asr_registry.get(settings)
    warmup_fn = getattr(asr, "warmup", None)
    if callable(warmup_fn):
        asyncio.create_task(warmup_fn())
    try:
        yield
    finally:
        for cap in list(active_capturers.values()):
            try:
                cap.stop()
            except Exception:
                pass
        active_capturers.clear()
        await close_llm_clients()


app = FastAPI(
    title="EchoMind - Real-Time Classroom & Interview Agent",
    version="0.2.0",
    lifespan=_lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ConnectionHub:
    def __init__(self) -> None:
        self._connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, session_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self._connections.setdefault(session_id, set()).add(ws)

    def disconnect(self, session_id: str, ws: WebSocket) -> None:
        conns = self._connections.get(session_id)
        if conns:
            conns.discard(ws)

    async def broadcast(self, session_id: str, message: Dict[str, Any]) -> None:
        conns = list(self._connections.get(session_id, set()))
        dead = []
        for ws in conns:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(session_id, ws)


hub = ConnectionHub()
active_capturers: Dict[str, WindowsDualTrackCapturer] = {}
interim_locks: Dict[str, asyncio.Lock] = {}
# Recent speaker utterances per session for acoustic echo deduplication when using loudspeakers
recent_speaker_utterances: Dict[str, Deque[Tuple[float, str]]] = {}


def _speaker_label_for(mode_val: str, speaker: str) -> str:
    if speaker == "self":
        return "我"
    return "老师" if mode_val == "classroom" else "面试官"


async def _handle_pcm_interim(
    session_id: str, pcm_bytes: bytes, speaker: str
) -> None:
    session = session_store.get(session_id)
    if not session:
        return
    settings = settings_manager.current
    # Live interim sliding-window decoding is zero-cost on local_sherpa (~100ms on CPU)
    if settings.asr_provider != "local_sherpa":
        return

    lock_key = f"{session_id}:{speaker}"
    lock = interim_locks.setdefault(lock_key, asyncio.Lock())
    if lock.locked():
        return

    async with lock:
        asr = asr_registry.get(settings)
        try:
            text = (await asr.transcribe_pcm16(pcm_bytes, sample_rate=16000)).strip()
            text = apply_glossary_corrections(text, settings.glossary_terms)
        except Exception:
            return
        meaningful = "".join(ch for ch in text if ch.isalnum())
        if len(meaningful) < 1:
            return
        await hub.broadcast(
            session_id,
            {
                "type": "transcript_interim",
                "payload": {
                    "speaker": speaker,
                    "speaker_label": _speaker_label_for(session.mode.value, speaker),
                    "text": text,
                },
            },
        )


NOISE_UTTERANCES = {
    "the", "a", "an", "uh", "um", "oh", "ah", "hmm", "yeah", "ok",
    "嗯", "啊", "哦", "呃", "唉", "那个", "这个", "好的", "对", "是", "如果",
}


def _is_meaningful_utterance(text: str) -> bool:
    meaningful = "".join(ch for ch in text if ch.isalnum()).lower()
    if len(meaningful) < 2:
        return False
    if meaningful in NOISE_UTTERANCES:
        return False
    return True


def _normalize_for_echo(text: str) -> str:
    return "".join(ch for ch in text if ch.isalnum()).lower()


def _is_acoustic_echo(session_id: str, mic_text: str, window_sec: float = 4.2) -> bool:
    """
    Detects when laptop loudspeakers bleed remote speech into the local mic:
    if a mic ('self') utterance arrives within `window_sec` of a system ('speaker')
    utterance with >= 65% character overlap, suppress the duplicate echo.
    """
    norm_mic = _normalize_for_echo(mic_text)
    if len(norm_mic) < 3:
        return False
    history = recent_speaker_utterances.get(session_id)
    if not history:
        return False

    now = time.monotonic()
    mic_chars = set(norm_mic)
    for ts, norm_spk in list(history):
        if now - ts > window_sec:
            continue
        if norm_mic in norm_spk or norm_spk in norm_mic:
            return True
        spk_chars = set(norm_spk)
        if not spk_chars:
            continue
        overlap = len(mic_chars & spk_chars) / float(max(1, min(len(mic_chars), len(spk_chars))))
        if overlap >= 0.65:
            return True
    return False


def _finalize_recorded_audio(session_id: str) -> float:
    dur = audio_recorder.flush_and_close(session_id)
    sess = session_store.get(session_id)
    if sess and dur > 0:
        sess.has_audio = True
        sess.audio_duration_sec = dur
        session_store.save(sess)
    return dur


async def _handle_pcm_utterance(
    session_id: str, pcm_bytes: bytes, speaker: str, source: str
) -> None:
    session = session_store.get(session_id)
    if not session:
        return
    settings = settings_manager.current
    asr = asr_registry.get(settings)

    async def _bcast(msg: Dict[str, Any]) -> None:
        await hub.broadcast(session_id, msg)

    # Clear live interim bubble for this speaker as utterance finalizes
    await _bcast(
        {
            "type": "transcript_interim",
            "payload": {
                "speaker": speaker,
                "speaker_label": _speaker_label_for(session.mode.value, speaker),
                "text": "",
            },
        }
    )

    try:
        text = await asr.transcribe_pcm16(pcm_bytes, sample_rate=16000)
    except Exception as exc:
        await _bcast(
            {
                "type": "system_notice",
                "payload": {"level": "error", "message": f"语音识别失败: {exc}"},
            }
        )
        return

    text = apply_glossary_corrections(text.strip(), settings.glossary_terms)
    if not _is_meaningful_utterance(text):
        return

    if speaker == "speaker":
        hist = recent_speaker_utterances.setdefault(session_id, deque(maxlen=8))
        hist.append((time.monotonic(), _normalize_for_echo(text)))
    elif speaker == "self" and session_id in active_capturers:
        if _is_acoustic_echo(session_id, text):
            return

    await agent_engine.process_utterance(
        session=session,
        text=text,
        speaker=speaker,
        source=source,
        broadcast=_bcast,
    )


# ---------------- Health & Settings ----------------

@app.get("/api/health")
async def health() -> Dict[str, Any]:
    settings = settings_manager.current
    asr_status = asr_registry.get(settings).status_info()
    sys_audio = check_system_audio_support()
    return {
        "status": "ok",
        "llm_configured": bool(settings.llm_api_key),
        "llm_base_url": settings.llm_base_url,
        "llm_fast_model": settings.llm_fast_model,
        "asr": asr_status,
        "vad": vad_status_info(),
        "system_audio": sys_audio,
    }


@app.get("/api/settings")
async def get_settings() -> Dict[str, Any]:
    settings = settings_manager.current
    return {
        "settings": settings_manager.public_dict(),
        "asr_status": asr_registry.get(settings).status_info(),
        "system_audio": check_system_audio_support(),
    }


@app.put("/api/settings")
async def update_settings(req: SettingsUpdateRequest) -> Dict[str, Any]:
    updated = settings_manager.update(req.model_dump(exclude_none=True))
    return {
        "settings": settings_manager.public_dict(),
        "asr_status": asr_registry.get(updated).status_info(),
        "system_audio": check_system_audio_support(),
    }


@app.post("/api/settings/test-llm")
async def test_llm_connection(req: TestLLMRequest) -> Dict[str, Any]:
    from app.config import AppSettings
    from app.services.llm_client import LLMClient

    current = settings_manager.current
    raw_key = (req.llm_api_key or "").strip()
    # Allow testing directly with saved key when UI input is empty or masked
    effective_key = current.llm_api_key if (not raw_key or "*" in raw_key or "•" in raw_key) else raw_key
    effective_url = (req.llm_base_url or current.llm_base_url).strip()
    effective_model = (req.llm_fast_model or current.llm_fast_model).strip()

    if not effective_key:
        return {"ok": False, "error": "尚未填写 API Key，请先输入后再测试。"}

    temp_settings = AppSettings(
        llm_api_key=effective_key,
        llm_base_url=effective_url,
        llm_fast_model=effective_model,
        llm_deep_model=effective_model,
    )
    client = LLMClient(temp_settings)
    t0 = time.perf_counter()
    try:
        reply = await client.complete_text(
            messages=[{"role": "user", "content": "Reply with OK only."}],
            model=effective_model,
            temperature=0.0,
            max_tokens=8,
        )
        latency_ms = round((time.perf_counter() - t0) * 1000)
        return {
            "ok": True,
            "latency_ms": latency_ms,
            "model": effective_model,
            "reply": reply[:30],
        }
    except Exception as exc:
        msg = str(exc)
        low = msg.lower()
        if "401" in msg or "authentication" in low or "invalid api key" in low:
            hint = "API Key 无效或未启用（401），请核对是否复制完整。"
        elif "402" in msg or "insufficient" in low or "balance" in low or "quota" in low:
            hint = "账号余额或额度不足（402/429），请前往服务商控制台检查余额。"
        elif "404" in msg or "model" in low and "not found" in low:
            hint = f"模型名称「{effective_model}」不存在或 Base URL 路径有误。"
        elif "timeout" in low or "connect" in low or "getaddrinfo" in low:
            hint = f"无法连接到 {effective_url}，请检查网络或代理设置。"
        else:
            hint = f"连接失败：{msg[:160]}"
        return {"ok": False, "error": hint}


@app.get("/api/audio-devices")
async def get_audio_devices() -> Dict[str, Any]:
    return list_audio_devices()


@app.post("/api/asr/download-local")
async def start_local_asr_download() -> Dict[str, Any]:
    return model_download_manager.start()


@app.get("/api/asr/download-status")
async def get_local_asr_download_status() -> Dict[str, Any]:
    return model_download_manager.status()


@app.get("/api/search")
async def search_sessions(q: str = "", limit: int = 20) -> Dict[str, Any]:
    hits = session_store.search_all(q, limit=max(1, min(limit, 50)))
    return {"query": q.strip(), "results": hits}


# ---------------- Folders (for Archive Library Drag-and-Drop) ----------------

@app.get("/api/folders")
async def list_folders() -> List[str]:
    return session_store.list_folders()


@app.post("/api/folders")
async def create_folder(req: CreateFolderRequest) -> List[str]:
    name = req.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="文件夹名称不能为空")
    return session_store.create_folder(name)


@app.delete("/api/folders/{folder_name}")
async def delete_folder(folder_name: str) -> List[str]:
    return session_store.delete_folder(folder_name)


# ---------------- Sessions ----------------

@app.get("/api/sessions")
async def list_sessions() -> List[dict]:
    return session_store.list_summaries()


@app.post("/api/sessions")
async def create_session(req: CreateSessionRequest) -> dict:
    sess = session_store.create(mode=req.mode, title=req.title)
    return sess.model_dump()


@app.get("/api/sessions/{session_id}")
async def get_session(session_id: str) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    return sess.model_dump()


@app.patch("/api/sessions/{session_id}")
async def update_session(session_id: str, req: UpdateSessionRequest) -> dict:
    sess = session_store.update(
        session_id,
        title=req.title,
        folder=req.folder,
        archived=req.archived,
        answer_language=req.answer_language,
    )
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    await hub.broadcast(
        session_id,
        {
            "type": "session_updated",
            "payload": {
                "id": sess.id,
                "title": sess.title,
                "folder": sess.folder,
                "archived": sess.archived,
                "answer_language": sess.answer_language,
            },
        },
    )
    return sess.model_dump()


@app.delete("/api/sessions/{session_id}")
async def delete_session(session_id: str) -> dict:
    cap = active_capturers.pop(session_id, None)
    if cap:
        cap.stop()
    ok = session_store.delete(session_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"deleted": True}


# ---------------- Context Documents (Slides / JD / Resume / Notes) ----------------

@app.post("/api/sessions/{session_id}/documents/text")
async def add_text_document(session_id: str, req: AddTextDocRequest) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    content = req.content.strip()
    if not content:
        raise HTTPException(status_code=400, detail="文档内容不能为空")

    doc = ContextDocument(
        title=req.title.strip() or "未命名资料",
        category=req.category,
        content=content,
        char_count=len(content),
    )
    sess.documents.append(doc)
    session_store.save(sess)
    await hub.broadcast(session_id, {"type": "document_added", "payload": doc.model_dump()})
    return doc.model_dump()


@app.post("/api/sessions/{session_id}/documents/upload")
async def upload_document(
    session_id: str,
    category: DocCategory = Form(DocCategory.NOTES),
    file: UploadFile = File(...),
) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    raw = await file.read()
    try:
        text = parse_file_bytes(file.filename or "doc.txt", raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"文档解析失败: {exc}") from exc

    if not text:
        raise HTTPException(status_code=400, detail="未能从文件中提取到有效文字内容")

    doc = ContextDocument(
        title=file.filename or "上传文档",
        category=category,
        content=text,
        char_count=len(text),
        file_name=file.filename or "document",
        has_file=True,
    )
    session_store.save_doc_file(session_id, doc.id, file.filename or "document", raw)
    sess.documents.append(doc)
    session_store.save(sess)
    await hub.broadcast(session_id, {"type": "document_added", "payload": doc.model_dump()})
    return doc.model_dump()


@app.get("/api/sessions/{session_id}/documents/{doc_id}/file")
async def open_document_file(session_id: str, doc_id: str):
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    path = session_store.find_doc_file(session_id, doc_id)
    if not path or not path.exists():
        raise HTTPException(status_code=404, detail="未找到原始上传文件（可能为直接粘贴的文本资料）")
    doc = next((d for d in sess.documents if d.id == doc_id), None)
    display_name = (doc.file_name or doc.title) if doc else path.name
    ext = path.suffix.lower()
    media_map = {
        ".pdf": "application/pdf",
        ".txt": "text/plain; charset=utf-8",
        ".md": "text/plain; charset=utf-8",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    }
    from urllib.parse import quote

    disposition = "inline" if ext in (".pdf", ".txt", ".md") else "attachment"
    encoded_name = quote(display_name)
    return FileResponse(
        path=str(path),
        media_type=media_map.get(ext, "application/octet-stream"),
        headers={
            "Content-Disposition": f"{disposition}; filename*=UTF-8''{encoded_name}"
        },
    )


@app.delete("/api/sessions/{session_id}/documents/{doc_id}")
async def delete_document(session_id: str, doc_id: str) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    before = len(sess.documents)
    sess.documents = [d for d in sess.documents if d.id != doc_id]
    if len(sess.documents) == before:
        raise HTTPException(status_code=404, detail="Document not found")
    session_store.delete_doc_file(session_id, doc_id)
    session_store.save(sess)
    await hub.broadcast(session_id, {"type": "document_deleted", "payload": {"id": doc_id}})
    return {"deleted": True}


@app.post("/api/sessions/{session_id}/documents/{doc_id}/open-local")
async def open_document_locally(session_id: str, doc_id: str) -> dict:
    """Open the original uploaded file directly with the OS default app (PowerPoint/Word/PDF)."""
    import os
    import subprocess
    import sys

    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    path = session_store.find_doc_file(session_id, doc_id)
    if not path or not path.exists():
        raise HTTPException(
            status_code=404,
            detail="该条资料未保存原文件（可能是旧版本上传或纯文本粘贴），重新上传原文件后即可直接用系统软件打开",
        )
    try:
        if sys.platform == "win32":
            os.startfile(str(path))  # type: ignore[attr-defined]
        elif sys.platform == "darwin":
            subprocess.Popen(["open", str(path)])
        else:
            subprocess.Popen(["xdg-open", str(path)])
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"无法调用系统默认程序打开: {exc}") from exc
    return {"opened": True, "path": path.name}


@app.put("/api/sessions/{session_id}/memo")
async def update_private_memo(session_id: str, req: UpdateMemoRequest) -> dict:
    sess = session_store.save_private_memo(session_id, req.memo)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    await hub.broadcast(session_id, {"type": "memo_updated", "payload": {"memo": sess.private_memo}})
    return {"saved": True, "private_memo": sess.private_memo}


@app.post("/api/sessions/{session_id}/interview/self-intro")
async def interview_self_intro(session_id: str) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    try:
        intro = await agent_engine.generate_self_intro(sess)
        return {"self_intro": intro}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.put("/api/sessions/{session_id}/interview/self-intro")
async def save_interview_self_intro(session_id: str, req: UpdateSelfIntroRequest) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    merged = dict(sess.self_intro or {})
    if req.one_min is not None:
        merged["one_min"] = req.one_min
    if req.three_min is not None:
        merged["three_min"] = req.three_min
    if req.custom_intro is not None:
        merged["custom_intro"] = req.custom_intro
    if req.delivery_tips is not None:
        merged["delivery_tips"] = req.delivery_tips
    sess.self_intro = merged
    session_store.save(sess)
    return {"self_intro": sess.self_intro}


@app.post("/api/sessions/{session_id}/interview/star-cards")
async def interview_star_cards(session_id: str) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    try:
        cards = await agent_engine.generate_star_cards(sess)
        return {"star_cards": cards}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.put("/api/sessions/{session_id}/interview/star-cards")
async def save_interview_star_cards(session_id: str, req: UpdateStarCardsRequest) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    sess.star_cards = req.star_cards
    session_store.save(sess)
    return {"star_cards": sess.star_cards}


@app.post("/api/sessions/{session_id}/interview/mock-question")
async def interview_mock_question(session_id: str) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    try:
        q = await agent_engine.generate_mock_question(sess)
        return q
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/sessions/{session_id}/interview/mock-evaluate")
async def interview_mock_evaluate(session_id: str, req: MockEvaluateRequest) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    if not req.answer.strip():
        raise HTTPException(status_code=400, detail="回答内容不能为空")
    try:
        entry = await agent_engine.evaluate_mock_answer(sess, req.question, req.answer)
        return {"entry": entry}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/sessions/{session_id}/interview-analysis")
async def run_interview_analysis(session_id: str) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    try:
        analysis = await agent_engine.analyze_interview_prep(sess)
        return {"analysis": analysis}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ---------------- Utterance Simulation / Manual Ask / Report ----------------

@app.post("/api/sessions/{session_id}/utterance")
async def simulate_utterance(session_id: str, req: SimulateUtteranceRequest) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")

    async def _bcast(msg: Dict[str, Any]) -> None:
        await hub.broadcast(session_id, msg)

    seg = await agent_engine.process_utterance(
        session=sess,
        text=req.text,
        speaker=req.speaker,
        source="manual",
        broadcast=_bcast,
    )
    return seg.model_dump()


@app.post("/api/sessions/{session_id}/ask")
async def manual_force_answer(session_id: str, req: SimulateUtteranceRequest) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")

    async def _bcast(msg: Dict[str, Any]) -> None:
        await hub.broadcast(session_id, msg)

    card = await agent_engine.stream_answer(
        session=sess,
        question=req.text.strip(),
        related_segment_id=req.related_segment_id,
        broadcast=_bcast,
    )
    return card.model_dump()


@app.put("/api/sessions/{session_id}/notes")
async def update_user_notes(session_id: str, req: UpdateNotesRequest) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    sess.user_notes = req.notes
    session_store.save(sess)
    return {"saved": True, "user_notes": sess.user_notes}


@app.post("/api/sessions/{session_id}/chat")
async def session_ai_chat(session_id: str, req: ChatRequest) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="消息不能为空")

    async def _bcast(msg: Dict[str, Any]) -> None:
        await hub.broadcast(session_id, msg)

    reply = await agent_engine.stream_chat_reply(sess, req.message, _bcast)
    return reply.model_dump()


@app.get("/api/sessions/{session_id}/audio")
async def get_session_audio(session_id: str):
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    audio_recorder.flush_and_close(session_id)
    path = audio_recorder.audio_path(session_id)
    if not path.exists() or path.stat().st_size <= 44:
        raise HTTPException(status_code=404, detail="该会话暂无录音文件")
    return FileResponse(path=str(path), media_type="audio/wav", filename=f"{sess.title}.wav")


@app.post("/api/sessions/{session_id}/audio/import")
async def import_audio_file(session_id: str, file: UploadFile = File(...)) -> dict:
    """
    Imports a local audio recording (.wav natively, or .mp3/.m4a/.ogg/.flac via ffmpeg),
    segments with Silero neural VAD, transcribes offline via local SenseVoice (or configured ASR),
    persists playback WAV, and automatically updates structured course/interview minutes.
    """
    from app.models.schemas import TranscriptSegment

    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")

    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="上传的音频文件为空")

    filename = file.filename or "imported.wav"
    try:
        pcm16 = await asyncio.to_thread(decode_audio_to_16k_mono_pcm16, filename, raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if len(pcm16) < 3200:
        raise HTTPException(status_code=400, detail="音频时长过短，无法识别")

    # Save imported PCM into session's WAV for in-app playback
    audio_recorder.append_pcm16(session_id, pcm16)
    dur = _finalize_recorded_audio(session_id)
    await hub.broadcast(
        session_id,
        {"type": "audio_saved", "payload": {"has_audio": True, "audio_duration_sec": dur}},
    )

    # Segment with Silero VAD and transcribe all speech segments
    speech_chunks = await asyncio.to_thread(segment_audio_pcm16, pcm16)
    settings = settings_manager.current
    asr = asr_registry.get(settings)
    label = _speaker_label_for(sess.mode.value, "speaker")

    added_segments = []
    for chunk in speech_chunks:
        try:
            text = (await asr.transcribe_pcm16(chunk, sample_rate=16000)).strip()
            text = apply_glossary_corrections(text, settings.glossary_terms)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"离线转写失败: {exc}") from exc
        if not _is_meaningful_utterance(text):
            continue
        seg = TranscriptSegment(
            speaker="speaker",
            speaker_label=label,
            text=text,
            source="audio_import",
        )
        sess.transcripts.append(seg)
        added_segments.append(seg)
        await hub.broadcast(session_id, {"type": "transcript_added", "payload": seg.model_dump()})

    session_store.save(sess)

    # Refresh structured minutes automatically in background if LLM is configured
    if added_segments and settings.llm_api_key:
        async def _bcast(msg: Dict[str, Any]) -> None:
            await hub.broadcast(session_id, msg)

        asyncio.create_task(agent_engine._update_summary(sess, _bcast))

    return {
        "imported": True,
        "filename": filename,
        "duration_sec": dur,
        "segments_added": len(added_segments),
    }


@app.post("/api/sessions/{session_id}/report")
async def finish_and_generate_report(session_id: str) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")

    cap = active_capturers.pop(session_id, None)
    if cap:
        cap.stop()

    async def _bcast(msg: Dict[str, Any]) -> None:
        await hub.broadcast(session_id, msg)

    try:
        report = await agent_engine.generate_final_report(sess, _bcast)
        return {"report": report}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.patch("/api/sessions/{session_id}/transcripts/{segment_id}")
async def update_transcript_segment(
    session_id: str, segment_id: str, req: UpdateTranscriptRequest
) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    new_text = req.text.strip()
    if not new_text:
        raise HTTPException(status_code=400, detail="听写文本不能为空")

    target = next((s for s in sess.transcripts if s.id == segment_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Transcript segment not found")

    target.text = new_text
    remove_set = {rid for rid in req.merge_remove_ids if rid and rid != segment_id}
    if remove_set:
        sess.transcripts = [s for s in sess.transcripts if s.id not in remove_set]
        # Re-link answers/critiques attached to collapsed segment IDs back to target
        for ans in sess.answers:
            if ans.related_segment_id in remove_set:
                ans.related_segment_id = segment_id
        for cri in sess.critiques:
            if cri.related_segment_id in remove_set:
                cri.related_segment_id = segment_id

    session_store.save(sess)
    await hub.broadcast(
        session_id,
        {
            "type": "transcript_updated",
            "payload": {
                "segment": target.model_dump(),
                "removed_ids": list(remove_set),
            },
        },
    )
    return {"segment": target.model_dump(), "removed_ids": list(remove_set)}


def _format_srt_ts(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000)))
    hrs = ms_total // 3_600_000
    rem = ms_total % 3_600_000
    mins = rem // 60_000
    rem = rem % 60_000
    secs = rem // 1000
    ms = rem % 1000
    return f"{hrs:02d}:{mins:02d}:{secs:02d},{ms:03d}"


def _parse_iso_ts(raw: str) -> Optional[float]:
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00")).timestamp()
    except Exception:
        return None


def _build_session_export_markdown(sess) -> str:
    mode_cn = "课堂学习" if sess.mode.value == "classroom" else "面试备考"
    lines: List[str] = [
        f"# {sess.title}",
        "",
        f"- **模式**：{mode_cn}",
        f"- **创建时间**：{sess.created_at[:19].replace('T', ' ')}",
    ]
    if sess.folder:
        lines.append(f"- **所属文件夹**：{sess.folder}")
    if sess.summary.current_topic:
        lines.append(f"- **核心主题**：{sess.summary.current_topic}")
    lines.append("")

    if sess.final_report:
        lines.extend(["## 复盘总结", "", sess.final_report.strip(), ""])
    elif sess.summary.notes_markdown:
        lines.extend(["## 课程纪要", "", sess.summary.notes_markdown.strip(), ""])
    elif sess.summary.key_points:
        lines.append("## 核心要点")
        lines.append("")
        for kp in sess.summary.key_points:
            lines.append(f"- {kp}")
        lines.append("")

    if sess.user_notes.strip():
        lines.extend(["## 随堂笔记", "", sess.user_notes.strip(), ""])

    if sess.answers:
        lines.extend(["## 实时问答与提词", ""])
        for idx, ans in enumerate(sess.answers, 1):
            lines.append(f"### Q{idx}: {ans.question}")
            lines.append("")
            lines.append(ans.answer.strip() or "（无内容）")
            if ans.citations:
                lines.append("")
                lines.append(f"> 参考出处：{' · '.join(ans.citations)}")
            lines.append("")

    if sess.transcripts:
        lines.extend(["## 完整听写逐字稿", ""])
        for seg in sess.transcripts:
            hhmm = seg.timestamp[11:19] if len(seg.timestamp) >= 19 else ""
            prefix = f"[{hhmm}] " if hhmm else ""
            lines.append(f"- {prefix}**{seg.speaker_label}**：{seg.text}")
        lines.append("")

    return "\n".join(lines).strip() + "\n"


def _build_session_export_srt(sess) -> str:
    if not sess.transcripts:
        return ""
    base_ts = _parse_iso_ts(sess.transcripts[0].timestamp)
    blocks: List[str] = []
    for idx, seg in enumerate(sess.transcripts, 1):
        cur_ts = _parse_iso_ts(seg.timestamp)
        if base_ts is not None and cur_ts is not None:
            start_s = max(0.0, cur_ts - base_ts)
        else:
            start_s = (idx - 1) * 4.0

        next_ts = (
            _parse_iso_ts(sess.transcripts[idx].timestamp)
            if idx < len(sess.transcripts)
            else None
        )
        if base_ts is not None and next_ts is not None and next_ts > (cur_ts or base_ts):
            end_s = min(start_s + 12.0, next_ts - base_ts)
        else:
            end_s = start_s + max(2.5, min(10.0, len(seg.text) * 0.22))

        if end_s <= start_s:
            end_s = start_s + 2.5

        blocks.append(
            f"{idx}\n{_format_srt_ts(start_s)} --> {_format_srt_ts(end_s)}\n{seg.speaker_label}: {seg.text}"
        )
    return "\n\n".join(blocks) + "\n"


@app.get("/api/sessions/{session_id}/export")
async def export_session_bundle(session_id: str, format: str = "markdown") -> Response:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")

    fmt = format.lower().strip()
    safe_title = "".join(ch if ch not in '<>:"/\\|?*' else "_" for ch in sess.title).strip() or "echomind"
    if fmt in ("md", "markdown"):
        body = _build_session_export_markdown(sess)
        ext = "md"
        media_type = "text/markdown; charset=utf-8"
    elif fmt == "srt":
        body = _build_session_export_srt(sess)
        ext = "srt"
        media_type = "text/plain; charset=utf-8"
    elif fmt == "txt":
        body = "\n".join(
            f"[{seg.timestamp[11:19] if len(seg.timestamp) >= 19 else ''}] {seg.speaker_label}: {seg.text}"
            for seg in sess.transcripts
        )
        ext = "txt"
        media_type = "text/plain; charset=utf-8"
    else:
        raise HTTPException(status_code=400, detail="不支持的导出格式，可选 markdown / srt / txt")

    encoded_name = quote(f"{safe_title}.{ext}")
    return Response(
        content=body.encode("utf-8"),
        media_type=media_type,
        headers={
            "Content-Disposition": f"attachment; filename=\"echomind.{ext}\"; filename*=UTF-8''{encoded_name}"
        },
    )


@app.get("/api/sessions/{session_id}/report/export", response_class=PlainTextResponse)
async def export_report_md(session_id: str) -> str:
    sess = session_store.get(session_id)
    if not sess or not sess.final_report:
        raise HTTPException(status_code=404, detail="尚未生成总结报告")
    return sess.final_report


# ---------------- Windows Native Dual-Track System Audio Control ----------------

@app.post("/api/sessions/{session_id}/system-audio/start")
async def start_system_audio(
    session_id: str,
    include_loopback: bool = True,
    include_mic: bool = True,
) -> dict:
    sess = session_store.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")

    support = check_system_audio_support()
    if not support["available"]:
        raise HTTPException(status_code=400, detail=support["hint"])

    if session_id in active_capturers:
        active_capturers[session_id].stop()

    loop = asyncio.get_running_loop()
    settings = settings_manager.current

    async def _on_utt(pcm_bytes: bytes, speaker_role: str) -> None:
        source = "system_audio" if speaker_role == "speaker" else "mic"
        await _handle_pcm_utterance(session_id, pcm_bytes, speaker_role, source)

    async def _on_interim(pcm_bytes: bytes, speaker_role: str) -> None:
        await _handle_pcm_interim(session_id, pcm_bytes, speaker_role)

    async def _on_level(rms: float, speaker_role: str) -> None:
        await hub.broadcast(
            session_id,
            {"type": "audio_level", "payload": {"rms": rms, "speaker": speaker_role}},
        )

    async def _on_error(_speaker_role: str, message: str) -> None:
        await hub.broadcast(
            session_id,
            {"type": "system_notice", "payload": {"level": "warning", "message": message}},
        )

    capturer = WindowsDualTrackCapturer(
        loop=loop,
        on_utterance=_on_utt,
        on_interim=_on_interim,
        on_level=_on_level,
        on_raw_pcm=lambda pcm, role: audio_recorder.append_dual_track(session_id, pcm, role),
        on_error=_on_error,
        rms_threshold=settings.vad_rms_threshold,
        silence_ms=settings.vad_silence_ms,
    )
    capturer.start(
        include_loopback=include_loopback,
        include_mic=include_mic,
        loopback_device_name=settings.audio_loopback_device,
        mic_device_name=settings.audio_mic_device,
    )
    active_capturers[session_id] = capturer
    await hub.broadcast(
        session_id,
        {
            "type": "system_notice",
            "payload": {"level": "info", "message": "已开启 Windows 双轨采集并自动储存录音"},
        },
    )
    return {"started": True}


@app.post("/api/sessions/{session_id}/system-audio/stop")
async def stop_system_audio(session_id: str) -> dict:
    cap = active_capturers.pop(session_id, None)
    if cap:
        cap.stop()
    dur = _finalize_recorded_audio(session_id)
    if dur > 0:
        await hub.broadcast(
            session_id,
            {"type": "audio_saved", "payload": {"has_audio": True, "audio_duration_sec": dur}},
        )
    return {"stopped": True, "audio_duration_sec": dur}


# ---------------- WebSocket Endpoint (Realtime Push + Browser PCM Audio Stream) ----------------

@app.websocket("/ws/session/{session_id}")
async def session_ws(ws: WebSocket, session_id: str) -> None:
    sess = session_store.get(session_id)
    if not sess:
        await ws.close(code=4004)
        return

    await hub.connect(session_id, ws)
    settings = settings_manager.current
    segmenter = UtteranceSegmenter(
        sample_rate=16000,
        rms_threshold=settings.vad_rms_threshold,
        silence_ms=settings.vad_silence_ms,
    )
    browser_speaker_role = "speaker"

    try:
        # Send full state snapshot on connect
        await ws.send_json({"type": "state_snapshot", "payload": sess.model_dump()})

        while True:
            message = await ws.receive()
            if message.get("type") == "websocket.disconnect":
                break

            if message.get("bytes") is not None:
                pcm_chunk: bytes = message["bytes"]
                audio_recorder.append_pcm16(session_id, pcm_chunk)
                utterances, interim, rms = segmenter.push_pcm16_streaming(pcm_chunk)
                if interim is not None:
                    asyncio.create_task(
                        _handle_pcm_interim(session_id, interim, browser_speaker_role)
                    )
                if utterances:
                    for utt in utterances:
                        asyncio.create_task(
                            _handle_pcm_utterance(
                                session_id, utt, browser_speaker_role, "asr"
                            )
                        )
            elif message.get("text") is not None:
                try:
                    data = json.loads(message["text"])
                except json.JSONDecodeError:
                    continue
                msg_type = data.get("type")
                if msg_type == "set_audio_speaker":
                    role = data.get("speaker", "speaker")
                    browser_speaker_role = "self" if role == "self" else "speaker"
                elif msg_type == "flush_audio":
                    tail = segmenter.flush()
                    if tail:
                        asyncio.create_task(
                            _handle_pcm_utterance(
                                session_id, tail, browser_speaker_role, "asr"
                            )
                        )
                    dur = _finalize_recorded_audio(session_id)
                    if dur > 0:
                        await hub.broadcast(
                            session_id,
                            {
                                "type": "audio_saved",
                                "payload": {"has_audio": True, "audio_duration_sec": dur},
                            },
                        )
                elif msg_type == "ping":
                    await ws.send_json({"type": "pong", "payload": {}})
    except WebSocketDisconnect:
        pass
    finally:
        _finalize_recorded_audio(session_id)
        hub.disconnect(session_id, ws)


# ---------------- Standalone Built Frontend Serving ----------------

_FRONTEND_DIST = FRONTEND_DIST_DIR.resolve()


@app.get("/{full_path:path}")
async def serve_spa(full_path: str):
    if full_path.startswith("api/") or full_path.startswith("ws/"):
        raise HTTPException(status_code=404, detail="Not Found")
    if not _FRONTEND_DIST.exists():
        return PlainTextResponse(
            "EchoMind frontend build not found. Run `npm --prefix frontend run build` first.",
            status_code=404,
        )
    if full_path:
        candidate = (_FRONTEND_DIST / full_path).resolve()
        try:
            candidate.relative_to(_FRONTEND_DIST)
        except ValueError:
            raise HTTPException(status_code=403, detail="Forbidden")
        if candidate.is_file():
            return FileResponse(str(candidate))
    index_file = _FRONTEND_DIST / "index.html"
    if index_file.is_file():
        return FileResponse(str(index_file))
    raise HTTPException(status_code=404, detail="index.html not found")
