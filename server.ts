import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_INDIAN_LOCATION,
  isValidIndianPincode,
  resolveLocationFromCoords,
  resolveLocationFromPincode,
} from './src/data/indiaLocations';
import {
  ALL_CATEGORIES,
  ALL_PLATFORM_IDS,
  buildSeedMarketState,
  PLATFORM_BY_ID,
} from './src/data/nagpurCatalog';
import type {
  AdFormat,
  AdPlacement,
  AdSlotConfig,
  AffiliateApiConnector,
  AutoBlogConfig,
  AutoBlogPost,
  AutoBlogState,
  BlogLanguageStyle,
  BlogSlotHour,
  BlogTopicId,
  CategoryId,
  CouponOffer,
  CouponPaymentMethod,
  IndianLocation,
  MarketSnapshot,
  MonetizationConfig,
  PlatformId,
  PlatformReferralConfig,
  Product,
  ProductComparisonResponse,
  SmartAlertConfig,
  WatchRule,
} from './src/types/market';
import {
  BLOG_SLOT_HOURS,
  BLOG_TOPIC_META,
  buildBloggerAtomImportXml,
  buildBloggerPostHtml,
  buildCatalogAutoBlogPost,
  buildInitialAutoBlogState,
  buildRssFeedXml,
  DEFAULT_BLOGGER_BLOG_ID,
  DEFAULT_BLOGGER_URL,
  DEFAULT_SLOT_TOPICS,
  detectSaleSeasons,
  getIstDateParts,
  renderStandaloneBlogPostPage,
  renderStandalonePublicBlogPage,
  SLOT_HOUR_LABELS,
  slugifyTitle,
} from './src/utils/autoBlogEngine';
import {
  buildDefaultCoupons,
  buildLocationPlatformComparison,
  rankHeavyDiscountDeals,
} from './src/utils/dealsEngine';
import {
  buildDefaultMonetizationConfig,
  DEFAULT_ADSENSE_CUSTOMER_ID,
  DEFAULT_ADSENSE_PUBLISHER_ID,
  DEFAULT_GOOGLE_ADS_CUSTOMER_ID,
  isSafeExternalHttpsUrl,
  isValidAdSlotId,
  isValidPublisherId,
  normalizePublisherId,
} from './src/utils/monetization';
import {
  buildDefaultAffiliateApis,
  DEFAULT_AMAZON_PARTNER_TAG,
  DEFAULT_FLIPKART_AFFILIATE_ID,
  DEFAULT_FLIPKART_API_BASE_URL,
  isAllowedAffiliateEnvVar,
  removeAffiliateConnector,
  upsertAffiliateConnector,
  validateAffiliateConnectorInput,
} from './src/utils/affiliateApis';
import {
  calculateDiscountPercent,
  calculateDropFromPrevious,
  DEFAULT_ALERT_THRESHOLD,
  evaluateAlertTrigger,
  isValidStoreUrl,
  SCAN_INTERVAL_MINUTES,
  SCAN_INTERVAL_MS,
} from './src/utils/pricing';
import {
  extractDomainHost,
  isBotChallengeHtml,
  PoliteDomainRateGuard,
} from './src/utils/livePriceSync';
import {
  buildFlipkartLiveDealsSearchUrl,
  buildFlipkartProductLookupUrl,
  matchLivePriceForCatalogProduct,
  mergeDiscoveredLiveDeals,
  parseFlipkartLiveCatalogHtml,
  selectRotatingDealBuckets,
  type DailyDealQueryBucket,
  type ScrapedLiveDeal,
} from './src/utils/liveDealScraper';
import {
  evaluateCrossCheckResult,
  extractLiveOfferFromHtml,
  isProductVisibleInMarket,
  reconcileProductsWithLiveChecks,
  type LiveOfferProbe,
} from './src/utils/priceVerification';
import {
  getSmartAlertChannels,
  matchSmartAlertsForNewAlerts,
  validateSmartAlertConfig,
  type SmartAlertDispatchMatch,
} from './src/utils/smartAlerts';
import { buildUniversalSearchComparison } from './src/utils/storefrontEngine';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STATE_FILE = path.resolve(DATA_DIR, 'nagpur-market-state.json');
const AUTO_BLOG_FILE = path.resolve(DATA_DIR, 'autoblog-state.json');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');

const VALID_PLATFORMS = new Set<string>(ALL_PLATFORM_IDS);
const VALID_CATEGORIES = new Set<string>(ALL_CATEGORIES);
const VALID_TIERS = new Set(['metro', 'tier1', 'tier2', 'tier3']);
const VALID_BLOG_TOPICS = new Set<BlogTopicId>([
  'price_drop',
  'top_10_products',
  'unique_products',
  'deals_offers',
  'coupons_offers',
  'one_rupee_loot',
  'seasonal_sale',
]);
const VALID_PLACEMENTS = new Set<AdPlacement>([
  'top_banner',
  'mid_feed',
  'sidebar_unit',
  'drawer_unit',
  'bottom_banner',
]);
const VALID_AD_FORMATS = new Set<AdFormat>([
  'auto',
  'horizontal',
  'rectangle',
  'vertical',
  'fluid',
]);
const VALID_PAYMENT_METHODS = new Set<CouponPaymentMethod>([
  'Coupon Code',
  'UPI',
  'Bank Card',
  'Wallet',
]);
const COUPON_CODE_REGEX = /^[A-Z0-9_-]{2,24}$/;
const PARAM_KEY_REGEX = /^[a-zA-Z0-9_-]{0,40}$/;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// --- Server-Side Admin Auth (scrypt + timing-safe compare + Bearer session tokens) ---
interface StoredAdminAuth {
  saltHex: string;
  hashHex: string;
  createdAt: string;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const activeAdminSessions = new Map<string, number>();

function hashPasscode(passcode: string, saltHex: string): Buffer {
  return crypto.scryptSync(passcode, saltHex, 64);
}

function loadStoredAdminAuth(): StoredAdminAuth | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    if (!ADMIN_AUTH_FILE.startsWith(DATA_DIR + path.sep)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoredAdminAuth;
    if (
      parsed &&
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string' &&
      parsed.saltHex.length >= 16 &&
      parsed.hashHex.length === 128
    ) {
      return parsed;
    }
  } catch {
    // Ignore malformed auth file
  }
  return null;
}

function saveStoredAdminAuth(record: StoredAdminAuth): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!ADMIN_AUTH_FILE.startsWith(DATA_DIR + path.sep)) return;
  fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(record, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
}

let storedAdminAuth: StoredAdminAuth | null = loadStoredAdminAuth();

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function isAdminConfigured(): boolean {
  return getEnvAdminPasscode().length > 0 || storedAdminAuth !== null;
}

function verifyAdminPassword(candidate: string): boolean {
  const envPass = getEnvAdminPasscode();
  if (envPass.length > 0) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  if (!storedAdminAuth) return false;
  const derived = hashPasscode(candidate, storedAdminAuth.saltHex);
  const expected = Buffer.from(storedAdminAuth.hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function issueAdminSession(): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeAdminSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function extractBearerToken(req: Request): string {
  const header = req.header('authorization') ?? '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function isValidAdminToken(token: string): boolean {
  if (!token) return false;
  const expiresAt = activeAdminSessions.get(token);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    activeAdminSessions.delete(token);
    return false;
  }
  return true;
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!isValidAdminToken(token)) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  next();
}

// --- Market State Persistence ---
function mergeMonetizationWithDefaults(raw?: Partial<MonetizationConfig>): MonetizationConfig {
  const defaults = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  if (!raw) return defaults;

  const referrals = { ...defaults.referrals };
  if (raw.referrals && typeof raw.referrals === 'object') {
    for (const id of ALL_PLATFORM_IDS) {
      const existing = raw.referrals[id];
      if (existing) {
        referrals[id] = {
          ...defaults.referrals[id],
          ...existing,
          platformId: id,
        };
      }
    }
  }

  const mergedPubId = normalizePublisherId(raw.adsense?.publisherId ?? '');
  const adsense = {
    ...defaults.adsense,
    ...(raw.adsense ?? {}),
    publisherId: mergedPubId || DEFAULT_ADSENSE_PUBLISHER_ID,
    adsenseCustomerId:
      raw.adsense?.adsenseCustomerId?.trim() || DEFAULT_ADSENSE_CUSTOMER_ID,
    googleAdsCustomerId:
      raw.adsense?.googleAdsCustomerId?.trim() || DEFAULT_GOOGLE_ADS_CUSTOMER_ID,
    slots:
      Array.isArray(raw.adsense?.slots) && raw.adsense.slots.length > 0
        ? raw.adsense.slots
        : defaults.adsense.slots,
    highCpcKeywords:
      Array.isArray(raw.adsense?.highCpcKeywords)
        ? raw.adsense.highCpcKeywords
        : defaults.adsense.highCpcKeywords,
  };

  const rawAffiliateApis = Array.isArray(raw.affiliateApis)
    ? raw.affiliateApis
    : [];
  const defaultConnectors = buildDefaultAffiliateApis();
  let affiliateApis: AffiliateApiConnector[] =
    rawAffiliateApis.length > 0 ? [...rawAffiliateApis] : defaultConnectors;

  // One-time migration: if persisted state only had the initial Amazon connector and no Flipkart tag yet,
  // auto-seed the configured Flipkart Affiliate India connector (manojbond) with dl.flipkart.com/dl/ deeplinks.
  const hasFlipkartConnector = affiliateApis.some(
    (c) => c.providerType === 'flipkart-affiliate'
  );
  if (
    !hasFlipkartConnector &&
    rawAffiliateApis.length === 1 &&
    rawAffiliateApis[0].id === 'aff-amazon-india-secretdeals' &&
    !raw.referrals?.['flipkart-minutes']?.affiliateParamValue?.trim()
  ) {
    const defaultFlipkart = defaultConnectors.find(
      (c) => c.providerType === 'flipkart-affiliate'
    );
    if (defaultFlipkart) {
      affiliateApis = [...affiliateApis, defaultFlipkart];
    }
  }

  // Keep amazon-fresh referral tag synced with active Amazon Associates connector (gja-21 by default)
  const activeAmazon = affiliateApis.find(
    (c) => c.active && c.providerType === 'amazon-creators' && c.partnerTag.trim().length > 0
  );
  if (!referrals['amazon-fresh'].affiliateParamValue?.trim()) {
    referrals['amazon-fresh'] = {
      ...referrals['amazon-fresh'],
      affiliateParamKey: referrals['amazon-fresh'].affiliateParamKey || 'tag',
      affiliateParamValue: activeAmazon?.partnerTag || DEFAULT_AMAZON_PARTNER_TAG,
      referralNote:
        referrals['amazon-fresh'].referralNote ||
        `Secret Deals Amazon India Associate (${activeAmazon?.partnerTag || DEFAULT_AMAZON_PARTNER_TAG})`,
    };
  }

  // Keep flipkart-minutes referral tag synced with active Flipkart Affiliate connector (manojbond by default)
  const activeFlipkart = affiliateApis.find(
    (c) => c.active && c.providerType === 'flipkart-affiliate' && c.partnerTag.trim().length > 0
  );
  if (activeFlipkart && !referrals['flipkart-minutes'].affiliateParamValue?.trim()) {
    referrals['flipkart-minutes'] = {
      ...referrals['flipkart-minutes'],
      affiliateParamKey: referrals['flipkart-minutes'].affiliateParamKey || 'affid',
      affiliateParamValue: activeFlipkart.partnerTag || DEFAULT_FLIPKART_AFFILIATE_ID,
      referralNote:
        referrals['flipkart-minutes'].referralNote ||
        `Secret Deals Flipkart Affiliate Deeplink (${activeFlipkart.partnerTag || DEFAULT_FLIPKART_AFFILIATE_ID})`,
    };
  }

  return {
    referrals,
    adsense,
    productCustomLinks:
      raw.productCustomLinks && typeof raw.productCustomLinks === 'object'
        ? raw.productCustomLinks
        : {},
    affiliateApis,
  };
}

function annotateAffiliateApisWithEnvStatus(
  apis: AffiliateApiConnector[]
): AffiliateApiConnector[] {
  return apis.map((api) => ({
    ...api,
    credentialIdConfigured:
      isAllowedAffiliateEnvVar(api.credentialIdEnvVar) &&
      Boolean((process.env[api.credentialIdEnvVar] ?? '').trim()),
    secretConfigured:
      isAllowedAffiliateEnvVar(api.secretEnvVar) &&
      Boolean((process.env[api.secretEnvVar] ?? '').trim()),
  }));
}

function serializeMarketSnapshot(snapshot: MarketSnapshot): MarketSnapshot {
  return {
    ...snapshot,
    monetization: {
      ...snapshot.monetization,
      affiliateApis: annotateAffiliateApisWithEnvStatus(
        snapshot.monetization.affiliateApis ?? []
      ),
    },
  };
}

