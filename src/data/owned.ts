import { STORE_IDS, type Artwork, type LibraryGame, type StoreId } from './types';

/**
 * One game the user owns, however many stores it was bought on. Each store
 * sells its own licence, so every copy is kept; Play uses one of them.
 */
export interface OwnedGame {
  /** The canonical id: the same game on every store shares it. */
  id: string;
  title: string;
  genre: string;
  art: Artwork;
  /** Every store copy, the one Play uses first. */
  copies: LibraryGame[];
  /** The copy Play uses. */
  primary: LibraryGame;
  /** Across all copies. */
  playtimeMinutes: number;
  /** Latest across all copies. */
  lastPlayedAt: string | null;
}

/** Which copy Play uses for each game, chosen by the user. Keyed by canonical id. */
export type PlayWith = Readonly<Record<string, StoreId>>;

const INSTALL_RANK = { installed: 0, unknown: 1, notInstalled: 2 } as const;

/**
 * Order of copies when the user has not chosen: installed first, then most
 * recently played, then most played, then store order.
 */
function compareCopies(a: LibraryGame, b: LibraryGame): number {
  return (
    INSTALL_RANK[a.install] - INSTALL_RANK[b.install] ||
    (b.lastPlayedAt ?? '').localeCompare(a.lastPlayedAt ?? '') ||
    b.playtimeMinutes - a.playtimeMinutes ||
    STORE_IDS.indexOf(a.store) - STORE_IDS.indexOf(b.store)
  );
}

/** Copies ordered with the one Play uses first: the user's choice if it is still owned. */
export function orderCopies(copies: readonly LibraryGame[], chosen: StoreId | undefined): LibraryGame[] {
  const sorted = [...copies].sort(compareCopies);
  const index = sorted.findIndex((c) => c.store === chosen);
  if (index > 0) sorted.unshift(...sorted.splice(index, 1));
  return sorted;
}

/** Groups store copies of the same game into one entry each, keeping first-seen order. */
export function groupCopies(games: readonly LibraryGame[], playWith: PlayWith = {}): OwnedGame[] {
  const byGame = new Map<string, LibraryGame[]>();
  for (const game of games) {
    const copies = byGame.get(game.canonicalId);
    if (copies) copies.push(game);
    else byGame.set(game.canonicalId, [game]);
  }
  return [...byGame].map(([id, copies]) => {
    const ordered = orderCopies(copies, playWith[id]);
    // orderCopies never returns an empty list for a non-empty group.
    const primary = ordered[0] as LibraryGame;
    const played = copies.map((c) => c.lastPlayedAt).filter((d): d is string => d !== null);
    return {
      id,
      title: primary.title,
      genre: copies.find((c) => c.genre)?.genre ?? '',
      // Store artwork beats the plain cover of a game found only on disk.
      art: (copies.find((c) => c.source === 'store') ?? primary).art,
      copies: ordered,
      primary,
      playtimeMinutes: copies.reduce((sum, c) => sum + c.playtimeMinutes, 0),
      lastPlayedAt: played.length > 0 ? played.reduce((a, b) => (a > b ? a : b)) : null,
    };
  });
}

/**
 * The copy whose achievements are shown: Play's copy unless that one was only
 * found on disk (no store data), in which case the first store copy.
 */
export function progressCopy(game: OwnedGame): LibraryGame {
  return game.primary.source === 'store'
    ? game.primary
    : (game.copies.find((c) => c.source === 'store') ?? game.primary);
}

/** Games with a copy on the given store. */
export function ownedOnStore(games: readonly OwnedGame[], store: StoreId | 'all'): OwnedGame[] {
  return store === 'all' ? [...games] : games.filter((g) => g.copies.some((c) => c.store === store));
}

/** The stores a game is owned on, in the order its copies are listed. */
export function storesOf(game: OwnedGame): StoreId[] {
  return game.copies.map((c) => c.store);
}

const KEY = /^[a-z0-9-]{1,80}$/;
const MAX_ENTRIES = 1000;

/** Keeps only well-formed entries from saved data. */
export function sanitizePlayWith(value: unknown): Record<string, StoreId> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(
      (entry): entry is [string, StoreId] => KEY.test(entry[0]) && STORE_IDS.includes(entry[1] as StoreId),
    )
    .slice(0, MAX_ENTRIES);
  return Object.fromEntries(entries);
}

export interface OwnedStats {
  /** Each game once, however many stores it is owned on. */
  games: number;
  playtimeMinutes: number;
  /** Across every copy: each store keeps its own achievements. */
  achievementsUnlocked: number;
  /** Games with every achievement unlocked on at least one copy. */
  perfectGames: number;
}

export function ownedStats(games: readonly OwnedGame[]): OwnedStats {
  const copies = games.flatMap((g) => g.copies);
  return {
    games: games.length,
    playtimeMinutes: copies.reduce((sum, c) => sum + c.playtimeMinutes, 0),
    achievementsUnlocked: copies.reduce((sum, c) => sum + c.achievementsUnlocked, 0),
    perfectGames: games.filter((g) =>
      g.copies.some((c) => c.achievementsTotal > 0 && c.achievementsUnlocked === c.achievementsTotal),
    ).length,
  };
}
