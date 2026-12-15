import { Link, useParams } from 'react-router';
import { LoadFailures } from '@/components/LoadFailures/LoadFailures';
import { Notice } from '@/components/Notice/Notice';
import { PageHeader } from '@/components/PageHeader/PageHeader';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { CATALOG_STORES } from '@/data/catalog';
import { storeCatalogAvailable, useOfferComparison, useOfferDetails, useOwnedGames } from '@/data/hooks';
import { slugify } from '@/data/installed';
import { storesOf } from '@/data/owned';
import { STORE_META } from '@/data/stores';
import { BuyOptions } from './BuyOptions';
import styles from './StoreGameScreen.module.css';
import { TrailerPlayer } from './TrailerPlayer';

function listStores(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
}

/** One page per game: its price on Steam and GOG, each with its own Buy button. */
export function StoreGameScreen() {
  const { title: requested = '' } = useParams();
  const comparison = useOfferComparison(requested);
  const offers = comparison.data?.items ?? [];
  const steamOffer = offers.find((o) => o.store === 'steam');
  const details = useOfferDetails(steamOffer).data ?? null;
  const owned = useOwnedGames().games.find((g) => g.id === slugify(requested));
  const lead = steamOffer ?? offers[0];
  const title = lead?.title ?? owned?.title ?? requested;
  const loading = comparison.status === 'loading' && !comparison.data;
  const ownedOn = owned ? storesOf(owned) : [];
  const art = lead?.art ?? owned?.art;

  return (
    <>
      <PageHeader
        eyebrow="Store"
        title={title}
        subtitle={details?.genre || lead?.genre || owned?.genre}
        actions={
          <Link to="/store" className={styles.back}>
            Back to Store
          </Link>
        }
      />

      {owned && (
        <Notice
          action={
            <Link to={`/library?game=${encodeURIComponent(owned.id)}`} className={styles.libraryLink}>
              Open in Library
            </Link>
          }
        >
          You own this on {listStores(ownedOn.map((s) => STORE_META[s].name))}. Each store sells its own
          licence, so buying on another store gets you a separate copy.
        </Notice>
      )}

      {!storeCatalogAvailable() ? (
        <Notice>Prices are shown in the Aether desktop app.</Notice>
      ) : (
        <>
          <LoadFailures result={comparison} requested={CATALOG_STORES} what="prices" />
          {loading ? (
            <>
              <span className="visuallyHidden" role="status">
                Loading prices
              </span>
              <Skeleton height={220} radius="2xl" />
            </>
          ) : offers.length === 0 ? (
            comparison.status === 'success' &&
            comparison.data.failures.length === 0 && (
              <Notice>Steam and GOG do not sell a game with this exact title.</Notice>
            )
          ) : (
            <div className={styles.layout}>
              <section
                className={styles.about}
                style={{
                  backgroundColor: art?.placeholderColor,
                  backgroundImage: art?.coverUrl
                    ? `linear-gradient(var(--color-art-scrim), var(--color-art-scrim)), url("${art.coverUrl}")`
                    : undefined,
                }}
                aria-labelledby="about-game"
              >
                <h2 id="about-game" className={styles.aboutTitle}>
                  About {title}
                </h2>
                <p className={styles.description}>
                  {details?.description ||
                    `${title} is sold on ${listStores(offers.map((o) => STORE_META[o.store].name))}.`}
                </p>
                {details?.trailer && (
                  <TrailerPlayer trailer={details.trailer} title={title} autoStart={false} />
                )}
              </section>
              <BuyOptions title={title} offers={offers} ownedOn={ownedOn} />
            </div>
          )}
        </>
      )}
    </>
  );
}
