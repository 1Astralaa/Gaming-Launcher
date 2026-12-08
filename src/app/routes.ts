import type { ComponentType, SVGProps } from 'react';
import { HomeIcon, LibraryIcon, SettingsIcon, StoreIcon } from '@/components/icons/icons';

export type RouteId = 'home' | 'store' | 'library' | 'settings' | 'profile';

export interface NavEntry {
  id: RouteId;
  path: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

/** Items in the side menu, in display order. Profile is reached from the user card instead. */
export const NAV_ENTRIES: readonly NavEntry[] = [
  { id: 'home', path: '/', label: 'Home', icon: HomeIcon },
  { id: 'store', path: '/store', label: 'Store', icon: StoreIcon },
  { id: 'library', path: '/library', label: 'Library', icon: LibraryIcon },
  { id: 'settings', path: '/settings', label: 'Settings', icon: SettingsIcon },
];

export const PROFILE_PATH = '/profile';

/** Index of the side-menu item matching a path, or -1 when the path has no menu item. */
export function navIndexForPath(pathname: string): number {
  return NAV_ENTRIES.findIndex((entry) =>
    entry.path === '/' ? pathname === '/' : pathname === entry.path || pathname.startsWith(`${entry.path}/`),
  );
}
