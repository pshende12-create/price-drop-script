import { useEffect, useState } from 'react';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { getPlatformEta, getPlatformHubLabel } from '../data/indiaLocations';
import {
  ALL_CATEGORIES,
  NAGPUR_PLATFORMS,
  PLATFORM_BY_ID,
} from '../data/nagpurCatalog';
import type {
  CategoryId,
  IndianLocation,
  MonetizationConfig,
  PlatformId,
  Product,
  WatchRule,
} from '../types/market';
import { buildDirectProductUrl } from '../utils/monetization';
import {
  formatINR,
  formatRelativeTime,
  getProductComparisonHint,
  getSevenDayLowPrice,
} from '../utils/pricing';
import { formatSmartAlertSummary } from '../utils/smartAlerts';
import { CategoryImage } from './CategoryImage';

export interface CustomProductPayload {
  name: string;
  brand: string;
  packSize: string;
  platformId: PlatformId;
  category: CategoryId;
  mrp: number;
  currentPrice: number;
  targetDropPercent: number;
  targetPrice: number | null;
}

interface WatchlistViewProps {
  products: Product[];
  watchRules: WatchRule[];
  alertThresholdPercent: number;
  location: IndianLocation;
  monetization: MonetizationConfig;
  onAddCustomProduct: (payload: CustomProductPayload) => Promise<void>;
  onRemoveWatchRule: (productId: string) => Promise<void>;
  onSelectProduct: (product: Product) => void;
}

