import type {
  AdSenseConfig,
  MonetizationConfig,
  PlatformId,
  PlatformReferralConfig,
  PriceHistoryEntry,
  PriceHistorySummary,
  Product,
  SevenDayChartPoint,
} from '../types/market';
import { calculateDiscountPercent, calculateDropFromPrevious } from './pricing';
import {
  buildDefaultAffiliateApis,
  DEFAULT_AMAZON_PARTNER_TAG,
  DEFAULT_FLIPKART_AFFILIATE_ID,
  toFlipkartAffiliateDeeplink,
} from './affiliateApis';

export const DEFAULT_ADSENSE_PUBLISHER_ID = 'ca-pub-6979541537429632';
export const DEFAULT_ADSENSE_CUSTOMER_ID = '717-424-3736';
export const DEFAULT_GOOGLE_ADS_CUSTOMER_ID = '545-928-2071';

const PUBLISHER_ID_REGEX = /^ca-pub-\d{10,20}$/;
const BARE_PUB_ID_REGEX = /^pub-\d{10,20}$/;
const AD_SLOT_ID_REGEX = /^\d{6,15}$/;
const PARAM_KEY_REGEX = /^[a-zA-Z0-9_-]{1,40}$/;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function normalizePublisherId(value: string): string {
  const trimmed = value.trim();
  if (BARE_PUB_ID_REGEX.test(trimmed)) {
    return `ca-${trimmed}`;
  }
  return trimmed;
}

export function isValidPublisherId(value: string): boolean {
  const normalized = normalizePublisherId(value);
  if (normalized === '') return true;
  return PUBLISHER_ID_REGEX.test(normalized);
}

export function isValidAdSlotId(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === '') return true;
  return AD_SLOT_ID_REGEX.test(trimmed);
}

export function isSafeExternalHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      host === '169.254.169.254'
    ) {
      return false;
    }
    return host.includes('.');
  } catch {
    return false;
  }
}

export function buildDefaultMonetizationConfig(platformIds: PlatformId[]): MonetizationConfig {
  const defaultParamByPlatform: Record<PlatformId, string> = {
    bigbasket: 'utm_source',
    'flipkart-minutes': 'affid',
    blinkit: 'utm_source',
    zepto: 'ref',
    'swiggy-instamart': 'utm_source',
    jiomart: 'utm_source',
    'amazon-fresh': 'tag',
    'dmart-ready': 'utm_source',
  };

  const referrals = {} as Record<PlatformId, PlatformReferralConfig>;
  for (const id of platformIds) {
    const isAmazon = id === 'amazon-fresh';
    const isFlipkart = id === 'flipkart-minutes';
    referrals[id] = {
      platformId: id,
      referralCode: '',
      referralNote: isAmazon
        ? `Secret Deals Amazon India Associate (${DEFAULT_AMAZON_PARTNER_TAG})`
        : isFlipkart
          ? `Secret Deals Flipkart Affiliate Deeplink (${DEFAULT_FLIPKART_AFFILIATE_ID})`
          : '',
      referralBaseUrl: '',
      affiliateParamKey: defaultParamByPlatform[id] ?? 'ref',
      affiliateParamValue: isAmazon
        ? DEFAULT_AMAZON_PARTNER_TAG
        : isFlipkart
          ? DEFAULT_FLIPKART_AFFILIATE_ID
          : '',
    };
  }

  const adsense: AdSenseConfig = {
    publisherId: DEFAULT_ADSENSE_PUBLISHER_ID,
    adsenseCustomerId: DEFAULT_ADSENSE_CUSTOMER_ID,
    googleAdsCustomerId: DEFAULT_GOOGLE_ADS_CUSTOMER_ID,
    adsEnabled: true,
    autoAdsEnabled: true,
    showPlaceholders: true,
    highCpcKeywords: [
      'Best Cashback Credit Cards India',
      'Instant Grocery EMI & UPI Cashback Offers',
      'Online Shopping Insurance & Protection Plans',
      'Smart Home & Personal Finance Deals Nagpur',
    ],
    slots: [
      {
        id: 'slot-top-banner',
        name: 'Top High-CPC Leaderboard',
        placement: 'top_banner',
        slotId: '',
        format: 'horizontal',
        enabled: true,
        cpcTopic: 'Credit Cards, Cashback & Financial Offers',
      },
      {
        id: 'slot-mid-feed-1',
        name: 'In-Feed Shopping Deal Banner',
        placement: 'mid_feed',
        slotId: '',
        format: 'fluid',
        enabled: true,
        cpcTopic: 'Electronics, Appliances & Bank Discount Offers',
      },
      {
        id: 'slot-sidebar-sticky',
        name: 'Sidebar High-Intent Square Ad',
        placement: 'sidebar_unit',
        slotId: '',
        format: 'rectangle',
        enabled: true,
        cpcTopic: 'Instant Loans, UPI Rewards & Savings Accounts',
      },
      {
        id: 'slot-product-drawer',
        name: 'Product Detail High-Intent Ad',
        placement: 'drawer_unit',
        slotId: '',
        format: 'rectangle',
        enabled: true,
        cpcTopic: 'Price Comparison, Credit Card Cashback & EMI',
      },
      {
        id: 'slot-bottom-banner',
        name: 'Footer Wide Revenue Banner',
        placement: 'bottom_banner',
        slotId: '',
        format: 'horizontal',
        enabled: true,
        cpcTopic: 'Insurance, Investment & Online Shopping Cashback',
      },
    ],
  };

  return {
    referrals,
    adsense,
    productCustomLinks: {},
    affiliateApis: buildDefaultAffiliateApis(),
  };
}

