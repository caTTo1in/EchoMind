import React, { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  ArrowLeft,
  Layers,
  FolderOpen,
  FileCheck2,
  Eye,
  EyeOff,
  Send,
  AlertTriangle,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Sun,
  Moon,
  Zap,
  X,
  Lock,
  Check,
  Keyboard,
  BookOpen,
} from 'lucide-react';
import type { HotkeyMap, InterimTranscript, SessionState, StatusBundle } from '../types';

const DEFAULT_HUD_HOTKEYS: HotkeyMap = {
  toggle_hud: 'Alt+Shift+H',
  answer_latest: 'Alt+Shift+A',
  toggle_record: 'Alt+Shift+R',
  toggle_memo: 'Alt+Shift+M',
  toggle_focus: 'Alt+Shift+F',
  toggle_lang: 'Alt+Shift+L',
  scroll_up: 'Alt+Shift+Up',
  scroll_down: 'Alt+Shift+Down',
};
import { MarkdownLite } from './MarkdownLite';

interface Props {
  session: SessionState;
  statusBundle: StatusBundle | null;
  interim: InterimTranscript | null;
  recordingSource: 'none' | 'mic' | 'tab' | 'system_dual';
  audioLevel: number;
  generatingReport: boolean;
  onStartCapture: (source: 'mic' | 'tab' | 'system_dual') => void;
  onStopCapture: () => void;
  onSendManual: (text: string, speaker: 'speaker' | 'self') => Promise<void>;
  onForceAnswer: (text: string) => Promise<void>;
  onChangeAnswerLanguage: (lang: 'zh' | 'en') => Promise<void>;
  onSaveMemo: (memo: string) => Promise<void>;
  onBackToPrep: () => void;
  onFinishReport: () => void;
  onViewReport: () => void;
  inPipWindow?: boolean;
}

/**
 * Liquid-Glass Translucent Interview HUD:
 *  - Authentic specular Liquid Glass surface (true OS see-through when run via Electron desktop plugin)
 *  - Focus Mode (Eye icon / Alt+H): strips everything except Answer + Live Transcript + Quick Input
 *  - Streamlined Dock: unified "共享面试音频" (System + Mic simultaneously) + 📁 Draggable Translucent Memo + "结束复盘"
 */
