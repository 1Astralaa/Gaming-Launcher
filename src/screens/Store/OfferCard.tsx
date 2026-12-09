import { Link } from 'react-router';
import { GameArt } from '@/components/GameArt/GameArt';
import { Tag } from '@/components/Tag/Tag';
import { offerTag } from '@/data/offers';
import { STORE_META } from '@/data/stores';
import type { Offer } from '@/data/types';
import { CartToggle } from './CartToggle';
import styles from './OfferCard.module.css';
import { Price } from './Price';

interface OfferCardProps {
  offer: Offer;
  /** How many stores sell this game. */
  storeCount?: number;
  /** The user already owns a copy on some store. */
  owned?: boolean;
}

export function OfferCard({ offer, storeCount = 1, owned = false }: OfferCardProps) {
  const tag = offerTag(offer);
  return (
    <article className={styles.card} aria-label={`${offer.title} on ${STORE_META[offer.store].name}`}>
      <GameArt art={offer.art} height={120} align="spread">
        <Tag variant="store">{STORE_META[offer.store].shortName}</Tag>
        {tag && <Tag variant={offer.inSubscription ? 'subscription' : 'sale'}>{tag}</Tag>}
      </GameArt>
      <div className={styles.body}>
        <h3 className={styles.title}>
          <Link to={`/store/game/${encodeURIComponent(offer.canonicalId)}`} className={styles.titleLink}>
            {offer.title}
          </Link>
        </h3>
        <span className={styles.genre}>
          {[offer.genre, storeCount > 1 ? `${String(storeCount)} stores` : '', owned ? 'Owned' : '']
            .filter(Boolean)
            .join(' · ')}
        </span>
        <div className={styles.footer}>
          <Price offer={offer} />
          <CartToggle offer={offer} />
        </div>
      </div>
    </article>
  );
}
