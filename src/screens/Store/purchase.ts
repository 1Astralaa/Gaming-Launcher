import { PURCHASE_TARGETS } from '@/data/providers/registry';
import type { Offer } from '@/data/types';
import { openCheckout } from '@/platform/checkout';
import { openExternal } from '@/platform/openExternal';
import { useAppStore } from '@/state/appStore';

/**
 * Opens the store's own page for an offer so the purchase happens there:
 * in the Aether checkout window, or the browser if the user chose that in
 * Settings. If the window cannot open, the browser is used instead.
 * Aether never takes payment.
 */
export async function buyOnStore(offer: Offer): Promise<void> {
  const { webUrl } = PURCHASE_TARGETS[offer.store](offer.productId);
  if (useAppStore.getState().settings.checkoutIn === 'browser') {
    await openExternal(webUrl);
    return;
  }
  try {
    await openCheckout(offer.store, offer.productId, webUrl);
  } catch {
    await openExternal(webUrl);
  }
}
