import epicData from '../mock/epic.json';
import gogData from '../mock/gog.json';
import itchData from '../mock/itch.json';
import steamData from '../mock/steam.json';
import xboxData from '../mock/xbox.json';
import type { PurchaseTarget, StoreId } from '../types';
import { steamBridge, type SteamBridge } from '@/platform/steam';
import { MockStoreProvider, type MockProviderOptions } from './MockStoreProvider';
import { SteamProvider } from './SteamProvider';
import type { StoreProvider } from './StoreProvider';

export type ProviderMap = Readonly<Record<StoreId, StoreProvider>>;

/** Links into each store's site and, where it has one, its desktop client. */
export const PURCHASE_TARGETS: Readonly<Record<StoreId, (productId: string) => PurchaseTarget>> = {
  steam: (id) => ({
    webUrl: `https://store.steampowered.com/app/${encodeURIComponent(id)}`,
    clientUrl: `steam://store/${encodeURIComponent(id)}`,
  }),
  epic: (id) => ({
    webUrl: `https://store.epicgames.com/p/${encodeURIComponent(id)}`,
    clientUrl: `com.epicgames.launcher://store/p/${encodeURIComponent(id)}`,
  }),
  itch: (id) => {
    // itch.io product ids are "creator/game"; the page lives on the creator's subdomain.
    const [creator = '', game = ''] = id.split('/');
    return { webUrl: `https://${encodeURIComponent(creator)}.itch.io/${encodeURIComponent(game)}` };
  },
  xbox: (id) => ({
    webUrl: `https://www.xbox.com/games/store/_/${encodeURIComponent(id)}`,
    clientUrl: `ms-windows-store://pdp/?ProductId=${encodeURIComponent(id)}`,
  }),
  gog: (id) => ({ webUrl: `https://www.gog.com/game/${encodeURIComponent(id)}` }),
};

type SharedOptions = Omit<MockProviderOptions, 'purchaseTarget' | 'capabilities'> & {
  /** The desktop shell's Steam client; tests pass recorded responses. */
  steam?: SteamBridge;
};

/**
 * Builds the provider for every store. Steam uses the Steam Web API once an
 * account is linked and sample data until then; the others are sample data.
 */
export function createProviders({ steam = steamBridge, ...options }: SharedOptions = {}): ProviderMap {
  const mock = (id: StoreId, data: unknown, extra: Partial<MockProviderOptions> = {}) =>
    new MockStoreProvider(id, data, { ...options, purchaseTarget: PURCHASE_TARGETS[id], ...extra });

  return {
    steam: new SteamProvider(mock('steam', steamData), steam),
    epic: mock('epic', epicData),
    // itch.io has no achievement system.
    itch: mock('itch', itchData, { capabilities: { achievements: false } }),
    xbox: mock('xbox', xboxData),
    gog: mock('gog', gogData),
  };
}
