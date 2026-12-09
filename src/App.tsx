import { useState } from 'react';
import { Header, type ActiveView } from './components/Header';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { RootSection } from './components/RootSection';
import { FreezeSection } from './components/FreezeSection';
import { DiagnoseSection } from './components/DiagnoseSection';
import { AiSupportSection } from './components/AiSupportSection';
import { ToolsSection } from './components/ToolsSection';
import { BookingModal } from './components/BookingModal';

function GameAssistantDownload() {
  const [downloading, setDownloading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const apkUrl = '/downloads/game-assistant.apk';
  const fileSize = '1.6 MB';
  const version = 'v3.1.43 (Build 353)';
  const fullDownloadUrl =
    typeof window !== 'undefined' ? window.location.origin + apkUrl : apkUrl;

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
    setCopyFailed(false);
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      })
      .catch(() => {
        // Clipboard permission denied (e.g. insecure context): tell the
        // user to copy the visible link manually instead of failing silently.
        setCopyFailed(true);
        setTimeout(() => setCopyFailed(false), 3000);
      });
  };

  return (
    <section className="py-10 lg:py-12">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 sm:p-10 space-y-8 shadow-sm relative overflow-hidden">
          <div className="absolute -right-16 -top-16 w-64 h-64 bg-orange-500/5 rounded-full blur-3xl pointer-events-none"></div>

          <div className="space-y-4 text-center sm:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-xs font-medium">
              <span className="text-orange-600 font-bold">加速下载</span>
              <span>无需代理，国内直连满速</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 leading-[1.15]">
              极客游戏助手{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-600 via-amber-600 to-orange-500">
                高速分发中心
              </span>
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
              <svg
                className="w-5 h-5 animate-bounce text-white"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                />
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
                  className="min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs font-mono text-slate-800 w-full select-all focus:outline-none focus:border-orange-500 focus:bg-white transition-all"
                />
                <button
                  onClick={() => copyToClipboard(fullDownloadUrl)}
                  className="px-4 py-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-medium rounded-xl text-slate-800 shrink-0 transition-colors"
                >
                  {copiedLink ? '已复制' : '复制链接'}
                </button>
              </div>
              {copyFailed && (
                <p className="text-[11px] text-red-600">
                  自动复制失败，请长按或选中上方链接手动复制。
                </p>
              )}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
            <div className="font-bold flex items-center gap-1.5 text-amber-900 text-sm">
              <span>🔑</span>
              <span>使用授权说明</span>
            </div>
            <p className="text-amber-800 leading-relaxed">
              游戏助手安装打开后，请将界面上显示的机器码/授权码发送给管理员，获取并激活使用授权后方可正常使用。
            </p>
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500 font-mono border-t border-slate-100">
            <div>📦 版本：{version}</div>
            <div>⚡ 加速节点：Global CDN</div>
            <div>🛡️ 安全校验：Verified</div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [bookingOpen, setBookingOpen] = useState(false);

  const openBooking = () => setBookingOpen(true);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col selection:bg-orange-100 selection:text-orange-900 font-sans">
      <Header
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenBooking={openBooking}
      />

      <main className="flex-1 w-full">
        {activeView === 'overview' && (
          <>
            <HeroSection onSelectView={setActiveView} />
            <GameAssistantDownload />
          </>
        )}
        {activeView === 'assistant' && <GameAssistantDownload />}
        {activeView === 'root' && <RootSection />}
        {activeView === 'freeze' && <FreezeSection />}
        {activeView === 'diagnose' && <DiagnoseSection />}
        {activeView === 'ai-support' && (
          <>
            <AiSupportSection />
            <section className="pb-12">
              <div className="max-w-[1120px] mx-auto px-4 sm:px-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-950">
                      已提交预约或想查看进度？
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                      打开预约窗口切换到「进度与回复」页签，即可用单号与口令查询管理员接单状态并留言互动；本机提交过的预约也会保存在那里。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openBooking}
                    className="px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-lg transition-colors shrink-0 cursor-pointer"
                  >
                    打开预约 / 查询进度
                  </button>
                </div>
              </div>
            </section>
          </>
        )}
        {activeView === 'tools' && <ToolsSection />}
      </main>

      <Footer onSelectView={setActiveView} />

      <BookingModal isOpen={bookingOpen} onClose={() => setBookingOpen(false)} />
    </div>
  );
}
