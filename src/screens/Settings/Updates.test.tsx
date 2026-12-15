import { isTauri } from '@tauri-apps/api/core';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

vi.mock('@tauri-apps/api/core', () => ({
  // Other desktop features are not under test here; the shell reports nothing installed.
  invoke: vi.fn((cmd: string) =>
    cmd === 'scan_installed_games'
      ? Promise.resolve({ supported: true, games: [], problems: [] })
      : Promise.resolve({ linked: false, steamId: null, personaName: null }),
  ),
  isTauri: vi.fn(() => true),
}));
vi.mock('@tauri-apps/api/app', () => ({ getVersion: () => Promise.resolve('0.1.0') }));
vi.mock('@tauri-apps/plugin-process', () => ({ relaunch: vi.fn(() => Promise.resolve()) }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check: vi.fn() }));

const downloadAndInstall = vi.fn();

function offer(version: string): Update {
  // Only the fields Aether reads; the real Update class needs a live updater.
  return { version, body: 'Faster library loading.', date: null, downloadAndInstall } as unknown as Update;
}

beforeEach(() => {
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(check).mockReset().mockResolvedValue(null);
  vi.mocked(relaunch).mockClear();
  downloadAndInstall
    .mockReset()
    .mockImplementation((onEvent: (e: { event: string; data?: Record<string, number> }) => void) => {
      onEvent({ event: 'Started', data: { contentLength: 100 } });
      onEvent({ event: 'Progress', data: { chunkLength: 100 } });
      onEvent({ event: 'Finished' });
      return Promise.resolve();
    });
});

async function aboutCard() {
  const heading = await screen.findByRole('heading', { name: 'About Aether' });
  const card = heading.closest('section');
  if (!card) throw new Error('About card not found');
  return within(card);
}

describe('updates', () => {
  it('says when Aether is up to date', async () => {
    renderApp('/settings');
    const about = await aboutCard();
    expect(await about.findByText('You have the latest version (0.1.0).')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Update available/ })).not.toBeInTheDocument();
  });

  it('offers a newer version in the side menu and installs it from Settings', async () => {
    vi.mocked(check).mockResolvedValue(offer('0.2.0'));
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Update available: 0.2.0' }));

    const about = await aboutCard();
    expect(about.getByText(/is available. You have 0.1.0/)).toBeInTheDocument();
    expect(about.getByText('Faster library loading.')).toBeInTheDocument();
    await user.click(about.getByRole('button', { name: 'Install and restart' }));
    expect(downloadAndInstall).toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(relaunch).toHaveBeenCalled();
    });
  });

  it('reports a failed install and lets you try again', async () => {
    vi.mocked(check).mockResolvedValue(offer('0.2.0'));
    downloadAndInstall.mockRejectedValue(new Error('signature mismatch'));
    const user = userEvent.setup();
    renderApp('/settings');
    const about = await aboutCard();
    await user.click(await about.findByRole('button', { name: 'Install and restart' }));
    expect(await about.findByText('The update could not be installed. Try again later.')).toBeInTheDocument();
    expect(relaunch).not.toHaveBeenCalled();
    expect(about.getByRole('button', { name: 'Install and restart' })).toBeEnabled();
  });

  it('explains a failed check', async () => {
    vi.mocked(check).mockRejectedValue(new Error('offline'));
    renderApp('/settings');
    const about = await aboutCard();
    expect(await about.findByText(/Could not check for updates/)).toBeInTheDocument();
  });

  it('only checks in the desktop app', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    renderApp('/settings');
    const about = await aboutCard();
    expect(about.getByText('Updates are available in the Aether desktop app.')).toBeInTheDocument();
    expect(check).not.toHaveBeenCalled();
  });
});
