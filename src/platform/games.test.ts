import { invoke, isTauri } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameActionError, installGame, launchGame, scanInstalledGames } from './games';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => true) }));

beforeEach(() => {
  vi.mocked(invoke).mockReset();
  vi.mocked(isTauri).mockReturnValue(true);
});

describe('installed games bridge', () => {
  it('reports detection as unavailable outside the desktop app', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    await expect(scanInstalledGames()).resolves.toEqual({ supported: false, games: [], problems: [] });
    await expect(launchGame('steam:620')).rejects.toThrow('desktop app');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('validates what the shell returns', async () => {
    const game = { id: 'steam:620', store: 'steam', productId: '620', title: 'Portal 2', installDir: null };
    vi.mocked(invoke).mockResolvedValueOnce({ supported: true, games: [game], problems: [] });
    await expect(scanInstalledGames()).resolves.toMatchObject({ games: [game] });

    vi.mocked(invoke).mockResolvedValueOnce({
      supported: true,
      games: [{ ...game, store: 'origin' }],
      problems: [],
    });
    await expect(scanInstalledGames()).rejects.toThrow();
  });

  it('passes game ids to the shell and shows its messages', async () => {
    vi.mocked(invoke).mockResolvedValueOnce(undefined);
    await launchGame('steam:620');
    expect(invoke).toHaveBeenCalledWith('launch_game', { id: 'steam:620' });

    vi.mocked(invoke).mockRejectedValueOnce('Steam is not installed on this PC.');
    const error = await installGame('steam', '620').catch((e: unknown) => e);
    expect(invoke).toHaveBeenLastCalledWith('install_game', { store: 'steam', productId: '620' });
    expect(error).toBeInstanceOf(GameActionError);
    expect((error as GameActionError).message).toBe('Steam is not installed on this PC.');
  });
});
