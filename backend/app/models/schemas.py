from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
import uuid

from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def short_id() -> str:
    return uuid.uuid4().hex[:10]


class SessionMode(str, Enum):
    CLASSROOM = "classroom"
    INTERVIEW = "interview"


class DocCategory(str, Enum):
    SLIDES = "slides"
    JD = "jd"
    RESUME = "resume"
    NOTES = "notes"


class ContextDocument(BaseModel):
    id: str = Field(default_factory=short_id)
    title: str
    category: DocCategory = DocCategory.NOTES
    content: str
    char_count: int = 0
    file_name: Optional[str] = None
    has_file: bool = False
    created_at: str = Field(default_factory=utc_now_iso)


class TranscriptSegment(BaseModel):
    id: str = Field(default_factory=short_id)
    speaker: str = "speaker"  # "speaker" (teacher/interviewer) | "self" (user)
    speaker_label: str = "主讲人"
    text: str
    timestamp: str = Field(default_factory=utc_now_iso)
    source: str = "asr"  # "asr" | "manual" | "system_audio" | "mic"


class AnswerCard(BaseModel):
    id: str = Field(default_factory=short_id)
    question: str
    answer: str = ""
    status: str = "streaming"  # streaming | done | error
    related_segment_id: Optional[str] = None
    citations: List[str] = Field(default_factory=list)
    created_at: str = Field(default_factory=utc_now_iso)


class CritiqueCard(BaseModel):
    id: str = Field(default_factory=short_id)
    card_type: str = "critique"  # classroom: "critique" | interview: "followup"
    title: str
    analysis: str
    suggested_question: str
    related_segment_id: Optional[str] = None
    created_at: str = Field(default_factory=utc_now_iso)


class SummaryState(BaseModel):
    rolling_memory: str = ""
    key_points: List[str] = Field(default_factory=list)
    notes_markdown: str = ""
    current_topic: str = ""
    updated_at: str = Field(default_factory=utc_now_iso)


class ChatMessage(BaseModel):
    id: str = Field(default_factory=short_id)
    role: str  # "user" | "assistant"
    content: str
    created_at: str = Field(default_factory=utc_now_iso)


class SessionState(BaseModel):
    id: str = Field(default_factory=short_id)
    title: str = "新会话"
    mode: SessionMode = SessionMode.CLASSROOM
    created_at: str = Field(default_factory=utc_now_iso)
    is_active: bool = True
    archived: bool = False
    folder: str = ""
    answer_language: str = "zh"  # "zh" | "en"
    documents: List[ContextDocument] = Field(default_factory=list)
    transcripts: List[TranscriptSegment] = Field(default_factory=list)
    answers: List[AnswerCard] = Field(default_factory=list)
    critiques: List[CritiqueCard] = Field(default_factory=list)
    summary: SummaryState = Field(default_factory=SummaryState)
    user_notes: str = ""
    private_memo: str = ""
    chat_messages: List[ChatMessage] = Field(default_factory=list)
    interview_analysis: Optional[Dict[str, Any]] = None
    self_intro: Optional[Dict[str, Any]] = None
    star_cards: List[Dict[str, Any]] = Field(default_factory=list)
    mock_history: List[Dict[str, Any]] = Field(default_factory=list)
    has_audio: bool = False
    audio_duration_sec: float = 0.0
    final_report: Optional[str] = None


class CreateSessionRequest(BaseModel):
    mode: SessionMode = SessionMode.CLASSROOM
    title: Optional[str] = None


class UpdateSessionRequest(BaseModel):
    title: Optional[str] = None
    folder: Optional[str] = None
    archived: Optional[bool] = None
    answer_language: Optional[str] = None


class TestLLMRequest(BaseModel):
    llm_api_key: Optional[str] = None
    llm_base_url: Optional[str] = None
    llm_fast_model: Optional[str] = None


class CreateFolderRequest(BaseModel):
    name: str


class UpdateNotesRequest(BaseModel):
    notes: str


class UpdateMemoRequest(BaseModel):
    memo: str


class UpdateSelfIntroRequest(BaseModel):
    one_min: Optional[str] = None
    three_min: Optional[str] = None
    custom_intro: Optional[str] = None
    delivery_tips: Optional[List[str]] = None


class UpdateStarCardsRequest(BaseModel):
    star_cards: List[Dict[str, Any]]


class MockEvaluateRequest(BaseModel):
    question: str
    answer: str


class ChatRequest(BaseModel):
    message: str


class AddTextDocRequest(BaseModel):
    title: str
    category: DocCategory = DocCategory.NOTES
    content: str


class SimulateUtteranceRequest(BaseModel):
    text: str
    speaker: str = "speaker"  # "speaker" | "self"
    related_segment_id: Optional[str] = None


class UpdateTranscriptRequest(BaseModel):
    text: str
    merge_remove_ids: List[str] = Field(default_factory=list)


class SettingsUpdateRequest(BaseModel):
    llm_api_key: Optional[str] = None
    llm_base_url: Optional[str] = None
    llm_fast_model: Optional[str] = None
    llm_deep_model: Optional[str] = None
    asr_provider: Optional[str] = None
    sherpa_model_dir: Optional[str] = None
    asr_api_key: Optional[str] = None
    asr_api_base_url: Optional[str] = None
    asr_api_model: Optional[str] = None
    question_sensitivity: Optional[float] = None
    critique_sensitivity: Optional[float] = None
    summary_interval_utterances: Optional[int] = None
    audio_loopback_device: Optional[str] = None
    audio_mic_device: Optional[str] = None
    interview_capture_mic: Optional[bool] = None
    glossary_terms: Optional[str] = None
    vad_rms_threshold: Optional[float] = None
    vad_silence_ms: Optional[int] = None


class WSMessage(BaseModel):
    type: str
    payload: Dict[str, Any] = Field(default_factory=dict)
