import { getPlatformEta, getPlatformHubLabel } from '../data/indiaLocations';
import { NAGPUR_PLATFORMS, PLATFORM_BY_ID } from '../data/nagpurCatalog';
import type {
  AffiliateApiConnector,
  CategoryId,
  CouponOffer,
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
import { evaluateProductDeal } from './dealsEngine';
import { buildDirectProductUrl } from './monetization';
import { calculateDropFromPrevious } from './pricing';

export type PriceTrendDirection = 'down' | 'up' | 'stable';

export interface PriceTrendInfo {
  direction: PriceTrendDirection;
  percentChange: number;
  label: string;
  ariaLabel: string;
}

/**
 * Computes the visual Price Trend status (down/up/stable + % movement) for a product card.
 */
export function getPriceTrendInfo(product: Product): PriceTrendInfo {
  const dropPercent =
    typeof product.scanDropPercent === 'number' && Number.isFinite(product.scanDropPercent)
      ? product.scanDropPercent
      : calculateDropFromPrevious(product.previousPrice, product.currentPrice);

  if (dropPercent > 0.05) {
    const rounded = Math.round(dropPercent * 10) / 10;
    return {
      direction: 'down',
      percentChange: rounded,
      label: `${rounded}%`,
      ariaLabel: `Price dropped ${rounded}% since previous scan`,
    };
  }

  if (dropPercent < -0.05) {
    const rounded = Math.round(Math.abs(dropPercent) * 10) / 10;
    return {
      direction: 'up',
      percentChange: rounded,
      label: `${rounded}%`,
      ariaLabel: `Price increased ${rounded}% since previous scan`,
    };
  }

  return {
    direction: 'stable',
    percentChange: 0,
    label: '0%',
    ariaLabel: 'Price stable since previous scan',
  };
}

export type HomeDealCategoryKey =
  | 'all'
  | 'mobiles_tech'
  | 'audio_watches'
  | 'appliances'
  | 'groceries'
  | 'personal_care'
  | 'home_cleaning'
  | 'loot_deals';

export interface PartnerPromotedDeal {
  id: string;
  connectorId: string;
  partnerName: string;
  partnerTag: string;
  providerType: AffiliateApiConnector['providerType'];
  title: string;
  subtitle: string;
  categoryKey: HomeDealCategoryKey;
  categoryLabel: string;
  promoHighlight: string;
  searchQuery: string;
  affiliateUrl: string;
  imagePath: string;
  imageAlt: string;
  badgeText: string;
}

export const GENERATED_STUDIO_IMAGES = {
  hero: '/src/assets/images/home_hero_deals_showcase_1795755919688.jpg',
  audio: '/src/assets/images/deal_spotlight_audio_1795755921639.jpg',
  smartwatch: '/src/assets/images/deal_spotlight_smartwatch_1795755920919.jpg',
  appliances: '/src/assets/images/deal_spotlight_appliances_1795755923250.jpg',
  smartphone: '/src/assets/images/deal_best_smartphone_1795839425677.jpg',
  personalCare: '/src/assets/images/deal_best_personal_care_1795839424661.jpg',
  homeCleaning: '/src/assets/images/deal_best_home_cleaning_1795839427506.jpg',
  laptopGadgets: '/src/assets/images/deal_best_laptop_gadgets_1795839427571.jpg',
  freshProduce: '/src/assets/images/cat_fresh_produce_1795673503479.jpg',
  dairyPantry: '/src/assets/images/cat_dairy_pantry_1795673502527.jpg',
  snacksDrinks: '/src/assets/images/cat_snacks_beverages_1795673503269.jpg',
  homeElectronics: '/src/assets/images/cat_home_electronics_1795673504934.jpg',
} as const;

/**
 * Picks the best studio-generated image fallback for any product (never returns an external broken URL).
 * When a product has an API-fetched original image (`product.imageUrl`), UI prefers that first and falls back here.
 */
export function resolveProductStudioFallbackImage(product: {
  name: string;
  brand?: string;
  category: CategoryId | string;
}): string {
  const lower = `${product.name} ${product.brand ?? ''} ${product.category}`.toLowerCase();
  if (
    lower.includes('phone') ||
    lower.includes('iphone') ||
    lower.includes('samsung galaxy') ||
    lower.includes('redmi') ||
    lower.includes('oneplus') ||
    lower.includes('charger') ||
    lower.includes('gan')
  ) {
    return GENERATED_STUDIO_IMAGES.smartphone;
  }
  if (
    lower.includes('laptop') ||
    lower.includes('power bank') ||
    lower.includes('powerbank') ||
    lower.includes('mouse') ||
    lower.includes('keyboard')
  ) {
    return GENERATED_STUDIO_IMAGES.laptopGadgets;
  }
  if (
    lower.includes('earbud') ||
    lower.includes('airdopes') ||
    lower.includes('headphone') ||
    lower.includes('neckband') ||
    lower.includes('speaker') ||
    lower.includes('audio')
  ) {
    return GENERATED_STUDIO_IMAGES.audio;
  }
  if (lower.includes('watch') || lower.includes('band') || lower.includes('tracker')) {
    return GENERATED_STUDIO_IMAGES.smartwatch;
  }
  if (
    lower.includes('kettle') ||
    lower.includes('mixer') ||
    lower.includes('fryer') ||
    lower.includes('blender') ||
    lower.includes('appliance') ||
    lower.includes('induction')
  ) {
    return GENERATED_STUDIO_IMAGES.appliances;
  }
  if (
    product.category === 'Personal Care' ||
    lower.includes('trimmer') ||
    lower.includes('shampoo') ||
    lower.includes('serum') ||
    lower.includes('face wash') ||
    lower.includes('sunscreen')
  ) {
    return GENERATED_STUDIO_IMAGES.personalCare;
  }
  if (
    product.category === 'Home & Cleaning' ||
    lower.includes('detergent') ||
    lower.includes('surf') ||
    lower.includes('ariel') ||
    lower.includes('harpic') ||
    lower.includes('vacuum')
  ) {
    return GENERATED_STUDIO_IMAGES.homeCleaning;
  }
  if (product.category === 'Fruits & Veg') {
    return GENERATED_STUDIO_IMAGES.freshProduce;
  }
  if (product.category === 'Snacks & Drinks') {
    return GENERATED_STUDIO_IMAGES.snacksDrinks;
  }
  if (product.category === 'Instant Electronics') {
    return GENERATED_STUDIO_IMAGES.audio;
  }
  return GENERATED_STUDIO_IMAGES.dairyPantry;
}

export function mapProductToHomeCategory(product: Product): HomeDealCategoryKey {
  const lower = `${product.name} ${product.brand}`.toLowerCase();
  if (
    lower.includes('phone') ||
    lower.includes('5g') ||
    lower.includes('laptop') ||
    lower.includes('power bank') ||
    lower.includes('charger')
  ) {
    return 'mobiles_tech';
  }
  if (
    lower.includes('earbud') ||
    lower.includes('airdopes') ||
    lower.includes('watch') ||
    lower.includes('audio') ||
    lower.includes('neckband')
  ) {
    return 'audio_watches';
  }
  if (
    lower.includes('kettle') ||
    lower.includes('mixer') ||
    lower.includes('fryer') ||
    lower.includes('appliance')
  ) {
    return 'appliances';
  }
  if (product.currentPrice <= 99) {
    return 'loot_deals';
  }
  if (product.category === 'Personal Care') return 'personal_care';
  if (product.category === 'Home & Cleaning') return 'home_cleaning';
  if (product.category === 'Instant Electronics') return 'audio_watches';
  return 'groceries';
}

function buildAmazonPromoUrl(pathOrQuery: string, tag: string, isDirectPath = false): string {
  const cleanTag = tag.trim() || DEFAULT_AMAZON_PARTNER_TAG;
  if (isDirectPath) {
    const sep = pathOrQuery.includes('?') ? '&' : '?';
    return `https://www.amazon.in${pathOrQuery}${sep}tag=${encodeURIComponent(cleanTag)}`;
  }
  return `https://www.amazon.in/s?k=${encodeURIComponent(pathOrQuery)}&tag=${encodeURIComponent(cleanTag)}`;
}

function buildFlipkartPromoUrl(pathOrQuery: string, affid: string, isDirectPath = false): string {
  const cleanAffid = affid.trim() || DEFAULT_FLIPKART_AFFILIATE_ID;
  const raw = isDirectPath
    ? `https://www.flipkart.com${pathOrQuery}`
    : `https://www.flipkart.com/search?q=${encodeURIComponent(pathOrQuery)}`;
  return toFlipkartAffiliateDeeplink(raw, cleanAffid);
}

/**
 * Dynamically builds Home Page promoted deals for EVERY active affiliate partner
 * configured in monetization.affiliateApis (Amazon India gja-21, Flipkart manojbond,
 * plus any future affiliate networks like Cuelinks, EarnKaro, Admitad, or Custom APIs).
 */
export function buildPartnerPromotedDeals(
  monetization: MonetizationConfig,
  location?: IndianLocation
): PartnerPromotedDeal[] {
  const activeConnectors = (monetization.affiliateApis ?? []).filter((c) => c.active);
  const deals: PartnerPromotedDeal[] = [];
  const cityLabel = location?.city || 'India';

  for (const connector of activeConnectors) {
    const tag = connector.partnerTag.trim();

    if (connector.providerType === 'amazon-creators') {
      const amzTag = tag || DEFAULT_AMAZON_PARTNER_TAG;
      deals.push(
        {
          id: `${connector.id}-amz-todays-deals`,
          connectorId: connector.id,
          partnerName: 'Amazon India',
          partnerTag: `tag=${amzTag}`,
          providerType: connector.providerType,
          title: 'Amazon Today’s Lightning Deals & 5G Smartphone Drops',
          subtitle: `Live promoted deals on 5G phones, GaN chargers & daily tech blockbusters in ${cityLabel}`,
          categoryKey: 'mobiles_tech',
          categoryLabel: 'Mobiles & Tech',
          promoHighlight: 'Up to 75% off + SBI/ICICI instant discount',
          searchQuery: '5G smartphone lightning deals',
          affiliateUrl: buildAmazonPromoUrl('/deals', amzTag, true),
          imagePath: GENERATED_STUDIO_IMAGES.smartphone,
          imageAlt: 'Sleek 5G smartphone and GaN fast charger studio deal showcase',
          badgeText: 'Amazon Promoted',
        },
        {
          id: `${connector.id}-amz-audio-bestsellers`,
          connectorId: connector.id,
          partnerName: 'Amazon India',
          partnerTag: `tag=${amzTag}`,
          providerType: connector.providerType,
          title: 'Amazon Best-Selling ANC Earbuds, Speakers & Audio',
          subtitle: 'boAt, OnePlus, Realme & Sony top-rated audio deals with live bank offers',
          categoryKey: 'audio_watches',
          categoryLabel: 'Audio & Wearables',
          promoHighlight: 'Up to 78% off on live Amazon listings',
          searchQuery: 'ANC wireless earbuds best sellers deals',
          affiliateUrl: buildAmazonPromoUrl('ANC wireless earbuds best sellers deals', amzTag),
          imagePath: GENERATED_STUDIO_IMAGES.audio,
          imageAlt: 'Matte wireless earbuds studio product showcase',
          badgeText: 'Amazon Best Sellers',
        },
        {
          id: `${connector.id}-amz-kitchen-appliances`,
          connectorId: connector.id,
          partnerName: 'Amazon India',
          partnerTag: `tag=${amzTag}`,
          providerType: connector.providerType,
          title: 'Kitchen Appliances, Air Fryers & Electric Kettles',
          subtitle: 'Philips, Prestige, Pigeon & Agaro top-rated home upgrades at daily markdowns',
          categoryKey: 'appliances',
          categoryLabel: 'Home & Kitchen',
          promoHighlight: 'Up to 62% off + no-cost EMI offers',
          searchQuery: 'air fryer electric kettle mixer grinder deals',
          affiliateUrl: buildAmazonPromoUrl('air fryer electric kettle mixer grinder deals', amzTag),
          imagePath: GENERATED_STUDIO_IMAGES.appliances,
          imageAlt: 'Electric kettle and minimalist countertop blender studio showcase',
          badgeText: 'Amazon Top Deals',
        },
        {
          id: `${connector.id}-amz-laptops-power`,
          connectorId: connector.id,
          partnerName: 'Amazon India',
          partnerTag: `tag=${amzTag}`,
          providerType: connector.providerType,
          title: 'Laptops, 20000mAh Power Banks & Work-Desk Gear',
          subtitle: 'Slim laptops, fast power banks, and ergonomic wireless accessories on sale',
          categoryKey: 'mobiles_tech',
          categoryLabel: 'Laptops & Accessories',
          promoHighlight: 'Up to 55% off + exchange bonus',
          searchQuery: 'laptop 20000mah power bank wireless mouse deals',
          affiliateUrl: buildAmazonPromoUrl('laptop 20000mah power bank wireless mouse deals', amzTag),
          imagePath: GENERATED_STUDIO_IMAGES.laptopGadgets,
          imageAlt: 'Slim silver laptop with matte black power bank and wireless mouse',
          badgeText: 'Amazon Tech Drops',
        },
        {
          id: `${connector.id}-amz-fresh-daily`,
          connectorId: connector.id,
          partnerName: 'Amazon India',
          partnerTag: `tag=${amzTag}`,
          providerType: connector.providerType,
          title: `Amazon Fresh Super Value Deals in ${cityLabel}`,
          subtitle: 'Daily staples, cooking oils, dry fruits & monthly grocery bundles with cashback',
          categoryKey: 'groceries',
          categoryLabel: 'Groceries & Fresh',
          promoHighlight: 'Up to 45% off + ₹150 Amazon Pay cashback',
          searchQuery: 'Amazon Fresh super value grocery deals',
          affiliateUrl: buildAmazonPromoUrl('/alm/storefront?almBrandId=ctnow', amzTag, true),
          imagePath: GENERATED_STUDIO_IMAGES.freshProduce,
          imageAlt: 'Fresh seasonal produce and pantry ingredients',
          badgeText: 'Amazon Fresh',
        }
      );
      continue;
    }

    if (connector.providerType === 'flipkart-affiliate') {
      const fkId = tag || DEFAULT_FLIPKART_AFFILIATE_ID;
      deals.push(
        {
          id: `${connector.id}-fk-top-offers`,
          connectorId: connector.id,
          partnerName: 'Flipkart',
          partnerTag: `affid=${fkId}`,
          providerType: connector.providerType,
          title: 'Flipkart Top Offers, Big Saving Days & Crazy Deals',
          subtitle: 'Direct mobile app + web tracked Flipkart offer zone updated every hour',
          categoryKey: 'loot_deals',
          categoryLabel: 'Flash & Loot Deals',
          promoHighlight: 'Up to 80% off + Axis/HDFC instant discount',
          searchQuery: 'flipkart top offers crazy deals',
          affiliateUrl: buildFlipkartPromoUrl('/offers-store', fkId, true),
          imagePath: GENERATED_STUDIO_IMAGES.hero,
          imageAlt: 'Curated electronics and daily deal products on travertine surface',
          badgeText: 'Flipkart Promoted',
        },
        {
          id: `${connector.id}-fk-smartwatches`,
          connectorId: connector.id,
          partnerName: 'Flipkart',
          partnerTag: `affid=${fkId}`,
          providerType: connector.providerType,
          title: 'AMOLED Smartwatches & Bluetooth Calling Wearables',
          subtitle: 'Noise, Fire-Boltt, Fastrack & boAt smartwatches on live Flipkart flash prices',
          categoryKey: 'audio_watches',
          categoryLabel: 'Audio & Wearables',
          promoHighlight: 'Up to 72% off on Flipkart App & Web',
          searchQuery: 'AMOLED bluetooth calling smartwatch deals',
          affiliateUrl: buildFlipkartPromoUrl('AMOLED bluetooth calling smartwatch deals', fkId),
          imagePath: GENERATED_STUDIO_IMAGES.smartwatch,
          imageAlt: 'Graphite AMOLED smartwatch on light travertine block',
          badgeText: 'Flipkart Trending',
        },
        {
          id: `${connector.id}-fk-personal-care`,
          connectorId: connector.id,
          partnerName: 'Flipkart',
          partnerTag: `affid=${fkId}`,
          providerType: connector.providerType,
          title: 'Grooming Trimmers, Skincare & Personal Care Bestsellers',
          subtitle: 'Philips trimmers, Minimalist serums, sunscreens & daily grooming combos',
          categoryKey: 'personal_care',
          categoryLabel: 'Personal Care',
          promoHighlight: 'Up to 60% off + SuperCoin extra savings',
          searchQuery: 'beard trimmer face serum sunscreen deals',
          affiliateUrl: buildFlipkartPromoUrl('beard trimmer face serum sunscreen deals', fkId),
          imagePath: GENERATED_STUDIO_IMAGES.personalCare,
          imageAlt: 'Minimalist trimmer, amber botanical serum, and cream face wash studio shot',
          badgeText: 'Flipkart Grooming',
        },
        {
          id: `${connector.id}-fk-home-cleaning`,
          connectorId: connector.id,
          partnerName: 'Flipkart',
          partnerTag: `affid=${fkId}`,
          providerType: connector.providerType,
          title: 'Home Essentials, Laundry & Cordless Cleaning Steals',
          subtitle: 'Monthly detergent packs, handheld vacuums & home utility combos',
          categoryKey: 'home_cleaning',
          categoryLabel: 'Home & Cleaning',
          promoHighlight: 'Up to 58% off + Flipkart Minutes fast delivery',
          searchQuery: 'detergent liquid handheld vacuum home essentials deals',
          affiliateUrl: buildFlipkartPromoUrl('detergent liquid handheld vacuum home essentials deals', fkId),
          imagePath: GENERATED_STUDIO_IMAGES.homeCleaning,
          imageAlt: 'Modern home detergent dispenser, towels, and handheld vacuum',
          badgeText: 'Flipkart Home',
        },
        {
          id: `${connector.id}-fk-snacks-loot`,
          connectorId: connector.id,
          partnerName: 'Flipkart',
          partnerTag: `affid=${fkId}`,
          providerType: connector.providerType,
          title: 'Under-₹99 Grocery Loot, Coffee & Snack Combos',
          subtitle: 'Daily super-saver snack hampers, instant coffee & ₹1–₹99 deal drops',
          categoryKey: 'loot_deals',
          categoryLabel: 'Under-₹99 Loot',
          promoHighlight: 'Starting ₹1–₹99 + UPI cashback offers',
          searchQuery: 'grocery snacks coffee super saver offers under 99',
          affiliateUrl: buildFlipkartPromoUrl('grocery snacks coffee super saver offers', fkId),
          imagePath: GENERATED_STUDIO_IMAGES.snacksDrinks,
          imageAlt: 'Snacks, coffee, and beverage combo packs in studio lighting',
          badgeText: 'Flipkart ₹99 Store',
        }
      );
      continue;
    }

    // Dynamic future affiliate partners (Cuelinks, EarnKaro, Admitad, Custom APIs added via Admin!)
    const partnerName = connector.companyName.trim();
    const paramLabel = `${connector.affiliateParamKey}=${tag}`;
    deals.push(
      {
        id: `${connector.id}-partner-trending`,
        connectorId: connector.id,
        partnerName,
        partnerTag: paramLabel,
        providerType: connector.providerType,
        title: `${partnerName} — Top Promoted Deals & Cashback Drops`,
        subtitle:
          connector.notes ||
          `Live tracked partner offers & trending discounts from ${partnerName} (${connector.marketplace})`,
        categoryKey: 'loot_deals',
        categoryLabel: 'Partner Spotlight',
        promoHighlight: `Tracked via ${paramLabel} · Live store pricing`,
        searchQuery: 'best selling deals today',
        affiliateUrl: buildConnectorAffiliateUrl(connector, 'best selling deals today'),
        imagePath: GENERATED_STUDIO_IMAGES.laptopGadgets,
        imageAlt: `${partnerName} promoted electronics and lifestyle deals showcase`,
        badgeText: `${partnerName} Live`,
      },
      {
        id: `${connector.id}-partner-bestsellers`,
        connectorId: connector.id,
        partnerName,
        partnerTag: paramLabel,
        providerType: connector.providerType,
        title: `${partnerName} — Best Sellers & Seasonal Discounts`,
        subtitle: `Most-ordered gadgets, fashion & home deals auto-tracked for ${partnerName}`,
        categoryKey: 'mobiles_tech',
        categoryLabel: 'Partner Best Sellers',
        promoHighlight: `Partner Tag ${tag} active on every click`,
        searchQuery: 'top deals electronics fashion',
        affiliateUrl: buildConnectorAffiliateUrl(connector, 'top deals electronics fashion'),
        imagePath: GENERATED_STUDIO_IMAGES.smartphone,
        imageAlt: `${partnerName} best selling gadgets and daily offers`,
        badgeText: `${partnerName} Deals`,
      }
    );
  }

  return deals;
}

export interface UniversalCompareStoreOffer {
  storeKey: string;
  storeName: string;
  shortName: string;
  platformId?: PlatformId;
  connectorId?: string;
  deliveryEta: string;
  localHubs: string;
  status: 'verified_live' | 'catalog_tracked' | 'check_live_store';
  matchedProduct?: Product;
  price: number | null;
  mrp: number | null;
  discountPercent: number | null;
  effectivePrice: number | null;
  bestCouponCode: string | null;
  couponSavings: number;
  inStock: boolean | null;
  isLowestPrice: boolean;
  savingsVsHighest: number;
  buyUrl: string;
  trackingBadge: string;
  imageUrl: string;
  imageSource: 'api_original' | 'generated_studio';
}

export interface UniversalCompareResponse {
  query: string;
  locationCity: string;
  locationPincode: string;
  matchedCatalogCount: number;
  primaryProductName: string;
  primaryImageUrl: string;
  primaryImageSource: 'api_original' | 'generated_studio';
  lowestPrice: number | null;
  highestPrice: number | null;
  maxSpread: number;
  offers: UniversalCompareStoreOffer[];
}

function tokenizeQuery(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2);
}