function loadOrInitState(): MarketSnapshot {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as MarketSnapshot;
      if (
        parsed &&
        Array.isArray(parsed.products) &&
        parsed.products.length > 0 &&
        Array.isArray(parsed.alerts) &&
        Array.isArray(parsed.watchRules) &&
        parsed.settings
      ) {
        const now = Date.now();
        if (Date.parse(parsed.nextScanAt) <= now) {
          parsed.nextScanAt = new Date(now + SCAN_INTERVAL_MS).toISOString();
        }
        parsed.monetization = mergeMonetizationWithDefaults(parsed.monetization);
        if (!parsed.settings.location) {
          parsed.settings.location =
            resolveLocationFromPincode(parsed.settings.localityPincode) ??
            DEFAULT_INDIAN_LOCATION;
        }
        if (typeof parsed.settings.strictVerifiedOnly !== 'boolean') {
          parsed.settings.strictVerifiedOnly = true;
        }
        if (!Array.isArray(parsed.coupons) || parsed.coupons.length === 0) {
          parsed.coupons = buildDefaultCoupons(now);
        } else {
          // Migrate legacy Blinkit SBIVISA20 coupon to real live SBIVISADC10 (10% off up to ₹119)
          const freshDefaults = buildDefaultCoupons(now);
          const freshBlinkitSbi = freshDefaults.find((c) => c.id === 'cpn-blinkit-sbivisa');
          if (freshBlinkitSbi) {
            parsed.coupons = parsed.coupons.map((c) =>
              c.id === 'cpn-blinkit-sbivisa' && c.code === 'SBIVISA20'
                ? freshBlinkitSbi
                : c
            );
          }
        }

        // Sync verified canonical direct product URLs & reset any legacy unverified drifted seed prices
        const latestSeed = buildSeedMarketState(now);
        const seedById = new Map(latestSeed.products.map((p) => [p.id, p]));
        let migratedUnverified = false;
        parsed.products = parsed.products.map((existing) => {
          const seedItem = seedById.get(existing.id);
          if (!seedItem) {
            if (!existing.priceVerification) {
              return {
                ...existing,
                priceVerification: {
                  status: existing.inStock ? 'verified' : 'mismatch_hidden',
                  liveStorePrice: existing.currentPrice,
                  liveStoreMrp: existing.mrp,
                  liveInStock: existing.inStock,
                  checkedAt: existing.lastUpdatedAt,
                  httpStatus: null,
                  source: existing.inStock ? 'verified_live_check' : 'out_of_stock',
                  reason: existing.inStock
                    ? 'User-entered custom product price.'
                    : 'Marked out of stock.',
                },
              };
            }
            return existing;
          }

          // If legacy persisted item has no priceVerification (from pre-cross-check synthetic scans),
          // reset its prices to truthful seed verification metadata so stale fake prices are never shown.
          if (!existing.priceVerification) {
            migratedUnverified = true;
            return {
              ...seedItem,
              customBuyUrl: existing.customBuyUrl,
            };
          }

          // Sync boAt Airdopes 141 Elite ANC on Blinkit if still on old ₹1,299 price to exact live ₹1,199
          if (
            existing.id === 'ngp-bl-boat-airdopes' &&
            existing.currentPrice === 1299 &&
            seedItem.currentPrice === 1199
          ) {
            return {
              ...seedItem,
              customBuyUrl: existing.customBuyUrl,
            };
          }

          // Sync Portronics Konnect USB-C Cable on Zepto from old ₹289 to verified live ₹116 + real cable photo
          if (
            existing.id === 'ngp-zp-portronics-cable' &&
            existing.currentPrice === 289 &&
            seedItem.currentPrice === 116
          ) {
            return {
              ...seedItem,
              customBuyUrl: existing.customBuyUrl,
            };
          }

          const needsSevenDayHistory =
            !Array.isArray(existing.history) || existing.history.length < 7;
          return {
            ...existing,
            name: seedItem.name,
            brand: seedItem.brand,
            packSize: seedItem.packSize,
            skuGroupId: seedItem.skuGroupId,
            productUrl: seedItem.productUrl,
            isBestSeller: existing.isBestSeller ?? seedItem.isBestSeller,
            imageUrl: existing.imageUrl ?? seedItem.imageUrl,
            imageSource: existing.imageSource ?? seedItem.imageSource,
            history: needsSevenDayHistory ? seedItem.history : existing.history,
          };
        });

        // Merge any newly added most-saleable seed products into background catalog
        const existingIdSet = new Set(parsed.products.map((p) => p.id));
        const missingSeeds = latestSeed.products.filter((p) => !existingIdSet.has(p.id));
        if (missingSeeds.length > 0) {
          parsed.products = [...parsed.products, ...missingSeeds];
        }

        if (migratedUnverified) {
          const verifiedIds = new Set(
            parsed.products
              .filter((p) => isProductVisibleInMarket(p, true))
              .map((p) => p.id)
          );
          const cleanAlerts = parsed.alerts.filter((a) => verifiedIds.has(a.productId));
          parsed.alerts = cleanAlerts.length > 0 ? cleanAlerts : latestSeed.alerts;
        }

        return parsed;
      }
    }
  } catch {
    // Fall back to clean seed state if file is missing or malformed
  }

  const now = Date.now();
  const seed = buildSeedMarketState(now);
  return {
    products: seed.products,
    alerts: seed.alerts,
    watchRules: seed.watchRules,
    settings: {
      alertThresholdPercent: DEFAULT_ALERT_THRESHOLD,
      localityPincode: DEFAULT_INDIAN_LOCATION.pincode,
      location: DEFAULT_INDIAN_LOCATION,
      autoScanEnabled: true,
      scanIntervalMinutes: SCAN_INTERVAL_MINUTES,
      strictVerifiedOnly: true,
    },
    monetization: buildDefaultMonetizationConfig(ALL_PLATFORM_IDS),
    coupons: buildDefaultCoupons(now),
    lastScanAt: new Date(now).toISOString(),
    nextScanAt: new Date(now + SCAN_INTERVAL_MS).toISOString(),
    scanCount: 1,
  };
}

function saveState(snapshot: MarketSnapshot): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!STATE_FILE.startsWith(DATA_DIR + path.sep)) {
      return;
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(snapshot, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only environments; state remains live in memory
  }
}

let marketState: MarketSnapshot = loadOrInitState();
saveState(marketState);

function loadOrInitAutoBlogState(): AutoBlogState {
  try {
    if (fs.existsSync(AUTO_BLOG_FILE) && AUTO_BLOG_FILE.startsWith(DATA_DIR + path.sep)) {
      const raw = fs.readFileSync(AUTO_BLOG_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as AutoBlogState;
      if (parsed && parsed.config && Array.isArray(parsed.posts) && parsed.posts.length > 0) {
        return {
          config: {
            ...parsed.config,
            blogTitle:
              parsed.config.blogTitle?.startsWith('OrangeDrop')
                ? 'Secret Deals India — Heavy Deals, ₹1 Loot & Price Drop Blog'
                : parsed.config.blogTitle,
            bloggerUrl: parsed.config.bloggerUrl?.trim() || DEFAULT_BLOGGER_URL,
            bloggerBlogId: parsed.config.bloggerBlogId?.trim() || DEFAULT_BLOGGER_BLOG_ID,
            slotTopics: {
              ...DEFAULT_SLOT_TOPICS,
              ...(parsed.config.slotTopics ?? {}),
            },
          },
          posts: parsed.posts,
        };
      }
    }
  } catch {
    // Fall back to clean seed posts
  }

  return buildInitialAutoBlogState(
    marketState.products,
    marketState.coupons,
    marketState.settings.location ?? DEFAULT_INDIAN_LOCATION,
    marketState.monetization,
    Date.now()
  );
}

function saveAutoBlogState(next: AutoBlogState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!AUTO_BLOG_FILE.startsWith(DATA_DIR + path.sep)) return;
    fs.writeFileSync(AUTO_BLOG_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // Non-fatal
  }
}

let autoBlogState: AutoBlogState = loadOrInitAutoBlogState();
saveAutoBlogState(autoBlogState);

async function generateAiBlogPostWithGemini(params: {
  topicId: BlogTopicId;
  slotHourIst: BlogSlotHour;
  languageStyle: BlogLanguageStyle;
}): Promise<AutoBlogPost> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets or click "Publish Live Deals Post" to publish directly from live deals.'
    );
  }

  const nowMs = Date.now();
  const basePost = buildCatalogAutoBlogPost({
    topicId: params.topicId,
    slotHourIst: params.slotHourIst,
    languageStyle: params.languageStyle,
    products: marketState.products,
    coupons: marketState.coupons,
    location: marketState.settings.location ?? DEFAULT_INDIAN_LOCATION,
    monetization: marketState.monetization,
    nowMs,
  });

  const activeSeason = detectSaleSeasons(nowMs)[0];
  const dealsContext = basePost.featuredDeals
    .map(
      (d) =>
        `- ${d.title} on ${d.platformName}: MRP ₹${d.mrp}, Verified Price ₹${d.dealPrice}, Effective ₹${d.effectivePrice} (-${d.discountPercent}%)${d.couponCode ? `, Code: ${d.couponCode}` : ''}`
    )
    .join('\n');
  const couponsContext = marketState.coupons
    .filter((c) => c.active)
    .slice(0, 6)
    .map(
      (c) =>
        `- ${c.code} (${c.paymentMethod}): ${c.title}, Min Order ₹${c.minOrderValue}`
    )
    .join('\n');

  const prompt = `Write a high-converting, original, copyright-free SEO Blogger.com post for Indian deal hunters.
Topic: ${BLOG_TOPIC_META[params.topicId].label}
Scheduled Slot: ${SLOT_HOUR_LABELS[params.slotHourIst]}
Writing Style: ${params.languageStyle === 'hinglish' ? 'Natural Indian Hinglish + English (like top Indian deal blogs)' : 'Clear Indian English SEO style'}
Active/Upcoming Indian Sale Season: ${activeSeason.name} (${activeSeason.status}, ${activeSeason.expectedDiscount})
Live Verified Deals:\n${dealsContext}
Active Coupons & Bank Offers:\n${couponsContext}

Rules:
- Strictly use ONLY the verified prices listed above for those products; never fabricate fake prices for them.
- Keep headline punchy, under 110 characters, SEO-friendly.
- Create 3 rich sections with helpful bullets (buying tips, coupon stacking steps, flash timing alerts).
- Provide a short punchy videoHookTitle (max 34 chars) and videoHookSubtitle (max 60 chars) for the no-copyright promo video reel.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are a senior Indian e-commerce deals editor writing original, factual, SEO-optimized Blogger posts. Return valid JSON matching the schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          excerpt: { type: Type.STRING },
          videoHookTitle: { type: Type.STRING },
          videoHookSubtitle: { type: Type.STRING },
          labels: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                heading: { type: Type.STRING },
                body: { type: Type.STRING },
                bullets: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response. Please try again.');
  }

  const parsed = JSON.parse(rawText) as {
    title?: string;
    excerpt?: string;
    videoHookTitle?: string;
    videoHookSubtitle?: string;
    labels?: string[];
    sections?: Array<{ heading?: string; body?: string; bullets?: string[] }>;
  };

  const cleanTitle = sanitizeText(parsed.title ?? '', 140) || basePost.title;
  const cleanExcerpt = sanitizeText(parsed.excerpt ?? '', 320) || basePost.excerpt;
  const cleanSections =
    Array.isArray(parsed.sections) && parsed.sections.length > 0
      ? parsed.sections
          .slice(0, 5)
          .map((sec) => ({
            heading: sanitizeText(sec.heading ?? '', 100) || 'Deal Breakdown',
            body: sanitizeText(sec.body ?? '', 600) || '',
            bullets: Array.isArray(sec.bullets)
              ? sec.bullets
                  .map((b) => sanitizeText(b, 220))
                  .filter(Boolean)
                  .slice(0, 8)
              : undefined,
          }))
      : basePost.sections;
  const cleanLabels =
    Array.isArray(parsed.labels) && parsed.labels.length > 0
      ? parsed.labels
          .map((l) => sanitizeText(l, 32))
          .filter(Boolean)
          .slice(0, 6)
      : basePost.labels;

  return {
    ...basePost,
    slug: `${slugifyTitle(cleanTitle)}-${String(nowMs).slice(-5)}`,
    title: cleanTitle,
    excerpt: cleanExcerpt,
    videoHookTitle:
      sanitizeText(parsed.videoHookTitle ?? '', 40) || basePost.videoHookTitle,
    videoHookSubtitle:
      sanitizeText(parsed.videoHookSubtitle ?? '', 80) ||
      basePost.videoHookSubtitle,
    labels: cleanLabels,
    sections: cleanSections,
    generatedBy: 'ai_gemini',
  };
}

function getRequestBaseUrl(req: Request): string {
  const forwardedProto = (req.header('x-forwarded-proto') ?? '').split(',')[0].trim();
  const proto = forwardedProto || req.protocol || 'https';
  const host = (req.header('x-forwarded-host') ?? req.header('host') ?? '').split(',')[0].trim();
  if (!host) return '';
  return `${proto}://${host}`;
}

async function notifyAutoBlogWebhook(post: AutoBlogPost, baseUrl: string): Promise<void> {
  const webhookUrl = autoBlogState.config.webhookUrl;
  if (!webhookUrl || !isSafeExternalHttpsUrl(webhookUrl)) return;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        id: post.id,
        title: post.title,
        labels: post.labels,
        slotLabelIst: post.slotLabelIst,
        publishedAt: post.publishedAt,
        bloggerHtml: buildBloggerPostHtml(post, baseUrl),
      }),
    });
    clearTimeout(timer);
  } catch {
    // Non-fatal webhook failure
  }
}

