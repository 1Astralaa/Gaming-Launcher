import { LoadFailures } from '@/components/LoadFailures/LoadFailures';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { useOwnedGames } from '@/data/hooks';
import { ownedStats, progressCopy } from '@/data/owned';
import { FriendsList } from './FriendsList';
import { ProfileHeader } from './ProfileHeader';
import styles from './ProfileScreen.module.css';
import { Showcase } from './Showcase';
import { StatTiles } from './StatTiles';

export function ProfileScreen() {
  const library = useOwnedGames();
  // One showcase entry per game: total play time, achievements from one store copy.
  const games = library.games.map((g) => ({ ...progressCopy(g), playtimeMinutes: g.playtimeMinutes }));
  const loading = library.status === 'loading' && !library.data;

  return (
    <>
      <ProfileHeader />
      <LoadFailures result={library} requested={library.connected} what="games" />
      {loading ? (
        <>
          <span className="visuallyHidden" role="status">
            Loading your stats
          </span>
          <Skeleton height={104} radius="2xl" />
        </>
      ) : (
        <StatTiles stats={ownedStats(library.games)} />
      )}
      <div className={styles.columns}>
        {loading ? <Skeleton height={320} radius="2xl" /> : <Showcase games={games} />}
        <FriendsList />
      </div>
    </>
  );
}
