import React, { useState } from 'react';
import {
  Sparkles,
  Mic,
  Maximize2,
  CheckCircle2,
  MessageSquareWarning,
  Zap,
  Send,
  X,
} from 'lucide-react';
import type { InterimTranscript, SessionState } from '../types';
import { MarkdownLite } from './MarkdownLite';

interface Props {
  session: SessionState;
  interim: InterimTranscript | null;
  recordingSource: 'none' | 'mic' | 'tab' | 'system_dual';
  onStartCapture: (source: 'mic' | 'tab' | 'system_dual') => void;
  onStopCapture: () => void;
  onSendManual: (text: string, speaker: 'speaker' | 'self') => Promise<void>;
  onRestoreFull: () => void;
  inPipWindow?: boolean;
}

/**
 * Refined Collect UI frosted corner mini-window for maximized online courses.
 */
export const CourseMiniView: React.FC<Props> = ({
  session,
  interim,
  recordingSource,
  onStartCapture,
  onStopCapture,
  onSendManual,
  onRestoreFull,
  inPipWindow = false,
}) => {
  const isDesktop = Boolean(window.electronAPI?.isDesktop);
  const [opacity, setOpacity] = useState(isDesktop ? 0.78 : 0.94);
  const [quickText, setQuickText] = useState('');

  const isRecording = recordingSource !== 'none';
  const latestAnswer = session.answers.length > 0 ? session.answers[session.answers.length - 1] : null;
  const latestCritique = session.critiques.length > 0 ? session.critiques[session.critiques.length - 1] : null;
  const latestSeg = session.transcripts.length > 0 ? session.transcripts[session.transcripts.length - 1] : null;

  const handleQuickSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickText.trim()) return;
    const t = quickText.trim();
    setQuickText('');
    await onSendManual(t, 'speaker');
  };

  return (
    <div
      className={`flex h-screen w-full flex-col overflow-hidden text-[#14151A] ${
        inPipWindow ? 'bg-[#F6F7F9]' : 'bg-transparent p-1.5'
      }`}
    >
      <div
        className={`flex h-full flex-col overflow-hidden ${
          inPipWindow
            ? 'rounded-none'
            : 'rounded-[22px] shadow-[inset_0_1px_1px_rgba(255,255,255,0.85),0_0_0_1px_rgba(15,23,42,0.1)]'
        }`}
        style={{ backgroundColor: `rgba(255, 255, 255, ${opacity})` }}
      >
        {/* Top Draggable Header */}
        <header className="app-drag flex shrink-0 items-center justify-between gap-2 border-b border-black/[0.06] px-3.5 py-2.5">
          <div className="app-no-drag flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              {isRecording && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  isRecording ? 'bg-emerald-500' : 'bg-[#CBD5E1]'
                }`}
              />
            </span>
            <span className="text-xs font-semibold tracking-[-0.01em]">网课悬浮小窗</span>
          </div>

          <div className="app-no-drag flex items-center gap-1.5">
            {!inPipWindow && (
              <input
                type="range"
                min={0.22}
                max={0.98}
                step={0.02}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="w-12 accent-[#14151A]"
                title="小窗透明度"
              />
            )}

            {isRecording ? (
              <button
                onClick={onStopCapture}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-[#EF4444] text-white shadow-[0_0_10px_rgba(239,68,68,0.45)]"
                title="停止收音"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2.5} />
              </button>
            ) : (
              <button
                onClick={() => onStartCapture('mic')}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.45)]"
                title="开始收音"
              >
                <Mic className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              onClick={onRestoreFull}
              className="flex items-center gap-1 rounded-full bg-[#F4F5F7] px-2.5 py-1 text-[10.5px] font-medium text-[#14151A] hover:bg-[#EAECEF]"
              title="还原课堂工作台"
            >
              <Maximize2 className="h-3 w-3" />
              <span>还原</span>
            </button>
          </div>
        </header>

        {/* Compact Insights Feed */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
          {latestAnswer ? (
            <div className="rounded-2xl bg-[#F0FBF6] p-3 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.18)]">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#059669] shadow-2xs">
                  <CheckCircle2 className="h-3 w-3" />
                  实时应答
                </span>
                {latestAnswer.status === 'streaming' && (
                  <span className="animate-pulse font-mono text-[9.5px] text-[#059669]">LIVE</span>
                )}
              </div>
              <div className="mb-1 text-xs font-semibold text-[#14151A]">{latestAnswer.question}</div>
              <MarkdownLite content={latestAnswer.answer || '正在生成答案...'} compact />
            </div>
          ) : (
            <div className="em-card-subtle p-4 text-center">
              <Sparkles className="mx-auto mb-1.5 h-4 w-4 text-[#4F46E5]" />
              <p className="text-xs font-semibold text-[#14151A]">网课小窗已置顶</p>
              <p className="mt-1 text-[11px] text-[#667085]">
                全屏看网课时，老师提问与争议点会第一时间在这里弹出。
              </p>
            </div>
          )}

          {latestCritique && (
            <div className="rounded-2xl bg-[#FFF9EB] p-3 text-xs shadow-[inset_0_0_0_1px_rgba(245,158,11,0.2)]">
              <div className="mb-1 flex items-center gap-1 font-semibold text-[#C27803]">
                <MessageSquareWarning className="h-3.5 w-3.5" />
                <span>主动质疑 · {latestCritique.title}</span>
              </div>
              <p className="text-[11.5px] leading-relaxed text-[#475467]">{latestCritique.analysis}</p>
              {latestCritique.suggested_question && (
                <p className="mt-1.5 rounded-xl bg-white/95 px-2.5 py-1.5 text-[11px] text-[#92400E]">
                  <strong>建议提问：</strong>
                  {latestCritique.suggested_question}
                </p>
              )}
            </div>
          )}

          {session.summary.key_points.length > 0 && (
            <div className="em-card-subtle p-3">
              <div className="mb-1 text-[10.5px] font-semibold text-[#4F46E5]">
                当前要点 {session.summary.current_topic ? `· ${session.summary.current_topic}` : ''}
              </div>
              <ul className="space-y-1 text-[11.5px] text-[#374151]">
                {session.summary.key_points.slice(-3).map((pt, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#0F5E59]" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Bottom Live Word-by-Word Ticker */}
        <div className="shrink-0 space-y-1.5 border-t border-black/[0.06] bg-[#FAFBFD] px-3 py-2">
          {interim?.text ? (
            <div className="flex items-start gap-1.5 text-[11.5px] text-[#14151A]">
              <Zap className="mt-0.5 h-3 w-3 shrink-0 text-[#4F46E5]" />
              <p className="line-clamp-2 leading-snug">
                <span className="mr-1 font-semibold text-[#4F46E5]">{interim.speaker_label}:</span>
                {interim.text}
                <span className="ml-0.5 inline-block h-3 w-0.5 animate-pulse bg-[#4F46E5] align-middle" />
              </p>
            </div>
          ) : latestSeg ? (
            <p className="line-clamp-2 text-[11px] text-[#667085]">
              <span className="mr-1 font-semibold text-[#14151A]">{latestSeg.speaker_label}:</span>
              {latestSeg.text}
            </p>
          ) : null}

          <form onSubmit={handleQuickSend} className="flex items-center gap-1.5">
            <input
              type="text"
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder="快速输入问题..."
              className="flex-1 rounded-xl bg-white px-2.5 py-1.5 text-[11px] text-[#14151A] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!quickText.trim()}
              className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#14151A] text-white disabled:opacity-30"
            >
              <Send className="h-3 w-3" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
