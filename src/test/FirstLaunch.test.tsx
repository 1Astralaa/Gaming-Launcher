import { invoke, isTauri } from '@tauri-apps/api/core';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

// The real providers and catalog, not the fixtures: this is what a new user sees.
vi.unmock('@/data/index');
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
    case 'store_featured':
      return Promise.resolve(
        args?.store === 'steam'
          ? [
              {
                productId: '620',
                title: 'Portal 2',
                coverUrl: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/620/header.jpg',
                genres: [],
                price: { finalMinor: 79, initialMinor: 799, currency: 'GBP' },
              },
            ]
          : [
              {
                productId: 'unreal_gold',
                title: 'Unreal Gold',
                coverUrl: null,
                genres: ['Shooter'],
                price: { finalMinor: 799, initialMinor: 799, currency: 'GBP' },
              },
            ],
      );
    case 'store_details':
      return Promise.resolve(null);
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

function accountsCard() {
  const card = screen.getByRole('heading', { name: 'Store accounts' }).closest('section');
  if (!card) throw new Error('Store accounts card not found');
  return within(card);
}

describe('first launch', () => {
  it('shows no games, stats or friends until a store is connected', async () => {
    renderApp('/library');
    expect(await screen.findByRole('link', { name: 'Connect a store' })).toHaveAttribute('href', '/settings');
    expect(screen.queryAllByRole('button', { name: /achievements/ })).toEqual([]);
    expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toBeInTheDocument();
    expect(screen.getByText('0 games · 0 hours played')).toBeInTheDocument();
  });

  it('greets a plain default profile with no level', async () => {
    renderApp('/profile');
    expect(screen.getByRole('heading', { level: 1, name: 'Player' })).toBeInTheDocument();
    expect(screen.queryByText(/Level/)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Friends' })).not.toBeInTheDocument();
    await screen.findByText('Games owned');
    expect(screen.getByText('Games owned', { selector: 'dt' }).nextElementSibling).toHaveTextContent('0');
  });

  it('lists real Steam and GOG games in the Store, with links to search the other stores', async () => {
    renderApp('/store');
    expect(await screen.findByRole('article', { name: 'Portal 2 on Steam' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Unreal Gold on GOG' })).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith('store_featured', {
      store: 'gog',
      country: expect.any(String) as string,
    });
    const others = screen.getByRole('group', { name: 'Search other stores' });
    expect(within(others).getByRole('button', { name: 'Browse Epic Games' })).toBeInTheDocument();
  });
});

describe('Steam account', () => {
  it('links with a key and profile', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    expect(
      await screen.findByText('No stores connected yet. Choose a store to connect it.'),
    ).toBeInTheDocument();
    const steam = accountsCard();

    await user.click(await steam.findByRole('button', { name: 'Link Steam' }));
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
    expect(await steam.findByText('Connected: Steam.')).toBeInTheDocument();
  });

  it('shows the linked Steam library, and nothing again after unlinking', async () => {
    linked = true;
    const user = userEvent.setup();
    renderApp('/library');
    expect(await screen.findByRole('button', { name: /Portal 2.*achievements/ })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Settings/ }));
    await user.click(await screen.findByRole('button', { name: 'Unlink Steam' }));
    expect(await screen.findByRole('button', { name: 'Link Steam' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Library/ }));
    expect(await screen.findByRole('link', { name: 'Connect a store' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Portal 2.*achievements/ })).not.toBeInTheDocument();
  });

  it('explains that linking and the Store need the desktop app in a browser', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    renderApp('/settings');
    expect(
      await screen.findByText('Linking a Steam account works in the Nexus desktop app.'),
    ).toBeInTheDocument();
  });
});
