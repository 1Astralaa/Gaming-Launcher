import { Button } from '@/components/Button/Button';
import { moveFocusWithArrows } from '@/components/keyboard/arrowFocus';
import { STORE_META } from '@/data/stores';
import type { StoreId } from '@/data/types';
import { hasCheckoutWindow } from '@/platform/checkout';
import { openStoreSearch } from '@/platform/storefront';
import { useAppStore } from '@/state/appStore';
import styles from './OtherStores.module.css';

/** Stores with no catalog Aether can read: their own search opens instead. */
const OTHER_STORES: readonly StoreId[] = ['epic', 'itch', 'xbox'];

/** Buttons that open Epic, itch.io and Xbox's own search in the Aether store window. */
export function OtherStores({ query }: { query: string }) {
  const inBrowser = useAppStore((s) => s.settings.checkoutIn === 'browser') || !hasCheckoutWindow();
  return (
    <section className={styles.section} aria-labelledby="other-stores-title">
      <h2 id="other-stores-title" className={styles.title}>
        Other stores
      </h2>
      <p className={styles.note}>
        Epic Games, itch.io and Xbox do not share their catalogs with other apps, so Aether opens their own
        search {inBrowser ? 'in your browser' : 'in a Aether window'}
        {query ? ` for “${query}”` : ''}.
      </p>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrow keys bubble up from the buttons inside */}
      <div
        role="group"
        aria-label="Search other stores"
        className={styles.row}
        onKeyDown={moveFocusWithArrows}
      >
        {OTHER_STORES.map((store) => (
          <Button
            key={store}
            onClick={() => {
              void openStoreSearch(store, query, inBrowser);
            }}
          >
            {query ? `Search ${STORE_META[store].name}` : `Browse ${STORE_META[store].name}`}
          </Button>
        ))}
      </div>
    </section>
  );
}
