import { useEffect, useState } from 'react';
import { storeIsLive, useInstalled } from '@/data/hooks';
import { STORE_META } from '@/data/stores';
import type { LibraryGame } from '@/data/types';
import { GameActionError, installGame, launchGame } from '@/platform/games';
import styles from './PlayButton.module.css';

interface PlayButtonProps {
  game: LibraryGame;
  variant: 'onArt' | 'accent';
  /** Stretch to fill the row. */
  wide?: boolean;
}

const MESSAGE_MS = 5000;

function errorText(error: unknown): string {
  return error instanceof GameActionError ? error.message : 'Something went wrong. Please try again.';
}

/**
 * Play for installed games (started through the store's own client), Install
 * for games not on this PC (opens the store's client at the game). Aether
 * never installs anything itself. The result is announced in a status line.
 */
export function PlayButton({ game, variant, wide = false }: PlayButtonProps) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const scan = useInstalled();
  const store = STORE_META[game.store].name;
  const action = game.install === 'notInstalled' ? 'Install' : 'Play';

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      setMessage('');
    }, MESSAGE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [message]);

  async function run(work: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await work();
      setMessage(success);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  function handleClick() {
    if (busy) return;
    if (game.install === 'installed') {
      void run(() => launchGame(game.id), `Starting ${game.title} through ${store}.`);
    } else if (game.install === 'notInstalled') {
      if (storeIsLive(game.store)) {
        void run(() => installGame(game.store, game.productId), `Opening ${store} to install ${game.title}.`);
      } else {
        setMessage(`${game.title} is sample data from a mock store, so there is nothing to install.`);
      }
    } else if (scan.status === 'loading') {
      setMessage('Still looking for installed games. Try again in a moment.');
    } else if (scan.status === 'error') {
      setMessage('Installed games could not be checked. Scan again from Settings.');
    } else {
      setMessage('Playing games works in the Aether desktop app on Windows.');
    }
  }

  return (
    <span className={styles.wrap} data-wide={wide}>
      <button
        type="button"
        className={styles.play}
        data-variant={variant}
        aria-label={`${action} ${game.title}`}
        aria-busy={busy}
        onClick={handleClick}
      >
        {action}
      </button>
      <span className={styles.message} data-variant={variant} role="status">
        {message}
      </span>
    </span>
  );
}
