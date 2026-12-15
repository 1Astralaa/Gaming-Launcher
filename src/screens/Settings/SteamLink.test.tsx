import { invoke, isTauri } from '@tauri-apps/api/core';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => true) }));

/** A stand-in for the desktop shell, answering in the shapes the Rust commands send. */
let linked = false;
function shell(command: string, args?: Record<string, unknown>): Promise<unknown> {
  const status = () =>
    linked
      ? { linked: true, steamId: '76561197960287930', personaName: 'Rabscuttle' }
      : { linked: false, steamId: null, personaName: null };
  switch (command) {
    case 'scan_installed_games':
      return Promise.resolve({ supported: true, games: [], problems: [] });
    case 'steam_status':
      return Promise.resolve(status());
    case 'steam_link':
      // The shell rejects with a plain message string.
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- mirrors Tauri, which rejects with the string
      if (args?.key !== 'GOODKEY') return Promise.reject('Steam did not accept this Web API key.');
      linked = true;
      return Promise.resolve(status());
    case 'steam_unlink':
      linked = false;
      return Promise.resolve(null);
    case 'steam_library':
      return Promise.resolve([
        {
          appId: '620',
          title: 'Portal 2',
          playtimeMinutes: 1460,
          lastPlayed: 1700000000,
          achievementsUnlocked: 12,
          achievementsTotal: 51,
        },
      ]);
    default:
      return Promise.reject(new Error(`Unexpected command ${command}`));
  }
}

beforeEach(() => {
  linked = false;
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(invoke)
    .mockReset()
    .mockImplementation((cmd, args) => shell(cmd, args as Record<string, unknown>));
});

describe('Steam account', () => {
  it('shows sample data until linked, then links with a key and profile', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const card = (await screen.findByRole('heading', { name: 'Steam account' })).closest('section');
    if (!card) throw new Error('Steam card not found');
    const steam = within(card);
    expect(
      await steam.findByText('Steam shows sample data until you link your account.'),
    ).toBeInTheDocument();

    await user.click(steam.getByRole('button', { name: 'Link Steam' }));
    expect(steam.getByRole('alert')).toHaveTextContent('Enter your Web API key and your Steam profile.');

    await user.type(steam.getByLabelText('Web API key'), 'BADKEY');
    await user.type(steam.getByLabelText(/Steam profile/), 'rabscuttle');
    await user.click(steam.getByRole('button', { name: 'Link Steam' }));
    expect(await steam.findByText('Steam did not accept this Web API key.')).toBeInTheDocument();
    expect(steam.getByLabelText('Web API key')).toHaveAttribute('type', 'password');

    await user.clear(steam.getByLabelText('Web API key'));
    await user.type(steam.getByLabelText('Web API key'), 'GOODKEY');
    await user.click(steam.getByRole('button', { name: 'Link Steam' }));
    expect(await steam.findByText('Rabscuttle')).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith('steam_link', { key: 'GOODKEY', profile: 'rabscuttle' });

    // The accounts list shows the Steam name too.
    expect(await screen.findByText('Connected as Rabscuttle')).toBeInTheDocument();
  });

  it('replaces the sample Steam library with the linked one, and back after unlinking', async () => {
    linked = true;
    const user = userEvent.setup();
    renderApp('/library');
    expect(await screen.findByRole('button', { name: /Portal 2/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Lantern Keep/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Settings/ }));
    await user.click(await screen.findByRole('button', { name: 'Unlink Steam' }));
    expect(await screen.findByRole('button', { name: 'Link Steam' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Library/ }));
    expect(await screen.findByRole('button', { name: /Lantern Keep/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Portal 2/ })).not.toBeInTheDocument();
  });

  it('explains that linking needs the desktop app in a browser', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    renderApp('/settings');
    expect(
      await screen.findByText('Linking a Steam account works in the Aether desktop app.'),
    ).toBeInTheDocument();
  });
});
