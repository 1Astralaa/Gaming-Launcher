import { GameArt } from '@/components/GameArt/GameArt';
import { Tag } from '@/components/Tag/Tag';
import { offerTag } from '@/data/offers';
import { STORE_META } from '@/data/stores';
import type { Offer } from '@/data/types';
import { CartToggle } from './CartToggle';
import styles from './OfferCard.module.css';
import { Price } from './Price';

export function OfferCard({ offer }: { offer: Offer }) {
  const tag = offerTag(offer);
  return (
    <article className={styles.card} aria-label={`${offer.title} on ${STORE_META[offer.store].name}`}>
      <GameArt art={offer.art} height={120} align="spread">
        <Tag variant="store">{STORE_META[offer.store].shortName}</Tag>
        {tag && <Tag variant={offer.inSubscription ? 'subscription' : 'sale'}>{tag}</Tag>}
      </GameArt>
      <div className={styles.body}>
        <h3 className={styles.title}>{offer.title}</h3>
        <span className={styles.genre}>{offer.genre}</span>
        <div className={styles.footer}>
          <Price offer={offer} />
          <CartToggle offer={offer} />
        </div>
      </div>
    </article>
  );
}