export function WatchlistView({
  products,
  watchRules,
  alertThresholdPercent,
  location,
  monetization,
  onAddCustomProduct,
  onRemoveWatchRule,
  onSelectProduct,
}: WatchlistViewProps) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [packSize, setPackSize] = useState('');
  const [platformId, setPlatformId] = useState<PlatformId>(
    location.serviceablePlatforms[0] ?? 'bigbasket'
  );
  const [category, setCategory] = useState<CategoryId>('Staples & Oils');
  const [mrp, setMrp] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [targetDropPercent, setTargetDropPercent] = useState(String(alertThresholdPercent));
  const [dropEdited, setDropEdited] = useState(false);
  const [targetPrice, setTargetPrice] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!dropEdited) {
      setTargetDropPercent(String(alertThresholdPercent));
    }
  }, [alertThresholdPercent, dropEdited]);

  const productById = new Map(products.map((p) => [p.id, p]));
  const watchedEntries = watchRules
    .map((rule) => ({ rule, product: productById.get(rule.productId) }))
    .filter((entry): entry is { rule: WatchRule; product: Product } => Boolean(entry.product));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedName = name.trim();
    const trimmedBrand = brand.trim();
    const parsedMrp = Number(mrp);
    const parsedPrice = Number(currentPrice);
    const parsedDrop = Number(targetDropPercent);
    const parsedTargetPrice = targetPrice.trim() === '' ? null : Number(targetPrice);

    if (trimmedName.length < 2) {
      setErrorMsg('Please enter a product name (at least 2 characters).');
      return;
    }
    if (trimmedBrand.length < 1) {
      setErrorMsg('Please enter a brand name.');
      return;
    }
    if (!Number.isFinite(parsedMrp) || parsedMrp <= 0) {
      setErrorMsg('Please enter a valid positive MRP in ₹.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > parsedMrp) {
      setErrorMsg('Current price must be greater than ₹0 and not exceed MRP.');
      return;
    }
    if (!Number.isFinite(parsedDrop) || parsedDrop < 5 || parsedDrop > 90) {
      setErrorMsg('Alert drop % must be between 5% and 90%.');
      return;
    }
    if (
      parsedTargetPrice !== null &&
      (!Number.isFinite(parsedTargetPrice) || parsedTargetPrice <= 0 || parsedTargetPrice > parsedMrp)
    ) {
      setErrorMsg('Optional target price must be between ₹1 and MRP.');
      return;
    }

    setSubmitting(true);
    try {
      await onAddCustomProduct({
        name: trimmedName,
        brand: trimmedBrand,
        packSize: packSize.trim() || '1 unit',
        platformId,
        category,
        mrp: parsedMrp,
        currentPrice: parsedPrice,
        targetDropPercent: parsedDrop,
        targetPrice: parsedTargetPrice,
      });
      setName('');
      setBrand('');
      setPackSize('');
      setMrp('');
      setCurrentPrice('');
      setTargetPrice('');
      setSuccessMsg(`Added "${trimmedName}" to ${location.city} 15-minute price tracker.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add tracked product.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Watched Products & Active Alert Rules */}
      <section aria-label="Active watchlist rules" className="lg:col-span-7 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Watched Items ({watchedEntries.length})
          </h2>
          <p className="text-xs text-slate-500">Checked on every 15-minute {location.city} market scan</p>
        </div>

        {watchedEntries.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              No products on your watchlist yet
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Bookmark any item from Live Market or add a custom product from {location.city} using the form.
            </p>
          </div>
        ) : (
          <div
            className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-200"
            data-testid="watchlist-items"
          >
            {watchedEntries.map(({ rule, product }) => {
              const platform = PLATFORM_BY_ID[product.platformId];
              const isTriggered =
                product.discountPercent >= rule.targetDropPercent ||
                (rule.targetPrice !== null && product.currentPrice <= rule.targetPrice);
              const savings = Math.max(0, product.mrp - product.currentPrice);
              const sevenDayLow = getSevenDayLowPrice(product);
              const compHint = getProductComparisonHint(products, product);
              const bestStore = PLATFORM_BY_ID[compHint.cheapestPlatformId];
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

              return (
                <article
                  key={rule.id}
                  data-testid="watchlist-item"
                  className="px-4 py-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="flex items-start gap-3 text-left min-w-0 group"
                    >
                      <CategoryImage
                        category={product.category}
                        alt={`${product.brand} ${product.name}`}
                        className="h-12 w-12 mt-0.5"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 group-hover:text-[#EA580C]">
                          {product.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {product.brand} <span aria-hidden="true">·</span> {product.packSize}{' '}
                          <span aria-hidden="true">·</span> {product.category}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          <span className="font-medium text-slate-800">{platform.name}</span>{' '}
                          <span aria-hidden="true">·</span> ETA {localEta}{' '}
                          <span aria-hidden="true">·</span> Updated {formatRelativeTime(product.lastUpdatedAt)}
                        </p>
                      </div>
                    </button>

                    <div className="text-left sm:text-right shrink-0">
                      <p className="font-mono tabular-nums text-base font-semibold text-slate-900">
                        {formatINR(product.currentPrice)}{' '}
                        <span className="text-xs font-normal text-slate-400 line-through">
                          {formatINR(product.mrp)}
                        </span>
                      </p>
                      <p
                        className={`font-mono tabular-nums text-xs font-semibold ${
                          isTriggered ? 'text-[#15803D]' : 'text-slate-600'
                        }`}
                      >
                        -{product.discountPercent}% · Save {formatINR(savings)}
                      </p>
                    </div>
                  </div>

                  {/* Detailed Watch Rule & Comparison Strip */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 bg-slate-50/80 border border-slate-100 rounded-md px-3 py-2">
                    <span>
                      Rule: &ge;{rule.targetDropPercent}% off
                      {rule.targetPrice ? ` or ≤ ${formatINR(rule.targetPrice)}` : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={isTriggered ? 'font-semibold text-[#15803D]' : 'font-medium text-slate-600'}>
                      {isTriggered ? 'Target met' : 'Monitoring'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        rule.smartAlert?.enabled
                          ? 'font-semibold text-[#EA580C]'
                          : 'text-slate-500'
                      }
                    >
                      Smart Alert: {formatSmartAlertSummary(rule.smartAlert)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">7d Low {formatINR(sevenDayLow)}</span>
                    {compHint.storeCount > 1 && (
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
                            : `${formatINR(compHint.cheaperByAmount)} less on ${bestStore.shortName}`}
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

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 truncate">
                      Hubs: {localHubs}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Details
                      </button>
                      <a
                        href={directBuyUrl}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        aria-label={`Buy ${product.name} directly on ${platform.name}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md bg-[#EA580C] px-3 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
                      >
                        <span>Buy Now</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onRemoveWatchRule(product.id)}
                        aria-label={`Remove ${product.name} from watchlist`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Right: Track Custom Nagpur Product Form */}
      <section
        aria-label="Add product to track"
        className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5"
      >
        <h2 className="font-display text-base font-semibold text-slate-900">
          Track New Product in {location.city}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Add any product from BigBasket, Flipkart Minutes, Blinkit, Zepto, or other apps serving {location.city} ({location.pincode}) to scan every 15 minutes.
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="custom-product-name" className="block text-xs font-medium text-slate-700 mb-1">
              Product Name *
            </label>
            <input
              id="custom-product-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Amul Gold Full Cream Milk"
              className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="custom-product-brand" className="block text-xs font-medium text-slate-700 mb-1">
                Brand *
              </label>
              <input
                id="custom-product-brand"
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Amul"
                className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              />
            </div>
            <div>
              <label htmlFor="custom-product-pack" className="block text-xs font-medium text-slate-700 mb-1">
                Pack Size
              </label>
              <input
                id="custom-product-pack"
                type="text"
                value={packSize}
                onChange={(e) => setPackSize(e.target.value)}
                placeholder="e.g. 1 L"
                className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="custom-product-store" className="block text-xs font-medium text-slate-700 mb-1">
                Shopping Platform *
              </label>
              <select
                id="custom-product-store"
                value={platformId}
                onChange={(e) => setPlatformId(e.target.value as PlatformId)}
                className="w-full h-10 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              >
                {NAGPUR_PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {location.serviceablePlatforms.includes(p.id) ? '' : ' (Other cities)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="custom-product-category" className="block text-xs font-medium text-slate-700 mb-1">
                Category *
              </label>
              <select
                id="custom-product-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryId)}
                className="w-full h-10 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="custom-product-mrp" className="block text-xs font-medium text-slate-700 mb-1">
                MRP (₹) *
              </label>
              <input
                id="custom-product-mrp"
                type="number"
                min={1}
                required
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                placeholder="e.g. 400"
                className="w-full h-10 rounded-md border border-slate-200 px-3 font-mono tabular-nums text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              />
            </div>
            <div>
              <label htmlFor="custom-product-price" className="block text-xs font-medium text-slate-700 mb-1">
                Current Price (₹) *
              </label>
              <input
                id="custom-product-price"
                type="number"
                min={1}
                required
                value={currentPrice}
                onChange={(e) => setCurrentPrice(e.target.value)}
                placeholder="e.g. 280"
                className="w-full h-10 rounded-md border border-slate-200 px-3 font-mono tabular-nums text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="custom-target-drop" className="block text-xs font-medium text-slate-700 mb-1">
                Alert Drop (%) *
              </label>
              <input
                id="custom-target-drop"
                type="number"
                min={5}
                max={90}
                required
                value={targetDropPercent}
                onChange={(e) => {
                  setDropEdited(true);
                  setTargetDropPercent(e.target.value);
                }}
                className="w-full h-10 rounded-md border border-slate-200 px-3 font-mono tabular-nums text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              />
            </div>
            <div>
              <label htmlFor="custom-target-price" className="block text-xs font-medium text-slate-700 mb-1">
                Target Price (₹)
              </label>
              <input
                id="custom-target-price"
                type="number"
                min={1}
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="Optional"
                className="w-full h-10 rounded-md border border-slate-200 px-3 font-mono tabular-nums text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              />
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {errorMsg}
            </p>
          )}
          {successMsg && (
            <p className="text-xs font-medium text-[#15803D]" role="status">
              {successMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#EA580C] px-4 text-sm font-medium text-white hover:bg-[#C2410C] disabled:opacity-60 transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? `Adding to ${location.city} Scanner...` : 'Add Product & Alert Rule'}</span>
          </button>
        </form>
      </section>
    </div>
  );
}
