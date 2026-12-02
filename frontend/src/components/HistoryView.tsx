import React, { useState } from 'react';
import {
  FileEdit,
  Trash2,
  ArrowUpRight,
  Pencil,
  Check,
  Plus,
  Volume2,
  Archive,
} from 'lucide-react';
import type { SessionSummaryItem } from '../types';

interface Props {
  draftSessions: SessionSummaryItem[];
  activeSessionId: string;
  searchQuery: string;
  onOpenSession: (sessionId: string) => void;
  onRenameSession: (sessionId: string, newTitle: string) => Promise<void>;
  onArchiveSession: (sessionId: string) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onCreateNew: () => void;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Drafts Box (草稿箱):
 * Holds unsummarized / unarchived sessions cleanly separated from the Archive Library (资料库).
 */
export const HistoryView: React.FC<Props> = ({
  draftSessions,
  activeSessionId,
  searchQuery,
  onOpenSession,
  onRenameSession,
  onArchiveSession,
  onDeleteSession,
  onCreateNew,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = draftSessions.filter((s) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return s.title.toLowerCase().includes(q) || (s.current_topic || '').toLowerCase().includes(q);
  });

  const commitRename = async (id: string, fallback: string) => {
    const val = draft.trim();
    setEditingId(null);
    if (val && val !== fallback) {
      await onRenameSession(id, val);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteSession(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="em-studio-canvas flex min-w-0 flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between border-b border-black/[0.06] bg-white/90 px-5 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-[#14151A]">草稿箱</span>
          <span className="text-[#D0D5DD]">·</span>
          <span className="text-[#8C93A3]">
            尚未总结归档的临时听写与备考草稿（总结或手动归档后自动移入「资料库」）
          </span>
        </div>
        <button onClick={onCreateNew} className="em-btn em-btn-primary px-3.5 py-1.5 text-xs">
          <Plus className="h-3.5 w-3.5" />
          <span>新建会话</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="mx-auto max-w-5xl space-y-2.5">
          {filtered.length === 0 ? (
            <div className="em-card flex flex-col items-center justify-center py-16 text-xs text-[#98A2B3]">
              <FileEdit className="mb-2 h-6 w-6" strokeWidth={1.5} />
              <p className="font-medium text-[#525866]">草稿箱很干净</p>
              <p className="mt-1 text-[11px]">所有已总结的记录均已自动归入「资料库」。</p>
            </div>
          ) : (
            filtered.map((item) => {
              const isCurrent = item.id === activeSessionId;
              return (
                <div
                  key={item.id}
                  className="em-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:-translate-y-[1px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {editingId === item.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={draft}
                            autoFocus
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(item.id, item.title);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="rounded-lg bg-[#F4F5F7] px-2.5 py-0.5 text-xs font-semibold text-[#14151A] shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
                          />
                          <button
                            onClick={() => commitRename(item.id, item.title)}
                            className="em-btn em-btn-primary h-6 w-6 p-0"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-[#14151A]">
                            {item.title}
                          </span>
                          <button
                            onClick={() => {
                              setEditingId(item.id);
                              setDraft(item.title);
                            }}
                            className="rounded-full p-1 text-[#98A2B3] transition hover:bg-[#F4F5F7] hover:text-[#14151A]"
                            title="重命名"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </>
                      )}

                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          item.mode === 'interview'
                            ? 'bg-[#EEF2FF] text-[#4F46E5]'
                            : 'bg-[#ECFDF3] text-[#059669]'
                        }`}
                      >
                        {item.mode === 'interview' ? '面试草稿' : '课堂草稿'}
                      </span>

                      {isCurrent && (
                        <span className="rounded-full bg-[#14151A] px-2 py-0.5 text-[10px] font-medium text-white">
                          当前
                        </span>
                      )}

                      {item.has_audio && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F4F5F7] px-2 py-0.5 text-[10px] font-medium text-[#525866]">
                          <Volume2 className="h-3 w-3 text-[#0F5E59]" />
                          含录音
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[10.5px] tabular-nums text-[#8C93A3]">
                      <span>{formatDateTime(item.created_at)}</span>
                      <span>听写 {item.transcript_count}</span>
                      <span>回答 {item.answer_count}</span>
                      <span>资料 {item.document_count ?? 0}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      onClick={() => onOpenSession(item.id)}
                      className="em-btn em-btn-soft px-3 py-1.5 text-xs"
                    >
                      <span>继续</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>

                    <button
                      onClick={() => onArchiveSession(item.id)}
                      className="em-btn em-btn-soft px-3 py-1.5 text-xs text-[#0F5E59]"
                      title="移入资料库以便文件夹归类"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>归档</span>
                    </button>

                    <button
                      onClick={() => handleDelete(item.id)}
                      disabled={deletingId === item.id}
                      className="em-btn em-btn-danger px-3 py-1.5 text-xs"
                      title="删除草稿及其录音"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{deletingId === item.id ? '删除中' : '删除'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
