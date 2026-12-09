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
    if (activeTab === 'tools' || activeTab === 'freeze') {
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
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col selection:bg-orange-100 selection:text-orange-900 font-sans">
      {/* Top Navigation */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur-md sticky top-0 z-50 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center shadow-md shadow-orange-500/20 text-xl font-bold text-white">
              ⚡
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-slate-900">极客玩机 & 游戏助手</span>
              <span className="hidden sm:inline-block text-xs ml-2 px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 border border-orange-200 font-mono">
                CDN 加速分发
              </span>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100 border border-slate-200 p-1 rounded-xl text-sm font-medium">
            <button
              onClick={() => setActiveTab('assistant')}
              className={`px-4 py-1.5 rounded-lg transition-all ${
                activeTab === 'assistant'
                  ? 'bg-orange-600 text-white shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              🎮 游戏助手下载
            </button>
            <button
              onClick={() => setActiveTab('freeze')}
              className={`px-4 py-1.5 rounded-lg transition-all ${
                activeTab === 'freeze'
                  ? 'bg-orange-600 text-white shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              🛠️ 管理员推荐工具
            </button>
            <button
              onClick={() => setActiveTab('tools')}
              className={`px-4 py-1.5 rounded-lg transition-all ${
                activeTab === 'tools'
                  ? 'bg-orange-600 text-white shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              📦 工具下载
            </button>
            <button
              onClick={() => setActiveTab('ai')}
              className={`px-4 py-1.5 rounded-lg transition-all ${
                activeTab === 'ai'
                  ? 'bg-orange-600 text-white shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              🤖 AI 客服与预约
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setBookingOpen(true)}
              className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md shadow-orange-500/20 transition-all"
            >
              预约远程刷机
            </button>
          </div>
        </div>

        {/* Mobile Navigation bar (2x2 Grid, no horizontal scrolling) */}
        <div className="md:hidden grid grid-cols-2 px-4 py-3 gap-2 border-t border-slate-200 bg-white">
          <button
            onClick={() => setActiveTab('assistant')}
            className={`py-2 px-2.5 rounded-xl text-xs font-medium text-center truncate transition-all ${
              activeTab === 'assistant' ? 'bg-orange-600 text-white shadow-md font-semibold' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            🎮 游戏助手
          </button>
          <button
            onClick={() => setActiveTab('freeze')}
            className={`py-2 px-2.5 rounded-xl text-xs font-medium text-center truncate transition-all ${
              activeTab === 'freeze' ? 'bg-orange-600 text-white shadow-md font-semibold' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            🛠️ 管理员推荐
          </button>
          <button
            onClick={() => setActiveTab('tools')}
            className={`py-2 px-2.5 rounded-xl text-xs font-medium text-center truncate transition-all ${
              activeTab === 'tools' ? 'bg-orange-600 text-white shadow-md font-semibold' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            📦 工具下载
          </button>
          <button
            onClick={() => setActiveTab('ai')}
            className={`py-2 px-2.5 rounded-xl text-xs font-medium text-center truncate transition-all ${
              activeTab === 'ai' ? 'bg-orange-600 text-white shadow-md font-semibold' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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
            <div className="bg-white border border-slate-200 rounded-3xl p-8 sm:p-10 space-y-8 shadow-sm relative overflow-hidden">
              <div className="absolute -right-16 -top-16 w-64 h-64 bg-orange-500/5 rounded-full blur-3xl pointer-events-none"></div>

              <div className="space-y-4 text-center sm:text-left">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-xs font-medium">
                  <span className="text-orange-600 font-bold">加速下载</span>
                  <span>无需代理，国内直连满速</span>
                </div>

                <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 leading-[1.15]">
                  极客游戏助手 <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-600 via-amber-600 to-orange-500">高速分发中心</span>
                </h1>

                <p className="text-base text-slate-600 leading-relaxed">
                  专为 Android 玩家与客户打造的高性能免 Root 辅助与加速工具。托管于 Cloudflare 全球边缘节点，点击即可满速下载。
                </p>
              </div>

              <div className="space-y-4 pt-2">
                <button
                  onClick={handleDownload}
                  disabled={downloading}
                  className="w-full py-4 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold rounded-2xl shadow-lg shadow-orange-500/20 transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-3 text-base disabled:opacity-75"
                >
                  <svg className="w-5 h-5 animate-bounce text-white" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  <span>{downloading ? '正在唤起下载…' : `立即下载游戏助手 APK (${fileSize})`}</span>
                </button>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    客户直连下载地址（可一键复制发给客户）：
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={fullDownloadUrl}
                      className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs font-mono text-slate-800 w-full select-all focus:outline-none focus:border-orange-500 focus:bg-white transition-all"
                    />
                    <button
                      onClick={() => copyToClipboard(fullDownloadUrl)}
                      className="px-4 py-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-medium rounded-xl text-slate-800 shrink-0 transition-colors"
                    >
                      {copiedLink ? '已复制' : '复制链接'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Authorization Code Notice */}
              <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
                <div className="font-bold flex items-center gap-1.5 text-amber-900 text-sm">
                  <span>🔑</span>
                  <span>使用授权说明</span>
                </div>
                <p className="text-amber-800 leading-relaxed">
                  游戏助手安装打开后，请将界面上显示的机器码/授权码发送给管理员，获取并激活使用授权后方可正常使用。
                </p>
              </div>

              <div className="pt-2 flex items-center justify-center gap-6 text-xs text-slate-500 font-mono border-t border-slate-100">
                <div>📦 版本：{version}</div>
                <div>⚡ 加速节点：Global CDN</div>
                <div>🛡️ 安全校验：Verified</div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ADMIN RECOMMENDED TOOLS */}
        {activeTab === 'freeze' && (
          <div className="space-y-8 animate-fadeIn">
            <div className="border-b border-slate-200 pb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-3xl font-black text-slate-900 tracking-tight">管理员推荐工具</h2>
                <p className="text-slate-600 mt-1 text-sm">
                  由管理员精选推荐的玩机实用工具与必备驱动，一键直达高速下载。
                </p>
              </div>

              <div className="flex items-center gap-2">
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
                  className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors shadow-xs flex items-center gap-1.5"
                >
                  <span>🔄</span>
                  <span>刷新列表</span>
                </button>
              </div>
            </div>

            {toolsLoading ? (
              <div className="text-center py-16 text-slate-500">正在获取管理员推荐工具…</div>
            ) : tools.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center space-y-3 shadow-xs">
                <div className="text-4xl text-slate-300">🛠️</div>
                <h3 className="text-lg font-bold text-slate-800">暂无推荐工具</h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  当前管理员暂未发布推荐工具，等待管理员编辑发布后将在此处实时展示。
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {tools.map((item) => {
                  const links = item.platforms && item.platforms.length > 0
                    ? item.platforms
                    : (item.url ? [{ os: 'Windows' as const, url: item.url }] : []);

                  return (
                    <div key={item.id} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 border border-orange-200 text-xs font-semibold">推荐</span>
                            <h3 className="font-bold text-slate-900 text-lg">{item.name}</h3>
                          </div>
                          <span className="text-xs font-mono text-slate-400 shrink-0">{item.updatedAt}</span>
                        </div>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {item.description || '官方正版工具包，支持各系统独立下载。'}
                        </p>
                      </div>

                      <div className="pt-4 border-t border-slate-100 space-y-2.5">
                        <div className="text-xs font-medium text-slate-500">选择您的操作系统下载：</div>
                        <div className="flex flex-wrap gap-2">
                          {links.map((link, idx) => (
                            <a
                              key={idx}
                              href={link.url}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3.5 py-2 bg-slate-50 hover:bg-orange-600 hover:text-white text-slate-700 text-xs font-semibold rounded-xl transition-all border border-slate-200 flex items-center gap-1.5 shadow-xs"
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

        {/* TAB 3: TOOLS DOWNLOAD */}
        {activeTab === 'tools' && (
          <div className="space-y-8 animate-fadeIn">
            <div className="border-b border-slate-200 pb-6 flex items-center justify-between">
              <div>
                <h2 className="text-3xl font-black text-slate-900 tracking-tight">玩机工具与驱动下载中心</h2>
                <p className="text-slate-600 mt-2">
                  官方正版玩机工具包（ADB 调试包、Magisk、KernelSU、Shizuku、Hail 等）。
                </p>
              </div>
            </div>

            {toolsLoading ? (
              <div className="text-center py-12 text-slate-500">正在加载工具列表…</div>
            ) : tools.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3 shadow-sm">
                <div className="text-3xl">📦</div>
                <h3 className="text-lg font-bold text-slate-900">暂无发布工具</h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  当前暂未发布任何工具包，请等待管理员编辑发布后在此下载。
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {tools.map((item) => {
                  const links = item.platforms && item.platforms.length > 0
                    ? item.platforms
                    : (item.url ? [{ os: 'Windows' as const, url: item.url }] : []);

                  return (
                    <div key={item.id} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-4">
                          <h3 className="font-bold text-slate-900 text-lg">{item.name}</h3>
                          <span className="text-xs font-mono text-slate-400 shrink-0">{item.updatedAt}</span>
                        </div>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {item.description || '官方正版工具包，支持各系统独立下载。'}
                        </p>
                      </div>

                      <div className="pt-4 border-t border-slate-100 space-y-2.5">
                        <div className="text-xs font-medium text-slate-500">选择您的操作系统下载：</div>
                        <div className="flex flex-wrap gap-2">
                          {links.map((link, idx) => (
                            <a
                              key={idx}
                              href={link.url}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3.5 py-2 bg-slate-50 hover:bg-orange-600 hover:text-white text-slate-700 text-xs font-semibold rounded-xl transition-all border border-slate-200 flex items-center gap-1.5 shadow-xs"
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
            <div className="border-b border-slate-200 pb-6">
              <h2 className="text-3xl font-black text-slate-900 tracking-tight">AI 智能客服与远程刷机预约</h2>
              <p className="text-slate-600 mt-2">
                随时向 AI 客服提问玩机难题，或提交预约单由专业技术人员远程协助。
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* AI Chat Box */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col h-[500px] shadow-sm">
                <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
                  <div className="w-8 h-8 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center font-bold text-xs">
                    AI
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">极客玩机智能客服</h3>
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
                            ? 'bg-orange-600 text-white rounded-br-none shadow-xs'
                            : 'bg-slate-100 text-slate-800 rounded-bl-none border border-slate-200'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="bg-slate-100 text-slate-500 text-xs px-4 py-2 rounded-xl animate-pulse border border-slate-200">
                        AI 正在思考中…
                      </div>
                    </div>
                  )}
                </div>

                <form onSubmit={handleSendChat} className="pt-4 border-t border-slate-200 flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="问点什么（例如：免Root冻结怎么操作？）..."
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading}
                    className="px-6 py-3 bg-orange-600 hover:bg-orange-500 text-white font-semibold rounded-xl text-sm transition-colors shrink-0 disabled:opacity-50 shadow-xs"
                  >
                    发送
                  </button>
                </form>
              </div>

              {/* Status Tracker */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-6 shadow-sm">
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">预约进度与回复查询</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    输入预约单号与查询口令，随时查看管理员接单状态与留言互动。
                  </p>
                </div>

                <form onSubmit={handleQueryStatus} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">预约单号 (RF-...)：</label>
                    <input
                      type="text"
                      value={queryIdInput}
                      onChange={(e) => setQueryIdInput(e.target.value)}
                      placeholder="例如：RF-20261208-ABC123"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">查询口令 (Secret)：</label>
                    <input
                      type="text"
                      value={querySecretInput}
                      onChange={(e) => setQuerySecretInput(e.target.value)}
                      placeholder="提交预约时生成的 12 位口令"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={queryingStatus}
                    className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-semibold rounded-xl text-xs transition-colors"
                  >
                    {queryingStatus ? '查询中…' : '查询预约进度'}
                  </button>
                </form>

                {queryResult && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                    {queryResult.ok && queryResult.booking ? (
                      <>
                        <div className="flex justify-between items-center font-bold text-slate-900">
                          <span>单号：{queryResult.booking.bookingId}</span>
                          <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-mono text-[11px]">
                            {queryResult.booking.statusLabel}
                          </span>
                        </div>
                        <div className="text-slate-600">
                          设备：{queryResult.booking.phoneModel}（{queryResult.booking.systemVersion}）
                        </div>
                        <div className="border-t border-slate-200 pt-2 space-y-1.5 max-h-36 overflow-y-auto">
                          {queryResult.booking.messages?.map((m: any) => (
                            <div key={m.id} className={`p-2 rounded-lg ${m.sender === 'admin' ? 'bg-orange-100/70 text-orange-900 border border-orange-200' : 'bg-white text-slate-800 border border-slate-200'}`}>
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
                            className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-orange-500"
                          />
                          <button
                            type="submit"
                            disabled={sendingCustomerMsg}
                            className="px-3 py-1.5 bg-orange-600 text-white rounded-lg font-medium text-xs hover:bg-orange-500 transition-colors"
                          >
                            发送
                          </button>
                        </form>
                      </>
                    ) : (
                      <div className="text-red-500 font-medium">{queryResult.error || '未找到匹配的预约记录。'}</div>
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
        <div className="fixed inset-0 z-50 bg-slate-900/20 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-200 pb-4">
              <h3 className="text-xl font-bold text-slate-900">预约远程刷机协助</h3>
              <button
                onClick={() => setBookingOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold px-2 py-1 transition-colors"
              >
                ✕
              </button>
            </div>

            {bookingResult?.bookingId ? (
              <div className="space-y-4 text-center py-4">
                <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-2xl font-bold border border-emerald-200">
                  ✓
                </div>
                <h4 className="text-lg font-bold text-slate-900">预约提交成功！</h4>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left space-y-2 text-xs font-mono">
                  <div className="text-slate-700">预约单号：<span className="text-orange-600 font-bold">{bookingResult.bookingId}</span></div>
                  <div className="text-slate-700">查询口令：<span className="text-amber-600 font-bold">{bookingResult.querySecret}</span></div>
                  <p className="text-slate-500 pt-1">请妥善保存以上单号与口令，可随时在「AI 客服与预约」页查询进度。</p>
                </div>
                <button
                  onClick={() => {
                    setBookingOpen(false);
                    setBookingResult(null);
                    setActiveTab('ai');
                  }}
                  className="w-full py-3 bg-orange-600 hover:bg-orange-500 text-white font-semibold rounded-xl text-sm transition-colors shadow-sm shadow-orange-600/20"
                >
                  去查看预约进度
                </button>
              </div>
            ) : (
              <form onSubmit={handleBookingSubmit} className="space-y-4">
                {bookingResult?.error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs">
                    {bookingResult.error}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">手机型号 *：</label>
                  <input
                    type="text"
                    required
                    value={phoneModel}
                    onChange={(e) => setPhoneModel(e.target.value)}
                    placeholder="例如：小米 14 Ultra / 一加 12"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">当前系统版本 *：</label>
                  <input
                    type="text"
                    required
                    value={systemVersion}
                    onChange={(e) => setSystemVersion(e.target.value)}
                    placeholder="例如：HyperOS 1.0.5.0 / ColorOS 14"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">服务类型：</label>
                    <select
                      value={serviceType}
                      onChange={(e) => setServiceType(e.target.value as any)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                    >
                      <option value="root">远程获取 Root 权限</option>
                      <option value="freeze">免 Root 冻结配置</option>
                      <option value="unbrick">远程救砖恢复</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">BL 解锁状态：</label>
                    <select
                      value={String(bootloaderUnlocked)}
                      onChange={(e) => setBootloaderUnlocked(e.target.value === 'true')}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                    >
                      <option value="false">未解锁 BL</option>
                      <option value="true">已解锁 BL</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">联系方式 (Telegram / 微信 / QQ) *：</label>
                  <input
                    type="text"
                    required
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="方便管理员加您联系"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">问题与备注说明：</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="简单描述您遇到的刷机或玩机疑问..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white resize-none transition-colors"
                  ></textarea>
                </div>
                <button
                  type="submit"
                  disabled={submittingBooking}
                  className="w-full py-3.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold rounded-xl text-sm transition-all shadow-md shadow-orange-500/20"
                >
                  {submittingBooking ? '正在提交并生成初判…' : '确认提交预约单'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-slate-200 py-8 text-center text-xs text-slate-500 bg-white">
        <p>© {new Date().getFullYear()} 极客玩机 & 游戏助手加速分发中心. All rights reserved.</p>
      </footer>
    </div>
  );
}
