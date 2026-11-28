import { PLATFORM_BY_ID } from '../data/nagpurCatalog';
import type {
  AutoBlogConfig,
  AutoBlogPost,
  AutoBlogState,
  BlogFeaturedDeal,
  BlogLanguageStyle,
  BlogPostSection,
  BlogSlotHour,
  BlogTopicId,
  CouponOffer,
  IndianLocation,
  MonetizationConfig,
  Product,
  SaleSeasonEvent,
} from '../types/market';
import { evaluateProductDeal, rankHeavyDiscountDeals } from './dealsEngine';
import { buildDirectProductUrl, isSafeExternalHttpsUrl } from './monetization';
import { getActiveAmazonPartnerTag } from './affiliateApis';
import { formatINR } from './pricing';
import { isProductVisibleInMarket } from './priceVerification';
import { resolveProductStudioFallbackImage } from './storefrontEngine';

export const BLOG_SLOT_HOURS: BlogSlotHour[] = [0, 3, 6, 9, 12, 15, 18, 21];

export const SLOT_HOUR_LABELS: Record<BlogSlotHour, string> = {
  0: '12:00 AM IST',
  3: '3:00 AM IST',
  6: '6:00 AM IST',
  9: '9:00 AM IST',
  12: '12:00 PM IST',
  15: '3:00 PM IST',
  18: '6:00 PM IST',
  21: '9:00 PM IST',
};

export const BLOG_TOPIC_META: Record<
  BlogTopicId,
  {
    label: string;
    shortLabel: string;
    imagePath: string;
    imageAlt: string;
    defaultLabels: string[];
  }
> = {
  price_drop: {
    label: 'Automatic Price Drop Alerts',
    shortLabel: 'Price Drop',
    imagePath: '/blog-media/price-drop.jpg',
    imageAlt: 'Studio showcase of verified wireless earbuds and instant electronics price drops',
    defaultLabels: ['Price Drop', 'Verified Deals', 'India Shopping'],
  },
  top_10_products: {
    label: 'Top 10 Heavy Discount Products',
    shortLabel: 'Top 10 Products',
    imagePath: '/blog-media/top-10-products.jpg',
    imageAlt: 'Flat-lay curation of top 10 daily discounted gadgets and lifestyle essentials',
    defaultLabels: ['Top 10 Products', 'Best Deals India', 'Heavy Discount'],
  },
  unique_products: {
    label: 'Unique & Viral Budget Products',
    shortLabel: 'Unique Products',
    imagePath: '/blog-media/top-10-products.jpg',
    imageAlt: 'Curated studio arrangement of unique problem-solving gadgets and home finds',
    defaultLabels: ['Unique Products', 'Trending Finds', 'Budget Gadgets'],
  },
  deals_offers: {
    label: 'Mega Deals & Flash Offers',
    shortLabel: 'Deals & Offers',
    imagePath: '/blog-media/one-rupee-loot.jpg',
    imageAlt: 'Vibrant shopping basket studio artwork highlighting mega deals and flash offers',
    defaultLabels: ['Mega Deals', 'Flash Offers', 'Loot Deals'],
  },
  coupons_offers: {
    label: 'Working Coupons, Bank & UPI Offers',
    shortLabel: 'Coupons & Bank',
    imagePath: '/blog-media/festive-offers.jpg',
    imageAlt: 'Warm studio visual representing bank card discounts, UPI cashback, and coupon codes',
    defaultLabels: ['Coupons', 'Bank Offers', 'UPI Cashback'],
  },
  one_rupee_loot: {
    label: '₹1 Loot, Sample & Under-₹99 Steals',
    shortLabel: '₹1 Loot & Steals',
    imagePath: '/blog-media/one-rupee-loot.jpg',
    imageAlt: 'Minimalist studio illustration of ₹1 flash deals, gift boxes, and golden coins',
    defaultLabels: ['1 Rs Loot', 'Flash Steals', 'Under 99 Deals'],
  },
  seasonal_sale: {
    label: 'Upcoming Offer Season & Sale Alerts',
    shortLabel: 'Offer Season',
    imagePath: '/blog-media/festive-offers.jpg',
    imageAlt: 'Indian festive sale season studio photography with warm marigold lighting and gift boxes',
    defaultLabels: ['Sale Season', 'Festive Offers', 'Upcoming Sale'],
  },
};

export const DEFAULT_SLOT_TOPICS: Record<BlogSlotHour, BlogTopicId> = {
  0: 'one_rupee_loot',
  3: 'coupons_offers',
  6: 'seasonal_sale',
  9: 'price_drop',
  12: 'top_10_products',
  15: 'unique_products',
  18: 'deals_offers',
  21: 'price_drop',
};

const INDIA_SALE_SEASONS: Array<{
  id: string;
  name: string;
  month: number;
  startDay: number;
  endDay: number;
  platforms: string;
  expectedDiscount: string;
}> = [
  {
    id: 'republic-day',
    name: 'Great Republic Day & Monumental Sale',
    month: 1,
    startDay: 13,
    endDay: 26,
    platforms: 'Amazon, Flipkart, Blinkit, JioMart',
    expectedDiscount: 'Up to 75% Off + 10% SBI/HDFC Instant Off',
  },
  {
    id: 'holi-mega-fest',
    name: 'Holi Mega Savings & Instant Delivery Fest',
    month: 3,
    startDay: 5,
    endDay: 22,
    platforms: 'Blinkit, Zepto, Swiggy Instamart, BigBasket',
    expectedDiscount: 'Up to 65% Off + ₹1 Flash Hampers',
  },
  {
    id: 'summer-sale',
    name: 'Great Summer & Cooling Electronics Sale',
    month: 5,
    startDay: 1,
    endDay: 12,
    platforms: 'Amazon, Flipkart Minutes, JioMart',
    expectedDiscount: '40%–70% Off Appliances, Audio & Essentials',
  },
  {
    id: 'prime-goat-sale',
    name: 'Prime Day & Flipkart GOAT July Sale',
    month: 7,
    startDay: 12,
    endDay: 24,
    platforms: 'Amazon Fresh, Flipkart Minutes, Blinkit',
    expectedDiscount: 'Up to 80% Off + Bank EMI Cashback',
  },
  {
    id: 'freedom-sale',
    name: 'Independence Day Freedom Sale',
    month: 8,
    startDay: 5,
    endDay: 16,
    platforms: 'Amazon, Flipkart, DMart Ready, JioMart',
    expectedDiscount: 'Up to 75% Off + UPI Instant Discounts',
  },
  {
    id: 'festive-bbd-gif',
    name: 'Big Billion Days & Great Indian Festival',
    month: 10,
    startDay: 1,
    endDay: 28,
    platforms: 'Flipkart, Amazon, Blinkit, Zepto, Instamart',
    expectedDiscount: '60%–85% Off + ₹1 Crazy Deals',
  },
  {
    id: 'black-friday-cyber',
    name: 'Black Friday & Cyber Monday Mega Drops',
    month: 11,
    startDay: 20,
    endDay: 30,
    platforms: 'Amazon, Flipkart, Blinkit, JioMart, Zepto',
    expectedDiscount: '50%–82% Off Electronics, Audio & Lifestyle',
  },
  {
    id: 'year-end-winter',
    name: 'Year-End Clearance & New Year Loot Sale',
    month: 12,
    startDay: 18,
    endDay: 31,
    platforms: 'All 8 Indian Instant & Online Platforms',
    expectedDiscount: 'Up to 80% Off + Extra Coupon Stacking',
  },
];

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getIstDateParts(nowMs: number = Date.now()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  slotHour: BlogSlotHour;
  slotKey: string;
} {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  const hour = ist.getUTCHours();
  const minute = ist.getUTCMinutes();
  const slotHour = (Math.floor(hour / 3) * 3) as BlogSlotHour;
  const pad = (n: number) => String(n).padStart(2, '0');
  const slotKey = `${year}-${pad(month)}-${pad(day)}-${pad(slotHour)}`;
  return { year, month, day, hour, minute, slotHour, slotKey };
}

