import { useState } from 'react';
import { Bell, BellRing, Check, CheckCheck, ExternalLink } from 'lucide-react';
import { getPlatformEta, getPlatformHubLabel } from '../data/indiaLocations';
import { PLATFORM_BY_ID } from '../data/nagpurCatalog';
import type {
  IndianLocation,
  MonetizationConfig,
  PriceAlert,
  Product,
} from '../types/market';
import { buildDirectProductUrl } from '../utils/monetization';
import {
  formatINR,
  formatRelativeTime,
  getProductComparisonHint,
  getSevenDayLowPrice,
} from '../utils/pricing';
import { CategoryImage } from './CategoryImage';

interface AlertsViewProps {
  alerts: PriceAlert[];
  products: Product[];
  alertThresholdPercent: number;
  location: IndianLocation;
  monetization: MonetizationConfig;
  browserNotifState: 'default' | 'granted' | 'denied' | 'unsupported';
  onRequestBrowserNotifications: () => void;
  onMarkAlertRead: (alertId: string) => void;
  onMarkAllRead: () => void;
  onSelectProduct: (product: Product) => void;
}

export function AlertsView({
  alerts,
  products,
  alertThresholdPercent,
  location,
  monetization,
  browserNotifState,
  onRequestBrowserNotifications,
  onMarkAlertRead,
  onMarkAllRead,
  onSelectProduct,
}: AlertsViewProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'unread' | 'steep'>('all');

  const productById = new Map(products.map((p) => [p.id, p]));
  const unreadCount = alerts.filter((a) => !a.read).length;

  const visibleAlerts = alerts.filter((alert) => {
    if (filterMode === 'unread') return !alert.read;
    if (filterMode === 'steep') return alert.discountPercent >= 35;
    return true;
  });

  return (
    <section aria-label="Price drop alerts" className="space-y-4">
      {/* Alerts Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div
          className="flex items-center gap-1 p-0.5 rounded-md bg-slate-100"
          role="group"
          aria-label="Filter alerts"
        >
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            aria-pressed={filterMode === 'all'}
            className={`h-8 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              filterMode === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({alerts.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('unread')}
            aria-pressed={filterMode === 'unread'}
            className={`h-8 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              filterMode === 'unread'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Unread ({unreadCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('steep')}
            aria-pressed={filterMode === 'steep'}
            className={`h-8 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              filterMode === 'steep'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            35%+ Steep Drops
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {browserNotifState !== 'unsupported' && (
            <button
              type="button"
              onClick={onRequestBrowserNotifications}
              disabled={browserNotifState === 'granted' || browserNotifState === 'denied'}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-65 whitespace-nowrap"
            >
              <BellRing className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
              <span>
                {browserNotifState === 'granted'
                  ? 'Browser Push Active'
                  : browserNotifState === 'denied'
                    ? 'Browser Push Blocked'
                    : 'Enable Browser Alerts'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onMarkAllRead}
            disabled={unreadCount === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mark all read</span>
          </button>
        </div>
      </div>

      {/* Alerts List */}
      {visibleAlerts.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-14 text-center">
          <Bell className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
          <p className="mt-3 font-display text-base font-semibold text-slate-900">
            No price drop alerts in this view
          </p>
          <p className="mt-1 text-sm text-slate-500">
            New alerts appear automatically whenever prices in {location.city} drop by {alertThresholdPercent}% or more during 15-minute scans.
          </p>
        </div>
      ) : (
        <div
          className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-200"
          data-testid="alerts-list"
        >
          {visibleAlerts.map((alert) => {
            const platform = PLATFORM_BY_ID[alert.platformId];
            const linkedProduct = productById.get(alert.productId);
            const dropRupees = Math.max(0, alert.previousPrice - alert.newPrice);
            const savingsVsMrp = Math.max(0, alert.mrp - alert.newPrice);
            const sevenDayLow = linkedProduct
              ? getSevenDayLowPrice(linkedProduct)
              : alert.newPrice;
            const compHint = linkedProduct
              ? getProductComparisonHint(products, linkedProduct)
              : null;
            const bestStore = compHint ? PLATFORM_BY_ID[compHint.cheapestPlatformId] : null;
            const referralCfg = monetization.referrals[alert.platformId];

            const fallbackProduct: Product = linkedProduct ?? {
              id: alert.productId,
              skuGroupId: alert.productId,
              name: alert.productName,
              brand: alert.brand,
              packSize: alert.packSize,
              category: 'Staples & Oils',
              platformId: alert.platformId,
              mrp: alert.mrp,
              currentPrice: alert.newPrice,
              previousPrice: alert.previousPrice,
              discountPercent: alert.discountPercent,
              scanDropPercent: alert.scanDropPercent,
              inStock: true,
              deliveryEta: platform.nagpurEta,
              productUrl: platform.storeUrl,
              lastUpdatedAt: alert.triggeredAt,
              history: [],
            };

            const directBuyUrl = buildDirectProductUrl(
              fallbackProduct,
              referralCfg,
              monetization.productCustomLinks[alert.productId]
            );

            const localEta = getPlatformEta(
              alert.platformId,
              location,
              fallbackProduct.deliveryEta
            );
            const localHubs = getPlatformHubLabel(alert.platformId, location);

            return (
              <article
                key={alert.id}
                data-testid="alert-item"
                className={`px-5 py-4 transition-colors space-y-3 ${
                  alert.read ? 'bg-white' : 'bg-orange-50/35'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <CategoryImage
                      category={fallbackProduct.category}
                      alt={`${alert.brand} ${alert.productName}`}
                      className="h-12 w-12 mt-0.5"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-semibold text-slate-800">{platform.name}</span>
                        <span aria-hidden="true">·</span>
                        <span>ETA {localEta}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTime(alert.triggeredAt)}</span>
                        {!alert.read && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#EA580C]">New alert</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {alert.productName}{' '}
                        <span className="font-normal text-slate-500">
                          · {alert.brand} · {alert.packSize}
                        </span>
                      </h3>
                      <p className="text-xs text-slate-600">{alert.reason}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 pt-0.5">
                        <span>Category: {fallbackProduct.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Hubs: {localHubs}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          7d Low: {formatINR(sevenDayLow)}
                        </span>
                        {compHint && compHint.storeCount > 1 && bestStore && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                compHint.isLowestInNagpur
                                  ? 'font-medium text-[#15803D]'
                                  : 'font-medium text-[#EA580C]'
                              }
                            >
                              {compHint.isLowestInNagpur
                                ? `Lowest across ${compHint.storeCount} ${location.city} stores`
                                : `${formatINR(compHint.cheaperByAmount)} less on ${bestStore.name}`}
                            </span>
                          </>
                        )}
                        {referralCfg?.referralCode && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-700">
                              Code: {referralCfg.referralCode}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0">
                    <div className="text-left lg:text-right">
                      <p className="font-mono tabular-nums text-base font-semibold text-slate-900">
                        {formatINR(alert.newPrice)}{' '}
                        <span className="text-xs font-normal text-slate-400 line-through">
                          MRP {formatINR(alert.mrp)}
                        </span>
                      </p>
                      <p className="font-mono tabular-nums text-xs font-semibold text-[#15803D]">
                        -{alert.discountPercent}% · Save {formatINR(savingsVsMrp)}
                      </p>
                      <p className="font-mono tabular-nums text-[11px] text-slate-500">
                        Was {formatINR(alert.previousPrice)}
                        {dropRupees > 0 ? ` (down ${formatINR(dropRupees)} this scan)` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {linkedProduct && (
                        <button
                          type="button"
                          onClick={() => onSelectProduct(linkedProduct)}
                          className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Details
                        </button>
                      )}
                      <a
                        href={directBuyUrl}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        aria-label={`Buy ${alert.productName} directly on ${platform.name}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#EA580C] px-3.5 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
                      >
                        <span>Buy Now</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      {!alert.read && (
                        <button
                          type="button"
                          onClick={() => onMarkAlertRead(alert.id)}
                          aria-label={`Mark alert for ${alert.productName} as read`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
