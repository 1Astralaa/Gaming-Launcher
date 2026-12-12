import type { PurchaseTarget, StoreId } from '../types';
import { gogBridge, itchBridge, type AccountBridge } from '@/platform/accounts';
import { steamBridge, type SteamBridge } from '@/platform/steam';
import { NotConnectedProvider } from './NotConnectedProvider';
import { ShellAccountProvider } from './ShellAccountProvider';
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

export interface ProviderBridges {
  /** The desktop shell's Steam client; tests pass recorded responses. */
  steam?: SteamBridge;
  gog?: AccountBridge;
  itch?: AccountBridge;
}

/** Builds the provider for every store. Stores with no sign-in yet are never connected. */
export function createProviders({
  steam = steamBridge,
  gog = gogBridge,
  itch = itchBridge,
}: ProviderBridges = {}): ProviderMap {
  return {
    steam: new SteamProvider(steam),
    epic: new NotConnectedProvider('epic'),
    itch: new ShellAccountProvider('itch', itch),
    xbox: new NotConnectedProvider('xbox'),
    gog: new ShellAccountProvider('gog', gog),
  };
}
