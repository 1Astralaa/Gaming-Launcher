import type { StoreId } from './types';

export interface StoreMeta {
  id: StoreId;
  /** Full name for headings and settings. */
  name: string;
  /** Short label for filter chips and tags. */
  shortName: string;
  /** Two-letter mark shown where there is no logo. */
  initials: string;
}

export const STORE_META: Readonly<Record<StoreId, StoreMeta>> = {
  steam: { id: 'steam', name: 'Steam', shortName: 'Steam', initials: 'ST' },
  epic: { id: 'epic', name: 'Epic Games', shortName: 'Epic', initials: 'EP' },
  itch: { id: 'itch', name: 'itch.io', shortName: 'Itch', initials: 'IT' },
  xbox: { id: 'xbox', name: 'Xbox', shortName: 'Xbox', initials: 'XB' },
  gog: { id: 'gog', name: 'GOG', shortName: 'GOG', initials: 'GO' },
};
