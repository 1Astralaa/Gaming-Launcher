import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openExternal } from '@/platform/openExternal';
import { useAppStore } from '@/state/appStore';
import { fixtureStorefront } from '@/test/fixtures';
import { playMock } from '@/test/media';
import { renderApp } from '@/test/renderApp';

vi.mock('@/platform/openExternal', () => ({ openExternal: vi.fn(() => Promise.resolve()) }));

beforeEach(() => {
  vi.mocked(openExternal).mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function ready(heading = 'Popular on Steam and GOG') {
  await screen.findByRole('region', { name: 'Ember Atlas' });
  return screen.findByRole('region', { name: heading });
}

function cards(grid: HTMLElement) {
  return within(grid)
    .getAllByRole('article')
    .map((a) => a.getAttribute('aria-label'));
}

function cartButton() {
  return screen.getByRole('button', { name: /^Cart ·/ });
}

describe('Store screen', () => {
  it('shows each game once across Steam and GOG, at its cheapest', async () => {
    renderApp('/store');
    const grid = await ready();
    const list = cards(grid);
    expect(list).toHaveLength(7);
    expect(list.filter((l) => l?.startsWith('Ember Atlas'))).toEqual(['Ember Atlas on Steam']);
    expect(list).toContain('Hollow Tide on GOG');
  });

  it('says how many stores sell a game and whether it is owned', async () => {
    renderApp('/store');
    const grid = await ready();
    const card = (name: string) => within(grid).getByRole('article', { name });
    expect(card('Ember Atlas on Steam')).toHaveTextContent('Survival · 2 stores');
    expect(card('Hollow Tide on GOG')).toHaveTextContent('Action RPG · 2 stores · Owned');
    expect(card('Overclock 99 on Steam')).not.toHaveTextContent('stores');
  });

  it('filters by store and tags sales', async () => {
    const user = userEvent.setup();
    renderApp('/store');
    await ready();
    const filters = within(screen.getByRole('group', { name: 'Store' }));
    expect(filters.getAllByRole('button').map((b) => b.textContent)).toEqual(['All', 'Steam', 'GOG']);
    await user.click(filters.getByText('GOG'));

    const grid = screen.getByRole('region', { name: 'Popular on GOG' });
    expect(cards(grid)).toHaveLength(5);
    expect(
      within(within(grid).getByRole('article', { name: 'Saltmarch on GOG' })).getByText('-50%'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Ember Atlas' })).not.toBeInTheDocument();
  });

  it('compares the featured game on Steam and GOG, cheapest first and highlighted', async () => {
    renderApp('/store');
    await ready();
    const panel = screen.getByRole('region', { name: 'Price across stores' });
    const rows = await within(panel).findAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^Steam.*£27\.99/),
      expect.stringMatching(/^GOG.*£28\.49/),
    ]);
    expect(within(rows[0] as HTMLElement).getByText(/lowest price/)).toBeInTheDocument();
    expect(screen.getByText('Featured · 30% off')).toBeInTheDocument();
  });

  it('searches both stores', async () => {
    const user = userEvent.setup();
    renderApp('/store');
    await ready();
    await user.type(screen.getByRole('searchbox', { name: 'Search Steam and GOG' }), 'harbor{Enter}');
    const grid = await screen.findByRole('region', { name: 'Results for “harbor”' });
    expect(cards(grid)).toEqual(['Glass Harbor on GOG']);
    expect(screen.queryByRole('region', { name: 'Ember Atlas' })).not.toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search Steam and GOG' }), 'zzz{Enter}');
    expect(await screen.findByText('No games match that search.')).toBeInTheDocument();
  });

  it('opens other stores’ own search for the same words', async () => {
    const user = userEvent.setup();
    renderApp('/store?q=harbor');
    await screen.findByRole('region', { name: 'Results for “harbor”' });
    await user.click(screen.getByRole('button', { name: 'Search itch.io' }));
    expect(openExternal).toHaveBeenCalledWith('https://itch.io/search?q=harbor');
  });

  it('keeps a running cart total and buys on the store site', async () => {
    const user = userEvent.setup();
    renderApp('/store');
    await ready();
    expect(cartButton()).toHaveTextContent(/^Cart · 0 items$/);

    await user.click(screen.getByRole('button', { name: 'Add Ember Atlas from GOG to cart' }));
    await user.click(screen.getByRole('button', { name: 'Add Saltmarch from GOG to cart' }));
    expect(cartButton()).toHaveTextContent('Cart · 2 items · £43.48');
    expect(screen.getByRole('button', { name: 'Add Ember Atlas from GOG to cart' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(cartButton());
    const cart = screen.getByRole('region', { name: 'Cart' });
    expect(within(cart).getByText('£43.48')).toBeInTheDocument();

    await user.click(within(cart).getByRole('button', { name: 'Remove Saltmarch (GOG) from cart' }));
    expect(cartButton()).toHaveTextContent('Cart · 1 item · £28.49');

    // The cart keeps its games when the list changes.
    await user.type(screen.getByRole('searchbox', { name: 'Search Steam and GOG' }), 'harbor{Enter}');
    await screen.findByRole('region', { name: 'Results for “harbor”' });
    expect(cartButton()).toHaveTextContent('Cart · 1 item · £28.49');

    await user.click(within(cart).getByRole('button', { name: 'Buy on GOG' }));
    expect(openExternal).toHaveBeenCalledWith('https://www.gog.com/game/ember_atlas');

    await user.click(within(cart).getByRole('button', { name: 'Clear cart' }));
    expect(within(cart).getByText(/Your cart is empty/)).toBeInTheDocument();
  });

  it('toggles an item out of the cart from its card', async () => {
    const user = userEvent.setup();
    renderApp('/store');
    await ready();
    const add = screen.getByRole('button', { name: 'Add Paper Comets from Steam to cart' });
    await user.click(add);
    await user.click(add);
    expect(cartButton()).toHaveTextContent('Cart · 0 items');
  });
});

describe('Store trailer', () => {
  it('autoplays at the Settings volume when autoplay is on', async () => {
    renderApp('/store');
    useAppStore.getState().setTrailerVolume(35);
    await ready();
    const video = await screen.findByLabelText<HTMLVideoElement>('Ember Atlas trailer');
    expect(video.volume).toBeCloseTo(0.35);
    expect(video.muted).toBe(false);
    expect(playMock).toHaveBeenCalled();
  });

  it('follows mute changes while open', async () => {
    renderApp('/store');
    await ready();
    const video = await screen.findByLabelText<HTMLVideoElement>('Ember Atlas trailer');
    expect(screen.getByText(/Volume 60%/)).toBeInTheDocument();

    useAppStore.getState().toggleMuted();
    expect(await screen.findByText(/Muted/)).toBeInTheDocument();
    expect(video.muted).toBe(true);
    expect(video.volume).toBe(0);
  });

  it('waits for a click when autoplay is off', async () => {
    const user = userEvent.setup();
    renderApp('/store');
    useAppStore.getState().updateSettings({ autoplayTrailers: false });
    await ready();
    playMock.mockClear();
    await user.click(await screen.findByRole('button', { name: 'Watch trailer' }));
    expect(screen.getByLabelText('Ember Atlas trailer')).toBeInTheDocument();
    expect(playMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Close trailer' }));
    expect(screen.queryByLabelText('Ember Atlas trailer')).not.toBeInTheDocument();
  });

  it('explains when the system blocks autoplay', async () => {
    playMock.mockRejectedValueOnce(new Error('NotAllowedError'));
    renderApp('/store');
    await ready();
    expect(await screen.findByText(/Autoplay was blocked/)).toBeInTheDocument();
  });
});

describe('Store screen failures', () => {
  it('names the store that failed, keeps the rest, and retries', async () => {
    const user = userEvent.setup();
    const original = fixtureStorefront.featured;
    const spy = vi
      .spyOn(fixtureStorefront, 'featured')
      .mockImplementationOnce(original)
      .mockImplementationOnce(() => Promise.reject(new Error('down')))
      .mockImplementation(original);
    renderApp('/store');
    await ready();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load store listings from GOG.');

    await user.click(screen.getByRole('button', { name: 'GOG' }));
    const failedGrid = screen.getByRole('region', { name: 'Popular on GOG' });
    expect(within(failedGrid).queryAllByRole('article')).toHaveLength(0);
    expect(screen.queryByText('Nothing listed here right now.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    const grid = await screen.findByRole('region', { name: 'Popular on GOG' });
    expect(await within(grid).findAllByRole('article')).not.toHaveLength(0);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(4);
  });
});
