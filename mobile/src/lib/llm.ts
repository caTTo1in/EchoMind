import type { InterviewProfile, MobileSettings } from '../types';
import { glossaryHint } from './glossary';

export interface ChatMsg {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function normalizeEndpoint(baseUrl: string, suffix: string): string {
  const clean = (baseUrl || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
  if (clean.endsWith('/v1') || clean.endsWith('/v1beta')) {
    return `${clean}${suffix}`;
  }
  return `${clean}/v1${suffix}`;
}

export async function streamChatCompletion(
  settings: MobileSettings,
  messages: ChatMsg[],
  onDelta: (delta: string) => void,
  opts?: { temperature?: number; maxTokens?: number; signal?: AbortSignal },
): Promise<string> {
  const key = settings.llmApiKey.trim();
  if (!key) {
    throw new Error('尚未填写大模型 API Key，请前往底部「设置」填写。');
  }
  const url = normalizeEndpoint(settings.llmBaseUrl, '/chat/completions');
  let resp: Response;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: settings.llmModel.trim() || 'deepseek-chat',
        messages,
        stream: true,
        temperature: opts?.temperature ?? 0.35,
        max_tokens: opts?.maxTokens ?? 800,
      }),
      signal: opts?.signal,
    });
  } catch (err) {
    throw new Error(
      `网络请求失败（可能网络异常或该服务商未开启浏览器跨域 CORS）：${(err as Error).message}`,
    );
  }

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    if (resp.status === 401) throw new Error('API Key 无效或未启用（401），请核对设置。');
    if (resp.status === 402 || resp.status === 429) {
      throw new Error('API 余额不足或触发限流（402/429），请检查账户额度。');
    }
    throw new Error(`大模型请求失败 (${resp.status}): ${errText.slice(0, 160)}`);
  }

  if (!resp.body) {
    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content || '';
    if (text) onDelta(text);
    return text;
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let full = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload);
        const delta = parsed?.choices?.[0]?.delta?.content || '';
        if (delta) {
          full += delta;
          onDelta(delta);
        }
      } catch {
        // ignore partial JSON chunks
      }
    }
  }
  return full;
}

export async function completeText(
  settings: MobileSettings,
  messages: ChatMsg[],
  opts?: { temperature?: number; maxTokens?: number },
): Promise<string> {
  let acc = '';
  await streamChatCompletion(settings, messages, (d) => {
    acc += d;
  }, opts);
  return acc.trim();
}

export async function testLlmConnection(
  settings: MobileSettings,
): Promise<{ ok: boolean; latencyMs?: number; message: string }> {
  const t0 = performance.now();
  try {
    await completeText(
      settings,
      [{ role: 'user', content: 'Reply OK only.' }],
      { temperature: 0, maxTokens: 8 },
    );
    const ms = Math.round(performance.now() - t0);
    return { ok: true, latencyMs: ms, message: `连接成功！模型响应正常（耗时 ${ms} ms）` };
  } catch (err) {
    return { ok: false, message: (err as Error).message };
  }
}

export function buildInterviewContext(profile: InterviewProfile): string {
  const parts: string[] = [];
  if (profile.jd.trim()) parts.push(`【目标岗位 JD】\n${profile.jd.trim().slice(0, 3500)}`);
  if (profile.resume.trim()) parts.push(`【候选人个人简历】\n${profile.resume.trim().slice(0, 4500)}`);
  if (profile.selfIntro.trim()) parts.push(`【自我介绍口径】\n${profile.selfIntro.trim().slice(0, 1500)}`);
  if (profile.starCards.length > 0) {
    const cards = profile.starCards
      .slice(0, 8)
      .map(
        (c, i) =>
          `${i + 1}. ${c.project}${c.tag ? `（${c.tag}）` : ''}\n- S: ${c.situation}\n- T: ${c.task}\n- A: ${c.action}\n- R: ${c.result}`,
      )
      .join('\n');
    parts.push(`【项目 STAR 闪卡】\n${cards}`);
  }
  if (profile.privateMemo.trim()) {
    parts.push(`【私密备忘与项目细节】\n${profile.privateMemo.trim().slice(0, 2000)}`);
  }
  return parts.join('\n\n') || '（尚未填写简历或岗位 JD）';
}

