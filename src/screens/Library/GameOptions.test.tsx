import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { openExternal } from '@/platform/openExternal';
import { renderApp } from '@/test/renderApp';

vi.mock('@/platform/openExternal', () => ({ openExternal: vi.fn(() => Promise.resolve()) }));

describe('Library game options', () => {
  it('opens the store page or app for the selected game', async () => {
    const user = userEvent.setup();
    renderApp('/library');
    const more = await screen.findByRole('button', { name: 'More options for Hollow Tide' });
    expect(more).toHaveAttribute('aria-expanded', 'false');

    await user.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'Open Steam store page' }));
    expect(openExternal).toHaveBeenLastCalledWith('https://store.steampowered.com/app/2310540');
    expect(screen.queryByRole('button', { name: 'Open Steam store page' })).not.toBeInTheDocument();

    await user.click(more);
    await user.click(screen.getByRole('button', { name: 'Open in the Steam app' }));
    expect(openExternal).toHaveBeenLastCalledWith('steam://store/2310540');
  });

  it('closes with Escape and returns focus to the button', async () => {
    const user = userEvent.setup();
    renderApp('/library');
    const more = await screen.findByRole('button', { name: 'More options for Hollow Tide' });
    await user.click(more);
    await user.keyboard('{Escape}');
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(more).toHaveFocus();
  });

  it('offers no app link for stores without one', async () => {
    const user = userEvent.setup();
    renderApp('/library?game=gog%3Amoss_and_mortar');
    await user.click(await screen.findByRole('button', { name: 'More options for Moss & Mortar' }));
    expect(screen.getByRole('button', { name: 'Open GOG store page' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Open in the GOG app/ })).not.toBeInTheDocument();
  });
});