export function buildExactProductQuery(product: Product): string {
  const cleanName = product.name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanBrand = product.brand.trim();
  const cleanPack = product.packSize
    .replace(/\b(pouch|refill|jar|tin|tub|pump|pack of \d+|playtime)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const nameHasBrand =
    cleanBrand.length > 0 &&
    cleanName.toLowerCase().includes(cleanBrand.toLowerCase());

  const parts = [
    nameHasBrand ? '' : cleanBrand,
    cleanName,
    cleanPack && !cleanName.toLowerCase().includes(cleanPack.toLowerCase())
      ? cleanPack
      : '',
  ].filter(Boolean);

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function isDirectProductPageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const p = parsed.pathname.toLowerCase();
    return (
      p.includes('/pd/') ||
      p.includes('/dp/') ||
      p.includes('/p/') ||
      p.includes('/prn/') ||
      p.includes('/pn/') ||
      p.includes('/item/') ||
      p.includes('/product/')
    );
  } catch {
    return false;
  }
}

/**
 * Builds a direct product deep-link for the exact item on its Nagpur shopping platform,
 * preferring Admin custom URLs, verified canonical product pages, or deduplicated exact-match store search links.
 */
export function buildDirectProductUrl(
  product: Product,
  referral?: PlatformReferralConfig,
  customProductUrl?: string
): string {
  const queryText = buildExactProductQuery(product);
  const encodedQuery = encodeURIComponent(queryText);

  let baseUrl: string;
  if (customProductUrl && isSafeExternalHttpsUrl(customProductUrl)) {
    baseUrl = customProductUrl.trim();
  } else if (product.customBuyUrl && isSafeExternalHttpsUrl(product.customBuyUrl)) {
    baseUrl = product.customBuyUrl.trim();
  } else if (referral?.referralBaseUrl && isSafeExternalHttpsUrl(referral.referralBaseUrl)) {
    if (referral.referralBaseUrl.includes('{query}')) {
      baseUrl = referral.referralBaseUrl.replaceAll('{query}', encodedQuery);
    } else {
      baseUrl = referral.referralBaseUrl.trim();
    }
  } else if (isDirectProductPageUrl(product.productUrl)) {
    baseUrl = product.productUrl;
  } else {
    switch (product.platformId) {
      case 'bigbasket':
        baseUrl = `https://www.bigbasket.com/ps/?q=${encodedQuery}`;
        break;
      case 'flipkart-minutes':
        baseUrl = `https://www.flipkart.com/search?q=${encodedQuery}`;
        break;
      case 'blinkit':
        baseUrl = `https://blinkit.com/s/?q=${encodedQuery}`;
        break;
      case 'zepto':
        baseUrl = `https://www.zepto.com/search?query=${encodedQuery}`;
        break;
      case 'swiggy-instamart':
        baseUrl = `https://www.swiggy.com/instamart/search?custom_back=true&query=${encodedQuery}`;
        break;
      case 'jiomart':
        baseUrl = `https://www.jiomart.com/search/${encodedQuery}`;
        break;
      case 'amazon-fresh':
        baseUrl = `https://www.amazon.in/s?k=${encodedQuery}&i=nowstore`;
        break;
      case 'dmart-ready':
        baseUrl = `https://www.dmart.in/search?searchTerm=${encodedQuery}`;
        break;
      default:
        baseUrl = product.productUrl;
        break;
    }
  }

  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== 'https:') {
      return product.productUrl;
    }

    const paramKey = referral?.affiliateParamKey?.trim() ?? '';
    const paramValue = referral?.affiliateParamValue?.trim() ?? '';
    if (paramKey && paramValue && PARAM_KEY_REGEX.test(paramKey)) {
      parsed.searchParams.set(paramKey, paramValue);
    }

    const referralCode = referral?.referralCode?.trim() ?? '';
    if (referralCode && !parsed.searchParams.has('ref_code')) {
      parsed.searchParams.set('ref_code', referralCode);
    }

    const finalUrl = parsed.toString();
    if (
      product.platformId === 'flipkart-minutes' &&
      paramKey === 'affid' &&
      paramValue
    ) {
      return toFlipkartAffiliateDeeplink(finalUrl, paramValue);
    }

    return finalUrl;
  } catch {
    return product.productUrl;
  }
}

