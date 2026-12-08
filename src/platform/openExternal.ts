import { isTauri } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';

/**
 * Opens a store page or store client link outside the app. In the desktop app
 * this goes through the opener plugin, whose capability only allows store
 * URLs. In a plain browser (npm run dev) it opens a new tab.
 */
export async function openExternal(url: string): Promise<void> {
  if (isTauri()) {
    await openUrl(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
