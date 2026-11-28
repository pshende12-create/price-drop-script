import { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { NAGPUR_PLATFORMS, PLATFORM_BY_ID } from '../data/nagpurCatalog';
import type {
  AdFormat,
  AdPlacement,
  AdSenseConfig,
  AdSlotConfig,
  MarketSnapshot,
  MonetizationConfig,
  PlatformId,
  PlatformReferralConfig,
  Product,
} from '../types/market';
import { buildDirectProductUrl } from '../utils/monetization';
import { AdminAffiliateApisTab } from './AdminAffiliateApisTab';

interface AdminViewProps {
  products: Product[];
  monetization: MonetizationConfig;
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  onSnapshotUpdated: (snapshot: MarketSnapshot, message: string) => void;
}

interface AdminStatusResponse {
  configured: boolean;
  envManaged: boolean;
  authenticated: boolean;
}

const PLACEMENT_OPTIONS: Array<{ value: AdPlacement; label: string }> = [
  { value: 'top_banner', label: 'Top Leaderboard Banner' },
  { value: 'mid_feed', label: 'Mid-Feed In-List Banner' },
  { value: 'sidebar_unit', label: 'Desktop Sidebar Unit' },
  { value: 'drawer_unit', label: 'Product Details Drawer Unit' },
  { value: 'bottom_banner', label: 'Bottom Footer Banner' },
];

const FORMAT_OPTIONS: Array<{ value: AdFormat; label: string }> = [
  { value: 'auto', label: 'Responsive Auto' },
  { value: 'horizontal', label: 'Horizontal Leaderboard' },
  { value: 'rectangle', label: 'Rectangle (High CPC)' },
  { value: 'fluid', label: 'In-Feed Fluid' },
  { value: 'vertical', label: 'Vertical Skyscraper' },
];

export function AdminView({
  products,
  monetization,
  adminToken,
  onAdminTokenChange,
  onSnapshotUpdated,
}: AdminViewProps) {
  const [authStatus, setAuthStatus] = useState<AdminStatusResponse | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'affiliate-apis' | 'referrals' | 'links' | 'adsense'
  >('affiliate-apis');

  // Local editable drafts
  const [adsenseDraft, setAdsenseDraft] = useState<AdSenseConfig>(monetization.adsense);
  const [keywordsText, setKeywordsText] = useState(
    monetization.adsense.highCpcKeywords.join(', ')
  );
  const [referralsDraft, setReferralsDraft] = useState<
    Record<PlatformId, PlatformReferralConfig>
  >(monetization.referrals);

  // New ad slot form
  const [newSlotName, setNewSlotName] = useState('');
  const [newSlotPlacement, setNewSlotPlacement] = useState<AdPlacement>('mid_feed');
  const [newSlotId, setNewSlotId] = useState('');
  const [newSlotFormat, setNewSlotFormat] = useState<AdFormat>('horizontal');
  const [newSlotTopic, setNewSlotTopic] = useState('Credit Cards & Online Cashback');

  // Product direct link editor
  const [selectedProductId, setSelectedProductId] = useState<string>(
    products[0]?.id ?? ''
  );
  const [customLinkInput, setCustomLinkInput] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    setAdsenseDraft(monetization.adsense);
    setKeywordsText(monetization.adsense.highCpcKeywords.join(', '));
    setReferralsDraft(monetization.referrals);
  }, [monetization]);

  useEffect(() => {
    if (!selectedProductId && products.length > 0) {
      setSelectedProductId(products[0].id);
    }
  }, [products, selectedProductId]);

  useEffect(() => {
    if (!selectedProductId) return;
    setCustomLinkInput(monetization.productCustomLinks[selectedProductId] ?? '');
  }, [selectedProductId, monetization.productCustomLinks]);

  const checkAdminStatus = useCallback(async () => {
    setAuthLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const res = await fetch('/api/admin/status', { headers });
      if (res.ok) {
        const data = (await res.json()) as AdminStatusResponse;
        setAuthStatus(data);
        if (!data.authenticated && adminToken) {
          onAdminTokenChange(null);
        }
      }
    } finally {
      setAuthLoading(false);
    }
  }, [adminToken, onAdminTokenChange]);

  useEffect(() => {
    checkAdminStatus();
  }, [checkAdminStatus]);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passwordInput.trim().length < 6) {
      setAuthError('Choose a password with at least 6 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Could not set up admin password.');
      }
      onAdminTokenChange(body.token);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setAuthStatus({ configured: true, envManaged: false, authenticated: true });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passwordInput.trim()) {
      setAuthError('Enter your admin password.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Incorrect admin password.');
      }
      onAdminTokenChange(body.token);
      setPasswordInput('');
      setAuthStatus((prev) => ({
        configured: true,
        envManaged: prev?.envManaged ?? false,
        authenticated: true,
      }));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    onAdminTokenChange(null);
    setAuthStatus((prev) =>
      prev ? { ...prev, authenticated: false } : prev
    );
  };

  const handleSaveAdSense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setSaving(true);
    setFormError(null);
    setFormSuccess(null);

    const parsedKeywords = keywordsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch('/api/admin/adsense', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          ...adsenseDraft,
          highCpcKeywords: parsedKeywords,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) onAdminTokenChange(null);
        throw new Error(body.error || 'Unable to save AdSense settings.');
      }
      onSnapshotUpdated(
        body as MarketSnapshot,
        'Google AdSense configuration & ad slots saved.'
      );
      setFormSuccess('Google AdSense details and ad slots updated live.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSlot = () => {
    setFormError(null);
    const trimmedName = newSlotName.trim();
    if (!trimmedName) {
      setFormError('Enter a name for the new ad slot.');
      return;
    }
    const newSlot: AdSlotConfig = {
      id: `slot-custom-${Date.now()}`,
      name: trimmedName,
      placement: newSlotPlacement,
      slotId: newSlotId.trim(),
      format: newSlotFormat,
      enabled: true,
      cpcTopic: newSlotTopic.trim() || 'High-CPC Shopping & Finance',
    };
    setAdsenseDraft((prev) => ({
      ...prev,
      slots: [...prev.slots, newSlot],
    }));
    setNewSlotName('');
    setNewSlotId('');
  };

  const handleUpdateSlot = (id: string, patch: Partial<AdSlotConfig>) => {
    setAdsenseDraft((prev) => ({
      ...prev,
      slots: prev.slots.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const handleDeleteSlot = (id: string) => {
    setAdsenseDraft((prev) => ({
      ...prev,
      slots: prev.slots.filter((s) => s.id !== id),
    }));
  };

  const handleSaveReferrals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setSaving(true);
    setFormError(null);
    setFormSuccess(null);

    try {
      const res = await fetch('/api/admin/referrals', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ referrals: referralsDraft }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) onAdminTokenChange(null);
        throw new Error(body.error || 'Unable to save referral settings.');
      }
      onSnapshotUpdated(
        body as MarketSnapshot,
        'Platform referral links & referral codes saved.'
      );
      setFormSuccess('All referral links and referral codes are now active on direct buy buttons.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCustomProductLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !selectedProductId) return;
    setSaving(true);
    setFormError(null);
    setFormSuccess(null);

    try {
      const res = await fetch(
        `/api/admin/product-link/${encodeURIComponent(selectedProductId)}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ customBuyUrl: customLinkInput.trim() }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) onAdminTokenChange(null);
        throw new Error(body.error || 'Unable to save direct product link.');
      }
      onSnapshotUpdated(
        body as MarketSnapshot,
        'Direct product buy link updated.'
      );
      setFormSuccess('Direct product buy link saved for this SKU.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCustomProductLink = async (productIdToDelete: string) => {
    if (!adminToken) return;
    setSaving(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      const res = await fetch(
        `/api/admin/product-link/${encodeURIComponent(productIdToDelete)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${adminToken}`,
          },
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) onAdminTokenChange(null);
        throw new Error(body.error || 'Unable to delete product link override.');
      }
      if (selectedProductId === productIdToDelete) {
        setCustomLinkInput('');
      }
      onSnapshotUpdated(
        body as MarketSnapshot,
        'Custom product affiliate link removed.'
      );
      setFormSuccess('Custom product affiliate link deleted.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-sm text-slate-500">
        Checking admin session...
      </div>
    );
  }

  // Gate: First-run password setup OR Admin Sign-In
  if (!adminToken || !authStatus?.authenticated) {
    const needsSetup = authStatus ? !authStatus.configured : false;

    return (
      <section
        aria-label="Admin access"
        className="max-w-md mx-auto rounded-lg border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="flex items-start gap-3">
          <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-orange-50 text-[#EA580C]">
            {needsSetup ? (
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Lock className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {needsSetup ? 'Set Up Admin Password' : 'Admin Panel Sign In'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {needsSetup
                ? 'Create a password once to protect your Google AdSense IDs, referral links, and affiliate codes.'
                : 'Sign in to manage Google AdSense ad slots, referral links, and direct product buy URLs.'}
            </p>
          </div>
        </div>

        <form
          onSubmit={needsSetup ? handleBootstrap : handleLogin}
          noValidate
          className="space-y-3.5"
        >
          <div>
            <label
              htmlFor="admin-password-input"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              {needsSetup ? 'Create Admin Password (min 6 chars)' : 'Admin Password'}
            </label>
            <input
              id="admin-password-input"
              type="password"
              autoComplete={needsSetup ? 'new-password' : 'current-password'}
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Enter password"
              className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            />
          </div>

          {needsSetup && (
            <div>
              <label
                htmlFor="admin-password-confirm"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Confirm Admin Password
              </label>
              <input
                id="admin-password-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPasswordInput}
                onChange={(e) => setConfirmPasswordInput(e.target.value)}
                placeholder="Re-enter password"
                className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              />
            </div>
          )}

          {authError && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={authSubmitting}
            className="w-full h-10 rounded-md bg-[#EA580C] px-4 text-sm font-medium text-white hover:bg-[#C2410C] disabled:opacity-60 transition-colors"
          >
            {authSubmitting
              ? 'Verifying...'
              : needsSetup
                ? 'Save Admin Password & Open Panel'
                : 'Sign In to Admin'}
          </button>
        </form>
      </section>
    );
  }

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  return (
    <section aria-label="Admin monetization console" className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-md bg-slate-100" role="tablist" aria-label="Admin sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'affiliate-apis'}
            onClick={() => {
              setActiveTab('affiliate-apis');
              setFormError(null);
              setFormSuccess(null);
            }}
            className={`h-8 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'affiliate-apis'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Affiliate APIs ({(monetization.affiliateApis ?? []).length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'referrals'}
            onClick={() => {
              setActiveTab('referrals');
              setFormError(null);
              setFormSuccess(null);
            }}
            className={`h-8 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'referrals'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Referral Links &amp; Codes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'links'}
            onClick={() => {
              setActiveTab('links');
              setFormError(null);
              setFormSuccess(null);
            }}
            className={`h-8 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'links'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Direct Product Links
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'adsense'}
            onClick={() => {
              setActiveTab('adsense');
              setFormError(null);
              setFormSuccess(null);
            }}
            className={`h-8 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'adsense'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Google AdSense &amp; Ads
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <span>Admin authenticated</span>
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {formError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {formError}
        </div>
      )}
      {formSuccess && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-[#15803D]">
          {formSuccess}
        </div>
      )}

      {/* TAB 0: MULTI-COMPANY AFFILIATE APIS (AMAZON CREATORS API + FUTURE COMPANIES) */}
      {activeTab === 'affiliate-apis' && (
        <AdminAffiliateApisTab
          affiliateApis={monetization.affiliateApis ?? []}
          sampleProduct={products[0]}
          adminToken={adminToken}
          onAuthExpired={() => onAdminTokenChange(null)}
          onSnapshotUpdated={onSnapshotUpdated}
        />
      )}

      {/* TAB 1: GOOGLE ADSENSE & MAXIMUM HIGH-CPC AD SLOTS */}
      {activeTab === 'adsense' && (
        <form onSubmit={handleSaveAdSense} className="space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Google AdSense Publisher Account
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter your AdSense Publisher ID to inject Google&apos;s official adsbygoogle.js script and serve high-CPC ads across all enabled placements.
                </p>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#EA580C] px-4 text-xs font-medium text-white hover:bg-[#C2410C] disabled:opacity-60 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? 'Saving...' : 'Save AdSense Settings'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="adsense-publisher-id"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Google AdSense Publisher ID
                </label>
                <input
                  id="adsense-publisher-id"
                  type="text"
                  value={adsenseDraft.publisherId}
                  onChange={(e) =>
                    setAdsenseDraft((prev) => ({ ...prev, publisherId: e.target.value }))
                  }
                  placeholder="ca-pub-6979541537429632"
                  className="w-full h-10 rounded-md border border-slate-200 px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                />
              </div>

              <div>
                <label
                  htmlFor="adsense-customer-id"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  AdSense Customer ID
                </label>
                <input
                  id="adsense-customer-id"
                  type="text"
                  value={adsenseDraft.adsenseCustomerId ?? ''}
                  onChange={(e) =>
                    setAdsenseDraft((prev) => ({
                      ...prev,
                      adsenseCustomerId: e.target.value,
                    }))
                  }
                  placeholder="717-424-3736"
                  className="w-full h-10 rounded-md border border-slate-200 px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                />
              </div>

              <div>
                <label
                  htmlFor="google-ads-customer-id"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Google Ads Customer ID
                </label>
                <input
                  id="google-ads-customer-id"
                  type="text"
                  value={adsenseDraft.googleAdsCustomerId ?? ''}
                  onChange={(e) =>
                    setAdsenseDraft((prev) => ({
                      ...prev,
                      googleAdsCustomerId: e.target.value,
                    }))
                  }
                  placeholder="545-928-2071"
                  className="w-full h-10 rounded-md border border-slate-200 px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="adsense-high-cpc-keywords"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                High-CPC Contextual Topics (comma separated)
              </label>
              <input
                id="adsense-high-cpc-keywords"
                type="text"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder="Credit Cards India, Cashback UPI, Personal Finance..."
                className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-slate-100 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={adsenseDraft.adsEnabled}
                  onChange={(e) =>
                    setAdsenseDraft((prev) => ({ ...prev, adsEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#EA580C] rounded"
                />
                <span>Enable Google Ads across site</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={adsenseDraft.autoAdsEnabled}
                  onChange={(e) =>
                    setAdsenseDraft((prev) => ({ ...prev, autoAdsEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#EA580C] rounded"
                />
                <span>Enable Google Auto Ads script</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={adsenseDraft.showPlaceholders}
                  onChange={(e) =>
                    setAdsenseDraft((prev) => ({
                      ...prev,
                      showPlaceholders: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[#EA580C] rounded"
                />
                <span>Show placement previews before Slot IDs are filled</span>
              </label>
            </div>
          </div>

          {/* Configured Ad Slots List */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Active Ad Placements ({adsenseDraft.slots.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Edit your AdSense Slot IDs (10-digit numbers from your AdSense dashboard) or toggle placements on/off.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {adsenseDraft.slots.map((slot) => (
                <div
                  key={slot.id}
                  className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                >
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Ad Unit Name
                    </label>
                    <input
                      type="text"
                      value={slot.name}
                      onChange={(e) => handleUpdateSlot(slot.id, { name: e.target.value })}
                      className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs text-slate-900"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Placement
                    </label>
                    <select
                      value={slot.placement}
                      onChange={(e) =>
                        handleUpdateSlot(slot.id, {
                          placement: e.target.value as AdPlacement,
                        })
                      }
                      className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900"
                    >
                      {PLACEMENT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      AdSense Slot ID
                    </label>
                    <input
                      type="text"
                      value={slot.slotId}
                      onChange={(e) => handleUpdateSlot(slot.id, { slotId: e.target.value })}
                      placeholder="1234567890"
                      className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Format
                    </label>
                    <select
                      value={slot.format}
                      onChange={(e) =>
                        handleUpdateSlot(slot.id, { format: e.target.value as AdFormat })
                      }
                      className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900"
                    >
                      {FORMAT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      High-CPC Topic
                    </label>
                    <input
                      type="text"
                      value={slot.cpcTopic}
                      onChange={(e) => handleUpdateSlot(slot.id, { cpcTopic: e.target.value })}
                      className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs text-slate-900"
                    />
                  </div>
                  <div className="md:col-span-1 flex items-center justify-end gap-2">
                    <input
                      type="checkbox"
                      aria-label={`Enable ${slot.name}`}
                      checked={slot.enabled}
                      onChange={(e) =>
                        handleUpdateSlot(slot.id, { enabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#EA580C]"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(slot.id)}
                      aria-label={`Delete ${slot.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Ad Unit Row */}
            <div className="p-4 bg-slate-50/70 border-t border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3">
                <label htmlFor="new-slot-name" className="block text-[11px] font-medium text-slate-600 mb-1">
                  New Ad Unit Name
                </label>
                <input
                  id="new-slot-name"
                  type="text"
                  value={newSlotName}
                  onChange={(e) => setNewSlotName(e.target.value)}
                  placeholder="e.g. Second In-Feed Banner"
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="new-slot-placement" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Placement
                </label>
                <select
                  id="new-slot-placement"
                  value={newSlotPlacement}
                  onChange={(e) => setNewSlotPlacement(e.target.value as AdPlacement)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900"
                >
                  {PLACEMENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label htmlFor="new-slot-id" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Slot ID
                </label>
                <input
                  id="new-slot-id"
                  type="text"
                  value={newSlotId}
                  onChange={(e) => setNewSlotId(e.target.value)}
                  placeholder="Optional digits"
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="new-slot-format" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Format
                </label>
                <select
                  id="new-slot-format"
                  value={newSlotFormat}
                  onChange={(e) => setNewSlotFormat(e.target.value as AdFormat)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900"
                >
                  {FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label htmlFor="new-slot-topic" className="block text-[11px] font-medium text-slate-600 mb-1">
                  CPC Topic
                </label>
                <input
                  id="new-slot-topic"
                  type="text"
                  value={newSlotTopic}
                  onChange={(e) => setNewSlotTopic(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                />
              </div>
              <div className="md:col-span-1">
                <button
                  type="button"
                  onClick={handleAddSlot}
                  className="w-full inline-flex h-9 items-center justify-center gap-1 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: PLATFORM REFERRAL LINKS & REFERRAL CODES */}
      {activeTab === 'referrals' && (
        <form onSubmit={handleSaveReferrals} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-5 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Nagpur Store Referral Links &amp; Referral Codes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every Direct Buy link automatically appends your affiliate parameter and shows your referral code to shoppers before checkout.
              </p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#EA580C] px-4 text-xs font-medium text-white hover:bg-[#C2410C] disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save All Referrals'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {NAGPUR_PLATFORMS.map((platform) => {
              const cfg = referralsDraft[platform.id];
              const sampleProduct = products.find((p) => p.platformId === platform.id);
              const previewUrl = sampleProduct
                ? buildDirectProductUrl(sampleProduct, cfg)
                : platform.storeUrl;

              return (
                <div
                  key={platform.id}
                  className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      {platform.name}
                    </h3>
                    <span className="text-[11px] text-slate-500">{platform.nagpurEta}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor={`ref-code-${platform.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Referral / Promo Code
                      </label>
                      <input
                        id={`ref-code-${platform.id}`}
                        type="text"
                        value={cfg.referralCode}
                        onChange={(e) =>
                          setReferralsDraft((prev) => ({
                            ...prev,
                            [platform.id]: { ...cfg, referralCode: e.target.value },
                          }))
                        }
                        placeholder="e.g. NAGPUR50"
                        className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`ref-note-${platform.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Referral Benefit Note
                      </label>
                      <input
                        id={`ref-note-${platform.id}`}
                        type="text"
                        value={cfg.referralNote}
                        onChange={(e) =>
                          setReferralsDraft((prev) => ({
                            ...prev,
                            [platform.id]: { ...cfg, referralNote: e.target.value },
                          }))
                        }
                        placeholder="e.g. Flat ₹100 off first order"
                        className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor={`aff-key-${platform.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Affiliate Param Name
                      </label>
                      <input
                        id={`aff-key-${platform.id}`}
                        type="text"
                        value={cfg.affiliateParamKey}
                        onChange={(e) =>
                          setReferralsDraft((prev) => ({
                            ...prev,
                            [platform.id]: { ...cfg, affiliateParamKey: e.target.value },
                          }))
                        }
                        placeholder="tag / affid / ref"
                        className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`aff-val-${platform.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Your Affiliate / Partner ID
                      </label>
                      <input
                        id={`aff-val-${platform.id}`}
                        type="text"
                        value={cfg.affiliateParamValue}
                        onChange={(e) =>
                          setReferralsDraft((prev) => ({
                            ...prev,
                            [platform.id]: { ...cfg, affiliateParamValue: e.target.value },
                          }))
                        }
                        placeholder="e.g. yourtag-21"
                        className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`ref-url-${platform.id}`}
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Custom Referral Link Template (optional, supports {'{query}'})
                    </label>
                    <input
                      id={`ref-url-${platform.id}`}
                      type="url"
                      value={cfg.referralBaseUrl}
                      onChange={(e) =>
                        setReferralsDraft((prev) => ({
                          ...prev,
                          [platform.id]: { ...cfg, referralBaseUrl: e.target.value },
                        }))
                      }
                      placeholder="https://... (leave blank for automatic exact-product link)"
                      className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>

                  <p className="text-[11px] text-slate-500 truncate font-mono bg-slate-50 px-2.5 py-1.5 rounded border border-slate-100">
                    Preview: {previewUrl}
                  </p>
                </div>
              );
            })}
          </div>
        </form>
      )}

      {/* TAB 3: DIRECT EXACT PRODUCT BUY LINK OVERRIDES */}
      {activeTab === 'links' && (
        <form
          onSubmit={handleSaveCustomProductLink}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
              <Link2 className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
              <span>Exact Product Direct Buy Link Override</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              By default, every product opens an exact product search/deep link on its Nagpur store website/app. Paste a direct affiliate product URL here to override a specific item.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="admin-link-product"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Select Tracked Product
              </label>
              <select
                id="admin-link-product"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({PLATFORM_BY_ID[p.platformId].name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="admin-link-url"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Direct Affiliate Product URL (https://)
              </label>
              <input
                id="admin-link-url"
                type="url"
                value={customLinkInput}
                onChange={(e) => setCustomLinkInput(e.target.value)}
                placeholder="https://www.amazon.in/dp/... or https://www.flipkart.com/..."
                className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          {selectedProduct && (
            <p className="text-xs text-slate-500 font-mono bg-slate-50 px-3 py-2 rounded border border-slate-200 break-all">
              Active Buy Link:{' '}
              {buildDirectProductUrl(
                selectedProduct,
                monetization.referrals[selectedProduct.platformId],
                customLinkInput.trim() || undefined
              )}
            </p>
          )}

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#EA580C] px-4 text-xs font-medium text-white hover:bg-[#C2410C] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Direct Product Link'}</span>
            </button>
            {customLinkInput && (
              <button
                type="button"
                onClick={() => setCustomLinkInput('')}
                className="h-9 px-3 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Clear Input
              </button>
            )}
          </div>

          {/* Saved Direct Product Affiliate Link Overrides List (Edit / Delete) */}
          {Object.keys(monetization.productCustomLinks).length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <h3 className="font-display text-xs font-semibold text-slate-900 uppercase tracking-wider">
                Active Custom Product Affiliate Links (
                {Object.keys(monetization.productCustomLinks).length})
              </h3>
              <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                {Object.entries(monetization.productCustomLinks).map(([pid, url]) => {
                  const prod = products.find((p) => p.id === pid);
                  return (
                    <div
                      key={pid}
                      className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-slate-900 truncate">
                          {prod ? `${prod.name} (${PLATFORM_BY_ID[prod.platformId].name})` : pid}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 truncate">{url}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProductId(pid);
                            setCustomLinkInput(url);
                          }}
                          className="h-8 px-2.5 rounded border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleDeleteCustomProductLink(pid)}
                          aria-label={`Delete link override for ${prod?.name ?? pid}`}
                          className="inline-flex h-8 items-center gap-1 px-2.5 rounded border border-slate-200 bg-white text-xs font-medium text-red-600 hover:border-red-200 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
