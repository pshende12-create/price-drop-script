import { LocateFixed, MapPin, Menu, RefreshCw, Scale, Search, X } from 'lucide-react';
import type { IndianLocation, NavSection } from '../types/market';

interface TopBarProps {
  activeSection: NavSection;
  location: IndianLocation;
  isDetectingGps: boolean;
  onOpenLocationModal: () => void;
  onDetectGps: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSubmitCompare: (query: string) => void;
  onTriggerScan: () => void;
  isScanning: boolean;
  onOpenMobileMenu: () => void;
  onGoHome: () => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  home: 'Latest Deals',
  compare: 'Compare Prices',
  market: 'Live Market',
  deals: 'Deals & Coupons',
  autoblog: 'Blogger Auto-Post Studio',
  alerts: 'Price Drop Alerts',
  watchlist: 'Watchlist & Rules',
  platforms: 'Stores & Compare',
  admin: 'Admin & Revenue',
};

export function TopBar({
  activeSection,
  location,
  isDetectingGps,
  onOpenLocationModal,
  onDetectGps,
  searchQuery,
  onSearchChange,
  onSubmitCompare,
  onTriggerScan,
  isScanning,
  onOpenMobileMenu,
  onGoHome,
}: TopBarProps) {
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchQuery.trim();
    if (cleaned.length > 0) {
      onSubmitCompare(cleaned);
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="flex items-center justify-between gap-2 sm:gap-3 lg:gap-6 px-3 sm:px-6 lg:px-8 h-14 lg:h-16">
        {/* Zone 1: Mobile Brand/Menu + Location Switcher + Active Section */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="hidden sm:inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="lg:hidden font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 mr-1"
          >
            Secret Deals
          </button>

          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onOpenLocationModal}
              data-testid="topbar-location-button"
              aria-label={`Change delivery location, currently ${location.city} ${location.pincode}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 sm:px-2.5 text-xs font-medium text-slate-800 hover:bg-orange-50/70 hover:border-orange-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#EA580C] shrink-0" aria-hidden="true" />
              <span className="max-w-[78px] sm:max-w-[140px] truncate font-semibold text-slate-900">
                {location.city}
              </span>
              <span className="hidden md:inline font-mono text-[11px] text-slate-500">
                {location.pincode}
              </span>
            </button>

            <button
              type="button"
              onClick={onDetectGps}
              disabled={isDetectingGps}
              title="Auto-detect my GPS location"
              aria-label="Auto-detect my current GPS location"
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#EA580C] disabled:opacity-60 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              <LocateFixed
                className={`h-4 w-4 ${isDetectingGps ? 'animate-spin text-[#EA580C]' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          <span className="hidden xl:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <h1 className="hidden xl:block font-display text-base font-semibold text-slate-900 truncate">
            {SECTION_LABELS[activeSection]}
          </h1>
        </div>

        {/* Zone 2: Universal Search & Compare Across Websites */}
        <form onSubmit={handleFormSubmit} className="flex-1 max-w-md hidden sm:block">
          <label htmlFor="global-market-search" className="sr-only">
            Search and compare products across all stores in {location.city}
          </label>
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="global-market-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={`Search or press Enter to compare in ${location.city}...`}
              className="w-full h-10 rounded-lg border border-slate-200 bg-[#F8F9FA] pl-9 pr-20 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]/25"
            />
            {searchQuery.length > 0 && (
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search query"
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="submit"
                  title="Compare this product across all websites"
                  className="inline-flex h-7 items-center gap-1 rounded bg-slate-900 px-2 text-[11px] font-semibold text-white hover:bg-[#EA580C] transition-colors"
                >
                  <Scale className="h-3 w-3" aria-hidden="true" />
                  <span>Compare</span>
                </button>
              </div>
            )}
          </div>
        </form>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onTriggerScan}
            disabled={isScanning}
            className="inline-flex h-9 lg:h-10 items-center gap-1.5 sm:gap-2 rounded-lg bg-[#EA580C] px-2.5 sm:px-4 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#C2410C] disabled:opacity-65 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] focus-visible:ring-offset-2"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 ${isScanning ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="sm:hidden">{isScanning ? 'Scanning' : 'Scan'}</span>
            <span className="hidden sm:inline">
              {isScanning ? `Scanning ${location.city}...` : 'Scan Market Now'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
