import type { Offer } from '@/data/types';
import { STORE_META } from '@/data/stores';
import { useAppStore } from '@/state/appStore';
import styles from './CartToggle.module.css';

/** "Add" / "In cart" toggle for one offer. */
export function CartToggle({ offer }: { offer: Offer }) {
  const inCart = useAppStore((s) => s.cart.includes(offer.id));
  const toggle = useAppStore((s) => s.toggleCartItem);
  return (
    <button
      type="button"
      className={styles.toggle}
      aria-pressed={inCart}
      aria-label={`Add ${offer.title} from ${STORE_META[offer.store].name} to cart`}
      onClick={() => {
        toggle(offer.id);
      }}
    >
      {inCart ? 'In cart' : 'Add'}
    </button>
  );
}
