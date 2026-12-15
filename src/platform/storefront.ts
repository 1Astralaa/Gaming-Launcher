import { invoke, isTauri } from '@tauri-apps/api/core';
import { z } from 'zod';
import type { StoreId } from '@/data/types';
import { openExternal } from './openExternal';

/**
 * Bridge to the desktop shell's store catalog reader (Steam's store API and
 * GOG's catalog API). The shell makes the requests: neither store accepts
 * them from another site's page.
 */

const priceSchema = z.object({
  finalMinor: z.number().int().nonnegative(),
  initialMinor: z.number().int().nonnegative(),
  currency: z.string(),
});

const listingSchema = z.object({
  productId: z.string().min(1),
  title: z.string().min(1),
  coverUrl: z.url({ protocol: /^https$/ }).nullable(),
  genres: z.array(z.string()),
  price: priceSchema.nullable(),
});

const detailsSchema = listingSchema.extend({
  description: z.string(),
  trailer: z
    .object({
      sources: z.array(z.object({ url: z.url({ protocol: /^https$/ }), type: z.string() })).min(1),
      posterUrl: z.url({ protocol: /^https$/ }).nullable(),
    })
    .nullable(),
});

export type StoreListing = z.infer<typeof listingSchema>;
export type StoreDetails = z.infer<typeof detailsSchema>;

/** Stores whose catalog Aether can read. */
export type CatalogStore = Extract<StoreId, 'steam' | 'gog'>;

/** Error with a message written for the user. */
export class StorefrontError extends Error {}

/** Whether catalogs can be read here (only the desktop app has the shell). */
export function hasStorefront(): boolean {
  return isTauri();
}

/**
 * Two-letter country for prices, from the system language ("en-GB" gives GB).
 * Steam and GOG price in that country's currency.
 */
export function storeCountry(languages: readonly string[] = navigator.languages): string {
  for (const tag of languages) {
    try {
      const region = new Intl.Locale(tag).maximize().region;
      if (region && /^[A-Z]{2}$/.test(region)) return region;
    } catch {
      // Not a valid language tag; try the next one.
    }
  }
  return 'US';
}

async function call(command: string, args: Record<string, string>): Promise<unknown> {
  if (!isTauri()) throw new StorefrontError('The Store lists games in the Aether desktop app.');
  try {
    return await invoke(command, args);
  } catch (error) {
    throw new StorefrontError(typeof error === 'string' ? error : 'The store could not be reached.');
  }
}

export async function storeFeatured(store: CatalogStore): Promise<StoreListing[]> {
  return z.array(listingSchema).parse(await call('store_featured', { store, country: storeCountry() }));
}

export async function storeSearch(store: CatalogStore, query: string): Promise<StoreListing[]> {
  return z.array(listingSchema).parse(await call('store_search', { store, query, country: storeCountry() }));
}

/** Store page details (Steam only; GOG answers null). */
export async function storeDetails(store: CatalogStore, productId: string): Promise<StoreDetails | null> {
  return detailsSchema
    .nullable()
    .parse(await call('store_details', { store, productId, country: storeCountry() }));
}

const SEARCH_PAGES: Readonly<Record<StoreId, (q: string) => string>> = {
  steam: (q) =>
    q
      ? `https://store.steampowered.com/search/?term=${encodeURIComponent(q)}`
      : 'https://store.steampowered.com/',
  epic: (q) =>
    q ? `https://store.epicgames.com/browse?q=${encodeURIComponent(q)}` : 'https://store.epicgames.com/',
  gog: (q) => `https://www.gog.com/en/games${q ? `?query=${encodeURIComponent(q)}` : ''}`,
  itch: (q) => (q ? `https://itch.io/search?q=${encodeURIComponent(q)}` : 'https://itch.io/games'),
  xbox: (q) =>
    q
      ? `https://www.xbox.com/search/results/games?q=${encodeURIComponent(q)}`
      : 'https://www.xbox.com/games/all-games',
};

/** The store's own search page, the same one the shell builds for the Aether window. */
export function storeSearchUrl(store: StoreId, query: string): string {
  return SEARCH_PAGES[store](query.trim());
}

/**
 * Opens the store's own search in the Aether store window, or the browser
 * when asked to (or outside the desktop app, or if the window fails).
 */
export async function openStoreSearch(store: StoreId, query: string, inBrowser: boolean): Promise<void> {
  const url = storeSearchUrl(store, query);
  if (inBrowser || !isTauri()) {
    await openExternal(url);
    return;
  }
  try {
    await invoke('open_store_search', { store, query: query.trim() });
  } catch {
    await openExternal(url);
  }
}

/** The functions the catalog needs, so tests can pass recorded listings. */
export interface StorefrontBridge {
  available: () => boolean;
  featured: (store: CatalogStore) => Promise<StoreListing[]>;
  search: (store: CatalogStore, query: string) => Promise<StoreListing[]>;
  details: (store: CatalogStore, productId: string) => Promise<StoreDetails | null>;
}

export const storefrontBridge: StorefrontBridge = {
  available: hasStorefront,
  featured: storeFeatured,
  search: storeSearch,
  details: storeDetails,
};
