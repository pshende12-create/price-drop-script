import type {
  CouponOffer,
  MonetizationConfig,
  Product,
} from '../types/market';
import {
  buildConnectorAffiliateUrl,
  buildPrimaryAffiliateReferralForProduct,
} from './affiliateApis';
import { evaluateProductDeal } from './dealsEngine';
import { buildDirectProductUrl } from './monetization';
import { formatINR } from './pricing';

export interface ResolvedAffiliateShareLink {
  url: string;
  trackingLabel: string;
  isPrimaryFallback: boolean;
}

export interface ProductSharePayload {
  productName: string;
  discountPercent: number;
  effectiveDiscountPercent: number;
  currentPrice: number;
  mrp: number;
  effectivePrice: number;
  savingsAmount: number;
  platformName: string;
  bestCouponCode?: string;
  affiliateUrl: string;
  trackingLabel: string;
  message: string;
}

export interface SocialShareTarget {
  id: 'whatsapp' | 'telegram' | 'x' | 'facebook';
  label: string;
  href: string;
}

function appendFallbackUtm(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return rawUrl;
    if (!parsed.searchParams.has('utm_source')) {
      parsed.searchParams.set('utm_source', 'secretdeals');
    }
    if (!parsed.searchParams.has('utm_medium')) {
      parsed.searchParams.set('utm_medium', 'social_share');
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

/**
 * Resolves the best affiliate tracking URL for sharing a product:
 * 1. If the product's own platform has an active affiliate tag/ID configured (e.g. Amazon tag=gja-21,
 *    Flipkart dl.flipkart.com/dl/...&affid=manojbond, or custom company connector), uses the direct
 *    tracked product/deeplink URL.
 * 2. Otherwise, falls back to the primary affiliate connector (Amazon India tag=gja-21 by default)
 *    unless the admin explicitly pinned a custom product URL.
 * 3. Guarantees tracking parameters are always present on the returned https:// URL.
 */
export function resolveAffiliateShareUrl(
  product: Product,
  monetization: MonetizationConfig
): ResolvedAffiliateShareLink {
  const referralCfg = monetization.referrals[product.platformId];
  const customOverride = monetization.productCustomLinks[product.id];
  const hasCustomOverride = Boolean(
    customOverride?.trim() || product.customBuyUrl?.trim()
  );

  const directUrl = buildDirectProductUrl(product, referralCfg, customOverride);

  const platformAffiliateParamValue = referralCfg?.affiliateParamValue?.trim() ?? '';
  const platformAffiliateParamKey = referralCfg?.affiliateParamKey?.trim() ?? '';

  if (platformAffiliateParamValue && platformAffiliateParamKey) {
    return {
      url: directUrl,
      trackingLabel: `${platformAffiliateParamKey}=${platformAffiliateParamValue}`,
      isPrimaryFallback: false,
    };
  }

  const platformConnector = monetization.affiliateApis?.find(
    (c) =>
      c.active &&
      c.platformId === product.platformId &&
      c.partnerTag.trim().length > 0
  );
  if (platformConnector) {
    return {
      url: buildConnectorAffiliateUrl(platformConnector, product),
      trackingLabel: `${platformConnector.affiliateParamKey}=${platformConnector.partnerTag}`,
      isPrimaryFallback: false,
    };
  }

  if (hasCustomOverride) {
    const trackedCustom = appendFallbackUtm(directUrl);
    return {
      url: trackedCustom,
      trackingLabel: 'custom-link + utm_source=secretdeals',
      isPrimaryFallback: false,
    };
  }

  const primaryReferral = buildPrimaryAffiliateReferralForProduct(
    product,
    monetization
  );
  if (primaryReferral) {
    return {
      url: primaryReferral.url,
      trackingLabel: `${primaryReferral.connector.affiliateParamKey}=${primaryReferral.connector.partnerTag}`,
      isPrimaryFallback: true,
    };
  }

  return {
    url: appendFallbackUtm(directUrl),
    trackingLabel: 'utm_source=secretdeals',
    isPrimaryFallback: false,
  };
}

/**
 * Generates a ready-to-share social message containing the product name,
 * current discount, live price/MRP savings, optional active coupon, and affiliate tracking link.
 */
export function buildProductSharePayload(
  product: Product,
  platformName: string,
  monetization: MonetizationConfig,
  coupons: CouponOffer[] = []
): ProductSharePayload {
  const dealEval = evaluateProductDeal(product, coupons);
  const resolvedLink = resolveAffiliateShareUrl(product, monetization);
  const savingsAmount = Math.max(0, product.mrp - product.currentPrice);
  const displayDiscount = Math.max(
    product.discountPercent,
    dealEval.effectiveDiscountPercent
  );

  const discountFragment =
    product.discountPercent > 0
      ? `${product.discountPercent}% OFF`
      : 'Live Deal';

  const priceLine =
    product.mrp > product.currentPrice
      ? `Now ${formatINR(product.currentPrice)} (MRP ${formatINR(product.mrp)}, Save ${formatINR(savingsAmount)})`
      : `Now ${formatINR(product.currentPrice)}`;

  const couponLine = dealEval.bestCoupon
    ? ` Extra offer: Use code ${dealEval.bestCoupon.code} for ${formatINR(dealEval.effectivePrice)} (${dealEval.effectiveDiscountPercent}% OFF).`
    : '';

  const message = `${product.name} — ${discountFragment}! ${priceLine} on ${platformName}.${couponLine} Shop via Secret Deals: ${resolvedLink.url}`;

  return {
    productName: product.name,
    discountPercent: product.discountPercent,
    effectiveDiscountPercent: displayDiscount,
    currentPrice: product.currentPrice,
    mrp: product.mrp,
    effectivePrice: dealEval.effectivePrice,
    savingsAmount,
    platformName,
    bestCouponCode: dealEval.bestCoupon?.code,
    affiliateUrl: resolvedLink.url,
    trackingLabel: resolvedLink.trackingLabel,
    message,
  };
}

/**
 * Builds external share intent URLs for WhatsApp, Telegram, X (Twitter), and Facebook.
 * Always produces safe https:// URLs suitable for native <a target="_blank" rel="noopener noreferrer">.
 */
export function buildSocialShareTargets(
  message: string,
  affiliateUrl: string
): SocialShareTarget[] {
  const trimmedMessage = message.trim();
  const trimmedUrl = affiliateUrl.trim();
  const encodedMessage = encodeURIComponent(trimmedMessage);
  const encodedUrl = encodeURIComponent(trimmedUrl);

  const messageWithoutTrailingUrl = trimmedMessage.endsWith(trimmedUrl)
    ? trimmedMessage.slice(0, trimmedMessage.length - trimmedUrl.length).trim()
    : trimmedMessage;

  return [
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodedMessage}`,
    },
    {
      id: 'telegram',
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(messageWithoutTrailingUrl)}`,
    },
    {
      id: 'x',
      label: 'X / Twitter',
      href: `https://twitter.com/intent/tweet?text=${encodedMessage}`,
    },
    {
      id: 'facebook',
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedMessage}`,
    },
  ];
}
