/**
 * Anti-IP-Block Polite Live Price Sync Controller.
 *
 * Ensures Secret Deals NEVER gets IP-banned by e-commerce stores:
 * 1. API-First: prefers official affiliate APIs (Flipkart Affiliate / Amazon Creators) before HTML probing.
 * 2. Per-Domain Rate Limiting + Random Jitter: enforces a minimum gap (default 3200ms + jitter) per host.
 * 3. Per-Domain Concurrency = 1: never floods any single store with parallel connections.
 * 4. Automatic Circuit Breaker & Exponential Cooldown: on HTTP 429 / 403 / 503 or bot-wall detection,
 *    pauses that domain for 15 min -> 30 min -> 60 min instead of retrying and triggering an IP ban.
 * 5. Freshness Cache (TTL): skips re-scraping URLs already checked inside the safe refresh window.
 */

export interface DomainGuardState {
  host: string;
  lastRequestAt: number;
  consecutiveBlocks: number;
  cooldownUntil: number;
  lastHttpStatus: number | null;
  etag?: string;
  lastModified?: string;
}

export interface LiveSyncPolicy {
  minDomainGapMs: number;
  maxJitterMs: number;
  baseCooldownMs: number;
  maxCooldownMs: number;
  freshnessTtlMs: number;
}

export const DEFAULT_SAFE_SYNC_POLICY: LiveSyncPolicy = {
  minDomainGapMs: 3200,
  maxJitterMs: 1200,
  baseCooldownMs: 15 * 60 * 1000, // 15 min initial cooldown on 429/403/bot-wall
  maxCooldownMs: 60 * 60 * 1000, // cap at 60 min
  freshnessTtlMs: 12 * 60 * 1000, // do not re-hit same product within 12 mins unless forced
};

const SAFE_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
];

export function extractDomainHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return 'unknown';
  }
}

export function isBotChallengeHtml(html: string): boolean {
  if (!html) return false;
  const sample = html.slice(0, 12000).toLowerCase();
  return (
    sample.includes('enter the characters you see below') ||
    sample.includes('automated access to amazon data') ||
    sample.includes('cf-browser-verification') ||
    sample.includes('just a moment...') ||
    sample.includes('attention required! | cloudflare') ||
    sample.includes('captcha-delivery') ||
    sample.includes('access denied') && sample.includes('edgesuite')
  );
}

export function isThrottleOrBlockStatus(httpStatus: number | null): boolean {
  return httpStatus === 403 || httpStatus === 429 || httpStatus === 503;
}

export class PoliteDomainRateGuard {
  private readonly states = new Map<string, DomainGuardState>();
  private readonly policy: LiveSyncPolicy;
  private uaIndex = 0;

  constructor(policy: Partial<LiveSyncPolicy> = {}) {
    this.policy = { ...DEFAULT_SAFE_SYNC_POLICY, ...policy };
  }

  getState(host: string): DomainGuardState {
    const clean = host.toLowerCase().replace(/^www\./, '');
    const existing = this.states.get(clean);
    if (existing) return existing;
    const fresh: DomainGuardState = {
      host: clean,
      lastRequestAt: 0,
      consecutiveBlocks: 0,
      cooldownUntil: 0,
      lastHttpStatus: null,
    };
    this.states.set(clean, fresh);
    return fresh;
  }

  canRequestDomain(host: string, nowMs: number = Date.now()): {
    allowed: boolean;
    waitMs: number;
    cooldownRemainingMs: number;
    reason?: string;
  } {
    const st = this.getState(host);
    if (st.cooldownUntil > nowMs) {
      const rem = st.cooldownUntil - nowMs;
      return {
        allowed: false,
        waitMs: rem,
        cooldownRemainingMs: rem,
        reason: `Anti-block cooldown active for ${st.host} (${Math.ceil(rem / 60000)}m remaining).`,
      };
    }
    const elapsed = nowMs - st.lastRequestAt;
    const waitMs = Math.max(0, this.policy.minDomainGapMs - elapsed);
    return {
      allowed: true,
      waitMs,
      cooldownRemainingMs: 0,
    };
  }

  isProductFresh(checkedAtIso: string | undefined, nowMs: number = Date.now()): boolean {
    if (!checkedAtIso) return false;
    const ts = Date.parse(checkedAtIso);
    if (Number.isNaN(ts)) return false;
    return nowMs - ts < this.policy.freshnessTtlMs;
  }

  computeJitterWaitMs(host: string, nowMs: number = Date.now(), rand: () => number = Math.random): number {
    const check = this.canRequestDomain(host, nowMs);
    if (!check.allowed) return check.cooldownRemainingMs;
    const jitter = Math.floor(rand() * this.policy.maxJitterMs);
    return check.waitMs + jitter;
  }

  recordRequestStart(host: string, nowMs: number = Date.now()): void {
    const st = this.getState(host);
    st.lastRequestAt = nowMs;
  }

  recordResponse(
    host: string,
    outcome: { httpStatus: number | null; botWall?: boolean },
    nowMs: number = Date.now()
  ): DomainGuardState {
    const st = this.getState(host);
    st.lastHttpStatus = outcome.httpStatus;

    if (outcome.botWall || isThrottleOrBlockStatus(outcome.httpStatus)) {
      st.consecutiveBlocks += 1;
      const multiplier = Math.pow(2, Math.min(3, st.consecutiveBlocks - 1));
      const cooldownMs = Math.min(
        this.policy.maxCooldownMs,
        this.policy.baseCooldownMs * multiplier
      );
      st.cooldownUntil = nowMs + cooldownMs;
    } else if (outcome.httpStatus === 200 || outcome.httpStatus === 304) {
      st.consecutiveBlocks = 0;
      st.cooldownUntil = 0;
    }
    return { ...st };
  }

  nextHeaders(): Record<string, string> {
    const ua = SAFE_USER_AGENTS[this.uaIndex % SAFE_USER_AGENTS.length];
    this.uaIndex += 1;
    return {
      'User-Agent': ua,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-IN,en;q=0.9,hi;q=0.8',
      'Cache-Control': 'no-cache',
    };
  }

  getSummary(nowMs: number = Date.now()): Array<{
    host: string;
    inCooldown: boolean;
    cooldownRemainingSec: number;
    consecutiveBlocks: number;
    lastHttpStatus: number | null;
  }> {
    return Array.from(this.states.values()).map((st) => ({
      host: st.host,
      inCooldown: st.cooldownUntil > nowMs,
      cooldownRemainingSec: Math.max(0, Math.ceil((st.cooldownUntil - nowMs) / 1000)),
      consecutiveBlocks: st.consecutiveBlocks,
      lastHttpStatus: st.lastHttpStatus,
    }));
  }
}
