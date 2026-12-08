import { useState } from 'react';
import { Button } from '@/components/Button/Button';
import { discountPercent } from '@/data/format';
import type { Offer } from '@/data/types';
import { useAppStore } from '@/state/appStore';
import styles from './FeaturedOffer.module.css';
import { PriceComparison } from './PriceComparison';
import { TrailerPlayer } from './TrailerPlayer';

export function FeaturedOffer({ offer }: { offer: Offer }) {
  const autoplay = useAppStore((s) => s.settings.autoplayTrailers);
  // With autoplay on, the trailer starts as soon as the Store opens.
  const [trailerOpen, setTrailerOpen] = useState(autoplay && offer.trailer !== undefined);
  const [startedByUser, setStartedByUser] = useState(false);
  const percent = discountPercent(offer.price, offer.regularPrice);

  return (
    <section
      className={styles.featured}
      style={{ backgroundColor: offer.art.placeholderColor }}
      aria-labelledby="featured-title"
    >
      <div className={styles.info}>
        <span className={styles.badge}>
          Featured{percent !== null && percent > 0 ? ` · ${percent}% off` : ''}
        </span>
        <h2 id="featured-title" className={styles.title}>
          {offer.title}
        </h2>
        {trailerOpen && offer.trailer ? (
          <>
            <TrailerPlayer
              trailer={offer.trailer}
              title={offer.title}
              autoStart={autoplay || startedByUser}
            />
            <div>
              <Button
                size="sm"
                onClick={() => {
                  setTrailerOpen(false);
                }}
              >
                Close trailer
              </Button>
            </div>
          </>
        ) : (
          <>
            {offer.description && <p className={styles.description}>{offer.description}</p>}
            {offer.trailer && (
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.watch}
                  onClick={() => {
                    setStartedByUser(true);
                    setTrailerOpen(true);
                  }}
                >
                  Watch trailer
                </button>
                <span className={styles.hint}>Trailer volume follows Settings</span>
              </div>
            )}
          </>
        )}
      </div>
      <PriceComparison canonicalId={offer.canonicalId} title={offer.title} />
    </section>
  );
}
