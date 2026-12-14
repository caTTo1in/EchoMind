import React, { useEffect, useState } from 'react';
import {
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Check,
  Trash2,
  ArrowUpRight,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  GripVertical,
  FileText,
  ArchiveRestore,
  Plus,
  Download,
  Captions,
} from 'lucide-react';
import { api } from '../lib/api';
import type { SessionState, SessionSummaryItem } from '../types';
import { MarkdownLite } from './MarkdownLite';
import { AudioPlayerBar } from './AudioPlayerBar';

interface Props {
  archivedSessions: SessionSummaryItem[];
  folders: string[];
  activeSessionId: string;
  searchQuery: string;
  onRefreshAll: () => Promise<void>;
  onCreateFolder: (name: string) => Promise<void>;
  onDeleteFolder: (name: string) => Promise<void>;
  onMoveToFolder: (sessionId: string, folder: string) => Promise<void>;
  onUnarchive: (sessionId: string) => Promise<void>;
  onOpenSession: (sessionId: string) => void;
  onSyncIfCurrent: (updated: SessionState) => void;
  onNotify: (level: 'info' | 'warning' | 'error', msg: string) => void;
}

function relativeAge(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

/**
 * P1-Inspired Folder-Tree Archive Library with Native HTML5 Drag-and-Drop:
 * Displays summarized/archived sessions organized into custom folders.
 * Drag any session onto any folder (or "未分类") to organize effortlessly.
 */
export const MaterialsLibraryView: React.FC<Props> = ({
  archivedSessions,
  folders,
  activeSessionId,
  searchQuery,
  onRefreshAll,
  onCreateFolder,
  onDeleteFolder,
  onMoveToFolder,
  onUnarchive,
  onOpenSession,
  onSyncIfCurrent,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<SessionState | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Drag & Drop state
  const [draggingSessionId, setDraggingSessionId] = useState<string | null>(null);
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null); // "__root__" or folder name

  // Inline rename & detail view tabs
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [detailTab, setDetailTab] = useState<'report' | 'transcript'>('report');
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);

  const filtered = archivedSessions.filter((s) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.title.toLowerCase().includes(q) ||
      (s.folder || '').toLowerCase().includes(q) ||
      (s.current_topic || '').toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    if (filtered.length === 0) {
      setSelectedId('');
      return;
    }
    if (!selectedId || !filtered.some((s) => s.id === selectedId)) {
      const matchActive = filtered.find((s) => s.id === activeSessionId);
      setSelectedId(matchActive ? matchActive.id : filtered[0].id);
    }
  }, [filtered, selectedId, activeSessionId]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let mounted = true;
    setLoadingDetail(true);
    api
      .getSession(selectedId)
      .then((full) => {
        if (!mounted) return;
        setDetail(full);
        setTitleDraft(full.title);
        setEditingTitle(false);
        setExpandedDocId(null);
      })
      .catch(() => {
        if (mounted) setDetail(null);
      })
      .finally(() => {
        if (mounted) setLoadingDetail(false);
      });
    return () => {
      mounted = false;
    };
  }, [selectedId]);

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    await onCreateFolder(name);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleDropOnFolder = async (targetFolder: string, e: React.DragEvent) => {
    e.preventDefault();
    const droppedId = e.dataTransfer.getData('text/plain') || draggingSessionId;
    setDragOverFolder(null);
    setDraggingSessionId(null);
    if (!droppedId) return;
    await onMoveToFolder(droppedId, targetFolder);
    if (detail?.id === droppedId) {
      setDetail({ ...detail, folder: targetFolder });
    }
  };

  const commitRename = async () => {
    if (!detail) return;
    const next = titleDraft.trim();
    setEditingTitle(false);
    if (!next || next === detail.title) {
      setTitleDraft(detail.title);
      return;
    }
    try {
      const updated = await api.renameSession(detail.id, next);
      setDetail(updated);
      onSyncIfCurrent(updated);
      await onRefreshAll();
      onNotify('info', `已重命名为「${next}」`);
    } catch (err) {
      onNotify('error', `重命名失败: ${(err as Error).message}`);
    }
  };

  const unfiledItems = filtered.filter((s) => !s.folder || !folders.includes(s.folder));

  const renderSessionTreeRow = (item: SessionSummaryItem) => {
    const isSelected = item.id === selectedId;
    return (
      <div
        key={item.id}
        draggable
        onDragStart={(e) => {
          setDraggingSessionId(item.id);
          e.dataTransfer.setData('text/plain', item.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDraggingSessionId(null);
          setDragOverFolder(null);
        }}
        onClick={() => setSelectedId(item.id)}
        className={`group flex cursor-grab items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition active:cursor-grabbing ${
          isSelected
            ? 'bg-[#14151A] font-medium text-white shadow-[0_4px_12px_-4px_rgba(17,19,24,0.4)]'
            : 'text-[#374151] hover:bg-[#F3F4F6]'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <GripVertical
            className={`h-3.5 w-3.5 shrink-0 opacity-0 transition group-hover:opacity-70 ${
              isSelected ? 'text-white/60' : 'text-[#98A2B3]'
            }`}
          />
          <span className="truncate">{item.title}</span>
        </div>
        <span
          className={`shrink-0 font-mono text-[10px] tabular-nums ${
            isSelected ? 'text-white/60' : 'text-[#98A2B3]'
          }`}
        >
          {relativeAge(item.created_at)}
        </span>
      </div>
    );
  };

  return (
    <div className="em-studio-canvas flex min-w-0 flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between border-b border-black/[0.06] bg-white/90 px-5 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-[#14151A]">资料库</span>
          <span className="text-[#D0D5DD]">·</span>
          <span className="text-[#8C93A3]">
            收纳已总结归档的课程与面试，支持新建文件夹并拖拽听写条目归类
          </span>
        </div>
        <span className="rounded-full bg-[#F4F5F7] px-3 py-1 font-mono text-[10.5px] font-medium text-[#525866]">
          {filtered.length} ARCHIVED
        </span>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 p-4 md:grid-cols-12">
        {/* LEFT (4 cols): P1-Inspired Folder Tree with Drag & Drop */}
        <section className="em-card flex min-h-0 flex-col overflow-hidden md:col-span-4">
          <div className="flex shrink-0 items-center justify-between border-b border-black/[0.05] px-4 py-2.5">
            <span className="text-xs font-semibold text-[#14151A]">归档目录</span>
            <button
              type="button"
              onClick={() => setCreatingFolder((v) => !v)}
              className="em-btn em-btn-soft h-7 px-2.5 text-[11px]"
              title="新建文件夹"
            >
              <FolderPlus className="h-3.5 w-3.5 text-[#525866]" />
              <span>新建文件夹</span>
            </button>
          </div>

          {creatingFolder && (
            <form
              onSubmit={handleCreateFolderSubmit}
              className="flex items-center gap-1.5 border-b border-black/[0.05] bg-[#FAFBFD] px-3 py-2"
            >
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="输入文件夹名（如：高等数学）"
                className="flex-1 rounded-xl bg-white px-2.5 py-1.5 text-xs text-[#14151A] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1)] focus:shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
              />
              <button type="submit" className="em-btn em-btn-primary px-3 py-1.5 text-xs">
                <Plus className="h-3 w-3" />
              </button>
            </form>
          )}

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {/* Custom Folders (Each is a Drop Target!) */}
            {folders.map((folderName) => {
              const items = filtered.filter((s) => s.folder === folderName);
              const isCollapsed = Boolean(collapsedFolders[folderName]);
              const isDropTarget = dragOverFolder === folderName;

              return (
                <div
                  key={folderName}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverFolder !== folderName) setDragOverFolder(folderName);
                  }}
                  onDragLeave={() => {
                    if (dragOverFolder === folderName) setDragOverFolder(null);
                  }}
                  onDrop={(e) => handleDropOnFolder(folderName, e)}
                  className={`rounded-2xl p-1.5 transition ${isDropTarget ? 'em-drop-active' : ''}`}
                >
                  <div className="group flex items-center justify-between gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F4F5F7]">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedFolders((prev) => ({
                          ...prev,
                          [folderName]: !prev[folderName],
                        }))
                      }
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#8C93A3]" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8C93A3]" />
                      )}
                      {isCollapsed ? (
                        <Folder className="h-3.5 w-3.5 shrink-0 text-[#525866]" />
                      ) : (
                        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#0F5E59]" />
                      )}
                      <span className="truncate font-semibold text-[#14151A]">{folderName}</span>
                      <span className="font-mono text-[10px] text-[#98A2B3]">{items.length}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteFolder(folderName)}
                      className="rounded-full p-1 text-[#98A2B3] opacity-0 transition group-hover:opacity-100 hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                      title="删除文件夹（内部资料将移回未分类）"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  {!isCollapsed && (
                    <div className="mt-1 space-y-0.5 pl-4">
                      {items.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[#E4E7EC] px-2.5 py-2 text-[10.5px] text-[#98A2B3]">
                          拖拽听写条目到此文件夹
                        </div>
                      ) : (
                        items.map(renderSessionTreeRow)
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Unfiled / Root Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverFolder !== '__root__') setDragOverFolder('__root__');
              }}
              onDragLeave={() => {
                if (dragOverFolder === '__root__') setDragOverFolder(null);
              }}
              onDrop={(e) => handleDropOnFolder('', e)}
              className={`rounded-2xl p-1.5 transition ${
                dragOverFolder === '__root__' ? 'em-drop-active' : ''
              }`}
            >
              <div className="flex items-center justify-between px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#98A2B3]">
                <span>未分类归档 ({unfiledItems.length})</span>
                {draggingSessionId && <span className="text-[#4F46E5]">拖回此处取消分类</span>}
              </div>

              <div className="mt-1 space-y-0.5">
                {unfiledItems.length === 0 ? (
                  <div className="px-2 py-4 text-center text-[11px] text-[#98A2B3]">
                    {archivedSessions.length === 0
                      ? '暂无已总结归档，在课堂/面试结束后点「结束并总结」会自动进入这里'
                      : '所有归档均已整理进文件夹'}
                  </div>
                ) : (
                  unfiledItems.map(renderSessionTreeRow)
                )}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT (8 cols): Clean Editorial Detail Viewer */}
        <section className="em-card flex min-h-0 flex-col overflow-hidden md:col-span-8">
          {loadingDetail || !detail ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center text-xs text-[#98A2B3]">
              <FolderOpen className="mb-2 h-6 w-6" strokeWidth={1.5} />
              <p className="font-medium text-[#525866]">
                {loadingDetail ? '加载归档中...' : '选择左侧一条已归档记录查看总结、录音与课件'}
              </p>
              <p className="mt-1 text-[11px]">
                未总结的听写记录存放在左侧「草稿箱」中，总结或手动归档后会汇集到这里。
              </p>
            </div>
          ) : (
            <>
              {/* Editable Title + Actions Header */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] px-5 py-3">
                <div className="min-w-0 flex-1">
                  {editingTitle ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={titleDraft}
                        autoFocus
                        onChange={(e) => setTitleDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename();
                          if (e.key === 'Escape') {
                            setTitleDraft(detail.title);
                            setEditingTitle(false);
                          }
                        }}
                        className="w-full max-w-xs rounded-lg bg-[#F4F5F7] px-2.5 py-1 text-sm font-semibold text-[#14151A] shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
                      />
                      <button onClick={commitRename} className="em-btn em-btn-primary px-3 py-1 text-xs">
                        <Check className="h-3.5 w-3.5" />
                        <span>保存</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-sm font-bold text-[#14151A]">{detail.title}</h2>
                      <button
                        onClick={() => setEditingTitle(true)}
                        className="em-btn em-btn-soft px-2 py-0.5 text-[10.5px]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>改标题</span>
                      </button>
                      {detail.folder && (
                        <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-medium text-[#4F46E5]">
                          📁 {detail.folder}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={api.exportSessionUrl(detail.id, 'markdown')}
                    download={`${detail.title}.md`}
                    className="em-btn em-btn-soft px-3 py-1.5 text-xs text-[#0F5E59]"
                    title="一键导出完整 Markdown（纪要 + 笔记 + 问答 + 逐字稿，适合 Obsidian / Notion）"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>导出 MD</span>
                  </a>

                  {detail.transcripts.length > 0 && (
                    <a
                      href={api.exportSessionUrl(detail.id, 'srt')}
                      download={`${detail.title}.srt`}
                      className="em-btn em-btn-soft px-3 py-1.5 text-xs text-[#4F46E5]"
                      title="导出带时间戳的 SRT 字幕文件"
                    >
                      <Captions className="h-3.5 w-3.5" />
                      <span>导出 SRT</span>
                    </a>
                  )}

                  <button
                    onClick={async () => {
                      await onUnarchive(detail.id);
                    }}
                    className="em-btn em-btn-soft px-3 py-1.5 text-xs text-[#525866]"
                    title="移回草稿箱"
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    <span>移回草稿</span>
                  </button>

                  <button
                    onClick={() => onOpenSession(detail.id)}
                    className="em-btn em-btn-primary px-3.5 py-1.5 text-xs"
                  >
                    <span>打开工作台</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                {detail.has_audio && (
                  <AudioPlayerBar
                    sessionId={detail.id}
                    durationHint={detail.audio_duration_sec || 0}
                  />
                )}

                {/* Uploaded Files (Clickable to Open Directly!) */}
                {detail.documents.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8C93A3]">
                      关联课件与笔记 ({detail.documents.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {detail.documents.map((doc) => {
                        const fileUrl = api.docFileUrl(detail.id, doc.id);
                        const isExp = expandedDocId === doc.id;
                        return (
                          <div key={doc.id} className="w-full sm:w-auto">
                            <div className="flex items-center gap-1.5 rounded-full bg-[#F4F5F7] px-3 py-1.5 text-xs shadow-[inset_0_0_0_1px_rgba(15,23,42,0.05)]">
                              <FileText className="h-3.5 w-3.5 text-[#525866]" />
                              <button
                                type="button"
                                onClick={async () => {
                                  if (doc.has_file) {
                                    try {
                                      await api.openDocumentLocal(detail.id, doc.id);
                                      return;
                                    } catch {
                                      window.open(fileUrl, '_blank', 'noopener,noreferrer');
                                      return;
                                    }
                                  }
                                  setExpandedDocId(isExp ? null : doc.id);
                                }}
                                className="max-w-[200px] truncate font-medium text-[#14151A] hover:underline"
                                title={doc.has_file ? '点击直接用系统默认软件打开原文件' : '点击查看内容'}
                              >
                                {doc.title}
                              </button>
                              {doc.has_file && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await api.openDocumentLocal(detail.id, doc.id);
                                    } catch {
                                      window.open(fileUrl, '_blank', 'noopener,noreferrer');
                                    }
                                  }}
                                  className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0F5E59] shadow-2xs hover:bg-[#ECFDF3]"
                                >
                                  <ExternalLink className="h-2.5 w-2.5" />
                                  打开原文件
                                </button>
                              )}
                            </div>
                            {!doc.has_file && isExp && (
                              <div className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#FAFBFD] p-3 text-xs leading-relaxed text-[#374151] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.05)]">
                                {doc.content}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Report / Transcript Switcher */}
                <div className="flex items-center justify-between">
                  <div className="em-tray inline-flex rounded-full p-[3px] text-xs">
                    <button
                      onClick={() => setDetailTab('report')}
                      className={`rounded-full px-3.5 py-1 font-medium transition ${
                        detailTab === 'report'
                          ? 'bg-white text-[#14151A] shadow-2xs'
                          : 'text-[#667085] hover:text-[#14151A]'
                      }`}
                    >
                      总结与纪要
                    </button>
                    <button
                      onClick={() => setDetailTab('transcript')}
                      className={`rounded-full px-3.5 py-1 font-medium transition ${
                        detailTab === 'transcript'
                          ? 'bg-white text-[#14151A] shadow-2xs'
                          : 'text-[#667085] hover:text-[#14151A]'
                      }`}
                    >
                      听写原文 ({detail.transcripts.length})
                    </button>
                  </div>
                </div>

                {detailTab === 'report' ? (
                  <div className="space-y-4">
                    {detail.user_notes && (
                      <div className="rounded-2xl bg-[#FFFBEB] p-4 shadow-[inset_0_0_0_1px_rgba(245,158,11,0.18)]">
                        <div className="mb-1 text-[11px] font-semibold text-[#B45309]">随堂个人笔记</div>
                        <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#374151]">
                          {detail.user_notes}
                        </p>
                      </div>
                    )}
                    <div className="rounded-2xl bg-[#FAFBFD] p-5 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.045)]">
                      <MarkdownLite
                        content={
                          detail.final_report ||
                          detail.summary.notes_markdown ||
                          detail.summary.rolling_memory ||
                          '暂无总结内容'
                        }
                      />
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#FAFBFD] p-5 text-[13.5px] leading-[1.85] text-[#1F2937] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.045)]">
                    {detail.transcripts.length === 0
                      ? '暂无听写原文'
                      : detail.transcripts.map((s) => s.text).join(' ')}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
