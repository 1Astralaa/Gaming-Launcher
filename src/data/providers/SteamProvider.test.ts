import { describe, expect, it, vi } from 'vitest';
import steamData from '../mock/steam.json';
import type { SteamBridge, SteamStatus } from '@/platform/steam';
import { MockStoreProvider } from './MockStoreProvider';
import { PURCHASE_TARGETS } from './registry';
import { SteamProvider, steamCoverUrl, toGame } from './SteamProvider';

const LINKED: SteamStatus = {
  available: true,
  linked: true,
  steamId: '76561197960287930',
  personaName: 'Rabscuttle',
};
const UNLINKED: SteamStatus = { available: true, linked: false, steamId: null, personaName: null };

/** Shaped like the shell's answers, which follow Valve's documented responses. */
const PORTAL = {
  appId: '620',
  title: 'Portal 2',
  playtimeMinutes: 1460,
  lastPlayed: 1700000000,
  achievementsUnlocked: 12,
  achievementsTotal: 51,
};

function setup(status: SteamStatus) {
  const bridge: SteamBridge = {
    status: vi.fn(() => Promise.resolve(status)),
    library: vi.fn(() =>
      Promise.resolve([PORTAL, { ...PORTAL, appId: '440', title: 'Team Fortress 2', lastPlayed: null }]),
    ),
    achievements: vi.fn(() =>
      Promise.resolve([
        {
          id: 'ACH_A',
          name: 'Wake Up Call',
          description: 'Survive the manual override.',
          unlockedAt: 1700000000,
        },
        { id: 'ACH_B', name: 'Ship Overboard', description: '', unlockedAt: null },
      ]),
    ),
  };
  const sample = new MockStoreProvider('steam', steamData, { purchaseTarget: PURCHASE_TARGETS.steam });
  return { bridge, provider: new SteamProvider(sample, bridge) };
}

describe('SteamProvider', () => {
  it('uses the sample data until an account is linked', async () => {
    const { bridge, provider } = setup(UNLINKED);
    const library = await provider.getLibrary();
    expect(library.map((g) => g.title)).toContain('Hollow Tide');
    expect(bridge.library).not.toHaveBeenCalled();
    expect(provider.capabilities.live).toBe(false);
  });

  it('reads the library from Steam once linked', async () => {
    const { provider } = setup(LINKED);
    const [portal, tf2] = await provider.getLibrary();
    expect(provider.capabilities.live).toBe(true);
    expect(portal).toMatchObject({
      id: 'steam:620',
      productId: '620',
      canonicalId: 'portal-2',
      playtimeMinutes: 1460,
      lastPlayedAt: '2023-11-14T22:13:20.000Z',
      achievementsUnlocked: 12,
      achievementsTotal: 51,
      art: { coverUrl: 'https://cdn.cloudflare.steamstatic.com/steam/apps/620/header.jpg' },
    });
    expect(tf2?.lastPlayedAt).toBeNull();
    await expect(provider.getAccount()).resolves.toMatchObject({
      status: 'connected',
      username: 'Rabscuttle',
    });
  });

  it('maps achievements with their unlock times', async () => {
    const { bridge, provider } = setup(LINKED);
    await provider.getLibrary();
    const list = await provider.getAchievements('620');
    expect(bridge.achievements).toHaveBeenCalledWith('620');
    expect(list).toEqual([
      expect.objectContaining({
        gameId: 'steam:620',
        name: 'Wake Up Call',
        unlockedAt: '2023-11-14T22:13:20.000Z',
      }),
      expect.objectContaining({ name: 'Ship Overboard', unlockedAt: null }),
    ]);
  });

  it('keeps prices and the catalog from the sample data', async () => {
    const { bridge, provider } = setup(LINKED);
    expect((await provider.getCatalog()).length).toBeGreaterThan(0);
    expect(provider.getPurchaseTarget('620').webUrl).toBe('https://store.steampowered.com/app/620');
    expect(bridge.status).not.toHaveBeenCalled();
  });

  it('names untitled apps and encodes ids in cover links', () => {
    expect(toGame({ ...PORTAL, title: '' })).toMatchObject({
      title: 'Steam app 620',
      canonicalId: 'steam-620',
    });
    expect(steamCoverUrl('1/2')).toContain('/apps/1%2F2/');
  });
});
