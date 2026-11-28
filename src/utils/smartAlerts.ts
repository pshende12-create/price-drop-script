import type { PriceAlert, SmartAlertConfig, WatchRule } from '../types/market';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface SmartAlertInput {
  enabled: boolean;
  emailEnabled: boolean;
  emailAddress: string;
  pushEnabled: boolean;
}

export interface SmartAlertValidationResult {
  valid: boolean;
  error?: string;
  normalizedEmail: string;
}

export interface SmartAlertDispatchMatch {
  alertId: string;
  productId: string;
  productName: string;
  platformId: PriceAlert['platformId'];
  newPrice: number;
  discountPercent: number;
  reason: string;
  channels: Array<'email' | 'push'>;
  emailAddress?: string;
}

export function isValidEmailAddress(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 5 || trimmed.length > 120) return false;
  return EMAIL_REGEX.test(trimmed);
}

export function validateSmartAlertConfig(
  input: SmartAlertInput
): SmartAlertValidationResult {
  const normalizedEmail = input.emailAddress.trim().toLowerCase();

  if (!input.enabled) {
    if (normalizedEmail.length > 0 && !isValidEmailAddress(normalizedEmail)) {
      return {
        valid: true,
        normalizedEmail: '',
      };
    }
    return {
      valid: true,
      normalizedEmail,
    };
  }

  if (!input.emailEnabled && !input.pushEnabled) {
    return {
      valid: false,
      error: 'Select at least one delivery channel (Email or Browser Push).',
      normalizedEmail,
    };
  }

  if (input.emailEnabled && !isValidEmailAddress(normalizedEmail)) {
    return {
      valid: false,
      error: 'Enter a valid email address for Smart Alert notifications.',
      normalizedEmail,
    };
  }

  return {
    valid: true,
    normalizedEmail,
  };
}

export function getSmartAlertChannels(
  config?: SmartAlertConfig | null
): Array<'email' | 'push'> {
  if (!config || !config.enabled) return [];
  const channels: Array<'email' | 'push'> = [];
  if (config.emailEnabled && isValidEmailAddress(config.emailAddress)) {
    channels.push('email');
  }
  if (config.pushEnabled) {
    channels.push('push');
  }
  return channels;
}

export function formatSmartAlertSummary(
  config?: SmartAlertConfig | null
): string {
  const channels = getSmartAlertChannels(config);
  if (channels.length === 0) return 'Off';
  if (channels.length === 2) return 'Email & Push';
  return channels[0] === 'email' ? 'Email' : 'Browser Push';
}

export function matchSmartAlertsForNewAlerts(
  newAlerts: PriceAlert[],
  watchRules: WatchRule[]
): SmartAlertDispatchMatch[] {
  const ruleByProductId = new Map(watchRules.map((r) => [r.productId, r]));
  const matches: SmartAlertDispatchMatch[] = [];

  for (const alert of newAlerts) {
    const rule = ruleByProductId.get(alert.productId);
    const channels = getSmartAlertChannels(rule?.smartAlert);
    if (!rule?.smartAlert || channels.length === 0) continue;

    matches.push({
      alertId: alert.id,
      productId: alert.productId,
      productName: alert.productName,
      platformId: alert.platformId,
      newPrice: alert.newPrice,
      discountPercent: alert.discountPercent,
      reason: alert.reason,
      channels,
      emailAddress: channels.includes('email')
        ? rule.smartAlert.emailAddress.trim().toLowerCase()
        : undefined,
    });
  }

  return matches;
}
