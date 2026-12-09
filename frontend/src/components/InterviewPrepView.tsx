import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Upload,
  FileText,
  Trash2,
  Plus,
  ExternalLink,
  FileCheck2,
  Pencil,
  Check,
  Sparkles,
  UserCheck,
  Layers,
  Mic,
  Lock,
  Copy,
  RefreshCw,
  Send,
  FolderPlus,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  DocCategory,
  MockHistoryEntry,
  SelfIntroResult,
  SessionState,
  StarCardItem,
} from '../types';

interface Props {
  session: SessionState;
  hudActive: boolean;
  generatingReport: boolean;
  onAddTextDoc: (title: string, category: DocCategory, content: string) => Promise<void>;
  onUploadDoc: (category: DocCategory, file: File) => Promise<void>;
  onDeleteDoc: (docId: string) => Promise<void>;
  onRenameSession: (title: string) => Promise<void>;
  onChangeAnswerLanguage: (lang: 'zh' | 'en') => Promise<void>;
  onSaveMemo: (memo: string) => Promise<void>;
  onGenerateSelfIntro: () => Promise<SelfIntroResult | null>;
  onSaveSelfIntro: (patch: Partial<SelfIntroResult>) => Promise<SelfIntroResult | null>;
  onGenerateStarCards: () => Promise<StarCardItem[] | null>;
  onSaveStarCards: (cards: StarCardItem[]) => Promise<StarCardItem[] | null>;
  onGenerateMockQuestion: () => Promise<{ category: string; question: string; hint: string } | null>;
  onEvaluateMockAnswer: (question: string, answer: string) => Promise<MockHistoryEntry | null>;
  onLaunchHud: () => void;
  onFinishReport: () => void;
  onViewReport: () => void;
}