function scoreProductQueryMatch(product: Product, query: string, tokens: string[]): number {
  const haystack = `${product.name} ${product.brand} ${product.category} ${product.packSize}`.toLowerCase();
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return 0;

  let score = 0;
  if (haystack.includes(normalizedQuery)) {
    score += 100;
  }
  let matchedTokens = 0;
  for (const tok of tokens) {
    if (haystack.includes(tok)) {
      matchedTokens += 1;
      score += product.name.toLowerCase().includes(tok) ? 25 : 15;
    }
  }
  if (tokens.length > 0 && matchedTokens === 0) return 0;
  if (tokens.length > 1 && matchedTokens < Math.ceil(tokens.length * 0.5)) return 0;
  if (product.priceVerification?.status === 'verified') score += 12;
  if (product.isBestSeller) score += 8;
  return score;
}

function buildPlatformSearchUrl(
  platformId: PlatformId,
  query: string,
  monetization: MonetizationConfig
): { url: string; trackingBadge: string } {
  const encoded = encodeURIComponent(query.trim() || 'deals');
  const referral = monetization.referrals[platformId];
  const paramKey = referral?.affiliateParamKey?.trim() || '';
  const paramVal = referral?.affiliateParamValue?.trim() || '';

  if (platformId === 'amazon-fresh') {
    const tag = paramVal || DEFAULT_AMAZON_PARTNER_TAG;
    return {
      url: `https://www.amazon.in/s?k=${encoded}&tag=${encodeURIComponent(tag)}`,
      trackingBadge: `Amazon tag=${tag}`,
    };
  }
  if (platformId === 'flipkart-minutes') {
    const affid = paramVal || DEFAULT_FLIPKART_AFFILIATE_ID;
    return {
      url: toFlipkartAffiliateDeeplink(`https://www.flipkart.com/search?q=${encoded}`, affid),
      trackingBadge: `Flipkart affid=${affid}`,
    };
  }

  let baseUrl: string;
  switch (platformId) {
    case 'bigbasket':
      baseUrl = `https://www.bigbasket.com/ps/?q=${encoded}`;
      break;
    case 'blinkit':
      baseUrl = `https://blinkit.com/s/?q=${encoded}`;
      break;
    case 'zepto':
      baseUrl = `https://www.zepto.com/search?query=${encoded}`;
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
      return { url: parsed.toString(), trackingBadge: `${paramKey}=${paramVal}` };
    }
    parsed.searchParams.set('utm_source', 'secretdeals');
    return { url: parsed.toString(), trackingBadge: 'Direct Store Link' };
  } catch {
    return { url: baseUrl, trackingBadge: 'Direct Store Link' };
  }
}

