import { useId, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { useResource } from '@/data/useResource';
import { AccountError, itchBridge, linkItch } from '@/platform/accounts';
import { openExternal } from '@/platform/openExternal';
import styles from './AccountForm.module.css';
import { refreshAccount } from './refreshAccount';

const KEY_PAGE = 'https://itch.io/user/settings/api-keys';

/**
 * Connects itch.io with an API key through itch.io's official API. The key
 * goes straight to the shell, is checked with itch.io and kept in the
 * system's credential store; it is never saved by the UI or shown again.
 */
export function ItchAccount() {
  const ids = { key: useId(), help: useId() };
  const status = useResource('itch-status', itchBridge.status);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!status.data) {
    return status.status === 'error' ? (
      <p role="alert">Could not check whether itch.io is connected.</p>
    ) : (
      <p role="status">Checking itch.io…</p>
    );
  }
  if (!status.data.available) {
    return <p className={styles.muted}>Connecting itch.io works in the Aether desktop app.</p>;
  }

  const onLink = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!key.trim()) {
      setError('Enter your itch.io API key.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await linkItch(key.trim());
      setKey('');
      refreshAccount('itch');
    } catch (err) {
      setError(err instanceof AccountError ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={(e) => void onLink(e)} noValidate>
      <p id={ids.help} className={styles.muted}>
        Create an API key on itch.io (Settings, API keys, Generate new API key) and paste it here. It is
        checked with itch.io and kept in this computer&apos;s credential store. itch.io shares the games you
        own; it has no play time or achievements.{' '}
        <button
          type="button"
          className={styles.textButton}
          onClick={() => {
            void openExternal(KEY_PAGE);
          }}
        >
          Get a key on itch.io
        </button>
      </p>
      <div className={styles.field}>
        <label htmlFor={ids.key}>itch.io API key</label>
        <input
          id={ids.key}
          className={styles.input}
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={key}
          aria-describedby={ids.help}
          onChange={(e) => {
            setKey(e.target.value);
          }}
        />
      </div>
      <Button type="submit" variant="accent" disabled={busy} className={styles.submit}>
        {busy ? 'Connecting…' : 'Connect itch.io'}
      </Button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
