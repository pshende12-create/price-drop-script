import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_PLATFORM_IDS } from '../data/nagpurCatalog';
import type { CouponOffer, Product } from '../types/market';
import { buildDefaultMonetizationConfig } from './monetization';
import {
  buildProductSharePayload,
  buildSocialShareTargets,
  resolveAffiliateShareUrl,
} from './socialShare';

function makeSampleProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'boat-airdopes-141-amz',
    skuGroupId: 'sku-boat-airdopes-141',
    name: 'boAt Airdopes 141 Elite ANC',
    brand: 'boAt',
    category: 'Instant Electronics',
    platformId: 'amazon-fresh',
    packSize: '1 Unit',
    mrp: 3999,
    currentPrice: 1299,
    previousPrice: 1499,
    discountPercent: 68,
    scanDropPercent: 13.3,
    inStock: true,
    deliveryEta: 'Same day',
    lastUpdatedAt: '2026-11-26T18:00:00.000Z',
    productUrl: 'https://www.amazon.in/dp/B09N3ZNHTY',
    history: [
      { scannedAt: '2026-11-25T18:00:00.000Z', price: 1499 },
      { scannedAt: '2026-11-26T18:00:00.000Z', price: 1299 },
    ],
    ...overrides,
  };
}

test('resolveAffiliateShareUrl includes Amazon partner tag=gja-21 for Amazon products', () => {
  const monetization = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  const product = makeSampleProduct({ platformId: 'amazon-fresh' });

  const resolved = resolveAffiliateShareUrl(product, monetization);
  assert.ok(resolved.url.includes('tag=gja-21'), `Expected tag=gja-21 in ${resolved.url}`);
  assert.ok(resolved.url.startsWith('https://www.amazon.in/dp/B09N3ZNHTY'));
  assert.equal(resolved.trackingLabel, 'tag=gja-21');
  assert.equal(resolved.isPrimaryFallback, false);
});

test('resolveAffiliateShareUrl builds Flipkart dl.flipkart.com/dl deeplink with affid=manojbond', () => {
  const monetization = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  const product = makeSampleProduct({
    id: 'fk-earbuds',
    platformId: 'flipkart-minutes',
    productUrl: 'https://www.flipkart.com/boat-airdopes/p/itm123456',
  });

  const resolved = resolveAffiliateShareUrl(product, monetization);
  assert.ok(
    resolved.url.startsWith('https://dl.flipkart.com/dl/'),
    `Expected Flipkart deeplink in ${resolved.url}`
  );
  assert.ok(resolved.url.includes('affid=manojbond'));
  assert.equal(resolved.trackingLabel, 'affid=manojbond');
  assert.equal(resolved.isPrimaryFallback, false);
});

test('resolveAffiliateShareUrl falls back to primary affiliate connector for platforms without an affiliate param', () => {
  const monetization = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  const product = makeSampleProduct({
    id: 'zepto-oil',
    name: 'Fortune Sunlite Oil 1L',
    brand: 'Fortune',
    platformId: 'zepto',
    productUrl: 'https://www.zepto.com/pn/fortune-oil',
  });

  const resolved = resolveAffiliateShareUrl(product, monetization);
  assert.ok(resolved.url.includes('tag=gja-21'), `Expected fallback tag=gja-21 in ${resolved.url}`);
  assert.equal(resolved.isPrimaryFallback, true);
  assert.equal(resolved.trackingLabel, 'tag=gja-21');
});

test('buildProductSharePayload includes product name, current discount, price, coupon, and affiliate URL', () => {
  const monetization = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  const product = makeSampleProduct();
  const coupons: CouponOffer[] = [
    {
      id: 'cpn-amz-10',
      code: 'AMZ100',
      title: 'Flat ₹100 Off Electronics',
      platformId: 'amazon-fresh',
      category: 'Instant Electronics',
      discountType: 'flat',
      discountValue: 100,
      minOrderValue: 999,
      maxDiscount: 100,
      paymentMethod: 'UPI',
      description: 'Extra ₹100 off via UPI on Instant Electronics.',
      active: true,
      expiresAt: '2026-12-31T23:59:59.000Z',
    },
  ];

  const payload = buildProductSharePayload(
    product,
    'Amazon Fresh',
    monetization,
    coupons
  );

  assert.equal(payload.productName, product.name);
  assert.equal(payload.discountPercent, 68);
  assert.equal(payload.bestCouponCode, 'AMZ100');
  assert.ok(payload.message.includes('boAt Airdopes 141 Elite ANC'));
  assert.ok(payload.message.includes('68% OFF'));
  assert.ok(payload.message.includes('AMZ100'));
  assert.ok(payload.message.includes(payload.affiliateUrl));
  assert.ok(payload.affiliateUrl.includes('tag=gja-21'));
});

test('buildSocialShareTargets generates properly encoded WhatsApp, Telegram, X, and Facebook URLs', () => {
  const url = 'https://www.amazon.in/dp/B09N3ZNHTY?tag=gja-21';
  const message = `boAt Airdopes 141 Elite ANC — 68% OFF! Shop via Secret Deals: ${url}`;

  const targets = buildSocialShareTargets(message, url);
  assert.equal(targets.length, 4);

  const byId = Object.fromEntries(targets.map((t) => [t.id, t]));
  assert.ok(byId.whatsapp.href.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(byId.whatsapp.href).includes('boAt Airdopes 141 Elite ANC'));
  assert.ok(decodeURIComponent(byId.whatsapp.href).includes('68% OFF'));
  assert.ok(decodeURIComponent(byId.whatsapp.href).includes('tag=gja-21'));

  assert.ok(byId.telegram.href.startsWith('https://t.me/share/url?url='));
  assert.ok(byId.x.href.startsWith('https://twitter.com/intent/tweet?text='));
  assert.ok(byId.facebook.href.startsWith('https://www.facebook.com/sharer/sharer.php?u='));
});
