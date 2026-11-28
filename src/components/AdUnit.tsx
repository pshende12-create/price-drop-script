import { useEffect, useRef } from 'react';
import type { AdPlacement, AdSenseConfig, AdSlotConfig } from '../types/market';
import { isValidAdSlotId, isValidPublisherId } from '../utils/monetization';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

const SCRIPT_ID = 'orangedrop-adsense-loader';

export function ensureAdSenseScriptLoaded(publisherId: string): void {
  if (typeof document === 'undefined') return;
  const trimmed = publisherId.trim();
  if (!trimmed || !isValidPublisherId(trimmed)) return;

  const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  const expectedSrc = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(trimmed)}`;
  if (existing) {
    if (existing.src === expectedSrc) return;
    existing.remove();
  }

  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = expectedSrc;
  document.head.appendChild(script);
}

interface AdUnitProps {
  adsense: AdSenseConfig;
  placement: AdPlacement;
  slotIndex?: number;
  compact?: boolean;
  onConfigureAds?: () => void;
}

const PLACEMENT_DIMENSIONS: Record<AdPlacement, string> = {
  top_banner: 'min-h-[90px]',
  mid_feed: 'min-h-[96px]',
  sidebar_unit: 'min-h-[180px]',
  drawer_unit: 'min-h-[140px]',
  bottom_banner: 'min-h-[96px]',
};

function LiveAdSenseIns({
  publisherId,
  slot,
}: {
  publisherId: string;
  slot: AdSlotConfig;
}) {
  const pushedRef = useRef(false);

  useEffect(() => {
    ensureAdSenseScriptLoaded(publisherId);
    if (pushedRef.current) return;
    pushedRef.current = true;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // AdSense script may be blocked by adblockers or preview sandbox
    }
  }, [publisherId, slot.slotId]);

  return (
    <ins
      className="adsbygoogle block w-full"
      style={{ display: 'block' }}
      data-ad-client={publisherId}
      data-ad-slot={slot.slotId}
      data-ad-format={slot.format}
      data-full-width-responsive="true"
    />
  );
}

export function AdUnit({
  adsense,
  placement,
  slotIndex = 0,
  compact = false,
  onConfigureAds,
}: AdUnitProps) {
  if (!adsense.adsEnabled) return null;

  const matchingSlots = adsense.slots.filter(
    (s) => s.placement === placement && s.enabled
  );
  if (matchingSlots.length === 0) return null;

  const slot = matchingSlots[slotIndex % matchingSlots.length];
  const hasValidPub =
    adsense.publisherId.trim().length > 0 &&
    isValidPublisherId(adsense.publisherId);
  const hasValidSlot =
    slot.slotId.trim().length > 0 && isValidAdSlotId(slot.slotId);
  const isLiveReady = hasValidPub && hasValidSlot;

  if (!isLiveReady && !adsense.showPlaceholders) {
    return null;
  }

  return (
    <aside
      aria-label={`Advertisement — ${slot.name}`}
      data-testid={`ad-unit-${placement}`}
      className={`rounded-lg border border-slate-200 bg-white overflow-hidden ${
        compact ? 'p-3' : 'px-4 py-3'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mb-2">
        <span className="font-medium text-slate-500 truncate">
          Advertisement <span aria-hidden="true">·</span> {slot.name}
        </span>
        {!compact && (
          <span className="truncate max-w-[200px]">{slot.cpcTopic}</span>
        )}
      </div>

      {isLiveReady ? (
        <div className={`${PLACEMENT_DIMENSIONS[placement]} w-full`}>
          <LiveAdSenseIns publisherId={adsense.publisherId.trim()} slot={slot} />
        </div>
      ) : (
        <div
          className={`${compact ? 'min-h-[140px]' : PLACEMENT_DIMENSIONS[placement]} flex ${
            compact
              ? 'flex-col items-start justify-between gap-2.5 px-3 py-3 text-left'
              : 'flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 text-center sm:text-left'
          } rounded-md border border-dashed border-slate-200 bg-[#F8F9FA]`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-800 leading-snug">
              Google AdSense Slot Ready ({slot.format})
            </p>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              High-CPC placement for {slot.cpcTopic || 'shopping & cashback offers'}.
              {hasValidPub
                ? ' Add a Slot ID in Admin to activate.'
                : ' Add your Publisher ID (ca-pub-...) & Slot ID in Admin.'}
            </p>
          </div>
          {onConfigureAds && (
            <button
              type="button"
              onClick={onConfigureAds}
              className={`h-8 px-3 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                compact ? 'w-full text-center' : ''
              }`}
            >
              Configure in Admin
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
