import { LOCAL_ART_COLOR, slugify } from '../installed';
import type { Account, Achievement, Game, StoreId } from '../types';
import type { AccountBridge } from '@/platform/accounts';
import type { ProviderCapabilities, StoreProvider } from './StoreProvider';

/**
 * A store whose account the desktop shell links (GOG, itch.io). These stores
 * share owned games but no play time or achievements, so games show 0 hours
 * and no achievement counts.
 */
export class ShellAccountProvider implements StoreProvider {
  readonly capabilities: ProviderCapabilities = { library: true, achievements: false, live: true };

  constructor(
    readonly id: StoreId,
    private readonly bridge: AccountBridge,
  ) {}

  async getAccount(): Promise<Account> {
    const status = await this.bridge.status();
    if (!status.linked) return { store: this.id, status: 'disconnected' };
    return status.username
      ? { store: this.id, status: 'connected', username: status.username }
      : { store: this.id, status: 'connected' };
  }

  disconnect(): Promise<void> {
    return this.bridge.unlink();
  }

  async getLibrary(): Promise<Game[]> {
    return (await this.bridge.library()).map((g) => {
      const game: Game = {
        id: `${this.id}:${g.productId}`,
        store: this.id,
        productId: g.productId,
        canonicalId: slugify(g.title) || `${this.id}-${g.productId}`,
        title: g.title,
        genre: '',
        art: { placeholderColor: LOCAL_ART_COLOR },
        playtimeMinutes: 0,
        lastPlayedAt: null,
        achievementsUnlocked: 0,
        achievementsTotal: 0,
        viaSubscription: false,
      };
      if (g.coverUrl) game.art.coverUrl = g.coverUrl;
      if (g.pageId) game.pageId = g.pageId;
      return game;
    });
  }

  getAchievements(): Promise<Achievement[]> {
    return Promise.resolve([]);
  }
}
