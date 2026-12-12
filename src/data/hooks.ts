import { useAppStore } from '@/state/appStore';
import { catalog, providers } from '.';
import { scanInstalledGames } from '@/platform/games';
import { checkForUpdate } from '@/platform/updates';
import { mergeInstalled } from './installed';
import { groupCopies, type OwnedGame } from './owned';
import { loadLibrary, type Loaded } from './library';
import {
  STORE_IDS,
  type Account,
  type Achievement,
  type Game,
  type LibraryGame,
  type Offer,
  type StoreId,
} from './types';
import { useResource, type ResourceState } from './useResource';

/** Games installed on this PC, found by the desktop app. Shared by every screen; reload to scan again. */
export function useInstalled() {
  return useResource('installed', scanInstalledGames);
}

/**
 * Every store's account as the store reports it. A store whose check fails
 * counts as not connected. Reload (refreshResources('accounts')) after
 * linking or unlinking.
 */
export function useAccounts() {
  return useResource('accounts', async (): Promise<Account[]> => {
    const results = await Promise.allSettled(STORE_IDS.map((id) => providers[id].getAccount()));
    return results.map((r, i) =>
      r.status === 'fulfilled' ? r.value : { store: STORE_IDS[i] ?? 'steam', status: 'disconnected' },
    );
  });
}

/** Stores with a linked account, in display order. Empty until the accounts are checked. */
export function useConnectedStores(): { connected: StoreId[]; checked: boolean } {
  const accounts = useAccounts();
  const connected = (accounts.data ?? []).filter((a) => a.status === 'connected').map((a) => a.store);
  return { connected, checked: accounts.data !== undefined };
}

/**
 * Owned games from every connected store, with install state, plus installed
 * games no store reported. Store loading and the install scan run side by
 * side; until the scan finishes, install state is "unknown".
 */
export function useLibrary(): ResourceState<Loaded<LibraryGame>> & {
  connected: StoreId[];
  reload: () => void;
} {
  const { connected, checked } = useConnectedStores();
  const library = useResource(`library:${checked ? connected.join(',') : 'checking'}`, () =>
    checked ? loadLibrary(providers, connected) : new Promise<Loaded<Game>>(() => undefined),
  );
  const installed = useInstalled();
  const merge = (data: Loaded<Game>) => mergeInstalled(data, installed.data);
  const state: ResourceState<Loaded<LibraryGame>> =
    library.status === 'success'
      ? { status: 'success', data: merge(library.data) }
      : library.status === 'error'
        ? library.data
          ? { status: 'error', error: library.error, data: merge(library.data) }
          : { status: 'error', error: library.error }
        : library.data
          ? { status: 'loading', data: merge(library.data) }
          : { status: 'loading' };
  return { ...state, connected, reload: library.reload };
}

/**
 * The library as one entry per game: copies of the same game on several
 * stores are grouped, and Play uses the copy chosen in `playWith`.
 * Loading state, failures and reload are the library's.
 */
export function useOwnedGames() {
  const library = useLibrary();
  const playWith = useAppStore((s) => s.playWith);
  const games: OwnedGame[] = library.data ? groupCopies(library.data.items, playWith) : [];
  return { ...library, games };
}

/** Achievements for one game, newest unlock first, locked ones last. */
export function useAchievements(game: Game | undefined) {
  return useResource<Achievement[]>(`achievements:${game?.id ?? 'none'}`, async () => {
    if (!game) return [];
    const list = await providers[game.store].getAchievements(game.productId);
    return [...list].sort((a, b) => (b.unlockedAt ?? '').localeCompare(a.unlockedAt ?? ''));
  });
}

/** Whether a store has achievements at all (itch.io does not). */
export function storeHasAchievements(game: Game): boolean {
  return providers[game.store].capabilities.achievements;
}

/** Whether the Store can list games here (only in the desktop app). */
export function storeCatalogAvailable(): boolean {
  return catalog.available();
}

/** Featured games from Steam and GOG, or search results when `query` is set. No account needed. */
export function useCatalog(query: string) {
  const q = query.trim();
  return useResource(`catalog:${q}`, () => (q ? catalog.search(q) : catalog.featured()));
}

/** One game's price on Steam and GOG, cheapest first, matched by title. */
export function useOfferComparison(title: string | undefined) {
  return useResource(`offers:${title ?? ''}`, async () =>
    title ? catalog.compare(title) : { items: [] as Offer[], failures: [] },
  );
}

/** Description and trailer from an offer's store page (Steam), or null. */
export function useOfferDetails(offer: Pick<Offer, 'id' | 'store' | 'productId'> | undefined) {
  return useResource(`details:${offer?.id ?? 'none'}`, () =>
    offer ? catalog.details(offer) : Promise.resolve(null),
  );
}

/** The update check, run once per session and shared by the side menu and Settings. */
export function useUpdate() {
  return useResource('update', checkForUpdate);
}
