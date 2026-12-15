import { useState, type CSSProperties } from 'react';
import { NavLink, useLocation } from 'react-router';
import { NAV_ENTRIES, PROFILE_PATH, navIndexForPath } from '@/app/routes';
import { Avatar } from '@/components/Avatar/Avatar';
import { moveFocusWithArrows } from '@/components/keyboard/arrowFocus';
import { useUpdate } from '@/data/hooks';
import { useAppStore } from '@/state/appStore';
import styles from './Sidebar.module.css';

/**
 * Side menu. A single highlight sits behind the items and slides to the active
 * one; on pages without a menu item (Profile) it fades out where it was.
 */
export function Sidebar() {
  const { pathname } = useLocation();
  const activeIndex = navIndexForPath(pathname);
  const displayName = useAppStore((s) => s.profile.displayName);
  const update = useUpdate();

  // Remember the last menu position so the highlight fades in place rather than jumping.
  const [indicatorIndex, setIndicatorIndex] = useState(Math.max(activeIndex, 0));
  if (activeIndex >= 0 && activeIndex !== indicatorIndex) {
    setIndicatorIndex(activeIndex);
  }

  const indicatorStyle = { '--nav-index': indicatorIndex } as CSSProperties;

  return (
    <nav className={styles.sidebar} aria-label="Main">
      <div className={styles.logo}>
        AETHER
        <span className={styles.logoDot} aria-hidden="true">
          .
        </span>
      </div>

      <div className={styles.items}>
        <div
          className={styles.indicator}
          style={indicatorStyle}
          data-visible={activeIndex >= 0}
          data-testid="nav-indicator"
          aria-hidden="true"
        />
        <ul className={styles.list} onKeyDown={moveFocusWithArrows}>
          {NAV_ENTRIES.map(({ id, path, label, icon: Icon }) => (
            <li key={id}>
              <NavLink to={path} end={path === '/'} className={styles.item}>
                <Icon width={20} height={20} />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.spacer} />

      {update.data?.update && (
        <NavLink to="/settings" className={`${styles.update} lift`}>
          Update available: {update.data.update.version}
        </NavLink>
      )}

      <NavLink to={PROFILE_PATH} className={`${styles.me} lift`}>
        <Avatar size="sm" />
        <span className={styles.meText}>
          <span className={styles.meName}>{displayName}</span>
          <span className={styles.meStatus}>Your profile</span>
        </span>
      </NavLink>
    </nav>
  );
}
