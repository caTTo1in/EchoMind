import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Mic,
  MonitorSpeaker,
  Send,
  FileCheck2,
  Zap,
  Layers,
  ChevronUp,
  ChevronDown,
  Pin,
  Pencil,
  Check,
  X,
  FolderOpen,
  HelpCircle,
  MessageCircle,
  StickyNote,
  Plus,
  FileAudio,
  Loader2,
  BookOpen,
} from 'lucide-react';
import type {
  AnswerCard,
  CritiqueCard,
  InterimTranscript,
  SessionState,
  StatusBundle,
  TranscriptSegment,
} from '../types';
import { MarkdownLite } from './MarkdownLite';
import { AudioPlayerBar } from './AudioPlayerBar';

interface Props {
  session: SessionState;
  statusBundle: StatusBundle | null;
  interim: InterimTranscript | null;
  recordingSource: 'none' | 'mic' | 'tab' | 'system_dual';
  audioLevel: number;
  audioVersion: number;
  generatingReport: boolean;
  pipActive: boolean;
  onStartCapture: (source: 'mic' | 'tab' | 'system_dual') => void;
  onStopCapture: () => void;
  onSendManual: (text: string, speaker: 'speaker' | 'self') => Promise<void>;
  onForceAnswer: (text: string, relatedSegmentId?: string | null) => Promise<void>;
  onSaveNotes: (notes: string) => Promise<void>;
  onSendChat: (message: string) => Promise<void>;
  onRenameSession: (title: string) => Promise<void>;
  onToggleMiniWindow: () => void;
  onOpenContext?: () => void;
  onImportAudio?: (file: File) => Promise<void>;
  onEditTranscript?: (
    segmentId: string,
    text: string,
    mergeRemoveIds: string[],
  ) => Promise<void>;
  onFinishReport: () => void;
  onViewReport: () => void;
}

interface TranscriptBlock {
  id: string;
  speaker: 'speaker' | 'self';
  startTime: string;
  segmentIds: string[];
  text: string;
  doubts: CritiqueCard[];
  answers: AnswerCard[];
}

const WAVE_BARS = [24, 52, 36, 76, 94, 58, 82, 44, 88, 62, 34, 72, 92, 50, 38, 64];
const SAMPLE_PROMPTS = [
  '同学们思考一下，有效市场假说在信息不对称严重时还成立吗？',
  '其实只要加大缓存容量，高并发系统就一定不会出现数据库雪崩。',
];

/**
 * Merges consecutive utterances into high-density continuous paragraphs (P2 style),
 * breaking cleanly when length >= 150 chars, time gap > 35s, speaker switches,
 * or a segment carries an inline doubt (?) or answer.
 */
function buildTranscriptBlocks(
  transcripts: TranscriptSegment[],
  critiques: CritiqueCard[],
  answers: AnswerCard[],
): { blocks: TranscriptBlock[]; orphanAnswers: AnswerCard[]; orphanDoubts: CritiqueCard[] } {
  const doubtsBySeg = new Map<string, CritiqueCard[]>();
  const orphanDoubts: CritiqueCard[] = [];
  for (const c of critiques) {
    if (c.related_segment_id) {
      const arr = doubtsBySeg.get(c.related_segment_id) || [];
      arr.push(c);
      doubtsBySeg.set(c.related_segment_id, arr);
    } else {
      orphanDoubts.push(c);
    }
  }

  const answersBySeg = new Map<string, AnswerCard[]>();
  const orphanAnswers: AnswerCard[] = [];
  for (const a of answers) {
    if (a.related_segment_id) {
      const arr = answersBySeg.get(a.related_segment_id) || [];
      arr.push(a);
      answersBySeg.set(a.related_segment_id, arr);
    } else {
      orphanAnswers.push(a);
    }
  }

  const blocks: TranscriptBlock[] = [];
  let current: TranscriptBlock | null = null;
  let lastTs = 0;

  for (const seg of transcripts) {
    const segTs = new Date(seg.timestamp).getTime() || 0;
    const segDoubts = doubtsBySeg.get(seg.id) || [];
    const segAnswers = answersBySeg.get(seg.id) || [];

    const shouldStartNew =
      !current ||
      current.speaker !== seg.speaker ||
      current.text.length >= 150 ||
      (lastTs > 0 && segTs - lastTs > 35000) ||
      current.doubts.length > 0 ||
      current.answers.length > 0;

    if (shouldStartNew) {
      current = {
        id: seg.id,
        speaker: seg.speaker,
        startTime: seg.timestamp,
        segmentIds: [seg.id],
        text: seg.text,
        doubts: [...segDoubts],
        answers: [...segAnswers],
      };
      blocks.push(current);
    } else if (current) {
      const needsSpace = /[a-zA-Z0-9]$/.test(current.text) && /^[a-zA-Z0-9]/.test(seg.text);
      current.text += (needsSpace ? ' ' : '') + seg.text;
      current.segmentIds.push(seg.id);
      if (segDoubts.length) current.doubts.push(...segDoubts);
      if (segAnswers.length) current.answers.push(...segAnswers);
    }
    lastTs = segTs;
  }

  // Attach any unlinked doubts/answers to the last block if blocks exist
  if (blocks.length > 0) {
    const lastBlock = blocks[blocks.length - 1];
    if (orphanDoubts.length > 0) {
      lastBlock.doubts.push(...orphanDoubts.splice(0));
    }
    if (orphanAnswers.length > 0) {
      lastBlock.answers.push(...orphanAnswers.splice(0));
    }
  }

  return { blocks, orphanAnswers, orphanDoubts };
}

