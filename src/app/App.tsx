import { HashRouter } from 'react-router';
import { AppRoutes } from './AppRoutes';

/** Hash routing: the bundled app is served from a custom protocol with no server-side fallback. */
export function App() {
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  );
}
