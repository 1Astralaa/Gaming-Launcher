import { useEffect, useState } from 'react';
import { STORE_META } from '@/data/stores';
import type { Game } from '@/data/types';
import styles from './PlayButton.module.css';

interface PlayButtonProps {
  game: Game;
  variant: 'onArt' | 'accent';
  /** Stretch to fill the row. */
  wide?: boolean;
}

const MESSAGE_MS = 4000;

/**
 * Play button. Launching through the store's client is not wired up yet, so
 * pressing it explains that instead of pretending to start the game.
 */
export function PlayButton({ game, variant, wide = false }: PlayButtonProps) {
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      setMessage('');
    }, MESSAGE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [message]);

  return (
    <span className={styles.wrap} data-wide={wide}>
      <button
        type="button"
        className={styles.play}
        data-variant={variant}
        aria-label={`Play ${game.title}`}
        onClick={() => {
          setMessage(`Launching through ${STORE_META[game.store].name} is not connected yet.`);
        }}
      >
        Play
      </button>
      <span className={styles.message} data-variant={variant} role="status">
        {message}
      </span>
    </span>
  );
}
