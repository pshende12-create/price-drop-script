export type PlatformId =
  | 'bigbasket'
  | 'flipkart-minutes'
  | 'blinkit'
  | 'zepto'
  | 'swiggy-instamart'
  | 'jiomart'
  | 'amazon-fresh'
  | 'dmart-ready';

export type CategoryId =
  | 'Fruits & Veg'
  | 'Dairy & Eggs'
  | 'Staples & Oils'
  | 'Snacks & Drinks'
  | 'Personal Care'
  | 'Home & Cleaning'
  | 'Instant Electronics';

export type SortOption =
  | 'discount_desc'
  | 'discount_asc'
  | 'price_asc'
  | 'price_desc'
  | 'drop_desc';

export type NavSection =
  | 'home'
  | 'compare'
  | 'market'
  | 'deals'
  | 'autoblog'
  | 'alerts'
  | 'watchlist'
  | 'platforms'
  | 'admin';

export interface PlatformMeta {
  id: PlatformId;
  name: string;
  shortName: string;
  deliveryType: 'Instant (10-20m)' | 'Express (20-45m)' | 'Scheduled / Same Day';
  nagpurEta: string;
  storeUrl: string;
  accentHex: string;
  nagpurHubs: string;
}

export interface NagpurLocality {
  pincode: string;
  area: string;
  zone: string;
}

export type CityTier = 'metro' | 'tier1' | 'tier2' | 'tier3';

export interface IndianLocation {
  pincode: string;
  city: string;
  locality: string;
  state: string;
  tier: CityTier;
  lat: number;
  lng: number;
  serviceablePlatforms: PlatformId[];
  hubSummaryByPlatform: Partial<Record<PlatformId, string>>;
  etaByPlatform: Partial<Record<PlatformId, string>>;
  detectionSource?: 'gps' | 'pincode' | 'city' | 'default';
}

export interface PricePoint {
  scannedAt: string;
  price: number;
}

export type PriceVerificationStatus =
  | 'verified'
  | 'mismatch_hidden'
  | 'unverifiable_hidden';

export type PriceVerificationSource =
  | 'live_store_page'
  | 'verified_live_check'
  | 'price_mismatch'
  | 'out_of_stock'
  | 'store_blocked';

export interface PriceVerification {
  status: PriceVerificationStatus;
  liveStorePrice: number | null;
  liveStoreMrp: number | null;
  liveInStock: boolean | null;
  checkedAt: string;
  httpStatus: number | null;
  source: PriceVerificationSource;
  reason: string;
}

export interface Product {
  id: string;
  skuGroupId: string;
  name: string;
  brand: string;
  packSize: string;
  category: CategoryId;
  platformId: PlatformId;
  mrp: number;
  currentPrice: number;
  previousPrice: number;
  discountPercent: number;
  scanDropPercent: number;
  inStock: boolean;
  deliveryEta: string;
  productUrl: string;
  customBuyUrl?: string;
  lastUpdatedAt: string;
  history: PricePoint[];
  isCustom?: boolean;
  isBestSeller?: boolean;
  imageUrl?: string;
  imageSource?: 'api_original' | 'generated_studio';
  priceVerification?: PriceVerification;
}

export interface PriceAlert {
  id: string;
  productId: string;
  productName: string;
  brand: string;
  packSize: string;
  platformId: PlatformId;
  mrp: number;
  previousPrice: number;
  newPrice: number;
  discountPercent: number;
  scanDropPercent: number;
  reason: string;
  triggeredAt: string;
  read: boolean;
  dispatchedChannels?: Array<'email' | 'push'>;
  notifiedEmail?: string;
}

export interface SmartAlertConfig {
  enabled: boolean;
  emailEnabled: boolean;
  emailAddress: string;
  pushEnabled: boolean;
  updatedAt: string;
  lastNotifiedAt?: string | null;
}

