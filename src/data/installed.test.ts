import { describe, expect, it } from 'vitest';
import { LOCAL_ART_COLOR, mergeInstalled, slugify } from './installed';
import type { Loaded } from './library';
import { STORE_IDS, type Game, type InstallScan } from './types';

const game = (store: Game['store'], productId: string, title: string): Game => ({
  id: `${store}:${productId}`,
  store,
  productId,
  canonicalId: slugify(title),
  title,
  genre: 'Puzzle',
  art: { placeholderColor: 'x' },
  playtimeMinutes: 60,
  lastPlayedAt: null,
  achievementsUnlocked: 1,
  achievementsTotal: 2,
  viaSubscription: false,
});

const library: Loaded<Game> = {
  items: [game('steam', '620', 'Portal 2'), game('epic', 'Fennel', 'Hades')],
  failures: [],
};

const scan = (games: InstallScan['games']): InstallScan => ({ supported: true, games, problems: [] });

describe('slugify', () => {
  it('makes store-independent slugs', () => {
    expect(slugify('Moss & Mortar')).toBe('moss-and-mortar');
    expect(slugify('  Pokémon: Édition!  ')).toBe('pokemon-edition');
  });
});

describe('mergeInstalled', () => {
  it('marks every game unknown when detection is unavailable', () => {
    const merged = mergeInstalled(library, { supported: false, games: [], problems: [] }, STORE_IDS);
    expect(merged.items.map((g) => g.install)).toEqual(['unknown', 'unknown']);
    expect(mergeInstalled(library, undefined, STORE_IDS).items[0]?.install).toBe('unknown');
  });

  it('marks store games as installed or not', () => {
    const merged = mergeInstalled(
      library,
      scan([{ id: 'steam:620', store: 'steam', productId: '620', title: 'Portal 2', installDir: null }]),
      STORE_IDS,
    );
    expect(merged.items.map((g) => [g.title, g.install, g.source])).toEqual([
      ['Portal 2', 'installed', 'store'],
      ['Hades', 'notInstalled', 'store'],
    ]);
  });

  it('adds installed games no store reported, for connected stores only', () => {
    const merged = mergeInstalled(
      library,
      scan([
        {
          id: 'gog:1207658924',
          store: 'gog',
          productId: '1207658924',
          title: 'Unreal Gold',
          installDir: 'C:\\G',
        },
        { id: 'xbox:Ms.Game', store: 'xbox', productId: 'Ms.Game', title: 'Grounded', installDir: null },
      ]),
      ['steam', 'epic', 'gog'],
    );
    const local = merged.items.filter((g) => g.source === 'local');
    expect(local).toHaveLength(1);
    expect(local[0]).toMatchObject({
      id: 'gog:1207658924',
      canonicalId: 'unreal-gold',
      install: 'installed',
      playtimeMinutes: 0,
      lastPlayedAt: null,
      art: { placeholderColor: LOCAL_ART_COLOR },
    });
  });

  it('keeps store failures', () => {
    const failures = [{ store: 'gog' as const, error: new Error('down') }];
    expect(mergeInstalled({ items: [], failures }, undefined, STORE_IDS).failures).toBe(failures);
  });
});
