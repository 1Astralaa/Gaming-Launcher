import { Button } from '@/components/Button/Button';
import { cartTotals } from '@/data/offers';
import { formatMoney } from '@/data/format';
import { providers } from '@/data';
import { STORE_META } from '@/data/stores';
import type { Offer } from '@/data/types';
import { openExternal } from '@/platform/openExternal';
import { useAppStore } from '@/state/appStore';
import styles from './CartPanel.module.css';

interface CartPanelProps {
  id: string;
  items: readonly Offer[];
}

/**
 * Cart contents with a running total. Nexus does not take payment: each item's
 * button opens that store's own page to buy it there.
 */
export function CartPanel({ id, items }: CartPanelProps) {
  const remove = useAppStore((s) => s.removeFromCart);
  const clear = useAppStore((s) => s.clearCart);
  const total = cartTotals(items)
    .map((m) => formatMoney(m, { zero: 'amount' }))
    .join(' + ');

  return (
    <section id={id} className={styles.panel} aria-labelledby={`${id}-heading`}>
      <div className={styles.header}>
        <h2 id={`${id}-heading`} className={styles.heading}>
          Cart
        </h2>
        {items.length > 0 && (
          <Button size="sm" onClick={clear}>
            Clear cart
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <p className={styles.empty}>Your cart is empty. Add games from the list below.</p>
      ) : (
        <>
          <ul className={styles.list}>
            {items.map((offer) => {
              const store = STORE_META[offer.store].name;
              return (
                <li key={offer.id} className={styles.item}>
                  <span
                    className={styles.swatch}
                    style={{ backgroundColor: offer.art.placeholderColor }}
                    aria-hidden="true"
                  />
                  <span className={styles.name}>
                    <span className={styles.title}>{offer.title}</span>
                    <span className={styles.store}>{store}</span>
                  </span>
                  <span className={styles.price}>{formatMoney(offer.price)}</span>
                  <Button
                    size="sm"
                    variant="accent"
                    onClick={() => {
                      void openExternal(providers[offer.store].getPurchaseTarget(offer.productId).webUrl);
                    }}
                  >
                    Buy on {store}
                  </Button>
                  <Button
                    size="sm"
                    aria-label={`Remove ${offer.title} (${store}) from cart`}
                    onClick={() => {
                      remove(offer.id);
                    }}
                  >
                    Remove
                  </Button>
                </li>
              );
            })}
          </ul>
          <div className={styles.footer}>
            <span className={styles.note}>Purchases are completed on each store&apos;s own site.</span>
            <span className={styles.total}>
              Total <strong>{total}</strong>
            </span>
          </div>
        </>
      )}
    </section>
  );
}
