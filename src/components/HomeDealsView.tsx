import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Flame,
  Gift,
  Minus,
  RefreshCw,
  Scale,
  Search,
  Share2,
  Sparkles,
  Tag,
  TrendingDown,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { getPlatformEta } from '../data/indiaLocations';
import { PLATFORM_BY_ID } from '../data/nagpurCatalog';
import type {
  AutoBlogPost,
  CouponOffer,
  IndianLocation,
  MonetizationConfig,
  NavSection,
  Product,
} from '../types/market';
import { buildPrimaryAffiliateReferralForProduct } from '../utils/affiliateApis';
import { evaluateProductDeal, rankHeavyDiscountDeals } from '../utils/dealsEngine';
import { buildDirectProductUrl } from '../utils/monetization';
import { formatINR } from '../utils/pricing';
import {
  buildPartnerPromotedDeals,
  getPriceTrendInfo,
  mapProductToHomeCategory,
  resolveProductStudioFallbackImage,
  type HomeDealCategoryKey,
} from '../utils/storefrontEngine';
import { SocialShareModal } from './SocialSharePanel';

interface HomeDealsViewProps {
  products: Product[];
  catalogProducts: Product[];
  coupons: CouponOffer[];
  blogPosts: AutoBlogPost[];
  bloggerUrl?: string;
  location: IndianLocation;
  monetization: MonetizationConfig;
  watchedProductIds: Set<string>;
  isRefreshingLiveDeals?: boolean;
  onRefreshLiveDeals?: () => void;
  onToggleWatch: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  onOpenCompare: (query: string) => void;
  onNavigate: (section: NavSection) => void;
}

const HOME_CATEGORIES: Array<{ key: HomeDealCategoryKey; label: string }> = [
  { key: 'all', label: 'All Deals' },
  { key: 'mobiles_tech', label: 'Mobiles & Tech' },
  { key: 'audio_watches', label: 'Audio & Watches' },
  { key: 'appliances', label: 'Appliances' },
  { key: 'groceries', label: 'Groceries' },
  { key: 'personal_care', label: 'Personal Care' },
  { key: 'home_cleaning', label: 'Home & Cleaning' },
  { key: 'loot_deals', label: '₹1–₹99 Loot' },
];

const STREAK_STORAGE_KEY = 'secretdeals_daily_streak_v1';

interface StreakRecord {
  count: number;
  lastClaimDate: string;
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadDailyStreak(): StreakRecord {
  if (typeof window === 'undefined') return { count: 0, lastClaimDate: '' };
  try {
    const raw = window.localStorage.getItem(STREAK_STORAGE_KEY);
    if (!raw) return { count: 0, lastClaimDate: '' };
    const parsed = JSON.parse(raw) as Partial<StreakRecord>;
    return {
      count: typeof parsed.count === 'number' && parsed.count >= 0 ? parsed.count : 0,
      lastClaimDate: typeof parsed.lastClaimDate === 'string' ? parsed.lastClaimDate : '',
    };
  } catch {
    return { count: 0, lastClaimDate: '' };
  }
}

function ProductDealPhoto({
  product,
  className = 'w-full h-full object-cover',
}: {
  product: Product;
  className?: string;
}) {
  const studioFallback = resolveProductStudioFallbackImage(product);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [product.imageUrl, product.id]);

  const src =
    !failed && product.imageUrl && product.imageUrl.startsWith('https://')
      ? product.imageUrl
      : studioFallback;

