import { describe, expect, it, vi } from 'vitest';
import type { AccountBridge } from '@/platform/accounts';
import { ShellAccountProvider } from './ShellAccountProvider';

const NO_STATS = {
  playtimeMinutes: 0,
  lastPlayedAt: null,
  achievementsUnlocked: 0,
  achievementsTotal: 0,
  viaSubscription: false,
};

function bridge(linked: boolean): AccountBridge {
  return {
    status: vi.fn(() => Promise.resolve({ available: true, linked, username: linked ? 'Astrala' : null })),
    unlink: vi.fn(() => Promise.resolve()),
    library: vi.fn(() =>
      Promise.resolve([
        {
          ...NO_STATS,
          productId: '1207658924',
          pageId: 'unreal_gold',
          title: 'Unreal Gold',
          coverUrl: 'https://images-2.gog-statics.com/abc_392.jpg',
        },
        { ...NO_STATS, productId: '7', pageId: null, title: 'Moss & Mortar', coverUrl: null },
        {
          productId: 'Microsoft.SunriseBaseGame',
          pageId: '9P2N57MC619K',
          title: 'Sea of Thieves',
          coverUrl: null,
          playtimeMinutes: 0,
          lastPlayedAt: '2026-11-30T20:15:00.123Z',
          achievementsUnlocked: 12,
          achievementsTotal: 220,
          viaSubscription: true,
        },
      ]),
    ),
  };
}

describe('ShellAccountProvider', () => {
  it('reports the linked account by name', async () => {
    expect(await new ShellAccountProvider('gog', bridge(true)).getAccount()).toEqual({
      store: 'gog',
      status: 'connected',
      username: 'Astrala',
    });
    expect(await new ShellAccountProvider('itch', bridge(false)).getAccount()).toEqual({
      store: 'itch',
      status: 'disconnected',
    });
  });

  it('maps owned games, keeping the store page id for links', async () => {
    const [unreal, moss] = await new ShellAccountProvider('gog', bridge(true)).getLibrary();
    expect(unreal).toMatchObject({
      id: 'gog:1207658924',
      productId: '1207658924',
      pageId: 'unreal_gold',
      canonicalId: 'unreal-gold',
      art: { coverUrl: 'https://images-2.gog-statics.com/abc_392.jpg' },
      playtimeMinutes: 0,
      achievementsTotal: 0,
    });
    expect(moss).toMatchObject({ canonicalId: 'moss-and-mortar' });
    expect(moss).not.toHaveProperty('pageId');
    expect(moss?.art).not.toHaveProperty('coverUrl');
  });

  it('keeps the play time, last played, achievement counts and Game Pass the store shares', async () => {
    const games = await new ShellAccountProvider('xbox', bridge(true)).getLibrary();
    expect(games[2]).toMatchObject({
      id: 'xbox:Microsoft.SunriseBaseGame',
      pageId: '9P2N57MC619K',
      lastPlayedAt: '2026-11-30T20:15:00.123Z',
      achievementsUnlocked: 12,
      achievementsTotal: 220,
      viaSubscription: true,
    });
  });

  it('has no achievements and unlinks through the shell', async () => {
    const b = bridge(true);
    const provider = new ShellAccountProvider('itch', b);
    expect(provider.capabilities.achievements).toBe(false);
    expect(await provider.getAchievements()).toEqual([]);
    await provider.disconnect();
    expect(b.unlink).toHaveBeenCalled();
  });
});
