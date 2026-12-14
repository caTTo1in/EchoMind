from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
import io
import math
import re
from pathlib import Path
from typing import Dict, List, Tuple

from app.models.schemas import ContextDocument, DocCategory

_STOPWORDS = {
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
    "have", "has", "had", "not", "but", "can", "will", "you", "your", "how",
    "what", "why", "when", "where", "which", "about", "into", "their", "they",
    "的", "了", "在", "是", "我", "有", "和", "就", "不", "人", "都", "一",
    "一个", "上", "也", "很", "到", "说", "要", "去", "你", "会", "着", "没有",
    "看", "好", "自己", "这", "那", "吗", "呢", "啊", "吧", "怎么", "什么",
    "如何", "为什么", "一下", "我们", "你们", "他们", "可以", "就是", "还是",
}

_SECTION_MARKER_RE = re.compile(
    r"(?m)^(\[第\s*\d+\s*页\]|\[Slide\s*\d+\]|#{1,3}\s+.+)$"
)


@dataclass
class RetrievedChunk:
    doc_title: str
    location: str
    text: str
    score: float

    @property
    def citation_label(self) -> str:
        if self.location:
            return f"{self.doc_title} · {self.location}"
        return self.doc_title


def parse_file_bytes(filename: str, data: bytes) -> str:
    ext = Path(filename).suffix.lower()
    if ext in (".txt", ".md", ".markdown", ".json", ".csv"):
        for enc in ("utf-8", "utf-8-sig", "gb18030", "latin-1"):
            try:
                return data.decode(enc).strip()
            except UnicodeDecodeError:
                continue
        return data.decode("utf-8", errors="ignore").strip()

    if ext == ".pdf":
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(data))
        pages = []
        for idx, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            if text:
                pages.append(f"[第 {idx} 页]\n{text}")
        return "\n\n".join(pages).strip()

    if ext == ".docx":
        from docx import Document

        doc = Document(io.BytesIO(data))
        parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells if c.text.strip()]
                if cells:
                    parts.append(" | ".join(cells))
        return "\n".join(parts).strip()

    if ext == ".pptx":
        from pptx import Presentation

        prs = Presentation(io.BytesIO(data))
        slides = []
        for idx, slide in enumerate(prs.slides, start=1):
            texts = []
            for shape in slide.shapes:
                if getattr(shape, "has_text_frame", False) and shape.text_frame:
                    t = shape.text_frame.text.strip()
                    if t:
                        texts.append(t)
            if texts:
                slides.append(f"[Slide {idx}]\n" + "\n".join(texts))
        return "\n\n".join(slides).strip()

    raise ValueError(f"暂不支持的文件格式: {ext}，支持 .txt / .md / .pdf / .docx / .pptx")


def _tokenize(text: str) -> List[str]:
    """
    Tokenizes mixed Chinese + English technical text for BM25:
      - Keeps alphanumeric / technical tokens (e.g. singleflight, kv-cache, c++, k8s)
      - Emits Chinese bigrams (higher precision) + non-stopword unigrams
    """
    en_tokens = [
        t for t in re.findall(r"[a-zA-Z0-9_+#.-]{2,}", text.lower())
        if t not in _STOPWORDS
    ]
    zh_runs = re.findall(r"[\u4e00-\u9fff]+", text)
    bigrams: List[str] = []
    unigrams: List[str] = []
    for run in zh_runs:
        for i in range(len(run) - 1):
            bg = run[i : i + 2]
            if bg not in _STOPWORDS:
                bigrams.append(bg)
        for ch in run:
            if ch not in _STOPWORDS:
                unigrams.append(ch)
    return en_tokens + bigrams + unigrams


def _clean_location_marker(marker: str) -> str:
    m = marker.strip()
    if m.startswith("[") and m.endswith("]"):
        return m[1:-1].strip()
    if m.startswith("#"):
        return m.lstrip("#").strip()[:24]
    return m[:24]


def _split_long_block(text: str, chunk_size: int = 500, overlap: int = 80) -> List[str]:
    cleaned = re.sub(r"\n{3,}", "\n\n", text).strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]
    chunks: List[str] = []
    start = 0
    while start < len(cleaned):
        end = min(start + chunk_size, len(cleaned))
        chunks.append(cleaned[start:end].strip())
        if end >= len(cleaned):
            break
        start = max(end - overlap, start + 1)
    return [c for c in chunks if c]


def chunk_text_with_locations(
    text: str, chunk_size: int = 500, overlap: int = 80
) -> List[Tuple[str, str]]:
    """
    Splits a document into (location_label, chunk_text) tuples while preserving
    PDF page markers (`[第 N 页]`), PPTX slide markers (`[Slide N]`), or Markdown
    headings so retrieved snippets carry accurate source citations.
    """
    cleaned = re.sub(r"\n{3,}", "\n\n", text).strip()
    if not cleaned:
        return []

    matches = list(_SECTION_MARKER_RE.finditer(cleaned))
    if not matches:
        raw_chunks = _split_long_block(cleaned, chunk_size=chunk_size, overlap=overlap)
        if len(raw_chunks) <= 1:
            return [("", raw_chunks[0])] if raw_chunks else []
        return [(f"第 {i + 1} 段", c) for i, c in enumerate(raw_chunks)]

    sections: List[Tuple[str, str]] = []
    # Preserve preamble text before the first marker if any
    if matches[0].start() > 0:
        preamble = cleaned[: matches[0].start()].strip()
        if preamble:
            for c in _split_long_block(preamble, chunk_size=chunk_size, overlap=overlap):
                sections.append(("导言", c))

    for idx, m in enumerate(matches):
        loc = _clean_location_marker(m.group(1))
        seg_start = m.start()
        seg_end = matches[idx + 1].start() if idx + 1 < len(matches) else len(cleaned)
        block = cleaned[seg_start:seg_end].strip()
        if not block:
            continue
        for c in _split_long_block(block, chunk_size=chunk_size, overlap=overlap):
            sections.append((loc, c))

    return sections


