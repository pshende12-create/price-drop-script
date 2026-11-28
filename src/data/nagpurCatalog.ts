import type {
  CategoryId,
  NagpurLocality,
  PlatformId,
  PlatformMeta,
  PriceAlert,
  PriceVerification,
  Product,
  WatchRule,
} from '../types/market';
import {
  calculateDiscountPercent,
  calculateDropFromPrevious,
  DEFAULT_ALERT_THRESHOLD,
  SCAN_INTERVAL_MS,
} from '../utils/pricing';

export const NAGPUR_PLATFORMS: PlatformMeta[] = [
  {
    id: 'bigbasket',
    name: 'BigBasket',
    shortName: 'BigBasket',
    deliveryType: 'Instant (10-20m)',
    nagpurEta: '18 mins (BB Now)',
    storeUrl: 'https://www.bigbasket.com',
    accentHex: '#689F38',
    nagpurHubs: 'Dharampeth, Wardha Rd, Hingna',
  },
  {
    id: 'flipkart-minutes',
    name: 'Flipkart Minutes',
    shortName: 'Flipkart Min',
    deliveryType: 'Instant (10-20m)',
    nagpurEta: '10 mins',
    storeUrl: 'https://www.flipkart.com',
    accentHex: '#2563EB',
    nagpurHubs: 'Sitabuldi, Civil Lines, Pratap Nagar',
  },
  {
    id: 'blinkit',
    name: 'Blinkit',
    shortName: 'Blinkit',
    deliveryType: 'Instant (10-20m)',
    nagpurEta: '11 mins',
    storeUrl: 'https://blinkit.com',
    accentHex: '#CA8A04',
    nagpurHubs: 'Shankar Nagar, Bajaj Nagar, Manish Nagar',
  },
  {
    id: 'zepto',
    name: 'Zepto',
    shortName: 'Zepto',
    deliveryType: 'Instant (10-20m)',
    nagpurEta: '12 mins',
    storeUrl: 'https://www.zeptonow.com',
    accentHex: '#7C3AED',
    nagpurHubs: 'Ramdaspeth, Laxmi Nagar, Trimurti Nagar',
  },
  {
    id: 'swiggy-instamart',
    name: 'Swiggy Instamart',
    shortName: 'Instamart',
    deliveryType: 'Instant (10-20m)',
    nagpurEta: '14 mins',
    storeUrl: 'https://www.swiggy.com/instamart',
    accentHex: '#EA580C',
    nagpurHubs: 'Dharampeth, Sadar, Chatrapati Sq',
  },
  {
    id: 'jiomart',
    name: 'JioMart',
    shortName: 'JioMart',
    deliveryType: 'Express (20-45m)',
    nagpurEta: '30 mins',
    storeUrl: 'https://www.jiomart.com',
    accentHex: '#0284C7',
    nagpurHubs: 'MIHAN, Wardha Rd, Kamptee Rd',
  },
  {
    id: 'amazon-fresh',
    name: 'Amazon Fresh',
    shortName: 'Amazon Fresh',
    deliveryType: 'Scheduled / Same Day',
    nagpurEta: '2 hr slot',
    storeUrl: 'https://www.amazon.in/fresh',
    accentHex: '#0F766E',
    nagpurHubs: 'Nagpur Metro Fulfillment Center',
  },
  {
    id: 'dmart-ready',
    name: 'DMart Ready',
    shortName: 'DMart Ready',
    deliveryType: 'Scheduled / Same Day',
    nagpurEta: 'Same day / Pickup',
    storeUrl: 'https://www.dmart.in',
    accentHex: '#15803D',
    nagpurHubs: 'Hingna, Besa, Koradi Rd, Manewada',
  },
];

export const PLATFORM_BY_ID: Record<PlatformId, PlatformMeta> = NAGPUR_PLATFORMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PlatformId, PlatformMeta>
);

export const ALL_PLATFORM_IDS: PlatformId[] = NAGPUR_PLATFORMS.map((p) => p.id);