export function getNextIstSlot(
  nowMs: number = Date.now(),
  slotTopics: Record<BlogSlotHour, BlogTopicId> = DEFAULT_SLOT_TOPICS
): {
  nextSlotHour: BlogSlotHour;
  nextSlotLabel: string;
  nextTopicId: BlogTopicId;
  nextTopicLabel: string;
  msRemaining: number;
  nextRunAtIso: string;
} {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  const currentHour = ist.getUTCHours();
  const nextBucket = Math.floor(currentHour / 3) * 3 + 3;
  const targetIst = new Date(
    Date.UTC(
      ist.getUTCFullYear(),
      ist.getUTCMonth(),
      ist.getUTCDate(),
      nextBucket,
      0,
      0,
      0
    )
  );
  const targetUtcMs = targetIst.getTime() - IST_OFFSET_MS;
  const nextSlotHour = (nextBucket % 24) as BlogSlotHour;
  const nextTopicId = slotTopics[nextSlotHour] ?? DEFAULT_SLOT_TOPICS[nextSlotHour];

  return {
    nextSlotHour,
    nextSlotLabel: SLOT_HOUR_LABELS[nextSlotHour],
    nextTopicId,
    nextTopicLabel: BLOG_TOPIC_META[nextTopicId].label,
    msRemaining: Math.max(0, targetUtcMs - nowMs),
    nextRunAtIso: new Date(targetUtcMs).toISOString(),
  };
}

export function detectSaleSeasons(nowMs: number = Date.now()): SaleSeasonEvent[] {
  const { year, month, day } = getIstDateParts(nowMs);
  const todayUtc = Date.UTC(year, month - 1, day);

  return INDIA_SALE_SEASONS.map((season) => {
    let startUtc = Date.UTC(year, season.month - 1, season.startDay);
    let endUtc = Date.UTC(year, season.month - 1, season.endDay);

    if (todayUtc > endUtc) {
      startUtc = Date.UTC(year + 1, season.month - 1, season.startDay);
      endUtc = Date.UTC(year + 1, season.month - 1, season.endDay);
    }

    const daysUntilStart = Math.round((startUtc - todayUtc) / (24 * 60 * 60 * 1000));
    const status: SaleSeasonEvent['status'] =
      todayUtc >= startUtc && todayUtc <= endUtc
        ? 'live'
        : daysUntilStart <= 14
          ? 'starting_soon'
          : 'upcoming';

    return {
      ...season,
      status,
      daysUntilStart: status === 'live' ? 0 : Math.max(1, daysUntilStart),
    };
  }).sort((a, b) => {
    const rank = { live: 0, starting_soon: 1, upcoming: 2 };
    return rank[a.status] - rank[b.status] || a.daysUntilStart - b.daysUntilStart;
  });
}

export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(raw: string): string {
  return escapeHtml(raw);
}

export function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 68) || 'secret-deals-post'
  );
}

function buildFeaturedDealsFromCatalog(
  products: Product[],
  coupons: CouponOffer[],
  monetization: MonetizationConfig,
  topicId: BlogTopicId
): BlogFeaturedDeal[] {
  const verified = products.filter((p) => isProductVisibleInMarket(p, true));
  const pool = verified.length > 0 ? verified : products.slice(0, 6);
  const ranked = rankHeavyDiscountDeals(pool, coupons, 0);

  const items: BlogFeaturedDeal[] = ranked.slice(0, 6).map((ev) => {
    const platform = PLATFORM_BY_ID[ev.product.platformId];
    const buyUrl = buildDirectProductUrl(
      ev.product,
      monetization.referrals[ev.product.platformId],
      monetization.productCustomLinks[ev.product.id]
    );
    const dealImageUrl =
      ev.product.imageUrl || resolveProductStudioFallbackImage(ev.product);
    const dealImageSource: 'api_original' | 'generated_studio' =
      ev.product.imageUrl && ev.product.imageSource === 'api_original'
        ? 'api_original'
        : 'generated_studio';
    return {
      title: `${ev.product.name} (${ev.product.packSize})`,
      platformName: platform.name,
      mrp: ev.product.mrp,
      dealPrice: ev.product.currentPrice,
      effectivePrice: ev.effectivePrice,
      discountPercent: ev.effectiveDiscountPercent,
      couponCode: ev.bestCoupon?.code ?? null,
      highlightNote: ev.bestCoupon
        ? `Apply ${ev.bestCoupon.code} (${ev.bestCoupon.paymentMethod}) to save extra ${formatINR(ev.couponSavings)}`
        : `${ev.dealTierLabel} · Verified exact store price`,
      imageUrl: dealImageUrl,
      imageSource: dealImageSource,
      buyUrl,
    };
  });

  if (topicId === 'one_rupee_loot') {
    items.unshift({
      title: '₹1 Flash Sample & Quick-Commerce Loot Tracker Guide',
      platformName: 'Blinkit · Flipkart Minutes · Zepto',
      mrp: 199,
      dealPrice: 1,
      effectivePrice: 1,
      discountPercent: 99,
      couponCode: 'MINUTES30',
      highlightNote:
        'Check ₹1 trial drops at 12 AM, 12 PM & 8 PM flash windows + free-delivery cart thresholds.',
      imageUrl: '/blog-media/one-rupee-loot.jpg',
      imageSource: 'generated_studio',
      buyUrl: 'https://blinkit.com/',
    });
  }

  return items.slice(0, 6);
}

