import type { InterviewProfile, MobileSession, MobileSettings } from '../types';

const SETTINGS_KEY = 'echomind_mobile_settings_v1';
const SESSIONS_KEY = 'echomind_mobile_sessions_v1';
const INTERVIEW_KEY = 'echomind_mobile_interview_v1';

export const DEFAULT_SETTINGS: MobileSettings = {
  llmApiKey: '',
  llmBaseUrl: 'https://api.deepseek.com',
  llmModel: 'deepseek-chat',
  asrMode: 'web_speech',
  asrApiKey: '',
  asrBaseUrl: 'https://api.siliconflow.cn/v1',
  asrModel: 'FunAudioLLM/SenseVoiceSmall',
  asrLanguage: 'zh-CN',
  glossaryTerms: '',
};

export const DEFAULT_INTERVIEW_PROFILE: InterviewProfile = {
  jd: '',
  resume: '',
  selfIntro: '',
  privateMemo: '',
  starCards: [],
  answerLanguage: 'zh',
  mockHistory: [],
};

export function uid(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function loadSettings(): MobileSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: MobileSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadInterviewProfile(): InterviewProfile {
  try {
    const raw = localStorage.getItem(INTERVIEW_KEY);
    if (!raw) return { ...DEFAULT_INTERVIEW_PROFILE };
    return { ...DEFAULT_INTERVIEW_PROFILE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_INTERVIEW_PROFILE };
  }
}

export function saveInterviewProfile(profile: InterviewProfile): void {
  localStorage.setItem(INTERVIEW_KEY, JSON.stringify(profile));
}

export function createNewSession(mode: 'classroom' | 'interview' = 'classroom', title?: string): MobileSession {
  const now = new Date();
  const stamp = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return {
    id: uid(),
    title: title || (mode === 'classroom' ? `课堂听写 ${stamp}` : `面试记录 ${stamp}`),
    mode,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    transcripts: [],
    answers: [],
    notes: '',
    minutesMarkdown: '',
    finalReport: '',
  };
}

export function loadSessions(): MobileSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [createNewSession('classroom')];
    const parsed = JSON.parse(raw) as MobileSession[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [createNewSession('classroom')];
  } catch {
    return [createNewSession('classroom')];
  }
}

export function saveSessions(sessions: MobileSession[]): void {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
}

export function buildSessionMarkdown(sess: MobileSession): string {
  const lines: string[] = [
    `# ${sess.title}`,
    '',
    `- **模式**：${sess.mode === 'classroom' ? '课堂学习' : '面试备考'}`,
    `- **时间**：${new Date(sess.createdAt).toLocaleString()}`,
    '',
  ];
  if (sess.finalReport.trim()) {
    lines.push('## 复盘总结', '', sess.finalReport.trim(), '');
  } else if (sess.minutesMarkdown.trim()) {
    lines.push('## 实时课程纪要', '', sess.minutesMarkdown.trim(), '');
  }
  if (sess.notes.trim()) {
    lines.push('## 随堂笔记', '', sess.notes.trim(), '');
  }
  if (sess.answers.length > 0) {
    lines.push('## 实时问答 / 提词', '');
    sess.answers.forEach((a, i) => {
      lines.push(`### Q${i + 1}: ${a.question}`, '', a.answer.trim() || '（无内容）', '');
    });
  }
  if (sess.transcripts.length > 0) {
    lines.push('## 完整听写逐字稿', '');
    sess.transcripts.forEach((t) => {
      const hhmm = new Date(t.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      lines.push(`- [${hhmm}] ${t.speaker === 'self' ? '**我**：' : ''}${t.text}`);
    });
    lines.push('');
  }
  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/markdown;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
