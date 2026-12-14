from __future__ import annotations

import pytest

from app.models.schemas import ContextDocument, DocCategory
from app.services.doc_parser import (
    chunk_text_with_locations,
    parse_file_bytes,
    retrieve_bm25_chunks,
    retrieve_relevant_chunks_with_citations,
)


def test_parse_text_and_unsupported_extension() -> None:
    content = parse_file_bytes("notes.md", "# 缓存架构\n高并发设计".encode("utf-8"))
    assert "缓存架构" in content

    with pytest.raises(ValueError, match="暂不支持的文件格式"):
        parse_file_bytes("archive.zip", b"PK\x03\x04")


def test_chunk_text_preserves_pdf_pages_and_pptx_slides() -> None:
    pdf_like = (
        "[第 1 页]\n目录与课程简介\n\n"
        "[第 14 页]\nSingleFlight 可以合并并发回源请求，避免缓存击穿打垮数据库。"
    )
    chunks = chunk_text_with_locations(pdf_like)
    locs = [loc for loc, _ in chunks]
    assert "第 1 页" in locs
    assert "第 14 页" in locs

    pptx_like = "[Slide 1]\n封面\n\n[Slide 6]\nRAFT 协议通过 Leader 选举保证强一致性。"
    slide_chunks = chunk_text_with_locations(pptx_like)
    assert any(loc == "Slide 6" and "RAFT" in body for loc, body in slide_chunks)


def test_bm25_ranks_rare_technical_term_above_common_noise() -> None:
    docs = [
        ContextDocument(
            title="分布式系统.pdf",
            category=DocCategory.SLIDES,
            content=(
                "[第 1 页]\n系统 系统 系统 性能 性能 架构 架构 概览介绍\n\n"
                "[第 2 页]\n系统 架构 设计原则 与 常见性能调优方案汇总\n\n"
                "[第 14 页]\n面对热点 Key 过期时的缓存击穿，可用 SingleFlight 合并同一时刻的并发回源请求。"
            ),
        ),
        ContextDocument(
            title="数据库基础.pdf",
            category=DocCategory.SLIDES,
            content="[第 3 页]\nB+ 树索引与事务隔离级别说明。",
        ),
    ]

    hits = retrieve_bm25_chunks(docs, "SingleFlight 如何解决缓存击穿问题？", top_k=2)
    assert len(hits) >= 1
    assert hits[0].doc_title == "分布式系统.pdf"
    assert hits[0].location == "第 14 页"
    assert "SingleFlight" in hits[0].text

    ctx, citations = retrieve_relevant_chunks_with_citations(
        docs, "SingleFlight 如何解决缓存击穿问题？"
    )
    assert "分布式系统.pdf · 第 14 页" in citations
    assert "【参考资料：分布式系统.pdf · 第 14 页】" in ctx


def test_interview_citations_surface_star_card_and_resume() -> None:
    from app.models.schemas import SessionMode, SessionState
    from app.services.agent_engine import AgentEngine

    sess = SessionState(
        title="后端面试",
        mode=SessionMode.INTERVIEW,
        documents=[
            ContextDocument(
                title="个人简历.pdf",
                category=DocCategory.RESUME,
                content="[第 1 页]\n主导高并发秒杀系统重构，使用 Redis + LocalCache 抗住 10 万 QPS。",
            )
        ],
        star_cards=[
            {
                "project": "秒杀限流平台",
                "tag": "高并发",
                "situation": "大促流量暴涨导致数据库打满",
                "task": "设计零超卖的多级缓存与令牌桶限流",
                "action": "落地 SingleFlight 合并回源并做异步削峰",
                "result": "DB QPS 下降 78%，P99 延迟稳定在 18ms",
            }
        ],
    )
    engine = AgentEngine()
    cites = engine._extract_interview_citations(sess, "你们秒杀限流平台怎么防超卖和数据库打满？")
    assert any("STAR 闪卡 · 秒杀限流平台" in c for c in cites)