/**
 * Computes detailed scan-by-scan price change statistics and chronological log
 * (returned newest-first for the Product Details drawer).
 */
export function buildPriceHistorySummary(product: Product): PriceHistorySummary {
  const rawPoints =
    product.history.length > 0
      ? product.history
      : [{ scannedAt: product.lastUpdatedAt, price: product.currentPrice }];

  let lowestPrice = rawPoints[0].price;
  let lowestAt = rawPoints[0].scannedAt;
  let highestPrice = rawPoints[0].price;
  let highestAt = rawPoints[0].scannedAt;
  let sum = 0;

  const chronoEntries: PriceHistoryEntry[] = rawPoints.map((pt, idx) => {
    sum += pt.price;
    if (pt.price < lowestPrice) {
      lowestPrice = pt.price;
      lowestAt = pt.scannedAt;
    }
    if (pt.price > highestPrice) {
      highestPrice = pt.price;
      highestAt = pt.scannedAt;
    }
    const prevPrice = idx > 0 ? rawPoints[idx - 1].price : pt.price;
    const deltaAmount = Math.round((pt.price - prevPrice) * 100) / 100;
    const deltaPercent = idx > 0 ? -calculateDropFromPrevious(prevPrice, pt.price) : 0;
    const discountVsMrp = calculateDiscountPercent(product.mrp, pt.price);

    return {
      scannedAt: pt.scannedAt,
      price: pt.price,
      deltaAmount,
      deltaPercent,
      discountVsMrp,
    };
  });

  const earliestPrice = rawPoints[0].price;
  const latestPrice = rawPoints[rawPoints.length - 1].price;
  const netChangeAmount = Math.round((latestPrice - earliestPrice) * 100) / 100;
  const netChangePercent =
    earliestPrice > 0
      ? Math.round(((latestPrice - earliestPrice) / earliestPrice) * 1000) / 10
      : 0;

  return {
    lowestPrice,
    lowestAt,
    highestPrice,
    highestAt,
    averagePrice: Math.round(sum / rawPoints.length),
    netChangeAmount,
    netChangePercent,
    entries: chronoEntries.reverse(),
  };
}

/**
 * Builds the last-7-days chronological price series for the Recharts LineChart
 * inside ProductDrawer.
 */
export function buildSevenDayChartSeries(
  product: Product,
  nowMs: number = Date.now()
): SevenDayChartPoint[] {
  const cutoffMs = nowMs - SEVEN_DAYS_MS;
  const source =
    product.history.length > 0
      ? product.history
      : [{ scannedAt: product.lastUpdatedAt, price: product.currentPrice }];

  const withinSevenDays = source
    .filter((pt) => {
      const ts = Date.parse(pt.scannedAt);
      return Number.isNaN(ts) || ts >= cutoffMs;
    })
    .sort((a, b) => Date.parse(a.scannedAt) - Date.parse(b.scannedAt));

  const pointsToUse = withinSevenDays.length > 0 ? withinSevenDays : source.slice(-7);

  const dayFormatter = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
  });
  const timeFormatter = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const fullFormatter = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  const todayKey = dayFormatter.format(new Date(nowMs));

  return pointsToUse.map((pt) => {
    const parsed = new Date(pt.scannedAt);
    const isValidDate = !Number.isNaN(parsed.getTime());
    const dayStr = isValidDate ? dayFormatter.format(parsed) : pt.scannedAt;
    const label = isValidDate
      ? dayStr === todayKey
        ? timeFormatter.format(parsed)
        : dayStr
      : pt.scannedAt;
    const fullTime = isValidDate ? fullFormatter.format(parsed) : pt.scannedAt;

    return {
      scannedAt: pt.scannedAt,
      label,
      fullTime,
      price: pt.price,
      mrp: product.mrp,
      discountPercent: calculateDiscountPercent(product.mrp, pt.price),
    };
  });
}
