import { LOCAL_ART_COLOR, slugify } from '../installed';
import type { Account, Achievement, Game } from '../types';
import type { SteamBridge, SteamGame } from '@/platform/steam';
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

/** Steam through the Steam Web API, once an account is linked in Settings. */
export class SteamProvider implements StoreProvider {
  readonly id = 'steam' as const;
  readonly capabilities: ProviderCapabilities = { library: true, achievements: true, live: true };

  constructor(private readonly bridge: SteamBridge) {}

  async getAccount(): Promise<Account> {
    const status = await this.bridge.status();
    if (!status.linked) return { store: 'steam', status: 'disconnected' };
    return { store: 'steam', status: 'connected', username: status.personaName ?? status.steamId ?? 'Steam' };
  }

  /** Deletes the saved key. */
  disconnect(): Promise<void> {
    return this.bridge.unlink();
  }

  async getLibrary(): Promise<Game[]> {
    return (await this.bridge.library()).map(toGame);
  }

  async getAchievements(productId: string): Promise<Achievement[]> {
    const list = await this.bridge.achievements(productId);
    return list.map((a) => ({
      id: a.id,
      gameId: `steam:${productId}`,
      name: a.name,
      description: a.description,
      unlockedAt: fromUnix(a.unlockedAt),
    }));
  }
}
