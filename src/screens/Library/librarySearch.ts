import type { Game } from '@/data/types';

/** Case-insensitive match on title or genre. An empty query matches everything. */
export function searchGames<T extends Pick<Game, 'title' | 'genre'>>(
  games: readonly T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...games];
  return games.filter((g) => g.title.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q));
}
