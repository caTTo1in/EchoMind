from __future__ import annotations

import re
from typing import List, Tuple

_MAPPING_SPLIT_RE = re.compile(r"\s*(?:->|=>|→|=|：)\s*")


def parse_glossary(raw_glossary: str) -> Tuple[List[Tuple[str, str]], List[str]]:
    """
    Parses a user-configured glossary string (one entry per line).
    Supports both explicit ASR typo corrections and standalone domain terms:
      - `单飞 -> SingleFlight` (or `=>`, `→`, `=`, `：`)
      - `RAFT` (standalone domain term hint for LLM prompts)
    Returns `(replacements, domain_terms)`.
    """
    replacements: List[Tuple[str, str]] = []
    domain_terms: List[str] = []
    seen_terms: set = set()

    for raw_line in (raw_glossary or "").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        parts = _MAPPING_SPLIT_RE.split(line, maxsplit=1)
        if len(parts) == 2 and parts[0].strip() and parts[1].strip():
            src, dst = parts[0].strip(), parts[1].strip()
            replacements.append((src, dst))
            if dst not in seen_terms:
                seen_terms.add(dst)
                domain_terms.append(dst)
        else:
            if line not in seen_terms:
                seen_terms.add(line)
                domain_terms.append(line)

    # Sort longest source pattern first so shorter sub-patterns never shadow longer rules
    replacements.sort(key=lambda pair: len(pair[0]), reverse=True)
    return replacements, domain_terms


def apply_glossary_corrections(text: str, raw_glossary: str) -> str:
    """Applies explicit `wrong -> right` rules case-insensitively to ASR transcript text."""
    if not text or not raw_glossary:
        return text
    replacements, _ = parse_glossary(raw_glossary)
    if not replacements:
        return text
    out = text
    for src, dst in replacements:
        out = re.sub(re.escape(src), lambda _m, _dst=dst: _dst, out, flags=re.IGNORECASE)
    return out


def build_glossary_prompt_hint(raw_glossary: str, max_terms: int = 40) -> str:
    """Formats a compact domain terminology hint for LLM prompts."""
    if not raw_glossary or not raw_glossary.strip():
        return ""
    _, terms = parse_glossary(raw_glossary)
    if not terms:
        return ""
    return "优先使用以下专业术语与正确拼写：" + "、".join(terms[:max_terms])
