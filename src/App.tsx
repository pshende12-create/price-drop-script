import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { AdminView } from './components/AdminView';
import { AdUnit, ensureAdSenseScriptLoaded } from './components/AdUnit';
import { AlertsView } from './components/AlertsView';
import { AutoBlogView } from './components/AutoBlogView';
import { CompareEngineView } from './components/CompareEngineView';
import {
  DealsCouponsView,
  type NewCouponPayload,
} from './components/DealsCouponsView';
import { HomeDealsView } from './components/HomeDealsView';
import { LocationModal } from './components/LocationModal';
import { MarketView } from './components/MarketView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PlatformCompareView } from './components/PlatformCompareView';
import { ProductDrawer } from './components/ProductDrawer';
import { Sidebar } from './components/Sidebar';
import { SummaryStrip } from './components/SummaryStrip';
import { TopBar } from './components/TopBar';
import { WatchlistView, type CustomProductPayload } from './components/WatchlistView';
import {
  DEFAULT_INDIAN_LOCATION,
  resolveLocationFromCoords,
} from './data/indiaLocations';
import { ALL_PLATFORM_IDS } from './data/nagpurCatalog';
import type {
  AutoBlogState,
  FilterState,
  IndianLocation,
  MarketSettings,
  MarketSnapshot,
  NavSection,
  PlatformId,
  Product,
  SortOption,
} from './types/market';
import { rankHeavyDiscountDeals } from './utils/dealsEngine';
import { buildDefaultMonetizationConfig } from './utils/monetization';
import {
  DEFAULT_ALERT_THRESHOLD,
  filterProducts,
  SCAN_INTERVAL_MS,
  sortProducts,
} from './utils/pricing';
import { isProductVisibleInMarket } from './utils/priceVerification';
import type {
  SmartAlertDispatchMatch,
  SmartAlertInput,
} from './utils/smartAlerts';

interface ScanResponse extends MarketSnapshot {
  newAlertsCount?: number;
  verifiedCount?: number;
  hiddenCount?: number;
  dispatchedSmartAlerts?: SmartAlertDispatchMatch[];
}

const INITIAL_FILTERS: FilterState = {
  search: '',
  platformId: 'all',
  category: 'all',
  onlyDropsAboveThreshold: false,
  onlyInStock: false,
};

const FALLBACK_MONETIZATION = buildDefaultMonetizationConfig(ALL_PLATFORM_IDS);

