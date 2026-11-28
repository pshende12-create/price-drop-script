import type {
  FilterState,
  PlatformId,
  PlatformSummary,
  PriceAlert,
  Product,
  SortOption,
  WatchRule,
} from '../types/market';

export const SCAN_INTERVAL_MINUTES = 15;
export const SCAN_INTERVAL_MS = SCAN_INTERVAL_MINUTES * 60 * 1000;
export const DEFAULT_ALERT_THRESHOLD = 25;

export const ALLOWED_STORE_HOSTS: ReadonlySet<string> = new Set([
  'www.bigbasket.com',
  'bigbasket.com',
  'www.flipkart.com',
  'flipkart.com',
  'blinkit.com',
  'www.blinkit.com',
  'www.zeptonow.com',
  'zeptonow.com',
  'www.zepto.com',
  'zepto.com',
  'www.swiggy.com',
  'swiggy.com',
  'www.instamart.in',
  'instamart.in',
  'www.jiomart.com',
  'jiomart.com',
  'www.amazon.in',
  'amazon.in',
  'www.dmart.in',
  'dmart.in',
]);

export function calculateDiscountPercent(mrp: number, currentPrice: number): number {
  if (!Number.isFinite(mrp) || !Number.isFinite(currentPrice) || mrp <= 0) {
    return 0;
  }
  const clampedPrice = Math.max(0, currentPrice);
  const raw = ((mrp - clampedPrice) / mrp) * 100;
  return Math.max(0, Math.round(raw * 10) / 10);
}

