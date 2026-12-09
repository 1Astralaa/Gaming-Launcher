import { beforeEach, describe, expect, it } from 'vitest';
import type { StateStorage } from 'zustand/middleware';
import { createAppStore, selectConnectedStores, STORAGE_KEY, STORAGE_VERSION } from './appStore';
import { applySettingsToDocument, bindDocumentSettings } from './documentSettings';
import { DEFAULT_CONNECTIONS, DEFAULT_PROFILE, DEFAULT_SETTINGS, effectiveVolume } from './settings';

function memoryStorage(
  initial: Record<string, string> = {},
): StateStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- test double for a key-value store
      delete data[k];
    },
  };
}

function saved(state: unknown): Record<string, string> {
  return { [STORAGE_KEY]: JSON.stringify({ state, version: STORAGE_VERSION }) };
}

describe('app store defaults and actions', () => {
  let store: ReturnType<typeof createAppStore>;
  beforeEach(() => {
    store = createAppStore(memoryStorage());
  });

  it('starts with the defaults', () => {
    const s = store.getState();
    expect(s.settings).toEqual(DEFAULT_SETTINGS);
    expect(s.profile).toEqual(DEFAULT_PROFILE);
    expect(s.connections).toEqual(DEFAULT_CONNECTIONS);
    expect(s.cart).toEqual([]);
  });

  it('updates settings', () => {
    store.getState().updateSettings({ theme: 'light', accent: 'teal', hoverAnimations: false });
    expect(store.getState().settings).toMatchObject({
      theme: 'light',
      accent: 'teal',
      hoverAnimations: false,
    });
  });

  it('clamps volume and unmutes when it changes', () => {
    store.getState().toggleMuted();
    expect(store.getState().settings.muted).toBe(true);
    store.getState().setTrailerVolume(140);
    expect(store.getState().settings).toMatchObject({ trailerVolume: 100, muted: false });
    store.getState().setTrailerVolume(-5);
    expect(store.getState().settings.trailerVolume).toBe(0);
  });

  it('reports zero effective volume while muted', () => {
    expect(effectiveVolume({ trailerVolume: 60, muted: true })).toBe(0);
    expect(effectiveVolume({ trailerVolume: 60, muted: false })).toBe(60);
  });

  it('trims profile fields and ignores an empty name', () => {
    store.getState().updateProfile({ displayName: '  Wren  ', bio: '  Puzzles.  ' });
    expect(store.getState().profile).toEqual({ displayName: 'Wren', bio: 'Puzzles.' });
    store.getState().updateProfile({ displayName: '   ' });
    expect(store.getState().profile.displayName).toBe('Wren');
    store.getState().updateProfile({ displayName: 'x'.repeat(50) });
    expect(store.getState().profile.displayName).toHaveLength(32);
  });

  it('tracks connected stores in display order', () => {
    store.getState().setConnection('epic', 'disconnected');
    expect(selectConnectedStores(store.getState())).toEqual(['steam', 'itch', 'xbox', 'gog']);
  });

  it('toggles cart items', () => {
    const { toggleCartItem } = store.getState();
    toggleCartItem('steam:1');
    toggleCartItem('gog:2');
    toggleCartItem('steam:1');
    expect(store.getState().cart).toEqual(['gog:2']);
    store.getState().clearCart();
    expect(store.getState().cart).toEqual([]);
  });

  it('resets settings without touching profile', () => {
    store.getState().updateSettings({ theme: 'midnight' });
    store.getState().updateProfile({ displayName: 'Wren' });
    store.getState().resetSettings();
    expect(store.getState().settings).toEqual(DEFAULT_SETTINGS);
    expect(store.getState().profile.displayName).toBe('Wren');
  });
});