export default function App() {
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [autoBlogState, setAutoBlogState] = useState<AutoBlogState | null>(null);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [sortBy, setSortBy] = useState<SortOption>('discount_desc');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [compareQuery, setCompareQuery] = useState('boAt Airdopes 141');

  // All-India Location Picker & polite startup prompt state
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [isWelcomeLocationPrompt, setIsWelcomeLocationPrompt] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Admin session Bearer token strictly in React memory (never localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [browserNotifState, setBrowserNotifState] = useState<
    'default' | 'granted' | 'denied' | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  });

  const autoScanTriggeredRef = useRef(false);
  const autoGpsCheckedRef = useRef(false);
  const welcomePromptCheckedRef = useRef(false);

  const fetchMarket = useCallback(async () => {
    try {
      const res = await fetch('/api/market');
      if (!res.ok) {
        throw new Error(`Unable to load India market feed (${res.status})`);
      }
      const data = (await res.json()) as MarketSnapshot;
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load market data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMarket();
    fetch('/api/autoblog')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.posts)) {
          setAutoBlogState(data as AutoBlogState);
        }
      })
      .catch(() => {});
  }, [fetchMarket]);

  const activeLocation: IndianLocation =
    snapshot?.settings.location ?? DEFAULT_INDIAN_LOCATION;
  const monetization = snapshot?.monetization ?? FALLBACK_MONETIZATION;

  // Load Google AdSense script automatically when a valid Publisher ID is configured
  useEffect(() => {
    if (monetization.adsense.adsEnabled && monetization.adsense.publisherId) {
      ensureAdSenseScriptLoaded(monetization.adsense.publisherId);
    }
  }, [monetization.adsense.adsEnabled, monetization.adsense.publisherId]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0 });
    }
  }, [activeSection]);

  const handleUpdateSettings = useCallback(
    async (patch: Partial<MarketSettings>) => {
      try {
        const res = await fetch('/api/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Failed to update settings.');
        }
        const data = (await res.json()) as MarketSnapshot;
        setSnapshot(data);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update settings.');
      }
    },
    [showToast]
  );

  const handleSelectLocation = useCallback(
    async (nextLoc: IndianLocation) => {
      await handleUpdateSettings({
        location: nextLoc,
        localityPincode: nextLoc.pincode,
      });
      setFilters((prev) => {
        if (
          prev.platformId !== 'all' &&
          !nextLoc.serviceablePlatforms.includes(prev.platformId)
        ) {
          return { ...prev, platformId: 'all' };
        }
        return prev;
      });
      showToast(
        `Location set to ${nextLoc.locality}, ${nextLoc.city} (${nextLoc.pincode}) — ${nextLoc.serviceablePlatforms.length} nearby apps detected.`
      );
      try {
        window.localStorage.setItem('secretdeals_location_prompted_v1', '1');
      } catch {
        // Ignore storage errors
      }
      setIsWelcomeLocationPrompt(false);
    },
    [handleUpdateSettings, showToast]
  );

  const handleDetectGps = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg =
        'Browser GPS is unavailable on this device. Enter your 6-digit Indian PIN code or pick your city.';
      setGpsError(msg);
      showToast(msg);
      setLocationModalOpen(true);
      return;
    }

    setIsDetectingGps(true);
    setGpsError(null);

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 5 * 60 * 1000,
        });
      });

      const { latitude, longitude } = position.coords;
      let resolved: IndianLocation;
      try {
        const res = await fetch(
          `/api/location/reverse?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}`
        );
        if (res.ok) {
          resolved = (await res.json()) as IndianLocation;
        } else {
          resolved = resolveLocationFromCoords(latitude, longitude);
        }
      } catch {
        resolved = resolveLocationFromCoords(latitude, longitude);
      }

      await handleSelectLocation(resolved);
      setLocationModalOpen(false);
    } catch (err) {
      const geoErr = err as GeolocationPositionError | undefined;
      const msg =
        geoErr?.code === 1
          ? 'Location permission denied. Allow GPS access or enter your 6-digit Indian PIN code.'
          : 'Could not lock GPS location right now. Enter your 6-digit Indian PIN code or select your city.';
      setGpsError(msg);
      showToast(msg);
      setLocationModalOpen(true);
    } finally {
      setIsDetectingGps(false);
    }
  }, [handleSelectLocation, showToast]);

  // Politely ask the user for their city/location on first visit so deals & ETAs match their city
  useEffect(() => {
    if (loading || welcomePromptCheckedRef.current) return;
    welcomePromptCheckedRef.current = true;
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('skipLocation') === '1' || params.get('autostart') === '1') {
      return;
    }
    try {
      const alreadyPrompted = window.localStorage.getItem('secretdeals_location_prompted_v1');
      if (!alreadyPrompted) {
        setIsWelcomeLocationPrompt(true);
        setLocationModalOpen(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [loading]);

  // Silently detect GPS on boot ONLY if the user has already granted browser geolocation permission
  useEffect(() => {
    if (loading || autoGpsCheckedRef.current) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.geolocation ||
      !navigator.permissions?.query
    ) {
      return;
    }
    autoGpsCheckedRef.current = true;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (
          status.state === 'granted' &&
          snapshot?.settings.location?.detectionSource === 'default'
        ) {
          handleDetectGps();
        }
      })
      .catch(() => {
        // Ignore browsers without permissions API for geolocation
      });
  }, [loading, snapshot?.settings.location?.detectionSource, handleDetectGps]);

  const triggerMarketScan = useCallback(
    async (source: 'manual' | 'scheduled' = 'manual') => {
      if (isScanning) return;
      setIsScanning(true);
      try {
        const res = await fetch('/api/scan', { method: 'POST' });
        if (!res.ok) {
          throw new Error('Market scan request failed.');
        }
        const data = (await res.json()) as ScanResponse;
        setSnapshot(data);
        setError(null);
        autoScanTriggeredRef.current = false;

        const city = data.settings.location?.city ?? activeLocation.city;
        const serviceableSet = new Set(
          data.settings.location?.serviceablePlatforms ??
            activeLocation.serviceablePlatforms
        );
        const newCount = data.newAlertsCount ?? 0;
        const threshold = data.settings.alertThresholdPercent;
        const topAlert =
          data.alerts.find((a) => serviceableSet.has(a.platformId)) ?? data.alerts[0];
        const smartMatches = data.dispatchedSmartAlerts ?? [];

        if (smartMatches.length > 0) {
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            smartMatches
              .filter((m) => m.channels.includes('push'))
              .slice(0, 3)
              .forEach((match) => {
                new Notification(
                  `Smart Alert: ${match.productName} (-${match.discountPercent}%)`,
                  {
                    body: `Dropped to ₹${match.newPrice} in ${city} (${match.reason})`,
                  }
                );
              });
          }
        }

        if (newCount > 0) {
          const smartSuffix =
            smartMatches.length > 0
              ? ` · ${smartMatches.length} Smart Alert${smartMatches.length > 1 ? 's' : ''} dispatched`
              : '';
          const msg =
            source === 'scheduled'
              ? `15-min ${city} scan refreshed: ${newCount} new ${threshold}%+ price drop alert${newCount > 1 ? 's' : ''}${smartSuffix}.`
              : `${city} scan complete: ${newCount} new ${threshold}%+ drop${newCount > 1 ? 's' : ''} detected (${topAlert?.productName ?? ''})${smartSuffix}.`;
          showToast(msg);

          if (
            smartMatches.length === 0 &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted' &&
            topAlert
          ) {
            new Notification(`Secret Deals ${city}: -${topAlert.discountPercent}% Drop`, {
              body: `${topAlert.productName} dropped to ₹${topAlert.newPrice} (${topAlert.reason})`,
            });
          }
        } else {
          const verifiedNum = data.verifiedCount ?? 0;
          const liveAddedNum = (data as { liveAddedCount?: number }).liveAddedCount ?? 0;
          showToast(
            liveAddedNum > 0
              ? `${city} live sync complete: ${liveAddedNum} fresh discounted deal${liveAddedNum === 1 ? '' : 's'} discovered (${verifiedNum} verified exact-price items).`
              : `${city} live price cross-check complete: ${verifiedNum} verified exact-price deal${verifiedNum === 1 ? '' : 's'} synced.`
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to complete market scan.');
      } finally {
        setIsScanning(false);
      }
    },
    [isScanning, showToast, activeLocation]
  );

  const [isRefreshingLiveDeals, setIsRefreshingLiveDeals] = useState(false);

  const handleDiscoverLiveDeals = useCallback(async () => {
    if (isRefreshingLiveDeals) return;
    setIsRefreshingLiveDeals(true);
    try {
      const res = await fetch('/api/deals/discover-live', { method: 'POST' });
      if (!res.ok) throw new Error('Unable to fetch fresh live deals right now.');
      const data = (await res.json()) as MarketSnapshot & {
        liveDiscovery?: {
          addedCount: number;
          updatedPriceCount: number;
          fetchedCount: number;
          buckets: string[];
        };
      };
      setSnapshot(data);
      const disc = data.liveDiscovery;
      if (disc && disc.fetchedCount > 0) {
        showToast(
          `Loaded ${disc.fetchedCount} live exact-price deals (${disc.addedCount} new) from ${disc.buckets.join(' & ')}.`
        );
      } else {
        showToast('Live deals are already up to date (polite anti-block cooldown respected).');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not refresh live deals.');
    } finally {
      setIsRefreshingLiveDeals(false);
    }
  }, [isRefreshingLiveDeals, showToast]);

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const msUntilNextScan = useMemo(() => {
    if (!snapshot) return SCAN_INTERVAL_MS;
    const target = Date.parse(snapshot.nextScanAt);
    if (Number.isNaN(target)) return SCAN_INTERVAL_MS;
    return Math.max(0, target - nowMs);
  }, [snapshot, nowMs]);

  useEffect(() => {
    if (!snapshot || !snapshot.settings.autoScanEnabled) return;
    if (msUntilNextScan === 0 && !isScanning && !autoScanTriggeredRef.current) {
      autoScanTriggeredRef.current = true;
      triggerMarketScan('scheduled');
    }
  }, [msUntilNextScan, snapshot, isScanning, triggerMarketScan]);

  const handleMarkAlertRead = useCallback(async (alertId: string) => {
    const res = await fetch(`/api/alerts/${encodeURIComponent(alertId)}/read`, {
      method: 'POST',
    });
    if (res.ok) {
      const data = (await res.json()) as MarketSnapshot;
      setSnapshot(data);
    }
  }, []);

  const handleMarkAllRead = useCallback(async () => {
    const res = await fetch('/api/alerts/read-all', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as MarketSnapshot;
      setSnapshot(data);
      showToast('All price drop alerts marked as read.');
    }
  }, [showToast]);

  const handleSaveWatchRule = useCallback(
    async (productId: string, targetDropPercent: number, targetPrice: number | null) => {
      const res = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, targetDropPercent, targetPrice }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to save watch rule.');
      }
      const data = (await res.json()) as MarketSnapshot;
      setSnapshot(data);
    },
    []
  );

  const handleRemoveWatchRule = useCallback(
    async (productId: string) => {
      const res = await fetch(`/api/watchlist/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        const data = (await res.json()) as MarketSnapshot;
        setSnapshot(data);
        showToast('Removed product from watchlist.');
      }
    },
    [showToast]
  );

  const handleAddCustomProduct = useCallback(
    async (payload: CustomProductPayload) => {
      const res = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to add product.');
      }
      const data = (await res.json()) as MarketSnapshot;
      setSnapshot(data);
      showToast(`Now tracking "${payload.name}" in ${activeLocation.city} 15-min scans.`);
    },
    [showToast, activeLocation.city]
  );

  const handleToggleWatch = useCallback(
    async (product: Product) => {
      const isAlreadyWatched = snapshot?.watchRules.some(
        (r) => r.productId === product.id
      );
      if (isAlreadyWatched) {
        await handleRemoveWatchRule(product.id);
      } else {
        await handleSaveWatchRule(
          product.id,
          snapshot?.settings.alertThresholdPercent ?? DEFAULT_ALERT_THRESHOLD,
          null
        );
        showToast(
          `Watching "${product.name}" for ${snapshot?.settings.alertThresholdPercent ?? 25}%+ drops.`
        );
      }
    },
    [snapshot, handleRemoveWatchRule, handleSaveWatchRule, showToast]
  );

  const handleSaveSmartAlert = useCallback(
    async (productId: string, config: SmartAlertInput) => {
      const res = await fetch(
        `/api/watchlist/${encodeURIComponent(productId)}/smart-alert`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config),
        }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to save Smart Alert settings.');
      }
      const data = (await res.json()) as MarketSnapshot;
      setSnapshot(data);
      const item = data.products.find((p) => p.id === productId);
      if (config.enabled) {
        showToast(
          `Smart Alert enabled for "${item?.name ?? 'product'}" — you'll be notified automatically on drops.`
        );
      } else {
        showToast(`Smart Alert paused for "${item?.name ?? 'product'}".`);
      }
    },
    [showToast]
  );

  const handleTestSmartAlert = useCallback(async (productId: string) => {
    const res = await fetch(
      `/api/watchlist/${encodeURIComponent(productId)}/smart-alert/test`,
      { method: 'POST' }
    );
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Unable to run Smart Alert test.');
    }
    const data = (await res.json()) as {
      channels: Array<'email' | 'push'>;
      emailAddress?: string;
      snapshot: MarketSnapshot;
    };
    setSnapshot(data.snapshot);
    return {
      channels: data.channels,
      emailAddress: data.emailAddress,
    };
  }, []);

  const handleRequestBrowserNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotifState('unsupported');
      return 'unsupported' as const;
    }
    try {
      const permission = await Notification.requestPermission();
      setBrowserNotifState(permission);
      if (permission === 'granted') {
        showToast(`Browser price-drop notifications enabled for ${activeLocation.city}.`);
      }
      return permission;
    } catch {
      setBrowserNotifState('denied');
      return 'denied' as const;
    }
  }, [showToast, activeLocation.city]);

  const handleVerifyProductUrl = useCallback(
    async (productId: string) => {
      const res = await fetch(
        `/api/products/${encodeURIComponent(productId)}/verify`,
        { method: 'POST' }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to verify store URL.');
      }
      const data = (await res.json()) as {
        verification: { status: string; reason: string };
        snapshot: MarketSnapshot;
      };
      setSnapshot(data.snapshot);
      showToast(data.verification.reason);
    },
    [showToast]
  );

  const handleConfirmProductPrice = useCallback(
    async (
      productId: string,
      payload: {
        action: 'report_mismatch' | 'sync_verified';
        livePrice: number;
        liveMrp?: number;
        inStock: boolean;
      }
    ) => {
      const res = await fetch(
        `/api/products/${encodeURIComponent(productId)}/confirm-price`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to update verified store price.');
      }
      const data = (await res.json()) as {
        message: string;
        snapshot: MarketSnapshot;
      };
      setSnapshot(data.snapshot);
      showToast(data.message);
    },
    [showToast]
  );

  const handleAddCoupon = useCallback(
    async (payload: NewCouponPayload) => {
      const res = await fetch('/api/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to save coupon.');
      }
      const data = (await res.json()) as MarketSnapshot;
      setSnapshot(data);
      showToast(`Coupon "${payload.code}" added and applied to Heavy Discount deals.`);
    },
    [showToast]
  );

  const handleToggleCoupon = useCallback(
    async (couponId: string, active: boolean) => {
      const res = await fetch(`/api/coupons/${encodeURIComponent(couponId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active }),
      });
      if (res.ok) {
        const data = (await res.json()) as MarketSnapshot;
        setSnapshot(data);
        showToast(active ? 'Coupon activated.' : 'Coupon paused.');
      }
    },
    [showToast]
  );

  const handleDeleteCoupon = useCallback(
    async (couponId: string) => {
      const res = await fetch(`/api/coupons/${encodeURIComponent(couponId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        const data = (await res.json()) as MarketSnapshot;
        setSnapshot(data);
        showToast('Coupon removed from vault.');
      }
    },
    [showToast]
  );

  const alertThreshold = snapshot?.settings.alertThresholdPercent ?? DEFAULT_ALERT_THRESHOLD;
  const strictVerifiedOnly = snapshot?.settings.strictVerifiedOnly ?? true;
  const allProducts = snapshot?.products ?? [];
  const allAlerts = snapshot?.alerts ?? [];
  const watchRules = snapshot?.watchRules ?? [];
  const coupons = snapshot?.coupons ?? [];

  // Scope products & alerts to serviceable nearby apps AND strict exact-price verification
  const serviceablePlatformSet = useMemo(
    () => new Set<PlatformId>(activeLocation.serviceablePlatforms),
    [activeLocation.serviceablePlatforms]
  );

  const localCatalogProducts = useMemo(
    () => allProducts.filter((p) => serviceablePlatformSet.has(p.platformId)),
    [allProducts, serviceablePlatformSet]
  );

  const localProducts = useMemo(
    () =>
      localCatalogProducts.filter((p) =>
        isProductVisibleInMarket(p, strictVerifiedOnly)
      ),
    [localCatalogProducts, strictVerifiedOnly]
  );

  const hiddenLocalProducts = useMemo(
    () =>
      localCatalogProducts.filter(
        (p) => !isProductVisibleInMarket(p, strictVerifiedOnly)
      ),
    [localCatalogProducts, strictVerifiedOnly]
  );

  const visibleProductIdSet = useMemo(
    () => new Set(localProducts.map((p) => p.id)),
    [localProducts]
  );

  const localAlerts = useMemo(
    () =>
      allAlerts.filter(
        (a) =>
          serviceablePlatformSet.has(a.platformId) &&
          (!strictVerifiedOnly || visibleProductIdSet.has(a.productId))
      ),
    [allAlerts, serviceablePlatformSet, strictVerifiedOnly, visibleProductIdSet]
  );

  const watchedProductIds = useMemo(
    () => new Set(watchRules.map((r) => r.productId)),
    [watchRules]
  );

  const filteredAndSortedProducts = useMemo(() => {
    const filtered = filterProducts(localProducts, filters, alertThreshold);
    return sortProducts(filtered, sortBy);
  }, [localProducts, filters, alertThreshold, sortBy]);

  const activeDropsCount = useMemo(
    () => localProducts.filter((p) => p.discountPercent >= alertThreshold).length,
    [localProducts, alertThreshold]
  );

  const maxDiscountPercent = useMemo(
    () => localProducts.reduce((max, p) => Math.max(max, p.discountPercent), 0),
    [localProducts]
  );

  const unreadAlertsCount = useMemo(
    () => localAlerts.filter((a) => !a.read).length,
    [localAlerts]
  );

  const heavyDealsCount = useMemo(
    () => rankHeavyDiscountDeals(localProducts, coupons, 25).length,
    [localProducts, coupons]
  );

  const selectedProduct = useMemo(
    () => allProducts.find((p) => p.id === selectedProductId) ?? null,
    [allProducts, selectedProductId]
  );

  const selectedWatchRule = useMemo(
    () => watchRules.find((r) => r.productId === selectedProductId),
    [watchRules, selectedProductId]
  );

  const handleFilterByPlatform = (platformId: PlatformId) => {
    setFilters((prev) => ({ ...prev, platformId }));
    setActiveSection('market');
  };

  const openAdminPanel = () => setActiveSection('admin');

  const handleOpenCompare = useCallback((query: string) => {
    const cleaned = query.trim();
    if (cleaned) {
      setCompareQuery(cleaned);
    }
    setActiveSection('compare');
  }, []);

  const handleOpenLocationPicker = useCallback(() => {
    setIsWelcomeLocationPrompt(false);
    setLocationModalOpen(true);
  }, []);

  const handleCloseLocationModal = useCallback(() => {
    setLocationModalOpen(false);
    if (isWelcomeLocationPrompt) {
      setIsWelcomeLocationPrompt(false);
      try {
        window.localStorage.setItem('secretdeals_location_prompted_v1', '1');
      } catch {
        // Ignore storage errors
      }
    }
  }, [isWelcomeLocationPrompt]);

  return (
    <div id="top" className="min-h-screen flex bg-[#F8F9FA] text-[#0F172A]">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        heavyDealsCount={heavyDealsCount}
        unreadAlertsCount={unreadAlertsCount}
        watchlistCount={watchRules.length}
        settings={
          snapshot?.settings ?? {
            alertThresholdPercent: DEFAULT_ALERT_THRESHOLD,
            localityPincode: DEFAULT_INDIAN_LOCATION.pincode,
            location: DEFAULT_INDIAN_LOCATION,
            autoScanEnabled: true,
            scanIntervalMinutes: 15,
          }
        }
        location={activeLocation}
        isDetectingGps={isDetectingGps}
        onOpenLocationModal={handleOpenLocationPicker}
        onDetectGps={handleDetectGps}
        adsense={monetization.adsense}
        onUpdateSettings={handleUpdateSettings}
        msUntilNextScan={msUntilNextScan}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeSection={activeSection}
          location={activeLocation}
          isDetectingGps={isDetectingGps}
          onOpenLocationModal={handleOpenLocationPicker}
          onDetectGps={handleDetectGps}
          searchQuery={filters.search}
          onSearchChange={(search) => {
            setFilters((prev) => ({ ...prev, search }));
            if (activeSection !== 'market' && activeSection !== 'compare' && search.trim().length > 0) {
              setActiveSection('market');
            }
          }}
          onSubmitCompare={handleOpenCompare}
          onTriggerScan={() => triggerMarketScan('manual')}
          isScanning={isScanning}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onGoHome={() => setActiveSection('home')}
        />

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-8 space-y-6">
          {/* Live Toast Banner */}
          {toastMessage && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-3 rounded-lg border border-orange-200 bg-orange-50/90 px-4 py-3 text-sm text-slate-900"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <BellRing className="h-4 w-4 text-[#EA580C] shrink-0" aria-hidden="true" />
                <p className="truncate">{toastMessage}</p>
              </div>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                aria-label="Dismiss notification"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-orange-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={fetchMarket}
                className="text-xs font-semibold underline hover:text-red-950 whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {/* Top High-CPC AdSense Leaderboard (hidden on admin & home hero so hero owns above-the-fold) */}
          {activeSection !== 'admin' && activeSection !== 'home' && (
            <AdUnit
              adsense={monetization.adsense}
              placement="top_banner"
              onConfigureAds={openAdminPanel}
            />
          )}

          {/* Loading Skeleton vs Active Workspace */}
          {loading ? (
            <div className="space-y-4" aria-busy="true" aria-label="Loading India market feed">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-24 rounded-lg border border-slate-200 bg-white animate-pulse"
                  />
                ))}
              </div>
              <div className="h-96 rounded-lg border border-slate-200 bg-white animate-pulse" />
            </div>
          ) : (
            <>
              {activeSection !== 'admin' && activeSection !== 'home' && activeSection !== 'compare' && (
                <SummaryStrip
                  locationCity={activeLocation.city}
                  totalProducts={localProducts.length}
                  platformCount={activeLocation.serviceablePlatforms.length}
                  activeDropsCount={activeDropsCount}
                  maxDiscountPercent={maxDiscountPercent}
                  unreadAlertsCount={unreadAlertsCount}
                  alertThresholdPercent={alertThreshold}
                  msUntilNextScan={msUntilNextScan}
                  lastScanAt={snapshot?.lastScanAt ?? new Date().toISOString()}
                  scanCount={snapshot?.scanCount ?? 1}
                  autoScanEnabled={snapshot?.settings.autoScanEnabled ?? true}
                  onOpenAlerts={() => setActiveSection('alerts')}
                  onFilterActiveDrops={() => {
                    setFilters((prev) => ({
                      ...prev,
                      onlyDropsAboveThreshold: true,
                    }));
                    setSortBy('discount_desc');
                    setActiveSection('market');
                  }}
                />
              )}

              {activeSection === 'home' && (
                <HomeDealsView
                  products={localProducts}
                  catalogProducts={allProducts}
                  coupons={coupons}
                  blogPosts={autoBlogState?.posts ?? []}
                  bloggerUrl={autoBlogState?.config.bloggerUrl}
                  location={activeLocation}
                  monetization={monetization}
                  watchedProductIds={watchedProductIds}
                  isRefreshingLiveDeals={isRefreshingLiveDeals}
                  onRefreshLiveDeals={handleDiscoverLiveDeals}
                  onToggleWatch={handleToggleWatch}
                  onSelectProduct={(p) => setSelectedProductId(p.id)}
                  onOpenCompare={handleOpenCompare}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'compare' && (
                <CompareEngineView
                  initialQuery={compareQuery}
                  allProducts={allProducts}
                  coupons={coupons}
                  location={activeLocation}
                  monetization={monetization}
                  onQueryChange={setCompareQuery}
                  onSelectProduct={(p) => setSelectedProductId(p.id)}
                  onOpenLocationModal={handleOpenLocationPicker}
                />
              )}

              {activeSection === 'market' && (
                <MarketView
                  products={filteredAndSortedProducts}
                  allProducts={localProducts}
                  hiddenProducts={hiddenLocalProducts}
                  coupons={coupons}
                  totalCount={localProducts.length}
                  location={activeLocation}
                  onOpenLocationModal={() => setLocationModalOpen(true)}
                  filters={filters}
                  onFiltersChange={(patch) =>
                    setFilters((prev) => ({ ...prev, ...patch }))
                  }
                  onResetFilters={() => setFilters(INITIAL_FILTERS)}
                  sortBy={sortBy}
                  onSortChange={setSortBy}
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  alertThresholdPercent={alertThreshold}
                  watchedProductIds={watchedProductIds}
                  monetization={monetization}
                  onToggleWatch={handleToggleWatch}
                  onSelectProduct={(p) => setSelectedProductId(p.id)}
                  onVerifyProductUrl={handleVerifyProductUrl}
                  onConfirmProductPrice={handleConfirmProductPrice}
                  onOpenAdmin={openAdminPanel}
                />
              )}

              {activeSection === 'deals' && (
                <DealsCouponsView
                  products={localProducts}
                  coupons={coupons}
                  location={activeLocation}
                  monetization={monetization}
                  onSelectProduct={(p) => setSelectedProductId(p.id)}
                  onAddCoupon={handleAddCoupon}
                  onToggleCoupon={handleToggleCoupon}
                  onDeleteCoupon={handleDeleteCoupon}
                />
              )}

              {activeSection === 'autoblog' && (
                <AutoBlogView onToast={showToast} />
              )}

              {activeSection === 'alerts' && (
                <AlertsView
                  alerts={localAlerts}
                  products={localProducts}
                  alertThresholdPercent={alertThreshold}
                  location={activeLocation}
                  monetization={monetization}
                  browserNotifState={browserNotifState}
                  onRequestBrowserNotifications={handleRequestBrowserNotifications}
                  onMarkAlertRead={handleMarkAlertRead}
                  onMarkAllRead={handleMarkAllRead}
                  onSelectProduct={(p) => setSelectedProductId(p.id)}
                />
              )}

              {activeSection === 'watchlist' && (
                <WatchlistView
                  products={allProducts}
                  watchRules={watchRules}
                  alertThresholdPercent={alertThreshold}
                  location={activeLocation}
                  monetization={monetization}
                  onAddCustomProduct={handleAddCustomProduct}
                  onRemoveWatchRule={handleRemoveWatchRule}
                  onSelectProduct={(p) => setSelectedProductId(p.id)}
                />
              )}

              {activeSection === 'platforms' && (
                <PlatformCompareView
                  products={localProducts}
                  alertThresholdPercent={alertThreshold}
                  location={activeLocation}
                  monetization={monetization}
                  onOpenLocationModal={() => setLocationModalOpen(true)}
                  onFilterByPlatform={handleFilterByPlatform}
                  onSelectProduct={(p) => setSelectedProductId(p.id)}
                />
              )}

              {activeSection === 'admin' && (
                <AdminView
                  products={allProducts}
                  monetization={monetization}
                  adminToken={adminToken}
                  onAdminTokenChange={setAdminToken}
                  onSnapshotUpdated={(next, message) => {
                    setSnapshot(next);
                    showToast(message);
                  }}
                />
              )}

              {/* Bottom High-CPC AdSense Banner + Contextual Savings Footer */}
              {activeSection !== 'admin' && (
                <div className="space-y-4 pt-2">
                  <AdUnit
                    adsense={monetization.adsense}
                    placement="bottom_banner"
                    onConfigureAds={openAdminPanel}
                  />
                  {monetization.adsense.highCpcKeywords.length > 0 && (
                    <footer className="border-t border-slate-200 pt-4 pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
                      <p>
                        Secret Deals India compares live instant-delivery &amp; Amazon affiliate deals in {activeLocation.city} ({activeLocation.pincode}) across {activeLocation.serviceablePlatforms.length} nearby apps, credit card cashback, and UPI offers.
                      </p>
                      <p className="text-slate-400">
                        {monetization.adsense.highCpcKeywords.slice(0, 3).join(' · ')}
                      </p>
                    </footer>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <ProductDrawer
        product={selectedProduct}
        allProducts={allProducts}
        coupons={coupons}
        watchRule={selectedWatchRule}
        alertThresholdPercent={alertThreshold}
        defaultAlertEmail={snapshot?.settings.defaultAlertEmail}
        browserNotifState={browserNotifState}
        location={activeLocation}
        monetization={monetization}
        onClose={() => setSelectedProductId(null)}
        onSaveWatchRule={handleSaveWatchRule}
        onRemoveWatchRule={handleRemoveWatchRule}
        onSaveSmartAlert={handleSaveSmartAlert}
        onTestSmartAlert={handleTestSmartAlert}
        onRequestBrowserNotifications={handleRequestBrowserNotifications}
        onVerifyProductUrl={handleVerifyProductUrl}
        onConfirmProductPrice={handleConfirmProductPrice}
        onSelectProduct={(p) => setSelectedProductId(p.id)}
        onOpenAdmin={openAdminPanel}
      />

      <LocationModal
        open={locationModalOpen}
        isWelcomePrompt={isWelcomeLocationPrompt}
        currentLocation={activeLocation}
        isDetectingGps={isDetectingGps}
        gpsError={gpsError}
        onClose={handleCloseLocationModal}
        onDetectGps={handleDetectGps}
        onSelectLocation={handleSelectLocation}
      />

      <MobileBottomNav
        activeSection={activeSection}
        heavyDealsCount={heavyDealsCount}
        unreadAlertsCount={unreadAlertsCount}
        onSelectSection={setActiveSection}
        onOpenMoreMenu={() => setMobileMenuOpen(true)}
      />
    </div>
  );
}
