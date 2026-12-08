import type { Account, Achievement, Game, Money, Offer, PurchaseTarget, StoreId } from '../types';
import { mockStoreSchema, type MockStoreData } from './mockSchema';
import type { ProviderCapabilities, StoreProvider } from './StoreProvider';
import { ProviderError } from './StoreProvider';

export interface MockProviderOptions {
  /** Simulated network delay in milliseconds. Use 0 in tests. */
  latencyMs?: number;
  /** Clock used to turn "days ago" in the fixtures into timestamps. */
  now?: () => Date;
  /** Builds the purchase link for a product. */
  purchaseTarget: (productId: string) => PurchaseTarget;
  /** Overrides for stores that lack a feature (itch.io has no achievements). */
  capabilities?: Partial<Omit<ProviderCapabilities, 'live'>>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Store provider backed by a local JSON fixture. Used for every store until real adapters exist. */
export class MockStoreProvider implements StoreProvider {
  readonly id: StoreId;
  readonly capabilities: ProviderCapabilities;

  private readonly data: MockStoreData;
  private readonly latencyMs: number;
  private readonly now: () => Date;
  private readonly purchaseTarget: (productId: string) => PurchaseTarget;
  private connected = true;

  constructor(id: StoreId, rawData: unknown, options: MockProviderOptions) {
    const parsed = mockStoreSchema.safeParse(rawData);
    if (!parsed.success) {
      throw new ProviderError(id, `Invalid mock data for ${id}: ${parsed.error.message}`);
    }
    this.id = id;
    this.data = parsed.data;
    this.latencyMs = options.latencyMs ?? 0;
    this.now = options.now ?? (() => new Date());
    this.purchaseTarget = options.purchaseTarget;
    this.capabilities = {
      library: true,
      achievements: true,
      prices: true,
      ...options.capabilities,
      live: false,
    };
  }

  async getAccount(): Promise<Account> {
    await this.delay();
    return this.account();
  }

  async connect(): Promise<Account> {
    await this.delay();
    this.connected = true;
    return this.account();
  }

  async disconnect(): Promise<void> {
    await this.delay();
    this.connected = false;
  }

  async getLibrary(): Promise<Game[]> {
    await this.delay();
    return this.data.library.map((g) => ({
      id: `${this.id}:${g.productId}`,
      store: this.id,
      productId: g.productId,
      canonicalId: g.canonicalId,
      title: g.title,
      genre: g.genre,
      art: { placeholderColor: g.color },
      playtimeMinutes: g.playtimeMinutes,
      lastPlayedAt: this.daysAgo(g.lastPlayedDaysAgo),
      achievementsUnlocked: g.achievementsUnlocked,
      achievementsTotal: g.achievementsTotal,
      viaSubscription: g.viaSubscription,
    }));
  }

  async getAchievements(productId: string): Promise<Achievement[]> {
    await this.delay();
    if (!this.capabilities.achievements) return [];
    const game = this.data.library.find((g) => g.productId === productId);
    if (!game) throw new ProviderError(this.id, `No owned game with id ${productId}`);
    return game.achievements.map((a) => ({
      id: a.id,
      gameId: `${this.id}:${productId}`,
      name: a.name,
      description: a.description,
      unlockedAt: this.daysAgo(a.unlockedDaysAgo),
    }));
  }

  async getCatalog(): Promise<Offer[]> {
    await this.delay();
    return this.data.catalog.map((o) => this.toOffer(o));
  }

  async getOffer(canonicalId: string): Promise<Offer | null> {
    await this.delay();
    const raw = this.data.catalog.find((o) => o.canonicalId === canonicalId);
    return raw ? this.toOffer(raw) : null;
  }

  getPurchaseTarget(productId: string): PurchaseTarget {
    return this.purchaseTarget(productId);
  }

  private account(): Account {
    if (!this.connected) return { store: this.id, status: 'disconnected' };
    const { username, membership } = this.data.account;
    return membership
      ? { store: this.id, status: 'connected', username, membership }
      : { store: this.id, status: 'connected', username };
  }

  private toOffer(o: MockStoreData['catalog'][number]): Offer {
    const offer: Offer = {
      id: `${this.id}:${o.productId}`,
      store: this.id,
      productId: o.productId,
      canonicalId: o.canonicalId,
      title: o.title,
      genre: o.genre,
      art: { placeholderColor: o.color },
      price: this.money(o.pricePence),
      inSubscription: o.inSubscription,
      featured: o.featured,
    };
    if (o.regularPricePence !== undefined) offer.regularPrice = this.money(o.regularPricePence);
    if (o.description !== undefined) offer.description = o.description;
    if (o.trailer !== undefined) {
      const { sources, posterUrl, captionsUrl } = o.trailer;
      offer.trailer = { sources };
      if (posterUrl !== undefined) offer.trailer.posterUrl = posterUrl;
      if (captionsUrl !== undefined) offer.trailer.captionsUrl = captionsUrl;
    }
    return offer;
  }

  private money(amountMinor: number): Money {
    return { amountMinor, currency: this.data.currency };
  }

  private daysAgo(days: number | null): string | null {
    if (days === null) return null;
    return new Date(this.now().getTime() - days * DAY_MS).toISOString();
  }

  private delay(): Promise<void> {
    if (this.latencyMs <= 0) return Promise.resolve();
    return new Promise((resolve) => setTimeout(resolve, this.latencyMs));
  }
}
