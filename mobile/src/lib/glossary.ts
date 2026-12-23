const SPLIT_RE = /\s*(?:->|=>|→|=|：)\s*/;

export function parseGlossary(raw: string): { rules: [string, string][]; terms: string[] } {
  const rules: [string, string][] = [];
  const terms: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of (raw || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(SPLIT_RE);
    if (parts.length >= 2 && parts[0].trim() && parts[1].trim()) {
      const src = parts[0].trim();
      const dst = parts.slice(1).join(' ').trim();
      rules.push([src, dst]);
      if (!seen.has(dst)) {
        seen.add(dst);
        terms.push(dst);
      }
    } else if (!seen.has(line)) {
      seen.add(line);
      terms.push(line);
    }
  }

  rules.sort((a, b) => b[0].length - a[0].length);
  return { rules, terms };
}

export function applyGlossary(text: string, rawGlossary: string): string {
  if (!text || !rawGlossary) return text;
  const { rules } = parseGlossary(rawGlossary);
  let out = text;
  for (const [src, dst] of rules) {
    const escaped = src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'gi'), () => dst);
  }
  return out;
}

export function glossaryHint(rawGlossary: string): string {
  const { terms } = parseGlossary(rawGlossary);
  if (terms.length === 0) return '';
  return `\n优先使用以下专业术语与正确拼写：${terms.slice(0, 35).join('、')}`;
}
