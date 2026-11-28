import { Fragment, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  LayoutGrid,
  List,
  Minus,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  getPlatformEta,
  getPlatformHubLabel,
} from '../data/indiaLocations';
import {
  ALL_CATEGORIES,
  NAGPUR_PLATFORMS,
  PLATFORM_BY_ID,
} from '../data/nagpurCatalog';
import type {
  CategoryId,
  CouponOffer,
  FilterState,
  IndianLocation,
  MonetizationConfig,
  PlatformId,
  Product,
  SortOption,
} from '../types/market';
import { evaluateProductDeal } from '../utils/dealsEngine';
import { buildDirectProductUrl } from '../utils/monetization';
import {
  formatINR,
  formatRelativeTime,
  getProductComparisonHint,
  getSevenDayLowPrice,
} from '../utils/pricing';
import { getPriceTrendInfo } from '../utils/storefrontEngine';
import { AdUnit } from './AdUnit';
import { CategoryImage } from './CategoryImage';
import { SocialShareModal } from './SocialSharePanel';

export interface ConfirmLivePricePayload {
  action: 'report_mismatch' | 'sync_verified';
  livePrice: number;
  liveMrp?: number;
  inStock: boolean;
}

interface MarketViewProps {
  products: Product[];
  allProducts: Product[];
  hiddenProducts: Product[];
  coupons: CouponOffer[];
  totalCount: number;
  location: IndianLocation;
  onOpenLocationModal: () => void;
  filters: FilterState;
  onFiltersChange: (patch: Partial<FilterState>) => void;
  onResetFilters: () => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewMode: 'table' | 'grid';
  onViewModeChange: (mode: 'table' | 'grid') => void;
  alertThresholdPercent: number;
  watchedProductIds: Set<string>;
  monetization: MonetizationConfig;
  onToggleWatch: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  onVerifyProductUrl: (productId: string) => Promise<void>;
  onConfirmProductPrice: (
    productId: string,
    payload: ConfirmLivePricePayload
  ) => Promise<void>;
  onOpenAdmin: () => void;
}

