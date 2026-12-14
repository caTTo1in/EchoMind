from __future__ import annotations

from app.services.glossary import (
    apply_glossary_corrections,
    build_glossary_prompt_hint,
    parse_glossary,
)


def test_glossary_parsing_and_correction_rules() -> None:
    raw = """
    # 注释行应被忽略
    单飞 -> SingleFlight
    拉夫特 => RAFT
    碎光=碎光实验室
    Kubernetes
    """
    rules, terms = parse_glossary(raw)
    assert len(rules) == 3
    assert "SingleFlight" in terms and "RAFT" in terms and "Kubernetes" in terms

    fixed = apply_glossary_corrections("今天用单飞和拉夫特解决了碎光的高并发问题。", raw)
    assert fixed == "今天用SingleFlight和RAFT解决了碎光实验室的高并发问题。"

    hint = build_glossary_prompt_hint(raw)
    assert "SingleFlight" in hint and "Kubernetes" in hint


def test_transcript_inline_edit_export_and_global_search_e2e(isolated_app) -> None:
    # Configure glossary via settings
    r_set = isolated_app.put(
        "/api/settings",
        json={"glossary_terms": "单飞 -> SingleFlight\nRAFT"},
    )
    assert r_set.status_code == 200
    assert "SingleFlight" in r_set.json()["settings"]["glossary_terms"]

    # Create session and add two utterances + notes + slide
    r_s = isolated_app.post(
        "/api/sessions", json={"title": "高并发缓存实战", "mode": "classroom"}
    )
    assert r_s.status_code == 200
    sid = r_s.json()["id"]

    r_u1 = isolated_app.post(
        f"/api/sessions/{sid}/utterance",
        json={"text": "缓存击穿时可以使用单飞合并并发请求。", "speaker": "speaker"},
    )
    r_u2 = isolated_app.post(
        f"/api/sessions/{sid}/utterance",
        json={"text": "这样可以避免大量请求同时打到数据库。", "speaker": "speaker"},
    )
    assert r_u1.status_code == 200 and r_u2.status_code == 200
    seg1_id = r_u1.json()["id"]
    seg2_id = r_u2.json()["id"]

    # Inline edit & merge-collapse seg2 into seg1
    r_edit = isolated_app.patch(
        f"/api/sessions/{sid}/transcripts/{seg1_id}",
        json={
            "text": "缓存击穿时可以使用 SingleFlight 合并并发回源请求，保护底层数据库。",
            "merge_remove_ids": [seg2_id],
        },
    )
    assert r_edit.status_code == 200
    assert r_edit.json()["segment"]["text"].startswith("缓存击穿时可以使用 SingleFlight")
    assert seg2_id in r_edit.json()["removed_ids"]

    # Verify session now has 1 clean edited segment
    sess = isolated_app.get(f"/api/sessions/{sid}").json()
    assert len(sess["transcripts"]) == 1
    assert "SingleFlight" in sess["transcripts"][0]["text"]

    # Save user notes
    r_notes = isolated_app.put(
        f"/api/sessions/{sid}/notes",
        json={"notes": "核心要点：Redis 多级缓存 + 令牌桶限流。"},
    )
    assert r_notes.status_code == 200

    # Export Markdown bundle
    r_md = isolated_app.get(f"/api/sessions/{sid}/export?format=markdown")
    assert r_md.status_code == 200
    md_text = r_md.text
    assert "# 高并发缓存实战" in md_text
    assert "## 随堂笔记" in md_text
    assert "## 完整听写逐字稿" in md_text
    assert "SingleFlight" in md_text

    # Export SRT subtitles
    r_srt = isolated_app.get(f"/api/sessions/{sid}/export?format=srt")
    assert r_srt.status_code == 200
    assert "00:00:00,000 -->" in r_srt.text
    assert "SingleFlight" in r_srt.text

    # Cross-session full-text search hits transcript AND notes
    r_q1 = isolated_app.get("/api/search?q=SingleFlight")
    assert r_q1.status_code == 200
    hits1 = r_q1.json()["results"]
    assert len(hits1) == 1
    assert hits1[0]["session_id"] == sid
    assert hits1[0]["match_field"] == "听写原文"
    assert "SingleFlight" in hits1[0]["snippet"]

    r_q2 = isolated_app.get("/api/search?q=令牌桶限流")
    assert r_q2.status_code == 200
    hits2 = r_q2.json()["results"]
    assert len(hits2) == 1
    assert hits2[0]["match_field"] == "随堂笔记"
