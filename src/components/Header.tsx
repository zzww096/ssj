export type ActiveView =
  | 'overview'
  | 'assistant'
  | 'root'
  | 'freeze'
  | 'diagnose'
  | 'ai-support'
  | 'tools';

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: 'overview', label: '总览' },
  { id: 'assistant', label: '游戏助手' },
  { id: 'root', label: 'Root 教程' },
  { id: 'freeze', label: '免 Root 冻结' },
  { id: 'diagnose', label: '设备诊断' },
  { id: 'ai-support', label: 'AI 客服' },
  { id: 'tools', label: '工具下载' },
];

interface HeaderProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  onOpenBooking: () => void;
}

export function Header({
  activeView,
  onSelectView,
  onOpenBooking,
}: HeaderProps) {
  const handleNav = (id: ActiveView) => {
    onSelectView(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('overview')}
          className="font-display text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-600"
        >
          极客玩机
        </button>

        {/* Zone 2 (Desktop): Clean single-line view switcher links */}
        <nav
          aria-label="主导航"
          className="hidden md:flex items-center gap-4 lg:gap-5 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-5 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-slate-950 font-semibold'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-orange-600"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenBooking}
            className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            预约远程刷机
          </button>
        </div>
      </div>

      {/* Directly visible section nav bar on narrow/mobile screens (no hamburger menu) */}
      <nav
        aria-label="板块导航"
        className="md:hidden border-t border-slate-100 bg-white/95"
      >
        <div className="max-w-[1120px] mx-auto px-4 flex items-center justify-between sm:justify-start gap-4 sm:gap-6 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2.5 text-xs sm:text-sm transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-slate-950 font-semibold'
                    : 'text-slate-500 hover:text-slate-900 font-medium'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-orange-600"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
