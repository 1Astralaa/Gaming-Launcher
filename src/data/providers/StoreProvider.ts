import type { Account, Achievement, Game, StoreId } from '../types';

/** What a provider can actually do. Screens hide features a store does not offer. */
export interface ProviderCapabilities {
  library: boolean;
  achievements: boolean;
  /** True when the provider talks to a real API. */
  live: boolean;
}

/**
 * One store account behind a common interface. Signing in differs per store
 * (an API key, a sign-in page), so each store's form in Settings links the
 * account through `src/platform`; the provider then reads what was linked.
 *
 * Library and achievement calls are only made for connected accounts.
 */
export interface StoreProvider {
  readonly id: StoreId;
  readonly capabilities: ProviderCapabilities;

  /** Whether an account is linked, and to whom. */
  getAccount(): Promise<Account>;
  /** Forgets the saved credentials for this store. */
  disconnect(): Promise<void>;

  /** Games the user owns on this store. */
  getLibrary(): Promise<Game[]>;
  /** Achievements for one owned game, by the store's product id. May be a subset of all achievements. */
  getAchievements(productId: string): Promise<Achievement[]>;
}

/** Thrown by providers for failures the UI should explain to the user. */
export class ProviderError extends Error {
  readonly store: StoreId;

  constructor(store: StoreId, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ProviderError';
    this.store = store;
  }
}
