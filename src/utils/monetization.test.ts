import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultMonetizationConfig,
  buildDirectProductUrl,
  buildExactProductQuery,
  buildPriceHistorySummary,
  buildSevenDayChartSeries,
  DEFAULT_ADSENSE_PUBLISHER_ID,
  isDirectProductPageUrl,
  isSafeExternalHttpsUrl,
  isValidAdSlotId,
  isValidPublisherId,
  normalizePublisherId,
} from './monetization';
import type { Product } from '../types/market';

function makeSampleProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'ngp-fm-boat-airdopes',
    skuGroupId: 'boat-airdopes-141',
    name: 'boAt Airdopes 141 ANC TWS Earbuds',
    brand: 'boAt',
    packSize: '42H Playtime',
    category: 'Instant Electronics',
    platformId: 'flipkart-minutes',
    mrp: 2999,
    currentPrice: 1299,
    previousPrice: 1699,
    discountPercent: 56.7,
    scanDropPercent: 23.5,
    inStock: true,
    deliveryEta: '10 mins',
    productUrl: 'https://www.flipkart.com',
    lastUpdatedAt: '2026-11-26T08:00:00.000Z',
    history: [
      { scannedAt: '2026-11-15T07:00:00.000Z', price: 2499 }, // older than 7 days
      { scannedAt: '2026-11-20T07:00:00.000Z', price: 1999 },
      { scannedAt: '2026-11-23T07:15:00.000Z', price: 1799 },
      { scannedAt: '2026-11-25T07:30:00.000Z', price: 1699 },
      { scannedAt: '2026-11-26T08:00:00.000Z', price: 1299 },
    ],
    ...overrides,
  };
}

test('buildDirectProductUrl generates deduplicated exact product link and appends affiliate params & referral code', () => {
  const product = makeSampleProduct();
  assert.equal(buildExactProductQuery(product).toLowerCase().startsWith('boat boat'), false);

  const url = buildDirectProductUrl(product, {
    platformId: 'flipkart-minutes',
    referralCode: 'NGP50',
    referralNote: 'Extra ₹50 cashback',
    referralBaseUrl: '',
    affiliateParamKey: 'affid',
    affiliateParamValue: 'nagpurdeals99',
  });

  const parsed = new URL(url);
  assert.equal(parsed.hostname, 'dl.flipkart.com');
  assert.equal(parsed.pathname, '/dl/search');
  assert.ok(parsed.searchParams.get('q')?.includes('boAt Airdopes 141'));
  assert.equal(parsed.searchParams.get('q')?.toLowerCase().includes('boat boat'), false);
  assert.equal(parsed.searchParams.get('affid'), 'nagpurdeals99');
  assert.equal(parsed.searchParams.get('ref_code'), 'NGP50');
});

test('buildDirectProductUrl preserves verified canonical SKU URLs for Instamart, Zepto, Blinkit, and Amazon', () => {
  assert.equal(isDirectProductPageUrl('https://www.swiggy.com/instamart/item/S7NTHCV5FV'), true);
  assert.equal(isDirectProductPageUrl('https://www.zepto.com/pn/amul-pasteurised-butter/pvid/044f5990'), true);
  assert.equal(isDirectProductPageUrl('https://blinkit.com/prn/onion-500-g-500-g/prid/3894'), true);
  assert.equal(isDirectProductPageUrl('https://www.swiggy.com/instamart/search?query=Saffola'), false);

  const saffola = makeSampleProduct({
    id: 'ngp-si-saffola-gold',
    platformId: 'swiggy-instamart',
    name: 'Saffola Gold Pro Healthy Lifestyle Oil',
    productUrl: 'https://www.swiggy.com/instamart/item/S7NTHCV5FV',
  });

  const resolvedInstamart = buildDirectProductUrl(saffola, {
    platformId: 'swiggy-instamart',
    referralCode: 'SWIGGYNGP',
    referralNote: '',
    referralBaseUrl: '',
    affiliateParamKey: 'utm_source',
    affiliateParamValue: 'orangedrop',
  });
  assert.equal(
    resolvedInstamart,
    'https://www.swiggy.com/instamart/item/S7NTHCV5FV?utm_source=orangedrop&ref_code=SWIGGYNGP'
  );

  const product = makeSampleProduct({ platformId: 'amazon-fresh' });
  const url = buildDirectProductUrl(
    product,
    {
      platformId: 'amazon-fresh',
      referralCode: '',
      referralNote: '',
      referralBaseUrl: '',
      affiliateParamKey: 'tag',
      affiliateParamValue: 'nagpur-21',
    },
    'https://www.amazon.in/dp/B09N3ZNHTY'
  );
  assert.equal(url, 'https://www.amazon.in/dp/B09N3ZNHTY?tag=nagpur-21');
});

test('AdSense Publisher ID normalization, Slot ID, and external URL validators work accurately', () => {
  assert.equal(normalizePublisherId('pub-6979541537429632'), 'ca-pub-6979541537429632');
  assert.equal(normalizePublisherId('ca-pub-6979541537429632'), 'ca-pub-6979541537429632');
  assert.equal(isValidPublisherId('pub-6979541537429632'), true);
  assert.equal(isValidPublisherId('ca-pub-6979541537429632'), true);
  assert.equal(isValidPublisherId(''), true);
  assert.equal(isValidPublisherId('pub-123'), false);
  assert.equal(isValidPublisherId('<script>alert(1)</script>'), false);

  assert.equal(isValidAdSlotId('9876543210'), true);
  assert.equal(isValidAdSlotId('abc123'), false);

  assert.equal(isSafeExternalHttpsUrl('https://www.bigbasket.com/pd/12345'), true);
  assert.equal(isSafeExternalHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalHttpsUrl('http://localhost:3000/admin'), false);
  assert.equal(isSafeExternalHttpsUrl('https://169.254.169.254/latest/meta-data'), false);
});

test('buildPriceHistorySummary computes min, max, average, net change, and newest-first entries', () => {
  const product = makeSampleProduct();
  const summary = buildPriceHistorySummary(product);

  assert.equal(summary.lowestPrice, 1299);
  assert.equal(summary.highestPrice, 2499);
  assert.equal(summary.entries.length, 5);
  assert.equal(summary.entries[0].price, 1299);
  assert.equal(summary.entries[0].deltaAmount, -400);
});

test('buildSevenDayChartSeries filters to last 7 days in chronological order', () => {
  const product = makeSampleProduct();
  const nowMs = Date.parse('2026-11-26T08:30:00.000Z');
  const series = buildSevenDayChartSeries(product, nowMs);

  // Nov 15 entry should be excluded (11 days ago)
  assert.equal(series.length, 4);
  assert.equal(series[0].price, 1999);
  assert.equal(series[3].price, 1299);
  assert.equal(series[3].mrp, 2999);
  assert.equal(series[3].discountPercent, 56.7);
});

test('buildDefaultMonetizationConfig pre-fills user AdSense Publisher ID and 5 ad placements', () => {
  const cfg = buildDefaultMonetizationConfig(['bigbasket', 'flipkart-minutes']);
  assert.equal(cfg.adsense.publisherId, DEFAULT_ADSENSE_PUBLISHER_ID);
  assert.equal(cfg.adsense.publisherId, 'ca-pub-6979541537429632');
  assert.equal(cfg.adsense.slots.length, 5);
});
