import { getPlatformEta, getPlatformHubLabel } from '../data/indiaLocations';
import { PLATFORM_BY_ID } from '../data/nagpurCatalog';
import type {
  CouponOffer,
  DealTier,
  IndianLocation,
  MonetizationConfig,
  PlatformComparisonEntry,
  PlatformId,
  Product,
} from '../types/market';
import { buildDirectProductUrl, buildExactProductQuery } from './monetization';
import { calculateDiscountPercent } from './pricing';
import { isProductVisibleInMarket } from './priceVerification';

export interface CouponApplication {
  coupon: CouponOffer;
  eligible: boolean;
  savings: number;
  effectivePrice: number;
  shortfall: number;
}

export interface ProductDealEvaluation {
  product: Product;
  baseDiscountPercent: number;
  bestCoupon: CouponOffer | null;
  couponSavings: number;
  effectivePrice: number;
  effectiveDiscountPercent: number;
  totalSavingsFromMrp: number;
  dealTier: DealTier;
  dealTierLabel: string;
  heavyScore: number;
  applicableCoupons: CouponApplication[];
}

export function buildDefaultCoupons(nowMs: number = Date.now()): CouponOffer[] {
  const in14Days = new Date(nowMs + 14 * 24 * 60 * 60 * 1000).toISOString();
  const in30Days = new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString();

  return [
    {
      id: 'cpn-blinkit-sbivisa',
      code: 'SBIVISADC10',
      title: 'SBI Visa 10% Instant Discount',
      platformId: 'blinkit',
      category: 'Instant Electronics',
      discountType: 'percent',
      discountValue: 10,
      minOrderValue: 999,
      maxDiscount: 119,
      paymentMethod: 'Bank Card',
      description: '10% instant discount up to ₹119 on Blinkit electronics orders of ₹999+ with SBI Visa cards (e.g. ₹1,199 -> ₹1,080).',
      active: true,
      expiresAt: in14Days,
    },
    {
      id: 'cpn-blinkit-upi50',
      code: 'BLINKUPI50',
      title: 'Flat ₹50 Off on Blinkit UPI',
      platformId: 'blinkit',
      category: 'all',
      discountType: 'flat',
      discountValue: 50,
      minOrderValue: 399,
      maxDiscount: 50,
      paymentMethod: 'UPI',
      description: 'Instant ₹50 off via UPI autopay/BHIM on Blinkit baskets above ₹399.',
      active: true,
      expiresAt: in30Days,
    },
    {
      id: 'cpn-flipkart-axis10',
      code: 'FKAXIS10',
      title: 'Flipkart Axis 10% Instant Off',
      platformId: 'flipkart-minutes',
      category: 'all',
      discountType: 'percent',
      discountValue: 10,
      minOrderValue: 500,
      maxDiscount: 250,
      paymentMethod: 'Bank Card',
      description: '10% instant bank discount up to ₹250 on Flipkart Minutes orders of ₹500+.',
      active: true,
      expiresAt: in14Days,
    },
    {
      id: 'cpn-flipkart-min30',
      code: 'MINUTES30',
      title: 'Flat ₹30 Off Quick Essentials',
      platformId: 'flipkart-minutes',
      category: 'Staples & Oils',
      discountType: 'flat',
      discountValue: 30,
      minOrderValue: 85,
      maxDiscount: 30,
      paymentMethod: 'Coupon Code',
      description: 'Save flat ₹30 on grocery & staples orders above ₹85 on Flipkart Minutes.',
      active: true,
      expiresAt: in30Days,
    },
    {
      id: 'cpn-bigbasket-bbnow100',
      code: 'BBNOW100',
      title: 'Flat ₹100 Off BB Now Groceries',
      platformId: 'bigbasket',
      category: 'all',
      discountType: 'flat',
      discountValue: 100,
      minOrderValue: 599,
      maxDiscount: 100,
      paymentMethod: 'Coupon Code',
      description: 'Apply BBNOW100 at checkout for ₹100 off on BigBasket baskets of ₹599+.',
      active: true,
      expiresAt: in14Days,
    },
    {
      id: 'cpn-zepto-super75',
      code: 'ZEPTOSUPER75',
      title: '₹75 Instant Off on Zepto',
      platformId: 'zepto',
      category: 'all',
      discountType: 'flat',
      discountValue: 75,
      minOrderValue: 499,
      maxDiscount: 75,
      paymentMethod: 'Coupon Code',
      description: 'Flat ₹75 off on Zepto cart value ₹499+ across snacks, dairy & electronics.',
      active: true,
      expiresAt: in14Days,
    },
    {
      id: 'cpn-instamart-hdfc10',
      code: 'INSTAHDFC10',
      title: 'HDFC 10% Off Instamart',
      platformId: 'swiggy-instamart',
      category: 'all',
      discountType: 'percent',
      discountValue: 10,
      minOrderValue: 399,
      maxDiscount: 150,
      paymentMethod: 'Bank Card',
      description: '10% instant savings up to ₹150 on Swiggy Instamart with Swiggy HDFC card.',
      active: true,
      expiresAt: in30Days,
    },
    {
      id: 'cpn-jiomart-upi60',
      code: 'JIOUPI60',
      title: 'Flat ₹60 Off JioMart UPI',
      platformId: 'jiomart',
      category: 'all',
      discountType: 'flat',
      discountValue: 60,
      minOrderValue: 499,
      maxDiscount: 60,
      paymentMethod: 'UPI',
      description: 'Instant ₹60 cashback/discount on JioMart orders of ₹499+ via JioPay/UPI.',
      active: true,
      expiresAt: in30Days,
    },
    {
      id: 'cpn-amazon-icici5',
      code: 'APAYICICI5',
      title: '5% Unlimited Amazon Pay Back',
      platformId: 'amazon-fresh',
      category: 'all',
      discountType: 'percent',
      discountValue: 5,
      minOrderValue: 199,
      maxDiscount: 500,
      paymentMethod: 'Bank Card',
      description: '5% instant cashback for Prime members using Amazon Pay ICICI credit card.',
      active: true,
      expiresAt: in30Days,
    },
    {
      id: 'cpn-dmart-value50',
      code: 'DMART50',
      title: 'Flat ₹50 Off DMart Staples',
      platformId: 'dmart-ready',
      category: 'Staples & Oils',
      discountType: 'flat',
      discountValue: 50,
      minOrderValue: 499,
      maxDiscount: 50,
      paymentMethod: 'Coupon Code',
      description: 'Extra ₹50 savings on DMart Ready bulk staples and cooking oils above ₹499.',
      active: true,
      expiresAt: in30Days,
    },
  ];
}

