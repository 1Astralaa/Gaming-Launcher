import { useState } from 'react';
import { Button } from '@/components/Button/Button';
import { discountPercent } from '@/data/format';
import { useOfferDetails } from '@/data/hooks';
import type { Offer } from '@/data/types';
import { useAppStore } from '@/state/appStore';
import styles from './FeaturedOffer.module.css';
import { PriceComparison } from './PriceComparison';
import { TrailerPlayer } from './TrailerPlayer';

/** The featured sale: description and trailer from its store page, and its price on each store. */
export function FeaturedOffer({ offer }: { offer: Offer }) {
  const autoplay = useAppStore((s) => s.settings.autoplayTrailers);
  const details = useOfferDetails(offer).data ?? null;
  const trailer = details?.trailer;
  // null until the user opens or closes the trailer; with autoplay on it opens once one loads.
  const [choice, setChoice] = useState<'open' | 'closed' | null>(null);
  const trailerOpen = trailer !== undefined && (choice === 'open' || (choice === null && autoplay));
  const percent = discountPercent(offer.price, offer.regularPrice);
  const description = details?.description ?? offer.description;

  return (
    <section
      className={styles.featured}
      style={{
        backgroundColor: offer.art.placeholderColor,
        backgroundImage: offer.art.coverUrl
          ? `linear-gradient(var(--color-art-scrim), var(--color-art-scrim)), url("${offer.art.coverUrl}")`
          : undefined,
      }}
      aria-labelledby="featured-title"
    >
      <div className={styles.info}>
        <span className={styles.badge}>
          Featured{percent !== null && percent > 0 ? ` · ${percent}% off` : ''}
        </span>
        <h2 id="featured-title" className={styles.title}>
          {offer.title}
        </h2>
        {trailerOpen ? (
          <>
            <TrailerPlayer trailer={trailer} title={offer.title} autoStart={choice === 'open' || autoplay} />
            <div>
              <Button
                size="sm"
                onClick={() => {
                  setChoice('closed');
                }}
              >
                Close trailer
              </Button>
            </div>
          </>
        ) : (
          <>
            {description && <p className={styles.description}>{description}</p>}
            {trailer && (
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.watch}
                  onClick={() => {
                    setChoice('open');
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
      <PriceComparison title={offer.title} />
    </section>
  );
}
