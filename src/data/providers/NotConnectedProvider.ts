import type { Account, Achievement, Game, StoreId } from '../types';
import type { ProviderCapabilities, StoreProvider } from './StoreProvider';

/** A store Nexus cannot sign in to yet: never connected, no games. */
export class NotConnectedProvider implements StoreProvider {
  readonly capabilities: ProviderCapabilities = { library: false, achievements: false, live: false };

  constructor(readonly id: StoreId) {}

  getAccount(): Promise<Account> {
    return Promise.resolve({ store: this.id, status: 'disconnected' });
  }

  disconnect(): Promise<void> {
    return Promise.resolve();
  }

  getLibrary(): Promise<Game[]> {
    return Promise.resolve([]);
  }

  getAchievements(): Promise<Achievement[]> {
    return Promise.resolve([]);
  }
}
