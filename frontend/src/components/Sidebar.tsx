import React from 'react';
import {
  Sparkles,
  BookOpen,
  Briefcase,
  FolderOpen,
  FileEdit,
  Search,
  ChevronLeft,
  ChevronRight,
  Settings,
  Plus,
} from 'lucide-react';
import type { NavSection, SessionState, StatusBundle } from '../types';

interface Props {
  collapsed: boolean;
  activeNav: NavSection;
  session: SessionState;
  archivedCount: number;
  draftsCount: number;
  statusBundle: StatusBundle | null;
  isRecording: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onToggleCollapse: () => void;
  onSelectNav: (nav: NavSection) => void;
  onNewSession: () => void;
  onOpenSettings: () => void;
  onOpenContext: () => void;
}

export const Sidebar: React.FC<Props> = ({
  collapsed,
  activeNav,
  session,
  archivedCount,
  draftsCount,
  statusBundle,
  isRecording,
  searchQuery,
  onSearchChange,
  onToggleCollapse,
  onSelectNav,
  onNewSession,
  onOpenSettings,
  onOpenContext,
}) => {
  const fastModelLabel = statusBundle?.settings.llm_fast_model || '未配置模型';
  const llmReady = Boolean(statusBundle?.settings.llm_api_key_configured);
  const asrReady = Boolean(statusBundle?.asr_status.ready);
  const asrShortLabel =
    statusBundle?.settings.asr_provider === 'local_sherpa'
      ? asrReady
        ? '本地 ASR 就绪'
        : '本地 ASR 未就绪'
      : statusBundle?.settings.asr_provider === 'cloud_whisper'
        ? asrReady
          ? '云端 ASR 就绪'
          : '云端 ASR 未配置'
        : '文本调试模式';

  const isInterview = activeNav === 'interview' || session.mode === 'interview';
  const modePillLabel = isInterview ? '面试模式 · 使用中' : '课堂模式 · 使用中';

  const navItems: {
    id: NavSection;
    icon: React.ComponentType<{ className?: string; strokeWidth?: string | number }>;
    label: string;
    shortcut?: string;
    badge?: string | number | null;
  }[] = [
    { id: 'classroom', icon: BookOpen, label: '课堂模式', shortcut: '⌘1' },
    { id: 'interview', icon: Briefcase, label: '面试模式', badge: 'HUD' },
    { id: 'materials', icon: FolderOpen, label: '资料库', badge: archivedCount },
    { id: 'history', icon: FileEdit, label: '草稿箱', badge: draftsCount },
  ];

  return (
    <aside
      className={`flex shrink-0 flex-col justify-between border-r border-black/[0.06] bg-white p-3.5 transition-all duration-200 ${
        collapsed ? 'w-[64px] items-center px-2' : 'w-[220px]'
      }`}
    >
      <div className="w-full space-y-3.5">
        {/* Brand Row */}
        <div className={`app-drag flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1'}`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[11px] bg-[#14151A] text-white shadow-[0_2px_8px_rgba(17,19,24,0.22),inset_0_1px_0_rgba(255,255,255,0.2)]">
              <Sparkles className="h-4 w-4" strokeWidth={2} />
            </div>
            {!collapsed && (
              <div className="flex items-center gap-1.5">
                <span className="text-[14.5px] font-bold tracking-[-0.02em] text-[#14151A]">EchoMind</span>
                <span className="rounded-md bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#525866]">
                  AI
                </span>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              onClick={onToggleCollapse}
              className="app-no-drag rounded-full p-1 text-[#8C93A3] transition hover:bg-[#F3F4F6] hover:text-[#14151A]"
              title="折叠侧边栏"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Live Mode Pill */}
        <div
          className={`flex items-center justify-center gap-2 rounded-full font-medium transition ${
            isRecording
              ? 'em-live-pill'
              : 'bg-[#F4F5F7] text-[#374151] shadow-[inset_0_0_0_1px_rgba(15,23,42,0.05)]'
          } ${collapsed ? 'h-9 w-9 mx-auto' : 'w-full px-3 py-2 text-[11.5px]'}`}
          title={modePillLabel}
        >
          <span className="relative flex h-2 w-2 shrink-0">
            {isRecording && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                isRecording ? 'bg-emerald-500' : isInterview ? 'bg-indigo-500' : 'bg-[#0F5E59]'
              }`}
            />
          </span>
          {!collapsed && <span className="tracking-[-0.01em]">{modePillLabel}</span>}
        </div>

        {/* Search Input */}
        {!collapsed && (
          <div className="flex items-center gap-2 rounded-full bg-[#F4F5F7] px-3 py-1.5 text-xs text-[#525866] shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] transition focus-within:bg-white focus-within:shadow-[0_0_0_1.5px_#14151A]">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#8C93A3]" strokeWidth={1.8} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="检索资料或草稿..."
              className="w-full min-w-0 bg-transparent text-xs text-[#14151A] placeholder-[#98A2B3] focus:outline-none"
            />
            {searchQuery ? (
              <button
                onClick={() => onSearchChange('')}
                className="text-xs text-[#8C93A3] hover:text-[#14151A]"
              >
                ×
              </button>
            ) : (
              <kbd className="shrink-0 rounded-md bg-white px-1.5 py-0.5 font-mono text-[9.5px] text-[#8C93A3] shadow-2xs">
                ⌘K
              </kbd>
            )}
          </div>
        )}

        {/* Navigation Section */}
        <nav className="space-y-1 pt-2.5">
          {!collapsed && (
            <div className="px-2.5 pb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9CA3AF]">
              Workspace
            </div>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectNav(item.id)}
                className={`group flex w-full items-center rounded-xl transition-all duration-150 active:scale-[0.98] ${
                  collapsed ? 'h-9 w-9 justify-center mx-auto' : 'justify-between px-2.5 py-2 text-[12.5px]'
                } ${
                  isActive
                    ? 'bg-[#14151A] font-medium text-white shadow-[0_1px_0_rgba(255,255,255,0.16)_inset,0_6px_16px_-6px_rgba(17,19,24,0.45)]'
                    : 'text-[#525866] hover:bg-[#F4F5F7] hover:text-[#14151A]'
                }`}
                title={item.label}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`h-[15px] w-[15px] shrink-0 transition ${
                      isActive ? 'text-white' : 'text-[#8C93A3] group-hover:text-[#14151A]'
                    }`}
                    strokeWidth={1.8}
                  />
                  {!collapsed && <span>{item.label}</span>}
                </div>
                {!collapsed && item.badge !== undefined && item.badge !== null && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
                      isActive
                        ? 'bg-white/18 text-white'
                        : item.badge === 'HUD'
                          ? 'bg-[#ECFDF3] text-[#059669]'
                          : 'bg-[#F2F3F6] text-[#525866]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                {!collapsed && !item.badge && item.shortcut && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[9.5px] ${
                      isActive ? 'bg-white/15 text-white/80' : 'bg-[#F4F5F7] text-[#8C93A3]'
                    }`}
                  >
                    {item.shortcut}
                  </span>
                )}
              </button>
            );
          })}

          <button
            onClick={onNewSession}
            className={`group flex w-full items-center rounded-xl text-[#525866] transition hover:bg-[#F4F5F7] hover:text-[#14151A] active:scale-[0.98] ${
              collapsed ? 'h-9 w-9 justify-center mx-auto' : 'gap-2.5 px-2.5 py-2 text-[12.5px]'
            }`}
            title="新建会话"
          >
            <Plus className="h-[15px] w-[15px] shrink-0 text-[#8C93A3] group-hover:text-[#14151A]" strokeWidth={1.8} />
            {!collapsed && <span>新建会话</span>}
          </button>
        </nav>
      </div>

      {/* Bottom Engine Status Chip */}
      <div className="w-full space-y-1.5">
        {!collapsed ? (
          <button
            onClick={onOpenSettings}
            className="group w-full rounded-2xl bg-[#F6F7F9] p-3 text-left shadow-[inset_0_0_0_1px_rgba(15,23,42,0.05)] transition hover:bg-[#F0F2F5] active:scale-[0.98]"
            title="点击配置模型与语音引擎"
          >
            <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#14151A]">
              <span className="truncate">{llmReady ? fastModelLabel : '未配置 API Key'}</span>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  llmReady && asrReady
                    ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]'
                    : 'bg-amber-400'
                }`}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[10.5px] text-[#667085]">
              <span className="truncate">{asrShortLabel}</span>
              <Settings
                className="h-3.5 w-3.5 shrink-0 text-[#8C93A3] transition group-hover:rotate-45 group-hover:text-[#14151A]"
                strokeWidth={1.75}
              />
            </div>
          </button>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            <button
              onClick={onOpenSettings}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4F5F7] text-[#525866] transition hover:bg-[#EAECEF] hover:text-[#14151A]"
              title="设置"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <button
              onClick={onToggleCollapse}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-[#8C93A3] hover:bg-[#F4F5F7] hover:text-[#14151A]"
              title="展开侧边栏"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
