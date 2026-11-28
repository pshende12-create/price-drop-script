import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INDIAN_LOCATION } from '../data/indiaLocations';
import { ALL_PLATFORM_IDS } from '../data/nagpurCatalog';
import type { Product } from '../types/market';
import { buildDefaultMonetizationConfig } from './monetization';
import {
  buildAmazonCheckoutDeepLink,
  buildQuickPurchaseLinks,
  extractAmazonAsin,
} from './quickPurchase';

const SAMPLE_BLINKIT_PRODUCT: Product = {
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
  discountPercent: 80,
  scanDropPercent: 7.7,
  inStock: true,
  deliveryEta: '12 mins',
  productUrl:
    'https://blinkit.com/prn/boat-airdopes-141-elite-anc-tws-earbuds-(black)/prid/702599',
  lastUpdatedAt: new Date().toISOString(),
  history: [],
  priceVerification: {
    status: 'verified',
    liveStorePrice: 1199,
    liveStoreMrp: 5990,
    liveInStock: true,
    checkedAt: new Date().toISOString(),
    httpStatus: 200,
    source: 'verified_live_check',
    reason: 'Exact live price verified',
  },
};

const SAMPLE_AMAZON_PRODUCT: Product = {
  ...SAMPLE_BLINKIT_PRODUCT,
  id: 'ngp-amz-boat-airdopes',
  platformId: 'amazon-fresh',
  currentPrice: 1399,
  productUrl: 'https://www.amazon.in/dp/B0B8ZPS1YS',
};

const SAMPLE_FLIPKART_PRODUCT: Product = {
  ...SAMPLE_BLINKIT_PRODUCT,
  id: 'ngp-fm-boat-airdopes',
  platformId: 'flipkart-minutes',
  currentPrice: 1499,
  productUrl:
    'https://www.flipkart.com/boat-airdopes-141-elite-anc-bluetooth/p/itm9034087dd934c',
};

test('extractAmazonAsin and buildAmazonCheckoutDeepLink build valid Amazon cart checkout URL', () => {
  const asin = extractAmazonAsin('https://www.amazon.in/dp/B0B8ZPS1YS?ref=xyz');
  assert.equal(asin, 'B0B8ZPS1YS');

  const checkoutUrl = buildAmazonCheckoutDeepLink('B0B8ZPS1YS', 'gja-21');
  assert.ok(checkoutUrl.startsWith('https://www.amazon.in/gp/aws/cart/add.html?'));
  assert.ok(checkoutUrl.includes('ASIN.1=B0B8ZPS1YS'));
  assert.ok(checkoutUrl.includes('AssociateTag=gja-21'));
});

test('buildQuickPurchaseLinks generates deep links for every supported platform + future affiliate partners', () => {
  const monetization = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  const baseConnector = monetization.affiliateApis![0];
  monetization.affiliateApis = [
    ...(monetization.affiliateApis ?? []),
    {
      ...baseConnector,
      id: 'aff-cuelinks',
      companyName: 'Cuelinks',
      providerType: 'cuelinks',
      marketplace: 'India',
      partnerTag: 'cue-8899',
      affiliateParamKey: 'subid',
      apiBaseUrl: 'https://www.cuelinks.com/api/v2/offers.json',
      affiliateLinkTemplate: 'https://www.cuelinks.com/search?q={query}&subid={tag}',
      credentialIdEnvVar: '',
      secretEnvVar: '',
      active: true,
      isPrimaryFallback: false,
      notes: 'Cuelinks partner',
    },
  ];

  const links = buildQuickPurchaseLinks(
    SAMPLE_BLINKIT_PRODUCT,
    [SAMPLE_BLINKIT_PRODUCT, SAMPLE_AMAZON_PRODUCT, SAMPLE_FLIPKART_PRODUCT],
    DEFAULT_INDIAN_LOCATION,
    monetization
  );

  // 8 core Indian platforms + 1 custom connector = 9 quick purchase buttons
  assert.equal(links.length, 9);

  // Current platform (Blinkit) comes first with exact price
  assert.equal(links[0].platformId, 'blinkit');
  assert.equal(links[0].isCurrentPlatform, true);
  assert.equal(links[0].price, 1199);

  // Amazon includes tag=gja-21 and checkoutDeepLinkUrl for matched ASIN
  const amz = links.find((l) => l.platformId === 'amazon-fresh');
  assert.ok(amz);
  assert.ok(amz.deepLinkUrl.includes('tag=gja-21'));
  assert.ok(amz.checkoutDeepLinkUrl?.includes('ASIN.1=B0B8ZPS1YS'));
  assert.ok(amz.checkoutDeepLinkUrl?.includes('AssociateTag=gja-21'));

  // Flipkart uses dl.flipkart.com/dl mobile + web deep link with affid=manojbond
  const fk = links.find((l) => l.platformId === 'flipkart-minutes');
  assert.ok(fk);
  assert.ok(fk.deepLinkUrl.startsWith('https://dl.flipkart.com/dl/'));
  assert.ok(fk.deepLinkUrl.includes('affid=manojbond'));

  // Future Admin partner connector (Cuelinks) is automatically included
  const cue = links.find((l) => l.connectorId === 'aff-cuelinks');
  assert.ok(cue);
  assert.ok(cue.deepLinkUrl.includes('subid=cue-8899'));
});
