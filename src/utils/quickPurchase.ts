import { getPlatformEta } from '../data/indiaLocations';
import { NAGPUR_PLATFORMS, PLATFORM_BY_ID } from '../data/nagpurCatalog';
import type {
  IndianLocation,
  MonetizationConfig,
  PlatformId,
  Product,
} from '../types/market';
import {
  buildConnectorAffiliateUrl,
  DEFAULT_AMAZON_PARTNER_TAG,
  DEFAULT_FLIPKART_AFFILIATE_ID,
  toFlipkartAffiliateDeeplink,
} from './affiliateApis';
import { buildDirectProductUrl, buildExactProductQuery } from './monetization';

export interface QuickPurchasePlatformLink {
  id: string;
  platformId?: PlatformId;
  connectorId?: string;
  label: string;
  shortLabel: string;
  ctaLabel: string;
  deepLinkUrl: string;
  checkoutDeepLinkUrl?: string;
  linkType: 'direct_sku' | 'checkout_cart' | 'app_deeplink' | 'search_deeplink';
  etaLabel: string;
  price: number | null;
  isCurrentPlatform: boolean;
  isVerifiedExact: boolean;
  inStock: boolean | null;
  trackingBadge: string;
  accentHex: string;
}

const AMAZON_ASIN_REGEX = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?#]|$)/i;

export function extractAmazonAsin(url: string): string | null {
  if (!url) return null;
  const match = url.match(AMAZON_ASIN_REGEX);
  return match?.[1] ? match[1].toUpperCase() : null;
}

/**
 * Builds an Amazon India 1-tap Add-to-Cart / Direct Checkout deep-link when an ASIN is known.
 */
export function buildAmazonCheckoutDeepLink(asin: string, tag: string): string {
  const cleanTag = tag.trim() || DEFAULT_AMAZON_PARTNER_TAG;
  const params = new URLSearchParams({
    'ASIN.1': asin.toUpperCase(),
    'Quantity.1': '1',
    AssociateTag: cleanTag,
  });
  return `https://www.amazon.in/gp/aws/cart/add.html?${params.toString()}`;
}

function buildPlatformDeepLinkForQuery(
  platformId: PlatformId,
  query: string,
  monetization: MonetizationConfig
): { url: string; trackingBadge: string; linkType: QuickPurchasePlatformLink['linkType'] } {
  const encoded = encodeURIComponent(query.trim() || 'deals');
  const referral = monetization.referrals[platformId];
  const paramKey = referral?.affiliateParamKey?.trim() || '';
  const paramVal = referral?.affiliateParamValue?.trim() || '';

  if (platformId === 'amazon-fresh') {
    const amzConnector = (monetization.affiliateApis ?? []).find(
      (c) => c.active && c.providerType === 'amazon-creators' && c.partnerTag.trim()
    );
    const tag = amzConnector?.partnerTag.trim() || paramVal || DEFAULT_AMAZON_PARTNER_TAG;
    return {
      url: `https://www.amazon.in/s?k=${encoded}&tag=${encodeURIComponent(tag)}`,
      trackingBadge: `tag=${tag}`,
      linkType: 'app_deeplink',
    };
  }

  if (platformId === 'flipkart-minutes') {
    const fkConnector = (monetization.affiliateApis ?? []).find(
      (c) => c.active && c.providerType === 'flipkart-affiliate' && c.partnerTag.trim()
    );
    const affid = fkConnector?.partnerTag.trim() || paramVal || DEFAULT_FLIPKART_AFFILIATE_ID;
    return {
      url: toFlipkartAffiliateDeeplink(`https://www.flipkart.com/search?q=${encoded}`, affid),
      trackingBadge: `affid=${affid}`,
      linkType: 'app_deeplink',
    };
  }

  let baseUrl: string;
  switch (platformId) {
    case 'blinkit':
      baseUrl = `https://blinkit.com/s/?q=${encoded}`;
      break;
    case 'zepto':
      baseUrl = `https://www.zepto.com/search?query=${encoded}`;
      break;
    case 'bigbasket':
      baseUrl = `https://www.bigbasket.com/ps/?q=${encoded}`;
      break;
    case 'swiggy-instamart':
      baseUrl = `https://www.swiggy.com/instamart/search?custom_back=true&query=${encoded}`;
      break;
    case 'jiomart':
      baseUrl = `https://www.jiomart.com/search/${encoded}`;
      break;
    case 'dmart-ready':
      baseUrl = `https://www.dmart.in/search?searchTerm=${encoded}`;
      break;
    default:
      baseUrl = `https://www.amazon.in/s?k=${encoded}&tag=${encodeURIComponent(DEFAULT_AMAZON_PARTNER_TAG)}`;
  }

  try {
    const parsed = new URL(baseUrl);
    if (paramKey && paramVal) {
      parsed.searchParams.set(paramKey, paramVal);
      return {
        url: parsed.toString(),
        trackingBadge: `${paramKey}=${paramVal}`,
        linkType: 'search_deeplink',
      };
    }
    parsed.searchParams.set('utm_source', 'secretdeals');
    return {
      url: parsed.toString(),
      trackingBadge: 'Direct Store',
      linkType: 'search_deeplink',
    };
  } catch {
    return {
      url: baseUrl,
      trackingBadge: 'Direct Store',
      linkType: 'search_deeplink',
    };
  }
}

