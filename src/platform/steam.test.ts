import { invoke, isTauri } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { linkSteam, SteamError, steamAchievements, steamLibrary, steamStatus, unlinkSteam } from './steam';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => true) }));

beforeEach(() => {
  vi.mocked(invoke).mockReset();
  vi.mocked(isTauri).mockReturnValue(true);
});

describe('Steam bridge', () => {
  it('reports Steam as unavailable outside the desktop app', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    await expect(steamStatus()).resolves.toEqual({
      available: false,
      linked: false,
      steamId: null,
      personaName: null,
    });
    await expect(linkSteam('key', 'profile')).rejects.toThrow('desktop app');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('passes the key and profile to the shell and shows its messages', async () => {
    vi.mocked(invoke).mockResolvedValueOnce({
      linked: true,
      steamId: '76561197960287930',
      personaName: 'Rabscuttle',
    });
    await expect(linkSteam('ABC', 'gabelogannewell')).resolves.toEqual({
      available: true,
      linked: true,
      steamId: '76561197960287930',
      personaName: 'Rabscuttle',
    });
    expect(invoke).toHaveBeenCalledWith('steam_link', { key: 'ABC', profile: 'gabelogannewell' });

    vi.mocked(invoke).mockRejectedValueOnce('Steam did not accept this Web API key.');
    const error = await linkSteam('bad', 'x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SteamError);
    expect((error as Error).message).toBe('Steam did not accept this Web API key.');

    vi.mocked(invoke).mockResolvedValueOnce(undefined);
    await unlinkSteam();
    expect(invoke).toHaveBeenLastCalledWith('steam_unlink', undefined);
  });

  it('validates library and achievement data from the shell', async () => {
    const game = {
      appId: '620',
      title: 'Portal 2',
      playtimeMinutes: 1460,
      lastPlayed: 1700000000,
      achievementsUnlocked: 12,
      achievementsTotal: 51,
    };
    vi.mocked(invoke).mockResolvedValueOnce([game]);
    await expect(steamLibrary()).resolves.toEqual([game]);

    vi.mocked(invoke).mockResolvedValueOnce([{ ...game, appId: '../620' }]);
    await expect(steamLibrary()).rejects.toThrow();

    const achievement = { id: 'ACH_WAKE_UP', name: 'Wake Up Call', description: '', unlockedAt: null };
    vi.mocked(invoke).mockResolvedValueOnce([achievement]);
    await expect(steamAchievements('620')).resolves.toEqual([achievement]);
    expect(invoke).toHaveBeenLastCalledWith('steam_achievements', { appId: '620' });
  });
});
