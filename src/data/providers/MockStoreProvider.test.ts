import { describe, expect, it } from 'vitest';
import { STORE_IDS } from '../types';
import { MockStoreProvider } from './MockStoreProvider';
import { createProviders, PURCHASE_TARGETS } from './registry';
import { ProviderError } from './StoreProvider';

const now = () => new Date('2026-12-08T12:00:00Z');
const providers = createProviders({ now });

describe('mock fixtures', () => {
  it.each(STORE_IDS)('%s fixture parses and maps to shared types', async (id) => {
    const p = providers[id];
    expect(p.id).toBe(id);
    expect(p.capabilities.live).toBe(false);

    const library = await p.getLibrary();
    for (const game of library) {
      expect(game.id).toBe(`${id}:${game.productId}`);
      expect(game.store).toBe(id);
      expect(game.achievementsUnlocked).toBeLessThanOrEqual(game.achievementsTotal);
    }

    const catalog = await p.getCatalog();
    expect(catalog.length).toBeGreaterThan(0);
    for (const offer of catalog) {
      expect(offer.price.currency).toBe('GBP');
    }
  });

  it('matches the prototype library: 8 games (2 owned twice), 341 hours plus 3 on the extra copy', async () => {
    const all = (await Promise.all(STORE_IDS.map((id) => providers[id].getLibrary()))).flat();
    expect(all).toHaveLength(10);
    expect(new Set(all.map((g) => g.canonicalId)).size).toBe(8);
    expect(all.reduce((sum, g) => sum + g.playtimeMinutes, 0) / 60).toBe(344);
  });
});

describe('MockStoreProvider', () => {
  it('turns "days ago" fixture values into timestamps relative to the clock', async () => {
    const [hollowTide] = await providers.steam.getLibrary();
    expect(hollowTide?.lastPlayedAt).toBe('2026-12-08T12:00:00.000Z');
  });

  it('returns achievements for an owned game', async () => {
    const achievements = await providers.steam.getAchievements('2310540');
    expect(achievements.map((a) => a.name)).toContain('Tideturner');
    expect(achievements.every((a) => a.gameId === 'steam:2310540')).toBe(true);
    expect(achievements.find((a) => a.id === 'ht-abyss')?.unlockedAt).toBeNull();
  });

  it('rejects achievements for a game not owned', async () => {
    await expect(providers.steam.getAchievements('nope')).rejects.toBeInstanceOf(ProviderError);
  });

  it('returns no achievements for itch.io, which has none', async () => {
    expect(providers.itch.capabilities.achievements).toBe(false);
    expect(await providers.itch.getAchievements('lumenforge/pixel-pilgrim')).toEqual([]);
  });

  it('includes sale and subscription details on offers', async () => {
    const ember = await providers.steam.getOffer('ember-atlas');
    expect(ember?.price.amountMinor).toBe(2799);
    expect(ember?.regularPrice?.amountMinor).toBe(3999);
    expect(ember?.featured).toBe(true);

    const xbox = await providers.xbox.getCatalog();
    expect(xbox.filter((o) => o.inSubscription).map((o) => o.title)).toEqual([
      'Northline',
      'Ridgeback',
      'Bastion Drift',
    ]);
    expect(await providers.itch.getOffer('ember-atlas')).toBeNull();
  });

  it('reports Xbox membership when connected and hides it after disconnecting', async () => {
    const xbox = createProviders({ now }).xbox;
    expect((await xbox.getAccount()).membership).toEqual({
      name: 'Game Pass Essential (formerly Xbox Live Gold)',
      active: true,
    });
    await xbox.disconnect();
    expect(await xbox.getAccount()).toEqual({ store: 'xbox', status: 'disconnected' });
    expect((await xbox.connect()).status).toBe('connected');
  });

  it('rejects malformed fixture data', () => {
    expect(
      () =>
        new MockStoreProvider(
          'steam',
          { currency: 'GBP', library: 'oops' },
          {
            purchaseTarget: PURCHASE_TARGETS.steam,
          },
        ),
    ).toThrow(ProviderError);
  });
});

describe('purchase targets', () => {
  it('builds store page and client links', () => {
    expect(PURCHASE_TARGETS.steam('2648830')).toEqual({
      webUrl: 'https://store.steampowered.com/app/2648830',
      clientUrl: 'steam://store/2648830',
    });
    expect(PURCHASE_TARGETS.itch('emberline/tinder-run').webUrl).toBe('https://emberline.itch.io/tinder-run');
    expect(PURCHASE_TARGETS.gog('saltmarch').clientUrl).toBeUndefined();
  });
});
