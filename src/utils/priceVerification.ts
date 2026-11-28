import type {
  PriceAlert,
  PriceVerification,
  Product,
  WatchRule,
} from '../types/market';
import {
  calculateDiscountPercent,
  calculateDropFromPrevious,
  evaluateAlertTrigger,
} from './pricing';

export interface LiveOfferProbe {
  httpStatus: number | null;
  livePrice: number | null;
  liveMrp: number | null;
  liveInStock: boolean | null;
  liveImageUrl?: string | null;
  blocked: boolean;
  method: 'jsonld' | 'meta' | 'embedded_json' | 'none';
  errorMessage?: string;
}

function sanitizeHttpsImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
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
      return null;
    }
    const lowerPath = parsed.pathname.toLowerCase();
    if (
      lowerPath.includes('sprite') ||
      lowerPath.includes('pixel') ||
      lowerPath.includes('favicon') ||
      lowerPath.endsWith('.svg')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractImageFromJsonLdNode(node: unknown): string | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = extractImageFromJsonLdNode(child);
      if (hit) return hit;
    }
    return null;
  }
  const record = node as Record<string, unknown>;
  if (record['@graph']) {
    const graphHit = extractImageFromJsonLdNode(record['@graph']);
    if (graphHit) return graphHit;
  }
  const imgField = record.image;
  if (typeof imgField === 'string') {
    return sanitizeHttpsImageUrl(imgField);
  }
  if (Array.isArray(imgField)) {
    for (const item of imgField) {
      if (typeof item === 'string') {
        const clean = sanitizeHttpsImageUrl(item);
        if (clean) return clean;
      } else if (item && typeof item === 'object') {
        const clean = sanitizeHttpsImageUrl((item as Record<string, unknown>).url);
        if (clean) return clean;
      }
    }
  } else if (imgField && typeof imgField === 'object') {
    const clean = sanitizeHttpsImageUrl((imgField as Record<string, unknown>).url);
    if (clean) return clean;
  }
  return null;
}

export function extractOriginalProductImageFromHtml(html: string): string | null {
  if (!html || typeof html !== 'string') return null;

  // 1. Schema.org JSON-LD Product image
  const ldRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = ldRegex.exec(html)) !== null) {
    const rawJson = ldMatch[1]?.trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson);
      const img = extractImageFromJsonLdNode(parsed);
      if (img) return img;
    } catch {
      // Ignore malformed JSON-LD
    }
  }

  // 2. OpenGraph / Twitter image meta tag
  const ogMatch =
    html.match(
      /<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i
    ) ||
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i
    );
  if (ogMatch?.[1]) {
    const clean = sanitizeHttpsImageUrl(ogMatch[1]);
    if (clean) return clean;
  }

  // 3. Embedded SSR product image JSON fields (Amazon/Flipkart/Quick-Commerce)
  const embeddedImgMatch = html.match(
    /"(?:hiRes|landingImage|imageUrl|productImageUrl|large)"\s*:\s*"(https:\/\/[^"\\]+(?:\.jpg|\.jpeg|\.png|\.webp)[^"\\]*)"/i
  );
  if (embeddedImgMatch?.[1]) {
    return sanitizeHttpsImageUrl(embeddedImgMatch[1]);
  }

  return null;
}

function parsePositivePrice(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 && raw <= 500000 ? Math.round(raw) : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[₹,\s]/g, '').trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 && num <= 500000 ? Math.round(num) : null;
  }
  return null;
}

function parseAvailability(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return null;
  const lower = raw.toLowerCase();
  if (
    lower.includes('outofstock') ||
    lower.includes('soldout') ||
    lower.includes('discontinued') ||
    lower.includes('notify me')
  ) {
    return false;
  }
  if (lower.includes('instock') || lower.includes('limitedavailability')) {
    return true;
  }
  return null;
}

