import type { Loaded } from './library';
import type { Game, InstallScan, LibraryGame, StoreId } from './types';

/** Store-independent slug from a title, the same shape as canonicalId in the fixtures. */
export function slugify(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Cover colour for installed games with no store data (a token, so themes stay in tokens.css). */
export const LOCAL_ART_COLOR = 'var(--color-art-local)';

/**
 * Adds install state to store games and appends installed games that no
 * connected store reported (until real store adapters exist, that is every
 * installed game). Only connected stores are included.
 */
export function mergeInstalled(
  library: Loaded<Game>,
  scan: InstallScan | undefined,
  connected: readonly StoreId[],
): Loaded<LibraryGame> {
  const detected = scan?.supported === true;
  const installed = new Map((scan?.games ?? []).map((g) => [g.id, g]));
  const items: LibraryGame[] = library.items.map((game) => ({
    ...game,
    source: 'store',
    install: !detected ? 'unknown' : installed.has(game.id) ? 'installed' : 'notInstalled',
  }));
  const known = new Set(items.map((g) => g.id));
  for (const found of installed.values()) {
    if (known.has(found.id) || !connected.includes(found.store)) continue;
    items.push({
      id: found.id,
      store: found.store,
      productId: found.productId,
      canonicalId: slugify(found.title),
      title: found.title,
      genre: '',
      art: { placeholderColor: LOCAL_ART_COLOR },
      playtimeMinutes: 0,
      lastPlayedAt: null,
      achievementsUnlocked: 0,
      achievementsTotal: 0,
      viaSubscription: false,
      install: 'installed',
      source: 'local',
    });
  }
  return { items, failures: library.failures };
}
