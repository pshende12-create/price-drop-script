import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHistoricalPriceEvents,
  formatEventRelativeTime,
} from './priceHistoryEvents';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

test('formatEventRelativeTime formats mins, hours, and days cleanly', () => {
  const now = Date.parse('2026-11-28T12:00:00.000Z');
  assert.equal(formatEventRelativeTime(new Date(now - 30_000).toISOString(), now), 'just now');
  assert.equal(formatEventRelativeTime(new Date(now - 25 * 60_000).toISOString(), now), '25 mins ago');
  assert.equal(formatEventRelativeTime(new Date(now - 3 * HOUR_MS).toISOString(), now), '3 hours ago');
  assert.equal(formatEventRelativeTime(new Date(now - DAY_MS).toISOString(), now), '1 day ago');
  assert.equal(formatEventRelativeTime(new Date(now - 2 * DAY_MS).toISOString(), now), '2 days ago');
});

test('buildHistoricalPriceEvents builds human-readable drop and rise events newest-first', () => {
  const now = Date.parse('2026-11-28T12:00:00.000Z');
  const history = [
    { scannedAt: new Date(now - 5 * DAY_MS).toISOString(), price: 500 },
    { scannedAt: new Date(now - 4 * DAY_MS).toISOString(), price: 550 }, // +10%
    { scannedAt: new Date(now - 2 * DAY_MS).toISOString(), price: 385 }, // -30%
    { scannedAt: new Date(now - 2 * HOUR_MS).toISOString(), price: 385 }, // flat (skipped)
    { scannedAt: new Date(now - 1 * HOUR_MS).toISOString(), price: 289 }, // -24.9% (period low)
  ];

  const events = buildHistoricalPriceEvents(history, 599, now, 6);
  assert.equal(events.length, 4); // 3 changes + 1 opening

  assert.equal(events[0].direction, 'drop');
  assert.equal(events[0].isPeriodLow, true);
  assert.match(events[0].headline, /Price dropped by 24\.9% 1 hour ago/);
  assert.match(events[0].detail, /₹385 → ₹289/);

  assert.equal(events[1].direction, 'drop');
  assert.match(events[1].headline, /Price dropped by 30% 2 days ago/);

  assert.equal(events[2].direction, 'rise');
  assert.match(events[2].headline, /Price increased by 10% 4 days ago/);

  assert.equal(events[3].direction, 'opening');
  assert.match(events[3].headline, /5 days ago/);
});

test('buildHistoricalPriceEvents handles single-point history gracefully', () => {
  const now = Date.parse('2026-11-28T12:00:00.000Z');
  const events = buildHistoricalPriceEvents(
    [{ scannedAt: new Date(now - 3 * HOUR_MS).toISOString(), price: 116 }],
    599,
    now
  );
  assert.equal(events.length, 1);
  assert.equal(events[0].direction, 'opening');
  assert.equal(events[0].isPeriodLow, true);
  assert.match(events[0].headline, /₹116/);
});
