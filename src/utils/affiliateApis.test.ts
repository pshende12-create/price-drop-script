import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_PLATFORM_IDS } from '../data/nagpurCatalog';
import type { Product } from '../types/market';
import {
  buildConnectorAffiliateUrl,
  buildDefaultAffiliateApis,
  DEFAULT_AMAZON_APP_ID,
  DEFAULT_AMAZON_PARTNER_TAG,
  DEFAULT_FLIPKART_AFFILIATE_ID,
  isAllowedAffiliateEnvVar,
  removeAffiliateConnector,
  toFlipkartAffiliateDeeplink,
  upsertAffiliateConnector,
  validateAffiliateConnectorInput,
} from './affiliateApis';
import { buildDefaultMonetizationConfig, buildDirectProductUrl } from './monetization';

const VALID_PLATFORMS = new Set<string>(ALL_PLATFORM_IDS);

const SAMPLE_PRODUCT: Product = {
  id: 'prod-boat-test',
  skuGroupId: 'sku-boat-141',
  name: 'boAt Airdopes 141 Elite ANC TWS Earbuds (Black)',
  brand: 'boAt',
  packSize: '1 unit',
  category: 'Instant Electronics',
  platformId: 'blinkit',
  mrp: 5990,
  currentPrice: 1299,
  previousPrice: 1699,
  discountPercent: 78.3,
  scanDropPercent: 23.5,
  inStock: true,
  deliveryEta: '10 mins',
  productUrl: 'https://blinkit.com/prn/boat-airdopes-141/prid/551946',
  lastUpdatedAt: '2026-11-26T10:00:00.000Z',
  history: [],
};

test('buildDefaultAffiliateApis seeds Amazon (gja-21) and Flipkart (manojbond) connectors with no hardcoded secrets', () => {
  const defaults = buildDefaultAffiliateApis('2026-11-26T10:00:00.000Z');
  assert.equal(defaults.length, 2);

  const amazon = defaults[0];
  assert.equal(amazon.applicationName, 'SecretDeals');
  assert.equal(amazon.applicationId, DEFAULT_AMAZON_APP_ID);
  assert.equal(amazon.partnerTag, DEFAULT_AMAZON_PARTNER_TAG);
  assert.equal(amazon.apiVersion, '3.2');
  assert.equal(amazon.marketplace, 'www.amazon.in');
  assert.equal(amazon.credentialIdEnvVar, 'AMAZON_CREATORS_CREDENTIAL_ID');
  assert.equal(amazon.secretEnvVar, 'AMAZON_CREATORS_API_SECRET');
  assert.equal(amazon.isPrimaryFallback, true);
  assert.equal(amazon.active, true);

  const flipkart = defaults[1];
  assert.equal(flipkart.id, 'aff-flipkart-india-manojbond');
  assert.equal(flipkart.providerType, 'flipkart-affiliate');
  assert.equal(flipkart.partnerTag, DEFAULT_FLIPKART_AFFILIATE_ID);
  assert.equal(flipkart.affiliateParamKey, 'affid');
  assert.equal(flipkart.marketplace, 'dl.flipkart.com/dl');
  assert.equal(flipkart.credentialIdEnvVar, 'AFFILIATE_FLIPKART_ID');
  assert.equal(flipkart.secretEnvVar, 'AFFILIATE_FLIPKART_TOKEN');
  assert.equal(flipkart.active, true);
});

test('buildConnectorAffiliateUrl produces Amazon tag=gja-21 and Flipkart dl.flipkart.com/dl/ affid=manojbond links', () => {
  const [amazon, flipkart] = buildDefaultAffiliateApis();

  const amazonUrl = buildConnectorAffiliateUrl(amazon, SAMPLE_PRODUCT);
  const parsedAmazon = new URL(amazonUrl);
  assert.equal(parsedAmazon.hostname, 'www.amazon.in');
  assert.equal(parsedAmazon.searchParams.get('tag'), 'gja-21');
  assert.ok((parsedAmazon.searchParams.get('k') ?? '').includes('boAt Airdopes 141 Elite ANC'));

  const flipkartUrl = buildConnectorAffiliateUrl(flipkart, SAMPLE_PRODUCT);
  const parsedFk = new URL(flipkartUrl);
  assert.equal(parsedFk.hostname, 'dl.flipkart.com');
  assert.equal(parsedFk.pathname, '/dl/search');
  assert.equal(parsedFk.searchParams.get('affid'), 'manojbond');
  assert.ok((parsedFk.searchParams.get('q') ?? '').includes('boAt Airdopes 141 Elite ANC'));
});

