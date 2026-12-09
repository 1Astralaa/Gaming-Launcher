import { Link, useParams } from 'react-router';
import { LoadFailures } from '@/components/LoadFailures/LoadFailures';
import { Notice } from '@/components/Notice/Notice';
import { PageHeader } from '@/components/PageHeader/PageHeader';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { useOfferComparison, useOwnedGames } from '@/data/hooks';
import { storesOf } from '@/data/owned';
import { STORE_META } from '@/data/stores';
import { STORE_IDS } from '@/data/types';
import { BuyOptions } from './BuyOptions';
import styles from './StoreGameScreen.module.css';

function listStores(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
}

/** One page per game: every store that sells it, with its own Buy button. */
export function StoreGameScreen() {
  const { gameId = '' } = useParams();
  const comparison = useOfferComparison(gameId);
  const owned = useOwnedGames().games.find((g) => g.id === gameId);
  const offers = comparison.data?.items ?? [];
  const lead = offers.find((o) => o.description) ?? offers[0];
  const title = lead?.title ?? owned?.title ?? 'Game';
  const loading = comparison.status === 'loading' && !comparison.data;
  const ownedOn = owned ? storesOf(owned) : [];

  return (
    <>
      <PageHeader
        eyebrow="Store"
        title={loading && !owned ? 'Loading game' : title}
        subtitle={lead?.genre ?? owned?.genre}
        actions={
          <Link to="/store" className={styles.back}>
            Back to Store
          </Link>
        }
      />

      <LoadFailures result={comparison} requested={STORE_IDS} what="prices" />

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

      {loading ? (
        <>
          <span className="visuallyHidden" role="status">
            Loading prices
          </span>
          <Skeleton height={220} radius="2xl" />
        </>
      ) : offers.length === 0 ? (
        comparison.status === 'success' &&
        comparison.data.failures.length === 0 && <Notice>No store sells this game right now.</Notice>
      ) : (
        <div className={styles.layout}>
          <section
            className={styles.about}
            style={{ backgroundColor: (lead ?? offers[0])?.art.placeholderColor }}
            aria-labelledby="about-game"
          >
            <h2 id="about-game" className={styles.aboutTitle}>
              About {title}
            </h2>
            <p className={styles.description}>
              {lead?.description ??
                `${title} is sold on ${String(offers.length)} store${offers.length === 1 ? '' : 's'}.`}
            </p>
          </section>
          <BuyOptions title={title} offers={offers} ownedOn={ownedOn} />
        </div>
      )}
    </>
  );
}