function extractOfferFromJsonLdNode(
  node: unknown
): { price: number | null; mrp: number | null; inStock: boolean | null } | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = extractOfferFromJsonLdNode(child);
      if (found && (found.price !== null || found.inStock !== null)) return found;
    }
    return null;
  }

  const record = node as Record<string, unknown>;
  if (record['@graph']) {
    const graphHit = extractOfferFromJsonLdNode(record['@graph']);
    if (graphHit) return graphHit;
  }

  const offersRaw = record.offers;
  if (offersRaw) {
    const offerList = Array.isArray(offersRaw) ? offersRaw : [offersRaw];
    for (const offer of offerList) {
      if (!offer || typeof offer !== 'object') continue;
      const o = offer as Record<string, unknown>;
      const price =
        parsePositivePrice(o.price) ??
        parsePositivePrice(o.lowPrice) ??
        parsePositivePrice(
          (o.priceSpecification as Record<string, unknown> | undefined)?.price
        );
      const mrp =
        parsePositivePrice(o.highPrice) ??
        parsePositivePrice(
          (o.priceSpecification as Record<string, unknown> | undefined)?.maxPrice
        );
      const inStock = parseAvailability(o.availability);
      if (price !== null || inStock !== null) {
        return { price, mrp, inStock };
      }
    }
  }

  return null;
}

/**
 * Extracts live selling price, MRP, and stock status from real store HTML.
 * Never invents or estimates numbers when the store page omits or blocks pricing.
 */
