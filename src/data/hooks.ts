import { useShallow } from 'zustand/react/shallow';
import { selectConnectedStores, useAppStore } from '@/state/appStore';
import { providers } from '.';
import { scanInstalledGames } from '@/platform/games';
import { mergeInstalled } from './installed';
import { compareOffers, loadCatalog, loadLibrary, type Loaded } from './library';
import { STORE_IDS, type Achievement, type Game, type LibraryGame, type StoreId } from './types';
import { useResource, type ResourceState } from './useResource';

/** Games installed on this PC, found by the desktop app. Shared by every screen; reload to scan again. */
export function useInstalled() {
  return useResource('installed', scanInstalledGames);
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
  const connected = useAppStore(useShallow(selectConnectedStores));
  const library = useResource(`library:${connected.join(',')}`, () => loadLibrary(providers, connected));
  const installed = useInstalled();
  const merge = (data: Loaded<Game>) => mergeInstalled(data, installed.data, connected);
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

/** Whether a store's data is real (a live API) rather than mock fixtures. */
export function storeIsLive(store: StoreId): boolean {
  return providers[store].capabilities.live;
}

/** Listings from every store. Browsing does not need a connected account. */
export function useCatalog() {
  return useResource('catalog', () => loadCatalog(providers, STORE_IDS));
}

/** One game's price on every store that sells it, cheapest first. */
export function useOfferComparison(canonicalId: string | undefined) {
  return useResource(`offers:${canonicalId ?? 'none'}`, async () =>
    canonicalId ? compareOffers(providers, STORE_IDS, canonicalId) : { items: [], failures: [] },
  );
}
