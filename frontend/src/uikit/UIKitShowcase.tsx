import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  BookOpen,
  Briefcase,
  Mic,
  MonitorSpeaker,
  FileText,
  FolderOpen,
  Settings,
  Search,
  ChevronLeft,
  ChevronRight,
  MessageSquareWarning,
  CheckCircle2,
  Clock,
  Sliders,
  ArrowLeft,
  Maximize2,
  Minimize2,
  Eye,
  MoreHorizontal,
  Plus,
  Layers,
  Pin,
  Download,
  Zap,
} from 'lucide-react';
import './tokens.css';

interface Props {
  onBackToApp: () => void;
}

const WAVE_BARS = [24, 48, 36, 68, 92, 54, 78, 42, 86, 60, 32, 74, 96, 52, 38, 64, 46, 28, 58, 82, 44, 30, 50, 34];

const STREAM_DEMO_FULL = '那么同学们思考一下，如果市场中存在严重的信息不对称，有效市场假说还成立吗？';

export const UIKitShowcase: React.FC<Props> = ({ onBackToApp }) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeNav, setActiveNav] = useState('classroom');
  const [activeTab, setActiveTab] = useState<'all' | 'answers' | 'critiques'>('all');

  // Interactive HUD / Mini-window preview state
  const [hudOpacity, setHudOpacity] = useState(0.8);
  const [hudTheme, setHudTheme] = useState<'light' | 'dark'>('light');
  const [miniMode, setMiniMode] = useState<'course' | 'interview'>('interview');

  // Animated word-by-word streaming demo
  const [streamIdx, setStreamIdx] = useState(14);
  useEffect(() => {
    const timer = setInterval(() => {
      setStreamIdx((prev) => (prev >= STREAM_DEMO_FULL.length ? 8 : prev + 1));
    }, 150);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="uikit-root min-h-screen w-full overflow-y-auto pb-16">
      {/* Sticky Top Review Header */}
      <header className="sticky top-0 z-30 border-b border-[#E8EAEF] bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToApp}
              className="flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#111318] shadow-2xs hover:bg-[#F5F6F8] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>返回当前工具</span>
            </button>
            <div className="h-4 w-px bg-[#E5E7EB]" />
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#111318] text-white">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <div>
                <h1 className="text-sm font-semibold tracking-tight text-[#111318]">
                  EchoMind UI Design System · 组件库预览
                </h1>
                <p className="text-[11px] text-[#8A92A4]">
                  参考现代极简浅色 SaaS 风格（高留白 · 柔灰画布 · 墨黑胶囊导航 · 淡彩语义卡片 · 磨砂悬浮小窗）
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-full bg-[#ECFDF3] px-2.5 py-1 font-medium text-[#059669]">
              v1.0 设计提案
            </span>
            <span className="hidden rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1 text-[#525866] sm:inline-block">
              确认风格后将一键应用至全站
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-10 px-6 pt-8">
        {/* ================= SECTION 1: COLOR & TYPOGRAPHY TOKENS ================= */}
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5E59]">
                01 · Foundations
              </span>
              <h2 className="text-lg font-semibold tracking-tight text-[#111318]">
                色彩体系与表面层级
              </h2>
            </div>
            <span className="text-xs text-[#8A92A4]">低饱和柔灰底 + 纯白卡片 + 墨黑/深松绿/AI淡紫点缀</span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {[
              { name: '柔灰画布', hex: '#F5F6F8', bg: '#F5F6F8', dark: false },
              { name: '纯白卡片', hex: '#FFFFFF', bg: '#FFFFFF', dark: false },
              { name: '墨黑主色', hex: '#111318', bg: '#111318', dark: true },
              { name: '深松石绿', hex: '#0F5E59', bg: '#0F5E59', dark: true },
              { name: 'AI 渐光蓝紫', hex: '#60A5FA→#A78BFA', bg: 'linear-gradient(135deg,#60A5FA,#A78BFA)', dark: true },
              { name: '应答薄荷', hex: '#ECFDF3', bg: '#ECFDF3', dark: false, fg: '#059669' },
              { name: '质疑暖杏', hex: '#FEF7E6', bg: '#FEF7E6', dark: false, fg: '#C27803' },
              { name: '课堂淡靛', hex: '#EEF2FF', bg: '#EEF2FF', dark: false, fg: '#4F46E5' },
            ].map((swatch) => (
              <div key={swatch.name} className="em-card overflow-hidden p-2">
                <div
                  className="mb-2 flex h-12 items-end rounded-xl border border-black/5 p-2"
                  style={{ background: swatch.bg }}
                >
                  <span
                    className="text-[10px] font-mono font-medium"
                    style={{ color: swatch.fg || (swatch.dark ? '#FFFFFF' : '#525866') }}
                  >
                    {swatch.hex}
                  </span>
                </div>
                <div className="px-0.5 text-xs font-medium text-[#111318]">{swatch.name}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ================= SECTION 2: NAVIGATION & DASHBOARD SHELL ================= */}
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5E59]">
                02 · Navigation & Workspace Shell
              </span>
              <h2 className="text-lg font-semibold tracking-tight text-[#111318]">
                可折叠双态侧边栏 + 课堂主工作台预览
              </h2>
            </div>
            <button
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#111318] hover:bg-[#F5F6F8]"
            >
              {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
              <span>{sidebarCollapsed ? '展开侧边栏' : '折叠为极简图标栏'}</span>
            </button>
          </div>

          {/* Interactive SaaS Shell Frame */}
          <div className="overflow-hidden rounded-[22px] border border-[#E2E5EC] bg-white shadow-[0_14px_40px_rgba(15,23,42,0.06)]">
            <div className="flex min-h-[540px]">
              {/* Left Sidebar (Inspired by Reference Images 2 & 4) */}
              <aside
                className={`flex shrink-0 flex-col justify-between border-r border-[#EAECEF] bg-[#F4F5F7] p-3 transition-all duration-200 ${
                  sidebarCollapsed ? 'w-[68px] items-center' : 'w-[244px]'
                }`}
              >
                <div className="space-y-4 w-full">
                  {/* Brand Row */}
                  <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'}`}>
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#111318] text-white shadow-xs">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      {!sidebarCollapsed && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold tracking-tight text-[#111318]">EchoMind</span>
                          <span className="rounded-md bg-[#FEF7E6] px-1.5 py-0.5 text-[10px] font-semibold text-[#C27803]">
                            Agent
                          </span>
                        </div>
                      )}
                    </div>
                    {!sidebarCollapsed && (
                      <button
                        onClick={() => setSidebarCollapsed(true)}
                        className="rounded-lg p-1 text-[#8A92A4] hover:bg-white hover:text-[#111318]"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* AI Copilot Highlight Pill (Image 3 signature) */}
                  <button
                    className={`em-ai-pill flex items-center justify-center gap-2 rounded-xl font-medium transition hover:opacity-95 ${
                      sidebarCollapsed ? 'h-10 w-10 mx-auto' : 'w-full px-3.5 py-2.5 text-xs'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    {!sidebarCollapsed && <span>AI 实时副驾驶 · 运行中</span>}
                  </button>

                  {/* Search Input */}
                  {!sidebarCollapsed && (
                    <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#8A92A4]">
                      <div className="flex items-center gap-1.5">
                        <Search className="h-3.5 w-3.5" />
                        <span>快速检索课堂记录...</span>
                      </div>
                      <kbd className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-medium text-[#6B7280]">
                        ⌘K
                      </kbd>
                    </div>
                  )}

                  {/* Main Nav Items */}
                  <nav className="space-y-1">
                    {!sidebarCollapsed && (
                      <div className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                        工作模式
                      </div>
                    )}
                    {[
                      { id: 'classroom', icon: BookOpen, label: '课堂模式', shortcut: '⌘1', badge: null },
                      { id: 'interview', icon: Briefcase, label: '面试透明小窗', shortcut: '⌘2', badge: 'HUD' },
                      { id: 'docs', icon: FolderOpen, label: '资料与简历库', shortcut: null, badge: '3' },
                      { id: 'reports', icon: FileText, label: '历史复盘报告', shortcut: null, badge: '12' },
                    ].map((item) => {
                      const Icon = item.icon;
                      const isActive = activeNav === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => setActiveNav(item.id)}
                          className={`flex w-full items-center rounded-full transition ${
                            sidebarCollapsed ? 'h-10 w-10 justify-center mx-auto' : 'justify-between px-3 py-2 text-xs'
                          } ${
                            isActive
                              ? 'bg-[#111318] font-medium text-white shadow-sm'
                              : 'text-[#525866] hover:bg-white/80 hover:text-[#111318]'
                          }`}
                          title={item.label}
                        >
                          <div className="flex items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0" />
                            {!sidebarCollapsed && <span>{item.label}</span>}
                          </div>
                          {!sidebarCollapsed && item.badge && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : item.badge === 'HUD'
                                    ? 'bg-[#E6F4F1] text-[#0F5E59]'
                                    : 'bg-[#111318] text-white'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                          {!sidebarCollapsed && !item.badge && item.shortcut && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] ${
                                isActive ? 'bg-white/15 text-white/85' : 'bg-[#EAECEF] text-[#6B7280]'
                              }`}
                            >
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </nav>

                  {/* Active Session Tree (Image 2 signature) */}
                  {!sidebarCollapsed && (
                    <div className="space-y-1 pt-1">
                      <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                        当前资料上下文
                      </div>
                      <div className="ml-3 space-y-1 border-l border-[#DDE1E8] pl-3">
                        <div className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#111318] shadow-2xs">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#0F5E59]" />
                          <span className="truncate">宏观经济学第3章.pptx</span>
                        </div>
                        <div className="flex items-center gap-2 px-3 py-1 text-xs text-[#6B7280] hover:text-[#111318]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#CBD5E1]" />
                          <span className="truncate">高并发后端JD.pdf</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Engine Status Card (Image 3 bottom card) */}
                {!sidebarCollapsed ? (
                  <div className="rounded-2xl border border-[#DCEAE6] bg-gradient-to-br from-[#EDF8F5] to-white p-3">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#0F5E59]">
                      <span>DeepSeek + 本地ASR</span>
                      <span className="flex h-2 w-2 rounded-full bg-[#10B981]" />
                    </div>
                    <p className="mt-1 text-[10px] text-[#525866]">SenseVoice 就绪 · 零语音费用</p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#D7ECE6]">
                      <div className="h-full w-4/5 rounded-full bg-[#0F5E59]" />
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setSidebarCollapsed(false)}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#525866] shadow-2xs hover:text-[#111318]"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                )}
              </aside>

              {/* Main Content Canvas */}
              <div className="flex-1 bg-[#FAFBFD] p-5 space-y-4">
                {/* Top Sub-Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#8A92A4]">
                      <span>课堂模式</span>
                      <span>/</span>
                      <span className="font-medium text-[#111318]">金融市场与有效市场假说</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button className="flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#111318] shadow-2xs hover:bg-[#F5F6F8]">
                      <Pin className="h-3.5 w-3.5 text-[#0F5E59]" />
                      <span>弹出网课小窗</span>
                    </button>
                    <button className="flex items-center gap-1.5 rounded-full bg-[#0F5E59] px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-[#0D4E4A]">
                      <Mic className="h-3.5 w-3.5" />
                      <span>正在双轨收音</span>
                    </button>
                    <button className="flex items-center gap-1.5 rounded-full bg-[#111318] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#262A33]">
                      <Download className="h-3.5 w-3.5" />
                      <span>结束并总结</span>
                    </button>
                  </div>
                </div>

                {/* AI Suggestion Banner (Image 3 Signature) */}
                <div className="em-ai-banner flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5">
                  <div className="flex items-center gap-2.5 text-xs">
                    <span className="flex items-center gap-1 font-semibold text-[#4F46E5]">
                      <Sparkles className="h-3.5 w-3.5" />
                      AI 实时洞察
                    </span>
                    <span className="text-[#374151]">
                      已识别到 <strong>1 个老师真提问</strong> 与 <strong>1 处隐含前提争议</strong>，实时要点记忆已同步更新至第 18 分钟。
                    </span>
                  </div>
                  <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#6366F1]">
                    延迟 1.2s
                  </span>
                </div>

                {/* Top Metric / Waveform Strip (Image 1 & 3 inspired) */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="em-card p-3.5">
                    <div className="flex items-center justify-between text-xs text-[#6B7280]">
                      <span>实时声纹活跃度</span>
                      <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-semibold text-[#059669]">
                        双轨分离
                      </span>
                    </div>
                    <div className="mt-2.5 flex h-9 items-end gap-[3px]">
                      {WAVE_BARS.map((h, i) => (
                        <div
                          key={i}
                          className="flex-1 rounded-full transition-all"
                          style={{
                            height: `${h}%`,
                            backgroundColor: i % 4 === 0 ? '#0F5E59' : i % 3 === 0 ? '#94A3B8' : '#CBD5E1',
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="em-card p-3.5">
                    <div className="flex items-center justify-between text-xs text-[#6B7280]">
                      <span>本场提问应答</span>
                      <MoreHorizontal className="h-4 w-4 text-[#9CA3AF]" />
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="text-2xl font-bold tracking-tight text-[#111318]">04</span>
                      <span className="rounded-md bg-[#ECFDF3] px-1.5 py-0.5 text-[10px] font-semibold text-[#059669]">
                        已过滤 7 次反问
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#8A92A4]">平均首字响应 0.9 秒</p>
                  </div>

                  <div className="em-card p-3.5">
                    <div className="flex items-center justify-between text-xs text-[#6B7280]">
                      <span>争议点主动质疑</span>
                      <MoreHorizontal className="h-4 w-4 text-[#9CA3AF]" />
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="text-2xl font-bold tracking-tight text-[#111318]">02</span>
                      <span className="rounded-md bg-[#FEF7E6] px-1.5 py-0.5 text-[10px] font-semibold text-[#C27803]">
                        可举手追问
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#8A92A4]">基于课件上下文自动交叉校验</p>
                  </div>
                </div>

                {/* Split Content: Streaming Transcript + Answer & Critique Cards */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Word-by-Word Streaming Transcript Card */}
                  <div className="em-card flex flex-col p-4 lg:col-span-5">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" />
                        <span className="text-xs font-semibold text-[#111318]">逐字实时听写流（效果预览）</span>
                      </div>
                      <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10px] text-[#525866]">
                        Streaming ASR
                      </span>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div className="rounded-xl border border-[#EAECEF] bg-[#FAFBFD] p-3">
                        <div className="mb-1 flex items-center justify-between text-[10px]">
                          <span className="font-semibold text-[#0F5E59]">老师 · 已定稿</span>
                          <span className="text-[#9CA3AF]">10:14:22</span>
                        </div>
                        <p className="leading-relaxed text-[#374151]">
                          传统有效市场假说假设所有投资者都是完全理性的，并且信息获取成本为零。
                        </p>
                      </div>

                      {/* Live Word-by-Word Interim Preview */}
                      <div className="rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/50 p-3">
                        <div className="mb-1 flex items-center justify-between text-[10px]">
                          <span className="flex items-center gap-1 font-semibold text-[#4F46E5]">
                            <Zap className="h-3 w-3" />
                            老师 · 正在逐字转写
                          </span>
                          <span className="text-[#6366F1]">实时流</span>
                        </div>
                        <p className="leading-relaxed text-[#111318]">
                          {STREAM_DEMO_FULL.slice(0, streamIdx)}
                          <span className="ml-0.5 inline-block h-3.5 w-0.5 animate-pulse bg-[#4F46E5] align-middle" />
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Real-Time Answer & Active Critique Cards */}
                  <div className="em-card flex flex-col p-4 lg:col-span-7">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-1 rounded-full bg-[#F3F4F6] p-1 text-[11px]">
                        {[
                          { id: 'all', label: '全部洞察' },
                          { id: 'answers', label: '实时应答' },
                          { id: 'critiques', label: '争议质疑' },
                        ].map((t) => (
                          <button
                            key={t.id}
                            onClick={() => setActiveTab(t.id as typeof activeTab)}
                            className={`rounded-full px-3 py-1 font-medium transition ${
                              activeTab === t.id
                                ? 'bg-white text-[#111318] shadow-2xs'
                                : 'text-[#6B7280] hover:text-[#111318]'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] text-[#8A92A4]">DeepSeek 流式推送</span>
                    </div>

                    <div className="space-y-3">
                      {(activeTab === 'all' || activeTab === 'answers') && (
                        <div className="rounded-2xl border border-[#D1FAE5] bg-[#ECFDF3]/60 p-3.5">
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#059669] shadow-2xs">
                              <CheckCircle2 className="h-3 w-3" />
                              实时应答
                            </span>
                            <span className="text-[10px] text-[#059669]">已关联课件第 3 章</span>
                          </div>
                          <h4 className="text-xs font-semibold text-[#111318]">
                            信息不对称严重时，有效市场假说还成立吗？
                          </h4>
                          <p className="mt-1.5 text-xs leading-relaxed text-[#374151]">
                            <strong className="text-[#111318]">核心结论：</strong>强式有效市场假说不再成立，通常退化为弱式或半强式有效。
                          </p>
                          <ul className="mt-1.5 space-y-1 text-xs text-[#4B5563]">
                            <li>• 内部信息持有者可获得持续超额收益，违背“价格反映全部信息”假设。</li>
                            <li>• 逆向选择与信息成本会导致定价延迟（参考格罗斯曼-斯蒂格利茨悖论）。</li>
                          </ul>
                        </div>
                      )}

                      {(activeTab === 'all' || activeTab === 'critiques') && (
                        <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF7E6]/75 p-3.5">
                          <div className="mb-1.5 flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#C27803] shadow-2xs">
                              <MessageSquareWarning className="h-3 w-3" />
                              主动质疑 · 值得提问
                            </span>
                            <span className="text-xs font-semibold text-[#111318]">隐含“零摩擦与完全套利”前提</span>
                          </div>
                          <p className="text-xs leading-relaxed text-[#4B5563]">
                            老师默认非理性偏差会被套利者迅速抹平，但现实中存在做空限制与套利风险（Shleifer & Vishny 有限套利理论）。
                          </p>
                          <div className="mt-2 rounded-xl border border-[#F5D08A]/60 bg-white/90 px-3 py-2 text-xs text-[#92400E]">
                            <strong>建议举手提问：</strong>“老师，在现实市场存在做空限制和流动性约束时，套利机制是不是无法完全消除定价偏差？”
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================= SECTION 3: FLOATING MINI-WINDOW & INTERVIEW HUD ================= */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5E59]">
                03 · Floating Mini-Window & Interview Transparent Overlay
              </span>
              <h2 className="text-lg font-semibold tracking-tight text-[#111318]">
                网课悬浮小窗 & 面试透明小窗（实景模拟可交互）
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-full border border-[#E5E7EB] bg-white p-1 text-xs">
                <button
                  onClick={() => setMiniMode('interview')}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    miniMode === 'interview' ? 'bg-[#111318] text-white' : 'text-[#525866]'
                  }`}
                >
                  面试透明小窗
                </button>
                <button
                  onClick={() => setMiniMode('course')}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    miniMode === 'course' ? 'bg-[#111318] text-white' : 'text-[#525866]'
                  }`}
                >
                  网课角落小窗
                </button>
              </div>

              <div className="flex rounded-full border border-[#E5E7EB] bg-white p-1 text-xs">
                <button
                  onClick={() => setHudTheme('light')}
                  className={`rounded-full px-2.5 py-1 font-medium transition ${
                    hudTheme === 'light' ? 'bg-[#EEF2FF] text-[#4F46E5]' : 'text-[#525866]'
                  }`}
                >
                  浅色磨砂
                </button>
                <button
                  onClick={() => setHudTheme('dark')}
                  className={`rounded-full px-2.5 py-1 font-medium transition ${
                    hudTheme === 'dark' ? 'bg-[#111318] text-white' : 'text-[#525866]'
                  }`}
                >
                  深色磨砂
                </button>
              </div>

              <label className="flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs text-[#525866]">
                <Sliders className="h-3.5 w-3.5 text-[#0F5E59]" />
                <span>透明度 {Math.round(hudOpacity * 100)}%</span>
                <input
                  type="range"
                  min={0.35}
                  max={0.96}
                  step={0.02}
                  value={hudOpacity}
                  onChange={(e) => setHudOpacity(Number(e.target.value))}
                  className="w-20 accent-[#111318]"
                />
              </label>
            </div>
          </div>

          {/* Simulated Full-Screen Video Course / Interview Backdrop */}
          <div className="relative flex min-h-[430px] items-center justify-end overflow-hidden rounded-[22px] border border-[#DCE1EA] bg-gradient-to-br from-[#1E293B] via-[#334155] to-[#0F172A] p-6">
            {/* Fake Fullscreen Software Backdrop */}
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-6 opacity-45">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <span className="ml-2 font-medium">
                    {miniMode === 'interview'
                      ? '腾讯会议 / 飞书视频面试（全屏模拟背景 · 无需切屏）'
                      : '全屏线上网课播放窗口（PPT / 老师画面模拟背景）'}
                  </span>
                </div>
                <span className="font-mono">00:24:18</span>
              </div>

              <div className="max-w-md space-y-2 text-slate-200">
                <div className="text-xl font-bold">
                  {miniMode === 'interview' ? '视频面试主画面区' : '第 4 讲：分布式事务与最终一致性'}
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {miniMode === 'interview'
                    ? '左侧为面试官视频与共享白板区，EchoMind 透明小窗悬浮固定在右上/右侧角落，视线微移即可扫读关键词，全程不切屏。'
                    : '网课全屏最大化播放，EchoMind 迷你小窗停靠在画面一角，实时出字、出答案，需要时可一键还原大窗口查看完整笔记。'}
                </p>
              </div>

              <div className="flex gap-2">
                <div className="h-8 w-24 rounded-full bg-white/10" />
                <div className="h-8 w-24 rounded-full bg-white/10" />
              </div>
            </div>

            {/* Actual Translucent Floating Overlay Widget */}
            <div
              className={`relative z-10 w-full max-w-[390px] overflow-hidden rounded-2xl border backdrop-blur-2xl transition-all shadow-[0_24px_60px_rgba(0,0,0,0.28)] ${
                hudTheme === 'light'
                  ? 'border-white/70 text-[#111318]'
                  : 'border-white/15 text-slate-100'
              }`}
              style={{
                backgroundColor:
                  hudTheme === 'light'
                    ? `rgba(255, 255, 255, ${hudOpacity})`
                    : `rgba(17, 19, 24, ${hudOpacity})`,
              }}
            >
              {/* Floating Window Draggable Header */}
              <div
                className={`flex items-center justify-between border-b px-3.5 py-2.5 ${
                  hudTheme === 'light' ? 'border-black/6' : 'border-white/10'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" />
                  <span className="text-xs font-semibold">
                    {miniMode === 'interview' ? 'EchoMind · 面试透明小窗' : 'EchoMind · 网课迷你窗'}
                  </span>
                  {miniMode === 'interview' && (
                    <span className="rounded-full bg-[#ECFDF3] px-1.5 py-0.5 text-[10px] font-semibold text-[#059669]">
                      JD+简历 ✓
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 opacity-75">
                  <span className="rounded bg-black/5 px-1.5 py-0.5 text-[10px]">Alt+H</span>
                  <Minimize2 className="h-3.5 w-3.5" />
                  <Maximize2 className="h-3.5 w-3.5" />
                </div>
              </div>

              {/* Floating Window Body */}
              <div className="space-y-2.5 p-3.5 text-xs">
                {/* Streaming Question Banner */}
                <div
                  className={`rounded-xl px-3 py-2 ${
                    hudTheme === 'light'
                      ? 'bg-[#EEF2FF]/80 text-[#312E81]'
                      : 'bg-indigo-500/20 text-indigo-100'
                  }`}
                >
                  <div className="text-[10px] font-semibold opacity-75">
                    {miniMode === 'interview' ? '面试官刚问：' : '老师刚问：'}
                  </div>
                  <div className="mt-0.5 font-medium">
                    {miniMode === 'interview'
                      ? '你简历里提到的秒杀系统重构，怎么解决缓存与数据库一致性？'
                      : '为什么 TCC 两阶段提交在高并发下容易出现性能瓶颈？'}
                  </div>
                </div>

                {/* Scannable Teleprompter Answer */}
                <div
                  className={`rounded-xl border p-3 space-y-1.5 ${
                    hudTheme === 'light'
                      ? 'border-black/6 bg-white/80'
                      : 'border-white/10 bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-[#0F5E59] dark:text-emerald-400">
                      {miniMode === 'interview' ? '⚡ 提词骨架（结合简历）' : '⚡ 一句话答案'}
                    </span>
                    <span className="opacity-60">0.8s</span>
                  </div>
                  {miniMode === 'interview' ? (
                    <ul className="space-y-1 leading-relaxed">
                      <li>• <strong>定调：</strong>先扣 Redis 预减库存 + Kafka 异步落库，保证最终一致。</li>
                      <li>• <strong>简历数据：</strong>QPS 从 2000 提至 <strong>18000</strong>，P99 降 65%。</li>
                      <li>• <strong>兜底：</strong>定时对账补偿 + 幂等消费防超卖。</li>
                    </ul>
                  ) : (
                    <p className="leading-relaxed">
                      <strong>核心原因：</strong>Try 阶段需预先冻结资源锁，高并发下锁竞争剧烈且两次网络 RTT 放大延迟，通常改用本地消息表/MQ 最终一致性替代。
                    </p>
                  )}
                </div>

                {/* Alert Pill */}
                <div
                  className={`flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] ${
                    hudTheme === 'light'
                      ? 'bg-[#FEF7E6]/90 text-[#92400E]'
                      : 'bg-amber-500/15 text-amber-200'
                  }`}
                >
                  <MessageSquareWarning className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {miniMode === 'interview'
                      ? '追问预警：可能会深挖“Redis 宕机导致预减库存丢失怎么办？”'
                      : '可质疑点：老师忽略了 Seata AT 模式在热点行上的全局锁退化问题。'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================= SECTION 4: PASTEL CONTEXT CARDS & ATOMIC CONTROLS ================= */}
        <section className="space-y-4">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5E59]">
              04 · Context Cards & Atomic Controls
            </span>
            <h2 className="text-lg font-semibold tracking-tight text-[#111318]">
              淡彩资料卡片（参考图 4）与基础交互控件
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              {
                tag: 'JD',
                title: '高级后端研发工程师',
                meta: '已注入长驻上下文 · 1,420 字',
                bg: '#EEF2FF',
                border: '#DCE3FF',
                badgeColor: '#4F46E5',
              },
              {
                tag: '简历',
                title: '个人技术简历_2026.pdf',
                meta: '已提取 3 个核心项目 · 2,180 字',
                bg: '#FEF7E6',
                border: '#FBE6B8',
                badgeColor: '#C27803',
              },
              {
                tag: '课件',
                title: '分布式系统第4讲.pptx',
                meta: '共 42 页 · 已建立关键词索引',
                bg: '#ECFDF3',
                border: '#C6F6DC',
                badgeColor: '#059669',
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-2xl border p-3.5 transition hover:-translate-y-0.5"
                style={{ backgroundColor: card.bg, borderColor: card.border }}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span
                    className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold shadow-2xs"
                    style={{ color: card.badgeColor }}
                  >
                    {card.tag}
                  </span>
                  <MoreHorizontal className="h-4 w-4 text-[#6B7280]" />
                </div>
                <div className="rounded-xl bg-white/90 p-3 shadow-2xs">
                  <div className="text-xs font-semibold text-[#111318]">{card.title}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#6B7280]">
                    <Clock className="h-3 w-3" />
                    <span>{card.meta}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Buttons & Badges Bar */}
          <div className="em-card flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <button className="rounded-full bg-[#111318] px-4 py-2 font-medium text-white hover:bg-[#272B36]">
                主按钮 Primary
              </button>
              <button className="rounded-full bg-[#0F5E59] px-4 py-2 font-medium text-white hover:bg-[#0C4C48]">
                收音按钮 Teal
              </button>
              <button className="em-ai-pill flex items-center gap-1.5 rounded-full px-4 py-2 font-medium">
                <Sparkles className="h-3.5 w-3.5" />
                AI 触发按钮
              </button>
              <button className="rounded-full border border-[#E5E7EB] bg-white px-4 py-2 font-medium text-[#111318] hover:bg-[#F5F6F8]">
                次级按钮 Ghost
              </button>
              <button className="flex items-center gap-1 rounded-full bg-[#FFF1F2] px-3.5 py-2 font-medium text-[#E11D48]">
                停止录制
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF3] px-2.5 py-1 font-medium text-[#059669]">
                <CheckCircle2 className="h-3 w-3" /> 本地 ASR 就绪
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF2FF] px-2.5 py-1 font-medium text-[#4F46E5]">
                <Layers className="h-3 w-3" /> 双轨内录
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F4F6] px-2.5 py-1 font-medium text-[#525866]">
                <Eye className="h-3 w-3" /> 透明置顶
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#111318] px-2.5 py-1 font-medium text-white">
                <Plus className="h-3 w-3" /> 快捷添加
              </span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
