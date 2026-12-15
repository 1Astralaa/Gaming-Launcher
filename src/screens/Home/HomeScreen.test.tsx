import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useAppStore } from '@/state/appStore';
import { renderApp } from '@/test/renderApp';

async function hero() {
  return screen.findByRole('region', { name: 'Continue playing' });
}

describe('Home screen', () => {
  it('greets the user by their profile name', async () => {
    renderApp('/');
    useAppStore.getState().updateProfile({ displayName: 'Wren' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back, Wren' })).toBeInTheDocument();
  });

  it('features the most recent game and switches with the dots', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const card = await hero();
    expect(within(card).getByRole('heading', { name: 'Hollow Tide' })).toBeInTheDocument();
    expect(within(card).getByText('Continue playing · Steam')).toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Show Moss & Mortar' }));
    expect(within(card).getByRole('heading', { name: 'Moss & Mortar' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Show Moss & Mortar' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('switches the hero from the recently played row', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const card = await hero();
    const row = screen.getByRole('region', { name: 'Recently played' });
    expect(within(row).getAllByRole('button')).toHaveLength(4);

    await user.click(within(row).getByRole('button', { name: /^Pixel Pilgrim/ }));
    expect(within(card).getByRole('heading', { name: 'Pixel Pilgrim' })).toBeInTheDocument();
  });

  it('shows counts in the shortcuts', async () => {
    renderApp('/');
    await hero();
    const shortcuts = screen.getByRole('navigation', { name: 'Shortcuts' });
    expect(
      within(shortcuts).getByRole('link', { name: /8 games across 5 connected accounts/ }),
    ).toBeInTheDocument();
    expect(within(shortcuts).getByRole('link', { name: /165 achievements unlocked/ })).toBeInTheDocument();
  });

  it('opens the featured game in the Library', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const card = await hero();
    await user.click(within(card).getByRole('button', { name: 'Show Starfall Couriers' }));
    await user.click(within(card).getByRole('link', { name: 'View in Library' }));
    expect(
      await screen.findByRole('complementary', { name: 'Starfall Couriers details' }),
    ).toBeInTheDocument();
  });

  it('explains that playing needs the desktop app when run in a browser', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const card = await hero();
    await user.click(within(card).getByRole('button', { name: 'Play Hollow Tide' }));
    expect(within(card).getByRole('status')).toHaveTextContent(
      'Playing games works in the Aether desktop app on Windows.',
    );
  });

  it('searches the library across all stores', async () => {
    const user = userEvent.setup();
    renderApp('/');
    useAppStore.getState().setLibraryView({ filter: 'itch' });
    await user.type(screen.getByRole('searchbox', { name: 'Search your library' }), 'racing{Enter}');
    expect(await screen.findByText('Showing games matching “racing”')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Driftwake.*achievements/ })).toBeInTheDocument();
  });

  it('points to Settings when nothing is connected', async () => {
    renderApp('/');
    for (const id of ['steam', 'epic', 'itch', 'xbox', 'gog'] as const) {
      useAppStore.getState().setConnection(id, 'disconnected');
    }
    expect(await screen.findByRole('link', { name: 'Connect a store' })).toHaveAttribute('href', '/settings');
    expect(screen.queryByRole('region', { name: 'Continue playing' })).not.toBeInTheDocument();
  });
});
