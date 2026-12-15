import type { CatalogStore, StoreDetails, StoreListing, StorefrontBridge } from '@/platform/storefront';
import { LOCAL_ART_COLOR, slugify } from './installed';
import type { Loaded, StoreFailure } from './library';
import type { Offer, Trailer } from './types';

/** Stores whose catalogs and prices Aether reads. The others get a link to their own search. */
export const CATALOG_STORES: readonly CatalogStore[] = ['steam', 'gog'];

/** What a store page adds to a listing. */
export interface OfferDetails {
  description: string;
  genre: string;
  trailer?: Trailer;
}

/** A listing as an Offer, or null when the store shows no price (not released, or not sold here). */
export function toOffer(store: CatalogStore, listing: StoreListing): Offer | null {
  if (!listing.price) return null;
  const { finalMinor, initialMinor, currency } = listing.price;
  const offer: Offer = {
    id: `${store}:${listing.productId}`,
    store,
    productId: listing.productId,
    canonicalId: slugify(listing.title) || `${store}-${listing.productId}`,
    title: listing.title,
    genre: listing.genres[0] ?? '',
    art: { placeholderColor: LOCAL_ART_COLOR },
    price: { amountMinor: finalMinor, currency },
    inSubscription: false,
    featured: false,
  };
  if (listing.coverUrl) offer.art.coverUrl = listing.coverUrl;
  if (initialMinor > finalMinor) offer.regularPrice = { amountMinor: initialMinor, currency };
  return offer;
}

function toDetails(details: StoreDetails): OfferDetails {
  const result: OfferDetails = { description: details.description, genre: details.genres[0] ?? '' };
  if (details.trailer) {
    result.trailer = { sources: details.trailer.sources };
    if (details.trailer.posterUrl) result.trailer.posterUrl = details.trailer.posterUrl;
  }
  return result;
}

/** Runs one request per store; a failing store does not hide the others. */
async function perStore<T>(load: (store: CatalogStore) => Promise<T[]>): Promise<Loaded<T>> {
  const results = await Promise.allSettled(CATALOG_STORES.map(load));
  const items: T[] = [];
  const failures: StoreFailure[] = [];
  results.forEach((r, i) => {
    const store = CATALOG_STORES[i];
    if (store === undefined) return;
    if (r.status === 'fulfilled') items.push(...r.value);
    else failures.push({ store, error: r.reason });
  });
  return { items, failures };
}

const offersOf = (store: CatalogStore, listings: StoreListing[]) =>
  listings.flatMap((l) => {
    const offer = toOffer(store, l);
    return offer ? [offer] : [];
  });

export interface CatalogService {
  /** False where catalogs cannot be read (outside the desktop app). */
  available: () => boolean;
  /** Featured and trending games. The first Steam sale (else the first game) is marked featured. */
  featured: () => Promise<Loaded<Offer>>;
  search: (query: string) => Promise<Loaded<Offer>>;
  /** Every catalog store's offer for a game title, cheapest first. */
  compare: (title: string) => Promise<Loaded<Offer>>;
  /** Description, genre and trailer from the store page (Steam), or null. */
  details: (offer: Pick<Offer, 'store' | 'productId'>) => Promise<OfferDetails | null>;
}

export function createCatalog(bridge: StorefrontBridge): CatalogService {
  return {
    available: () => bridge.available(),

    async featured() {
      const loaded = await perStore(async (s) => offersOf(s, await bridge.featured(s)));
      const lead =
        loaded.items.find((o) => o.store === 'steam' && o.regularPrice !== undefined) ?? loaded.items[0];
      return { ...loaded, items: loaded.items.map((o) => (o === lead ? { ...o, featured: true } : o)) };
    },

    async search(query) {
      return perStore(async (s) => offersOf(s, await bridge.search(s, query)));
    },

    async compare(title) {
      const wanted = slugify(title);
      const loaded = await perStore(async (store) => {
        const match = (await bridge.search(store, title)).find((l) => slugify(l.title) === wanted);
        if (!match) return [];
        // Steam search leaves out prices of free games; the store page has them.
        if (!match.price && store === 'steam') {
          const page = await bridge.details(store, match.productId);
          const offer = page ? toOffer(store, { ...match, price: page.price }) : null;
          return offer ? [offer] : [];
        }
        const offer = toOffer(store, match);
        return offer ? [offer] : [];
      });
      return {
        ...loaded,
        items: [...loaded.items].sort((a, b) => a.price.amountMinor - b.price.amountMinor),
      };
    },

    async details(offer) {
      if (offer.store !== 'steam') return null;
      const page = await bridge.details(offer.store, offer.productId);
      return page ? toDetails(page) : null;
    },
  };
}
