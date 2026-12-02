import React, { useState } from 'react';
import {
  Sparkles,
  Search,
  Plus,
  Settings,
  X,
  Minus,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { NavSection, StatusBundle } from '../types';

interface Props {
  activeNav: NavSection;
  archivedCount: number;
  draftsCount: number;
  statusBundle: StatusBundle | null;
  isRecording: boolean;
  isMaximized: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectNav: (nav: NavSection) => void;
  onNewSession: () => void;
  onOpenSettings: () => void;
}

/**
 * Two-Row Frameless Desktop Top Chrome (P2 Reference Layout):
 *  - Row 1 (32px draggable titlebar): ONLY top-left macOS traffic lights + spacious empty drag area
 *  - Row 2 (50px app navigation bar): EchoMind brand | Center pill tabs | Right circular utility buttons
 */
export const TopNavBar: React.FC<Props> = ({
  activeNav,
  archivedCount,
  draftsCount,
  statusBundle,
  isRecording,
  isMaximized,
  searchQuery,
  onSearchChange,
  onSelectNav,
  onNewSession,
  onOpenSettings,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);

  const isDesktop = Boolean(window.electronAPI?.isDesktop);
  const fastModelLabel = statusBundle?.settings.llm_fast_model || '未配置';
  const llmReady = Boolean(statusBundle?.settings.llm_api_key_configured);
  const asrReady = Boolean(statusBundle?.asr_status.ready);

  const navItems: {
    id: NavSection;
    label: string;
    badge?: string | number | null;
  }[] = [
    { id: 'classroom', label: '课堂模式' },
    { id: 'interview', label: '面试模式', badge: 'HUD' },
    { id: 'materials', label: '资料库', badge: archivedCount },
    { id: 'history', label: '草稿箱', badge: draftsCount },
  ];

  const handleClose = () => {
    if (window.electronAPI?.closeWindow) {
      window.electronAPI.closeWindow();
    } else {
      window.close();
    }
  };

  const handleMinimize = () => {
    window.electronAPI?.minimizeWindow?.();
  };

  const handleToggleMaximize = () => {
    window.electronAPI?.toggleMaximizeWindow?.();
  };

  return (
    <div className="shrink-0 select-none border-b border-black/[0.06] bg-white">
      {/* Row 1: Pure Draggable Window Titlebar (Left Traffic Lights + Clean Empty Drag Strip) */}
      <div
        onDoubleClick={isDesktop ? handleToggleMaximize : undefined}
        className="app-drag flex h-[32px] items-center justify-between border-b border-black/[0.04] bg-[#FAFBFD] px-3.5"
      >
        <div className="app-no-drag group flex items-center gap-2" title="窗口控制">
          <button
            type="button"
            onClick={handleClose}
            className="flex h-3 w-3 cursor-pointer items-center justify-center rounded-full bg-[#FF5F57] shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.12)] transition hover:brightness-95 active:scale-90"
            title="关闭软件"
          >
            <X className="h-2 w-2 text-[#6B0F0A] opacity-0 transition group-hover:opacity-100" strokeWidth={3} />
          </button>
          <button
            type="button"
            onClick={handleMinimize}
            className="flex h-3 w-3 cursor-pointer items-center justify-center rounded-full bg-[#FEBC2E] shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.12)] transition hover:brightness-95 active:scale-90"
            title="最小化"
          >
            <Minus className="h-2 w-2 text-[#7A4D00] opacity-0 transition group-hover:opacity-100" strokeWidth={3} />
          </button>
          <button
            type="button"
            onClick={handleToggleMaximize}
            className="flex h-3 w-3 cursor-pointer items-center justify-center rounded-full bg-[#28C840] shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.12)] transition hover:brightness-95 active:scale-90"
            title={isMaximized ? '还原窗口' : '最大化'}
          >
            {isMaximized ? (
              <Minimize2
                className="h-[7px] w-[7px] text-[#0A5316] opacity-0 transition group-hover:opacity-100"
                strokeWidth={3}
              />
            ) : (
              <Maximize2
                className="h-[7px] w-[7px] text-[#0A5316] opacity-0 transition group-hover:opacity-100"
                strokeWidth={3}
              />
            )}
          </button>
        </div>
        <div className="flex-1" />
      </div>

      {/* Row 2: App Brand + Dead-Center P2 Pill Tabs + Right Circular Utility Buttons */}
      <header className="app-no-drag grid h-[50px] grid-cols-[1fr_auto_1fr] items-center gap-4 bg-white px-4">
        {/* Left: EchoMind Brand */}
        <div className="flex items-center justify-self-start gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-[10px] bg-[#14151A] text-white shadow-[0_2px_6px_rgba(17,19,24,0.22),inset_0_1px_0_rgba(255,255,255,0.22)]">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2.1} />
          </div>
          <span className="text-[14.5px] font-bold tracking-[-0.025em] text-[#14151A]">
            EchoMind
          </span>
          {isRecording && (
            <span className="em-live-pill inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              收音中
            </span>
          )}
        </div>

        {/* Center: P2-Style Horizontal Pill Tabs (Dead-Centered with Bottom Dock) */}
        <nav className="flex items-center justify-self-center gap-1 rounded-full bg-[#F5F6F8] p-1 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.045)]">
          {navItems.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] transition-all duration-150 active:scale-[0.97] ${
                  isActive
                    ? 'bg-[#14151A] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_4px_12px_-4px_rgba(17,19,24,0.45)]'
                    : 'font-medium text-[#525866] hover:bg-white/80 hover:text-[#14151A]'
                }`}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge !== null && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono text-[9.5px] font-semibold tabular-nums ${
                      isActive
                        ? 'bg-white/18 text-white'
                        : item.badge === 'HUD'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-black/[0.06] text-[#667085]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: P2 Circular Utility Action Cluster */}
        <div className="flex items-center justify-self-end gap-2">
          {searchOpen || searchQuery ? (
            <div className="flex items-center gap-1.5 rounded-full bg-[#F4F5F7] px-3 py-1.5 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#8C93A3]" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onBlur={() => {
                  if (!searchQuery.trim()) setSearchOpen(false);
                }}
                placeholder="搜索资料/草稿..."
                className="w-32 bg-transparent text-xs text-[#14151A] placeholder-[#98A2B3] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  setSearchOpen(false);
                }}
                className="text-[#8C93A3] hover:text-[#14151A]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="em-btn em-btn-soft h-8 w-8 p-0 text-[#525866]"
              title="搜索资料库与草稿"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.9} />
            </button>
          )}

          <button
            type="button"
            onClick={onNewSession}
            className="em-btn em-btn-soft h-8 w-8 p-0 text-[#525866]"
            title="新建会话"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="em-btn em-btn-soft h-8 gap-1.5 px-3 text-[11.5px] text-[#374151]"
            title="配置模型与语音引擎"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                llmReady && asrReady
                  ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.65)]'
                  : 'bg-amber-400'
              }`}
            />
            <span className="max-w-[92px] truncate font-medium">
              {llmReady ? fastModelLabel : '未配置'}
            </span>
            <Settings className="h-3.5 w-3.5 text-[#8C93A3]" strokeWidth={1.8} />
          </button>
        </div>
      </header>
    </div>
  );
};
