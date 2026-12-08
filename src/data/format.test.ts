import { describe, expect, it } from 'vitest';
import { discountPercent, formatLastPlayed, formatMoney, playtimeHours } from './format';

const gbp = (amountMinor: number) => ({ amountMinor, currency: 'GBP' });

describe('formatMoney', () => {
  it('formats pounds and pence', () => {
    expect(formatMoney(gbp(2799))).toBe('£27.99');
    expect(formatMoney(gbp(600))).toBe('£6.00');
  });

  it('shows zero as Free', () => {
    expect(formatMoney(gbp(0))).toBe('Free');
  });
});

describe('discountPercent', () => {
  it('rounds to a whole percentage', () => {
    expect(discountPercent(gbp(2799), gbp(3999))).toBe(30);
    expect(discountPercent(gbp(0), gbp(1999))).toBe(100);
  });

  it('returns null when not discounted', () => {
    expect(discountPercent(gbp(1999), undefined)).toBeNull();
    expect(discountPercent(gbp(1999), gbp(1999))).toBeNull();
  });
});

describe('formatLastPlayed', () => {
  const now = new Date(2026, 11, 8, 20, 0);
  const daysAgo = (d: number) => new Date(2026, 11, 8 - d, 12, 0).toISOString();

  it.each([
    [0, 'Today'],
    [1, 'Yesterday'],
    [3, '3 days ago'],
    [8, 'Last week'],
    [14, '2 weeks ago'],
    [35, 'Last month'],
    [65, '2 months ago'],
    [400, 'Last year'],
  ])('%i days ago reads "%s"', (days, label) => {
    expect(formatLastPlayed(daysAgo(days), now)).toBe(label);
  });

  it('handles never played', () => {
    expect(formatLastPlayed(null, now)).toBe('Never');
  });
});

describe('playtimeHours', () => {
  it('rounds down to whole hours', () => {
    expect(playtimeHours(5160)).toBe(86);
    expect(playtimeHours(59)).toBe(0);
  });
});
