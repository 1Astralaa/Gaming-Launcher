import { invoke, isTauri } from '@tauri-apps/api/core';
import { z } from 'zod';

/**
 * Bridges to the desktop shell's GOG and itch.io accounts. The shell signs
 * in, keeps the sign-in in the system's credential store and makes every
 * request; the UI only sees whether an account is linked, its name, and the
 * games.
 */

const statusSchema = z.object({ linked: z.boolean(), username: z.string().nullable() });

const gameSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  pageId: z.string().nullable(),
  title: z.string().min(1),
  coverUrl: z.url({ protocol: /^https$/ }).nullable(),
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
  if (!isTauri()) throw new AccountError('Connecting accounts works in the Nexus desktop app.');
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

function bridgeFor(store: 'gog' | 'itch'): AccountBridge {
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

/** Opens GOG's sign-in page in a Nexus window; resolves once the user has signed in. */
export async function linkGog(): Promise<AccountStatus> {
  return { available: true, ...statusSchema.parse(await call('gog_link')) };
}

/** Checks an itch.io API key and saves it. */
export async function linkItch(key: string): Promise<AccountStatus> {
  return { available: true, ...statusSchema.parse(await call('itch_link', { key })) };
}
