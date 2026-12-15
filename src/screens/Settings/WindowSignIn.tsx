import { useState, type ReactNode } from 'react';
import { Button } from '@/components/Button/Button';
import { STORE_META } from '@/data/stores';
import { useResource } from '@/data/useResource';
import {
  AccountError,
  epicBridge,
  gogBridge,
  linkEpic,
  linkGog,
  type AccountStatus,
} from '@/platform/accounts';
import styles from './AccountForm.module.css';
import { refreshAccount } from './refreshAccount';

const STORES = {
  gog: {
    bridge: gogBridge,
    link: linkGog,
    about: (
      <>
        GOG shares your games this way, but not play time or achievements. GOG has no official API for other
        apps, so this uses the same method as GOG Galaxy and could stop working if GOG changes it.
      </>
    ),
  },
  epic: {
    bridge: epicBridge,
    link: linkEpic,
    about: (
      <>
        Epic shares your games and play time this way, but not achievements. Epic has no official API for
        other apps, so this uses the same method as the Epic Games Launcher (and open-source launchers such as
        Heroic), and could stop working if Epic changes it.
      </>
    ),
  },
} satisfies Record<string, { bridge: unknown; link: () => Promise<AccountStatus>; about: ReactNode }>;

/**
 * Connects a store whose own sign-in page opens in a Aether window (GOG,
 * Epic Games). The shell keeps the sign-in in the system's credential
 * store. Shown while the store is not connected; the connected state is
 * ConnectedAccount.
 */
export function WindowSignIn({ store }: { store: keyof typeof STORES }) {
  const { bridge, link, about } = STORES[store];
  const name = STORE_META[store].name;
  const status = useResource(`${store}-status`, bridge.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!status.data) {
    return status.status === 'error' ? (
      <p role="alert">Could not check whether {name} is connected.</p>
    ) : (
      <p role="status">Checking {name}…</p>
    );
  }
  if (!status.data.available) {
    return <p className={styles.muted}>Connecting {name} works in the Aether desktop app.</p>;
  }

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await link();
      refreshAccount(store);
    } catch (err) {
      setError(err instanceof AccountError ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.linked}>
      <p className={styles.muted}>
        {name}&apos;s own sign-in page opens in a Aether window. Aether keeps the sign-in in this
        computer&apos;s credential store and never sees your password. {about}
      </p>
      <Button
        variant="accent"
        disabled={busy}
        onClick={() => {
          void signIn();
        }}
      >
        {busy ? `Waiting for ${name} sign-in…` : `Sign in with ${name}`}
      </Button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
