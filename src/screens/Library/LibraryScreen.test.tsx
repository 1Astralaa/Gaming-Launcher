import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { providers } from '@/data';
import { ProviderError } from '@/data/providers/StoreProvider';
import { useAppStore } from '@/state/appStore';
import { renderApp } from '@/test/renderApp';

afterEach(() => {
  vi.restoreAllMocks();
});

function cardTitles() {
  return screen
    .getAllByRole('button', { pressed: undefined })
    .filter((b) => b.closest('[class*="grid"]') && b.hasAttribute('aria-pressed'))
    .map((b) => b.querySelector('.title')?.textContent);
}

async function ready() {
  return screen.findByRole('complementary', { name: /details/ });
}

describe('Library screen', () => {
  it('lists every game, most recent first, with totals', async () => {
    renderApp('/library');
    expect(screen.getAllByText('Loading your games').length).toBeGreaterThan(0);
    await ready();
    expect(screen.getByText('8 games · 344 hours played')).toBeInTheDocument();
    expect(cardTitles().slice(0, 3)).toEqual(['Hollow Tide', 'Starfall Couriers', 'Moss & Mortar']);
  });

  it('filters by store and sorts', async () => {
    const user = userEvent.setup();
    renderApp('/library');
    await ready();

    await user.click(within(screen.getByRole('group', { name: 'Filter by store' })).getByText('Steam'));
    // Moss & Mortar is owned on GOG and Steam, so it shows under Steam too.
    expect(cardTitles()).toEqual(['Hollow Tide', 'Moss & Mortar', 'Lantern Keep']);
    expect(screen.getByText('3 games · 231 hours played')).toBeInTheDocument();

    await user.click(within(screen.getByRole('group', { name: 'Filter by store' })).getByText('All'));
    await user.click(within(screen.getByRole('group', { name: 'Sort by' })).getByText('Play time'));
    expect(cardTitles()[0]).toBe('Moss & Mortar');
    await user.click(within(screen.getByRole('group', { name: 'Sort by' })).getByText('A–Z'));
    expect(cardTitles()[0]).toBe('Driftwake');
  });

  it('shows details and recent achievements for the selected game', async () => {
    const user = userEvent.setup();
    renderApp('/library');
    await ready();

    await user.click(screen.getByRole('button', { name: /Iron Verge.*achievements/ }));
    const panel = screen.getByRole('complementary', { name: 'Iron Verge details' });
    expect(within(panel).getByText('51 h')).toBeInTheDocument();
    expect(within(panel).getByText('30 / 70')).toBeInTheDocument();
    expect(within(panel).getByText('Xbox')).toBeInTheDocument();
    expect(await within(panel).findByText('Holdout')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Iron Verge.*achievements/ })).toHaveTextContent('Game Pass');
  });

  it('explains that itch.io games have no achievements', async () => {
    const user = userEvent.setup();
    renderApp('/library');
    await ready();
    await user.click(screen.getByRole('button', { name: /Pixel Pilgrim.*achievements/ }));
    expect(screen.getByText('itch.io games do not have achievements.')).toBeInTheDocument();
  });

  it('opens with a game selected from a link', async () => {
    renderApp('/library?game=gog%3Amoss_and_mortar');
    expect(await screen.findByRole('complementary', { name: 'Moss & Mortar details' })).toBeInTheDocument();
  });

  it('searches and can clear the search', async () => {
    const user = userEvent.setup();
    renderApp('/library?q=racing');
    await ready();
    expect(cardTitles()).toEqual(['Driftwake']);
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(cardTitles()).toHaveLength(8);
  });

  it('offers to show all stores when a filter leaves nothing', async () => {
    const user = userEvent.setup();
    renderApp('/library?q=racing');
    useAppStore.getState().setLibraryView({ filter: 'itch' });
    expect(await screen.findByText('No itch.io games match this search.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all stores' }));
    expect(cardTitles()).toEqual(['Driftwake']);
  });

  it('hides games and filters for disconnected stores', async () => {
    renderApp('/library');
    useAppStore.getState().setConnection('steam', 'disconnected');
    await ready();
    expect(screen.queryByRole('button', { name: /Lantern Keep.*achievements/ })).not.toBeInTheDocument();
    // Also owned on Epic, so it stays, now with only the Epic copy.
    const hollowTide = screen.getByRole('button', { name: /Hollow Tide.*achievements/ });
    expect(hollowTide).toHaveTextContent('Epic');
    expect(hollowTide).not.toHaveTextContent('Steam');
    const filters = within(screen.getByRole('group', { name: 'Filter by store' }));
    expect(filters.queryByText('Steam')).not.toBeInTheDocument();
  });

  it('shows the other stores and a retry when one store fails', async () => {
    const user = userEvent.setup();
    const spy = vi
      .spyOn(providers.epic, 'getLibrary')
      .mockRejectedValueOnce(new ProviderError('epic', 'down'));
    renderApp('/library');
    await ready();

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load games from Epic Games.');
    expect(cardTitles()).toHaveLength(6);

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: /Driftwake.*achievements/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('points to Settings when nothing is connected', async () => {
    renderApp('/library');
    for (const id of ['steam', 'epic', 'itch', 'xbox', 'gog'] as const) {
      useAppStore.getState().setConnection(id, 'disconnected');
    }
    expect(await screen.findByRole('link', { name: 'Connect a store' })).toHaveAttribute('href', '/settings');
  });

  it('shows one card for a game owned on two stores and lets you pick the copy Play uses', async () => {
    const user = userEvent.setup();
    renderApp('/library');
    await ready();
    expect(screen.getAllByRole('button', { name: /Hollow Tide.*achievements/ })).toHaveLength(1);

    const panel = screen.getByRole('complementary', { name: 'Hollow Tide details' });
    const copies = within(panel).getByRole('region', { name: 'Your copies' });
    expect(within(copies).getByText(/own this game on 2 stores/)).toBeInTheDocument();
    expect(within(copies).getByText('86 h · 41/60 achievements')).toBeInTheDocument();
    expect(within(copies).getByText('3 h · 4/60 achievements')).toBeInTheDocument();
    expect(within(panel).getByText('89 h')).toBeInTheDocument();

    const playWith = within(copies).getByRole('group', { name: 'Play with' });
    expect(within(playWith).getByRole('button', { name: 'Steam' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(playWith).getByRole('button', { name: 'Epic Games' }));
    expect(useAppStore.getState().playWith).toEqual({ 'hollow-tide': 'epic' });
    expect(within(playWith).getByRole('button', { name: 'Epic Games' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(panel).getByText('4 / 60')).toBeInTheDocument();
  });

  it('links to the game on every store', async () => {
    renderApp('/library?game=hollow-tide');
    const panel = await screen.findByRole('complementary', { name: 'Hollow Tide details' });
    expect(within(panel).getByRole('link', { name: 'Prices on every store' })).toHaveAttribute(
      'href',
      '/store/game/hollow-tide',
    );
    expect(within(panel).queryByRole('region', { name: 'Your copies' })).toBeInTheDocument();
  });
});
