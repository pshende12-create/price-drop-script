import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_INDIAN_LOCATION } from '../data/indiaLocations';
import { ALL_PLATFORM_IDS } from '../data/nagpurCatalog';
import type { CouponOffer, Product } from '../types/market';
import {
  buildDefaultCoupons,
  buildLocationPlatformComparison,
  calculateCouponSavings,
  classifyDealTier,
  evaluateProductDeal,
  rankHeavyDiscountDeals,
} from './dealsEngine';
import { buildDefaultMonetizationConfig } from './monetization';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'ngp-bl-boat-airdopes',
    skuGroupId: 'boat-airdopes-141',
    name: 'boAt Airdopes 141 Elite ANC TWS Earbuds (Black)',
    brand: 'boAt',
    packSize: '1 unit',
    category: 'Instant Electronics',
    platformId: 'blinkit',
    mrp: 5990,
    currentPrice: 1199,
    previousPrice: 1299,
    discountPercent: 80.0,
    scanDropPercent: 7.7,
    inStock: true,
    deliveryEta: '11 mins',
    productUrl: 'https://blinkit.com/prn/boat-airdopes-141-elite-anc-tws-earbuds-(black)/prid/702599',
    lastUpdatedAt: '2026-11-26T10:00:00.000Z',
    history: [{ scannedAt: '2026-11-26T10:00:00.000Z', price: 1299 }],
    priceVerification: {
      status: 'verified',
      liveStorePrice: 1299,
      liveStoreMrp: 5990,
      liveInStock: true,
      checkedAt: '2026-11-26T10:00:00.000Z',
      httpStatus: 200,
      source: 'verified_live_check',
      reason: 'Exact Blinkit price verified',
    },
    ...overrides,
  };
}

test('calculateCouponSavings applies flat/percent coupons, respects minOrderValue and maxDiscount cap', () => {
  const sbiCoupon: CouponOffer = {
    id: 'c1',
    code: 'SBIVISA20',
    title: 'SBI Visa 20%',
    platformId: 'blinkit',
    category: 'Instant Electronics',
    discountType: 'percent',
    discountValue: 20,
    minOrderValue: 999,
    maxDiscount: 259,
    paymentMethod: 'Bank Card',
    description: '20% off up to ₹259',
    active: true,
    expiresAt: '2026-12-31T00:00:00.000Z',
  };

  // Blinkit ₹1,299 -> 20% = 260, capped at ₹259 -> ₹1,040 effective!
  const applied = calculateCouponSavings(1299, sbiCoupon);
  assert.equal(applied.eligible, true);
  assert.equal(applied.savings, 259);
  assert.equal(applied.effectivePrice, 1040);
  assert.equal(applied.shortfall, 0);

  // Below minOrderValue
  const ineligible = calculateCouponSavings(799, sbiCoupon);
  assert.equal(ineligible.eligible, false);
  assert.equal(ineligible.savings, 0);
  assert.equal(ineligible.shortfall, 200);
});

test('evaluateProductDeal selects best coupon, calculates effective heavy discount & Mega Drop tier', () => {
  const coupons = buildDefaultCoupons();
  const boat = makeProduct();
  const evalRes = evaluateProductDeal(boat, coupons);

  assert.equal(evalRes.bestCoupon?.code, 'SBIVISADC10');
  assert.equal(evalRes.couponSavings, 119);
  assert.equal(evalRes.effectivePrice, 1080);
  assert.equal(evalRes.effectiveDiscountPercent, 82);
  assert.equal(evalRes.dealTier, 'mega_drop');
  assert.equal(classifyDealTier(45).tier, 'heavy_discount');
  assert.equal(classifyDealTier(28).tier, 'hot_deal');
});

test('rankHeavyDiscountDeals filters by minimum effective discount and orders heaviest deals first', () => {
  const coupons = buildDefaultCoupons();
  const p1 = makeProduct({ id: 'a', mrp: 200, currentPrice: 170, discountPercent: 15, platformId: 'bigbasket', category: 'Fruits & Veg' });
  const p2 = makeProduct({ id: 'b', mrp: 5990, currentPrice: 1299, discountPercent: 78.3 });
  const p3 = makeProduct({ id: 'c', mrp: 200, currentPrice: 110, discountPercent: 45, platformId: 'flipkart-minutes', category: 'Staples & Oils' });

  const ranked = rankHeavyDiscountDeals([p1, p2, p3], coupons, 40);
  assert.deepEqual(
    ranked.map((r) => r.product.id),
    ['b', 'c']
  );
  assert.equal(ranked[0].dealTier, 'mega_drop');
});

test('buildLocationPlatformComparison returns all serviceable platforms in location with verified winner first', () => {
  const coupons = buildDefaultCoupons();
  const monetization = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  const blinkitBoat = makeProduct();
  const flipkartOosBoat = makeProduct({
    id: 'ngp-fm-boat-airdopes',
    platformId: 'flipkart-minutes',
    currentPrice: 1799,
    inStock: false,
    priceVerification: {
      status: 'mismatch_hidden',
      liveStorePrice: 1799,
      liveStoreMrp: 5990,
      liveInStock: false,
      checkedAt: '2026-11-26T10:00:00.000Z',
      httpStatus: 200,
      source: 'out_of_stock',
      reason: 'Flipkart shows ₹1,799 & Out of Stock',
    },
  });

  const comparison = buildLocationPlatformComparison(
    blinkitBoat,
    [blinkitBoat, flipkartOosBoat],
    DEFAULT_INDIAN_LOCATION,
    coupons,
    monetization
  );

  assert.equal(comparison.entries.length, DEFAULT_INDIAN_LOCATION.serviceablePlatforms.length);
  assert.equal(comparison.entries[0].platformId, 'blinkit');
  assert.equal(comparison.entries[0].status, 'verified_available');
  assert.equal(comparison.entries[0].isLowestVerified, true);
  assert.equal(comparison.entries[0].effectivePrice, 1080);

  const flipkartRow = comparison.entries.find((e) => e.platformId === 'flipkart-minutes');
  assert.equal(flipkartRow?.status, 'excluded_mismatch');
  assert.equal(flipkartRow?.inStock, false);

  const zeptoRow = comparison.entries.find((e) => e.platformId === 'zepto');
  assert.equal(zeptoRow?.status, 'check_live_store');
  assert.ok(zeptoRow?.buyUrl.includes('zeptonow.com'));
});