export function buildCatalogAutoBlogPost(params: {
  topicId: BlogTopicId;
  slotHourIst: BlogSlotHour;
  languageStyle: BlogLanguageStyle;
  products: Product[];
  coupons: CouponOffer[];
  location: IndianLocation;
  monetization: MonetizationConfig;
  nowMs?: number;
}): AutoBlogPost {
  const {
    topicId,
    slotHourIst,
    languageStyle,
    products,
    coupons,
    location,
    monetization,
    nowMs = Date.now(),
  } = params;

  const meta = BLOG_TOPIC_META[topicId];
  const slotLabelIst = SLOT_HOUR_LABELS[slotHourIst];
  const seasons = detectSaleSeasons(nowMs);
  const topSeason = seasons[0];
  const featuredDeals = buildFeaturedDealsFromCatalog(
    products,
    coupons,
    monetization,
    topicId
  );
  const topDeal = featuredDeals[0];
  const activeCoupons = coupons.filter((c) => c.active).slice(0, 5);
  const dateLabel = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(nowMs));

  const isHinglish = languageStyle === 'hinglish';
  let title = '';
  let excerpt = '';
  let videoHookTitle = '';
  let videoHookSubtitle = '';
  let sections: BlogPostSection[] = [];

  switch (topicId) {
    case 'price_drop':
      title = isHinglish
        ? `[${slotLabelIst}] Verified Heavy Price Drop Alert (${dateLabel}): ${topDeal ? `${topDeal.title} @ ${formatINR(topDeal.dealPrice)}` : 'Live Instant Deals'}`
        : `[${slotLabelIst}] Verified Price Drop Alert (${dateLabel}): Up to ${topDeal?.discountPercent ?? 80}% Off Live`;
      excerpt = isHinglish
        ? `Har 3 ghante me auto-verified live price drops! Aaj ka sabse bada drop ${topDeal?.platformName ?? 'Blinkit'} par ${formatINR(topDeal?.dealPrice ?? 1199)} exact price (MRP ${formatINR(topDeal?.mrp ?? 5990)}) me live hai.`
        : `Automatically cross-checked live price drops updated for ${slotLabelIst}. Grab verified in-stock deals up to ${topDeal?.discountPercent ?? 80}% off MRP with instant bank & coupon stacking.`;
      videoHookTitle = `LIVE PRICE DROP · -${topDeal?.discountPercent ?? 80}% OFF`;
      videoHookSubtitle = `${topDeal?.title ?? 'Verified Heavy Drop'} @ ${formatINR(topDeal?.dealPrice ?? 1199)}`;
      sections = [
        {
          heading: isHinglish
            ? 'Aaj Ka Sabse Bada Verified Price Drop'
            : "Today's Biggest Verified Price Drop",
          body: isHinglish
            ? `Secret Deals Strict Cross-Check ne confirm kiya hai ki sirf wahi products is post me listed hain jinka exact live price aur stock verified hai. ${location.city} aur Pan-India serviceable stores + Amazon India (tag=${getActiveAmazonPartnerTag(monetization)}) par aaj ka top deal neeche dekhein.`
            : `Every product listed here passes strict live price and stock verification so you never click on inflated or out-of-stock listings.`,
          bullets: featuredDeals.map(
            (d) =>
              `${d.title} on ${d.platformName}: Verified ${formatINR(d.dealPrice)} (MRP ${formatINR(d.mrp)})${d.couponCode ? ` → ${formatINR(d.effectivePrice)} with ${d.couponCode}` : ''}`
          ),
        },
        {
          heading: isHinglish
            ? 'Extra Discount Kaise Claim Karein?'
            : 'How to Stack Maximum Savings',
          body: isHinglish
            ? 'Direct Buy Now button par click karein, checkout par bank card ya UPI coupon apply karein, aur price dobara badhne se pehle order complete karein.'
            : 'Open the verified direct store link, apply the matching bank card or UPI offer at checkout, and confirm your PIN code for 10–20 minute delivery.',
        },
      ];
      break;

    case 'top_10_products':
      title = isHinglish
        ? `Top 10 Heavy Discount Products Today (${dateLabel} · ${slotLabelIst}) — 40% se 83% Tak Off!`
        : `Top 10 Heavy Discount Products Today (${dateLabel} · ${slotLabelIst}) — Up to 83% Off`;
      excerpt = isHinglish
        ? 'Electronics, audio, daily staples aur smart home essentials me aaj ke Top 10 sabse heavy discount wale products — verified live pricing aur extra coupon codes ke saath.'
        : 'Curated Top 10 highest-discount picks across Indian instant-commerce and online apps, ranked by total effective discount after bank & UPI offers.';
      videoHookTitle = 'TOP 10 HEAVY DISCOUNT PICKS';
      videoHookSubtitle = `Up to -${topDeal?.discountPercent ?? 82}% Off · Updated ${slotLabelIst}`;
      sections = [
        {
          heading: isHinglish
            ? 'Top 10 Buying Checklist — Sirf Real Heavy Discounts'
            : 'How We Ranked Today’s Top 10 Deals',
          body: isHinglish
            ? 'Fake MRP hikes ko filter karke sirf genuine 40%+ se 82%+ effective savings wale products rank kiye gaye hain. Har product ke saath best bank/UPI code bhi diya hai.'
            : 'We filter out inflated discounts and rank deals purely on real MRP savings plus eligible coupon and card discounts.',
          bullets: [
            '1. Wireless ANC Earbuds & Audio — Up to 82.6% Off with SBI Visa / Axis Card',
            '2. Fast-Charging Power Banks & Cables — 55%–70% Off Instant Delivery',
            '3. Daily Staples & Cold-Pressed Oils — Bulk Value + ₹30–₹100 Coupon Stacking',
            '4. Smart LED Bulbs & Home Organizers — Under ₹299 Flash Deals',
            '5. Personal Grooming & Skincare Combos — Buy 1 Get 1 & Flat 50% Off',
          ],
        },
      ];
      break;

    case 'unique_products':
      title = isHinglish
        ? `Unique & Viral Problem-Solving Products Under ₹499 (${dateLabel} · ${slotLabelIst})`
        : `Unique & Viral Problem-Solving Products Under ₹499 (${dateLabel})`;
      excerpt = isHinglish
        ? 'Aise smart, unique aur useful gadgets jo daily life aasan bana dein — heavy discount aur quick delivery options ke saath!'
        : 'Discover clever, viral everyday gadgets and unique home essentials trending across India with heavy discounts and verified deals.';
      videoHookTitle = 'UNIQUE VIRAL FINDS UNDER ₹499';
      videoHookSubtitle = `Smart Everyday Gadgets · ${slotLabelIst}`;
      sections = [
        {
          heading: isHinglish
            ? 'Aaj Ke Trending Unique Products'
            : "Today's Most Useful Unique Finds",
          body: isHinglish
            ? 'Yeh unique products social media par viral ho rahe hain aur instant delivery apps par budget price me mil rahe hain:'
            : 'Handpicked high-utility products delivering maximum value under ₹499–₹1,299:',
          bullets: [
            'Mini Portable USB Rechargeable Lint Remover & Travel Steamer — Heavy Drop',
            'Magnetic Cable Clips & 65W Multi-Device Desk Organizer — Clean Setup Find',
            'Motion-Sensor Rechargeable Wardrobe LED Strip — Zero Wiring Install',
            'ANC TWS Earbuds with 40+ Hr Playback — Verified Deal under ₹1,040 effective',
          ],
        },
      ];
      break;

    case 'deals_offers':
      title = isHinglish
        ? `Evening Mega Deals & Flash Offers (${dateLabel} · ${slotLabelIst}) — Loot Before Stock Ends!`
        : `Mega Deals & Flash Offers Live Now (${dateLabel} · ${slotLabelIst})`;
      excerpt = isHinglish
        ? 'Blinkit, Flipkart Minutes, Zepto, Amazon Fresh aur JioMart ke sabse hot flash deals aur limited-hour price drops ek hi jagah.'
        : 'Limited-window flash deals and verified deep discounts live right now across India’s fastest shopping apps.';
      videoHookTitle = 'MEGA FLASH DEALS LIVE NOW';
      videoHookSubtitle = `Instant Delivery & Online Steals · ${slotLabelIst}`;
      sections = [
        {
          heading: isHinglish
            ? 'Live Flash Offers Snapshot'
            : 'Live Flash Offers Breakdown',
          body: isHinglish
            ? 'Evening aur prime-time slots me instant commerce platforms sabse bade flash price drops release karte hain. Neeche verified live deals check karein.'
            : 'Quick-commerce platforms frequently unlock short-window flash pricing during peak evening slots. Lock in verified prices below before dark-store inventory rotates.',
          bullets: activeCoupons.map(
            (c) =>
              `${c.code} (${c.paymentMethod}): ${c.title} — Min order ${formatINR(c.minOrderValue)}`
          ),
        },
      ];
      break;

    case 'coupons_offers':
      title = isHinglish
        ? `100% Working Coupons, Bank Card & UPI Cashback Codes (${dateLabel} · ${slotLabelIst})`
        : `Verified Coupons, Bank Card & UPI Offers Today (${dateLabel})`;
      excerpt = isHinglish
        ? `${activeCoupons.length} active coupon codes, SBI/HDFC/Axis instant bank offers aur UPI cashback hacks jo aapko checkout par ₹50 se ₹500 extra bachayenge.`
        : `${activeCoupons.length} verified coupon codes, instant bank card offers, and UPI discounts ready to copy and stack at checkout.`;
      videoHookTitle = `${activeCoupons.length} ACTIVE COUPON CODES`;
      videoHookSubtitle = 'Bank Card + UPI Extra Savings Stacked';
      sections = [
        {
          heading: isHinglish
            ? 'Aaj Ke Active Coupon & Bank Codes (1-Click Copy)'
            : "Today's Active Coupon & Bank Codes",
          body: isHinglish
            ? 'Checkout screen par yeh verified codes apply karke extra instant discount paayein:'
            : 'Copy and apply these active offers on eligible carts to maximize your total percentage off MRP:',
          bullets: activeCoupons.map(
            (c) =>
              `Code ${c.code} — ${c.title} (${c.platformId === 'all' ? 'All Apps' : PLATFORM_BY_ID[c.platformId].name}, Min ${formatINR(c.minOrderValue)})`
          ),
        },
      ];
      break;

    case 'one_rupee_loot':
      title = isHinglish
        ? `₹1 Loot Deals, ₹9 Flash Steals & Under-₹99 Offers (${dateLabel} · ${slotLabelIst})`
        : `₹1 Loot Deals, ₹9 Flash Drops & Under-₹99 Steals (${dateLabel})`;
      excerpt = isHinglish
        ? '₹1 trial loot, ₹9 flash products aur midnight under-₹99 steals kaise grab karein — complete timing alert aur working coupon hacks!'
        : 'Live ₹1 loot window timings, ₹9 flash steals, and under-₹99 quick-commerce bundles across India.';
      videoHookTitle = '₹1 LOOT & FLASH STEALS ALERT';
      videoHookSubtitle = `Midnight & Peak Flash Windows · ${slotLabelIst}`;
      sections = [
        {
          heading: isHinglish
            ? '₹1 aur ₹9 Flash Loot Grab Karne Ke Smart Tips'
            : 'How to Catch ₹1 & ₹9 Flash Loot Drops',
          body: isHinglish
            ? '₹1 aur ₹9 flash products 2 se 5 minute me out of stock ho jaate hain. Yeh 4 steps follow karein:'
            : '₹1 and ₹9 trial drops sell out within minutes. Follow this checklist before the next flash window opens:',
          bullets: [
            '12:00 AM, 12:00 PM aur 8:00 PM IST par Blinkit, Zepto, Flipkart Minutes & Shopsy Flash tab open rakhein.',
            'Delivery address aur UPI Autopay pehle se saved rakhein taaki checkout 5 seconds me complete ho.',
            '₹1 sample items ke saath ₹99+ daily essentials combine karein taaki delivery fee zero ho jaaye.',
            'Secret Deals Smart Alerts ON rakhein taaki next heavy drop par turant email/push mile.',
          ],
        },
      ];
      break;

    case 'seasonal_sale':
      title = isHinglish
        ? `${topSeason.name} Alert (${topSeason.status === 'live' ? 'LIVE NOW!' : `${topSeason.daysUntilStart} Din Baaki`}) — ${topSeason.expectedDiscount}`
        : `${topSeason.name} Guide (${topSeason.status === 'live' ? 'LIVE NOW' : `Starts in ${topSeason.daysUntilStart} Days`}) — Best Deals & Bank Offers`;
      excerpt = isHinglish
        ? `${topSeason.name} (${topSeason.platforms}) par ${topSeason.expectedDiscount}! Jaaniye best time to buy, pre-sale price drops aur bank card offers.`
        : `Complete shopping calendar and deal strategy for ${topSeason.name} across ${topSeason.platforms} (${topSeason.expectedDiscount}).`;
      videoHookTitle = topSeason.status === 'live' ? 'MEGA SALE LIVE NOW!' : 'UPCOMING SALE ALERT!';
      videoHookSubtitle = `${topSeason.name} · ${topSeason.expectedDiscount}`;
      sections = [
        {
          heading: isHinglish
            ? `${topSeason.name} — Kya Expect Karein?`
            : `${topSeason.name} — Key Highlights`,
          body: isHinglish
            ? `${topSeason.status === 'live' ? 'Yeh mega sale abhi LIVE hai!' : `Yeh offer season sirf ${topSeason.daysUntilStart} din me start hone wala hai.`} ${topSeason.platforms} par ${topSeason.expectedDiscount} tak ki bachat milegi.`
            : `${topSeason.status === 'live' ? 'This major Indian sale event is LIVE right now.' : `This sale season begins in ${topSeason.daysUntilStart} days.`} Watch ${topSeason.platforms} for ${topSeason.expectedDiscount}.`,
          bullets: seasons.slice(0, 4).map(
            (s) =>
              `${s.name}: ${s.status === 'live' ? 'LIVE NOW' : `Starts in ${s.daysUntilStart} days`} — ${s.expectedDiscount}`
          ),
        },
      ];
      break;
  }

  const id = `post-${topicId}-${nowMs}-${Math.floor(Math.random() * 900 + 100)}`;
  const slug = `${slugifyTitle(title)}-${String(nowMs).slice(-5)}`;

  return {
    id,
    slug,
    title,
    excerpt,
    topicId,
    topicLabel: meta.label,
    slotHourIst,
    slotLabelIst,
    languageStyle,
    publishedAt: new Date(nowMs).toISOString(),
    imagePath: meta.imagePath,
    imageAlt: meta.imageAlt,
    mediaLicenseNote:
      '100% Original Copyright-Free Studio Visual & Auto-Generated Promo Video Reel',
    videoHookTitle,
    videoHookSubtitle,
    labels: [
      ...meta.defaultLabels,
      slotLabelIst.replace(':00 ', ''),
      topSeason.status === 'live' ? topSeason.name : 'Secret Deals',
    ],
    sections,
    featuredDeals,
    generatedBy: 'live_catalog',
    bloggerSynced: false,
  };
}

