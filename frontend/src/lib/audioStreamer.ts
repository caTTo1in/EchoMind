/**
 * Browser-side 16kHz mono PCM16 streamer supporting:
 *  - 'mic': Microphone capture (ideal for offline classroom / local voice)
 *  - 'tab': Tab / System screen audio capture via getDisplayMedia (ideal for online courses/interviews)
 */
export type BrowserCaptureMode = 'mic' | 'tab';

export class BrowserAudioStreamer {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;

  async start(
    mode: BrowserCaptureMode,
    onPcmChunk: (pcm16: ArrayBuffer) => void,
    onLevel: (rms: number) => void,
    onEnded?: () => void,
  ): Promise<void> {
    this.stop();

    if (mode === 'mic') {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } else {
      // Tab / Screen audio capture — user picks the meeting/course tab with "Share audio" checked
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        audio: true,
        video: true,
      });
      if (this.stream.getAudioTracks().length === 0) {
        this.stop();
        throw new Error('未检测到共享音频轨道，请在弹窗中勾选“同时分享标签页/系统音频”。');
      }
      this.stream.getAudioTracks()[0].addEventListener('ended', () => {
        this.stop();
        onEnded?.();
      });
    }

    const audioOnlyStream = new MediaStream(this.stream.getAudioTracks());
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();
    const srcRate = this.ctx.sampleRate;
    const targetRate = 16000;

    this.source = this.ctx.createMediaStreamSource(audioOnlyStream);
    this.processor = this.ctx.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (ev) => {
      const input = ev.inputBuffer.getChannelData(0);
      let sum = 0;
      for (let i = 0; i < input.length; i++) {
        sum += input[i] * input[i];
      }
      const rms = Math.sqrt(sum / input.length);
      onLevel(rms);

      const downsampled = downsampleFloat32(input, srcRate, targetRate);
      const pcm = float32ToInt16Buffer(downsampled);
      onPcmChunk(pcm);
    };

    this.source.connect(this.processor);
    // Keep ScriptProcessor ticking without playing back audible feedback
    const silentGain = this.ctx.createGain();
    silentGain.gain.value = 0;
    this.processor.connect(silentGain);
    silentGain.connect(this.ctx.destination);
  }

  stop(): void {
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }
}

function downsampleFloat32(buffer: Float32Array, srcRate: number, targetRate: number): Float32Array {
  if (srcRate === targetRate) return buffer;
  const ratio = srcRate / targetRate;
  const newLen = Math.max(1, Math.round(buffer.length / ratio));
  const result = new Float32Array(newLen);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function float32ToInt16Buffer(input: Float32Array): ArrayBuffer {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out.buffer;
}
