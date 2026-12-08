import { useShallow } from 'zustand/react/shallow';
import { selectConnectedStores, useAppStore } from '@/state/appStore';
import { providers } from '.';
import { loadLibrary } from './library';
import type { Achievement, Game } from './types';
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
