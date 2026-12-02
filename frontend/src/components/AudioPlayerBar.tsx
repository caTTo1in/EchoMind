import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, Download, Volume2 } from 'lucide-react';
import { api } from '../lib/api';

interface Props {
  sessionId: string;
  durationHint?: number;
  versionKey?: number;
}

function fmtSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Sleek P2-inspired inline WAV audio playback bar with scrubbing & download. */
export const AudioPlayerBar: React.FC<Props> = ({ sessionId, durationHint = 0, versionKey = 0 }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(durationHint);

  const src = api.audioUrl(sessionId, versionKey);

  useEffect(() => {
    setDuration(durationHint);
    setCurrent(0);
    setPlaying(false);
  }, [sessionId, durationHint, versionKey]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setCurrent(val);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
    }
  };

  return (
    <div className="flex items-center gap-2.5 rounded-2xl bg-[#F4F5F7] px-3 py-1.5 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.05)]">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />

      <button
        type="button"
        onClick={togglePlay}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#14151A] text-white transition hover:bg-[#2B2E39]"
        title={playing ? '暂停回放' : '回放本场录音'}
      >
        {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 translate-x-[0.5px]" />}
      </button>

      <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#8C93A3]" />

      <input
        type="range"
        min={0}
        max={Math.max(duration, 0.1)}
        step={0.1}
        value={Math.min(current, Math.max(duration, 0.1))}
        onChange={handleSeek}
        className="h-1 flex-1 cursor-pointer accent-[#14151A]"
      />

      <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[#525866]">
        {fmtSec(current)} / {fmtSec(duration)}
      </span>

      <a
        href={src}
        download
        className="rounded-full p-1 text-[#8C93A3] transition hover:bg-white hover:text-[#14151A]"
        title="下载 WAV 录音文件"
      >
        <Download className="h-3.5 w-3.5" />
      </a>
    </div>
  );
};