export function calculateCouponSavings(
  price: number,
  coupon: CouponOffer
): CouponApplication {
  const safePrice = Math.max(0, Math.round(price));
  if (!coupon.active || safePrice <= 0) {
    return {
      coupon,
      eligible: false,
      savings: 0,
      effectivePrice: safePrice,
      shortfall: Math.max(0, coupon.minOrderValue - safePrice),
    };
  }

  if (safePrice < coupon.minOrderValue) {
    return {
      coupon,
      eligible: false,
      savings: 0,
      effectivePrice: safePrice,
      shortfall: Math.max(0, Math.round(coupon.minOrderValue - safePrice)),
    };
  }

  const rawDiscount =
    coupon.discountType === 'percent'
      ? Math.round((safePrice * coupon.discountValue) / 100)
      : Math.round(coupon.discountValue);

  const capped = Math.min(
    rawDiscount,
    Math.max(0, Math.round(coupon.maxDiscount)),
    Math.max(0, safePrice - 1)
  );

  return {
    coupon,
    eligible: capped > 0,
    savings: capped,
    effectivePrice: Math.max(1, safePrice - capped),
    shortfall: 0,
  };
}

export function classifyDealTier(effectiveDiscountPercent: number): {
  tier: DealTier;
  label: string;
} {
  if (effectiveDiscountPercent >= 60) {
    return { tier: 'mega_drop', label: 'Mega Drop 60%+' };
  }
  if (effectiveDiscountPercent >= 40) {
    return { tier: 'heavy_discount', label: 'Heavy Discount 40%+' };
  }
  if (effectiveDiscountPercent >= 25) {
    return { tier: 'hot_deal', label: 'Hot Deal 25%+' };
  }
  return { tier: 'standard', label: 'Standard' };
}

