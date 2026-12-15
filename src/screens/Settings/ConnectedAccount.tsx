import { useState } from 'react';
import { Button } from '@/components/Button/Button';
import { Tag } from '@/components/Tag/Tag';
import { providers } from '@/data';
import { STORE_META } from '@/data/stores';
import type { Account } from '@/data/types';
import styles from './AccountForm.module.css';
import { refreshAccount } from './refreshAccount';

/** A linked store account: who it is, any membership, and Disconnect (which forgets the sign-in). */
export function ConnectedAccount({ account }: { account: Account }) {
  const name = STORE_META[account.store].name;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const disconnect = async () => {
    setBusy(true);
    setError(null);
    try {
      await providers[account.store].disconnect();
      refreshAccount(account.store);
    } catch {
      setError(`Could not disconnect ${name}. Try again.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.linked}>
      <p role="status">
        Connected as <strong>{account.username ?? name}</strong>. Your {name} games come from your account.
      </p>
      {account.membership && (
        <Tag variant="subscription">
          {account.membership.name} · {account.membership.active ? 'Active' : 'Inactive'}
        </Tag>
      )}
      <Button
        variant="danger"
        disabled={busy}
        onClick={() => {
          void disconnect();
        }}
      >
        {busy ? 'Disconnecting…' : `Disconnect ${name}`}
      </Button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
