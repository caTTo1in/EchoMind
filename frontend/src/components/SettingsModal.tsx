import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  X,
  KeyRound,
  Mic,
  Sliders,
  Loader2,
  Wifi,
  Headphones,
  Keyboard,
  RefreshCw,
  RotateCcw,
  BookMarked,
  Download,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AppSettings, AudioDevicesResponse, HotkeyMap, StatusBundle } from '../types';

const HOTKEY_LABELS: { key: keyof HotkeyMap; label: string }[] = [
  { key: 'answer_latest', label: '立即回答最新一句' },
  { key: 'toggle_record', label: '开关共享音频/收音' },
  { key: 'toggle_memo', label: '开关透明备忘录' },
  { key: 'toggle_focus', label: '切换极简专注模式' },
  { key: 'toggle_lang', label: '切换中/英文提词' },
  { key: 'toggle_hud', label: '一键显隐悬浮小窗' },
  { key: 'scroll_up', label: '向上滚动回答' },
  { key: 'scroll_down', label: '向下滚动回答' },
];

const DEFAULT_HOTKEYS: HotkeyMap = {
  toggle_hud: 'Alt+Shift+H',
  answer_latest: 'Alt+Shift+A',
  toggle_record: 'Alt+Shift+R',
  toggle_memo: 'Alt+Shift+M',
  toggle_focus: 'Alt+Shift+F',
  toggle_lang: 'Alt+Shift+L',
  scroll_up: 'Alt+Shift+Up',
  scroll_down: 'Alt+Shift+Down',
};

function keyboardEventToAccelerator(e: KeyboardEvent): string | null {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Control');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Super');

  const rawKey = e.key;
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(rawKey)) return null;
  if (mods.length === 0) return null;

  let key = rawKey;
  if (key === 'ArrowUp') key = 'Up';
  else if (key === 'ArrowDown') key = 'Down';
  else if (key === 'ArrowLeft') key = 'Left';
  else if (key === 'ArrowRight') key = 'Right';
  else if (key === ' ') key = 'Space';
  else if (key.length === 1) key = key.toUpperCase();

  return [...mods, key].join('+');
}

interface Props {
  open: boolean;
  statusBundle: StatusBundle | null;
  onClose: () => void;
  onSave: (patch: Partial<AppSettings>) => Promise<void>;
}

