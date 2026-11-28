import {
  Bell,
  Bookmark,
  Flame,
  LayoutGrid,
  LocateFixed,
  MapPin,
  Newspaper,
  Scale,
  Shield,
  Store,
  Tag,
  X,
} from 'lucide-react';
import { NAGPUR_PLATFORMS } from '../data/nagpurCatalog';
import type {
  AdSenseConfig,
  IndianLocation,
  MarketSettings,
  NavSection,
} from '../types/market';
import { formatCountdown } from '../utils/pricing';
import { AdUnit } from './AdUnit';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  heavyDealsCount: number;
  unreadAlertsCount: number;
  watchlistCount: number;
  settings: MarketSettings;
  location: IndianLocation;
  isDetectingGps: boolean;
  onOpenLocationModal: () => void;
  onDetectGps: () => void;
  adsense: AdSenseConfig;
  onUpdateSettings: (patch: Partial<MarketSettings>) => void;
  msUntilNextScan: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  heavyDealsCount,
  unreadAlertsCount,
  watchlistCount,
  settings,
  location,
  isDetectingGps,
  onOpenLocationModal,
  onDetectGps,
  adsense,
  onUpdateSettings,
  msUntilNextScan,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutGrid;
    count?: number;
  }> = [
    { id: 'home', label: 'Latest Deals', icon: Flame },
    { id: 'compare', label: 'Compare Prices', icon: Scale },
    { id: 'market', label: 'Live Market', icon: LayoutGrid },
    { id: 'deals', label: 'Deals & Coupons', icon: Tag, count: heavyDealsCount },
    { id: 'autoblog', label: 'Auto-Blogger', icon: Newspaper },
    { id: 'alerts', label: 'Price Drop Alerts', icon: Bell, count: unreadAlertsCount },
    { id: 'watchlist', label: 'Watchlist & Rules', icon: Bookmark, count: watchlistCount },
    { id: 'platforms', label: 'Stores & Compare', icon: Store },
    { id: 'admin', label: 'Admin & Revenue', icon: Shield },
  ];

  const handleNavClick = (section: NavSection) => {
    onSelectSection(section);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200 overflow-y-auto">
      <div>
        {/* Brand Wordmark */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200">
          <div>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('home');
              }}
              className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] rounded-sm"
            >
              Secret Deals
            </a>
            <p className="text-[11px] text-slate-500">All-India Heavy Deals &amp; Price Tracker</p>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary navigation" className="px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && item.count > 0 && (
                  <span
                    className={`font-mono tabular-nums text-xs font-semibold shrink-0 ${
                      isActive ? 'text-orange-300' : 'text-[#EA580C]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Pan-India Active Delivery Location Card */}
        <div className="px-5 py-4 border-t border-slate-200 space-y-3">
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-[#EA580C] shrink-0" aria-hidden="true" />
                  <span>Active India Location</span>
                </p>
                <p
                  className="mt-0.5 text-xs font-semibold text-slate-900 truncate"
                  data-testid="sidebar-active-city"
                >
                  {location.city}, {location.state}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {location.locality} ({location.pincode})
                </p>
              </div>
            </div>

            <p className="text-[11px] font-medium text-[#15803D]">
              {location.serviceablePlatforms.length} of {NAGPUR_PLATFORMS.length} instant apps nearby
            </p>

            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenLocationModal();
                }}
                className="flex-1 h-8 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Change City / PIN
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onDetectGps();
                }}
                disabled={isDetectingGps}
                aria-label="Detect my GPS location"
                className="inline-flex h-8 items-center gap-1 rounded bg-[#EA580C] px-2.5 text-[11px] font-semibold text-white hover:bg-[#C2410C] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <LocateFixed
                  className={`h-3 w-3 ${isDetectingGps ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>GPS</span>
              </button>
            </div>
          </div>

          {/* Alert Threshold Control */}
          <div className="pt-1">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="alert-threshold-range"
                className="text-xs font-medium text-slate-500"
              >
                Drop Alert Threshold
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                {settings.alertThresholdPercent}%+ off
              </span>
            </div>
            <input
              id="alert-threshold-range"
              type="range"
              min={10}
              max={60}
              step={5}
              value={settings.alertThresholdPercent}
              onChange={(e) =>
                onUpdateSettings({ alertThresholdPercent: Number(e.target.value) })
              }
              className="w-full accent-[#EA580C] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
              <span>10%</span>
              <span>25% default</span>
              <span>60%</span>
            </div>
          </div>
        </div>

        {/* Sidebar High-CPC Ad Placement */}
        <div className="px-4 pb-4">
          <AdUnit
            adsense={adsense}
            placement="sidebar_unit"
            compact
            onConfigureAds={() => handleNavClick('admin')}
          />
        </div>
      </div>

      {/* Auto-Scan Cadence Control */}
      <div className="px-5 py-4 border-t border-slate-200 bg-slate-50/70 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-700">15-Min Auto-Scan</span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoScanEnabled}
            aria-label="Toggle 15-minute automatic market scan"
            onClick={() =>
              onUpdateSettings({ autoScanEnabled: !settings.autoScanEnabled })
            }
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] focus-visible:ring-offset-1 ${
              settings.autoScanEnabled ? 'bg-[#EA580C]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                settings.autoScanEnabled ? 'translate-x-4.5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
        <p className="mt-1.5 text-xs text-slate-500">
          {settings.autoScanEnabled ? (
            <>
              Next refresh in{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800">
                {formatCountdown(msUntilNextScan)}
              </span>
            </>
          ) : (
            'Auto-refresh paused'
          )}
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
