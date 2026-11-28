import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Scale,
  Search,
  Share2,
  Sparkles,
  Store,
  Tag,
  TrendingDown,
  X,
} from 'lucide-react';
import type {
  CouponOffer,
  IndianLocation,
  MonetizationConfig,
  Product,
} from '../types/market';
import { formatINR } from '../utils/pricing';
import {
  buildUniversalSearchComparison,
  resolveProductStudioFallbackImage,
  type UniversalCompareResponse,
} from '../utils/storefrontEngine';
import { SocialShareModal } from './SocialSharePanel';

interface CompareEngineViewProps {
  initialQuery: string;
  allProducts: Product[];
  coupons: CouponOffer[];
  location: IndianLocation;
  monetization: MonetizationConfig;
  onQueryChange: (query: string) => void;
  onSelectProduct: (product: Product) => void;
  onOpenLocationModal: () => void;
}

const POPULAR_COMPARE_SEARCHES = [
  'boAt Airdopes 141',
  'Fortune Sunlite Oil',
  'Amul Taaza Milk',
  'Haldiram Poha',
  'Surf Excel',
  'AMOLED Smartwatch',
  '5G Smartphone',
  'Electric Kettle',
];

export function CompareEngineView({
  initialQuery,
  allProducts,
  coupons,
  location,
  monetization,
  onQueryChange,
  onSelectProduct,
  onOpenLocationModal,
}: CompareEngineViewProps) {
  const [inputValue, setInputValue] = useState(
    initialQuery.trim() || 'boAt Airdopes 141'
  );
  const [activeQuery, setActiveQuery] = useState(
    initialQuery.trim() || 'boAt Airdopes 141'
  );
  const [serverResult, setServerResult] =
    useState<UniversalCompareResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [imgFallbackActive, setImgFallbackActive] = useState(false);
  const [sharingProduct, setSharingProduct] = useState<Product | null>(null);

  useEffect(() => {
    const trimmed = initialQuery.trim();
    if (trimmed && trimmed !== activeQuery) {
      setInputValue(trimmed);
      setActiveQuery(trimmed);
    }
  }, [initialQuery, activeQuery]);

  // Instant client-side computation for zero-lag responsiveness
  const instantResult = useMemo(
    () =>
      buildUniversalSearchComparison(
        activeQuery,
        allProducts,
        location,
        monetization,
        coupons
      ),
    [activeQuery, allProducts, location, monetization, coupons]
  );

  // Sync with backend universal comparison API
  useEffect(() => {
    let cancelled = false;
    setImgFallbackActive(false);
    setIsLoading(true);
    fetch(
      `/api/compare/search?q=${encodeURIComponent(activeQuery)}&pincode=${encodeURIComponent(location.pincode)}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: UniversalCompareResponse | null) => {
        if (!cancelled && data && Array.isArray(data.offers)) {
          setServerResult(data);
        }
      })
      .catch(() => {
        // Instant client result already covers offline/fallback seamlessly
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeQuery, location.pincode]);

  const comparison =
    serverResult && serverResult.query === activeQuery
      ? serverResult
      : instantResult;

  const fallbackHeroImg = useMemo(
    () =>
      resolveProductStudioFallbackImage({
        name: comparison.primaryProductName,
        category: 'Instant Electronics',
      }),
    [comparison.primaryProductName]
  );

  const displayedHeroImg = imgFallbackActive
    ? fallbackHeroImg
    : comparison.primaryImageUrl || fallbackHeroImg;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputValue.trim();
    if (!cleaned) return;
    setActiveQuery(cleaned);
    onQueryChange(cleaned);
  };

  const handleQuickPick = (term: string) => {
    setInputValue(term);
    setActiveQuery(term);
    onQueryChange(term);
  };

  const bestOffer =
    comparison.offers.find((o) => o.isLowestPrice) ?? comparison.offers[0];

  return (
    <div data-testid="compare-engine-view" className="space-y-6 max-w-full overflow-x-clip">
      {/* Header + Universal Search Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#EA580C] flex items-center gap-1.5">
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Universal Price Comparison Engine</span>
            </p>
            <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Compare Any Product Across All Websites
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Search any item to compare live prices, delivery speed, coupons &amp; tracked links across Amazon, Flipkart, Blinkit, Zepto, BigBasket, Instamart, JioMart &amp; DMart Ready.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLocationModal}
            className="self-start sm:self-auto inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-orange-50/70 hover:border-orange-200 transition-colors whitespace-nowrap shrink-0"
          >
            <MapPin className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
            <span>
              {location.city} ({location.pincode})
            </span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <label htmlFor="compare-engine-search" className="sr-only">
              Search any product to compare across all Indian stores
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="compare-engine-search"
              data-testid="compare-search-input"
              type="search"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Search e.g. boAt Airdopes, iPhone 16, Samsung 5G, Fortune Oil, Surf Excel..."
              className="w-full h-11 rounded-lg border border-slate-300 bg-[#F8F9FA] pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#EA580C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]/25"
            />
            {inputValue.length > 0 && (
              <button
                type="button"
                onClick={() => setInputValue('')}
                aria-label="Clear comparison search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            type="submit"
            data-testid="compare-submit-btn"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-5 text-sm font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap shrink-0"
          >
            <Scale className="h-4 w-4" aria-hidden="true" />
            <span>Compare Prices</span>
          </button>
        </form>

        {/* Trending Quick-Compare Suggestions */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap mr-1">
            Popular:
          </span>
          {POPULAR_COMPARE_SEARCHES.map((term) => {
            const isActive = activeQuery.toLowerCase() === term.toLowerCase();
            return (
              <button
                key={term}
                type="button"
                onClick={() => handleQuickPick(term)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-[#EA580C] bg-orange-50 text-[#C2410C]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {term}
              </button>
            );
          })}
        </div>
      </section>

      {/* Product Overview Summary Bar */}
      <section
        aria-label="Comparison summary"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden shrink-0">
            <img
              src={displayedHeroImg}
              alt={comparison.primaryProductName}
              referrerPolicy="no-referrer"
              onError={() => setImgFallbackActive(true)}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-medium text-slate-500 flex flex-wrap items-center gap-1.5">
              <span>Comparing across {comparison.offers.length} stores</span>
              <span aria-hidden="true">·</span>
              <span>
                {comparison.primaryImageSource === 'api_original' && !imgFallbackActive
                  ? 'Original Store Photo'
                  : 'Studio Preview'}
              </span>
              {isLoading && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#EA580C]">Refreshing...</span>
                </>
              )}
            </p>
            <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 leading-snug line-clamp-2">
              {comparison.primaryProductName}
            </h3>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              {comparison.lowestPrice !== null ? (
                <span className="font-mono tabular-nums font-bold text-[#15803D] flex items-center gap-1">
                  <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Best Tracked: {formatINR(comparison.lowestPrice)}
                </span>
              ) : (
                <span className="font-medium text-slate-600">
                  Direct live store search ready across {comparison.offers.length} platforms
                </span>
              )}
              {comparison.maxSpread > 0 && (
                <span className="font-mono tabular-nums font-medium text-[#EA580C]">
                  Save up to {formatINR(comparison.maxSpread)} by picking lowest store
                </span>
              )}
            </div>
          </div>
        </div>

        {bestOffer && (
          <a
            href={bestOffer.buyUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <span>
              {bestOffer.price !== null
                ? `Best Deal on ${bestOffer.shortName}`
                : `Check Live on ${bestOffer.shortName}`}
            </span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      </section>

      {/* Side-by-Side Store Offer Cards */}
      <section aria-label="Store-by-store comparison results" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
            All Websites &amp; Nearby Apps ({comparison.offers.length})
          </h3>
          <span className="text-xs text-slate-500">
            Sorted lowest price first · Affiliate tracking active
          </span>
        </div>

        <div
          data-testid="compare-offers-grid"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {comparison.offers.map((offer) => {
            const isVerified = offer.status === 'verified_live';
            const isCatalog = offer.status === 'catalog_tracked';

            return (
              <article
                key={offer.storeKey}
                data-testid="compare-offer-card"
                className={`rounded-xl border bg-white p-4 flex flex-col justify-between gap-4 transition-shadow hover:shadow-md ${
                  offer.isLowestPrice
                    ? 'border-emerald-400 ring-1 ring-emerald-200'
                    : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Store
                          className={`h-4 w-4 shrink-0 ${
                            offer.isLowestPrice ? 'text-[#15803D]' : 'text-slate-500'
                          }`}
                          aria-hidden="true"
                        />
                        <h4 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                          {offer.storeName}
                        </h4>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1 truncate">
                        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{offer.deliveryEta}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{offer.localHubs}</span>
                      </p>
                    </div>

                    {offer.isLowestPrice ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-[#15803D] whitespace-nowrap shrink-0">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Lowest Price
                      </span>
                    ) : isVerified ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50/70 px-2 py-0.5 text-[11px] font-medium text-[#15803D] whitespace-nowrap shrink-0">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Verified
                      </span>
                    ) : isCatalog ? (
                      <span className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 whitespace-nowrap shrink-0">
                        Catalog Ref
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-[#C2410C] whitespace-nowrap shrink-0">
                        Live Store
                      </span>
                    )}
                  </div>

                  {/* Matched product title if from DB */}
                  {offer.matchedProduct && (
                    <p className="text-xs font-medium text-slate-700 line-clamp-1">
                      {offer.matchedProduct.name} ({offer.matchedProduct.packSize})
                    </p>
                  )}

                  {/* Exact Website Selling Price Block */}
                  <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between gap-2">
                    {offer.price !== null ? (
                      <div className="flex flex-wrap items-baseline gap-2 font-mono tabular-nums">
                        <span className="text-xl font-bold text-slate-900">
                          {formatINR(offer.price)}
                        </span>
                        {offer.mrp !== null && offer.mrp > offer.price && (
                          <span className="text-xs text-slate-400 line-through">
                            {formatINR(offer.mrp)}
                          </span>
                        )}
                        {offer.mrp !== null && offer.mrp > offer.price && (
                          <span className="text-xs font-bold text-[#15803D]">
                            -{Math.round(((offer.mrp - offer.price) / offer.mrp) * 100)}%
                          </span>
                        )}
                      </div>
                    ) : (
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Check Live Store Price
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Opens live search for &ldquo;{activeQuery}&rdquo;
                        </p>
                      </div>
                    )}

                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {offer.trackingBadge}
                    </span>
                  </div>

                  {offer.bestCouponCode && offer.couponSavings > 0 && offer.effectivePrice !== null && (
                    <p className="text-[11px] font-medium text-[#C2410C] flex items-center gap-1">
                      <Tag className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>
                        With <strong className="font-mono">{offer.bestCouponCode}</strong>: Pay{' '}
                        <strong className="font-mono">{formatINR(offer.effectivePrice)}</strong>{' '}
                        (extra {formatINR(offer.couponSavings)} bank/coupon off)
                      </span>
                    </p>
                  )}
                </div>

                {/* Action Row */}
                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={offer.buyUrl}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    data-testid="compare-buy-link"
                    className={`flex-1 inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      offer.isLowestPrice
                        ? 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    <span>
                      {offer.effectivePrice !== null
                        ? `Buy on ${offer.shortName}`
                        : `Compare on ${offer.shortName}`}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>

                  {offer.matchedProduct && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSharingProduct(offer.matchedProduct!)}
                        aria-label={`Share ${offer.matchedProduct.name} on ${offer.storeName}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#EA580C] transition-colors shrink-0"
                      >
                        <Share2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectProduct(offer.matchedProduct!)}
                        className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        History
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {sharingProduct && (
        <SocialShareModal
          product={sharingProduct}
          coupons={coupons}
          monetization={monetization}
          onClose={() => setSharingProduct(null)}
        />
      )}
    </div>
  );
}
