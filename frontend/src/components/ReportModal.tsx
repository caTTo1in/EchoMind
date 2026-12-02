import React, { useState } from 'react';
import { Copy, Check, Download, X, FileText } from 'lucide-react';
import { MarkdownLite } from './MarkdownLite';

interface Props {
  open: boolean;
  title: string;
  report: string;
  onClose: () => void;
}

export const ReportModal: React.FC<Props> = ({ open, title, report, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(report);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([report], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title || 'echomind-summary'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="app-no-drag fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 pt-12 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="app-no-drag flex h-[82vh] w-full max-w-3xl flex-col rounded-2xl border border-[#E2E5EC] bg-white text-[#111318] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EEF0F4] px-6 py-4">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#0F5E59]" />
            <h2 className="text-sm font-semibold">{title} · 最终总结报告</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-full border border-[#E2E5EC] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F5F6F8]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#059669]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? '已复制' : '复制 Markdown'}
            </button>
            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 rounded-full bg-[#111318] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#272B36]"
            >
              <Download className="h-3.5 w-3.5" />
              导出 .md
            </button>
            <button
              onClick={onClose}
              className="rounded-full p-1.5 text-[#8A92A4] hover:bg-[#F5F6F8] hover:text-[#111318]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <MarkdownLite content={report} />
        </div>
      </div>
    </div>
  );
};
