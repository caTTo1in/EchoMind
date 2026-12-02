from __future__ import annotations

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx
import numpy as np

from app.main import app
from app.models.schemas import ContextDocument
from app.services.doc_parser import build_interview_profile_context, retrieve_relevant_chunks
from app.services.vad import UtteranceSegmenter


async def run_smoke_tests() -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Health & settings endpoints
        r = await client.get("/api/health")
        assert r.status_code == 200, r.text
        health = r.json()
        assert health["status"] == "ok"
        assert "asr" in health and "system_audio" in health

        r = await client.get("/api/settings")
        assert r.status_code == 200, r.text
        assert r.json()["settings"]["llm_base_url"] == "https://api.deepseek.com"

        # 2. Classroom session + slides + utterance
        r = await client.post("/api/sessions", json={"mode": "classroom", "title": "测试课堂"})
        assert r.status_code == 200, r.text
        cls_id = r.json()["id"]

        r = await client.post(
            f"/api/sessions/{cls_id}/documents/text",
            json={
                "title": "宏观经济学第3章",
                "category": "slides",
                "content": "有效市场假说(EMH)认为资产价格充分反映了所有可得信息。行为金融学则指出投资者存在非理性偏差。",
            },
        )
        assert r.status_code == 200, r.text

        r = await client.post(
            f"/api/sessions/{cls_id}/utterance",
            json={"text": "大家思考一下，有效市场假说在A股散户占比高时还成立吗？", "speaker": "speaker"},
        )
        assert r.status_code == 200, r.text
        assert r.json()["speaker_label"] == "老师"

        r = await client.get(f"/api/sessions/{cls_id}")
        assert r.status_code == 200
        assert len(r.json()["documents"]) == 1
        assert len(r.json()["transcripts"]) == 1

        # 3. Interview session + JD & Resume injection
        r = await client.post("/api/sessions", json={"mode": "interview", "title": "测试面试"})
        assert r.status_code == 200, r.text
        iv_id = r.json()["id"]

        await client.post(
            f"/api/sessions/{iv_id}/documents/text",
            json={"title": "高级后端JD", "category": "jd", "content": "熟悉高并发微服务、Redis缓存一致性、Kafka削峰填谷。"},
        )
        await client.post(
            f"/api/sessions/{iv_id}/documents/text",
            json={"title": "个人简历", "category": "resume", "content": "主导电商秒杀系统重构，QPS从2000提升至18000，P99延迟下降65%。"},
        )
        iv_full = (await client.get(f"/api/sessions/{iv_id}")).json()
        assert len(iv_full["documents"]) == 2

        # 4. Parser & VAD sanity checks
        docs = [ContextDocument(**d) for d in iv_full["documents"]]
        profile = build_interview_profile_context(docs)
        assert "目标岗位 JD" in profile and "候选人个人简历" in profile
        chunks = retrieve_relevant_chunks(docs, "秒杀系统 QPS 延迟")
        assert "18000" in chunks

        vad = UtteranceSegmenter(sample_rate=16000, rms_threshold=0.01, silence_ms=300, min_speech_ms=200)
        loud = (np.ones(16000, dtype=np.int16) * 5000).tobytes()
        quiet = np.zeros(8000, dtype=np.int16).tobytes()
        emitted1, _ = vad.push_pcm16(loud)
        emitted2, _ = vad.push_pcm16(quiet)
        assert len(emitted1) + len(emitted2) == 1

        # 5. Cleanup test sessions
        assert (await client.delete(f"/api/sessions/{cls_id}")).status_code == 200
        assert (await client.delete(f"/api/sessions/{iv_id}")).status_code == 200

    print("[PASS] All backend API, document parser, and VAD smoke tests passed!")


if __name__ == "__main__":
    asyncio.run(run_smoke_tests())
