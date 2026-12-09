import { Link } from 'react-router';
import { GameArt } from '@/components/GameArt/GameArt';
import { playtimeHours } from '@/data/format';
import type { OwnedGame } from '@/data/owned';
import { STORE_META } from '@/data/stores';
import styles from './RecentlyPlayed.module.css';

interface RecentlyPlayedProps {
  games: readonly OwnedGame[];
  activeIndex: number;
  /** Shows the game in the Continue playing card. */
  onPick: (index: number) => void;
}

export function RecentlyPlayed({ games, activeIndex, onPick }: RecentlyPlayedProps) {
  return (
    <section className={styles.section} aria-labelledby="recently-played">
      <div className={styles.header}>
        <h2 id="recently-played" className={styles.heading}>
          Recently played
        </h2>
        <Link to="/library" className={styles.seeAll}>
          See all
        </Link>
      </div>
      <ul className={styles.grid}>
        {games.map((game, i) => (
          <li key={game.id}>
            <button
              type="button"
              className={styles.card}
              aria-pressed={i === activeIndex}
              aria-label={`${game.title}, ${playtimeHours(game.playtimeMinutes)} hours, ${STORE_META[game.primary.store].name}. Show in Continue playing`}
              onClick={() => {
                onPick(i);
              }}
            >
              <GameArt art={game.art} height={110} align="bottom">
                <span className={styles.title}>{game.title}</span>
              </GameArt>
              <span className={styles.meta}>
                <span>{playtimeHours(game.playtimeMinutes)} h</span>
                <span>{STORE_META[game.primary.store].shortName}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
