import type {
  AppSettings,
  AudioDevicesResponse,
  ContextDocument,
  DocCategory,
  InterviewAnalysis,
  MockHistoryEntry,
  SearchHit,
  SelfIntroResult,
  SessionMode,
  SessionState,
  SessionSummaryItem,
  StarCardItem,
  StatusBundle,
  TranscriptSegment,
} from '../types';

const API_BASE = '/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(`${API_BASE}${path}`, init);
  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const body = await resp.json();
      detail = body.detail || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return resp.json() as Promise<T>;
}

export const api = {
  getSettings(): Promise<StatusBundle> {
    return request<StatusBundle>('/settings');
  },

  updateSettings(patch: Partial<AppSettings>): Promise<StatusBundle> {
    return request<StatusBundle>('/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  },

  testLlm(payload: {
    llm_api_key?: string;
    llm_base_url?: string;
    llm_fast_model?: string;
  }): Promise<{ ok: boolean; latency_ms?: number; model?: string; reply?: string; error?: string }> {
    return request('/settings/test-llm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  listSessions(): Promise<SessionSummaryItem[]> {
    return request<SessionSummaryItem[]>('/sessions');
  },

  createSession(mode: SessionMode, title?: string): Promise<SessionState> {
    return request<SessionState>('/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, title }),
    });
  },

  getSession(sessionId: string): Promise<SessionState> {
    return request<SessionState>(`/sessions/${sessionId}`);
  },

  listFolders(): Promise<string[]> {
    return request<string[]>('/folders');
  },

  createFolder(name: string): Promise<string[]> {
    return request<string[]>('/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
  },

  deleteFolder(name: string): Promise<string[]> {
    return request<string[]>(`/folders/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    });
  },

  updateSession(
    sessionId: string,
    patch: { title?: string; folder?: string; archived?: boolean; answer_language?: 'zh' | 'en' },
  ): Promise<SessionState> {
    return request<SessionState>(`/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  },

  renameSession(sessionId: string, title: string): Promise<SessionState> {
    return this.updateSession(sessionId, { title });
  },

  docFileUrl(sessionId: string, docId: string): string {
    return `${API_BASE}/sessions/${sessionId}/documents/${docId}/file`;
  },

  openDocumentLocal(sessionId: string, docId: string): Promise<{ opened: boolean; path: string }> {
    return request<{ opened: boolean; path: string }>(
      `/sessions/${sessionId}/documents/${docId}/open-local`,
      { method: 'POST' },
    );
  },

  updateMemo(sessionId: string, memo: string): Promise<{ saved: boolean; private_memo: string }> {
    return request<{ saved: boolean; private_memo: string }>(`/sessions/${sessionId}/memo`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memo }),
    });
  },

  generateSelfIntro(sessionId: string): Promise<{ self_intro: SelfIntroResult }> {
    return request<{ self_intro: SelfIntroResult }>(`/sessions/${sessionId}/interview/self-intro`, {
      method: 'POST',
    });
  },

  saveSelfIntro(
    sessionId: string,
    patch: Partial<SelfIntroResult>,
  ): Promise<{ self_intro: SelfIntroResult }> {
    return request<{ self_intro: SelfIntroResult }>(`/sessions/${sessionId}/interview/self-intro`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  },

  generateStarCards(sessionId: string): Promise<{ star_cards: StarCardItem[] }> {
    return request<{ star_cards: StarCardItem[] }>(`/sessions/${sessionId}/interview/star-cards`, {
      method: 'POST',
    });
  },

  saveStarCards(
    sessionId: string,
    star_cards: StarCardItem[],
  ): Promise<{ star_cards: StarCardItem[] }> {
    return request<{ star_cards: StarCardItem[] }>(`/sessions/${sessionId}/interview/star-cards`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ star_cards }),
    });
  },

  generateMockQuestion(
    sessionId: string,
  ): Promise<{ category: string; question: string; hint: string }> {
    return request<{ category: string; question: string; hint: string }>(
      `/sessions/${sessionId}/interview/mock-question`,
      { method: 'POST' },
    );
  },

  evaluateMockAnswer(
    sessionId: string,
    question: string,
    answer: string,
  ): Promise<{ entry: MockHistoryEntry }> {
    return request<{ entry: MockHistoryEntry }>(`/sessions/${sessionId}/interview/mock-evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, answer }),
    });
  },

  runInterviewAnalysis(sessionId: string): Promise<{ analysis: InterviewAnalysis }> {
    return request<{ analysis: InterviewAnalysis }>(`/sessions/${sessionId}/interview-analysis`, {
      method: 'POST',
    });
  },

  deleteSession(sessionId: string): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(`/sessions/${sessionId}`, {
      method: 'DELETE',
    });
  },

  addTextDocument(
    sessionId: string,
    title: string,
    category: DocCategory,
    content: string,
  ): Promise<ContextDocument> {
    return request<ContextDocument>(`/sessions/${sessionId}/documents/text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, category, content }),
    });
  },

  async uploadDocument(
    sessionId: string,
    category: DocCategory,
    file: File,
  ): Promise<ContextDocument> {
    const form = new FormData();
    form.append('category', category);
    form.append('file', file);
    return request<ContextDocument>(`/sessions/${sessionId}/documents/upload`, {
      method: 'POST',
      body: form,
    });
  },

  deleteDocument(sessionId: string, docId: string): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(`/sessions/${sessionId}/documents/${docId}`, {
      method: 'DELETE',
    });
  },

  sendUtterance(sessionId: string, text: string, speaker: 'speaker' | 'self' = 'speaker') {
    return request(`/sessions/${sessionId}/utterance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, speaker }),
    });
  },

  forceAsk(sessionId: string, text: string, relatedSegmentId?: string | null) {
    return request(`/sessions/${sessionId}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        speaker: 'speaker',
        related_segment_id: relatedSegmentId || null,
      }),
    });
  },

  updateNotes(sessionId: string, notes: string): Promise<{ saved: boolean; user_notes: string }> {
    return request<{ saved: boolean; user_notes: string }>(`/sessions/${sessionId}/notes`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes }),
    });
  },

  sendChat(sessionId: string, message: string) {
    return request(`/sessions/${sessionId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
  },

  audioUrl(sessionId: string, cacheBust?: number): string {
    return `${API_BASE}/sessions/${sessionId}/audio${cacheBust ? `?v=${cacheBust}` : ''}`;
  },

  exportSessionUrl(sessionId: string, format: 'markdown' | 'srt' | 'txt' = 'markdown'): string {
    return `${API_BASE}/sessions/${sessionId}/export?format=${format}`;
  },

  updateTranscriptSegment(
    sessionId: string,
    segmentId: string,
    text: string,
    mergeRemoveIds: string[] = [],
  ): Promise<{ segment: TranscriptSegment; removed_ids: string[] }> {
    return request(`/sessions/${sessionId}/transcripts/${segmentId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, merge_remove_ids: mergeRemoveIds }),
    });
  },

  searchSessions(query: string, limit = 20): Promise<{ query: string; results: SearchHit[] }> {
    return request(`/search?q=${encodeURIComponent(query)}&limit=${limit}`);
  },

  getAudioDevices(): Promise<AudioDevicesResponse> {
    return request<AudioDevicesResponse>('/audio-devices');
  },

  startLocalAsrDownload(): Promise<{
    status: string;
    progress_pct: number;
    downloaded_mb: number;
    total_mb: number;
    current_file: string;
    message: string;
    error: string;
    model_dir: string;
  }> {
    return request('/asr/download-local', { method: 'POST' });
  },

  getLocalAsrDownloadStatus(): Promise<{
    status: string;
    progress_pct: number;
    downloaded_mb: number;
    total_mb: number;
    current_file: string;
    message: string;
    error: string;
    model_dir: string;
  }> {
    return request('/asr/download-status');
  },

  async importAudioFile(
    sessionId: string,
    file: File,
  ): Promise<{ imported: boolean; filename: string; duration_sec: number; segments_added: number }> {
    const form = new FormData();
    form.append('file', file);
    return request(`/sessions/${sessionId}/audio/import`, {
      method: 'POST',
      body: form,
    });
  },

  generateReport(sessionId: string): Promise<{ report: string }> {
    return request<{ report: string }>(`/sessions/${sessionId}/report`, {
      method: 'POST',
    });
  },

  startSystemAudio(sessionId: string, includeLoopback = true, includeMic = true) {
    return request(
      `/sessions/${sessionId}/system-audio/start?include_loopback=${includeLoopback}&include_mic=${includeMic}`,
      { method: 'POST' },
    );
  },

  stopSystemAudio(sessionId: string) {
    return request(`/sessions/${sessionId}/system-audio/stop`, { method: 'POST' });
  },

  wsUrl(sessionId: string): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/session/${sessionId}`;
  },
};
