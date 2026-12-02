import React, { useState } from 'react';
import {
  Upload,
  Trash2,
  FileText,
  X,
  Plus,
  ExternalLink,
  Eye,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { api } from '../lib/api';
import type { ContextDocument, DocCategory, SessionMode } from '../types';

interface Props {
  open: boolean;
  sessionId: string;
  mode: SessionMode;
  documents: ContextDocument[];
  onClose: () => void;
  onAddText: (title: string, category: DocCategory, content: string) => Promise<void>;
  onUploadFile: (category: DocCategory, file: File) => Promise<void>;
  onDeleteDoc: (docId: string) => Promise<void>;
}

const CAT_META: Record<DocCategory, { label: string; bg: string; fg: string }> = {
  slides: { label: '课件', bg: '#ECFDF3', fg: '#059669' },
  notes: { label: '补充笔记', bg: '#F3F4F6', fg: '#374151' },
  jd: { label: '岗位 JD', bg: '#EEF2FF', fg: '#4F46E5' },
  resume: { label: '个人简历', bg: '#FEF7E6', fg: '#C27803' },
};

/**
 * Centered Collect UI Modal for uploading slides/notes in Classroom Mode
 * and opening/previewing already-uploaded files directly.
 */
export const ContextModal: React.FC<Props> = ({
  open,
  sessionId,
  mode,
  documents,
  onClose,
  onAddText,
  onUploadFile,
  onDeleteDoc,
}) => {
  const defaultCat: DocCategory = mode === 'interview' ? 'jd' : 'slides';
  const [category, setCategory] = useState<DocCategory>(defaultCat);
  const [title, setTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);

  if (!open) return null;

  const categories: DocCategory[] =
    mode === 'interview' ? ['jd', 'resume', 'notes'] : ['slides', 'notes'];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      await onUploadFile(category, file);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textContent.trim()) return;
    setBusy(true);
    try {
      await onAddText(title.trim() || CAT_META[category].label, category, textContent.trim());
      setTitle('');
      setTextContent('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="app-no-drag fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-6 pt-12 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="em-card flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden bg-white text-[#14151A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-black/[0.06] px-6 py-4">
          <div>
            <h3 className="text-sm font-semibold text-[#14151A]">
              {mode === 'interview' ? '面试背景资料' : '本场课件与补充笔记'}
            </h3>
            <p className="mt-0.5 text-[11px] text-[#667085]">
              上传的 PDF / PPTX / Word / TXT 支持点击直接打开预览，并自动作为本场实时上下文
            </p>
          </div>
          <button
            onClick={onClose}
            className="em-btn em-btn-soft h-8 w-8 p-0 text-[#525866]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Category Segmented Tray + File Upload */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="em-tray flex items-center gap-0.5 rounded-full p-[3px] text-xs">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-full px-3.5 py-1 font-medium transition ${
                    category === cat
                      ? 'bg-white text-[#14151A] shadow-[0_1px_3px_rgba(15,23,42,0.1)]'
                      : 'text-[#667085] hover:text-[#14151A]'
                  }`}
                >
                  {CAT_META[cat].label}
                </button>
              ))}
            </div>

            <label className="em-btn em-btn-primary px-4 py-1.5 text-xs">
              <Upload className="h-3.5 w-3.5" />
              <span>{busy ? '正在解析上传...' : `上传 ${CAT_META[category].label} 文件`}</span>
              <input
                type="file"
                accept=".pdf,.docx,.pptx,.md,.txt"
                onChange={handleFileChange}
                disabled={busy}
                className="hidden"
              />
            </label>
          </div>

          {/* Supplemental Note Quick Input */}
          <form onSubmit={handlePasteSubmit} className="em-card-subtle space-y-2.5 p-3.5">
            <div className="flex gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`补充标题（默认：${CAT_META[category].label}）`}
                className="w-48 rounded-xl bg-white px-3 py-1.5 text-xs text-[#14151A] shadow-2xs focus:shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
              />
              <span className="self-center text-[11px] text-[#8C93A3]">直接粘贴补充笔记或讲义内容</span>
            </div>
            <textarea
              rows={3}
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder="在此输入补充笔记、重点公式或课程提纲..."
              className="w-full resize-none rounded-xl bg-white p-3 text-xs leading-relaxed text-[#14151A] shadow-2xs focus:shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy || !textContent.trim()}
                className="em-btn em-btn-soft px-3.5 py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>添加到本场资料</span>
              </button>
            </div>
          </form>

          {/* Uploaded Documents List (Clickable to Open Original File OR Expand Full Text!) */}
          <div className="space-y-2">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8C93A3]">
              已上传文件与笔记 ({documents.length})
            </div>

            {documents.length === 0 ? (
              <div className="em-card-subtle py-8 text-center text-xs text-[#8C93A3]">
                暂未上传课件或补充笔记
              </div>
            ) : (
              <div className="space-y-2">
                {documents.map((doc) => {
                  const meta = CAT_META[doc.category] || CAT_META.notes;
                  const expanded = expandedDocId === doc.id;
                  const fileUrl = api.docFileUrl(sessionId, doc.id);

                  return (
                    <div
                      key={doc.id}
                      className="rounded-2xl bg-[#FAFBFD] p-3 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)] transition hover:bg-[#F5F7FA]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            if (doc.has_file) {
                              try {
                                await api.openDocumentLocal(sessionId, doc.id);
                                return;
                              } catch {
                                window.open(fileUrl, '_blank', 'noopener,noreferrer');
                                return;
                              }
                            }
                            setExpandedDocId(expanded ? null : doc.id);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          title={doc.has_file ? '点击直接用系统默认软件打开原文件' : '点击查看文本内容'}
                        >
                          <FileText className="h-4 w-4 shrink-0 text-[#525866]" />
                          <span className="truncate text-xs font-semibold text-[#14151A] hover:underline">
                            {doc.title}
                          </span>
                          <span
                            className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                            style={{ backgroundColor: meta.bg, color: meta.fg }}
                          >
                            {meta.label}
                          </span>
                          {!doc.has_file && (
                            expanded ? (
                              <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#8C93A3]" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8C93A3]" />
                            )
                          )}
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {doc.has_file ? (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.openDocumentLocal(sessionId, doc.id);
                                } catch {
                                  window.open(fileUrl, '_blank', 'noopener,noreferrer');
                                }
                              }}
                              className="em-btn em-btn-soft px-2.5 py-1 text-[11px]"
                              title="调用本机 PowerPoint / Word / PDF 直接打开原文件"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>打开原文件</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setExpandedDocId(expanded ? null : doc.id)}
                              className="em-btn em-btn-soft px-2.5 py-1 text-[11px]"
                            >
                              <Eye className="h-3 w-3" />
                              <span>{expanded ? '收起' : '查看'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onDeleteDoc(doc.id)}
                            className="em-btn em-btn-danger h-7 w-7 p-0"
                            title="移除资料"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {!doc.has_file && expanded && (
                        <div className="mt-2.5 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl bg-white p-3 text-xs leading-relaxed text-[#374151] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.05)]">
                          {doc.content}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
