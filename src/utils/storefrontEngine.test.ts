import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INDIAN_LOCATION } from '../data/indiaLocations';
import { ALL_PLATFORM_IDS, buildSeedMarketState } from '../data/nagpurCatalog';
import type { AffiliateApiConnector, Product } from '../types/market';
import { buildDefaultCoupons } from './dealsEngine';
import { buildDefaultMonetizationConfig } from './monetization';
import { extractOriginalProductImageFromHtml } from './priceVerification';
import {
  buildPartnerPromotedDeals,
  buildUniversalSearchComparison,
  getPriceTrendInfo,
} from './storefrontEngine';

test('getPriceTrendInfo identifies down, up, and stable price trends accurately', () => {
  const seed = buildSeedMarketState(Date.now());
  const base = seed.products[0];

  const down = getPriceTrendInfo({ ...base, scanDropPercent: 12.5 });
  assert.equal(down.direction, 'down');
  assert.equal(down.percentChange, 12.5);
  assert.equal(down.label, '12.5%');

  const up = getPriceTrendInfo({ ...base, scanDropPercent: -6.4 });
  assert.equal(up.direction, 'up');
  assert.equal(up.percentChange, 6.4);
  assert.equal(up.label, '6.4%');

  const stable = getPriceTrendInfo({ ...base, scanDropPercent: 0 });
  assert.equal(stable.direction, 'stable');
  assert.equal(stable.percentChange, 0);
});

test('extractOriginalProductImageFromHtml extracts JSON-LD and og:image while rejecting unsafe URLs', () => {
  const ldHtml = `<html><head><script type="application/ld+json">{"@type":"Product","image":"https://m.media-amazon.com/images/I/71boat141.jpg"}</script></head></html>`;
  assert.equal(
    extractOriginalProductImageFromHtml(ldHtml),
    'https://m.media-amazon.com/images/I/71boat141.jpg'
  );

  const ogHtml = `<html><head><meta property="og:image" content="https://rukminim2.flixcart.com/image/832/832/xif0q/watch.jpeg" /></head></html>`;
  assert.equal(
    extractOriginalProductImageFromHtml(ogHtml),
    'https://rukminim2.flixcart.com/image/832/832/xif0q/watch.jpeg'
  );

  const unsafeHtml = `<html><head><meta property="og:image" content="http://127.0.0.1/secret.jpg" /></head></html>`;
  assert.equal(extractOriginalProductImageFromHtml(unsafeHtml), null);
});

test('buildPartnerPromotedDeals automatically generates Amazon, Flipkart, and future Admin affiliate partner deals', () => {
  const monetization = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  const futurePartner: AffiliateApiConnector = {
    id: 'aff-cuelinks-partner',
    companyName: 'Cuelinks India Deals',
    providerType: 'cuelinks',
    applicationName: 'SecretDeals',
    applicationId: 'cl-9988',
    partnerTag: 'cue-secret-21',
    affiliateParamKey: 'subid',
    apiVersion: '2.0',
    marketplace: 'linksredirect.com',
    apiBaseUrl: 'https://www.cuelinks.com/api/v2',
    oauthTokenUrl: '',
    affiliateLinkTemplate: 'https://linksredirect.com/?q={query}&subid={tag}',
    credentialIdEnvVar: '',
    secretEnvVar: '',
    platformId: 'all',
    notes: 'Multi-merchant Indian cashback & fashion offers',
    active: true,
    isPrimaryFallback: false,
    createdAt: '2026-11-27T00:00:00.000Z',
    updatedAt: '2026-11-27T00:00:00.000Z',
  };
  monetization.affiliateApis = [...monetization.affiliateApis, futurePartner];

  const promoted = buildPartnerPromotedDeals(monetization, DEFAULT_INDIAN_LOCATION);
  const amzDeals = promoted.filter((d) => d.providerType === 'amazon-creators');
  const fkDeals = promoted.filter((d) => d.providerType === 'flipkart-affiliate');
  const cueDeals = promoted.filter((d) => d.providerType === 'cuelinks');

  assert.ok(amzDeals.length >= 4);
  assert.ok(amzDeals.every((d) => d.affiliateUrl.includes('tag=gja-21')));

  assert.ok(fkDeals.length >= 4);
  assert.ok(
    fkDeals.every(
      (d) =>
        d.affiliateUrl.startsWith('https://dl.flipkart.com/dl/') &&
        d.affiliateUrl.includes('affid=manojbond')
    )
  );

  assert.ok(cueDeals.length >= 2);
  assert.ok(cueDeals.every((d) => d.affiliateUrl.includes('subid=cue-secret-21')));
});

test('buildUniversalSearchComparison compares a searched product across all stores & affiliate partners', () => {
  const now = Date.now();
  const seed = buildSeedMarketState(now);
  const monetization = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  const coupons = buildDefaultCoupons(now);

  const comparison = buildUniversalSearchComparison(
    'boAt Airdopes 141',
    seed.products,
    DEFAULT_INDIAN_LOCATION,
    monetization,
    coupons
  );

  assert.ok(comparison.matchedCatalogCount >= 1);
  assert.ok(comparison.offers.length >= 8);
  assert.ok(comparison.offers.some((o) => o.isLowestPrice));

  const amzOffer = comparison.offers.find((o) => o.platformId === 'amazon-fresh');
  const fkOffer = comparison.offers.find((o) => o.platformId === 'flipkart-minutes');
  assert.ok(amzOffer && amzOffer.buyUrl.includes('tag=gja-21'));
  assert.ok(fkOffer && fkOffer.buyUrl.includes('affid=manojbond'));

  // Searching an arbitrary brand-new product not in catalog still builds live affiliate comparison across all stores!
  const customSearch = buildUniversalSearchComparison(
    'Apple iPhone 16 128GB',
    seed.products as Product[],
    DEFAULT_INDIAN_LOCATION,
    monetization,
    coupons
  );
  assert.ok(customSearch.offers.length >= 8);
  const amzIphone = customSearch.offers.find((o) => o.platformId === 'amazon-fresh');
  const fkIphone = customSearch.offers.find((o) => o.platformId === 'flipkart-minutes');
  assert.ok(amzIphone?.buyUrl.includes('iPhone') && amzIphone?.buyUrl.includes('tag=gja-21'));
  assert.ok(fkIphone?.buyUrl.startsWith('https://dl.flipkart.com/dl/') && fkIphone?.buyUrl.includes('affid=manojbond'));
});
