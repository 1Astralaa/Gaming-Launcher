import { describe, expect, it } from 'vitest';
import type { Game } from '@/data/types';
import { showcaseRows } from './showcaseRows';

const game = (id: string, unlocked: number, total: number, minutes: number) =>
  ({
    id,
    title: id,
    achievementsUnlocked: unlocked,
    achievementsTotal: total,
    playtimeMinutes: minutes,
  }) as Game;

describe('showcaseRows', () => {
  const games = [game('a', 5, 10, 600), game('b', 10, 10, 60), game('c', 0, 0, 6000), game('d', 1, 2, 120)];

  it('ranks by completion, then by unlocks, and skips games without achievements', () => {
    expect(showcaseRows(games, 'achievements').map((r) => [r.game.id, r.detail])).toEqual([
      ['b', '10/10'],
      ['a', '5/10'],
      ['d', '1/2'],
    ]);
  });

  it('ranks by play time relative to the top game', () => {
    const rows = showcaseRows(games, 'playtime');
    expect(rows.map((r) => r.game.id)).toEqual(['c', 'a', 'd', 'b']);
    expect(rows[1]).toMatchObject({ detail: '10 h', value: 600, max: 6000 });
  });

  it('is empty with no games', () => {
    expect(showcaseRows([], 'playtime')).toEqual([]);
  });
});
