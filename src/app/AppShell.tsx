import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import { ErrorBoundary } from '@/components/ErrorBoundary/ErrorBoundary';
import { Sidebar } from '@/components/Sidebar/Sidebar';
import styles from './AppShell.module.css';

/** Moves keyboard and screen-reader focus to the page title, or the main area if there is none. */
function focusPageStart(main: HTMLElement) {
  const heading = main.querySelector<HTMLElement>('h1');
  (heading ?? main).focus({ preventScroll: true });
}

/** Window layout: fixed side menu and a scrolling main area. */
export function AppShell() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const lastPath = useRef(pathname);

  // After navigating (not on first load), start at the top and put focus on the new page's title,
  // unless the new screen has already focused something itself.
  useEffect(() => {
    const main = mainRef.current;
    if (main === null || lastPath.current === pathname) return;
    lastPath.current = pathname;
    main.scrollTop = 0;
    // A screen may already have focused something on purpose (Edit profile focuses the name field).
    const focused = document.activeElement;
    if (focused !== null && focused !== main && main.contains(focused)) return;
    focusPageStart(main);
  }, [pathname]);

  return (
    <div className={styles.shell}>
      <button
        type="button"
        className={styles.skipLink}
        onClick={() => {
          if (mainRef.current) focusPageStart(mainRef.current);
        }}
      >
        Skip to content
      </button>
      <Sidebar />
      <main ref={mainRef} className={styles.main} tabIndex={-1}>
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}
