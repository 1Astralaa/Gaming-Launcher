import { formatMoney } from '@/data/format';
import type { Offer } from '@/data/types';
import styles from './Price.module.css';

/** Current price, with the pre-sale price struck through when discounted. */
export function Price({ offer, best = false }: { offer: Offer; best?: boolean }) {
  const onSale = offer.regularPrice && offer.regularPrice.amountMinor > offer.price.amountMinor;
  return (
    <span className={styles.price}>
      {onSale && offer.regularPrice && (
        <s className={styles.regular}>
          <span className="visuallyHidden">Was </span>
          {formatMoney(offer.regularPrice)}
        </s>
      )}
      <span className={styles.current} data-best={best}>
        {onSale && <span className="visuallyHidden">now </span>}
        {formatMoney(offer.price)}
        {best && <span className="visuallyHidden"> (lowest price)</span>}
      </span>
    </span>
  );
}