export interface WatchRule {
  id: string;
  productId: string;
  targetDropPercent: number;
  targetPrice: number | null;
  createdAt: string;
  smartAlert?: SmartAlertConfig;
}

export interface MarketSettings {
  alertThresholdPercent: number;
  localityPincode: string;
  location?: IndianLocation;
  autoScanEnabled: boolean;
  scanIntervalMinutes: number;
  defaultAlertEmail?: string;
  strictVerifiedOnly?: boolean;
}

export interface PlatformReferralConfig {
  platformId: PlatformId;
  referralCode: string;
  referralNote: string;
  referralBaseUrl: string;
  affiliateParamKey: string;
  affiliateParamValue: string;
}

export type AdPlacement =
  | 'top_banner'
  | 'mid_feed'
  | 'sidebar_unit'
  | 'drawer_unit'
  | 'bottom_banner';

export type AdFormat = 'auto' | 'horizontal' | 'rectangle' | 'vertical' | 'fluid';

export interface AdSlotConfig {
  id: string;
  name: string;
  placement: AdPlacement;
  slotId: string;
  format: AdFormat;
  enabled: boolean;
  cpcTopic: string;
}

export interface AdSenseConfig {
  publisherId: string;
  adsenseCustomerId?: string;
  googleAdsCustomerId?: string;
  adsEnabled: boolean;
  autoAdsEnabled: boolean;
  showPlaceholders: boolean;
  highCpcKeywords: string[];
  slots: AdSlotConfig[];
}

export interface SevenDayChartPoint {
  scannedAt: string;
  label: string;
  fullTime: string;
  price: number;
  mrp: number;
  discountPercent: number;
}

export type AffiliateProviderType =
  | 'amazon-creators'
  | 'flipkart-affiliate'
  | 'cuelinks'
  | 'earnkaro'
  | 'admitad'
  | 'custom-api';

export interface AffiliateApiConnector {
  id: string;
  companyName: string;
  providerType: AffiliateProviderType;
  applicationName: string;
  applicationId: string;
  partnerTag: string;
  affiliateParamKey: string;
  apiVersion: string;
  marketplace: string;
  apiBaseUrl: string;
  oauthTokenUrl: string;
  affiliateLinkTemplate: string;
  credentialIdEnvVar: string;
  secretEnvVar: string;
  platformId: PlatformId | 'all';
  notes: string;
  active: boolean;
  isPrimaryFallback: boolean;
  createdAt: string;
  updatedAt: string;
  credentialIdConfigured?: boolean;
  secretConfigured?: boolean;
}

export interface MonetizationConfig {
  referrals: Record<PlatformId, PlatformReferralConfig>;
  adsense: AdSenseConfig;
  productCustomLinks: Record<string, string>;
  affiliateApis: AffiliateApiConnector[];
}

export type CouponPaymentMethod = 'Coupon Code' | 'UPI' | 'Bank Card' | 'Wallet';

export interface CouponOffer {
  id: string;
  code: string;
  title: string;
  platformId: PlatformId | 'all';
  category: CategoryId | 'all';
  discountType: 'flat' | 'percent';
  discountValue: number;
  minOrderValue: number;
  maxDiscount: number;
  paymentMethod: CouponPaymentMethod;
  description: string;
  active: boolean;
  expiresAt: string;
}

export type DealTier = 'mega_drop' | 'heavy_discount' | 'hot_deal' | 'standard';

export interface PlatformComparisonEntry {
  platformId: PlatformId;
  platformName: string;
  shortName: string;
  deliveryEta: string;
  localHubs: string;
  status: 'verified_available' | 'excluded_mismatch' | 'unverified_catalog' | 'check_live_store';
  productId?: string;
  productName?: string;
  mrp?: number;
  currentPrice?: number;
  discountPercent?: number;
  inStock?: boolean;
  effectivePrice?: number;
  effectiveDiscountPercent?: number;
  bestCouponCode?: string | null;
  bestCouponSavings?: number;
  priceDiffFromLowest?: number;
  isLowestVerified?: boolean;
  verificationReason?: string;
  buyUrl: string;
}

