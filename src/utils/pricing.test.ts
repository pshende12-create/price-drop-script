import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCrossStoreComparisons,
  calculateDiscountPercent,
  calculateDropFromPrevious,
  computePlatformSummaries,
  evaluateAlertTrigger,
  filterProducts,
  formatCountdown,
  getProductComparisonHint,
  getSevenDayLowPrice,
  isValidStoreUrl,
  runMarketScanStep,
  sortProducts,
} from './pricing';
import type { Product, WatchRule } from '../types/market';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p-1',
    skuGroupId: 'sku-1',
    name: 'Fortune Sunlite Refined Sunflower Oil',
    brand: 'Fortune',
    packSize: '1 L',
    category: 'Staples & Oils',
    platformId: 'bigbasket',
    mrp: 200,
    currentPrice: 140,
    previousPrice: 170,
    discountPercent: 30,
    scanDropPercent: 17.6,
    inStock: true,
    deliveryEta: '18 mins',
    productUrl: 'https://www.bigbasket.com/pd/fortune-sunlite',
    lastUpdatedAt: '2026-11-25T10:00:00.000Z',
    history: [
      { scannedAt: '2026-11-25T09:45:00.000Z', price: 170 },
      { scannedAt: '2026-11-25T10:00:00.000Z', price: 140 },
    ],
    ...overrides,
  };
}

test('calculateDiscountPercent computes exact percentages and clamps edge cases', () => {
  assert.equal(calculateDiscountPercent(200, 150), 25);
  assert.equal(calculateDiscountPercent(200, 140), 30);
  assert.equal(calculateDiscountPercent(100, 120), 0);
  assert.equal(calculateDiscountPercent(0, 50), 0);
});

test('calculateDropFromPrevious handles drops and rebounds accurately', () => {
  assert.equal(calculateDropFromPrevious(100, 75), 25);
  assert.equal(calculateDropFromPrevious(100, 110), -10);
  assert.equal(calculateDropFromPrevious(0, 50), 0);
});

test('evaluateAlertTrigger triggers at or above 25% threshold and respects custom rules', () => {
  const dropped = makeProduct({ mrp: 200, currentPrice: 150, discountPercent: 25, scanDropPercent: 5 });
  assert.equal(evaluateAlertTrigger(dropped, 25).triggered, true);

  const minorDrop = makeProduct({ mrp: 200, currentPrice: 160, discountPercent: 20, scanDropPercent: 4 });
  assert.equal(evaluateAlertTrigger(minorDrop, 25).triggered, false);

  const customRule: WatchRule = {
    id: 'rule-1',
    productId: minorDrop.id,
    targetDropPercent: 18,
    targetPrice: 165,
    createdAt: '2026-11-25T09:00:00.000Z',
  };
  assert.equal(evaluateAlertTrigger(minorDrop, 25, customRule).triggered, true);

  const outOfStock = makeProduct({ discountPercent: 40, inStock: false });
  assert.equal(evaluateAlertTrigger(outOfStock, 25).triggered, false);
});

test('sortProducts sorts price-wise and discount-wise accurately', () => {
  const items: Product[] = [
    makeProduct({ id: 'a', currentPrice: 320, discountPercent: 15, scanDropPercent: 2 }),
    makeProduct({ id: 'b', currentPrice: 95, discountPercent: 42, scanDropPercent: 14 }),
    makeProduct({ id: 'c', currentPrice: 180, discountPercent: 28, scanDropPercent: 19 }),
  ];

  assert.deepEqual(
    sortProducts(items, 'price_asc').map((p) => p.id),
    ['b', 'c', 'a']
  );
  assert.deepEqual(
    sortProducts(items, 'price_desc').map((p) => p.id),
    ['a', 'c', 'b']
  );
  assert.deepEqual(
    sortProducts(items, 'discount_desc').map((p) => p.id),
    ['b', 'c', 'a']
  );
  assert.deepEqual(
    sortProducts(items, 'discount_asc').map((p) => p.id),
    ['a', 'c', 'b']
  );
  assert.deepEqual(
    sortProducts(items, 'drop_desc').map((p) => p.id),
    ['c', 'b', 'a']
  );
});

test('filterProducts filters by platform, category, query, and 25%+ threshold', () => {
  const items: Product[] = [
    makeProduct({ id: '1', name: 'Nagpur Santra Oranges', platformId: 'flipkart-minutes', category: 'Fruits & Veg', discountPercent: 34 }),
    makeProduct({ id: '2', name: 'Amul Taaza Milk', platformId: 'bigbasket', category: 'Dairy & Eggs', discountPercent: 12 }),
    makeProduct({ id: '3', name: 'Tata Tea Gold', platformId: 'flipkart-minutes', category: 'Snacks & Drinks', discountPercent: 27 }),
  ];

  const onlyFlipkart25 = filterProducts(
    items,
    { search: '', platformId: 'flipkart-minutes', category: 'all', onlyDropsAboveThreshold: true, onlyInStock: false },
    25
  );
  assert.deepEqual(onlyFlipkart25.map((p) => p.id), ['1', '3']);

  const searchTea = filterProducts(
    items,
    { search: 'tata', platformId: 'all', category: 'all', onlyDropsAboveThreshold: false, onlyInStock: false },
    25
  );
  assert.deepEqual(searchTea.map((p) => p.id), ['3']);
});

