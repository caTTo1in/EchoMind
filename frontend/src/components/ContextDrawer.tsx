import React, { useState } from 'react';
import { Upload, Trash2, FileText, X, Plus } from 'lucide-react';
import type { ContextDocument, DocCategory, SessionMode } from '../types';

interface Props {
  open: boolean;
  mode: SessionMode;
  documents: ContextDocument[];
  onClose: () => void;
  onAddText: (title: string, category: DocCategory, content: string) => Promise<void>;
  onUploadFile: (category: DocCategory, file: File) => Promise<void>;
  onDeleteDoc: (docId: string) => Promise<void>;
}

const CATEGORY_META: Record<DocCategory, { label: string; bg: string; border: string; badge: string }> = {
  jd: { label: '岗位 JD', bg: '#EEF2FF', border: '#DCE3FF', badge: '#4F46E5' },
  resume: { label: '个人简历', bg: '#FEF7E6', border: '#FBE6B8', badge: '#C27803' },
  slides: { label: '课件 / PPT', bg: '#ECFDF3', border: '#C6F6DC', badge: '#059669' },
  notes: { label: '补充笔记', bg: '#F3F4F6', border: '#E5E7EB', badge: '#374151' },
};

export const ContextDrawer: React.FC<Props> = ({
  open,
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
      await onAddText(title.trim() || CATEGORY_META[category].label, category, textContent.trim());
      setTitle('');
      setTextContent('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#E2E5EC] bg-white text-[#111318] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#EEF0F4] px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-[#111318]">
              {mode === 'interview' ? '面试背景资料（JD / 简历）' : '课堂上下文资料（课件 / 讲义）'}
            </h3>
            <p className="mt-0.5 text-[11px] text-[#6B7280]">
              {mode === 'interview'
                ? '导入后直接注入实时回答上下文，紧密贴合个人真实经历'
                : '支持上传 PPTX / PDF / DOCX / MD，提升专业术语与答题准确度'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#8A92A4] hover:bg-[#F5F6F8] hover:text-[#111318]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Category Pills */}
          <div className="flex gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`flex-1 rounded-full border px-2.5 py-1.5 text-xs font-medium transition ${
                  category === cat
                    ? 'border-[#111318] bg-[#111318] text-white'
                    : 'border-[#E2E5EC] bg-white text-[#525866] hover:bg-[#F5F6F8]'
                }`}
              >
                {CATEGORY_META[cat].label}
              </button>
            ))}
          </div>

          {/* File Upload Dropzone */}
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[#CBD2DE] bg-[#FAFBFD] p-5 text-center transition hover:border-[#0F5E59] hover:bg-[#F2FAF8]">
            <Upload className="h-5 w-5 text-[#0F5E59]" />
            <span className="text-xs font-semibold text-[#111318]">
              {busy ? '正在解析文档...' : `点击上传 ${CATEGORY_META[category].label} 文件`}
            </span>
            <span className="text-[11px] text-[#8A92A4]">支持 .pdf / .docx / .pptx / .md / .txt</span>
            <input
              type="file"
              accept=".pdf,.docx,.pptx,.md,.txt"
              onChange={handleFileChange}
              disabled={busy}
              className="hidden"
            />
          </label>

          {/* Direct Text Paste */}
          <form onSubmit={handlePasteSubmit} className="space-y-2.5">
            <div className="text-xs font-semibold text-[#374151]">或直接粘贴文本</div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`标题（默认：${CATEGORY_META[category].label}）`}
              className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
            />
            <textarea
              rows={5}
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder="在此粘贴岗位 JD、个人简历或课程讲义..."
              className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !textContent.trim()}
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#111318] py-2 text-xs font-medium text-white hover:bg-[#272B36] disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5" />
              添加到当前会话上下文
            </button>
          </form>

          {/* Pastel Document Cards (Reference Image 4 aesthetic) */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-[#6B7280]">已加载资料 ({documents.length})</div>
            {documents.length === 0 ? (
              <div className="rounded-2xl border border-[#EAECEF] bg-[#FAFBFD] p-4 text-center text-xs text-[#8A92A4]">
                暂未导入任何资料
              </div>
            ) : (
              documents.map((doc) => {
                const meta = CATEGORY_META[doc.category] || CATEGORY_META.notes;
                return (
                  <div
                    key={doc.id}
                    className="rounded-2xl border p-2.5"
                    style={{ backgroundColor: meta.bg, borderColor: meta.border }}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span
                        className="rounded-md bg-white px-2 py-0.5 text-[10px] font-bold shadow-2xs"
                        style={{ color: meta.badge }}
                      >
                        {meta.label}
                      </span>
                      <button
                        onClick={() => onDeleteDoc(doc.id)}
                        className="rounded-full p-1 text-[#6B7280] hover:bg-white hover:text-[#E11D48]"
                        title="移除资料"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="rounded-xl bg-white/95 p-2.5 shadow-2xs">
                      <div className="flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#525866]" />
                        <span className="truncate text-xs font-semibold text-[#111318]">{doc.title}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-[#6B7280]">{doc.content}</p>
                      <div className="mt-1 text-[10px] text-[#9CA3AF]">{doc.char_count} 字符</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