export function MarketView({
  products,
  allProducts,
  hiddenProducts,
  coupons,
  totalCount,
  location,
  onOpenLocationModal,
  filters,
  onFiltersChange,
  onResetFilters,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  alertThresholdPercent,
  watchedProductIds,
  monetization,
  onToggleWatch,
  onSelectProduct,
  onVerifyProductUrl,
  onConfirmProductPrice,
  onOpenAdmin,
}: MarketViewProps) {
  const [showHiddenPanel, setShowHiddenPanel] = useState(false);
  const [hiddenSearch, setHiddenSearch] = useState('');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [editingHiddenId, setEditingHiddenId] = useState<string | null>(null);
  const [confirmPriceInput, setConfirmPriceInput] = useState('');
  const [confirmMrpInput, setConfirmMrpInput] = useState('');
  const [confirmInStock, setConfirmInStock] = useState(true);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirmSaving, setConfirmSaving] = useState(false);
  const [sharingProduct, setSharingProduct] = useState<Product | null>(null);

  const sortedHiddenProducts = [...hiddenProducts]
    .filter((p) => {
      const q = hiddenSearch.trim().toLowerCase();
      if (!q) return true;
      return `${p.name} ${p.brand} ${p.platformId}`.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const aMismatch = a.priceVerification?.status === 'mismatch_hidden' ? 0 : 1;
      const bMismatch = b.priceVerification?.status === 'mismatch_hidden' ? 0 : 1;
      return aMismatch - bMismatch || a.name.localeCompare(b.name);
    });

  const mismatchCount = hiddenProducts.filter(
    (p) => p.priceVerification?.status === 'mismatch_hidden'
  ).length;

  const openConfirmEditor = (prod: Product) => {
    setEditingHiddenId(prod.id);
    setConfirmPriceInput(
      String(prod.priceVerification?.liveStorePrice ?? prod.currentPrice)
    );
    setConfirmMrpInput(
      String(prod.priceVerification?.liveStoreMrp ?? prod.mrp)
    );
    setConfirmInStock(prod.priceVerification?.liveInStock ?? true);
    setConfirmError(null);
  };

  const handleRunVerifyUrl = async (productId: string) => {
    setVerifyingId(productId);
    try {
      await onVerifyProductUrl(productId);
    } finally {
      setVerifyingId(null);
    }
  };

  const handleSubmitConfirmPrice = async (
    e: React.FormEvent,
    productId: string
  ) => {
    e.preventDefault();
    setConfirmError(null);
    const livePrice = Number(confirmPriceInput);
    const liveMrp = confirmMrpInput.trim() ? Number(confirmMrpInput) : undefined;
    if (!Number.isFinite(livePrice) || livePrice <= 0) {
      setConfirmError('Enter the exact positive live price shown on the store.');
      return;
    }
    if (liveMrp !== undefined && (!Number.isFinite(liveMrp) || liveMrp < livePrice)) {
      setConfirmError('MRP must be equal to or greater than the live price.');
      return;
    }
    setConfirmSaving(true);
    try {
      await onConfirmProductPrice(productId, {
        action: 'sync_verified',
        livePrice,
        liveMrp,
        inStock: confirmInStock,
      });
      setEditingHiddenId(null);
    } catch (err) {
      setConfirmError(
        err instanceof Error ? err.message : 'Unable to save verified price.'
      );
    } finally {
      setConfirmSaving(false);
    }
  };
  const serviceableSet = new Set(location.serviceablePlatforms);
  const serviceablePlatforms = NAGPUR_PLATFORMS.filter((p) =>
    serviceableSet.has(p.id)
  );
  const unavailableCount = NAGPUR_PLATFORMS.length - serviceablePlatforms.length;

  const togglePriceSort = () => {
    onSortChange(sortBy === 'price_asc' ? 'price_desc' : 'price_asc');
  };

  const toggleDiscountSort = () => {
    onSortChange(sortBy === 'discount_desc' ? 'discount_asc' : 'discount_desc');
  };

  return (
    <section aria-label={`${location.city} live product price list`} className="space-y-4">
      {/* Mobile-only Search Bar */}
      <div className="sm:hidden">
        <label htmlFor="mobile-market-search" className="sr-only">
          Search products in {location.city}
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="mobile-market-search"
            type="search"
            value={filters.search}
            onChange={(e) => onFiltersChange({ search: e.target.value })}
            placeholder={`Search in ${location.city} (${serviceablePlatforms.length} apps nearby)...`}
            className="w-full h-11 rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          />
        </div>
      </div>

      {/* Store Filter Strip — Serviceable Apps in Active City */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => onFiltersChange({ platformId: 'all' })}
          aria-pressed={filters.platformId === 'all'}
          className={`h-9 px-3.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
            filters.platformId === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          All {location.city} Apps ({serviceablePlatforms.length})
        </button>
        {serviceablePlatforms.map((platform) => {
          const isActive = filters.platformId === platform.id;
          return (
            <button
              key={platform.id}
              type="button"
              onClick={() => onFiltersChange({ platformId: platform.id as PlatformId })}
              aria-pressed={isActive}
              className={`h-9 px-3.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {platform.name}
            </button>
          );
        })}
        {unavailableCount > 0 && (
          <button
            type="button"
            onClick={onOpenLocationModal}
            className="h-9 px-3 rounded-md border border-dashed border-slate-300 bg-slate-50 text-[11px] font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0"
          >
            {unavailableCount} app{unavailableCount > 1 ? 's' : ''} not in {location.pincode}
          </button>
        )}
      </div>

      {/* Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="category-filter"
              className="text-xs font-medium text-slate-500 whitespace-nowrap"
            >
              Category
            </label>
            <select
              id="category-filter"
              value={filters.category}
              onChange={(e) =>
                onFiltersChange({ category: e.target.value as CategoryId | 'all' })
              }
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

          <div className="flex items-center gap-2">
            <label
              htmlFor="sort-products-select"
              className="text-xs font-medium text-slate-500 whitespace-nowrap"
            >
              Sort by
            </label>
            <select
              id="sort-products-select"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              <option value="discount_desc">Discount: High to Low</option>
              <option value="discount_asc">Discount: Low to High</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="drop_desc">Biggest Latest Scan Drop</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() =>
              onFiltersChange({
                onlyDropsAboveThreshold: !filters.onlyDropsAboveThreshold,
              })
            }
            aria-pressed={filters.onlyDropsAboveThreshold}
            className={`h-9 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
              filters.onlyDropsAboveThreshold
                ? 'bg-[#15803D] text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {alertThresholdPercent}%+ Drops Only
          </button>
        </div>

        <div className="flex items-center gap-3 ml-auto">
          <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
            Showing {products.length} of {totalCount}
          </span>
          <div
            className="inline-flex items-center rounded-md bg-slate-100 p-0.5"
            role="group"
            aria-label="Display mode"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('table')}
              aria-pressed={viewMode === 'table'}
              aria-label="Table view"
              className={`inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              aria-pressed={viewMode === 'grid'}
              aria-label="Cards view"
              className={`inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cards</span>
            </button>
          </div>
        </div>
      </div>

      {/* Strict Live Price Cross-Check Banner */}
      <div
        data-testid="price-crosscheck-bar"
        className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <ShieldCheck
            className="h-4 w-4 text-[#15803D] mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">
              Strict Price Cross-Check Active — Exact Store Prices Only
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Showing <span className="font-mono font-semibold text-[#15803D]">{totalCount}</span>{' '}
              verified in-stock deal{totalCount === 1 ? '' : 's'} in {location.city}.{' '}
              <span className="font-mono font-semibold text-slate-800">{hiddenProducts.length}</span>{' '}
              unverified or mismatched item{hiddenProducts.length === 1 ? '' : 's'}
              {mismatchCount > 0 ? ` (${mismatchCount} price/stock mismatch)` : ''} are automatically excluded from the Buy Now list.
            </p>
          </div>
        </div>
        {hiddenProducts.length > 0 && (
          <button
            type="button"
            onClick={() => setShowHiddenPanel((prev) => !prev)}
            aria-expanded={showHiddenPanel}
            data-testid="toggle-hidden-crosscheck-btn"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <span>
              {showHiddenPanel
                ? 'Hide Excluded Items'
                : `Review Hidden (${hiddenProducts.length})`}
            </span>
            {showHiddenPanel ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Empty State */}
      {products.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-14 text-center">
          <p className="font-display text-base font-semibold text-slate-900">
            No listings in {location.city} match your current filters
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Try switching to all serviceable stores in {location.city}, lowering the drop threshold, or clearing your search query.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 inline-flex h-10 items-center rounded-md bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
          >
            Reset All Filters
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" data-testid="market-table">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th scope="col" className="py-3 pl-3.5 pr-2">
                    Product
                  </th>
                  <th scope="col" className="py-3 px-2.5 whitespace-nowrap">
                    {location.city} Store
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right whitespace-nowrap hidden 2xl:table-cell">
                    MRP
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={togglePriceSort}
                      className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] rounded-xs"
                    >
                      <span>Price</span>
                      {sortBy === 'price_asc' ? (
                        <ArrowUp className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                      ) : sortBy === 'price_desc' ? (
                        <ArrowDown className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      )}
                    </button>
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={toggleDiscountSort}
                      className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] rounded-xs"
                    >
                      <span>Discount</span>
                      {sortBy === 'discount_desc' ? (
                        <ArrowDown className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                      ) : sortBy === 'discount_asc' ? (
                        <ArrowUp className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      )}
                    </button>
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-2.5 text-right whitespace-nowrap hidden xl:table-cell"
                  >
                    Last Scan
                  </th>
                  <th scope="col" className="py-3 pl-2 pr-3.5 text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-sm">
                {products.map((product, index) => {
                  const platform = PLATFORM_BY_ID[product.platformId];
                  const isDropAlert = product.discountPercent >= alertThresholdPercent;
                  const isWatched = watchedProductIds.has(product.id);
                  const savings = Math.max(0, product.mrp - product.currentPrice);
                  const sevenDayLow = getSevenDayLowPrice(product);
                  const compHint = getProductComparisonHint(allProducts, product);
                  const bestPlatform = PLATFORM_BY_ID[compHint.cheapestPlatformId];
                  const referralCfg = monetization.referrals[product.platformId];
                  const directBuyUrl = buildDirectProductUrl(
                    product,
                    referralCfg,
                    monetization.productCustomLinks[product.id]
                  );
                  const localEta = getPlatformEta(
                    product.platformId,
                    location,
                    product.deliveryEta
                  );
                  const localHubs = getPlatformHubLabel(product.platformId, location);
                  const dealEval = evaluateProductDeal(product, coupons);
                  const showInFeedAdAfter =
                    (index + 1) % 8 === 0 && index + 1 < products.length;

                  return (
                    <Fragment key={product.id}>
                      <tr
                        data-testid="market-row"
                        className="hover:bg-slate-50/90 transition-colors"
                      >
                        <td className="py-3 pl-3.5 pr-2 min-w-[215px]">
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product)}
                            className="flex items-start gap-2.5 text-left group w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] rounded"
                          >
                            <CategoryImage
                              category={product.category}
                              imageUrl={product.imageUrl}
                              productName={product.name}
                              brand={product.brand}
                              alt={`${product.brand} ${product.name}`}
                              className="h-10 w-10 mt-0.5 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 group-hover:text-[#EA580C] transition-colors truncate max-w-[235px] 2xl:max-w-[300px]">
                                {product.name}
                              </p>
                              <p className="text-xs text-slate-500 truncate max-w-[235px] 2xl:max-w-[300px]">
                                {product.brand} <span aria-hidden="true">·</span> {product.packSize}{' '}
                                <span aria-hidden="true">·</span> {product.category}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                {product.priceVerification?.status === 'verified' && (
                                  <>
                                    <span className="inline-flex items-center gap-0.5 font-medium text-[#15803D]">
                                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                      <span>Verified price</span>
                                    </span>
                                    <span aria-hidden="true">·</span>
                                  </>
                                )}
                                <span className="font-mono tabular-nums">
                                  7d Low {formatINR(sevenDayLow)}
                                </span>
                                {compHint.storeCount > 1 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    {compHint.isLowestInNagpur ? (
                                      <span className="font-medium text-[#15803D]">
                                        Best across {compHint.storeCount} stores
                                      </span>
                                    ) : (
                                      <span className="font-medium text-[#EA580C]">
                                        {formatINR(compHint.cheaperByAmount)} less on {bestPlatform.shortName}
                                      </span>
                                    )}
                                  </>
                                )}
                                {referralCfg?.referralCode && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono text-slate-600">
                                      Code: {referralCfg.referralCode}
                                    </span>
                                  </>
                                )}
                              </p>
                              <p className="sm:hidden mt-1 flex items-center gap-2 text-xs font-mono tabular-nums">
                                <span className="font-semibold text-slate-900">
                                  {formatINR(product.currentPrice)}
                                </span>
                                <span className="text-slate-400 line-through">
                                  {formatINR(product.mrp)}
                                </span>
                                <span
                                  className={`font-semibold ${
                                    isDropAlert ? 'text-[#15803D]' : 'text-slate-600'
                                  }`}
                                >
                                  -{product.discountPercent}%
                                </span>
                                <span className="font-sans text-slate-500 truncate">
                                  {platform.shortName}
                                </span>
                              </p>
                            </div>
                          </button>
                        </td>

                        <td className="py-3 px-2.5 whitespace-nowrap">
                          <p className="text-sm font-medium text-slate-800">{platform.name}</p>
                          <p className="text-xs text-slate-500">
                            {localEta} <span aria-hidden="true">·</span>{' '}
                            <span className={product.inStock ? 'text-[#15803D]' : 'text-red-600'}>
                              {product.inStock ? 'In stock' : 'Out of stock'}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-400 truncate max-w-[140px]">
                            {localHubs}
                          </p>
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono tabular-nums text-xs text-slate-400 line-through whitespace-nowrap hidden 2xl:table-cell">
                          {formatINR(product.mrp)}
                        </td>

                        <td className="py-3 px-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-baseline justify-end gap-1.5">
                            <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                              {formatINR(product.currentPrice)}
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-slate-400 line-through 2xl:hidden">
                              {formatINR(product.mrp)}
                            </span>
                          </div>
                          {dealEval.bestCoupon ? (
                            <p className="font-mono tabular-nums text-[11px] font-medium text-[#EA580C]">
                              {formatINR(dealEval.effectivePrice)} w/ {dealEval.bestCoupon.code}
                            </p>
                          ) : (
                            <p className="font-mono tabular-nums text-[11px] font-medium text-[#15803D]">
                              Save {formatINR(savings)}
                            </p>
                          )}
                        </td>

                        <td className="py-3 px-2.5 text-right whitespace-nowrap">
                          <p
                            className={`font-mono tabular-nums text-sm font-semibold ${
                              isDropAlert ? 'text-[#15803D]' : 'text-slate-700'
                            }`}
                          >
                            -{dealEval.effectiveDiscountPercent}%
                          </p>
                          <p
                            className={`text-[11px] ${
                              dealEval.dealTier === 'mega_drop'
                                ? 'font-semibold text-[#15803D]'
                                : dealEval.dealTier === 'heavy_discount'
                                  ? 'font-medium text-[#EA580C]'
                                  : isDropAlert
                                    ? 'font-medium text-[#15803D]'
                                    : 'text-slate-400'
                            }`}
                          >
                            {dealEval.dealTier !== 'standard'
                              ? dealEval.dealTierLabel
                              : isDropAlert
                                ? 'Alert deal'
                                : 'Standard'}
                          </p>
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono tabular-nums text-xs whitespace-nowrap hidden xl:table-cell">
                          {product.scanDropPercent > 0 ? (
                            <p className="text-[#15803D] font-medium">
                              ↓ {product.scanDropPercent}%
                            </p>
                          ) : product.scanDropPercent < 0 ? (
                            <p className="text-red-600 font-medium">
                              ↑ {Math.abs(product.scanDropPercent)}%
                            </p>
                          ) : (
                            <p className="text-slate-400">Stable</p>
                          )}
                          <p className="font-sans text-[11px] text-slate-400">
                            {formatRelativeTime(product.lastUpdatedAt)}
                          </p>
                        </td>

                        <td className="py-3 pl-2 pr-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onToggleWatch(product)}
                              aria-label={
                                isWatched
                                  ? `Remove ${product.name} on ${platform.name} from watchlist`
                                  : `Watch ${product.name} on ${platform.name}`
                              }
                              aria-pressed={isWatched}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                                isWatched
                                  ? 'border-[#EA580C]/40 bg-orange-50 text-[#EA580C]'
                                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                            >
                              {isWatched ? (
                                <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Bookmark className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSharingProduct(product)}
                              aria-label={`Share ${product.name} on ${platform.name}`}
                              title="Share deal with affiliate link"
                              data-testid="market-row-share-btn"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-[#EA580C] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                            >
                              <Share2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectProduct(product)}
                              aria-label={`Inspect ${product.name} on ${platform.name}`}
                              className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                            >
                              Details
                            </button>
                            <a
                              href={directBuyUrl}
                              target="_blank"
                              rel="noopener noreferrer sponsored"
                              aria-label={`Buy ${product.name} directly on ${platform.name}`}
                              className="inline-flex h-8 items-center gap-1 rounded-md bg-[#EA580C] px-2.5 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                            >
                              <span>Buy Now</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </div>
                        </td>
                      </tr>

                      {showInFeedAdAfter && (
                        <tr>
                          <td colSpan={7} className="p-3 bg-[#F8F9FA]">
                            <AdUnit
                              adsense={monetization.adsense}
                              placement="mid_feed"
                              slotIndex={Math.floor(index / 8)}
                              onConfigureAds={onOpenAdmin}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
          data-testid="market-grid"
        >
          {products.map((product, index) => {
            const platform = PLATFORM_BY_ID[product.platformId];
            const isDropAlert = product.discountPercent >= alertThresholdPercent;
            const isWatched = watchedProductIds.has(product.id);
            const savings = Math.max(0, product.mrp - product.currentPrice);
            const sevenDayLow = getSevenDayLowPrice(product);
            const compHint = getProductComparisonHint(allProducts, product);
            const bestPlatform = PLATFORM_BY_ID[compHint.cheapestPlatformId];
            const referralCfg = monetization.referrals[product.platformId];
            const directBuyUrl = buildDirectProductUrl(
              product,
              referralCfg,
              monetization.productCustomLinks[product.id]
            );
            const localEta = getPlatformEta(
              product.platformId,
              location,
              product.deliveryEta
            );
            const localHubs = getPlatformHubLabel(product.platformId, location);
            const dealEval = evaluateProductDeal(product, coupons);
            const priceTrend = getPriceTrendInfo(product);
            const showInFeedAdAfter =
              (index + 1) % 6 === 0 && index + 1 < products.length;

            return (
              <Fragment key={product.id}>
                <article className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 transition-transform duration-150 hover:-translate-y-0.5">
                  <div>
                    <div className="flex items-start gap-3.5">
                      <CategoryImage
                        category={product.category}
                        imageUrl={product.imageUrl}
                        productName={product.name}
                        brand={product.brand}
                        alt={`${product.brand} ${product.name}`}
                        className="h-16 w-16"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-slate-500 truncate">
                          <span className="font-medium text-slate-700">{platform.name}</span>{' '}
                          <span aria-hidden="true">·</span> {localEta}
                        </p>
                        <h3 className="mt-0.5 text-sm font-semibold text-slate-900 leading-snug line-clamp-2">
                          {product.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 truncate">
                          {product.brand} <span aria-hidden="true">·</span> {product.packSize}{' '}
                          <span aria-hidden="true">·</span> {product.category}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums text-lg font-semibold text-slate-900">
                          {formatINR(product.currentPrice)}
                        </span>
                        <span
                          data-testid="card-price-trend"
                          data-trend={priceTrend.direction}
                          aria-label={priceTrend.ariaLabel}
                          title={priceTrend.ariaLabel}
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono tabular-nums text-[11px] font-semibold whitespace-nowrap ${
                            priceTrend.direction === 'down'
                              ? 'bg-emerald-50 text-[#15803D] border border-emerald-200/80'
                              : priceTrend.direction === 'up'
                                ? 'bg-red-50 text-red-700 border border-red-200/80'
                                : 'bg-slate-100 text-slate-600 border border-slate-200/80'
                          }`}
                        >
                          {priceTrend.direction === 'down' ? (
                            <TrendingDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ) : priceTrend.direction === 'up' ? (
                            <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ) : (
                            <Minus className="h-3 w-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {priceTrend.direction === 'down'
                              ? `-${priceTrend.label}`
                              : priceTrend.direction === 'up'
                                ? `+${priceTrend.label}`
                                : 'Stable 0%'}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-xs text-slate-400 line-through">
                          {formatINR(product.mrp)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span
                          className={`font-mono tabular-nums text-sm font-semibold ${
                            isDropAlert ? 'text-[#15803D]' : 'text-slate-700'
                          }`}
                        >
                          -{dealEval.effectiveDiscountPercent}%
                        </span>
                        <span className="ml-1.5 text-xs font-medium text-[#15803D]">
                          {dealEval.bestCoupon
                            ? `${formatINR(dealEval.effectivePrice)} w/ ${dealEval.bestCoupon.code}`
                            : `Save ${formatINR(savings)}`}
                        </span>
                      </div>
                    </div>

                    {/* Detailed Product Comparison & Scan Metadata Strip */}
                    <div className="mt-3 grid grid-cols-3 gap-px bg-slate-200 border border-slate-200 rounded-md overflow-hidden text-[11px]">
                      <div className="bg-slate-50/70 px-2 py-1.5">
                        <p className="text-slate-500">7d Low</p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900">
                          {formatINR(sevenDayLow)}
                        </p>
                      </div>
                      <div className="bg-slate-50/70 px-2 py-1.5">
                        <p className="text-slate-500">Last Scan</p>
                        <p
                          className={`font-mono tabular-nums font-semibold ${
                            product.scanDropPercent > 0
                              ? 'text-[#15803D]'
                              : product.scanDropPercent < 0
                                ? 'text-red-600'
                                : 'text-slate-600'
                          }`}
                        >
                          {product.scanDropPercent > 0
                            ? `↓ ${product.scanDropPercent}%`
                            : product.scanDropPercent < 0
                              ? `↑ ${Math.abs(product.scanDropPercent)}%`
                              : 'Stable'}
                        </p>
                      </div>
                      <div className="bg-slate-50/70 px-2 py-1.5">
                        <p className="text-slate-500">Status</p>
                        <p className={`font-medium ${product.inStock ? 'text-[#15803D]' : 'text-red-600'}`}>
                          {product.inStock ? 'In stock' : 'Out'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 space-y-1 text-[11px] text-slate-500">
                      <p className="truncate">
                        {location.city} Hubs: <span className="text-slate-700">{localHubs}</span>
                      </p>
                      {compHint.storeCount > 1 && (
                        <p className={compHint.isLowestInNagpur ? 'font-medium text-[#15803D]' : 'font-medium text-[#EA580C]'}>
                          {compHint.isLowestInNagpur
                            ? `Lowest price across ${compHint.storeCount} ${location.city} stores`
                            : `${formatINR(compHint.cheaperByAmount)} cheaper on ${bestPlatform.name} (${formatINR(compHint.cheapestPrice)})`}
                        </p>
                      )}
                      {referralCfg?.referralCode && (
                        <p className="font-mono text-slate-700">
                          Referral Code: <span className="font-semibold">{referralCfg.referralCode}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="flex-1 h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
                    >
                      Details &amp; Chart
                    </button>
                    <a
                      href={directBuyUrl}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      aria-label={`Buy ${product.name} directly on ${platform.name}`}
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-md bg-[#EA580C] px-3.5 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
                    >
                      <span>Buy Now</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onToggleWatch(product)}
                      aria-label={
                        isWatched
                          ? `Remove ${product.name} on ${platform.name} from watchlist`
                          : `Watch ${product.name} on ${platform.name}`
                      }
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors shrink-0 ${
                        isWatched
                          ? 'border-[#EA580C]/40 bg-orange-50 text-[#EA580C]'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {isWatched ? (
                        <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSharingProduct(product)}
                      aria-label={`Share ${product.name} on ${platform.name}`}
                      title="Share deal with affiliate link"
                      data-testid="market-card-share-btn"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#EA580C] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                    >
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </article>

                {showInFeedAdAfter && (
                  <div className="col-span-full">
                    <AdUnit
                      adsense={monetization.adsense}
                      placement="mid_feed"
                      slotIndex={Math.floor(index / 6)}
                      onConfigureAds={onOpenAdmin}
                    />
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      )}

      {/* Excluded / Hidden Products by Strict Price Cross-Check */}
      {showHiddenPanel && hiddenProducts.length > 0 && (
        <section
          aria-label="Products hidden by strict price cross-check"
          data-testid="hidden-crosscheck-panel"
          className="rounded-lg border border-slate-200 bg-white overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <span>Excluded by Price Cross-Check ({hiddenProducts.length})</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                These items are hidden from Live Market because the store price mismatched, was out of stock (Notify Me), or the store blocked automated price checks. Open the store page to verify the exact live price and list it.
              </p>
            </div>
            <input
              type="search"
              value={hiddenSearch}
              onChange={(e) => setHiddenSearch(e.target.value)}
              placeholder="Filter hidden items..."
              aria-label="Filter hidden items"
              className="h-8 w-full sm:w-52 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            />
          </div>

          <div className="divide-y divide-slate-200 max-h-[420px] overflow-y-auto">
            {sortedHiddenProducts.map((item) => {
              const itemPlatform = PLATFORM_BY_ID[item.platformId];
              const isMismatch = item.priceVerification?.status === 'mismatch_hidden';
              const directUrl = buildDirectProductUrl(
                item,
                monetization.referrals[item.platformId],
                monetization.productCustomLinks[item.id]
              );
              const isEditing = editingHiddenId === item.id;

              return (
                <div
                  key={item.id}
                  data-testid="hidden-crosscheck-row"
                  className="px-4 py-3 space-y-2.5"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-xs font-semibold text-slate-900">
                          {item.name}
                        </p>
                        <span className="text-[11px] font-medium text-slate-500">
                          {itemPlatform.name}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            isMismatch ? 'text-red-600' : 'text-amber-700'
                          }`}
                        >
                          {item.priceVerification?.source === 'out_of_stock'
                            ? 'Out of Stock / Notify Me'
                            : isMismatch
                              ? 'Price Mismatch Hidden'
                              : 'Unverified (Store Blocked Auto-Check)'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {item.priceVerification?.reason ||
                          'Hidden until exact store price is verified.'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      <a
                        href={directUrl}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <span>Check Store</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        disabled={verifyingId === item.id}
                        onClick={() => handleRunVerifyUrl(item.id)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${verifyingId === item.id ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{verifyingId === item.id ? 'Checking...' : 'Re-Verify URL'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingHiddenId(null) : openConfirmEditor(item)
                        }
                        className="inline-flex h-8 items-center rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                      >
                        {isEditing ? 'Cancel' : 'Verify & List Price'}
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <form
                      onSubmit={(e) => handleSubmitConfirmPrice(e, item.id)}
                      className="rounded-md border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-end gap-3"
                    >
                      <div>
                        <label
                          htmlFor={`confirm-price-${item.id}`}
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          Exact Live Store Price (₹)
                        </label>
                        <input
                          id={`confirm-price-${item.id}`}
                          type="number"
                          min={1}
                          required
                          value={confirmPriceInput}
                          onChange={(e) => setConfirmPriceInput(e.target.value)}
                          className="h-8 w-32 rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`confirm-mrp-${item.id}`}
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          Store MRP (₹)
                        </label>
                        <input
                          id={`confirm-mrp-${item.id}`}
                          type="number"
                          min={1}
                          value={confirmMrpInput}
                          onChange={(e) => setConfirmMrpInput(e.target.value)}
                          className="h-8 w-28 rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900"
                        />
                      </div>
                      <label className="inline-flex items-center gap-1.5 h-8 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={confirmInStock}
                          onChange={(e) => setConfirmInStock(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#EA580C]"
                        />
                        <span>In Stock (Buyable)</span>
                      </label>
                      <button
                        type="submit"
                        disabled={confirmSaving}
                        className="h-8 rounded-md bg-[#15803D] px-3 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60 whitespace-nowrap"
                      >
                        {confirmSaving ? 'Saving...' : 'Confirm Exact Price'}
                      </button>
                      {confirmError && (
                        <p className="w-full text-xs font-medium text-red-600" role="alert">
                          {confirmError}
                        </p>
                      )}
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
      <SocialShareModal
        product={sharingProduct}
        monetization={monetization}
        coupons={coupons}
        onClose={() => setSharingProduct(null)}
      />
    </section>
  );
}
