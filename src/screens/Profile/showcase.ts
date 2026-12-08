import { playtimeHours } from '@/data/format';
import type { Game } from '@/data/types';

export type ShowcaseMode = 'achievements' | 'playtime';

export interface ShowcaseRow {
  game: Game;
  /** Text on the right: "41/60" or "86 h". */
  detail: string;
  value: number;
  max: number;
}

const SHOWN = 5;

/**
 * Top games for the profile showcase. By achievements: highest completion
 * first, games without achievements left out. By play time: most hours first,
 * bars relative to the top game.
 */
export function showcaseRows(games: readonly Game[], mode: ShowcaseMode): ShowcaseRow[] {
  if (mode === 'achievements') {
    return games
      .filter((g) => g.achievementsTotal > 0)
      .sort(
        (a, b) =>
          b.achievementsUnlocked / b.achievementsTotal - a.achievementsUnlocked / a.achievementsTotal ||
          b.achievementsUnlocked - a.achievementsUnlocked,
      )
      .slice(0, SHOWN)
      .map((game) => ({
        game,
        detail: `${game.achievementsUnlocked}/${game.achievementsTotal}`,
        value: game.achievementsUnlocked,
        max: game.achievementsTotal,
      }));
  }
  const top = [...games].sort((a, b) => b.playtimeMinutes - a.playtimeMinutes).slice(0, SHOWN);
  const max = top[0]?.playtimeMinutes ?? 0;
  return top.map((game) => ({
    game,
    detail: `${playtimeHours(game.playtimeMinutes)} h`,
    value: game.playtimeMinutes,
    max,
  }));
}
