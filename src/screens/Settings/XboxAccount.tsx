import { useRef, useState } from 'react';
import { Button } from '@/components/Button/Button';
import { useResource } from '@/data/useResource';
import {
  AccountError,
  cancelXboxLink,
  finishXboxLink,
  startXboxLink,
  xboxBridge,
  xboxReady,
  type SignInCode,
} from '@/platform/accounts';
import styles from './AccountForm.module.css';
import { refreshAccount } from './refreshAccount';

/**
 * Connects Xbox with Microsoft's sign-in: Aether shows a short code and opens
 * Microsoft's own page in a Aether window, where the user enters it. Needs a
 * Microsoft app registration in this build (see README, Connecting Xbox).
 */
export function XboxAccount() {
  const status = useResource('xbox-status', xboxBridge.status);
  const ready = useResource('xbox-ready', xboxReady);
  const [code, setCode] = useState<SignInCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelled = useRef(false);

  if (!status.data || ready.data === undefined) {
    return status.status === 'error' || ready.status === 'error' ? (
      <p role="alert">Could not check whether Xbox is connected.</p>
    ) : (
      <p role="status">Checking Xbox…</p>
    );
  }
  if (!status.data.available) {
    return <p className={styles.muted}>Connecting Xbox works in the Aether desktop app.</p>;
  }
  if (!ready.data) {
    return (
      <p className={styles.muted}>
        Xbox sign-in is not set up in this build of Aether yet: it needs a Microsoft app registration. Xbox
        games installed on this PC already show in your Library.
      </p>
    );
  }

  const signIn = async () => {
    cancelled.current = false;
    setBusy(true);
    setError(null);
    try {
      setCode(await startXboxLink());
      await finishXboxLink();
      refreshAccount('xbox');
    } catch (err) {
      // cancel() sets the ref while this sign-in waits; the linter only sees this function.
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (!cancelled.current) {
        setError(err instanceof AccountError ? err.message : 'Something went wrong. Try again.');
      }
    } finally {
      setCode(null);
      setBusy(false);
    }
  };

  const cancel = async () => {
    cancelled.current = true;
    try {
      await cancelXboxLink();
    } catch {
      // The sign-in ends either way; there is nothing more to undo.
    }
  };

  return (
    <div className={styles.linked}>
      <p className={styles.muted}>
        Microsoft&apos;s own sign-in page opens in a Aether window, where you enter a short code. Aether keeps
        the sign-in in this computer&apos;s credential store and never sees your password. Xbox shares the PC
        games you have played, with achievement counts and when you last played, but not play time.
      </p>
      {code ? (
        <>
          <p>Enter this code on Microsoft&apos;s page:</p>
          <p className={styles.code} aria-label={`Code: ${code.userCode.split('').join(' ')}`}>
            {code.userCode}
          </p>
          <p className={styles.muted} role="status">
            Waiting for you to sign in…
          </p>
          <Button
            onClick={() => {
              void cancel();
            }}
          >
            Cancel sign-in
          </Button>
        </>
      ) : (
        <Button
          variant="accent"
          disabled={busy}
          onClick={() => {
            void signIn();
          }}
        >
          {busy ? 'Opening Microsoft sign-in…' : 'Sign in with Microsoft'}
        </Button>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