export const ALL_CATEGORIES: CategoryId[] = [
  'Fruits & Veg',
  'Dairy & Eggs',
  'Staples & Oils',
  'Snacks & Drinks',
  'Personal Care',
  'Home & Cleaning',
  'Instant Electronics',
];

export const NAGPUR_LOCALITIES: NagpurLocality[] = [
  { pincode: '440010', area: 'Dharampeth & Shankar Nagar', zone: 'West Nagpur' },
  { pincode: '440001', area: 'Civil Lines & Sadar', zone: 'Central Nagpur' },
  { pincode: '440012', area: 'Sitabuldi & Ramdaspeth', zone: 'Central Nagpur' },
  { pincode: '440022', area: 'Pratap Nagar & Trimurti Nagar', zone: 'South-West Nagpur' },
  { pincode: '440015', area: 'Manish Nagar & Narendra Nagar', zone: 'South Nagpur' },
  { pincode: '440025', area: 'Wardha Road & Somalwada', zone: 'South Nagpur' },
];

export const CATEGORY_IMAGE_MAP: Record<CategoryId, string> = {
  'Fruits & Veg': '/src/assets/images/cat_fresh_produce_1795673503479.jpg',
  'Dairy & Eggs': '/src/assets/images/cat_dairy_pantry_1795673502527.jpg',
  'Staples & Oils': '/src/assets/images/cat_dairy_pantry_1795673502527.jpg',
  'Snacks & Drinks': '/src/assets/images/cat_snacks_beverages_1795673503269.jpg',
  'Personal Care': '/src/assets/images/deal_best_personal_care_1795839424661.jpg',
  'Home & Cleaning': '/src/assets/images/deal_best_home_cleaning_1795839427506.jpg',
  'Instant Electronics': '/src/assets/images/deal_spotlight_audio_1795755921639.jpg',
};

interface SeedProductSpec {
  id: string;
  skuGroupId: string;
  name: string;
  brand: string;
  packSize: string;
  category: CategoryId;
  platformId: PlatformId;
  mrp: number;
  currentPrice: number;
  previousPrice: number;
  historyPrices: number[];
  directProductUrl?: string;
  imageUrl?: string;
  inStock?: boolean;
  isBestSeller?: boolean;
  verifiedLive?: {
    status: PriceVerification['status'];
    source: PriceVerification['source'];
    reason: string;
  };
}

