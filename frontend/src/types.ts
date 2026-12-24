export type SessionMode = 'classroom' | 'interview';
export type WindowMode = 'classroom' | 'classroom_mini' | 'interview';
export type NavSection = 'classroom' | 'interview' | 'materials' | 'history';
export type DocCategory = 'slides' | 'jd' | 'resume' | 'notes';

export interface ContextDocument {
  id: string;
  title: string;
  category: DocCategory;
  content: string;
  char_count: number;
  file_name?: string | null;
  has_file?: boolean;
  created_at: string;
}

export interface TranscriptSegment {
  id: string;
  speaker: 'speaker' | 'self';
  speaker_label: string;
  text: string;
  timestamp: string;
  source: string;
}

export interface InterimTranscript {
  speaker: 'speaker' | 'self';
  speaker_label: string;
  text: string;
}

export interface AnswerCard {
  id: string;
  question: string;
  answer: string;
  status: 'streaming' | 'done' | 'error';
  related_segment_id?: string | null;
  citations?: string[];
  created_at: string;
}

export interface CritiqueCard {
  id: string;
  card_type: 'critique' | 'followup';
  title: string;
  analysis: string;
  suggested_question: string;
  related_segment_id?: string | null;
  created_at: string;
}

export interface SummaryState {
  rolling_memory: string;
  key_points: string[];
  notes_markdown?: string;
  current_topic: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface InterviewAnalysis {
  match_score: number;
  match_summary: string;
  strengths: string[];
  gaps: { gap: string; advice: string }[];
  predicted_questions: { category: string; question: string; key_points: string }[];
  resume_deep_dives: { topic: string; likely_followup: string; defense_tip: string }[];
  reverse_questions: string[];
}

export interface SelfIntroResult {
  one_min?: string;
  three_min?: string;
  custom_intro?: string;
  delivery_tips?: string[];
}

export interface StarCardItem {
  project: string;
  tag: string;
  situation: string;
  task: string;
  action: string;
  result: string;
  source?: 'ai' | 'manual';
}

export interface MockHistoryEntry {
  id: string;
  question: string;
  answer: string;
  score: number;
  highlights: string[];
  weaknesses: string[];
  better_version: string;
  created_at: string;
}

export interface SessionState {
  id: string;
  title: string;
  mode: SessionMode;
  created_at: string;
  is_active: boolean;
  archived?: boolean;
  folder?: string;
  answer_language?: 'zh' | 'en';
  documents: ContextDocument[];
  transcripts: TranscriptSegment[];
  answers: AnswerCard[];
  critiques: CritiqueCard[];
  summary: SummaryState;
  user_notes?: string;
  private_memo?: string;
  chat_messages?: ChatMessage[];
  interview_analysis?: InterviewAnalysis | null;
  self_intro?: SelfIntroResult | null;
  star_cards?: StarCardItem[];
  mock_history?: MockHistoryEntry[];
  has_audio?: boolean;
  audio_duration_sec?: number;
  final_report?: string | null;
}

export interface SessionDocPreview {
  id: string;
  title: string;
  category: DocCategory;
  char_count: number;
  has_file?: boolean;
}

export interface SessionSummaryItem {
  id: string;
  title: string;
  mode: SessionMode;
  created_at: string;
  is_active: boolean;
  archived?: boolean;
  folder?: string;
  transcript_count: number;
  answer_count: number;
  critique_count?: number;
  document_count?: number;
  documents_preview?: SessionDocPreview[];
  current_topic?: string;
  rolling_memory?: string;
  has_audio?: boolean;
  audio_duration_sec?: number;
  has_report: boolean;
}

export interface AppSettings {
  llm_api_key: string;
  llm_api_key_configured?: boolean;
  llm_base_url: string;
  llm_fast_model: string;
  llm_deep_model: string;
  asr_provider: 'local_sherpa' | 'cloud_whisper' | 'mock';
  sherpa_model_dir: string;
  asr_api_key: string;
  asr_api_key_configured?: boolean;
  asr_api_base_url: string;
  asr_api_model: string;
  question_sensitivity: number;
  critique_sensitivity: number;
  summary_interval_utterances: number;
  vad_rms_threshold: number;
  vad_silence_ms: number;
  audio_loopback_device?: string;
  audio_mic_device?: string;
  interview_capture_mic?: boolean;
  glossary_terms?: string;
}

export interface SearchHit {
  session_id: string;
  title: string;
  mode: SessionMode;
  archived: boolean;
  folder: string;
  created_at: string;
  match_field: string;
  match_count: number;
  snippet: string;
}

export interface AudioDeviceItem {
  index: number;
  name: string;
  is_default: boolean;
}

export interface AudioDevicesResponse {
  available: boolean;
  speakers: AudioDeviceItem[];
  mics: AudioDeviceItem[];
  hint: string;
}

export interface HotkeyMap {
  toggle_hud: string;
  answer_latest: string;
  toggle_record: string;
  toggle_memo: string;
  toggle_focus: string;
  toggle_lang: string;
  scroll_up: string;
  scroll_down: string;
}

export interface StatusBundle {
  settings: AppSettings;
  asr_status: {
    provider: string;
    name: string;
    ready: boolean;
    hint: string;
  };
  system_audio: {
    available: boolean;
    hint: string;
  };
}

export interface SystemNotice {
  id: string;
  level: 'info' | 'warning' | 'error';
  message: string;
}

declare global {
  interface Window {
    electronAPI?: {
      setWindowMode: (mode: WindowMode) => void;
      toggleMemoWindow: (sessionId: string) => void;
      closeMemoWindow: () => void;
      resizeMemoWindow?: (width: number, height: number) => void;
      setAlwaysOnTop: (flag: boolean) => void;
      minimizeWindow: () => void;
      toggleMaximizeWindow: () => void;
      closeWindow: () => void;
      onMaximizedChanged?: (cb: (isMax: boolean) => void) => () => void;
      onHotkey?: (cb: (action: string) => void) => () => void;
      getHotkeys?: () => Promise<{ hotkeys: HotkeyMap; defaults: HotkeyMap }>;
      setHotkeys?: (map: Partial<HotkeyMap>) => Promise<{
        ok: boolean;
        hotkeys: HotkeyMap;
        failed: { action: string; accelerator: string }[];
      }>;
      resetHotkeys?: () => Promise<{
        ok: boolean;
        hotkeys: HotkeyMap;
        failed: { action: string; accelerator: string }[];
      }>;
      onHotkeysUpdated?: (cb: (map: HotkeyMap) => void) => () => void;
      isDesktop: boolean;
    };
    documentPictureInPicture?: {
      requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
      window: Window | null;
    };
  }
}