export function calculateDropFromPrevious(previousPrice: number, currentPrice: number): number {
  if (!Number.isFinite(previousPrice) || !Number.isFinite(currentPrice) || previousPrice <= 0) {
    return 0;
  }
  const raw = ((previousPrice - currentPrice) / previousPrice) * 100;
  return Math.round(raw * 10) / 10;
}

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '₹0';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatCountdown(msRemaining: number): string {
  const safeMs = Math.max(0, msRemaining);
  const totalSeconds = Math.ceil(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatRelativeTime(isoTimestamp: string, nowMs: number = Date.now()): string {
  const parsed = Date.parse(isoTimestamp);
  if (Number.isNaN(parsed)) {
    return 'Just now';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function isValidStoreUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    return ALLOWED_STORE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export interface AlertEvaluation {
  triggered: boolean;
  reason: string;
}

export function evaluateAlertTrigger(
  product: Product,
  globalThreshold: number,
  watchRule?: WatchRule
): AlertEvaluation {
  if (!product.inStock) {
    return { triggered: false, reason: '' };
  }

  const effectiveThreshold = watchRule
    ? Math.min(globalThreshold, watchRule.targetDropPercent)
    : globalThreshold;

  if (watchRule?.targetPrice !== null && watchRule?.targetPrice !== undefined) {
    if (product.currentPrice <= watchRule.targetPrice) {
      return {
        triggered: true,
        reason: `Hit target price ${formatINR(watchRule.targetPrice)} (${product.discountPercent}% off MRP)`,
      };
    }
  }

  if (product.discountPercent >= effectiveThreshold) {
    const label =
      watchRule && watchRule.targetDropPercent < globalThreshold
        ? `Watch rule met: ${product.discountPercent}% off (>= ${watchRule.targetDropPercent}%)`
        : `Price dropped ${product.discountPercent}% off MRP (>= ${globalThreshold}% alert)`;
    return { triggered: true, reason: label };
  }

  if (product.scanDropPercent >= globalThreshold) {
    return {
      triggered: true,
      reason: `Sudden ${product.scanDropPercent}% flash drop in latest scan`,
    };
  }

  return { triggered: false, reason: '' };
}

export function filterProducts(
  products: Product[],
  filters: FilterState,
  globalThreshold: number
): Product[] {
  const query = filters.search.trim().toLowerCase();

  return products.filter((product) => {
    if (filters.platformId !== 'all' && product.platformId !== filters.platformId) {
      return false;
    }
    if (filters.category !== 'all' && product.category !== filters.category) {
      return false;
    }
    if (filters.onlyDropsAboveThreshold && product.discountPercent < globalThreshold) {
      return false;
    }
    if (filters.onlyInStock && !product.inStock) {
      return false;
    }
    if (query.length > 0) {
      const haystack = `${product.name} ${product.brand} ${product.category} ${product.packSize} ${product.platformId}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });
}

export function sortProducts(products: Product[], sortBy: SortOption): Product[] {
  const copy = [...products];
  copy.sort((a, b) => {
    switch (sortBy) {
      case 'price_asc':
        return a.currentPrice - b.currentPrice || b.discountPercent - a.discountPercent;
      case 'price_desc':
        return b.currentPrice - a.currentPrice || b.discountPercent - a.discountPercent;
      case 'discount_desc':
        return b.discountPercent - a.discountPercent || a.currentPrice - b.currentPrice;
      case 'discount_asc':
        return a.discountPercent - b.discountPercent || a.currentPrice - b.currentPrice;
      case 'drop_desc':
        return b.scanDropPercent - a.scanDropPercent || b.discountPercent - a.discountPercent;
      default:
        return 0;
    }
  });
  return copy;
}

export function groupComparisonBySku(products: Product[], skuGroupId: string): Product[] {
  return products
    .filter((item) => item.skuGroupId === skuGroupId)
    .sort((a, b) => a.currentPrice - b.currentPrice || b.discountPercent - a.discountPercent);
}

export interface CrossStoreComparisonGroup {
  skuGroupId: string;
  name: string;
  brand: string;
  packSize: string;
  category: Product['category'];
  mrp: number;
  offers: Product[];
  bestOffer: Product;
  lowestPrice: number;
  highestPrice: number;
  priceSpread: number;
  maxDiscountPercent: number;
}

export function buildCrossStoreComparisons(
  products: Product[],
  minStores: number = 2
): CrossStoreComparisonGroup[] {
  const byGroup = new Map<string, Product[]>();
  for (const product of products) {
    const list = byGroup.get(product.skuGroupId);
    if (list) {
      list.push(product);
    } else {
      byGroup.set(product.skuGroupId, [product]);
    }
  }

  const groups: CrossStoreComparisonGroup[] = [];
  for (const [skuGroupId, items] of byGroup.entries()) {
    if (items.length < minStores) continue;
    const sorted = [...items].sort(
      (a, b) => a.currentPrice - b.currentPrice || b.discountPercent - a.discountPercent
    );
    const bestOffer = sorted[0];
    const lowestPrice = bestOffer.currentPrice;
    const highestPrice = sorted[sorted.length - 1].currentPrice;
    const maxDiscountPercent = sorted.reduce(
      (max, item) => Math.max(max, item.discountPercent),
      0
    );

    groups.push({
      skuGroupId,
      name: bestOffer.name,
      brand: bestOffer.brand,
      packSize: bestOffer.packSize,
      category: bestOffer.category,
      mrp: Math.max(...sorted.map((i) => i.mrp)),
      offers: sorted,
      bestOffer,
      lowestPrice,
      highestPrice,
      priceSpread: Math.max(0, highestPrice - lowestPrice),
      maxDiscountPercent,
    });
  }

  return groups.sort(
    (a, b) =>
      b.priceSpread - a.priceSpread ||
      b.offers.length - a.offers.length ||
      b.maxDiscountPercent - a.maxDiscountPercent
  );
}

export interface ProductComparisonHint {
  storeCount: number;
  isLowestInNagpur: boolean;
  cheaperByAmount: number;
  cheapestPlatformId: PlatformId;
  cheapestPrice: number;
}

export function getProductComparisonHint(
  allProducts: Product[],
  product: Product
): ProductComparisonHint {
  const offers = groupComparisonBySku(allProducts, product.skuGroupId);
  const best = offers[0] ?? product;
  const diff = Math.max(0, product.currentPrice - best.currentPrice);
  return {
    storeCount: offers.length,
    isLowestInNagpur: diff === 0,
    cheaperByAmount: diff,
    cheapestPlatformId: best.platformId,
    cheapestPrice: best.currentPrice,
  };
}

export function getSevenDayLowPrice(product: Product): number {
  if (!product.history || product.history.length === 0) {
    return product.currentPrice;
  }
  return product.history.reduce(
    (min, pt) => Math.min(min, pt.price),
    product.currentPrice
  );
}

export function computePlatformSummaries(
  products: Product[],
  platformIds: PlatformId[],
  globalThreshold: number
): PlatformSummary[] {
  return platformIds
    .map((platformId) => {
      const items = products.filter((p) => p.platformId === platformId);
      const count = items.length;
      if (count === 0) {
        return {
          platformId,
          productCount: 0,
          activeDropsCount: 0,
          averageDiscountPercent: 0,
          maxDiscountPercent: 0,
          cheapestItemPrice: 0,
          topDealProduct: null,
        };
      }
      const activeDropsCount = items.filter((p) => p.discountPercent >= globalThreshold).length;
      const sumDiscount = items.reduce((acc, p) => acc + p.discountPercent, 0);
      const sortedByDiscount = [...items].sort((a, b) => b.discountPercent - a.discountPercent);
      const cheapest = Math.min(...items.map((p) => p.currentPrice));
      return {
        platformId,
        productCount: count,
        activeDropsCount,
        averageDiscountPercent: Math.round((sumDiscount / count) * 10) / 10,
        maxDiscountPercent: sortedByDiscount[0].discountPercent,
        cheapestItemPrice: cheapest,
        topDealProduct: sortedByDiscount[0],
      };
    })
    .sort((a, b) => b.activeDropsCount - a.activeDropsCount || b.averageDiscountPercent - a.averageDiscountPercent);
}

export interface ScanStepResult {
  products: Product[];
  newAlerts: PriceAlert[];
}

export interface VerifiedPriceObservation {
  livePrice: number;
  liveMrp?: number | null;
  inStock?: boolean;
}

/**
 * Pure market scan step executed every 15 minutes (or on manual scan).
 * NEVER synthetically drifts or invents prices: only updates prices and emits
 * alerts when real verified store observations are supplied.
 */
export function runMarketScanStep(
  products: Product[],
  watchRules: WatchRule[],
  globalThreshold: number,
  nowMs: number,
  verifiedObservations?: ReadonlyMap<string, VerifiedPriceObservation>
): ScanStepResult {
  const scannedAt = new Date(nowMs).toISOString();
  const ruleByProductId = new Map(watchRules.map((rule) => [rule.productId, rule]));
  const newAlerts: PriceAlert[] = [];

  const updatedProducts = products.map((product) => {
    const obs = verifiedObservations?.get(product.id);
    if (!obs || !Number.isFinite(obs.livePrice) || obs.livePrice <= 0) {
      return {
        ...product,
        lastUpdatedAt: scannedAt,
      };
    }

    const nextPrice = Math.round(obs.livePrice);
    const nextMrp =
      obs.liveMrp && Number.isFinite(obs.liveMrp) && obs.liveMrp >= nextPrice
        ? Math.round(obs.liveMrp)
        : Math.max(product.mrp, nextPrice);
    const nextInStock = obs.inStock ?? product.inStock;
    const previousPrice = product.currentPrice;
    const discountPercent = calculateDiscountPercent(nextMrp, nextPrice);
    const scanDropPercent = calculateDropFromPrevious(previousPrice, nextPrice);

    const nextHistory =
      nextPrice !== previousPrice
        ? [...product.history.slice(-47), { scannedAt, price: nextPrice }]
        : product.history;

    const updatedProduct: Product = {
      ...product,
      mrp: nextMrp,
      previousPrice,
      currentPrice: nextPrice,
      discountPercent,
      scanDropPercent,
      inStock: nextInStock,
      lastUpdatedAt: scannedAt,
      history: nextHistory,
    };

    const watchRule = ruleByProductId.get(product.id);
    const evaluation = evaluateAlertTrigger(updatedProduct, globalThreshold, watchRule);

    // Emit an alert only if a verified live price actually dropped and meets threshold/watch rule
    if (evaluation.triggered && nextPrice < previousPrice) {
      newAlerts.push({
        id: `alert-${product.id}-${nowMs}`,
        productId: product.id,
        productName: product.name,
        brand: product.brand,
        packSize: product.packSize,
        platformId: product.platformId,
        mrp: nextMrp,
        previousPrice,
        newPrice: nextPrice,
        discountPercent,
        scanDropPercent,
        reason: evaluation.reason,
        triggeredAt: scannedAt,
        read: false,
      });
    }

    return updatedProduct;
  });

  return {
    products: updatedProducts,
    newAlerts,
  };
}
