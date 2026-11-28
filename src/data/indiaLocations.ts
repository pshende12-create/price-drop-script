import type { CityTier, IndianLocation, PlatformId } from '../types/market';

export interface IndianCityPreset {
  id: string;
  city: string;
  state: string;
  defaultLocality: string;
  defaultPincode: string;
  pinPrefixes: string[];
  tier: CityTier;
  lat: number;
  lng: number;
  serviceablePlatforms: PlatformId[];
  hubAreas: string;
}

const ALL_8_PLATFORMS: PlatformId[] = [
  'bigbasket',
  'flipkart-minutes',
  'blinkit',
  'zepto',
  'swiggy-instamart',
  'jiomart',
  'amazon-fresh',
  'dmart-ready',
];

const TIER1_7_NO_FM: PlatformId[] = [
  'bigbasket',
  'blinkit',
  'zepto',
  'swiggy-instamart',
  'jiomart',
  'amazon-fresh',
  'dmart-ready',
];

const TIER1_7_NO_DMART: PlatformId[] = [
  'bigbasket',
  'flipkart-minutes',
  'blinkit',
  'zepto',
  'swiggy-instamart',
  'jiomart',
  'amazon-fresh',
];

const TIER2_6_WITH_ZEPTO: PlatformId[] = [
  'bigbasket',
  'blinkit',
  'zepto',
  'swiggy-instamart',
  'jiomart',
  'amazon-fresh',
];

const TIER2_6_WITH_DMART: PlatformId[] = [
  'bigbasket',
  'blinkit',
  'swiggy-instamart',
  'jiomart',
  'amazon-fresh',
  'dmart-ready',
];

const TIER2_5_QUICK: PlatformId[] = [
  'bigbasket',
  'blinkit',
  'swiggy-instamart',
  'jiomart',
  'amazon-fresh',
];

const TIER2_4_CORE: PlatformId[] = [
  'bigbasket',
  'blinkit',
  'swiggy-instamart',
  'jiomart',
];

const TIER3_REGIONAL: PlatformId[] = [
  'jiomart',
  'amazon-fresh',
  'bigbasket',
];

const PAN_INDIA_ONLINE: PlatformId[] = ['jiomart', 'amazon-fresh'];

