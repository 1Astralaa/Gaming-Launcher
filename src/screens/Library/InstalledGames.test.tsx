import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InstallScan } from '@/data/types';
import type * as games from '@/platform/games';
import { GameActionError, installGame, launchGame, scanInstalledGames } from '@/platform/games';
import { disconnectStores, renderApp } from '@/test/renderApp';

vi.mock('@/platform/games', async (importOriginal) => {
  const actual = await importOriginal<typeof games>();
  return {
    ...actual,
    scanInstalledGames: vi.fn(),
    launchGame: vi.fn(() => Promise.resolve()),
    installGame: vi.fn(() => Promise.resolve()),
  };
});

const SCAN: InstallScan = {
  supported: true,
  games: [
    // Hollow Tide from the Steam fixture.
    { id: 'steam:2310540', store: 'steam', productId: '2310540', title: 'Hollow Tide', installDir: null },
    // A real game no mock store knows about.
    {
      id: 'steam:620',
      store: 'steam',
      productId: '620',
      title: 'Portal 2',
      installDir: 'C:\\Steam\\Portal 2',
    },
    { id: 'epic:Fennel', store: 'epic', productId: 'Fennel', title: 'Hades', installDir: null },
  ],
  problems: ['the itch.io database: locked'],
};

beforeEach(() => {
  vi.mocked(scanInstalledGames).mockReset().mockResolvedValue(SCAN);
  vi.mocked(launchGame).mockClear();
  vi.mocked(installGame).mockClear();
});

/** A Library card: its name is the tags, then the title, then the card text. */
const card = (title: string) => new RegExp(`${title}.*(achievements|Found on this PC)`);

async function details(name: RegExp) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name }));
  return { user, panel: screen.getByRole('complementary', { name: /details/ }) };
}

describe('installed games in the Library', () => {
  it('starts installed games through the desktop shell', async () => {
    renderApp('/library');
    const { user, panel } = await details(card('Hollow Tide'));
    expect(screen.getByRole('button', { name: card('Hollow Tide') })).toHaveTextContent('Installed');
    await user.click(within(panel).getByRole('button', { name: 'Play Hollow Tide' }));
    expect(launchGame).toHaveBeenCalledWith('steam:2310540');
    expect(within(panel).getByRole('status')).toHaveTextContent('Starting Hollow Tide through Steam.');
  });

  it('lists installed games that no store reported', async () => {
    renderApp('/library');
    const portal = await screen.findByRole('button', { name: card('Portal 2') });
    expect(portal).toHaveTextContent('Found on this PC');
    const { panel } = await details(card('Portal 2'));
    expect(
      within(panel).getByText(/Play time and achievements show up once your Steam account is linked/),
    ).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: /More options/ })).not.toBeInTheDocument();
  });

  it('offers Install for store games not on this PC, through the store app', async () => {
    renderApp('/library');
    const { user, panel } = await details(card('Starfall Couriers'));
    await user.click(within(panel).getByRole('button', { name: 'Install Starfall Couriers' }));
    expect(installGame).toHaveBeenCalledTimes(1);
    expect(within(panel).getByRole('status')).toHaveTextContent('to install Starfall Couriers');
  });

  it('shows why a launch failed', async () => {
    vi.mocked(launchGame).mockRejectedValueOnce(new GameActionError('Steam is not installed on this PC.'));
    renderApp('/library');
    const { user, panel } = await details(card('Portal 2'));
    await user.click(within(panel).getByRole('button', { name: 'Play Portal 2' }));
    expect(await within(panel).findByText('Steam is not installed on this PC.')).toBeInTheDocument();
  });

  it('keeps showing installed games with no store connected', async () => {
    renderApp('/library');
    await screen.findByRole('button', { name: card('Portal 2') });
    await disconnectStores();
    await screen.findByRole('button', { name: card('Hades') });
    expect(screen.getByRole('button', { name: card('Portal 2') })).toHaveTextContent('Found on this PC');
    expect(screen.queryByRole('button', { name: card('Starfall Couriers') })).not.toBeInTheDocument();
  });
});

describe('installed games in Settings', () => {
  it('summarises the scan and scans again', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const card = screen.getByRole('region', { name: 'Installed games' });
    expect(await within(card).findByText('Found 3 installed games on this PC.')).toBeInTheDocument();
    expect(within(card).getByText('Steam: 2')).toBeInTheDocument();
    expect(within(card).getByText('Epic Games: 1')).toBeInTheDocument();
    expect(within(card).getByText('Could not read the itch.io database: locked')).toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Scan again' }));
    expect(scanInstalledGames).toHaveBeenCalledTimes(2);
  });

  it('explains that detection needs the desktop app', async () => {
    vi.mocked(scanInstalledGames).mockResolvedValue({ supported: false, games: [], problems: [] });
    renderApp('/settings');
    const card = screen.getByRole('region', { name: 'Installed games' });
    expect(await within(card).findByText(/works in the Aether desktop app on Windows/)).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Scan again' })).not.toBeInTheDocument();
  });
});