export const InterviewPrepView: React.FC<Props> = ({
  session,
  hudActive,
  generatingReport,
  onAddTextDoc,
  onUploadDoc,
  onDeleteDoc,
  onRenameSession,
  onChangeAnswerLanguage,
  onSaveMemo,
  onGenerateSelfIntro,
  onSaveSelfIntro,
  onGenerateStarCards,
  onSaveStarCards,
  onGenerateMockQuestion,
  onEvaluateMockAnswer,
  onLaunchHud,
  onFinishReport,
  onViewReport,
}) => {
  const [jdText, setJdText] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [showJdInput, setShowJdInput] = useState(false);
  const [showResumeInput, setShowResumeInput] = useState(false);

  const [showExtraBox, setShowExtraBox] = useState(false);
  const [extraTitle, setExtraTitle] = useState('');
  const [extraText, setExtraText] = useState('');
  const [busyCat, setBusyCat] = useState<DocCategory | null>(null);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(session.title);

  // Prep tools tabs: Self-Intro | STAR Flashcards | Mock Interview | Private Memo
  const [toolTab, setToolTab] = useState<'memo' | 'intro' | 'star' | 'mock'>('memo');
  const [memoDraft, setMemoDraft] = useState(session.private_memo || '');
  const [memoSaved, setMemoSaved] = useState(false);

  const [introBusy, setIntroBusy] = useState(false);
  const [introVersion, setIntroVersion] = useState<'one_min' | 'three_min'>('one_min');
  const [customIntroDraft, setCustomIntroDraft] = useState(session.self_intro?.custom_intro || '');
  const [customIntroSaved, setCustomIntroSaved] = useState(false);
  const [copiedIntro, setCopiedIntro] = useState(false);

  const [starBusy, setStarBusy] = useState(false);
  const [starFormOpen, setStarFormOpen] = useState(false);
  const [editingStarIdx, setEditingStarIdx] = useState<number | null>(null);
  const [starDraft, setStarDraft] = useState<StarCardItem>({
    project: '',
    tag: '',
    situation: '',
    task: '',
    action: '',
    result: '',
    source: 'manual',
  });

  const [mockBusy, setMockBusy] = useState(false);
  const [mockEvalBusy, setMockEvalBusy] = useState(false);
  const [currentMockQ, setCurrentMockQ] = useState<{
    category: string;
    question: string;
    hint: string;
  } | null>(null);
  const [mockAnswerDraft, setMockAnswerDraft] = useState('');

  useEffect(() => {
    setMemoDraft(session.private_memo || '');
  }, [session.id, session.private_memo]);

  useEffect(() => {
    setCustomIntroDraft(session.self_intro?.custom_intro || '');
  }, [session.id, session.self_intro?.custom_intro]);

  const jdDocs = session.documents.filter((d) => d.category === 'jd');
  const resumeDocs = session.documents.filter((d) => d.category === 'resume');
  const extraDocs = session.documents.filter((d) => d.category === 'notes' || d.category === 'slides');

  const selfIntro = session.self_intro || null;
  const starCards = session.star_cards || [];
  const mockHistory = session.mock_history || [];

  const openDoc = async (docId: string, hasFile?: boolean) => {
    if (!hasFile) return;
    try {
      await api.openDocumentLocal(session.id, docId);
    } catch {
      window.open(api.docFileUrl(session.id, docId), '_blank', 'noopener,noreferrer');
    }
  };

  const handleFile = async (category: DocCategory, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyCat(category);
    try {
      await onUploadDoc(category, file);
      if (category === 'jd') setShowJdInput(false);
      if (category === 'resume') setShowResumeInput(false);
    } finally {
      setBusyCat(null);
      e.target.value = '';
    }
  };

  const handlePaste = async (
    category: DocCategory,
    title: string,
    content: string,
    clear: () => void,
  ) => {
    if (!content.trim()) return;
    setBusyCat(category);
    try {
      await onAddTextDoc(title, category, content.trim());
      clear();
      if (category === 'jd') setShowJdInput(false);
      if (category === 'resume') setShowResumeInput(false);
    } finally {
      setBusyCat(null);
    }
  };

  const commitTitle = async () => {
    const trimmed = titleDraft.trim();
    setEditingTitle(false);
    if (trimmed && trimmed !== session.title) {
      await onRenameSession(trimmed);
    } else {
      setTitleDraft(session.title);
    }
  };

  const handleMemoBlurOrSave = async (val: string) => {
    await onSaveMemo(val);
    setMemoSaved(true);
    setTimeout(() => setMemoSaved(false), 1600);
  };

  const handleGenIntro = async () => {
    setIntroBusy(true);
    try {
      await onGenerateSelfIntro();
    } finally {
      setIntroBusy(false);
    }
  };

  const handleSaveCustomIntro = async (val: string) => {
    await onSaveSelfIntro({ custom_intro: val });
    setCustomIntroSaved(true);
    setTimeout(() => setCustomIntroSaved(false), 1600);
  };

  const handleGenStar = async () => {
    setStarBusy(true);
    try {
      await onGenerateStarCards();
    } finally {
      setStarBusy(false);
    }
  };

  const openNewStarForm = () => {
    setEditingStarIdx(null);
    setStarDraft({
      project: '',
      tag: '',
      situation: '',
      task: '',
      action: '',
      result: '',
      source: 'manual',
    });
    setStarFormOpen(true);
  };

  const openEditStarForm = (idx: number) => {
    const target = starCards[idx];
    if (!target) return;
    setEditingStarIdx(idx);
    setStarDraft({ ...target, source: 'manual' });
    setStarFormOpen(true);
  };

  const handleCommitStarForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!starDraft.project.trim()) return;
    const item: StarCardItem = {
      project: starDraft.project.trim(),
      tag: starDraft.tag.trim() || '自定义项目',
      situation: starDraft.situation.trim(),
      task: starDraft.task.trim(),
      action: starDraft.action.trim(),
      result: starDraft.result.trim(),
      source: 'manual',
    };
    const next = [...starCards];
    if (editingStarIdx !== null && editingStarIdx >= 0 && editingStarIdx < next.length) {
      next[editingStarIdx] = item;
    } else {
      next.unshift(item);
    }
    await onSaveStarCards(next);
    setStarFormOpen(false);
    setEditingStarIdx(null);
  };

  const handleDeleteStarCard = async (idx: number) => {
    const next = starCards.filter((_, i) => i !== idx);
    await onSaveStarCards(next);
  };

  const handleNextMockQ = async () => {
    setMockBusy(true);
    try {
      const q = await onGenerateMockQuestion();
      if (q) {
        setCurrentMockQ(q);
        setMockAnswerDraft('');
      }
    } finally {
      setMockBusy(false);
    }
  };

  const handleSubmitMockAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMockQ || !mockAnswerDraft.trim() || mockEvalBusy) return;
    setMockEvalBusy(true);
    try {
      await onEvaluateMockAnswer(currentMockQ.question, mockAnswerDraft.trim());
      setMockAnswerDraft('');
    } finally {
      setMockEvalBusy(false);
    }
  };

  return (
    <div className="em-studio-canvas flex min-w-0 flex-1 flex-col overflow-hidden">
      {/* Minimal Header */}
      <header className="app-drag flex shrink-0 items-center justify-between gap-3 border-b border-black/[0.06] bg-white/90 px-5 py-2.5 backdrop-blur-md">
        <div className="app-no-drag flex min-w-0 items-center gap-2 text-xs">
          <span className="shrink-0 font-medium text-[#8C93A3]">面试准备</span>
          <span className="text-[#D0D5DD]">/</span>
          {editingTitle ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={titleDraft}
                autoFocus
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => e.key === 'Enter' && commitTitle()}
                className="rounded-lg bg-[#F4F5F7] px-2.5 py-1 text-xs font-semibold text-[#14151A] shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
              />
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={commitTitle}
                className="em-btn em-btn-primary h-6 w-6 p-0"
              >
                <Check className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                setTitleDraft(session.title);
                setEditingTitle(true);
              }}
              className="group flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 transition hover:bg-[#F4F5F7]"
              title="点击修改本场面试名称"
            >
              <span className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[#14151A]">
                {session.title}
              </span>
              <Pencil className="h-3 w-3 text-[#8C93A3] opacity-0 transition group-hover:opacity-100" />
            </button>
          )}
        </div>

        <div className="app-no-drag flex items-center gap-2">
          {/* ZH / EN Real-Time Interview Answer Language Switch */}
          <div
            className="em-tray inline-flex items-center rounded-full p-[2px] text-[11px]"
            title="切换面试实时提词与追问预警的输出语言 (全局快捷键 Alt+Shift+L)"
          >
            <button
              type="button"
              onClick={() => onChangeAnswerLanguage('zh')}
              className={`cursor-pointer rounded-full px-2.5 py-1 font-medium transition ${
                (session.answer_language || 'zh') === 'zh'
                  ? 'bg-[#14151A] text-white shadow-2xs'
                  : 'text-[#667085] hover:text-[#14151A]'
              }`}
            >
              中文
            </button>
            <button
              type="button"
              onClick={() => onChangeAnswerLanguage('en')}
              className={`cursor-pointer rounded-full px-2.5 py-1 font-medium transition ${
                session.answer_language === 'en'
                  ? 'bg-[#14151A] text-white shadow-2xs'
                  : 'text-[#667085] hover:text-[#14151A]'
              }`}
            >
              EN
            </button>
          </div>

          <button
            onClick={() => setShowExtraBox((v) => !v)}
            className="em-btn em-btn-soft px-3 py-1.5 text-xs"
            title="导入外部 AI 岗位分析报告、面经或项目笔记（实时问答时会自动读取）"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#525866]" />
            <span>外部资料 {extraDocs.length > 0 ? `(${extraDocs.length})` : ''}</span>
          </button>

          {session.final_report ? (
            <button onClick={onViewReport} className="em-btn em-live-pill px-3 py-1.5 text-xs font-semibold">
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>查看复盘</span>
            </button>
          ) : (
            session.transcripts.length > 0 && (
              <button
                onClick={onFinishReport}
                disabled={generatingReport}
                className="em-btn em-btn-soft px-3 py-1.5 text-xs"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-[#0F5E59]" />
                <span>{generatingReport ? '复盘中...' : '生成面后复盘'}</span>
              </button>
            )
          )}
        </div>
      </header>

      {/* Main Scrollable Content */}
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 px-4 pb-3 pt-3.5">
        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto pr-0.5">
          {/* 2-Column JD & Resume Display Cards (Directly shows imported content inline!) */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {/* JD Card */}
            <section className="em-card flex flex-col p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-[#4F46E5]" strokeWidth={1.8} />
                  <h2 className="text-[13px] font-semibold text-[#14151A]">目标岗位 JD</h2>
                </div>
                <div className="flex items-center gap-1.5">
                  {jdDocs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowJdInput((v) => !v)}
                      className="em-btn em-btn-soft px-2.5 py-1 text-[11px]"
                    >
                      {showJdInput ? '取消' : '+ 补充'}
                    </button>
                  )}
                  <label className="em-btn em-btn-soft px-3 py-1 text-[11px]">
                    <Upload className="h-3 w-3 text-[#525866]" />
                    <span>{busyCat === 'jd' ? '解析中...' : '上传文件'}</span>
                    <input
                      type="file"
                      accept=".pdf,.docx,.md,.txt"
                      onChange={(e) => handleFile('jd', e)}
                      disabled={busyCat === 'jd'}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Directly render imported JD content! */}
              {jdDocs.length > 0 && !showJdInput ? (
                <div className="space-y-2">
                  {jdDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="rounded-2xl bg-[#F8F9FB] p-3 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.055)]"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-[#14151A]">{doc.title}</span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {doc.has_file && (
                            <button
                              type="button"
                              onClick={() => openDoc(doc.id, doc.has_file)}
                              className="em-btn em-btn-soft px-2 py-0.5 text-[10px]"
                            >
                              <ExternalLink className="h-2.5 w-2.5" />
                              <span>打开原文件</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteDoc(doc.id)}
                            className="rounded-full p-1 text-[#98A2B3] hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                            title="移除"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <div className="max-h-36 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-[#374151]">
                        {doc.content}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <textarea
                    rows={5}
                    value={jdText}
                    onChange={(e) => setJdText(e.target.value)}
                    placeholder="粘贴岗位描述（核心职责、技术栈要求），保存后将直接展示在这里并在面试时实时读取..."
                    className="w-full resize-none rounded-2xl bg-[#F6F7F9] p-3 text-xs leading-relaxed text-[#14151A] placeholder-[#98A2B3] shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)] focus:bg-white focus:shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      onClick={() => handlePaste('jd', '目标岗位 JD', jdText, () => setJdText(''))}
                      disabled={busyCat === 'jd' || !jdText.trim()}
                      className="em-btn em-btn-primary px-3.5 py-1.5 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>保存 JD</span>
                    </button>
                  </div>
                </>
              )}
            </section>

            {/* Resume Card */}
            <section className="em-card flex flex-col p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#0F5E59]" strokeWidth={1.8} />
                  <h2 className="text-[13px] font-semibold text-[#14151A]">个人简历</h2>
                </div>
                <div className="flex items-center gap-1.5">
                  {resumeDocs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowResumeInput((v) => !v)}
                      className="em-btn em-btn-soft px-2.5 py-1 text-[11px]"
                    >
                      {showResumeInput ? '取消' : '+ 补充'}
                    </button>
                  )}
                  <label className="em-btn em-btn-soft px-3 py-1 text-[11px]">
                    <Upload className="h-3 w-3 text-[#525866]" />
                    <span>{busyCat === 'resume' ? '解析中...' : '上传 PDF / Word'}</span>
                    <input
                      type="file"
                      accept=".pdf,.docx,.md,.txt"
                      onChange={(e) => handleFile('resume', e)}
                      disabled={busyCat === 'resume'}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Directly render imported Resume content! */}
              {resumeDocs.length > 0 && !showResumeInput ? (
                <div className="space-y-2">
                  {resumeDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="rounded-2xl bg-[#F8F9FB] p-3 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.055)]"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-[#14151A]">{doc.title}</span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {doc.has_file && (
                            <button
                              type="button"
                              onClick={() => openDoc(doc.id, doc.has_file)}
                              className="em-btn em-btn-soft px-2 py-0.5 text-[10px]"
                            >
                              <ExternalLink className="h-2.5 w-2.5" />
                              <span>打开原文件</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteDoc(doc.id)}
                            className="rounded-full p-1 text-[#98A2B3] hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                            title="移除"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <div className="max-h-36 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-[#374151]">
                        {doc.content}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <textarea
                    rows={5}
                    value={resumeText}
                    onChange={(e) => setResumeText(e.target.value)}
                    placeholder="上传 PDF/Word 或直接粘贴简历，解析结果会直接显示在这里供核对与实时问答..."
                    className="w-full resize-none rounded-2xl bg-[#F6F7F9] p-3 text-xs leading-relaxed text-[#14151A] placeholder-[#98A2B3] shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)] focus:bg-white focus:shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      onClick={() => handlePaste('resume', '个人简历', resumeText, () => setResumeText(''))}
                      disabled={busyCat === 'resume' || !resumeText.trim()}
                      className="em-btn em-btn-primary px-3.5 py-1.5 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>保存简历</span>
                    </button>
                  </div>
                </>
              )}
            </section>
          </div>

          {/* Collapsible External AI Reports / Notes Import */}
          {(showExtraBox || extraDocs.length > 0) && (
            <section className="em-card p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#14151A]">
                  外部资料（导入你在其他 AI 做的岗位分析 / 面经 / 项目资料，面试问答自动读取）
                </span>
                <label className="em-btn em-btn-soft px-3 py-1 text-[11px]">
                  <Upload className="h-3 w-3" />
                  <span>上传文件</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.pptx,.md,.txt"
                    onChange={(e) => handleFile('notes', e)}
                    disabled={busyCat === 'notes'}
                    className="hidden"
                  />
                </label>
              </div>

              {showExtraBox && (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={extraTitle}
                    onChange={(e) => setExtraTitle(e.target.value)}
                    placeholder="资料名称（如：腾讯面经与岗位拆解）"
                    className="rounded-xl bg-[#F6F7F9] px-3 py-1.5 text-xs text-[#14151A] focus:bg-white focus:shadow-[0_0_0_1.5px_#14151A] focus:outline-none sm:w-52"
                  />
                  <input
                    type="text"
                    value={extraText}
                    onChange={(e) => setExtraText(e.target.value)}
                    placeholder="粘贴外部 AI 分析结果或面经要点..."
                    className="flex-1 rounded-xl bg-[#F6F7F9] px-3 py-1.5 text-xs text-[#14151A] focus:bg-white focus:shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
                  />
                  <button
                    onClick={() =>
                      handlePaste('notes', extraTitle.trim() || '外部面试资料', extraText, () => {
                        setExtraTitle('');
                        setExtraText('');
                      })
                    }
                    disabled={busyCat === 'notes' || !extraText.trim()}
                    className="em-btn em-btn-primary px-3.5 py-1.5 text-xs"
                  >
                    导入
                  </button>
                </div>
              )}

              {extraDocs.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {extraDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center gap-1.5 rounded-full bg-[#F4F5F7] px-3 py-1 text-[11px] text-[#374151]"
                    >
                      <FileText className="h-3 w-3 text-[#667085]" />
                      <span className="max-w-[180px] truncate font-medium">{doc.title}</span>
                      {doc.has_file && (
                        <button
                          type="button"
                          onClick={() => openDoc(doc.id, doc.has_file)}
                          className="text-[#0F5E59] hover:underline"
                          title="直接用本机软件打开原文件"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteDoc(doc.id)}
                        className="text-[#98A2B3] hover:text-[#E11D48]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 4-in-1 Interview Prep Hub: Private Memo + Self-Intro + STAR Flashcards + Mock Interview */}
          <section className="em-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] px-4 py-2.5">
              <div className="em-tray inline-flex flex-wrap rounded-full p-[3px] text-xs">
                {[
                  { id: 'memo', label: '私密备忘录', icon: Lock },
                  { id: 'intro', label: '自我介绍定制', icon: UserCheck },
                  { id: 'star', label: '项目 STAR 闪卡', icon: Layers },
                  { id: 'mock', label: '模拟面试对练', icon: Mic },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setToolTab(t.id as typeof toolTab)}
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition ${
                        toolTab === t.id
                          ? 'bg-white text-[#14151A] shadow-2xs'
                          : 'text-[#667085] hover:text-[#14151A]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {toolTab === 'memo' && (
                <span className="text-[11px] text-[#8C93A3]">
                  {memoSaved ? '✓ 已保存（小窗点 📁 可随时独立弹出查看）' : '面试小窗可独立透明悬浮打开'}
                </span>
              )}
              {toolTab === 'intro' && (
                <button
                  onClick={handleGenIntro}
                  disabled={introBusy || session.documents.length === 0}
                  className="em-btn em-btn-ai px-3.5 py-1.5 text-xs"
                >
                  <Sparkles className={`h-3.5 w-3.5 ${introBusy ? 'animate-spin' : ''}`} />
                  <span>{introBusy ? '定制生成中...' : selfIntro ? '重新定制' : '一键定制自我介绍'}</span>
                </button>
              )}
              {toolTab === 'star' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openNewStarForm}
                    className="em-btn em-btn-soft px-3 py-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>手动添加闪卡</span>
                  </button>
                  <button
                    onClick={handleGenStar}
                    disabled={starBusy || session.documents.length === 0}
                    className="em-btn em-btn-ai px-3.5 py-1.5 text-xs"
                  >
                    <Sparkles className={`h-3.5 w-3.5 ${starBusy ? 'animate-spin' : ''}`} />
                    <span>{starBusy ? '提取中...' : starCards.length ? 'AI 补充提取' : '提取 STAR 闪卡'}</span>
                  </button>
                </div>
              )}
              {toolTab === 'mock' && (
                <button
                  onClick={handleNextMockQ}
                  disabled={mockBusy}
                  className="em-btn em-btn-ai px-3.5 py-1.5 text-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${mockBusy ? 'animate-spin' : ''}`} />
                  <span>{mockBusy ? '出题中...' : currentMockQ ? '换一道模拟题' : '开始 AI 模拟出题'}</span>
                </button>
              )}
            </div>

            <div className="p-4">
              {/* TAB 1: Private Personal Memo */}
              {toolTab === 'memo' && (
                <div className="space-y-2.5">
                  <p className="text-[11.5px] text-[#667085]">
                    记录需要随时对照查看的核心备忘（如<strong>项目细节、项目流程、个人故事细节、反问清单</strong>）。在透明小窗里点击底部 <strong>📁 备忘录</strong>（或按 <kbd className="rounded bg-[#EEF0F4] px-1 font-mono text-[10.5px]">Alt+Shift+M</kbd>）即可弹出独立透明小窗随意拖动查看，AI 实时问答也会同步参考。
                  </p>
                  <textarea
                    rows={6}
                    value={memoDraft}
                    onChange={(e) => setMemoDraft(e.target.value)}
                    onBlur={() => handleMemoBlurOrSave(memoDraft)}
                    placeholder={`例如：\n• 项目细节：核心关卡数值参数、迭代前后数据对比\n• 项目流程：需求拆解 → 原型验证 → 埋点复盘\n• 个人故事细节：最棘手的一次跨团队推进经历\n• 反问清单：团队目前最关注的核心业务目标是什么？`}
                    className="w-full resize-none rounded-2xl bg-[#F6F7F9] p-3.5 text-xs leading-[1.8] text-[#14151A] placeholder-[#98A2B3] shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)] focus:bg-white focus:shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      onClick={() => handleMemoBlurOrSave(memoDraft)}
                      className="em-btn em-btn-primary px-4 py-1.5 text-xs"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>保存备忘录</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: Editable Custom Self-Intro + AI 1-Min / 3-Min Generator */}
              {toolTab === 'intro' && (
                <div className="space-y-4">
                  {/* User's Own Editable Self-Intro (Synced to Live Interview AI) */}
                  <div className="space-y-2 rounded-2xl bg-[#FAFBFD] p-3.5 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#14151A]">
                        <span>我的自填自我介绍</span>
                        <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-medium text-[#059669]">
                          AI 实时问答同步读取
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {customIntroSaved && (
                          <span className="text-[11px] font-medium text-[#059669]">✓ 已同步给 AI</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSaveCustomIntro(customIntroDraft)}
                          className="em-btn em-btn-primary px-3 py-1 text-[11px]"
                        >
                          <Check className="h-3 w-3" />
                          <span>保存同步</span>
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={5}
                      value={customIntroDraft}
                      onChange={(e) => setCustomIntroDraft(e.target.value)}
                      onBlur={() => handleSaveCustomIntro(customIntroDraft)}
                      placeholder="在这里直接写下或修改你自己的自我介绍讲稿，离开输入框或点击保存后会自动同步给面试小窗的 AI，确保实时问答与你的自我介绍口径完全一致..."
                      className="w-full resize-none rounded-xl bg-white p-3 text-xs leading-[1.8] text-[#14151A] placeholder-[#98A2B3] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)] focus:shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
                    />
                  </div>

                  {/* AI Generated 1-Min / 3-Min Drafts */}
                  {selfIntro && (selfIntro.one_min || selfIntro.three_min) ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="em-tray inline-flex rounded-full p-[3px] text-xs">
                          <button
                            onClick={() => setIntroVersion('one_min')}
                            className={`rounded-full px-3 py-1 font-medium ${
                              introVersion === 'one_min' ? 'bg-white text-[#14151A] shadow-2xs' : 'text-[#667085]'
                            }`}
                          >
                            AI 1 分钟极简版
                          </button>
                          <button
                            onClick={() => setIntroVersion('three_min')}
                            className={`rounded-full px-3 py-1 font-medium ${
                              introVersion === 'three_min' ? 'bg-white text-[#14151A] shadow-2xs' : 'text-[#667085]'
                            }`}
                          >
                            AI 3 分钟亮点版
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const txt =
                                (introVersion === 'one_min' ? selfIntro.one_min : selfIntro.three_min) || '';
                              setCustomIntroDraft(txt);
                              void handleSaveCustomIntro(txt);
                            }}
                            className="em-btn em-btn-soft px-3 py-1 text-[11px]"
                          >
                            <span>填入上方自填框修改</span>
                          </button>
                          <button
                            onClick={async () => {
                              const txt =
                                (introVersion === 'one_min' ? selfIntro.one_min : selfIntro.three_min) || '';
                              await navigator.clipboard.writeText(txt);
                              setCopiedIntro(true);
                              setTimeout(() => setCopiedIntro(false), 1500);
                            }}
                            className="em-btn em-btn-soft px-3 py-1 text-[11px]"
                          >
                            {copiedIntro ? <Check className="h-3 w-3 text-[#059669]" /> : <Copy className="h-3 w-3" />}
                            <span>{copiedIntro ? '已复制' : '复制讲稿'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="whitespace-pre-wrap rounded-2xl bg-[#F8F9FB] p-4 text-[13px] leading-[1.85] text-[#1F2937] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.05)]">
                        {introVersion === 'one_min' ? selfIntro.one_min : selfIntro.three_min}
                      </div>

                      {selfIntro.delivery_tips && selfIntro.delivery_tips.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {selfIntro.delivery_tips.map((tip, i) => (
                            <span
                              key={i}
                              className="rounded-full bg-[#EEF2FF] px-3 py-1 text-[11px] font-medium text-[#4F46E5]"
                            >
                              💡 {tip}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-[#F8F9FB] py-5 text-center text-xs text-[#667085]">
                      也可以点右上角 <strong>「一键定制自我介绍」</strong> 让 AI 基于简历与 JD 生成 1 分钟 / 3 分钟版本供参考。
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: Project STAR Flashcards (Manual Write/Edit + AI Extract, Synced to Live AI) */}
              {toolTab === 'star' && (
                <div className="space-y-3">
                  {starFormOpen && (
                    <form
                      onSubmit={handleCommitStarForm}
                      className="space-y-2.5 rounded-2xl bg-[#FAFBFD] p-4 shadow-[inset_0_0_0_1.5px_rgba(15,23,42,0.12)]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#14151A]">
                          {editingStarIdx !== null ? '编辑项目 STAR 闪卡' : '手动填写项目 STAR 闪卡（自动同步给 AI 实时问答）'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setStarFormOpen(false)}
                          className="text-xs text-[#8C93A3] hover:text-[#14151A]"
                        >
                          取消
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          value={starDraft.project}
                          onChange={(e) => setStarDraft({ ...starDraft, project: e.target.value })}
                          placeholder="项目 / 经历名称（必填）"
                          className="rounded-xl bg-white px-3 py-1.5 text-xs text-[#14151A] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1)] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={starDraft.tag}
                          onChange={(e) => setStarDraft({ ...starDraft, tag: e.target.value })}
                          placeholder="标签（如：系统设计 / 活动策划 / 个人项目）"
                          className="rounded-xl bg-white px-3 py-1.5 text-xs text-[#14151A] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1)] focus:outline-none"
                        />
                        <textarea
                          rows={2}
                          value={starDraft.situation}
                          onChange={(e) => setStarDraft({ ...starDraft, situation: e.target.value })}
                          placeholder="S 背景与目标"
                          className="resize-none rounded-xl bg-white px-3 py-1.5 text-xs text-[#14151A] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1)] focus:outline-none"
                        />
                        <textarea
                          rows={2}
                          value={starDraft.task}
                          onChange={(e) => setStarDraft({ ...starDraft, task: e.target.value })}
                          placeholder="T 核心难点与挑战"
                          className="resize-none rounded-xl bg-white px-3 py-1.5 text-xs text-[#14151A] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1)] focus:outline-none"
                        />
                        <textarea
                          rows={2}
                          value={starDraft.action}
                          onChange={(e) => setStarDraft({ ...starDraft, action: e.target.value })}
                          placeholder="A 你采取的关键行动、流程与权衡"
                          className="resize-none rounded-xl bg-white px-3 py-1.5 text-xs text-[#14151A] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1)] focus:outline-none"
                        />
                        <textarea
                          rows={2}
                          value={starDraft.result}
                          onChange={(e) => setStarDraft({ ...starDraft, result: e.target.value })}
                          placeholder="R 量化结果与复盘收获"
                          className="resize-none rounded-xl bg-white px-3 py-1.5 text-xs text-[#14151A] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1)] focus:outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setStarFormOpen(false)}
                          className="em-btn em-btn-soft px-3.5 py-1.5 text-xs"
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          disabled={!starDraft.project.trim()}
                          className="em-btn em-btn-primary px-4 py-1.5 text-xs"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>保存闪卡并同步 AI</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {starCards.length === 0 && !starFormOpen ? (
                    <div className="py-8 text-center text-xs text-[#667085]">
                      点右上角 <strong>「+ 手动添加闪卡」</strong> 自己填写核心项目 STAR，或点 <strong>「提取 STAR 闪卡」</strong> 自动从简历提炼；保存后 AI 实时问答会自动引用。
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {starCards.map((card, idx) => (
                        <div
                          key={idx}
                          className="space-y-2 rounded-2xl bg-[#FAFBFD] p-4 text-xs shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate font-bold text-[#14151A]">{card.project}</span>
                              <span className="shrink-0 rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-semibold text-[#059669]">
                                {card.tag}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditStarForm(idx)}
                                className="rounded-full p-1 text-[#8C93A3] hover:bg-white hover:text-[#14151A]"
                                title="编辑闪卡"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteStarCard(idx)}
                                className="rounded-full p-1 text-[#8C93A3] hover:bg-[#FFF1F2] hover:text-[#E11D48]"
                                title="删除闪卡"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                          <div className="space-y-1.5 text-[12px] leading-relaxed text-[#374151]">
                            {card.situation && <p><strong className="text-[#4F46E5]">S 背景：</strong>{card.situation}</p>}
                            {card.task && <p><strong className="text-[#C27803]">T 难点：</strong>{card.task}</p>}
                            {card.action && <p><strong className="text-[#0F5E59]">A 行动：</strong>{card.action}</p>}
                            {card.result && <p><strong className="text-[#059669]">R 结果：</strong>{card.result}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: Mock Interview Practice & STAR Scoring */}
              {toolTab === 'mock' && (
                <div className="space-y-3.5">
                  {!currentMockQ ? (
                    <div className="py-6 text-center text-xs text-[#667085]">
                      点击右上角 <strong>「开始 AI 模拟出题」</strong>，AI 将扮演目标岗位面试官向你提问，作答后自动按 STAR 法则打分并给出高分改写示范。
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-2xl bg-[#F8F9FB] p-4 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#14151A] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                          {currentMockQ.category}
                        </span>
                        <span className="text-[11px] text-[#667085]">考察点：{currentMockQ.hint}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#14151A]">{currentMockQ.question}</p>

                      <form onSubmit={handleSubmitMockAnswer} className="space-y-2">
                        <textarea
                          rows={4}
                          value={mockAnswerDraft}
                          onChange={(e) => setMockAnswerDraft(e.target.value)}
                          placeholder="输入你的模拟作答思路或口述草稿，提交后 AI 将即时打分点评..."
                          className="w-full resize-none rounded-xl bg-white p-3 text-xs leading-relaxed text-[#14151A] shadow-2xs focus:shadow-[0_0_0_1.5px_#14151A] focus:outline-none"
                        />
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={mockEvalBusy || !mockAnswerDraft.trim()}
                            className="em-btn em-btn-primary px-4 py-1.5 text-xs"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>{mockEvalBusy ? 'AI 点评打分中...' : '提交并获取 STAR 点评'}</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {mockHistory.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8C93A3]">
                        对练点评记录 ({mockHistory.length})
                      </div>
                      {[...mockHistory].reverse().map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-white p-4 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)] space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#14151A]">{item.question}</span>
                            <span className="shrink-0 rounded-full bg-[#ECFDF3] px-2.5 py-0.5 font-mono text-xs font-bold text-[#059669]">
                              {item.score} 分
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div className="rounded-xl bg-[#F0FBF6] p-2.5 text-[11.5px] text-[#065F46]">
                              <strong>亮点：</strong>
                              {(item.highlights || []).join('；')}
                            </div>
                            <div className="rounded-xl bg-[#FFF9EB] p-2.5 text-[11.5px] text-[#92400E]">
                              <strong>可提升：</strong>
                              {(item.weaknesses || []).join('；')}
                            </div>
                          </div>
                          {item.better_version && (
                            <div className="rounded-xl bg-[#F6F7F9] p-2.5 text-[11.5px] leading-relaxed text-[#374151]">
                              <strong className="text-[#4F46E5]">高分改写示范：</strong>
                              {item.better_version}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Bottom Floating Obsidian Launch Dock */}
        <div className="flex shrink-0 justify-center pt-0.5">
          <div className="em-plugin-dock flex items-center gap-3 rounded-full px-3 py-1.5 text-white">
            <span className="pl-1.5 text-xs text-white/75">
              {jdDocs.length > 0 || resumeDocs.length > 0
                ? `已就绪（JD ${jdDocs.length} · 简历 ${resumeDocs.length}${extraDocs.length ? ` · 资料 ${extraDocs.length}` : ''}）`
                : '导入 JD / 简历后提词更精准，也可直接弹出'}
            </span>
            <button
              onClick={onLaunchHud}
              className="em-btn em-dock-cta px-4 py-1.5 text-xs font-semibold"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{hudActive ? '关闭面试透明小窗' : '弹出面试透明小窗'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
