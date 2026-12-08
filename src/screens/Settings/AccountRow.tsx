import { useState } from 'react';
import { Button } from '@/components/Button/Button';
import { Tag } from '@/components/Tag/Tag';
import { providers } from '@/data';
import { STORE_META } from '@/data/stores';
import type { StoreId } from '@/data/types';
import { useResource } from '@/data/useResource';
import { useAppStore } from '@/state/appStore';
import styles from './AccountRow.module.css';

type Pending = 'connecting' | 'disconnecting' | null;

/** One store account: status, membership (Xbox Game Pass) and a connect/disconnect button. */
export function AccountRow({ store }: { store: StoreId }) {
  const meta = STORE_META[store];
  const status = useAppStore((s) => s.connections[store]);
  const setConnection = useAppStore((s) => s.setConnection);
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const connected = status === 'connected';

  const account = useResource(`account:${store}:${status}`, () =>
    connected ? providers[store].getAccount() : Promise.resolve(null),
  );
  const details = account.data ?? null;

  const toggle = async () => {
    setError(null);
    setPending(connected ? 'disconnecting' : 'connecting');
    try {
      if (connected) {
        await providers[store].disconnect();
        setConnection(store, 'disconnected');
      } else {
        await providers[store].connect();
        setConnection(store, 'connected');
      }
    } catch {
      setError(`Could not ${connected ? 'disconnect from' : 'connect to'} ${meta.name}. Try again.`);
    } finally {
      setPending(null);
    }
  };

  let statusText = connected ? 'Connected' : 'Not connected';
  if (pending === 'connecting') statusText = 'Connecting…';
  else if (pending === 'disconnecting') statusText = 'Disconnecting…';
  else if (connected && details?.username) statusText = `Connected as ${details.username}`;

  return (
    <li className={styles.row}>
      <span className={styles.mark} aria-hidden="true">
        {meta.initials}
      </span>
      <span className={styles.info}>
        <span className={styles.name}>{meta.name}</span>
        <span className={styles.status} data-connected={connected && !pending}>
          {statusText}
        </span>
        {connected && details?.membership && (
          <Tag variant="subscription">
            {details.membership.name} · {details.membership.active ? 'Active' : 'Inactive'}
          </Tag>
        )}
        {error && (
          <span className={styles.error} role="alert">
            {error}
          </span>
        )}
      </span>
      <Button
        className={styles.button}
        variant={connected ? 'danger' : 'accent'}
        disabled={pending !== null}
        aria-label={`${connected ? 'Disconnect' : 'Connect'} ${meta.name}`}
        onClick={() => {
          void toggle();
        }}
      >
        {connected ? 'Disconnect' : 'Connect'}
      </Button>
    </li>
  );
}
