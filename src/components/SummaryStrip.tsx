import { formatCountdown, formatRelativeTime } from '../utils/pricing';

interface SummaryStripProps {
  locationCity: string;
  totalProducts: number;
  platformCount: number;
  activeDropsCount: number;
  maxDiscountPercent: number;
  unreadAlertsCount: number;
  alertThresholdPercent: number;
  msUntilNextScan: number;
  lastScanAt: string;
  scanCount: number;
  autoScanEnabled: boolean;
  onOpenAlerts: () => void;
  onFilterActiveDrops: () => void;
}

export function SummaryStrip({
  locationCity,
  totalProducts,
  platformCount,
  activeDropsCount,
  maxDiscountPercent,
  unreadAlertsCount,
  alertThresholdPercent,
  msUntilNextScan,
  lastScanAt,
  scanCount,
  autoScanEnabled,
  onOpenAlerts,
  onFilterActiveDrops,
}: SummaryStripProps) {
  return (
    <section
      aria-label={`${locationCity} market overview`}
      className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden"
    >
      <div className="bg-white p-4 sm:p-5">
        <p className="text-xs font-medium text-slate-500">Tracked SKUs in {locationCity}</p>
        <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900">
          {totalProducts}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Across {platformCount} serviceable nearby apps
        </p>
      </div>

      <button
        type="button"
        onClick={onFilterActiveDrops}
        className="bg-white p-4 sm:p-5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#EA580C]"
      >
        <p className="text-xs font-medium text-slate-500">
          Active {alertThresholdPercent}%+ Drops
        </p>
        <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#15803D]">
          {activeDropsCount}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Peak drop{' '}
          <span className="font-mono tabular-nums font-medium text-slate-700">
            {maxDiscountPercent}% off
          </span>
        </p>
      </button>

      <button
        type="button"
        onClick={onOpenAlerts}
        className="bg-white p-4 sm:p-5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#EA580C]"
      >
        <p className="text-xs font-medium text-slate-500">Unread Drop Alerts</p>
        <p
          className={`mt-1.5 font-mono tabular-nums text-2xl font-semibold ${
            unreadAlertsCount > 0 ? 'text-[#EA580C]' : 'text-slate-900'
          }`}
        >
          {unreadAlertsCount}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Triggers at &ge;{alertThresholdPercent}% off MRP
        </p>
      </button>

      <div className="bg-white p-4 sm:p-5">
        <p className="text-xs font-medium text-slate-500">Next 15-Min Auto-Scan</p>
        <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900">
          {autoScanEnabled ? formatCountdown(msUntilNextScan) : 'Paused'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Scan #{scanCount} <span aria-hidden="true">·</span> {formatRelativeTime(lastScanAt)}
        </p>
      </div>
    </section>
  );
}
