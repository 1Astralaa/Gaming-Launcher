import type { Money } from './types';

const moneyFormatters = new Map<string, Intl.NumberFormat>();

/** Formats an amount for display. Zero reads "Free" unless `zero` is "amount". */
export function formatMoney(
  money: Money,
  options: { zero?: 'free' | 'amount'; locale?: string } = {},
): string {
  const { zero = 'free', locale = 'en-GB' } = options;
  if (money.amountMinor === 0 && zero === 'free') return 'Free';
  const key = `${locale}|${money.currency}`;
  let formatter = moneyFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { style: 'currency', currency: money.currency });
    moneyFormatters.set(key, formatter);
  }
  return formatter.format(money.amountMinor / 100);
}

/** Discount as a whole percentage, or null when not on sale. */
export function discountPercent(price: Money, regularPrice: Money | undefined): number | null {
  if (!regularPrice || regularPrice.amountMinor <= price.amountMinor || regularPrice.amountMinor === 0) {
    return null;
  }
  return Math.round((1 - price.amountMinor / regularPrice.amountMinor) * 100);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "Today", "Yesterday", "3 days ago", "Last week", "2 weeks ago", "Last month",
 * "2 months ago" and so on, matching the prototype's wording.
 */
export function formatLastPlayed(iso: string | null, now: Date = new Date()): string {
  if (iso === null) return 'Never';
  const then = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const days = Math.max(0, Math.round((startOfToday - startOfThen) / DAY_MS));

  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 14) return 'Last week';
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 60) return 'Last month';
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  const years = Math.floor(days / 365);
  return years === 1 ? 'Last year' : `${years} years ago`;
}

/** Whole hours, rounded down, for "86 h" style labels. */
export function playtimeHours(minutes: number): number {
  return Math.floor(minutes / 60);
}
