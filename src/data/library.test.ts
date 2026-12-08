import { describe, expect, it } from 'vitest';
import {
  compareOffers,
  emptyBecauseOfFailures,
  filterByStore,
  libraryStats,
  loadCatalog,
  loadLibrary,
  sortGames,
} from './library';
import { createProviders, type ProviderMap } from './providers/registry';
import { ProviderError } from './providers/StoreProvider';
import { STORE_IDS } from './types';

const now = () => new Date('2026-12-08T12:00:00Z');
const providers = createProviders({ now });

function withFailingStore(store: 'epic'): ProviderMap {
  const base = createProviders({ now });
  const failing = Object.create(base[store]) as (typeof base)[typeof store];
  failing.getLibrary = () => Promise.reject(new ProviderError(store, 'Service unavailable'));
  return { ...base, [store]: failing };
}

describe('loadLibrary', () => {
  it('combines games from the requested stores only', async () => {
    const { items, failures } = await loadLibrary(providers, ['steam', 'gog']);
    expect(failures).toEqual([]);
    expect(items.map((g) => g.title).sort()).toEqual(['Hollow Tide', 'Lantern Keep', 'Moss & Mortar']);
  });

  it('keeps other stores when one fails', async () => {
    const { items, failures } = await loadLibrary(withFailingStore('epic'), STORE_IDS);
    expect(items).toHaveLength(6);
    expect(failures).toHaveLength(1);
    expect(failures[0]?.store).toBe('epic');
  });
});

describe('sortGames', () => {
  it('sorts by most recently played, never-played last', async () => {
    const { items } = await loadLibrary(providers, STORE_IDS);
    const [first] = items;
    if (!first) throw new Error('fixture library is empty');
    const neverPlayed = { ...first, id: 'x:never', title: 'Unplayed', lastPlayedAt: null };
    const sorted = sortGames([neverPlayed, ...items], 'recent').map((g) => g.title);
    expect(sorted.slice(0, 4)).toEqual([
      'Hollow Tide',
      'Starfall Couriers',
      'Moss & Mortar',
      'Pixel Pilgrim',
    ]);
    expect(sorted.at(-1)).toBe('Unplayed');
  });

  it('sorts by play time and alphabetically', async () => {
    const { items } = await loadLibrary(providers, STORE_IDS);
    expect(sortGames(items, 'playtime')[0]?.title).toBe('Moss & Mortar');
    expect(sortGames(items, 'alpha').map((g) => g.title)).toEqual([
      'Driftwake',
      'Hollow Tide',
      'Iron Verge',
      'Lantern Keep',
      'Moss & Mortar',
      'Pixel Pilgrim',
      'Quiet Orbit',
      'Starfall Couriers',
    ]);
  });

  it('does not mutate its input', async () => {
    const { items } = await loadLibrary(providers, STORE_IDS);
    const before = items.map((g) => g.id);
    sortGames(items, 'alpha');
    expect(items.map((g) => g.id)).toEqual(before);
  });
});

describe('filterByStore', () => {
  it('returns everything for "all" and matching items otherwise', async () => {
    const { items } = await loadLibrary(providers, STORE_IDS);
    expect(filterByStore(items, 'all')).toHaveLength(8);
    expect(filterByStore(items, 'itch').map((g) => g.title)).toEqual(['Pixel Pilgrim', 'Quiet Orbit']);
  });
});

describe('compareOffers', () => {
  it('lists every store selling the game, cheapest first', async () => {
    const { items } = await compareOffers(providers, STORE_IDS, 'ember-atlas');
    expect(items.map((o) => [o.store, o.price.amountMinor])).toEqual([
      ['steam', 2799],
      ['gog', 2849],
      ['epic', 2999],
      ['xbox', 3999],
    ]);
  });

  it('returns nothing for an unknown game', async () => {
    expect((await compareOffers(providers, STORE_IDS, 'missing')).items).toEqual([]);
  });
});

describe('loadCatalog', () => {
  it('loads every store catalog', async () => {
    const { items } = await loadCatalog(providers, STORE_IDS);
    expect(new Set(items.map((o) => o.store))).toEqual(new Set(STORE_IDS));
  });
});

describe('libraryStats', () => {
  it('totals games, play time, achievements and perfect games', async () => {
    const { items } = await loadLibrary(providers, STORE_IDS);
    expect(libraryStats(items)).toEqual({
      games: 8,
      playtimeMinutes: 341 * 60,
      achievementsUnlocked: 161,
      perfectGames: 1,
    });
  });

  it('does not count games without achievements as perfect', () => {
    expect(libraryStats([]).perfectGames).toBe(0);
  });
});

describe('emptyBecauseOfFailures', () => {
  const failures = [{ store: 'epic' as const, error: new Error('down') }];

  it('blames a failed store only when it is the one being shown', () => {
    expect(emptyBecauseOfFailures({ items: [], failures }, 'epic', STORE_IDS)).toBe(true);
    expect(emptyBecauseOfFailures({ items: [], failures }, 'gog', STORE_IDS)).toBe(false);
  });

  it('blames failures under "All" only when every requested store failed', () => {
    expect(emptyBecauseOfFailures({ items: [], failures }, 'all', STORE_IDS)).toBe(false);
    expect(emptyBecauseOfFailures({ items: [], failures }, 'all', ['epic'])).toBe(true);
    expect(emptyBecauseOfFailures({ items: [], failures: [] }, 'all', [])).toBe(false);
    expect(emptyBecauseOfFailures(undefined, 'epic', STORE_IDS)).toBe(false);
  });
});