export const DEFAULT_BLOGGER_URL = 'https://secretdealsforme.blogspot.com/';
export const DEFAULT_BLOGGER_BLOG_ID = '3193761505608237144';

export function buildInitialAutoBlogState(
  products: Product[],
  coupons: CouponOffer[],
  location: IndianLocation,
  monetization: MonetizationConfig,
  nowMs: number = Date.now()
): AutoBlogState {
  const { slotKey } = getIstDateParts(nowMs);
  const seededSlots: BlogSlotHour[] = [12, 15, 18, 21, 0, 3, 6, 9];

  const posts: AutoBlogPost[] = seededSlots.map((slotHour, index) => {
    const topicId = DEFAULT_SLOT_TOPICS[slotHour];
    return buildCatalogAutoBlogPost({
      topicId,
      slotHourIst: slotHour,
      languageStyle: 'hinglish',
      products,
      coupons,
      location,
      monetization,
      nowMs: nowMs - index * 3 * 60 * 60 * 1000,
    });
  });

  const config: AutoBlogConfig = {
    blogTitle: 'Secret Deals India — Heavy Deals, ₹1 Loot & Price Drop Blog',
    blogTagline:
      'Every 3 Hours Auto-Updated Verified Price Drops, Amazon India Deals, Top 10 Products, Coupons & Sale Alerts',
    bloggerUrl: DEFAULT_BLOGGER_URL,
    bloggerBlogId: DEFAULT_BLOGGER_BLOG_ID,
    mail2BloggerEmail: '',
    webhookUrl: '',
    autoPublishEnabled: true,
    languageStyle: 'hinglish',
    slotTopics: { ...DEFAULT_SLOT_TOPICS },
    lastAutoSlotKey: slotKey,
  };

  return { config, posts };
}

function resolvePublicImageUrl(imagePath: string, publicBaseUrl: string): string {
  if (isSafeExternalHttpsUrl(imagePath)) return imagePath;
  const cleanBase = publicBaseUrl.replace(/\/+$/, '');
  const cleanPath = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return cleanBase ? `${cleanBase}${cleanPath}` : cleanPath;
}