export interface ProductComparisonResponse {
  productId: string;
  productName: string;
  locationCity: string;
  locationPincode: string;
  checkedAt: string;
  lowestVerifiedPrice: number | null;
  lowestEffectivePrice: number | null;
  entries: PlatformComparisonEntry[];
}

export interface MarketSnapshot {
  products: Product[];
  alerts: PriceAlert[];
  watchRules: WatchRule[];
  coupons: CouponOffer[];
  settings: MarketSettings;
  monetization: MonetizationConfig;
  lastScanAt: string;
  nextScanAt: string;
  scanCount: number;
}

export interface FilterState {
  search: string;
  platformId: PlatformId | 'all';
  category: CategoryId | 'all';
  onlyDropsAboveThreshold: boolean;
  onlyInStock: boolean;
}

export interface PlatformSummary {
  platformId: PlatformId;
  productCount: number;
  activeDropsCount: number;
  averageDiscountPercent: number;
  maxDiscountPercent: number;
  cheapestItemPrice: number;
  topDealProduct: Product | null;
}

export interface PriceHistoryEntry {
  scannedAt: string;
  price: number;
  deltaAmount: number;
  deltaPercent: number;
  discountVsMrp: number;
}

export interface PriceHistorySummary {
  lowestPrice: number;
  lowestAt: string;
  highestPrice: number;
  highestAt: string;
  averagePrice: number;
  netChangeAmount: number;
  netChangePercent: number;
  entries: PriceHistoryEntry[];
}

export type BlogTopicId =
  | 'price_drop'
  | 'top_10_products'
  | 'unique_products'
  | 'deals_offers'
  | 'coupons_offers'
  | 'one_rupee_loot'
  | 'seasonal_sale';

export type BlogSlotHour = 0 | 3 | 6 | 9 | 12 | 15 | 18 | 21;

export type BlogLanguageStyle = 'hinglish' | 'english';

export interface BlogFeaturedDeal {
  title: string;
  platformName: string;
  mrp: number;
  dealPrice: number;
  effectivePrice: number;
  discountPercent: number;
  couponCode?: string | null;
  highlightNote: string;
  imageUrl?: string;
  imageSource?: 'api_original' | 'generated_studio';
  buyUrl: string;
}

export interface BlogPostSection {
  heading: string;
  body: string;
  bullets?: string[];
}

export interface AutoBlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  topicId: BlogTopicId;
  topicLabel: string;
  slotHourIst: BlogSlotHour;
  slotLabelIst: string;
  languageStyle: BlogLanguageStyle;
  publishedAt: string;
  imagePath: string;
  imageAlt: string;
  mediaLicenseNote: string;
  videoHookTitle: string;
  videoHookSubtitle: string;
  labels: string[];
  sections: BlogPostSection[];
  featuredDeals: BlogFeaturedDeal[];
  generatedBy: 'ai_gemini' | 'live_catalog';
  bloggerSynced: boolean;
  bloggerPostUrl?: string;
}

export interface SaleSeasonEvent {
  id: string;
  name: string;
  month: number; // 1-12
  startDay: number;
  endDay: number;
  platforms: string;
  expectedDiscount: string;
  status: 'live' | 'starting_soon' | 'upcoming';
  daysUntilStart: number;
}

export interface AutoBlogConfig {
  blogTitle: string;
  blogTagline: string;
  bloggerUrl: string;
  bloggerBlogId: string;
  mail2BloggerEmail: string;
  webhookUrl: string;
  autoPublishEnabled: boolean;
  languageStyle: BlogLanguageStyle;
  slotTopics: Record<BlogSlotHour, BlogTopicId>;
  lastAutoSlotKey: string | null;
}

export interface AutoBlogState {
  config: AutoBlogConfig;
  posts: AutoBlogPost[];
}

