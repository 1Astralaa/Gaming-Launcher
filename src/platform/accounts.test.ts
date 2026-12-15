import { invoke } from '@tauri-apps/api/core';
import { describe, expect, it, vi } from 'vitest';
import { epicBridge, xboxBridge } from './accounts';

vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, invoke: vi.fn() }));

describe('account bridges', () => {
  it('fills in what a store does not send and normalises dates', async () => {
    vi.mocked(invoke).mockResolvedValueOnce([
      { productId: 'Fennel', pageId: 'fennel', title: 'Fennel', coverUrl: null, playtimeMinutes: 125 },
    ]);
    const [fennel] = await epicBridge.library();
    expect(fennel).toEqual({
      productId: 'Fennel',
      pageId: 'fennel',
      title: 'Fennel',
      coverUrl: null,
      playtimeMinutes: 125,
      lastPlayedAt: null,
      achievementsUnlocked: 0,
      achievementsTotal: 0,
      viaSubscription: false,
    });
    expect(invoke).toHaveBeenCalledWith('epic_library', undefined);

    vi.mocked(invoke).mockResolvedValueOnce([
      {
        productId: 'Microsoft.SunriseBaseGame',
        pageId: null,
        title: 'Sea of Thieves',
        coverUrl: null,
        lastPlayedAt: '2026-11-30T20:15:00.1234567Z',
        achievementsUnlocked: -1,
      },
      { productId: 'x', pageId: null, title: 'Bad date', coverUrl: null, lastPlayedAt: 'yesterday' },
    ]);
    const [sea, bad] = await xboxBridge.library();
    expect(sea?.lastPlayedAt).toBe('2026-11-30T20:15:00.123Z');
    expect(sea?.achievementsUnlocked).toBe(0);
    expect(bad?.lastPlayedAt).toBeNull();
  });

  it('refuses product ids that could break a link', async () => {
    vi.mocked(invoke).mockResolvedValueOnce([
      { productId: '../x', pageId: null, title: 'X', coverUrl: null },
    ]);
    await expect(epicBridge.library()).rejects.toThrow();
  });
});
