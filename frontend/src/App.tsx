import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TopNavBar } from './components/TopNavBar';
import { ClassroomView } from './components/ClassroomView';
import { CourseMiniView } from './components/CourseMiniView';
import { InterviewPrepView } from './components/InterviewPrepView';
import { InterviewHudView } from './components/InterviewHudView';
import { FloatingMemoWindow } from './components/FloatingMemoWindow';
import { MaterialsLibraryView } from './components/MaterialsLibraryView';
import { HistoryView } from './components/HistoryView';
import { ContextModal } from './components/ContextModal';
import { SettingsModal } from './components/SettingsModal';
import { ReportModal } from './components/ReportModal';
import { api } from './lib/api';
import { BrowserAudioStreamer } from './lib/audioStreamer';
import type {
  AnswerCard,
  AppSettings,
  ChatMessage,
  ContextDocument,
  CritiqueCard,
  DocCategory,
  InterimTranscript,
  NavSection,
  SessionMode,
  SessionState,
  SessionSummaryItem,
  StatusBundle,
  SummaryState,
  SystemNotice,
  TranscriptSegment,
} from './types';

function copyStylesToWindow(targetWin: Window) {
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      const rules = Array.from(sheet.cssRules)
        .map((r) => r.cssText)
        .join('\n');
      const style = targetWin.document.createElement('style');
      style.textContent = rules;
      targetWin.document.head.appendChild(style);
    } catch {
      if (sheet.href) {
        const link = targetWin.document.createElement('link');
        link.rel = 'stylesheet';
        link.href = sheet.href;
        targetWin.document.head.appendChild(link);
      }
    }
  });
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('view') === 'memo') {
    return <FloatingMemoWindow sessionId={params.get('sessionId') || ''} />;
  }
  return <MainApp />;
}

