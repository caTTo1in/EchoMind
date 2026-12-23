import React from 'react';

interface Props {
  content: string;
  tone?: 'light' | 'dark';
}

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="rounded bg-black/10 px-1 py-0.5 font-mono text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const MarkdownLite: React.FC<Props> = ({ content, tone = 'light' }) => {
  const lines = (content || '').split('\n');
  const isDark = tone === 'dark';

  return (
    <div className={`space-y-1.5 text-[14px] leading-relaxed ${isDark ? 'text-white/95' : 'text-[#1F2937]'}`}>
      {lines.map((raw, idx) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <div key={idx} className="h-1" />;
        if (line.startsWith('### ')) {
          return (
            <h4 key={idx} className={`pt-1 text-[14px] font-bold ${isDark ? 'text-emerald-300' : 'text-[#14151A]'}`}>
              {renderInline(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={idx} className={`pt-1.5 text-[15px] font-bold ${isDark ? 'text-emerald-300' : 'text-[#14151A]'}`}>
              {renderInline(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h2 key={idx} className={`pt-1.5 text-[16px] font-bold ${isDark ? 'text-white' : 'text-[#14151A]'}`}>
              {renderInline(line.slice(2))}
            </h2>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${isDark ? 'bg-emerald-400' : 'bg-[#0F5E59]'}`} />
              <div className="min-w-0 flex-1">{renderInline(line.replace(/^[-*•]\s+/, ''))}</div>
            </div>
          );
        }
        return <p key={idx}>{renderInline(line)}</p>;
      })}
    </div>
  );
};
