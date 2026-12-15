import { invoke } from '@tauri-apps/api/core';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openExternal } from '@/platform/openExternal';
import { useAppStore } from '@/state/appStore';
import { renderApp } from '@/test/renderApp';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: () => true }));
vi.mock('@/platform/openExternal', () => ({ openExternal: vi.fn(() => Promise.resolve()) }));

const GLASS_HARBOR_STEAM = 'https://store.steampowered.com/app/2390110';

/** The desktop shell: no installed games, Steam not linked, checkout opens. */
function shell(command: string): Promise<unknown> {
  if (command === 'scan_installed_games')
    return Promise.resolve({ supported: true, games: [], problems: [] });
  if (command === 'steam_status') return Promise.resolve({ linked: false, steamId: null, personaName: null });
  if (command === 'open_checkout' || command === 'open_store_search') return Promise.resolve(null);
  return Promise.reject(new Error(`Unexpected command ${command}`));
}

beforeEach(() => {
  vi.mocked(invoke)
    .mockReset()
    .mockImplementation((cmd) => shell(cmd));
  vi.mocked(openExternal).mockClear();
});

async function buy() {
  const user = userEvent.setup();
  renderApp('/store/game/Glass%20Harbor');
  await user.click(await screen.findByRole('button', { name: 'Buy Glass Harbor on Steam' }));
}

describe('store checkout in the desktop app', () => {
  it('opens the store page in the Aether checkout window', async () => {
    await buy();
    expect(invoke).toHaveBeenCalledWith('open_checkout', { store: 'steam', productId: '2390110' });
    expect(openExternal).not.toHaveBeenCalled();
    expect(screen.getByText(/in a Aether window/)).toBeInTheDocument();
  });

  it('uses the browser when the setting says so', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    await user.click(screen.getByRole('button', { name: 'Browser' }));
    expect(useAppStore.getState().settings.checkoutIn).toBe('browser');

    await user.click(screen.getByRole('link', { name: /Store/ }));
    await user.click(await screen.findByRole('link', { name: 'Glass Harbor' }));
    expect(await screen.findByText(/in your browser/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Buy Glass Harbor on Steam' }));
    expect(openExternal).toHaveBeenCalledWith(GLASS_HARBOR_STEAM);
    expect(invoke).not.toHaveBeenCalledWith('open_checkout', expect.anything());
  });

  it('opens another store’s own search in the same window', async () => {
    const user = userEvent.setup();
    renderApp('/store?q=harbor');
    await user.click(await screen.findByRole('button', { name: 'Search Epic Games' }));
    expect(invoke).toHaveBeenCalledWith('open_store_search', { store: 'epic', query: 'harbor' });
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('falls back to the browser if the window cannot open', async () => {
    vi.mocked(invoke).mockImplementation((cmd) =>
      cmd === 'open_checkout' ? Promise.reject(new Error('window failed')) : shell(cmd),
    );
    await buy();
    await vi.waitFor(() => {
      expect(openExternal).toHaveBeenCalledWith(GLASS_HARBOR_STEAM);
    });
  });
});
