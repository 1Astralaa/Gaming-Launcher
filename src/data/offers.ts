import { discountPercent } from './format';
import type { Money, Offer } from './types';

/** One offer per game, keeping the cheapest. Used for the "All stores" grid. */
export function cheapestPerGame(offers: readonly Offer[]): Offer[] {
  const best = new Map<string, Offer>();
  for (const offer of offers) {
    const current = best.get(offer.canonicalId);
    if (!current || offer.price.amountMinor < current.price.amountMinor) best.set(offer.canonicalId, offer);
  }
  // Keep the catalog order of first appearance.
  const seen = new Set<string>();
  return offers.flatMap((o) => {
    if (seen.has(o.canonicalId)) return [];
    seen.add(o.canonicalId);
    const chosen = best.get(o.canonicalId);
    return chosen ? [chosen] : [];
  });
}

/** Label for the tag on an offer: "Game Pass", "Free", "-30%", or null. */
export function offerTag(offer: Offer): string | null {
  if (offer.inSubscription) return 'Game Pass';
  const percent = discountPercent(offer.price, offer.regularPrice);
  if (percent === null) return null;
  return offer.price.amountMinor === 0 ? 'Free' : `-${percent}%`;
}

/** Totals per currency, so a mixed-currency cart never adds pounds to dollars. */
export function cartTotals(offers: readonly Offer[]): Money[] {
  const totals = new Map<string, number>();
  for (const o of offers) {
    totals.set(o.price.currency, (totals.get(o.price.currency) ?? 0) + o.price.amountMinor);
  }
  if (totals.size === 0) return [{ amountMinor: 0, currency: 'GBP' }];
  return [...totals].map(([currency, amountMinor]) => ({ currency, amountMinor }));
}
