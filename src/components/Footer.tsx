import type { ActiveView } from './Header';

interface FooterProps {
  onSelectView: (view: ActiveView) => void;
}

const FOOTER_LINKS: { id: ActiveView; label: string }[] = [
  { id: 'overview', label: '总览' },
  { id: 'assistant', label: '游戏助手' },
  { id: 'root', label: 'Root 教程' },
  { id: 'freeze', label: '免 Root 冻结' },
  { id: 'diagnose', label: '设备诊断' },
  { id: 'ai-support', label: 'AI 客服' },
  { id: 'tools', label: '工具下载' },
];

export function Footer({ onSelectView }: FooterProps) {
  const handleJump = (view: ActiveView) => {
    onSelectView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-white border-t border-slate-200 py-8 mt-auto">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
        <div>
          <span className="font-display font-semibold text-slate-800">
            极客玩机
          </span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span>Android 手机获取 Root 权限与免 Root 应用冻结实战指南</span>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          {FOOTER_LINKS.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => handleJump(link.id)}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              {link.label}
            </button>
          ))}
        </div>
      </div>
    </footer>
  );
}