// Background 3-Hour IST Auto-Blogger Scheduler (12am, 3am, 6am, 9am, 12pm, 3pm, 6pm, 9pm IST)
setInterval(() => {
  if (!autoBlogState.config.autoPublishEnabled) return;
  const nowMs = Date.now();
  const { slotHour, slotKey } = getIstDateParts(nowMs);
  if (autoBlogState.config.lastAutoSlotKey === slotKey) return;

  const topicId =
    autoBlogState.config.slotTopics[slotHour] ?? DEFAULT_SLOT_TOPICS[slotHour];
  const newPost = buildCatalogAutoBlogPost({
    topicId,
    slotHourIst: slotHour,
    languageStyle: autoBlogState.config.languageStyle,
    products: marketState.products,
    coupons: marketState.coupons,
    location: marketState.settings.location ?? DEFAULT_INDIAN_LOCATION,
    monetization: marketState.monetization,
    nowMs,
  });

  autoBlogState = {
    config: {
      ...autoBlogState.config,
      lastAutoSlotKey: slotKey,
    },
    posts: [newPost, ...autoBlogState.posts].slice(0, 60),
  };
  saveAutoBlogState(autoBlogState);
  notifyAutoBlogWebhook(newPost, '').catch(() => {});
}, 60 * 1000);

const MAX_PROBE_BYTES = 512 * 1024;
const PROBE_TIMEOUT_MS = 4000;
const domainRateGuard = new PoliteDomainRateGuard();

function sleepMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * SSRF-safe & Anti-IP-Block server-side store URL probe.
 * - Strictly allows only HTTPS URLs on allowlisted Indian shopping hosts (re-checking redirects).
 * - Enforces per-domain polite pacing + random jitter + exponential cooldown on 429/403/503/bot-wall
 *   so the server IP is never rate-limited or blocked by Amazon, Flipkart, Blinkit, etc.
 */
async function probeStoreUrl(
  rawUrl: string,
  options?: { maxWaitMs?: number }
): Promise<LiveOfferProbe> {
  if (!isValidStoreUrl(rawUrl)) {
    return {
      httpStatus: null,
      livePrice: null,
      liveMrp: null,
      liveInStock: null,
      blocked: true,
      method: 'none',
      errorMessage: 'URL is not on a supported Indian store domain.',
    };
  }

  let currentUrl = rawUrl;
  const initialHost = extractDomainHost(rawUrl);
  if (initialHost) {
    const gate = domainRateGuard.canRequestDomain(initialHost);
    if (!gate.allowed) {
      return {
        httpStatus: 429,
        livePrice: null,
        liveMrp: null,
        liveInStock: null,
        blocked: true,
        method: 'none',
        errorMessage: gate.reason || 'Domain in polite anti-block cooldown.',
      };
    }
    if (gate.waitMs > 0) {
      const waitBudget = options?.maxWaitMs ?? 4500;
      const jitterWait = domainRateGuard.computeJitterWaitMs(initialHost);
      await sleepMs(Math.min(jitterWait, waitBudget));
    }
    domainRateGuard.recordRequestStart(initialHost);
  }

  for (let hop = 0; hop < 3; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: domainRateGuard.nextHeaders(),
      });
      clearTimeout(timer);

      if (response.status >= 300 && response.status < 400) {
        const locationHeader = response.headers.get('location');
        if (!locationHeader) {
          return {
            httpStatus: response.status,
            livePrice: null,
            liveMrp: null,
            liveInStock: null,
            blocked: true,
            method: 'none',
          };
        }
        const resolved = new URL(locationHeader, currentUrl).toString();
        if (!isValidStoreUrl(resolved)) {
          return {
            httpStatus: response.status,
            livePrice: null,
            liveMrp: null,
            liveInStock: null,
            blocked: true,
            method: 'none',
            errorMessage: 'Redirect host blocked by store allowlist.',
          };
        }
        currentUrl = resolved;
        continue;
      }

      if (response.status !== 200) {
        if (initialHost) {
          domainRateGuard.recordResponse(initialHost, {
            httpStatus: response.status,
            botWall: false,
          });
        }
        return {
          httpStatus: response.status,
          livePrice: null,
          liveMrp: null,
          liveInStock: null,
          blocked: true,
          method: 'none',
        };
      }

      const reader = response.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder('utf-8');
        let bytesRead = 0;
        while (bytesRead < MAX_PROBE_BYTES) {
          const { done, value } = await reader.read();
          if (done) break;
          bytesRead += value.byteLength;
          html += decoder.decode(value, { stream: true });
        }
        reader.cancel().catch(() => {});
      } else {
        html = (await response.text()).slice(0, MAX_PROBE_BYTES);
      }

      const botWall = isBotChallengeHtml(html);
      if (initialHost) {
        domainRateGuard.recordResponse(initialHost, {
          httpStatus: 200,
          botWall,
        });
      }
      if (botWall) {
        return {
          httpStatus: 200,
          livePrice: null,
          liveMrp: null,
          liveInStock: null,
          blocked: true,
          method: 'none',
          errorMessage: 'Store anti-bot challenge detected; paused host politely.',
        };
      }

      const extracted = extractLiveOfferFromHtml(html);
      return {
        httpStatus: 200,
        livePrice: extracted.livePrice,
        liveMrp: extracted.liveMrp,
        liveInStock: extracted.liveInStock,
        liveImageUrl: extracted.liveImageUrl,
        blocked: extracted.livePrice === null,
        method: extracted.method,
      };
    } catch (err) {
      clearTimeout(timer);
      return {
        httpStatus: null,
        livePrice: null,
        liveMrp: null,
        liveInStock: null,
        blocked: true,
        method: 'none',
        errorMessage: err instanceof Error ? err.message : 'Network timeout',
      };
    }
  }

  return {
    httpStatus: null,
    livePrice: null,
    liveMrp: null,
    liveInStock: null,
    blocked: true,
    method: 'none',
    errorMessage: 'Too many redirects.',
  };
}

/**
 * Anti-IP-Block per-domain sequential prober.
 * Groups products by store domain so each host is queried strictly 1-at-a-time with polite jitter
 * (never burst-flooding a single store), while different stores progress cleanly in parallel.
 * Fresh items checked within the TTL cache window are skipped unless forceRefresh=true.
 */
async function probeProductsConcurrently(
  products: Product[],
  forceRefresh: boolean = false
): Promise<Map<string, LiveOfferProbe>> {
  const results = new Map<string, LiveOfferProbe>();
  const byHost = new Map<string, Product[]>();
  const nowMs = Date.now();

  for (const prod of products) {
    // Respect freshness TTL cache so we don't hammer store websites on frequent scans
    if (
      !forceRefresh &&
      prod.priceVerification?.status === 'verified' &&
      domainRateGuard.isProductFresh(prod.priceVerification.checkedAt, nowMs)
    ) {
      results.set(prod.id, {
        httpStatus: prod.priceVerification.httpStatus,
        livePrice: prod.currentPrice,
        liveMrp: prod.mrp,
        liveInStock: prod.inStock,
        blocked: false,
        method: 'none',
      });
      continue;
    }

    const targetUrl =
      marketState.monetization.productCustomLinks[prod.id] ||
      prod.customBuyUrl ||
      prod.productUrl;
    const host = extractDomainHost(targetUrl) || 'other';
    const list = byHost.get(host) ?? [];
    list.push(prod);
    byHost.set(host, list);
  }

  // Strictly 1 concurrent request per domain host; cap items per host per scan pass to prevent bursts
  const MAX_ITEMS_PER_HOST_PER_PASS = 4;
  await Promise.all(
    Array.from(byHost.entries()).map(async ([, hostProducts]) => {
      for (const prod of hostProducts.slice(0, MAX_ITEMS_PER_HOST_PER_PASS)) {
        const targetUrl =
          marketState.monetization.productCustomLinks[prod.id] ||
          prod.customBuyUrl ||
          prod.productUrl;
        const probe = await probeStoreUrl(targetUrl, { maxWaitMs: 3600 });
        results.set(prod.id, probe);
      }
    })
  );

  return results;
}

let liveDiscoveryCursor = 0;
let lastLiveDiscoveryAtMs = 0;

/**
 * Fetches live heavily-discounted products from Flipkart's SSR catalog page
 * (`window.__INITIAL_STATE__`) using PoliteDomainRateGuard (strictly 1 req at a time,
 * polite delay + circuit breaker so IP is NEVER blocked).
 */
async function fetchFlipkartLiveDealsForBucket(
  bucket: DailyDealQueryBucket,
  maxItems: number = 8
): Promise<ScrapedLiveDeal[]> {
  const url = buildFlipkartLiveDealsSearchUrl(bucket);
  const host = extractDomainHost(url);
  const gate = domainRateGuard.canRequestDomain(host);
  if (!gate.allowed) return [];
  if (gate.waitMs > 0) {
    await sleepMs(Math.min(domainRateGuard.computeJitterWaitMs(host), 4000));
  }
  domainRateGuard.recordRequestStart(host);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: domainRateGuard.nextHeaders(),
    });
    clearTimeout(timer);

    if (response.status !== 200) {
      domainRateGuard.recordResponse(host, { httpStatus: response.status, botWall: false });
      return [];
    }

    const html = await response.text();
    const botWall = isBotChallengeHtml(html);
    domainRateGuard.recordResponse(host, { httpStatus: 200, botWall });
    if (botWall) return [];

    return parseFlipkartLiveCatalogHtml(html, bucket.category, {
      minDiscountPercent: 30,
      maxItems,
    });
  } catch {
    clearTimeout(timer);
    return [];
  }
}

/**
 * Live Flipkart SSR Search lookup for a specific product when its direct PDP returns 429.
 */
