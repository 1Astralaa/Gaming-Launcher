import { getVersion } from '@tauri-apps/api/app';
import { isTauri } from '@tauri-apps/api/core';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';

/**
 * Updates come from the project's GitHub Releases. Each release carries an
 * installer signed with the project's update key; the updater refuses
 * anything that key did not sign. Only the desktop app can update.
 */

export interface UpdateInfo {
  /** False in a browser, where there is nothing to update. */
  available: boolean;
  current: string | null;
  /** The newer version on offer, or null when up to date. */
  update: { version: string; notes: string | null; date: string | null } | null;
}

/** Error with a message written for the user. */
export class UpdateError extends Error {}

const NOT_AVAILABLE: UpdateInfo = { available: false, current: null, update: null };

/** The pending update, kept so installing uses exactly what was offered. */
let pending: Update | null = null;

export async function checkForUpdate(): Promise<UpdateInfo> {
  if (!isTauri()) return NOT_AVAILABLE;
  const current = await getVersion();
  let found: Update | null;
  try {
    found = await check();
  } catch {
    throw new UpdateError('Could not check for updates. Check your internet connection and try again.');
  }
  pending = found;
  return {
    available: true,
    current,
    update: found ? { version: found.version, notes: found.body ?? null, date: found.date ?? null } : null,
  };
}

/**
 * Downloads the update, checks its signature and installs it, then restarts
 * Aether. On Windows the installer closes Aether itself while it runs.
 * `onProgress` gets a fraction from 0 to 1 when the size is known.
 */
export async function installUpdate(onProgress?: (fraction: number | null) => void): Promise<void> {
  if (!pending) throw new UpdateError('Check for updates first.');
  let total = 0;
  let received = 0;
  try {
    await pending.downloadAndInstall((event) => {
      if (event.event === 'Started') total = event.data.contentLength ?? 0;
      if (event.event === 'Progress') {
        received += event.data.chunkLength;
        onProgress?.(total > 0 ? Math.min(1, received / total) : null);
      }
    });
  } catch {
    throw new UpdateError('The update could not be installed. Try again later.');
  }
  await relaunch();
}
