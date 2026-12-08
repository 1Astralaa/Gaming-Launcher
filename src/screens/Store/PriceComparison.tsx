import { Skeleton } from '@/components/Skeleton/Skeleton';
import { useOfferComparison } from '@/data/hooks';
import { STORE_META } from '@/data/stores';
import { CartToggle } from './CartToggle';
import { Price } from './Price';
import styles from './PriceComparison.module.css';

/** The same game's price on every store that sells it. The cheapest is highlighted. */
export function PriceComparison({ canonicalId, title }: { canonicalId: string; title: string }) {
  const result = useOfferComparison(canonicalId);
  const offers = result.data?.items ?? [];
  const cheapest = offers[0]?.price.amountMinor;

  return (
    <section className={styles.panel} aria-labelledby="price-comparison">
      <h3 id="price-comparison" className={styles.heading}>
        Price across stores
      </h3>
      {result.status === 'loading' && offers.length === 0 ? (
        <>
          <span className="visuallyHidden" role="status">
            Loading prices for {title}
          </span>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} height={44} />
          ))}
        </>
      ) : offers.length === 0 ? (
        <p className={styles.empty}>
          {result.status === 'error' ? 'Prices could not be loaded.' : 'No store lists this game right now.'}
        </p>
      ) : (
        <ul className={styles.list}>
          {offers.map((offer) => (
            <li key={offer.id} className={styles.row}>
              <span className={styles.store}>{STORE_META[offer.store].name}</span>
              <span className={styles.end}>
                <Price offer={offer} best={offer.price.amountMinor === cheapest} />
                <CartToggle offer={offer} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
