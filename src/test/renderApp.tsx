import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppRoutes } from '@/app/AppRoutes';
import { clearResourceCache } from '@/data/useResource';
import { useAppStore } from '@/state/appStore';

/** Renders the whole app at a path with fresh state and an empty data cache. */
export function renderApp(path = '/') {
  clearResourceCache();
  useAppStore.setState(useAppStore.getInitialState(), true);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}
