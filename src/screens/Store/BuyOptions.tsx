import { Button } from '@/components/Button/Button';
import { Tag } from '@/components/Tag/Tag';
import { STORE_META } from '@/data/stores';
import type { Offer, StoreId } from '@/data/types';
import { hasCheckoutWindow } from '@/platform/checkout';
import { useAppStore } from '@/state/appStore';
import styles from './BuyOptions.module.css';
import { CartToggle } from './CartToggle';
import { Price } from './Price';
import { buyOnStore } from './purchase';

interface BuyOptionsProps {
  title: string;
  /** Cheapest first. */
  offers: readonly Offer[];
  /** Stores the user already owns the game on. */
  ownedOn: readonly StoreId[];
}

/** One row per store selling the game: price, Buy and Add to cart, or "In your library". */
export function BuyOptions({ title, offers, ownedOn }: BuyOptionsProps) {
  const cheapest = offers[0]?.price.amountMinor;
  const inBrowser = useAppStore((s) => s.settings.checkoutIn === 'browser') || !hasCheckoutWindow();
  return (
    <section className={styles.panel} aria-labelledby="buy-options">
      <h2 id="buy-options" className={styles.heading}>
        Buy from
      </h2>
      <ul className={styles.list}>
        {offers.map((offer) => {
          const store = STORE_META[offer.store].name;
          const owned = ownedOn.includes(offer.store);
          return (
            <li key={offer.id} className={styles.row}>
              <span className={styles.store}>
                {store}
                {offer.inSubscription && <Tag variant="subscription">Game Pass</Tag>}
              </span>
              <span className={styles.end}>
                <Price offer={offer} best={offer.price.amountMinor === cheapest} />
                {owned ? (
                  <span className={styles.owned}>In your library</span>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="accent"
                      aria-label={`Buy ${title} on ${store}`}
                      onClick={() => {
                        void buyOnStore(offer);
                      }}
                    >
                      Buy
                    </Button>
                    <CartToggle offer={offer} variant="full" />
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <p className={styles.note}>
        Buy opens the store&apos;s own page {inBrowser ? 'in your browser' : 'in a Aether window'}. You sign
        in and pay on the store&apos;s site; Aether never sees your payment details.
      </p>
    </section>
  );
}
