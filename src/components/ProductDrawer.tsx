import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Mail,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getPlatformEta, getPlatformHubLabel } from '../data/indiaLocations';
import { PLATFORM_BY_ID } from '../data/nagpurCatalog';
import type {
  CouponOffer,
  IndianLocation,
  MonetizationConfig,
  Product,
  ProductComparisonResponse,
  WatchRule,
} from '../types/market';
import { evaluateProductDeal } from '../utils/dealsEngine';
import {
  buildDirectProductUrl,
  buildExactProductQuery,
  buildPriceHistorySummary,
  buildSevenDayChartSeries,
  isDirectProductPageUrl,
} from '../utils/monetization';
import { buildPrimaryAffiliateReferralForProduct } from '../utils/affiliateApis';
import { buildHistoricalPriceEvents } from '../utils/priceHistoryEvents';
import { buildQuickPurchaseLinks } from '../utils/quickPurchase';
import {
  formatINR,
  formatRelativeTime,
} from '../utils/pricing';
import {
  formatSmartAlertSummary,
  validateSmartAlertConfig,
  type SmartAlertInput,
} from '../utils/smartAlerts';
import { AdUnit } from './AdUnit';
import { CategoryImage } from './CategoryImage';
import { SocialSharePanel } from './SocialSharePanel';

interface ProductDrawerProps {
  product: Product | null;
  allProducts: Product[];
  coupons: CouponOffer[];
  watchRule?: WatchRule;
  alertThresholdPercent: number;
  defaultAlertEmail?: string;
  browserNotifState: 'default' | 'granted' | 'denied' | 'unsupported';
  location: IndianLocation;
  monetization: MonetizationConfig;
  onClose: () => void;
  onSaveWatchRule: (
    productId: string,
    targetDropPercent: number,
    targetPrice: number | null
  ) => Promise<void>;
  onRemoveWatchRule: (productId: string) => Promise<void>;
  onSaveSmartAlert: (productId: string, config: SmartAlertInput) => Promise<void>;
  onTestSmartAlert: (
    productId: string
  ) => Promise<{ channels: Array<'email' | 'push'>; emailAddress?: string }>;
  onRequestBrowserNotifications: () => Promise<
    'default' | 'granted' | 'denied' | 'unsupported'
  >;
  onVerifyProductUrl: (productId: string) => Promise<void>;
  onConfirmProductPrice: (
    productId: string,
    payload: {
      action: 'report_mismatch' | 'sync_verified';
      livePrice: number;
      liveMrp?: number;
      inStock: boolean;
    }
  ) => Promise<void>;
  onSelectProduct: (product: Product) => void;
  onOpenAdmin: () => void;
}

function formatScanTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: {
      fullTime: string;
      price: number;
      mrp: number;
      discountPercent: number;
    };
  }>;
}

function PriceChartTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 shadow-md text-xs">
      <p className="text-slate-500">{point.fullTime}</p>
      <p className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-slate-900">
        {formatINR(point.price)}
      </p>
      <p className="font-mono tabular-nums text-[11px] font-medium text-[#15803D]">
        -{point.discountPercent}% off MRP ({formatINR(point.mrp)})
      </p>
    </div>
  );
}

