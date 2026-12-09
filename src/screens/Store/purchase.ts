import { providers } from '@/data';
import type { Offer } from '@/data/types';
import { openExternal } from '@/platform/openExternal';

/**
 * Opens the store's own page for an offer so the purchase happens there.
 * Nexus never takes payment. (Planned: the same page in a Nexus window.)
 */
export function buyOnStore(offer: Offer): Promise<void> {
  return openExternal(providers[offer.store].getPurchaseTarget(offer.productId).webUrl);
}
