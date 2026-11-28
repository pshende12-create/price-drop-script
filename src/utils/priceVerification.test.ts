import assert from 'node:assert/strict';
import test from 'node:test';
import type { Product } from '../types/market';
import {
  evaluateCrossCheckResult,
  extractLiveOfferFromHtml,
  isProductVisibleInMarket,
  reconcileProductsWithLiveChecks,
  type LiveOfferProbe,
} from './priceVerification';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'ngp-bl-boat-airdopes',
    skuGroupId: 'boat-airdopes-141',
    name: 'boAt Airdopes 141 Elite ANC TWS Earbuds',
    brand: 'boAt',
    packSize: '1 unit',
    category: 'Instant Electronics',
    platformId: 'blinkit',
    mrp: 5990,
    currentPrice: 1299,
    previousPrice: 1299,
    discountPercent: 78.3,
    scanDropPercent: 0,
    inStock: true,
    deliveryEta: '11 mins',
    productUrl: 'https://blinkit.com/prn/boat-airdopes-141-elite-anc-tws-earbuds-(black)/prid/702599',
    lastUpdatedAt: '2026-11-26T10:00:00.000Z',
    history: [{ scannedAt: '2026-11-26T10:00:00.000Z', price: 1299 }],
    ...overrides,
  };
}

test('extractLiveOfferFromHtml extracts price, MRP, and stock from JSON-LD, meta tags, and embedded JSON', () => {
  const jsonLdHtml = `
    <html><head>
      <script type="application/ld+json">
        {"@context":"https://schema.org","@type":"Product","name":"boAt Airdopes","offers":{"@type":"Offer","price":"1299","highPrice":"5990","availability":"https://schema.org/InStock"}}
      </script>
    </head></html>
  `;
  const ldRes = extractLiveOfferFromHtml(jsonLdHtml);
  assert.equal(ldRes.livePrice, 1299);
  assert.equal(ldRes.liveMrp, 5990);
  assert.equal(ldRes.liveInStock, true);
  assert.equal(ldRes.method, 'jsonld');

  const metaHtml = `
    <html><head>
      <meta property="product:price:amount" content="1799" />
      <meta property="product:availability" content="OutOfStock" />
    </head></html>
  `;
  const metaRes = extractLiveOfferFromHtml(metaHtml);
  assert.equal(metaRes.livePrice, 1799);
  assert.equal(metaRes.liveInStock, false);
  assert.equal(metaRes.method, 'meta');

  const emptyOfferHtml = `
    <script type="application/ld+json">
      {"@type":"Product","offers":{"@type":"Offer","price":"","availability":"https://schema.org/InStock"}}
    </script>
  `;
  const emptyRes = extractLiveOfferFromHtml(emptyOfferHtml);
  assert.equal(emptyRes.livePrice, null);
  assert.equal(emptyRes.liveInStock, true);
});

test('evaluateCrossCheckResult verifies exact match and hides price mismatches or out-of-stock listings', () => {
  const checkedAt = '2026-11-26T10:15:00.000Z';
  const product = makeProduct({ currentPrice: 1299, mrp: 5990 });

  // Exact live price match -> verified
  const exact = evaluateCrossCheckResult(
    product,
    { httpStatus: 200, livePrice: 1299, liveMrp: 5990, liveInStock: true, blocked: false, method: 'jsonld' },
    checkedAt
  );
  assert.equal(exact.status, 'verified');
  assert.equal(exact.liveStorePrice, 1299);

  // Price mismatch (e.g. listed ₹1,299 vs store ₹1,799) -> hidden!
  const mismatch = evaluateCrossCheckResult(
    product,
    { httpStatus: 200, livePrice: 1799, liveMrp: 5990, liveInStock: true, blocked: false, method: 'jsonld' },
    checkedAt
  );
  assert.equal(mismatch.status, 'mismatch_hidden');
  assert.equal(mismatch.source, 'price_mismatch');
  assert.equal(mismatch.liveStorePrice, 1799);

  // Out of stock / Notify Me -> hidden!
  const oos = evaluateCrossCheckResult(
    product,
    { httpStatus: 200, livePrice: 1299, liveMrp: 5990, liveInStock: false, blocked: false, method: 'jsonld' },
    checkedAt
  );
  assert.equal(oos.status, 'mismatch_hidden');
  assert.equal(oos.source, 'out_of_stock');

  // Store blocked (403) on unverified item -> hidden!
  const blocked = evaluateCrossCheckResult(
    product,
    { httpStatus: 403, livePrice: null, liveMrp: null, liveInStock: null, blocked: true, method: 'none' },
    checkedAt
  );
  assert.equal(blocked.status, 'unverifiable_hidden');
  assert.equal(blocked.source, 'store_blocked');
});

