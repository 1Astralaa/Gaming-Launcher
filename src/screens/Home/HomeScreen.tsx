import { useState } from 'react';
import { Link } from 'react-router';
import { LoadFailures } from '@/components/LoadFailures/LoadFailures';
import { Notice } from '@/components/Notice/Notice';
import { PageHeader } from '@/components/PageHeader/PageHeader';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { useOwnedGames } from '@/data/hooks';
import { sortGames } from '@/data/library';
import { ownedStats } from '@/data/owned';
import { greetingFor, PLAYER_LEVEL } from '@/data/player';
import { useAppStore } from '@/state/appStore';
import { ContinuePlaying } from './ContinuePlaying';
import { RecentlyPlayed } from './RecentlyPlayed';
import { SearchBox } from './SearchBox';
import { Shortcuts } from './Shortcuts';

const RECENT_COUNT = 4;

export function HomeScreen() {
  const displayName = useAppStore((s) => s.profile.displayName);
  const library = useOwnedGames();
  const [heroIndex, setHeroIndex] = useState(0);

  const games = library.games;
  const recent = sortGames(
    games.filter((g) => g.lastPlayedAt !== null),
    'recent',
  ).slice(0, RECENT_COUNT);
  const stats = ownedStats(games);
  const loading = library.status === 'loading' && !library.data;

  return (
    <>
      <PageHeader eyebrow={greetingFor()} title={`Welcome back, ${displayName}`} actions={<SearchBox />} />

      <LoadFailures result={library} requested={library.connected} what="games" />

      {loading ? (
        <>
          <span className="visuallyHidden" role="status">
            Loading your recent games
          </span>
          <Skeleton height={280} radius="4xl" />
        </>
      ) : recent.length > 0 ? (
        <ContinuePlaying games={recent} index={heroIndex} onIndexChange={setHeroIndex} />
      ) : library.connected.length === 0 ? (
        <Notice action={<Link to="/settings">Connect a store</Link>}>
          Connect a store account to see your games here.
        </Notice>
      ) : (
        library.status === 'success' && <Notice>Games you play will show up here.</Notice>
      )}

      <Shortcuts
        gameCount={stats.games}
        connectedCount={library.connected.length}
        achievementsUnlocked={stats.achievementsUnlocked}
        level={PLAYER_LEVEL}
      />

      {recent.length > 0 && <RecentlyPlayed games={recent} activeIndex={heroIndex} onPick={setHeroIndex} />}
    </>
  );
}
