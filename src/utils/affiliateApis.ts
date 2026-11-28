import type {
  AffiliateApiConnector,
  AffiliateProviderType,
  MonetizationConfig,
  PlatformId,
  Product,
} from '../types/market';
import { buildExactProductQuery, isSafeExternalHttpsUrl } from './monetization';

export const DEFAULT_AMAZON_APP_NAME = 'SecretDeals';
export const DEFAULT_AMAZON_APP_ID = 'gja-21.secretdeals';
export const DEFAULT_AMAZON_PARTNER_TAG = 'gja-21';
export const DEFAULT_AMAZON_API_VERSION = '3.2';
export const DEFAULT_AMAZON_MARKETPLACE = 'www.amazon.in';
export const DEFAULT_AMAZON_API_BASE_URL = 'https://creatorsapi.amazon';
export const DEFAULT_AMAZON_OAUTH_TOKEN_URL = 'https://api.amazon.co.uk/auth/o2/token';
export const DEFAULT_AMAZON_CREDENTIAL_ID_ENV = 'AMAZON_CREATORS_CREDENTIAL_ID';
export const DEFAULT_AMAZON_SECRET_ENV = 'AMAZON_CREATORS_API_SECRET';

export const DEFAULT_FLIPKART_AFFILIATE_ID = 'manojbond';
export const DEFAULT_FLIPKART_API_BASE_URL = 'https://affiliate-api.flipkart.net';
export const DEFAULT_FLIPKART_ID_ENV = 'AFFILIATE_FLIPKART_ID';
export const DEFAULT_FLIPKART_TOKEN_ENV = 'AFFILIATE_FLIPKART_TOKEN';

export const VALID_AFFILIATE_PROVIDERS: ReadonlySet<AffiliateProviderType> = new Set([
  'amazon-creators',
  'flipkart-affiliate',
  'cuelinks',
  'earnkaro',
  'admitad',
  'custom-api',
]);

/**
 * Only allow explicitly scoped affiliate environment variable names so server routes
 * can never be tricked into probing unrelated secrets (e.g. GEMINI_API_KEY, ADMIN_PASSCODE).
 */
const ALLOWED_AFFILIATE_ENV_VAR_REGEX =
  /^(AMAZON_CREATORS|AFFILIATE)_[A-Z0-9_]{2,52}$/;
const PARTNER_TAG_REGEX = /^[a-zA-Z0-9._-]{1,64}$/;
const PARAM_KEY_REGEX = /^[a-zA-Z0-9_-]{1,40}$/;

export function isAllowedAffiliateEnvVar(name: string): boolean {
  return ALLOWED_AFFILIATE_ENV_VAR_REGEX.test(name.trim());
}

export function isValidPartnerTag(tag: string): boolean {
  return PARTNER_TAG_REGEX.test(tag.trim());
}

