import type { StoreId } from '@/data/types';
import { refreshResources } from '@/data/useResource';

/** After linking or unlinking a store, everything that showed its data loads again. */
export function refreshAccount(store: StoreId) {
  refreshResources(
    (key) =>
      key === 'accounts' ||
      key === `${store}-status` ||
      key.startsWith('library:') ||
      key.startsWith(`achievements:${store}:`),
  );
}
