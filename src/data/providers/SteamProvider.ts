import { LOCAL_ART_COLOR, slugify } from '../installed';
import type { Account, Achievement, Game, Offer, PurchaseTarget } from '../types';
import type { SteamBridge, SteamGame, SteamStatus } from '@/platform/steam';
import type { ProviderCapabilities, StoreProvider } from './StoreProvider';

/** Steam's header image for an app (460 by 215). */
export function steamCoverUrl(appId: string): string {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${encodeURIComponent(appId)}/header.jpg`;
}

function fromUnix(seconds: number | null): string | null {
  return seconds === null ? null : new Date(seconds * 1000).toISOString();
}

/** Maps a game from the Steam Web API onto the shared Game shape. */
export function toGame(g: SteamGame): Game {
  return {
    id: `steam:${g.appId}`,
    store: 'steam',
    productId: g.appId,
    canonicalId: slugify(g.title) || `steam-${g.appId}`,
    title: g.title || `Steam app ${g.appId}`,
    // The owned-games call does not include genres; the store page has them.
    genre: '',
    art: { coverUrl: steamCoverUrl(g.appId), placeholderColor: LOCAL_ART_COLOR },
    playtimeMinutes: g.playtimeMinutes,
    lastPlayedAt: fromUnix(g.lastPlayed),
    achievementsUnlocked: g.achievementsUnlocked,
    achievementsTotal: g.achievementsTotal,
    viaSubscription: false,
  };
}

/**
 * Steam through the Steam Web API once an account is linked in Settings, and
 * the sample data before that. Prices and the catalog always come from the
 * sample data: Steam has no public price API for other apps.
 */
export class SteamProvider implements StoreProvider {
  readonly id = 'steam' as const;
  /** Last status seen, so `capabilities.live` can be read synchronously while rendering. */
  private linked = false;

  constructor(
    private readonly sample: StoreProvider,
    private readonly bridge: SteamBridge,
  ) {}

  get capabilities(): ProviderCapabilities {
    return { ...this.sample.capabilities, live: this.linked };
  }

  private async status(): Promise<SteamStatus> {
    const status = await this.bridge.status();
    this.linked = status.linked;
    return status;
  }

  async getAccount(): Promise<Account> {
    const status = await this.status();
    if (!status.linked) return this.sample.getAccount();
    return { store: 'steam', status: 'connected', username: status.personaName ?? status.steamId ?? 'Steam' };
  }

  async connect(): Promise<Account> {
    const status = await this.status();
    return status.linked ? this.getAccount() : this.sample.connect();
  }

  async disconnect(): Promise<void> {
    // Hiding Steam from Aether keeps the saved key; unlinking in Settings removes it.
    await this.sample.disconnect();
  }

  async getLibrary(): Promise<Game[]> {
    const status = await this.status();
    if (!status.linked) return this.sample.getLibrary();
    return (await this.bridge.library()).map(toGame);
  }

  async getAchievements(productId: string): Promise<Achievement[]> {
    if (!this.linked) return this.sample.getAchievements(productId);
    const list = await this.bridge.achievements(productId);
    return list.map((a) => ({
      id: a.id,
      gameId: `steam:${productId}`,
      name: a.name,
      description: a.description,
      unlockedAt: fromUnix(a.unlockedAt),
    }));
  }

  getCatalog(): Promise<Offer[]> {
    return this.sample.getCatalog();
  }

  getOffer(canonicalId: string): Promise<Offer | null> {
    return this.sample.getOffer(canonicalId);
  }

  getPurchaseTarget(productId: string): PurchaseTarget {
    return this.sample.getPurchaseTarget(productId);
  }
}
