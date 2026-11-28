import type { PricePoint } from '../types/market';
import { calculateDiscountPercent, formatINR } from './pricing';

export type PriceEventDirection = 'drop' | 'rise' | 'low_milestone' | 'opening';

export interface HistoricalPriceEvent {
  id: string;
  direction: PriceEventDirection;
  scannedAt: string;
  headline: string;
  detail: string;
  fromPrice: number | null;
  toPrice: number;
  deltaAmount: number;
  deltaPercent: number;
  relativeTime: string;
  isPeriodLow: boolean;
}

/**
 * Formats a human-readable relative timeframe for historical price events,
 * e.g. "just now", "20 mins ago", "3 hours ago", "1 day ago", "2 days ago".
 */
export function formatEventRelativeTime(
  isoTimestamp: string,
  nowMs: number = Date.now()
): string {
  const parsed = Date.parse(isoTimestamp);
  if (Number.isNaN(parsed)) return 'recently';

  const diffMs = Math.max(0, nowMs - parsed);
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 2) return 'just now';
  if (diffMins < 60) return `${diffMins} mins ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return '1 day ago';
  return `${diffDays} days ago`;
}

function formatCleanPercent(pct: number): string {
  const abs = Math.abs(pct);
  const rounded = Math.round(abs * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

/**
 * Derives a concise, human-readable list of recent historical price events
 * (e.g., "Price dropped by 30% 2 days ago", "Price increased by 8% 4 days ago")
 * from a product's chronological scan history to give clear context below the
 * 7-day price trend chart.
 */
export function buildHistoricalPriceEvents(
  history: PricePoint[],
  mrp: number,
  nowMs: number = Date.now(),
  maxEvents: number = 6
): HistoricalPriceEvent[] {
  const validPoints = (history ?? [])
    .filter(
      (pt) =>
        pt &&
        typeof pt.price === 'number' &&
        Number.isFinite(pt.price) &&
        pt.price > 0 &&
        typeof pt.scannedAt === 'string' &&
        !Number.isNaN(Date.parse(pt.scannedAt))
    )
    .sort((a, b) => Date.parse(a.scannedAt) - Date.parse(b.scannedAt));

  if (validPoints.length === 0) {
    return [];
  }

  const periodLow = validPoints.reduce(
    (min, pt) => Math.min(min, pt.price),
    validPoints[0].price
  );

  const changeEvents: HistoricalPriceEvent[] = [];

  for (let i = 1; i < validPoints.length; i++) {
    const prev = validPoints[i - 1];
    const curr = validPoints[i];
    const deltaAmount = curr.price - prev.price;

    // Skip unchanged price points (no movement)
    if (deltaAmount === 0) continue;

    const rawPercent = prev.price > 0 ? (Math.abs(deltaAmount) / prev.price) * 100 : 0;
    const deltaPercent = Math.round(rawPercent * 10) / 10;
    // Ignore tiny <0.5% noise unless it is the latest point or hits period low
    const isLatest = i === validPoints.length - 1;
    const isPeriodLow = curr.price === periodLow && deltaAmount < 0;
    if (deltaPercent < 0.5 && !isLatest && !isPeriodLow) continue;

    const relativeTime = formatEventRelativeTime(curr.scannedAt, nowMs);
    const pctLabel = formatCleanPercent(deltaPercent);

    if (deltaAmount < 0) {
      const saved = Math.abs(deltaAmount);
      changeEvents.push({
        id: `evt-${i}-${curr.scannedAt}`,
        direction: 'drop',
        scannedAt: curr.scannedAt,
        headline: `Price dropped by ${pctLabel} ${relativeTime}`,
        detail: `${formatINR(prev.price)} → ${formatINR(curr.price)} · Saved ${formatINR(saved)}`,
        fromPrice: prev.price,
        toPrice: curr.price,
        deltaAmount,
        deltaPercent: -deltaPercent,
        relativeTime,
        isPeriodLow,
      });
    } else {
      changeEvents.push({
        id: `evt-${i}-${curr.scannedAt}`,
        direction: 'rise',
        scannedAt: curr.scannedAt,
        headline: `Price increased by ${pctLabel} ${relativeTime}`,
        detail: `${formatINR(prev.price)} → ${formatINR(curr.price)} · Up ${formatINR(deltaAmount)}`,
        fromPrice: prev.price,
        toPrice: curr.price,
        deltaAmount,
        deltaPercent,
        relativeTime,
        isPeriodLow: false,
      });
    }
  }

  // Sort newest first
  const newestFirst = [...changeEvents].reverse();

  // If we have space (or zero transitions), include the opening/baseline tracking point for full context
  const firstPoint = validPoints[0];
  if (newestFirst.length < maxEvents && firstPoint) {
    const firstRel = formatEventRelativeTime(firstPoint.scannedAt, nowMs);
    const offMrp = calculateDiscountPercent(mrp, firstPoint.price);
    newestFirst.push({
      id: `evt-opening-${firstPoint.scannedAt}`,
      direction: 'opening',
      scannedAt: firstPoint.scannedAt,
      headline:
        offMrp > 0
          ? `Tracked at ${formatINR(firstPoint.price)} (${formatCleanPercent(offMrp)} off MRP) ${firstRel}`
          : `First tracked at ${formatINR(firstPoint.price)} ${firstRel}`,
      detail:
        mrp > firstPoint.price
          ? `Baseline vs MRP ${formatINR(mrp)}`
          : `Opening recorded store price`,
      fromPrice: null,
      toPrice: firstPoint.price,
      deltaAmount: 0,
      deltaPercent: 0,
      relativeTime: firstRel,
      isPeriodLow: firstPoint.price === periodLow && newestFirst.length === 0,
    });
  }

  return newestFirst.slice(0, maxEvents);
}
