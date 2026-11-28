import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Flame,
  Pause,
  Play,
  Plus,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { getPlatformEta } from '../data/indiaLocations';
import {
  ALL_CATEGORIES,
  NAGPUR_PLATFORMS,
  PLATFORM_BY_ID,
} from '../data/nagpurCatalog';
import type {
  CategoryId,
  CouponOffer,
  CouponPaymentMethod,
  IndianLocation,
  MonetizationConfig,
  PlatformId,
  Product,
} from '../types/market';
import { rankHeavyDiscountDeals } from '../utils/dealsEngine';
import { buildDirectProductUrl } from '../utils/monetization';
import { buildPrimaryAffiliateReferralForProduct } from '../utils/affiliateApis';
import { formatINR } from '../utils/pricing';
import { CategoryImage } from './CategoryImage';

export interface NewCouponPayload {
  code: string;
  title: string;
  platformId: PlatformId | 'all';
  category: CategoryId | 'all';
  discountType: 'flat' | 'percent';
  discountValue: number;
  minOrderValue: number;
  maxDiscount: number;
  paymentMethod: CouponPaymentMethod;
  description: string;
}

interface DealsCouponsViewProps {
  products: Product[];
  coupons: CouponOffer[];
  location: IndianLocation;
  monetization: MonetizationConfig;
  onSelectProduct: (product: Product) => void;
  onAddCoupon: (payload: NewCouponPayload) => Promise<void>;
  onToggleCoupon: (couponId: string, active: boolean) => Promise<void>;
  onDeleteCoupon: (couponId: string) => Promise<void>;
}

const PAYMENT_METHODS: CouponPaymentMethod[] = [
  'Coupon Code',
  'Bank Card',
  'UPI',
  'Wallet',
];

