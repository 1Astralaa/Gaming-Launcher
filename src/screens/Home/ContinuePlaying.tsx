import { useState } from 'react';
import { Link } from 'react-router';
import { PlayButton } from '@/components/PlayButton/PlayButton';
import { formatLastPlayed, playtimeHours } from '@/data/format';
import { progressCopy, type OwnedGame } from '@/data/owned';
import { STORE_META } from '@/data/stores';
import styles from './ContinuePlaying.module.css';

interface ContinuePlayingProps {
  games: readonly OwnedGame[];
  index: number;
  onIndexChange: (index: number) => void;
}

/** Large card for the most recent games, with dots to switch between them. */
export function ContinuePlaying({ games, index, onIndexChange }: ContinuePlayingProps) {
  const game = games[index] ?? games[0];
  // Announce the switch only after the user picks a game, not on first render.
  const [announce, setAnnounce] = useState(false);
  if (!game) return null;

  const progress = progressCopy(game);
  const achievements =
    progress.achievementsTotal > 0
      ? ` · ${progress.achievementsUnlocked}/${progress.achievementsTotal} achievements`
      : '';

  return (
    <section
      className={styles.hero}
      style={{ backgroundColor: game.art.placeholderColor }}
      aria-roledescription="carousel"
      aria-label="Continue playing"
    >
      <div aria-live={announce ? 'polite' : 'off'} className={styles.content}>
        <span className={styles.badge}>Continue playing · {STORE_META[game.primary.store].name}</span>
        <h2 className={styles.title}>{game.title}</h2>
        <p className={styles.meta}>
          {playtimeHours(game.playtimeMinutes)} hours played{achievements} · Last played{' '}
          {formatLastPlayed(game.lastPlayedAt).toLowerCase()}
        </p>
      </div>
      <div className={styles.actions}>
        <PlayButton game={game.primary} variant="onArt" />
        <Link to={`/library?game=${encodeURIComponent(game.id)}`} className={styles.secondary}>
          View in Library
        </Link>
        {games.length > 1 && (
          <div className={styles.dots} role="group" aria-label="Choose a recent game">
            {games.map((g, i) => (
              <button
                key={g.id}
                type="button"
                className={styles.dot}
                aria-label={`Show ${g.title}`}
                aria-pressed={i === index}
                onClick={() => {
                  setAnnounce(true);
                  onIndexChange(i);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