  return (
    <img
      src={src}
      alt={`${product.brand} ${product.name}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}

export function HomeDealsView({
  products,
  catalogProducts,
  coupons,
  blogPosts,
  bloggerUrl,
  location,
  monetization,
  watchedProductIds,
  isRefreshingLiveDeals = false,
  onRefreshLiveDeals,
  onToggleWatch,
  onSelectProduct,
  onOpenCompare,
  onNavigate,
}: HomeDealsViewProps) {
  const [activeCategory, setActiveCategory] = useState<HomeDealCategoryKey>('all');
  const [partnerFilter, setPartnerFilter] = useState<string>('all');
  const [quickCompareInput, setQuickCompareInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sharingProduct, setSharingProduct] = useState<Product | null>(null);

  // Daily Check-In Streak state (encourages repeat daily visits)
  const [streak, setStreak] = useState<StreakRecord>(() => loadDailyStreak());
  const todayIso = getTodayIsoDate();
  const claimedToday = streak.lastClaimDate === todayIso;

  const verifiedHeavyDeals = useMemo(() => {
    const ranked = rankHeavyDiscountDeals(products, coupons, 10);
    // Prioritize freshly discovered live-scraped deals (with real CDN product photos) first
    // so the Home page always showcases fresh rotating discounted deals every day & scan!
    return [...ranked].sort((a, b) => {
      const aLive = a.product.id.startsWith('live-') ? 1 : 0;
      const bLive = b.product.id.startsWith('live-') ? 1 : 0;
      if (bLive !== aLive) return bLive - aLive;
      const aTime = Date.parse(a.product.lastUpdatedAt) || 0;
      const bTime = Date.parse(b.product.lastUpdatedAt) || 0;
      if (aLive === 1 && Math.abs(bTime - aTime) > 5000) return bTime - aTime;
      return b.heavyScore - a.heavyScore;
    });
  }, [products, coupons]);

  // Dynamically fetch promoted Home deals for EVERY active affiliate partner (Amazon, Flipkart, & future partners!)
  const partnerPromotedDeals = useMemo(
    () => buildPartnerPromotedDeals(monetization, location),
    [monetization, location]
  );

  const dynamicPartnerTabs = useMemo(() => {
    const uniquePartners: Array<{ key: string; label: string }> = [
      { key: 'all', label: 'All Partners' },
      { key: 'verified', label: 'Exact Verified' },
    ];
    const seen = new Set<string>();
    for (const deal of partnerPromotedDeals) {
      if (!seen.has(deal.partnerName)) {
        seen.add(deal.partnerName);
        uniquePartners.push({ key: deal.partnerName, label: deal.partnerName });
      }
    }
    return uniquePartners;
  }, [partnerPromotedDeals]);

  const filteredVerifiedDeals = useMemo(() => {
    if (partnerFilter !== 'all' && partnerFilter !== 'verified') return [];
    if (activeCategory === 'all') return verifiedHeavyDeals;
    return verifiedHeavyDeals.filter(
      (d) => mapProductToHomeCategory(d.product) === activeCategory
    );
  }, [verifiedHeavyDeals, partnerFilter, activeCategory]);

  const filteredPartnerDeals = useMemo(() => {
    if (partnerFilter === 'verified') return [];
    return partnerPromotedDeals.filter((deal) => {
      const partnerOk =
        partnerFilter === 'all' || deal.partnerName === partnerFilter;
      const categoryOk =
        activeCategory === 'all' || deal.categoryKey === activeCategory;
      return partnerOk && categoryOk;
    });
  }, [partnerPromotedDeals, partnerFilter, activeCategory]);

  // Dedicated Best Selling Products list (deduplicated by skuGroupId, verified first then top best sellers)
  const bestSellingProducts = useMemo(() => {
    const pool = catalogProducts.length > 0 ? catalogProducts : products;
    const seenSku = new Set<string>();
    const ranked = [...pool]
      .filter((p) => p.isBestSeller || p.discountPercent >= 25)
      .sort((a, b) => {
        const aVer = a.priceVerification?.status === 'verified' ? 1 : 0;
        const bVer = b.priceVerification?.status === 'verified' ? 1 : 0;
        if (bVer !== aVer) return bVer - aVer;
        const aBest = a.isBestSeller ? 1 : 0;
        const bBest = b.isBestSeller ? 1 : 0;
        if (bBest !== aBest) return bBest - aBest;
        return b.discountPercent - a.discountPercent;
      });

    const unique: Product[] = [];
    for (const item of ranked) {
      const catMatch =
        activeCategory === 'all' || mapProductToHomeCategory(item) === activeCategory;
      if (!catMatch) continue;
      const key = item.skuGroupId || item.id;
      if (!seenSku.has(key)) {
        seenSku.add(key);
        unique.push(item);
      }
      if (unique.length >= 8) break;
    }
    return unique;
  }, [catalogProducts, products, activeCategory]);

  const topDeal = verifiedHeavyDeals[0] ?? null;
  const activeCoupons = useMemo(
    () => coupons.filter((c) => c.active).slice(0, 6),
    [coupons]
  );
  const rewardCoupon = activeCoupons[0] ?? null;

  const latestPosts = useMemo(() => {
    const seenImages = new Set<string>();
    const unique: AutoBlogPost[] = [];
    for (const post of blogPosts) {
      if (!seenImages.has(post.imagePath)) {
        seenImages.add(post.imagePath);
        unique.push(post);
      }
      if (unique.length === 3) break;
    }
    return unique.length > 0 ? unique : blogPosts.slice(0, 3);
  }, [blogPosts]);

  const activePartnerCount = useMemo(
    () => (monetization.affiliateApis ?? []).filter((c) => c.active).length,
    [monetization.affiliateApis]
  );

  // Auto-Sliding Top Deals Carousel items (mixes Verified Exact-Price Drops + Amazon + Flipkart + future Admin partners)
  interface HeroSlideItem {
    id: string;
    badge: string;
    partnerLabel: string;
    title: string;
    subtitle: string;
    priceMain: string;
    mrpStrike?: string;
    discountTag: string;
    optionalCouponNote?: string;
    imageSrc: string;
    imageAlt: string;
    ctaLabel: string;
    href?: string;
    product?: Product;
    compareQuery: string;
  }

  const sliderDeals = useMemo<HeroSlideItem[]>(() => {
    const slides: HeroSlideItem[] = [];

    // Slide 1+: Top live freshly-discovered & verified exact-price deals (matching website selling price 100%)
    for (const deal of verifiedHeavyDeals.slice(0, 6)) {
      const prod = deal.product;
      const plat = PLATFORM_BY_ID[prod.platformId];
      const directUrl = buildDirectProductUrl(
        prod,
        monetization.referrals[prod.platformId],
        monetization.productCustomLinks[prod.id]
      );
      const isLiveScraped = prod.priceVerification?.source === 'live_store_page';
      slides.push({
        id: `slide-ver-${prod.id}`,
        badge: isLiveScraped ? 'Live Store Price' : 'Exact Verified Price',
        partnerLabel: `${plat.name} · ${location.city}`,
        title: prod.name,
        subtitle: `${prod.brand} (${prod.packSize}) · ${getPlatformEta(prod.platformId, location, plat.nagpurEta)}`,
        priceMain: formatINR(prod.currentPrice),
        mrpStrike: prod.mrp > prod.currentPrice ? formatINR(prod.mrp) : undefined,
        discountTag: `${prod.discountPercent.toFixed(0)}% OFF`,
        optionalCouponNote:
          deal.bestCoupon && deal.couponSavings > 0
            ? `Optional Bank/Coupon ${deal.bestCoupon.code}: ${formatINR(deal.effectivePrice)}`
            : undefined,
        imageSrc:
          prod.imageUrl && prod.imageUrl.startsWith('https://')
            ? prod.imageUrl
            : resolveProductStudioFallbackImage(prod),
        imageAlt: `${prod.brand} ${prod.name}`,
        ctaLabel: `Buy on ${plat.shortName}`,
        href: directUrl,
        product: prod,
        compareQuery: prod.name,
      });
    }

    // Add top promoted deals from EVERY active affiliate partner (Amazon gja-21, Flipkart manojbond, & future partners)
    for (const pDeal of partnerPromotedDeals.slice(0, 5)) {
      slides.push({
        id: `slide-partner-${pDeal.id}`,
        badge: `${pDeal.partnerName} Promoted`,
        partnerLabel: `${pDeal.partnerName} · Tag ${pDeal.partnerTag}`,
        title: pDeal.title,
        subtitle: pDeal.subtitle,
        priceMain: pDeal.promoHighlight,
        discountTag: pDeal.categoryLabel,
        imageSrc: pDeal.imagePath,
        imageAlt: pDeal.imageAlt,
        ctaLabel: `Shop ${pDeal.partnerName}`,
        href: pDeal.affiliateUrl,
        compareQuery: pDeal.searchQuery,
      });
    }

    return slides;
  }, [verifiedHeavyDeals, partnerPromotedDeals, monetization, location]);

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);

  useEffect(() => {
    if (sliderDeals.length <= 1 || sliderPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % sliderDeals.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [sliderDeals.length, sliderPaused]);

  const safeSlideIndex =
    sliderDeals.length > 0 ? activeSlideIndex % sliderDeals.length : 0;
  const activeSlide = sliderDeals[safeSlideIndex] ?? null;

  // Compact Small-Icon Quick Deals Grid right below the slider (16 small icon tiles filling the screen)
  interface MiniIconDeal {
    id: string;
    label: string;
    priceTag: string;
    storeShort: string;
    badgeText: string;
    imageSrc: string;
    imageAlt: string;
    href?: string;
    product?: Product;
  }

  const miniIconDeals = useMemo<MiniIconDeal[]>(() => {
    const tiles: MiniIconDeal[] = [];
    const seen = new Set<string>();

    // 1. Live freshly-discovered & verified exact-price products first (up to 12 tiles)
    for (const deal of verifiedHeavyDeals.slice(0, 12)) {
      const p = deal.product;
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      const plat = PLATFORM_BY_ID[p.platformId];
      tiles.push({
        id: `mini-ver-${p.id}`,
        label: p.name,
        priceTag: formatINR(p.currentPrice),
        storeShort: plat.shortName,
        badgeText: `-${p.discountPercent.toFixed(0)}%`,
        imageSrc:
          p.imageUrl && p.imageUrl.startsWith('https://')
            ? p.imageUrl
            : resolveProductStudioFallbackImage(p),
        imageAlt: p.name,
        product: p,
      });
    }

    // 2. All active affiliate partner deals (Amazon, Flipkart, future partners)
    for (const pDeal of partnerPromotedDeals) {
      if (tiles.length >= 16) break;
      tiles.push({
        id: `mini-partner-${pDeal.id}`,
        label: pDeal.title,
        priceTag: pDeal.partnerName.replace(' India', ''),
        storeShort: pDeal.categoryLabel.split(' ')[0],
        badgeText: pDeal.promoHighlight.includes('%')
          ? pDeal.promoHighlight.match(/\d+%/)?.[0]
            ? `-${pDeal.promoHighlight.match(/\d+%/)![0]}`
            : 'HOT'
          : 'DEAL',
        imageSrc: pDeal.imagePath,
        imageAlt: pDeal.imageAlt,
        href: pDeal.affiliateUrl,
      });
    }

    // 3. Top off to 16 icons with catalog best-sellers so grid is always completely packed
    for (const item of bestSellingProducts) {
      if (tiles.length >= 16) break;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const plat = PLATFORM_BY_ID[item.platformId];
      tiles.push({
        id: `mini-best-${item.id}`,
        label: item.name,
        priceTag: formatINR(item.currentPrice),
        storeShort: plat.shortName,
        badgeText: `-${item.discountPercent.toFixed(0)}%`,
        imageSrc:
          item.imageUrl && item.imageUrl.startsWith('https://')
            ? item.imageUrl
            : resolveProductStudioFallbackImage(item),
        imageAlt: item.name,
        product: item,
      });
    }

    return tiles.slice(0, 16);
  }, [verifiedHeavyDeals, partnerPromotedDeals, bestSellingProducts]);

  const handleCopyCode = async (code: string, key: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleClaimDailyStreak = async () => {
    const nextCount = claimedToday ? streak.count : streak.count + 1;
    const nextRecord: StreakRecord = {
      count: Math.max(1, nextCount),
      lastClaimDate: todayIso,
    };
    setStreak(nextRecord);
    try {
      window.localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(nextRecord));
    } catch {
      // Ignore storage quota issues
    }
    if (rewardCoupon) {
      await handleCopyCode(rewardCoupon.code, 'streak-reward');
    }
  };

  const handleQuickCompareSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickCompareInput.trim();
    onOpenCompare(trimmed || 'boAt Airdopes 141');
  };

  return (
    <div data-testid="home-deals-view" className="space-y-7 sm:space-y-9 max-w-full overflow-x-clip">
      {/* TOP STRIP: Mobile-First Instant Compare Search + Horizontal Category Rail */}
      <section aria-label="Quick product comparison and categories" className="space-y-3">
        <form
          onSubmit={handleQuickCompareSubmit}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs"
        >
          <div className="relative flex-1 min-w-0">
            <label htmlFor="home-quick-compare-input" className="sr-only">
              Search any product to compare prices across Amazon, Flipkart, Blinkit, Zepto and more
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="home-quick-compare-input"
              type="search"
              value={quickCompareInput}
              onChange={(e) => setQuickCompareInput(e.target.value)}
              placeholder={`Compare any product across all stores in ${location.city}...`}
              className="w-full h-10 bg-transparent pl-9 pr-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#EA580C] px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap shrink-0"
          >
            <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Compare</span>
          </button>
        </form>

        {/* Scrollable Category Quick-Browse Strip */}
        <div
          role="group"
          aria-label="Browse deals by category"
          data-testid="home-category-rail"
          className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
        >
          {HOME_CATEGORIES.map((cat) => {
            const isSelected = activeCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveCategory(cat.key)}
                aria-pressed={isSelected}
                className={`h-9 px-3.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
          {onRefreshLiveDeals && (
            <button
              type="button"
              disabled={isRefreshingLiveDeals}
              onClick={onRefreshLiveDeals}
              data-testid="refresh-live-deals-btn"
              className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold border border-orange-200 bg-orange-50 text-[#C2410C] hover:bg-orange-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshingLiveDeals ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isRefreshingLiveDeals ? 'Fetching...' : 'Fetch New Deals'}</span>
            </button>
          )}
        </div>
      </section>

      {/* SECTION 1: TOP AUTO-SLIDING DEALS CAROUSEL */}
      {activeSlide && (
        <section
          aria-label="Top Sliding Deals Showcase"
          data-testid="home-deals-slider"
          onMouseEnter={() => setSliderPaused(true)}
          onMouseLeave={() => setSliderPaused(false)}
          onFocus={() => setSliderPaused(true)}
          onBlur={() => setSliderPaused(false)}
          className="relative rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
            {/* Left Deal Content */}
            <div className="lg:col-span-6 p-4 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 min-w-0 truncate">
                    <Flame className="h-3.5 w-3.5 text-[#EA580C] shrink-0" aria-hidden="true" />
                    <span className="text-[#EA580C] font-bold">{activeSlide.badge}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{activeSlide.partnerLabel}</span>
                  </p>
                  <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0">
                    {safeSlideIndex + 1} / {sliderDeals.length}
                  </span>
                </div>

                <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 leading-tight line-clamp-2">
                  {activeSlide.title}
                </h2>

                <p className="text-xs sm:text-sm text-slate-600 line-clamp-2">
                  {activeSlide.subtitle}
                </p>

                {/* Exact Website Price + Discount */}
                <div className="flex flex-wrap items-baseline gap-2 pt-0.5 font-mono tabular-nums">
                  <span className="text-xl sm:text-2xl font-bold text-slate-900">
                    {activeSlide.priceMain}
                  </span>
                  {activeSlide.mrpStrike && (
                    <span className="text-xs sm:text-sm text-slate-400 line-through">
                      {activeSlide.mrpStrike}
                    </span>
                  )}
                  <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-bold text-[#15803D]">
                    {activeSlide.discountTag}
                  </span>
                </div>

                {activeSlide.optionalCouponNote && (
                  <p className="text-xs font-medium text-[#C2410C] flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{activeSlide.optionalCouponNote}</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {activeSlide.product ? (
                    <button
                      type="button"
                      onClick={() => onSelectProduct(activeSlide.product!)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#EA580C] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
                    >
                      <Zap className="h-4 w-4" aria-hidden="true" />
                      <span>Quick Purchase ({activeSlide.priceMain})</span>
                    </button>
                  ) : (
                    <a
                      href={activeSlide.href}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#EA580C] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
                    >
                      <span>{activeSlide.ctaLabel}</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenCompare(activeSlide.compareQuery)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <Scale className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
                    <span>Compare Stores</span>
                  </button>
                  {bloggerUrl && (
                    <a
                      href={bloggerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#EA580C] px-1 whitespace-nowrap"
                    >
                      <span>Blog</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              {/* Slide Controls + Dots + Quick Live Stats */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSlideIndex(
                        (prev) => (prev - 1 + sliderDeals.length) % sliderDeals.length
                      )
                    }
                    aria-label="Previous deal slide"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSlideIndex((prev) => (prev + 1) % sliderDeals.length)
                    }
                    aria-label="Next deal slide"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <div className="flex items-center gap-1 ml-1.5">
                    {sliderDeals.map((slide, idx) => (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setActiveSlideIndex(idx)}
                        aria-label={`Show deal slide ${idx + 1}: ${slide.title}`}
                        aria-current={idx === safeSlideIndex ? 'true' : undefined}
                        className={`h-2 rounded-full transition-all ${
                          idx === safeSlideIndex
                            ? 'w-5 bg-[#EA580C]'
                            : 'w-2 bg-slate-300 hover:bg-slate-400'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <p className="text-[11px] font-medium text-slate-500 hidden sm:block whitespace-nowrap">
                  <strong className="text-slate-900 font-mono">
                    {verifiedHeavyDeals.length + partnerPromotedDeals.length}+
                  </strong>{' '}
                  Live Deals · <strong className="text-slate-900">{activePartnerCount}</strong> Partners
                </p>
              </div>
            </div>

            {/* Right Slide Photo (clean uncropped studio framing for live CDN product photos) */}
            <div
              className={`lg:col-span-6 relative h-44 sm:h-52 lg:h-[290px] overflow-hidden ${
                activeSlide.imageSrc.startsWith('https://')
                  ? 'bg-gradient-to-br from-slate-50 via-white to-orange-50/40'
                  : 'bg-slate-100'
              }`}
            >
              <img
                src={activeSlide.imageSrc}
                alt={activeSlide.imageAlt}
                referrerPolicy="no-referrer"
                className={
                  activeSlide.imageSrc.startsWith('https://')
                    ? 'w-full h-full object-contain p-4 pb-10'
                    : 'w-full h-full object-cover'
                }
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent px-4 py-2.5 flex items-center justify-between gap-2 text-white">
                <span className="text-xs font-semibold truncate">
                  {activeSlide.partnerLabel}
                </span>
                <span className="font-mono text-xs font-bold text-orange-300 shrink-0">
                  {activeSlide.discountTag}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 1B: SUPER-DENSE SMALL-ICON QUICK DEALS GRID (16 Compact Icon Tiles Right Below Slider) */}
      {miniIconDeals.length > 0 && (
        <section
          aria-label="Quick Small-Icon Deals Strip"
          data-testid="home-mini-icon-deals"
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
              <span>Quick Grab Deals — Instant Mini Deals</span>
            </h3>
            <span className="text-[11px] font-medium text-slate-500">
              Tap any deal icon
            </span>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-2 sm:gap-2.5">
            {miniIconDeals.map((tile) => {
              const inner = (
                <div className="flex flex-col items-center text-center gap-1 p-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#EA580C] hover:shadow-xs transition-all h-full">
                  <div className="relative w-full aspect-square rounded-md overflow-hidden bg-slate-100">
                    <img
                      src={tile.imageSrc}
                      alt={tile.imageAlt}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-1 left-1 rounded bg-[#EA580C] px-1 py-0.5 font-mono text-[9px] font-bold leading-none text-white">
                      {tile.badgeText}
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] font-semibold text-slate-900 leading-tight line-clamp-2 w-full">
                    {tile.label}
                  </p>
                  <p className="mt-auto font-mono tabular-nums text-[10px] font-bold text-[#15803D] truncate w-full">
                    {tile.priceTag}
                  </p>
                  <p className="text-[9px] text-slate-500 truncate w-full leading-none">
                    {tile.storeShort}
                  </p>
                </div>
              );

              if (tile.product) {
                return (
                  <button
                    key={tile.id}
                    type="button"
                    data-testid="mini-icon-deal-tile"
                    onClick={() => onSelectProduct(tile.product!)}
                    className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] rounded-lg"
                  >
                    {inner}
                  </button>
                );
              }

              return (
                <a
                  key={tile.id}
                  href={tile.href}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  data-testid="mini-icon-deal-tile"
                  className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] rounded-lg"
                >
                  {inner}
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 2: Latest Deals & All Active Affiliate Partners Promoted Feed */}
      <section id="latest-deals-grid" aria-label="Latest Deals Collection" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Live Promoted &amp; Verified Deals
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Default feed showing verified drops plus every active affiliate partner (Amazon, Flipkart &amp; future partners added in Admin).
            </p>
          </div>

          {/* Dynamic Partner Filter Tabs */}
          <div
            role="group"
            aria-label="Filter deals by affiliate partner"
            data-testid="home-partner-filter-tabs"
            className="inline-flex max-w-full overflow-x-auto items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto"
          >
            {dynamicPartnerTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPartnerFilter(tab.key)}
                aria-pressed={partnerFilter === tab.key}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  partnerFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Deals Grid — Dense Multi-Column Deals Feed */}
        <div
          data-testid="home-deals-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4"
        >
          {/* Verified Exact-Price Products */}
          {filteredVerifiedDeals.map((deal) => {
            const { product, bestCoupon, effectivePrice, couponSavings } = deal;
            const platform = PLATFORM_BY_ID[product.platformId];
            const eta = getPlatformEta(product.platformId, location, platform.nagpurEta);
            const directUrl = buildDirectProductUrl(
              product,
              monetization.referrals[product.platformId],
              monetization.productCustomLinks[product.id]
            );
            const amazonFallback = buildPrimaryAffiliateReferralForProduct(
              product,
              monetization
            );
            const trend = getPriceTrendInfo(product);
            const isWatched = watchedProductIds.has(product.id);

            return (
              <article
                key={product.id}
                data-testid="home-verified-deal-card"
                className="group rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden border-b border-slate-100">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="block w-full h-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#EA580C]"
                    >
                      <ProductDealPhoto
                        product={product}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </button>
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleWatch(product)}
                        aria-label={
                          isWatched
                            ? `Remove ${product.name} from watchlist`
                            : `Save ${product.name} to watchlist`
                        }
                        aria-pressed={isWatched}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border shadow-xs backdrop-blur-sm transition-colors ${
                          isWatched
                            ? 'bg-[#EA580C] border-[#EA580C] text-white'
                            : 'bg-white/90 border-slate-200 text-slate-700 hover:text-[#EA580C]'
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
                        aria-label={`Share ${product.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white/90 text-slate-700 shadow-xs backdrop-blur-sm hover:text-[#EA580C] transition-colors"
                      >
                        <Share2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 sm:p-4 space-y-2">
                    <p className="text-[11px] font-medium text-slate-500 truncate">
                      <span>{product.brand}</span>
                      <span className="mx-1" aria-hidden="true">·</span>
                      <span>{platform.name}</span>
                      <span className="mx-1" aria-hidden="true">·</span>
                      <span className="text-[#15803D] font-semibold">Exact Verified</span>
                    </p>

                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="block text-left font-display text-sm sm:text-base font-semibold text-slate-900 leading-snug hover:text-[#EA580C] transition-colors line-clamp-2"
                    >
                      {product.name}
                    </button>

                    {/* EXACT Website Selling Price (Never coupon-faked!) */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 font-mono tabular-nums">
                      <span
                        data-testid="card-exact-price"
                        className="text-lg sm:text-xl font-bold text-slate-900"
                      >
                        {formatINR(product.currentPrice)}
                      </span>
                      <span
                        aria-label={trend.ariaLabel}
                        className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          trend.direction === 'down'
                            ? 'bg-emerald-50 text-[#15803D]'
                            : trend.direction === 'up'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {trend.direction === 'down' ? (
                          <TrendingDown className="h-3 w-3" aria-hidden="true" />
                        ) : trend.direction === 'up' ? (
                          <TrendingUp className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Minus className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>
                          {trend.direction === 'down'
                            ? `-${trend.label}`
                            : trend.direction === 'up'
                              ? `+${trend.label}`
                              : '0%'}
                        </span>
                      </span>
                      {product.mrp > product.currentPrice && (
                        <>
                          <span className="text-xs text-slate-400 line-through">
                            {formatINR(product.mrp)}
                          </span>
                          <span className="text-xs font-bold text-[#15803D]">
                            {product.discountPercent.toFixed(0)}% off
                          </span>
                        </>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                      <span className="truncate">
                        {product.packSize} · {eta}
                      </span>
                      {bestCoupon && couponSavings > 0 && (
                        <button
                          type="button"
                          onClick={() => handleCopyCode(bestCoupon.code, `card-${product.id}`)}
                          className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[#C2410C] hover:underline whitespace-nowrap shrink-0"
                        >
                          {copiedKey === `card-${product.id}` ? (
                            <>
                              <Check className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                              <span>Copied {bestCoupon.code}</span>
                            </>
                          ) : (
                            <>
                              <Tag className="h-3 w-3" aria-hidden="true" />
                              <span>
                                {bestCoupon.code} → {formatINR(effectivePrice)}
                              </span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-3.5 sm:px-4 py-2.5 border-t border-slate-100 flex items-center gap-1.5">
                  <a
                    href={directUrl}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    data-testid="home-buy-now-link"
                    className="flex-1 inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-[#EA580C] px-2.5 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
                  >
                    <span>Buy on {platform.shortName}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  {amazonFallback && product.platformId !== 'amazon-fresh' && (
                    <a
                      href={amazonFallback.url}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      Amazon
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenCompare(product.name)}
                    aria-label={`Compare ${product.name}`}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Scale className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}

          {/* Dynamic Active Affiliate Partner Promoted Deals (Amazon gja-21, Flipkart manojbond, & ANY future partner!) */}
          {filteredPartnerDeals.map((deal) => (
            <article
              key={deal.id}
              data-testid="home-partner-deal-card"
              data-partner={deal.partnerName}
              className="group rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div>
                <a
                  href={deal.affiliateUrl}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className="block aspect-[4/3] w-full bg-slate-100 overflow-hidden border-b border-slate-100"
                >
                  <img
                    src={deal.imagePath}
                    alt={deal.imageAlt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                </a>

                <div className="p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
                    <span className="truncate">
                      <strong className="text-slate-800">{deal.partnerName}</strong> ·{' '}
                      {deal.categoryLabel}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                      {deal.partnerTag}
                    </span>
                  </div>

                  <h4 className="font-display text-base font-semibold text-slate-900 leading-snug line-clamp-2">
                    {deal.title}
                  </h4>

                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {deal.subtitle}
                  </p>

                  <p className="text-xs font-semibold text-[#15803D] pt-0.5">
                    {deal.promoHighlight}
                  </p>
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-100 flex items-center gap-2">
                <a
                  href={deal.affiliateUrl}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  data-testid="partner-affiliate-link"
                  className="flex-1 inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <span>Shop {deal.partnerName}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => onOpenCompare(deal.searchQuery)}
                  className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Scale className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                  <span>Compare</span>
                </button>
              </div>
            </article>
          ))}
        </div>

        {filteredVerifiedDeals.length === 0 && filteredPartnerDeals.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">
              No deals match this exact category &amp; partner filter right now.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveCategory('all');
                setPartnerFilter('all');
              }}
              className="inline-flex h-9 items-center rounded-lg bg-[#EA580C] px-4 text-xs font-semibold text-white hover:bg-[#C2410C]"
            >
              Show All Active Deals
            </button>
          </div>
        )}
      </section>

      {/* SECTION 3: Dedicated Best Selling Products Section */}
      {bestSellingProducts.length > 0 && (
        <section
          aria-label="Best Selling Products"
          data-testid="home-bestsellers-section"
          className="space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#EA580C] flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Most-Ordered Across India</span>
              </p>
              <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                Best Selling Products Right Now
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                High-demand daily bestsellers tracked in our background database — compare prices across every website in one tap.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenCompare(bestSellingProducts[0].name)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:text-[#C2410C] whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <span>Open Full Comparison Engine</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {bestSellingProducts.map((product, rankIndex) => {
              const platform = PLATFORM_BY_ID[product.platformId];
              const isVerified =
                product.inStock && product.priceVerification?.status === 'verified';
              const dealEval = evaluateProductDeal(product, coupons);
              const directUrl = buildDirectProductUrl(
                product,
                monetization.referrals[product.platformId],
                monetization.productCustomLinks[product.id]
              );
              const isWatched = watchedProductIds.has(product.id);

              return (
                <article
                  key={product.id}
                  data-testid="bestseller-card"
                  className="group rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden border-b border-slate-100">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="block w-full h-full text-left"
                      >
                        <ProductDealPhoto
                          product={product}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>
                      <span className="absolute top-2 left-2 rounded bg-slate-900/85 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                        #{rankIndex + 1} Best Seller
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleWatch(product)}
                        aria-label={
                          isWatched
                            ? `Remove ${product.name} from watchlist`
                            : `Save ${product.name} to watchlist`
                        }
                        className={`absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-md border backdrop-blur-sm transition-colors ${
                          isWatched
                            ? 'bg-[#EA580C] border-[#EA580C] text-white'
                            : 'bg-white/90 border-slate-200 text-slate-700 hover:text-[#EA580C]'
                        }`}
                      >
                        {isWatched ? (
                          <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <div className="p-3.5 space-y-1.5">
                      <p className="text-[11px] text-slate-500 truncate">
                        <span className="font-medium text-slate-700">{platform.shortName}</span>
                        <span className="mx-1" aria-hidden="true">·</span>
                        <span className={isVerified ? 'text-[#15803D] font-semibold' : 'text-slate-500'}>
                          {isVerified ? 'Verified Price' : 'Popular Pick'}
                        </span>
                      </p>

                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="block text-left font-display text-sm font-semibold text-slate-900 leading-snug hover:text-[#EA580C] line-clamp-2"
                      >
                        {product.name}
                      </button>

                      <div className="flex items-baseline gap-1.5 pt-0.5 font-mono tabular-nums">
                        <span className="text-base font-bold text-slate-900">
                          {formatINR(product.currentPrice)}
                        </span>
                        {product.mrp > product.currentPrice && (
                          <>
                            <span className="text-[11px] text-slate-400 line-through">
                              {formatINR(product.mrp)}
                            </span>
                            <span className="text-[11px] font-bold text-[#15803D]">
                              -{product.discountPercent.toFixed(0)}%
                            </span>
                          </>
                        )}
                      </div>
                      {dealEval.bestCoupon && dealEval.couponSavings > 0 && (
                        <p className="text-[10px] font-mono text-[#C2410C] truncate">
                          {dealEval.bestCoupon.code}: {formatINR(dealEval.effectivePrice)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-3.5 py-2.5 border-t border-slate-100 flex items-center gap-1.5">
                    <a
                      href={directUrl}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="flex-1 inline-flex h-9 items-center justify-center gap-1 rounded-md bg-[#EA580C] px-2.5 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
                    >
                      <span>{isVerified ? 'Buy Now' : 'Check Live'}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onOpenCompare(product.name)}
                      aria-label={`Compare ${product.name} across all stores`}
                      className="inline-flex h-9 items-center justify-center rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      Compare
                    </button>
                    <button
                      type="button"
                      onClick={() => setSharingProduct(product)}
                      aria-label={`Share ${product.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:text-[#EA580C] transition-colors shrink-0"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 4: Retention & Conversion Booster — Daily Deal Check-In Streak */}
      <section
        aria-label="Daily Deal Check-In Streak"
        data-testid="daily-streak-banner"
        className="rounded-xl border border-orange-200 bg-gradient-to-r from-orange-50/90 via-white to-emerald-50/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="h-11 w-11 rounded-lg bg-[#EA580C] text-white flex items-center justify-center shrink-0">
            <Gift className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold text-[#C2410C] flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Daily Deal Saver Streak ·{' '}
                <strong className="font-mono">{streak.count} day{streak.count === 1 ? '' : 's'}</strong>
              </span>
            </p>
            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
              {claimedToday
                ? 'Today’s VIP Coupon Unlocked! Come Back Tomorrow to Grow Your Streak'
                : 'Check In Daily to Unlock & Copy Today’s Highest-Saving Coupon'}
            </h3>
            <p className="text-xs text-slate-600">
              {rewardCoupon
                ? `Today’s stacked reward: ${rewardCoupon.code} (${rewardCoupon.title} — save up to ${formatINR(rewardCoupon.maxDiscount)}).`
                : 'Save products to Watchlist to get automatic price-drop alerts every 15 minutes.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleClaimDailyStreak}
            data-testid="claim-streak-btn"
            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-4 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              claimedToday
                ? 'bg-[#15803D] text-white hover:bg-[#166534]'
                : 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
            }`}
          >
            {copiedKey === 'streak-reward' ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Code {rewardCoupon?.code} Copied!</span>
              </>
            ) : claimedToday ? (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy {rewardCoupon?.code ?? 'Reward'}</span>
              </>
            ) : (
              <>
                <Flame className="h-4 w-4" aria-hidden="true" />
                <span>Claim Daily Check-In</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('watchlist')}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Watchlist
          </button>
        </div>
      </section>

      {/* SECTION 5: Working Coupons & Bank Card Offers */}
      {activeCoupons.length > 0 && (
        <section aria-label="Active Coupons and Bank Offers" className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                Working Coupons &amp; Instant Bank Offers
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                1-tap copy any code and stack at checkout on top of store discounts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('deals')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:text-[#C2410C] whitespace-nowrap shrink-0"
            >
              <span>All {coupons.length} offers</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {activeCoupons.map((coupon) => {
              const storeName =
                coupon.platformId === 'all'
                  ? 'All Platforms'
                  : PLATFORM_BY_ID[coupon.platformId].name;
              return (
                <div
                  key={coupon.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[11px] font-medium text-slate-500 truncate">
                      {storeName} · {coupon.paymentMethod}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {coupon.title}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Min order {formatINR(coupon.minOrderValue)} · Up to{' '}
                      {formatINR(coupon.maxDiscount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(coupon.code, coupon.id)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-900 hover:border-orange-300 hover:bg-orange-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {copiedKey === coupon.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>{coupon.code}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 6: Latest Deal Blog Editions (Synced with secretdealsforme.blogspot.com) */}
      {latestPosts.length > 0 && (
        <section aria-label="Latest Deal Guides and Blog Posts" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                Latest Deal Drops &amp; Buying Guides
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Auto-published every 3 hours with original or studio product visuals across Price Drops, Top 10 Picks &amp; ₹1 Loot.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {bloggerUrl && (
                <a
                  href={bloggerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#EA580C] whitespace-nowrap"
                >
                  <span>secretdealsforme.blogspot.com</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                onClick={() => onNavigate('autoblog')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:text-[#C2410C] whitespace-nowrap"
              >
                <span>Open Studio</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {latestPosts.map((post) => (
              <article
                key={post.id}
                className="group rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <a
                    href={`/blog/${encodeURIComponent(post.slug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block aspect-video w-full bg-slate-100 overflow-hidden border-b border-slate-100"
                  >
                    <img
                      src={post.imagePath}
                      alt={post.imageAlt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  </a>
                  <div className="p-4 space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-500">
                      <span>{post.topicLabel}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono">{post.slotLabelIst}</span>
                    </p>
                    <h4 className="font-display text-sm font-semibold text-slate-900 leading-snug line-clamp-2">
                      {post.title}
                    </h4>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {post.excerpt}
                    </p>
                  </div>
                </div>
                <div className="px-4 py-3 border-t border-slate-100">
                  <a
                    href={`/blog/${encodeURIComponent(post.slug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EA580C] hover:text-[#C2410C]"
                  >
                    <span>Read Full Deal Post</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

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