export function buildDefaultAffiliateApis(
  nowIso: string = new Date().toISOString()
): AffiliateApiConnector[] {
  return [
    {
      id: 'aff-amazon-india-secretdeals',
      companyName: 'Amazon Associates India (Creators API)',
      providerType: 'amazon-creators',
      applicationName: DEFAULT_AMAZON_APP_NAME,
      applicationId: DEFAULT_AMAZON_APP_ID,
      partnerTag: DEFAULT_AMAZON_PARTNER_TAG,
      affiliateParamKey: 'tag',
      apiVersion: DEFAULT_AMAZON_API_VERSION,
      marketplace: DEFAULT_AMAZON_MARKETPLACE,
      apiBaseUrl: DEFAULT_AMAZON_API_BASE_URL,
      oauthTokenUrl: DEFAULT_AMAZON_OAUTH_TOKEN_URL,
      affiliateLinkTemplate: 'https://www.amazon.in/s?k={query}&tag={tag}',
      credentialIdEnvVar: DEFAULT_AMAZON_CREDENTIAL_ID_ENV,
      secretEnvVar: DEFAULT_AMAZON_SECRET_ENV,
      platformId: 'amazon-fresh',
      notes:
        'Primary Amazon India affiliate link (gja-21) & Creators API v3.2 for Secret Deals. Add Flipkart, Cuelinks, EarnKaro, or other company APIs anytime.',
      active: true,
      isPrimaryFallback: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'aff-flipkart-india-manojbond',
      companyName: 'Flipkart Affiliate India (Mobile + Web Deeplink)',
      providerType: 'flipkart-affiliate',
      applicationName: 'SecretDeals',
      applicationId: DEFAULT_FLIPKART_AFFILIATE_ID,
      partnerTag: DEFAULT_FLIPKART_AFFILIATE_ID,
      affiliateParamKey: 'affid',
      apiVersion: '1.0',
      marketplace: 'dl.flipkart.com/dl',
      apiBaseUrl: DEFAULT_FLIPKART_API_BASE_URL,
      oauthTokenUrl: '',
      affiliateLinkTemplate: 'https://dl.flipkart.com/dl/search?q={query}&affid={tag}',
      credentialIdEnvVar: DEFAULT_FLIPKART_ID_ENV,
      secretEnvVar: DEFAULT_FLIPKART_TOKEN_ENV,
      platformId: 'flipkart-minutes',
      notes:
        'Flipkart Affiliate Tracking ID (manojbond) using official dl.flipkart.com/dl/ mobile app + desktop website tracking deeplinks.',
      active: true,
      isPrimaryFallback: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

/**
 * Converts any flipkart.com URL into Flipkart's official mobile-app + desktop-web
 * affiliate deeplink format: https://dl.flipkart.com/dl/<path>?...&affid=<trackingId>
 */
export function toFlipkartAffiliateDeeplink(rawUrl: string, affid: string): string {
  const cleanAffid = affid.trim();
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol !== 'https:' &&
      parsed.protocol !== 'http:'
    ) {
      return rawUrl;
    }
    if (host !== 'flipkart.com' && !host.endsWith('.flipkart.com')) {
      return rawUrl;
    }

    parsed.protocol = 'https:';
    parsed.hostname = 'dl.flipkart.com';
    if (!parsed.pathname.startsWith('/dl/') && parsed.pathname !== '/dl') {
      parsed.pathname = `/dl${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}`;
    }
    if (cleanAffid) {
      parsed.searchParams.set('affid', cleanAffid);
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export interface AffiliateConnectorValidationResult {
  valid: boolean;
  error?: string;
  sanitized?: Omit<
    AffiliateApiConnector,
    'id' | 'createdAt' | 'updatedAt' | 'credentialIdConfigured' | 'secretConfigured'
  >;
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

export function validateAffiliateConnectorInput(
  input: Partial<AffiliateApiConnector>,
  validPlatforms: ReadonlySet<string>
): AffiliateConnectorValidationResult {
  const companyName = cleanStr(input.companyName, 80);
  if (companyName.length < 2) {
    return { valid: false, error: 'Company / Affiliate network name is required (min 2 chars).' };
  }

  const providerType = cleanStr(input.providerType ?? 'custom-api', 32) as AffiliateProviderType;
  if (!VALID_AFFILIATE_PROVIDERS.has(providerType)) {
    return { valid: false, error: 'Select a valid affiliate API provider type.' };
  }

  const applicationName = cleanStr(input.applicationName ?? DEFAULT_AMAZON_APP_NAME, 60) || 'SecretDeals';
  const applicationId = cleanStr(input.applicationId ?? '', 80);
  const partnerTag = cleanStr(input.partnerTag ?? '', 64);
  if (!partnerTag || !isValidPartnerTag(partnerTag)) {
    return {
      valid: false,
      error: 'Partner / Affiliate Tag is required (letters, numbers, dots, dashes, or underscores).',
    };
  }

  const affiliateParamKey = cleanStr(input.affiliateParamKey ?? 'tag', 40) || 'tag';
  if (!PARAM_KEY_REGEX.test(affiliateParamKey)) {
    return {
      valid: false,
      error: 'Affiliate URL parameter key must contain only letters, numbers, dashes, or underscores.',
    };
  }

  const apiVersion = cleanStr(input.apiVersion ?? '1.0', 20) || '1.0';
  const marketplace = cleanStr(input.marketplace ?? 'www.amazon.in', 60) || 'India';

  const apiBaseUrl = cleanStr(input.apiBaseUrl ?? '', 260);
  if (apiBaseUrl && !isSafeExternalHttpsUrl(apiBaseUrl)) {
    return { valid: false, error: 'API Base URL must be a valid external https:// URL.' };
  }

  const oauthTokenUrl = cleanStr(input.oauthTokenUrl ?? '', 260);
  if (oauthTokenUrl && !isSafeExternalHttpsUrl(oauthTokenUrl)) {
    return { valid: false, error: 'OAuth Token URL must be a valid external https:// URL.' };
  }

  const affiliateLinkTemplate = cleanStr(input.affiliateLinkTemplate ?? '', 360);
  if (!affiliateLinkTemplate) {
    return {
      valid: false,
      error: 'Affiliate Link Template is required (e.g. https://www.amazon.in/s?k={query}&tag={tag}).',
    };
  }
  const probeTemplateUrl = affiliateLinkTemplate
    .replaceAll('{query}', 'test')
    .replaceAll('{tag}', encodeURIComponent(partnerTag));
  if (!isSafeExternalHttpsUrl(probeTemplateUrl)) {
    return {
      valid: false,
      error: 'Affiliate Link Template must resolve to a valid external https:// URL.',
    };
  }

  const credentialIdEnvVar = cleanStr(input.credentialIdEnvVar ?? '', 64).toUpperCase();
  if (credentialIdEnvVar && !isAllowedAffiliateEnvVar(credentialIdEnvVar)) {
    return {
      valid: false,
      error:
        'Credential ID env var name must start with AMAZON_CREATORS_ or AFFILIATE_ (uppercase letters, numbers, underscores).',
    };
  }

  const secretEnvVar = cleanStr(input.secretEnvVar ?? '', 64).toUpperCase();
  if (secretEnvVar && !isAllowedAffiliateEnvVar(secretEnvVar)) {
    return {
      valid: false,
      error:
        'API Secret env var name must start with AMAZON_CREATORS_ or AFFILIATE_ (uppercase letters, numbers, underscores).',
    };
  }

  const rawPlatform = cleanStr(input.platformId ?? 'all', 40);
  const platformId: PlatformId | 'all' =
    rawPlatform === 'all' || validPlatforms.has(rawPlatform)
      ? (rawPlatform as PlatformId | 'all')
      : 'all';

  return {
    valid: true,
    sanitized: {
      companyName,
      providerType,
      applicationName,
      applicationId,
      partnerTag,
      affiliateParamKey,
      apiVersion,
      marketplace,
      apiBaseUrl,
      oauthTokenUrl,
      affiliateLinkTemplate,
      credentialIdEnvVar,
      secretEnvVar,
      platformId,
      notes: cleanStr(input.notes ?? '', 240),
      active: input.active !== undefined ? Boolean(input.active) : true,
      isPrimaryFallback: Boolean(input.isPrimaryFallback),
    },
  };
}

/**
 * Builds a clean affiliate referral link for a given connector and search query/product.
 */
export function buildConnectorAffiliateUrl(
  connector: AffiliateApiConnector,
  queryOrProduct: string | Product
): string {
  const queryText =
    typeof queryOrProduct === 'string'
      ? queryOrProduct.trim()
      : buildExactProductQuery(queryOrProduct);
  const encodedQuery = encodeURIComponent(queryText || 'deals');
  const encodedTag = encodeURIComponent(connector.partnerTag.trim());

  const templated = (connector.affiliateLinkTemplate || '')
    .replaceAll('{query}', encodedQuery)
    .replaceAll('{tag}', encodedTag);

  try {
    const parsed = new URL(templated);
    if (parsed.protocol !== 'https:') return 'https://www.amazon.in/?tag=gja-21';
    if (
      connector.affiliateParamKey &&
      connector.partnerTag &&
      PARAM_KEY_REGEX.test(connector.affiliateParamKey) &&
      !parsed.searchParams.has(connector.affiliateParamKey)
    ) {
      parsed.searchParams.set(connector.affiliateParamKey, connector.partnerTag.trim());
    }
    return parsed.toString();
  } catch {
    return `https://www.amazon.in/s?k=${encodedQuery}&tag=${encodedTag || DEFAULT_AMAZON_PARTNER_TAG}`;
  }
}

/**
 * Finds the active primary affiliate connector (Amazon SecretDeals gja-21 by default)
 * to refer shoppers across the app.
 */
export function getPrimaryAffiliateConnector(
  monetization?: MonetizationConfig
): AffiliateApiConnector | null {
  const list = monetization?.affiliateApis ?? [];
  const activePrimary = list.find((c) => c.active && c.isPrimaryFallback);
  if (activePrimary) return activePrimary;
  const activeAmazon = list.find((c) => c.active && c.providerType === 'amazon-creators');
  if (activeAmazon) return activeAmazon;
  return list.find((c) => c.active) ?? null;
}

/**
 * Resolves the active Amazon Associates partner tag from Admin config (defaults to gja-21).
 */
export function getActiveAmazonPartnerTag(monetization?: MonetizationConfig): string {
  const amazonConnector = monetization?.affiliateApis?.find(
    (c) => c.active && c.providerType === 'amazon-creators' && c.partnerTag.trim().length > 0
  );
  if (amazonConnector) return amazonConnector.partnerTag.trim();
  const refTag = monetization?.referrals?.['amazon-fresh']?.affiliateParamValue?.trim();
  if (refTag) return refTag;
  return DEFAULT_AMAZON_PARTNER_TAG;
}

/**
 * Builds the primary affiliate referral link (Amazon India tag=gja-21 by default) for any product.
 */
export function buildPrimaryAffiliateReferralForProduct(
  product: Product,
  monetization?: MonetizationConfig
): { connector: AffiliateApiConnector; url: string } | null {
  const primary = getPrimaryAffiliateConnector(monetization);
  if (!primary) return null;
  return {
    connector: primary,
    url: buildConnectorAffiliateUrl(primary, product),
  };
}

/**
 * Pure CRUD helpers for server & client unit testing.
 */
export function upsertAffiliateConnector(
  list: AffiliateApiConnector[],
  connector: AffiliateApiConnector
): AffiliateApiConnector[] {
  const normalizedList = connector.isPrimaryFallback
    ? list.map((c) => (c.id === connector.id ? c : { ...c, isPrimaryFallback: false }))
    : list;

  const exists = normalizedList.some((c) => c.id === connector.id);
  if (exists) {
    return normalizedList.map((c) => (c.id === connector.id ? connector : c));
  }
  return [connector, ...normalizedList];
}

export function removeAffiliateConnector(
  list: AffiliateApiConnector[],
  connectorId: string
): AffiliateApiConnector[] {
  return list.filter((c) => c.id !== connectorId);
}