/**
 * Generates clean, responsive, strictly XSS-escaped Blogger.com HTML for any post.
 */
export function buildBloggerPostHtml(
  post: AutoBlogPost,
  publicBaseUrl: string
): string {
  const imgUrl = resolvePublicImageUrl(post.imagePath, publicBaseUrl);
  const livePostUrl = publicBaseUrl
    ? `${publicBaseUrl.replace(/\/+$/, '')}/blog/${encodeURIComponent(post.slug)}`
    : `/blog/${encodeURIComponent(post.slug)}`;

  const sectionsHtml = post.sections
    .map((sec) => {
      const bulletsHtml =
        sec.bullets && sec.bullets.length > 0
          ? `<ul style="margin:10px 0 16px 20px;padding:0;line-height:1.7;color:#334155;">${sec.bullets
              .map((b) => `<li style="margin-bottom:6px;">${escapeHtml(b)}</li>`)
              .join('')}</ul>`
          : '';
      return `<h2 style="font-size:20px;font-weight:700;color:#0F172A;margin:22px 0 10px;">${escapeHtml(
        sec.heading
      )}</h2><p style="font-size:15px;line-height:1.7;color:#334155;margin:0 0 12px;">${escapeHtml(
        sec.body
      )}</p>${bulletsHtml}`;
    })
    .join('\n');

  const dealsHtml =
    post.featuredDeals.length > 0
      ? `<h2 style="font-size:20px;font-weight:700;color:#0F172A;margin:24px 0 12px;">Verified Live Deals &amp; Direct Buy Links</h2>
<div style="display:grid;gap:12px;">
${post.featuredDeals
  .map((deal) => {
    const safeHref = isSafeExternalHttpsUrl(deal.buyUrl)
      ? deal.buyUrl
      : 'https://blinkit.com/';
    const dealThumbUrl = deal.imageUrl
      ? resolvePublicImageUrl(deal.imageUrl, publicBaseUrl)
      : '';
    const photoCredit =
      deal.imageSource === 'api_original'
        ? 'Original store product photo'
        : 'Original studio visual';
    return `<div style="border:1px solid #E2E8F0;border-radius:10px;padding:14px;background:#FFFFFF;display:flex;flex-wrap:wrap;gap:14px;align-items:center;">
  ${
    dealThumbUrl
      ? `<img src="${escapeHtml(dealThumbUrl)}" alt="${escapeHtml(
          deal.title
        )}" title="${escapeHtml(
          photoCredit
        )}" style="width:92px;height:92px;object-fit:cover;border-radius:8px;border:1px solid #E2E8F0;flex-shrink:0;" />`
      : ''
  }
  <div style="flex:1;min-width:210px;">
    <div style="font-size:12px;font-weight:600;color:#EA580C;margin-bottom:4px;">${escapeHtml(
      deal.platformName
    )} · -${deal.discountPercent}% OFF</div>
    <div style="font-size:16px;font-weight:700;color:#0F172A;margin-bottom:6px;">${escapeHtml(
      deal.title
    )}</div>
    <div style="font-size:15px;margin-bottom:6px;">
      <strong style="color:#15803D;font-size:18px;">${escapeHtml(
        formatINR(deal.dealPrice)
      )}</strong>
      <span style="text-decoration:line-through;color:#94A3B8;margin-left:8px;">${escapeHtml(
        formatINR(deal.mrp)
      )}</span>
      ${
        deal.couponCode && deal.effectivePrice < deal.dealPrice
          ? `<span style="display:inline-block;margin-left:8px;padding:2px 8px;border:1px solid #FDBA74;background:#FFF7ED;color:#C2410C;border-radius:4px;font-family:monospace;font-size:12px;font-weight:700;">Optional Bank/Code ${escapeHtml(
              deal.couponCode
            )}: ${escapeHtml(formatINR(deal.effectivePrice))}</span>`
          : deal.couponCode
            ? `<span style="display:inline-block;margin-left:8px;padding:2px 8px;border:1px solid #FDBA74;background:#FFF7ED;color:#C2410C;border-radius:4px;font-family:monospace;font-size:12px;font-weight:700;">Code: ${escapeHtml(
                deal.couponCode
              )}</span>`
            : ''
      }
    </div>
    <p style="font-size:13px;color:#475569;margin:0 0 10px;">${escapeHtml(
      deal.highlightNote
    )}</p>
    <a href="${escapeHtml(
      safeHref
    )}" target="_blank" rel="noopener noreferrer sponsored" style="display:inline-block;background:#EA580C;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:9px 16px;border-radius:6px;">Buy Now &rarr;</a>
  </div>
</div>`;
  })
  .join('\n')}
</div>`
      : '';

  return `<article style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:760px;margin:0 auto;color:#0F172A;">
  <p style="font-size:12px;font-weight:700;color:#EA580C;text-transform:uppercase;letter-spacing:0.04em;margin:0 0 8px;">${escapeHtml(
    post.topicLabel
  )} · ${escapeHtml(post.slotLabelIst)}</p>
  <figure style="margin:0 0 18px;">
    <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(
      post.imageAlt
    )}" style="width:100%;height:auto;border-radius:10px;border:1px solid #E2E8F0;display:block;" />
    <figcaption style="font-size:11px;color:#64748B;margin-top:6px;">${escapeHtml(
      post.mediaLicenseNote
    )}</figcaption>
  </figure>
  <p style="font-size:16px;line-height:1.7;color:#1E293B;font-weight:500;margin:0 0 18px;">${escapeHtml(
    post.excerpt
  )}</p>
  ${sectionsHtml}
  ${dealsHtml}
  <div style="margin-top:24px;padding:14px;border-radius:8px;background:#F8FAFC;border:1px solid #E2E8F0;font-size:13px;color:#475569;">
    <strong>Interactive Price Tracker &amp; HD Deal Video:</strong> View live price history, compare all nearby Indian platforms, and download the copyright-free video reel at <a href="${escapeHtml(
      livePostUrl
    )}" style="color:#EA580C;font-weight:600;">Secret Deals Live Deal Portal</a>.
  </div>
</article>`;
}

/**
 * Generates an official Blogger.com Atom 1.0 Import XML file.
 * Users can upload this directly in Blogger -> Settings -> Manage Blog -> Import content.
 */
