from __future__ import annotations

import asyncio
from typing import Any, Callable, Coroutine, Dict, List

from app.config import settings_manager
from app.models.schemas import (
    AnswerCard,
    ChatMessage,
    ContextDocument,
    CritiqueCard,
    DocCategory,
    SessionMode,
    SessionState,
    TranscriptSegment,
    short_id,
    utc_now_iso,
)
from app.services.doc_parser import (
    build_interview_profile_context,
    retrieve_bm25_chunks,
    retrieve_relevant_chunks,
    retrieve_relevant_chunks_with_citations,
)
from app.services.glossary import build_glossary_prompt_hint
from app.services.llm_client import LLMClient
from app.services.session_store import session_store

BroadcastFn = Callable[[Dict[str, Any]], Coroutine[Any, Any, None]]


class AgentEngine:
    """
    Multi-channel asynchronous Agent orchestrator supporting Classroom & Interview modes:
      - Fast Path 1: Intent Router (filters rhetorical fillers; detects real questions & debatable points)
      - Fast Path 2: Real-Time Streaming Answer Agent
      - Slow Path 1: Active Critique (Classroom) / Follow-up Risk Predictor (Interview)
      - Slow Path 2: Periodic Rolling Summary & Key Points
      - Post-Session: Comprehensive Markdown Report Generator
    """

    def __init__(self) -> None:
        self._summary_locks: Dict[str, asyncio.Lock] = {}
        self._utterances_since_summary: Dict[str, int] = {}

    def _get_lock(self, session_id: str) -> asyncio.Lock:
        if session_id not in self._summary_locks:
            self._summary_locks[session_id] = asyncio.Lock()
        return self._summary_locks[session_id]

    def _recent_dialogue(self, session: SessionState, limit: int = 12) -> str:
        segs = session.transcripts[-limit:]
        return "\n".join(f"[{s.speaker_label}] {s.text}" for s in segs)

    def _build_full_interview_context(self, session: SessionState, max_chars: int = 12000) -> str:
        """Combines JD/Resume/External docs + user's Self-Intro + Project STAR cards + Memo for live Q&A."""
        parts: List[str] = [build_interview_profile_context(session.documents, max_chars=max_chars)]

        intro = session.self_intro or {}
        custom_intro = (intro.get("custom_intro") or "").strip()
        one_min = (intro.get("one_min") or "").strip()
        three_min = (intro.get("three_min") or "").strip()
        if custom_intro or one_min or three_min:
            intro_lines = ["【候选人自我介绍（回答自我介绍或背景问题时优先保持口径一致）】"]
            if custom_intro:
                intro_lines.append(f"自填定制稿：{custom_intro}")
            if one_min:
                intro_lines.append(f"1分钟版：{one_min}")
            if three_min:
                intro_lines.append(f"3分钟版：{three_min}")
            parts.append("\n".join(intro_lines))

        if session.star_cards:
            star_lines = ["【候选人项目 STAR 闪卡（深挖项目经历时优先引用这些真实细节）】"]
            for idx, c in enumerate(session.star_cards[:8], 1):
                proj = c.get("project", f"项目{idx}")
                tag = c.get("tag", "")
                star_lines.append(
                    f"{idx}. {proj}{f'（{tag}）' if tag else ''}\n"
                    f"   - S背景: {c.get('situation', '')}\n"
                    f"   - T难点: {c.get('task', '')}\n"
                    f"   - A行动: {c.get('action', '')}\n"
                    f"   - R结果: {c.get('result', '')}"
                )
            parts.append("\n".join(star_lines))

        if session.private_memo.strip():
            parts.append(f"【候选人项目细节与个人备忘】\n{session.private_memo.strip()[:2500]}")

        return "\n\n".join(p for p in parts if p)

    def _is_duplicate_question(self, session: SessionState, question: str) -> bool:
        norm = "".join(question.lower().split())
        if len(norm) < 4:
            return True
        for prev in session.answers[-4:]:
            prev_norm = "".join(prev.question.lower().split())
            if norm == prev_norm or (len(norm) > 8 and norm in prev_norm) or (len(prev_norm) > 8 and prev_norm in norm):
                return True
        return False

    async def process_utterance(
        self,
        session: SessionState,
        text: str,
        speaker: str,
        source: str,
        broadcast: BroadcastFn,
    ) -> TranscriptSegment:
        cleaned = text.strip()
        if not cleaned:
            raise ValueError("Empty utterance")

        if speaker == "self":
            label = "我"
        else:
            label = "老师" if session.mode == SessionMode.CLASSROOM else "面试官"

        segment = TranscriptSegment(
            speaker=speaker,
            speaker_label=label,
            text=cleaned,
            source=source,
        )
        session.transcripts.append(segment)
        session_store.save(session)

        await broadcast({"type": "transcript_added", "payload": segment.model_dump()})

        settings = settings_manager.current
        llm = LLMClient(settings)
        if not llm.is_configured:
            await broadcast(
                {
                    "type": "system_notice",
                    "payload": {
                        "level": "warning",
                        "message": "已记录字幕，但尚未配置 DeepSeek API Key，实时回答与总结未触发。请点击右上角「设置」填写。",
                    },
                }
            )
            return segment

        # Track summary cadence across all utterances
        count = self._utterances_since_summary.get(session.id, 0) + 1
        self._utterances_since_summary[session.id] = count
        if count >= max(2, settings.summary_interval_utterances):
            self._utterances_since_summary[session.id] = 0
            asyncio.create_task(self._update_summary(session, broadcast))

        # Only trigger Question/Critique routing for Teacher / Interviewer speech
        if speaker == "speaker":
            asyncio.create_task(self._route_and_dispatch(session, segment, broadcast))

        return segment

    async def _route_and_dispatch(
        self,
        session: SessionState,
        segment: TranscriptSegment,
        broadcast: BroadcastFn,
    ) -> None:
        settings = settings_manager.current
        llm = LLMClient(settings)
        recent = self._recent_dialogue(session, limit=8)
        memory = session.summary.rolling_memory or "（刚开始，尚无前文摘要）"

        if session.mode == SessionMode.CLASSROOM:
            system_prompt = (
                "你是实时课堂意图路由 Agent。请分析老师刚刚说的最新一句话，严格返回 JSON：\n"
                "{\n"
                '  "is_question": boolean, // 仅当老师提出需要学生思考/回答的真实问题时为 true；严禁把"对不对？""听懂了吗？""是不是很简单？"这类口头禅/修辞反问判为 true\n'
                '  "question_summary": string, // 若 is_question=true，结合上文补全为一个完整清晰的问题；否则为空字符串\n'
                '  "is_controversial": boolean, // 当老师给出绝对化断言、隐含强前提、学术上有争议的观点、或值得提出批判性追问的切入点时为 true（克制触发，宁缺毋滥）\n'
                '  "controversy_point": string, // 若 is_controversial=true，一句话点明争议点或隐含假设\n'
                '  "topic_shifted": boolean // 是否进入了明显的新知识点/新章节\n'
                "}\n"
                f"当前提问敏感度(0-1): {settings.question_sensitivity}；质疑敏感度(0-1): {settings.critique_sensitivity}。"
            )
        else:
            system_prompt = (
                "你是实时面试意图路由 Agent。请分析面试官刚刚说的最新一句话，严格返回 JSON：\n"
                "{\n"
                '  "is_question": boolean, // 当面试官提出技术题、业务题、行为题、项目深挖、情景题或追问时为 true；寒暄/客套话（如"你好""听得到吗"）为 false\n'
                '  "question_summary": string, // 若 is_question=true，结合对话补全为一个精准的面试问题；否则为空字符串\n'
                '  "is_controversial": boolean, // 当当前话题极易引发面试官深度连环追问（如架构权衡、指标真实性、边界条件）时为 true\n'
                '  "controversy_point": string, // 若 is_controversial=true，一句话说明可能的深挖方向\n'
                '  "topic_shifted": boolean // 是否切换到了新的考察模块\n'
                "}\n"
                f"当前提问敏感度(0-1): {settings.question_sensitivity}；追问预警敏感度(0-1): {settings.critique_sensitivity}。"
            )

        user_prompt = (
            f"【前文滚动摘要】\n{memory}\n\n"
            f"【最近对话】\n{recent}\n\n"
            f"【最新发言】\n{segment.text}"
        )

        try:
            decision = await llm.chat_json(
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                model=settings.llm_fast_model,
                temperature=0.1,
                max_tokens=300,
            )
        except Exception as exc:
            await broadcast(
                {
                    "type": "system_notice",
                    "payload": {"level": "error", "message": f"意图路由调用失败: {exc}"},
                }
            )
            return

        is_q = bool(decision.get("is_question"))
        q_text = (decision.get("question_summary") or segment.text).strip()
        is_c = bool(decision.get("is_controversial"))
        c_point = (decision.get("controversy_point") or "").strip()
        topic_shifted = bool(decision.get("topic_shifted"))

        if is_q and not self._is_duplicate_question(session, q_text):
            asyncio.create_task(
                self.stream_answer(session, q_text, segment.id, broadcast)
            )

        if is_c and c_point:
            asyncio.create_task(
                self._generate_critique(session, c_point, segment, broadcast)
            )

        if topic_shifted:
            self._utterances_since_summary[session.id] = 0
            asyncio.create_task(self._update_summary(session, broadcast))

    def _extract_interview_citations(
        self, session: SessionState, question: str, top_k: int = 3
    ) -> List[str]:
        """Runs BM25 across JD, Resume, external docs, STAR cards, self-intro & memo to surface concise source badges."""
        virtual_docs: List[ContextDocument] = list(session.documents)

        intro = session.self_intro or {}
        intro_text = "\n".join(
            part.strip()
            for part in (
                intro.get("custom_intro", ""),
                intro.get("one_min", ""),
                intro.get("three_min", ""),
            )
            if isinstance(part, str) and part.strip()
        )
        if intro_text:
            virtual_docs.append(
                ContextDocument(
                    title="自我介绍定制",
                    category=DocCategory.NOTES,
                    content=intro_text,
                )
            )

        for idx, card in enumerate(session.star_cards[:8], 1):
            proj = str(card.get("project") or f"项目{idx}").strip()
            body = "\n".join(
                str(card.get(k) or "").strip()
                for k in ("tag", "situation", "task", "action", "result")
                if card.get(k)
            )
            if body:
                virtual_docs.append(
                    ContextDocument(
                        title=f"STAR 闪卡 · {proj}",
                        category=DocCategory.NOTES,
                        content=body,
                    )
                )

        if session.private_memo.strip():
            virtual_docs.append(
                ContextDocument(
                    title="私密备忘录",
                    category=DocCategory.NOTES,
                    content=session.private_memo.strip()[:2500],
                )
            )

        hits = retrieve_bm25_chunks(virtual_docs, question, top_k=top_k)
        citations: List[str] = []
        seen: set = set()
        for h in hits:
            label = h.citation_label
            if label not in seen:
                seen.add(label)
                citations.append(label)
        return citations

    async def stream_answer(
        self,
        session: SessionState,
        question: str,
        related_segment_id: str | None,
        broadcast: BroadcastFn,
    ) -> AnswerCard:
        settings = settings_manager.current
        llm = LLMClient(settings)

        recent = self._recent_dialogue(session, limit=14)
        memory = session.summary.rolling_memory or "（暂无）"
        glossary_hint = build_glossary_prompt_hint(settings.glossary_terms)
        glossary_suffix = f"\n{glossary_hint}" if glossary_hint else ""

        if session.mode == SessionMode.CLASSROOM:
            retrieved, citations = retrieve_relevant_chunks_with_citations(
                session.documents, question
            )
            system_prompt = (
                "你是实时课堂助教。请用极简、高信息密度的方式直接回答问题（不要长篇大论，不要寒暄）。\n"
                "格式（总字数控制在 120 字以内）：\n"
                "**结论**：一句话直击答案。\n"
                "- 要点1（简短）\n"
                "- 要点2（简短）"
                f"{glossary_suffix}"
            )
            user_prompt = (
                f"【课堂摘要】\n{memory}\n\n"
                f"【最近课堂发言】\n{recent}\n\n"
                f"【相关课件】\n{retrieved or '无'}\n\n"
                f"【问题】\n{question}"
            )
        else:
            profile_ctx = self._build_full_interview_context(session, max_chars=12000)
            citations = self._extract_interview_citations(session, question)
            if session.answer_language == "en":
                system_prompt = (
                    "You are a real-time English interview teleprompter copilot helping the candidate give crisp, natural, first-person spoken answers.\n"
                    "Rules:\n"
                    "1. Strictly ground your answer in the candidate's JD, Resume, Self-Intro, and STAR cards (translate Chinese resume projects into natural English accurately; NEVER fabricate experience).\n"
                    "2. Use a scannable teleprompter card format (easy to glance and speak immediately, <= 130 English words):\n"
                    "**Core Takeaway**: One natural first-person opening sentence.\n"
                    "**Speaking Points**:\n"
                    "- **Point 1**: Concrete project/STAR metric from resume\n"
                    "- **Point 2**: Key technical/design trade-off\n"
                    "- **Point 3**: Measurable outcome or takeaway\n"
                    "Output strictly in natural spoken English."
                    f"{glossary_suffix}"
                )
            else:
                system_prompt = (
                    "你是实时面试提词助手，帮助候选人快速组织高质量、真实自然的口述回答。\n"
                    "原则：\n"
                    "1. 必须紧密贴合【目标岗位 JD】、【候选人简历】、【候选人自我介绍】与【项目 STAR 闪卡/备忘】中的真实经历，严禁凭空编造简历和材料里不存在的经历；若未覆盖某细节，给出通用技术原理+诚实迁移思路。\n"
                    "2. 采用极简提词卡格式（扫一眼就能直接开口说）：\n"
                    "**一句话定调**：直接回答核心结论。\n"
                    "**口述骨架（按顺序讲）**：\n"
                    "- **关键词1**：简短话术/简历对应项目支撑（优先用 STAR/量化结果）\n"
                    "- **关键词2**：关键技术原理或权衡点\n"
                    "- **关键词3**：落地结果或业务价值\n"
                    "总字数严格控制在 200 字以内，不要写长段落。"
                    f"{glossary_suffix}"
                )
            user_prompt = (
                f"【面试背景资料（JD & 个人简历）】\n{profile_ctx}\n\n"
                f"【本场面试前文摘要】\n{memory}\n\n"
                f"【最近对话】\n{recent}\n\n"
                f"【面试官当前问题】\n{question}"
            )

        card = AnswerCard(
            question=question,
            answer="",
            status="streaming",
            related_segment_id=related_segment_id,
            citations=citations,
        )
        session.answers.append(card)
        await broadcast({"type": "answer_created", "payload": card.model_dump()})

        try:
            async for delta in llm.stream_chat(
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                model=settings.llm_fast_model,
                temperature=0.35,
                max_tokens=700,
            ):
                card.answer += delta
                await broadcast(
                    {
                        "type": "answer_delta",
                        "payload": {"id": card.id, "delta": delta},
                    }
                )
            card.status = "done"
        except Exception as exc:
            card.status = "error"
            card.answer += f"\n\n[生成失败: {exc}]"

        session_store.save(session)
        await broadcast({"type": "answer_done", "payload": card.model_dump()})
        return card

    async def _generate_critique(
        self,
        session: SessionState,
        point: str,
        segment: TranscriptSegment,
        broadcast: BroadcastFn,
    ) -> None:
        settings = settings_manager.current
        llm = LLMClient(settings)
        recent = self._recent_dialogue(session, limit=10)

        if session.mode == SessionMode.CLASSROOM:
            card_type = "critique"
            system_prompt = (
                "你是课堂思考助手。基于刚讲到的易混点/边界条件/关键细节，生成一个直接、简洁的疑问句。\n"
                "要求：严禁出现“老师”“您”“请问”等称呼或客套话，直接抛出核心问题本身！\n"
                "严格输出 JSON：\n"
                "{\n"
                '  "title": "核心关键词（8字以内）",\n'
                '  "analysis": "一句话点明为什么值得思考（30字以内）",\n'
                '  "suggested_question": "直截了当的疑问句（25字以内，不带任何称呼）"\n'
                "}"
            )
            user_prompt = f"【最近课堂内容】\n{recent}\n\n【值得追问的点】\n{point}"
        else:
            card_type = "followup"
            profile_ctx = self._build_full_interview_context(session, max_chars=6500)
            if session.answer_language == "en":
                system_prompt = (
                    "You are a senior English interview coach. Based on the current topic and the candidate's resume, predict the most likely follow-up probe.\n"
                    "Output strict JSON in English:\n"
                    "{\n"
                    '  "title": "Short follow-up alert title (<= 6 words)",\n'
                    '  "analysis": "Why the interviewer will probe this + crisp defense tip (<= 45 words)",\n'
                    '  "suggested_question": "Likely follow-up: ..."\n'
                    "}"
                )
            else:
                system_prompt = (
                    "你是资深面试教练。基于面试官刚聊的话题和候选人简历，预判面试官下一步最可能深挖的追问。\n"
                    "请严格输出 JSON：\n"
                    "{\n"
                    '  "title": "追问预警标题（12字以内）",\n'
                    '  "analysis": "为什么会被追问 + 应对核心防守点（60~90字）",\n'
                    '  "suggested_question": "面试官可能会这样追问：……"\n'
                    "}"
                )
            user_prompt = (
                f"【JD与简历】\n{profile_ctx}\n\n"
                f"【最近对话】\n{recent}\n\n"
                f"【深挖方向】\n{point}"
            )

        try:
            res = await llm.chat_json(
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                model=settings.llm_deep_model,
                temperature=0.45,
                max_tokens=450,
            )
            if not res.get("title") or not res.get("analysis"):
                return
            card = CritiqueCard(
                card_type=card_type,
                title=str(res["title"]).strip(),
                analysis=str(res["analysis"]).strip(),
                suggested_question=str(res.get("suggested_question", "")).strip(),
                related_segment_id=segment.id,
            )
            session.critiques.append(card)
            session_store.save(session)
            await broadcast({"type": "critique_created", "payload": card.model_dump()})
        except Exception:
            return

    async def _update_summary(
        self, session: SessionState, broadcast: BroadcastFn
    ) -> None:
        lock = self._get_lock(session.id)
        if lock.locked():
            return
        async with lock:
            settings = settings_manager.current
            llm = LLMClient(settings)
            if not llm.is_configured or not session.transcripts:
                return

            recent = self._recent_dialogue(session, limit=12)
            prev_memory = session.summary.rolling_memory or "（无）"
            prev_notes = session.summary.notes_markdown or "（无）"

            role_hint = (
                "课堂实时纪要整理专家"
                if session.mode == SessionMode.CLASSROOM
                else "面试进程实时纪要整理专家"
            )
            system_prompt = (
                f"你是{role_hint}。请融合「已有纪要」和「最新发言」，增量更新一份清爽、连贯、高密度的 Markdown 实时纪要。\n"
                "严格输出 JSON：\n"
                "{\n"
                '  "current_topic": "当前核心主题（15字以内）",\n'
                '  "rolling_memory": "120~200字的连贯前文压缩记忆，供后续问答使用",\n'
                '  "key_points": ["要点1", "要点2", "...（最多6条）"],\n'
                '  "notes_markdown": "像高质量课程纪要一样的纯文字 Markdown：用简洁的 **1. 分节小标题** + 简明段落 + `- **关键词**：解释` 组织，逻辑清晰、无冗余套话"\n'
                "}"
            )
            user_prompt = (
                f"【已有滚动记忆】\n{prev_memory}\n\n"
                f"【已有 Markdown 纪要】\n{prev_notes}\n\n"
                f"【最新对话记录】\n{recent}"
            )

            try:
                res = await llm.chat_json(
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    model=settings.llm_fast_model,
                    temperature=0.25,
                    max_tokens=1100,
                )
                if res.get("rolling_memory") or res.get("notes_markdown"):
                    session.summary.current_topic = str(
                        res.get("current_topic") or session.summary.current_topic
                    ).strip()
                    if res.get("rolling_memory"):
                        session.summary.rolling_memory = str(res["rolling_memory"]).strip()
                    if res.get("notes_markdown"):
                        session.summary.notes_markdown = str(res["notes_markdown"]).strip()
                    pts = res.get("key_points")
                    if isinstance(pts, list) and pts:
                        session.summary.key_points = [str(x).strip() for x in pts[:8] if str(x).strip()]
                    session.summary.updated_at = utc_now_iso()
                    session_store.save(session)
                    await broadcast(
                        {
                            "type": "summary_updated",
                            "payload": session.summary.model_dump(),
                        }
                    )
            except Exception:
                return

    async def stream_chat_reply(
        self,
        session: SessionState,
        user_text: str,
        broadcast: BroadcastFn,
    ) -> ChatMessage:
        settings = settings_manager.current
        llm = LLMClient(settings)

        user_msg = ChatMessage(role="user", content=user_text.strip())
        session.chat_messages.append(user_msg)
        await broadcast({"type": "chat_message_added", "payload": user_msg.model_dump()})

        assistant_msg = ChatMessage(role="assistant", content="")
        session.chat_messages.append(assistant_msg)
        await broadcast({"type": "chat_message_added", "payload": assistant_msg.model_dump()})

        recent = self._recent_dialogue(session, limit=20)
        memory = session.summary.notes_markdown or session.summary.rolling_memory or "（暂无）"
        retrieved = retrieve_relevant_chunks(session.documents, user_text)

        system_prompt = (
            "你是 EchoMind 随堂 AI 助教。用户正在结合当前课程/面试的实时听写与纪要向你自由提问。\n"
            "请结合以下实时上下文，用简洁、清晰、易读的 Markdown 回答，不要啰嗦。\n\n"
            f"【实时纪要】\n{memory}\n\n"
            f"【近期听写】\n{recent or '暂无'}\n\n"
            f"【相关资料】\n{retrieved or '无'}"
        )

        history_msgs = [
            {"role": m.role, "content": m.content}
            for m in session.chat_messages[:-1][-8:]
            if m.content.strip()
        ]
        messages = [{"role": "system", "content": system_prompt}] + history_msgs

        try:
            async for delta in llm.stream_chat(
                messages=messages,
                model=settings.llm_fast_model,
                temperature=0.4,
                max_tokens=900,
            ):
                assistant_msg.content += delta
                await broadcast(
                    {
                        "type": "chat_delta",
                        "payload": {"id": assistant_msg.id, "delta": delta},
                    }
                )
        except Exception as exc:
            assistant_msg.content += f"\n\n[回复失败: {exc}]"

        session_store.save(session)
        await broadcast({"type": "chat_done", "payload": assistant_msg.model_dump()})
        return assistant_msg

    async def generate_final_report(
        self, session: SessionState, broadcast: BroadcastFn
    ) -> str:
        settings = settings_manager.current
        llm = LLMClient(settings)

        transcript_text = "\n".join(
            f"- [{s.speaker_label}] {s.text}" for s in session.transcripts
        )
        qa_text = "\n\n".join(
            f"Q: {a.question}\nA: {a.answer}" for a in session.answers
        )
        critique_text = "\n\n".join(
            f"- {c.title}: {c.analysis}（建议提问：{c.suggested_question}）"
            for c in session.critiques
        )

        if session.mode == SessionMode.CLASSROOM:
            system_prompt = (
                "你是资深课程总编。请基于整堂课的转写、实时要点、问答和争议记录，产出一份结构化、可直接复习的 Markdown 课程总结。\n"
                "必须包含以下章节：\n"
                "# 课程总结报告\n"
                "## 1. 一句话核心主旨与知识框架\n"
                "## 2. 核心知识点精讲（按主题分点）\n"
                "## 3. 课堂核心问答汇编\n"
                "## 4. 争议点与批判性延伸思考（值得课后继续深究的问题）\n"
                "## 5. 课后复习 Action List"
            )
            extra_ctx = ""
        else:
            system_prompt = (
                "你是顶级面试复盘专家。请基于整场面试对话、JD/简历背景、问答和追问记录，产出一份深度 Markdown 面试复盘报告。\n"
                "必须包含以下章节：\n"
                "# 面试复盘报告\n"
                "## 1. 整体表现与岗位匹配度评估\n"
                "## 2. 逐题 Q&A 复盘与回答优化建议\n"
                "## 3. 候选人亮点与待补强薄弱项\n"
                "## 4. 高频追问与后续查漏补缺清单"
            )
            extra_ctx = f"\n\n【岗位 JD 与简历参考】\n{build_interview_profile_context(session.documents, max_chars=5000)}"

        user_prompt = (
            f"【滚动摘要】\n{session.summary.rolling_memory or '无'}\n\n"
            f"【完整对话记录】\n{transcript_text or '无记录'}\n\n"
            f"【实时问答记录】\n{qa_text or '无'}\n\n"
            f"【争议/追问记录】\n{critique_text or '无'}"
            f"{extra_ctx}"
        )

        report = await llm.complete_text(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            model=settings.llm_deep_model,
            temperature=0.35,
            max_tokens=3200,
        )
        session.final_report = report
        session.is_active = False
        session.archived = True
        session_store.save(session)
        await broadcast({"type": "report_ready", "payload": {"report": report, "archived": True}})
        return report

    async def analyze_interview_prep(self, session: SessionState) -> Dict[str, Any]:
        settings = settings_manager.current
        llm = LLMClient(settings)
        if not session.documents:
            raise RuntimeError("请先导入目标岗位 JD 或个人简历，再开始 AI 岗位深度分析。")

        profile_ctx = build_interview_profile_context(session.documents, max_chars=14000)
        system_prompt = (
            "你是顶级技术/业务面试辅导专家。请深度交叉分析【目标岗位 JD】与【候选人简历/补充材料】，生成一份可直接用于面试前高效复习的备考方案。\n"
            "严格输出 JSON：\n"
            "{\n"
            '  "match_score": 82,\n'
            '  "match_summary": "2句话精准概括候选人与该岗位的匹配度与核心定位",\n'
            '  "strengths": ["核心匹配亮点1（结合简历具体经历）", "亮点2", "亮点3"],\n'
            '  "gaps": [\n'
            '    {"gap": "JD 要求但简历薄弱/缺失的风险点", "advice": "面试前 30 分钟快速补救或话术转化建议"}\n'
            "  ],\n"
            '  "predicted_questions": [\n'
            '    {"category": "技术深挖/项目复盘/场景设计/行为题", "question": "高概率必考题", "key_points": "3条精炼答题思路与应突出的简历证据"}\n'
            "  ],\n"
            '  "resume_deep_dives": [\n'
            '    {"topic": "简历中最易被连环追问的项目/指标", "likely_followup": "面试官大概率怎么追问", "defense_tip": "关键防守思路与量化表达建议"}\n'
            "  ],\n"
            '  "reverse_questions": ["高水平反问面试官的问题1（体现业务/技术思考）", "问题2", "问题3"]\n'
            "}\n"
            "要求：gaps 输出 3 条，predicted_questions 输出 5~6 条，resume_deep_dives 输出 3 条，全部紧贴用户导入的真实内容，拒绝泛泛而谈。"
        )

        result = await llm.chat_json(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": profile_ctx},
            ],
            model=settings.llm_deep_model,
            temperature=0.35,
            max_tokens=2200,
        )
        if not result or not result.get("match_summary"):
            raise RuntimeError("AI 分析返回为空，请检查模型配置后重试。")

        session.interview_analysis = result
        session_store.save(session)
        return result

    async def generate_self_intro(self, session: SessionState) -> Dict[str, Any]:
        settings = settings_manager.current
        llm = LLMClient(settings)
        if not session.documents:
            raise RuntimeError("请先导入目标岗位 JD 或个人简历，再生成定制自我介绍。")

        profile_ctx = build_interview_profile_context(session.documents, max_chars=12000)
        system_prompt = (
            "你是资深面试表达教练。请基于【目标岗位 JD】与【候选人简历/补充材料】，量身定制两版自然口语化、有记忆点的面试自我介绍。\n"
            "严格输出 JSON：\n"
            "{\n"
            '  "one_min": "1分钟极简版（约180~230字，自然口语，直接抛出最契合JD的核心定位与1个杀手锏成果）",\n'
            '  "three_min": "3分钟亮点版（约450~550字，按：个人定位 -> 2段与JD强相关的核心项目/量化成果 -> 为什么适合这个岗位，分段清晰）",\n'
            '  "delivery_tips": ["开场节奏/重音建议1", "建议2", "建议3"]\n'
            "}\n"
            "严禁编造简历里不存在的经历，拒绝官腔套话。"
        )
        res = await llm.chat_json(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": profile_ctx},
            ],
            model=settings.llm_deep_model,
            temperature=0.45,
            max_tokens=1600,
        )
        if not res.get("one_min"):
            raise RuntimeError("自我介绍生成失败，请检查模型配置后重试。")
        # Preserve any hand-written custom_intro so AI regeneration never overwrites user text
        existing_custom = (session.self_intro or {}).get("custom_intro", "")
        if existing_custom:
            res["custom_intro"] = existing_custom
        session.self_intro = res
        session_store.save(session)
        return res

    async def generate_star_cards(self, session: SessionState) -> List[Dict[str, Any]]:
        settings = settings_manager.current
        llm = LLMClient(settings)
        if not session.documents:
            raise RuntimeError("请先导入个人简历或项目资料，再提取 STAR 闪卡。")

        profile_ctx = build_interview_profile_context(session.documents, max_chars=12000)
        system_prompt = (
            "你是面试 STAR 法则提炼专家。请从候选人简历和补充材料中，提取 3~4 个最具含金量的核心项目/经历，拆成面试前 10 分钟速背的 STAR 闪卡。\n"
            "严格输出 JSON：\n"
            "{\n"
            '  "cards": [\n'
            "    {\n"
            '      "project": "项目或经历名称（16字以内）",\n'
            '      "tag": "契合JD的标签（如：系统设计/活动策划/高并发）",\n'
            '      "situation": "S 背景与目标（35字以内）",\n'
            '      "task": "T 核心难点与挑战（35字以内）",\n'
            '      "action": "A 你采取的关键行动与权衡（55字以内）",\n'
            '      "result": "R 量化结果与个人沉淀（35字以内）"\n'
            "    }\n"
            "  ]\n"
            "}\n"
            "必须严格基于简历真实内容，若某项缺数据则标注「可补充具体数据」。"
        )
        res = await llm.chat_json(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": profile_ctx},
            ],
            model=settings.llm_deep_model,
            temperature=0.35,
            max_tokens=1800,
        )
        cards = res.get("cards")
        if not isinstance(cards, list) or not cards:
            raise RuntimeError("未能生成 STAR 闪卡，请确认简历内容完整。")
        # Preserve manually created cards ahead of AI-extracted cards
        manual_cards = [c for c in (session.star_cards or []) if c.get("source") == "manual"]
        merged = manual_cards + cards
        session.star_cards = merged
        session_store.save(session)
        return merged

    async def generate_mock_question(self, session: SessionState) -> Dict[str, Any]:
        settings = settings_manager.current
        llm = LLMClient(settings)
        profile_ctx = self._build_full_interview_context(session, max_chars=10000)
        asked = [m.get("question", "") for m in session.mock_history[-8:]]
        system_prompt = (
            "你是严苛但专业的目标岗位面试官。请结合【JD 与候选人简历】，出 1 道真实、有区分度的模拟面试题（避免与已问过的题目重复）。\n"
            "严格输出 JSON：\n"
            "{\n"
            '  "category": "项目深挖 / 专业设计 / 场景题 / 行为题",\n'
            '  "question": "具体清晰的面试官提问（1~2句话）",\n'
            '  "hint": "简短考察意图提示（20字以内）"\n'
            "}"
        )
        user_prompt = (
            f"【岗位与简历】\n{profile_ctx}\n\n"
            f"【本场已练过的题】\n{chr(10).join(asked) or '无'}"
        )
        res = await llm.chat_json(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            model=settings.llm_fast_model,
            temperature=0.65,
            max_tokens=350,
        )
        if not res.get("question"):
            raise RuntimeError("模拟出题失败，请重试。")
        return res

    async def evaluate_mock_answer(
        self, session: SessionState, question: str, answer: str
    ) -> Dict[str, Any]:
        settings = settings_manager.current
        llm = LLMClient(settings)
        profile_ctx = build_interview_profile_context(session.documents, max_chars=8000)
        system_prompt = (
            "你是顶级面试官与表达教练。请按 STAR 逻辑、岗位契合度、量化说服力三个维度，点评候选人的模拟回答。\n"
            "严格输出 JSON：\n"
            "{\n"
            '  "score": 82,\n'
            '  "highlights": ["答得好的具体点1", "点2"],\n'
            '  "weaknesses": ["说虚了/逻辑缺口/漏掉的关键点1", "点2"],\n'
            '  "better_version": "帮候选人把刚才的回答改写得更有说服力的示范话术（150字以内，贴合其真实简历）"\n'
            "}"
        )
        user_prompt = (
            f"【JD与简历】\n{profile_ctx}\n\n"
            f"【模拟考题】\n{question}\n\n"
            f"【候选人回答】\n{answer}"
        )
        res = await llm.chat_json(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            model=settings.llm_deep_model,
            temperature=0.35,
            max_tokens=1100,
        )
        entry = {
            "id": short_id(),
            "question": question,
            "answer": answer,
            "score": res.get("score", 75),
            "highlights": res.get("highlights", []),
            "weaknesses": res.get("weaknesses", []),
            "better_version": res.get("better_version", ""),
            "created_at": utc_now_iso(),
        }
        session.mock_history.append(entry)
        session_store.save(session)
        return entry


agent_engine = AgentEngine()
