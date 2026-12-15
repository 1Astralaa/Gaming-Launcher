import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ChipGroup, type ChipOption } from '@/components/ChipGroup/ChipGroup';
import { StoreIcon } from '@/components/icons/icons';
import { LoadFailures } from '@/components/LoadFailures/LoadFailures';
import { Notice } from '@/components/Notice/Notice';
import { PageHeader } from '@/components/PageHeader/PageHeader';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { CATALOG_STORES } from '@/data/catalog';
import { storeCatalogAvailable, useCatalog, useOwnedGames } from '@/data/hooks';
import { emptyBecauseOfFailures, filterByStore, type StoreFilter } from '@/data/library';
import { cartTotalText, cheapestPerGame } from '@/data/offers';
import { STORE_META } from '@/data/stores';
import { useAppStore } from '@/state/appStore';
import { CartPanel } from './CartPanel';
import { FeaturedOffer } from './FeaturedOffer';
import { OfferCard } from './OfferCard';
import { OtherStores } from './OtherStores';
import { StoreSearch } from './StoreSearch';
import styles from './StoreScreen.module.css';

const FILTERS: readonly ChipOption<StoreFilter>[] = [
  { value: 'all', label: 'All' },
  ...CATALOG_STORES.map((id) => ({ value: id, label: STORE_META[id].shortName })),
];

const CART_PANEL_ID = 'store-cart';

export function StoreScreen() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q')?.trim() ?? '';
  const catalog = useCatalog(query);
  const storedFilter = useAppStore((s) => s.storeFilter);
  const filter = FILTERS.some((f) => f.value === storedFilter) ? storedFilter : 'all';
  const setFilter = useAppStore((s) => s.setStoreFilter);
  const cartItems = useAppStore((s) => s.cart);
  const [cartOpen, setCartOpen] = useState(false);

  const offers = catalog.data?.items ?? [];
  const ownedIds = new Set(useOwnedGames().games.map((g) => g.id));
  const storeCounts = new Map<string, number>();
  for (const o of offers) storeCounts.set(o.canonicalId, (storeCounts.get(o.canonicalId) ?? 0) + 1);
  const featured = query ? undefined : offers.find((o) => o.featured);
  const visible = filter === 'all' ? cheapestPerGame(offers) : filterByStore(offers, filter);
  const available = storeCatalogAvailable();
  const loading = available && catalog.status === 'loading' && !catalog.data;
  // When the stores in view failed to load, the error above already explains the empty grid.
  const emptyFromFailure = emptyBecauseOfFailures(catalog.data, filter, CATALOG_STORES);
  const heading = query
    ? `Results for “${query}”`
    : filter === 'all'
      ? 'Popular on Steam and GOG'
      : `Popular on ${STORE_META[filter].name}`;

  return (
    <>
      <PageHeader
        title="Store"
        subtitle="Real prices from Steam and GOG, bought on the store's own page"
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
              Cart · {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'}
              {cartItems.length > 0 ? ` · ${cartTotalText(cartItems)}` : ''}
            </span>
          </button>
        }
      />

      {cartOpen && <CartPanel id={CART_PANEL_ID} items={cartItems} />}

      <div className={styles.controls}>
        <StoreSearch
          key={query}
          initial={query}
          onSearch={(q) => {
            setParams(q ? { q } : {});
          }}
        />
        <ChipGroup label="Store" options={FILTERS} value={filter} onChange={setFilter} />
      </div>

      {!available ? (
        <Notice>The Store lists games and prices in the Aether desktop app.</Notice>
      ) : (
        <>
          <LoadFailures result={catalog} requested={CATALOG_STORES} what="store listings" />

          {loading ? (
            <>
              <span className="visuallyHidden" role="status">
                Loading store
              </span>
              {!query && <Skeleton height={320} radius="4xl" />}
            </>
          ) : (
            featured && filter !== 'gog' && <FeaturedOffer offer={featured} />
          )}

          <section className={styles.section} aria-labelledby="store-grid-title">
            <h2 id="store-grid-title" className={styles.sectionTitle}>
              {heading}
            </h2>
            {loading ? (
              <div className={styles.grid}>
                {Array.from({ length: 8 }, (_, i) => (
                  <Skeleton key={i} height={230} radius="2xl" />
                ))}
              </div>
            ) : visible.length === 0 ? (
              catalog.status === 'success' &&
              !emptyFromFailure && (
                <Notice>{query ? 'No games match that search.' : 'Nothing listed here right now.'}</Notice>
              )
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
      )}

      <OtherStores query={query} />
    </>
  );
}