export function evaluateProductDeal(
  product: Product,
  coupons: CouponOffer[]
): ProductDealEvaluation {
  const matchingCoupons = coupons.filter(
    (c) =>
      c.active &&
      (c.platformId === 'all' || c.platformId === product.platformId) &&
      (c.category === 'all' || c.category === product.category)
  );

  const evaluated = matchingCoupons
    .map((coupon) => calculateCouponSavings(product.currentPrice, coupon))
    .sort((a, b) => {
      if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
      return b.savings - a.savings || a.shortfall - b.shortfall;
    });

  const bestEligible = evaluated.find((e) => e.eligible) ?? null;
  const couponSavings = bestEligible ? bestEligible.savings : 0;
  const effectivePrice = bestEligible
    ? bestEligible.effectivePrice
    : product.currentPrice;
  const effectiveDiscountPercent = calculateDiscountPercent(
    product.mrp,
    effectivePrice
  );
  const totalSavingsFromMrp = Math.max(0, product.mrp - effectivePrice);
  const { tier, label } = classifyDealTier(effectiveDiscountPercent);

  const heavyScore = Math.min(
    100,
    Math.round(
      effectiveDiscountPercent * 1.05 +
        (couponSavings > 0 ? 12 : 0) +
        (totalSavingsFromMrp >= 500 ? 10 : totalSavingsFromMrp >= 100 ? 5 : 0)
    )
  );

  return {
    product,
    baseDiscountPercent: product.discountPercent,
    bestCoupon: bestEligible ? bestEligible.coupon : null,
    couponSavings,
    effectivePrice,
    effectiveDiscountPercent,
    totalSavingsFromMrp,
    dealTier: tier,
    dealTierLabel: label,
    heavyScore,
    applicableCoupons: evaluated,
  };
}

export function rankHeavyDiscountDeals(
  products: Product[],
  coupons: CouponOffer[],
  minEffectiveDiscount: number = 25
): ProductDealEvaluation[] {
  return products
    .map((p) => evaluateProductDeal(p, coupons))
    .filter((ev) => ev.effectiveDiscountPercent >= minEffectiveDiscount)
    .sort(
      (a, b) =>
        b.effectiveDiscountPercent - a.effectiveDiscountPercent ||
        b.totalSavingsFromMrp - a.totalSavingsFromMrp ||
        a.effectivePrice - b.effectivePrice
    );
}

function buildFallbackSearchUrl(platformId: PlatformId, query: string): string {
  const q = encodeURIComponent(query);
  switch (platformId) {
    case 'bigbasket':
      return `https://www.bigbasket.com/ps/?q=${q}`;
    case 'flipkart-minutes':
      return `https://www.flipkart.com/search?q=${q}`;
    case 'blinkit':
      return `https://blinkit.com/s/?q=${q}`;
    case 'zepto':
      return `https://www.zeptonow.com/search?query=${q}`;
    case 'swiggy-instamart':
      return `https://www.swiggy.com/instamart/search?custom_back=true&query=${q}`;
    case 'jiomart':
      return `https://www.jiomart.com/search/${q}`;
    case 'amazon-fresh':
      return `https://www.amazon.in/s?k=${q}&i=nowstore`;
    case 'dmart-ready':
      return `https://www.dmart.in/searchResult?searchTerm=${q}`;
  }
}

/**
 * Builds a complete platform-by-platform comparison for a selected product
 * across ALL serviceable delivery apps in the user's active location.
 */