test('toFlipkartAffiliateDeeplink converts www.flipkart.com URLs to mobile+desktop dl.flipkart.com/dl/ format', () => {
  assert.equal(
    toFlipkartAffiliateDeeplink('https://www.flipkart.com/offers', 'manojbond'),
    'https://dl.flipkart.com/dl/offers?affid=manojbond'
  );
  assert.equal(
    toFlipkartAffiliateDeeplink(
      'https://www.flipkart.com/search?q=Tarri+Poha+Mix',
      'manojbond'
    ),
    'https://dl.flipkart.com/dl/search?q=Tarri+Poha+Mix&affid=manojbond'
  );
  // Already a /dl/ URL must not double-prefix /dl/
  assert.equal(
    toFlipkartAffiliateDeeplink(
      'https://dl.flipkart.com/dl/nike-sneakers/p/itm123?pid=SHOD1',
      'manojbond'
    ),
    'https://dl.flipkart.com/dl/nike-sneakers/p/itm123?pid=SHOD1&affid=manojbond'
  );
  // Non-Flipkart URLs remain untouched
  assert.equal(
    toFlipkartAffiliateDeeplink('https://www.amazon.in/dp/B0TEST', 'manojbond'),
    'https://www.amazon.in/dp/B0TEST'
  );

  // End-to-end with buildDirectProductUrl on a Flipkart product
  const monetization = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  const fkProduct: Product = {
    ...SAMPLE_PRODUCT,
    id: 'prod-fk-test',
    platformId: 'flipkart-minutes',
    productUrl: 'https://www.flipkart.com/search?q=Nagpur+Tarri+Poha+Mix',
  };
  const directUrl = buildDirectProductUrl(
    fkProduct,
    monetization.referrals['flipkart-minutes']
  );
  assert.ok(directUrl.startsWith('https://dl.flipkart.com/dl/search'));
  assert.equal(new URL(directUrl).searchParams.get('affid'), 'manojbond');
});

test('validateAffiliateConnectorInput blocks arbitrary server env vars and non-HTTPS URLs', () => {
  assert.equal(isAllowedAffiliateEnvVar('AMAZON_CREATORS_API_SECRET'), true);
  assert.equal(isAllowedAffiliateEnvVar('AFFILIATE_FLIPKART_TOKEN'), true);
  assert.equal(isAllowedAffiliateEnvVar('GEMINI_API_KEY'), false);
  assert.equal(isAllowedAffiliateEnvVar('ADMIN_PASSCODE'), false);

  const badEnv = validateAffiliateConnectorInput(
    {
      companyName: 'Test Network',
      providerType: 'custom-api',
      partnerTag: 'my-tag',
      affiliateLinkTemplate: 'https://example.com/search?q={query}&ref={tag}',
      secretEnvVar: 'GEMINI_API_KEY',
    },
    VALID_PLATFORMS
  );
  assert.equal(badEnv.valid, false);

  const badUrl = validateAffiliateConnectorInput(
    {
      companyName: 'Local SSRF',
      providerType: 'custom-api',
      partnerTag: 'my-tag',
      apiBaseUrl: 'http://127.0.0.1:8080/api',
      affiliateLinkTemplate: 'https://example.com/s?q={query}&tag={tag}',
    },
    VALID_PLATFORMS
  );
  assert.equal(badUrl.valid, false);

  const good = validateAffiliateConnectorInput(
    {
      companyName: 'Flipkart Affiliate India',
      providerType: 'flipkart-affiliate',
      applicationName: 'SecretDeals',
      applicationId: 'manojbond',
      partnerTag: 'manojbond',
      affiliateParamKey: 'affid',
      apiVersion: '1.0',
      marketplace: 'dl.flipkart.com/dl',
      apiBaseUrl: 'https://affiliate-api.flipkart.net',
      affiliateLinkTemplate: 'https://dl.flipkart.com/dl/search?q={query}&affid={tag}',
      credentialIdEnvVar: 'AFFILIATE_FLIPKART_ID',
      secretEnvVar: 'AFFILIATE_FLIPKART_TOKEN',
      platformId: 'flipkart-minutes',
    },
    VALID_PLATFORMS
  );
  assert.equal(good.valid, true);
  assert.equal(good.sanitized?.partnerTag, 'manojbond');
});

test('upsertAffiliateConnector and removeAffiliateConnector support add, edit, primary toggle, and delete', () => {
  const initial = buildDefaultAffiliateApis('2026-11-26T10:00:00.000Z');
  assert.equal(initial.length, 2);

  const added = upsertAffiliateConnector(initial, {
    ...initial[0],
    id: 'aff-cuelinks-1',
    companyName: 'Cuelinks India',
    providerType: 'cuelinks',
    partnerTag: 'cue-tag-1',
    isPrimaryFallback: true,
  });
  assert.equal(added.length, 3);
  assert.equal(added.find((c) => c.id === 'aff-cuelinks-1')?.isPrimaryFallback, true);
  assert.equal(added.find((c) => c.id === 'aff-amazon-india-secretdeals')?.isPrimaryFallback, false);

  const edited = upsertAffiliateConnector(added, {
    ...added.find((c) => c.id === 'aff-cuelinks-1')!,
    partnerTag: 'cue-tag-updated',
  });
  assert.equal(edited.find((c) => c.id === 'aff-cuelinks-1')?.partnerTag, 'cue-tag-updated');

  const afterDelete = removeAffiliateConnector(edited, 'aff-cuelinks-1');
  assert.equal(afterDelete.length, 2);
  assert.equal(afterDelete[0].id, 'aff-amazon-india-secretdeals');
  assert.equal(afterDelete[1].id, 'aff-flipkart-india-manojbond');
});