export const INDIAN_CITY_PRESETS: IndianCityPreset[] = [
  {
    id: 'mumbai',
    city: 'Mumbai',
    state: 'Maharashtra',
    defaultLocality: 'Andheri West',
    defaultPincode: '400053',
    pinPrefixes: ['400'],
    tier: 'metro',
    lat: 19.076,
    lng: 72.8777,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'Andheri, Bandra, Powai, Dadar, Borivali',
  },
  {
    id: 'delhi',
    city: 'New Delhi',
    state: 'Delhi',
    defaultLocality: 'Connaught Place',
    defaultPincode: '110001',
    pinPrefixes: ['110'],
    tier: 'metro',
    lat: 28.6139,
    lng: 77.209,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'South Delhi, Dwarka, Rohini, Saket, Lajpat Nagar',
  },
  {
    id: 'bengaluru',
    city: 'Bengaluru',
    state: 'Karnataka',
    defaultLocality: 'Indiranagar',
    defaultPincode: '560038',
    pinPrefixes: ['560'],
    tier: 'metro',
    lat: 12.9716,
    lng: 77.5946,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'Indiranagar, Koramangala, Whitefield, HSR, Jayanagar',
  },
  {
    id: 'hyderabad',
    city: 'Hyderabad',
    state: 'Telangana',
    defaultLocality: 'Banjara Hills',
    defaultPincode: '500034',
    pinPrefixes: ['500'],
    tier: 'metro',
    lat: 17.385,
    lng: 78.4867,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'Gachibowli, Madhapur, Banjara Hills, Kukatpally, Secunderabad',
  },
  {
    id: 'pune',
    city: 'Pune',
    state: 'Maharashtra',
    defaultLocality: 'Kothrud',
    defaultPincode: '411038',
    pinPrefixes: ['411', '412'],
    tier: 'metro',
    lat: 18.5204,
    lng: 73.8567,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'Baner, Kharadi, Wakad, Kothrud, Viman Nagar',
  },
  {
    id: 'chennai',
    city: 'Chennai',
    state: 'Tamil Nadu',
    defaultLocality: 'Adyar',
    defaultPincode: '600020',
    pinPrefixes: ['600'],
    tier: 'metro',
    lat: 13.0827,
    lng: 80.2707,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'Adyar, Anna Nagar, Velachery, T. Nagar, OMR',
  },
  {
    id: 'kolkata',
    city: 'Kolkata',
    state: 'West Bengal',
    defaultLocality: 'Salt Lake',
    defaultPincode: '700091',
    pinPrefixes: ['700'],
    tier: 'metro',
    lat: 22.5726,
    lng: 88.3639,
    serviceablePlatforms: TIER1_7_NO_DMART,
    hubAreas: 'Salt Lake, New Town, Ballygunge, Park Street, Behala',
  },
  {
    id: 'ahmedabad',
    city: 'Ahmedabad',
    state: 'Gujarat',
    defaultLocality: 'Navrangpura',
    defaultPincode: '380009',
    pinPrefixes: ['380', '382'],
    tier: 'metro',
    lat: 23.0225,
    lng: 72.5714,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'SG Highway, Satellite, Navrangpura, Prahlad Nagar, Bopal',
  },
  {
    id: 'nagpur',
    city: 'Nagpur',
    state: 'Maharashtra',
    defaultLocality: 'Dharampeth & Ramdaspeth',
    defaultPincode: '440010',
    pinPrefixes: ['440'],
    tier: 'tier1',
    lat: 21.1458,
    lng: 79.0882,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'Dharampeth, Sitabuldi, Trimurti Nagar, Manish Nagar, Sadar',
  },
  {
    id: 'gurugram',
    city: 'Gurugram',
    state: 'Haryana',
    defaultLocality: 'DLF Phase 4',
    defaultPincode: '122002',
    pinPrefixes: ['122'],
    tier: 'metro',
    lat: 28.4595,
    lng: 77.0266,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'DLF Cyber City, Golf Course Rd, Sohna Rd, Sector 56',
  },
  {
    id: 'noida',
    city: 'Noida',
    state: 'Uttar Pradesh',
    defaultLocality: 'Sector 62',
    defaultPincode: '201301',
    pinPrefixes: ['201'],
    tier: 'metro',
    lat: 28.5355,
    lng: 77.391,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'Sector 18, Sector 62, Sector 76, Greater Noida West',
  },
  {
    id: 'thane',
    city: 'Thane',
    state: 'Maharashtra',
    defaultLocality: 'Ghodbunder Road',
    defaultPincode: '400607',
    pinPrefixes: ['4006', '421'],
    tier: 'metro',
    lat: 19.2183,
    lng: 72.9781,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'Ghodbunder Rd, Hiranandani Estate, Majiwada, Vartak Nagar',
  },
  {
    id: 'navi-mumbai',
    city: 'Navi Mumbai',
    state: 'Maharashtra',
    defaultLocality: 'Vashi',
    defaultPincode: '400703',
    pinPrefixes: ['4007', '4102'],
    tier: 'metro',
    lat: 19.033,
    lng: 73.0297,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'Vashi, Nerul, Kharghar, Seawoods, Airoli',
  },
  {
    id: 'jaipur',
    city: 'Jaipur',
    state: 'Rajasthan',
    defaultLocality: 'Malviya Nagar',
    defaultPincode: '302017',
    pinPrefixes: ['302'],
    tier: 'tier1',
    lat: 26.9124,
    lng: 75.7873,
    serviceablePlatforms: ALL_8_PLATFORMS,
    hubAreas: 'Malviya Nagar, Vaishali Nagar, C-Scheme, Mansarovar',
  },
  {
    id: 'surat',
    city: 'Surat',
    state: 'Gujarat',
    defaultLocality: 'Vesu',
    defaultPincode: '395007',
    pinPrefixes: ['395'],
    tier: 'tier1',
    lat: 21.1702,
    lng: 72.8311,
    serviceablePlatforms: TIER1_7_NO_FM,
    hubAreas: 'Vesu, Adajan, Piplod, City Light, Katargam',
  },
  {
    id: 'lucknow',
    city: 'Lucknow',
    state: 'Uttar Pradesh',
    defaultLocality: 'Gomti Nagar',
    defaultPincode: '226010',
    pinPrefixes: ['226'],
    tier: 'tier1',
    lat: 26.8467,
    lng: 80.9462,
    serviceablePlatforms: TIER1_7_NO_DMART,
    hubAreas: 'Gomti Nagar, Hazratganj, Indira Nagar, Alambagh',
  },
  {
    id: 'indore',
    city: 'Indore',
    state: 'Madhya Pradesh',
    defaultLocality: 'Vijay Nagar',
    defaultPincode: '452010',
    pinPrefixes: ['452'],
    tier: 'tier1',
    lat: 22.7196,
    lng: 75.8577,
    serviceablePlatforms: TIER1_7_NO_FM,
    hubAreas: 'Vijay Nagar, Palasia, Bhawarkua, Rau, AB Road',
  },
  {
    id: 'bhopal',
    city: 'Bhopal',
    state: 'Madhya Pradesh',
    defaultLocality: 'Arera Colony',
    defaultPincode: '462016',
    pinPrefixes: ['462'],
    tier: 'tier1',
    lat: 23.2599,
    lng: 77.4126,
    serviceablePlatforms: TIER2_6_WITH_DMART,
    hubAreas: 'Arera Colony, MP Nagar, Kolar Rd, Bairagarh',
  },
  {
    id: 'chandigarh',
    city: 'Chandigarh',
    state: 'Chandigarh',
    defaultLocality: 'Sector 17',
    defaultPincode: '160017',
    pinPrefixes: ['160', '140'],
    tier: 'tier1',
    lat: 30.7333,
    lng: 76.7794,
    serviceablePlatforms: TIER1_7_NO_DMART,
    hubAreas: 'Sector 17, Sector 35, Mohali, Panchkula, Zirakpur',
  },
  {
    id: 'kochi',
    city: 'Kochi',
    state: 'Kerala',
    defaultLocality: 'Edappally',
    defaultPincode: '682024',
    pinPrefixes: ['682'],
    tier: 'tier1',
    lat: 9.9312,
    lng: 76.2673,
    serviceablePlatforms: TIER2_6_WITH_ZEPTO,
    hubAreas: 'Edappally, Kakkanad, MG Road, Panampilly Nagar, Aluva',
  },
  {
    id: 'coimbatore',
    city: 'Coimbatore',
    state: 'Tamil Nadu',
    defaultLocality: 'RS Puram',
    defaultPincode: '641002',
    pinPrefixes: ['641'],
    tier: 'tier1',
    lat: 11.0168,
    lng: 76.9558,
    serviceablePlatforms: TIER2_6_WITH_ZEPTO,
    hubAreas: 'RS Puram, Peelamedu, Race Course, Saravanampatti',
  },
  {
    id: 'vadodara',
    city: 'Vadodara',
    state: 'Gujarat',
    defaultLocality: 'Alkapuri',
    defaultPincode: '390007',
    pinPrefixes: ['390'],
    tier: 'tier1',
    lat: 22.3072,
    lng: 73.1812,
    serviceablePlatforms: TIER1_7_NO_FM,
    hubAreas: 'Alkapuri, Gotri, Akota, Manjalpur, Waghodia',
  },
  {
    id: 'nashik',
    city: 'Nashik',
    state: 'Maharashtra',
    defaultLocality: 'College Road',
    defaultPincode: '422005',
    pinPrefixes: ['422'],
    tier: 'tier2',
    lat: 19.9975,
    lng: 73.7898,
    serviceablePlatforms: TIER1_7_NO_FM,
    hubAreas: 'College Road, Gangapur Rd, Indira Nagar, Panchavati',
  },
  {
    id: 'visakhapatnam',
    city: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    defaultLocality: 'MVP Colony',
    defaultPincode: '530017',
    pinPrefixes: ['530'],
    tier: 'tier1',
    lat: 17.6868,
    lng: 83.2185,
    serviceablePlatforms: TIER2_6_WITH_DMART,
    hubAreas: 'MVP Colony, Dwaraka Nagar, Madhurawada, Gajuwaka',
  },
  {
    id: 'patna',
    city: 'Patna',
    state: 'Bihar',
    defaultLocality: 'Boring Road',
    defaultPincode: '800001',
    pinPrefixes: ['800'],
    tier: 'tier2',
    lat: 25.5941,
    lng: 85.1376,
    serviceablePlatforms: TIER2_5_QUICK,
    hubAreas: 'Boring Road, Kankarbagh, Fraser Road, Bailey Road',
  },
  {
    id: 'kanpur',
    city: 'Kanpur',
    state: 'Uttar Pradesh',
    defaultLocality: 'Swaroop Nagar',
    defaultPincode: '208002',
    pinPrefixes: ['208'],
    tier: 'tier2',
    lat: 26.4499,
    lng: 80.3319,
    serviceablePlatforms: TIER2_5_QUICK,
    hubAreas: 'Swaroop Nagar, Kakadeo, Civil Lines, Kidwai Nagar',
  },
  {
    id: 'ludhiana',
    city: 'Ludhiana',
    state: 'Punjab',
    defaultLocality: 'Sarabha Nagar',
    defaultPincode: '141001',
    pinPrefixes: ['141'],
    tier: 'tier2',
    lat: 30.901,
    lng: 75.8573,
    serviceablePlatforms: TIER2_6_WITH_ZEPTO,
    hubAreas: 'Sarabha Nagar, Model Town, Civil Lines, Ferozepur Rd',
  },
  {
    id: 'guwahati',
    city: 'Guwahati',
    state: 'Assam',
    defaultLocality: 'GS Road',
    defaultPincode: '781005',
    pinPrefixes: ['781'],
    tier: 'tier2',
    lat: 26.1445,
    lng: 91.7362,
    serviceablePlatforms: TIER2_5_QUICK,
    hubAreas: 'GS Road, Zoo Road, Beltola, Six Mile, Panbazar',
  },
  {
    id: 'bhubaneswar',
    city: 'Bhubaneswar',
    state: 'Odisha',
    defaultLocality: 'Patia',
    defaultPincode: '751024',
    pinPrefixes: ['751'],
    tier: 'tier2',
    lat: 20.2961,
    lng: 85.8245,
    serviceablePlatforms: TIER2_5_QUICK,
    hubAreas: 'Patia, Saheed Nagar, Jaydev Vihar, Khandagiri',
  },
  {
    id: 'thiruvananthapuram',
    city: 'Thiruvananthapuram',
    state: 'Kerala',
    defaultLocality: 'Kowdiar',
    defaultPincode: '695003',
    pinPrefixes: ['695'],
    tier: 'tier2',
    lat: 8.5241,
    lng: 76.9366,
    serviceablePlatforms: TIER2_5_QUICK,
    hubAreas: 'Kowdiar, Technopark, Pattom, Kazhakootam',
  },
  {
    id: 'dehradun',
    city: 'Dehradun',
    state: 'Uttarakhand',
    defaultLocality: 'Rajpur Road',
    defaultPincode: '248001',
    pinPrefixes: ['248'],
    tier: 'tier2',
    lat: 30.3165,
    lng: 78.0322,
    serviceablePlatforms: TIER2_4_CORE,
    hubAreas: 'Rajpur Road, Ballupur, Sahastradhara, GMS Road',
  },
  {
    id: 'raipur',
    city: 'Raipur',
    state: 'Chhattisgarh',
    defaultLocality: 'Shankar Nagar',
    defaultPincode: '492007',
    pinPrefixes: ['492'],
    tier: 'tier2',
    lat: 21.2514,
    lng: 81.6296,
    serviceablePlatforms: TIER2_6_WITH_DMART,
    hubAreas: 'Shankar Nagar, Civil Lines, Telibandha, Pandri',
  },
  {
    id: 'rajkot',
    city: 'Rajkot',
    state: 'Gujarat',
    defaultLocality: 'Kalawad Road',
    defaultPincode: '360005',
    pinPrefixes: ['360'],
    tier: 'tier2',
    lat: 22.3039,
    lng: 70.8022,
    serviceablePlatforms: ['bigbasket', 'blinkit', 'swiggy-instamart', 'jiomart', 'dmart-ready'],
    hubAreas: 'Kalawad Road, 150 Ft Ring Rd, University Rd, Raiya',
  },
  {
    id: 'ranchi',
    city: 'Ranchi',
    state: 'Jharkhand',
    defaultLocality: 'Lalpur',
    defaultPincode: '834001',
    pinPrefixes: ['834'],
    tier: 'tier2',
    lat: 23.3441,
    lng: 85.3096,
    serviceablePlatforms: TIER2_4_CORE,
    hubAreas: 'Lalpur, Hinoo, Morabadi, Kanke Road',
  },
  {
    id: 'varanasi',
    city: 'Varanasi',
    state: 'Uttar Pradesh',
    defaultLocality: 'Sigra',
    defaultPincode: '221010',
    pinPrefixes: ['221'],
    tier: 'tier2',
    lat: 25.3176,
    lng: 82.9739,
    serviceablePlatforms: TIER2_4_CORE,
    hubAreas: 'Sigra, Lanka, Bhelupur, Mahmoorganj',
  },
  {
    id: 'agra',
    city: 'Agra',
    state: 'Uttar Pradesh',
    defaultLocality: 'Sanjay Place',
    defaultPincode: '282002',
    pinPrefixes: ['282'],
    tier: 'tier2',
    lat: 27.1767,
    lng: 78.0081,
    serviceablePlatforms: TIER2_4_CORE,
    hubAreas: 'Sanjay Place, Kamla Nagar, Dayalbagh, Sikandra',
  },
  {
    id: 'amritsar',
    city: 'Amritsar',
    state: 'Punjab',
    defaultLocality: 'Ranjit Avenue',
    defaultPincode: '143001',
    pinPrefixes: ['143'],
    tier: 'tier2',
    lat: 31.634,
    lng: 74.8723,
    serviceablePlatforms: TIER2_4_CORE,
    hubAreas: 'Ranjit Avenue, Lawrence Road, Mall Road, Majitha Rd',
  },
  {
    id: 'jodhpur',
    city: 'Jodhpur',
    state: 'Rajasthan',
    defaultLocality: 'Shastri Nagar',
    defaultPincode: '342003',
    pinPrefixes: ['342'],
    tier: 'tier2',
    lat: 26.2389,
    lng: 73.0243,
    serviceablePlatforms: TIER2_4_CORE,
    hubAreas: 'Shastri Nagar, Sardarpura, Ratanada, Paota',
  },
  {
    id: 'udaipur',
    city: 'Udaipur',
    state: 'Rajasthan',
    defaultLocality: 'Fatehpura',
    defaultPincode: '313001',
    pinPrefixes: ['313'],
    tier: 'tier2',
    lat: 24.5854,
    lng: 73.7125,
    serviceablePlatforms: TIER2_4_CORE,
    hubAreas: 'Fatehpura, Hiran Magri, Sukhadia Circle, Sector 14',
  },
  {
    id: 'mysuru',
    city: 'Mysuru',
    state: 'Karnataka',
    defaultLocality: 'Vijayanagar',
    defaultPincode: '570017',
    pinPrefixes: ['570'],
    tier: 'tier2',
    lat: 12.2958,
    lng: 76.6394,
    serviceablePlatforms: TIER2_5_QUICK,
    hubAreas: 'Vijayanagar, Gokulam, Kuvempunagar, Jayalakshmipuram',
  },
  {
    id: 'vijayawada',
    city: 'Vijayawada',
    state: 'Andhra Pradesh',
    defaultLocality: 'Benz Circle',
    defaultPincode: '520010',
    pinPrefixes: ['520'],
    tier: 'tier2',
    lat: 16.5062,
    lng: 80.648,
    serviceablePlatforms: ['bigbasket', 'blinkit', 'swiggy-instamart', 'jiomart', 'dmart-ready'],
    hubAreas: 'Benz Circle, MG Road, Patamata, Poranki',
  },
  {
    id: 'madurai',
    city: 'Madurai',
    state: 'Tamil Nadu',
    defaultLocality: 'Anna Nagar',
    defaultPincode: '625020',
    pinPrefixes: ['625'],
    tier: 'tier2',
    lat: 9.9252,
    lng: 78.1198,
    serviceablePlatforms: TIER2_4_CORE,
    hubAreas: 'Anna Nagar, KK Nagar, Bypass Road, Tallakulam',
  },
  {
    id: 'goa',
    city: 'Panaji',
    state: 'Goa',
    defaultLocality: 'Miramar & Panaji',
    defaultPincode: '403001',
    pinPrefixes: ['403'],
    tier: 'tier2',
    lat: 15.4909,
    lng: 73.8278,
    serviceablePlatforms: TIER2_4_CORE,
    hubAreas: 'Panaji, Porvorim, Mapusa, Margao, Vasco',
  },
  {
    id: 'mangaluru',
    city: 'Mangaluru',
    state: 'Karnataka',
    defaultLocality: 'Kadri',
    defaultPincode: '575002',
    pinPrefixes: ['575'],
    tier: 'tier2',
    lat: 12.9141,
    lng: 74.856,
    serviceablePlatforms: TIER2_4_CORE,
    hubAreas: 'Kadri, Bejai, Kankanady, Surathkal',
  },
  {
    id: 'chhatrapati-sambhajinagar',
    city: 'Chhatrapati Sambhajinagar',
    state: 'Maharashtra',
    defaultLocality: 'CIDCO',
    defaultPincode: '431003',
    pinPrefixes: ['431'],
    tier: 'tier2',
    lat: 19.8762,
    lng: 75.3433,
    serviceablePlatforms: ['bigbasket', 'blinkit', 'jiomart', 'dmart-ready'],
    hubAreas: 'CIDCO, Garkheda, Jalna Road, Osmanpura',
  },
  {
    id: 'amravati',
    city: 'Amravati',
    state: 'Maharashtra',
    defaultLocality: 'Camp Area',
    defaultPincode: '444602',
    pinPrefixes: ['444'],
    tier: 'tier3',
    lat: 20.9374,
    lng: 77.7796,
    serviceablePlatforms: ['jiomart', 'amazon-fresh', 'dmart-ready'],
    hubAreas: 'Camp, Rajapeth, Badnera Road, Rukhmini Nagar',
  },
  {
    id: 'kolhapur',
    city: 'Kolhapur',
    state: 'Maharashtra',
    defaultLocality: 'Rajarampuri',
    defaultPincode: '416008',
    pinPrefixes: ['416'],
    tier: 'tier3',
    lat: 16.705,
    lng: 74.2433,
    serviceablePlatforms: ['bigbasket', 'jiomart', 'dmart-ready'],
    hubAreas: 'Rajarampuri, Tarabai Park, Shahupuri, Nagala Park',
  },
];

