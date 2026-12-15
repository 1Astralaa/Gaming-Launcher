import { invoke, isTauri } from '@tauri-apps/api/core';
import { z } from 'zod';

/**
 * Bridges to the desktop shell's GOG, itch.io, Epic Games and Xbox accounts. The shell signs
 * in, keeps the sign-in in the system's credential store and makes every
 * request; the UI only sees whether an account is linked, its name, and the
 * games.
 */

const statusSchema = z.object({ linked: z.boolean(), username: z.string().nullable() });

const count = z.number().int().nonnegative().catch(0);

const gameSchema = z.object({
  /** GOG and itch.io game ids, Epic app names, Xbox package names. */
  productId: z.string().regex(/^[A-Za-z0-9._-]{1,128}$/),
  pageId: z.string().nullable(),
  title: z.string().min(1),
  coverUrl: z.url({ protocol: /^https$/ }).nullable(),
  playtimeMinutes: count.default(0),
  /** ISO 8601 as the store sends it; invalid dates become null. */
  lastPlayedAt: z
    .string()
    .nullable()
    .default(null)
    .transform((d) => {
      const time = d === null ? NaN : Date.parse(d);
      return Number.isNaN(time) ? null : new Date(time).toISOString();
    }),
  achievementsUnlocked: count.default(0),
  achievementsTotal: count.default(0),
  viaSubscription: z.boolean().catch(false).default(false),
});

export interface AccountStatus {
  /** False in a browser, where there is no shell to sign in with. */
  available: boolean;
  linked: boolean;
  username: string | null;
}
export type AccountGame = z.infer<typeof gameSchema>;

/** Error with a message written for the user. */
export class AccountError extends Error {}

const UNAVAILABLE: AccountStatus = { available: false, linked: false, username: null };

async function call(command: string, args?: Record<string, string>): Promise<unknown> {
  if (!isTauri()) throw new AccountError('Connecting accounts works in the Aether desktop app.');
  try {
    return await invoke(command, args);
  } catch (error) {
    throw new AccountError(typeof error === 'string' ? error : 'The store could not be reached. Try again.');
  }
}

/** One store's account commands in the shell, so providers and tests share a shape. */
export interface AccountBridge {
  status: () => Promise<AccountStatus>;
  unlink: () => Promise<void>;
  library: () => Promise<AccountGame[]>;
}

export type ShellStore = 'gog' | 'itch' | 'epic' | 'xbox';

function bridgeFor(store: ShellStore): AccountBridge {
  return {
    status: async () => {
      if (!isTauri()) return UNAVAILABLE;
      return { available: true, ...statusSchema.parse(await call(`${store}_status`)) };
    },
    unlink: async () => {
      await call(`${store}_unlink`);
    },
    library: async () => z.array(gameSchema).parse(await call(`${store}_library`)),
  };
}

export const gogBridge = bridgeFor('gog');
export const itchBridge = bridgeFor('itch');
export const epicBridge = bridgeFor('epic');
export const xboxBridge = bridgeFor('xbox');

/** Opens GOG's sign-in page in a Aether window; resolves once the user has signed in. */
export async function linkGog(): Promise<AccountStatus> {
  return { available: true, ...statusSchema.parse(await call('gog_link')) };
}

/** Checks an itch.io API key and saves it. */
export async function linkItch(key: string): Promise<AccountStatus> {
  return { available: true, ...statusSchema.parse(await call('itch_link', { key })) };
}

/** Opens Epic's sign-in page in a Aether window; resolves once the user has signed in. */
export async function linkEpic(): Promise<AccountStatus> {
  return { available: true, ...statusSchema.parse(await call('epic_link')) };
}

/** Whether this build of Aether can sign in to Xbox (it needs a Microsoft app registration). */
export async function xboxReady(): Promise<boolean> {
  if (!isTauri()) return false;
  return z.boolean().parse(await call('xbox_ready'));
}

const signInCodeSchema = z.object({
  userCode: z.string().regex(/^[A-Za-z0-9]{1,16}$/),
  verificationUri: z.url({ protocol: /^https$/ }),
  expiresIn: z.number().int().positive(),
});
export type SignInCode = z.infer<typeof signInCodeSchema>;

/** Gets a code from Microsoft and opens Microsoft's page for it in a Aether window. */
export async function startXboxLink(): Promise<SignInCode> {
  return signInCodeSchema.parse(await call('xbox_link_start'));
}

/** Resolves once the user has entered the code on Microsoft's page. */
export async function finishXboxLink(): Promise<AccountStatus> {
  return { available: true, ...statusSchema.parse(await call('xbox_link_finish')) };
}

export async function cancelXboxLink(): Promise<void> {
  await call('xbox_link_cancel');
}
