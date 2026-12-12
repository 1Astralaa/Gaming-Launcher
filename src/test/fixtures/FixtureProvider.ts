import type { Account, Achievement, Game, StoreId } from '@/data/types';
import type { ProviderCapabilities, StoreProvider } from '@/data/providers/StoreProvider';
import { ProviderError } from '@/data/providers/StoreProvider';
import { fixtureStoreSchema, type FixtureStoreData } from './fixtureSchema';

export interface FixtureProviderOptions {
  /** Clock used to turn "days ago" in the fixtures into timestamps. */
  now?: () => Date;
  /** Overrides for stores that lack a feature (itch.io has no achievements). */
  capabilities?: Partial<ProviderCapabilities>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Test-only store account backed by a JSON fixture. Starts connected. */
export class FixtureProvider implements StoreProvider {
  readonly id: StoreId;
  readonly capabilities: ProviderCapabilities;

  private readonly data: FixtureStoreData;
  private readonly now: () => Date;
  private connected = true;

  constructor(id: StoreId, rawData: unknown, options: FixtureProviderOptions = {}) {
    const parsed = fixtureStoreSchema.safeParse(rawData);
    if (!parsed.success) {
      throw new ProviderError(id, `Invalid fixture for ${id}: ${parsed.error.message}`);
    }
    this.id = id;
    this.data = parsed.data;
    this.now = options.now ?? (() => new Date());
    this.capabilities = { library: true, achievements: true, live: true, ...options.capabilities };
  }

  getAccount(): Promise<Account> {
    if (!this.connected) return Promise.resolve({ store: this.id, status: 'disconnected' });
    const { username, membership } = this.data.account;
    return Promise.resolve(
      membership
        ? { store: this.id, status: 'connected', username, membership }
        : { store: this.id, status: 'connected', username },
    );
  }

  disconnect(): Promise<void> {
    this.connected = false;
    return Promise.resolve();
  }

  /** Connects again; renderApp calls this so each test starts with every store connected. */
  reset() {
    this.connected = true;
  }

  getLibrary(): Promise<Game[]> {
    return Promise.resolve(
      this.data.library.map((g) => ({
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
      })),
    );
  }

  getAchievements(productId: string): Promise<Achievement[]> {
    if (!this.capabilities.achievements) return Promise.resolve([]);
    const game = this.data.library.find((g) => g.productId === productId);
    if (!game) return Promise.reject(new ProviderError(this.id, `No owned game with id ${productId}`));
    return Promise.resolve(
      game.achievements.map((a) => ({
        id: a.id,
        gameId: `${this.id}:${productId}`,
        name: a.name,
        description: a.description,
        unlockedAt: this.daysAgo(a.unlockedDaysAgo),
      })),
    );
  }

  private daysAgo(days: number | null): string | null {
    if (days === null) return null;
    return new Date(this.now().getTime() - days * DAY_MS).toISOString();
  }
}
