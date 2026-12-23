import React, { useMemo, useState } from 'react';
import { Search, Download, Trash2, ArrowUpRight, FileText, ChevronLeft } from 'lucide-react';
import type { MobileSession } from '../types';
import { buildSessionMarkdown, downloadTextFile } from '../lib/storage';
import { MarkdownLite } from './MarkdownLite';

interface Props {
  sessions: MobileSession[];
  activeSessionId: string;
  onOpenSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
}

export const LibraryTab: React.FC<Props> = ({
  sessions,
  activeSessionId,
  onOpenSession,
  onDeleteSession,
}) => {
  const [query, setQuery] = useState('');
  const [inspectId, setInspectId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) => {
      const hay = [
        s.title,
        s.notes,
        s.minutesMarkdown,
        s.finalReport,
        ...s.transcripts.map((t) => t.text),
      ]
        .join('\n')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [sessions, query]);

  const inspected = sessions.find((s) => s.id === inspectId) || null;

  if (inspected) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-black/[0.06] bg-white px-4 py-2.5">
          <button
            type="button"
            onClick={() => setInspectId(null)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#525866]"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>返回列表</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadTextFile(`${inspected.title}.md`, buildSessionMarkdown(inspected))
              }
              className="inline-flex items-center gap-1 rounded-full bg-[#E6F4F1] px-3 py-1.5 text-xs font-semibold text-[#0F5E59]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出 MD</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenSession(inspected.id)}
              className="inline-flex items-center gap-1 rounded-full bg-[#14151A] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <span>继续听写</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <h2 className="text-base font-bold text-[#14151A]">{inspected.title}</h2>

          {(inspected.finalReport || inspected.minutesMarkdown) && (
            <div className="rounded-3xl bg-white p-4 shadow-2xs">
              <div className="mb-2 text-xs font-semibold text-[#0F5E59]">复盘总结 / 纪要</div>
              <MarkdownLite content={inspected.finalReport || inspected.minutesMarkdown} />
            </div>
          )}

          {inspected.notes.trim() && (
            <div className="rounded-3xl bg-white p-4 shadow-2xs">
              <div className="mb-2 text-xs font-semibold text-[#4F46E5]">随堂笔记</div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#374151]">
                {inspected.notes}
              </p>
            </div>
          )}

          <div className="rounded-3xl bg-white p-4 shadow-2xs">
            <div className="mb-2 text-xs font-semibold text-[#525866]">
              听写原文 ({inspected.transcripts.length} 段)
            </div>
            {inspected.transcripts.length === 0 ? (
              <p className="text-xs text-[#98A2B3]">暂无听写记录</p>
            ) : (
              <div className="space-y-2.5 text-sm leading-relaxed text-[#1F2937]">
                {inspected.transcripts.map((t) => (
                  <p key={t.id}>{t.text}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="shrink-0 px-4 pt-3 pb-2">
        <div className="flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 shadow-2xs">
          <Search className="h-4 w-4 text-[#98A2B3]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="全文搜索所有听写、笔记与总结..."
            className="min-w-0 flex-1 bg-transparent text-xs text-[#14151A] placeholder-[#98A2B3] focus:outline-none"
          />
        </div>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto px-4 pb-6">
        {filtered.length === 0 ? (
          <p className="py-12 text-center text-xs text-[#98A2B3]">未找到匹配的记录</p>
        ) : (
          filtered.map((s) => (
            <div
              key={s.id}
              onClick={() => setInspectId(s.id)}
              className={`cursor-pointer rounded-2xl border bg-white p-3.5 shadow-2xs transition active:scale-[0.99] ${
                s.id === activeSessionId ? 'border-[#0F5E59]/40' : 'border-black/[0.05]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[#0F5E59]" />
                    <span className="truncate text-sm font-semibold text-[#14151A]">{s.title}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-[#98A2B3]">
                    <span>{new Date(s.updatedAt).toLocaleDateString()}</span>
                    <span>·</span>
                    <span>{s.transcripts.length} 段听写</span>
                    {s.finalReport && (
                      <span className="rounded-full bg-[#E6F4F1] px-2 py-0.5 text-[10px] font-medium text-[#0F5E59]">
                        已总结
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      downloadTextFile(`${s.title}.md`, buildSessionMarkdown(s));
                    }}
                    className="rounded-full p-2 text-[#525866] hover:bg-black/5"
                    title="导出 Markdown"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm(`确定删除「${s.title}」？`)) onDeleteSession(s.id);
                    }}
                    className="rounded-full p-2 text-[#98A2B3] hover:text-rose-500"
                    title="删除"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
