import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderDown,
  RefreshCw,
} from 'lucide-react';
import {
  fetchToolDownloads,
  getToolLinks,
  type ToolDownloadItem,
} from '../utils/commandEngine';

function getSafeDownloadHref(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.hostname.length > 0
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function ToolsSection() {
  const [tools, setTools] = useState<ToolDownloadItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadTools = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await fetchToolDownloads();
    setLoading(false);
    if (!res.ok) {
      setError(res.error ?? '获取工具下载列表失败。');
      return;
    }
    setTools(res.tools);
  }, []);

  useEffect(() => {
    void loadTools();
  }, [loadTools]);

  const handleCopyUrl = async (copyKey: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(copyKey);
      setTimeout(() => {
        setCopiedId((prev) => (prev === copyKey ? null : prev));
      }, 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <section className="py-10 lg:py-14">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <p className="text-xs font-medium text-orange-600 mb-2">
              常用刷机与冻结工具包集合
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              工具下载链接
            </h1>
            <p className="text-sm text-slate-600 mt-2">
              以下工具包名称与下载地址由管理员实时维护更新，点击对应按钮即可跳转下载或复制链接。
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadTools()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer self-start sm:self-auto shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? '正在刷新...' : '刷新列表'}</span>
          </button>
        </div>

        {error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50/80 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <p className="text-sm text-red-800">{error}</p>
            <button
              type="button"
              onClick={() => void loadTools()}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer shrink-0"
            >
              重新加载
            </button>
          </div>
        ) : loading && tools.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 animate-pulse"
              >
                <div className="h-4 w-16 bg-slate-100 rounded" />
                <div className="h-5 w-2/3 bg-slate-200 rounded" />
                <div className="h-4 w-full bg-slate-100 rounded" />
                <div className="h-9 w-full bg-slate-100 rounded-lg" />
              </div>
            ))}
          </div>
        ) : tools.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <FolderDown className="w-5 h-5" />
            </div>
            <h2 className="font-display text-base font-bold text-slate-950">
              暂无已发布的工具下载链接
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              管理员添加工具包名称与下载链接后，页面会自动展示对应条目。
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {tools.map((tool, index) => {
              const links = getToolLinks(tool)
                .map((link) => ({
                  ...link,
                  safeHref: getSafeDownloadHref(link.url),
                }))
                .filter((link) => link.safeHref !== null);
              const primaryLink = links[0]!;
              const isCopied = primaryLink
                ? copiedId === `${tool.id}:${primaryLink.os}`
                : false;
              return (
                <article
                  key={tool.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-mono text-xs font-semibold text-orange-600 tabular-nums">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {tool.updatedAt}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-slate-950 leading-snug">
                      {tool.name}
                    </h2>
                    {tool.description && (
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {tool.description}
                      </p>
                    )}
                  </div>

                  <div className="space-y-3 pt-1">
                    {links.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        该工具暂未提供有效下载链接，请等待管理员更新。
                      </p>
                    ) : (
                      <>
                        <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-slate-600 truncate">
                          {primaryLink.url}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          {links.map((link) => (
                            <a
                              key={link.os}
                              href={link.safeHref ?? undefined}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {links.length > 1
                                  ? `${link.os} 版下载`
                                  : '前往下载'}
                              </span>
                              <ExternalLink className="w-3 h-3 opacity-80" />
                            </a>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyUrl(
                                `${tool.id}:${primaryLink.os}`,
                                primaryLink.url
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span>已复制</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-slate-500" />
                                <span>复制链接</span>
                              </>
                            )}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