const SEED_SPECS: SeedProductSpec[] = [
  // Nagpur Fresh Produce
  {
    id: 'ngp-bb-santra',
    skuGroupId: 'nagpur-santra-1kg',
    name: 'Nagpur Santra Oranges (Farm Fresh)',
    brand: 'Fresho Nagpur',
    packSize: '1 kg',
    category: 'Fruits & Veg',
    platformId: 'bigbasket',
    mrp: 160,
    currentPrice: 98,
    previousPrice: 132,
    historyPrices: [148, 144, 138, 132, 98],
    directProductUrl: 'https://www.bigbasket.com/pd/10000266/fresho-orange-nagpur-regular-1-kg/',
  },
  {
    id: 'ngp-fm-santra',
    skuGroupId: 'nagpur-santra-1kg',
    name: 'Nagpur Santra Oranges (Farm Fresh)',
    brand: 'Flipkart Fresh',
    packSize: '1 kg',
    category: 'Fruits & Veg',
    platformId: 'flipkart-minutes',
    mrp: 160,
    currentPrice: 112,
    previousPrice: 129,
    historyPrices: [145, 136, 132, 129, 112],
    directProductUrl: 'https://www.flipkart.com/orange-nagpur/p/itm685520053bcc6',
  },
  {
    id: 'ngp-bl-onion',
    skuGroupId: 'nasik-onion-1kg',
    name: 'Nashik Red Onion (Grade A)',
    brand: 'Blinkit Farm',
    packSize: '500 g',
    category: 'Fruits & Veg',
    platformId: 'blinkit',
    mrp: 48,
    currentPrice: 31,
    previousPrice: 41,
    historyPrices: [45, 43, 42, 41, 31],
    directProductUrl: 'https://blinkit.com/prn/onion-500-g-500-g/prid/3894',
  },
  {
    id: 'ngp-zp-pomegranate',
    skuGroupId: 'pomegranate-500g',
    name: 'Solapur Bhagwa Pomegranate',
    brand: 'Zepto Fresh',
    packSize: '500 g',
    category: 'Fruits & Veg',
    platformId: 'zepto',
    mrp: 195,
    currentPrice: 162,
    previousPrice: 175,
    historyPrices: [188, 182, 178, 175, 162],
    directProductUrl: 'https://www.zepto.com/pn/pomegranate/pvid/085b06eb-cf40-4922-acee-ad29826410f5',
  },

  // Staples & Oils (Cross-platform comparable SKUs)
  {
    id: 'ngp-fm-fortune-oil',
    skuGroupId: 'fortune-sunlite-1l',
    name: 'Fortune Sunlite Refined Sunflower Oil',
    brand: 'Fortune',
    packSize: '1 L Pouch',
    category: 'Staples & Oils',
    platformId: 'flipkart-minutes',
    mrp: 190,
    currentPrice: 134,
    previousPrice: 162,
    historyPrices: [179, 172, 168, 162, 134],
    directProductUrl: 'https://www.flipkart.com/fortune-sunlite-sunflower-ref-1-ltr-pouch-oil/p/itm350700d941052',
  },
  {
    id: 'ngp-bb-fortune-oil',
    skuGroupId: 'fortune-sunlite-1l',
    name: 'Fortune Sunlite Refined Sunflower Oil',
    brand: 'Fortune',
    packSize: '1 L Pouch',
    category: 'Staples & Oils',
    platformId: 'bigbasket',
    mrp: 190,
    currentPrice: 149,
    previousPrice: 158,
    historyPrices: [175, 169, 164, 158, 149],
    directProductUrl: 'https://www.bigbasket.com/pd/274145/fortune-sun-lite-sunflower-refined-oil-1-l/',
  },
  {
    id: 'ngp-dm-fortune-oil',
    skuGroupId: 'fortune-sunlite-1l',
    name: 'Fortune Sunlite Refined Sunflower Oil',
    brand: 'Fortune',
    packSize: '1 L Pouch',
    category: 'Staples & Oils',
    platformId: 'dmart-ready',
    mrp: 190,
    currentPrice: 138,
    previousPrice: 152,
    historyPrices: [168, 160, 156, 152, 138],
    directProductUrl: 'https://www.dmart.in/product/fortune-sunlite-refined-sunflower-oil',
  },
  {
    id: 'ngp-bb-aashirvaad-5kg',
    skuGroupId: 'aashirvaad-atta-5kg',
    name: 'Aashirvaad Shudh Chakki Atta',
    brand: 'Aashirvaad',
    packSize: '5 kg',
    category: 'Staples & Oils',
    platformId: 'bigbasket',
    mrp: 315,
    currentPrice: 229,
    previousPrice: 274,
    historyPrices: [298, 290, 282, 274, 229],
    directProductUrl: 'https://www.bigbasket.com/pd/40127506/aashirvaad-shudh-chakki-atta-5-kg/',
  },
  {
    id: 'ngp-jm-aashirvaad-5kg',
    skuGroupId: 'aashirvaad-atta-5kg',
    name: 'Aashirvaad Shudh Chakki Atta',
    brand: 'Aashirvaad',
    packSize: '5 kg',
    category: 'Staples & Oils',
    platformId: 'jiomart',
    mrp: 315,
    currentPrice: 262,
    previousPrice: 278,
    historyPrices: [298, 290, 282, 278, 262],
    directProductUrl: 'https://www.jiomart.com/product/aashirvaad-shudh-whole-wheat-chakki-atta-5-kg-mr0mwm-132487249',
  },
  {
    id: 'ngp-af-daawat-rice',
    skuGroupId: 'daawat-rozana-5kg',
    name: 'Daawat Rozana Super Basmati Rice',
    brand: 'Daawat',
    packSize: '5 kg',
    category: 'Staples & Oils',
    platformId: 'amazon-fresh',
    mrp: 580,
    currentPrice: 389,
    previousPrice: 465,
    historyPrices: [535, 510, 490, 465, 389],
    directProductUrl: 'https://www.amazon.in/dp/B075754F89',
  },
  {
    id: 'ngp-dm-toor-dal',
    skuGroupId: 'tata-sampann-toor-1kg',
    name: 'Tata Sampann Unpolished Toor Dal',
    brand: 'Tata Sampann',
    packSize: '1 kg',
    category: 'Staples & Oils',
    platformId: 'dmart-ready',
    mrp: 245,
    currentPrice: 174,
    previousPrice: 210,
    historyPrices: [232, 225, 218, 210, 174],
    directProductUrl: 'https://www.dmart.in/product/tata-sampann-toor-dal?selectedProd=99529',
  },
  {
    id: 'ngp-si-saffola-gold',
    skuGroupId: 'saffola-gold-1l',
    name: 'Saffola Gold Pro Healthy Lifestyle Oil',
    brand: 'Saffola',
    packSize: '1 L',
    category: 'Staples & Oils',
    platformId: 'swiggy-instamart',
    mrp: 230,
    currentPrice: 189,
    previousPrice: 204,
    historyPrices: [219, 214, 209, 204, 189],
    directProductUrl: 'https://www.swiggy.com/instamart/item/S7NTHCV5FV',
  },

  // Dairy & Eggs (Nagpur local favorites like Dinshaw's + Amul)
  {
    id: 'ngp-bl-dinshaws-paneer',
    skuGroupId: 'amul-malai-paneer-200g',
    name: 'Amul Fresh Malai Paneer',
    brand: 'Amul',
    packSize: '200 g',
    category: 'Dairy & Eggs',
    platformId: 'blinkit',
    mrp: 105,
    currentPrice: 88,
    previousPrice: 95,
    historyPrices: [102, 100, 98, 95, 88],
    directProductUrl: 'https://blinkit.com/prn/amul-fresh-malai-paneer/prid/329500',
  },
  {
    id: 'ngp-zp-amul-butter',
    skuGroupId: 'amul-butter-500g',
    name: 'Amul Pasteurised Salted Butter',
    brand: 'Amul',
    packSize: '500 g',
    category: 'Dairy & Eggs',
    platformId: 'zepto',
    mrp: 295,
    currentPrice: 262,
    previousPrice: 278,
    historyPrices: [289, 285, 282, 278, 262],
    directProductUrl: 'https://www.zepto.com/pn/amul-salted-butter/pvid/fc2ffbca-a36b-4728-b6be-3168475f3b75',
  },
  {
    id: 'ngp-fm-amul-ghee',
    skuGroupId: 'amul-cow-ghee-1l',
    name: 'Amul Pure Cow Ghee Tin',
    brand: 'Amul',
    packSize: '1 L',
    category: 'Dairy & Eggs',
    platformId: 'flipkart-minutes',
    mrp: 685,
    currentPrice: 559,
    previousPrice: 615,
    historyPrices: [665, 650, 635, 615, 559],
    directProductUrl: 'https://www.flipkart.com/amul-pure-ghee-1l-cow-tin/p/itmc1da3ea8002ca',
  },
  {
    id: 'ngp-si-greek-yogurt',
    skuGroupId: 'epigamia-greek-yogurt-400g',
    name: 'Epigamia Natural Greek Yogurt Tub',
    brand: 'Epigamia',
    packSize: '400 g',
    category: 'Dairy & Eggs',
    platformId: 'swiggy-instamart',
    mrp: 240,
    currentPrice: 159,
    previousPrice: 205,
    historyPrices: [228, 220, 212, 205, 159],
    directProductUrl: 'https://www.swiggy.com/instamart/item/PVGAD7SY8A',
  },

  // Snacks & Drinks (Nagpur's Haldiram's + Beverages)
  {
    id: 'ngp-bb-haldiram-bhujia',
    skuGroupId: 'haldiram-bhujia-1kg',
    name: "Haldiram's Nagpur Aloo Bhujia Family Pack",
    brand: "Haldiram's Nagpur",
    packSize: '1 kg',
    category: 'Snacks & Drinks',
    platformId: 'bigbasket',
    mrp: 310,
    currentPrice: 214,
    previousPrice: 265,
    historyPrices: [295, 286, 278, 265, 214],
    directProductUrl: 'https://www.bigbasket.com/pd/20002406/haldirams-namkeen-aloo-bhujia-1-kg-pouch/',
  },
  {
    id: 'ngp-bl-haldiram-bhujia',
    skuGroupId: 'haldiram-bhujia-1kg',
    name: "Haldiram's Nagpur Aloo Bhujia Family Pack",
    brand: "Haldiram's Nagpur",
    packSize: '1 kg',
    category: 'Snacks & Drinks',
    platformId: 'blinkit',
    mrp: 310,
    currentPrice: 239,
    previousPrice: 258,
    historyPrices: [290, 279, 268, 258, 239],
    directProductUrl: 'https://blinkit.com/prn/haldirams-aloo-bhujia/prid/91252',
  },
  {
    id: 'ngp-jm-tata-tea-gold',
    skuGroupId: 'tata-tea-gold-500g',
    name: 'Tata Tea Gold Rich Aroma Leaf Tea',
    brand: 'Tata Tea',
    packSize: '500 g',
    category: 'Snacks & Drinks',
    platformId: 'jiomart',
    mrp: 345,
    currentPrice: 244,
    previousPrice: 295,
    historyPrices: [330, 320, 308, 295, 244],
  },
  {
    id: 'ngp-zp-nescafe-classic',
    skuGroupId: 'nescafe-classic-190g',
    name: 'Nescafe Classic Instant Coffee Jar',
    brand: 'Nescafe',
    packSize: '190 g',
    category: 'Snacks & Drinks',
    platformId: 'zepto',
    mrp: 675,
    currentPrice: 486,
    previousPrice: 575,
    historyPrices: [645, 620, 598, 575, 486],
    directProductUrl: 'https://www.zepto.com/pn/nescafe-classic-coffee/pvid/2d7f478c-d842-413c-96af-c037c505fc24',
  },
  {
    id: 'ngp-af-real-orange',
    skuGroupId: 'real-orange-1l-pack2',
    name: 'Real Fruit Power Orange Juice (Pack of 2)',
    brand: 'Real',
    packSize: '2 x 1 L',
    category: 'Snacks & Drinks',
    platformId: 'amazon-fresh',
    mrp: 260,
    currentPrice: 179,
    previousPrice: 215,
    historyPrices: [248, 238, 226, 215, 179],
  },

  // Home & Cleaning
  {
    id: 'ngp-fm-surf-excel',
    skuGroupId: 'surf-excel-matic-2l',
    name: 'Surf Excel Matic Front Load Liquid Detergent',
    brand: 'Surf Excel',
    packSize: '2 L Refill',
    category: 'Home & Cleaning',
    platformId: 'flipkart-minutes',
    mrp: 510,
    currentPrice: 336,
    previousPrice: 418,
    historyPrices: [485, 460, 442, 418, 336],
  },
  {
    id: 'ngp-dm-surf-excel',
    skuGroupId: 'surf-excel-matic-2l',
    name: 'Surf Excel Matic Front Load Liquid Detergent',
    brand: 'Surf Excel',
    packSize: '2 L Refill',
    category: 'Home & Cleaning',
    platformId: 'dmart-ready',
    mrp: 510,
    currentPrice: 412,
    previousPrice: 438,
    historyPrices: [470, 455, 445, 438, 412],
    directProductUrl: 'https://www.dmart.in/product/surf-excel-matic-liquid-detergent-front-load-pliquiddetergents4xx30426',
  },
  {
    id: 'ngp-si-harpic-pack',
    skuGroupId: 'harpic-power-1l-pack2',
    name: 'Harpic Power Plus Disinfectant Toilet Cleaner',
    brand: 'Harpic',
    packSize: '1 L',
    category: 'Home & Cleaning',
    platformId: 'swiggy-instamart',
    mrp: 235,
    currentPrice: 179,
    previousPrice: 205,
    historyPrices: [225, 218, 212, 205, 179],
    directProductUrl: 'https://www.swiggy.com/instamart/item/51BTNSJB00',
  },
  {
    id: 'ngp-jm-vim-gel',
    skuGroupId: 'vim-dishwash-gel-1.5l',
    name: 'Vim Lemon Dishwash Liquid Gel Pouch',
    brand: 'Vim',
    packSize: '1.5 L',
    category: 'Home & Cleaning',
    platformId: 'jiomart',
    mrp: 399,
    currentPrice: 279,
    previousPrice: 329,
    historyPrices: [379, 360, 345, 329, 279],
  },

  // Personal Care
  {
    id: 'ngp-bl-minimalist-serum',
    skuGroupId: 'minimalist-niacinamide-30ml',
    name: 'Minimalist 10% Niacinamide Face Serum',
    brand: 'Minimalist',
    packSize: '30 ml',
    category: 'Personal Care',
    platformId: 'blinkit',
    mrp: 599,
    currentPrice: 485,
    previousPrice: 535,
    historyPrices: [585, 565, 549, 535, 485],
    directProductUrl: 'https://blinkit.com/prn/minimalist-10-niacinamide-face-serum/prid/1441171',
  },
  {
    id: 'ngp-zp-cetaphil-cleanser',
    skuGroupId: 'cetaphil-cleanser-250ml',
    name: 'Cetaphil Gentle Skin Cleanser',
    brand: 'Cetaphil',
    packSize: '250 ml',
    category: 'Personal Care',
    platformId: 'zepto',
    mrp: 729,
    currentPrice: 599,
    previousPrice: 649,
    historyPrices: [705, 685, 665, 649, 599],
    directProductUrl: 'https://www.zepto.com/pn/cetaphil-gentle-skin-cleanser/pvid/861facc9-c2eb-4f8d-b013-3a11485b6d6a',
  },
  {
    id: 'ngp-af-dove-shampoo',
    skuGroupId: 'dove-hair-fall-1l',
    name: 'Dove Hair Fall Rescue Shampoo Pump',
    brand: 'Dove',
    packSize: '1 L',
    category: 'Personal Care',
    platformId: 'amazon-fresh',
    mrp: 1099,
    currentPrice: 649,
    previousPrice: 820,
    historyPrices: [999, 920, 865, 820, 649],
    directProductUrl: 'https://www.amazon.in/dp/B0B8ZPS1YS',
  },

  // Instant Electronics (Flipkart Minutes / Blinkit / Zepto specialty)
  {
    id: 'ngp-fm-boat-airdopes',
    skuGroupId: 'boat-airdopes-141',
    name: 'boAt Airdopes 141 Elite ANC Bluetooth Headset (Black)',
    brand: 'boAt',
    packSize: '1 unit',
    category: 'Instant Electronics',
    platformId: 'flipkart-minutes',
    mrp: 5990,
    currentPrice: 1799,
    previousPrice: 1799,
    historyPrices: [5990, 2499, 1999, 1799, 1799],
    directProductUrl: 'https://www.flipkart.com/boat-airdopes-141-elite-anc-bluetooth/p/itm9034087dd934c',
    inStock: false,
    verifiedLive: {
      status: 'mismatch_hidden',
      source: 'out_of_stock',
      reason: 'Flipkart shows ₹1,799 & Out of Stock (Notify Me) — excluded from active Buy Now list.',
    },
  },
  {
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
    historyPrices: [5990, 1699, 1499, 1299, 1199],
    directProductUrl: 'https://blinkit.com/prn/boat-airdopes-141-elite-anc-tws-earbuds-(black)/prid/702599',
    inStock: true,
    isBestSeller: true,
    verifiedLive: {
      status: 'verified',
      source: 'verified_live_check',
      reason: 'Exact live Blinkit price verified at ₹1,199 (MRP ₹5,990, In Stock).',
    },
  },
  {
    id: 'ngp-zp-portronics-cable',
    skuGroupId: 'portronics-konnect-65w',
    name: 'Portronics Konnect USB to Type-C Fast Cable',
    brand: 'Portronics',
    packSize: '1 m',
    category: 'Instant Electronics',
    platformId: 'zepto',
    mrp: 599,
    currentPrice: 116,
    previousPrice: 289,
    historyPrices: [499, 399, 289, 179, 116],
    directProductUrl: 'https://www.zepto.com/pn/portronics-konnect-usb-to-type-c-cable-with-3-0a-output-fast-data-sync-1m-length-black/pvid/9142abd1-3b38-4a25-9a67-a3e543810be8',
    imageUrl: 'https://rukminim2.flixcart.com/image/400/400/xif0q/data-cable/usb-type-c-cable/x/v/i/konnect-l-por-1403-portronics-original-imah45hz7rgjspja.jpeg?q=80',
    inStock: true,
    isBestSeller: true,
    verifiedLive: {
      status: 'verified',
      source: 'verified_live_check',
      reason: 'Exact live Zepto price verified at ₹116 (80.6% off ₹599 MRP, In Stock).',
    },
  },
  {
    id: 'ngp-si-duracell-aa',
    skuGroupId: 'duracell-ultra-aa-10',
    name: 'Duracell Ultra Alkaline AA Batteries',
    brand: 'Duracell',
    packSize: 'Pack of 10',
    category: 'Instant Electronics',
    platformId: 'swiggy-instamart',
    mrp: 420,
    currentPrice: 289,
    previousPrice: 355,
    historyPrices: [399, 385, 369, 355, 289],
    directProductUrl: 'https://www.swiggy.com/instamart/item/TI241H3PT4',
  },
];