test('isProductVisibleInMarket strictly hides unverified, mismatched, and out-of-stock products', () => {
  const verified = makeProduct({
    inStock: true,
    priceVerification: {
      status: 'verified',
      liveStorePrice: 1299,
      liveStoreMrp: 5990,
      liveInStock: true,
      checkedAt: '2026-11-26T10:00:00.000Z',
      httpStatus: 200,
      source: 'verified_live_check',
      reason: 'Exact price verified',
    },
  });
  const mismatched = makeProduct({
    inStock: true,
    priceVerification: {
      status: 'mismatch_hidden',
      liveStorePrice: 1799,
      liveStoreMrp: 5990,
      liveInStock: true,
      checkedAt: '2026-11-26T10:00:00.000Z',
      httpStatus: 200,
      source: 'price_mismatch',
      reason: 'Price mismatch',
    },
  });
  const unverified = makeProduct({ priceVerification: undefined });

  assert.equal(isProductVisibleInMarket(verified, true), true);
  assert.equal(isProductVisibleInMarket(mismatched, true), false);
  assert.equal(isProductVisibleInMarket(unverified, true), false);
  assert.equal(isProductVisibleInMarket({ ...verified, inStock: false }, true), false);
});

test('reconcileProductsWithLiveChecks never synthetically drifts prices and hides mismatches', () => {
  const verifiedBlinkit = makeProduct({
    id: 'p-blinkit',
    currentPrice: 1299,
    mrp: 5990,
    priceVerification: {
      status: 'verified',
      liveStorePrice: 1299,
      liveStoreMrp: 5990,
      liveInStock: true,
      checkedAt: '2026-11-26T09:45:00.000Z',
      httpStatus: null,
      source: 'verified_live_check',
      reason: 'Live Blinkit check verified',
    },
  });
  const mismatchedFlipkart = makeProduct({
    id: 'p-flipkart',
    platformId: 'flipkart-minutes',
    currentPrice: 966,
    mrp: 5990,
  });

  const probes = new Map<string, LiveOfferProbe>([
    ['p-blinkit', { httpStatus: 403, livePrice: null, liveMrp: null, liveInStock: null, blocked: true, method: 'none' }],
    ['p-flipkart', { httpStatus: 200, livePrice: 1799, liveMrp: 5990, liveInStock: false, blocked: false, method: 'jsonld' }],
  ]);

  const result = reconcileProductsWithLiveChecks(
    [verifiedBlinkit, mismatchedFlipkart],
    probes,
    [],
    25,
    Date.parse('2026-11-26T10:15:00.000Z')
  );

  // Never drifts Blinkit's verified ₹1,299 price!
  assert.equal(result.products[0].currentPrice, 1299);
  assert.equal(result.products[0].priceVerification?.status, 'verified');

  // Hides Flipkart mismatch / out-of-stock item!
  assert.equal(result.products[1].priceVerification?.status, 'mismatch_hidden');
  assert.equal(result.products[1].inStock, false);
  assert.equal(result.verifiedCount, 1);
  assert.equal(result.hiddenCount, 1);
  assert.equal(result.newAlerts.length, 0);
});