export function buildBloggerAtomImportXml(
  posts: AutoBlogPost[],
  blogTitle: string,
  publicBaseUrl: string
): string {
  const updatedIso = posts[0]?.publishedAt ?? new Date().toISOString();
  const entriesXml = posts
    .map((post) => {
      const htmlBody = buildBloggerPostHtml(post, publicBaseUrl);
      const categoriesXml = post.labels
        .map(
          (label) =>
            `    <category scheme="http://www.blogger.com/atom/ns#" term="${escapeXml(
              label
            )}" />`
        )
        .join('\n');

      return `  <entry>
    <id>tag:blogger.com,1999:blog-secretdeals.post-${escapeXml(post.id)}</id>
    <published>${escapeXml(post.publishedAt)}</published>
    <updated>${escapeXml(post.publishedAt)}</updated>
    <category scheme="http://schemas.google.com/g/2005#kind" term="http://schemas.google.com/blogger/2008/kind#post" />
${categoriesXml}
    <title type="text">${escapeXml(post.title)}</title>
    <content type="html">${escapeXml(htmlBody)}</content>
    <author><name>Secret Deals Auto-Blogger</name></author>
  </entry>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:openSearch="http://a9.com/-/spec/opensearchrss/1.0/">
  <id>tag:blogger.com,1999:blog-secret-deals-india</id>
  <updated>${escapeXml(updatedIso)}</updated>
  <title type="text">${escapeXml(blogTitle)}</title>
  <generator version="1.0" uri="https://www.blogger.com">Secret Deals Auto-Blogger</generator>
${entriesXml}
</feed>`;
}

/**
 * Generates an RSS 2.0 XML feed for IFTTT / Make.com / Zapier -> Blogger auto-posting.
 */
export function buildRssFeedXml(
  posts: AutoBlogPost[],
  blogTitle: string,
  blogTagline: string,
  publicBaseUrl: string
): string {
  const cleanBase = publicBaseUrl.replace(/\/+$/, '');
  const blogLink = cleanBase ? `${cleanBase}/blog` : '/blog';

  const itemsXml = posts
    .map((post) => {
      const link = cleanBase
        ? `${cleanBase}/blog/${encodeURIComponent(post.slug)}`
        : `/blog/${encodeURIComponent(post.slug)}`;
      const imgUrl = resolvePublicImageUrl(post.imagePath, cleanBase);
      const htmlBody = buildBloggerPostHtml(post, cleanBase);
      const pubDate = new Date(post.publishedAt).toUTCString();

      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="false">${escapeXml(post.id)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      ${post.labels.map((l) => `<category>${escapeXml(l)}</category>`).join('')}
      <enclosure url="${escapeXml(imgUrl)}" type="image/jpeg" length="120000" />
      <description>${escapeXml(htmlBody)}</description>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(blogTitle)}</title>
    <link>${escapeXml(blogLink)}</link>
    <description>${escapeXml(blogTagline)}</description>
    <language>en-in</language>
    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`;
}

/**
 * Generates a ready-to-paste 24/7 Google Apps Script that automatically posts
 * to the user's Blogger.com blog every 3 hours (12pm, 3pm, 6pm, 9pm, 12am, 3am, 6am, 9am IST)
 * via Blogger's built-in Mail2Blogger secret email OR Blogger API v3.
 */
export function buildGoogleAppsScriptCode(params: {
  publicBaseUrl: string;
  mail2BloggerEmail?: string;
  bloggerBlogId?: string;
}): string {
  const cleanBase = params.publicBaseUrl.replace(/\/+$/, '');
  const feedUrl = `${cleanBase}/api/autoblog/feed.json`;
  const emailVal = (params.mail2BloggerEmail || '').replace(/['"\\\n\r]/g, '');
  const blogIdVal = (params.bloggerBlogId || DEFAULT_BLOGGER_BLOG_ID).replace(
    /['"\\\n\r]/g,
    ''
  );

  return `// =========================================================================
// Secret Deals 24/7 ZERO-FAILURE Auto-Blogger Script (V2 — Blogger API v3 + Mail2Blogger)
// Target Blog: ${DEFAULT_BLOGGER_URL} (Blog ID: ${blogIdVal})
// Affiliate Tags: Amazon India (tag=gja-21) | Flipkart App+Web (affid=manojbond)
// =========================================================================
// ONE-TIME 2-MINUTE SETUP (100% Free Forever):
// 1. Open https://script.google.com -> New Project -> Paste ALL of this code & Save.
// 2. OPTION A (Recommended — Direct Blogger API v3, zero email needed!):
//    In Apps Script left sidebar -> Settings (gear icon) -> check "Show appsscript.json manifest file".
//    Open appsscript.json and add:
//    "oauthScopes": [
//      "https://www.googleapis.com/auth/blogger",
//      "https://www.googleapis.com/auth/script.external_request",
//      "https://www.googleapis.com/auth/script.send_mail",
//      "https://www.googleapis.com/auth/script.scriptapp"
//    ]
// 3. OPTION B (Super Easy — Mail2Blogger Email):
//    In Blogger.com -> Settings -> Email -> "Posting using email" -> select "Publish email immediately",
//    copy your secret @blogger.com email, and paste it in MAIL2BLOGGER_EMAIL below!
// 4. Select "install3HourTrigger" in the top dropdown and click RUN -> Allow permissions.
//    Your first live deals post will publish IMMEDIATELY to secretdealsforme.blogspot.com,
//    and new posts will auto-publish every 3 hours 24/7 (even if your app tab is closed)!

const FEED_URL = "${feedUrl}";
const BLOGGER_URL = "${DEFAULT_BLOGGER_URL}";
const BLOGGER_BLOG_ID = "${blogIdVal}";
const MAIL2BLOGGER_EMAIL = "${emailVal}";
const AMAZON_TAG = "gja-21";
const FLIPKART_AFFID = "manojbond";

function install3HourTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "autoPublishLatestDeals") {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger("autoPublishLatestDeals")
    .timeBased()
    .everyHours(3)
    .create();
  Logger.log("3-hour trigger installed! Publishing first deals post right now...");
  autoPublishLatestDeals();
}

function publishTestPostNow() {
  const post = buildStandaloneDealPost(new Date());
  const ok = publishPostToBlogger_(post);
  Logger.log(ok ? "SUCCESS! Check " + BLOGGER_URL : "FAILED! Check setup steps in comments above.");
}

function autoPublishLatestDeals() {
  const props = PropertiesService.getScriptProperties();
  const postedIds = JSON.parse(props.getProperty("POSTED_IDS") || "[]");
  const postedSet = {};
  postedIds.forEach(function (id) { postedSet[id] = true; });

  let postsToPublish = [];

  // Step 1: Try fetching live posts from Secret Deals App feed
  try {
    const response = UrlFetchApp.fetch(FEED_URL, {
      muteHttpExceptions: true,
      followRedirects: true
    });
    const code = response.getResponseCode();
    const contentType = String(response.getHeaders()["Content-Type"] || "");
    if (code === 200 && contentType.indexOf("json") !== -1) {
      const data = JSON.parse(response.getContentText());
      const feedPosts = (data.posts || []).slice(0, 3).reverse();
      postsToPublish = feedPosts.filter(function (p) { return !postedSet[p.id]; });
    } else {
      Logger.log("Live app feed returned HTTP " + code + " (using built-in live affiliate deals post generator so blog never stays empty!).");
    }
  } catch (err) {
    Logger.log("Feed fetch skipped (" + err + ") — using built-in live affiliate deals generator.");
  }

  // Step 2: Built-in fallback generator guarantees a fresh Amazon + Flipkart deals post EVERY 3 hours!
  if (postsToPublish.length === 0) {
    const standalone = buildStandaloneDealPost(new Date());
    if (!postedSet[standalone.id]) {
      postsToPublish = [standalone];
    }
  }

  postsToPublish.forEach(function (post) {
    const published = publishPostToBlogger_(post);
    if (published) {
      postedIds.push(post.id);
    }
  });

  props.setProperty("POSTED_IDS", JSON.stringify(postedIds.slice(-150)));
}

function publishPostToBlogger_(post) {
  // Method 1: Direct Blogger REST API v3 (Publishes immediately with labels!)
  if (BLOGGER_BLOG_ID) {
    try {
      const apiUrl = "https://www.googleapis.com/blogger/v3/blogs/" + BLOGGER_BLOG_ID + "/posts/";
      const res = UrlFetchApp.fetch(apiUrl, {
        method: "post",
        contentType: "application/json",
        headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
        payload: JSON.stringify({
          kind: "blogger#post",
          title: post.title,
          content: post.bloggerHtml,
          labels: post.labels || ["Secret Deals", "Amazon Deals", "Flipkart Offers"]
        }),
        muteHttpExceptions: true
      });
      if (res.getResponseCode() === 200 || res.getResponseCode() === 201) {
        const created = JSON.parse(res.getContentText());
        Logger.log("PUBLISHED via Blogger API v3: " + (created.url || post.title));
        return true;
      }
      Logger.log("Blogger API v3 HTTP " + res.getResponseCode() + ": " + res.getContentText());
    } catch (err) {
      Logger.log("Blogger API v3 note: " + err);
    }
  }

  // Method 2: Mail2Blogger Email Fallback
  if (MAIL2BLOGGER_EMAIL && MAIL2BLOGGER_EMAIL.indexOf("@blogger.com") !== -1) {
    MailApp.sendEmail({
      to: MAIL2BLOGGER_EMAIL,
      subject: post.title,
      htmlBody: post.bloggerHtml
    });
    Logger.log("PUBLISHED via Mail2Blogger email: " + post.title);
    return true;
  }

  Logger.log("ACTION NEEDED: Either add blogger oauthScope in appsscript.json OR enter your secret @blogger.com email in MAIL2BLOGGER_EMAIL.");
  return false;
}

function buildStandaloneDealPost(now) {
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const slotHour = Math.floor(ist.getUTCHours() / 3) * 3;
  const dateKey = ist.toISOString().slice(0, 10);
  const slotLabels = {
    0: "12:00 AM IST", 3: "3:00 AM IST", 6: "6:00 AM IST", 9: "9:00 AM IST",
    12: "12:00 PM IST", 15: "3:00 PM IST", 18: "6:00 PM IST", 21: "9:00 PM IST"
  };
  const slotLabel = slotLabels[slotHour] || "Live Update";
  const themes = [
    { name: "Amazon & Flipkart Lightning Deals", q: "5G smartphone ANC earbuds deals" },
    { name: "Top 10 Best-Selling Gadgets & Home Deals", q: "AMOLED smartwatch power bank deals" },
    { name: "Under-₹99 Loot & Daily Super Saver Drops", q: "daily essentials snacks super saver deals" },
    { name: "Kitchen Appliances & Grooming Steals", q: "air fryer electric kettle trimmer deals" }
  ];
  const theme = themes[(slotHour / 3) % themes.length];
  const amzUrl = "https://www.amazon.in/deals?tag=" + encodeURIComponent(AMAZON_TAG);
  const amzSearch = "https://www.amazon.in/s?k=" + encodeURIComponent(theme.q) + "&tag=" + encodeURIComponent(AMAZON_TAG);
  const fkOffers = "https://dl.flipkart.com/dl/offers-store?affid=" + encodeURIComponent(FLIPKART_AFFID);
  const fkSearch = "https://dl.flipkart.com/dl/search?q=" + encodeURIComponent(theme.q) + "&affid=" + encodeURIComponent(FLIPKART_AFFID);

  const title = "Secret Deals " + slotLabel + " (" + dateKey + "): " + theme.name + " — Amazon & Flipkart Live Drops";
  const html = "<article style='font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:740px;margin:0 auto;color:#0F172A;'>"
    + "<p style='font-size:12px;font-weight:700;color:#EA580C;text-transform:uppercase;'>Secret Deals India · " + slotLabel + " Edition</p>"
    + "<p style='font-size:15px;line-height:1.7;color:#334155;'>Aaj ke sabse best live deals, verified price drops aur working bank offers yahan ek jagah par mil rahe hain. Direct niche diye gaye verified store links par click karke exact live price check karein aur instant checkout karein.</p>"
    + "<div style='display:grid;gap:12px;margin:18px 0;'>"
    + "<div style='border:1px solid #E2E8F0;border-radius:10px;padding:16px;background:#FFFFFF;'>"
    + "<div style='font-size:12px;font-weight:700;color:#EA580C;'>AMAZON INDIA LIVE PROMOTED DEALS</div>"
    + "<h3 style='margin:6px 0;font-size:18px;'>Today's Lightning Deals &amp; " + theme.name + "</h3>"
    + "<p style='font-size:13px;color:#475569;margin:0 0 12px;'>Exact live Amazon India prices + SBI / ICICI instant bank discounts.</p>"
    + "<a href='" + amzUrl + "' target='_blank' rel='noopener noreferrer sponsored' style='display:inline-block;background:#EA580C;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:700;font-size:13px;margin-right:8px;'>Shop Amazon Today's Deals &rarr;</a>"
    + "<a href='" + amzSearch + "' target='_blank' rel='noopener noreferrer sponsored' style='display:inline-block;background:#0F172A;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:700;font-size:13px;'>Browse Top Picks &rarr;</a>"
    + "</div>"
    + "<div style='border:1px solid #E2E8F0;border-radius:10px;padding:16px;background:#FFFFFF;'>"
    + "<div style='font-size:12px;font-weight:700;color:#2563EB;'>FLIPKART APP + WEB LIVE OFFERS</div>"
    + "<h3 style='margin:6px 0;font-size:18px;'>Flipkart Top Offers, Crazy Deals &amp; Best Sellers</h3>"
    + "<p style='font-size:13px;color:#475569;margin:0 0 12px;'>Opens directly in Flipkart Mobile App or Web with live Axis/HDFC card offers &amp; SuperCoins.</p>"
    + "<a href='" + fkOffers + "' target='_blank' rel='noopener noreferrer sponsored' style='display:inline-block;background:#2563EB;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:700;font-size:13px;margin-right:8px;'>Open Flipkart Offers &rarr;</a>"
    + "<a href='" + fkSearch + "' target='_blank' rel='noopener noreferrer sponsored' style='display:inline-block;background:#0F172A;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:700;font-size:13px;'>Check Live Prices &rarr;</a>"
    + "</div></div>"
    + "<p style='font-size:12px;color:#64748B;'>Note: Prices update live on Amazon &amp; Flipkart store pages. Always verify final price &amp; bank coupon on the checkout screen.</p>"
    + "</article>";

  return {
    id: "standalone-" + dateKey + "-" + slotHour,
    title: title,
    labels: ["Secret Deals", "Amazon India", "Flipkart Offers", "Live Deals"],
    bloggerHtml: html
  };
}`;
}

/**
 * Renders a standalone, SEO-ready, mobile-responsive Public Blog Portal at /blog
 * so the user immediately has a live, shareable blog URL right now.
 */
export function renderStandalonePublicBlogPage(params: {
  state: AutoBlogState;
  publicBaseUrl: string;
  activeTopic?: string;
  adsensePublisherId?: string;
}): string {
  const { state, publicBaseUrl, activeTopic = 'all', adsensePublisherId } = params;
  const { config, posts } = state;
  const cleanBase = publicBaseUrl.replace(/\/+$/, '');
  const filteredPosts =
    activeTopic && activeTopic !== 'all'
      ? posts.filter((p) => p.topicId === activeTopic)
      : posts;
  const nextSlot = getNextIstSlot(Date.now(), config.slotTopics);
  const topSeason = detectSaleSeasons(Date.now())[0];

  const adsScript =
    adsensePublisherId && /^ca-pub-\d{10,20}$/.test(adsensePublisherId)
      ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtml(
          adsensePublisherId
        )}" crossorigin="anonymous"></script>`
      : '';

  const topicLinks = (
    [
      ['all', 'All Posts'],
      ['price_drop', 'Price Drops'],
      ['top_10_products', 'Top 10'],
      ['unique_products', 'Unique Finds'],
      ['deals_offers', 'Mega Deals'],
      ['coupons_offers', 'Coupons'],
      ['one_rupee_loot', '₹1 Loot'],
      ['seasonal_sale', 'Offer Seasons'],
    ] as const
  )
    .map(([id, label]) => {
      const isActive = activeTopic === id;
      const href = id === 'all' ? '/blog' : `/blog?topic=${encodeURIComponent(id)}`;
      return `<a href="${href}" style="display:inline-block;padding:8px 14px;border-radius:6px;font-size:13px;font-weight:600;text-decoration:none;white-space:nowrap;${
        isActive
          ? 'background:#0F172A;color:#FFFFFF;'
          : 'background:#FFFFFF;color:#475569;border:1px solid #E2E8F0;'
      }">${escapeHtml(label)}</a>`;
    })
    .join('');

  const cardsHtml = filteredPosts
    .map((post) => {
      const imgUrl = resolvePublicImageUrl(post.imagePath, cleanBase);
      const postUrl = `/blog/${encodeURIComponent(post.slug)}`;
      const dateStr = new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(post.publishedAt));

      return `<article style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;">
  <a href="${postUrl}" style="display:block;text-decoration:none;">
    <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(
        post.imageAlt
      )}" style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block;" loading="lazy" />
  </a>
  <div style="padding:18px;display:flex;flex-direction:column;flex:1;justify-content:space-between;gap:12px;">
    <div>
      <div style="font-size:11px;font-weight:700;color:#EA580C;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(
        post.topicLabel
      )} · ${escapeHtml(post.slotLabelIst)}</div>
      <h2 style="font-size:18px;line-height:1.35;margin:6px 0 8px;color:#0F172A;">
        <a href="${postUrl}" style="color:inherit;text-decoration:none;">${escapeHtml(
          post.title
        )}</a>
      </h2>
      <p style="font-size:14px;line-height:1.6;color:#475569;margin:0;">${escapeHtml(
        post.excerpt
      )}</p>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;padding-top:12px;border-top:1px solid #F1F5F9;font-size:12px;color:#64748B;">
      <span>Published ${escapeHtml(dateStr)}</span>
      <a href="${postUrl}" style="color:#EA580C;font-weight:700;text-decoration:none;">Read &amp; Claim Deals &rarr;</a>
    </div>
  </div>
</article>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(config.blogTitle)}</title>
  <meta name="description" content="${escapeHtml(config.blogTagline)}" />
  <meta property="og:title" content="${escapeHtml(config.blogTitle)}" />
  <meta property="og:description" content="${escapeHtml(config.blogTagline)}" />
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(
    config.blogTitle
  )}" href="/api/autoblog/feed.xml" />
  ${adsScript}
</head>
<body style="margin:0;background:#F8F9FA;color:#0F172A;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
  <header style="background:#FFFFFF;border-bottom:1px solid #E2E8F0;position:sticky;top:0;z-index:20;">
    <div style="max-width:1120px;margin:0 auto;padding:14px 20px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
      <div>
        <a href="/blog" style="font-size:20px;font-weight:800;color:#0F172A;text-decoration:none;letter-spacing:-0.02em;">Secret <span style="color:#EA580C;">Deals Blog</span></a>
        <p style="margin:2px 0 0;font-size:12px;color:#64748B;">Auto-published every 3 hours IST · 12 AM, 3 AM, 6 AM, 9 AM, 12 PM, 3 PM, 6 PM, 9 PM</p>
      </div>
      <div style="display:flex;align-items:center;gap:10px;">
        <a href="/api/autoblog/feed.xml" style="font-size:12px;font-weight:600;color:#475569;text-decoration:none;border:1px solid #E2E8F0;padding:7px 12px;border-radius:6px;background:#FFFFFF;">RSS Feed</a>
        <a href="/" style="font-size:12px;font-weight:700;color:#FFFFFF;text-decoration:none;background:#EA580C;padding:8px 14px;border-radius:6px;">Open Live Price Tracker &rarr;</a>
      </div>
    </div>
  </header>

  <main style="max-width:1120px;margin:0 auto;padding:24px 20px 56px;">
    <section style="background:#FFFFFF;border:1px solid #FED7AA;border-radius:12px;padding:20px;margin-bottom:22px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;">
      <div>
        <div style="font-size:12px;font-weight:700;color:#15803D;">ACTIVE SEASON TRACKER: ${escapeHtml(
          topSeason.name
        )} (${topSeason.status === 'live' ? 'LIVE NOW' : `Starts in ${topSeason.daysUntilStart}d`})</div>
        <h1 style="margin:6px 0 6px;font-size:24px;line-height:1.25;">${escapeHtml(
          config.blogTitle
        )}</h1>
        <p style="margin:0;font-size:14px;color:#475569;">${escapeHtml(
          config.blogTagline
        )}</p>
      </div>
      <div style="background:#FFF7ED;border:1px solid #FDBA74;border-radius:8px;padding:12px 16px;font-size:12px;">
        <div style="color:#9A3412;font-weight:700;">Next 3-Hour Auto-Post</div>
        <div style="font-size:15px;font-weight:800;color:#0F172A;margin-top:2px;">${escapeHtml(
          nextSlot.nextSlotLabel
        )}</div>
        <div style="color:#475569;margin-top:2px;">${escapeHtml(
          nextSlot.nextTopicLabel
        )}</div>
      </div>
    </section>

    <nav aria-label="Blog topics" style="display:flex;gap:8px;overflow-x:auto;padding-bottom:16px;">
      ${topicLinks}
    </nav>

    <section style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:20px;">
      ${cardsHtml}
    </section>
  </main>

  <footer style="border-top:1px solid #E2E8F0;background:#FFFFFF;padding:20px;text-align:center;font-size:12px;color:#64748B;">
    Powered by Secret Deals India · 100% Copyright-Free Original Media · Verified Live Store &amp; Amazon Affiliate Pricing
  </footer>
</body>
</html>`;
}

export function renderStandaloneBlogPostPage(params: {
  post: AutoBlogPost;
  blogTitle: string;
  publicBaseUrl: string;
  adsensePublisherId?: string;
}): string {
  const { post, blogTitle, publicBaseUrl, adsensePublisherId } = params;
  const articleHtml = buildBloggerPostHtml(post, publicBaseUrl);
  const imgUrl = resolvePublicImageUrl(post.imagePath, publicBaseUrl);
  const adsScript =
    adsensePublisherId && /^ca-pub-\d{10,20}$/.test(adsensePublisherId)
      ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtml(
          adsensePublisherId
        )}" crossorigin="anonymous"></script>`
      : '';

  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(post.title)} | ${escapeHtml(blogTitle)}</title>
  <meta name="description" content="${escapeHtml(post.excerpt)}" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="${escapeHtml(post.title)}" />
  <meta property="og:description" content="${escapeHtml(post.excerpt)}" />
  <meta property="og:image" content="${escapeHtml(imgUrl)}" />
  ${adsScript}
</head>
<body style="margin:0;background:#F8F9FA;color:#0F172A;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
  <header style="background:#FFFFFF;border-bottom:1px solid #E2E8F0;">
    <div style="max-width:820px;margin:0 auto;padding:14px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <a href="/blog" style="font-size:14px;font-weight:700;color:#EA580C;text-decoration:none;">&larr; All Deal Posts</a>
      <a href="/" style="font-size:13px;font-weight:700;color:#FFFFFF;background:#0F172A;padding:7px 14px;border-radius:6px;text-decoration:none;">Live Price Tracker</a>
    </div>
  </header>
  <main style="max-width:820px;margin:24px auto 56px;padding:24px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;">
    <h1 style="font-size:28px;line-height:1.25;margin:0 0 14px;color:#0F172A;">${escapeHtml(
      post.title
    )}</h1>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:18px;">
      ${post.labels
        .map(
          (l) =>
            `<span style="font-size:11px;font-weight:600;color:#475569;background:#F1F5F9;padding:3px 8px;border-radius:4px;">#${escapeHtml(
              l
            )}</span>`
        )
        .join('')}
    </div>
    ${articleHtml}
  </main>
</body>
</html>`;
}
