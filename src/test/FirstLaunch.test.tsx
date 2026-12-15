import { invoke, isTauri } from '@tauri-apps/api/core';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

// The real providers and catalog, not the fixtures: this is what a new user sees.
vi.unmock('@/data/index');
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => true) }));

/** A stand-in for the desktop shell, answering in the shapes the Rust commands send. */
let linked = false;
let gogLinked = false;
let itchLinked = false;
let epicLinked = false;
let xboxLinked = false;
let xboxIsReady = true;
/** Settles the pending Xbox sign-in, as Microsoft would once the code is entered (or the window closes). */
let settleXbox: (signedIn: boolean) => void = () => undefined;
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
    case 'gog_status':
      return Promise.resolve(
        gogLinked ? { linked: true, username: 'Astrala' } : { linked: false, username: null },
      );
    case 'gog_link':
      gogLinked = true;
      return Promise.resolve({ linked: true, username: 'Astrala' });
    case 'gog_unlink':
      gogLinked = false;
      return Promise.resolve(null);
    case 'gog_library':
      return Promise.resolve([
        {
          productId: '1207658924',
          pageId: 'unreal_gold',
          title: 'Unreal Gold',
          coverUrl: 'https://images-2.gog-statics.com/abc_392.jpg',
        },
      ]);
    case 'itch_status':
      return Promise.resolve(
        itchLinked ? { linked: true, username: 'leafo' } : { linked: false, username: null },
      );
    case 'itch_link':
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- mirrors Tauri, which rejects with the string
      if (args?.key !== 'ITCHKEY') return Promise.reject('itch.io did not accept the API key.');
      itchLinked = true;
      return Promise.resolve({ linked: true, username: 'leafo' });
    case 'epic_status':
      return Promise.resolve(
        epicLinked ? { linked: true, username: 'Astrala' } : { linked: false, username: null },
      );
    case 'epic_link':
      epicLinked = true;
      return Promise.resolve({ linked: true, username: 'Astrala' });
    case 'epic_library':
      return Promise.resolve([
        {
          productId: 'Fennel',
          pageId: 'fennel',
          title: 'Fennel',
          coverUrl: null,
          playtimeMinutes: 125,
          lastPlayedAt: null,
          achievementsUnlocked: 0,
          achievementsTotal: 0,
          viaSubscription: false,
        },
      ]);
    case 'xbox_ready':
      return Promise.resolve(xboxIsReady);
    case 'xbox_status':
      return Promise.resolve(
        xboxLinked ? { linked: true, username: 'Astrala4021' } : { linked: false, username: null },
      );
    case 'xbox_link_start':
      return Promise.resolve({
        userCode: 'ABCD1234',
        verificationUri: 'https://www.microsoft.com/link',
        expiresIn: 900,
      });
    case 'xbox_link_finish':
      return new Promise((resolve, reject) => {
        settleXbox = (signedIn) => {
          xboxLinked = signedIn;
          if (signedIn) resolve({ linked: true, username: 'Astrala4021' });
          // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- mirrors Tauri, which rejects with the string
          else reject('The Microsoft sign-in window was closed before signing in.');
        };
      });
    case 'xbox_link_cancel':
      settleXbox(false);
      return Promise.resolve(null);
    case 'xbox_library':
      return Promise.resolve([
        {
          productId: 'Microsoft.SunriseBaseGame',
          pageId: '9P2N57MC619K',
          title: 'Sea of Thieves',
          coverUrl: null,
          playtimeMinutes: 0,
          lastPlayedAt: '2026-11-30T20:15:00.000Z',
          achievementsUnlocked: 12,
          achievementsTotal: 220,
          viaSubscription: true,
        },
      ]);
    case 'itch_unlink':
      itchLinked = false;
      return Promise.resolve(null);
    case 'itch_library':
      return Promise.resolve([
        { productId: '101', pageId: 'halfmoon/paper-comets', title: 'Paper Comets', coverUrl: null },
      ]);
    case 'store_details':
      return Promise.resolve(null);
    default:
      return Promise.reject(new Error(`Unexpected command ${command}`));
  }
}

beforeEach(() => {
  linked = false;
  gogLinked = false;
  itchLinked = false;
  epicLinked = false;
  xboxLinked = false;
  xboxIsReady = true;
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
      await screen.findByText('Linking a Steam account works in the Aether desktop app.'),
    ).toBeInTheDocument();
  });
});

