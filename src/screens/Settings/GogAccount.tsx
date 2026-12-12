import { useState } from 'react';
import { Button } from '@/components/Button/Button';
import { useResource } from '@/data/useResource';
import { AccountError, gogBridge, linkGog } from '@/platform/accounts';
import styles from './AccountForm.module.css';
import { refreshAccount } from './refreshAccount';

/**
 * Connects GOG: its own sign-in page opens in a Nexus window, and the shell
 * keeps the sign-in in the system's credential store. Shown while GOG is not
 * connected; the connected state is ConnectedAccount.
 */
export function GogAccount() {
  const status = useResource('gog-status', gogBridge.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!status.data) {
    return status.status === 'error' ? (
      <p role="alert">Could not check whether GOG is connected.</p>
    ) : (
      <p role="status">Checking GOG…</p>
    );
  }
  if (!status.data.available) {
    return <p className={styles.muted}>Connecting GOG works in the Nexus desktop app.</p>;
  }

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await linkGog();
      refreshAccount('gog');
    } catch (err) {
      setError(err instanceof AccountError ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.linked}>
      <p className={styles.muted}>
        GOG&apos;s own sign-in page opens in a Nexus window. Nexus keeps the sign-in in this computer&apos;s
        credential store and never sees your password. GOG shares your games this way, but not play time or
        achievements. GOG has no official API for other apps, so this uses the same method as GOG Galaxy and
        could stop working if GOG changes it.
      </p>
      <Button
        variant="accent"
        disabled={busy}
        onClick={() => {
          void signIn();
        }}
      >
        {busy ? 'Waiting for GOG sign-in…' : 'Sign in with GOG'}
      </Button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