/**
 * Generates Quick Purchase deep-linking buttons for EVERY supported Indian platform
 * (Flipkart dl.flipkart.com/dl, Amazon tag=gja-21 + 1-tap cart checkout when ASIN exists,
 * Blinkit, Zepto, BigBasket, Swiggy Instamart, JioMart, DMart Ready, and any future Admin partner).
 */
export function buildQuickPurchaseLinks(
  product: Product,
  allProducts: Product[],
  location: IndianLocation,
  monetization: MonetizationConfig
): QuickPurchasePlatformLink[] {
  const exactQuery = buildExactProductQuery(product);

  // Index matching SKU products on sibling platforms
  const siblingByPlatform = new Map<PlatformId, Product>();
  siblingByPlatform.set(product.platformId, product);
  for (const candidate of allProducts) {
    if (candidate.skuGroupId === product.skuGroupId && !siblingByPlatform.has(candidate.platformId)) {
      siblingByPlatform.set(candidate.platformId, candidate);
    }
  }

  const amzConnector = (monetization.affiliateApis ?? []).find(
    (c) => c.active && c.providerType === 'amazon-creators' && c.partnerTag.trim()
  );
  const activeAmazonTag =
    amzConnector?.partnerTag.trim() ||
    monetization.referrals['amazon-fresh']?.affiliateParamValue?.trim() ||
    DEFAULT_AMAZON_PARTNER_TAG;

  const fkConnector = (monetization.affiliateApis ?? []).find(
    (c) => c.active && c.providerType === 'flipkart-affiliate' && c.partnerTag.trim()
  );
  const activeFlipkartId =
    fkConnector?.partnerTag.trim() ||
    monetization.referrals['flipkart-minutes']?.affiliateParamValue?.trim() ||
    DEFAULT_FLIPKART_AFFILIATE_ID;

  // Priority order: Current product's store -> Amazon -> Flipkart -> Instant delivery stores
  const orderedIds: PlatformId[] = [];
  const pushUnique = (id: PlatformId) => {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  };
  pushUnique(product.platformId);
  pushUnique('amazon-fresh');
  pushUnique('flipkart-minutes');
  for (const p of NAGPUR_PLATFORMS) {
    pushUnique(p.id);
  }

  const links: QuickPurchasePlatformLink[] = [];

  for (const platformId of orderedIds) {
    const meta = PLATFORM_BY_ID[platformId];
    const matched = siblingByPlatform.get(platformId);
    const isCurrent = platformId === product.platformId;
    const etaLabel = getPlatformEta(platformId, location, meta.nagpurEta);
    const displayLabel =
      platformId === 'amazon-fresh'
        ? 'Amazon India'
        : platformId === 'flipkart-minutes'
          ? 'Flipkart App & Web'
          : meta.name;
    const shortLabel =
      platformId === 'amazon-fresh'
        ? 'Amazon'
        : platformId === 'flipkart-minutes'
          ? 'Flipkart'
          : meta.shortName;

    if (matched) {
      const referralCfg = monetization.referrals[platformId];
      let deepLinkUrl = buildDirectProductUrl(
        matched,
        referralCfg,
        monetization.productCustomLinks[matched.id]
      );
      let checkoutDeepLinkUrl: string | undefined;
      let linkType: QuickPurchasePlatformLink['linkType'] = 'direct_sku';
      let trackingBadge = referralCfg?.affiliateParamValue
        ? `${referralCfg.affiliateParamKey}=${referralCfg.affiliateParamValue}`
        : 'Direct SKU';

      if (platformId === 'flipkart-minutes') {
        deepLinkUrl = toFlipkartAffiliateDeeplink(deepLinkUrl, activeFlipkartId);
        trackingBadge = `affid=${activeFlipkartId}`;
        linkType = 'app_deeplink';
      } else if (platformId === 'amazon-fresh') {
        const asin = extractAmazonAsin(deepLinkUrl);
        if (asin) {
          checkoutDeepLinkUrl = buildAmazonCheckoutDeepLink(asin, activeAmazonTag);
          linkType = 'checkout_cart';
        }
        trackingBadge = `tag=${activeAmazonTag}`;
      }

      const isVerifiedExact =
        matched.inStock && matched.priceVerification?.status === 'verified';

      links.push({
        id: `qp-${platformId}`,
        platformId,
        label: displayLabel,
        shortLabel,
        ctaLabel:
          checkoutDeepLinkUrl
            ? 'Quick Checkout on Amazon'
            : `Buy on ${shortLabel}`,
        deepLinkUrl,
        checkoutDeepLinkUrl,
        linkType,
        etaLabel,
        price: matched.currentPrice,
        isCurrentPlatform: isCurrent,
        isVerifiedExact,
        inStock: matched.inStock,
        trackingBadge,
        accentHex: meta.accentHex,
      });
    } else {
      const generated = buildPlatformDeepLinkForQuery(platformId, exactQuery, monetization);
      links.push({
        id: `qp-${platformId}`,
        platformId,
        label: displayLabel,
        shortLabel,
        ctaLabel: `Open ${shortLabel}`,
        deepLinkUrl: generated.url,
        linkType: generated.linkType,
        etaLabel,
        price: null,
        isCurrentPlatform: false,
        isVerifiedExact: false,
        inStock: null,
        trackingBadge: generated.trackingBadge,
        accentHex: meta.accentHex,
      });
    }
  }

  // Append any custom future Affiliate API Connectors configured in Admin (Cuelinks, EarnKaro, etc.)
  const extraConnectors = (monetization.affiliateApis ?? []).filter(
    (c) =>
      c.active &&
      c.providerType !== 'amazon-creators' &&
      c.providerType !== 'flipkart-affiliate'
  );
  for (const connector of extraConnectors) {
    links.push({
      id: `qp-connector-${connector.id}`,
      connectorId: connector.id,
      label: connector.companyName,
      shortLabel: connector.companyName.slice(0, 14),
      ctaLabel: `Shop ${connector.companyName}`,
      deepLinkUrl: buildConnectorAffiliateUrl(connector, exactQuery),
      linkType: 'app_deeplink',
      etaLabel: 'Partner Link',
      price: null,
      isCurrentPlatform: false,
      isVerifiedExact: false,
      inStock: null,
      trackingBadge: `${connector.affiliateParamKey}=${connector.partnerTag}`,
      accentHex: '#0F172A',
    });
  }

  return links;
}