// 2-digit India Post PIN prefix -> State & region fallback so EVERY valid 6-digit Indian PIN resolves cleanly
const PIN_TWO_DIGIT_STATE: Record<string, { state: string; fallbackCity: string; lat: number; lng: number }> = {
  '11': { state: 'Delhi', fallbackCity: 'New Delhi', lat: 28.6139, lng: 77.209 },
  '12': { state: 'Haryana', fallbackCity: 'Gurugram Region', lat: 28.4595, lng: 77.0266 },
  '13': { state: 'Haryana', fallbackCity: 'Karnal / Ambala', lat: 29.6857, lng: 76.9905 },
  '14': { state: 'Punjab', fallbackCity: 'Ludhiana / Jalandhar', lat: 30.901, lng: 75.8573 },
  '15': { state: 'Punjab', fallbackCity: 'Bathinda Region', lat: 30.211, lng: 74.9455 },
  '16': { state: 'Chandigarh', fallbackCity: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  '17': { state: 'Himachal Pradesh', fallbackCity: 'Shimla Region', lat: 31.1048, lng: 77.1734 },
  '18': { state: 'Jammu & Kashmir', fallbackCity: 'Jammu', lat: 32.7266, lng: 74.857 },
  '19': { state: 'Jammu & Kashmir', fallbackCity: 'Srinagar', lat: 34.0837, lng: 74.7973 },
  '20': { state: 'Uttar Pradesh', fallbackCity: 'Noida / Meerut Region', lat: 28.5355, lng: 77.391 },
  '21': { state: 'Uttar Pradesh', fallbackCity: 'Prayagraj Region', lat: 25.4358, lng: 81.8463 },
  '22': { state: 'Uttar Pradesh', fallbackCity: 'Lucknow Region', lat: 26.8467, lng: 80.9462 },
  '23': { state: 'Uttar Pradesh', fallbackCity: 'Varanasi Region', lat: 25.3176, lng: 82.9739 },
  '24': { state: 'Uttarakhand / West UP', fallbackCity: 'Dehradun / Bareilly', lat: 30.3165, lng: 78.0322 },
  '25': { state: 'Uttar Pradesh', fallbackCity: 'Meerut Region', lat: 28.9845, lng: 77.7064 },
  '26': { state: 'Uttarakhand', fallbackCity: 'Haldwani / Nainital', lat: 29.2183, lng: 79.513 },
  '27': { state: 'Uttar Pradesh', fallbackCity: 'Gorakhpur Region', lat: 26.7606, lng: 83.3732 },
  '28': { state: 'Uttar Pradesh', fallbackCity: 'Agra / Jhansi Region', lat: 27.1767, lng: 78.0081 },
  '30': { state: 'Rajasthan', fallbackCity: 'Jaipur Region', lat: 26.9124, lng: 75.7873 },
  '31': { state: 'Rajasthan', fallbackCity: 'Udaipur Region', lat: 24.5854, lng: 73.7125 },
  '32': { state: 'Rajasthan', fallbackCity: 'Kota Region', lat: 25.2138, lng: 75.8648 },
  '33': { state: 'Rajasthan', fallbackCity: 'Bikaner / Sikar', lat: 28.0229, lng: 73.3119 },
  '34': { state: 'Rajasthan', fallbackCity: 'Jodhpur Region', lat: 26.2389, lng: 73.0243 },
  '36': { state: 'Gujarat', fallbackCity: 'Rajkot / Saurashtra', lat: 22.3039, lng: 70.8022 },
  '37': { state: 'Gujarat', fallbackCity: 'Bhuj / Kutch', lat: 23.242, lng: 69.6669 },
  '38': { state: 'Gujarat', fallbackCity: 'Ahmedabad / Gandhinagar', lat: 23.0225, lng: 72.5714 },
  '39': { state: 'Gujarat', fallbackCity: 'Surat / Vadodara Region', lat: 21.1702, lng: 72.8311 },
  '40': { state: 'Maharashtra / Goa', fallbackCity: 'Mumbai Metropolitan', lat: 19.076, lng: 72.8777 },
  '41': { state: 'Maharashtra', fallbackCity: 'Pune / Western Maharashtra', lat: 18.5204, lng: 73.8567 },
  '42': { state: 'Maharashtra', fallbackCity: 'Nashik / North Maharashtra', lat: 19.9975, lng: 73.7898 },
  '43': { state: 'Maharashtra', fallbackCity: 'Marathwada Region', lat: 19.8762, lng: 75.3433 },
  '44': { state: 'Maharashtra', fallbackCity: 'Vidarbha / Nagpur Region', lat: 21.1458, lng: 79.0882 },
  '45': { state: 'Madhya Pradesh', fallbackCity: 'Indore / Malwa Region', lat: 22.7196, lng: 75.8577 },
  '46': { state: 'Madhya Pradesh', fallbackCity: 'Bhopal Region', lat: 23.2599, lng: 77.4126 },
  '47': { state: 'Madhya Pradesh', fallbackCity: 'Gwalior Region', lat: 26.2183, lng: 78.1828 },
  '48': { state: 'Madhya Pradesh', fallbackCity: 'Jabalpur Region', lat: 23.1815, lng: 79.9864 },
  '49': { state: 'Chhattisgarh', fallbackCity: 'Raipur / Bilaspur Region', lat: 21.2514, lng: 81.6296 },
  '50': { state: 'Telangana', fallbackCity: 'Hyderabad Region', lat: 17.385, lng: 78.4867 },
  '51': { state: 'Andhra Pradesh', fallbackCity: 'Tirupati / Rayalaseema', lat: 13.6288, lng: 79.4192 },
  '52': { state: 'Andhra Pradesh', fallbackCity: 'Vijayawada / Guntur', lat: 16.5062, lng: 80.648 },
  '53': { state: 'Andhra Pradesh', fallbackCity: 'Visakhapatnam Region', lat: 17.6868, lng: 83.2185 },
  '56': { state: 'Karnataka', fallbackCity: 'Bengaluru Region', lat: 12.9716, lng: 77.5946 },
  '57': { state: 'Karnataka', fallbackCity: 'Mysuru / Mangaluru', lat: 12.2958, lng: 76.6394 },
  '58': { state: 'Karnataka', fallbackCity: 'Hubballi-Dharwad', lat: 15.3647, lng: 75.124 },
  '59': { state: 'Karnataka', fallbackCity: 'Belagavi Region', lat: 15.8497, lng: 74.4977 },
  '60': { state: 'Tamil Nadu', fallbackCity: 'Chennai Region', lat: 13.0827, lng: 80.2707 },
  '61': { state: 'Tamil Nadu', fallbackCity: 'Thanjavur Region', lat: 10.787, lng: 79.1378 },
  '62': { state: 'Tamil Nadu', fallbackCity: 'Madurai / Trichy', lat: 9.9252, lng: 78.1198 },
  '63': { state: 'Tamil Nadu', fallbackCity: 'Salem / Erode', lat: 11.6643, lng: 78.146 },
  '64': { state: 'Tamil Nadu', fallbackCity: 'Coimbatore Region', lat: 11.0168, lng: 76.9558 },
  '67': { state: 'Kerala', fallbackCity: 'Kozhikode Region', lat: 11.2588, lng: 75.7804 },
  '68': { state: 'Kerala', fallbackCity: 'Kochi / Thrissur', lat: 9.9312, lng: 76.2673 },
  '69': { state: 'Kerala', fallbackCity: 'Thiruvananthapuram', lat: 8.5241, lng: 76.9366 },
  '70': { state: 'West Bengal', fallbackCity: 'Kolkata Region', lat: 22.5726, lng: 88.3639 },
  '71': { state: 'West Bengal', fallbackCity: 'Howrah / Hooghly', lat: 22.5958, lng: 88.2636 },
  '72': { state: 'West Bengal', fallbackCity: 'Kharagpur / Midnapore', lat: 22.346, lng: 87.232 },
  '73': { state: 'West Bengal', fallbackCity: 'Siliguri / North Bengal', lat: 26.7271, lng: 88.3953 },
  '74': { state: 'West Bengal', fallbackCity: 'North 24 Parganas', lat: 22.6168, lng: 88.4029 },
  '75': { state: 'Odisha', fallbackCity: 'Bhubaneswar / Cuttack', lat: 20.2961, lng: 85.8245 },
  '76': { state: 'Odisha', fallbackCity: 'Rourkela / Sambalpur', lat: 22.2604, lng: 84.8536 },
  '77': { state: 'Odisha', fallbackCity: 'Sundargarh Region', lat: 22.1167, lng: 84.0333 },
  '78': { state: 'Assam', fallbackCity: 'Guwahati Region', lat: 26.1445, lng: 91.7362 },
  '79': { state: 'North East India', fallbackCity: 'Shillong / Imphal / Agartala', lat: 25.5788, lng: 91.8933 },
  '80': { state: 'Bihar', fallbackCity: 'Patna Region', lat: 25.5941, lng: 85.1376 },
  '81': { state: 'Bihar / Jharkhand', fallbackCity: 'Bhagalpur / Deoghar', lat: 25.2425, lng: 86.9842 },
  '82': { state: 'Bihar / Jharkhand', fallbackCity: 'Gaya / Dhanbad', lat: 23.7957, lng: 86.4304 },
  '83': { state: 'Jharkhand', fallbackCity: 'Ranchi / Jamshedpur', lat: 23.3441, lng: 85.3096 },
  '84': { state: 'Bihar', fallbackCity: 'Muzaffarpur Region', lat: 26.1197, lng: 85.391 },
  '85': { state: 'Bihar', fallbackCity: 'Purnia Region', lat: 25.7771, lng: 87.4753 },
};

const BASE_ETA_BY_TIER: Record<CityTier, Record<PlatformId, string>> = {
  metro: {
    'flipkart-minutes': '9 mins',
    blinkit: '10 mins',
    zepto: '10 mins',
    'swiggy-instamart': '12 mins',
    bigbasket: '15 mins',
    jiomart: '25 mins',
    'amazon-fresh': '2 hrs',
    'dmart-ready': 'Same day',
  },
  tier1: {
    'flipkart-minutes': '12 mins',
    blinkit: '12 mins',
    zepto: '14 mins',
    'swiggy-instamart': '15 mins',
    bigbasket: '18 mins',
    jiomart: '30 mins',
    'amazon-fresh': '2 hrs',
    'dmart-ready': 'Same day',
  },
  tier2: {
    'flipkart-minutes': '18 mins',
    blinkit: '15 mins',
    zepto: '18 mins',
    'swiggy-instamart': '18 mins',
    bigbasket: '25 mins',
    jiomart: '35 mins',
    'amazon-fresh': '3 hrs',
    'dmart-ready': 'Same day',
  },
  tier3: {
    'flipkart-minutes': '30 mins',
    blinkit: '25 mins',
    zepto: '25 mins',
    'swiggy-instamart': '30 mins',
    bigbasket: 'Same day',
    jiomart: 'Same day',
    'amazon-fresh': 'Next day',
    'dmart-ready': 'Next day',
  },
};

export function buildHubMap(
  serviceablePlatforms: PlatformId[],
  hubAreas: string
): Partial<Record<PlatformId, string>> {
  const map: Partial<Record<PlatformId, string>> = {};
  for (const id of serviceablePlatforms) {
    map[id] = hubAreas;
  }
  return map;
}

export function buildEtaMap(
  serviceablePlatforms: PlatformId[],
  tier: CityTier
): Partial<Record<PlatformId, string>> {
  const map: Partial<Record<PlatformId, string>> = {};
  for (const id of serviceablePlatforms) {
    map[id] = BASE_ETA_BY_TIER[tier][id];
  }
  return map;
}

export function presetToLocation(
  preset: IndianCityPreset,
  overrides?: Partial<IndianLocation>
): IndianLocation {
  const platforms = overrides?.serviceablePlatforms ?? preset.serviceablePlatforms;
  const tier = overrides?.tier ?? preset.tier;
  const hubText = overrides?.locality
    ? `${overrides.locality}, ${overrides.city ?? preset.city}`
    : preset.hubAreas;
  return {
    pincode: overrides?.pincode ?? preset.defaultPincode,
    city: overrides?.city ?? preset.city,
    locality: overrides?.locality ?? preset.defaultLocality,
    state: overrides?.state ?? preset.state,
    tier,
    lat: overrides?.lat ?? preset.lat,
    lng: overrides?.lng ?? preset.lng,
    serviceablePlatforms: platforms,
    hubSummaryByPlatform:
      overrides?.hubSummaryByPlatform ?? buildHubMap(platforms, preset.hubAreas || hubText),
    etaByPlatform: overrides?.etaByPlatform ?? buildEtaMap(platforms, tier),
    detectionSource: overrides?.detectionSource ?? 'city',
  };
}

export const DEFAULT_INDIAN_LOCATION: IndianLocation = presetToLocation(
  INDIAN_CITY_PRESETS.find((c) => c.id === 'nagpur') ?? INDIAN_CITY_PRESETS[0],
  { detectionSource: 'default' }
);

export function isValidIndianPincode(pincode: string): boolean {
  return /^[1-9]\d{5}$/.test(pincode.trim());
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

function findPresetByCityName(cityName?: string): IndianCityPreset | undefined {
  if (!cityName) return undefined;
  const normalized = cityName.trim().toLowerCase();
  if (!normalized) return undefined;

  const aliases: Record<string, string> = {
    bangalore: 'bengaluru',
    bombay: 'mumbai',
    calcutta: 'kolkata',
    madras: 'chennai',
    gurgaon: 'gurugram',
    delhi: 'new delhi',
    cochin: 'kochi',
    trivandrum: 'thiruvananthapuram',
    mysore: 'mysuru',
    mangalore: 'mangaluru',
    aurangabad: 'chhatrapati sambhajinagar',
    vizag: 'visakhapatnam',
    baroda: 'vadodara',
    poona: 'pune',
    panjim: 'panaji',
  };
  const canonical = aliases[normalized] ?? normalized;

  return INDIAN_CITY_PRESETS.find(
    (p) =>
      p.city.toLowerCase() === canonical ||
      canonical.includes(p.city.toLowerCase()) ||
      p.city.toLowerCase().includes(canonical)
  );
}

function findPresetByPincode(pincode: string): IndianCityPreset | undefined {
  const clean = pincode.trim();
  // Prefer longest prefix match (4-digit before 3-digit)
  let bestMatch: IndianCityPreset | undefined;
  let bestLen = 0;
  for (const preset of INDIAN_CITY_PRESETS) {
    for (const prefix of preset.pinPrefixes) {
      if (clean.startsWith(prefix) && prefix.length > bestLen) {
        bestMatch = preset;
        bestLen = prefix.length;
      }
    }
  }
  return bestMatch;
}

export interface ExternalGeoHint {
  city?: string;
  locality?: string;
  state?: string;
  pincode?: string;
}

export function resolveLocationFromCoords(
  lat: number,
  lng: number,
  externalReverse?: ExternalGeoHint
): IndianLocation {
  // 1. Check if reverse geocoded pincode or city name directly matches a known Indian quick-commerce city
  const byPin =
    externalReverse?.pincode && isValidIndianPincode(externalReverse.pincode)
      ? findPresetByPincode(externalReverse.pincode)
      : undefined;
  const byCity = findPresetByCityName(externalReverse?.city);
  const directMatch = byPin ?? byCity;

  if (directMatch) {
    return presetToLocation(directMatch, {
      pincode:
        externalReverse?.pincode && isValidIndianPincode(externalReverse.pincode)
          ? externalReverse.pincode
          : directMatch.defaultPincode,
      locality: externalReverse?.locality?.trim() || directMatch.defaultLocality,
      city: externalReverse?.city?.trim() || directMatch.city,
      state: externalReverse?.state?.trim() || directMatch.state,
      lat,
      lng,
      detectionSource: 'gps',
    });
  }

  // 2. Find nearest Indian city by Haversine distance
  let nearest = INDIAN_CITY_PRESETS[0];
  let minKm = Infinity;
  for (const preset of INDIAN_CITY_PRESETS) {
    const d = haversineDistanceKm(lat, lng, preset.lat, preset.lng);
    if (d < minKm) {
      minKm = d;
      nearest = preset;
    }
  }

  // Within 45 km of a tracked quick-commerce city -> inherit its nearby dark-store network
  if (minKm <= 45) {
    return presetToLocation(nearest, {
      pincode:
        externalReverse?.pincode && isValidIndianPincode(externalReverse.pincode)
          ? externalReverse.pincode
          : nearest.defaultPincode,
      locality: externalReverse?.locality?.trim() || nearest.defaultLocality,
      city: externalReverse?.city?.trim() || nearest.city,
      state: externalReverse?.state?.trim() || nearest.state,
      lat,
      lng,
      detectionSource: 'gps',
    });
  }

  // Regional town (45 - 120 km) -> regional grocery & quick-commerce availability
  const resolvedCity = externalReverse?.city?.trim() || `Near ${nearest.city}`;
  const resolvedState = externalReverse?.state?.trim() || nearest.state;
  const resolvedLocality = externalReverse?.locality?.trim() || resolvedCity;
  const resolvedPin =
    externalReverse?.pincode && isValidIndianPincode(externalReverse.pincode)
      ? externalReverse.pincode
      : nearest.defaultPincode;

  const platforms = minKm <= 120 ? TIER3_REGIONAL : PAN_INDIA_ONLINE;
  const hubText = `${resolvedLocality}, ${resolvedCity} (${resolvedState})`;

  return {
    pincode: resolvedPin,
    city: resolvedCity,
    locality: resolvedLocality,
    state: resolvedState,
    tier: 'tier3',
    lat,
    lng,
    serviceablePlatforms: platforms,
    hubSummaryByPlatform: buildHubMap(platforms, hubText),
    etaByPlatform: buildEtaMap(platforms, 'tier3'),
    detectionSource: 'gps',
  };
}

export function resolveLocationFromPincode(
  pincode: string,
  externalPostal?: ExternalGeoHint
): IndianLocation | null {
  const clean = pincode.trim();
  if (!isValidIndianPincode(clean)) {
    return null;
  }

  const byPrefix = findPresetByPincode(clean);
  const byCity = findPresetByCityName(externalPostal?.city);
  const match = byPrefix ?? byCity;

  if (match) {
    return presetToLocation(match, {
      pincode: clean,
      locality: externalPostal?.locality?.trim() || match.defaultLocality,
      city: externalPostal?.city?.trim() || match.city,
      state: externalPostal?.state?.trim() || match.state,
      detectionSource: 'pincode',
    });
  }

  // Fallback to 2-digit Indian Postal Circle
  const circle = PIN_TWO_DIGIT_STATE[clean.slice(0, 2)];
  const city = externalPostal?.city?.trim() || circle?.fallbackCity || `PIN ${clean}`;
  const state = externalPostal?.state?.trim() || circle?.state || 'India';
  const locality = externalPostal?.locality?.trim() || `Area ${clean}`;
  const lat = circle?.lat ?? 21.1458;
  const lng = circle?.lng ?? 79.0882;
  const hubText = `${locality}, ${city}`;

  return {
    pincode: clean,
    city,
    locality,
    state,
    tier: 'tier3',
    lat,
    lng,
    serviceablePlatforms: TIER3_REGIONAL,
    hubSummaryByPlatform: buildHubMap(TIER3_REGIONAL, hubText),
    etaByPlatform: buildEtaMap(TIER3_REGIONAL, 'tier3'),
    detectionSource: 'pincode',
  };
}

export function searchIndianLocations(query: string): IndianCityPreset[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return INDIAN_CITY_PRESETS;
  }
  return INDIAN_CITY_PRESETS.filter(
    (preset) =>
      preset.city.toLowerCase().includes(q) ||
      preset.state.toLowerCase().includes(q) ||
      preset.defaultLocality.toLowerCase().includes(q) ||
      preset.defaultPincode.startsWith(q) ||
      preset.pinPrefixes.some((p) => q.startsWith(p) || p.startsWith(q)) ||
      preset.hubAreas.toLowerCase().includes(q)
  );
}

export function isPlatformServiceableInLocation(
  platformId: PlatformId,
  location: IndianLocation
): boolean {
  return location.serviceablePlatforms.includes(platformId);
}

export function getPlatformHubLabel(
  platformId: PlatformId,
  location: IndianLocation
): string {
  return (
    location.hubSummaryByPlatform[platformId] ??
    `${location.locality}, ${location.city}`
  );
}

export function getPlatformEta(
  platformId: PlatformId,
  location: IndianLocation,
  fallbackEta: string
): string {
  return location.etaByPlatform[platformId] ?? fallbackEta;
}
