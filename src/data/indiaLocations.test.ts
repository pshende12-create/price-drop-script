import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPlatformEta,
  getPlatformHubLabel,
  isPlatformServiceableInLocation,
  isValidIndianPincode,
  resolveLocationFromCoords,
  resolveLocationFromPincode,
  searchIndianLocations,
} from './indiaLocations';

test('isValidIndianPincode validates 6-digit Indian PIN codes accurately', () => {
  assert.equal(isValidIndianPincode('400001'), true);
  assert.equal(isValidIndianPincode('560038'), true);
  assert.equal(isValidIndianPincode('440010'), true);
  assert.equal(isValidIndianPincode('012345'), false);
  assert.equal(isValidIndianPincode('44001'), false);
  assert.equal(isValidIndianPincode('abc123'), false);
});

test('resolveLocationFromPincode resolves metros, tier-2 cities, and any remote Indian PIN', () => {
  const bengaluru = resolveLocationFromPincode('560001');
  assert.ok(bengaluru);
  assert.equal(bengaluru.city, 'Bengaluru');
  assert.equal(bengaluru.state, 'Karnataka');
  assert.equal(bengaluru.serviceablePlatforms.length, 8);
  assert.equal(isPlatformServiceableInLocation('flipkart-minutes', bengaluru), true);

  const patna = resolveLocationFromPincode('800001');
  assert.ok(patna);
  assert.equal(patna.city, 'Patna');
  assert.equal(isPlatformServiceableInLocation('blinkit', patna), true);
  assert.equal(isPlatformServiceableInLocation('dmart-ready', patna), false);

  // Tier-3 town PIN (Wardha, Maharashtra - 442001) falls back cleanly to Vidarbha/Maharashtra regional coverage
  const wardha = resolveLocationFromPincode('442001', {
    city: 'Wardha',
    locality: 'Arvi Naka',
    state: 'Maharashtra',
  });
  assert.ok(wardha);
  assert.equal(wardha.city, 'Wardha');
  assert.equal(wardha.pincode, '442001');
  assert.equal(isPlatformServiceableInLocation('jiomart', wardha), true);
  assert.equal(isPlatformServiceableInLocation('zepto', wardha), false);

  assert.equal(resolveLocationFromPincode('000000'), null);
});

test('resolveLocationFromCoords detects Mumbai and Guwahati via GPS coordinates', () => {
  const mumbai = resolveLocationFromCoords(19.076, 72.8777);
  assert.equal(mumbai.city, 'Mumbai');
  assert.equal(mumbai.detectionSource, 'gps');
  assert.equal(mumbai.serviceablePlatforms.length, 8);
  assert.ok(getPlatformHubLabel('blinkit', mumbai).includes('Andheri'));
  assert.equal(getPlatformEta('blinkit', mumbai, '12 mins'), '10 mins');

  const guwahati = resolveLocationFromCoords(26.1445, 91.7362);
  assert.equal(guwahati.city, 'Guwahati');
  assert.equal(isPlatformServiceableInLocation('swiggy-instamart', guwahati), true);
  assert.equal(isPlatformServiceableInLocation('dmart-ready', guwahati), false);
});

test('searchIndianLocations matches by city, state, locality, and PIN prefix', () => {
  assert.ok(searchIndianLocations('pune').some((c) => c.city === 'Pune'));
  assert.ok(searchIndianLocations('kerala').some((c) => c.city === 'Kochi'));
  assert.ok(searchIndianLocations('560').some((c) => c.city === 'Bengaluru'));
});
