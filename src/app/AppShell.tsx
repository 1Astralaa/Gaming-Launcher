import { Outlet } from 'react-router';
import { Sidebar } from '@/components/Sidebar/Sidebar';
import styles from './AppShell.module.css';

/** Window layout: fixed side menu and a scrolling main area. */
export function AppShell() {
  return (
    <div className={styles.shell}>
      <Sidebar />
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
