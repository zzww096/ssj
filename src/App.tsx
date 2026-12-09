import { useState, useEffect } from 'react';

type TabType = 'assistant' | 'freeze' | 'tools' | 'ai';

interface PlatformToolLink {
  os: 'Windows' | 'macOS' | 'Linux' | 'Android';
  url: string;
}

interface ToolItem {
  id: string;
  name: string;
  url?: string;
  platforms?: PlatformToolLink[];
  description?: string;
  updatedAt: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('assistant');
  const [downloading, setDownloading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // AI Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([
    { role: 'assistant', text: '你好！我是极客玩机 AI 客服。关于免 Root 冻结、游戏助手下载或远程刷机预约有任何疑问，都可以问我。' }
  ]);
  const [chatLoading, setChatLoading] = useState(false);

  // Tools state
  const [tools, setTools] = useState<ToolItem[]>([]);
  const [toolsLoading, setToolsLoading] = useState(false);

  // Booking modal state
  const [bookingOpen, setBookingOpen] = useState(false);
  const [phoneModel, setPhoneModel] = useState('');
  const [systemVersion, setSystemVersion] = useState('');
  const [serviceType, setServiceType] = useState<'root' | 'freeze' | 'unbrick'>('root');
  const [bootloaderUnlocked, setBootloaderUnlocked] = useState(false);
  const [hasPc, setHasPc] = useState(true);
  const [contact, setContact] = useState('');
  const [notes, setNotes] = useState('');
  const [bookingResult, setBookingResult] = useState<{ bookingId?: string; querySecret?: string; aiReply?: string; error?: string } | null>(null);
  const [submittingBooking, setSubmittingBooking] = useState(false);

  // Query status state
  const [queryIdInput, setQueryIdInput] = useState('');
  const [querySecretInput, setQuerySecretInput] = useState('');
  const [queryResult, setQueryResult] = useState<any>(null);
  const [queryingStatus, setQueryingStatus] = useState(false);
  const [customerMsgInput, setCustomerMsgInput] = useState('');
  const [sendingCustomerMsg, setSendingCustomerMsg] = useState(false);

  const apkUrl = '/downloads/game-assistant.apk';
  const fileSize = '1.6 MB';
  const version = 'v3.1.43 (Build 353)';
  const fullDownloadUrl = typeof window !== 'undefined' ? window.location.origin + apkUrl : apkUrl;

  const handleDownload = () => {
    setDownloading(true);
    const link = document.createElement('a');
    link.href = apkUrl;
    link.download = 'GameAssistant-v3.1.43.apk';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => setDownloading(false), 1200);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  };

  // Fetch tools from API
  useEffect(() => {
    if (activeTab === 'tools') {
      setToolsLoading(true);
      fetch('/api/tools')
        .then((res) => res.json())
        .then((data: any) => {
          if (data && Array.isArray(data.tools)) {
            setTools(data.tools);
          }
        })
        .catch(() => {})
        .finally(() => setToolsLoading(false));
    }
  }, [activeTab]);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    const text = chatInput.trim();
    setChatInput('');
    setChatMessages((prev) => [...prev, { role: 'user', text }]);
    setChatLoading(true);

    try {
      const resp = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });
      const data = (await resp.json()) as { ok?: boolean; reply?: string; error?: string };
      if (data.ok && data.reply) {
        setChatMessages((prev) => [...prev, { role: 'assistant', text: data.reply! }]);
      } else {
        setChatMessages((prev) => [...prev, { role: 'assistant', text: data.error || 'AI 服务暂时繁忙，请稍后再试。' }]);
      }
    } catch {
      setChatMessages((prev) => [...prev, { role: 'assistant', text: '网络请求失败，请检查网络。' }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingBooking) return;
    setSubmittingBooking(true);
    setBookingResult(null);

    try {
      const resp = await fetch('/api/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneModel,
          systemVersion,
          serviceType,
          bootloaderUnlocked,
          hasPc,
          contact,
          notes,
        }),
      });
      const data = await resp.json();
      setBookingResult(data);
    } catch {
      setBookingResult({ error: '提交预约网络请求失败。' });
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleQueryStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryIdInput.trim() || !querySecretInput.trim() || queryingStatus) return;
    setQueryingStatus(true);
    setQueryResult(null);

    try {
      const resp = await fetch(
        `/api/booking-status?bookingId=${encodeURIComponent(queryIdInput.trim())}&secret=${encodeURIComponent(querySecretInput.trim())}`
      );
      const data = await resp.json();
      setQueryResult(data);
    } catch {
      setQueryResult({ ok: false, error: '查询请求失败。' });
    } finally {
      setQueryingStatus(false);
    }
  };

  const handleSendCustomerMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerMsgInput.trim() || !queryResult?.booking || sendingCustomerMsg) return;
    setSendingCustomerMsg(true);

    try {
      const resp = await fetch('/api/booking-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: queryResult.booking.bookingId,
          secret: querySecretInput.trim(),
          message: customerMsgInput.trim(),
        }),
      });
      const data = await resp.json();
      if (data.ok && data.booking) {
        setQueryResult({ ok: true, booking: data.booking });
        setCustomerMsgInput('');
      }
    } catch {
      // ignore
    } finally {
      setSendingCustomerMsg(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-orange-500/30 selection:text-orange-200 font-sans">
      {/* Top Navigation */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center shadow-lg shadow-orange-500/20 text-xl font-bold">
              ⚡
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-white">极客玩机 & 游戏助手</span>
              <span className="hidden sm:inline-block text-xs ml-2 px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/20 font-mono">
                CDN 加速分发
              </span>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-900/80 border border-slate-800 p-1 rounded-xl text-sm font-medium">
            <button
              onClick={() => setActiveTab('assistant')}
              className={`px-4 py-1.5 rounded-lg transition-all ${
                activeTab === 'assistant'
                  ? 'bg-orange-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              🎮 游戏助手下载
            </button>
            <button
              onClick={() => setActiveTab('freeze')}
              className={`px-4 py-1.5 rounded-lg transition-all ${
                activeTab === 'freeze'
                  ? 'bg-orange-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              🛠️ 管理员推荐工具
            </button>
            <button
              onClick={() => setActiveTab('tools')}
              className={`px-4 py-1.5 rounded-lg transition-all ${
                activeTab === 'tools'
                  ? 'bg-orange-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              📦 工具下载
            </button>
            <button
              onClick={() => setActiveTab('ai')}
              className={`px-4 py-1.5 rounded-lg transition-all ${
                activeTab === 'ai'
                  ? 'bg-orange-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              🤖 AI 客服与预约
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setBookingOpen(true)}
              className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-slate-950 font-bold rounded-xl text-xs sm:text-sm shadow-lg shadow-orange-500/20 transition-all"
            >
              预约远程刷机
            </button>
          </div>
        </div>

        {/* Mobile Navigation bar */}
        <div className="md:hidden flex overflow-x-auto px-4 py-2 gap-2 border-t border-slate-800/80 bg-slate-950">
          <button
            onClick={() => setActiveTab('assistant')}
            className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 ${
              activeTab === 'assistant' ? 'bg-orange-600 text-white font-semibold' : 'bg-slate-900 text-slate-400'
            }`}
          >
            🎮 游戏助手
          </button>
          <button
            onClick={() => setActiveTab('freeze')}
            className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 ${
              activeTab === 'freeze' ? 'bg-orange-600 text-white font-semibold' : 'bg-slate-900 text-slate-400'
            }`}
          >
            🛠️ 管理员推荐工具
          </button>
          <button
            onClick={() => setActiveTab('tools')}
            className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 ${
              activeTab === 'tools' ? 'bg-orange-600 text-white font-semibold' : 'bg-slate-900 text-slate-400'
            }`}
          >
            📦 工具下载
          </button>
          <button
            onClick={() => setActiveTab('ai')}
            className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 ${
              activeTab === 'ai' ? 'bg-orange-600 text-white font-semibold' : 'bg-slate-900 text-slate-400'
            }`}
          >
            🤖 AI 客服
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl mx-auto px-4 py-10 w-full space-y-12">
        {/* TAB 1: GAME ASSISTANT DOWNLOAD */}
        {activeTab === 'assistant' && (
          <div className="space-y-12 animate-fadeIn max-w-3xl mx-auto">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 sm:p-10 space-y-8 shadow-2xl relative overflow-hidden">
              <div className="absolute -right-16 -top-16 w-64 h-64 bg-orange-500/10 rounded-full blur-3xl pointer-events-none"></div>

              <div className="space-y-4 text-center sm:text-left">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300 text-xs font-medium">
                  <span className="text-orange-400 font-bold">加速下载</span>
                  <span>无需代理，国内直连满速</span>
                </div>

                <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-[1.15]">
                  极客游戏助手 <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-400 via-amber-400 to-yellow-300">高速分发中心</span>
                </h1>

                <p className="text-base text-slate-400 leading-relaxed">
                  专为 Android 玩家与客户打造的高性能免 Root 辅助与加速工具。托管于 Cloudflare 全球边缘节点，点击即可满速下载。
                </p>
              </div>

              <div className="space-y-4 pt-2">
                <button
                  onClick={handleDownload}
                  disabled={downloading}
                  className="w-full py-4 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-slate-950 font-bold rounded-2xl shadow-xl shadow-orange-500/25 transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-3 text-base disabled:opacity-75"
                >
                  <svg className="w-5 h-5 animate-bounce text-slate-950" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  <span>{downloading ? '正在唤起下载…' : `立即下载游戏助手 APK (${fileSize})`}</span>
                </button>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-400">
                    客户直连下载地址（可一键复制发给客户）：
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={fullDownloadUrl}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-xs font-mono text-slate-300 w-full select-all focus:outline-none"
                    />
                    <button
                      onClick={() => copyToClipboard(fullDownloadUrl)}
                      className="px-4 py-3 bg-slate-800 hover:bg-slate-700 text-xs font-medium rounded-xl text-white shrink-0 transition-colors"
                    >
                      {copiedLink ? '已复制' : '复制链接'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Authorization Code Notice */}
              <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs space-y-2">
                <div className="font-bold flex items-center gap-1.5 text-amber-300 text-sm">
                  <span>🔑</span>
                  <span>使用授权说明</span>
                </div>
                <p className="text-amber-200/90 leading-relaxed">
                  游戏助手安装打开后，请将界面上显示的机器码/授权码发送给管理员，获取并激活使用授权后方可正常使用。
                </p>
              </div>

              <div className="pt-2 flex items-center justify-center gap-6 text-xs text-slate-500 font-mono border-t border-slate-800/80">
                <div>📦 版本：{version}</div>
                <div>⚡ 加速节点：Global CDN</div>
                <div>🛡️ 安全校验：Verified</div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BOT ADMIN TOOL MANAGEMENT */}
        {activeTab === 'freeze' && (
          <div className="space-y-8 animate-fadeIn">
            <div className="border-b border-slate-800 pb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/20 text-xs font-mono mb-2">
                  <span>🤖 Telegram Bot 管理面板模拟器</span>
                </div>
                <h2 className="text-3xl font-black text-white tracking-tight">Bot 工具下载管理控制台</h2>
                <p className="text-slate-400 mt-1 text-sm">
                  管理员在 Telegram Bot 中点击「📦 工具下载管理」所看到的交互式帖子按钮与列表管理界面。
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setActiveTab('tools');
                  }}
                  className="px-4 py-2.5 bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold rounded-xl transition-colors shadow-lg shadow-orange-600/20 flex items-center gap-1.5"
                >
                  <span>➕ 添加新工具包</span>
                </button>
                <button
                  onClick={() => {
                    setToolsLoading(true);
                    fetch('/api/tools')
                      .then((res) => res.json())
                      .then((data: any) => {
                        if (data && Array.isArray(data.tools)) setTools(data.tools);
                      })
                      .finally(() => setToolsLoading(false));
                  }}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold rounded-xl transition-colors"
                >
                  🔄 刷新列表
                </button>
              </div>
            </div>

            {toolsLoading ? (
              <div className="text-center py-16 text-slate-500">正在同步 Bot 数据库工具列表…</div>
            ) : (
              <div className="space-y-6">
                {/* Simulated Telegram Message Box */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-4 text-xs font-mono text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                      <span>Telegram Bot (Webhook Active)</span>
                    </div>
                    <span>共 {tools.length} 项工具包</span>
                  </div>

                  <div className="space-y-3 font-mono text-xs sm:text-sm text-slate-300 bg-slate-950 border border-slate-800/80 p-5 rounded-xl leading-relaxed">
                    <div className="text-white font-bold text-base mb-2">【工具下载链接管理（共 {tools.length} 项）】</div>
                    {tools.length === 0 ? (
                      <div className="text-slate-500 py-8 text-center">当前暂无工具，请在 Telegram Bot 中添加或点击下方按钮。</div>
                    ) : (
                      <>
                        <div className="text-slate-400 text-xs mb-4">点击下方对应序号按钮即可直接编辑名称、链接、备注或删除：</div>
                        <div className="space-y-3">
                          {tools.map((item, idx) => (
                            <div key={item.id} className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-xl space-y-1">
                              <div className="font-bold text-orange-400">
                                {idx + 1}. {item.name}
                              </div>
                              <div className="text-slate-400 text-xs truncate">
                                🔗 {item.url || item.platforms?.[0]?.url || '多平台分发链接'}
                              </div>
                              {item.description && (
                                <div className="text-slate-500 text-xs">
                                  📝 {item.description}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Simulated Inline Keyboard Buttons */}
                  <div className="space-y-3 pt-2">
                    <div className="text-xs font-medium text-slate-400">模拟 Telegram 动态内联帖子按钮：</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {tools.map((item, idx) => (
                        <button
                          key={item.id}
                          onClick={() => setActiveTab('tools')}
                          className="px-3 py-2.5 bg-slate-800 hover:bg-orange-600 hover:text-white text-slate-200 text-xs font-medium rounded-xl border border-slate-700/60 transition-all text-left truncate flex items-center justify-between"
                        >
                          <span className="truncate">✏️ {idx + 1}. {item.name}</span>
                          <span className="text-[10px] opacity-60">编辑</span>
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <button
                        onClick={() => setActiveTab('tools')}
                        className="px-3 py-2.5 bg-orange-600/20 hover:bg-orange-600/30 text-orange-300 text-xs font-semibold rounded-xl border border-orange-500/30 transition-all text-center"
                      >
                        ➕ 添加新工具包
                      </button>
                      <button
                        onClick={() => setActiveTab('ai')}
                        className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl border border-slate-700/60 transition-all text-center"
                      >
                        🤖 AI 面板与状态
                      </button>
                      <button
                        onClick={() => setActiveTab('assistant')}
                        className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl border border-slate-700/60 transition-all text-center"
                      >
                        « 返回主面板
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: TOOLS DOWNLOAD */}
        {activeTab === 'tools' && (
          <div className="space-y-8 animate-fadeIn">
            <div className="border-b border-slate-800 pb-6 flex items-center justify-between">
              <div>
                <h2 className="text-3xl font-black text-white tracking-tight">玩机工具与驱动下载中心</h2>
                <p className="text-slate-400 mt-2">
                  官方正版玩机工具包（ADB 调试包、Magisk、KernelSU、Shizuku、Hail 等）。
                </p>
              </div>
            </div>

            {toolsLoading ? (
              <div className="text-center py-12 text-slate-500">正在加载工具列表…</div>
            ) : tools.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
                <div className="text-3xl">📦</div>
                <h3 className="text-lg font-bold text-white">暂无发布工具</h3>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  当前管理员暂未发布任何推荐工具。请前往「管理员推荐工具」板块查看 Bot 管理状态，或等待管理员通过 Telegram Bot 编辑发布。
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {tools.map((item) => {
                  const links = item.platforms && item.platforms.length > 0
                    ? item.platforms
                    : (item.url ? [{ os: 'Windows' as const, url: item.url }] : []);

                  return (
                    <div key={item.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-4">
                          <h3 className="font-bold text-white text-lg">{item.name}</h3>
                          <span className="text-xs font-mono text-slate-500 shrink-0">{item.updatedAt}</span>
                        </div>
                        <p className="text-sm text-slate-400 leading-relaxed">
                          {item.description || '官方正版工具包，支持各系统独立下载。'}
                        </p>
                      </div>

                      <div className="pt-4 border-t border-slate-800/80 space-y-2.5">
                        <div className="text-xs font-medium text-slate-400">选择您的操作系统下载：</div>
                        <div className="flex flex-wrap gap-2">
                          {links.map((link, idx) => (
                            <a
                              key={idx}
                              href={link.url}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3.5 py-2 bg-slate-800 hover:bg-orange-600 hover:text-white text-slate-200 text-xs font-semibold rounded-xl transition-all border border-slate-700/60 flex items-center gap-1.5 shadow-sm"
                            >
                              <span>
                                {link.os === 'Windows' && '💻'}
                                {link.os === 'macOS' && '🍎'}
                                {link.os === 'Linux' && '🐧'}
                                {link.os === 'Android' && '🤖'}
                              </span>
                              <span>{link.os} 版</span>
                              <span className="text-[10px] opacity-75">⬇️</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: AI SUPPORT & BOOKING STATUS */}
        {activeTab === 'ai' && (
          <div className="space-y-12 animate-fadeIn">
            <div className="border-b border-slate-800 pb-6">
              <h2 className="text-3xl font-black text-white tracking-tight">AI 智能客服与远程刷机预约</h2>
              <p className="text-slate-400 mt-2">
                随时向 AI 客服提问玩机难题，或提交预约单由专业技术人员远程协助。
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* AI Chat Box */}
              <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col h-[500px]">
                <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
                  <div className="w-8 h-8 rounded-lg bg-orange-500/10 text-orange-400 flex items-center justify-center font-bold">
                    AI
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-sm">极客玩机智能客服</h3>
                    <p className="text-xs text-slate-500">由 Workers AI / Gemini 驱动</p>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-2">
                  {chatMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-orange-600 text-white rounded-br-none'
                            : 'bg-slate-800 text-slate-200 rounded-bl-none border border-slate-700/50'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="bg-slate-800 text-slate-400 text-xs px-4 py-2 rounded-xl animate-pulse">
                        AI 正在思考中…
                      </div>
                    </div>
                  )}
                </div>

                <form onSubmit={handleSendChat} className="pt-4 border-t border-slate-800 flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="问点什么（例如：免Root冻结怎么操作？）..."
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-orange-500"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading}
                    className="px-6 py-3 bg-orange-600 hover:bg-orange-500 text-white font-semibold rounded-xl text-sm transition-colors shrink-0 disabled:opacity-50"
                  >
                    发送
                  </button>
                </form>
              </div>

              {/* Status Tracker */}
              <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
                <div>
                  <h3 className="font-bold text-white text-lg">预约进度与回复查询</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    输入预约单号与查询口令，随时查看管理员接单状态与留言互动。
                  </p>
                </div>

                <form onSubmit={handleQueryStatus} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">预约单号 (RF-...)：</label>
                    <input
                      type="text"
                      value={queryIdInput}
                      onChange={(e) => setQueryIdInput(e.target.value)}
                      placeholder="例如：RF-20261208-ABC123"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">查询口令 (Secret)：</label>
                    <input
                      type="text"
                      value={querySecretInput}
                      onChange={(e) => setQuerySecretInput(e.target.value)}
                      placeholder="提交预约时生成的 12 位口令"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-orange-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={queryingStatus}
                    className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-xs transition-colors"
                  >
                    {queryingStatus ? '查询中…' : '查询预约进度'}
                  </button>
                </form>

                {queryResult && (
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3 text-xs">
                    {queryResult.ok && queryResult.booking ? (
                      <>
                        <div className="flex justify-between items-center font-bold text-white">
                          <span>单号：{queryResult.booking.bookingId}</span>
                          <span className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-400 font-mono">
                            {queryResult.booking.statusLabel}
                          </span>
                        </div>
                        <div className="text-slate-400">
                          设备：{queryResult.booking.phoneModel}（{queryResult.booking.systemVersion}）
                        </div>
                        <div className="border-t border-slate-800 pt-2 space-y-1.5 max-h-36 overflow-y-auto">
                          {queryResult.booking.messages?.map((m: any) => (
                            <div key={m.id} className={`p-2 rounded-lg ${m.sender === 'admin' ? 'bg-orange-500/10 text-orange-200' : 'bg-slate-900 text-slate-300'}`}>
                              <span className="font-bold">{m.sender === 'admin' ? '管理员' : '我'}：</span>
                              {m.text}
                            </div>
                          ))}
                        </div>
                        <form onSubmit={handleSendCustomerMessage} className="flex gap-2 pt-2">
                          <input
                            type="text"
                            value={customerMsgInput}
                            onChange={(e) => setCustomerMsgInput(e.target.value)}
                            placeholder="回复管理员..."
                            className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={sendingCustomerMsg}
                            className="px-3 py-1.5 bg-orange-600 text-white rounded-lg font-medium"
                          >
                            发送
                          </button>
                        </form>
                      </>
                    ) : (
                      <div className="text-red-400">{queryResult.error || '未找到匹配的预约记录。'}</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* BOOKING MODAL */}
      {bookingOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-800 pb-4">
              <h3 className="text-xl font-bold text-white">预约远程刷机协助</h3>
              <button
                onClick={() => setBookingOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            {bookingResult?.bookingId ? (
              <div className="space-y-4 text-center py-4">
                <div className="w-16 h-16 bg-emerald-500/10 text-emerald-400 rounded-full flex items-center justify-center mx-auto text-2xl font-bold">
                  ✓
                </div>
                <h4 className="text-lg font-bold text-white">预约提交成功！</h4>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-left space-y-2 text-xs font-mono">
                  <div>预约单号：<span className="text-orange-400 font-bold">{bookingResult.bookingId}</span></div>
                  <div>查询口令：<span className="text-amber-400 font-bold">{bookingResult.querySecret}</span></div>
                  <p className="text-slate-400 pt-1">请妥善保存以上单号与口令，可随时在「AI 客服与预约」页查询进度。</p>
                </div>
                <button
                  onClick={() => {
                    setBookingOpen(false);
                    setBookingResult(null);
                    setActiveTab('ai');
                  }}
                  className="w-full py-3 bg-orange-600 hover:bg-orange-500 text-white font-semibold rounded-xl text-sm"
                >
                  去查看预约进度
                </button>
              </div>
            ) : (
              <form onSubmit={handleBookingSubmit} className="space-y-4">
                {bookingResult?.error && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
                    {bookingResult.error}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">手机型号 *：</label>
                  <input
                    type="text"
                    required
                    value={phoneModel}
                    onChange={(e) => setPhoneModel(e.target.value)}
                    placeholder="例如：小米 14 Ultra / 一加 12"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">当前系统版本 *：</label>
                  <input
                    type="text"
                    required
                    value={systemVersion}
                    onChange={(e) => setSystemVersion(e.target.value)}
                    placeholder="例如：HyperOS 1.0.5.0 / ColorOS 14"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">服务类型：</label>
                    <select
                      value={serviceType}
                      onChange={(e) => setServiceType(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none"
                    >
                      <option value="root">远程获取 Root 权限</option>
                      <option value="freeze">免 Root 冻结配置</option>
                      <option value="unbrick">远程救砖恢复</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">BL 解锁状态：</label>
                    <select
                      value={String(bootloaderUnlocked)}
                      onChange={(e) => setBootloaderUnlocked(e.target.value === 'true')}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none"
                    >
                      <option value="false">未解锁 BL</option>
                      <option value="true">已解锁 BL</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">联系方式 (Telegram / 微信 / QQ) *：</label>
                  <input
                    type="text"
                    required
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="方便管理员加您联系"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">问题与备注说明：</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="简单描述您遇到的刷机或玩机疑问..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-orange-500 resize-none"
                  ></textarea>
                </div>
                <button
                  type="submit"
                  disabled={submittingBooking}
                  className="w-full py-3.5 bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 font-bold rounded-xl text-sm transition-all shadow-lg shadow-orange-500/20"
                >
                  {submittingBooking ? '正在提交并生成初判…' : '确认提交预约单'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-8 text-center text-xs text-slate-500">
        <p>© {new Date().getFullYear()} 极客玩机 & 游戏助手加速分发中心. All rights reserved.</p>
      </footer>
    </div>
  );
}
