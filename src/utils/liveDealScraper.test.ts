import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFlipkartLiveDealsSearchUrl,
  convertScrapedDealToProduct,
  mergeDiscoveredLiveDeals,
  normalizeFlipkartImageUrl,
  parseFlipkartLiveCatalogHtml,
  selectRotatingDealBuckets,
} from './liveDealScraper';

const SAMPLE_FLIPKART_HTML = `<!doctype html><html><body><script>window.__INITIAL_STATE__ = ${JSON.stringify({
  pageDataV4: {
    page: {
      data: {
        '10003': [
          {
            widget: {
              data: {
                products: [
                  {
                    productInfo: {
                      value: {
                        id: 'ACCG86JCHKWFCYQR',
                        titles: {
                          title: 'Portronics USB Type C Cable 3 A 1.2 m Konnect L',
                        },
                        pricing: {
                          prices: [
                            { strikeOff: true, value: 699 },
                            { strikeOff: false, value: 159 },
                          ],
                          totalDiscount: 77,
                        },
                        availability: { displayState: 'IN_STOCK' },
                        rating: { average: 4.3 },
                        media: {
                          images: [
                            {
                              url: 'http://rukmini1.flixcart.com/image/{@width}/{@height}/xif0q/cable.jpeg?q={@quality}',
                            },
                          ],
                        },
                        baseUrl: '/portronics-usb-type-c-cable/p/itmc6907?pid=ACCG86JCHKWFCYQR',
                      },
                    },
                  },
                  {
                    productInfo: {
                      value: {
                        id: 'OUTOFSTOCK1',
                        titles: { title: 'Out of Stock Earbuds' },
                        pricing: {
                          prices: [
                            { strikeOff: true, value: 2999 },
                            { strikeOff: false, value: 999 },
                          ],
                          totalDiscount: 66,
                        },
                        availability: { displayState: 'OUT_OF_STOCK' },
                        baseUrl: '/oos/p/itm1?pid=OUTOFSTOCK1',
                      },
                    },
                  },
                ],
              },
            },
          },
        ],
      },
    },
  },
})};</script></body></html>`;

test('normalizeFlipkartImageUrl converts template URL to https 400x400 CDN URL', () => {
  const normalized = normalizeFlipkartImageUrl(
    'http://rukmini1.flixcart.com/image/{@width}/{@height}/xif0q/cable.jpeg?q={@quality}'
  );
  assert.equal(
    normalized,
    'https://rukminim2.flixcart.com/image/400/400/xif0q/cable.jpeg?q=80'
  );
});

test('parseFlipkartLiveCatalogHtml extracts in-stock discounted items with exact price and MRP', () => {
  const deals = parseFlipkartLiveCatalogHtml(SAMPLE_FLIPKART_HTML, 'Instant Electronics');
  assert.equal(deals.length, 1);
  assert.equal(deals[0].externalId, 'ACCG86JCHKWFCYQR');
  assert.equal(deals[0].brand, 'Portronics');
  assert.equal(deals[0].currentPrice, 159);
  assert.equal(deals[0].mrp, 699);
  assert.equal(deals[0].discountPercent, 77.3);
  assert.equal(
    deals[0].imageUrl,
    'https://rukminim2.flixcart.com/image/400/400/xif0q/cable.jpeg?q=80'
  );
  assert.equal(
    deals[0].productUrl,
    'https://www.flipkart.com/portronics-usb-type-c-cable/p/itmc6907?pid=ACCG86JCHKWFCYQR'
  );
});

test('selectRotatingDealBuckets rotates across days and scan cursors', () => {
  const day1 = Date.parse('2026-11-28T06:00:00Z');
  const day2 = Date.parse('2026-11-29T06:00:00Z');
  const b1 = selectRotatingDealBuckets(day1, 0, 2);
  const b2 = selectRotatingDealBuckets(day2, 0, 2);
  const b3 = selectRotatingDealBuckets(day1, 2, 2);

  assert.equal(b1.length, 2);
  assert.notEqual(b1[0].id, b2[0].id);
  assert.notEqual(b1[0].id, b3[0].id);
  assert.match(buildFlipkartLiveDealsSearchUrl(b1[0]), /^https:\/\/www\.flipkart\.com\/search\?q=/);
});

test('mergeDiscoveredLiveDeals adds fresh items and records real price changes in history', () => {
  const deals = parseFlipkartLiveCatalogHtml(SAMPLE_FLIPKART_HTML, 'Instant Electronics');
  const t1 = Date.parse('2026-11-28T10:00:00Z');
  const firstMerge = mergeDiscoveredLiveDeals([], deals, t1, 20);
  assert.equal(firstMerge.addedCount, 1);
  assert.equal(firstMerge.products.length, 1);
  assert.equal(firstMerge.products[0].currentPrice, 159);
  assert.equal(firstMerge.products[0].priceVerification?.status, 'verified');

  // Second scan with real price drop from ₹159 -> ₹119
  const droppedDeal = { ...deals[0], currentPrice: 119, discountPercent: 83.0 };
  const t2 = Date.parse('2026-11-28T10:30:00Z');
  const secondMerge = mergeDiscoveredLiveDeals(firstMerge.products, [droppedDeal], t2, 20);
  assert.equal(secondMerge.addedCount, 0);
  assert.equal(secondMerge.updatedPriceCount, 1);
  assert.equal(secondMerge.products[0].currentPrice, 119);
  assert.equal(secondMerge.products[0].previousPrice, 159);
  assert.equal(
    secondMerge.products[0].history[secondMerge.products[0].history.length - 1].price,
    119
  );
});

test('convertScrapedDealToProduct creates verified api_original product', () => {
  const deals = parseFlipkartLiveCatalogHtml(SAMPLE_FLIPKART_HTML, 'Instant Electronics');
  const prod = convertScrapedDealToProduct(deals[0], Date.parse('2026-11-28T10:00:00Z'));
  assert.equal(prod.imageSource, 'api_original');
  assert.equal(prod.priceVerification?.status, 'verified');
  assert.equal(prod.priceVerification?.source, 'live_store_page');
});
