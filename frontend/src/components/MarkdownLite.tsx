import React from 'react';

interface Props {
  content: string;
  compact?: boolean;
  tone?: 'light' | 'dark';
}

/** Lightweight, zero-dependency Markdown renderer supporting both Light SaaS and Dark Frost HUD. */
export const MarkdownLite: React.FC<Props> = ({ content, compact = false, tone = 'light' }) => {
  const lines = content.split('\n');
  const isDark = tone === 'dark';

  const textCls = isDark ? 'text-slate-200' : 'text-[#374151]';
  const strongCls = isDark ? 'font-semibold text-white' : 'font-semibold text-[#111318]';
  const codeCls = isDark
    ? 'rounded bg-white/10 px-1.5 py-0.5 text-[0.88em] text-cyan-300'
    : 'rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[0.88em] text-[#0F5E59]';
  const h1Cls = isDark ? 'pt-1 text-base font-bold text-white' : 'pt-1 text-lg font-bold text-[#111318]';
  const h2Cls = isDark
    ? 'pt-2.5 text-sm font-semibold text-cyan-300 border-b border-white/10 pb-1'
    : 'pt-3 text-base font-semibold text-[#111318] border-b border-[#E6E8EE] pb-1';
  const h3Cls = isDark ? 'pt-2 text-xs font-semibold text-indigo-300' : 'pt-2 text-sm font-semibold text-[#0F5E59]';
  const dotCls = isDark ? 'bg-cyan-400' : 'bg-[#0F5E59]';

  const renderInline = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={idx} className={strongCls}>
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return (
          <code key={idx} className={codeCls}>
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <div className={compact ? 'space-y-1 text-[12.5px] leading-relaxed' : 'space-y-1.5 text-[13.5px] leading-relaxed'}>
      {lines.map((raw, i) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <div key={i} className="h-1" />;

        if (line.startsWith('### ')) {
          return (
            <h4 key={i} className={h3Cls}>
              {renderInline(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={i} className={h2Cls}>
              {renderInline(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h2 key={i} className={h1Cls}>
              {renderInline(line.slice(2))}
            </h2>
          );
        }
        if (/^[-*•]\s+/.test(line.trim())) {
          return (
            <div key={i} className="flex gap-2 pl-0.5">
              <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${dotCls}`} />
              <span className={textCls}>{renderInline(line.trim().replace(/^[-*•]\s+/, ''))}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(line.trim())) {
          const m = line.trim().match(/^(\d+\.)\s+(.*)$/);
          return (
            <div key={i} className="flex gap-2 pl-0.5">
              <span className={`shrink-0 font-mono text-xs pt-0.5 ${isDark ? 'text-cyan-300' : 'text-[#0F5E59]'}`}>
                {m?.[1]}
              </span>
              <span className={textCls}>{renderInline(m?.[2] || line)}</span>
            </div>
          );
        }
        return (
          <p key={i} className={textCls}>
            {renderInline(line)}
          </p>
        );
      })}
    </div>
  );
};
