import { LoadFailures } from '@/components/LoadFailures/LoadFailures';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { useLibrary } from '@/data/hooks';
import { libraryStats } from '@/data/library';
import { FriendsList } from './FriendsList';
import { ProfileHeader } from './ProfileHeader';
import styles from './ProfileScreen.module.css';
import { Showcase } from './Showcase';
import { StatTiles } from './StatTiles';

export function ProfileScreen() {
  const library = useLibrary();
  const games = library.data?.items ?? [];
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
        <StatTiles stats={libraryStats(games)} />
      )}
      <div className={styles.columns}>
        {loading ? <Skeleton height={320} radius="2xl" /> : <Showcase games={games} />}
        <FriendsList />
      </div>
    </>
  );
}
