import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { LibrarySort, StoreFilter } from '@/data/library';
import type { Offer, StoreId } from '@/data/types';
import {
  DEFAULT_PROFILE,
  OLD_SAMPLE_PROFILE,
  DEFAULT_SETTINGS,
  PROFILE_LIMITS,
  persistedSchema,
  type PersistedState,
  isValidAvatar,
  type Profile,
  type ProfilePatch,
  type Settings,
} from './settings';

export const STORAGE_KEY = 'nexus-state';
export const STORAGE_VERSION = 2;

interface PersistedSlice {
  settings: Settings;
  profile: Profile;
  /** Which store copy Play uses for games owned on several stores. Keyed by canonical id. */
  playWith: Record<string, StoreId>;
}

interface SessionSlice {
  /** Offers in the cart, kept whole so they stay when the Store's list changes. Session only. */
  cart: Offer[];
  /** Library view choices, kept while the app is open. */
  library: { filter: StoreFilter; sort: LibrarySort };
  /** Store screen tab, kept while the app is open. */
  storeFilter: StoreFilter;
}

interface Actions {
  updateSettings: (patch: Partial<Settings>) => void;
  /** Sets volume (clamped to 0 to 100) and unmutes, as moving the slider does. */
  setTrailerVolume: (volume: number) => void;
  toggleMuted: () => void;
  resetSettings: () => void;

  /** Trims and length-limits the values. Ignores an empty display name and invalid avatars. */
  updateProfile: (patch: ProfilePatch) => void;

  setPlayWith: (gameId: string, store: StoreId) => void;

  toggleCartItem: (offer: Offer) => void;
  removeFromCart: (offerId: string) => void;
  clearCart: () => void;

  setLibraryView: (patch: Partial<SessionSlice['library']>) => void;
  setStoreFilter: (filter: StoreFilter) => void;
}

export type AppState = PersistedSlice & SessionSlice & Actions;

const initialState: PersistedSlice & SessionSlice = {
  settings: DEFAULT_SETTINGS,
  profile: DEFAULT_PROFILE,
  playWith: {},
  cart: [],
  library: { filter: 'all', sort: 'recent' },
  storeFilter: 'all',
};

/** Builds the store. The app uses the singleton below; tests build their own with in-memory storage. */
export function createAppStore(storage: StateStorage = localStorage) {
  return create<AppState>()(
    persist(
      (set) => ({
        ...initialState,

        updateSettings: (patch) => {
          set((s) => ({ settings: { ...s.settings, ...patch } }));
        },
        setTrailerVolume: (volume) => {
          const trailerVolume = Math.round(Math.min(100, Math.max(0, volume)));
          set((s) => ({ settings: { ...s.settings, trailerVolume, muted: false } }));
        },
        toggleMuted: () => {
          set((s) => ({ settings: { ...s.settings, muted: !s.settings.muted } }));
        },
        resetSettings: () => {
          set({ settings: DEFAULT_SETTINGS });
        },

        updateProfile: (patch) => {
          set((s) => {
            const next = { ...s.profile };
            if (patch.displayName !== undefined) {
              const name = patch.displayName.trim().slice(0, PROFILE_LIMITS.displayName);
              if (name) next.displayName = name;
            }
            if (patch.bio !== undefined) next.bio = patch.bio.trim().slice(0, PROFILE_LIMITS.bio);
            if (patch.avatarDataUrl === null) delete next.avatarDataUrl;
            else if (patch.avatarDataUrl !== undefined && isValidAvatar(patch.avatarDataUrl)) {
              next.avatarDataUrl = patch.avatarDataUrl;
            }
            return { profile: next };
          });
        },

        setPlayWith: (gameId, store) => {
          set((s) => ({ playWith: { ...s.playWith, [gameId]: store } }));
        },

        toggleCartItem: (offer) => {
          set((s) => ({
            cart: s.cart.some((o) => o.id === offer.id)
              ? s.cart.filter((o) => o.id !== offer.id)
              : [...s.cart, offer],
          }));
        },
        removeFromCart: (offerId) => {
          set((s) => ({ cart: s.cart.filter((o) => o.id !== offerId) }));
        },
        clearCart: () => {
          set({ cart: [] });
        },

        setLibraryView: (patch) => {
          set((s) => ({ library: { ...s.library, ...patch } }));
        },
        setStoreFilter: (storeFilter) => {
          set({ storeFilter });
        },
      }),
      {
        name: STORAGE_KEY,
        version: STORAGE_VERSION,
        storage: createJSONStorage(() => storage),
        partialize: (s): PersistedState => ({
          settings: s.settings,
          profile: s.profile,
          playWith: s.playWith,
        }),
        // Saved data is untrusted: validate it, keeping valid fields and defaulting the rest.
        merge: (persisted, current) => ({ ...current, ...persistedSchema.parse(persisted ?? {}) }),
        migrate: (persisted, version) => migrate(persisted, version),
      },
    ),
  );
}

/**
 * Upgrades saved state from older versions; the result is validated by `merge`.
 * 1 to 2: connections were a show/hide choice over sample data and are now
 * whether an account is linked, read from each store; the sample profile is
 * replaced with the plain default.
 */
export function migrate(persisted: unknown, version: number): PersistedState {
  if (typeof persisted !== 'object' || persisted === null) return persisted as PersistedState;
  const state = { ...(persisted as Record<string, unknown>) };
  if (version < 2) {
    delete state.connections;
    const profile = state.profile as Partial<Record<string, unknown>> | undefined;
    if (profile?.displayName === OLD_SAMPLE_PROFILE.displayName && profile.bio === OLD_SAMPLE_PROFILE.bio) {
      state.profile = { ...profile, ...DEFAULT_PROFILE };
    }
  }
  return state as PersistedState;
}

export const useAppStore = createAppStore();
