import type { Offer } from '@/data/types';
import { STORE_META } from '@/data/stores';
import { useAppStore } from '@/state/appStore';
import styles from './CartToggle.module.css';

interface CartToggleProps {
  offer: Offer;
  /** "full" says "Add to cart" in a secondary style, for rows that also have a Buy button. */
  variant?: 'compact' | 'full';
}

/** "Add" / "In cart" toggle for one offer. */
export function CartToggle({ offer, variant = 'compact' }: CartToggleProps) {
  const inCart = useAppStore((s) => s.cart.some((o) => o.id === offer.id));
  const toggle = useAppStore((s) => s.toggleCartItem);
  return (
    <button
      type="button"
      className={styles.toggle}
      data-variant={variant}
      aria-pressed={inCart}
      aria-label={`Add ${offer.title} from ${STORE_META[offer.store].name} to cart`}
      onClick={() => {
        toggle(offer);
      }}
    >
      {inCart ? 'In cart' : variant === 'full' ? 'Add to cart' : 'Add'}
    </button>
  );
}
