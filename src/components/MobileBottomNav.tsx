import { Flame, LayoutGrid, Menu, Scale, Tag } from 'lucide-react';
import type { NavSection } from '../types/market';

interface MobileBottomNavProps {
  activeSection: NavSection;
  heavyDealsCount: number;
  unreadAlertsCount: number;
  onSelectSection: (section: NavSection) => void;
  onOpenMoreMenu: () => void;
}

const SECONDARY_SECTIONS = new Set<NavSection>([
  'autoblog',
  'alerts',
  'watchlist',
  'platforms',
  'admin',
]);

export function MobileBottomNav({
  activeSection,
  heavyDealsCount,
  unreadAlertsCount,
  onSelectSection,
  onOpenMoreMenu,
}: MobileBottomNavProps) {
  const tabs: Array<{
    id: NavSection;
    label: string;
    icon: typeof Flame;
    badge?: number;
  }> = [
    { id: 'home', label: 'Deals', icon: Flame },
    { id: 'compare', label: 'Compare', icon: Scale },
    { id: 'market', label: 'Market', icon: LayoutGrid },
    {
      id: 'deals',
      label: 'Coupons',
      icon: Tag,
      badge: heavyDealsCount > 0 ? heavyDealsCount : undefined,
    },
  ];

  const isMoreActive = SECONDARY_SECTIONS.has(activeSection);

  return (
    <nav
      aria-label="Mobile bottom navigation"
      data-testid="mobile-bottom-nav"
      className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-[58px] max-w-lg mx-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectSection(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#EA580C] ${
                isActive ? 'text-[#EA580C]' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span className="relative inline-flex">
                <Icon
                  className={`h-5 w-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.85]'}`}
                  aria-hidden="true"
                />
                {tab.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EA580C] text-white font-mono text-[10px] font-bold flex items-center justify-center leading-none">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </span>
              <span className="leading-none">{tab.label}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-0.5 rounded-b-full bg-[#EA580C]"
                />
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMoreMenu}
          aria-label="Open more sections including Alerts, Watchlist, Blog, and Admin"
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#EA580C] ${
            isMoreActive ? 'text-[#EA580C]' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <span className="relative inline-flex">
            <Menu className="h-5 w-5 stroke-[1.9]" aria-hidden="true" />
            {unreadAlertsCount > 0 && (
              <span className="absolute -top-1 -right-1.5 h-2 w-2 rounded-full bg-[#EA580C]" />
            )}
          </span>
          <span className="leading-none">More</span>
          {isMoreActive && (
            <span
              aria-hidden="true"
              className="absolute top-0 inset-x-3 h-0.5 rounded-b-full bg-[#EA580C]"
            />
          )}
        </button>
      </div>
    </nav>
  );
}