export function buildClassroomAnswerPrompts(
  question: string,
  recentTranscript: string,
  minutes: string,
  settings: MobileSettings,
): ChatMsg[] {
  return [
    {
      role: 'system',
      content:
        '你是手机端实时课堂助教。请用极简、高信息密度的方式直接回答问题（总字数控制在 130 字以内，不要寒暄）：\n' +
        '**结论**：一句话直击核心答案。\n' +
        '- 要点1（简短清晰）\n' +
        '- 要点2（简短清晰）' +
        glossaryHint(settings.glossaryTerms),
    },
    {
      role: 'user',
      content: `【当前课程纪要】\n${minutes || '暂无'}\n\n【最近听写】\n${recentTranscript || '暂无'}\n\n【问题】\n${question}`,
    },
  ];
}

export function buildInterviewTeleprompterPrompts(
  question: string,
  profile: InterviewProfile,
  recentTranscript: string,
  settings: MobileSettings,
): ChatMsg[] {
  const ctx = buildInterviewContext(profile);
  const gHint = glossaryHint(settings.glossaryTerms);
  const sys =
    profile.answerLanguage === 'en'
      ? 'You are a mobile real-time English interview teleprompter. Ground strictly in the JD, Resume, Self-Intro, and STAR cards (never fabricate).\n' +
        'Format (<= 130 English words, easy to glance and speak):\n' +
        '**Core Hook**: One natural first-person opening sentence.\n' +
        '**Speaking Points**:\n- **Point 1**: Concrete project/STAR metric\n- **Point 2**: Key trade-off\n- **Point 3**: Outcome\n' +
        '**Likely Follow-Up**: One short line on what the interviewer may probe next.' +
        gHint
      : '你是手机端实时面试提词助手。严格结合候选人的 JD、简历、自我介绍与 STAR 闪卡作答，严禁编造经历。\n' +
        '采用极简提词卡格式（200字以内，扫一眼就能开口说）：\n' +
        '**一句话定调**：直接回答核心结论。\n' +
        '**口述骨架**：\n- **关键词1**：简历/STAR 对应经历与量化结果\n- **关键词2**：核心原理或权衡点\n- **关键词3**：业务价值/复盘\n' +
        '**追问预警**：一句话提醒面试官下一步最可能挖的点。' +
        gHint;
  return [
    { role: 'system', content: sys },
    {
      role: 'user',
      content: `${ctx}\n\n【最近对话】\n${recentTranscript || '暂无'}\n\n【面试官问题】\n${question}`,
    },
  ];
}

export function buildMinutesPrompts(
  transcriptText: string,
  prevMinutes: string,
  settings: MobileSettings,
): ChatMsg[] {
  return [
    {
      role: 'system',
      content:
        '你是课堂结构化纪要整理专家。根据最新听写增量更新高密度 Markdown 课程纪要（分 2~4 个清晰小节，每条精炼有干货，总字数 350 字以内）。' +
        glossaryHint(settings.glossaryTerms),
    },
    {
      role: 'user',
      content: `【已有纪要】\n${prevMinutes || '无'}\n\n【课堂听写】\n${transcriptText.slice(-5000)}`,
    },
  ];
}

export function buildFullReportPrompts(
  title: string,
  transcriptText: string,
  notes: string,
  settings: MobileSettings,
): ChatMsg[] {
  return [
    {
      role: 'system',
      content:
        '你是专业学习与面试复盘助手。请基于完整听写和随堂笔记，生成一份可直接收藏到 Obsidian / Notion 的结构化 Markdown 复盘报告（包含：核心摘要、知识点拆解、易混/追问重点、课后行动项）。' +
        glossaryHint(settings.glossaryTerms),
    },
    {
      role: 'user',
      content: `【标题】${title}\n\n【随堂笔记】\n${notes || '无'}\n\n【完整听写】\n${transcriptText.slice(-12000)}`,
    },
  ];
}