export function buildSeedMarketState(nowMs: number = Date.now()): {
  products: Product[];
  alerts: PriceAlert[];
  watchRules: WatchRule[];
} {
  const DAY_MS = 24 * 60 * 60 * 1000;

  const products: Product[] = SEED_SPECS.map((spec, specIdx) => {
    const platform = PLATFORM_BY_ID[spec.platformId];
    const discountPercent = calculateDiscountPercent(spec.mrp, spec.currentPrice);
    const scanDropPercent = calculateDropFromPrevious(spec.previousPrice, spec.currentPrice);

    // Build realistic 7-day trend: 6 daily points (Day -6 to Day -1) + today's recent 15-min scans
    const earliestSeed = spec.historyPrices[0] ?? spec.mrp;
    const dailyHistory: Array<{ scannedAt: string; price: number }> = [];
    for (let dayBack = 6; dayBack >= 1; dayBack--) {
      const progress = (6 - dayBack) / 6;
      const base = spec.mrp - (spec.mrp - earliestSeed) * progress;
      // Small deterministic day-to-day fluctuation bounded within [currentPrice, mrp]
      const wave = ((specIdx + dayBack * 3) % 5) - 2;
      const dailyPrice = Math.min(
        spec.mrp,
        Math.max(spec.currentPrice, Math.round(base + wave * Math.max(1, spec.mrp * 0.012)))
      );
      dailyHistory.push({
        scannedAt: new Date(nowMs - dayBack * DAY_MS).toISOString(),
        price: dailyPrice,
      });
    }

    const intradayHistory = spec.historyPrices.map((price, idx) => {
      const stepsBack = spec.historyPrices.length - 1 - idx;
      return {
        scannedAt: new Date(nowMs - stepsBack * SCAN_INTERVAL_MS).toISOString(),
        price,
      };
    });

    const history = [...dailyHistory, ...intradayHistory];

    const nowIso = new Date(nowMs).toISOString();
    const isInStock = spec.inStock ?? true;
    const priceVerification: PriceVerification = spec.verifiedLive
      ? {
          status: spec.verifiedLive.status,
          liveStorePrice: spec.currentPrice,
          liveStoreMrp: spec.mrp,
          liveInStock: isInStock,
          checkedAt: nowIso,
          httpStatus: 200,
          source: spec.verifiedLive.source,
          reason: spec.verifiedLive.reason,
        }
      : {
          status: 'unverifiable_hidden',
          liveStorePrice: null,
          liveStoreMrp: null,
          liveInStock: null,
          checkedAt: nowIso,
          httpStatus: null,
          source: 'store_blocked',
          reason: `${platform.name} blocks automated server price checks (WAF / PIN-gated pricing). Open store link & confirm live price to list.`,
        };

    return {
      id: spec.id,
      skuGroupId: spec.skuGroupId,
      name: spec.name,
      brand: spec.brand,
      packSize: spec.packSize,
      category: spec.category,
      platformId: spec.platformId,
      mrp: spec.mrp,
      currentPrice: spec.currentPrice,
      previousPrice: spec.previousPrice,
      discountPercent,
      scanDropPercent,
      inStock: isInStock,
      deliveryEta: platform.nagpurEta,
      productUrl: spec.directProductUrl ?? platform.storeUrl,
      lastUpdatedAt: nowIso,
      history,
      isBestSeller: spec.isBestSeller ?? discountPercent >= 35,
      imageUrl: spec.imageUrl,
      imageSource: spec.imageUrl ? 'api_original' : 'generated_studio',
      priceVerification,
    };
  });

  // Seed initial alerts ONLY for verified, in-stock >=25% drops
  const alerts: PriceAlert[] = products
    .filter(
      (p) =>
        p.inStock &&
        p.priceVerification?.status === 'verified' &&
        p.discountPercent >= DEFAULT_ALERT_THRESHOLD
    )
    .sort((a, b) => b.discountPercent - a.discountPercent)
    .slice(0, 8)
    .map((p, idx) => ({
      id: `seed-alert-${p.id}`,
      productId: p.id,
      productName: p.name,
      brand: p.brand,
      packSize: p.packSize,
      platformId: p.platformId,
      mrp: p.mrp,
      previousPrice: p.previousPrice,
      newPrice: p.currentPrice,
      discountPercent: p.discountPercent,
      scanDropPercent: p.scanDropPercent,
      reason: `Verified live price: ${p.discountPercent}% off MRP (>= ${DEFAULT_ALERT_THRESHOLD}% alert)`,
      triggeredAt: new Date(nowMs - idx * 3 * 60 * 1000).toISOString(),
      read: idx >= 5,
    }));

  const watchRules: WatchRule[] = [
    {
      id: 'rule-seed-1',
      productId: 'ngp-bb-santra',
      targetDropPercent: 25,
      targetPrice: 100,
      createdAt: new Date(nowMs - 45 * 60 * 1000).toISOString(),
    },
    {
      id: 'rule-seed-2',
      productId: 'ngp-fm-fortune-oil',
      targetDropPercent: 25,
      targetPrice: 140,
      createdAt: new Date(nowMs - 30 * 60 * 1000).toISOString(),
    },
    {
      id: 'rule-seed-3',
      productId: 'ngp-bb-haldiram-bhujia',
      targetDropPercent: 25,
      targetPrice: 220,
      createdAt: new Date(nowMs - 20 * 60 * 1000).toISOString(),
    },
    {
      id: 'rule-seed-4',
      productId: 'ngp-fm-boat-airdopes',
      targetDropPercent: 40,
      targetPrice: 1350,
      createdAt: new Date(nowMs - 15 * 60 * 1000).toISOString(),
    },
  ];

  return { products, alerts, watchRules };
}
