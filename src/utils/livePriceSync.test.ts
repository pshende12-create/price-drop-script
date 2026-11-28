import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractDomainHost,
  isBotChallengeHtml,
  PoliteDomainRateGuard,
} from './livePriceSync';

test('PoliteDomainRateGuard enforces per-domain pacing and exponential cooldown on 429/403', () => {
  const guard = new PoliteDomainRateGuard({
    minDomainGapMs: 3000,
    maxJitterMs: 1000,
    baseCooldownMs: 10 * 60 * 1000,
    maxCooldownMs: 60 * 60 * 1000,
    freshnessTtlMs: 12 * 60 * 1000,
  });

  const t0 = 1_700_000_000_000;
  assert.equal(guard.canRequestDomain('blinkit.com', t0).allowed, true);
  assert.equal(guard.canRequestDomain('blinkit.com', t0).waitMs, 0);

  // Immediately after a request, pacing requires waiting minDomainGapMs
  guard.recordRequestStart('blinkit.com', t0);
  const checkImmediate = guard.canRequestDomain('blinkit.com', t0 + 1000);
  assert.equal(checkImmediate.allowed, true);
  assert.equal(checkImmediate.waitMs, 2000);

  // HTTP 429 triggers 10-minute cooldown circuit breaker
  guard.recordResponse('blinkit.com', { httpStatus: 429 }, t0 + 1000);
  const blocked1 = guard.canRequestDomain('blinkit.com', t0 + 2000);
  assert.equal(blocked1.allowed, false);
  assert.ok(blocked1.cooldownRemainingMs > 9 * 60 * 1000);

  // Second consecutive block doubles cooldown to 20 minutes
  guard.recordResponse('blinkit.com', { httpStatus: 403 }, t0 + 15 * 60 * 1000);
  const blocked2 = guard.canRequestDomain('blinkit.com', t0 + 16 * 60 * 1000);
  assert.equal(blocked2.allowed, false);
  assert.ok(blocked2.cooldownRemainingMs >= 18 * 60 * 1000);

  // Other domains remain unaffected while blinkit.com cools down
  assert.equal(guard.canRequestDomain('amazon.in', t0 + 16 * 60 * 1000).allowed, true);
});

test('PoliteDomainRateGuard freshness TTL skips recently checked products and detects bot walls', () => {
  const guard = new PoliteDomainRateGuard({ freshnessTtlMs: 12 * 60 * 1000 });
  const now = Date.now();
  assert.equal(guard.isProductFresh(new Date(now - 5 * 60 * 1000).toISOString(), now), true);
  assert.equal(guard.isProductFresh(new Date(now - 20 * 60 * 1000).toISOString(), now), false);

  assert.equal(extractDomainHost('https://www.amazon.in/dp/B0B8ZPS1YS'), 'amazon.in');
  assert.equal(isBotChallengeHtml('<html><title>Just a moment...</title></html>'), true);
  assert.equal(isBotChallengeHtml('<html><body>boAt Airdopes 141 ₹1,199</body></html>'), false);
});