export const SettingsModal: React.FC<Props> = ({ open, statusBundle, onClose, onSave }) => {
  const [form, setForm] = useState<Partial<AppSettings>>({});
  const [saving, setSaving] = useState(false);
  const [testingLlm, setTestingLlm] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [audioDevices, setAudioDevices] = useState<AudioDevicesResponse | null>(null);
  const [loadingDevices, setLoadingDevices] = useState(false);

  const [hotkeys, setHotkeys] = useState<HotkeyMap>(DEFAULT_HOTKEYS);
  const [recordingKey, setRecordingKey] = useState<keyof HotkeyMap | null>(null);
  const [hotkeyStatus, setHotkeyStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const isDesktop = Boolean(window.electronAPI?.isDesktop);

  const [asrDl, setAsrDl] = useState<{
    status: string;
    progress_pct: number;
    downloaded_mb: number;
    total_mb: number;
    current_file: string;
    message: string;
    error: string;
  } | null>(null);

  const fetchAudioDevices = async () => {
    setLoadingDevices(true);
    try {
      const data = await api.getAudioDevices();
      setAudioDevices(data);
    } catch {
      // ignore
    } finally {
      setLoadingDevices(false);
    }
  };

  useEffect(() => {
    if (statusBundle?.settings) {
      setForm(statusBundle.settings);
      setTestResult(null);
      setHotkeyStatus(null);
      setRecordingKey(null);
    }
    if (open) {
      void fetchAudioDevices();
      window.electronAPI?.getHotkeys?.().then((res) => {
        if (res?.hotkeys) setHotkeys(res.hotkeys);
      });
      api.getLocalAsrDownloadStatus().then((st) => {
        if (st && st.status !== 'idle') setAsrDl(st);
      }).catch(() => {});
    }
  }, [statusBundle, open]);

  useEffect(() => {
    if (!open || !asrDl || (asrDl.status !== 'downloading' && asrDl.status !== 'extracting')) {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const st = await api.getLocalAsrDownloadStatus();
        setAsrDl(st);
        if (st.status === 'done') {
          window.clearInterval(timer);
          await onSave({
            asr_provider: 'local_sherpa',
            sherpa_model_dir: st.model_dir,
          });
        } else if (st.status === 'error') {
          window.clearInterval(timer);
        }
      } catch {
        // keep polling
      }
    }, 900);
    return () => window.clearInterval(timer);
  }, [open, asrDl?.status, onSave]);

  const handleStartLocalAsrDownload = async () => {
    try {
      const st = await api.startLocalAsrDownload();
      setAsrDl(st);
    } catch (err) {
      setAsrDl({
        status: 'error',
        progress_pct: 0,
        downloaded_mb: 0,
        total_mb: 0,
        current_file: '',
        message: '无法启动下载',
        error: (err as Error).message,
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (recordingKey) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          setRecordingKey(null);
          return;
        }
        const acc = keyboardEventToAccelerator(e);
        if (!acc) return;
        const targetAction = recordingKey;
        setRecordingKey(null);
        const nextMap = { ...hotkeys, [targetAction]: acc };
        setHotkeys(nextMap);
        window.electronAPI?.setHotkeys?.(nextMap).then((res) => {
          if (res?.ok) {
            setHotkeyStatus({ ok: true, msg: `快捷键已更新并立即生效：${acc}` });
          } else if (res) {
            const conflicts = res.failed.map((f) => f.accelerator).join('、');
            setHotkeyStatus({
              ok: false,
              msg: `以下快捷键被系统或其他软件占用，请换一组：${conflicts}`,
            });
          }
        });
        return;
      }
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose, recordingKey, hotkeys]);

  const handleResetHotkeys = async () => {
    const res = await window.electronAPI?.resetHotkeys?.();
    if (res?.hotkeys) {
      setHotkeys(res.hotkeys);
      setHotkeyStatus({ ok: true, msg: '已恢复全部默认全局快捷键' });
    }
  };

  if (!open || !statusBundle) return null;

  const applyPreset = (preset: 'deepseek' | 'openai' | 'ollama') => {
    if (preset === 'deepseek') {
      setForm((f) => ({
        ...f,
        llm_base_url: 'https://api.deepseek.com',
        llm_fast_model: 'deepseek-chat',
        llm_deep_model: 'deepseek-chat',
      }));
    } else if (preset === 'openai') {
      setForm((f) => ({
        ...f,
        llm_base_url: 'https://api.openai.com/v1',
        llm_fast_model: 'gpt-4o-mini',
        llm_deep_model: 'gpt-4o',
      }));
    } else {
      setForm((f) => ({
        ...f,
        llm_base_url: 'http://127.0.0.1:11434/v1',
        llm_api_key: 'ollama',
        llm_fast_model: 'qwen2.5:7b',
        llm_deep_model: 'qwen2.5:14b',
      }));
    }
  };

  const handleTestLlm = async () => {
    setTestingLlm(true);
    setTestResult(null);
    try {
      const res = await api.testLlm({
        llm_api_key: form.llm_api_key,
        llm_base_url: form.llm_base_url,
        llm_fast_model: form.llm_fast_model,
      });
      if (res.ok) {
        setTestResult({
          ok: true,
          message: `连接成功！模型 ${res.model} 响应正常（${res.latency_ms} ms）`,
        });
      } else {
        setTestResult({
          ok: false,
          message: res.error || '连接测试失败，请检查 Key 与网络配置。',
        });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        message: `测试请求异常：${(err as Error).message}`,
      });
    } finally {
      setTestingLlm(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="app-no-drag fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-6 pt-12 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="app-no-drag flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E5EC] bg-white text-[#111318] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#EEF0F4] bg-white px-6 py-3.5">
          <h2 className="text-sm font-semibold text-[#111318]">系统与模型设置</h2>
          <button
            type="button"
            onClick={onClose}
            className="app-no-drag flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#8A92A4] transition hover:bg-[#F5F6F8] hover:text-[#111318]"
            title="关闭设置"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6 text-sm">
          {/* LLM Section */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111318]">
                <KeyRound className="h-4 w-4 text-[#4F46E5]" />
                <span>大模型 API 配置（兼容所有 OpenAI 接口）</span>
              </div>
              <div className="flex gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => applyPreset('deepseek')}
                  className="rounded-full bg-[#111318] px-2.5 py-1 font-medium text-white hover:bg-[#272B36]"
                >
                  DeepSeek
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('openai')}
                  className="rounded-full border border-[#E2E5EC] bg-white px-2.5 py-1 text-[#525866] hover:bg-[#F5F6F8]"
                >
                  OpenAI
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('ollama')}
                  className="rounded-full border border-[#E2E5EC] bg-white px-2.5 py-1 text-[#525866] hover:bg-[#F5F6F8]"
                >
                  本地 Ollama
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#6B7280]">
                    API Key（仅保存在本地 config.local.json）
                  </span>
                  <button
                    type="button"
                    onClick={handleTestLlm}
                    disabled={testingLlm}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E2E5EC] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#111318] transition hover:bg-[#F5F6F8] disabled:opacity-50"
                  >
                    {testingLlm ? (
                      <Loader2 className="h-3 w-3 animate-spin text-[#4F46E5]" />
                    ) : (
                      <Wifi className="h-3 w-3 text-[#059669]" />
                    )}
                    <span>{testingLlm ? '测试中...' : '测试连通性'}</span>
                  </button>
                </div>
                <input
                  type="password"
                  value={form.llm_api_key || ''}
                  onChange={(e) => {
                    setForm({ ...form, llm_api_key: e.target.value });
                    setTestResult(null);
                  }}
                  placeholder="sk-..."
                  className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
                {testResult && (
                  <div
                    className={`mt-1.5 flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-medium ${
                      testResult.ok
                        ? 'bg-[#ECFDF5] text-[#047857]'
                        : 'bg-[#FFF1F2] text-[#BE123C]'
                    }`}
                  >
                    {testResult.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{testResult.message}</span>
                  </div>
                )}
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-medium text-[#6B7280]">Base URL</span>
                <input
                  type="text"
                  value={form.llm_base_url || ''}
                  onChange={(e) => setForm({ ...form, llm_base_url: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#6B7280]">快通道模型（路由 / 实时应答）</span>
                <input
                  type="text"
                  value={form.llm_fast_model || ''}
                  onChange={(e) => setForm({ ...form, llm_fast_model: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#6B7280]">深度模型（质疑 / 总结报告）</span>
                <input
                  type="text"
                  value={form.llm_deep_model || ''}
                  onChange={(e) => setForm({ ...form, llm_deep_model: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </label>
            </div>
          </section>

          {/* ASR Section */}
          <section className="space-y-3 border-t border-[#EEF0F4] pt-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#111318]">
              <Mic className="h-4 w-4 text-[#0F5E59]" />
              <span>语音转文字（ASR）引擎</span>
            </div>

            <div className="space-y-2.5 rounded-xl border border-[#E6E8EE] bg-[#FAFBFD] p-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {statusBundle.asr_status.ready ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C27803]" />
                  )}
                  <div>
                    <div className="font-semibold text-[#111318]">{statusBundle.asr_status.name}</div>
                    <div className="text-[11px] text-[#6B7280]">{statusBundle.asr_status.hint}</div>
                  </div>
                </div>

                {!statusBundle.asr_status.ready &&
                  form.asr_provider === 'local_sherpa' &&
                  asrDl?.status !== 'downloading' &&
                  asrDl?.status !== 'extracting' && (
                    <button
                      type="button"
                      onClick={handleStartLocalAsrDownload}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#0F5E59] px-3 py-1 text-[11px] font-medium text-white shadow-xs transition hover:bg-[#0D4F4B]"
                    >
                      <Download className="h-3 w-3" />
                      <span>一键下载免费模型 (~228MB)</span>
                    </button>
                  )}
              </div>

              {asrDl && (asrDl.status === 'downloading' || asrDl.status === 'extracting') && (
                <div className="space-y-1.5 border-t border-[#E6E8EE] pt-2">
                  <div className="flex items-center justify-between text-[11px] text-[#0F5E59]">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      {asrDl.message || `正在下载 ${asrDl.current_file}`}
                    </span>
                    <span className="font-mono tabular-nums">
                      {asrDl.total_mb > 0
                        ? `${asrDl.downloaded_mb} / ${asrDl.total_mb} MB (${asrDl.progress_pct}%)`
                        : `${asrDl.progress_pct}%`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6E8EE]">
                    <div
                      className="h-full rounded-full bg-[#0F5E59] transition-all duration-300"
                      style={{ width: `${Math.max(4, asrDl.progress_pct)}%` }}
                    />
                  </div>
                </div>
              )}

              {asrDl && asrDl.status === 'error' && (
                <div className="rounded-lg bg-[#FEF2F2] px-2.5 py-1.5 text-[11px] text-[#B91C1C]">
                  {asrDl.message} {asrDl.error ? `（${asrDl.error}）` : ''}
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              {[
                { id: 'local_sherpa', label: '本地离线识别', desc: '支持逐字实时流式预览' },
                { id: 'cloud_whisper', label: '云端 API 识别', desc: 'OpenAI / 硅基流动兼容' },
                { id: 'mock', label: '纯文本调试', desc: '无需语音模型' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setForm({ ...form, asr_provider: opt.id as AppSettings['asr_provider'] })}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    form.asr_provider === opt.id
                      ? 'border-[#0F5E59] bg-[#E6F4F1] text-[#0F5E59]'
                      : 'border-[#E6E8EE] bg-white text-[#374151] hover:bg-[#FAFBFD]'
                  }`}
                >
                  <div className="font-semibold">{opt.label}</div>
                  <div className="mt-0.5 text-[10.5px] opacity-75">{opt.desc}</div>
                </button>
              ))}
            </div>

            {form.asr_provider === 'local_sherpa' && (
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#6B7280]">本地模型目录</span>
                <input
                  type="text"
                  value={form.sherpa_model_dir || ''}
                  onChange={(e) => setForm({ ...form, sherpa_model_dir: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318]"
                />
              </label>
            )}

            {form.asr_provider === 'cloud_whisper' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[11px] font-medium text-[#6B7280]">云端 ASR API Key</span>
                  <input
                    type="password"
                    value={form.asr_api_key || ''}
                    onChange={(e) => setForm({ ...form, asr_api_key: e.target.value })}
                    placeholder="填写云端语音识别 API Key"
                    className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#6B7280]">ASR Base URL</span>
                  <input
                    type="text"
                    value={form.asr_api_base_url || ''}
                    onChange={(e) => setForm({ ...form, asr_api_base_url: e.target.value })}
                    className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#6B7280]">ASR 模型名称</span>
                  <input
                    type="text"
                    value={form.asr_api_model || ''}
                    onChange={(e) => setForm({ ...form, asr_api_model: e.target.value })}
                    className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318]"
                  />
                </label>
              </div>
            )}
          </section>

          {/* Domain Glossary / ASR Hotword Correction Dictionary */}
          <section className="space-y-2.5 border-t border-[#EEF0F4] pt-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111318]">
                <BookMarked className="h-4 w-4 text-[#059669]" />
                <span>专业术语 / 热词纠偏词典（提高专业课与面试识别准度）</span>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-[#6B7280]">
              每行一条：写 <code className="rounded bg-[#F3F4F6] px-1 text-[#111318]">错词 -&gt; 正确术语</code> 可在实时听写与离线导入时自动纠偏；直接写术语名则会同步提示给 AI 问答保持一致拼写。
            </p>
            <textarea
              rows={4}
              value={form.glossary_terms || ''}
              onChange={(e) => setForm({ ...form, glossary_terms: e.target.value })}
              placeholder={"单飞 -> SingleFlight\n拉夫特 -> RAFT\n碎光 -> 碎光实验室\nKubernetes\nSLG"}
              className="w-full resize-y rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 font-mono text-xs leading-relaxed text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
            />
          </section>

          {/* Audio Device Selection (Windows WASAPI Dual-Track) */}
          <section className="space-y-3 border-t border-[#EEF0F4] pt-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111318]">
                <Headphones className="h-4 w-4 text-[#0F5E59]" />
                <span>音频采集设备（Windows 原生双轨内录）</span>
              </div>
              <button
                type="button"
                onClick={fetchAudioDevices}
                disabled={loadingDevices}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E2E5EC] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#525866] hover:bg-[#F5F6F8]"
                title="插拔耳机或蓝牙后点击刷新设备列表"
              >
                <RefreshCw className={`h-3 w-3 ${loadingDevices ? 'animate-spin' : ''}`} />
                <span>刷新设备</span>
              </button>
            </div>

            {audioDevices?.available ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#6B7280]">
                    系统内录设备（扬声器 / 耳机，采集老师/面试官）
                  </span>
                  <select
                    value={form.audio_loopback_device || ''}
                    onChange={(e) => setForm({ ...form, audio_loopback_device: e.target.value })}
                    className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                  >
                    <option value="">自动跟随系统默认输出</option>
                    {audioDevices.speakers.map((dev) => (
                      <option key={dev.index} value={dev.name}>
                        {dev.is_default ? `★ ${dev.name}（默认）` : dev.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#6B7280]">
                    麦克风设备（采集我自己的发言）
                  </span>
                  <select
                    value={form.audio_mic_device || ''}
                    onChange={(e) => setForm({ ...form, audio_mic_device: e.target.value })}
                    className="w-full rounded-xl border border-[#E2E5EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                  >
                    <option value="">自动跟随系统默认麦克风</option>
                    {audioDevices.mics.map((dev) => (
                      <option key={dev.index} value={dev.name}>
                        {dev.is_default ? `★ ${dev.name}（默认）` : dev.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : (
              <p className="rounded-xl bg-[#FAFBFD] px-3 py-2 text-[11.5px] text-[#6B7280]">
                {audioDevices?.hint || '正在检测本机音频设备...'}
              </p>
            )}

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E6E8EE] bg-[#FAFBFD] p-3 text-xs">
              <input
                type="checkbox"
                checked={form.interview_capture_mic !== false}
                onChange={(e) => setForm({ ...form, interview_capture_mic: e.target.checked })}
                className="mt-0.5 h-3.5 w-3.5 rounded accent-[#0F5E59]"
              />
              <div>
                <div className="font-medium text-[#111318]">
                  面试时后台静默录制我的麦克风（推荐开启）
                </div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-[#6B7280]">
                  面试小窗字幕始终只显示面试官说话、不显示自己；后台静默保留你的回答供 AI 衔接追问及面后完整录音复盘（戴蓝牙耳机若遇音质下降可关闭此项）。
                </div>
              </div>
            </label>
          </section>

          {/* Customizable Global Desktop Hotkeys */}
          <section className="space-y-3 border-t border-[#EEF0F4] pt-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111318]">
                <Keyboard className="h-4 w-4 text-[#4F46E5]" />
                <span>全局快捷键自定义（点击按键录制组合键）</span>
              </div>
              {isDesktop && (
                <button
                  type="button"
                  onClick={handleResetHotkeys}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E2E5EC] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#525866] hover:bg-[#F5F6F8]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>恢复默认</span>
                </button>
              )}
            </div>

            {!isDesktop && (
              <p className="text-[11px] text-[#8C93A3]">
                当前为浏览器访问模式，双击 <code className="rounded bg-[#F3F4F6] px-1">EchoMind.lnk</code> 打开桌面版后即可全局生效并自定义快捷键。
              </p>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {HOTKEY_LABELS.map((item) => {
                const isRec = recordingKey === item.key;
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between rounded-xl border border-[#EEF0F4] bg-[#FAFBFD] px-3 py-2 text-xs"
                  >
                    <span className="text-[#374151]">{item.label}</span>
                    <button
                      type="button"
                      disabled={!isDesktop}
                      onClick={() => {
                        setHotkeyStatus(null);
                        setRecordingKey(isRec ? null : item.key);
                      }}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition disabled:cursor-default ${
                        isRec
                          ? 'animate-pulse bg-[#4F46E5] text-white'
                          : 'bg-white text-[#14151A] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.1)] hover:bg-[#F3F4F6]'
                      }`}
                      title={isDesktop ? '点击后按下修饰键+字母/方向键（Esc 取消）' : '桌面版可修改'}
                    >
                      {isRec ? '请按组合键...' : hotkeys[item.key]}
                    </button>
                  </div>
                );
              })}
            </div>

            {hotkeyStatus && (
              <div
                className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-medium ${
                  hotkeyStatus.ok
                    ? 'bg-[#ECFDF5] text-[#047857]'
                    : 'bg-[#FFF1F2] text-[#BE123C]'
                }`}
              >
                {hotkeyStatus.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{hotkeyStatus.msg}</span>
              </div>
            )}
          </section>

          {/* Sensitivity Tuning */}
          <section className="space-y-3 border-t border-[#EEF0F4] pt-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#111318]">
              <Sliders className="h-4 w-4 text-[#C27803]" />
              <span>Agent 触发灵敏度</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="space-y-1">
                <div className="flex justify-between text-xs text-[#6B7280]">
                  <span>提问检测灵敏度</span>
                  <span className="font-semibold text-[#111318]">
                    {Math.round((form.question_sensitivity ?? 0.65) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={form.question_sensitivity ?? 0.65}
                  onChange={(e) => setForm({ ...form, question_sensitivity: Number(e.target.value) })}
                  className="w-full accent-[#111318]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-xs text-[#6B7280]">
                  <span>课堂主动疑问灵敏度</span>
                  <span className="font-semibold text-[#111318]">
                    {Math.round((form.critique_sensitivity ?? 0.6) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={form.critique_sensitivity ?? 0.6}
                  onChange={(e) => setForm({ ...form, critique_sensitivity: Number(e.target.value) })}
                  className="w-full accent-[#0F5E59]"
                />
              </label>
            </div>
          </section>
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-[#EEF0F4] bg-white px-6 py-3">
          <button
            onClick={onClose}
            className="rounded-full border border-[#E2E5EC] px-4 py-1.5 text-xs font-medium text-[#525866] hover:bg-[#F5F6F8]"
          >
            取消
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="rounded-full bg-[#111318] px-5 py-1.5 text-xs font-medium text-white hover:bg-[#272B36] disabled:opacity-45"
          >
            {saving ? '保存中...' : '保存设置'}
          </button>
        </div>
      </div>
    </div>
  );
};
