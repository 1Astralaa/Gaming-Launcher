import type { Settings } from './settings';

type Subscribable = {
  getState: () => { settings: Settings };
  subscribe: (listener: (state: { settings: Settings }) => void) => () => void;
};

/** Writes the visual settings onto <html> so the CSS tokens pick them up. */
export function applySettingsToDocument(settings: Settings, root: HTMLElement = document.documentElement) {
  root.dataset.theme = settings.theme;
  root.dataset.accent = settings.accent;
  root.dataset.hover = settings.hoverAnimations ? 'on' : 'off';
  root.dataset.motion = settings.motion;
}

/** Applies settings now and whenever they change. Returns an unsubscribe function. */
export function bindDocumentSettings(store: Subscribable, root: HTMLElement = document.documentElement) {
  let last = store.getState().settings;
  applySettingsToDocument(last, root);
  return store.subscribe((state) => {
    if (state.settings === last) return;
    last = state.settings;
    applySettingsToDocument(last, root);
  });
}