export function buildLocationPlatformComparison(
  targetProduct: Product,
  allProducts: Product[],
  location: IndianLocation,
  coupons: CouponOffer[],
  monetization: MonetizationConfig
): {
  lowestVerifiedPrice: number | null;
  lowestEffectivePrice: number | null;
  entries: PlatformComparisonEntry[];
} {
  const sameSkuProducts = allProducts.filter(
    (p) => p.skuGroupId === targetProduct.skuGroupId
  );
  const byPlatform = new Map<PlatformId, Product>();
  for (const item of sameSkuProducts) {
    const existing = byPlatform.get(item.platformId);
    if (!existing || item.currentPrice < existing.currentPrice) {
      byPlatform.set(item.platformId, item);
    }
  }

  const exactQuery = buildExactProductQuery(targetProduct);

  const rawEntries: PlatformComparisonEntry[] = location.serviceablePlatforms.map(
    (platformId) => {
      const meta = PLATFORM_BY_ID[platformId];
      const match = byPlatform.get(platformId);
      const localEta = getPlatformEta(
        platformId,
        location,
        match?.deliveryEta ?? meta.nagpurEta
      );
      const localHubs = getPlatformHubLabel(platformId, location);

      if (!match) {
        return {
          platformId,
          platformName: meta.name,
          shortName: meta.shortName,
          deliveryEta: localEta,
          localHubs,
          status: 'check_live_store',
          verificationReason: `Not yet price-verified on ${meta.name} for ${location.city} (${location.pincode}). Check live price directly.`,
          buyUrl: buildFallbackSearchUrl(platformId, exactQuery),
        };
      }

      const buyUrl = buildDirectProductUrl(
        match,
        monetization.referrals[platformId],
        monetization.productCustomLinks[match.id]
      );
      const isVerified = isProductVisibleInMarket(match, true);
      const dealEval = evaluateProductDeal(match, coupons);

      const status: PlatformComparisonEntry['status'] = isVerified
        ? 'verified_available'
        : match.priceVerification?.status === 'mismatch_hidden'
          ? 'excluded_mismatch'
          : 'unverified_catalog';

      return {
        platformId,
        platformName: meta.name,
        shortName: meta.shortName,
        deliveryEta: localEta,
        localHubs,
        status,
        productId: match.id,
        productName: match.name,
        mrp: match.mrp,
        currentPrice: match.currentPrice,
        discountPercent: match.discountPercent,
        inStock: match.inStock,
        effectivePrice: isVerified ? dealEval.effectivePrice : undefined,
        effectiveDiscountPercent: isVerified
          ? dealEval.effectiveDiscountPercent
          : undefined,
        bestCouponCode: isVerified ? (dealEval.bestCoupon?.code ?? null) : null,
        bestCouponSavings: isVerified ? dealEval.couponSavings : 0,
        verificationReason: match.priceVerification?.reason,
        buyUrl,
      };
    }
  );

  const verifiedEntries = rawEntries.filter(
    (e) => e.status === 'verified_available' && typeof e.currentPrice === 'number'
  );
  const lowestVerifiedPrice =
    verifiedEntries.length > 0
      ? Math.min(...verifiedEntries.map((e) => e.currentPrice as number))
      : null;
  const lowestEffectivePrice =
    verifiedEntries.length > 0
      ? Math.min(
          ...verifiedEntries.map(
            (e) => (e.effectivePrice ?? e.currentPrice) as number
          )
        )
      : null;

  const statusRank: Record<PlatformComparisonEntry['status'], number> = {
    verified_available: 0,
    excluded_mismatch: 1,
    unverified_catalog: 2,
    check_live_store: 3,
  };

  const finalized = rawEntries
    .map((entry) => {
      if (
        entry.status === 'verified_available' &&
        typeof entry.currentPrice === 'number' &&
        lowestVerifiedPrice !== null
      ) {
        const eff = entry.effectivePrice ?? entry.currentPrice;
        return {
          ...entry,
          priceDiffFromLowest: Math.max(0, entry.currentPrice - lowestVerifiedPrice),
          isLowestVerified:
            lowestEffectivePrice !== null && eff === lowestEffectivePrice,
        };
      }
      return entry;
    })
    .sort((a, b) => {
      const rankDiff = statusRank[a.status] - statusRank[b.status];
      if (rankDiff !== 0) return rankDiff;
      if (a.status === 'verified_available' && b.status === 'verified_available') {
        const aPrice = a.effectivePrice ?? a.currentPrice ?? Number.MAX_SAFE_INTEGER;
        const bPrice = b.effectivePrice ?? b.currentPrice ?? Number.MAX_SAFE_INTEGER;
        return aPrice - bPrice;
      }
      return a.platformName.localeCompare(b.platformName);
    });

  return {
    lowestVerifiedPrice,
    lowestEffectivePrice,
    entries: finalized,
  };
}
