import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openExternal } from '@/platform/openExternal';
import { useAppStore } from '@/state/appStore';
import { renderApp } from '@/test/renderApp';

vi.mock('@/platform/openExternal', () => ({ openExternal: vi.fn(() => Promise.resolve()) }));

beforeEach(() => {
  vi.mocked(openExternal).mockClear();
});

function rows() {
  const list = screen.getByRole('region', { name: 'Buy from' });
  return within(list)
    .getAllByRole('listitem')
    .map((li) => li.textContent);
}

describe('Store game page', () => {
  it('opens from a Store card and lists Steam and GOG, cheapest first', async () => {
    const user = userEvent.setup();
    renderApp('/store');
    const grid = await screen.findByRole('region', { name: 'Popular on Steam and GOG' });
    await user.click(within(grid).getByRole('link', { name: 'Glass Harbor' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Glass Harbor' })).toHaveFocus();
    await screen.findByRole('region', { name: 'Buy from' });
    expect(rows()).toEqual([
      expect.stringMatching(/^GOG.*£19\.99/),
      expect.stringMatching(/^Steam.*£22\.99/),
    ]);
    expect(await screen.findByText(/lighthouse keeper's notebooks/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Store' })).toHaveAttribute('aria-current', 'page');
  });

  it('buys on the chosen store through its own page', async () => {
    const user = userEvent.setup();
    renderApp('/store/game/Glass%20Harbor');
    await user.click(await screen.findByRole('button', { name: 'Buy Glass Harbor on Steam' }));
    expect(openExternal).toHaveBeenCalledWith('https://store.steampowered.com/app/2390110');

    await user.click(screen.getByRole('button', { name: 'Add Glass Harbor from GOG to cart' }));
    expect(useAppStore.getState().cart.map((o) => o.id)).toEqual(['gog:glass_harbor']);
  });

  it('says where the game is already owned and still sells it elsewhere', async () => {
    renderApp('/store/game/Hollow%20Tide');
    expect(await screen.findByText(/You own this on Steam and Epic Games/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in Library' })).toHaveAttribute(
      'href',
      '/library?game=hollow-tide',
    );
    await screen.findByRole('region', { name: 'Buy from' });
    expect(rows()).toEqual([expect.stringMatching(/^GOG/), expect.stringMatching(/^Steam.*In your library/)]);
    expect(screen.queryByRole('button', { name: 'Buy Hollow Tide on Steam' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buy Hollow Tide on GOG' })).toBeInTheDocument();
  });

  it('explains when neither store sells the game', async () => {
    renderApp('/store/game/Quiet%20Orbit');
    expect(
      await screen.findByText('Steam and GOG do not sell a game with this exact title.'),
    ).toBeInTheDocument();
  });
});
