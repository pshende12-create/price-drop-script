import { useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, MapPin, Search } from 'lucide-react';
import {
  getPlatformEta,
  getPlatformHubLabel,
} from '../data/indiaLocations';
import {
  ALL_CATEGORIES,
  ALL_PLATFORM_IDS,
  PLATFORM_BY_ID,
} from '../data/nagpurCatalog';
import type {
  CategoryId,
  IndianLocation,
  MonetizationConfig,
  PlatformId,
  Product,
} from '../types/market';
import { buildDirectProductUrl } from '../utils/monetization';
import {
  buildCrossStoreComparisons,
  computePlatformSummaries,
  formatINR,
  formatRelativeTime,
  getSevenDayLowPrice,
} from '../utils/pricing';
import { CategoryImage } from './CategoryImage';

interface PlatformCompareViewProps {
  products: Product[];
  alertThresholdPercent: number;
  location: IndianLocation;
  monetization: MonetizationConfig;
  onOpenLocationModal: () => void;
  onFilterByPlatform: (platformId: PlatformId) => void;
  onSelectProduct: (product: Product) => void;
}

export function PlatformCompareView({
  products,
  alertThresholdPercent,
  location,
  monetization,
  onOpenLocationModal,
  onFilterByPlatform,
  onSelectProduct,
}: PlatformCompareViewProps) {
  const [compareMode, setCompareMode] = useState<'multi' | 'all'>('multi');
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const serviceableIds = location.serviceablePlatforms;
  const unavailableIds = ALL_PLATFORM_IDS.filter((id) => !serviceableIds.includes(id));

  const summaries = useMemo(
    () => computePlatformSummaries(products, serviceableIds, alertThresholdPercent),
    [products, serviceableIds, alertThresholdPercent]
  );

  const comparisonGroups = useMemo(() => {
    const groups = buildCrossStoreComparisons(products, compareMode === 'multi' ? 2 : 1);
    const q = searchQuery.trim().toLowerCase();
    return groups.filter((group) => {
      if (categoryFilter !== 'all' && group.category !== categoryFilter) {
        return false;
      }
      if (q.length > 0) {
        const hay = `${group.name} ${group.brand} ${group.packSize} ${group.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, compareMode, categoryFilter, searchQuery]);

  const multiStoreCount = useMemo(
    () => buildCrossStoreComparisons(products, 2).length,
    [products]
  );

  return (
    <div className="space-y-8">
      {/* SECTION 1: SIDE-BY-SIDE CROSS-STORE PRICE COMPARISON */}
      <section aria-label={`${location.city} cross-store price comparison`} className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Cross-Store Price Comparison in {location.city}
            </h2>
            <p className="text-sm text-slate-500">
              Comparing exact SKUs across {serviceableIds.length} serviceable instant &amp; online delivery apps for {location.locality}, {location.city} ({location.pincode}).
            </p>
          </div>
          <div
            className="inline-flex items-center rounded-md bg-slate-100 p-0.5"
            role="group"
            aria-label="Comparison scope"
          >
            <button
              type="button"
              onClick={() => setCompareMode('multi')}
              aria-pressed={compareMode === 'multi'}
              className={`h-8 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                compareMode === 'multi'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Multi-Store SKUs ({multiStoreCount})
            </button>
            <button
              type="button"
              onClick={() => setCompareMode('all')}
              aria-pressed={compareMode === 'all'}
              className={`h-8 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                compareMode === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Products ({products.length})
            </button>
          </div>
        </div>

        {/* Comparison Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="compare-search-input" className="sr-only">
              Search compared products
            </label>
            <input
              id="compare-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Compare Fortune oil, Nagpur Santra, Aashirvaad, boAt..."
              className="w-full h-9 rounded-md border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            />
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="compare-category-filter"
              className="text-xs font-medium text-slate-500 whitespace-nowrap"
            >
              Category
            </label>
            <select
              id="compare-category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryId | 'all')}
              className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              <option value="all">All Categories</option>
              {ALL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Comparison Cards */}
        {comparisonGroups.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              No matching products to compare
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Clear your search or switch to All Products to inspect every item available in {location.city}.
            </p>
          </div>
        ) : (
          <div className="space-y-4" data-testid="cross-store-comparisons">
            {comparisonGroups.map((group) => {
              const bestSavingsVsMrp = Math.max(0, group.mrp - group.lowestPrice);
              const bestPlatform = PLATFORM_BY_ID[group.bestOffer.platformId];

              return (
                <article
                  key={group.skuGroupId}
                  data-testid="comparison-group"
                  className="rounded-lg border border-slate-200 bg-white overflow-hidden"
                >
                  {/* Group Header */}
                  <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <CategoryImage
                        category={group.category}
                        alt={`${group.brand} ${group.name}`}
                        className="h-12 w-12"
                      />
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">
                          {group.brand} <span aria-hidden="true">·</span> {group.packSize}{' '}
                          <span aria-hidden="true">·</span> {group.category}{' '}
                          <span aria-hidden="true">·</span> MRP{' '}
                          <span className="font-mono tabular-nums line-through">
                            {formatINR(group.mrp)}
                          </span>
                        </p>
                        <h3 className="mt-0.5 font-display text-base font-semibold text-slate-900">
                          {group.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Best on{' '}
                          <span className="font-semibold text-slate-900">
                            {bestPlatform.name}
                          </span>{' '}
                          at{' '}
                          <span className="font-mono tabular-nums font-semibold text-[#15803D]">
                            {formatINR(group.lowestPrice)} (-{group.maxDiscountPercent}%)
                          </span>
                          {group.priceSpread > 0 && (
                            <>
                              {' '}
                              <span aria-hidden="true">·</span> Save extra{' '}
                              <span className="font-mono tabular-nums font-semibold text-[#15803D]">
                                {formatINR(group.priceSpread)}
                              </span>{' '}
                              vs highest store
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 text-left sm:text-right">
                      <div>
                        <p className="text-[11px] text-slate-500">
                          {group.offers.length} {group.offers.length === 1 ? `${location.city} store` : `${location.city} stores`}
                        </p>
                        <p className="font-mono tabular-nums text-sm font-semibold text-[#15803D]">
                          Up to {formatINR(bestSavingsVsMrp)} off MRP
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Store-by-Store Offer Matrix */}
                  <div className="divide-y divide-slate-200/80">
                    {group.offers.map((offer, idx) => {
                      const store = PLATFORM_BY_ID[offer.platformId];
                      const diffFromBest = Math.max(0, offer.currentPrice - group.lowestPrice);
                      const savings = Math.max(0, offer.mrp - offer.currentPrice);
                      const sevenDayLow = getSevenDayLowPrice(offer);
                      const referralCfg = monetization.referrals[offer.platformId];
                      const directBuyUrl = buildDirectProductUrl(
                        offer,
                        referralCfg,
                        monetization.productCustomLinks[offer.id]
                      );

                      const localEta = getPlatformEta(
                        offer.platformId,
                        location,
                        offer.deliveryEta
                      );
                      const localHubs = getPlatformHubLabel(offer.platformId, location);

                      return (
                        <div
                          key={offer.id}
                          data-testid="comparison-offer-row"
                          className={`px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                            idx === 0 && group.offers.length > 1 ? 'bg-emerald-50/30' : 'bg-white'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="text-sm font-semibold text-slate-900">
                                {store.name}
                              </span>
                              {idx === 0 && (
                                <span className="text-xs font-semibold text-[#15803D]">
                                  Lowest in {location.city}
                                </span>
                              )}
                              {diffFromBest > 0 && (
                                <span className="font-mono tabular-nums text-xs font-medium text-[#EA580C]">
                                  +{formatINR(diffFromBest)} more
                                </span>
                              )}
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span
                                className={`text-xs ${
                                  offer.inStock ? 'text-[#15803D]' : 'text-red-600'
                                }`}
                              >
                                {offer.inStock ? 'In stock' : 'Out of stock'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500">
                              ETA {localEta} <span aria-hidden="true">·</span> Hubs:{' '}
                              {localHubs} <span aria-hidden="true">·</span>{' '}
                              <span className="font-mono tabular-nums">
                                7d Low {formatINR(sevenDayLow)}
                              </span>{' '}
                              <span aria-hidden="true">·</span> Updated{' '}
                              {formatRelativeTime(offer.lastUpdatedAt)}
                            </p>
                            {referralCfg?.referralCode && (
                              <p className="text-[11px] font-mono text-slate-600">
                                Referral Code: <span className="font-semibold">{referralCfg.referralCode}</span>
                                {referralCfg.referralNote ? ` (${referralCfg.referralNote})` : ''}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0">
                            <div className="text-left lg:text-right">
                              <p className="font-mono tabular-nums text-base font-semibold text-slate-900">
                                {formatINR(offer.currentPrice)}{' '}
                                <span className="text-xs font-normal text-slate-400 line-through">
                                  {formatINR(offer.mrp)}
                                </span>
                              </p>
                              <p className="font-mono tabular-nums text-xs font-semibold text-[#15803D]">
                                -{offer.discountPercent}% · Save {formatINR(savings)}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectProduct(offer)}
                                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                              >
                                Details &amp; 7d Chart
                              </button>
                              <a
                                href={directBuyUrl}
                                target="_blank"
                                rel="noopener noreferrer sponsored"
                                aria-label={`Buy ${offer.name} directly on ${store.name}`}
                                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#EA580C] px-3.5 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
                              >
                                <span>Buy Now</span>
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2: SERVICEABLE APPS IN USER'S DETECTED INDIAN CITY */}
      <section aria-label={`${location.city} platform coverage`} className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Active Instant &amp; Online Apps Serving {location.city} ({summaries.length}/{ALL_PLATFORM_IDS.length})
            </h2>
            <p className="text-sm text-slate-500">
              Detected delivery coverage for {location.locality}, {location.city}, {location.state} ({location.pincode}) ranked by active {alertThresholdPercent}%+ price drops.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLocationModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <MapPin className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
            <span>Change City / PIN</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {summaries.map((summary) => {
            const meta = PLATFORM_BY_ID[summary.platformId];
            const localEta = getPlatformEta(summary.platformId, location, meta.nagpurEta);
            const localHubs = getPlatformHubLabel(summary.platformId, location);
            const storeTopProducts = products
              .filter((p) => p.platformId === summary.platformId)
              .sort((a, b) => b.discountPercent - a.discountPercent)
              .slice(0, 2);

            return (
              <article
                key={summary.platformId}
                className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {meta.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {meta.deliveryType} <span aria-hidden="true">·</span> ETA {localEta}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums text-lg font-semibold text-[#15803D]">
                        {summary.activeDropsCount}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {alertThresholdPercent}%+ drops
                      </p>
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs text-slate-600">
                    {location.city} Hubs: {localHubs}
                  </p>

                  <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-3 gap-3">
                    <div>
                      <p className="text-[11px] text-slate-500">Tracked SKUs</p>
                      <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 mt-0.5">
                        {summary.productCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Avg Discount</p>
                      <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 mt-0.5">
                        {summary.averageDiscountPercent}%
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Peak Drop</p>
                      <p className="font-mono tabular-nums text-sm font-semibold text-[#15803D] mt-0.5">
                        -{summary.maxDiscountPercent}%
                      </p>
                    </div>
                  </div>

                  {/* Top Store Deals with Direct Buy Now */}
                  {storeTopProducts.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                      <p className="text-[11px] font-medium text-slate-500">
                        Top Deals on {meta.name}
                      </p>
                      {storeTopProducts.map((deal) => {
                        const dealBuyUrl = buildDirectProductUrl(
                          deal,
                          monetization.referrals[deal.platformId],
                          monetization.productCustomLinks[deal.id]
                        );
                        return (
                          <div
                            key={deal.id}
                            className="flex items-center justify-between gap-2 text-xs rounded-md bg-slate-50/80 border border-slate-100 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onSelectProduct(deal)}
                                className="text-left font-medium text-slate-800 hover:text-[#EA580C] truncate block max-w-[230px]"
                              >
                                {deal.name}
                              </button>
                              <p className="font-mono tabular-nums text-[11px] text-slate-500">
                                {deal.packSize} ·{' '}
                                <span className="font-semibold text-slate-900">
                                  {formatINR(deal.currentPrice)}
                                </span>{' '}
                                <span className="line-through text-slate-400">
                                  {formatINR(deal.mrp)}
                                </span>{' '}
                                <span className="font-semibold text-[#15803D]">
                                  (-{deal.discountPercent}%)
                                </span>
                              </p>
                            </div>
                            <a
                              href={dealBuyUrl}
                              target="_blank"
                              rel="noopener noreferrer sponsored"
                              aria-label={`Buy ${deal.name} directly on ${meta.name}`}
                              className="inline-flex h-7 items-center gap-1 rounded bg-[#EA580C] px-2.5 text-[11px] font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap shrink-0"
                            >
                              <span>Buy Now</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-xs text-slate-500">
                    Lowest item:{' '}
                    <span className="font-mono tabular-nums font-medium text-slate-800">
                      {formatINR(summary.cheapestItemPrice)}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onFilterByPlatform(summary.platformId)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:text-[#C2410C] whitespace-nowrap"
                  >
                    <span>View all {meta.shortName} deals</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {unavailableIds.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              Not currently serviceable in {location.city} ({location.pincode}):
            </span>{' '}
            {unavailableIds.map((id) => PLATFORM_BY_ID[id].name).join(', ')}. Switch city or enter another Indian PIN code to check coverage elsewhere.
          </div>
        )}
      </section>
    </div>
  );
}