export function ProductDrawer({
  product,
  allProducts,
  coupons,
  watchRule,
  alertThresholdPercent,
  defaultAlertEmail = '',
  browserNotifState,
  location,
  monetization,
  onClose,
  onSaveWatchRule,
  onRemoveWatchRule,
  onSaveSmartAlert,
  onTestSmartAlert,
  onRequestBrowserNotifications,
  onVerifyProductUrl,
  onConfirmProductPrice,
  onSelectProduct,
  onOpenAdmin,
}: ProductDrawerProps) {
  const [targetDrop, setTargetDrop] = useState<string>(String(alertThresholdPercent));
  const [targetPrice, setTargetPrice] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedQuery, setCopiedQuery] = useState(false);
  const [showSharePanel, setShowSharePanel] = useState(false);

  // Price cross-check local state
  const [verifyingUrl, setVerifyingUrl] = useState(false);
  const [showMismatchForm, setShowMismatchForm] = useState(false);
  const [livePriceInput, setLivePriceInput] = useState('');
  const [liveMrpInput, setLiveMrpInput] = useState('');
  const [liveInStockInput, setLiveInStockInput] = useState(true);
  const [crossCheckBusy, setCrossCheckBusy] = useState(false);
  const [crossCheckMsg, setCrossCheckMsg] = useState<string | null>(null);

  // Smart Alert local form state
  const [smartEnabled, setSmartEnabled] = useState(false);
  const [smartEmailEnabled, setSmartEmailEnabled] = useState(true);
  const [smartEmail, setSmartEmail] = useState('');
  const [smartPushEnabled, setSmartPushEnabled] = useState(false);
  const [smartSaving, setSmartSaving] = useState(false);
  const [smartTesting, setSmartTesting] = useState(false);
  const [smartError, setSmartError] = useState<string | null>(null);
  const [smartStatus, setSmartStatus] = useState<string | null>(null);

  // Applicable coupons copy state & server-fetched Compare Across Platforms state
  const [copiedCouponCode, setCopiedCouponCode] = useState<string | null>(null);
  const [comparisonData, setComparisonData] =
    useState<ProductComparisonResponse | null>(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonError, setComparisonError] = useState<string | null>(null);
  const [compareRefreshTick, setCompareRefreshTick] = useState(0);

  const productId = product?.id ?? null;

  useEffect(() => {
    if (!productId) return;
    setFeedback(null);
    setCopiedCode(false);
    setCopiedQuery(false);
    setShowSharePanel(false);
    setCopiedCouponCode(null);
    setShowMismatchForm(false);
    setCrossCheckMsg(null);
    setSmartError(null);
    setSmartStatus(null);
  }, [productId]);

  useEffect(() => {
    if (!productId) {
      setComparisonData(null);
      return;
    }
    let cancelled = false;
    setComparisonLoading(true);
    setComparisonError(null);

    fetch(
      `/api/products/${encodeURIComponent(productId)}/compare?pincode=${encodeURIComponent(location.pincode)}`
    )
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Unable to fetch platform comparison.');
        }
        return (await res.json()) as ProductComparisonResponse;
      })
      .then((data) => {
        if (!cancelled) {
          setComparisonData(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setComparisonError(
            err instanceof Error
              ? err.message
              : 'Unable to fetch prices across nearby platforms.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setComparisonLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [productId, location.pincode, coupons, product?.currentPrice, product?.priceVerification?.status, compareRefreshTick]);

  useEffect(() => {
    if (!product) return;
    setTargetDrop(String(watchRule?.targetDropPercent ?? alertThresholdPercent));
    setTargetPrice(watchRule?.targetPrice ? String(watchRule.targetPrice) : '');
    setLivePriceInput(String(product.currentPrice));
    setLiveMrpInput(String(product.mrp));
    setLiveInStockInput(product.inStock);

    const existingSmart = watchRule?.smartAlert;
    setSmartEnabled(Boolean(existingSmart?.enabled));
    setSmartEmailEnabled(existingSmart ? existingSmart.emailEnabled : true);
    setSmartEmail(existingSmart?.emailAddress || defaultAlertEmail || '');
    setSmartPushEnabled(
      existingSmart ? existingSmart.pushEnabled : browserNotifState === 'granted'
    );
  }, [product, watchRule, alertThresholdPercent, defaultAlertEmail, browserNotifState]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  const sevenDaySeries = useMemo(
    () => (product ? buildSevenDayChartSeries(product) : []),
    [product]
  );

  if (!product) return null;

  const platform = PLATFORM_BY_ID[product.platformId];
  const localEta = getPlatformEta(product.platformId, location, product.deliveryEta);
  const localHubs = getPlatformHubLabel(product.platformId, location);
  const referralCfg = monetization.referrals[product.platformId];
  const customOverride = monetization.productCustomLinks[product.id];
  const directBuyUrl = buildDirectProductUrl(product, referralCfg, customOverride);
  const dealEval = evaluateProductDeal(product, coupons);
  const savings = Math.max(0, product.mrp - product.currentPrice);
  const historySummary = buildPriceHistorySummary(product);

  const chartMin = Math.max(
    0,
    Math.floor(
      Math.min(...sevenDaySeries.map((p) => p.price), product.currentPrice) * 0.92
    )
  );
  const chartMax = Math.ceil(
    Math.max(...sevenDaySeries.map((p) => p.price), product.mrp) * 1.04
  );

  const exactProductQuery = buildExactProductQuery(product);

  const handleCopyReferralCode = async () => {
    if (!referralCfg?.referralCode) return;
    try {
      await navigator.clipboard.writeText(referralCfg.referralCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleCopyProductName = async () => {
    try {
      await navigator.clipboard.writeText(exactProductQuery);
      setCopiedQuery(true);
      setTimeout(() => setCopiedQuery(false), 2500);
    } catch {
      setCopiedQuery(false);
    }
  };

  const handleCopyOfferCoupon = async (couponCode: string) => {
    try {
      await navigator.clipboard.writeText(couponCode);
      setCopiedCouponCode(couponCode);
      setTimeout(() => setCopiedCouponCode(null), 2200);
    } catch {
      setCopiedCouponCode(null);
    }
  };

  const handleReVerifyUrl = async () => {
    setVerifyingUrl(true);
    setCrossCheckMsg(null);
    try {
      await onVerifyProductUrl(product.id);
      setCrossCheckMsg('Live store URL cross-check completed.');
    } catch (err) {
      setCrossCheckMsg(
        err instanceof Error ? err.message : 'Unable to verify store URL.'
      );
    } finally {
      setVerifyingUrl(false);
    }
  };

  const handleConfirmOrHidePrice = async (
    action: 'report_mismatch' | 'sync_verified'
  ) => {
    const parsedPrice = Number(livePriceInput);
    const parsedMrp = liveMrpInput.trim() ? Number(liveMrpInput) : undefined;
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setCrossCheckMsg('Enter a valid positive live store price in ₹.');
      return;
    }
    setCrossCheckBusy(true);
    setCrossCheckMsg(null);
    try {
      await onConfirmProductPrice(product.id, {
        action,
        livePrice: parsedPrice,
        liveMrp: parsedMrp,
        inStock: liveInStockInput,
      });
      setShowMismatchForm(false);
      setCrossCheckMsg(
        action === 'report_mismatch' || !liveInStockInput
          ? 'Removed from active Buy Now list due to price/stock mismatch.'
          : `Synced & verified at exact store price ${formatINR(parsedPrice)}.`
      );
    } catch (err) {
      setCrossCheckMsg(
        err instanceof Error ? err.message : 'Unable to update price verification.'
      );
    } finally {
      setCrossCheckBusy(false);
    }
  };

  const handleToggleSmartAlertSwitch = async () => {
    const nextEnabled = !smartEnabled;
    setSmartEnabled(nextEnabled);
    setSmartError(null);
    setSmartStatus(null);

    if (!nextEnabled && watchRule?.smartAlert?.enabled) {
      setSmartSaving(true);
      try {
        await onSaveSmartAlert(product.id, {
          enabled: false,
          emailEnabled: smartEmailEnabled,
          emailAddress: smartEmail,
          pushEnabled: smartPushEnabled,
        });
        setSmartStatus('Smart Alert paused for this product.');
      } catch (err) {
        setSmartEnabled(true);
        setSmartError(
          err instanceof Error ? err.message : 'Unable to pause Smart Alert.'
        );
      } finally {
        setSmartSaving(false);
      }
      return;
    }

    if (nextEnabled && !smartEmailEnabled && !smartPushEnabled) {
      setSmartEmailEnabled(true);
    }
  };

  const handleTogglePushChannel = async (checked: boolean) => {
    setSmartPushEnabled(checked);
    setSmartError(null);
    if (checked && browserNotifState === 'default') {
      await onRequestBrowserNotifications();
    }
  };

  const handleSaveSmartAlertForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmartError(null);
    setSmartStatus(null);

    const validation = validateSmartAlertConfig({
      enabled: smartEnabled,
      emailEnabled: smartEmailEnabled,
      emailAddress: smartEmail,
      pushEnabled: smartPushEnabled,
    });

    if (!validation.valid) {
      setSmartError(validation.error || 'Please check your Smart Alert settings.');
      return;
    }

    setSmartSaving(true);
    try {
      await onSaveSmartAlert(product.id, {
        enabled: smartEnabled,
        emailEnabled: smartEmailEnabled,
        emailAddress: validation.normalizedEmail,
        pushEnabled: smartPushEnabled,
      });
      const channelsLabel =
        smartEmailEnabled && smartPushEnabled
          ? `Email (${validation.normalizedEmail}) & Browser Push`
          : smartEmailEnabled
            ? `Email (${validation.normalizedEmail})`
            : 'Browser Push';
      setSmartStatus(
        smartEnabled
          ? `Smart Alert active via ${channelsLabel}.`
          : 'Smart Alert turned off.'
      );
    } catch (err) {
      setSmartError(
        err instanceof Error ? err.message : 'Unable to save Smart Alert.'
      );
    } finally {
      setSmartSaving(false);
    }
  };

  const handleSendTestAlert = async () => {
    setSmartError(null);
    setSmartStatus(null);
    setSmartTesting(true);
    try {
      const result = await onTestSmartAlert(product.id);
      const parts: string[] = [];
      if (result.channels.includes('push')) {
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          new Notification(`Secret Deals Smart Alert: ${product.name}`, {
            body: `Now ${formatINR(product.currentPrice)} (-${product.discountPercent}% off MRP) on ${platform.name} in ${location.city}.`,
          });
          parts.push('Browser push notification sent');
        } else {
          parts.push('Browser push ready (grant browser permission to display popups)');
        }
      }
      if (result.channels.includes('email') && result.emailAddress) {
        parts.push(`Email alert verified for ${result.emailAddress}`);
      }
      setSmartStatus(`Test complete: ${parts.join(' · ')}.`);
    } catch (err) {
      setSmartError(
        err instanceof Error ? err.message : 'Unable to send test Smart Alert.'
      );
    } finally {
      setSmartTesting(false);
    }
  };

  const handleRuleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const dropNum = Number(targetDrop);
    if (!Number.isFinite(dropNum) || dropNum < 5 || dropNum > 90) {
      setFeedback('Enter a target drop between 5% and 90%.');
      return;
    }
    const priceNum = targetPrice.trim() === '' ? null : Number(targetPrice);
    if (priceNum !== null && (!Number.isFinite(priceNum) || priceNum <= 0)) {
      setFeedback('Target price must be a positive INR amount.');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveWatchRule(product.id, dropNum, priceNum);
      setFeedback('Alert rule saved for 15-minute market scans.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save alert rule.');
    } finally {
      setSaving(false);
    }
  };

  const isSmartAlertSavedActive = Boolean(watchRule?.smartAlert?.enabled);
  const savedSmartSummary = formatSmartAlertSummary(watchRule?.smartAlert);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-product-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/35"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white border-l border-slate-200 shadow-2xl overflow-y-auto">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div className="flex items-start gap-3.5 min-w-0">
            <CategoryImage
              category={product.category}
              imageUrl={product.imageUrl}
              productName={product.name}
              brand={product.brand}
              alt={`${product.brand} ${product.name}`}
              className="h-14 w-14"
            />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">
                {product.brand} <span aria-hidden="true">·</span> {product.packSize}{' '}
                <span aria-hidden="true">·</span> {platform.name}
              </p>
              <h2
                id="drawer-product-title"
                className="mt-0.5 font-display text-lg font-semibold text-slate-900 leading-snug"
              >
                {product.name}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {location.city} ETA: {localEta} <span aria-hidden="true">·</span> Updated{' '}
                {formatRelativeTime(product.lastUpdatedAt)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 px-6 py-5 space-y-6">
          {/* Pricing Snapshot + Direct Buy CTA */}
          <div className="space-y-4 pb-5 border-b border-slate-200">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-slate-500">Current Price</p>
                <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900">
                  {formatINR(product.currentPrice)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">MRP / Savings</p>
                <p className="mt-1 font-mono tabular-nums text-sm text-slate-500 line-through">
                  {formatINR(product.mrp)}
                </p>
                <p className="font-mono tabular-nums text-xs font-medium text-[#15803D]">
                  Save {formatINR(savings)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Discount</p>
                <p
                  className={`mt-1 font-mono tabular-nums text-2xl font-semibold ${
                    product.discountPercent >= alertThresholdPercent
                      ? 'text-[#15803D]'
                      : 'text-slate-900'
                  }`}
                >
                  -{product.discountPercent}%
                </p>
                <p className="text-xs text-slate-500">
                  {product.discountPercent >= alertThresholdPercent
                    ? 'Alert triggered'
                    : `Below ${alertThresholdPercent}% alert`}
                </p>
              </div>
            </div>

            {/* Direct Buy Link + Exact Product Copy + Referral Code Strip */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={directBuyUrl}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  data-testid="drawer-direct-buy"
                  className="flex-1 min-w-[200px] inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#EA580C] px-4 text-sm font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] focus-visible:ring-offset-2"
                >
                  <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Direct Buy on {platform.name}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setShowSharePanel((prev) => !prev)}
                  aria-expanded={showSharePanel}
                  aria-label={`Share ${product.name} on ${platform.name}`}
                  data-testid="drawer-share-btn"
                  className={`inline-flex h-11 items-center gap-1.5 rounded-md border px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                    showSharePanel
                      ? 'border-[#EA580C] bg-orange-50 text-[#EA580C]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyProductName}
                  title={`Copy "${exactProductQuery}"`}
                  className="inline-flex h-11 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                >
                  {copiedQuery ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Name</span>
                    </>
                  )}
                </button>
              </div>
              {showSharePanel && (
                <SocialSharePanel
                  product={product}
                  monetization={monetization}
                  coupons={coupons}
                  compact
                  onClose={() => setShowSharePanel(false)}
                />
              )}
              {(() => {
                const primaryAff = buildPrimaryAffiliateReferralForProduct(product, monetization);
                if (!primaryAff) return null;
                return (
                  <div
                    data-testid="drawer-primary-affiliate-cta"
                    className="flex items-center justify-between gap-2.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-800 truncate">
                        {primaryAff.connector.companyName}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono truncate">
                        Partner Tag: {primaryAff.connector.partnerTag} · {primaryAff.connector.marketplace}
                      </p>
                    </div>
                    <a
                      href={primaryAff.url}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <span>Check on Amazon</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                );
              })()}
              <p className="text-[11px] text-slate-500">
                {isDirectProductPageUrl(directBuyUrl) ? (
                  <>
                    <span className="font-semibold text-[#15803D]">Verified direct SKU link</span> for{' '}
                    <span className="font-medium text-slate-700">{exactProductQuery}</span>. If {platform.shortName} asks to install/login first, return and tap Buy again or Copy Name.
                  </>
                ) : (
                  <>
                    Opens exact store search for{' '}
                    <span className="font-medium text-slate-700">{exactProductQuery}</span>. Tap Copy Name or set a custom SKU link in Admin.
                  </>
                )}
              </p>

              {referralCfg?.referralCode && (
                <div className="flex items-center justify-between gap-3 rounded-md border border-orange-200 bg-orange-50/70 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-600">
                      Referral Code for {platform.name}
                    </p>
                    <p className="font-mono text-sm font-semibold text-slate-900">
                      {referralCfg.referralCode}
                    </p>
                    {referralCfg.referralNote && (
                      <p className="text-[11px] text-slate-600 truncate">
                        {referralCfg.referralNote}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyReferralCode}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-orange-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-orange-50 whitespace-nowrap shrink-0"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Quick Purchase: 1-Tap Direct Deep-Links across ALL Supported Indian Platforms */}
              {(() => {
                const quickLinks = buildQuickPurchaseLinks(
                  product,
                  allProducts,
                  location,
                  monetization
                );
                return (
                  <div
                    data-testid="drawer-quick-purchase"
                    className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Zap className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                        <span>Quick Purchase — Direct Deep-Links</span>
                      </p>
                      <span className="text-[10px] font-medium text-slate-500">
                        {quickLinks.length} Platforms Ready
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {quickLinks.map((ql) => (
                        <div
                          key={ql.id}
                          className={`rounded-md border bg-white p-2 flex flex-col justify-between gap-1.5 ${
                            ql.isCurrentPlatform
                              ? 'border-orange-300 ring-1 ring-orange-100'
                              : 'border-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-slate-900 truncate">
                                {ql.shortLabel}
                              </span>
                              <span className="font-mono tabular-nums text-[11px] font-bold text-[#15803D] shrink-0">
                                {ql.price !== null ? formatINR(ql.price) : 'Live'}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-500 truncate">
                              {ql.etaLabel} · <span className="font-mono">{ql.trackingBadge}</span>
                            </p>
                          </div>

                          <div className="flex items-center gap-1">
                            <a
                              href={ql.deepLinkUrl}
                              target="_blank"
                              rel="noopener noreferrer sponsored"
                              data-testid="quick-purchase-btn"
                              data-platform={ql.id}
                              className={`flex-1 inline-flex h-8 items-center justify-center gap-1 rounded px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                ql.isCurrentPlatform
                                  ? 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                                  : 'bg-slate-900 text-white hover:bg-slate-800'
                              }`}
                            >
                              <span>{ql.ctaLabel}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                            </a>
                            {ql.checkoutDeepLinkUrl && (
                              <a
                                href={ql.checkoutDeepLinkUrl}
                                target="_blank"
                                rel="noopener noreferrer sponsored"
                                title={`1-Tap Checkout Cart on ${ql.shortLabel}`}
                                data-testid="quick-checkout-btn"
                                className="inline-flex h-8 items-center justify-center rounded border border-orange-300 bg-orange-50 px-2 text-[10px] font-bold text-[#C2410C] hover:bg-orange-100 whitespace-nowrap shrink-0"
                              >
                                Cart
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Full Product Details & Specifications Grid */}
            <div className="grid grid-cols-2 gap-px bg-slate-200 border border-slate-200 rounded-md overflow-hidden text-xs">
              <div className="bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">Brand &amp; Pack</p>
                <p className="font-medium text-slate-900 mt-0.5">
                  {product.brand} · {product.packSize}
                </p>
              </div>
              <div className="bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">Category &amp; Availability</p>
                <p className="font-medium text-slate-900 mt-0.5">
                  {product.category} ·{' '}
                  <span className={product.inStock ? 'text-[#15803D]' : 'text-red-600'}>
                    {product.inStock ? 'In stock' : 'Out of stock'}
                  </span>
                </p>
              </div>
              <div className="bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">{location.city} Store &amp; Delivery</p>
                <p className="font-medium text-slate-900 mt-0.5">
                  {platform.name} ({localEta})
                </p>
              </div>
              <div className="bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">{location.city} Hubs</p>
                <p className="font-medium text-slate-900 mt-0.5 truncate" title={localHubs}>
                  {localHubs}
                </p>
              </div>
              <div className="bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">Last Scan Movement</p>
                <p
                  className={`font-mono tabular-nums font-medium mt-0.5 ${
                    product.scanDropPercent > 0
                      ? 'text-[#15803D]'
                      : product.scanDropPercent < 0
                        ? 'text-red-600'
                        : 'text-slate-700'
                  }`}
                >
                  {product.scanDropPercent > 0
                    ? `Down ${product.scanDropPercent}% (from ${formatINR(product.previousPrice)})`
                    : product.scanDropPercent < 0
                      ? `Up ${Math.abs(product.scanDropPercent)}% (from ${formatINR(product.previousPrice)})`
                      : `Stable at ${formatINR(product.currentPrice)}`}
                </p>
              </div>
              <div className="bg-slate-50/70 px-3 py-2">
                <p className="text-[11px] text-slate-500">Direct Link Type</p>
                <p className="font-medium text-slate-900 mt-0.5">
                  {isDirectProductPageUrl(directBuyUrl) ? 'Verified Direct SKU Page' : 'Exact Store Search'}
                </p>
              </div>
            </div>

            {/* Live Price Cross-Check Strip */}
            <div
              data-testid="drawer-price-crosscheck"
              className={`rounded-md border px-3.5 py-2.5 space-y-2.5 ${
                product.priceVerification?.status === 'verified'
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-amber-200 bg-amber-50/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  {product.priceVerification?.status === 'verified' ? (
                    <ShieldCheck className="h-4 w-4 text-[#15803D] mt-0.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {product.priceVerification?.status === 'verified'
                        ? `Exact Price Verified (${formatINR(product.currentPrice)})`
                        : 'Hidden by Strict Price Cross-Check'}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {product.priceVerification?.reason ||
                        'Prices are strictly cross-checked against the store page.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={verifyingUrl}
                    onClick={handleReVerifyUrl}
                    className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${verifyingUrl ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{verifyingUrl ? 'Checking...' : 'Re-Verify'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMismatchForm((prev) => !prev)}
                    className="inline-flex h-7 items-center rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {showMismatchForm ? 'Close' : 'Price Mismatch?'}
                  </button>
                </div>
              </div>

              {showMismatchForm && (
                <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
                  <p className="text-[11px] text-slate-600">
                    Seeing a different price or Notify Me on {platform.name}? Report mismatch to hide it immediately, or sync the exact store price:
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="drawer-live-price"
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Actual Store Price (₹)
                      </label>
                      <input
                        id="drawer-live-price"
                        type="number"
                        min={1}
                        value={livePriceInput}
                        onChange={(e) => setLivePriceInput(e.target.value)}
                        className="w-full h-8 rounded border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="drawer-live-mrp"
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Actual Store MRP (₹)
                      </label>
                      <input
                        id="drawer-live-mrp"
                        type="number"
                        min={1}
                        value={liveMrpInput}
                        onChange={(e) => setLiveMrpInput(e.target.value)}
                        className="w-full h-8 rounded border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={liveInStockInput}
                      onChange={(e) => setLiveInStockInput(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[#EA580C]"
                    />
                    <span>In stock &amp; available to buy</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={crossCheckBusy}
                      onClick={() => handleConfirmOrHidePrice('report_mismatch')}
                      className="flex-1 h-8 rounded-md border border-red-300 bg-white px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 whitespace-nowrap"
                    >
                      Hide Mismatch
                    </button>
                    <button
                      type="button"
                      disabled={crossCheckBusy}
                      onClick={() => handleConfirmOrHidePrice('sync_verified')}
                      className="flex-1 h-8 rounded-md bg-[#15803D] px-2.5 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60 whitespace-nowrap"
                    >
                      Sync Exact Price
                    </button>
                  </div>
                </div>
              )}

              {crossCheckMsg && (
                <p className="text-[11px] font-medium text-slate-700" role="status">
                  {crossCheckMsg}
                </p>
              )}
            </div>

            {/* Applicable Coupons & Effective Heavy-Discount Price Box */}
            <div
              data-testid="drawer-coupons-box"
              className="rounded-md border border-orange-200 bg-orange-50/45 px-3.5 py-3 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-[#EA580C] shrink-0" aria-hidden="true" />
                    <span>Coupons &amp; Bank/UPI Offers</span>
                  </p>
                  {dealEval.bestCoupon ? (
                    <p className="mt-0.5 text-xs text-slate-700">
                      Effective price{' '}
                      <span className="font-mono font-bold text-[#15803D]">
                        {formatINR(dealEval.effectivePrice)}
                      </span>{' '}
                      <span className="font-mono text-[#15803D]">
                        (-{dealEval.effectiveDiscountPercent}% off MRP)
                      </span>{' '}
                      with{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {dealEval.bestCoupon.code}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {dealEval.dealTierLabel} · Total verified savings {formatINR(dealEval.totalSavingsFromMrp)} off MRP.
                    </p>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-[#EA580C] whitespace-nowrap shrink-0">
                  {dealEval.dealTierLabel}
                </span>
              </div>

              {dealEval.applicableCoupons.length > 0 ? (
                <div className="space-y-1.5">
                  {dealEval.applicableCoupons.slice(0, 3).map((app) => (
                    <div
                      key={app.coupon.id}
                      className="flex items-center justify-between gap-2 rounded border border-orange-200/80 bg-white px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 flex items-center gap-1.5 flex-wrap">
                          <Sparkles
                            className="h-3 w-3 text-[#EA580C] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="font-mono font-semibold">
                            {app.coupon.code}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {app.coupon.paymentMethod}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-600 truncate">
                          {app.eligible
                            ? `Save extra ${formatINR(app.savings)} → Pay ${formatINR(app.effectivePrice)}`
                            : `Add ${formatINR(app.shortfall)} more (Min order ${formatINR(app.coupon.minOrderValue)})`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyOfferCoupon(app.coupon.code)}
                        className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                      >
                        {copiedCouponCode === app.coupon.code ? (
                          <>
                            <Check className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  No active coupon code currently matches {platform.name} / {product.category}. Add one in Deals &amp; Coupons.
                </p>
              )}
            </div>
          </div>

          {/* Smart Alert Toggle Panel (Email & Browser Push for this product) */}
          <section
            aria-label="Smart Alert notifications"
            data-testid="smart-alert-card"
            className={`rounded-lg border p-4 space-y-3.5 transition-colors ${
              smartEnabled
                ? 'border-orange-200 bg-orange-50/35'
                : 'border-slate-200 bg-[#F8F9FA]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                    isSmartAlertSavedActive
                      ? 'bg-[#EA580C] text-white'
                      : 'bg-white border border-slate-200 text-[#EA580C]'
                  }`}
                >
                  <BellRing className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Smart Alert
                    </h3>
                    <span
                      data-testid="smart-alert-status-label"
                      className={`text-[11px] font-semibold ${
                        isSmartAlertSavedActive
                          ? 'text-[#15803D]'
                          : smartEnabled
                            ? 'text-[#EA580C]'
                            : 'text-slate-500'
                      }`}
                    >
                      {isSmartAlertSavedActive
                        ? `Active · ${savedSmartSummary}`
                        : smartEnabled
                          ? 'Unsaved changes'
                          : 'Off'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                    Get automatic Email or Browser Push alerts when this product drops — no need to check manually.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={smartEnabled}
                aria-label={`Enable Smart Alert for ${product.name}`}
                data-testid="smart-alert-switch"
                disabled={smartSaving}
                onClick={handleToggleSmartAlertSwitch}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] focus-visible:ring-offset-2 disabled:opacity-60 ${
                  smartEnabled ? 'bg-[#EA580C]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    smartEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {smartEnabled && (
              <form
                onSubmit={handleSaveSmartAlertForm}
                noValidate
                className="space-y-3 pt-3 border-t border-slate-200/80"
                data-testid="smart-alert-form"
              >
                {/* Channel 1: Email Alerts */}
                <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2.5">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      id="smart-alert-email-toggle"
                      type="checkbox"
                      checked={smartEmailEnabled}
                      onChange={(e) => {
                        setSmartEmailEnabled(e.target.checked);
                        setSmartError(null);
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#EA580C]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <Mail className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>Email Notifications</span>
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        Receive an instant alert email with price drop &amp; direct buy link.
                      </span>
                    </span>
                  </label>

                  {smartEmailEnabled && (
                    <div className="pl-6">
                      <label
                        htmlFor="smart-alert-email-input"
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Alert Email Address
                      </label>
                      <input
                        id="smart-alert-email-input"
                        type="email"
                        value={smartEmail}
                        onChange={(e) => {
                          setSmartEmail(e.target.value);
                          setSmartError(null);
                        }}
                        placeholder="you@example.com"
                        className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                      />
                    </div>
                  )}
                </div>

                {/* Channel 2: Browser Push Notifications */}
                <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                      <input
                        id="smart-alert-push-toggle"
                        type="checkbox"
                        checked={smartPushEnabled}
                        onChange={(e) => handleTogglePushChannel(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#EA580C]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                          <Bell className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          <span>Browser Push Notifications</span>
                        </span>
                        <span className="block text-[11px] text-slate-500 mt-0.5">
                          Show a desktop/mobile browser alert on every 15-minute scan drop.
                        </span>
                      </span>
                    </label>

                    {browserNotifState === 'default' && (
                      <button
                        type="button"
                        onClick={onRequestBrowserNotifications}
                        className="h-7 px-2.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                      >
                        Allow Push
                      </button>
                    )}
                  </div>

                  <p className="pl-6 text-[11px]">
                    {browserNotifState === 'granted' ? (
                      <span className="font-medium text-[#15803D]">
                        Browser push permission granted
                      </span>
                    ) : browserNotifState === 'denied' ? (
                      <span className="text-amber-700">
                        Browser notifications are blocked in site settings. Enable them in your browser or use Email alerts.
                      </span>
                    ) : browserNotifState === 'unsupported' ? (
                      <span className="text-slate-500">
                        Browser push is unavailable in this browser; use Email alerts above.
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        Click Allow Push to enable browser popups when a drop hits.
                      </span>
                    )}
                  </p>
                </div>

                {/* Trigger Summary + Last Notified */}
                <p className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Triggers at &ge;{watchRule?.targetDropPercent ?? alertThresholdPercent}% off
                    {watchRule?.targetPrice
                      ? ` or ≤ ${formatINR(watchRule.targetPrice)}`
                      : ''}{' '}
                    in {location.city}
                  </span>
                  {watchRule?.smartAlert?.lastNotifiedAt && (
                    <span className="font-mono tabular-nums text-slate-500">
                      Last sent {formatRelativeTime(watchRule.smartAlert.lastNotifiedAt)}
                    </span>
                  )}
                </p>

                {smartError && (
                  <p className="text-xs font-medium text-red-600" role="alert">
                    {smartError}
                  </p>
                )}

                {smartStatus && (
                  <p className="text-xs font-medium text-[#15803D]" role="status">
                    {smartStatus}
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={smartSaving}
                    className="flex-1 h-9 rounded-md bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                  >
                    {smartSaving
                      ? 'Saving Smart Alert...'
                      : isSmartAlertSavedActive
                        ? 'Update Smart Alert'
                        : 'Save Smart Alert'}
                  </button>
                  {isSmartAlertSavedActive && (
                    <button
                      type="button"
                      disabled={smartTesting}
                      onClick={handleSendTestAlert}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{smartTesting ? 'Sending...' : 'Send Test'}</span>
                    </button>
                  )}
                </div>
              </form>
            )}

            {!smartEnabled && smartStatus && (
              <p className="text-xs font-medium text-slate-600" role="status">
                {smartStatus}
              </p>
            )}
          </section>

          {/* 7-Day Price Trend (Recharts LineChart) + Detailed Price Change History */}
          <div className="space-y-3" data-testid="detailed-price-history">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  7-Day Price Trend &amp; Change History
                </h3>
                <p className="text-xs text-slate-500">
                  Hover points to inspect daily &amp; 15-min scan prices in {location.city}
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                {sevenDaySeries.length} points (7d)
              </span>
            </div>

            {/* History Analytics Strip */}
            <div className="grid grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-md overflow-hidden">
              <div className="bg-white px-2.5 py-2">
                <p className="text-[11px] text-slate-500">7d Lowest</p>
                <p className="font-mono tabular-nums text-xs font-semibold text-[#15803D] mt-0.5">
                  {formatINR(historySummary.lowestPrice)}
                </p>
              </div>
              <div className="bg-white px-2.5 py-2">
                <p className="text-[11px] text-slate-500">7d Highest</p>
                <p className="font-mono tabular-nums text-xs font-semibold text-slate-900 mt-0.5">
                  {formatINR(historySummary.highestPrice)}
                </p>
              </div>
              <div className="bg-white px-2.5 py-2">
                <p className="text-[11px] text-slate-500">7d Average</p>
                <p className="font-mono tabular-nums text-xs font-semibold text-slate-900 mt-0.5">
                  {formatINR(historySummary.averagePrice)}
                </p>
              </div>
              <div className="bg-white px-2.5 py-2">
                <p className="text-[11px] text-slate-500">Net Change</p>
                <p
                  className={`font-mono tabular-nums text-xs font-semibold mt-0.5 ${
                    historySummary.netChangeAmount <= 0
                      ? 'text-[#15803D]'
                      : 'text-red-600'
                  }`}
                >
                  {historySummary.netChangeAmount <= 0 ? '' : '+'}
                  {historySummary.netChangePercent}%
                </p>
              </div>
            </div>

            {/* Recharts 7-Day LineChart */}
            <div
              className="rounded-md border border-slate-200 bg-[#F8F9FA] p-3"
              data-testid="recharts-price-chart"
            >
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={sevenDaySeries}
                    margin={{ top: 10, right: 14, left: 2, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={{ stroke: '#CBD5E1' }}
                      minTickGap={18}
                    />
                    <YAxis
                      domain={[chartMin, chartMax]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={false}
                      width={52}
                      tickFormatter={(val: number) => `₹${val}`}
                    />
                    <Tooltip content={<PriceChartTooltip />} />
                    <ReferenceLine
                      y={product.mrp}
                      stroke="#94A3B8"
                      strokeDasharray="4 4"
                      label={{
                        value: `MRP ${formatINR(product.mrp)}`,
                        position: 'insideTopRight',
                        fill: '#64748B',
                        fontSize: 10,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="price"
                      stroke="#EA580C"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: '#EA580C', strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: '#15803D', stroke: '#FFFFFF', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                <span>
                  Start: {formatINR(sevenDaySeries[0]?.price ?? product.mrp)}
                </span>
                <span>Current: {formatINR(product.currentPrice)}</span>
              </div>
            </div>

            {/* Recent Historical Price Events List (contextual summary below the chart) */}
            {(() => {
              const priceEvents = buildHistoricalPriceEvents(
                product.history,
                product.mrp,
                Date.now(),
                6
              );
              if (priceEvents.length === 0) return null;
              return (
                <div
                  data-testid="price-trend-events"
                  className="rounded-md border border-slate-200 bg-white overflow-hidden"
                >
                  <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-200">
                    <h4 className="text-xs font-semibold text-slate-900">
                      Recent Historical Price Events
                    </h4>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                      {priceEvents.length} event{priceEvents.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {priceEvents.map((evt) => {
                      const isDrop = evt.direction === 'drop';
                      const isRise = evt.direction === 'rise';
                      return (
                        <li
                          key={evt.id}
                          data-testid="price-event-item"
                          className="px-3 py-2.5 flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                                isDrop
                                  ? 'bg-emerald-50 text-[#15803D]'
                                  : isRise
                                    ? 'bg-red-50 text-red-600'
                                    : 'bg-slate-100 text-slate-600'
                              }`}
                              aria-hidden="true"
                            >
                              {isDrop ? (
                                <TrendingDown className="h-3.5 w-3.5" />
                              ) : isRise ? (
                                <TrendingUp className="h-3.5 w-3.5" />
                              ) : (
                                <Clock className="h-3.5 w-3.5" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 leading-snug flex items-center gap-1.5 flex-wrap">
                                <span>{evt.headline}</span>
                                {evt.isPeriodLow && (
                                  <span className="inline-flex items-center rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-[#15803D]">
                                    7d Lowest
                                  </span>
                                )}
                              </p>
                              <p className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-500">
                                {evt.detail}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 font-mono tabular-nums text-[11px] font-semibold ${
                              isDrop
                                ? 'text-[#15803D]'
                                : isRise
                                  ? 'text-red-600'
                                  : 'text-slate-500'
                            }`}
                          >
                            {isDrop
                              ? `${evt.deltaPercent}%`
                              : isRise
                                ? `+${evt.deltaPercent}%`
                                : formatINR(evt.toPrice)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })()}

            {/* Scan-by-Scan Price Change Table */}
            <div className="rounded-md border border-slate-200 overflow-hidden">
              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th scope="col" className="py-2 pl-3 pr-2 font-medium">
                        Date &amp; Scan Time
                      </th>
                      <th scope="col" className="py-2 px-2 text-right font-medium">
                        Price
                      </th>
                      <th scope="col" className="py-2 px-2 text-right font-medium">
                        Change
                      </th>
                      <th scope="col" className="py-2 pl-2 pr-3 text-right font-medium">
                        Off MRP
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {historySummary.entries.map((entry, idx) => (
                      <tr key={`${entry.scannedAt}-${idx}`} data-testid="history-row">
                        <td className="py-2 pl-3 pr-2 text-slate-600 whitespace-nowrap">
                          {formatScanTimestamp(entry.scannedAt)}
                          {idx === 0 && (
                            <span className="ml-1.5 text-[11px] font-medium text-[#EA580C]">
                              Latest
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatINR(entry.price)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {entry.deltaAmount < 0 ? (
                            <span className="text-[#15803D] font-medium">
                              -{formatINR(Math.abs(entry.deltaAmount))} ({entry.deltaPercent}%)
                            </span>
                          ) : entry.deltaAmount > 0 ? (
                            <span className="text-red-600 font-medium">
                              +{formatINR(entry.deltaAmount)} (+{entry.deltaPercent}%)
                            </span>
                          ) : idx === historySummary.entries.length - 1 ? (
                            <span className="text-slate-400">Opening</span>
                          ) : (
                            <span className="text-slate-400">No change</span>
                          )}
                        </td>
                        <td className="py-2 pl-2 pr-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          -{entry.discountVsMrp}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Compare Across Platforms (Server-Fetched for Active Location) */}
          <section
            aria-label="Compare across platforms"
            data-testid="compare-across-platforms"
            className="space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Store className="h-4 w-4 text-[#EA580C] shrink-0" aria-hidden="true" />
                  <span>Compare Across Platforms ({location.city})</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Live verified prices &amp; availability across all{' '}
                  {comparisonData?.entries.length ?? location.serviceablePlatforms.length}{' '}
                  nearby apps in {location.pincode}
                </p>
              </div>
              <button
                type="button"
                disabled={comparisonLoading}
                onClick={() => setCompareRefreshTick((t) => t + 1)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${comparisonLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{comparisonLoading ? 'Fetching...' : 'Refresh Prices'}</span>
              </button>
            </div>

            {comparisonLoading && !comparisonData ? (
              <div className="space-y-2" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-14 rounded-md border border-slate-200 bg-slate-50 animate-pulse"
                  />
                ))}
              </div>
            ) : comparisonError ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-red-700"
              >
                <span>{comparisonError}</span>
                <button
                  type="button"
                  onClick={() => setCompareRefreshTick((t) => t + 1)}
                  className="font-semibold underline whitespace-nowrap"
                >
                  Retry
                </button>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-md divide-y divide-slate-200 overflow-hidden">
                {(comparisonData?.entries ?? []).map((entry) => {
                  const isCurrent = entry.productId === product.id;
                  const matchedProduct = entry.productId
                    ? allProducts.find((p) => p.id === entry.productId)
                    : undefined;

                  return (
                    <div
                      key={entry.platformId}
                      data-testid="platform-compare-row"
                      className={`px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        entry.status === 'verified_available' && entry.isLowestVerified
                          ? 'bg-emerald-50/40'
                          : isCurrent
                            ? 'bg-orange-50/35'
                            : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {matchedProduct ? (
                            <button
                              type="button"
                              onClick={() => onSelectProduct(matchedProduct)}
                              className="text-sm font-semibold text-slate-900 hover:text-[#EA580C] text-left"
                            >
                              {entry.platformName}
                            </button>
                          ) : (
                            <p className="text-sm font-semibold text-slate-900">
                              {entry.platformName}
                            </p>
                          )}

                          {entry.status === 'verified_available' && entry.isLowestVerified && (
                            <span className="text-[11px] font-semibold text-[#15803D]">
                              Best Deal in {location.city}
                            </span>
                          )}
                          {entry.status === 'verified_available' &&
                            !entry.isLowestVerified &&
                            typeof entry.priceDiffFromLowest === 'number' &&
                            entry.priceDiffFromLowest > 0 && (
                              <span className="font-mono tabular-nums text-[11px] font-medium text-[#EA580C]">
                                +{formatINR(entry.priceDiffFromLowest)} vs best
                              </span>
                            )}
                          {entry.status === 'excluded_mismatch' && (
                            <span className="text-[11px] font-medium text-red-600">
                              {entry.inStock === false
                                ? 'Out of Stock / Notify Me'
                                : 'Price Mismatch (Excluded)'}
                            </span>
                          )}
                          {entry.status === 'unverified_catalog' && (
                            <span className="text-[11px] font-medium text-amber-700">
                              Pending Verification
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-500 truncate">
                          ETA {entry.deliveryEta} <span aria-hidden="true">·</span>{' '}
                          {entry.localHubs}
                        </p>

                        {entry.status === 'verified_available' &&
                          entry.bestCouponCode &&
                          entry.bestCouponSavings &&
                          entry.bestCouponSavings > 0 && (
                            <p className="mt-0.5 text-[11px] font-medium text-[#15803D]">
                              {formatINR(entry.effectivePrice ?? entry.currentPrice ?? 0)} with{' '}
                              <span className="font-mono font-semibold">
                                {entry.bestCouponCode}
                              </span>{' '}
                              (Save extra {formatINR(entry.bestCouponSavings)})
                            </p>
                          )}

                        {entry.status !== 'verified_available' && entry.verificationReason && (
                          <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                            {entry.verificationReason}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        {entry.status === 'verified_available' &&
                        typeof entry.currentPrice === 'number' ? (
                          <div className="text-left sm:text-right">
                            <p className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                              {formatINR(entry.currentPrice)}
                            </p>
                            <p className="font-mono tabular-nums text-[11px] font-medium text-[#15803D]">
                              -{entry.effectiveDiscountPercent ?? entry.discountPercent}% off
                            </p>
                          </div>
                        ) : entry.status === 'excluded_mismatch' &&
                          typeof entry.currentPrice === 'number' ? (
                          <div className="text-left sm:text-right">
                            <p className="font-mono tabular-nums text-xs font-medium text-slate-500 line-through">
                              {formatINR(entry.currentPrice)}
                            </p>
                            <p className="text-[11px] text-red-600">Excluded</p>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Live store</span>
                        )}

                        <a
                          href={entry.buyUrl}
                          target="_blank"
                          rel="noopener noreferrer sponsored"
                          aria-label={
                            entry.status === 'verified_available'
                              ? `Buy ${product.name} directly on ${entry.platformName}`
                              : `Check live price for ${product.name} on ${entry.platformName}`
                          }
                          className={`inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            entry.status === 'verified_available'
                              ? 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-medium'
                          }`}
                        >
                          <span>
                            {entry.status === 'verified_available'
                              ? 'Buy Now'
                              : 'Check Store'}
                          </span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Custom Alert Rule Form */}
          <form onSubmit={handleRuleSubmit} className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
                <span>Custom Drop Alert Rule</span>
              </h3>
              {watchRule && (
                <button
                  type="button"
                  onClick={() => onRemoveWatchRule(product.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove watch</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="drawer-target-drop"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Alert at Discount (%)
                </label>
                <input
                  id="drawer-target-drop"
                  type="number"
                  min={5}
                  max={90}
                  value={targetDrop}
                  onChange={(e) => setTargetDrop(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-200 px-3 font-mono tabular-nums text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                />
              </div>
              <div>
                <label
                  htmlFor="drawer-target-price"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Or Target Price (₹)
                </label>
                <input
                  id="drawer-target-price"
                  type="number"
                  min={1}
                  placeholder="Optional"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-200 px-3 font-mono tabular-nums text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                />
              </div>
            </div>

            {feedback && (
              <p className="text-xs font-medium text-slate-700" role="status">
                {feedback}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full h-10 rounded-md bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              {saving ? 'Saving...' : watchRule ? 'Update Alert Rule' : 'Watch This Product'}
            </button>
          </form>

          {/* Drawer High-CPC Ad Placement */}
          <AdUnit
            adsense={monetization.adsense}
            placement="drawer_unit"
            compact
            onConfigureAds={() => {
              onClose();
              onOpenAdmin();
            }}
          />
        </div>
      </div>
    </div>
  );
}