export function extractLiveOfferFromHtml(html: string): Omit<LiveOfferProbe, 'httpStatus' | 'blocked'> {
  if (!html || typeof html !== 'string') {
    return { livePrice: null, liveMrp: null, liveInStock: null, liveImageUrl: null, method: 'none' };
  }

  const liveImageUrl = extractOriginalProductImageFromHtml(html);

  // 1. Schema.org application/ld+json Product/Offer blocks
  const ldRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  let fallbackStockFromLd: boolean | null = null;
  while ((ldMatch = ldRegex.exec(html)) !== null) {
    const rawJson = ldMatch[1]?.trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson);
      const offer = extractOfferFromJsonLdNode(parsed);
      if (offer) {
        if (offer.price !== null) {
          return {
            livePrice: offer.price,
            liveMrp: offer.mrp,
            liveInStock: offer.inStock,
            liveImageUrl,
            method: 'jsonld',
          };
        }
        if (offer.inStock !== null && fallbackStockFromLd === null) {
          fallbackStockFromLd = offer.inStock;
        }
      }
    } catch {
      // Ignore invalid JSON-LD blocks
    }
  }

  // 2. OpenGraph / product:price:amount meta tags
  const metaPriceMatch = html.match(
    /<meta[^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount|twitter:data1)["'][^>]+content=["']([^"']+)["']/i
  );
  const metaPrice = metaPriceMatch ? parsePositivePrice(metaPriceMatch[1]) : null;
  if (metaPrice !== null) {
    const metaAvailMatch = html.match(
      /<meta[^>]+(?:property|name)=["'](?:product:availability|og:availability)["'][^>]+content=["']([^"']+)["']/i
    );
    const metaInStock = metaAvailMatch ? parseAvailability(metaAvailMatch[1]) : fallbackStockFromLd;
    return {
      livePrice: metaPrice,
      liveMrp: null,
      liveInStock: metaInStock,
      liveImageUrl,
      method: 'meta',
    };
  }

  // 3. Embedded structured JSON fields inside SSR page state (Amazon/Flipkart/Blinkit/Zepto)
  const embeddedSaleMatch = html.match(
    /"(?:selling_price|sellingPrice|final_price|finalPrice|salePrice|priceSALE|offer_price|offerPrice|discountedPrice|priceAmount|priceToPay)"\s*:\s*["']?(\d+(?:\.\d+)?)["']?/i
  );
  const embeddedPrice = embeddedSaleMatch ? parsePositivePrice(embeddedSaleMatch[1]) : null;
  if (embeddedPrice !== null) {
    const embeddedMrpMatch = html.match(
      /"(?:mrp|mrp_price|priceMRP|maxRetailPrice|listPrice|strikeThroughPrice)"\s*:\s*["']?(\d+(?:\.\d+)?)["']?/i
    );
    const embeddedMrp = embeddedMrpMatch ? parsePositivePrice(embeddedMrpMatch[1]) : null;
    const embeddedStockMatch = html.match(/"(?:inStock|in_stock|isAvailable|is_available)"\s*:\s*(true|false)/i);
    const embeddedStock = embeddedStockMatch
      ? embeddedStockMatch[1].toLowerCase() === 'true'
      : fallbackStockFromLd;

    return {
      livePrice: embeddedPrice,
      liveMrp: embeddedMrp && embeddedMrp >= embeddedPrice ? embeddedMrp : null,
      liveInStock: embeddedStock,
      liveImageUrl,
      method: 'embedded_json',
    };
  }

  // Detect explicit out-of-stock / Notify Me markers even when price is hidden
  const hasNotifyMe = /"availability"\s*:\s*"https?:\/\/schema\.org\/OutOfStock"/i.test(html);
  return {
    livePrice: null,
    liveMrp: null,
    liveInStock: hasNotifyMe ? false : fallbackStockFromLd,
    liveImageUrl,
    method: 'none',
  };
}

/**
 * Evaluates a store URL live probe against the product's listed price.
 * Strict cross-check rule:
 * - If store shows out of stock -> mismatch_hidden
 * - If store returns a live price that differs from listed price -> mismatch_hidden
 * - If store returns exact matching live price & in stock -> verified
 * - If store blocks automated checks (403/429/202 WAF or empty SSR price) ->
 *   preserve 'verified' ONLY for already live-verified items; otherwise hide as 'unverifiable_hidden'.
 */
export function evaluateCrossCheckResult(
  product: Product,
  probe: LiveOfferProbe,
  checkedAt: string
): PriceVerification {
  if (probe.liveInStock === false) {
    return {
      status: 'mismatch_hidden',
      liveStorePrice: probe.livePrice,
      liveStoreMrp: probe.liveMrp,
      liveInStock: false,
      checkedAt,
      httpStatus: probe.httpStatus,
      source: 'out_of_stock',
      reason: probe.livePrice
        ? `Store page shows ₹${probe.livePrice} & Out of Stock / Notify Me — hidden from active deals.`
        : 'Store page shows Out of Stock / Notify Me — hidden from active deals.',
    };
  }

  if (probe.livePrice !== null) {
    const listedRounded = Math.round(product.currentPrice);
    const liveRounded = Math.round(probe.livePrice);

    if (liveRounded !== listedRounded) {
      return {
        status: 'mismatch_hidden',
        liveStorePrice: liveRounded,
        liveStoreMrp: probe.liveMrp,
        liveInStock: probe.liveInStock ?? true,
        checkedAt,
        httpStatus: probe.httpStatus,
        source: 'price_mismatch',
        reason: `Listed ₹${listedRounded} did not match live store price ₹${liveRounded} — excluded by strict cross-check.`,
      };
    }

    return {
      status: 'verified',
      liveStorePrice: liveRounded,
      liveStoreMrp: probe.liveMrp ?? product.mrp,
      liveInStock: true,
      checkedAt,
      httpStatus: probe.httpStatus,
      source: 'live_store_page',
      reason: `Exact live price ₹${liveRounded} verified directly on store page.`,
    };
  }

  // Store blocked automated fetch (HTTP 403/429/202 WAF) or omits SSR price for PIN-gated apps
  if (
    product.priceVerification?.status === 'verified' &&
    product.priceVerification.source === 'verified_live_check' &&
    product.inStock
  ) {
    return {
      ...product.priceVerification,
      checkedAt,
      httpStatus: probe.httpStatus,
    };
  }

  if (product.priceVerification?.status === 'mismatch_hidden') {
    return {
      ...product.priceVerification,
      checkedAt,
      httpStatus: probe.httpStatus ?? product.priceVerification.httpStatus,
    };
  }

  const statusNote = probe.httpStatus
    ? `HTTP ${probe.httpStatus} (anti-bot / PIN-gated app pricing)`
    : probe.errorMessage || 'Store blocked automated price check';

  return {
    status: 'unverifiable_hidden',
    liveStorePrice: null,
    liveStoreMrp: null,
    liveInStock: probe.liveInStock,
    checkedAt,
    httpStatus: probe.httpStatus,
    source: 'store_blocked',
    reason: `Could not confirm exact store price (${statusNote}) — hidden until verified on store page.`,
  };
}

/**
 * Determines whether a product is allowed to appear in the active Live Market list.
 * When strictVerifiedOnly is true (default), ONLY verified in-stock exact-price matches are shown.
 */
export function isProductVisibleInMarket(
  product: Product,
  strictVerifiedOnly: boolean = true
): boolean {
  if (!strictVerifiedOnly) {
    return true;
  }
  return (
    product.inStock === true &&
    product.priceVerification?.status === 'verified'
  );
}

/**
 * Reconciles catalog products with real live store probes without ANY synthetic/random price drift.
 * Only updates prices or emits alerts when a live verified store price actually changes.
 */
export function reconcileProductsWithLiveChecks(
  products: Product[],
  probesByProductId: ReadonlyMap<string, LiveOfferProbe>,
  watchRules: WatchRule[],
  globalThreshold: number,
  nowMs: number,
  autoSyncVerifiedLiveDrops: boolean = false
): {
  products: Product[];
  newAlerts: PriceAlert[];
  verifiedCount: number;
  hiddenCount: number;
} {
  const checkedAt = new Date(nowMs).toISOString();
  const ruleByProductId = new Map(watchRules.map((rule) => [rule.productId, rule]));
  const newAlerts: PriceAlert[] = [];
  let verifiedCount = 0;
  let hiddenCount = 0;

  const updatedProducts = products.map((product) => {
    const probe = probesByProductId.get(product.id);
    if (!probe) {
      if (isProductVisibleInMarket(product, true)) {
        verifiedCount += 1;
      } else {
        hiddenCount += 1;
      }
      return product;
    }

    const verification = evaluateCrossCheckResult(product, probe, checkedAt);

    // Optional auto-sync ONLY when explicitly requested and store returned an in-stock live price
    if (
      autoSyncVerifiedLiveDrops &&
      probe.livePrice !== null &&
      probe.liveInStock !== false
    ) {
      const nextPrice = Math.round(probe.livePrice);
      const nextMrp =
        probe.liveMrp && probe.liveMrp >= nextPrice
          ? Math.round(probe.liveMrp)
          : Math.max(product.mrp, nextPrice);
      const previousPrice = product.currentPrice;
      const discountPercent = calculateDiscountPercent(nextMrp, nextPrice);
      const scanDropPercent = calculateDropFromPrevious(previousPrice, nextPrice);
      const nextHistory =
        nextPrice !== previousPrice
          ? [...product.history.slice(-47), { scannedAt: checkedAt, price: nextPrice }]
          : product.history;

      const syncedProduct: Product = {
        ...product,
        mrp: nextMrp,
        previousPrice,
        currentPrice: nextPrice,
        discountPercent,
        scanDropPercent,
        inStock: true,
        lastUpdatedAt: checkedAt,
        history: nextHistory,
        imageUrl: probe.liveImageUrl || product.imageUrl,
        imageSource: probe.liveImageUrl
          ? 'api_original'
          : product.imageSource || 'generated_studio',
        priceVerification: {
          status: 'verified',
          liveStorePrice: nextPrice,
          liveStoreMrp: nextMrp,
          liveInStock: true,
          checkedAt,
          httpStatus: probe.httpStatus,
          source: 'live_store_page',
          reason: `Exact live price ₹${nextPrice} synced & verified directly from store page.`,
        },
      };

      verifiedCount += 1;

      if (nextPrice < previousPrice) {
        const watchRule = ruleByProductId.get(product.id);
        const evaluation = evaluateAlertTrigger(syncedProduct, globalThreshold, watchRule);
        if (evaluation.triggered) {
          newAlerts.push({
            id: `alert-${product.id}-${nowMs}`,
            productId: product.id,
            productName: syncedProduct.name,
            brand: syncedProduct.brand,
            packSize: syncedProduct.packSize,
            platformId: syncedProduct.platformId,
            mrp: syncedProduct.mrp,
            previousPrice,
            newPrice: nextPrice,
            discountPercent,
            scanDropPercent,
            reason: evaluation.reason,
            triggeredAt: checkedAt,
            read: false,
          });
        }
      }

      return syncedProduct;
    }

    const updatedProduct: Product = {
      ...product,
      inStock: verification.liveInStock === false ? false : product.inStock,
      lastUpdatedAt: checkedAt,
      imageUrl: probe.liveImageUrl || product.imageUrl,
      imageSource: probe.liveImageUrl
        ? 'api_original'
        : product.imageSource || 'generated_studio',
      priceVerification: verification,
    };

    if (isProductVisibleInMarket(updatedProduct, true)) {
      verifiedCount += 1;
    } else {
      hiddenCount += 1;
    }

    return updatedProduct;
  });

  return {
    products: updatedProducts,
    newAlerts,
    verifiedCount,
    hiddenCount,
  };
}