describe('persistence', () => {
  it('saves settings, profile, connections and copy choices but not the cart', () => {
    const storage = memoryStorage();
    const store = createAppStore(storage);
    store.getState().updateSettings({ theme: 'midnight' });
    store.getState().toggleCartItem('steam:1');

    const raw = storage.data[STORAGE_KEY];
    expect(raw).toBeDefined();
    const persisted = JSON.parse(raw ?? '{}') as { state: Record<string, unknown>; version: number };
    expect(persisted.version).toBe(STORAGE_VERSION);
    expect(Object.keys(persisted.state).sort()).toEqual(['connections', 'playWith', 'profile', 'settings']);
  });

  it('restores saved values on the next launch', () => {
    const storage = memoryStorage();
    const first = createAppStore(storage);
    first.getState().updateSettings({ theme: 'light', accent: 'pink', trailerVolume: 25 });
    first.getState().setConnection('gog', 'disconnected');

    const second = createAppStore(storage);
    expect(second.getState().settings).toMatchObject({ theme: 'light', accent: 'pink', trailerVolume: 25 });
    expect(second.getState().connections.gog).toBe('disconnected');
  });

  it('replaces invalid saved fields with defaults and keeps valid ones', () => {
    const store = createAppStore(
      memoryStorage(
        saved({
          settings: { theme: 'neon', accent: 'teal', trailerVolume: 900, muted: 'yes' },
          profile: { displayName: '', bio: 'Still here' },
          connections: { steam: 'disconnected', epic: 42 },
        }),
      ),
    );
    const s = store.getState();
    expect(s.settings).toEqual({ ...DEFAULT_SETTINGS, accent: 'teal' });
    expect(s.profile).toEqual({ displayName: DEFAULT_PROFILE.displayName, bio: 'Still here' });
    expect(s.connections).toEqual({ ...DEFAULT_CONNECTIONS, steam: 'disconnected' });
  });

  it('restores the motion setting and rejects unknown values', () => {
    const storage = memoryStorage();
    createAppStore(storage).getState().updateSettings({ motion: 'reduce' });
    expect(createAppStore(storage).getState().settings.motion).toBe('reduce');

    const bad = createAppStore(memoryStorage(saved({ settings: { motion: 'slow' } })));
    expect(bad.getState().settings.motion).toBe('system');
  });

  it('keeps saves from before the motion setting existed', () => {
    const older: Partial<typeof DEFAULT_SETTINGS> = { ...DEFAULT_SETTINGS, theme: 'light' };
    delete older.motion;
    const store = createAppStore(memoryStorage(saved({ settings: older })));
    expect(store.getState().settings).toEqual({ ...DEFAULT_SETTINGS, theme: 'light' });
  });

  it('remembers which copy Play uses and drops invalid choices', () => {
    const storage = memoryStorage();
    createAppStore(storage).getState().setPlayWith('hollow-tide', 'epic');
    expect(createAppStore(storage).getState().playWith).toEqual({ 'hollow-tide': 'epic' });

    const bad = createAppStore(
      memoryStorage(saved({ playWith: { 'hollow-tide': 'epic', '../x': 'steam', saltmarch: 'origin' } })),
    );
    expect(bad.getState().playWith).toEqual({ 'hollow-tide': 'epic' });
  });

  it('falls back to defaults when storage holds garbage', () => {
    const store = createAppStore(memoryStorage({ [STORAGE_KEY]: '{not json' }));
    expect(store.getState().settings).toEqual(DEFAULT_SETTINGS);
  });
});

describe('document settings', () => {
  it('writes theme, accent and hover attributes', () => {
    const root = document.createElement('html');
    applySettingsToDocument({ ...DEFAULT_SETTINGS, theme: 'midnight', hoverAnimations: false }, root);
    expect(root.dataset).toMatchObject({
      theme: 'midnight',
      accent: 'violet',
      hover: 'off',
      motion: 'system',
    });
  });

  it('follows store changes', () => {
    const root = document.createElement('html');
    const store = createAppStore(memoryStorage());
    const unsubscribe = bindDocumentSettings(store, root);
    expect(root.dataset.theme).toBe('dark');

    store.getState().updateSettings({ theme: 'light', accent: 'orange' });
    expect(root.dataset).toMatchObject({ theme: 'light', accent: 'orange' });

    unsubscribe();
    store.getState().updateSettings({ theme: 'dark' });
    expect(root.dataset.theme).toBe('light');
  });
});
