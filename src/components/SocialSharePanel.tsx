import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  MessageCircle,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { PLATFORM_BY_ID } from '../data/nagpurCatalog';
import type {
  CouponOffer,
  MonetizationConfig,
  Product,
} from '../types/market';
import {
  buildProductSharePayload,
  buildSocialShareTargets,
} from '../utils/socialShare';
import { formatINR } from '../utils/pricing';

interface SocialSharePanelProps {
  product: Product;
  monetization: MonetizationConfig;
  coupons: CouponOffer[];
  compact?: boolean;
  onClose?: () => void;
}

export function SocialSharePanel({
  product,
  monetization,
  coupons,
  compact = false,
  onClose,
}: SocialSharePanelProps) {
  const platform = PLATFORM_BY_ID[product.platformId];

  const payload = useMemo(
    () =>
      buildProductSharePayload(
        product,
        platform.name,
        monetization,
        coupons
      ),
    [product, platform.name, monetization, coupons]
  );

  const [draftMessage, setDraftMessage] = useState(payload.message);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nativeShareStatus, setNativeShareStatus] = useState<string | null>(null);

  useEffect(() => {
    setDraftMessage(payload.message);
    setCopiedMessage(false);
    setCopiedLink(false);
    setNativeShareStatus(null);
  }, [payload.message]);

  const targets = useMemo(
    () => buildSocialShareTargets(draftMessage, payload.affiliateUrl),
    [draftMessage, payload.affiliateUrl]
  );

  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(draftMessage);
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2400);
    } catch {
      setCopiedMessage(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(payload.affiliateUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleNativeShare = async () => {
    if (!supportsNativeShare) return;
    try {
      await navigator.share({
        title: `${payload.productName} (${payload.discountPercent}% OFF)`,
        text: draftMessage,
        url: payload.affiliateUrl,
      });
      setNativeShareStatus('Shared via device sheet.');
    } catch {
      // User cancelled native share sheet
    }
  };

  const textareaId = `share-message-${product.id}${compact ? '-drawer' : '-modal'}`;

  return (
    <div
      data-testid={compact ? 'drawer-share-panel' : 'modal-share-panel'}
      className={
        compact
          ? 'rounded-lg border border-orange-200 bg-orange-50/45 p-3.5 space-y-3'
          : 'space-y-4'
      }
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
            <Share2 className="h-3.5 w-3.5 text-[#EA580C] shrink-0" aria-hidden="true" />
            <span>Share Deal with Affiliate Link</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-600 truncate">
            {payload.productName} <span aria-hidden="true">·</span>{' '}
            <span className="font-mono font-semibold text-[#15803D]">
              -{payload.discountPercent}% OFF
            </span>{' '}
            <span aria-hidden="true">·</span>{' '}
            <span className="font-mono font-semibold text-slate-900">
              {formatINR(payload.currentPrice)}
            </span>
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share panel"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Pre-filled editable share message */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={textareaId}
            className="text-[11px] font-medium text-slate-600"
          >
            Pre-filled share message
          </label>
          <span className="font-mono text-[11px] text-slate-500 truncate max-w-[220px]">
            Tracking: {payload.trackingLabel}
          </span>
        </div>
        <textarea
          id={textareaId}
          rows={compact ? 3 : 4}
          value={draftMessage}
          onChange={(e) => setDraftMessage(e.target.value)}
          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
        />
      </div>

      {/* Affiliate Tracking Link Preview + 1-click Copy Link */}
      <div className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Link2 className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <p
            data-testid="share-affiliate-url"
            className="font-mono text-[11px] text-slate-700 truncate"
            title={payload.affiliateUrl}
          >
            {payload.affiliateUrl}
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopyLink}
          aria-label={`Copy affiliate tracking link for ${product.name}`}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
        >
          {copiedLink ? (
            <>
              <Check className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
              <span>Link Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy Link</span>
            </>
          )}
        </button>
      </div>

      {/* Primary Copy Message + Social Share Platform Intents */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyMessage}
            data-testid="copy-share-message-btn"
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          >
            {copiedMessage ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>Message Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Share Message</span>
              </>
            )}
          </button>

          {supportsNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Device Share</span>
            </button>
          )}
        </div>

        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          role="group"
          aria-label="Share on social platforms"
        >
          {targets.map((target) => {
            const buttonStyle =
              target.id === 'whatsapp'
                ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900 hover:bg-emerald-100'
                : target.id === 'telegram'
                  ? 'border-sky-200 bg-sky-50/80 text-sky-900 hover:bg-sky-100'
                  : target.id === 'x'
                    ? 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                    : 'border-blue-200 bg-blue-50/80 text-blue-900 hover:bg-blue-100';

            return (
              <a
                key={target.id}
                href={target.href}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`share-target-${target.id}`}
                aria-label={`Share ${product.name} on ${target.label}`}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${buttonStyle}`}
              >
                {target.id === 'whatsapp' ? (
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : target.id === 'telegram' ? (
                  <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span>{target.label}</span>
              </a>
            );
          })}
        </div>

        {nativeShareStatus && (
          <p className="text-[11px] font-medium text-[#15803D]" role="status">
            {nativeShareStatus}
          </p>
        )}
      </div>
    </div>
  );
}

interface SocialShareModalProps {
  product: Product | null;
  monetization: MonetizationConfig;
  coupons: CouponOffer[];
  onClose: () => void;
}

export function SocialShareModal({
  product,
  monetization,
  coupons,
  onClose,
}: SocialShareModalProps) {
  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${product.name} deal`}
      data-testid="social-share-modal"
    >
      <div
        className="fixed inset-0 bg-slate-900/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
        <SocialSharePanel
          product={product}
          monetization={monetization}
          coupons={coupons}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