export function DealsCouponsView({
  products,
  coupons,
  location,
  monetization,
  onSelectProduct,
  onAddCoupon,
  onToggleCoupon,
  onDeleteCoupon,
}: DealsCouponsViewProps) {
  const [minDiscount, setMinDiscount] = useState<number>(25);
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformId | 'all'>('all');
  const [paymentFilter, setPaymentFilter] = useState<CouponPaymentMethod | 'all'>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Add Coupon form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [platformId, setPlatformId] = useState<PlatformId | 'all'>('blinkit');
  const [category, setCategory] = useState<CategoryId | 'all'>('all');
  const [discountType, setDiscountType] = useState<'flat' | 'percent'>('flat');
  const [discountValue, setDiscountValue] = useState('100');
  const [minOrderValue, setMinOrderValue] = useState('499');
  const [maxDiscount, setMaxDiscount] = useState('250');
  const [paymentMethod, setPaymentMethod] = useState<CouponPaymentMethod>('Coupon Code');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyCouponId, setBusyCouponId] = useState<string | null>(null);

  const serviceableSet = useMemo(
    () => new Set(location.serviceablePlatforms),
    [location.serviceablePlatforms]
  );
  const serviceablePlatforms = useMemo(
    () => NAGPUR_PLATFORMS.filter((p) => serviceableSet.has(p.id)),
    [serviceableSet]
  );

  const allHeavyDeals = useMemo(
    () => rankHeavyDiscountDeals(products, coupons, 25),
    [products, coupons]
  );

  const filteredDeals = useMemo(() => {
    return allHeavyDeals.filter((ev) => {
      if (ev.effectiveDiscountPercent < minDiscount) return false;
      if (selectedPlatform !== 'all' && ev.product.platformId !== selectedPlatform) {
        return false;
      }
      return true;
    });
  }, [allHeavyDeals, minDiscount, selectedPlatform]);

  const megaCount = useMemo(
    () => allHeavyDeals.filter((d) => d.effectiveDiscountPercent >= 60).length,
    [allHeavyDeals]
  );
  const superCount = useMemo(
    () => allHeavyDeals.filter((d) => d.effectiveDiscountPercent >= 40).length,
    [allHeavyDeals]
  );

  const visibleCoupons = useMemo(() => {
    return coupons.filter((c) => {
      if (c.platformId !== 'all' && !serviceableSet.has(c.platformId)) {
        return false;
      }
      if (
        selectedPlatform !== 'all' &&
        c.platformId !== 'all' &&
        c.platformId !== selectedPlatform
      ) {
        return false;
      }
      if (paymentFilter !== 'all' && c.paymentMethod !== paymentFilter) {
        return false;
      }
      return true;
    });
  }, [coupons, serviceableSet, selectedPlatform, paymentFilter]);

  const activeCouponCount = useMemo(
    () => visibleCoupons.filter((c) => c.active).length,
    [visibleCoupons]
  );

  const handleCopyCode = async (couponCode: string, key: string) => {
    try {
      await navigator.clipboard.writeText(couponCode);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleSubmitCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const normalizedCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,24}$/.test(normalizedCode)) {
      setFormError('Coupon code must be 2–24 letters, numbers, dashes, or underscores.');
      return;
    }
    if (title.trim().length < 3) {
      setFormError('Enter an offer title (at least 3 characters).');
      return;
    }

    const val = Number(discountValue);
    const minOrder = Number(minOrderValue);
    const cap = discountType === 'flat' ? val : Number(maxDiscount);

    if (!Number.isFinite(val) || val <= 0) {
      setFormError('Enter a valid positive discount value.');
      return;
    }
    if (discountType === 'percent' && val > 90) {
      setFormError('Percentage discount cannot exceed 90%.');
      return;
    }
    if (!Number.isFinite(minOrder) || minOrder < 0) {
      setFormError('Minimum order value must be ₹0 or higher.');
      return;
    }
    if (!Number.isFinite(cap) || cap <= 0) {
      setFormError('Maximum discount cap must be a positive amount.');
      return;
    }

    setSubmitting(true);
    try {
      await onAddCoupon({
        code: normalizedCode,
        title: title.trim(),
        platformId,
        category,
        discountType,
        discountValue: Math.round(val),
        minOrderValue: Math.round(minOrder),
        maxDiscount: Math.round(cap),
        paymentMethod,
        description:
          description.trim() ||
          `${discountType === 'percent' ? `${Math.round(val)}% off up to ₹${Math.round(cap)}` : `Flat ₹${Math.round(val)} off`} on orders of ₹${Math.round(minOrder)}+`,
      });
      setCode('');
      setTitle('');
      setDescription('');
      setShowAddForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save coupon.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (coupon: CouponOffer) => {
    setBusyCouponId(coupon.id);
    try {
      await onToggleCoupon(coupon.id, !coupon.active);
    } finally {
      setBusyCouponId(null);
    }
  };

  const handleDelete = async (couponId: string) => {
    setBusyCouponId(couponId);
    try {
      await onDeleteCoupon(couponId);
    } finally {
      setBusyCouponId(null);
    }
  };

  return (
    <section
      aria-label="Heavy discount deals and coupons engine"
      data-testid="deals-coupons-view"
      className="space-y-6"
    >
      {/* Heavy Discount Engine Header */}
      <div className="rounded-lg border border-orange-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-[#EA580C]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Heavy Discount Deals &amp; Coupons Engine
            </h2>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl">
            Stacks verified live store discounts with active bank cards, UPI offers, and coupon codes in{' '}
            <span className="font-semibold text-slate-900">{location.city}</span> so you only see the deepest real savings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMinDiscount(25)}
            aria-pressed={minDiscount === 25}
            className={`h-9 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              minDiscount === 25
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            All Heavy Deals 25%+ ({allHeavyDeals.length})
          </button>
          <button
            type="button"
            onClick={() => setMinDiscount(40)}
            aria-pressed={minDiscount === 40}
            className={`h-9 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              minDiscount === 40
                ? 'bg-[#EA580C] text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Super Savers 40%+ ({superCount})
          </button>
          <button
            type="button"
            onClick={() => setMinDiscount(60)}
            aria-pressed={minDiscount === 60}
            className={`h-9 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              minDiscount === 60
                ? 'bg-[#15803D] text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Mega Drops 60%+ ({megaCount})
          </button>
        </div>
      </div>

      {/* Platform Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedPlatform('all')}
          aria-pressed={selectedPlatform === 'all'}
          className={`h-8 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            selectedPlatform === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          All {location.city} Apps ({serviceablePlatforms.length})
        </button>
        {serviceablePlatforms.map((platform) => (
          <button
            key={platform.id}
            type="button"
            onClick={() => setSelectedPlatform(platform.id)}
            aria-pressed={selectedPlatform === platform.id}
            className={`h-8 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedPlatform === platform.id
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {platform.name}
          </button>
        ))}
      </div>

      {/* Section 1: Top Ranked Heavy Discount Products */}
      <div className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Verified Heavy Discount Deals ({filteredDeals.length})
          </h3>
          <p className="text-xs text-slate-500">
            Ranked by total effective discount (verified price + best coupon)
          </p>
        </div>

        {filteredDeals.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 text-center">
            <p className="font-display text-sm font-semibold text-slate-900">
              No verified deals meet {minDiscount}%+ off for this filter
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Lower the tier filter to 25%+ or verify more store prices from Live Market.
            </p>
          </div>
        ) : (
          <div
            className="grid grid-cols-1 lg:grid-cols-2 gap-4"
            data-testid="heavy-deals-grid"
          >
            {filteredDeals.map((deal) => {
              const { product, bestCoupon, couponSavings } = deal;
              const platform = PLATFORM_BY_ID[product.platformId];
              const localEta = getPlatformEta(
                product.platformId,
                location,
                product.deliveryEta
              );
              const directBuyUrl = buildDirectProductUrl(
                product,
                monetization.referrals[product.platformId],
                monetization.productCustomLinks[product.id]
              );
              const copyId = `deal-${product.id}`;

              return (
                <article
                  key={product.id}
                  data-testid="heavy-deal-card"
                  className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <CategoryImage
                          category={product.category}
                          alt={`${product.brand} ${product.name}`}
                          className="h-14 w-14 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[11px] font-semibold ${
                                deal.dealTier === 'mega_drop'
                                  ? 'text-[#15803D]'
                                  : deal.dealTier === 'heavy_discount'
                                    ? 'text-[#EA580C]'
                                    : 'text-slate-700'
                              }`}
                            >
                              {deal.dealTierLabel}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-xs font-medium text-slate-600">
                              {platform.name} ({localEta})
                            </span>
                          </div>
                          <h4 className="mt-0.5 text-sm font-semibold text-slate-900 leading-snug">
                            {product.name}
                          </h4>
                          <p className="text-xs text-slate-500">
                            {product.brand} · {product.packSize} · {product.category}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono tabular-nums text-lg font-bold text-[#15803D]">
                          -{deal.effectiveDiscountPercent}%
                        </p>
                        <p className="text-[11px] text-slate-500">total off MRP</p>
                      </div>
                    </div>

                    {/* Price Breakdown Grid */}
                    <div className="grid grid-cols-3 gap-px bg-slate-200 border border-slate-200 rounded-md overflow-hidden text-xs">
                      <div className="bg-slate-50/70 px-3 py-2">
                        <p className="text-[11px] text-slate-500">Verified Store Price</p>
                        <p className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900">
                          {formatINR(product.currentPrice)}{' '}
                          <span className="text-[11px] font-normal text-slate-400 line-through">
                            {formatINR(product.mrp)}
                          </span>
                        </p>
                      </div>
                      <div className="bg-slate-50/70 px-3 py-2">
                        <p className="text-[11px] text-slate-500">Extra Coupon / Bank</p>
                        <p className="mt-0.5 font-mono tabular-nums font-semibold text-[#EA580C]">
                          {couponSavings > 0 ? `- ${formatINR(couponSavings)}` : 'Base deal'}
                        </p>
                      </div>
                      <div className="bg-emerald-50/60 px-3 py-2">
                        <p className="text-[11px] text-slate-600">Effective Final Price</p>
                        <p className="mt-0.5 font-mono tabular-nums font-bold text-[#15803D]">
                          {formatINR(deal.effectivePrice)}
                        </p>
                      </div>
                    </div>

                    {/* Best Applicable Coupon Strip */}
                    {bestCoupon ? (
                      <div className="flex items-center justify-between gap-2.5 rounded-md border border-orange-200 bg-orange-50/60 px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                            <Sparkles
                              className="h-3.5 w-3.5 text-[#EA580C] shrink-0"
                              aria-hidden="true"
                            />
                            <span className="font-mono">{bestCoupon.code}</span>
                            <span className="font-normal text-slate-600 truncate">
                              · {bestCoupon.title}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {bestCoupon.paymentMethod} · Save extra {formatINR(couponSavings)} (Total savings {formatINR(deal.totalSavingsFromMrp)} off MRP)
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(bestCoupon.code, copyId)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-orange-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-orange-50 whitespace-nowrap shrink-0"
                        >
                          {copiedKey === copyId ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Total verified savings: <span className="font-mono font-semibold text-[#15803D]">{formatINR(deal.totalSavingsFromMrp)}</span> off MRP.
                      </p>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="flex-1 h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Details &amp; Compare
                      </button>
                      <a
                        href={directBuyUrl}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        aria-label={`Buy ${product.name} directly on ${platform.name}`}
                        className="flex-1 inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#EA580C] px-3 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
                      >
                        <span>Buy on {platform.shortName}</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                    {(() => {
                      const primaryAff = buildPrimaryAffiliateReferralForProduct(
                        product,
                        monetization
                      );
                      if (!primaryAff) return null;
                      return (
                        <a
                          href={primaryAff.url}
                          target="_blank"
                          rel="noopener noreferrer sponsored"
                          className="w-full inline-flex h-8 items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                        >
                          <span className="truncate">
                            Refer via {primaryAff.connector.companyName} ({primaryAff.connector.partnerTag})
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-slate-500" aria-hidden="true" />
                        </a>
                      );
                    })()}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Active Coupons, Bank Card & UPI Offers Vault */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
              <Tag className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
              <span>
                Coupon, Bank &amp; UPI Offers Vault ({activeCouponCount} active / {visibleCoupons.length} total)
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Active coupons automatically calculate effective final prices across Live Market, Heavy Deals, and Compare Across Platforms.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setFormError(null);
            }}
            data-testid="toggle-add-coupon-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showAddForm ? 'Close Form' : 'Add Coupon / Bank Offer'}</span>
          </button>
        </div>

        {/* Add Coupon Form */}
        {showAddForm && (
          <form
            onSubmit={handleSubmitCoupon}
            noValidate
            data-testid="add-coupon-form"
            className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label
                  htmlFor="coupon-code-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Coupon Code
                </label>
                <input
                  id="coupon-code-input"
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. MEGA200"
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 uppercase"
                />
              </div>
              <div>
                <label
                  htmlFor="coupon-title-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Offer Title
                </label>
                <input
                  id="coupon-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Flat ₹200 Off Electronics"
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="coupon-platform-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Platform
                </label>
                <select
                  id="coupon-platform-select"
                  value={platformId}
                  onChange={(e) =>
                    setPlatformId(e.target.value as PlatformId | 'all')
                  }
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                >
                  <option value="all">All Platforms</option>
                  {NAGPUR_PLATFORMS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="coupon-payment-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Offer Type
                </label>
                <select
                  id="coupon-payment-select"
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as CouponPaymentMethod)
                  }
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label
                  htmlFor="coupon-category-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Category
                </label>
                <select
                  id="coupon-category-select"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as CategoryId | 'all')
                  }
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                >
                  <option value="all">All Categories</option>
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="coupon-type-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Discount Mode
                </label>
                <select
                  id="coupon-type-select"
                  value={discountType}
                  onChange={(e) =>
                    setDiscountType(e.target.value as 'flat' | 'percent')
                  }
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                >
                  <option value="flat">Flat (₹)</option>
                  <option value="percent">Percent (%)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="coupon-value-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {discountType === 'percent' ? 'Discount (%)' : 'Flat Off (₹)'}
                </label>
                <input
                  id="coupon-value-input"
                  type="number"
                  min={1}
                  max={discountType === 'percent' ? 90 : 50000}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="coupon-min-order-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Min Order (₹)
                </label>
                <input
                  id="coupon-min-order-input"
                  type="number"
                  min={0}
                  value={minOrderValue}
                  onChange={(e) => setMinOrderValue(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="coupon-max-cap-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Max Cap (₹)
                </label>
                <input
                  id="coupon-max-cap-input"
                  type="number"
                  min={1}
                  disabled={discountType === 'flat'}
                  value={discountType === 'flat' ? discountValue : maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 disabled:bg-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
              <div className="flex-1">
                <label
                  htmlFor="coupon-desc-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Terms / Notes (optional)
                </label>
                <input
                  id="coupon-desc-input"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Valid on credit cards & UPI payments"
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 rounded-md bg-[#EA580C] px-4 text-xs font-semibold text-white hover:bg-[#C2410C] disabled:opacity-60 whitespace-nowrap"
              >
                {submitting ? 'Saving Coupon...' : 'Save & Apply Coupon'}
              </button>
            </div>

            {formError && (
              <p className="text-xs font-medium text-red-600" role="alert">
                {formError}
              </p>
            )}
          </form>
        )}

        {/* Payment Method Filter Strip */}
        <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50/40 flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setPaymentFilter('all')}
            aria-pressed={paymentFilter === 'all'}
            className={`h-7 px-2.5 rounded text-xs font-medium whitespace-nowrap ${
              paymentFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All Offer Types
          </button>
          {PAYMENT_METHODS.map((method) => (
            <button
              key={method}
              type="button"
              onClick={() => setPaymentFilter(method)}
              aria-pressed={paymentFilter === method}
              className={`h-7 px-2.5 rounded text-xs font-medium whitespace-nowrap ${
                paymentFilter === method
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {method}
            </button>
          ))}
        </div>

        {/* Coupons List */}
        {visibleCoupons.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500">
            No coupons match the selected platform or payment method.
          </div>
        ) : (
          <div
            className="divide-y divide-slate-200"
            data-testid="coupons-vault-list"
          >
            {visibleCoupons.map((coupon) => {
              const platformLabel =
                coupon.platformId === 'all'
                  ? 'All Platforms'
                  : PLATFORM_BY_ID[coupon.platformId].name;
              const copyId = `vault-${coupon.id}`;
              const isBusy = busyCouponId === coupon.id;

              return (
                <div
                  key={coupon.id}
                  data-testid="coupon-vault-row"
                  className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    coupon.active ? 'bg-white' : 'bg-slate-50/70 opacity-75'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-slate-900 bg-orange-50 border border-orange-200 rounded px-2 py-0.5">
                        {coupon.code}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {coupon.title}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {platformLabel} · {coupon.paymentMethod}
                      </span>
                      {!coupon.active && (
                        <span className="text-[11px] font-medium text-amber-700">
                          Paused
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">{coupon.description}</p>
                    <p className="font-mono tabular-nums text-[11px] text-slate-500">
                      {coupon.discountType === 'percent'
                        ? `${coupon.discountValue}% off (up to ${formatINR(coupon.maxDiscount)})`
                        : `Flat ${formatINR(coupon.discountValue)} off`}{' '}
                      · Min order {formatINR(coupon.minOrderValue)} ·{' '}
                      {coupon.category === 'all' ? 'All categories' : coupon.category}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyCode(coupon.code, copyId)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      {copiedKey === copyId ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggle(coupon)}
                      aria-label={
                        coupon.active
                          ? `Pause coupon ${coupon.code}`
                          : `Activate coupon ${coupon.code}`
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      {coupon.active ? (
                        <>
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>Activate</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(coupon.id)}
                      aria-label={`Delete coupon ${coupon.code}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
