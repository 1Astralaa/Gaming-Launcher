import type { Game } from '@/data/types';

/** Case-insensitive match on title or genre. An empty query matches everything. */
export function searchGames(games: readonly Game[], query: string): Game[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...games];
  return games.filter((g) => g.title.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q));
}