export const ClassroomView: React.FC<Props> = ({
  session,
  statusBundle,
  interim,
  recordingSource,
  audioLevel,
  audioVersion,
  generatingReport,
  pipActive,
  onStartCapture,
  onStopCapture,
  onSendManual,
  onForceAnswer,
  onSaveNotes,
  onSendChat,
  onRenameSession,
  onToggleMiniWindow,
  onOpenContext,
  onImportAudio,
  onEditTranscript,
  onFinishReport,
  onViewReport,
}) => {
  const [captureMenuOpen, setCaptureMenuOpen] = useState(false);
  const [preferredSource, setPreferredSource] = useState<'mic' | 'tab' | 'system_dual'>('mic');
  const [manualText, setManualText] = useState('');
  const [manualSpeaker, setManualSpeaker] = useState<'speaker' | 'self'>('speaker');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(session.title);

  // Top-right compact panel: "notes" (随堂笔记) | "chat" (AI Chat)
  const [rightTopTab, setRightTopTab] = useState<'notes' | 'chat'>('notes');
  const [notesDraft, setNotesDraft] = useState(session.user_notes || '');
  const [notesSavedHint, setNotesSavedHint] = useState(false);
  const [importingAudio, setImportingAudio] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);

  // Collapsed state for inline answers & expanded state for inline doubts in transcript
  const [collapsedAnswers, setCollapsedAnswers] = useState<Record<string, boolean>>({});
  const [expandedDoubts, setExpandedDoubts] = useState<Record<string, boolean>>({});
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editingBlockText, setEditingBlockText] = useState('');
  const [savingBlockEdit, setSavingBlockEdit] = useState(false);

  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const captureMenuRef = useRef<HTMLDivElement>(null);
  const notesTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setTitleDraft(session.title);
    setEditingTitle(false);
  }, [session.id, session.title]);

  useEffect(() => {
    setNotesDraft(session.user_notes || '');
  }, [session.id]);

  useEffect(() => {
    if (statusBundle?.system_audio.available) {
      setPreferredSource((prev) => (prev === 'mic' ? 'system_dual' : prev));
    }
  }, [statusBundle?.system_audio.available]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session.transcripts.length, session.answers.length, session.critiques.length, interim?.text]);

  useEffect(() => {
    if (rightTopTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [session.chat_messages?.length, rightTopTab]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (captureMenuRef.current && !captureMenuRef.current.contains(e.target as Node)) {
        setCaptureMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const { blocks, orphanAnswers, orphanDoubts } = useMemo(
    () => buildTranscriptBlocks(session.transcripts, session.critiques, session.answers),
    [session.transcripts, session.critiques, session.answers],
  );

  const handleNotesChange = (val: string) => {
    setNotesDraft(val);
    setNotesSavedHint(false);
    if (notesTimerRef.current) window.clearTimeout(notesTimerRef.current);
    notesTimerRef.current = window.setTimeout(async () => {
      await onSaveNotes(val);
      setNotesSavedHint(true);
      setTimeout(() => setNotesSavedHint(false), 1800);
    }, 650);
  };

  const appendToNotes = async (snippet: string) => {
    const next = notesDraft ? `${notesDraft}\n\n${snippet}` : snippet;
    setNotesDraft(next);
    setRightTopTab('notes');
    await onSaveNotes(next);
    setNotesSavedHint(true);
    setTimeout(() => setNotesSavedHint(false), 1800);
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || chatSending) return;
    const msg = chatInput.trim();
    setChatInput('');
    setChatSending(true);
    try {
      await onSendChat(msg);
    } finally {
      setChatSending(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    const text = manualText.trim();
    setManualText('');
    await onSendManual(text, manualSpeaker);
  };

  const commitRename = async () => {
    const trimmed = titleDraft.trim();
    setEditingTitle(false);
    if (trimmed && trimmed !== session.title) {
      await onRenameSession(trimmed);
    } else {
      setTitleDraft(session.title);
    }
  };

  const isRecording = recordingSource !== 'none';
  const fastModelLabel = statusBundle?.settings.llm_fast_model || 'AI';
  const levelBoost = Math.min(1, audioLevel * 12);

  const sourceLabelMap: Record<'mic' | 'tab' | 'system_dual', string> = {
    system_dual: '双轨内录',
    tab: '网课内录',
    mic: '麦克风',
  };

  const pad2 = (n: number) => String(n).padStart(2, '0');

  // Build P2-style clean prose markdown for Bottom-Right Summary
  const summaryMarkdown = useMemo(() => {
    if (session.summary.notes_markdown && session.summary.notes_markdown.trim()) {
      return session.summary.notes_markdown;
    }
    const parts: string[] = [];
    if (session.summary.current_topic) {
      parts.push(`**${session.summary.current_topic}**`);
    }
    if (session.summary.rolling_memory) {
      parts.push(session.summary.rolling_memory);
    }
    if (session.summary.key_points.length > 0) {
      parts.push(session.summary.key_points.map((pt) => `- ${pt}`).join('\n'));
    }
    return parts.join('\n\n');
  }, [session.summary]);

  const chatMessages = session.chat_messages || [];

  return (
    <div className="em-studio-canvas flex min-w-0 flex-1 flex-col overflow-hidden">
      {/* Ultra-Clean Collect UI Header */}
      <header className="app-drag flex shrink-0 items-center justify-between gap-3 border-b border-black/[0.06] bg-white/90 px-5 py-2.5 backdrop-blur-md">
        <div className="app-no-drag flex min-w-0 items-center gap-2 text-xs">
          <span className="shrink-0 font-medium text-[#8C93A3]">课堂工作台</span>
          <span className="text-[#D0D5DD]">/</span>
          {editingTitle ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={titleDraft}
                autoFocus
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') {
                    setTitleDraft(session.title);
                    setEditingTitle(false);
                  }
                }}
                className="rounded-lg bg-[#F4F5F7] px-2.5 py-1 text-xs font-semibold text-[#14151A] shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
              />
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={commitRename}
                className="rounded-lg bg-[#14151A] p-1 text-white"
              >
                <Check className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setEditingTitle(true)}
              className="group flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-left transition hover:bg-[#F4F5F7]"
              title="点击修改本场课程标题"
            >
              <span className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[#14151A]">
                {session.title}
              </span>
              <Pencil className="h-3 w-3 shrink-0 text-[#8C93A3] opacity-0 transition group-hover:opacity-100" />
            </button>
          )}
        </div>

        <div className="app-no-drag flex shrink-0 items-center gap-2">
          {onImportAudio && (
            <label
              className={`em-btn em-btn-soft px-3 py-1.5 text-xs ${
                importingAudio ? 'pointer-events-none opacity-60' : ''
              }`}
              title="导入本地录音文件（.wav 原生支持；.mp3/.m4a/.ogg 需本机 ffmpeg），自动离线转写并生成课程纪要"
            >
              {importingAudio ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4F46E5]" />
              ) : (
                <FileAudio className="h-3.5 w-3.5 text-[#0F5E59]" strokeWidth={1.8} />
              )}
              <span>{importingAudio ? '离线转写中...' : '导入录音'}</span>
              <input
                type="file"
                accept=".wav,.mp3,.m4a,.aac,.ogg,.flac,.webm"
                className="hidden"
                disabled={importingAudio}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  setImportingAudio(true);
                  try {
                    await onImportAudio(f);
                  } finally {
                    setImportingAudio(false);
                  }
                }}
              />
            </label>
          )}

          {onOpenContext && (
            <button
              onClick={onOpenContext}
              className="em-btn em-btn-soft px-3 py-1.5 text-xs"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#525866]" strokeWidth={1.8} />
              <span>课件</span>
              {session.documents.length > 0 && (
                <span className="rounded-full bg-[#14151A] px-1.5 font-mono text-[10px] font-semibold text-white">
                  {session.documents.length}
                </span>
              )}
            </button>
          )}

          <button
            onClick={onToggleMiniWindow}
            className={`em-btn px-3 py-1.5 text-xs ${
              pipActive ? 'em-live-pill' : 'em-btn-soft'
            }`}
            title="全屏看网课时弹出置顶迷你窗"
          >
            <Pin className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span>{pipActive ? '网课小窗已开' : '网课小窗'}</span>
          </button>

          {session.final_report && (
            <button
              onClick={onViewReport}
              className="em-btn em-live-pill px-3 py-1.5 text-xs font-semibold"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>查看总结</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content + Bottom Floating Obsidian Plugin Dock */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-3 pt-3">
        {/* 3 Separated Sculpted Metric Cards */}
        <div className="grid shrink-0 grid-cols-3 gap-3">
          <div className="em-card flex items-center justify-between gap-2 px-4 py-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#8C93A3]">
                  Audio
                </span>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isRecording ? 'animate-pulse bg-emerald-500' : 'bg-[#D0D5DD]'
                  }`}
                />
              </div>
              <div className="mt-0.5 text-xs font-semibold text-[#14151A]">
                {isRecording ? sourceLabelMap[recordingSource] : session.has_audio ? '已储存录音' : '待机监听'}
              </div>
            </div>
            <div className="flex h-5 w-24 items-end gap-[2.5px]">
              {WAVE_BARS.map((base, idx) => {
                const h = isRecording
                  ? Math.max(18, Math.min(100, Math.round(base * (0.35 + levelBoost * 1.15))))
                  : Math.round(base * 0.28);
                return (
                  <span
                    key={idx}
                    className="flex-1 rounded-full transition-all duration-100"
                    style={{
                      height: `${h}%`,
                      backgroundColor: isRecording
                        ? idx % 3 === 0
                          ? '#0F5E59'
                          : '#64748B'
                        : '#DCE0E8',
                    }}
                  />
                );
              })}
            </div>
          </div>

          <div className="em-card flex items-center justify-between px-4 py-2">
            <div>
              <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#8C93A3]">
                Answers
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="tabular-nums text-[18px] font-bold leading-none tracking-[-0.03em] text-[#14151A]">
                  {pad2(session.answers.length)}
                </span>
                <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-medium text-[#059669]">
                  实时回答
                </span>
              </div>
            </div>
          </div>

          <div className="em-card flex items-center justify-between px-4 py-2">
            <div>
              <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#8C93A3]">
                Questions
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="tabular-nums text-[18px] font-bold leading-none tracking-[-0.03em] text-[#14151A]">
                  {pad2(session.critiques.length)}
                </span>
                <span className="rounded-full bg-[#FEF7E6] px-2 py-0.5 text-[10px] font-medium text-[#C27803]">
                  随堂疑问
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Main 2-Column Workspace */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 md:grid-cols-12">
          {/* LEFT (6 cols): Dense Continuous Plain-Text Transcript + Inline `?` Doubts + Inline Answers + Audio Player */}
          <section className="em-card flex min-h-0 flex-col overflow-hidden md:col-span-6">
            <div className="flex shrink-0 items-center justify-between border-b border-black/[0.05] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isRecording ? 'animate-pulse bg-emerald-500' : 'bg-[#D0D5DD]'
                  }`}
                />
                <h2 className="text-xs font-semibold tracking-[-0.01em] text-[#14151A]">实时听写</h2>
                {session.transcripts.length > 0 && (
                  <span className="tabular-nums text-[11px] text-[#8C93A3]">
                    {blocks.length} 段
                  </span>
                )}
              </div>
              <span className="rounded-md border border-black/[0.06] bg-[#FAFBFD] px-2 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-wider text-[#667085]">
                LIVE TEXT
              </span>
            </div>

            {/* Clean Continuous Reading Area (Zero Heavy Box Grid!) */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {blocks.length === 0 && !interim?.text ? (
                <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F4F5F7] text-[#374151] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]">
                    <Mic className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <p className="text-[13.5px] font-semibold text-[#14151A]">准备好开始实时听写</p>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#667085]">
                    听写内容会以高密度纯文字段落连续呈现，疑问（?）与解答直接内嵌展示，录音自动保存可回放。
                  </p>
                  <div className="mt-4 flex w-full max-w-sm flex-col gap-1.5">
                    {SAMPLE_PROMPTS.map((sample, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onSendManual(sample, 'speaker')}
                        className="group flex items-center justify-between gap-2 rounded-xl bg-[#F6F7F9] px-3 py-2 text-left text-[11.5px] text-[#374151] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.05)] transition hover:bg-[#EEF2FF] hover:text-[#312E81]"
                      >
                        <span className="truncate">试一句：{sample}</span>
                        <Send className="h-3 w-3 shrink-0 text-[#8C93A3] transition group-hover:translate-x-0.5 group-hover:text-[#4F46E5]" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {blocks.map((block) => (
                    <div key={block.id} className="group space-y-2">
                      {/* Whisper-light timestamp + hover "回答" action — NO "老师" box clutter! */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10.5px] tabular-nums text-[#98A2B3]">
                            {new Date(block.startTime).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {block.speaker === 'self' && (
                            <span className="rounded bg-[#E6F4F1] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F5E59]">
                              我
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                          {onEditTranscript && editingBlockId !== block.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBlockId(block.id);
                                setEditingBlockText(block.text);
                              }}
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium text-[#667085] hover:bg-[#F3F4F6] hover:text-[#111318]"
                              title="就地修正听写错别字"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                              <span>修正</span>
                            </button>
                          )}
                          <button
                            onClick={() => onForceAnswer(block.text, block.segmentIds[block.segmentIds.length - 1])}
                            className="rounded-full px-2 py-0.5 text-[10.5px] font-medium text-[#4F46E5] hover:bg-[#EEF2FF]"
                          >
                            针对此段回答
                          </button>
                        </div>
                      </div>

                      {/* Pure Continuous Editorial Prose (or inline editor) */}
                      {editingBlockId === block.id ? (
                        <div className="space-y-1.5 rounded-xl bg-[#F8FAFC] p-2.5 shadow-[inset_0_0_0_1px_rgba(79,70,229,0.28)]">
                          <textarea
                            rows={Math.min(6, Math.max(2, Math.ceil(editingBlockText.length / 36)))}
                            value={editingBlockText}
                            onChange={(e) => setEditingBlockText(e.target.value)}
                            onKeyDown={async (e) => {
                              if (e.key === 'Escape') {
                                setEditingBlockId(null);
                              } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && onEditTranscript) {
                                const trimmed = editingBlockText.trim();
                                if (!trimmed || savingBlockEdit) return;
                                setSavingBlockEdit(true);
                                try {
                                  await onEditTranscript(
                                    block.segmentIds[0],
                                    trimmed,
                                    block.segmentIds.slice(1),
                                  );
                                  setEditingBlockId(null);
                                } finally {
                                  setSavingBlockEdit(false);
                                }
                              }
                            }}
                            autoFocus
                            className="w-full resize-y rounded-lg border border-[#E2E5EC] bg-white px-2.5 py-1.5 text-[13px] leading-relaxed text-[#14151A] focus:border-[#4F46E5] focus:outline-none"
                          />
                          <div className="flex items-center justify-between text-[10.5px] text-[#8A919E]">
                            <span>Ctrl+Enter 保存 · Esc 取消</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingBlockId(null)}
                                className="rounded-full px-2.5 py-0.5 text-[#525866] hover:bg-black/5"
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                disabled={savingBlockEdit || !editingBlockText.trim()}
                                onClick={async () => {
                                  const trimmed = editingBlockText.trim();
                                  if (!trimmed || !onEditTranscript) return;
                                  setSavingBlockEdit(true);
                                  try {
                                    await onEditTranscript(
                                      block.segmentIds[0],
                                      trimmed,
                                      block.segmentIds.slice(1),
                                    );
                                    setEditingBlockId(null);
                                  } finally {
                                    setSavingBlockEdit(false);
                                  }
                                }}
                                className="rounded-full bg-[#14151A] px-3 py-0.5 font-medium text-white hover:bg-[#2A2D36] disabled:opacity-40"
                              >
                                {savingBlockEdit ? '保存中...' : '保存修正'}
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p
                          onDoubleClick={() => {
                            if (!onEditTranscript) return;
                            setEditingBlockId(block.id);
                            setEditingBlockText(block.text);
                          }}
                          title={onEditTranscript ? '双击可就地修正错别字' : undefined}
                          className={`text-[13.5px] leading-[1.8] tracking-[0.005em] ${
                            block.speaker === 'self' ? 'text-[#0F5E59]' : 'text-[#1F2937]'
                          }`}
                        >
                          {block.text}
                        </p>
                      )}

                      {/* Inline Concise `?` Doubts — Click question to expand full text, NO "老师您" prefix! */}
                      {block.doubts.length > 0 && (
                        <div className="space-y-1.5 pt-0.5">
                          {block.doubts.map((doubt) => {
                            const rawQ = doubt.suggested_question || doubt.title;
                            const cleanQ = rawQ
                              .replace(/^(请问)?老师[，,：:\s]*(您|你)?/g, '')
                              .replace(/^您[，,\s]*/g, '')
                              .trim() || rawQ;
                            const isExp = Boolean(expandedDoubts[doubt.id]);

                            return (
                              <div
                                key={doubt.id}
                                className="rounded-xl bg-[#FFFBEB] px-3 py-1.5 text-xs text-[#92400E] shadow-[inset_0_0_0_1px_rgba(245,158,11,0.18)] transition hover:bg-[#FEF6D8]"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedDoubts((prev) => ({
                                        ...prev,
                                        [doubt.id]: !prev[doubt.id],
                                      }))
                                    }
                                    className="flex min-w-0 flex-1 items-start gap-1.5 pt-0.5 text-left"
                                    title={isExp ? '点击收起' : '点击展开查看完整疑问'}
                                  >
                                    <HelpCircle
                                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]"
                                      strokeWidth={2.2}
                                    />
                                    <span
                                      className={`font-medium leading-relaxed ${
                                        isExp ? 'whitespace-normal break-words' : 'truncate'
                                      }`}
                                    >
                                      {cleanQ}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onForceAnswer(
                                        cleanQ,
                                        doubt.related_segment_id ||
                                          block.segmentIds[block.segmentIds.length - 1],
                                      )
                                    }
                                    className="em-btn em-btn-soft shrink-0 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#B45309]"
                                  >
                                    回答
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Inline Compact Answers (Displayed right inside transcript stream!) */}
                      {block.answers.length > 0 && (
                        <div className="space-y-1.5 pt-0.5">
                          {block.answers.map((ans) => {
                            const isCollapsed = Boolean(collapsedAnswers[ans.id]);
                            return (
                              <div
                                key={ans.id}
                                className="rounded-xl border-l-2 border-[#10B981] bg-[#F2FBF7] px-3.5 py-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCollapsedAnswers((prev) => ({
                                        ...prev,
                                        [ans.id]: !prev[ans.id],
                                      }))
                                    }
                                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-semibold text-[#065F46]"
                                  >
                                    {isCollapsed ? (
                                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                                    ) : (
                                      <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                                    )}
                                    <span className="truncate">{ans.question}</span>
                                  </button>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {ans.status === 'streaming' ? (
                                      <span className="animate-pulse font-mono text-[10px] text-[#059669]">
                                        回答中...
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => appendToNotes(`Q: ${ans.question}\n${ans.answer}`)}
                                        className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#047857] shadow-2xs hover:bg-[#DCFCE7]"
                                        title="一键加入右上角笔记"
                                      >
                                        + 记入笔记
                                      </button>
                                    )}
                                  </div>
                                </div>
                                {!isCollapsed && (
                                  <div className="mt-1.5 pl-5">
                                    <MarkdownLite content={ans.answer || '正在思考...'} compact />
                                    {ans.citations && ans.citations.length > 0 && (
                                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                        {ans.citations.map((cite, idx) => (
                                          <span
                                            key={`${ans.id}-c-${idx}`}
                                            className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-medium text-[#047857] shadow-[inset_0_0_0_1px_rgba(16,185,129,0.22)]"
                                            title={`参考来源：${cite}`}
                                          >
                                            <BookOpen className="h-2.5 w-2.5 shrink-0" />
                                            <span className="truncate">{cite}</span>
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Orphan doubts/answers if any */}
                  {orphanDoubts.map((doubt) => (
                    <div
                      key={doubt.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FFFBEB] px-3 py-1.5 text-xs text-[#92400E]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                        <span className="truncate">{doubt.suggested_question || doubt.title}</span>
                      </div>
                      <button
                        onClick={() => onForceAnswer(doubt.suggested_question || doubt.title)}
                        className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-[#B45309]"
                      >
                        回答
                      </button>
                    </div>
                  ))}
                  {orphanAnswers.map((ans) => (
                    <div
                      key={ans.id}
                      className="rounded-xl border-l-2 border-[#10B981] bg-[#F2FBF7] px-3.5 py-2.5 text-xs"
                    >
                      <div className="font-semibold text-[#065F46]">{ans.question}</div>
                      <div className="mt-1">
                        <MarkdownLite content={ans.answer || '正在思考...'} compact />
                        {ans.citations && ans.citations.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {ans.citations.map((cite, idx) => (
                              <span
                                key={`${ans.id}-oc-${idx}`}
                                className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-medium text-[#047857] shadow-[inset_0_0_0_1px_rgba(16,185,129,0.22)]"
                                title={`参考来源：${cite}`}
                              >
                                <BookOpen className="h-2.5 w-2.5 shrink-0" />
                                <span className="truncate">{cite}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Live Word-by-Word Interim Streaming Line */}
                  {interim && interim.text && (
                    <div className="pt-1">
                      <div className="mb-0.5 flex items-center gap-1 text-[10.5px] font-medium text-[#4F46E5]">
                        <Zap className="h-3 w-3" />
                        <span>正在听写...</span>
                      </div>
                      <p className="text-[13.5px] leading-[1.8] text-[#14151A]">
                        {interim.text}
                        <span className="ml-0.5 inline-block h-3.5 w-0.5 animate-pulse bg-[#4F46E5] align-middle" />
                      </p>
                    </div>
                  )}
                </>
              )}
              <div ref={transcriptEndRef} />
            </div>

            {/* Bottom Audio Playback Bar (when recorded) + Compact Composer */}
            <div className="shrink-0 space-y-2 border-t border-black/[0.05] p-3">
              {session.has_audio && (
                <AudioPlayerBar
                  sessionId={session.id}
                  durationHint={session.audio_duration_sec || 0}
                  versionKey={audioVersion}
                />
              )}

              <form onSubmit={handleManualSubmit}>
                <div className="flex items-center gap-2 rounded-2xl bg-[#F4F5F7] p-1.5 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)] focus-within:bg-white focus-within:shadow-[0_0_0_1.5px_#14151A]">
                  <select
                    value={manualSpeaker}
                    onChange={(e) => setManualSpeaker(e.target.value as 'speaker' | 'self')}
                    className="rounded-xl bg-white px-2.5 py-1.5 text-xs font-medium text-[#374151] shadow-2xs focus:outline-none"
                  >
                    <option value="speaker">主讲</option>
                    <option value="self">我说</option>
                  </select>
                  <input
                    type="text"
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder="模拟发言或手动输入课堂问题，回车触发..."
                    className="flex-1 bg-transparent px-1.5 text-xs text-[#14151A] placeholder-[#98A2B3] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!manualText.trim()}
                    className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#14151A] text-white transition hover:bg-[#2A2D38] disabled:bg-[#E4E7EC] disabled:text-[#98A2B3]"
                    title="发送"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>
            </div>
          </section>

          {/* RIGHT (6 cols): Compact Top (笔记 | AI Chat) + Enlarged Bottom (P2-style 纯文字课程纪要) */}
          <section className="flex min-h-0 flex-col gap-3.5 md:col-span-6">
            {/* TOP RIGHT (~38% height): 笔记 | AI Chat (Inspired by P2!) */}
            <div className="em-card flex min-h-0 flex-[0.78] flex-col overflow-hidden">
              <div className="flex shrink-0 items-center justify-between border-b border-black/[0.05] px-4 py-2">
                <div className="em-tray flex items-center gap-0.5 rounded-full p-[3px] text-[11.5px]">
                  <button
                    onClick={() => setRightTopTab('notes')}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition ${
                      rightTopTab === 'notes'
                        ? 'bg-white text-[#14151A] shadow-[0_1px_3px_rgba(15,23,42,0.1)]'
                        : 'text-[#667085] hover:text-[#14151A]'
                    }`}
                  >
                    <StickyNote className="h-3 w-3" />
                    <span>笔记</span>
                  </button>
                  <button
                    onClick={() => setRightTopTab('chat')}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition ${
                      rightTopTab === 'chat'
                        ? 'bg-white text-[#14151A] shadow-[0_1px_3px_rgba(15,23,42,0.1)]'
                        : 'text-[#667085] hover:text-[#14151A]'
                    }`}
                  >
                    <MessageCircle className="h-3 w-3" />
                    <span>AI Chat</span>
                  </button>
                </div>

                {rightTopTab === 'notes' ? (
                  <span className="text-[10.5px] text-[#8C93A3]">
                    {notesSavedHint ? '✓ 已自动保存' : '随堂自由记录'}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] text-[#8C93A3]">{fastModelLabel}</span>
                )}
              </div>

              {rightTopTab === 'notes' ? (
                <div className="flex flex-1 flex-col p-3.5">
                  <textarea
                    value={notesDraft}
                    onChange={(e) => handleNotesChange(e.target.value)}
                    placeholder="随堂记下你的思考、重点公式或待办（自动保存，也可点左侧答案上的「+ 记入笔记」一键收藏）..."
                    className="h-full w-full resize-none bg-transparent text-[13px] leading-[1.75] text-[#1F2937] placeholder-[#98A2B3] focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
                    {chatMessages.length === 0 ? (
                      <div className="flex h-full flex-col items-center justify-center text-center text-[#8C93A3]">
                        <MessageCircle className="mb-1.5 h-4 w-4 text-[#818CF8]" />
                        <p className="text-xs font-medium text-[#374151]">基于当前课程上下文的 AI 对话</p>
                        <p className="mt-0.5 text-[11px]">
                          可以随时追问刚才没听懂的概念、让 AI 举个例子或出两道练习题
                        </p>
                      </div>
                    ) : (
                      chatMessages.map((m) => (
                        <div
                          key={m.id}
                          className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs ${
                              m.role === 'user'
                                ? 'bg-[#14151A] text-white'
                                : 'bg-[#F5F6F8] text-[#1F2937]'
                            }`}
                          >
                            {m.role === 'user' ? (
                              <p className="leading-relaxed">{m.content}</p>
                            ) : (
                              <MarkdownLite content={m.content || '正在思考...'} compact />
                            )}
                          </div>
                        </div>
                      ))
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form
                    onSubmit={handleChatSubmit}
                    className="shrink-0 border-t border-black/[0.05] p-2.5"
                  >
                    <div className="flex items-center gap-1.5 rounded-xl bg-[#F4F5F7] p-1 focus-within:bg-white focus-within:shadow-[0_0_0_1.5px_#14151A]">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="向 AI 追问本节课内容..."
                        className="flex-1 bg-transparent px-2 text-xs text-[#14151A] placeholder-[#98A2B3] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!chatInput.trim() || chatSending}
                        className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#14151A] text-white disabled:opacity-35"
                      >
                        <Send className="h-3 w-3" />
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {/* BOTTOM RIGHT (~62% height, ENLARGED!): P2-Style Clean Continuous Prose 实时课程纪要 */}
            <div className="em-card flex min-h-0 flex-[1.35] flex-col overflow-hidden">
              <div className="flex shrink-0 items-center justify-between border-b border-black/[0.05] px-5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#14151A]" />
                  <h2 className="text-xs font-semibold tracking-[-0.01em] text-[#14151A]">
                    实时课程纪要
                  </h2>
                </div>
                {session.summary.current_topic ? (
                  <span className="max-w-[220px] truncate rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[10.5px] font-medium text-[#4F46E5]">
                    {session.summary.current_topic}
                  </span>
                ) : (
                  <span className="rounded-md border border-black/[0.06] bg-[#FAFBFD] px-2 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-wider text-[#667085]">
                    MINUTES
                  </span>
                )}
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4">
                {!summaryMarkdown ? (
                  <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                    <Sparkles className="mb-2 h-4 w-4 text-[#818CF8]" strokeWidth={1.75} />
                    <p className="text-xs font-semibold text-[#14151A]">纯文字结构化课程纪要</p>
                    <p className="mt-1 max-w-xs text-[11.5px] leading-relaxed text-[#667085]">
                      随听写推进自动整理为高信息密度的分节纪要（无碎格子），清晰呈现核心原理、逻辑脉络与重点结论。
                    </p>
                  </div>
                ) : (
                  <div className="prose-editorial space-y-2">
                    <MarkdownLite content={summaryMarkdown} />
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Signature Floating Obsidian Plugin Control Dock */}
        <div className="flex shrink-0 justify-center pt-0.5">
          <div
            ref={captureMenuRef}
            className="em-plugin-dock relative flex items-center gap-2 rounded-full px-2.5 py-1.5 text-white"
          >
            <button
              type="button"
              onClick={() => !isRecording && setCaptureMenuOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/90 transition hover:bg-white/[0.14] disabled:opacity-60"
              disabled={isRecording}
              title="切换收音音源"
            >
              {preferredSource === 'system_dual' ? (
                <Layers className="h-3.5 w-3.5 text-emerald-400" />
              ) : preferredSource === 'tab' ? (
                <MonitorSpeaker className="h-3.5 w-3.5 text-indigo-300" />
              ) : (
                <Mic className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span>{sourceLabelMap[isRecording ? recordingSource : preferredSource]}</span>
              {!isRecording && <ChevronUp className="h-3 w-3 text-white/50" />}
            </button>

            {!isRecording ? (
              <button
                type="button"
                onClick={() => onStartCapture(preferredSource)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_0_16px_rgba(16,185,129,0.55)] transition hover:scale-105 hover:bg-emerald-400"
                title="开始实时听写并自动录音"
              >
                <Mic className="h-4 w-4" strokeWidth={2.2} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onStopCapture}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EF4444] text-white shadow-[0_0_18px_rgba(239,68,68,0.6)] transition hover:scale-105 hover:bg-[#F87171]"
                title="停止收音并保存录音"
              >
                <X className="h-4 w-4" strokeWidth={2.5} />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleMiniWindow}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                pipActive
                  ? 'bg-emerald-500/25 text-emerald-300 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.4)]'
                  : 'bg-white/[0.08] text-white/80 hover:bg-white/[0.16] hover:text-white'
              }`}
              title="弹出网课悬浮小窗"
            >
              <Pin className="h-3.5 w-3.5" strokeWidth={2} />
            </button>

            <div className="mx-0.5 h-4 w-px bg-white/15" />

            <button
              type="button"
              onClick={session.final_report ? onViewReport : onFinishReport}
              disabled={!session.final_report && (generatingReport || session.transcripts.length === 0)}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                !session.final_report && (generatingReport || session.transcripts.length === 0)
                  ? 'bg-white/[0.08] text-white/35 cursor-not-allowed'
                  : 'em-dock-cta'
              }`}
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>
                {session.final_report
                  ? '查看总结'
                  : generatingReport
                    ? '生成中...'
                    : '结束并总结'}
              </span>
            </button>

            {captureMenuOpen && !isRecording && (
              <div className="absolute bottom-13 left-2 z-30 w-56 rounded-2xl border border-white/10 bg-[#181920]/96 p-1.5 text-white shadow-2xl backdrop-blur-xl">
                {statusBundle?.system_audio.available && (
                  <button
                    onClick={() => {
                      setPreferredSource('system_dual');
                      setCaptureMenuOpen(false);
                      onStartCapture('system_dual');
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
                  >
                    <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <div>
                      <div className="text-xs font-semibold">Windows 双轨内录</div>
                      <div className="text-[10px] text-white/55">系统声音(主讲) + 麦克风(我)</div>
                    </div>
                  </button>
                )}
                <button
                  onClick={() => {
                    setPreferredSource('mic');
                    setCaptureMenuOpen(false);
                    onStartCapture('mic');
                  }}
                  className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
                >
                  <Mic className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <div>
                    <div className="text-xs font-semibold">麦克风收音</div>
                    <div className="text-[10px] text-white/55">适合线下教室 / 面对面讨论</div>
                  </div>
                </button>
                <button
                  onClick={() => {
                    setPreferredSource('tab');
                    setCaptureMenuOpen(false);
                    onStartCapture('tab');
                  }}
                  className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
                >
                  <MonitorSpeaker className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" />
                  <div>
                    <div className="text-xs font-semibold">浏览器网课内录</div>
                    <div className="text-[10px] text-white/55">捕获网页标签页或屏幕音频</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
