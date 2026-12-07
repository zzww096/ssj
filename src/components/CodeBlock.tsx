import { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';

interface CodeBlockProps {
  filename: string;
  code: string;
  caption?: string;
}

export function CodeBlock({ filename, code, caption }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0F172A] text-slate-100 overflow-hidden">
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-slate-800 bg-slate-900/70">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="w-3.5 h-3.5 text-orange-400 shrink-0" />
          <span className="text-xs font-mono text-slate-300 truncate">{filename}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>已复制</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-slate-400" />
              <span>复制</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 text-[13px] leading-relaxed font-mono text-slate-200 overflow-x-auto tabular-nums">
        <code>{code}</code>
      </pre>
      {caption && (
        <div className="px-4 py-2 border-t border-slate-800/80 text-xs text-slate-400">
          {caption}
        </div>
      )}
    </div>
  );
}
