import React, { useRef, useState } from 'react';
import {
  Mic,
  Square,
  Send,
  Sparkles,
  FileAudio,
  Loader2,
  RefreshCw,
  FileCheck2,
  Zap,
  Pencil,
  Check,
} from 'lucide-react';
import type { MobileSession, MobileSettings } from '../types';
import { MarkdownLite } from './MarkdownLite';

interface Props {
  session: MobileSession;
  settings: MobileSettings;
  isRecording: boolean;
  interimText: string;
  audioLevel: number;
  generatingMinutes: boolean;
  generatingReport: boolean;
  importingAudio: boolean;
  onToggleRecord: () => void;
  onImportAudioFile: (file: File) => void;
  onSendManualText: (text: string) => void;
  onAskQuestion: (question: string) => void;
  onEditTranscript: (segId: string, nextText: string) => void;
  onUpdateNotes: (notes: string) => void;
  onRefreshMinutes: () => void;
  onGenerateReport: () => void;
}

export const ClassroomTab: React.FC<Props> = ({
  session,
  settings,
  isRecording,
  interimText,
  audioLevel,
  generatingMinutes,
  generatingReport,
  importingAudio,
  onToggleRecord,
  onImportAudioFile,
  onSendManualText,
  onAskQuestion,
  onEditTranscript,
  onUpdateNotes,
  onRefreshMinutes,
  onGenerateReport,
}) => {
  const [subTab, setSubTab] = useState<'live' | 'minutes' | 'notes'>('live');
  const [inputText, setInputText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = inputText.trim();
    if (!t) return;
    setInputText('');
    onSendManualText(t);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Sub-navigation Pill Switcher */}
      <div className="shrink-0 px-4 pt-2.5 pb-2">
        <div className="grid grid-cols-3 rounded-2xl bg-black/[0.05] p-1 text-xs font-medium">
          {[
            { id: 'live', label: `听写 (${session.transcripts.length})` },
            { id: 'minutes', label: '课程纪要' },
            { id: 'notes', label: '随堂笔记' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as 'live' | 'minutes' | 'notes')}
              className={`rounded-xl py-2 transition ${
                subTab === t.id
                  ? 'bg-white font-semibold text-[#14151A] shadow-xs'
                  : 'text-[#667085]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Area */}
      {subTab === 'live' && (
        <>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
            {session.transcripts.length === 0 && !interimText && (
              <div className="mt-8 rounded-3xl border border-black/[0.06] bg-white p-6 text-center shadow-xs">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4F1] text-[#0F5E59]">
                  <Mic className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold text-[#14151A]">随时随地开始听写</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
                  点下方绿色按钮开启手机实时听写，或导入手机录音机文件。
                  当前语音引擎：
                  <span className="font-semibold text-[#0F5E59]">
                    {settings.asrMode === 'web_speech' ? '浏览器免费原生识别' : settings.asrModel}
                  </span>
                </p>
              </div>
            )}

            {/* Latest AI Answer Cards */}
            {session.answers.slice(-3).map((ans) => (
              <div
                key={ans.id}
                className="rounded-2xl border-l-4 border-[#10B981] bg-[#F2FBF7] p-3.5 shadow-2xs"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-[#065F46]">
                  <span className="flex items-center gap-1.5 truncate">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{ans.question}</span>
                  </span>
                  {ans.status === 'streaming' && (
                    <span className="shrink-0 animate-pulse font-mono text-[10px] text-[#059669]">
                      生成中...
                    </span>
                  )}
                </div>
                <MarkdownLite content={ans.answer || '正在思考...'} />
              </div>
            ))}

            {/* Continuous Transcript Stream */}
            <div className="space-y-2.5">
              {session.transcripts.map((seg) => (
                <div
                  key={seg.id}
                  className="rounded-2xl border border-black/[0.05] bg-white p-3.5 shadow-2xs"
                >
                  <div className="mb-1 flex items-center justify-between text-[11px] text-[#98A2B3]">
                    <span className="font-mono tabular-nums">
                      {new Date(seg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(seg.id);
                          setEditDraft(seg.text);
                        }}
                        className="inline-flex items-center gap-0.5 text-[#667085]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>修正</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onAskQuestion(seg.text)}
                        className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 font-medium text-[#4F46E5]"
                      >
                        AI 回答
                      </button>
                    </div>
                  </div>

                  {editingId === seg.id ? (
                    <div className="space-y-2 pt-1">
                      <textarea
                        rows={3}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="w-full rounded-xl border border-[#4F46E5] bg-[#FAFBFD] p-2 text-sm text-[#14151A] focus:outline-none"
                      />
                      <div className="flex justify-end gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-full px-3 py-1 text-[#667085]"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editDraft.trim()) onEditTranscript(seg.id, editDraft.trim());
                            setEditingId(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#14151A] px-3 py-1 font-medium text-white"
                        >
                          <Check className="h-3 w-3" />
                          <span>保存</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[14.5px] leading-relaxed text-[#1F2937]">{seg.text}</p>
                  )}
                </div>
              ))}

              {interimText && (
                <div className="rounded-2xl border border-[#4F46E5]/25 bg-[#EEF2FF]/60 p-3.5">
                  <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#4F46E5]">
                    <Zap className="h-3 w-3" />
                    <span>正在听写...</span>
                  </div>
                  <p className="text-[14.5px] leading-relaxed text-[#14151A]">
                    {interimText}
                    <span className="ml-1 inline-block h-3.5 w-0.5 animate-pulse bg-[#4F46E5] align-middle" />
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Composer & Tactile Record Dock */}
          <div className="shrink-0 space-y-2 border-t border-black/[0.06] bg-white px-4 pt-2.5 pb-3">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="手动输入问题或课堂内容，回车直接问 AI..."
                className="min-w-0 flex-1 rounded-full bg-[#F4F5F7] px-3.5 py-2 text-xs text-[#14151A] placeholder-[#98A2B3] focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#14151A] text-white disabled:opacity-35"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>

            <div className="flex items-center justify-between gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.flac,.webm"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportAudioFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={importingAudio}
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 rounded-full bg-[#F4F5F7] px-3 py-2 text-xs font-medium text-[#374151] active:scale-95 disabled:opacity-50"
              >
                {importingAudio ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4F46E5]" />
                ) : (
                  <FileAudio className="h-3.5 w-3.5 text-[#4F46E5]" />
                )}
                <span>{importingAudio ? '识别中' : '导入录音'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleRecord}
                className={`flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-xs font-semibold text-white shadow-sm transition active:scale-[0.98] ${
                  isRecording ? 'bg-[#E11D48]' : 'bg-[#0F5E59]'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>
                      停止收音 {audioLevel > 0.01 ? '●' : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    <span>开始手机听写</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={generatingReport || session.transcripts.length === 0}
                onClick={onGenerateReport}
                className="flex items-center gap-1 rounded-full bg-[#14151A] px-3 py-2 text-xs font-medium text-white active:scale-95 disabled:opacity-35"
              >
                {generatingReport ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileCheck2 className="h-3.5 w-3.5" />
                )}
                <span>总结</span>
              </button>
            </div>
          </div>
        </>
      )}

      {subTab === 'minutes' && (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#525866]">AI 结构化课程纪要</span>
            <button
              type="button"
              disabled={generatingMinutes || session.transcripts.length === 0}
              onClick={onRefreshMinutes}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#14151A] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
            >
              <RefreshCw className={`h-3 w-3 ${generatingMinutes ? 'animate-spin' : ''}`} />
              <span>{generatingMinutes ? '整理中...' : '刷新纪要'}</span>
            </button>
          </div>
          <div className="rounded-3xl border border-black/[0.06] bg-white p-4 shadow-2xs">
            {session.finalReport ? (
              <MarkdownLite content={session.finalReport} />
            ) : session.minutesMarkdown ? (
              <MarkdownLite content={session.minutesMarkdown} />
            ) : (
              <p className="py-8 text-center text-xs text-[#98A2B3]">
                听写几句后，点右上角「刷新纪要」或底部「总结」即可自动生成结构化干货纪要。
              </p>
            )}
          </div>
        </div>
      )}

      {subTab === 'notes' && (
        <div className="flex flex-1 flex-col px-4 pb-4">
          <textarea
            value={session.notes}
            onChange={(e) => onUpdateNotes(e.target.value)}
            placeholder="随堂记下公式、灵感或重点待办（自动保存在手机本地）..."
            className="flex-1 resize-none rounded-3xl border border-black/[0.06] bg-white p-4 text-[14.5px] leading-relaxed text-[#14151A] placeholder-[#98A2B3] shadow-2xs focus:border-[#0F5E59] focus:outline-none"
          />
        </div>
      )}
    </div>
  );
};
