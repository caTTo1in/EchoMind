import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Briefcase, FolderOpen, Settings, Sparkles, Plus } from 'lucide-react';
import type {
  AnswerItem,
  InterviewProfile,
  MobileSession,
  MobileSettings,
  MobileTab,
} from './types';
import {
  createNewSession,
  loadInterviewProfile,
  loadSessions,
  loadSettings,
  saveInterviewProfile,
  saveSessions,
  saveSettings,
  uid,
} from './lib/storage';
import { startMobileAsr, transcribeAudioBlobCloud, type AsrSessionHandle } from './lib/asr';
import {
  buildClassroomAnswerPrompts,
  buildFullReportPrompts,
  buildInterviewTeleprompterPrompts,
  buildMinutesPrompts,
  completeText,
  streamChatCompletion,
} from './lib/llm';
import { ClassroomTab } from './components/ClassroomTab';
import { InterviewTab } from './components/InterviewTab';
import { LibraryTab } from './components/LibraryTab';
import { SettingsTab } from './components/SettingsTab';

export default function App() {
  const [tab, setTab] = useState<MobileTab>('classroom');
  const [settings, setSettings] = useState<MobileSettings>(() => loadSettings());
  const [sessions, setSessions] = useState<MobileSession[]>(() => loadSessions());
  const [activeId, setActiveId] = useState<string>(() => loadSessions()[0]?.id || '');
  const [profile, setProfile] = useState<InterviewProfile>(() => loadInterviewProfile());
  const [interviewAnswers, setInterviewAnswers] = useState<AnswerItem[]>([]);

  const [isRecording, setIsRecording] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [generatingMinutes, setGeneratingMinutes] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [importingAudio, setImportingAudio] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const asrRef = useRef<AsrSessionHandle | null>(null);
  const toastTimer = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  useEffect(() => {
    saveInterviewProfile(profile);
  }, [profile]);

  const activeSession = sessions.find((s) => s.id === activeId) || sessions[0];

  const updateActiveSession = useCallback(
    (updater: (s: MobileSession) => MobileSession) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id
            ? { ...updater(s), updatedAt: new Date().toISOString() }
            : s,
        ),
      );
    },
    [activeSession.id],
  );

  const stopRecording = useCallback(() => {
    asrRef.current?.stop();
    asrRef.current = null;
    setIsRecording(false);
    setInterimText('');
    setAudioLevel(0);
  }, []);

  const askClassroomAi = useCallback(
    async (question: string) => {
      const cardId = uid();
      const newCard: AnswerItem = {
        id: cardId,
        question,
        answer: '',
        status: 'streaming',
        createdAt: new Date().toISOString(),
      };
      updateActiveSession((s) => ({ ...s, answers: [...s.answers, newCard] }));

      const recent = activeSession.transcripts
        .slice(-10)
        .map((t) => t.text)
        .join('\n');
      const msgs = buildClassroomAnswerPrompts(
        question,
        recent,
        activeSession.minutesMarkdown,
        settings,
      );
      try {
        await streamChatCompletion(settings, msgs, (delta) => {
          updateActiveSession((s) => ({
            ...s,
            answers: s.answers.map((a) =>
              a.id === cardId ? { ...a, answer: a.answer + delta } : a,
            ),
          }));
        });
        updateActiveSession((s) => ({
          ...s,
          answers: s.answers.map((a) => (a.id === cardId ? { ...a, status: 'done' } : a)),
        }));
      } catch (err) {
        updateActiveSession((s) => ({
          ...s,
          answers: s.answers.map((a) =>
            a.id === cardId
              ? { ...a, status: 'error', answer: (err as Error).message }
              : a,
          ),
        }));
        notify((err as Error).message);
      }
    },
    [activeSession.transcripts, activeSession.minutesMarkdown, settings, updateActiveSession, notify],
  );

  const askInterviewTeleprompter = useCallback(
    async (question: string) => {
      const cardId = uid();
      setInterviewAnswers((prev) => [
        ...prev,
        {
          id: cardId,
          question,
          answer: '',
          status: 'streaming',
          createdAt: new Date().toISOString(),
        },
      ]);
      const recent = activeSession.transcripts
        .slice(-6)
        .map((t) => t.text)
        .join('\n');
      const msgs = buildInterviewTeleprompterPrompts(question, profile, recent, settings);
      try {
        await streamChatCompletion(settings, msgs, (delta) => {
          setInterviewAnswers((prev) =>
            prev.map((a) => (a.id === cardId ? { ...a, answer: a.answer + delta } : a)),
          );
        });
        setInterviewAnswers((prev) =>
          prev.map((a) => (a.id === cardId ? { ...a, status: 'done' } : a)),
        );
      } catch (err) {
        setInterviewAnswers((prev) =>
          prev.map((a) =>
            a.id === cardId ? { ...a, status: 'error', answer: (err as Error).message } : a,
          ),
        );
        notify((err as Error).message);
      }
    },
    [activeSession.transcripts, profile, settings, notify],
  );

  const toggleRecording = useCallback(
    async (mode: 'classroom' | 'interview') => {
      if (isRecording) {
        stopRecording();
        return;
      }
      try {
        const handle = await startMobileAsr(settings, {
          onInterim: (txt) => setInterimText(txt),
          onLevel: (rms) => setAudioLevel(rms),
          onError: (msg) => notify(msg),
          onFinal: (text) => {
            updateActiveSession((s) => ({
              ...s,
              transcripts: [
                ...s.transcripts,
                {
                  id: uid(),
                  speaker: 'speaker',
                  text,
                  timestamp: new Date().toISOString(),
                },
              ],
            }));
            if (mode === 'interview' && settings.llmApiKey.trim()) {
              void askInterviewTeleprompter(text);
            }
          },
        });
        asrRef.current = handle;
        setIsRecording(true);
      } catch (err) {
        notify((err as Error).message);
      }
    },
    [isRecording, stopRecording, settings, notify, updateActiveSession, askInterviewTeleprompter],
  );

  const handleImportAudioFile = async (file: File) => {
    setImportingAudio(true);
    try {
      const text = await transcribeAudioBlobCloud(file, file.name, settings);
      if (!text) {
        notify('未识别到有效人声内容');
        return;
      }
      updateActiveSession((s) => ({
        ...s,
        transcripts: [
          ...s.transcripts,
          { id: uid(), speaker: 'speaker', text, timestamp: new Date().toISOString() },
        ],
      }));
      notify(`已转写录音：${file.name}`);
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setImportingAudio(false);
    }
  };

  const handleRefreshMinutes = async () => {
    const fullText = activeSession.transcripts.map((t) => t.text).join('\n');
    if (!fullText.trim()) return;
    setGeneratingMinutes(true);
    try {
      const md = await completeText(
        settings,
        buildMinutesPrompts(fullText, activeSession.minutesMarkdown, settings),
        { maxTokens: 900 },
      );
      updateActiveSession((s) => ({ ...s, minutesMarkdown: md }));
      notify('课程纪要已更新');
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setGeneratingMinutes(false);
    }
  };

  const handleGenerateReport = async () => {
    const fullText = activeSession.transcripts.map((t) => t.text).join('\n');
    if (!fullText.trim()) return;
    stopRecording();
    setGeneratingReport(true);
    try {
      const md = await completeText(
        settings,
        buildFullReportPrompts(activeSession.title, fullText, activeSession.notes, settings),
        { maxTokens: 1400 },
      );
      updateActiveSession((s) => ({ ...s, finalReport: md, minutesMarkdown: md }));
      notify('复盘总结已生成并保存到资料库');
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleNewSession = () => {
    stopRecording();
    const fresh = createNewSession(tab === 'interview' ? 'interview' : 'classroom');
    setSessions((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    if (tab !== 'classroom' && tab !== 'interview') setTab('classroom');
    notify(`已新建：${fresh.title}`);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (next.length === 0) {
        const fresh = createNewSession('classroom');
        setActiveId(fresh.id);
        return [fresh];
      }
      if (activeId === id) setActiveId(next[0].id);
      return next;
    });
    notify('已删除记录');
  };

  return (
    <div className="flex h-full flex-col bg-[#F6F7F9]">
      {/* Top Safe Header */}
      <header className="safe-top shrink-0 border-b border-black/[0.06] bg-white">
        <div className="flex h-12 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-[10px] bg-[#14151A] text-white">
              <Sparkles className="h-3.5 w-3.5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-[#14151A]">
                <span>EchoMind</span>
                <span className="rounded-full bg-[#E6F4F1] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#0F5E59]">
                  Mobile
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleNewSession}
              className="inline-flex items-center gap-1 rounded-full bg-[#F4F5F7] px-3 py-1.5 text-xs font-medium text-[#374151] active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>新建</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notice */}
      {toast && (
        <div className="pointer-events-none fixed top-14 right-4 left-4 z-50 flex justify-center">
          <div className="rounded-full bg-[#14151A]/92 px-4 py-2 text-xs font-medium text-white shadow-lg">
            {toast}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="min-h-0 flex-1 overflow-hidden">
        {tab === 'classroom' && (
          <ClassroomTab
            session={activeSession}
            settings={settings}
            isRecording={isRecording}
            interimText={interimText}
            audioLevel={audioLevel}
            generatingMinutes={generatingMinutes}
            generatingReport={generatingReport}
            importingAudio={importingAudio}
            onToggleRecord={() => void toggleRecording('classroom')}
            onImportAudioFile={handleImportAudioFile}
            onSendManualText={(text) => {
              updateActiveSession((s) => ({
                ...s,
                transcripts: [
                  ...s.transcripts,
                  { id: uid(), speaker: 'speaker', text, timestamp: new Date().toISOString() },
                ],
              }));
              if (settings.llmApiKey.trim()) void askClassroomAi(text);
            }}
            onAskQuestion={(q) => void askClassroomAi(q)}
            onEditTranscript={(segId, nextText) => {
              updateActiveSession((s) => ({
                ...s,
                transcripts: s.transcripts.map((t) =>
                  t.id === segId ? { ...t, text: nextText } : t,
                ),
              }));
              notify('已保存修正');
            }}
            onUpdateNotes={(notes) => updateActiveSession((s) => ({ ...s, notes }))}
            onRefreshMinutes={() => void handleRefreshMinutes()}
            onGenerateReport={() => void handleGenerateReport()}
          />
        )}

        {tab === 'interview' && (
          <InterviewTab
            profile={profile}
            settings={settings}
            answers={interviewAnswers}
            isRecording={isRecording}
            interimText={interimText}
            onUpdateProfile={setProfile}
            onToggleRecord={() => void toggleRecording('interview')}
            onAskTeleprompter={(q) => void askInterviewTeleprompter(q)}
            onNotify={notify}
          />
        )}

        {tab === 'library' && (
          <LibraryTab
            sessions={sessions}
            activeSessionId={activeSession.id}
            onOpenSession={(id) => {
              setActiveId(id);
              setTab('classroom');
            }}
            onDeleteSession={handleDeleteSession}
          />
        )}

        {tab === 'settings' && (
          <SettingsTab settings={settings} onSaveSettings={setSettings} />
        )}
      </main>

      {/* Bottom 4-Tab Mobile Bar */}
      <nav className="safe-bottom shrink-0 border-t border-black/[0.06] bg-white">
        <div className="grid h-14 grid-cols-4 items-center">
          {[
            { id: 'classroom', label: '听写', icon: Mic },
            { id: 'interview', label: '面试', icon: Briefcase },
            { id: 'library', label: '资料库', icon: FolderOpen },
            { id: 'settings', label: '设置', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as MobileTab)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1 transition ${
                  active ? 'text-[#0F5E59]' : 'text-[#8C93A3]'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.8} />
                <span className={`text-[10.5px] ${active ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
