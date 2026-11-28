import { useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { NAGPUR_PLATFORMS } from '../data/nagpurCatalog';
import type {
  AffiliateApiConnector,
  AffiliateProviderType,
  MarketSnapshot,
  PlatformId,
  Product,
} from '../types/market';
import {
  buildConnectorAffiliateUrl,
  DEFAULT_AMAZON_API_BASE_URL,
  DEFAULT_AMAZON_API_VERSION,
  DEFAULT_AMAZON_APP_ID,
  DEFAULT_AMAZON_APP_NAME,
  DEFAULT_AMAZON_CREDENTIAL_ID_ENV,
  DEFAULT_AMAZON_MARKETPLACE,
  DEFAULT_AMAZON_OAUTH_TOKEN_URL,
  DEFAULT_AMAZON_PARTNER_TAG,
  DEFAULT_AMAZON_SECRET_ENV,
  DEFAULT_FLIPKART_AFFILIATE_ID,
  DEFAULT_FLIPKART_API_BASE_URL,
  DEFAULT_FLIPKART_ID_ENV,
  DEFAULT_FLIPKART_TOKEN_ENV,
} from '../utils/affiliateApis';

interface AdminAffiliateApisTabProps {
  affiliateApis: AffiliateApiConnector[];
  sampleProduct?: Product;
  adminToken: string;
  onAuthExpired: () => void;
  onSnapshotUpdated: (snapshot: MarketSnapshot, message: string) => void;
}

interface ConnectorFormState {
  companyName: string;
  providerType: AffiliateProviderType;
  applicationName: string;
  applicationId: string;
  partnerTag: string;
  affiliateParamKey: string;
  apiVersion: string;
  marketplace: string;
  apiBaseUrl: string;
  oauthTokenUrl: string;
  affiliateLinkTemplate: string;
  credentialIdEnvVar: string;
  secretEnvVar: string;
  platformId: PlatformId | 'all';
  notes: string;
  active: boolean;
  isPrimaryFallback: boolean;
}

const PROVIDER_PRESETS: Record<
  AffiliateProviderType,
  {
    label: string;
    defaults: Partial<ConnectorFormState>;
  }
> = {
  'amazon-creators': {
    label: 'Amazon Creators API (India)',
    defaults: {
      companyName: 'Amazon Associates India (Creators API)',
      providerType: 'amazon-creators',
      applicationName: DEFAULT_AMAZON_APP_NAME,
      applicationId: DEFAULT_AMAZON_APP_ID,
      partnerTag: DEFAULT_AMAZON_PARTNER_TAG,
      affiliateParamKey: 'tag',
      apiVersion: DEFAULT_AMAZON_API_VERSION,
      marketplace: DEFAULT_AMAZON_MARKETPLACE,
      apiBaseUrl: DEFAULT_AMAZON_API_BASE_URL,
      oauthTokenUrl: DEFAULT_AMAZON_OAUTH_TOKEN_URL,
      affiliateLinkTemplate: 'https://www.amazon.in/s?k={query}&tag={tag}',
      credentialIdEnvVar: DEFAULT_AMAZON_CREDENTIAL_ID_ENV,
      secretEnvVar: DEFAULT_AMAZON_SECRET_ENV,
      platformId: 'amazon-fresh',
    },
  },
  'flipkart-affiliate': {
    label: 'Flipkart Affiliate API',
    defaults: {
      companyName: 'Flipkart Affiliate India (Mobile + Web Deeplink)',
      providerType: 'flipkart-affiliate',
      applicationName: 'SecretDeals',
      applicationId: DEFAULT_FLIPKART_AFFILIATE_ID,
      partnerTag: DEFAULT_FLIPKART_AFFILIATE_ID,
      affiliateParamKey: 'affid',
      apiVersion: '1.0',
      marketplace: 'dl.flipkart.com/dl',
      apiBaseUrl: DEFAULT_FLIPKART_API_BASE_URL,
      oauthTokenUrl: '',
      affiliateLinkTemplate: 'https://dl.flipkart.com/dl/search?q={query}&affid={tag}',
      credentialIdEnvVar: DEFAULT_FLIPKART_ID_ENV,
      secretEnvVar: DEFAULT_FLIPKART_TOKEN_ENV,
      platformId: 'flipkart-minutes',
    },
  },
  cuelinks: {
    label: 'Cuelinks Network',
    defaults: {
      companyName: 'Cuelinks India Affiliate',
      providerType: 'cuelinks',
      applicationName: 'SecretDeals',
      applicationId: '',
      partnerTag: '',
      affiliateParamKey: 'subid',
      apiVersion: '2.0',
      marketplace: 'India Multi-Store',
      apiBaseUrl: 'https://www.cuelinks.com/api/v2',
      oauthTokenUrl: '',
      affiliateLinkTemplate: 'https://linksredirect.com/?pub_id={tag}&url=https://www.amazon.in/s?k={query}',
      credentialIdEnvVar: 'AFFILIATE_CUELINKS_ID',
      secretEnvVar: 'AFFILIATE_CUELINKS_API_KEY',
      platformId: 'all',
    },
  },
  earnkaro: {
    label: 'EarnKaro / CashKaro',
    defaults: {
      companyName: 'EarnKaro Profit Links',
      providerType: 'earnkaro',
      applicationName: 'SecretDeals',
      applicationId: '',
      partnerTag: '',
      affiliateParamKey: 'ref',
      apiVersion: '1.0',
      marketplace: 'India Multi-Store',
      apiBaseUrl: 'https://ekaro-api.affiliaters.in',
      oauthTokenUrl: '',
      affiliateLinkTemplate: 'https://earnkaro.com/?r={tag}&q={query}',
      credentialIdEnvVar: 'AFFILIATE_EARNKARO_ID',
      secretEnvVar: 'AFFILIATE_EARNKARO_TOKEN',
      platformId: 'all',
    },
  },
  admitad: {
    label: 'Admitad Affiliate',
    defaults: {
      companyName: 'Admitad India Deals',
      providerType: 'admitad',
      applicationName: 'SecretDeals',
      applicationId: '',
      partnerTag: '',
      affiliateParamKey: 'ulp',
      apiVersion: '1.0',
      marketplace: 'India Multi-Store',
      apiBaseUrl: 'https://api.admitad.com',
      oauthTokenUrl: 'https://api.admitad.com/token/',
      affiliateLinkTemplate: 'https://ad.admitad.com/g/{tag}/?ulp={query}',
      credentialIdEnvVar: 'AFFILIATE_ADMITAD_CLIENT_ID',
      secretEnvVar: 'AFFILIATE_ADMITAD_CLIENT_SECRET',
      platformId: 'all',
    },
  },
  'custom-api': {
    label: 'Custom Company API',
    defaults: {
      companyName: '',
      providerType: 'custom-api',
      applicationName: 'SecretDeals',
      applicationId: '',
      partnerTag: '',
      affiliateParamKey: 'ref',
      apiVersion: '1.0',
      marketplace: 'India',
      apiBaseUrl: '',
      oauthTokenUrl: '',
      affiliateLinkTemplate: 'https://example.com/search?q={query}&ref={tag}',
      credentialIdEnvVar: 'AFFILIATE_CUSTOM_ID',
      secretEnvVar: 'AFFILIATE_CUSTOM_SECRET',
      platformId: 'all',
    },
  },
};

function createEmptyForm(provider: AffiliateProviderType = 'flipkart-affiliate'): ConnectorFormState {
  const preset = PROVIDER_PRESETS[provider].defaults;
  return {
    companyName: preset.companyName ?? '',
    providerType: provider,
    applicationName: preset.applicationName ?? 'SecretDeals',
    applicationId: preset.applicationId ?? '',
    partnerTag: preset.partnerTag ?? '',
    affiliateParamKey: preset.affiliateParamKey ?? 'ref',
    apiVersion: preset.apiVersion ?? '1.0',
    marketplace: preset.marketplace ?? 'India',
    apiBaseUrl: preset.apiBaseUrl ?? '',
    oauthTokenUrl: preset.oauthTokenUrl ?? '',
    affiliateLinkTemplate: preset.affiliateLinkTemplate ?? '',
    credentialIdEnvVar: preset.credentialIdEnvVar ?? '',
    secretEnvVar: preset.secretEnvVar ?? '',
    platformId: preset.platformId ?? 'all',
    notes: '',
    active: true,
    isPrimaryFallback: false,
  };
}

export function AdminAffiliateApisTab({
  affiliateApis,
  sampleProduct,
  adminToken,
  onAuthExpired,
  onSnapshotUpdated,
}: AdminAffiliateApisTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ConnectorFormState>(() => createEmptyForm('flipkart-affiliate'));

  const [submitting, setSubmitting] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const openAddForm = (provider: AffiliateProviderType = 'flipkart-affiliate') => {
    setEditingId(null);
    setForm(createEmptyForm(provider));
    setFormOpen(true);
    setError(null);
    setStatusMsg(null);
  };

  const openEditForm = (connector: AffiliateApiConnector) => {
    setEditingId(connector.id);
    setForm({
      companyName: connector.companyName,
      providerType: connector.providerType,
      applicationName: connector.applicationName,
      applicationId: connector.applicationId,
      partnerTag: connector.partnerTag,
      affiliateParamKey: connector.affiliateParamKey,
      apiVersion: connector.apiVersion,
      marketplace: connector.marketplace,
      apiBaseUrl: connector.apiBaseUrl,
      oauthTokenUrl: connector.oauthTokenUrl,
      affiliateLinkTemplate: connector.affiliateLinkTemplate,
      credentialIdEnvVar: connector.credentialIdEnvVar,
      secretEnvVar: connector.secretEnvVar,
      platformId: connector.platformId,
      notes: connector.notes,
      active: connector.active,
      isPrimaryFallback: connector.isPrimaryFallback,
    });
    setFormOpen(true);
    setError(null);
    setStatusMsg(null);
  };

  const handleApplyPreset = (provider: AffiliateProviderType) => {
    const preset = PROVIDER_PRESETS[provider].defaults;
    setForm((prev) => ({
      ...prev,
      ...preset,
      providerType: provider,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setSubmitting(true);

    try {
      const endpoint = editingId
        ? `/api/admin/affiliate-apis/${encodeURIComponent(editingId)}`
        : '/api/admin/affiliate-apis';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(form),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) onAuthExpired();
        throw new Error(body.error || 'Could not save affiliate API configuration.');
      }

      const msg = editingId
        ? `Updated "${form.companyName}" affiliate API settings.`
        : `Added "${form.companyName}" affiliate API connection.`;
      onSnapshotUpdated(body as MarketSnapshot, msg);
      setStatusMsg(msg);
      setFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (connector: AffiliateApiConnector) => {
    setBusyId(connector.id);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/admin/affiliate-apis/${encodeURIComponent(connector.id)}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ active: !connector.active }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) onAuthExpired();
        throw new Error(body.error || 'Could not update connector status.');
      }
      const msg = `${connector.companyName} ${!connector.active ? 'activated' : 'paused'}.`;
      onSnapshotUpdated(body as MarketSnapshot, msg);
      setStatusMsg(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status toggle failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (connector: AffiliateApiConnector) => {
    setBusyId(connector.id);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/admin/affiliate-apis/${encodeURIComponent(connector.id)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${adminToken}`,
          },
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) onAuthExpired();
        throw new Error(body.error || 'Could not delete affiliate API.');
      }
      if (editingId === connector.id) {
        setFormOpen(false);
        setEditingId(null);
      }
      const msg = `Deleted "${connector.companyName}" from Secret Deals Affiliate APIs.`;
      onSnapshotUpdated(body as MarketSnapshot, msg);
      setStatusMsg(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTestConnection = async (connector: AffiliateApiConnector) => {
    setTestingId(connector.id);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/admin/affiliate-apis/${encodeURIComponent(connector.id)}/test`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
          },
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) onAuthExpired();
        throw new Error(body.error || 'API test did not succeed.');
      }
      setStatusMsg(body.message || `${connector.companyName} connection verified.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleCopySample = async (connector: AffiliateApiConnector, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(connector.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-5" data-testid="admin-affiliate-apis-panel">
      {/* Header Banner */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Secret Deals — Affiliate Company APIs &amp; Referral Links
            </h2>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl">
              Your <strong>Amazon Associates India (tag=gja-21)</strong> and{' '}
              <strong>Flipkart Affiliate India (affid=manojbond · dl.flipkart.com/dl/ Mobile + Web)</strong>{' '}
              referral links are active across Secret Deals. Add, edit, pause, or delete any company API (Cuelinks, EarnKaro, Admitad, Custom) anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAddForm('cuelinks')}
            data-testid="add-affiliate-api-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#EA580C] px-4 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Company API</span>
          </button>
        </div>

        {/* Secure Secret Storage Guidance */}
        <div className="rounded-md border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-slate-700">
          <KeyRound className="h-4 w-4 text-[#EA580C] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-slate-900">
              Server-Side Secret Vault (Zero Secrets Exposed in Browser)
            </p>
            <p>
              Keep private API secrets strictly in <strong>AI Studio Settings → Secrets</strong>:
              Amazon (<code className="font-mono text-[11px] bg-white px-1 py-0.5 rounded border border-amber-200">AMAZON_CREATORS_CREDENTIAL_ID</code>,{' '}
              <code className="font-mono text-[11px] bg-white px-1 py-0.5 rounded border border-amber-200">AMAZON_CREATORS_API_SECRET</code>) &amp;
              Flipkart (<code className="font-mono text-[11px] bg-white px-1 py-0.5 rounded border border-amber-200">AFFILIATE_FLIPKART_ID</code>,{' '}
              <code className="font-mono text-[11px] bg-white px-1 py-0.5 rounded border border-amber-200">AFFILIATE_FLIPKART_TOKEN</code>).
              Public referral links (<code className="font-mono text-[11px]">tag=gja-21</code> &amp;{' '}
              <code className="font-mono text-[11px]">affid=manojbond</code>) work immediately!
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
        >
          {error}
        </div>
      )}
      {statusMsg && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-[#15803D]"
        >
          {statusMsg}
        </div>
      )}

      {/* Add / Edit Company Affiliate API Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          data-testid="affiliate-api-form"
          className="rounded-lg border border-orange-200 bg-white p-5 space-y-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                {editingId ? 'Edit Affiliate Company API' : 'Add New Company Affiliate API'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Choose a preset or enter custom affiliate API details for any Indian e-commerce partner.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              aria-label="Close affiliate form"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {!editingId && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 mr-1">Quick Presets:</span>
              {(Object.keys(PROVIDER_PRESETS) as AffiliateProviderType[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleApplyPreset(key)}
                  className={`h-7 px-2.5 rounded text-[11px] font-medium border transition-colors ${
                    form.providerType === key
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {PROVIDER_PRESETS[key].label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="aff-company-name" className="block text-[11px] font-medium text-slate-700 mb-1">
                Company / Network Name *
              </label>
              <input
                id="aff-company-name"
                type="text"
                required
                value={form.companyName}
                onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))}
                placeholder="e.g. Flipkart Affiliate India"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="aff-provider-type" className="block text-[11px] font-medium text-slate-700 mb-1">
                Provider Type
              </label>
              <select
                id="aff-provider-type"
                value={form.providerType}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    providerType: e.target.value as AffiliateProviderType,
                  }))
                }
                className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
              >
                {(Object.keys(PROVIDER_PRESETS) as AffiliateProviderType[]).map((key) => (
                  <option key={key} value={key}>
                    {PROVIDER_PRESETS[key].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="aff-linked-platform" className="block text-[11px] font-medium text-slate-700 mb-1">
                Linked Store
              </label>
              <select
                id="aff-linked-platform"
                value={form.platformId}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    platformId: e.target.value as PlatformId | 'all',
                  }))
                }
                className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
              >
                <option value="all">All Stores / Multi-Company</option>
                {NAGPUR_PLATFORMS.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="aff-partner-tag" className="block text-[11px] font-medium text-slate-700 mb-1">
                Partner / Affiliate Tag *
              </label>
              <input
                id="aff-partner-tag"
                type="text"
                required
                value={form.partnerTag}
                onChange={(e) => setForm((p) => ({ ...p, partnerTag: e.target.value }))}
                placeholder="e.g. gja-21"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="aff-param-key" className="block text-[11px] font-medium text-slate-700 mb-1">
                URL Param Key *
              </label>
              <input
                id="aff-param-key"
                type="text"
                required
                value={form.affiliateParamKey}
                onChange={(e) => setForm((p) => ({ ...p, affiliateParamKey: e.target.value }))}
                placeholder="tag / affid / ref"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="aff-app-id" className="block text-[11px] font-medium text-slate-700 mb-1">
                Application ID
              </label>
              <input
                id="aff-app-id"
                type="text"
                value={form.applicationId}
                onChange={(e) => setForm((p) => ({ ...p, applicationId: e.target.value }))}
                placeholder="e.g. gja-21.secretdeals"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="aff-app-name" className="block text-[11px] font-medium text-slate-700 mb-1">
                Application Name
              </label>
              <input
                id="aff-app-name"
                type="text"
                value={form.applicationName}
                onChange={(e) => setForm((p) => ({ ...p, applicationName: e.target.value }))}
                placeholder="SecretDeals"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="aff-api-version" className="block text-[11px] font-medium text-slate-700 mb-1">
                API Version
              </label>
              <input
                id="aff-api-version"
                type="text"
                value={form.apiVersion}
                onChange={(e) => setForm((p) => ({ ...p, apiVersion: e.target.value }))}
                placeholder="3.2"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="aff-marketplace" className="block text-[11px] font-medium text-slate-700 mb-1">
                Marketplace / Domain
              </label>
              <input
                id="aff-marketplace"
                type="text"
                value={form.marketplace}
                onChange={(e) => setForm((p) => ({ ...p, marketplace: e.target.value }))}
                placeholder="www.amazon.in"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="md:col-span-2">
              <label htmlFor="aff-link-template" className="block text-[11px] font-medium text-slate-700 mb-1">
                Affiliate Referral Link Template * (supports {'{query}'} and {'{tag}'})
              </label>
              <input
                id="aff-link-template"
                type="url"
                required
                value={form.affiliateLinkTemplate}
                onChange={(e) => setForm((p) => ({ ...p, affiliateLinkTemplate: e.target.value }))}
                placeholder="https://www.amazon.in/s?k={query}&tag={tag}"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="aff-api-base-url" className="block text-[11px] font-medium text-slate-700 mb-1">
                API Base URL (optional https://)
              </label>
              <input
                id="aff-api-base-url"
                type="url"
                value={form.apiBaseUrl}
                onChange={(e) => setForm((p) => ({ ...p, apiBaseUrl: e.target.value }))}
                placeholder="https://creatorsapi.amazon"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="aff-oauth-url" className="block text-[11px] font-medium text-slate-700 mb-1">
                OAuth Token URL (optional https://)
              </label>
              <input
                id="aff-oauth-url"
                type="url"
                value={form.oauthTokenUrl}
                onChange={(e) => setForm((p) => ({ ...p, oauthTokenUrl: e.target.value }))}
                placeholder="https://api.amazon.co.uk/auth/o2/token"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="aff-cred-env" className="block text-[11px] font-medium text-slate-700 mb-1">
                Server Credential ID Env Var Name (prefix AMAZON_CREATORS_ or AFFILIATE_)
              </label>
              <input
                id="aff-cred-env"
                type="text"
                value={form.credentialIdEnvVar}
                onChange={(e) =>
                  setForm((p) => ({ ...p, credentialIdEnvVar: e.target.value.toUpperCase() }))
                }
                placeholder="AMAZON_CREATORS_CREDENTIAL_ID"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="aff-secret-env" className="block text-[11px] font-medium text-slate-700 mb-1">
                Server Secret Env Var Name (prefix AMAZON_CREATORS_ or AFFILIATE_)
              </label>
              <input
                id="aff-secret-env"
                type="text"
                value={form.secretEnvVar}
                onChange={(e) =>
                  setForm((p) => ({ ...p, secretEnvVar: e.target.value.toUpperCase() }))
                }
                placeholder="AMAZON_CREATORS_API_SECRET"
                className="w-full h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs text-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="aff-notes" className="block text-[11px] font-medium text-slate-700 mb-1">
              Notes
            </label>
            <input
              id="aff-notes"
              type="text"
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="e.g. Primary Amazon India Associates v3.2 link"
              className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs text-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                className="h-4 w-4 accent-[#EA580C]"
              />
              <span>Active</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={form.isPrimaryFallback}
                onChange={(e) =>
                  setForm((p) => ({ ...p, isPrimaryFallback: e.target.checked }))
                }
                className="h-4 w-4 accent-[#EA580C]"
              />
              <span>Use as Primary Affiliate Referral across all product pages</span>
            </label>
          </div>

          <div className="flex items-center gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={submitting}
              data-testid="save-affiliate-api-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#EA580C] px-4 text-xs font-semibold text-white hover:bg-[#C2410C] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Saving...'
                  : editingId
                    ? 'Save API Changes'
                    : 'Save & Add Company API'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="h-9 px-3 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Configured Affiliate Company APIs List */}
      <div className="space-y-3" data-testid="affiliate-apis-list">
        {affiliateApis.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              No affiliate company APIs configured yet.
            </p>
            <p className="text-xs text-slate-500">
              Click &ldquo;Add Company API&rdquo; above to connect Amazon Associates, Flipkart Affiliate, Cuelinks, or EarnKaro.
            </p>
          </div>
        ) : (
          affiliateApis.map((api) => {
            const sampleUrl = buildConnectorAffiliateUrl(
              api,
              sampleProduct ?? 'boAt Airdopes 141 Elite ANC'
            );
            const envReady =
              (!api.credentialIdEnvVar || Boolean(api.credentialIdConfigured)) &&
              (!api.secretEnvVar || Boolean(api.secretConfigured));

            return (
              <article
                key={api.id}
                data-testid={`affiliate-api-card-${api.id}`}
                className={`rounded-lg border bg-white p-4 space-y-3 ${
                  api.active ? 'border-slate-200' : 'border-slate-200 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        {api.companyName}
                      </h3>
                      <span
                        className={`text-[11px] font-semibold ${
                          api.active ? 'text-[#15803D]' : 'text-slate-500'
                        }`}
                      >
                        {api.active ? 'Active' : 'Paused'}
                      </span>
                      {api.isPrimaryFallback && (
                        <span className="text-[11px] font-semibold text-[#EA580C]">
                          · Primary Site Referral
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 font-mono">
                      App: {api.applicationName}
                      {api.applicationId ? ` (${api.applicationId})` : ''} · Tag:{' '}
                      <strong className="text-slate-900">{api.partnerTag}</strong> · v{api.apiVersion} ·{' '}
                      {api.marketplace}
                    </p>
                    {api.notes && <p className="text-xs text-slate-500">{api.notes}</p>}
                  </div>

                  {/* Action Buttons: Test / Edit / Pause / Delete */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={testingId === api.id}
                      onClick={() => handleTestConnection(api)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${testingId === api.id ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{testingId === api.id ? 'Testing...' : 'Test API'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(api)}
                      aria-label={`Edit ${api.companyName}`}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === api.id}
                      onClick={() => handleToggleActive(api)}
                      aria-label={`${api.active ? 'Pause' : 'Activate'} ${api.companyName}`}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      {api.active ? (
                        <>
                          <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>Activate</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === api.id}
                      onClick={() => handleDelete(api)}
                      aria-label={`Delete ${api.companyName}`}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-red-600 hover:border-red-200 hover:bg-red-50 whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px] bg-slate-50/80 border border-slate-100 rounded-md p-3">
                  <div className="space-y-1">
                    <p className="text-slate-500">
                      API Endpoint:{' '}
                      <span className="font-mono text-slate-800">
                        {api.apiBaseUrl || 'Link-only affiliate referral'}
                      </span>
                    </p>
                    {api.oauthTokenUrl && (
                      <p className="text-slate-500">
                        OAuth Token URL:{' '}
                        <span className="font-mono text-slate-800">{api.oauthTokenUrl}</span>
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <ShieldCheck
                        className={`h-3.5 w-3.5 shrink-0 ${
                          envReady ? 'text-[#15803D]' : 'text-amber-600'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-medium">
                        {envReady
                          ? 'Server Secrets Connected (Ready for Live API Calls)'
                          : 'Referral Links Live · Add Server Secrets for OAuth API Sync'}
                      </span>
                    </p>
                    {(api.credentialIdEnvVar || api.secretEnvVar) && (
                      <p className="font-mono text-[10px] text-slate-500">
                        Env Vars: {api.credentialIdEnvVar || '—'} (
                        {api.credentialIdConfigured ? 'Set' : 'Missing'}) ·{' '}
                        {api.secretEnvVar || '—'} ({api.secretConfigured ? 'Set' : 'Missing'})
                      </p>
                    )}
                  </div>
                </div>

                {/* Sample Generated Affiliate URL */}
                <div className="flex items-center gap-2 text-[11px]">
                  <p className="flex-1 truncate font-mono text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200">
                    Live Affiliate Link: {sampleUrl}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopySample(api, sampleUrl)}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copiedId === api.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <a
                    href={sampleUrl}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    className="inline-flex h-8 items-center gap-1 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    <span>Test Link</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
