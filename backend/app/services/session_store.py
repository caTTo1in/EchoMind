from __future__ import annotations

import json
import re
import shutil
from pathlib import Path
from typing import Dict, List, Optional

from app.config import DATA_DIR
from app.models.schemas import SessionMode, SessionState
from app.services.audio_recorder import audio_recorder

FOLDERS_PATH = DATA_DIR.parent / "folders.json"
GLOBAL_MEMO_PATH = DATA_DIR.parent / "private_memo.txt"


def _safe_filename(name: str) -> str:
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip()
    return cleaned or "file.bin"


class SessionStore:
    def __init__(self) -> None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        self._sessions: Dict[str, SessionState] = {}
        self._folders: List[str] = []
        self._load_folders()
        self._load_existing()

    def _load_folders(self) -> None:
        if FOLDERS_PATH.exists():
            try:
                data = json.loads(FOLDERS_PATH.read_text(encoding="utf-8"))
                if isinstance(data, list):
                    self._folders = [str(x).strip() for x in data if str(x).strip()]
            except Exception:
                self._folders = []

    def _save_folders(self) -> None:
        FOLDERS_PATH.parent.mkdir(parents=True, exist_ok=True)
        FOLDERS_PATH.write_text(
            json.dumps(self._folders, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    def list_folders(self) -> List[str]:
        return list(self._folders)

    def create_folder(self, name: str) -> List[str]:
        cleaned = name.strip()
        if cleaned and cleaned not in self._folders:
            self._folders.append(cleaned)
            self._save_folders()
        return list(self._folders)

    def delete_folder(self, name: str) -> List[str]:
        if name in self._folders:
            self._folders.remove(name)
            self._save_folders()
        for sess in self._sessions.values():
            if sess.folder == name:
                sess.folder = ""
                self.save(sess)
        return list(self._folders)

    def _load_existing(self) -> None:
        for path in sorted(DATA_DIR.glob("*.json"), reverse=True)[:50]:
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
                sess = SessionState(**data)
                if sess.final_report and not sess.archived:
                    sess.archived = True
                self._sessions[sess.id] = sess
                if sess.folder and sess.folder not in self._folders:
                    self._folders.append(sess.folder)
            except Exception:
                continue

    def create(self, mode: SessionMode, title: Optional[str] = None) -> SessionState:
        default_title = "课堂实时助手" if mode == SessionMode.CLASSROOM else "面试实时助手"
        memo = ""
        if mode == SessionMode.INTERVIEW and GLOBAL_MEMO_PATH.exists():
            try:
                memo = GLOBAL_MEMO_PATH.read_text(encoding="utf-8")
            except Exception:
                memo = ""
        sess = SessionState(mode=mode, title=title or default_title, private_memo=memo)
        self._sessions[sess.id] = sess
        self.save(sess)
        return sess

    def save_private_memo(self, session_id: str, memo: str) -> Optional[SessionState]:
        sess = self._sessions.get(session_id)
        if not sess:
            return None
        sess.private_memo = memo
        self.save(sess)
        try:
            GLOBAL_MEMO_PATH.parent.mkdir(parents=True, exist_ok=True)
            GLOBAL_MEMO_PATH.write_text(memo, encoding="utf-8")
        except Exception:
            pass
        return sess

    def get(self, session_id: str) -> Optional[SessionState]:
        return self._sessions.get(session_id)

    def list_summaries(self) -> List[dict]:
        items = sorted(
            self._sessions.values(), key=lambda s: s.created_at, reverse=True
        )
        return [
            {
                "id": s.id,
                "title": s.title,
                "mode": s.mode.value,
                "created_at": s.created_at,
                "is_active": s.is_active,
                "archived": bool(s.archived or s.final_report),
                "folder": s.folder,
                "transcript_count": len(s.transcripts),
                "answer_count": len(s.answers),
                "critique_count": len(s.critiques),
                "document_count": len(s.documents),
                "documents_preview": [
                    {
                        "id": d.id,
                        "title": d.title,
                        "category": d.category.value,
                        "char_count": d.char_count,
                        "has_file": d.has_file,
                    }
                    for d in s.documents
                ],
                "current_topic": s.summary.current_topic,
                "rolling_memory": s.summary.rolling_memory,
                "has_audio": s.has_audio or audio_recorder.duration_seconds(s.id) > 0,
                "audio_duration_sec": s.audio_duration_sec or audio_recorder.duration_seconds(s.id),
                "has_report": bool(s.final_report),
            }
            for s in items
        ]

    def update(
        self,
        session_id: str,
        title: Optional[str] = None,
        folder: Optional[str] = None,
        archived: Optional[bool] = None,
        answer_language: Optional[str] = None,
    ) -> Optional[SessionState]:
        sess = self._sessions.get(session_id)
        if not sess:
            return None
        if title is not None and title.strip():
            sess.title = title.strip()
        if folder is not None:
            cleaned_folder = folder.strip()
            sess.folder = cleaned_folder
            if cleaned_folder and cleaned_folder not in self._folders:
                self._folders.append(cleaned_folder)
                self._save_folders()
        if archived is not None:
            sess.archived = archived
        if answer_language is not None:
            sess.answer_language = "en" if answer_language.lower() == "en" else "zh"
        self.save(sess)
        return sess

    def files_dir(self, session_id: str) -> Path:
        return DATA_DIR / f"{session_id}_files"

    def save_doc_file(self, session_id: str, doc_id: str, filename: str, raw: bytes) -> Path:
        fdir = self.files_dir(session_id)
        fdir.mkdir(parents=True, exist_ok=True)
        path = fdir / f"{doc_id}_{_safe_filename(filename)}"
        path.write_bytes(raw)
        return path

    def find_doc_file(self, session_id: str, doc_id: str) -> Optional[Path]:
        fdir = self.files_dir(session_id)
        if not fdir.exists():
            return None
        matches = list(fdir.glob(f"{doc_id}_*"))
        return matches[0] if matches else None

    def delete_doc_file(self, session_id: str, doc_id: str) -> None:
        path = self.find_doc_file(session_id, doc_id)
        if path and path.exists():
            path.unlink(missing_ok=True)

    def save(self, session: SessionState) -> None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        path = DATA_DIR / f"{session.id}.json"
        path.write_text(
            session.model_dump_json(indent=2),
            encoding="utf-8",
        )
        if session.final_report:
            report_path = DATA_DIR / f"{session.id}_report.md"
            report_path.write_text(session.final_report, encoding="utf-8")

    def delete(self, session_id: str) -> bool:
        removed = self._sessions.pop(session_id, None) is not None
        audio_recorder.delete(session_id)
        json_path = DATA_DIR / f"{session_id}.json"
        md_path = DATA_DIR / f"{session_id}_report.md"
        fdir = self.files_dir(session_id)
        if json_path.exists():
            json_path.unlink(missing_ok=True)
        if md_path.exists():
            md_path.unlink(missing_ok=True)
        if fdir.exists():
            shutil.rmtree(fdir, ignore_errors=True)
        return removed

    def search_all(self, query: str, limit: int = 20) -> List[dict]:
        """
        Cross-session full-text search across titles, transcripts, notes,
        live minutes, final reports, AI answers, and uploaded documents.
        """
        q = (query or "").strip()
        if not q:
            return []
        q_low = q.lower()

        def _extract_snippet(text: str, radius: int = 42) -> str:
            flat = " ".join(text.split())
            idx = flat.lower().find(q_low)
            if idx < 0:
                return flat[:90]
            start = max(0, idx - radius)
            end = min(len(flat), idx + len(q) + radius)
            prefix = "…" if start > 0 else ""
            suffix = "…" if end < len(flat) else ""
            return f"{prefix}{flat[start:end]}{suffix}"

        results: List[tuple] = []
        sessions = sorted(
            self._sessions.values(), key=lambda s: s.created_at, reverse=True
        )
        for sess in sessions:
            is_archived = bool(sess.archived or sess.final_report)
            candidates: List[tuple] = []

            if q_low in sess.title.lower():
                candidates.append((100, "标题", sess.title))
            if sess.summary.current_topic and q_low in sess.summary.current_topic.lower():
                candidates.append((90, "当前主题", sess.summary.current_topic))
            if sess.user_notes and q_low in sess.user_notes.lower():
                candidates.append((85, "随堂笔记", _extract_snippet(sess.user_notes)))
            if sess.final_report and q_low in sess.final_report.lower():
                candidates.append((82, "复盘总结", _extract_snippet(sess.final_report)))
            if sess.summary.notes_markdown and q_low in sess.summary.notes_markdown.lower():
                candidates.append((80, "实时纪要", _extract_snippet(sess.summary.notes_markdown)))

            for seg in sess.transcripts:
                if q_low in seg.text.lower():
                    candidates.append((78, "听写原文", _extract_snippet(seg.text)))
                    break

            for ans in sess.answers:
                combined = f"{ans.question} {ans.answer}"
                if q_low in combined.lower():
                    candidates.append((74, "AI 回答", _extract_snippet(combined)))
                    break

            for doc in sess.documents:
                if q_low in doc.title.lower() or q_low in doc.content.lower():
                    text_src = doc.content if q_low in doc.content.lower() else doc.title
                    candidates.append((70, f"资料 · {doc.title}", _extract_snippet(text_src)))
                    break

            if not candidates:
                continue

            candidates.sort(key=lambda c: c[0], reverse=True)
            top_score, match_field, snippet = candidates[0]
            results.append(
                (
                    top_score,
                    len(candidates),
                    {
                        "session_id": sess.id,
                        "title": sess.title,
                        "mode": sess.mode.value,
                        "archived": is_archived,
                        "folder": sess.folder,
                        "created_at": sess.created_at,
                        "match_field": match_field,
                        "match_count": len(candidates),
                        "snippet": snippet,
                    },
                )
            )

        results.sort(key=lambda item: (item[0], item[1]), reverse=True)
        return [item[2] for item in results[:limit]]


session_store = SessionStore()