function MainApp() {
  const [session, setSession] = useState<SessionState | null>(null);
  const [sessionsList, setSessionsList] = useState<SessionSummaryItem[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [statusBundle, setStatusBundle] = useState<StatusBundle | null>(null);
  const [interim, setInterim] = useState<InterimTranscript | null>(null);
  const [recordingSource, setRecordingSource] = useState<'none' | 'mic' | 'tab' | 'system_dual'>('none');
  const [audioLevel, setAudioLevel] = useState(0);
  const [audioVersion, setAudioVersion] = useState(0);
  const [notices, setNotices] = useState<SystemNotice[]>([]);

  const [activeNav, setActiveNav] = useState<NavSection>('classroom');
  const [isMaximized, setIsMaximized] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);

  const [floatingKind, setFloatingKind] = useState<'none' | 'course_mini' | 'interview_hud'>('none');
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const pipWindowRef = useRef<Window | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const streamerRef = useRef<BrowserAudioStreamer | null>(null);

  const pushNotice = useCallback((level: SystemNotice['level'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setNotices((prev) => [...prev.slice(-2), { id, level, message }]);
    setTimeout(() => {
      setNotices((prev) => prev.filter((n) => n.id !== id));
    }, 5000);
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const data = await api.getSettings();
      setStatusBundle(data);
    } catch (err) {
      pushNotice('error', `无法连接后端服务: ${(err as Error).message}`);
    }
  }, [pushNotice]);

  const refreshSessionsAndFolders = useCallback(async () => {
    try {
      const [list, folderList] = await Promise.all([api.listSessions(), api.listFolders()]);
      setSessionsList(list);
      setFolders(folderList);
      return list;
    } catch {
      return [];
    }
  }, []);

  const closeFloatingWindow = useCallback(() => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
    }
    pipWindowRef.current = null;
    setPipContainer(null);
    setFloatingKind('none');
  }, []);

  const stopCapture = useCallback(async () => {
    streamerRef.current?.stop();
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'flush_audio' }));
    }
    if (recordingSource === 'system_dual' && session) {
      await api.stopSystemAudio(session.id).catch(() => {});
    }
    setRecordingSource('none');
    setAudioLevel(0);
    setInterim(null);
  }, [recordingSource, session]);

  const createFreshSession = useCallback(
    async (mode: SessionMode) => {
      await stopCapture();
      closeFloatingWindow();
      try {
        const created = await api.createSession(mode);
        setSession(created);
        setActiveNav(mode === 'interview' ? 'interview' : 'classroom');
        await refreshSessionsAndFolders();
      } catch (err) {
        pushNotice('error', `创建会话失败: ${(err as Error).message}`);
      }
    },
    [stopCapture, closeFloatingWindow, refreshSessionsAndFolders, pushNotice],
  );

  const openSessionById = useCallback(
    async (sessionId: string) => {
      if (session?.id === sessionId) {
        setActiveNav(session.mode === 'interview' ? 'interview' : 'classroom');
        return;
      }
      await stopCapture();
      closeFloatingWindow();
      try {
        const full = await api.getSession(sessionId);
        setSession(full);
        setActiveNav(full.mode === 'interview' ? 'interview' : 'classroom');
      } catch (err) {
        pushNotice('error', `加载会话失败: ${(err as Error).message}`);
      }
    },
    [session?.id, session?.mode, stopCapture, closeFloatingWindow, pushNotice],
  );

  const handleSelectNav = useCallback(
    async (nav: NavSection) => {
      if (nav === 'materials' || nav === 'history') {
        setActiveNav(nav);
        await refreshSessionsAndFolders();
        return;
      }

      if (nav === 'interview') {
        if (session?.mode !== 'interview') {
          const existingIv = sessionsList.find((s) => s.mode === 'interview');
          if (existingIv) {
            await openSessionById(existingIv.id);
          } else {
            await createFreshSession('interview');
          }
        }
        setActiveNav('interview');
        return;
      }

      if (session?.mode !== 'classroom') {
        const existingCls = sessionsList.find((s) => s.mode === 'classroom');
        if (existingCls) {
          await openSessionById(existingCls.id);
        } else {
          await createFreshSession('classroom');
        }
      }
      setActiveNav('classroom');
    },
    [session?.mode, sessionsList, openSessionById, createFreshSession, refreshSessionsAndFolders],
  );

  const handleUpdateSessionMeta = useCallback(
    async (
      sessionId: string,
      patch: { title?: string; folder?: string; archived?: boolean; answer_language?: 'zh' | 'en' },
      noticeText?: string,
    ) => {
      try {
        const updated = await api.updateSession(sessionId, patch);
        if (session?.id === sessionId) {
          setSession(updated);
        }
        await refreshSessionsAndFolders();
        if (noticeText) pushNotice('info', noticeText);
      } catch (err) {
        pushNotice('error', `操作失败: ${(err as Error).message}`);
      }
    },
    [session?.id, refreshSessionsAndFolders, pushNotice],
  );

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      const deletingCurrent = session?.id === sessionId;
      if (deletingCurrent) {
        await stopCapture();
        closeFloatingWindow();
      }
      try {
        await api.deleteSession(sessionId);
        const list = await refreshSessionsAndFolders();
        pushNotice('info', '已删除草稿及其录音');
        if (deletingCurrent) {
          if (list.length > 0) {
            const next = await api.getSession(list[0].id);
            setSession(next);
          } else {
            const fresh = await api.createSession('classroom');
            setSession(fresh);
            await refreshSessionsAndFolders();
          }
        }
      } catch (err) {
        pushNotice('error', `删除失败: ${(err as Error).message}`);
      }
    },
    [session?.id, stopCapture, closeFloatingWindow, refreshSessionsAndFolders, pushNotice],
  );

  // Boot
  useEffect(() => {
    let mounted = true;
    (async () => {
      await refreshSettings();
      try {
        const list = await refreshSessionsAndFolders();
        if (!mounted) return;
        const preferred = list.find((s) => s.mode === 'classroom') || list[0];
        if (preferred) {
          const full = await api.getSession(preferred.id);
          if (mounted) {
            setSession(full);
            setActiveNav(full.mode === 'interview' ? 'interview' : 'classroom');
          }
        } else {
          const created = await api.createSession('classroom');
          if (mounted) {
            setSession(created);
            setActiveNav('classroom');
            await refreshSessionsAndFolders();
          }
        }
      } catch (err) {
        if (mounted) {
          pushNotice('error', `初始化会话失败: ${(err as Error).message}`);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshSettings, refreshSessionsAndFolders, pushNotice]);

  // Listen for Electron maximize/unmaximize state
  useEffect(() => {
    return window.electronAPI?.onMaximizedChanged?.((maxed) => {
      setIsMaximized(maxed);
    });
  }, []);

  // Sync html/body overlay class and Electron 3-mode window sizing
  useEffect(() => {
    const isOverlay =
      (floatingKind === 'interview_hud' || floatingKind === 'course_mini') &&
      Boolean(window.electronAPI?.isDesktop);
    document.documentElement.classList.toggle('mode-overlay', isOverlay);
    document.body.classList.remove('mode-classroom', 'mode-overlay');
    if (floatingKind === 'interview_hud' && window.electronAPI?.isDesktop) {
      document.body.classList.add('mode-overlay');
      window.electronAPI.setWindowMode('interview');
    } else if (floatingKind === 'course_mini' && window.electronAPI?.isDesktop) {
      document.body.classList.add('mode-overlay');
      window.electronAPI.setWindowMode('classroom_mini');
    } else {
      document.body.classList.add('mode-classroom');
      window.electronAPI?.setWindowMode('classroom');
    }
  }, [floatingKind]);

  const toggleFloatingOverlay = useCallback(
    async (kind: 'course_mini' | 'interview_hud') => {
      if (floatingKind === kind) {
        closeFloatingWindow();
        return;
      }

      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.close();
        pipWindowRef.current = null;
        setPipContainer(null);
      }

      if (window.electronAPI?.isDesktop) {
        setFloatingKind(kind);
        return;
      }

      if (window.documentPictureInPicture) {
        try {
          const pipWin = await window.documentPictureInPicture.requestWindow({
            width: kind === 'interview_hud' ? 430 : 390,
            height: kind === 'interview_hud' ? 620 : 540,
          });
          pipWin.document.title =
            kind === 'interview_hud' ? 'EchoMind · 面试透明小窗' : 'EchoMind · 网课小窗';
          copyStylesToWindow(pipWin);
          const mount = pipWin.document.createElement('div');
          mount.style.height = '100%';
          pipWin.document.body.style.margin = '0';
          pipWin.document.body.appendChild(mount);

          pipWindowRef.current = pipWin;
          setPipContainer(mount);
          setFloatingKind(kind);

          pipWin.addEventListener('pagehide', () => {
            pipWindowRef.current = null;
            setPipContainer(null);
            setFloatingKind('none');
          });
          return;
        } catch {
          // Fallback to in-window overlay
        }
      }

      setFloatingKind(kind);
    },
    [floatingKind, closeFloatingWindow],
  );

  // WebSocket lifecycle with exponential-backoff auto-reconnect & heartbeat ping
  useEffect(() => {
    if (!session?.id) return;
    const sessionId = session.id;
    let disposed = false;
    let attempt = 0;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let hadDisconnect = false;

    const clearTimers = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (heartbeatTimer !== null) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(api.wsUrl(sessionId));
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        attempt = 0;
        if (hadDisconnect) {
          hadDisconnect = false;
          pushNotice('info', '实时引擎连接已自动恢复');
        }
        heartbeatTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const { type, payload } = msg;

          if (type === 'state_snapshot') {
            setSession(payload as SessionState);
          } else if (type === 'transcript_interim') {
            const item = payload as InterimTranscript;
            setInterim(item.text ? item : null);
          } else if (type === 'transcript_added') {
            const seg = payload as TranscriptSegment;
            setInterim(null);
            setSession((prev) => {
              if (!prev || prev.transcripts.some((t) => t.id === seg.id)) return prev;
              return { ...prev, transcripts: [...prev.transcripts, seg] };
            });
          } else if (type === 'transcript_updated') {
            const { segment: updatedSeg, removed_ids } = payload as {
              segment: TranscriptSegment;
              removed_ids?: string[];
            };
            const rmSet = new Set(removed_ids || []);
            setSession((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                transcripts: prev.transcripts
                  .filter((t) => !rmSet.has(t.id))
                  .map((t) => (t.id === updatedSeg.id ? updatedSeg : t)),
                answers: prev.answers.map((a) =>
                  a.related_segment_id && rmSet.has(a.related_segment_id)
                    ? { ...a, related_segment_id: updatedSeg.id }
                    : a,
                ),
                critiques: prev.critiques.map((c) =>
                  c.related_segment_id && rmSet.has(c.related_segment_id)
                    ? { ...c, related_segment_id: updatedSeg.id }
                    : c,
                ),
              };
            });
          } else if (type === 'answer_created') {
            const card = payload as AnswerCard;
            setSession((prev) => {
              if (!prev || prev.answers.some((a) => a.id === card.id)) return prev;
              return { ...prev, answers: [...prev.answers, card] };
            });
          } else if (type === 'answer_delta') {
            const { id, delta } = payload as { id: string; delta: string };
            setSession((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                answers: prev.answers.map((a) =>
                  a.id === id ? { ...a, answer: a.answer + delta } : a,
                ),
              };
            });
          } else if (type === 'answer_done') {
            const doneCard = payload as AnswerCard;
            setSession((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                answers: prev.answers.map((a) => (a.id === doneCard.id ? doneCard : a)),
              };
            });
          } else if (type === 'critique_created') {
            const c = payload as CritiqueCard;
            setSession((prev) => {
              if (!prev || prev.critiques.some((x) => x.id === c.id)) return prev;
              return { ...prev, critiques: [...prev.critiques, c] };
            });
          } else if (type === 'summary_updated') {
            const sum = payload as SummaryState;
            setSession((prev) => (prev ? { ...prev, summary: sum } : prev));
          } else if (type === 'document_added') {
            const doc = payload as ContextDocument;
            setSession((prev) => {
              if (!prev || prev.documents.some((d) => d.id === doc.id)) return prev;
              return { ...prev, documents: [...prev.documents, doc] };
            });
            refreshSessionsAndFolders();
          } else if (type === 'document_deleted') {
            const { id } = payload as { id: string };
            setSession((prev) =>
              prev ? { ...prev, documents: prev.documents.filter((d) => d.id !== id) } : prev,
            );
            refreshSessionsAndFolders();
          } else if (type === 'session_updated') {
            const { title, folder, archived, answer_language } = payload as {
              title?: string;
              folder?: string;
              archived?: boolean;
              answer_language?: 'zh' | 'en';
            };
            setSession((prev) =>
              prev
                ? {
                    ...prev,
                    title: title ?? prev.title,
                    folder: folder ?? prev.folder,
                    archived: archived ?? prev.archived,
                    answer_language: answer_language ?? prev.answer_language,
                  }
                : prev,
            );
          } else if (type === 'memo_updated') {
            const { memo } = payload as { memo: string };
            setSession((prev) => (prev ? { ...prev, private_memo: memo } : prev));
          } else if (type === 'audio_saved') {
            const { has_audio, audio_duration_sec } = payload as {
              has_audio: boolean;
              audio_duration_sec: number;
            };
            setSession((prev) =>
              prev ? { ...prev, has_audio, audio_duration_sec } : prev,
            );
            setAudioVersion((v) => v + 1);
            refreshSessionsAndFolders();
          } else if (type === 'chat_message_added') {
            const chatMsg = payload as ChatMessage;
            setSession((prev) => {
              if (!prev) return prev;
              const list = prev.chat_messages || [];
              if (list.some((m) => m.id === chatMsg.id)) return prev;
              return { ...prev, chat_messages: [...list, chatMsg] };
            });
          } else if (type === 'chat_delta') {
            const { id, delta } = payload as { id: string; delta: string };
            setSession((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                chat_messages: (prev.chat_messages || []).map((m) =>
                  m.id === id ? { ...m, content: m.content + delta } : m,
                ),
              };
            });
          } else if (type === 'chat_done') {
            const doneMsg = payload as ChatMessage;
            setSession((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                chat_messages: (prev.chat_messages || []).map((m) =>
                  m.id === doneMsg.id ? doneMsg : m,
                ),
              };
            });
          } else if (type === 'report_ready') {
            const { report } = payload as { report: string };
            setSession((prev) =>
              prev ? { ...prev, final_report: report, is_active: false, archived: true } : prev,
            );
            refreshSessionsAndFolders();
          } else if (type === 'audio_level') {
            setAudioLevel((payload as { rms: number }).rms || 0);
          } else if (type === 'system_notice') {
            pushNotice(payload.level || 'info', payload.message);
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (heartbeatTimer !== null) {
          window.clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (wsRef.current === ws) wsRef.current = null;
        if (disposed) return;
        hadDisconnect = true;
        const delayMs = Math.min(12000, 1000 * Math.pow(2, attempt));
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      clearTimers();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [session?.id, pushNotice, refreshSessionsAndFolders]);

  const handleStartCapture = async (source: 'mic' | 'tab' | 'system_dual') => {
    if (!session) return;
    if (statusBundle && !statusBundle.asr_status.ready && statusBundle.asr_status.provider !== 'mock') {
      pushNotice('warning', `ASR 未就绪：${statusBundle.asr_status.hint}`);
    }

    if (source === 'system_dual') {
      try {
        const includeMic =
          session.mode === 'interview'
            ? statusBundle?.settings.interview_capture_mic !== false
            : true;
        await api.startSystemAudio(session.id, true, includeMic);
        setRecordingSource('system_dual');
      } catch (err) {
        pushNotice('error', (err as Error).message);
      }
      return;
    }

    try {
      if (!streamerRef.current) {
        streamerRef.current = new BrowserAudioStreamer();
      }
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'set_audio_speaker', speaker: 'speaker' }));
      }
      await streamerRef.current.start(
        source,
        (pcmChunk) => {
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(pcmChunk);
          }
        },
        (rms) => setAudioLevel(rms),
        () => {
          setRecordingSource('none');
          setAudioLevel(0);
        },
      );
      setRecordingSource(source);
      pushNotice(
        'info',
        source === 'tab'
          ? '已开启网课/会议内录，并自动储存录音...'
          : '已开启麦克风收音，并自动储存录音...',
      );
    } catch (err) {
      pushNotice('error', `无法开启收音: ${(err as Error).message}`);
    }
  };

  const handleSendManual = async (text: string, speaker: 'speaker' | 'self') => {
    if (!session) return;
    try {
      await api.sendUtterance(session.id, text, speaker);
    } catch (err) {
      pushNotice('error', (err as Error).message);
    }
  };

  const handleForceAnswer = async (text: string, relatedSegmentId?: string | null) => {
    if (!session) return;
    try {
      await api.forceAsk(session.id, text, relatedSegmentId);
    } catch (err) {
      pushNotice('error', (err as Error).message);
    }
  };

  const handleSaveNotes = async (notes: string) => {
    if (!session) return;
    try {
      await api.updateNotes(session.id, notes);
      setSession((prev) => (prev ? { ...prev, user_notes: notes } : prev));
    } catch (err) {
      pushNotice('error', `笔记保存失败: ${(err as Error).message}`);
    }
  };

  const handleSendChat = async (message: string) => {
    if (!session) return;
    try {
      await api.sendChat(session.id, message);
    } catch (err) {
      pushNotice('error', `AI Chat 回复失败: ${(err as Error).message}`);
    }
  };

  const handleSaveMemo = async (memo: string) => {
    if (!session) return;
    try {
      await api.updateMemo(session.id, memo);
      setSession((prev) => (prev ? { ...prev, private_memo: memo } : prev));
    } catch (err) {
      pushNotice('error', `备忘录保存失败: ${(err as Error).message}`);
    }
  };

  const handleGenerateSelfIntro = async () => {
    if (!session) return null;
    try {
      const res = await api.generateSelfIntro(session.id);
      setSession((prev) => (prev ? { ...prev, self_intro: res.self_intro } : prev));
      pushNotice('info', '已生成 1 分钟 / 3 分钟定制自我介绍');
      return res.self_intro;
    } catch (err) {
      pushNotice('error', (err as Error).message);
      return null;
    }
  };

  const handleSaveSelfIntro = async (patch: Partial<{ one_min: string; three_min: string; custom_intro: string; delivery_tips: string[] }>) => {
    if (!session) return null;
    try {
      const res = await api.saveSelfIntro(session.id, patch);
      setSession((prev) => (prev ? { ...prev, self_intro: res.self_intro } : prev));
      return res.self_intro;
    } catch (err) {
      pushNotice('error', `自我介绍保存失败: ${(err as Error).message}`);
      return null;
    }
  };

  const handleGenerateStarCards = async () => {
    if (!session) return null;
    try {
      const res = await api.generateStarCards(session.id);
      setSession((prev) => (prev ? { ...prev, star_cards: res.star_cards } : prev));
      pushNotice('info', `已提取 ${res.star_cards.length} 张项目 STAR 闪卡`);
      return res.star_cards;
    } catch (err) {
      pushNotice('error', (err as Error).message);
      return null;
    }
  };

  const handleSaveStarCards = async (cards: import('./types').StarCardItem[]) => {
    if (!session) return null;
    try {
      const res = await api.saveStarCards(session.id, cards);
      setSession((prev) => (prev ? { ...prev, star_cards: res.star_cards } : prev));
      return res.star_cards;
    } catch (err) {
      pushNotice('error', `闪卡保存失败: ${(err as Error).message}`);
      return null;
    }
  };

  const handleGenerateMockQuestion = async () => {
    if (!session) return null;
    try {
      return await api.generateMockQuestion(session.id);
    } catch (err) {
      pushNotice('error', (err as Error).message);
      return null;
    }
  };

  const handleEvaluateMockAnswer = async (question: string, answer: string) => {
    if (!session) return null;
    try {
      const res = await api.evaluateMockAnswer(session.id, question, answer);
      setSession((prev) =>
        prev ? { ...prev, mock_history: [...(prev.mock_history || []), res.entry] } : prev,
      );
      pushNotice('info', `模拟作答点评完成（${res.entry.score} 分）`);
      return res.entry;
    } catch (err) {
      pushNotice('error', (err as Error).message);
      return null;
    }
  };

  const handleEditTranscript = async (
    segmentId: string,
    text: string,
    mergeRemoveIds: string[],
  ) => {
    if (!session) return;
    try {
      const res = await api.updateTranscriptSegment(session.id, segmentId, text, mergeRemoveIds);
      const rmSet = new Set(res.removed_ids || []);
      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          transcripts: prev.transcripts
            .filter((t) => !rmSet.has(t.id))
            .map((t) => (t.id === res.segment.id ? res.segment : t)),
        };
      });
      pushNotice('info', '已保存听写修正');
    } catch (err) {
      pushNotice('error', `修正失败: ${(err as Error).message}`);
    }
  };

  const handleFinishReport = async () => {
    if (!session) return;
    await stopCapture();
    setGeneratingReport(true);
    try {
      const res = await api.generateReport(session.id);
      setSession((prev) =>
        prev ? { ...prev, final_report: res.report, is_active: false, archived: true } : prev,
      );
      await refreshSessionsAndFolders();
      pushNotice('info', '总结已生成并自动归档至「资料库」');
      setReportOpen(true);
    } catch (err) {
      pushNotice('error', `生成总结失败: ${(err as Error).message}`);
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    try {
      const updated = await api.updateSettings(patch);
      setStatusBundle(updated);
      pushNotice('info', '配置已保存至本地');
    } catch (err) {
      pushNotice('error', `保存失败: ${(err as Error).message}`);
    }
  };

  // Keep latest state in a ref for global Electron hotkeys (no stale closures)
  const hotkeyCtxRef = useRef({
    session,
    interim,
    recordingSource,
    statusBundle,
    stopCapture,
    handleStartCapture,
    handleForceAnswer,
    handleUpdateSessionMeta,
    pushNotice,
  });
  hotkeyCtxRef.current = {
    session,
    interim,
    recordingSource,
    statusBundle,
    stopCapture,
    handleStartCapture,
    handleForceAnswer,
    handleUpdateSessionMeta,
    pushNotice,
  };

  useEffect(() => {
    return window.electronAPI?.onHotkey?.((action) => {
      const ctx = hotkeyCtxRef.current;
      if (action === 'answer_latest') {
        if (!ctx.session) return;
        const speakerSegs = ctx.session.transcripts.filter((t) => t.speaker === 'speaker');
        const lastSeg =
          speakerSegs[speakerSegs.length - 1] ||
          (ctx.session.mode === 'interview'
            ? undefined
            : ctx.session.transcripts[ctx.session.transcripts.length - 1]);
        const speakerInterimText =
          ctx.interim?.speaker === 'speaker' ? ctx.interim.text.trim() : '';
        const query = speakerInterimText || lastSeg?.text?.trim();
        if (query) {
          void ctx.handleForceAnswer(query, speakerInterimText ? null : lastSeg?.id);
        } else {
          ctx.pushNotice('info', '暂无可回答的语音内容');
        }
        return;
      }
      if (action === 'toggle_record') {
        if (ctx.recordingSource !== 'none') {
          void ctx.stopCapture();
        } else {
          const source = ctx.statusBundle?.system_audio.available ? 'system_dual' : 'tab';
          void ctx.handleStartCapture(source);
        }
        return;
      }
      if (action === 'toggle_memo') {
        if (ctx.session) {
          window.electronAPI?.toggleMemoWindow(ctx.session.id);
        }
        return;
      }
      if (action === 'toggle_lang') {
        if (ctx.session) {
          const nextLang = ctx.session.answer_language === 'en' ? 'zh' : 'en';
          void ctx.handleUpdateSessionMeta(
            ctx.session.id,
            { answer_language: nextLang },
            nextLang === 'en' ? '已切换为英文面试提词 (EN)' : '已切换为中文面试提词',
          );
        }
        return;
      }
      window.dispatchEvent(new CustomEvent('echomind:hotkey', { detail: action }));
    });
  }, []);

  const handleImportAudio = async (file: File) => {
    if (!session) return;
    try {
      const res = await api.importAudioFile(session.id, file);
      pushNotice(
        'info',
        `已离线转写「${res.filename}」（${res.duration_sec}s，识别 ${res.segments_added} 段）`,
      );
      await refreshSessionsAndFolders();
    } catch (err) {
      pushNotice('error', `导入录音失败: ${(err as Error).message}`);
    }
  };

  if (!session) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F6F7F9] text-sm text-[#667085]">
        正在连接 EchoMind 引擎...
      </div>
    );
  }

  // Clean architectural split: Archived (summarized/archived) -> 资料库; Unarchived -> 草稿箱
  const archivedSessions = sessionsList.filter((s) => s.archived || s.has_report);
  const draftSessions = sessionsList.filter((s) => !s.archived && !s.has_report);

  const renderInWindowFloating = floatingKind !== 'none' && !pipContainer;

  const isDesktop = Boolean(window.electronAPI?.isDesktop);

  return (
    <>
      {renderInWindowFloating ? (
        floatingKind === 'interview_hud' ? (
          <InterviewHudView
            session={session}
            statusBundle={statusBundle}
            interim={interim}
            recordingSource={recordingSource}
            audioLevel={audioLevel}
            generatingReport={generatingReport}
            onStartCapture={handleStartCapture}
            onStopCapture={stopCapture}
            onSendManual={handleSendManual}
            onForceAnswer={handleForceAnswer}
            onChangeAnswerLanguage={(lang) =>
              handleUpdateSessionMeta(
                session.id,
                { answer_language: lang },
                lang === 'en' ? '已切换为英文面试提词 (EN)' : '已切换为中文面试提词',
              )
            }
            onSaveMemo={handleSaveMemo}
            onBackToPrep={closeFloatingWindow}
            onFinishReport={handleFinishReport}
            onViewReport={() => setReportOpen(true)}
          />
        ) : (
          <CourseMiniView
            session={session}
            interim={interim}
            recordingSource={recordingSource}
            onStartCapture={handleStartCapture}
            onStopCapture={stopCapture}
            onSendManual={handleSendManual}
            onRestoreFull={closeFloatingWindow}
          />
        )
      ) : (
        <div
          className={`flex h-screen w-full flex-col overflow-hidden bg-[#F6F7F9] text-[#14151A] ${
            isDesktop && !isMaximized
              ? 'rounded-[18px] border border-black/[0.12] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)]'
              : ''
          }`}
        >
          <TopNavBar
            activeNav={activeNav}
            archivedCount={archivedSessions.length}
            draftsCount={draftSessions.length}
            statusBundle={statusBundle}
            isRecording={recordingSource !== 'none'}
            isMaximized={isMaximized}
            searchQuery={searchQuery}
            onSearchChange={(q) => setSearchQuery(q)}
            onSelectSearchHit={async (hit) => {
              setSearchQuery('');
              await openSessionById(hit.session_id);
              pushNotice('info', `已跳转到「${hit.title}」（命中：${hit.match_field}）`);
            }}
            onSelectNav={handleSelectNav}
            onNewSession={() =>
              createFreshSession(activeNav === 'interview' ? 'interview' : 'classroom')
            }
            onOpenSettings={() => setSettingsOpen(true)}
          />

          <div className="flex min-h-0 flex-1 overflow-hidden">

          {activeNav === 'classroom' && (
            <ClassroomView
              session={session}
              statusBundle={statusBundle}
              interim={interim}
              recordingSource={recordingSource}
              audioLevel={audioLevel}
              audioVersion={audioVersion}
              generatingReport={generatingReport}
              pipActive={floatingKind === 'course_mini'}
              onStartCapture={handleStartCapture}
              onStopCapture={stopCapture}
              onSendManual={handleSendManual}
              onForceAnswer={handleForceAnswer}
              onSaveNotes={handleSaveNotes}
              onSendChat={handleSendChat}
              onRenameSession={(title) =>
                handleUpdateSessionMeta(session.id, { title }, `标题已更新为「${title}」`)
              }
              onToggleMiniWindow={() => toggleFloatingOverlay('course_mini')}
              onOpenContext={() => setContextOpen(true)}
              onImportAudio={handleImportAudio}
              onEditTranscript={handleEditTranscript}
              onFinishReport={handleFinishReport}
              onViewReport={() => setReportOpen(true)}
            />
          )}

          {activeNav === 'interview' && (
            <InterviewPrepView
              session={session}
              hudActive={floatingKind === 'interview_hud'}
              generatingReport={generatingReport}
              onAddTextDoc={async (title, category, content) => {
                await api.addTextDocument(session.id, title, category, content);
                pushNotice('info', `已保存：${title}`);
              }}
              onUploadDoc={async (category, file) => {
                await api.uploadDocument(session.id, category, file);
                pushNotice('info', `已解析并保存：${file.name}`);
              }}
              onDeleteDoc={async (docId) => {
                await api.deleteDocument(session.id, docId);
              }}
              onRenameSession={(title) =>
                handleUpdateSessionMeta(session.id, { title }, `面试标题已更新为「${title}」`)
              }
              onChangeAnswerLanguage={(lang) =>
                handleUpdateSessionMeta(
                  session.id,
                  { answer_language: lang },
                  lang === 'en' ? '已切换为英文面试提词 (EN)' : '已切换为中文面试提词',
                )
              }
              onSaveMemo={handleSaveMemo}
              onGenerateSelfIntro={handleGenerateSelfIntro}
              onSaveSelfIntro={handleSaveSelfIntro}
              onGenerateStarCards={handleGenerateStarCards}
              onSaveStarCards={handleSaveStarCards}
              onGenerateMockQuestion={handleGenerateMockQuestion}
              onEvaluateMockAnswer={handleEvaluateMockAnswer}
              onLaunchHud={() => toggleFloatingOverlay('interview_hud')}
              onFinishReport={handleFinishReport}
              onViewReport={() => setReportOpen(true)}
            />
          )}

          {activeNav === 'materials' && (
            <MaterialsLibraryView
              archivedSessions={archivedSessions}
              folders={folders}
              activeSessionId={session.id}
              searchQuery={searchQuery}
              onRefreshAll={async () => {
                await refreshSessionsAndFolders();
              }}
              onCreateFolder={async (name) => {
                const updated = await api.createFolder(name);
                setFolders(updated);
                pushNotice('info', `已新建文件夹「${name}」`);
              }}
              onDeleteFolder={async (name) => {
                const updated = await api.deleteFolder(name);
                setFolders(updated);
                await refreshSessionsAndFolders();
                pushNotice('info', `已删除文件夹「${name}」`);
              }}
              onMoveToFolder={async (sessId, folderName) => {
                await handleUpdateSessionMeta(
                  sessId,
                  { folder: folderName, archived: true },
                  folderName ? `已归类到「${folderName}」` : '已移回未分类归档',
                );
              }}
              onUnarchive={async (sessId) => {
                await handleUpdateSessionMeta(
                  sessId,
                  { archived: false, folder: '' },
                  '已移回草稿箱',
                );
              }}
              onOpenSession={openSessionById}
              onSyncIfCurrent={(updated) => {
                if (session.id === updated.id) setSession(updated);
              }}
              onNotify={pushNotice}
            />
          )}

          {activeNav === 'history' && (
            <HistoryView
              draftSessions={draftSessions}
              activeSessionId={session.id}
              searchQuery={searchQuery}
              onOpenSession={openSessionById}
              onRenameSession={(id, title) =>
                handleUpdateSessionMeta(id, { title }, `已重命名为「${title}」`)
              }
              onArchiveSession={(id) =>
                handleUpdateSessionMeta(id, { archived: true }, '已归档至「资料库」')
              }
              onDeleteSession={handleDeleteSession}
              onCreateNew={() => createFreshSession('classroom')}
            />
          )}
          </div>
        </div>
      )}

      {/* Browser Document Picture-in-Picture Floating Window Portal */}
      {pipContainer &&
        createPortal(
          floatingKind === 'interview_hud' ? (
            <InterviewHudView
              session={session}
              statusBundle={statusBundle}
              interim={interim}
              recordingSource={recordingSource}
              audioLevel={audioLevel}
              generatingReport={generatingReport}
              onStartCapture={handleStartCapture}
              onStopCapture={stopCapture}
              onSendManual={handleSendManual}
              onForceAnswer={handleForceAnswer}
              onChangeAnswerLanguage={(lang) =>
                handleUpdateSessionMeta(
                  session.id,
                  { answer_language: lang },
                  lang === 'en' ? '已切换为英文面试提词 (EN)' : '已切换为中文面试提词',
                )
              }
              onSaveMemo={handleSaveMemo}
              onBackToPrep={closeFloatingWindow}
              onFinishReport={handleFinishReport}
              onViewReport={() => setReportOpen(true)}
              inPipWindow
            />
          ) : (
            <CourseMiniView
              session={session}
              interim={interim}
              recordingSource={recordingSource}
              onStartCapture={handleStartCapture}
              onStopCapture={stopCapture}
              onSendManual={handleSendManual}
              onRestoreFull={closeFloatingWindow}
              inPipWindow
            />
          ),
          pipContainer,
        )}

      {/* Toast Notifications */}
      {notices.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2">
          {notices.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md ${
                n.level === 'error'
                  ? 'border-[#FECDD3] bg-[#FFF1F2]/95 text-[#BE123C]'
                  : n.level === 'warning'
                    ? 'border-[#FDE68A] bg-[#FEF7E6]/95 text-[#92400E]'
                    : 'border-[#E2E5EC] bg-white/95 text-[#14151A]'
              }`}
            >
              {n.message}
            </div>
          ))}
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        statusBundle={statusBundle}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />

      <ContextModal
        open={contextOpen}
        sessionId={session.id}
        mode={session.mode}
        documents={session.documents}
        onClose={() => setContextOpen(false)}
        onAddText={async (title, category: DocCategory, content) => {
          await api.addTextDocument(session.id, title, category, content);
          pushNotice('info', `已添加到本场资料：${title}`);
        }}
        onUploadFile={async (category: DocCategory, file) => {
          await api.uploadDocument(session.id, category, file);
          pushNotice('info', `已上传并解析：${file.name}`);
        }}
        onDeleteDoc={async (docId) => {
          await api.deleteDocument(session.id, docId);
        }}
      />

      <ReportModal
        open={reportOpen}
        title={session.title}
        report={session.final_report || ''}
        onClose={() => setReportOpen(false)}
      />
    </>
  );
}
