import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { providers } from '@/data';
import { ProviderError } from '@/data/providers/StoreProvider';
import { openExternal } from '@/platform/openExternal';
import { useAppStore } from '@/state/appStore';
import { playMock } from '@/test/media';
import { renderApp } from '@/test/renderApp';

vi.mock('@/platform/openExternal', () => ({ openExternal: vi.fn(() => Promise.resolve()) }));

beforeEach(() => {
  vi.mocked(openExternal).mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function ready() {
  await screen.findByRole('region', { name: 'Ember Atlas' });
  return screen.findByRole('region', { name: 'Trending everywhere' });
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
  it('shows each game once across stores, at its cheapest', async () => {
    renderApp('/store');
    const grid = await ready();
    const list = cards(grid);
    expect(list).toHaveLength(12);
    expect(list.filter((l) => l?.startsWith('Ember Atlas'))).toEqual(['Ember Atlas on Steam']);
  });

  it('says how many stores sell a game and whether it is owned', async () => {
    renderApp('/store');
    const grid = await ready();
    const card = (name: string) => within(grid).getByRole('article', { name });
    expect(card('Ember Atlas on Steam')).toHaveTextContent('Survival · 4 stores');
    expect(card('Hollow Tide on GOG')).toHaveTextContent('Action RPG · 2 stores · Owned');
    expect(card('Overclock 99 on Steam')).not.toHaveTextContent('stores');
  });

  it('filters by store and tags Game Pass and sales', async () => {
    const user = userEvent.setup();
    renderApp('/store');
    await ready();
    await user.click(within(screen.getByRole('group', { name: 'Store' })).getByText('Xbox'));

    const grid = screen.getByRole('region', { name: 'Trending on Xbox' });
    expect(cards(grid)).toEqual([
      'Northline on Xbox',
      'Ridgeback on Xbox',
      'Bastion Drift on Xbox',
      'Ember Atlas on Xbox',
    ]);
    expect(within(grid).getAllByText('Game Pass')).toHaveLength(3);

    await user.click(within(screen.getByRole('group', { name: 'Store' })).getByText('Epic'));
    expect(
      within(screen.getByRole('article', { name: 'Vector Saints on Epic Games' })).getByText('Free', {
        selector: 'span[data-variant]',
      }),
    ).toBeInTheDocument();
  });

  it('compares the featured game across stores, cheapest first and highlighted', async () => {
    renderApp('/store');
    await ready();
    const panel = screen.getByRole('region', { name: 'Price across stores' });
    const rows = await within(panel).findAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^Steam.*£27\.99/),
      expect.stringMatching(/^GOG.*£28\.49/),
      expect.stringMatching(/^Epic Games.*£29\.99/),
      expect.stringMatching(/^Xbox.*£39\.99/),
    ]);
    expect(within(rows[0] as HTMLElement).getByText(/lowest price/)).toBeInTheDocument();
    expect(screen.getByText('Featured · 30% off')).toBeInTheDocument();
  });

  it('keeps a running cart total and buys on the store site', async () => {
    const user = userEvent.setup();
    renderApp('/store');
    await ready();
    expect(cartButton()).toHaveTextContent('Cart · 0 items · £0.00');

    await user.click(screen.getByRole('button', { name: 'Add Ember Atlas from GOG to cart' }));
    await user.click(screen.getByRole('button', { name: 'Add Saltmarch from GOG to cart' }));
    await user.click(screen.getByRole('button', { name: 'Add Vector Saints from Epic Games to cart' }));
    expect(cartButton()).toHaveTextContent('Cart · 3 items · £43.48');
    expect(screen.getByRole('button', { name: 'Add Ember Atlas from GOG to cart' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(cartButton());
    const cart = screen.getByRole('region', { name: 'Cart' });
    expect(within(cart).getByText('£43.48')).toBeInTheDocument();

    await user.click(within(cart).getByRole('button', { name: 'Remove Saltmarch (GOG) from cart' }));
    expect(cartButton()).toHaveTextContent('Cart · 2 items · £28.49');

    await user.click(within(cart).getAllByRole('button', { name: 'Buy on GOG' })[0] as HTMLElement);
    expect(openExternal).toHaveBeenCalledWith('https://www.gog.com/game/ember_atlas');

    await user.click(within(cart).getByRole('button', { name: 'Clear cart' }));
    expect(within(cart).getByText(/Your cart is empty/)).toBeInTheDocument();
  });

  it('toggles an item out of the cart from its card', async () => {
    const user = userEvent.setup();
    renderApp('/store');
    await ready();
    const add = screen.getByRole('button', { name: 'Add Tinder Run from itch.io to cart' });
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
    const video = screen.getByLabelText<HTMLVideoElement>('Ember Atlas trailer');
    expect(video.volume).toBeCloseTo(0.35);
    expect(video.muted).toBe(false);
    expect(playMock).toHaveBeenCalled();
    expect(video.querySelector('track[kind="captions"]')).not.toBeNull();
  });

  it('follows mute changes while open', async () => {
    renderApp('/store');
    await ready();
    const video = screen.getByLabelText<HTMLVideoElement>('Ember Atlas trailer');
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
    expect(screen.queryByLabelText('Ember Atlas trailer')).not.toBeInTheDocument();

    playMock.mockClear();
    await user.click(screen.getByRole('button', { name: 'Watch trailer' }));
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
    const spy = vi.spyOn(providers.gog, 'getCatalog').mockRejectedValueOnce(new ProviderError('gog', 'down'));
    renderApp('/store');
    await ready();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load store listings from GOG.');

    await user.click(screen.getByRole('button', { name: 'GOG' }));
    const failedGrid = screen.getByRole('region', { name: 'Trending on GOG' });
    expect(within(failedGrid).queryAllByRole('article')).toHaveLength(0);
    expect(screen.queryByText('Nothing listed on this store right now.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    const grid = await screen.findByRole('region', { name: 'Trending on GOG' });
    expect(await within(grid).findAllByRole('article')).not.toHaveLength(0);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
