import assert from 'node:assert/strict';
import test from 'node:test';
import type { PriceAlert, WatchRule } from '../types/market';
import {
  formatSmartAlertSummary,
  getSmartAlertChannels,
  isValidEmailAddress,
  matchSmartAlertsForNewAlerts,
  validateSmartAlertConfig,
} from './smartAlerts';

test('isValidEmailAddress accepts valid emails and rejects malformed values', () => {
  assert.equal(isValidEmailAddress('shopper@example.com'), true);
  assert.equal(isValidEmailAddress('  user.name+deals@gmail.co.in  '), true);
  assert.equal(isValidEmailAddress(''), false);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(isValidEmailAddress('missing@domain'), false);
  assert.equal(isValidEmailAddress('spaces in@email.com'), false);
});

test('validateSmartAlertConfig enforces at least one channel and valid email when enabled', () => {
  const offResult = validateSmartAlertConfig({
    enabled: false,
    emailEnabled: false,
    emailAddress: '',
    pushEnabled: false,
  });
  assert.equal(offResult.valid, true);

  const noChannel = validateSmartAlertConfig({
    enabled: true,
    emailEnabled: false,
    emailAddress: '',
    pushEnabled: false,
  });
  assert.equal(noChannel.valid, false);
  assert.match(noChannel.error ?? '', /at least one/i);

  const badEmail = validateSmartAlertConfig({
    enabled: true,
    emailEnabled: true,
    emailAddress: 'invalid-email',
    pushEnabled: false,
  });
  assert.equal(badEmail.valid, false);
  assert.match(badEmail.error ?? '', /valid email/i);

  const validBoth = validateSmartAlertConfig({
    enabled: true,
    emailEnabled: true,
    emailAddress: '  Deals@Example.COM ',
    pushEnabled: true,
  });
  assert.equal(validBoth.valid, true);
  assert.equal(validBoth.normalizedEmail, 'deals@example.com');

  const validPushOnly = validateSmartAlertConfig({
    enabled: true,
    emailEnabled: false,
    emailAddress: '',
    pushEnabled: true,
  });
  assert.equal(validPushOnly.valid, true);
});

test('formatSmartAlertSummary and getSmartAlertChannels reflect active channels accurately', () => {
  const now = '2026-11-26T10:00:00.000Z';
  assert.equal(formatSmartAlertSummary(undefined), 'Off');
  assert.equal(
    formatSmartAlertSummary({
      enabled: false,
      emailEnabled: true,
      emailAddress: 'a@b.com',
      pushEnabled: true,
      updatedAt: now,
    }),
    'Off'
  );
  assert.equal(
    formatSmartAlertSummary({
      enabled: true,
      emailEnabled: true,
      emailAddress: 'a@b.com',
      pushEnabled: true,
      updatedAt: now,
    }),
    'Email & Push'
  );
  assert.equal(
    formatSmartAlertSummary({
      enabled: true,
      emailEnabled: true,
      emailAddress: 'a@b.com',
      pushEnabled: false,
      updatedAt: now,
    }),
    'Email'
  );
  assert.deepEqual(
    getSmartAlertChannels({
      enabled: true,
      emailEnabled: false,
      emailAddress: '',
      pushEnabled: true,
      updatedAt: now,
    }),
    ['push']
  );
});

test('matchSmartAlertsForNewAlerts matches only triggered products with enabled Smart Alerts', () => {
  const alerts: PriceAlert[] = [
    {
      id: 'a1',
      productId: 'p1',
      productName: 'Saffola Gold Oil',
      brand: 'Saffola',
      packSize: '1 L',
      platformId: 'swiggy-instamart',
      mrp: 230,
      previousPrice: 150,
      newPrice: 110,
      discountPercent: 52.2,
      scanDropPercent: 26.7,
      reason: '52.2% off MRP',
      triggeredAt: '2026-11-26T10:00:00.000Z',
      read: false,
    },
    {
      id: 'a2',
      productId: 'p2',
      productName: 'Aashirvaad Atta',
      brand: 'Aashirvaad',
      packSize: '5 kg',
      platformId: 'bigbasket',
      mrp: 310,
      previousPrice: 250,
      newPrice: 215,
      discountPercent: 30.6,
      scanDropPercent: 14,
      reason: '30.6% off MRP',
      triggeredAt: '2026-11-26T10:00:00.000Z',
      read: false,
    },
  ];

  const rules: WatchRule[] = [
    {
      id: 'r1',
      productId: 'p1',
      targetDropPercent: 25,
      targetPrice: null,
      createdAt: '2026-11-26T09:00:00.000Z',
      smartAlert: {
        enabled: true,
        emailEnabled: true,
        emailAddress: 'buyer@example.com',
        pushEnabled: true,
        updatedAt: '2026-11-26T09:00:00.000Z',
      },
    },
    {
      id: 'r2',
      productId: 'p2',
      targetDropPercent: 25,
      targetPrice: null,
      createdAt: '2026-11-26T09:00:00.000Z',
      smartAlert: {
        enabled: false,
        emailEnabled: true,
        emailAddress: 'buyer@example.com',
        pushEnabled: false,
        updatedAt: '2026-11-26T09:00:00.000Z',
      },
    },
  ];

  const matches = matchSmartAlertsForNewAlerts(alerts, rules);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].productId, 'p1');
  assert.deepEqual(matches[0].channels, ['email', 'push']);
  assert.equal(matches[0].emailAddress, 'buyer@example.com');
});
