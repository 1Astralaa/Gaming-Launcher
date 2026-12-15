import type { Account, Achievement, Game, Offer, PurchaseTarget, StoreId } from '../types';

/** What a provider can actually do. Screens hide features a store does not offer. */
export interface ProviderCapabilities {
  library: boolean;
  achievements: boolean;
  prices: boolean;
  /** True when the provider talks to a real API rather than local mock data. */
  live: boolean;
}

/**
 * One store behind a common interface. Every method is async so a real adapter
 * can call a network API; mock providers resolve from local JSON.
 *
 * Library and achievement calls assume the account is connected. The app keeps
 * the connected/disconnected choice in its own state and only calls connected
 * providers.
 */
export interface StoreProvider {
  readonly id: StoreId;
  readonly capabilities: ProviderCapabilities;

  /** Account details as the store reports them. */
  getAccount(): Promise<Account>;
  /** Runs the store's sign-in flow. Resolves with the connected account. */
  connect(): Promise<Account>;
  /** Forgets credentials for this store. */
  disconnect(): Promise<void>;

  /** Games the user owns on this store. */
  getLibrary(): Promise<Game[]>;
  /** Achievements for one owned game, by the store's product id. May be a subset of all achievements. */
  getAchievements(productId: string): Promise<Achievement[]>;

  /** Games for sale on this store. */
  getCatalog(): Promise<Offer[]>;
  /** This store's offer for a game, matched by canonical id, or null if not sold here. */
  getOffer(canonicalId: string): Promise<Offer | null>;
  /** Where "Buy" sends the user. Aether never takes payment itself. */
  getPurchaseTarget(productId: string): PurchaseTarget;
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
