/**
 * Shared domain types. Every store provider maps its own data onto these, so
 * screens never see store-specific shapes.
 */

export const STORE_IDS = ['steam', 'epic', 'itch', 'xbox', 'gog'] as const;
export type StoreId = (typeof STORE_IDS)[number];

/** Amount in minor units (pence) to avoid floating-point rounding. */
export interface Money {
  amountMinor: number;
  currency: string;
}

export interface Artwork {
  /** Cover image when a provider has one. Mock providers leave it out. */
  coverUrl?: string;
  /** Solid colour shown when there is no image, and behind the image while it loads. */
  placeholderColor: string;
}

/** A game the user owns on one store. */
export interface Game {
  /** Unique across stores: `${store}:${productId}`. */
  id: string;
  store: StoreId;
  /** The store's own identifier for the product. */
  productId: string;
  /** The store page's id when it differs from productId (GOG slug, itch.io "creator/game"). */
  pageId?: string;
  /** Store-independent slug used to match the same game across stores. */
  canonicalId: string;
  title: string;
  genre: string;
  art: Artwork;
  playtimeMinutes: number;
  /** ISO 8601 timestamp, or null if never launched. */
  lastPlayedAt: string | null;
  achievementsUnlocked: number;
  achievementsTotal: number;
  /** Owned through a subscription (Xbox Game Pass) rather than bought. */
  viaSubscription: boolean;
}

export interface Achievement {
  id: string;
  /** Matches Game.id. */
  gameId: string;
  name: string;
  description: string;
  /** ISO 8601 timestamp, or null while locked. */
  unlockedAt: string | null;
}

/** A game listed for sale on one store. */
export interface Offer {
  /** Unique across stores: `${store}:${productId}`. */
  id: string;
  store: StoreId;
  productId: string;
  canonicalId: string;
  title: string;
  genre: string;
  art: Artwork;
  price: Money;
  /** Price before discount, present only when on sale. */
  regularPrice?: Money;
  /** Included with the store's subscription (Xbox Game Pass). */
  inSubscription: boolean;
  /** Shown in the Store screen's featured slot. */
  featured: boolean;
  description?: string;
  trailer?: Trailer;
}

export interface Trailer {
  /** Video files in order of preference; the player picks the first it can play. */
  sources: { url: string; type: string }[];
  posterUrl?: string;
  /** WebVTT captions. */
  captionsUrl?: string;
}

/** Where to send the user to buy a game. Aether never processes payments. */
export interface PurchaseTarget {
  /** Store web page; always present. */
  webUrl: string;
  /** Deep link into the store's desktop client, when the store has one. */
  clientUrl?: string;
}

export interface Membership {
  name: string;
  active: boolean;
}

export type ConnectionStatus = 'connected' | 'disconnected';

export interface Account {
  store: StoreId;
  status: ConnectionStatus;
  /** Name on the store account, when connected. */
  username?: string;
  /** Subscription such as Game Pass, when the store reports one. */
  membership?: Membership;
}

/** A game found installed on this PC by the desktop app. */
export interface InstalledGame {
  /** `${store}:${productId}`, the same form as Game.id. */
  id: string;
  store: StoreId;
  productId: string;
  title: string;
  installDir: string | null;
}

/** Result of looking for installed games. */
export interface InstallScan {
  /** False in the browser and on systems where detection is not built (anything but Windows). */
  supported: boolean;
  games: InstalledGame[];
  /** Stores whose install records could not be read. */
  problems: string[];
}

/**
 * - installed: found on this PC, Play starts it through the store
 * - notInstalled: detection ran and did not find it
 * - unknown: detection is not available here
 */
export type InstallState = 'installed' | 'notInstalled' | 'unknown';

/** A game as the screens show it: store data plus where it stands on this PC. */
export interface LibraryGame extends Game {
  install: InstallState;
  /** "store" for games from a store library; "local" for installed games no store reported. */
  source: 'store' | 'local';
}
