import React, { useEffect, useRef, useState } from 'react';
import { Lock, X, Check } from 'lucide-react';
import { api } from '../lib/api';

interface Props {
  sessionId: string;
}

/**
 * Independent, small, freely draggable & resizable truly transparent Liquid-Glass Memo window.
 * Loaded in Electron via `/?view=memo&sessionId=...` without mounting MainApp hooks.
 */
export const FloatingMemoWindow: React.FC<Props> = ({ sessionId }) => {
  const [memo, setMemo] = useState('');
  const [opacity, setOpacity] = useState(0.36);
  const [saved, setSaved] = useState(false);
  const resizeRef = useRef<{ startX: number; startY: number; startW: number; startH: number } | null>(
    null,
  );

  useEffect(() => {
    document.documentElement.classList.add('mode-overlay');
    document.body.classList.remove('mode-classroom');
    document.body.classList.add('mode-overlay');
    if (!sessionId) return;
    api
      .getSession(sessionId)
      .then((s) => setMemo(s.private_memo || ''))
      .catch(() => {});
  }, [sessionId]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!resizeRef.current) return;
      const newW = resizeRef.current.startW + (e.screenX - resizeRef.current.startX);
      const newH = resizeRef.current.startH + (e.screenY - resizeRef.current.startY);
      window.electronAPI?.resizeMemoWindow?.(newW, newH);
    };
    const onUp = () => {
      resizeRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const handleSave = async (val: string) => {
    if (!sessionId) return;
    try {
      await api.updateMemo(sessionId, val);
      setSaved(true);
      setTimeout(() => setSaved(false), 1400);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex h-screen w-full bg-transparent p-1">
      <div
        className="em-glass-dark-text relative flex h-full w-full flex-col overflow-hidden rounded-[20px] text-white"
        style={{
          backgroundColor: `rgba(10, 14, 22, ${opacity})`,
          backgroundImage:
            'linear-gradient(145deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.02) 45%, rgba(255,255,255,0.07) 100%)',
          boxShadow:
            'inset 0 1px 1px rgba(255,255,255,0.42), inset 0 -1px 1px rgba(255,255,255,0.12), 0 0 0 1px rgba(255,255,255,0.18)',
        }}
      >
        <header className="app-drag flex shrink-0 items-center justify-between border-b border-white/15 px-3 py-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Lock className="h-3.5 w-3.5 text-emerald-300" />
            <span>个人私密备忘录</span>
            {saved && <Check className="h-3 w-3 text-emerald-400" />}
          </div>
          <div className="app-no-drag flex items-center gap-1.5">
            <input
              type="range"
              min={0.12}
              max={0.9}
              step={0.02}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              className="w-12 accent-emerald-400"
              title={`备忘录玻璃透明度 ${Math.round(opacity * 100)}%`}
            />
            <button
              type="button"
              onClick={() => window.electronAPI?.closeMemoWindow()}
              className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
              title="关闭备忘录"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </header>

        <textarea
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          onBlur={() => handleSave(memo)}
          placeholder="在此查看或补充你的个人备忘（项目细节、项目流程、个人故事细节、反问清单...）"
          className="app-no-drag flex-1 resize-none bg-transparent p-3 text-xs leading-[1.8] text-white placeholder-white/55 focus:outline-none"
        />

        {/* Bottom-Right Interactive Resize Grip */}
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            resizeRef.current = {
              startX: e.screenX,
              startY: e.screenY,
              startW: window.outerWidth || 300,
              startH: window.outerHeight || 360,
            };
          }}
          className="app-no-drag absolute right-1 bottom-1 flex h-4 w-4 cursor-nwse-resize items-end justify-end p-0.5 opacity-60 transition hover:opacity-100"
          title="拖动调整备忘录窗口大小"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <path d="M9 1L1 9M9 5L5 9" stroke="white" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
};
