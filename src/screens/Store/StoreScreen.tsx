import { useState } from 'react';
import { ChipGroup, type ChipOption } from '@/components/ChipGroup/ChipGroup';
import { StoreIcon } from '@/components/icons/icons';
import { LoadFailures } from '@/components/LoadFailures/LoadFailures';
import { Notice } from '@/components/Notice/Notice';
import { PageHeader } from '@/components/PageHeader/PageHeader';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { useCatalog, useOwnedGames } from '@/data/hooks';
import { emptyBecauseOfFailures, filterByStore, type StoreFilter } from '@/data/library';
import { cartTotals, cheapestPerGame } from '@/data/offers';
import { formatMoney } from '@/data/format';
import { STORE_META } from '@/data/stores';
import { STORE_IDS } from '@/data/types';
import { useAppStore } from '@/state/appStore';
import { CartPanel } from './CartPanel';
import { FeaturedOffer } from './FeaturedOffer';
import { OfferCard } from './OfferCard';
import styles from './StoreScreen.module.css';

const FILTERS: readonly ChipOption<StoreFilter>[] = [
  { value: 'all', label: 'All' },
  ...STORE_IDS.map((id) => ({ value: id, label: STORE_META[id].shortName })),
];

const CART_PANEL_ID = 'store-cart';

export function StoreScreen() {
  const catalog = useCatalog();
  const filter = useAppStore((s) => s.storeFilter);
  const setFilter = useAppStore((s) => s.setStoreFilter);
  const cart = useAppStore((s) => s.cart);
  const [cartOpen, setCartOpen] = useState(false);

  const offers = catalog.data?.items ?? [];
  const ownedIds = new Set(useOwnedGames().games.map((g) => g.id));
  const storeCounts = new Map<string, number>();
  for (const o of offers) storeCounts.set(o.canonicalId, (storeCounts.get(o.canonicalId) ?? 0) + 1);
  const featured = offers.find((o) => o.featured);
  const visible = filter === 'all' ? cheapestPerGame(offers) : filterByStore(offers, filter);
  const cartItems = cart.flatMap((id) => offers.filter((o) => o.id === id));
  const total = cartTotals(cartItems)
    .map((m) => formatMoney(m, { zero: 'amount' }))
    .join(' + ');
  const loading = catalog.status === 'loading' && !catalog.data;
  // When the stores in view failed to load, the error above already explains the empty grid.
  const emptyFromFailure = emptyBecauseOfFailures(catalog.data, filter, STORE_IDS);

  return (
    <>
      <PageHeader
        title="Store"
        subtitle="Compare prices and buy from any store"
        actions={
          <button
            type="button"
            className={styles.cartButton}
            aria-expanded={cartOpen}
            aria-controls={CART_PANEL_ID}
            onClick={() => {
              setCartOpen((open) => !open);
            }}
          >
            <StoreIcon size={18} />
            <span>
              Cart · {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'} · {total}
            </span>
          </button>
        }
      />

      {cartOpen && <CartPanel id={CART_PANEL_ID} items={cartItems} />}

      <ChipGroup label="Store" options={FILTERS} value={filter} onChange={setFilter} />

      <LoadFailures result={catalog} requested={STORE_IDS} what="store listings" />

      {loading ? (
        <>
          <span className="visuallyHidden" role="status">
            Loading store
          </span>
          <Skeleton height={320} radius="4xl" />
        </>
      ) : (
        featured && <FeaturedOffer offer={featured} />
      )}

      <section className={styles.section} aria-labelledby="store-grid-title">
        <h2 id="store-grid-title" className={styles.sectionTitle}>
          {filter === 'all' ? 'Trending everywhere' : `Trending on ${STORE_META[filter].name}`}
        </h2>
        {loading ? (
          <div className={styles.grid}>
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} height={230} radius="2xl" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          catalog.status === 'success' &&
          !emptyFromFailure && <Notice>Nothing listed on this store right now.</Notice>
        ) : (
          <div className={styles.grid}>
            {visible.map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                storeCount={storeCounts.get(offer.canonicalId)}
                owned={ownedIds.has(offer.canonicalId)}
              />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
