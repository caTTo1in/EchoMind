import type { MobileSettings } from '../types';
import { applyGlossary } from './glossary';

export interface AsrCallbacks {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onLevel: (rms: number) => void;
  onError: (message: string) => void;
}

export interface AsrSessionHandle {
  stop: () => void;
}

function encodeWav16kMono(samples: Float32Array, inputSampleRate: number): Blob {
  const targetRate = 16000;
  let mono: Float32Array;
  if (inputSampleRate === targetRate) {
    mono = samples;
  } else {
    const ratio = inputSampleRate / targetRate;
    const outLen = Math.max(1, Math.round(samples.length / ratio));
    mono = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const idx = Math.min(samples.length - 1, Math.floor(i * ratio));
      mono[i] = samples[idx];
    }
  }

  const buffer = new ArrayBuffer(44 + mono.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + mono.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, mono.length * 2, true);

  let offset = 44;
  for (let i = 0; i < mono.length; i++) {
    const s = Math.max(-1, Math.min(1, mono[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export async function transcribeAudioBlobCloud(
  blob: Blob,
  filename: string,
  settings: MobileSettings,
): Promise<string> {
  const key = (settings.asrApiKey || settings.llmApiKey).trim();
  if (!key) {
    throw new Error('云端语音识别需要填写 ASR API Key（推荐硅基流动免费/超低价 SenseVoiceSmall）。');
  }
  const base = (settings.asrBaseUrl || 'https://api.siliconflow.cn/v1').trim().replace(/\/+$/, '');
  const endpoint = base.endsWith('/audio/transcriptions') ? base : `${base}/audio/transcriptions`;

  const form = new FormData();
  form.append('file', blob, filename);
  form.append('model', settings.asrModel.trim() || 'FunAudioLLM/SenseVoiceSmall');

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`云端语音识别失败 (${resp.status}): ${errText.slice(0, 140)}`);
  }
  const data = await resp.json();
  const raw = (data?.text || '').trim();
  return applyGlossary(raw, settings.glossaryTerms);
}

export function isWebSpeechSupported(): boolean {
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export async function startMobileAsr(
  settings: MobileSettings,
  callbacks: AsrCallbacks,
): Promise<AsrSessionHandle> {
  if (settings.asrMode === 'web_speech') {
    const w = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      throw new Error(
        '当前手机浏览器不支持原生免费语音识别，请前往「设置」切换为「云端高精度语音识别（硅基流动 SenseVoice）」。',
      );
    }

    let stopped = false;
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = settings.asrLanguage || 'zh-CN';

    rec.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = (res[0]?.transcript || '').trim();
        if (!txt) continue;
        if (res.isFinal) {
          const fixed = applyGlossary(txt, settings.glossaryTerms);
          if (fixed.length >= 2) callbacks.onFinal(fixed);
          callbacks.onInterim('');
        } else {
          interim += txt;
        }
      }
      if (interim) callbacks.onInterim(applyGlossary(interim, settings.glossaryTerms));
    };

    rec.onerror = (ev: any) => {
      if (stopped) return;
      if (ev.error === 'not-allowed') {
        callbacks.onError('麦克风权限被拒绝，请在浏览器地址栏允许麦克风权限。');
        stopped = true;
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        callbacks.onError(`原生语音识别提示: ${ev.error}`);
      }
    };

    rec.onend = () => {
      if (!stopped) {
        try {
          rec.start();
        } catch {
          // ignore restart race
        }
      }
    };

    rec.start();
    return {
      stop: () => {
        stopped = true;
        callbacks.onInterim('');
        try {
          rec.stop();
        } catch {
          // ignore
        }
      },
    };
  }

  // Cloud API mode: record PCM via Web Audio + adaptive silence VAD -> upload WAV utterances
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('当前环境无法调用麦克风，请确保通过 HTTPS 打开页面（如 GitHub Pages 链接）。');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);

  let chunks: Float32Array[] = [];
  let speechSamples = 0;
  let silenceMs = 0;
  let speaking = false;
  let stopped = false;

  const flushUtterance = () => {
    if (chunks.length === 0 || speechSamples < ctx.sampleRate * 0.45) {
      chunks = [];
      speechSamples = 0;
      return;
    }
    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLen);
    let pos = 0;
    for (const c of chunks) {
      merged.set(c, pos);
      pos += c.length;
    }
    chunks = [];
    speechSamples = 0;

    const wav = encodeWav16kMono(merged, ctx.sampleRate);
    callbacks.onInterim('正在识别语音...');
    transcribeAudioBlobCloud(wav, 'utterance.wav', settings)
      .then((text) => {
        callbacks.onInterim('');
        if (text && text.length >= 2) callbacks.onFinal(text);
      })
      .catch((err) => {
        callbacks.onInterim('');
        callbacks.onError((err as Error).message);
      });
  };

  processor.onaudioprocess = (ev) => {
    if (stopped) return;
    const input = ev.inputBuffer.getChannelData(0);
    let sumSq = 0;
    for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
    const rms = Math.sqrt(sumSq / input.length);
    callbacks.onLevel(rms);

    const frameMs = (input.length / ctx.sampleRate) * 1000;
    if (rms > 0.015) {
      speaking = true;
      silenceMs = 0;
      chunks.push(new Float32Array(input));
      speechSamples += input.length;
      if (speechSamples >= ctx.sampleRate * 12) {
        flushUtterance();
      }
    } else if (speaking) {
      chunks.push(new Float32Array(input));
      silenceMs += frameMs;
      if (silenceMs >= 850) {
        speaking = false;
        silenceMs = 0;
        flushUtterance();
      }
    }
  };

  source.connect(processor);
  processor.connect(ctx.destination);

  return {
    stop: () => {
      stopped = true;
      flushUtterance();
      try {
        processor.disconnect();
        source.disconnect();
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
      } catch {
        // ignore
      }
      callbacks.onLevel(0);
      callbacks.onInterim('');
    },
  };
}
