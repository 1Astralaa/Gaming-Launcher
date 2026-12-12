import { useState } from 'react';
import { Card } from '@/components/Card/Card';
import { ChipGroup, type ChipOption } from '@/components/ChipGroup/ChipGroup';
import { useAccounts, useConnectedStores } from '@/data/hooks';
import { STORE_META } from '@/data/stores';
import { STORE_IDS, type StoreId } from '@/data/types';
import styles from './AccountsSection.module.css';
import { ConnectedAccount } from './ConnectedAccount';
import { GogAccount } from './GogAccount';
import { ItchAccount } from './ItchAccount';
import { SteamAccount } from './SteamAccount';

const OPTIONS: readonly ChipOption<StoreId>[] = STORE_IDS.map((id) => ({
  value: id,
  label: STORE_META[id].name,
}));

function listNames(stores: readonly StoreId[]): string {
  return stores.map((s) => STORE_META[s].name).join(', ');
}

/** The chosen store: its account if linked, else its own way of signing in. */
function StoreAccount({ store }: { store: StoreId }) {
  const account = useAccounts().data?.find((a) => a.store === store);
  if (store === 'steam') return <SteamAccount />;
  if (account?.status === 'connected') return <ConnectedAccount account={account} />;
  if (store === 'gog') return <GogAccount />;
  if (store === 'itch') return <ItchAccount />;
  const name = STORE_META[store].name;
  return (
    <p className={styles.note}>
      Connecting {name} is coming in a later Nexus update. {name} games installed on this PC already show in
      your Library.
    </p>
  );
}

/**
 * Store accounts: pick a store, then link or unlink it. Nexus shows only
 * real data, so the Library stays empty (apart from games found on this
 * PC) until a store is linked.
 */
export function AccountsSection() {
  const { connected, checked } = useConnectedStores();
  const [store, setStore] = useState<StoreId>('steam');

  return (
    <Card title="Store accounts">
      <p className={styles.note} role="status">
        {!checked
          ? 'Checking accounts…'
          : connected.length === 0
            ? 'No stores connected yet. Choose a store to connect it.'
            : `Connected: ${listNames(connected)}.`}
      </p>
      <ChipGroup label="Choose a store" options={OPTIONS} value={store} onChange={setStore} />
      <section className={styles.panel} aria-labelledby="account-store-heading">
        <h3 id="account-store-heading" className={styles.heading}>
          {STORE_META[store].name}
        </h3>
        <StoreAccount store={store} />
      </section>
    </Card>
  );
}