def chunk_text(text: str, chunk_size: int = 500, overlap: int = 80) -> List[str]:
    return [chunk for _, chunk in chunk_text_with_locations(text, chunk_size, overlap)]


def retrieve_bm25_chunks(
    documents: List[ContextDocument],
    query: str,
    top_k: int = 4,
    k1: float = 1.5,
    b: float = 0.75,
) -> List[RetrievedChunk]:
    """
    Zero-dependency Okapi BM25 retriever with IDF weighting, length normalization,
    technical-term boost, and title matching across all uploaded documents.
    """
    if not documents:
        return []

    query_tokens = _tokenize(query)
    if not query_tokens:
        return []
    query_counts = Counter(query_tokens)
    query_unique = list(query_counts.keys())

    corpus_items: List[Tuple[ContextDocument, str, str, Counter, int, set]] = []
    df: Dict[str, int] = {}
    total_len = 0

    for doc in documents:
        title_tokens = set(_tokenize(doc.title))
        for loc, chunk in chunk_text_with_locations(doc.content):
            c_tokens = _tokenize(chunk)
            if not c_tokens:
                continue
            tf = Counter(c_tokens)
            dl = len(c_tokens)
            total_len += dl
            for term in tf.keys():
                df[term] = df.get(term, 0) + 1
            corpus_items.append((doc, loc, chunk, tf, dl, title_tokens))

    n_docs = len(corpus_items)
    if n_docs == 0:
        return []
    avgdl = max(1.0, total_len / float(n_docs))

    scored: List[RetrievedChunk] = []
    for doc, loc, chunk, tf, dl, title_tokens in corpus_items:
        score = 0.0
        for term in query_unique:
            freq = tf.get(term, 0)
            term_df = df.get(term, 0)
            # Standard Okapi BM25+ smoothed IDF
            idf = math.log(1.0 + (n_docs - term_df + 0.5) / (term_df + 0.5))
            # Boost ASCII/technical keywords & Chinese bigrams over single chars
            term_weight = 1.6 if re.match(r"^[a-z0-9_+#.-]{2,}$", term) else (1.25 if len(term) >= 2 else 0.7)
            if freq > 0:
                tf_norm = (freq * (k1 + 1.0)) / (freq + k1 * (1.0 - b + b * (dl / avgdl)))
                score += idf * tf_norm * term_weight
            if term in title_tokens:
                score += 0.35 * idf * term_weight

        if score > 0.0:
            scored.append(
                RetrievedChunk(
                    doc_title=doc.title,
                    location=loc,
                    text=chunk,
                    score=score,
                )
            )

    scored.sort(key=lambda item: item.score, reverse=True)
    return scored[:top_k]


def retrieve_relevant_chunks_with_citations(
    documents: List[ContextDocument],
    query: str,
    top_k: int = 4,
    max_total_chars: int = 2400,
) -> Tuple[str, List[str]]:
    chunks = retrieve_bm25_chunks(documents, query, top_k=top_k)
    if not chunks:
        return "", []

    selected_blocks: List[str] = []
    citations: List[str] = []
    seen_citations: set = set()
    total = 0

    for item in chunks:
        if total + len(item.text) > max_total_chars:
            break
        loc_suffix = f" · {item.location}" if item.location else ""
        selected_blocks.append(f"【参考资料：{item.doc_title}{loc_suffix}】\n{item.text}")
        total += len(item.text)

        label = item.citation_label
        if label not in seen_citations and len(citations) < 3:
            seen_citations.add(label)
            citations.append(label)

    return "\n\n".join(selected_blocks), citations


def retrieve_relevant_chunks(
    documents: List[ContextDocument],
    query: str,
    top_k: int = 4,
    max_total_chars: int = 2400,
) -> str:
    context, _ = retrieve_relevant_chunks_with_citations(
        documents, query, top_k=top_k, max_total_chars=max_total_chars
    )
    return context


def build_interview_profile_context(
    documents: List[ContextDocument], max_chars: int = 12000
) -> str:
    """In Interview Mode, JD + Resume are compact enough to inject directly with zero retrieval latency."""
    if not documents:
        return "（尚未导入岗位 JD 或个人简历）"

    buckets = {
        DocCategory.JD: [],
        DocCategory.RESUME: [],
        DocCategory.NOTES: [],
        DocCategory.SLIDES: [],
    }
    for doc in documents:
        buckets.setdefault(doc.category, []).append(doc)

    sections = []
    label_map = {
        DocCategory.JD: "目标岗位 JD",
        DocCategory.RESUME: "候选人个人简历",
        DocCategory.NOTES: "项目与面试备考笔记",
        DocCategory.SLIDES: "补充材料",
    }
    used = 0
    for cat in (DocCategory.JD, DocCategory.RESUME, DocCategory.NOTES, DocCategory.SLIDES):
        docs = buckets.get(cat, [])
        if not docs:
            continue
        for doc in docs:
            remaining = max_chars - used
            if remaining <= 200:
                break
            excerpt = doc.content[:remaining]
            sections.append(f"### {label_map[cat]} — {doc.title}\n{excerpt}")
            used += len(excerpt)
    return "\n\n".join(sections)
