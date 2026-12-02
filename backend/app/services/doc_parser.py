from __future__ import annotations

import io
import re
from pathlib import Path
from typing import List, Tuple

from app.models.schemas import ContextDocument, DocCategory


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
    # Support both English words and Chinese character bigrams/unigrams
    tokens = re.findall(r"[a-zA-Z0-9_+#.-]+", text.lower())
    zh_chars = re.findall(r"[\u4e00-\u9fff]", text)
    bigrams = [zh_chars[i] + zh_chars[i + 1] for i in range(len(zh_chars) - 1)]
    return tokens + bigrams + zh_chars


def chunk_text(text: str, chunk_size: int = 500, overlap: int = 80) -> List[str]:
    cleaned = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(cleaned) <= chunk_size:
        return [cleaned] if cleaned else []
    chunks = []
    start = 0
    while start < len(cleaned):
        end = min(start + chunk_size, len(cleaned))
        chunks.append(cleaned[start:end])
        if end >= len(cleaned):
            break
        start = max(end - overlap, start + 1)
    return chunks


def retrieve_relevant_chunks(
    documents: List[ContextDocument],
    query: str,
    top_k: int = 4,
    max_total_chars: int = 2400,
) -> str:
    if not documents:
        return ""

    query_tokens = set(_tokenize(query))
    if not query_tokens:
        return ""

    scored: List[Tuple[float, str, str]] = []
    for doc in documents:
        for chunk in chunk_text(doc.content):
            c_tokens = _tokenize(chunk)
            if not c_tokens:
                continue
            overlap = sum(1 for t in c_tokens if t in query_tokens)
            if overlap > 0:
                score = overlap / (len(c_tokens) ** 0.4)
                scored.append((score, doc.title, chunk))

    scored.sort(key=lambda x: x[0], reverse=True)
    selected = []
    total = 0
    for _, title, chunk in scored[:top_k]:
        if total + len(chunk) > max_total_chars:
            break
        selected.append(f"【参考资料：{title}】\n{chunk}")
        total += len(chunk)
    return "\n\n".join(selected)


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