export const InterviewHudView: React.FC<Props> = ({
  session,
  statusBundle,
  interim,
  recordingSource,
  audioLevel,
  generatingReport,
  onStartCapture,
  onStopCapture,
  onSendManual,
  onForceAnswer,
  onChangeAnswerLanguage,
  onSaveMemo,
  onBackToPrep,
  onFinishReport,
  onViewReport,
  inPipWindow = false,
}) => {
  const isDesktop = Boolean(window.electronAPI?.isDesktop);
  const [opacity, setOpacity] = useState(isDesktop ? 0.34 : 0.72);
  const [frostTheme, setFrostTheme] = useState<'dark' | 'light'>('dark');
  const [focusMode, setFocusMode] = useState(false);
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [hotkeys, setHotkeys] = useState<HotkeyMap>(DEFAULT_HUD_HOTKEYS);
  const [showTranscript, setShowTranscript] = useState(true);

  useEffect(() => {
    window.electronAPI?.getHotkeys?.().then((res) => {
      if (res?.hotkeys) setHotkeys(res.hotkeys);
    });
    return window.electronAPI?.onHotkeysUpdated?.((next) => {
      if (next) setHotkeys(next);
    });
  }, []);
  const [manualText, setManualText] = useState('');
  const answerFeedRef = useRef<HTMLDivElement | null>(null);

  // In-window draggable translucent Memo fallback (when not in Electron multi-window)
  const [inlineMemoOpen, setInlineMemoOpen] = useState(false);
  const [memoDraft, setMemoDraft] = useState(session.private_memo || '');
  const [memoSaved, setMemoSaved] = useState(false);
  const [memoPos, setMemoPos] = useState({ x: 18, y: 58 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );

  useEffect(() => {
    setMemoDraft(session.private_memo || '');
  }, [session.id, session.private_memo]);

  // Listen for global Electron hotkeys & local Alt+H focus toggle
  useEffect(() => {
    const onGlobalHotkey = (e: Event) => {
      const action = (e as CustomEvent<string>).detail;
      if (action === 'toggle_focus') {
        setFocusMode((f) => !f);
      } else if (action === 'scroll_up') {
        answerFeedRef.current?.scrollBy({ top: -180, behavior: 'smooth' });
      } else if (action === 'scroll_down') {
        answerFeedRef.current?.scrollBy({ top: 180, behavior: 'smooth' });
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setFocusMode((f) => !f);
      }
    };
    window.addEventListener('echomind:hotkey', onGlobalHotkey);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('echomind:hotkey', onGlobalHotkey);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Mouse drag handler for inline translucent Memo card
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      setMemoPos({
        x: Math.max(8, dragRef.current.origX + (e.clientX - dragRef.current.startX)),
        y: Math.max(8, dragRef.current.origY + (e.clientY - dragRef.current.startY)),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const isLight = frostTheme === 'light';
  const hasJd = session.documents.some((d) => d.category === 'jd');
  const hasResume = session.documents.some((d) => d.category === 'resume');
  const latestAnswer = session.answers.length > 0 ? session.answers[session.answers.length - 1] : null;
  const previousAnswers = session.answers.length > 1 ? [...session.answers.slice(0, -1)].reverse() : [];
  const latestFollowup = session.critiques.length > 0 ? session.critiques[session.critiques.length - 1] : null;
  const isRecording = recordingSource !== 'none';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    const text = manualText.trim();
    setManualText('');
    await onSendManual(text, 'speaker');
  };

  const handleStartSharedAudio = () => {
    if (statusBundle?.system_audio.available) {
      onStartCapture('system_dual');
    } else {
      onStartCapture('tab');
    }
  };

  const handleToggleMemo = () => {
    if (window.electronAPI?.isDesktop) {
      window.electronAPI.toggleMemoWindow(session.id);
    } else {
      setInlineMemoOpen((v) => !v);
    }
  };

  const commitMemo = async () => {
    await onSaveMemo(memoDraft);
    setMemoSaved(true);
    setTimeout(() => setMemoSaved(false), 1400);
  };

  // Authentic Liquid Glass style:
  // NOTE: On Windows Electron `transparent: true` windows, CSS `backdropFilter` breaks DWM per-pixel alpha
  // and turns the window into an opaque grey box — so in desktop mode we use pure DWM alpha compositing +
  // specular glass sheen gradient for 100% genuine see-through transparency!
  const liquidGlassStyle: React.CSSProperties = {
    backgroundColor: isLight
      ? `rgba(255, 255, 255, ${opacity})`
      : `rgba(10, 14, 22, ${opacity})`,
    backgroundImage: isLight
      ? 'linear-gradient(145deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.08) 45%, rgba(255,255,255,0.22) 100%)'
      : 'linear-gradient(145deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.02) 42%, rgba(255,255,255,0.07) 100%)',
    ...(isDesktop
      ? {}
      : {
          backdropFilter: 'blur(24px) saturate(165%)',
          WebkitBackdropFilter: 'blur(24px) saturate(165%)',
        }),
    boxShadow: isLight
      ? 'inset 0 1px 1px rgba(255,255,255,0.9), inset 0 -1px 1px rgba(255,255,255,0.4), 0 0 0 1px rgba(15,23,42,0.12)'
      : 'inset 0 1px 1px rgba(255,255,255,0.42), inset 0 -1px 1px rgba(255,255,255,0.12), 0 0 0 1px rgba(255,255,255,0.18)',
  };

  return (
    <div
      className={`relative flex h-screen w-full flex-col ${
        inPipWindow
          ? 'bg-transparent p-0'
          : isDesktop
            ? 'bg-transparent p-1'
            : 'em-studio-canvas items-center justify-center p-4'
      }`}
    >
      {/* Liquid Glass Floating HUD Container */}
      <div
        className={`relative flex flex-col overflow-hidden transition-colors ${
          inPipWindow
            ? 'h-full w-full rounded-none'
            : isDesktop
              ? 'h-full w-full rounded-[22px]'
              : 'h-full max-h-[780px] w-full max-w-[440px] rounded-[24px]'
        } ${isLight ? 'text-[#14151A]' : 'em-glass-dark-text text-white'}`}
        style={liquidGlassStyle}
      >
        {/* Top Header — Hidden in Focus Mode (replaced by minimal floating restore eye pill) */}
        {!focusMode ? (
          <header
            className={`app-drag flex shrink-0 items-center justify-between gap-2 border-b px-3.5 py-2.5 ${
              isLight ? 'border-black/[0.08]' : 'border-white/[0.12]'
            }`}
          >
            <div className="app-no-drag flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                {isRecording && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    isRecording ? 'bg-emerald-400' : 'bg-indigo-400'
                  }`}
                />
              </span>
              <span className="text-xs font-semibold tracking-[-0.01em]">面试透明小窗</span>
              {hasJd && (
                <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-emerald-300">
                  JD ✓
                </span>
              )}
              {hasResume && (
                <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-emerald-300">
                  简历 ✓
                </span>
              )}
            </div>

            <div className="app-no-drag flex items-center gap-1">
              <input
                type="range"
                min={0.1}
                max={0.92}
                step={0.02}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="w-12 accent-emerald-400"
                title={`液态玻璃透明度 ${Math.round(opacity * 100)}%`}
              />

              <button
                type="button"
                onClick={() =>
                  onChangeAnswerLanguage(session.answer_language === 'en' ? 'zh' : 'en')
                }
                className={`flex h-6 items-center justify-center rounded-full px-2 font-mono text-[10px] font-bold transition ${
                  session.answer_language === 'en'
                    ? 'bg-indigo-500/35 text-indigo-100 ring-1 ring-indigo-300/40'
                    : isLight
                      ? 'bg-black/[0.06] text-[#14151A] hover:bg-black/12'
                      : 'bg-white/12 text-white hover:bg-white/22'
                }`}
                title="一键切换中文 / 英文面试提词输出 (Alt+Shift+L)"
              >
                {session.answer_language === 'en' ? 'EN' : '中'}
              </button>

              <button
                onClick={() => setShowHotkeys((v) => !v)}
                className={`flex h-6 w-6 items-center justify-center rounded-full transition ${
                  showHotkeys
                    ? 'bg-emerald-500/30 text-emerald-200'
                    : isLight
                      ? 'bg-black/[0.06] hover:bg-black/12'
                      : 'bg-white/12 hover:bg-white/22'
                }`}
                title="查看全局快捷键（无需鼠标点击）"
              >
                <Keyboard className="h-3 w-3" />
              </button>

              <button
                onClick={() => setFrostTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                className={`flex h-6 w-6 items-center justify-center rounded-full transition ${
                  isLight ? 'bg-black/[0.06] hover:bg-black/12' : 'bg-white/12 hover:bg-white/22'
                }`}
                title={isLight ? '切深色玻璃' : '切浅色玻璃'}
              >
                {isLight ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}
              </button>

              {/* Eye Icon -> Toggles Focus Mode (keeps ONLY Answer + Transcript + Input) */}
              <button
                onClick={() => setFocusMode(true)}
                className={`flex h-6 w-6 items-center justify-center rounded-full transition ${
                  isLight ? 'bg-black/[0.06] hover:bg-black/12' : 'bg-white/12 hover:bg-white/22'
                }`}
                title="进入极简专注模式：只保留回答、字幕和提问框 (Alt+H)"
              >
                <EyeOff className="h-3 w-3" />
              </button>

              <button
                onClick={onBackToPrep}
                className={`flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-medium transition ${
                  isLight ? 'bg-black/[0.06] hover:bg-black/12' : 'bg-white/12 hover:bg-white/22'
                }`}
                title="返回面试准备区"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>返回</span>
              </button>
            </div>
          </header>
        ) : (
          /* Minimalist Floating Focus-Mode Strip (Draggable + Compact Shortcut Hints + Toggle/Expand) */
          <div className="shrink-0">
            <div className="app-drag flex items-center justify-between px-3 pt-2 pb-1">
              <span className="flex items-center gap-1.5 text-[10px] opacity-70">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isRecording ? 'animate-pulse bg-emerald-400' : 'bg-white/45'
                  }`}
                />
                专注模式
              </span>
              <div className="app-no-drag flex items-center gap-1">
                <button
                  onClick={() => setShowHotkeys((v) => !v)}
                  className={`flex h-5 w-5 items-center justify-center rounded-full transition ${
                    showHotkeys
                      ? 'bg-emerald-500/30 text-emerald-200'
                      : isLight
                        ? 'bg-black/8 hover:bg-black/15'
                        : 'bg-white/12 hover:bg-white/22'
                  }`}
                  title="展开/收起完整快捷键说明"
                >
                  <Keyboard className="h-3 w-3" />
                </button>
                <button
                  onClick={() => setFocusMode(false)}
                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] transition ${
                    isLight ? 'bg-black/8 hover:bg-black/15' : 'bg-white/12 hover:bg-white/22'
                  }`}
                  title="退出专注模式，显示完整工具栏 (Alt+Shift+F)"
                >
                  <Eye className="h-3 w-3" />
                  <span>展开</span>
                </button>
              </div>
            </div>

            {/* Always-Visible Ultra-Compact 1-Line Shortcut Strip in Focus Mode */}
            <div
              className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 border-b px-3 pb-1.5 text-[9.5px] ${
                isLight
                  ? 'border-black/[0.06] text-[#525866]'
                  : 'border-white/[0.08] text-white/70'
              }`}
            >
              <span><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.answer_latest}</kbd> 回答</span>
              <span><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.toggle_record}</kbd> 音频</span>
              <span><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.toggle_memo}</kbd> 备忘</span>
              <span><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.toggle_lang}</kbd> 中英</span>
              <span><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.toggle_focus}</kbd> 展开</span>
              <span><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.toggle_hud}</kbd> 显隐</span>
            </div>
          </div>
        )}

        {/* Global Keyboard Shortcuts Cheat-Sheet Strip (Available in Both Normal & Focus Mode) */}
        {showHotkeys && (
          <div
            className={`grid shrink-0 grid-cols-2 gap-x-3 gap-y-1 border-b px-3.5 py-2 text-[10.5px] ${
              isLight
                ? 'border-black/[0.08] bg-white/55 text-[#374151]'
                : 'border-white/[0.12] bg-black/30 text-white/85'
            }`}
          >
            <div><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.answer_latest}</kbd> 回答最新一句</div>
            <div><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.toggle_record}</kbd> 开关共享音频</div>
            <div><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.toggle_memo}</kbd> 开关备忘录</div>
            <div><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.toggle_focus}</kbd> 切换专注模式</div>
            <div><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.scroll_up}/{hotkeys.scroll_down}</kbd> 滚动回答</div>
            <div><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.toggle_hud}</kbd> 显隐小窗</div>
            <div><kbd className="rounded bg-white/15 px-1 font-mono">{hotkeys.toggle_lang}</kbd> 切换中/英提词</div>
          </div>
        )}

        {/* Main Answer Feed */}
        <div ref={answerFeedRef} className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
          {latestAnswer ? (
            <div
              className={`rounded-2xl p-3.5 ${
                isLight
                  ? 'bg-white/60 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.22)]'
                  : 'bg-white/[0.08] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]'
              }`}
            >
              <div className="mb-1.5 flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles
                    className={`h-3.5 w-3.5 shrink-0 ${isLight ? 'text-[#059669]' : 'text-emerald-300'}`}
                  />
                  <span className="text-xs font-semibold leading-snug">{latestAnswer.question}</span>
                </div>
                {latestAnswer.status === 'streaming' && (
                  <span className="shrink-0 animate-pulse font-mono text-[9.5px] text-emerald-300">
                    LIVE
                  </span>
                )}
              </div>
              <MarkdownLite
                content={latestAnswer.answer || '正在结合简历与 JD 生成提词骨架...'}
                compact
                tone={frostTheme}
              />
              {latestAnswer.citations && latestAnswer.citations.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-current/10 pt-1.5">
                  {latestAnswer.citations.map((cite, idx) => (
                    <span
                      key={`${latestAnswer.id}-hc-${idx}`}
                      className={`inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-medium ${
                        isLight
                          ? 'bg-emerald-500/12 text-[#065F46]'
                          : 'bg-emerald-400/15 text-emerald-200'
                      }`}
                      title={`参考来源：${cite}`}
                    >
                      <BookOpen className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">{cite}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              className={`rounded-2xl p-4 text-center ${
                isLight
                  ? 'bg-white/45 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]'
                  : 'bg-white/[0.06] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]'
              }`}
            >
              <Briefcase className="mx-auto mb-1.5 h-5 w-5 text-emerald-400" strokeWidth={1.75} />
              <p className="text-xs font-semibold">面试透明小窗已就绪</p>
              <p className={`mt-1 text-[11px] leading-relaxed ${isLight ? 'text-[#525866]' : 'text-white/60'}`}>
                点底部「共享面试音频」即可同时采集面试官与你的语音，1～2 秒出提词骨架。
              </p>
            </div>
          )}

          {/* Hidden in Focus Mode */}
          {!focusMode && latestFollowup && (
            <div
              className={`rounded-2xl px-3.5 py-2.5 ${
                isLight
                  ? 'bg-[#FFF9EB]/85 text-[#92400E] shadow-[inset_0_0_0_1px_rgba(245,158,11,0.22)]'
                  : 'bg-amber-500/14 text-amber-100 shadow-[inset_0_0_0_1px_rgba(245,158,11,0.25)]'
              }`}
            >
              <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>追问预警 · {latestFollowup.title}</span>
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">{latestFollowup.analysis}</p>
              {latestFollowup.suggested_question && (
                <p className="mt-1 text-[11px] font-medium">{latestFollowup.suggested_question}</p>
              )}
            </div>
          )}

          {!focusMode && previousAnswers.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-mono text-[9.5px] uppercase tracking-wider opacity-50">
                History ({previousAnswers.length})
              </div>
              {previousAnswers.map((card) => (
                <details
                  key={card.id}
                  className={`rounded-xl px-3 py-2 text-xs ${
                    isLight ? 'bg-white/45' : 'bg-white/[0.06]'
                  }`}
                >
                  <summary className="cursor-pointer font-medium">{card.question}</summary>
                  <div className="mt-1.5 border-t border-white/10 pt-1.5">
                    <MarkdownLite content={card.answer} compact tone={frostTheme} />
                  </div>
                </details>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Transcript + Quick Input + Streamlined Control Dock */}
        <div
          className={`shrink-0 border-t px-3 pt-1.5 pb-2.5 ${
            isLight ? 'border-black/[0.07] bg-white/30' : 'border-white/[0.1] bg-black/20'
          }`}
        >
          {/* Always keep Live Transcript visible in Focus Mode too */}
          {!focusMode && (
            <button
              type="button"
              onClick={() => setShowTranscript((v) => !v)}
              className="flex w-full items-center justify-between pb-1 text-[10px] opacity-65 hover:opacity-100"
            >
              <span>实时字幕 ({session.transcripts.length})</span>
              {showTranscript ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            </button>
          )}

          {(focusMode || showTranscript) && (session.transcripts.length > 0 || interim?.text) && (
            <div className="mb-1.5 max-h-20 space-y-1 overflow-y-auto text-[11px]">
              {session.transcripts.slice(-2).map((seg) => (
                <div key={seg.id} className="group flex items-start justify-between gap-2">
                  <p className="truncate opacity-85">
                    <span className="mr-1 font-semibold">{seg.speaker_label}:</span>
                    {seg.text}
                  </p>
                  <button
                    onClick={() => onForceAnswer(seg.text)}
                    className="shrink-0 text-[10px] text-emerald-300 opacity-0 group-hover:opacity-100"
                  >
                    回答
                  </button>
                </div>
              ))}
              {interim?.text && (
                <div className="flex items-start gap-1 font-medium text-emerald-300">
                  <Zap className="mt-0.5 h-3 w-3 shrink-0" />
                  <p className="truncate">
                    {interim.speaker_label}: {interim.text}
                    <span className="ml-0.5 inline-block h-3 w-0.5 animate-pulse bg-emerald-300 align-middle" />
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Quick Question Input (Kept in Focus Mode!) */}
          <form onSubmit={handleSubmit} className={focusMode ? 'flex items-center gap-1.5' : 'mb-2 flex items-center gap-1.5'}>
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="输入或补充面试问题，回车出提词..."
              className={`flex-1 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none ${
                isLight
                  ? 'bg-white/80 text-[#14151A] placeholder-[#8C93A3] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1)]'
                  : 'bg-white/[0.1] text-white placeholder-white/45 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]'
              }`}
            />
            <button
              type="submit"
              disabled={!manualText.trim()}
              className={`em-btn h-7 w-7 p-0 ${
                isLight
                  ? 'bg-[#14151A] text-white disabled:opacity-30'
                  : 'bg-white text-[#14151A] disabled:opacity-25'
              }`}
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>

          {/* Streamlined Bottom Dock (Hidden in Focus Mode): ONLY "共享面试音频" + 📁 备忘录 + "结束复盘" */}
          {!focusMode && (
            <div className="flex items-center justify-between gap-2 rounded-full bg-black/35 px-2 py-1 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
              <div className="flex items-center gap-1.5">
                {!isRecording ? (
                  <button
                    onClick={handleStartSharedAudio}
                    className="em-btn h-7 bg-emerald-500 px-3 text-[11px] font-semibold text-white shadow-[0_0_14px_rgba(16,185,129,0.5)] hover:bg-emerald-400"
                    title="同时开启系统内置音频（面试官）+ 麦克风（我）"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>共享面试音频</span>
                  </button>
                ) : (
                  <button
                    onClick={onStopCapture}
                    className="em-btn h-7 bg-[#EF4444] px-3 text-[11px] font-semibold text-white shadow-[0_0_14px_rgba(239,68,68,0.55)]"
                    title="停止共享音频"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2.5} />
                    <span>停止共享</span>
                    <span className="inline-block h-1 w-5 overflow-hidden rounded-full bg-black/30">
                      <span
                        className="block h-full bg-white"
                        style={{
                          width: `${Math.min(100, Math.max(15, Math.round(audioLevel * 1200)))}%`,
                        }}
                      />
                    </span>
                  </button>
                )}

                {/* 📁 Opens Draggable Transparent Personal Memo Window */}
                <button
                  onClick={handleToggleMemo}
                  className={`em-btn h-7 w-7 p-0 ${
                    inlineMemoOpen
                      ? 'bg-emerald-500/30 text-emerald-200'
                      : 'bg-white/12 text-white hover:bg-white/22'
                  }`}
                  title="打开可拖动的透明个人私密备忘录小窗"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                onClick={session.final_report ? onViewReport : onFinishReport}
                disabled={!session.final_report && (generatingReport || session.transcripts.length === 0)}
                className={`em-btn px-3 py-1 text-[11px] font-semibold ${
                  !session.final_report && (generatingReport || session.transcripts.length === 0)
                    ? 'bg-white/10 text-white/35'
                    : 'em-dock-cta'
                }`}
              >
                <FileCheck2 className="h-3 w-3" />
                <span>{session.final_report ? '查看复盘' : generatingReport ? '复盘中' : '结束复盘'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Draggable Translucent Memo Card (Fallback when running inside Browser/PiP instead of Electron) */}
      {inlineMemoOpen && !isDesktop && (
        <div
          className="fixed z-50 flex w-72 flex-col overflow-hidden rounded-2xl text-white shadow-2xl"
          style={{
            left: `${memoPos.x}px`,
            top: `${memoPos.y}px`,
            backgroundColor: `rgba(18, 22, 30, ${Math.min(0.88, opacity + 0.12)})`,
            backdropFilter: 'blur(24px) saturate(160%)',
            boxShadow:
              'inset 0 1px 1px rgba(255,255,255,0.38), 0 20px 50px rgba(0,0,0,0.45)',
          }}
        >
          <div
            onMouseDown={(e) => {
              dragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                origX: memoPos.x,
                origY: memoPos.y,
              };
            }}
            className="flex cursor-grab items-center justify-between border-b border-white/15 px-3 py-2 text-xs font-semibold active:cursor-grabbing"
          >
            <div className="flex items-center gap-1.5">
              <Lock className="h-3 w-3 text-emerald-300" />
              <span>私密备忘录（可拖动）</span>
              {memoSaved && <Check className="h-3 w-3 text-emerald-400" />}
            </div>
            <button
              onClick={() => setInlineMemoOpen(false)}
              className="rounded-full p-0.5 text-white/70 hover:bg-white/15 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <textarea
            rows={7}
            value={memoDraft}
            onChange={(e) => setMemoDraft(e.target.value)}
            onBlur={commitMemo}
            placeholder="项目细节、项目流程、个人故事细节、反问清单..."
            className="w-full resize-none bg-transparent p-3 text-xs leading-relaxed text-white/95 placeholder-white/45 focus:outline-none"
          />
        </div>
      )}
    </div>
  );
};
