import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  LocateFixed,
  MapPin,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import {
  getPlatformEta,
  isValidIndianPincode,
  presetToLocation,
  resolveLocationFromPincode,
  searchIndianLocations,
} from '../data/indiaLocations';
import { NAGPUR_PLATFORMS } from '../data/nagpurCatalog';
import type { IndianLocation } from '../types/market';

interface LocationModalProps {
  open: boolean;
  isWelcomePrompt?: boolean;
  currentLocation: IndianLocation;
  isDetectingGps: boolean;
  gpsError: string | null;
  onClose: () => void;
  onDetectGps: () => Promise<void>;
  onSelectLocation: (location: IndianLocation) => Promise<void>;
}

export function LocationModal({
  open,
  isWelcomePrompt = false,
  currentLocation,
  isDetectingGps,
  gpsError,
  onClose,
  onDetectGps,
  onSelectLocation,
}: LocationModalProps) {
  const [pincodeInput, setPincodeInput] = useState('');
  const [cityQuery, setCityQuery] = useState('');
  const [pinLoading, setPinLoading] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPinError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const matchingCities = useMemo(
    () => searchIndianLocations(cityQuery),
    [cityQuery]
  );

  if (!open) return null;

  const handlePincodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pincodeInput.trim();
    if (!isValidIndianPincode(cleaned)) {
      setPinError('Enter a valid 6-digit Indian PIN code (e.g. 400053, 560038, 110001).');
      return;
    }
    setPinError(null);
    setPinLoading(true);
    try {
      const res = await fetch(`/api/location/pincode/${encodeURIComponent(cleaned)}`);
      if (res.ok) {
        const resolved = (await res.json()) as IndianLocation;
        await onSelectLocation(resolved);
        setPincodeInput('');
        onClose();
        return;
      }
      const fallback = resolveLocationFromPincode(cleaned);
      if (fallback) {
        await onSelectLocation(fallback);
        setPincodeInput('');
        onClose();
      } else {
        setPinError('Unable to resolve that Indian PIN code.');
      }
    } catch {
      const fallback = resolveLocationFromPincode(cleaned);
      if (fallback) {
        await onSelectLocation(fallback);
        setPincodeInput('');
        onClose();
      } else {
        setPinError('Unable to check PIN code right now.');
      }
    } finally {
      setPinLoading(false);
    }
  };

  const serviceableSet = new Set(currentLocation.serviceablePlatforms);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-200 bg-orange-50/40">
          <div>
            {isWelcomePrompt && (
              <p className="text-[11px] font-semibold text-[#EA580C] mb-0.5">
                Namaste · Welcome to Secret Deals
              </p>
            )}
            <h2
              id="location-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              {isWelcomePrompt
                ? 'Please Share Your City for Best Local Deals'
                : 'Choose Your India Delivery Location'}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {isWelcomePrompt
                ? 'Allow GPS or pick your city / PIN code so we can show accurate local deals, instant delivery apps & exact ETAs near you.'
                : 'Auto-detect your GPS city or enter any Indian PIN code to find serviceable instant delivery apps nearby.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location selector"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* GPS Auto-Detect + Any 6-Digit PIN Lookup */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={async () => {
                await onDetectGps();
              }}
              disabled={isDetectingGps}
              data-testid="detect-gps-button"
              className="flex items-center justify-center gap-2 h-11 rounded-md bg-[#EA580C] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-65 transition-colors"
            >
              <LocateFixed
                className={`h-4 w-4 shrink-0 ${isDetectingGps ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isDetectingGps ? 'Detecting GPS Location...' : 'Detect My Current GPS Location'}
              </span>
            </button>

            <form onSubmit={handlePincodeSubmit} className="flex items-center gap-2">
              <label htmlFor="india-pincode-input" className="sr-only">
                Enter 6-digit Indian PIN code
              </label>
              <input
                id="india-pincode-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincodeInput}
                onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Any 6-digit PIN (e.g. 560001)"
                className="flex-1 h-11 rounded-md border border-slate-200 px-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              />
              <button
                type="submit"
                disabled={pinLoading}
                className="h-11 rounded-md bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                {pinLoading ? 'Checking...' : 'Check PIN'}
              </button>
            </form>
          </div>

          {(gpsError || pinError) && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {gpsError || pinError}
            </p>
          )}

          {/* Current Detected Location & Nearby Instant Delivery Coverage */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="h-4 w-4 text-[#EA580C] shrink-0" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {currentLocation.locality}, {currentLocation.city}, {currentLocation.state}{' '}
                  <span className="font-mono text-xs text-slate-500">
                    ({currentLocation.pincode})
                  </span>
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#15803D] whitespace-nowrap">
                {currentLocation.serviceablePlatforms.length} of {NAGPUR_PLATFORMS.length} apps nearby
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {NAGPUR_PLATFORMS.map((platform) => {
                const available = serviceableSet.has(platform.id);
                const eta = getPlatformEta(platform.id, currentLocation, platform.nagpurEta);
                return (
                  <div
                    key={platform.id}
                    className={`rounded-md border px-2.5 py-2 text-xs ${
                      available
                        ? 'border-emerald-200 bg-white text-slate-800'
                        : 'border-slate-200 bg-slate-100/70 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {available ? (
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-[#15803D] shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <XCircle
                          className="h-3.5 w-3.5 text-slate-400 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span className="font-medium truncate">{platform.shortName}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] truncate">
                      {available ? `ETA ${eta}` : 'Not in area'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Search Across All Indian Cities */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <label htmlFor="india-city-search" className="sr-only">
                Search Indian city, state, or PIN prefix
              </label>
              <input
                id="india-city-search"
                type="search"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Search Mumbai, Delhi, Bengaluru, Pune, Indore, Patna, Jaipur, Kochi..."
                className="w-full h-10 rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              />
            </div>

            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1"
              data-testid="india-city-list"
            >
              {matchingCities.map((preset) => {
                const isSelected =
                  currentLocation.city.toLowerCase() === preset.city.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={async () => {
                      await onSelectLocation(
                        presetToLocation(preset, { detectionSource: 'city' })
                      );
                      onClose();
                    }}
                    className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#EA580C] bg-orange-50/60'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {preset.city}{' '}
                        <span className="font-normal text-slate-500">· {preset.state}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {preset.defaultLocality} ({preset.defaultPincode})
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] font-semibold text-[#15803D] shrink-0">
                      {preset.serviceablePlatforms.length}/8 apps
                    </span>
                  </button>
                );
              })}
              {matchingCities.length === 0 && (
                <p className="col-span-full py-6 text-center text-xs text-slate-500">
                  City not in quick list? Enter your exact 6-digit Indian PIN code above to check serviceability anywhere in India.
                </p>
              )}
            </div>
          </div>
        </div>

        {isWelcomePrompt && (
          <div className="px-5 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500">
              You can change your city anytime from the top bar.
            </p>
            <button
              type="button"
              onClick={onClose}
              data-testid="skip-location-prompt-btn"
              className="inline-flex h-9 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              Continue with {currentLocation.city} for now
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
