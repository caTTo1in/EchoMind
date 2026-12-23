import React, { useState } from 'react';
import {
  KeyRound,
  Mic,
  BookMarked,
  Wifi,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  ShieldCheck,
} from 'lucide-react';
import type { MobileSettings } from '../types';
import { testLlmConnection } from '../lib/llm';
import { isWebSpeechSupported } from '../lib/asr';

interface Props {
  settings: MobileSettings;
  onSaveSettings: (next: MobileSettings) => void;
}

export const SettingsTab: React.FC<Props> = ({ settings, onSaveSettings }) => {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const webSpeechOk = isWebSpeechSupported();

  const update = (patch: Partial<MobileSettings>) => {
    onSaveSettings({ ...settings, ...patch });
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testLlmConnection(settings);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <div className="h-full space-y-4 overflow-y-auto px-4 pt-3 pb-8">
      {/* Privacy Banner */}
      <div className="flex items-start gap-2.5 rounded-2xl bg-[#E6F4F1] p-3.5 text-xs text-[#0F5E59]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="leading-relaxed">
          所有 API Key、听写记录、简历与私密备忘录 <strong>100% 仅保存在你的手机本地浏览器</strong>，不经过任何第三方中转服务器。
        </p>
      </div>

      {/* 1. LLM API Config */}
      <section className="space-y-3 rounded-3xl bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#14151A]">
            <KeyRound className="h-4 w-4 text-[#4F46E5]" />
            <span>大模型 API 配置</span>
          </div>
          <div className="flex items-center gap-1 text-[10.5px]">
            {[
              { label: 'DeepSeek', url: 'https://api.deepseek.com', model: 'deepseek-chat' },
              { label: '硅基流动', url: 'https://api.siliconflow.cn/v1', model: 'deepseek-ai/DeepSeek-V3' },
              { label: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => update({ llmBaseUrl: p.url, llmModel: p.model })}
                className="rounded-full bg-[#F4F5F7] px-2.5 py-1 font-medium text-[#374151] active:scale-95"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[#6B7280]">API Key</span>
          <input
            type="password"
            value={settings.llmApiKey}
            onChange={(e) => update({ llmApiKey: e.target.value })}
            placeholder="sk-..."
            className="w-full rounded-xl bg-[#F6F7F9] px-3 py-2.5 text-xs text-[#14151A] focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[#6B7280]">Base URL</span>
          <input
            type="text"
            value={settings.llmBaseUrl}
            onChange={(e) => update({ llmBaseUrl: e.target.value })}
            className="w-full rounded-xl bg-[#F6F7F9] px-3 py-2.5 text-xs text-[#14151A] focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[#6B7280]">模型名称</span>
          <input
            type="text"
            value={settings.llmModel}
            onChange={(e) => update({ llmModel: e.target.value })}
            className="w-full rounded-xl bg-[#F6F7F9] px-3 py-2.5 text-xs text-[#14151A] focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
          />
        </label>

        <button
          type="button"
          disabled={testing}
          onClick={handleTest}
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#14151A] py-2.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wifi className="h-3.5 w-3.5" />}
          <span>{testing ? '正在测试连通性...' : '测试大模型连接'}</span>
        </button>

        {testResult && (
          <div
            className={`flex items-start gap-2 rounded-xl p-2.5 text-xs ${
              testResult.ok ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-[#FEF2F2] text-[#B91C1C]'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}
      </section>

      {/* 2. Mobile ASR Engine */}
      <section className="space-y-3 rounded-3xl bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#14151A]">
          <Mic className="h-4 w-4 text-[#0F5E59]" />
          <span>手机语音识别引擎（ASR）</span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => update({ asrMode: 'web_speech' })}
            className={`rounded-2xl border p-3 text-left transition ${
              settings.asrMode === 'web_speech'
                ? 'border-[#0F5E59] bg-[#E6F4F1] text-[#0F5E59]'
                : 'border-black/[0.08] bg-[#FAFBFD] text-[#374151]'
            }`}
          >
            <div className="font-semibold">浏览器免费识别</div>
            <div className="mt-0.5 text-[10.5px] opacity-75">
              {webSpeechOk ? '免 Key · 逐字实时' : '当前浏览器不支持'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => update({ asrMode: 'cloud_api' })}
            className={`rounded-2xl border p-3 text-left transition ${
              settings.asrMode === 'cloud_api'
                ? 'border-[#0F5E59] bg-[#E6F4F1] text-[#0F5E59]'
                : 'border-black/[0.08] bg-[#FAFBFD] text-[#374151]'
            }`}
          >
            <div className="font-semibold">云端高精度 API</div>
            <div className="mt-0.5 text-[10.5px] opacity-75">硅基流动 SenseVoice / Groq</div>
          </button>
        </div>

        {settings.asrMode === 'cloud_api' && (
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap gap-1.5 text-[10.5px]">
              {[
                { label: '硅基流动 SenseVoice (推荐)', url: 'https://api.siliconflow.cn/v1', model: 'FunAudioLLM/SenseVoiceSmall' },
                { label: 'Groq Whisper', url: 'https://api.groq.com/openai/v1', model: 'whisper-large-v3-turbo' },
                { label: 'OpenAI Whisper', url: 'https://api.openai.com/v1', model: 'whisper-1' },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => update({ asrBaseUrl: p.url, asrModel: p.model })}
                  className="rounded-full bg-[#F4F5F7] px-2.5 py-1 font-medium text-[#374151]"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <input
              type="password"
              value={settings.asrApiKey}
              onChange={(e) => update({ asrApiKey: e.target.value })}
              placeholder="语音 API Key（若与大模型同平台可留空自动复用）"
              className="w-full rounded-xl bg-[#F6F7F9] px-3 py-2.5 text-xs focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
            />
            <input
              type="text"
              value={settings.asrBaseUrl}
              onChange={(e) => update({ asrBaseUrl: e.target.value })}
              placeholder="ASR Base URL"
              className="w-full rounded-xl bg-[#F6F7F9] px-3 py-2.5 text-xs focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
            />
            <input
              type="text"
              value={settings.asrModel}
              onChange={(e) => update({ asrModel: e.target.value })}
              placeholder="ASR 模型名称"
              className="w-full rounded-xl bg-[#F6F7F9] px-3 py-2.5 text-xs focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
            />
          </div>
        )}
      </section>

      {/* 3. Glossary Correction Dictionary */}
      <section className="space-y-2 rounded-3xl bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#14151A]">
          <BookMarked className="h-4 w-4 text-[#059669]" />
          <span>专业术语 / 热词纠偏词典</span>
        </div>
        <p className="text-[11px] text-[#6B7280]">
          每行一条，写 <code>错词 -&gt; 正确术语</code> 自动纠偏，直接写术语名同步提示给 AI。
        </p>
        <textarea
          rows={4}
          value={settings.glossaryTerms}
          onChange={(e) => update({ glossaryTerms: e.target.value })}
          placeholder={'单飞 -> SingleFlight\n拉夫特 -> RAFT\nKubernetes'}
          className="w-full rounded-xl bg-[#F6F7F9] p-3 font-mono text-xs leading-relaxed focus:bg-white focus:ring-1 focus:ring-[#14151A] focus:outline-none"
        />
      </section>

      {/* 4. Add to Home Screen Guide */}
      <section className="space-y-1.5 rounded-3xl bg-white p-4 text-xs text-[#525866] shadow-2xs">
        <div className="flex items-center gap-1.5 font-bold text-[#14151A]">
          <Smartphone className="h-4 w-4 text-[#4F46E5]" />
          <span>添加到手机桌面（像原生 App 一样全屏运行）</span>
        </div>
        <p className="leading-relaxed">
          • <strong>iPhone (Safari)</strong>：点底部中间「分享」图标 → 选择「添加到主屏幕」。
        </p>
        <p className="leading-relaxed">
          • <strong>Android (Chrome / Edge)</strong>：点右上角菜单 → 选择「安装应用」或「添加到主屏幕」。
        </p>
      </section>
    </div>
  );
};
