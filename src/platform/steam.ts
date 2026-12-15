import { invoke, isTauri } from '@tauri-apps/api/core';
import { z } from 'zod';

/**
 * Bridge to the desktop shell's Steam Web API client. The shell keeps the API
 * key in the OS credential store and makes every request; the UI only ever
 * sees whether Steam is linked, to whom, and the library data.
 */

const statusSchema = z.object({
  linked: z.boolean(),
  steamId: z.string().nullable(),
  personaName: z.string().nullable(),
});

const gameSchema = z.object({
  appId: z.string().regex(/^\d+$/),
  title: z.string(),
  playtimeMinutes: z.number().int().nonnegative(),
  lastPlayed: z.number().int().nonnegative().nullable(),
  achievementsUnlocked: z.number().int().nonnegative(),
  achievementsTotal: z.number().int().nonnegative(),
});

const achievementSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  description: z.string(),
  unlockedAt: z.number().int().nonnegative().nullable(),
});

export interface SteamStatus {
  /** False in a browser, where there is no shell to talk to Steam. */
  available: boolean;
  linked: boolean;
  steamId: string | null;
  personaName: string | null;
}
export type SteamGame = z.infer<typeof gameSchema>;
export type SteamAchievement = z.infer<typeof achievementSchema>;

/** Error with a message written for the user. */
export class SteamError extends Error {}

const UNAVAILABLE: SteamStatus = { available: false, linked: false, steamId: null, personaName: null };

async function call(command: string, args?: Record<string, string>): Promise<unknown> {
  if (!isTauri()) throw new SteamError('Linking a Steam account works in the Aether desktop app.');
  try {
    return await invoke(command, args);
  } catch (error) {
    // The shell rejects with a plain message written for the user.
    throw new SteamError(typeof error === 'string' ? error : 'Steam could not be reached. Try again.');
  }
}

export async function steamStatus(): Promise<SteamStatus> {
  if (!isTauri()) return UNAVAILABLE;
  return { available: true, ...statusSchema.parse(await call('steam_status')) };
}

/** Checks the key and profile with Steam and saves them. `profile` is a profile link, custom URL name or SteamID64. */
export async function linkSteam(key: string, profile: string): Promise<SteamStatus> {
  return { available: true, ...statusSchema.parse(await call('steam_link', { key, profile })) };
}

/** Forgets the saved key and profile. */
export async function unlinkSteam(): Promise<void> {
  await call('steam_unlink');
}

export async function steamLibrary(): Promise<SteamGame[]> {
  return z.array(gameSchema).parse(await call('steam_library'));
}

export async function steamAchievements(appId: string): Promise<SteamAchievement[]> {
  return z.array(achievementSchema).parse(await call('steam_achievements', { appId }));
}

/** The functions SteamProvider needs, so tests can pass recorded responses. */
export interface SteamBridge {
  status: () => Promise<SteamStatus>;
  unlink: () => Promise<void>;
  library: () => Promise<SteamGame[]>;
  achievements: (appId: string) => Promise<SteamAchievement[]>;
}

export const steamBridge: SteamBridge = {
  status: steamStatus,
  unlink: unlinkSteam,
  library: steamLibrary,
  achievements: steamAchievements,
};