/**
 * Universal Cross-Website Product Comparison Engine:
 * Searches the full background catalog of most-saleable products and builds a side-by-side
 * comparison across EVERY Indian platform + EVERY active Admin affiliate partner!
 */
export function buildUniversalSearchComparison(
  rawQuery: string,
  allProducts: Product[],
  location: IndianLocation,
  monetization: MonetizationConfig,
  coupons: CouponOffer[]
): UniversalCompareResponse {
  const query = rawQuery.trim();
  const tokens = tokenizeQuery(query);

  // 1. Score and find matching products across the background database
  const scoredMatches = query
    ? allProducts
        .map((product) => ({ product, score: scoreProductQueryMatch(product, query, tokens) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || a.product.currentPrice - b.product.currentPrice)
    : [];

  // Best matched product per platformId
  const bestByPlatform = new Map<PlatformId, Product>();
  for (const { product } of scoredMatches) {
    if (!bestByPlatform.has(product.platformId)) {
      bestByPlatform.set(product.platformId, product);
    }
  }

  const leadProduct = scoredMatches[0]?.product ?? null;
  const primaryProductName = leadProduct ? leadProduct.name : query || 'Popular Deals';
  const primaryStudioImg = resolveProductStudioFallbackImage({
    name: primaryProductName,
    brand: leadProduct?.brand,
    category: leadProduct?.category ?? 'Instant Electronics',
  });
  const primaryImageUrl = leadProduct?.imageUrl || primaryStudioImg;
  const primaryImageSource: 'api_original' | 'generated_studio' =
    leadProduct?.imageUrl && leadProduct?.imageSource === 'api_original'
      ? 'api_original'
      : 'generated_studio';

  const serviceableSet = new Set(location.serviceablePlatforms);
  const offers: UniversalCompareStoreOffer[] = [];

  // Always include Amazon India & Flipkart first + all serviceable instant delivery platforms
  const platformsToCompare = NAGPUR_PLATFORMS.filter(
    (p) =>
      p.id === 'amazon-fresh' ||
      p.id === 'flipkart-minutes' ||
      serviceableSet.has(p.id) ||
      bestByPlatform.has(p.id)
  );

  for (const platform of platformsToCompare) {
    const matched = bestByPlatform.get(platform.id);
    const eta = getPlatformEta(platform.id, location, platform.nagpurEta);
    const hubs = getPlatformHubLabel(platform.id, location);

    if (matched) {
      const dealEval = evaluateProductDeal(matched, coupons);
      const referralCfg = monetization.referrals[platform.id];
      const buyUrl = buildDirectProductUrl(
        matched,
        referralCfg,
        monetization.productCustomLinks[matched.id]
      );
      const isVerified =
        matched.inStock && matched.priceVerification?.status === 'verified';
      const trackingBadge = referralCfg?.affiliateParamValue
        ? `${referralCfg.affiliateParamKey}=${referralCfg.affiliateParamValue}`
        : 'Tracked Link';

      offers.push({
        storeKey: `platform-${platform.id}`,
        storeName:
          platform.id === 'amazon-fresh'
            ? 'Amazon India'
            : platform.id === 'flipkart-minutes'
              ? 'Flipkart / Minutes'
              : platform.name,
        shortName:
          platform.id === 'amazon-fresh'
            ? 'Amazon'
            : platform.id === 'flipkart-minutes'
              ? 'Flipkart'
              : platform.shortName,
        platformId: platform.id,
        deliveryEta: eta,
        localHubs: hubs,
        status: isVerified ? 'verified_live' : 'catalog_tracked',
        matchedProduct: matched,
        price: matched.currentPrice,
        mrp: matched.mrp,
        discountPercent: dealEval.effectiveDiscountPercent,
        effectivePrice: dealEval.effectivePrice,
        bestCouponCode: dealEval.bestCoupon?.code ?? null,
        couponSavings: dealEval.couponSavings,
        inStock: matched.inStock,
        isLowestPrice: false,
        savingsVsHighest: 0,
        buyUrl,
        trackingBadge,
        imageUrl: matched.imageUrl || resolveProductStudioFallbackImage(matched),
        imageSource:
          matched.imageUrl && matched.imageSource === 'api_original'
            ? 'api_original'
            : 'generated_studio',
      });
    } else {
      const searchTarget = buildPlatformSearchUrl(
        platform.id,
        query || primaryProductName,
        monetization
      );
      offers.push({
        storeKey: `platform-${platform.id}`,
        storeName:
          platform.id === 'amazon-fresh'
            ? 'Amazon India'
            : platform.id === 'flipkart-minutes'
              ? 'Flipkart / Minutes'
              : platform.name,
        shortName:
          platform.id === 'amazon-fresh'
            ? 'Amazon'
            : platform.id === 'flipkart-minutes'
              ? 'Flipkart'
              : platform.shortName,
        platformId: platform.id,
        deliveryEta: eta,
        localHubs: hubs,
        status: 'check_live_store',
        price: null,
        mrp: null,
        discountPercent: null,
        effectivePrice: null,
        bestCouponCode: null,
        couponSavings: 0,
        inStock: null,
        isLowestPrice: false,
        savingsVsHighest: 0,
        buyUrl: searchTarget.url,
        trackingBadge: searchTarget.trackingBadge,
        imageUrl: primaryImageUrl,
        imageSource: primaryImageSource,
      });
    }
  }

  // Also include any additional custom affiliate partners added in Admin (Cuelinks, EarnKaro, Admitad, Custom)
  const extraPartners = (monetization.affiliateApis ?? []).filter(
    (c) =>
      c.active &&
      c.providerType !== 'amazon-creators' &&
      c.providerType !== 'flipkart-affiliate'
  );
  for (const partner of extraPartners) {
    offers.push({
      storeKey: `connector-${partner.id}`,
      storeName: partner.companyName,
      shortName: partner.companyName.slice(0, 18),
      connectorId: partner.id,
      deliveryEta: 'Pan-India Shipping',
      localHubs: partner.marketplace || 'Online Store',
      status: 'check_live_store',
      price: null,
      mrp: null,
      discountPercent: null,
      effectivePrice: null,
      bestCouponCode: null,
      couponSavings: 0,
      inStock: null,
      isLowestPrice: false,
      savingsVsHighest: 0,
      buyUrl: buildConnectorAffiliateUrl(partner, query || primaryProductName),
      trackingBadge: `${partner.affiliateParamKey}=${partner.partnerTag}`,
      imageUrl: primaryImageUrl,
      imageSource: primaryImageSource,
    });
  }

  // Rank priced offers lowest-first, marking the winner
  const pricedOffers = offers.filter(
    (o) => o.effectivePrice !== null && o.inStock !== false
  );
  const lowestPrice =
    pricedOffers.length > 0
      ? Math.min(...pricedOffers.map((o) => o.effectivePrice as number))
      : null;
  const highestPrice =
    pricedOffers.length > 0
      ? Math.max(...pricedOffers.map((o) => o.effectivePrice as number))
      : null;

  for (const offer of offers) {
    if (
      lowestPrice !== null &&
      offer.effectivePrice !== null &&
      offer.inStock !== false
    ) {
      offer.isLowestPrice = offer.effectivePrice === lowestPrice;
      offer.savingsVsHighest =
        highestPrice !== null ? Math.max(0, highestPrice - offer.effectivePrice) : 0;
    }
  }

  offers.sort((a, b) => {
    const rank = (o: UniversalCompareStoreOffer) => {
      if (o.status === 'verified_live') return 0;
      if (o.status === 'catalog_tracked') return 1;
      // Keep Amazon & Flipkart near top of live-check stores
      if (o.platformId === 'amazon-fresh') return 2;
      if (o.platformId === 'flipkart-minutes') return 3;
      if (o.connectorId) return 4;
      return 5;
    };
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    if (a.effectivePrice !== null && b.effectivePrice !== null) {
      return a.effectivePrice - b.effectivePrice;
    }
    return a.storeName.localeCompare(b.storeName);
  });

  return {
    query,
    locationCity: location.city,
    locationPincode: location.pincode,
    matchedCatalogCount: scoredMatches.length,
    primaryProductName,
    primaryImageUrl,
    primaryImageSource,
    lowestPrice,
    highestPrice,
    maxSpread:
      lowestPrice !== null && highestPrice !== null
        ? Math.max(0, highestPrice - lowestPrice)
        : 0,
    offers,
  };
}