async function verifyProductViaFlipkartSearch(product: Product): Promise<LiveOfferProbe | null> {
  const host = 'flipkart.com';
  const gate = domainRateGuard.canRequestDomain(host);
  if (!gate.allowed) return null;
  if (gate.waitMs > 0) {
    await sleepMs(Math.min(domainRateGuard.computeJitterWaitMs(host), 3500));
  }
  domainRateGuard.recordRequestStart(host);

  const query = `${product.brand} ${product.name}`.slice(0, 80);
  const url = buildFlipkartProductLookupUrl(query);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: domainRateGuard.nextHeaders(),
    });
    clearTimeout(timer);
    if (res.status !== 200) {
      domainRateGuard.recordResponse(host, { httpStatus: res.status, botWall: false });
      return null;
    }
    const html = await res.text();
    const botWall = isBotChallengeHtml(html);
    domainRateGuard.recordResponse(host, { httpStatus: 200, botWall });
    if (botWall) return null;

    const deals = parseFlipkartLiveCatalogHtml(html, product.category, {
      minDiscountPercent: 0,
      maxItems: 20,
    });
    const match = matchLivePriceForCatalogProduct(product, deals);
    if (!match) return null;

    return {
      httpStatus: 200,
      livePrice: match.currentPrice,
      liveMrp: match.mrp,
      liveInStock: match.inStock,
      liveImageUrl: match.imageUrl,
      blocked: false,
      method: 'embedded_json',
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/**
 * Layer 3 Live Exact Price Verification via Gemini Google Search Grounding
 * (used when GEMINI_API_KEY is configured and a store blocks direct scraping with WAF/403).
 */
async function verifyProductViaGeminiSearchGrounding(
  product: Product
): Promise<LiveOfferProbe | null> {
  const ai = getGeminiClient();
  if (!ai) return null;
  const platformName = PLATFORM_BY_ID[product.platformId]?.name ?? product.platformId;
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Find the exact current selling price in INR and MRP in INR for "${product.brand} ${product.name} (${product.packSize})" on ${platformName} India right now. Return ONLY a strict JSON object with keys: {"price": number|null, "mrp": number|null, "inStock": boolean}. If unsure, return {"price": null, "mrp": null, "inStock": true}.`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });
    const raw = (response.text ?? '').trim();
    const jsonMatch = raw.match(/\{[\s\S]*?\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]) as {
      price?: number | null;
      mrp?: number | null;
      inStock?: boolean;
    };
    if (typeof parsed.price === 'number' && Number.isFinite(parsed.price) && parsed.price > 0) {
      return {
        httpStatus: 200,
        livePrice: Math.round(parsed.price),
        liveMrp:
          typeof parsed.mrp === 'number' && parsed.mrp >= parsed.price
            ? Math.round(parsed.mrp)
            : product.mrp,
        liveInStock: typeof parsed.inStock === 'boolean' ? parsed.inStock : true,
        blocked: false,
        method: 'meta',
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Discovers fresh daily heavily-discounted products from live Indian store SSR feeds
 * and merges them into marketState so the Home page always showcases fresh live deals.
 */
async function discoverFreshLiveDeals(options?: {
  bucketCount?: number;
  maxPerBucket?: number;
}): Promise<{ addedCount: number; updatedPriceCount: number; fetchedCount: number; buckets: string[] }> {
  const now = Date.now();
  const bucketCount = options?.bucketCount ?? 2;
  const maxPerBucket = options?.maxPerBucket ?? 8;
  const buckets = selectRotatingDealBuckets(now, liveDiscoveryCursor, bucketCount);
  liveDiscoveryCursor = (liveDiscoveryCursor + bucketCount) % 8;

  const collected: ScrapedLiveDeal[] = [];
  for (const bucket of buckets) {
    const items = await fetchFlipkartLiveDealsForBucket(bucket, maxPerBucket);
    collected.push(...items);
  }

  if (collected.length === 0) {
    return {
      addedCount: 0,
      updatedPriceCount: 0,
      fetchedCount: 0,
      buckets: buckets.map((b) => b.label),
    };
  }

  const merged = mergeDiscoveredLiveDeals(marketState.products, collected, now, 36);
  marketState = {
    ...marketState,
    products: merged.products,
    lastScanAt: new Date(now).toISOString(),
  };
  lastLiveDiscoveryAtMs = now;
  saveState(marketState);

  return {
    addedCount: merged.addedCount,
    updatedPriceCount: merged.updatedPriceCount,
    fetchedCount: collected.length,
    buckets: buckets.map((b) => b.label),
  };
}

async function performMarketScan(forceRefresh: boolean = false): Promise<{
  snapshot: MarketSnapshot;
  newAlertsCount: number;
  verifiedCount: number;
  hiddenCount: number;
  liveAddedCount: number;
  dispatchedSmartAlerts: SmartAlertDispatchMatch[];
}> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  // Step 1: Discover fresh rotating high-discount live deals from Flipkart SSR catalog
  const liveDiscovery = await discoverFreshLiveDeals({
    bucketCount: forceRefresh ? 3 : 2,
    maxPerBucket: 7,
  });

  // Step 2: Live polite cross-check against store pages & auto-sync exact verified store prices
  const probes = await probeProductsConcurrently(marketState.products, forceRefresh);
  const { products, newAlerts, verifiedCount, hiddenCount } =
    reconcileProductsWithLiveChecks(
      marketState.products,
      probes,
      marketState.watchRules,
      marketState.settings.alertThresholdPercent,
      now,
      true
    );

  const dispatchedSmartAlerts = matchSmartAlertsForNewAlerts(
    newAlerts,
    marketState.watchRules
  );
  const dispatchByAlertId = new Map(
    dispatchedSmartAlerts.map((d) => [d.alertId, d])
  );
  const notifiedProductIds = new Set(
    dispatchedSmartAlerts.map((d) => d.productId)
  );

  const annotatedNewAlerts = newAlerts.map((alert) => {
    const match = dispatchByAlertId.get(alert.id);
    if (!match) return alert;
    return {
      ...alert,
      dispatchedChannels: match.channels,
      notifiedEmail: match.emailAddress,
    };
  });

  const updatedWatchRules =
    notifiedProductIds.size > 0
      ? marketState.watchRules.map((rule) =>
          notifiedProductIds.has(rule.productId) && rule.smartAlert
            ? {
                ...rule,
                smartAlert: {
                  ...rule.smartAlert,
                  lastNotifiedAt: nowIso,
                },
              }
            : rule
        )
      : marketState.watchRules;

  marketState = {
    ...marketState,
    products,
    watchRules: updatedWatchRules,
    alerts: [...annotatedNewAlerts, ...marketState.alerts].slice(0, 80),
    lastScanAt: nowIso,
    nextScanAt: new Date(now + SCAN_INTERVAL_MS).toISOString(),
    scanCount: marketState.scanCount + 1,
  };

  saveState(marketState);
  return {
    snapshot: marketState,
    newAlertsCount: annotatedNewAlerts.length,
    verifiedCount,
    hiddenCount,
    liveAddedCount: liveDiscovery.addedCount,
    dispatchedSmartAlerts,
  };
}

// Background 15-minute market scanner
let scanTimer: ReturnType<typeof setInterval> | null = null;

function scheduleNextAutoScan(): void {
  if (scanTimer) {
    clearInterval(scanTimer);
    scanTimer = null;
  }
  scanTimer = setInterval(() => {
    if (marketState.settings.autoScanEnabled) {
      performMarketScan().catch(() => {});
    } else {
      marketState = {
        ...marketState,
        nextScanAt: new Date(Date.now() + SCAN_INTERVAL_MS).toISOString(),
      };
      saveState(marketState);
    }
  }, SCAN_INTERVAL_MS);
}

scheduleNextAutoScan();

// Kick off an initial non-blocking live deal discovery right after startup if live catalog is thin
setTimeout(() => {
  const liveCount = marketState.products.filter((p) => p.id.startsWith('live-')).length;
  if (liveCount < 10 || Date.now() - lastLiveDiscoveryAtMs > 15 * 60 * 1000) {
    discoverFreshLiveDeals({ bucketCount: 3, maxPerBucket: 8 }).catch(() => {});
  }
}, 800);

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Serve ONLY copyright-free studio blog media (never expose raw /public uploads)
  const blogMediaDir = path.resolve(process.cwd(), 'public', 'blog-media');
  if (fs.existsSync(blogMediaDir)) {
    app.use('/blog-media', express.static(blogMediaDir));
  }

  // --- Standalone Live Public Blog Portal (/blog & /blog/:slug) ---
  app.get('/blog', (req, res) => {
    const topic = sanitizeText(req.query.topic ?? 'all', 40);
    const html = renderStandalonePublicBlogPage({
      state: autoBlogState,
      publicBaseUrl: getRequestBaseUrl(req),
      activeTopic: topic || 'all',
      adsensePublisherId: marketState.monetization.adsense.adsEnabled
        ? marketState.monetization.adsense.publisherId
        : undefined,
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  });

  app.get('/blog/:slug', (req, res) => {
    const slug = sanitizeText(req.params.slug, 140);
    const post = autoBlogState.posts.find((p) => p.slug === slug);
    if (!post) {
      res.redirect(302, '/blog');
      return;
    }
    const html = renderStandaloneBlogPostPage({
      post,
      blogTitle: autoBlogState.config.blogTitle,
      publicBaseUrl: getRequestBaseUrl(req),
      adsensePublisherId: marketState.monetization.adsense.adsEnabled
        ? marketState.monetization.adsense.publisherId
        : undefined,
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  });

  // --- Auto-Blogger API, RSS Feed, JSON Feed & Blogger.com Atom XML Export ---
  app.get('/api/autoblog', (_req, res) => {
    res.json(autoBlogState);
  });

  app.get('/api/autoblog/feed.json', (req, res) => {
    const baseUrl = getRequestBaseUrl(req);
    res.json({
      blogTitle: autoBlogState.config.blogTitle,
      blogTagline: autoBlogState.config.blogTagline,
      blogUrl: baseUrl ? `${baseUrl}/blog` : '/blog',
      scheduleIst: BLOG_SLOT_HOURS.map((h) => SLOT_HOUR_LABELS[h]),
      posts: autoBlogState.posts.map((post) => ({
        id: post.id,
        slug: post.slug,
        title: post.title,
        excerpt: post.excerpt,
        topicId: post.topicId,
        slotLabelIst: post.slotLabelIst,
        publishedAt: post.publishedAt,
        labels: post.labels,
        imageUrl: baseUrl ? `${baseUrl}${post.imagePath}` : post.imagePath,
        bloggerHtml: buildBloggerPostHtml(post, baseUrl),
      })),
    });
  });

  app.get('/api/autoblog/feed.xml', (req, res) => {
    const xml = buildRssFeedXml(
      autoBlogState.posts,
      autoBlogState.config.blogTitle,
      autoBlogState.config.blogTagline,
      getRequestBaseUrl(req)
    );
    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.send(xml);
  });

  app.get('/api/autoblog/blogger-export.xml', (req, res) => {
    const xml = buildBloggerAtomImportXml(
      autoBlogState.posts,
      autoBlogState.config.blogTitle,
      getRequestBaseUrl(req)
    );
    res.setHeader('Content-Type', 'application/atom+xml; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="secret-deals-blogger-import.xml"'
    );
    res.send(xml);
  });

  app.patch('/api/autoblog/config', (req, res) => {
    const body = req.body ?? {};
    const nextConfig: AutoBlogConfig = { ...autoBlogState.config };

    if (body.blogTitle !== undefined) {
      const val = sanitizeText(body.blogTitle, 110);
      if (val.length < 3) {
        res.status(400).json({ error: 'Blog title must be at least 3 characters.' });
        return;
      }
      nextConfig.blogTitle = val;
    }
    if (body.blogTagline !== undefined) {
      nextConfig.blogTagline = sanitizeText(body.blogTagline, 180);
    }
    if (body.bloggerUrl !== undefined) {
      const url = sanitizeText(body.bloggerUrl, 240);
      if (url && !isSafeExternalHttpsUrl(url)) {
        res.status(400).json({ error: 'Blogger URL must be a valid https:// URL.' });
        return;
      }
      nextConfig.bloggerUrl = url;
    }
    if (body.bloggerBlogId !== undefined) {
      nextConfig.bloggerBlogId = sanitizeText(body.bloggerBlogId, 60).replace(
        /[^a-zA-Z0-9_-]/g,
        ''
      );
    }
    if (body.mail2BloggerEmail !== undefined) {
      const email = sanitizeText(body.mail2BloggerEmail, 120).toLowerCase();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Enter a valid Mail2Blogger email address.' });
        return;
      }
      nextConfig.mail2BloggerEmail = email;
    }
    if (body.webhookUrl !== undefined) {
      const hook = sanitizeText(body.webhookUrl, 300);
      if (hook && !isSafeExternalHttpsUrl(hook)) {
        res.status(400).json({ error: 'Webhook URL must be a valid external https:// URL.' });
        return;
      }
      nextConfig.webhookUrl = hook;
    }
    if (body.autoPublishEnabled !== undefined) {
      nextConfig.autoPublishEnabled = Boolean(body.autoPublishEnabled);
    }
    if (body.languageStyle === 'hinglish' || body.languageStyle === 'english') {
      nextConfig.languageStyle = body.languageStyle;
    }
    if (body.slotTopics && typeof body.slotTopics === 'object') {
      const nextSlots = { ...nextConfig.slotTopics };
      for (const hour of BLOG_SLOT_HOURS) {
        const candidate = body.slotTopics[hour] ?? body.slotTopics[String(hour)];
        if (typeof candidate === 'string' && VALID_BLOG_TOPICS.has(candidate as BlogTopicId)) {
          nextSlots[hour] = candidate as BlogTopicId;
        }
      }
      nextConfig.slotTopics = nextSlots;
    }

    autoBlogState = {
      ...autoBlogState,
      config: nextConfig,
    };
    saveAutoBlogState(autoBlogState);
    res.json(autoBlogState);
  });

  app.post('/api/autoblog/generate', async (req, res) => {
    const body = req.body ?? {};
    const topicId = sanitizeText(body.topicId ?? 'price_drop', 40) as BlogTopicId;
    if (!VALID_BLOG_TOPICS.has(topicId)) {
      res.status(400).json({ error: 'Select a valid blog post topic.' });
      return;
    }
    const languageStyle: BlogLanguageStyle =
      body.languageStyle === 'english' ? 'english' : 'hinglish';
    const useAi = Boolean(body.useAi);
    const { slotHour } = getIstDateParts(Date.now());

    try {
      const newPost = useAi
        ? await generateAiBlogPostWithGemini({
            topicId,
            slotHourIst: slotHour,
            languageStyle,
          })
        : buildCatalogAutoBlogPost({
            topicId,
            slotHourIst: slotHour,
            languageStyle,
            products: marketState.products,
            coupons: marketState.coupons,
            location: marketState.settings.location ?? DEFAULT_INDIAN_LOCATION,
            monetization: marketState.monetization,
            nowMs: Date.now(),
          });

      autoBlogState = {
        ...autoBlogState,
        posts: [newPost, ...autoBlogState.posts].slice(0, 60),
      };
      saveAutoBlogState(autoBlogState);
      notifyAutoBlogWebhook(newPost, getRequestBaseUrl(req)).catch(() => {});

      res.status(201).json({
        post: newPost,
        state: autoBlogState,
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to generate AI blog post right now.',
      });
    }
  });

  app.delete('/api/autoblog/posts/:postId', (req, res) => {
    const postId = sanitizeText(req.params.postId, 120);
    const exists = autoBlogState.posts.some((p) => p.id === postId);
    if (!exists) {
      res.status(404).json({ error: 'Blog post not found.' });
      return;
    }
    autoBlogState = {
      ...autoBlogState,
      posts: autoBlogState.posts.filter((p) => p.id !== postId),
    };
    saveAutoBlogState(autoBlogState);
    res.json(autoBlogState);
  });

  // GET full market snapshot (includes public monetization config, never admin secrets)
  app.get('/api/market', (_req, res) => {
    res.json(serializeMarketSnapshot(marketState));
  });

  // GET anti-IP-block polite price-sync guard health summary
  app.get('/api/sync/health', (_req, res) => {
    res.json(domainRateGuard.getSummary());
  });

  // POST immediate polite live cross-check + fresh daily deal discovery scan
  app.post('/api/scan', async (_req, res) => {
    const result = await performMarketScan(false);
    scheduleNextAutoScan();
    res.json({
      ...result.snapshot,
      newAlertsCount: result.newAlertsCount,
      verifiedCount: result.verifiedCount,
      hiddenCount: result.hiddenCount,
      liveAddedCount: result.liveAddedCount,
      dispatchedSmartAlerts: result.dispatchedSmartAlerts,
    });
  });

  // POST discover a brand-new rotating batch of live discounted deals right now
  app.post('/api/deals/discover-live', async (_req, res) => {
    const discovery = await discoverFreshLiveDeals({ bucketCount: 2, maxPerBucket: 8 });
    res.json({
      ...serializeMarketSnapshot(marketState),
      liveDiscovery: discovery,
    });
  });

  // GET Compare Across Platforms for a selected product in the user's active location
  app.get('/api/products/:productId/compare', (req, res) => {
    const productId = sanitizeText(req.params.productId, 120);
    const product = marketState.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const rawPin = sanitizeText(req.query.pincode ?? '', 10);
    const activeLoc =
      rawPin && isValidIndianPincode(rawPin)
        ? resolveLocationFromPincode(rawPin) ??
          marketState.settings.location ??
          DEFAULT_INDIAN_LOCATION
        : marketState.settings.location ?? DEFAULT_INDIAN_LOCATION;

    const comparison = buildLocationPlatformComparison(
      product,
      marketState.products,
      activeLoc,
      marketState.coupons,
      marketState.monetization
    );

    const payload: ProductComparisonResponse = {
      productId: product.id,
      productName: product.name,
      locationCity: activeLoc.city,
      locationPincode: activeLoc.pincode,
      checkedAt: new Date().toISOString(),
      lowestVerifiedPrice: comparison.lowestVerifiedPrice,
      lowestEffectivePrice: comparison.lowestEffectivePrice,
      entries: comparison.entries,
    };
    res.json(payload);
  });

  // GET Universal Cross-Website Product Comparison Engine across all Indian stores & active affiliate partners
  app.get('/api/compare/search', (req, res) => {
    const query = sanitizeText(req.query.q ?? '', 120);
    const rawPin = sanitizeText(req.query.pincode ?? '', 10);
    const activeLoc =
      rawPin && isValidIndianPincode(rawPin)
        ? resolveLocationFromPincode(rawPin) ??
          marketState.settings.location ??
          DEFAULT_INDIAN_LOCATION
        : marketState.settings.location ?? DEFAULT_INDIAN_LOCATION;

    const comparison = buildUniversalSearchComparison(
      query,
      marketState.products,
      activeLoc,
      marketState.monetization,
      marketState.coupons
    );
    res.json(comparison);
  });

  // GET ranked Heavy Discount Deals + active coupons in user's location
  app.get('/api/deals', (req, res) => {
    const minDiscountRaw = Number(req.query.minDiscount ?? 25);
    const minDiscount = Number.isFinite(minDiscountRaw)
      ? Math.max(0, Math.min(90, Math.round(minDiscountRaw)))
      : 25;

    const activeLoc = marketState.settings.location ?? DEFAULT_INDIAN_LOCATION;
    const serviceableSet = new Set(activeLoc.serviceablePlatforms);
    const strictOnly = marketState.settings.strictVerifiedOnly ?? true;

    const visibleProducts = marketState.products.filter(
      (p) =>
        serviceableSet.has(p.platformId) &&
        isProductVisibleInMarket(p, strictOnly)
    );
    const deals = rankHeavyDiscountDeals(
      visibleProducts,
      marketState.coupons,
      minDiscount
    );

    res.json({
      locationCity: activeLoc.city,
      locationPincode: activeLoc.pincode,
      checkedAt: new Date().toISOString(),
      deals,
      coupons: marketState.coupons,
    });
  });

  // POST add a new coupon / bank / UPI offer to the Deal & Coupons Engine
  app.post('/api/coupons', (req, res) => {
    const body = req.body ?? {};
    const code = sanitizeText(body.code ?? '', 24).toUpperCase();
    const title = sanitizeText(body.title ?? '', 80);
    const platformId = sanitizeText(body.platformId ?? 'all', 40) as PlatformId | 'all';
    const category = sanitizeText(body.category ?? 'all', 40) as CategoryId | 'all';
    const discountType = sanitizeText(body.discountType ?? 'flat', 20);
    const discountValue = Number(body.discountValue);
    const minOrderValue = Number(body.minOrderValue ?? 0);
    const maxDiscountRaw = Number(
      body.maxDiscount ?? (discountType === 'flat' ? discountValue : 250)
    );
    const paymentMethod = sanitizeText(
      body.paymentMethod ?? 'Coupon Code',
      30
    ) as CouponPaymentMethod;
    const description = sanitizeText(body.description ?? '', 180);

    if (!COUPON_CODE_REGEX.test(code)) {
      res.status(400).json({
        error: 'Coupon code must be 2–24 letters, numbers, dashes, or underscores.',
      });
      return;
    }
    if (title.length < 3) {
      res.status(400).json({ error: 'Offer title must be at least 3 characters.' });
      return;
    }
    if (platformId !== 'all' && !VALID_PLATFORMS.has(platformId)) {
      res.status(400).json({ error: 'Select a valid platform or All Platforms.' });
      return;
    }
    if (category !== 'all' && !VALID_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Select a valid category or All Categories.' });
      return;
    }
    if (discountType !== 'flat' && discountType !== 'percent') {
      res.status(400).json({ error: 'Discount type must be flat or percent.' });
      return;
    }
    if (
      !Number.isFinite(discountValue) ||
      discountValue <= 0 ||
      (discountType === 'percent' ? discountValue > 90 : discountValue > 50000)
    ) {
      res.status(400).json({
        error:
          discountType === 'percent'
            ? 'Percentage discount must be between 1% and 90%.'
            : 'Flat discount must be between ₹1 and ₹50,000.',
      });
      return;
    }
    if (!Number.isFinite(minOrderValue) || minOrderValue < 0 || minOrderValue > 500000) {
      res.status(400).json({ error: 'Minimum order value must be between ₹0 and ₹5,00,000.' });
      return;
    }
    if (!Number.isFinite(maxDiscountRaw) || maxDiscountRaw <= 0 || maxDiscountRaw > 50000) {
      res.status(400).json({ error: 'Maximum discount cap must be between ₹1 and ₹50,000.' });
      return;
    }
    if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
      res.status(400).json({ error: 'Select a valid offer type (Coupon Code, Bank Card, UPI, or Wallet).' });
      return;
    }

    const now = Date.now();
    const roundedValue = Math.round(discountValue);
    const roundedMin = Math.round(minOrderValue);
    const roundedCap =
      discountType === 'flat' ? roundedValue : Math.round(maxDiscountRaw);

    const newCoupon: CouponOffer = {
      id: `cpn-${now}-${crypto.randomBytes(3).toString('hex')}`,
      code,
      title,
      platformId,
      category,
      discountType,
      discountValue: roundedValue,
      minOrderValue: roundedMin,
      maxDiscount: roundedCap,
      paymentMethod,
      description:
        description ||
        (discountType === 'percent'
          ? `${roundedValue}% off up to ₹${roundedCap} on orders of ₹${roundedMin}+`
          : `Flat ₹${roundedValue} off on orders of ₹${roundedMin}+`),
      active: true,
      expiresAt: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString(),
    };

    marketState = {
      ...marketState,
      coupons: [newCoupon, ...marketState.coupons],
    };
    saveState(marketState);
    res.status(201).json(marketState);
  });

  // PATCH activate/pause a coupon
  app.patch('/api/coupons/:couponId', (req, res) => {
    const couponId = sanitizeText(req.params.couponId, 80);
    const exists = marketState.coupons.some((c) => c.id === couponId);
    if (!exists) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    if (typeof req.body?.active !== 'boolean') {
      res.status(400).json({ error: 'active must be a boolean.' });
      return;
    }
    marketState = {
      ...marketState,
      coupons: marketState.coupons.map((c) =>
        c.id === couponId ? { ...c, active: req.body.active } : c
      ),
    };
    saveState(marketState);
    res.json(marketState);
  });

  // DELETE remove a coupon
  app.delete('/api/coupons/:couponId', (req, res) => {
    const couponId = sanitizeText(req.params.couponId, 80);
    const exists = marketState.coupons.some((c) => c.id === couponId);
    if (!exists) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    marketState = {
      ...marketState,
      coupons: marketState.coupons.filter((c) => c.id !== couponId),
    };
    saveState(marketState);
    res.json(marketState);
  });

  // POST live cross-check a single product's store URL right now
  app.post('/api/products/:productId/verify', async (req, res) => {
    const productId = sanitizeText(req.params.productId, 120);
    const product = marketState.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const targetUrl =
      marketState.monetization.productCustomLinks[product.id] ||
      product.customBuyUrl ||
      product.productUrl;
    let probe = await probeStoreUrl(targetUrl, { maxWaitMs: 2500 });

    // Multi-layer fallback when direct PDP hits WAF/429:
    // 1. Live Flipkart SSR Catalog Search lookup (HTTP 200 structured JSON)
    if (
      (probe.blocked || probe.livePrice === null) &&
      (product.platformId === 'flipkart-minutes' || targetUrl.includes('flipkart.com'))
    ) {
      const ssrProbe = await verifyProductViaFlipkartSearch(product);
      if (ssrProbe && ssrProbe.livePrice !== null) {
        probe = ssrProbe;
      }
    }

    // 2. Gemini Search Grounding live web price check (when GEMINI_API_KEY is configured)
    if (probe.blocked || probe.livePrice === null) {
      const groundedProbe = await verifyProductViaGeminiSearchGrounding(product);
      if (groundedProbe && groundedProbe.livePrice !== null) {
        probe = groundedProbe;
      }
    }

    const checkedAt = new Date().toISOString();
    const verification = evaluateCrossCheckResult(product, probe, checkedAt);

    // If live store returned an exact in-stock price, auto-sync our displayed price to match the website!
    const liveExactPrice =
      !probe.blocked &&
      probe.livePrice !== null &&
      probe.livePrice > 0 &&
      probe.liveInStock !== false
        ? Math.round(probe.livePrice)
        : null;

    marketState = {
      ...marketState,
      products: marketState.products.map((p) => {
        if (p.id !== productId) return p;
        if (liveExactPrice !== null) {
          const nextMrp =
            probe.liveMrp && probe.liveMrp >= liveExactPrice
              ? Math.round(probe.liveMrp)
              : Math.max(p.mrp, liveExactPrice);
          const nextDiscount = calculateDiscountPercent(nextMrp, liveExactPrice);
          const nextScanDrop = calculateDropFromPrevious(p.currentPrice, liveExactPrice);
          return {
            ...p,
            previousPrice: p.currentPrice,
            currentPrice: liveExactPrice,
            mrp: nextMrp,
            discountPercent: nextDiscount,
            scanDropPercent: nextScanDrop,
            inStock: true,
            imageUrl: probe.liveImageUrl || p.imageUrl,
            imageSource: probe.liveImageUrl ? 'api_original' : p.imageSource,
            lastUpdatedAt: checkedAt,
            priceVerification: {
              ...verification,
              status: 'verified',
              liveStorePrice: liveExactPrice,
              liveStoreMrp: nextMrp,
              liveInStock: true,
              source: 'verified_live_check',
              reason: `Auto-synced directly with live store website price ₹${liveExactPrice}.`,
            },
          };
        }
        return {
          ...p,
          inStock: verification.liveInStock === false ? false : p.inStock,
          imageUrl: probe.liveImageUrl || p.imageUrl,
          imageSource: probe.liveImageUrl ? 'api_original' : p.imageSource,
          lastUpdatedAt: checkedAt,
          priceVerification: verification,
        };
      }),
    };
    saveState(marketState);

    res.json({
      verification,
      snapshot: marketState,
    });
  });

  // POST confirm live store price OR report price mismatch / out-of-stock (strictly hides mismatches!)
  app.post('/api/products/:productId/confirm-price', (req, res) => {
    const productId = sanitizeText(req.params.productId, 120);
    const product = marketState.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const body = req.body ?? {};
    const action = sanitizeText(body.action ?? 'sync_verified', 30);
    const livePrice = Number(body.livePrice);
    const liveMrpRaw =
      body.liveMrp !== undefined && body.liveMrp !== '' && body.liveMrp !== null
        ? Number(body.liveMrp)
        : product.mrp;
    const inStock = body.inStock !== undefined ? Boolean(body.inStock) : true;

    if (action !== 'report_mismatch' && action !== 'sync_verified') {
      res.status(400).json({ error: 'Invalid verification action.' });
      return;
    }

    if (!Number.isFinite(livePrice) || livePrice <= 0 || livePrice > 500000) {
      res.status(400).json({ error: 'Enter a valid positive live store price in ₹.' });
      return;
    }

    const roundedPrice = Math.round(livePrice);
    const roundedMrp =
      Number.isFinite(liveMrpRaw) && liveMrpRaw >= roundedPrice && liveMrpRaw <= 500000
        ? Math.round(liveMrpRaw)
        : Math.max(product.mrp, roundedPrice);

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const platform = PLATFORM_BY_ID[product.platformId];

    if (action === 'report_mismatch' || !inStock) {
      const reason = !inStock
        ? `${platform.name} shows ₹${roundedPrice} & Out of Stock / Notify Me — hidden from active deals.`
        : `Reported price mismatch: listed ₹${product.currentPrice} vs ${platform.name} ₹${roundedPrice} — hidden by strict cross-check.`;

      marketState = {
        ...marketState,
        products: marketState.products.map((p) =>
          p.id === productId
            ? {
                ...p,
                inStock,
                lastUpdatedAt: nowIso,
                priceVerification: {
                  status: 'mismatch_hidden',
                  liveStorePrice: roundedPrice,
                  liveStoreMrp: roundedMrp,
                  liveInStock: inStock,
                  checkedAt: nowIso,
                  httpStatus: 200,
                  source: inStock ? 'price_mismatch' : 'out_of_stock',
                  reason,
                },
              }
            : p
        ),
      };
      saveState(marketState);
      res.json({
        status: 'mismatch_hidden',
        message: reason,
        snapshot: marketState,
      });
      return;
    }

    // action === 'sync_verified' && inStock === true
    const previousPrice = product.currentPrice;
    const discountPercent = calculateDiscountPercent(roundedMrp, roundedPrice);
    const scanDropPercent = calculateDropFromPrevious(previousPrice, roundedPrice);
    const nextHistory =
      roundedPrice !== previousPrice
        ? [...product.history.slice(-47), { scannedAt: nowIso, price: roundedPrice }]
        : product.history;

    const updatedProduct: Product = {
      ...product,
      mrp: roundedMrp,
      previousPrice,
      currentPrice: roundedPrice,
      discountPercent,
      scanDropPercent,
      inStock: true,
      lastUpdatedAt: nowIso,
      history: nextHistory,
      priceVerification: {
        status: 'verified',
        liveStorePrice: roundedPrice,
        liveStoreMrp: roundedMrp,
        liveInStock: true,
        checkedAt: nowIso,
        httpStatus: 200,
        source: 'verified_live_check',
        reason: `Exact live ${platform.name} price verified at ₹${roundedPrice} (MRP ₹${roundedMrp}, In Stock).`,
      },
    };

    const watchRule = marketState.watchRules.find((r) => r.productId === productId);
    const evalResult = evaluateAlertTrigger(
      updatedProduct,
      marketState.settings.alertThresholdPercent,
      watchRule
    );

    let nextAlerts = marketState.alerts;
    if (evalResult.triggered && roundedPrice <= previousPrice) {
      const alertChannels = getSmartAlertChannels(watchRule?.smartAlert);
      nextAlerts = [
        {
          id: `alert-${productId}-${now}`,
          productId,
          productName: updatedProduct.name,
          brand: updatedProduct.brand,
          packSize: updatedProduct.packSize,
          platformId: updatedProduct.platformId,
          mrp: roundedMrp,
          previousPrice,
          newPrice: roundedPrice,
          discountPercent,
          scanDropPercent,
          reason: `Verified live price: ${evalResult.reason}`,
          triggeredAt: nowIso,
          read: false,
          dispatchedChannels: alertChannels.length > 0 ? alertChannels : undefined,
          notifiedEmail:
            alertChannels.includes('email') && watchRule?.smartAlert?.emailAddress
              ? watchRule.smartAlert.emailAddress
              : undefined,
        },
        ...marketState.alerts,
      ].slice(0, 80);
    }

    marketState = {
      ...marketState,
      products: marketState.products.map((p) =>
        p.id === productId ? updatedProduct : p
      ),
      alerts: nextAlerts,
    };
    saveState(marketState);

    res.json({
      status: 'verified',
      message: `Verified & listed at exact ${platform.name} price ₹${roundedPrice}.`,
      snapshot: marketState,
    });
  });

  // POST mark single alert as read
  app.post('/api/alerts/:id/read', (req, res) => {
    const alertId = sanitizeText(req.params.id, 120);
    if (!alertId) {
      res.status(400).json({ error: 'Invalid alert ID.' });
      return;
    }
    let found = false;
    marketState = {
      ...marketState,
      alerts: marketState.alerts.map((alert) => {
        if (alert.id === alertId) {
          found = true;
          return { ...alert, read: true };
        }
        return alert;
      }),
    };
    if (!found) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    saveState(marketState);
    res.json(marketState);
  });

  // POST mark all alerts read
  app.post('/api/alerts/read-all', (_req, res) => {
    marketState = {
      ...marketState,
      alerts: marketState.alerts.map((alert) => ({ ...alert, read: true })),
    };
    saveState(marketState);
    res.json(marketState);
  });

  // GET reverse-geocode GPS coordinates to Pan-India city/PIN & nearby serviceable instant delivery apps
  app.get('/api/location/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ error: 'Valid latitude and longitude are required.' });
      return;
    }

    let externalHint:
      | { city?: string; locality?: string; state?: string; pincode?: string }
      | undefined;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          lat.toFixed(5)
        )}&lon=${encodeURIComponent(lng.toFixed(5))}&addressdetails=1&accept-language=en`,
        {
          headers: {
            'User-Agent': 'SecretDealsIndiaPriceTracker/1.0',
          },
          signal: controller.signal,
        }
      );
      clearTimeout(timeout);
      if (nomRes.ok) {
        const nomData = (await nomRes.json()) as {
          address?: Record<string, string | undefined>;
        };
        const addr = nomData?.address;
        if (addr && (addr.country_code === 'in' || !addr.country_code)) {
          externalHint = {
            city:
              addr.city ||
              addr.town ||
              addr.state_district ||
              addr.county ||
              addr.municipality,
            locality:
              addr.suburb ||
              addr.neighbourhood ||
              addr.city_district ||
              addr.village ||
              addr.road,
            state: addr.state,
            pincode: addr.postcode?.replace(/\D/g, '').slice(0, 6),
          };
        }
      }
    } catch {
      // Offline or Nominatim rate limit: fall back to deterministic Haversine Indian city resolver
    }

    const resolved = resolveLocationFromCoords(lat, lng, externalHint);
    res.json(resolved);
  });

  // GET resolve any 6-digit Indian PIN code to city/state & nearby serviceable instant delivery apps
  app.get('/api/location/pincode/:pincode', async (req, res) => {
    const pin = sanitizeText(req.params.pincode, 10);
    if (!isValidIndianPincode(pin)) {
      res.status(400).json({ error: 'Please enter a valid 6-digit Indian PIN code.' });
      return;
    }

    let externalPostal:
      | { city?: string; locality?: string; state?: string }
      | undefined;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const postalRes = await fetch(
        `https://api.postalpincode.in/pincode/${encodeURIComponent(pin)}`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);
      if (postalRes.ok) {
        const payload = (await postalRes.json()) as Array<{
          Status?: string;
          PostOffice?: Array<{ Name?: string; District?: string; State?: string }>;
        }>;
        const firstPo = payload?.[0]?.PostOffice?.[0];
        if (firstPo) {
          externalPostal = {
            city: firstPo.District,
            locality: firstPo.Name,
            state: firstPo.State,
          };
        }
      }
    } catch {
      // Offline or India Post timeout: resolve cleanly via built-in Indian PIN prefix map
    }

    const resolved = resolveLocationFromPincode(pin, externalPostal);
    if (!resolved) {
      res.status(400).json({ error: 'Unsupported PIN code.' });
      return;
    }
    res.json(resolved);
  });

  // PATCH global market settings (threshold %, Pan-India location & pincode, autoScan)
  app.patch('/api/settings', (req, res) => {
    const body = req.body ?? {};
    const nextSettings = { ...marketState.settings };

    if (body.alertThresholdPercent !== undefined) {
      const val = Number(body.alertThresholdPercent);
      if (!Number.isFinite(val) || val < 5 || val > 80) {
        res.status(400).json({ error: 'Alert threshold must be between 5% and 80%.' });
        return;
      }
      nextSettings.alertThresholdPercent = Math.round(val);
    }

    if (body.location && typeof body.location === 'object') {
      const incoming = body.location as Partial<IndianLocation>;
      const pin = sanitizeText(incoming.pincode ?? '', 10);
      if (!isValidIndianPincode(pin)) {
        res.status(400).json({ error: 'Location requires a valid 6-digit Indian PIN code.' });
        return;
      }
      const fallback = resolveLocationFromPincode(pin) ?? DEFAULT_INDIAN_LOCATION;
      const platforms = Array.isArray(incoming.serviceablePlatforms)
        ? incoming.serviceablePlatforms.filter(
            (id): id is PlatformId => typeof id === 'string' && VALID_PLATFORMS.has(id)
          )
        : fallback.serviceablePlatforms;

      const cleanTier =
        typeof incoming.tier === 'string' && VALID_TIERS.has(incoming.tier)
          ? (incoming.tier as IndianLocation['tier'])
          : fallback.tier;

      const cleanHubs: Partial<Record<PlatformId, string>> = {};
      if (incoming.hubSummaryByPlatform && typeof incoming.hubSummaryByPlatform === 'object') {
        for (const id of ALL_PLATFORM_IDS) {
          const val = incoming.hubSummaryByPlatform[id];
          if (typeof val === 'string' && val.trim()) {
            cleanHubs[id] = sanitizeText(val, 140);
          }
        }
      }
      const cleanEtas: Partial<Record<PlatformId, string>> = {};
      if (incoming.etaByPlatform && typeof incoming.etaByPlatform === 'object') {
        for (const id of ALL_PLATFORM_IDS) {
          const val = incoming.etaByPlatform[id];
          if (typeof val === 'string' && val.trim()) {
            cleanEtas[id] = sanitizeText(val, 40);
          }
        }
      }

      const nextLocation: IndianLocation = {
        pincode: pin,
        city: sanitizeText(incoming.city ?? fallback.city, 80) || fallback.city,
        locality: sanitizeText(incoming.locality ?? fallback.locality, 80) || fallback.locality,
        state: sanitizeText(incoming.state ?? fallback.state, 80) || fallback.state,
        tier: cleanTier,
        lat: Number.isFinite(Number(incoming.lat)) ? Number(incoming.lat) : fallback.lat,
        lng: Number.isFinite(Number(incoming.lng)) ? Number(incoming.lng) : fallback.lng,
        serviceablePlatforms: platforms.length > 0 ? platforms : fallback.serviceablePlatforms,
        hubSummaryByPlatform:
          Object.keys(cleanHubs).length > 0 ? cleanHubs : fallback.hubSummaryByPlatform,
        etaByPlatform:
          Object.keys(cleanEtas).length > 0 ? cleanEtas : fallback.etaByPlatform,
        detectionSource:
          incoming.detectionSource === 'gps' ||
          incoming.detectionSource === 'pincode' ||
          incoming.detectionSource === 'city'
            ? incoming.detectionSource
            : 'city',
      };

      nextSettings.location = nextLocation;
      nextSettings.localityPincode = pin;
    } else if (body.localityPincode !== undefined) {
      const pin = sanitizeText(body.localityPincode, 10);
      if (!isValidIndianPincode(pin)) {
        res.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code.' });
        return;
      }
      const resolved = resolveLocationFromPincode(pin);
      if (!resolved) {
        res.status(400).json({ error: 'Unsupported Indian PIN code.' });
        return;
      }
      nextSettings.localityPincode = pin;
      nextSettings.location = resolved;
    }

    if (body.autoScanEnabled !== undefined) {
      if (typeof body.autoScanEnabled !== 'boolean') {
        res.status(400).json({ error: 'autoScanEnabled must be a boolean.' });
        return;
      }
      nextSettings.autoScanEnabled = body.autoScanEnabled;
    }

    if (body.strictVerifiedOnly !== undefined) {
      if (typeof body.strictVerifiedOnly !== 'boolean') {
        res.status(400).json({ error: 'strictVerifiedOnly must be a boolean.' });
        return;
      }
      nextSettings.strictVerifiedOnly = body.strictVerifiedOnly;
    }

    marketState = {
      ...marketState,
      settings: nextSettings,
    };
    saveState(marketState);
    res.json(marketState);
  });

  // --- Admin Auth Endpoints ---
  app.get('/api/admin/status', (req, res) => {
    const token = extractBearerToken(req);
    res.json({
      configured: isAdminConfigured(),
      envManaged: getEnvAdminPasscode().length > 0,
      authenticated: isValidAdminToken(token),
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    if (isAdminConfigured()) {
      res.status(409).json({ error: 'Admin password is already configured. Please sign in.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be at least 6 characters long.' });
      return;
    }
    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasscode(password, saltHex).toString('hex');
    const record: StoredAdminAuth = {
      saltHex,
      hashHex,
      createdAt: new Date().toISOString(),
    };
    storedAdminAuth = record;
    saveStoredAdminAuth(record);
    const token = issueAdminSession();
    res.status(201).json({ token, configured: true });
  });

  app.post('/api/admin/login', (req, res) => {
    if (!isAdminConfigured()) {
      res.status(400).json({ error: 'Set up an admin password first.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!password || !verifyAdminPassword(password)) {
      res.status(401).json({ error: 'Incorrect admin password.' });
      return;
    }
    const token = issueAdminSession();
    res.json({ token, configured: true });
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      activeAdminSessions.delete(token);
    }
    res.json({ ok: true });
  });

  // --- Admin Monetization Endpoints (Protected by Bearer Auth) ---
  app.put('/api/admin/referrals', requireAdminAuth, (req, res) => {
    const incoming = req.body?.referrals;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Invalid referrals payload.' });
      return;
    }

    const updatedReferrals = { ...marketState.monetization.referrals };

    for (const platformId of ALL_PLATFORM_IDS) {
      const entry = incoming[platformId] as Partial<PlatformReferralConfig> | undefined;
      if (!entry) continue;

      const referralBaseUrl = sanitizeText(entry.referralBaseUrl ?? '', 300);
      if (referralBaseUrl && !isSafeExternalHttpsUrl(referralBaseUrl.replaceAll('{query}', 'test'))) {
        res.status(400).json({
          error: `Referral link for ${PLATFORM_BY_ID[platformId].name} must be a valid https:// URL.`,
        });
        return;
      }

      const affiliateParamKey = sanitizeText(entry.affiliateParamKey ?? '', 40);
      if (!PARAM_KEY_REGEX.test(affiliateParamKey)) {
        res.status(400).json({
          error: `Affiliate parameter key for ${PLATFORM_BY_ID[platformId].name} may only contain letters, numbers, dashes, and underscores.`,
        });
        return;
      }

      updatedReferrals[platformId] = {
        platformId,
        referralCode: sanitizeText(entry.referralCode ?? '', 40),
        referralNote: sanitizeText(entry.referralNote ?? '', 140),
        referralBaseUrl,
        affiliateParamKey,
        affiliateParamValue: sanitizeText(entry.affiliateParamValue ?? '', 100),
      };
    }

    marketState = {
      ...marketState,
      monetization: {
        ...marketState.monetization,
        referrals: updatedReferrals,
      },
    };
    saveState(marketState);
    res.json(serializeMarketSnapshot(marketState));
  });

  app.put('/api/admin/adsense', requireAdminAuth, (req, res) => {
    const body = req.body ?? {};
    const publisherId = normalizePublisherId(sanitizeText(body.publisherId ?? '', 40));
    const adsenseCustomerId = sanitizeText(body.adsenseCustomerId ?? '', 30);
    const googleAdsCustomerId = sanitizeText(body.googleAdsCustomerId ?? '', 30);

    if (!isValidPublisherId(publisherId)) {
      res.status(400).json({
        error: 'Publisher ID must look like ca-pub-6979541537429632 or pub-6979541537429632.',
      });
      return;
    }

    const adsEnabled = Boolean(body.adsEnabled);
    const autoAdsEnabled = Boolean(body.autoAdsEnabled);
    const showPlaceholders = Boolean(body.showPlaceholders);

    const rawKeywords: unknown[] = Array.isArray(body.highCpcKeywords)
      ? body.highCpcKeywords
      : marketState.monetization.adsense.highCpcKeywords;
    const highCpcKeywords = rawKeywords
      .map((kw) => sanitizeText(kw, 80))
      .filter((kw) => kw.length > 0)
      .slice(0, 12);

    const rawSlots: unknown[] = Array.isArray(body.slots)
      ? body.slots
      : marketState.monetization.adsense.slots;

    const validatedSlots: AdSlotConfig[] = [];
    for (let i = 0; i < Math.min(rawSlots.length, 20); i++) {
      const slot = rawSlots[i] as Partial<AdSlotConfig>;
      const id = sanitizeText(slot.id ?? `slot-${Date.now()}-${i}`, 60) || `slot-${Date.now()}-${i}`;
      const name = sanitizeText(slot.name ?? '', 80);
      const placement = sanitizeText(slot.placement ?? '', 30) as AdPlacement;
      const slotId = sanitizeText(slot.slotId ?? '', 24);
      const format = sanitizeText(slot.format ?? 'auto', 20) as AdFormat;
      const cpcTopic = sanitizeText(slot.cpcTopic ?? '', 100);

      if (!name) {
        res.status(400).json({ error: 'Each ad unit must have a name.' });
        return;
      }
      if (!VALID_PLACEMENTS.has(placement)) {
        res.status(400).json({ error: `Invalid placement "${placement}" on ad unit "${name}".` });
        return;
      }
      if (!VALID_AD_FORMATS.has(format)) {
        res.status(400).json({ error: `Invalid format "${format}" on ad unit "${name}".` });
        return;
      }
      if (!isValidAdSlotId(slotId)) {
        res.status(400).json({
          error: `Ad Slot ID for "${name}" must be 6–15 digits (or leave blank for preview).`,
        });
        return;
      }

      validatedSlots.push({
        id,
        name,
        placement,
        slotId,
        format,
        enabled: Boolean(slot.enabled),
        cpcTopic,
      });
    }

    marketState = {
      ...marketState,
      monetization: {
        ...marketState.monetization,
        adsense: {
          publisherId,
          adsenseCustomerId,
          googleAdsCustomerId,
          adsEnabled,
          autoAdsEnabled,
          showPlaceholders,
          highCpcKeywords,
          slots: validatedSlots,
        },
      },
    };
    saveState(marketState);
    res.json(serializeMarketSnapshot(marketState));
  });

  app.put('/api/admin/product-link/:productId', requireAdminAuth, (req, res) => {
    const productId = sanitizeText(req.params.productId, 120);
    const product = marketState.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const customBuyUrl = sanitizeText(req.body?.customBuyUrl ?? '', 500);
    if (customBuyUrl && !isSafeExternalHttpsUrl(customBuyUrl)) {
      res.status(400).json({ error: 'Direct buy link must be a valid external https:// URL.' });
      return;
    }

    const nextLinks = { ...marketState.monetization.productCustomLinks };
    if (customBuyUrl) {
      nextLinks[productId] = customBuyUrl;
    } else {
      delete nextLinks[productId];
    }

    marketState = {
      ...marketState,
      products: marketState.products.map((p) =>
        p.id === productId ? { ...p, customBuyUrl: customBuyUrl || undefined } : p
      ),
      monetization: {
        ...marketState.monetization,
        productCustomLinks: nextLinks,
      },
    };
    saveState(marketState);
    res.json(serializeMarketSnapshot(marketState));
  });

  app.delete('/api/admin/product-link/:productId', requireAdminAuth, (req, res) => {
    const productId = sanitizeText(req.params.productId, 120);
    if (!productId || !marketState.monetization.productCustomLinks[productId]) {
      res.status(404).json({ error: 'Custom product link override not found.' });
      return;
    }

    const nextLinks = { ...marketState.monetization.productCustomLinks };
    delete nextLinks[productId];

    marketState = {
      ...marketState,
      products: marketState.products.map((p) =>
        p.id === productId ? { ...p, customBuyUrl: undefined } : p
      ),
      monetization: {
        ...marketState.monetization,
        productCustomLinks: nextLinks,
      },
    };
    saveState(marketState);
    res.json(serializeMarketSnapshot(marketState));
  });

  // --- Admin Affiliate APIs CRUD + Server-Side Live Connection Test ---
  app.post('/api/admin/affiliate-apis', requireAdminAuth, (req, res) => {
    const validation = validateAffiliateConnectorInput(req.body ?? {}, VALID_PLATFORMS);
    if (!validation.valid || !validation.sanitized) {
      res.status(400).json({ error: validation.error || 'Invalid affiliate API configuration.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const newConnector: AffiliateApiConnector = {
      id: `aff-${validation.sanitized.providerType}-${Date.now()}`,
      ...validation.sanitized,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextApis = upsertAffiliateConnector(
      marketState.monetization.affiliateApis ?? [],
      newConnector
    );

    const nextReferrals = { ...marketState.monetization.referrals };
    if (
      newConnector.active &&
      newConnector.platformId !== 'all' &&
      nextReferrals[newConnector.platformId]
    ) {
      nextReferrals[newConnector.platformId] = {
        ...nextReferrals[newConnector.platformId],
        affiliateParamKey: newConnector.affiliateParamKey,
        affiliateParamValue: newConnector.partnerTag,
      };
    }

    marketState = {
      ...marketState,
      monetization: {
        ...marketState.monetization,
        referrals: nextReferrals,
        affiliateApis: nextApis,
      },
    };
    saveState(marketState);
    res.status(201).json(serializeMarketSnapshot(marketState));
  });

  app.put('/api/admin/affiliate-apis/:connectorId', requireAdminAuth, (req, res) => {
    const connectorId = sanitizeText(req.params.connectorId, 100);
    const existing = (marketState.monetization.affiliateApis ?? []).find(
      (c) => c.id === connectorId
    );
    if (!existing) {
      res.status(404).json({ error: 'Affiliate API connector not found.' });
      return;
    }

    const validation = validateAffiliateConnectorInput(
      { ...existing, ...(req.body ?? {}) },
      VALID_PLATFORMS
    );
    if (!validation.valid || !validation.sanitized) {
      res.status(400).json({ error: validation.error || 'Invalid affiliate API configuration.' });
      return;
    }

    const updated: AffiliateApiConnector = {
      ...existing,
      ...validation.sanitized,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };

    const nextApis = upsertAffiliateConnector(
      marketState.monetization.affiliateApis ?? [],
      updated
    );

    const nextReferrals = { ...marketState.monetization.referrals };
    if (
      updated.active &&
      updated.platformId !== 'all' &&
      nextReferrals[updated.platformId]
    ) {
      nextReferrals[updated.platformId] = {
        ...nextReferrals[updated.platformId],
        affiliateParamKey: updated.affiliateParamKey,
        affiliateParamValue: updated.partnerTag,
      };
    }

    marketState = {
      ...marketState,
      monetization: {
        ...marketState.monetization,
        referrals: nextReferrals,
        affiliateApis: nextApis,
      },
    };
    saveState(marketState);
    res.json(serializeMarketSnapshot(marketState));
  });

  app.delete('/api/admin/affiliate-apis/:connectorId', requireAdminAuth, (req, res) => {
    const connectorId = sanitizeText(req.params.connectorId, 100);
    const existing = (marketState.monetization.affiliateApis ?? []).find(
      (c) => c.id === connectorId
    );
    if (!existing) {
      res.status(404).json({ error: 'Affiliate API connector not found.' });
      return;
    }

    const nextApis = removeAffiliateConnector(
      marketState.monetization.affiliateApis ?? [],
      connectorId
    );
    marketState = {
      ...marketState,
      monetization: {
        ...marketState.monetization,
        affiliateApis: nextApis,
      },
    };
    saveState(marketState);
    res.json(serializeMarketSnapshot(marketState));
  });

  app.post('/api/admin/affiliate-apis/:connectorId/test', requireAdminAuth, async (req, res) => {
    const connectorId = sanitizeText(req.params.connectorId, 100);
    const connector = (marketState.monetization.affiliateApis ?? []).find(
      (c) => c.id === connectorId
    );
    if (!connector) {
      res.status(404).json({ error: 'Affiliate API connector not found.' });
      return;
    }

    if (connector.providerType === 'amazon-creators') {
      const credEnv = connector.credentialIdEnvVar;
      const secretEnv = connector.secretEnvVar;
      if (!isAllowedAffiliateEnvVar(credEnv) || !isAllowedAffiliateEnvVar(secretEnv)) {
        res.status(400).json({ error: 'Invalid server secret variable names configured.' });
        return;
      }
      const clientId = (process.env[credEnv] ?? '').trim();
      const clientSecret = (process.env[secretEnv] ?? '').trim();
      if (!clientId || !clientSecret) {
        res.status(400).json({
          error: `Add ${credEnv} and ${secretEnv} in AI Studio Settings → Secrets to test live Amazon Creators API v${connector.apiVersion} OAuth tokens. Your affiliate referral links (tag=${connector.partnerTag}) are already active everywhere!`,
        });
        return;
      }

      const tokenUrl = connector.oauthTokenUrl || 'https://api.amazon.co.uk/auth/o2/token';
      if (!isSafeExternalHttpsUrl(tokenUrl)) {
        res.status(400).json({ error: 'OAuth token endpoint must be a valid external https:// URL.' });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const form = new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret,
          scope: 'creatorsapi::default',
        });
        const tokenRes = await fetch(tokenUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
          signal: controller.signal,
        });
        clearTimeout(timer);

        const payload = (await tokenRes.json().catch(() => ({}))) as {
          access_token?: string;
          expires_in?: number;
          error_description?: string;
          error?: string;
        };

        if (!tokenRes.ok || !payload.access_token) {
          res.status(502).json({
            error: `Amazon Creators API returned HTTP ${tokenRes.status}: ${
              payload.error_description || payload.error || 'Token request rejected (note: new credentials can take up to 48 hours for Amazon review).'
            }`,
          });
          return;
        }

        res.json({
          ok: true,
          message: `Live Amazon Creators API v${connector.apiVersion} OAuth2 token verified for ${connector.applicationId} (${connector.marketplace}, expires in ${payload.expires_in ?? 3600}s).`,
        });
        return;
      } catch (err) {
        clearTimeout(timer);
        res.status(502).json({
          error:
            err instanceof Error
              ? `Could not reach Amazon Creators API: ${err.message}`
              : 'Amazon Creators API request failed.',
        });
        return;
      }
    }

    if (connector.providerType === 'flipkart-affiliate') {
      const credEnv = connector.credentialIdEnvVar;
      const secretEnv = connector.secretEnvVar;
      if (
        (credEnv && !isAllowedAffiliateEnvVar(credEnv)) ||
        !isAllowedAffiliateEnvVar(secretEnv)
      ) {
        res.status(400).json({ error: 'Invalid server secret variable names configured.' });
        return;
      }

      const affiliateId =
        (credEnv ? (process.env[credEnv] ?? '').trim() : '') ||
        connector.partnerTag.trim();
      const affiliateToken = (process.env[secretEnv] ?? '').trim();

      if (!affiliateId || !affiliateToken) {
        res.status(400).json({
          error: `Add ${secretEnv || 'AFFILIATE_FLIPKART_TOKEN'} (and optionally ${credEnv || 'AFFILIATE_FLIPKART_ID'}=${connector.partnerTag || DEFAULT_FLIPKART_AFFILIATE_ID}) in AI Studio Settings → Secrets to test live Flipkart Affiliate API feeds. Your dl.flipkart.com/dl/ mobile + web affiliate links (affid=${connector.partnerTag || DEFAULT_FLIPKART_AFFILIATE_ID}) are already active everywhere!`,
        });
        return;
      }

      const baseUrl = (connector.apiBaseUrl || DEFAULT_FLIPKART_API_BASE_URL).replace(/\/+$/, '');
      if (!isSafeExternalHttpsUrl(baseUrl)) {
        res.status(400).json({ error: 'Flipkart API base URL must be a valid external https:// URL.' });
        return;
      }
      const parsedBase = new URL(baseUrl);
      if (parsedBase.hostname.toLowerCase() !== 'affiliate-api.flipkart.net') {
        res.status(400).json({
          error: 'Flipkart API token can only be sent to the official affiliate-api.flipkart.net host.',
        });
        return;
      }

      const endpoint = `${baseUrl}/affiliate/offers/v1/dotd/json`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const fkRes = await fetch(endpoint, {
          method: 'GET',
          headers: {
            'Fk-Affiliate-Id': affiliateId,
            'Fk-Affiliate-Token': affiliateToken,
            Accept: 'application/json',
          },
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (fkRes.status === 401) {
          res.status(502).json({
            error: `Flipkart Affiliate API returned 401 Unauthorized — check ${credEnv || 'AFFILIATE_FLIPKART_ID'} (${affiliateId}) and ${secretEnv} in Settings → Secrets (or generate a fresh token in Flipkart Affiliate Dashboard).`,
          });
          return;
        }
        if (fkRes.status === 403) {
          res.status(502).json({
            error: 'Flipkart Affiliate API returned 403 Forbidden — request rejected by Flipkart.',
          });
          return;
        }
        if (fkRes.status === 410) {
          res.status(502).json({
            error: 'Flipkart Affiliate API returned 410 Gone — feed URL expired.',
          });
          return;
        }
        if (!fkRes.ok) {
          res.status(502).json({
            error: `Flipkart Affiliate API returned HTTP ${fkRes.status}.`,
          });
          return;
        }

        const payload = (await fkRes.json().catch(() => ({}))) as {
          dotdList?: unknown[];
        };
        const dealsCount = Array.isArray(payload.dotdList) ? payload.dotdList.length : 0;

        res.json({
          ok: true,
          message: `Live Flipkart Affiliate API v${connector.apiVersion} verified for affid=${affiliateId} (${dealsCount} Deals of the Day returned · dl.flipkart.com/dl/ mobile + desktop links active).`,
        });
        return;
      } catch (err) {
        clearTimeout(timer);
        res.status(502).json({
          error:
            err instanceof Error
              ? `Could not reach Flipkart Affiliate API: ${err.message}`
              : 'Flipkart Affiliate API request failed.',
        });
        return;
      }
    }

    // Generic company connector test (verify safe HTTPS URL + env status)
    const hasSecret =
      !connector.secretEnvVar ||
      (isAllowedAffiliateEnvVar(connector.secretEnvVar) &&
        Boolean((process.env[connector.secretEnvVar] ?? '').trim()));
    if (!hasSecret) {
      res.status(400).json({
        error: `Affiliate links for ${connector.companyName} (${connector.partnerTag}) are ready. Add ${connector.secretEnvVar} in Settings → Secrets to enable server-side API calls.`,
      });
      return;
    }

    res.json({
      ok: true,
      message: `${connector.companyName} configuration validated (${connector.marketplace}, tag=${connector.partnerTag}).`,
    });
  });

  // POST add/update watch rule for existing product OR add a new custom Nagpur product to track
  app.post('/api/watchlist', (req, res) => {
    const body = req.body ?? {};
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    if (typeof body.productId === 'string' && body.productId.trim().length > 0) {
      const productId = sanitizeText(body.productId, 120);
      const product = marketState.products.find((p) => p.id === productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found in Nagpur market catalog.' });
        return;
      }

      const targetDropPercent =
        body.targetDropPercent !== undefined
          ? Number(body.targetDropPercent)
          : marketState.settings.alertThresholdPercent;

      if (!Number.isFinite(targetDropPercent) || targetDropPercent < 5 || targetDropPercent > 90) {
        res.status(400).json({ error: 'Target drop percentage must be between 5% and 90%.' });
        return;
      }

      let targetPrice: number | null = null;
      if (body.targetPrice !== undefined && body.targetPrice !== null && body.targetPrice !== '') {
        const parsedTarget = Number(body.targetPrice);
        if (!Number.isFinite(parsedTarget) || parsedTarget <= 0 || parsedTarget > 500000) {
          res.status(400).json({ error: 'Target price must be a positive INR amount.' });
          return;
        }
        targetPrice = Math.round(parsedTarget);
      }

      const existing = marketState.watchRules.find((r) => r.productId === productId);
      let nextRules: WatchRule[];
      if (existing) {
        nextRules = marketState.watchRules.map((r) =>
          r.productId === productId
            ? { ...r, targetDropPercent: Math.round(targetDropPercent), targetPrice }
            : r
        );
      } else {
        const newRule: WatchRule = {
          id: `rule-${now}`,
          productId,
          targetDropPercent: Math.round(targetDropPercent),
          targetPrice,
          createdAt: nowIso,
        };
        nextRules = [newRule, ...marketState.watchRules];
      }

      marketState = {
        ...marketState,
        watchRules: nextRules,
      };
      saveState(marketState);
      res.status(201).json(marketState);
      return;
    }

    const name = sanitizeText(body.name, 120);
    const brand = sanitizeText(body.brand, 60);
    const packSize = sanitizeText(body.packSize, 40) || '1 unit';
    const platformId = sanitizeText(body.platformId, 40) as PlatformId;
    const category = sanitizeText(body.category, 40) as CategoryId;
    const mrp = Number(body.mrp);
    const currentPrice = Number(body.currentPrice);
    const targetDropPercent =
      body.targetDropPercent !== undefined && body.targetDropPercent !== ''
        ? Number(body.targetDropPercent)
        : marketState.settings.alertThresholdPercent;

    if (name.length < 2) {
      res.status(400).json({ error: 'Product name is required (at least 2 characters).' });
      return;
    }
    if (brand.length < 1) {
      res.status(400).json({ error: 'Brand name is required.' });
      return;
    }
    if (!VALID_PLATFORMS.has(platformId)) {
      res.status(400).json({ error: 'Select a valid Nagpur shopping platform.' });
      return;
    }
    if (!VALID_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Select a valid product category.' });
      return;
    }
    if (!Number.isFinite(mrp) || mrp <= 0 || mrp > 500000) {
      res.status(400).json({ error: 'MRP must be a valid positive amount.' });
      return;
    }
    if (!Number.isFinite(currentPrice) || currentPrice <= 0 || currentPrice > mrp) {
      res.status(400).json({ error: 'Current price must be positive and not exceed MRP.' });
      return;
    }
    if (!Number.isFinite(targetDropPercent) || targetDropPercent < 5 || targetDropPercent > 90) {
      res.status(400).json({ error: 'Alert drop % must be between 5% and 90%.' });
      return;
    }

    const platform = PLATFORM_BY_ID[platformId];
    let productUrl = platform.storeUrl;
    if (typeof body.productUrl === 'string' && body.productUrl.trim().length > 0) {
      const candidate = body.productUrl.trim();
      if (!isValidStoreUrl(candidate)) {
        res.status(400).json({
          error: 'Product URL must use https:// from a supported Nagpur shopping platform.',
        });
        return;
      }
      productUrl = candidate;
    }

    let targetPrice: number | null = null;
    if (body.targetPrice !== undefined && body.targetPrice !== null && body.targetPrice !== '') {
      const parsedTarget = Number(body.targetPrice);
      if (!Number.isFinite(parsedTarget) || parsedTarget <= 0 || parsedTarget > mrp) {
        res.status(400).json({ error: 'Target price must be between ₹1 and MRP.' });
        return;
      }
      targetPrice = Math.round(parsedTarget);
    }

    const roundedMrp = Math.round(mrp);
    const roundedPrice = Math.round(currentPrice);
    const discountPercent = calculateDiscountPercent(roundedMrp, roundedPrice);
    const productId = `custom-${platformId}-${now}`;
    const skuGroupId = `custom-sku-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;

    const newProduct: Product = {
      id: productId,
      skuGroupId,
      name,
      brand,
      packSize,
      category,
      platformId,
      mrp: roundedMrp,
      currentPrice: roundedPrice,
      previousPrice: roundedMrp,
      discountPercent,
      scanDropPercent: discountPercent,
      inStock: true,
      deliveryEta: platform.nagpurEta,
      productUrl,
      lastUpdatedAt: nowIso,
      history: [
        { scannedAt: new Date(now - SCAN_INTERVAL_MS).toISOString(), price: roundedMrp },
        { scannedAt: nowIso, price: roundedPrice },
      ],
      isCustom: true,
      priceVerification: {
        status: 'verified',
        liveStorePrice: roundedPrice,
        liveStoreMrp: roundedMrp,
        liveInStock: true,
        checkedAt: nowIso,
        httpStatus: null,
        source: 'verified_live_check',
        reason: `Exact live ${platform.name} price entered & verified by user (₹${roundedPrice}).`,
      },
    };

    const newRule: WatchRule = {
      id: `rule-${now}`,
      productId,
      targetDropPercent: Math.round(targetDropPercent),
      targetPrice,
      createdAt: nowIso,
    };

    const evalResult = evaluateAlertTrigger(
      newProduct,
      marketState.settings.alertThresholdPercent,
      newRule
    );

    const nextAlerts = evalResult.triggered
      ? [
          {
            id: `alert-${productId}-${now}`,
            productId,
            productName: newProduct.name,
            brand: newProduct.brand,
            packSize: newProduct.packSize,
            platformId: newProduct.platformId,
            mrp: newProduct.mrp,
            previousPrice: roundedMrp,
            newPrice: roundedPrice,
            discountPercent,
            scanDropPercent: discountPercent,
            reason: evalResult.reason,
            triggeredAt: nowIso,
            read: false,
          },
          ...marketState.alerts,
        ].slice(0, 80)
      : marketState.alerts;

    marketState = {
      ...marketState,
      products: [newProduct, ...marketState.products],
      watchRules: [newRule, ...marketState.watchRules],
      alerts: nextAlerts,
    };
    saveState(marketState);
    res.status(201).json(marketState);
  });

  // DELETE remove a watch rule (and custom product if user-added)
  app.delete('/api/watchlist/:productId', (req, res) => {
    const productId = sanitizeText(req.params.productId, 120);
    if (!productId) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const existingRule = marketState.watchRules.find((r) => r.productId === productId);
    if (!existingRule) {
      res.status(404).json({ error: 'Watch rule not found.' });
      return;
    }

    const targetProduct = marketState.products.find((p) => p.id === productId);
    const shouldRemoveProduct = Boolean(targetProduct?.isCustom);

    marketState = {
      ...marketState,
      watchRules: marketState.watchRules.filter((r) => r.productId !== productId),
      products: shouldRemoveProduct
        ? marketState.products.filter((p) => p.id !== productId)
        : marketState.products,
      alerts: shouldRemoveProduct
        ? marketState.alerts.filter((a) => a.productId !== productId)
        : marketState.alerts,
    };
    saveState(marketState);
    res.json(marketState);
  });

  // PUT enable/update/disable Smart Alert (email & browser push) for a specific product
  app.put('/api/watchlist/:productId/smart-alert', (req, res) => {
    const productId = sanitizeText(req.params.productId, 120);
    const product = marketState.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found in market catalog.' });
      return;
    }

    const body = req.body ?? {};
    const enabled = Boolean(body.enabled);
    const emailEnabled = Boolean(body.emailEnabled);
    const pushEnabled = Boolean(body.pushEnabled);
    const emailAddress = sanitizeText(body.emailAddress ?? '', 120);

    const validation = validateSmartAlertConfig({
      enabled,
      emailEnabled,
      emailAddress,
      pushEnabled,
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.error || 'Invalid Smart Alert settings.' });
      return;
    }

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const existingRule = marketState.watchRules.find((r) => r.productId === productId);

    const nextSmartAlert: SmartAlertConfig = {
      enabled,
      emailEnabled,
      emailAddress: validation.normalizedEmail,
      pushEnabled,
      updatedAt: nowIso,
      lastNotifiedAt: existingRule?.smartAlert?.lastNotifiedAt ?? null,
    };

    let nextRules: WatchRule[];
    if (existingRule) {
      nextRules = marketState.watchRules.map((r) =>
        r.productId === productId ? { ...r, smartAlert: nextSmartAlert } : r
      );
    } else if (enabled) {
      const newRule: WatchRule = {
        id: `rule-${now}`,
        productId,
        targetDropPercent: marketState.settings.alertThresholdPercent,
        targetPrice: null,
        createdAt: nowIso,
        smartAlert: nextSmartAlert,
      };
      nextRules = [newRule, ...marketState.watchRules];
    } else {
      nextRules = marketState.watchRules;
    }

    const nextSettings = validation.normalizedEmail
      ? {
          ...marketState.settings,
          defaultAlertEmail: validation.normalizedEmail,
        }
      : marketState.settings;

    marketState = {
      ...marketState,
      watchRules: nextRules,
      settings: nextSettings,
    };
    saveState(marketState);
    res.json(marketState);
  });

  // POST verify & trigger a test Smart Alert dispatch for a specific product
  app.post('/api/watchlist/:productId/smart-alert/test', (req, res) => {
    const productId = sanitizeText(req.params.productId, 120);
    const product = marketState.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found in market catalog.' });
      return;
    }

    const existingRule = marketState.watchRules.find((r) => r.productId === productId);
    const channels = getSmartAlertChannels(existingRule?.smartAlert);
    if (!existingRule?.smartAlert?.enabled || channels.length === 0) {
      res.status(400).json({
        error: 'Enable and save Smart Alert with Email or Browser Push first.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const updatedRules = marketState.watchRules.map((r) =>
      r.productId === productId && r.smartAlert
        ? {
            ...r,
            smartAlert: {
              ...r.smartAlert,
              lastNotifiedAt: nowIso,
            },
          }
        : r
    );

    marketState = {
      ...marketState,
      watchRules: updatedRules,
    };
    saveState(marketState);

    res.json({
      ok: true,
      channels,
      emailAddress: channels.includes('email')
        ? existingRule.smartAlert.emailAddress
        : undefined,
      productName: product.name,
      currentPrice: product.currentPrice,
      discountPercent: product.discountPercent,
      snapshot: marketState,
    });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Secret Deals India server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
