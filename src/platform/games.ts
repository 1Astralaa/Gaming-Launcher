import { invoke, isTauri } from '@tauri-apps/api/core';
import { z } from 'zod';
import { STORE_IDS, type InstallScan, type StoreId } from '@/data/types';

const scanSchema = z.object({
  supported: z.boolean(),
  games: z.array(
    z.object({
      id: z.string().min(1),
      store: z.enum(STORE_IDS),
      productId: z.string().min(1),
      title: z.string().min(1),
      installDir: z.string().nullable(),
    }),
  ),
  problems: z.array(z.string()),
});

const NOT_AVAILABLE: InstallScan = { supported: false, games: [], problems: [] };

/**
 * Asks the desktop shell which games are installed. It reads each store's own
 * install records; nothing is changed. In a browser there is no shell, so
 * detection is reported as unavailable.
 */
export async function scanInstalledGames(): Promise<InstallScan> {
  if (!isTauri()) return NOT_AVAILABLE;
  return scanSchema.parse(await invoke('scan_installed_games'));
}

/** Error with a message that can be shown to the user as is. */
export class GameActionError extends Error {}

async function call(command: string, args: Record<string, string>): Promise<void> {
  if (!isTauri()) throw new GameActionError('Playing and installing games works in the Aether desktop app.');
  try {
    await invoke(command, args);
  } catch (error) {
    // The shell rejects with a plain message written for the user.
    throw new GameActionError(typeof error === 'string' ? error : 'Something went wrong. Please try again.');
  }
}

/** Starts an installed game through its store. Only ids from the last scan are accepted. */
export function launchGame(id: string): Promise<void> {
  return call('launch_game', { id });
}

/** Opens the store's own client at the game so it can be installed there. */
export function installGame(store: StoreId, productId: string): Promise<void> {
  return call('install_game', { store, productId });
}
