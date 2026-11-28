import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INDIAN_LOCATION } from '../data/indiaLocations';
import { ALL_PLATFORM_IDS, buildSeedMarketState } from '../data/nagpurCatalog';
import {
  BLOG_SLOT_HOURS,
  buildBloggerAtomImportXml,
  buildBloggerPostHtml,
  buildGoogleAppsScriptCode,
  buildInitialAutoBlogState,
  buildRssFeedXml,
  detectSaleSeasons,
  getIstDateParts,
  getNextIstSlot,
  renderStandalonePublicBlogPage,
} from './autoBlogEngine';
import { buildDefaultCoupons } from './dealsEngine';
import { buildDefaultMonetizationConfig } from './monetization';

test('getNextIstSlot schedules strictly on 3-hour IST slots (12am, 3am, 6am, 9am, 12pm, 3pm, 6pm, 9pm)', () => {
  // 2026-11-26 07:30:00 UTC = 13:00 IST (1:00 PM IST) -> next slot must be 15:00 IST (3:00 PM IST)
  const utcMs = Date.UTC(2026, 10, 26, 7, 30, 0);
  const parts = getIstDateParts(utcMs);
  assert.equal(parts.hour, 13);
  assert.equal(parts.slotHour, 12);

  const next = getNextIstSlot(utcMs);
  assert.equal(next.nextSlotHour, 15);
  assert.equal(next.nextSlotLabel, '3:00 PM IST');
  assert.equal(next.msRemaining, 2 * 60 * 60 * 1000);
  assert.equal(BLOG_SLOT_HOURS.length, 8);
});

test('detectSaleSeasons identifies active Indian offer season and sorts upcoming events', () => {
  // Nov 26 IST -> Black Friday & Cyber Monday Mega Drops (Nov 20–30) should be LIVE
  const nov26 = Date.UTC(2026, 10, 26, 6, 0, 0);
  const seasons = detectSaleSeasons(nov26);
  assert.equal(seasons[0].id, 'black-friday-cyber');
  assert.equal(seasons[0].status, 'live');
  assert.equal(seasons[0].daysUntilStart, 0);
});

test('buildInitialAutoBlogState seeds all 8 daily 3-hour slot posts and exports XSS-safe Blogger Atom XML & RSS', () => {
  const now = Date.UTC(2026, 10, 26, 8, 0, 0);
  const seed = buildSeedMarketState(now);
  const coupons = buildDefaultCoupons(now);
  const monetization = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);
  const state = buildInitialAutoBlogState(
    seed.products,
    coupons,
    DEFAULT_INDIAN_LOCATION,
    monetization,
    now
  );

  assert.equal(state.posts.length, 8);
  const topics = new Set(state.posts.map((p) => p.topicId));
  assert.ok(topics.has('price_drop'));
  assert.ok(topics.has('top_10_products'));
  assert.ok(topics.has('unique_products'));
  assert.ok(topics.has('deals_offers'));
  assert.ok(topics.has('coupons_offers'));
  assert.ok(topics.has('one_rupee_loot'));
  assert.ok(topics.has('seasonal_sale'));

  // Inject untrusted HTML characters into title to verify strict escaping
  const xssPost = {
    ...state.posts[0],
    title: 'Mega Deal <script>alert(1)</script> & Save',
  };
  const html = buildBloggerPostHtml(xssPost, 'https://example.run.app');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('https://example.run.app/blog-media/'));

  const atomXml = buildBloggerAtomImportXml(
    [xssPost],
    state.config.blogTitle,
    'https://example.run.app'
  );
  assert.ok(atomXml.includes('<feed xmlns="http://www.w3.org/2005/Atom"'));
  assert.ok(atomXml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  const rssXml = buildRssFeedXml(
    [xssPost],
    state.config.blogTitle,
    state.config.blogTagline,
    'https://example.run.app'
  );
  assert.ok(rssXml.includes('<rss version="2.0">'));

  const pageHtml = renderStandalonePublicBlogPage({
    state: { ...state, posts: [xssPost] },
    publicBaseUrl: 'https://example.run.app',
  });
  assert.ok(!pageHtml.includes('<script>alert(1)'));
});

test('buildGoogleAppsScriptCode embeds feed URL and 3-hour trigger safely', () => {
  const script = buildGoogleAppsScriptCode({
    publicBaseUrl: 'https://orangedrop.example.app/',
    mail2BloggerEmail: 'myblog.secret123@blogger.com',
  });
  assert.ok(script.includes('https://orangedrop.example.app/api/autoblog/feed.json'));
  assert.ok(script.includes('myblog.secret123@blogger.com'));
  assert.ok(script.includes('.everyHours(3)'));
});
