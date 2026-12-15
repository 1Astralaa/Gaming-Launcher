import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/Button/Button';
import { ChipGroup, type ChipOption } from '@/components/ChipGroup/ChipGroup';
import { LoadFailures } from '@/components/LoadFailures/LoadFailures';
import { Notice } from '@/components/Notice/Notice';
import { PageHeader } from '@/components/PageHeader/PageHeader';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { useOwnedGames } from '@/data/hooks';
import { emptyBecauseOfFailures, sortGames, type LibrarySort, type StoreFilter } from '@/data/library';
import { ownedOnStore } from '@/data/owned';
import { STORE_META } from '@/data/stores';
import { STORE_IDS } from '@/data/types';
import { useAppStore } from '@/state/appStore';
import { GameCard } from './GameCard';
import { GameDetails } from './GameDetails';
import styles from './LibraryScreen.module.css';
import { searchGames } from './librarySearch';

const SORT_OPTIONS: readonly ChipOption<LibrarySort>[] = [
  { value: 'recent', label: 'Recent' },
  { value: 'playtime', label: 'Play time' },
  { value: 'alpha', label: 'A–Z' },
];

export function LibraryScreen() {
  const library = useOwnedGames();
  const view = useAppStore((s) => s.library);
  const setLibraryView = useAppStore((s) => s.setLibraryView);
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const [selectedId, setSelectedId] = useState<string | null>(params.get('game'));

  // Connected stores, plus stores of games found on this PC.
  const stores = STORE_IDS.filter(
    (id) => library.connected.includes(id) || library.games.some((g) => g.copies.some((c) => c.store === id)),
  );
  const filter: StoreFilter = view.filter === 'all' || stores.includes(view.filter) ? view.filter : 'all';
  const filterOptions: ChipOption<StoreFilter>[] = [
    { value: 'all', label: 'All' },
    ...stores.map((id) => ({ value: id, label: STORE_META[id].shortName })),
  ];

  const visible = sortGames(ownedOnStore(searchGames(library.games, query), filter), view.sort);
  // Older links name one store copy (steam:123); those still select the game.
  const selected =
    visible.find((g) => g.id === selectedId || g.copies.some((c) => c.id === selectedId)) ?? visible[0];
  const hours = Math.floor(visible.reduce((sum, g) => sum + g.playtimeMinutes, 0) / 60);
  const loading = library.status === 'loading' && !library.data;
  // When the stores in view failed to load, the error above already explains the empty grid.
  const emptyFromFailure = emptyBecauseOfFailures(library.data, filter, library.connected);

  return (
    <>
      <PageHeader
        title="Library"
        subtitle={loading ? 'Loading your games' : `${visible.length} games · ${hours} hours played`}
        actions={
          <ChipGroup
            label="Sort by"
            options={SORT_OPTIONS}
            value={view.sort}
            onChange={(sort) => {
              setLibraryView({ sort });
            }}
          />
        }
      />

      {stores.length > 0 && (
        <ChipGroup
          label="Filter by store"
          options={filterOptions}
          value={filter}
          onChange={(value) => {
            setLibraryView({ filter: value });
          }}
        />
      )}

      {query && (
        <Notice
          action={
            <Button
              size="sm"
              onClick={() => {
                params.delete('q');
                setParams(params);
              }}
            >
              Clear search
            </Button>
          }
        >
          Showing games matching “{query}”
        </Notice>
      )}

      <LoadFailures result={library} requested={library.connected} what="games" />

      {!loading && library.connected.length === 0 && (
        <Notice action={<Link to="/settings">Connect a store</Link>}>
          {visible.length > 0
            ? 'No store accounts are connected yet. These games were found on this PC.'
            : 'No store accounts are connected, so there are no games to show.'}
        </Notice>
      )}

      {loading ? (
        <div className={styles.layout}>
          <span className="visuallyHidden" role="status">
            Loading your games
          </span>
          <div className={styles.grid}>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} height={190} radius="2xl" />
            ))}
          </div>
        </div>
      ) : visible.length === 0 ? (
        library.status === 'success' &&
        library.connected.length > 0 &&
        !emptyFromFailure && (
          <Notice
            action={
              filter !== 'all' && (
                <Button
                  size="sm"
                  onClick={() => {
                    setLibraryView({ filter: 'all' });
                  }}
                >
                  Show all stores
                </Button>
              )
            }
          >
            {filter === 'all'
              ? 'No games match this search.'
              : `No ${STORE_META[filter].name} games match${query ? ' this search' : ''}.`}
          </Notice>
        )
      ) : (
        <div className={styles.layout}>
          <div className={styles.grid}>
            {visible.map((game) => (
              <GameCard
                key={game.id}
                game={game}
                selected={game.id === selected?.id}
                onSelect={(g) => {
                  setSelectedId(g.id);
                }}
              />
            ))}
          </div>
          {selected && <GameDetails key={selected.id} game={selected} />}
        </div>
      )}
    </>
  );
}
