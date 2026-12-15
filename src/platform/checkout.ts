import { invoke, isTauri } from '@tauri-apps/api/core';
import type { StoreId } from '@/data/types';
import { openExternal } from './openExternal';

/** Whether Buy can use the checkout window (only the desktop app has one). */
export function hasCheckoutWindow(): boolean {
  return isTauri();
}

/** Error with a message written for the user. */
export class CheckoutError extends Error {}

/**
 * Opens a store's page for a game in the Aether checkout window, where the user
 * signs in and pays on the store's own site. The shell builds the link from
 * the product id; the window has no access to the app. Outside the desktop
 * app the page opens in a new browser tab instead.
 */
export async function openCheckout(store: StoreId, productId: string, webUrl: string): Promise<void> {
  if (!isTauri()) {
    await openExternal(webUrl);
    return;
  }
  try {
    await invoke('open_checkout', { store, productId });
  } catch (error) {
    // The shell rejects with a plain message written for the user.
    throw new CheckoutError(typeof error === 'string' ? error : 'The store window could not open.');
  }
}
