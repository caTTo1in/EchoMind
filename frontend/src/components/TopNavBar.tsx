import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Search,
  Plus,
  Settings,
  X,
  Minus,
  Maximize2,
  Minimize2,
  Loader2,
  FileText,
} from 'lucide-react';
import { api } from '../lib/api';
import type { NavSection, SearchHit, StatusBundle } from '../types';

interface Props {
  activeNav: NavSection;
  archivedCount: number;
  draftsCount: number;
  statusBundle: StatusBundle | null;
  isRecording: boolean;
  isMaximized: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectSearchHit?: (hit: SearchHit) => void;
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
  onSelectSearchHit,
  onSelectNav,
  onNewSession,
  onOpenSettings,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchHits([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.searchSessions(q, 12);
        if (!cancelled) setSearchHits(res.results || []);
      } catch {
        if (!cancelled) setSearchHits([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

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
          <div ref={searchWrapRef} className="relative">
            {searchOpen || searchQuery ? (
              <div className="flex items-center gap-1.5 rounded-full bg-[#F4F5F7] px-3 py-1.5 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.08)]">
                {searching ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#4F46E5]" />
                ) : (
                  <Search className="h-3.5 w-3.5 shrink-0 text-[#8C93A3]" />
                )}
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchOpen(true);
                    onSearchChange(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setSearchOpen(false);
                    }
                  }}
                  placeholder="全局搜听写/笔记/课件..."
                  className="w-40 bg-transparent text-xs text-[#14151A] placeholder-[#98A2B3] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    setSearchHits([]);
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
                title="跨会话全文搜索（听写、笔记、纪要、课件）"
              >
                <Search className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>
            )}

            {/* Global Full-Text Search Dropdown */}
            {searchOpen && searchQuery.trim() && (
              <div className="absolute top-10 right-0 z-50 w-[360px] overflow-hidden rounded-2xl border border-black/[0.08] bg-white shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)]">
                <div className="flex items-center justify-between border-b border-black/[0.05] bg-[#FAFBFD] px-3.5 py-2 text-[10.5px] font-medium text-[#6B7280]">
                  <span>跨会话全文检索</span>
                  <span>{searching ? '检索中...' : `${searchHits.length} 条命中`}</span>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-black/[0.04]">
                  {!searching && searchHits.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-[#98A2B3]">
                      未在任何会话的听写、笔记、纪要或课件中找到 “{searchQuery.trim()}”
                    </div>
                  ) : (
                    searchHits.map((hit) => (
                      <button
                        key={hit.session_id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          onSelectSearchHit?.(hit);
                        }}
                        className="flex w-full cursor-pointer flex-col gap-1 px-3.5 py-2.5 text-left transition hover:bg-[#F5F7FA]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[#14151A]">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
                            <span className="truncate">{hit.title}</span>
                          </span>
                          <span className="shrink-0 rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[9.5px] font-medium text-[#4F46E5]">
                            {hit.match_field}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-[11px] leading-relaxed text-[#525866]">
                          {hit.snippet}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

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
