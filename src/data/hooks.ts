import { useShallow } from 'zustand/react/shallow';
import { selectConnectedStores, useAppStore } from '@/state/appStore';
import { providers } from '.';
import { compareOffers, loadCatalog, loadLibrary } from './library';
import { STORE_IDS, type Achievement, type Game } from './types';
import { useResource } from './useResource';

/** Owned games from every connected store. */
export function useLibrary() {
  const connected = useAppStore(useShallow(selectConnectedStores));
  return {
    connected,
    ...useResource(`library:${connected.join(',')}`, () => loadLibrary(providers, connected)),
  };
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
