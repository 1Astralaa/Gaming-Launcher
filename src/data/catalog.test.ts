import { describe, expect, it, vi } from 'vitest';
import type { StoreListing, StorefrontBridge } from '@/platform/storefront';
import { createFixtureCatalog } from '@/test/fixtures';
import { createCatalog, toOffer } from './catalog';

const PORTAL: StoreListing = {
  productId: '620',
  title: 'Portal 2',
  coverUrl: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/620/header.jpg',
  genres: ['Puzzle'],
  price: { finalMinor: 79, initialMinor: 799, currency: 'GBP' },
};

function bridge(overrides: Partial<StorefrontBridge> = {}): StorefrontBridge {
  return {
    available: () => true,
    featured: vi.fn(() => Promise.resolve([])),
    search: vi.fn(() => Promise.resolve([])),
    details: vi.fn(() => Promise.resolve(null)),
    ...overrides,
  };
}

describe('toOffer', () => {
  it('maps a listing with a sale', () => {
    expect(toOffer('steam', PORTAL)).toMatchObject({
      id: 'steam:620',
      canonicalId: 'portal-2',
      genre: 'Puzzle',
      art: { coverUrl: PORTAL.coverUrl },
      price: { amountMinor: 79, currency: 'GBP' },
      regularPrice: { amountMinor: 799, currency: 'GBP' },
    });
  });

  it('leaves out games with no price', () => {
    expect(toOffer('gog', { ...PORTAL, price: null })).toBeNull();
  });
});

describe('catalog', () => {
  it('marks the first Steam sale as featured', async () => {
    const { items } = await createFixtureCatalog().featured();
    expect(items.filter((o) => o.featured).map((o) => o.title)).toEqual(['Ember Atlas']);
    expect(new Set(items.map((o) => o.store))).toEqual(new Set(['steam', 'gog']));
  });

  it('compares one title across Steam and GOG, cheapest first, ignoring other matches', async () => {
    const { items } = await createFixtureCatalog().compare('Ember Atlas');
    expect(items.map((o) => [o.store, o.price.amountMinor])).toEqual([
      ['steam', 2799],
      ['gog', 2849],
    ]);
  });

  it('reads a free Steam game’s price from its store page', async () => {
    const free = { ...PORTAL, productId: '730', title: 'Counter-Strike 2', price: null };
    const catalog = createCatalog(
      bridge({
        search: (store) => Promise.resolve(store === 'steam' ? [free] : []),
        details: () =>
          Promise.resolve({
            ...free,
            price: { finalMinor: 0, initialMinor: 0, currency: '' },
            description: '',
            trailer: null,
          }),
      }),
    );
    const { items } = await catalog.compare('Counter-Strike 2');
    expect(items).toHaveLength(1);
    expect(items[0]?.price.amountMinor).toBe(0);
  });

  it('keeps one store’s results when the other fails', async () => {
    const catalog = createCatalog(
      bridge({
        search: (store) => (store === 'gog' ? Promise.reject(new Error('down')) : Promise.resolve([PORTAL])),
      }),
    );
    const { items, failures } = await catalog.search('portal');
    expect(items.map((o) => o.id)).toEqual(['steam:620']);
    expect(failures.map((f) => f.store)).toEqual(['gog']);
  });

  it('gets details only from Steam store pages', async () => {
    const b = bridge({
      details: vi.fn(() =>
        Promise.resolve({
          ...PORTAL,
          description: 'Think with portals.',
          trailer: {
            sources: [{ url: 'https://video.akamai.steamstatic.com/a.webm', type: 'video/webm' }],
            posterUrl: null,
          },
        }),
      ),
    });
    const catalog = createCatalog(b);
    expect(await catalog.details({ store: 'steam', productId: '620' })).toEqual({
      description: 'Think with portals.',
      genre: 'Puzzle',
      trailer: { sources: [{ url: 'https://video.akamai.steamstatic.com/a.webm', type: 'video/webm' }] },
    });
    expect(await catalog.details({ store: 'gog', productId: 'portal' })).toBeNull();
    expect(b.details).toHaveBeenCalledTimes(1);
  });
});
