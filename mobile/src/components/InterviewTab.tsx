import React, { useState } from 'react';
import {
  Mic,
  Square,
  Send,
  Sparkles,
  Plus,
  Trash2,
  BookOpen,
  X,
  Loader2,
  MessageSquare,
} from 'lucide-react';
import type { AnswerItem, InterviewProfile, MobileSettings, StarCard } from '../types';
import { uid } from '../lib/storage';
import { buildInterviewContext, completeText } from '../lib/llm';
import { MarkdownLite } from './MarkdownLite';

interface Props {
  profile: InterviewProfile;
  settings: MobileSettings;
  answers: AnswerItem[];
  isRecording: boolean;
  interimText: string;
  onUpdateProfile: (next: InterviewProfile) => void;
  onToggleRecord: () => void;
  onAskTeleprompter: (question: string) => void;
  onNotify: (msg: string) => void;
}

export const InterviewTab: React.FC<Props> = ({
  profile,
  settings,
  answers,
  isRecording,
  interimText,
  onUpdateProfile,
  onToggleRecord,
  onAskTeleprompter,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'hud' | 'docs' | 'star' | 'memo' | 'mock'>('hud');
  const [promptInput, setPromptInput] = useState('');
  const [memoDrawerOpen, setMemoDrawerOpen] = useState(false);

  // Mock interview states
  const [mockQuestion, setMockQuestion] = useState('');
  const [mockUserAns, setMockUserAns] = useState('');
  const [mockBusy, setMockBusy] = useState(false);

  const latestAnswer = answers[answers.length - 1] || null;

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    const q = promptInput.trim();
    if (!q) return;
    setPromptInput('');
    onAskTeleprompter(q);
  };

  const addStarCard = () => {
    const next: StarCard = {
      id: uid(),
      project: '',
      tag: '',
      situation: '',
      task: '',
      action: '',
      result: '',
    };
    onUpdateProfile({ ...profile, starCards: [next, ...profile.starCards] });
  };

  const updateStarCard = (id: string, patch: Partial<StarCard>) => {
    onUpdateProfile({
      ...profile,
      starCards: profile.starCards.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const deleteStarCard = (id: string) => {
    onUpdateProfile({
      ...profile,
      starCards: profile.starCards.filter((c) => c.id !== id),
    });
  };

  const handleGenerateMockQ = async () => {
    setMockBusy(true);
    try {
      const ctx = buildInterviewContext(profile);
      const q = await completeText(settings, [
        {
          role: 'system',
          content:
            '你是资深目标岗位面试官。根据候选人的 JD 与简历，出 1 道真实、有深度的面试题（仅输出问题本身，不加寒暄）。',
        },
        { role: 'user', content: ctx },
      ]);
      setMockQuestion(q);
      setMockUserAns('');
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setMockBusy(false);
    }
  };

  const handleEvaluateMock = async () => {
    if (!mockQuestion.trim() || !mockUserAns.trim()) return;
    setMockBusy(true);
    try {
      const ctx = buildInterviewContext(profile);
      const fb = await completeText(
        settings,
        [
          {
            role: 'system',
            content:
              '你是面试教练。请按 STAR 法则给候选人作答打分（满分100分），指出亮点、失分点，并给出一段可直接背诵的高分改写示范（200字以内）。',
          },
          {
            role: 'user',
            content: `${ctx}\n\n【面试题】${mockQuestion}\n\n【候选人作答】${mockUserAns}`,
          },
        ],
        { maxTokens: 700 },
      );
      onUpdateProfile({
        ...profile,
        mockHistory: [
          {
            id: uid(),
            question: mockQuestion,
            userAnswer: mockUserAns,
            feedback: fb,
            createdAt: new Date().toISOString(),
          },
          ...profile.mockHistory,
        ],
      });
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setMockBusy(false);
    }
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Scrollable Horizontal Pill Bar */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto px-4 pt-2.5 pb-2">
        {[
          { id: 'hud', label: '提词器' },
          { id: 'docs', label: '简历 & JD' },
          { id: 'star', label: `STAR 闪卡 (${profile.starCards.length})` },
          { id: 'memo', label: '私密备忘' },
          { id: 'mock', label: '模拟面试' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              subTab === t.id
                ? 'bg-[#14151A] text-white shadow-xs'
                : 'bg-white text-[#525866] shadow-2xs'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Eye-Friendly Mobile Teleprompter HUD */}
      {subTab === 'hud' && (
        <div className="flex flex-1 flex-col overflow-hidden px-3 pb-3">
          <div className="flex flex-1 flex-col overflow-hidden rounded-3xl bg-[#13161C] text-white shadow-lg">
            {/* HUD Top Strip */}
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isRecording ? 'animate-pulse bg-emerald-400' : 'bg-indigo-400'
                  }`}
                />
                <span>面试提词模式</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProfile({
                      ...profile,
                      answerLanguage: profile.answerLanguage === 'en' ? 'zh' : 'en',
                    })
                  }
                  className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${
                    profile.answerLanguage === 'en'
                      ? 'bg-emerald-500/30 text-emerald-200'
                      : 'bg-white/12 text-white'
                  }`}
                >
                  {profile.answerLanguage === 'en' ? 'EN 英文' : '中 中文'}
                </button>
                <button
                  type="button"
                  onClick={() => setMemoDrawerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-medium text-white/90"
                >
                  <BookOpen className="h-3 w-3" />
                  <span>备忘</span>
                </button>
              </div>
            </div>

            {/* Scannable Teleprompter Body */}
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {latestAnswer ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-300">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>{latestAnswer.question}</span>
                    </span>
                    {latestAnswer.status === 'streaming' && (
                      <span className="shrink-0 animate-pulse font-mono text-[10px]">LIVE</span>
                    )}
                  </div>
                  <div className="rounded-2xl bg-white/[0.06] p-3.5">
                    <MarkdownLite
                      content={latestAnswer.answer || '正在结合简历与 STAR 闪卡生成口述骨架...'}
                      tone="dark"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center py-8 text-center">
                  <Sparkles className="mb-2 h-6 w-6 text-emerald-400" />
                  <p className="text-sm font-semibold">手机提词器已就绪</p>
                  <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-white/60">
                    先在「简历 & JD」贴入内容，然后点下方麦克风收音或直接输入面试题，1～2 秒流式出提词骨架。
                  </p>
                </div>
              )}

              {interimText && (
                <div className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                  正在识别：{interimText}
                </div>
              )}
            </div>

            {/* HUD Input & Mic Bar */}
            <div className="shrink-0 space-y-2 border-t border-white/10 bg-black/25 p-3">
              <form onSubmit={handleAsk} className="flex items-center gap-2">
                <input
                  type="text"
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder="输入面试官问题，回车 2 秒出提词..."
                  className="min-w-0 flex-1 rounded-full bg-white/10 px-3.5 py-2 text-xs text-white placeholder-white/45 focus:bg-white/15 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!promptInput.trim()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white disabled:opacity-35"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
              <button
                type="button"
                onClick={onToggleRecord}
                className={`flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-semibold text-white transition active:scale-[0.98] ${
                  isRecording ? 'bg-[#E11D48]' : 'bg-[#0F5E59]'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>停止收音</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    <span>开启语音收题（听完自动出提词）</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Floating Memo Quick Sheet */}
          {memoDrawerOpen && (
            <div className="absolute inset-0 z-30 flex items-end bg-black/45 p-3 backdrop-blur-xs">
              <div className="flex max-h-[70%] w-full flex-col rounded-3xl bg-[#1A1E26] p-4 text-white shadow-2xl">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-300">私密备忘录（项目细节 / 反问清单）</span>
                  <button
                    type="button"
                    onClick={() => setMemoDrawerOpen(false)}
                    className="rounded-full bg-white/10 p-1"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={profile.privateMemo}
                  onChange={(e) => onUpdateProfile({ ...profile, privateMemo: e.target.value })}
                  placeholder="在这里记下项目细节、项目流程、个人故事细节、反问清单..."
                  className="flex-1 resize-none rounded-2xl bg-white/[0.06] p-3 text-xs leading-relaxed text-white placeholder-white/40 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Resume, JD & Self-Intro */}
      {subTab === 'docs' && (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6">
          <div className="rounded-2xl bg-white p-3.5 shadow-2xs">
            <label className="mb-1.5 block text-xs font-semibold text-[#14151A]">目标岗位 JD</label>
            <textarea
              rows={5}
              value={profile.jd}
              onChange={(e) => onUpdateProfile({ ...profile, jd: e.target.value })}
              placeholder="粘贴目标岗位职责与任职要求..."
              className="w-full rounded-xl bg-[#F6F7F9] p-2.5 text-xs leading-relaxed text-[#14151A] focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
            />
          </div>

          <div className="rounded-2xl bg-white p-3.5 shadow-2xs">
            <label className="mb-1.5 block text-xs font-semibold text-[#14151A]">个人简历核心内容</label>
            <textarea
              rows={6}
              value={profile.resume}
              onChange={(e) => onUpdateProfile({ ...profile, resume: e.target.value })}
              placeholder="粘贴你的教育背景、项目经历与量化成果..."
              className="w-full rounded-xl bg-[#F6F7F9] p-2.5 text-xs leading-relaxed text-[#14151A] focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
            />
          </div>

          <div className="rounded-2xl bg-white p-3.5 shadow-2xs">
            <label className="mb-1.5 block text-xs font-semibold text-[#14151A]">我的自我介绍口径（同步给实时提词）</label>
            <textarea
              rows={4}
              value={profile.selfIntro}
              onChange={(e) => onUpdateProfile({ ...profile, selfIntro: e.target.value })}
              placeholder="写下你的 1 分钟或 3 分钟自我介绍..."
              className="w-full rounded-xl bg-[#F6F7F9] p-2.5 text-xs leading-relaxed text-[#14151A] focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* 3. STAR Flashcards */}
      {subTab === 'star' && (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6">
          <button
            type="button"
            onClick={addStarCard}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#14151A] py-2.5 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>新增项目 STAR 闪卡</span>
          </button>

          {profile.starCards.length === 0 && (
            <p className="py-8 text-center text-xs text-[#98A2B3]">
              把核心项目拆成 S/T/A/R 闪卡，面试提词与模拟面试都会优先引用这些真实细节。
            </p>
          )}

          {profile.starCards.map((c) => (
            <div key={c.id} className="space-y-2 rounded-2xl bg-white p-3.5 shadow-2xs">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={c.project}
                  onChange={(e) => updateStarCard(c.id, { project: e.target.value })}
                  placeholder="项目名称"
                  className="min-w-0 flex-1 rounded-lg bg-[#F4F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#14151A] focus:outline-none"
                />
                <input
                  type="text"
                  value={c.tag}
                  onChange={(e) => updateStarCard(c.id, { tag: e.target.value })}
                  placeholder="标签"
                  className="w-20 rounded-lg bg-[#EEF2FF] px-2 py-1.5 text-xs text-[#4F46E5] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => deleteStarCard(c.id)}
                  className="p-1 text-[#98A2B3] hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {(['situation', 'task', 'action', 'result'] as const).map((field) => (
                <input
                  key={field}
                  type="text"
                  value={c[field]}
                  onChange={(e) => updateStarCard(c.id, { [field]: e.target.value })}
                  placeholder={
                    field === 'situation'
                      ? 'S 背景：当时的业务/技术背景...'
                      : field === 'task'
                        ? 'T 难点：需要攻克的核心问题...'
                        : field === 'action'
                          ? 'A 行动：你主导采取的方案...'
                          : 'R 结果：可量化的最终成果...'
                  }
                  className="w-full rounded-lg bg-[#FAFBFD] px-2.5 py-1.5 text-xs text-[#374151] focus:bg-white focus:ring-1 focus:ring-[#0F5E59] focus:outline-none"
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* 4. Private Memo */}
      {subTab === 'memo' && (
        <div className="flex flex-1 flex-col px-4 pb-4">
          <textarea
            value={profile.privateMemo}
            onChange={(e) => onUpdateProfile({ ...profile, privateMemo: e.target.value })}
            placeholder="记录项目细节、项目流程、个人故事细节、反问面试官清单（全部仅保存在手机本地）..."
            className="flex-1 resize-none rounded-3xl border border-black/[0.06] bg-white p-4 text-sm leading-relaxed text-[#14151A] placeholder-[#98A2B3] focus:border-[#0F5E59] focus:outline-none"
          />
        </div>
      )}

      {/* 5. Mock Interview */}
      {subTab === 'mock' && (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6">
          <button
            type="button"
            disabled={mockBusy}
            onClick={handleGenerateMockQ}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F5E59] py-2.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {mockBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
            <span>AI 面试官出一道针对性考题</span>
          </button>

          {mockQuestion && (
            <div className="space-y-2.5 rounded-2xl bg-white p-4 shadow-2xs">
              <div className="text-xs font-bold text-[#14151A]">考题：{mockQuestion}</div>
              <textarea
                rows={4}
                value={mockUserAns}
                onChange={(e) => setMockUserAns(e.target.value)}
                placeholder="输入你的作答思路，提交后按 STAR 打分并生成高分示范..."
                className="w-full rounded-xl bg-[#F6F7F9] p-2.5 text-xs leading-relaxed focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
              />
              <button
                type="button"
                disabled={mockBusy || !mockUserAns.trim()}
                onClick={handleEvaluateMock}
                className="w-full rounded-full bg-[#14151A] py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                {mockBusy ? 'AI 点评中...' : '提交作答获取 STAR 点评'}
              </button>
            </div>
          )}

          {profile.mockHistory.map((m) => (
            <div key={m.id} className="space-y-2 rounded-2xl bg-white p-4 shadow-2xs">
              <div className="text-xs font-bold text-[#14151A]">Q: {m.question}</div>
              <div className="rounded-xl bg-[#F6F7F9] p-2.5 text-xs text-[#525866]">
                我的作答：{m.userAnswer}
              </div>
              <div className="border-t border-black/[0.05] pt-2">
                <MarkdownLite content={m.feedback} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
