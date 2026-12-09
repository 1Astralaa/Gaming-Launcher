import { describe, expect, it } from 'vitest';
import {
  groupCopies,
  orderCopies,
  ownedOnStore,
  ownedStats,
  progressCopy,
  sanitizePlayWith,
  storesOf,
} from './owned';
import type { LibraryGame } from './types';

function copy(store: LibraryGame['store'], patch: Partial<LibraryGame> = {}): LibraryGame {
  return {
    id: `${store}:hollow`,
    store,
    productId: 'hollow',
    canonicalId: 'hollow-tide',
    title: 'Hollow Tide',
    genre: 'Action RPG',
    art: { placeholderColor: store },
    playtimeMinutes: 60,
    lastPlayedAt: '2026-12-01T00:00:00.000Z',
    achievementsUnlocked: 1,
    achievementsTotal: 10,
    viaSubscription: false,
    install: 'notInstalled',
    source: 'store',
    ...patch,
  };
}

describe('orderCopies', () => {
  it('puts an installed copy first', () => {
    const order = orderCopies([copy('steam'), copy('epic', { install: 'installed' })], undefined);
    expect(order.map((c) => c.store)).toEqual(['epic', 'steam']);
  });

  it('then the most recently played, then the most played, then store order', () => {
    const recent = orderCopies(
      [copy('steam'), copy('epic', { lastPlayedAt: '2026-12-05T00:00:00.000Z' })],
      undefined,
    );
    expect(recent[0]?.store).toBe('epic');
    const played = orderCopies([copy('steam'), copy('gog', { playtimeMinutes: 600 })], undefined);
    expect(played[0]?.store).toBe('gog');
    expect(orderCopies([copy('gog'), copy('steam')], undefined)[0]?.store).toBe('steam');
  });

  it('honours the user choice, and ignores a choice that is no longer owned', () => {
    const copies = [copy('steam', { install: 'installed' }), copy('epic')];
    expect(orderCopies(copies, 'epic')[0]?.store).toBe('epic');
    expect(orderCopies(copies, 'gog')[0]?.store).toBe('steam');
  });
});

describe('groupCopies', () => {
  const lantern = copy('steam', { id: 'steam:lantern', canonicalId: 'lantern-keep', title: 'Lantern Keep' });
  const games = [
    copy('steam', { playtimeMinutes: 5000, lastPlayedAt: '2026-12-08T00:00:00.000Z' }),
    lantern,
    copy('epic', { playtimeMinutes: 180, achievementsUnlocked: 4 }),
  ];

  it('makes one entry per game with totals across copies', () => {
    const [hollow, keep] = groupCopies(games);
    expect(groupCopies(games)).toHaveLength(2);
    expect(hollow).toMatchObject({
      id: 'hollow-tide',
      playtimeMinutes: 5180,
      lastPlayedAt: '2026-12-08T00:00:00.000Z',
    });
    expect(hollow?.primary.store).toBe('steam');
    expect(hollow && storesOf(hollow)).toEqual(['steam', 'epic']);
    expect(keep?.copies).toEqual([lantern]);
  });

  it('uses the chosen copy for Play', () => {
    expect(groupCopies(games, { 'hollow-tide': 'epic' })[0]?.primary.store).toBe('epic');
  });

  it('shows store artwork and progress rather than a copy only found on disk', () => {
    const local = copy('steam', {
      source: 'local',
      install: 'installed',
      achievementsTotal: 0,
      art: { placeholderColor: 'local' },
    });
    const [game] = groupCopies([local, copy('epic')]);
    if (!game) throw new Error('expected a game');
    expect(game.primary.source).toBe('local');
    expect(game.art.placeholderColor).toBe('epic');
    expect(progressCopy(game).store).toBe('epic');
  });

  it('filters by store and totals stats per game', () => {
    const grouped = groupCopies(games);
    expect(ownedOnStore(grouped, 'epic').map((g) => g.title)).toEqual(['Hollow Tide']);
    expect(ownedOnStore(grouped, 'all')).toHaveLength(2);
    expect(ownedStats(grouped)).toEqual({
      games: 2,
      playtimeMinutes: 5000 + 60 + 180,
      achievementsUnlocked: 1 + 1 + 4,
      perfectGames: 0,
    });
  });
});

describe('sanitizePlayWith', () => {
  it('keeps well-formed choices and drops the rest', () => {
    expect(
      sanitizePlayWith({ 'hollow-tide': 'epic', 'Bad Key': 'steam', 'moss-and-mortar': 'origin', ok: 'gog' }),
    ).toEqual({ 'hollow-tide': 'epic', ok: 'gog' });
    expect(sanitizePlayWith(['steam'])).toEqual({});
    expect(sanitizePlayWith(null)).toEqual({});
  });
});
