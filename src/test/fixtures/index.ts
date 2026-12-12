import { createCatalog } from '@/data/catalog';
import type { ProviderMap } from '@/data/providers/registry';
import type { CatalogStore, StoreDetails, StoreListing, StorefrontBridge } from '@/platform/storefront';
import epicData from './epic.json';
import { FixtureProvider, type FixtureProviderOptions } from './FixtureProvider';
import { fixtureStoreSchema } from './fixtureSchema';
import gogData from './gog.json';
import itchData from './itch.json';
import steamData from './steam.json';
import xboxData from './xbox.json';

/**
 * Test data: every store connected with a fixture library (8 games, two of
 * them owned on two stores), and Steam and GOG catalogs answering as the
 * shell's storefront commands would.
 */
export function createFixtureProviders(options: FixtureProviderOptions = {}): ProviderMap {
  return {
    steam: new FixtureProvider('steam', steamData, options),
    epic: new FixtureProvider('epic', epicData, options),
    // itch.io has no achievement system.
    itch: new FixtureProvider('itch', itchData, { ...options, capabilities: { achievements: false } }),
    xbox: new FixtureProvider('xbox', xboxData, options),
    gog: new FixtureProvider('gog', gogData, options),
  };
}

const CATALOGS = {
  steam: fixtureStoreSchema.parse(steamData),
  gog: fixtureStoreSchema.parse(gogData),
};

function listing(store: CatalogStore, productId: string): StoreDetails | null {
  const data = CATALOGS[store];
  const o = data.catalog.find((c) => c.productId === productId);
  if (!o) return null;
  const details: StoreDetails = {
    productId: o.productId,
    title: o.title,
    coverUrl: null,
    genres: o.genre ? [o.genre] : [],
    price: {
      finalMinor: o.pricePence,
      initialMinor: o.regularPricePence ?? o.pricePence,
      currency: data.currency,
    },
    description: o.description ?? '',
    trailer: o.trailer ? { sources: o.trailer.sources, posterUrl: o.trailer.posterUrl ?? null } : null,
  };
  return details;
}

function listings(store: CatalogStore): StoreListing[] {
  return CATALOGS[store].catalog.flatMap((o) => {
    const found = listing(store, o.productId);
    if (!found) return [];
    return [
      {
        productId: found.productId,
        title: found.title,
        coverUrl: found.coverUrl,
        genres: found.genres,
        price: found.price,
      },
    ];
  });
}

/** Storefront answers from the fixtures' catalogs. Search matches titles containing the query. */
export function createFixtureStorefront(): StorefrontBridge {
  return {
    available: () => true,
    featured: (store) => Promise.resolve(listings(store)),
    search: (store, query) =>
      Promise.resolve(listings(store).filter((l) => l.title.toLowerCase().includes(query.toLowerCase()))),
    details: (store, productId) => Promise.resolve(store === 'steam' ? listing(store, productId) : null),
  };
}

/** The storefront the app's fixture catalog reads, so tests can make a store fail. */
export const fixtureStorefront = createFixtureStorefront();

export function createFixtureCatalog(storefront: StorefrontBridge = createFixtureStorefront()) {
  return createCatalog(storefront);
}
