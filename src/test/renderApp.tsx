import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppRoutes } from '@/app/AppRoutes';
import { providers } from '@/data';
import { STORE_IDS, type StoreId } from '@/data/types';
import { clearResourceCache, refreshResources } from '@/data/useResource';
import { useAppStore } from '@/state/appStore';
import { FixtureProvider } from './fixtures/FixtureProvider';

/** Renders the whole app at a path with fresh state, every fixture store connected and an empty data cache. */
export function renderApp(path = '/') {
  clearResourceCache();
  for (const p of Object.values(providers)) if (p instanceof FixtureProvider) p.reset();
  useAppStore.setState(useAppStore.getInitialState(), true);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

/** Unlinks fixture store accounts (all of them by default), as unlinking in Settings would. */
export async function disconnectStores(stores: readonly StoreId[] = STORE_IDS) {
  await act(async () => {
    await Promise.all(stores.map((s) => providers[s].disconnect()));
    refreshResources((key) => key === 'accounts' || key.startsWith('library:'));
  });
}
