import type { ProviderMap } from './providers/registry';
import type { Game, Offer, StoreId } from './types';

export type LibrarySort = 'recent' | 'playtime' | 'alpha';
export type StoreFilter = StoreId | 'all';

export interface StoreFailure {
  store: StoreId;
  error: unknown;
}

export interface Loaded<T> {
  items: T[];
  /** Stores that failed. Results from the others are still returned. */
  failures: StoreFailure[];
}

/** Calls the same method on several providers; one failing store does not hide the rest. */
async function gather<T>(
  providers: ProviderMap,
  stores: readonly StoreId[],
  load: (store: StoreId) => Promise<T[]>,
): Promise<Loaded<T>> {
  const results = await Promise.allSettled(stores.map(load));
  const items: T[] = [];
  const failures: StoreFailure[] = [];
  results.forEach((result, i) => {
    const store = stores[i];
    if (store === undefined || !(store in providers)) return;
    if (result.status === 'fulfilled') items.push(...result.value);
    else failures.push({ store, error: result.reason });
  });
  return { items, failures };
}

/** Owned games from the given (connected) stores. */
export function loadLibrary(providers: ProviderMap, stores: readonly StoreId[]): Promise<Loaded<Game>> {
  return gather(providers, stores, (s) => providers[s].getLibrary());
}

/** Catalog listings from the given stores. */
export function loadCatalog(providers: ProviderMap, stores: readonly StoreId[]): Promise<Loaded<Offer>> {
  return gather(providers, stores, (s) => providers[s].getCatalog());
}

/** Every store's offer for one game, cheapest first. Stores that do not sell it are left out. */
export async function compareOffers(
  providers: ProviderMap,
  stores: readonly StoreId[],
  canonicalId: string,
): Promise<Loaded<Offer>> {
  const loaded = await gather(providers, stores, async (s) => {
    const offer = await providers[s].getOffer(canonicalId);
    return offer ? [offer] : [];
  });
  return { ...loaded, items: [...loaded.items].sort((a, b) => a.price.amountMinor - b.price.amountMinor) };
}

/**
 * True when the view is empty because the stores it shows failed to load, so
 * the error message already explains it and an "empty" message would mislead.
 */
export function emptyBecauseOfFailures(
  loaded: Loaded<unknown> | undefined,
  filter: StoreFilter,
  requested: readonly StoreId[],
): boolean {
  const failed = new Set((loaded?.failures ?? []).map((f) => f.store));
  if (filter !== 'all') return failed.has(filter);
  return requested.length > 0 && requested.every((store) => failed.has(store));
}

export function filterByStore<T extends { store: StoreId }>(items: readonly T[], filter: StoreFilter): T[] {
  return filter === 'all' ? [...items] : items.filter((i) => i.store === filter);
}

/** Never-played games sort last under "recent". */
export function sortGames<T extends Game>(games: readonly T[], sort: LibrarySort): T[] {
  const sorted = [...games];
  switch (sort) {
    case 'recent':
      return sorted.sort((a, b) => timeOf(b.lastPlayedAt) - timeOf(a.lastPlayedAt));
    case 'playtime':
      return sorted.sort((a, b) => b.playtimeMinutes - a.playtimeMinutes);
    case 'alpha':
      return sorted.sort((a, b) => a.title.localeCompare(b.title));
  }
}

function timeOf(iso: string | null): number {
  return iso === null ? Number.NEGATIVE_INFINITY : Date.parse(iso);
}

export interface LibraryStats {
  games: number;
  playtimeMinutes: number;
  achievementsUnlocked: number;
  /** Games with every achievement unlocked (and at least one to unlock). */
  perfectGames: number;
}

export function libraryStats(games: readonly Game[]): LibraryStats {
  return games.reduce<LibraryStats>(
    (acc, g) => ({
      games: acc.games + 1,
      playtimeMinutes: acc.playtimeMinutes + g.playtimeMinutes,
      achievementsUnlocked: acc.achievementsUnlocked + g.achievementsUnlocked,
      perfectGames:
        acc.perfectGames +
        (g.achievementsTotal > 0 && g.achievementsUnlocked === g.achievementsTotal ? 1 : 0),
    }),
    { games: 0, playtimeMinutes: 0, achievementsUnlocked: 0, perfectGames: 0 },
  );
}