test('runMarketScanStep never synthetically drifts prices and alerts only on verified drops', () => {
  const items: Product[] = [
    makeProduct({ id: 'p-1', mrp: 500, currentPrice: 440, discountPercent: 12 }),
    makeProduct({ id: 'p-2', mrp: 300, currentPrice: 270, discountPercent: 10 }),
  ];

  const nowMs = Date.parse('2026-11-25T10:15:00.000Z');

  // Without verified observations, prices must remain exact (zero synthetic drift)
  const unchanged = runMarketScanStep(items, [], 25, nowMs);
  assert.equal(unchanged.products[0].currentPrice, 440);
  assert.equal(unchanged.products[1].currentPrice, 270);
  assert.equal(unchanged.newAlerts.length, 0);

  // With a verified live drop >=25% off MRP, price updates accurately and emits an alert
  const verifiedObs = new Map([['p-1', { livePrice: 350, liveMrp: 500, inStock: true }]]);
  const verifiedRes = runMarketScanStep(items, [], 25, nowMs, verifiedObs);
  assert.equal(verifiedRes.products[0].currentPrice, 350);
  assert.equal(verifiedRes.products[0].discountPercent, 30);
  assert.equal(verifiedRes.products[0].history.length, 3);
  assert.equal(verifiedRes.products[1].currentPrice, 270);
  assert.equal(verifiedRes.newAlerts.length, 1);
  assert.equal(verifiedRes.newAlerts[0].newPrice, 350);
});

test('isValidStoreUrl allows verified Indian instant-commerce domains and blocks unsafe URLs', () => {
  assert.equal(isValidStoreUrl('https://www.bigbasket.com/pd/123'), true);
  assert.equal(isValidStoreUrl('https://www.flipkart.com/minutes'), true);
  assert.equal(isValidStoreUrl('https://www.zepto.com/pn/amul-butter/pvid/123'), true);
  assert.equal(isValidStoreUrl('https://www.swiggy.com/instamart/item/S7NTHCV5FV'), true);
  assert.equal(isValidStoreUrl('https://instamart.in/p/123'), true);
  assert.equal(isValidStoreUrl('javascript:alert(1)'), false);
  assert.equal(isValidStoreUrl('http://www.bigbasket.com/pd/123'), false);
  assert.equal(isValidStoreUrl('https://evil.example.com/phish'), false);
});

test('formatCountdown formats 15-minute intervals cleanly', () => {
  assert.equal(formatCountdown(15 * 60 * 1000), '15:00');
  assert.equal(formatCountdown(65 * 1000), '01:05');
  assert.equal(formatCountdown(0), '00:00');
});

test('computePlatformSummaries ranks platforms by active 25%+ drops', () => {
  const items: Product[] = [
    makeProduct({ id: '1', platformId: 'bigbasket', discountPercent: 30 }),
    makeProduct({ id: '2', platformId: 'flipkart-minutes', discountPercent: 35 }),
    makeProduct({ id: '3', platformId: 'flipkart-minutes', discountPercent: 28 }),
  ];
  const summaries = computePlatformSummaries(items, ['bigbasket', 'flipkart-minutes'], 25);
  assert.equal(summaries[0].platformId, 'flipkart-minutes');
  assert.equal(summaries[0].activeDropsCount, 2);
  assert.equal(summaries[1].activeDropsCount, 1);
});

test('buildCrossStoreComparisons groups matching SKUs, computes spread, and ranks cheapest store first', () => {
  const items: Product[] = [
    makeProduct({ id: 'oil-bb', skuGroupId: 'fortune-1l', platformId: 'bigbasket', currentPrice: 145 }),
    makeProduct({ id: 'oil-dm', skuGroupId: 'fortune-1l', platformId: 'dmart-ready', currentPrice: 118 }),
    makeProduct({ id: 'oil-fm', skuGroupId: 'fortune-1l', platformId: 'flipkart-minutes', currentPrice: 132 }),
    makeProduct({ id: 'single-item', skuGroupId: 'only-one-store', platformId: 'zepto', currentPrice: 99 }),
  ];

  const multiStore = buildCrossStoreComparisons(items, 2);
  assert.equal(multiStore.length, 1);
  assert.equal(multiStore[0].skuGroupId, 'fortune-1l');
  assert.equal(multiStore[0].lowestPrice, 118);
  assert.equal(multiStore[0].highestPrice, 145);
  assert.equal(multiStore[0].priceSpread, 27);
  assert.equal(multiStore[0].bestOffer.id, 'oil-dm');
  assert.deepEqual(
    multiStore[0].offers.map((o) => o.id),
    ['oil-dm', 'oil-fm', 'oil-bb']
  );

  const hintForBest = getProductComparisonHint(items, items[1]);
  assert.equal(hintForBest.storeCount, 3);
  assert.equal(hintForBest.isLowestInNagpur, true);
  assert.equal(hintForBest.cheaperByAmount, 0);

  const hintForExpensive = getProductComparisonHint(items, items[0]);
  assert.equal(hintForExpensive.isLowestInNagpur, false);
  assert.equal(hintForExpensive.cheaperByAmount, 27);
  assert.equal(hintForExpensive.cheapestPlatformId, 'dmart-ready');
});

test('getSevenDayLowPrice computes minimum price across recent history and current price', () => {
  const prod = makeProduct({
    currentPrice: 140,
    history: [
      { scannedAt: '2026-11-20T09:00:00.000Z', price: 165 },
      { scannedAt: '2026-11-23T09:00:00.000Z', price: 129 },
      { scannedAt: '2026-11-25T10:00:00.000Z', price: 140 },
    ],
  });
  assert.equal(getSevenDayLowPrice(prod), 129);
});
