import { describe, expect, it, vi } from 'vitest';
import type { SteamBridge, SteamStatus } from '@/platform/steam';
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
    unlink: vi.fn(() => Promise.resolve()),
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
  return { bridge, provider: new SteamProvider(bridge) };
}

describe('SteamProvider', () => {
  it('reports no account until one is linked, and no sample data', async () => {
    const { provider } = setup(UNLINKED);
    await expect(provider.getAccount()).resolves.toEqual({ store: 'steam', status: 'disconnected' });
  });

  it('unlinks by deleting the saved key', async () => {
    const { bridge, provider } = setup(LINKED);
    await provider.disconnect();
    expect(bridge.unlink).toHaveBeenCalled();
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

  it('names untitled apps and encodes ids in cover links', () => {
    expect(toGame({ ...PORTAL, title: '' })).toMatchObject({
      title: 'Steam app 620',
      canonicalId: 'steam-620',
    });
    expect(steamCoverUrl('1/2')).toContain('/apps/1%2F2/');
  });
});