describe('GOG and itch.io accounts', () => {
  it('signs in to GOG through its own page and shows the GOG library', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const card = accountsCard();
    await user.click(card.getByRole('button', { name: 'GOG' }));
    await user.click(await card.findByRole('button', { name: 'Sign in with GOG' }));
    expect(invoke).toHaveBeenCalledWith('gog_link', undefined);
    expect(await card.findByText('Astrala')).toBeInTheDocument();
    expect(await card.findByText('Connected: GOG.')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Library/ }));
    expect(await screen.findByLabelText('Unreal Gold details')).toHaveTextContent('GOG');
    expect(screen.getByRole('button', { name: 'Install Unreal Gold' })).toBeInTheDocument();
  });

  it('connects itch.io with an API key, and disconnects', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const card = accountsCard();
    await user.click(card.getByRole('button', { name: 'itch.io' }));
    const key = await card.findByLabelText('itch.io API key');
    expect(key).toHaveAttribute('type', 'password');

    await user.type(key, 'WRONG');
    await user.click(card.getByRole('button', { name: 'Connect itch.io' }));
    expect(await card.findByText('itch.io did not accept the API key.')).toBeInTheDocument();

    await user.clear(card.getByLabelText('itch.io API key'));
    await user.type(card.getByLabelText('itch.io API key'), 'ITCHKEY');
    await user.click(card.getByRole('button', { name: 'Connect itch.io' }));
    expect(await card.findByText('leafo')).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith('itch_link', { key: 'ITCHKEY' });

    await user.click(card.getByRole('button', { name: 'Disconnect itch.io' }));
    expect(await card.findByLabelText('itch.io API key')).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith('itch_unlink', undefined);
  });
});

describe('Epic Games and Xbox accounts', () => {
  it('signs in to Epic Games through its own page and shows play time', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const card = accountsCard();
    await user.click(card.getByRole('button', { name: 'Epic Games' }));
    await user.click(await card.findByRole('button', { name: 'Sign in with Epic Games' }));
    expect(invoke).toHaveBeenCalledWith('epic_link', undefined);
    expect(await card.findByText('Connected: Epic Games.')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Library/ }));
    expect(await screen.findByLabelText('Fennel details')).toHaveTextContent('Epic Games');
    expect(screen.getByText(/0 games|1 game/)).toHaveTextContent('2 hours');
  });

  it('shows the Microsoft code while waiting, and can cancel', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const card = accountsCard();
    await user.click(card.getByRole('button', { name: 'Xbox' }));
    await user.click(await card.findByRole('button', { name: 'Sign in with Microsoft' }));
    expect(await card.findByText('ABCD1234')).toBeInTheDocument();
    expect(card.getByText('Waiting for you to sign in…')).toBeInTheDocument();

    await user.click(card.getByRole('button', { name: 'Cancel sign-in' }));
    expect(await card.findByRole('button', { name: 'Sign in with Microsoft' })).toBeEnabled();
    expect(card.queryByText('ABCD1234')).not.toBeInTheDocument();
    expect(card.queryByRole('alert')).not.toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith('xbox_link_cancel', undefined);
  });

  it('connects Xbox once the code is entered and lists played PC games', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const card = accountsCard();
    await user.click(card.getByRole('button', { name: 'Xbox' }));
    await user.click(await card.findByRole('button', { name: 'Sign in with Microsoft' }));
    await card.findByText('ABCD1234');
    act(() => {
      settleXbox(true);
    });
    expect(await card.findByText('Astrala4021')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Library/ }));
    const details = await screen.findByLabelText('Sea of Thieves details');
    expect(details).toHaveTextContent('12 / 220');
  });

  it('says when this build cannot sign in to Xbox', async () => {
    xboxIsReady = false;
    const user = userEvent.setup();
    renderApp('/settings');
    const card = accountsCard();
    await user.click(card.getByRole('button', { name: 'Xbox' }));
    expect(await card.findByText(/Xbox sign-in is not set up in this build/)).toBeInTheDocument();
    expect(card.queryByRole('button', { name: 'Sign in with Microsoft' })).not.toBeInTheDocument();
  });
});
