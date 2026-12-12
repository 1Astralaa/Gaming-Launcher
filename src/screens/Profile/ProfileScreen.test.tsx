import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { disconnectStores, renderApp } from '@/test/renderApp';

function tile(label: string) {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;
}

describe('Profile screen', () => {
  it('shows the player and their stats', async () => {
    renderApp('/profile');
    expect(screen.getByRole('heading', { level: 1, name: 'Player' })).toBeInTheDocument();
    expect(screen.queryByText(/Level/)).not.toBeInTheDocument();
    await screen.findByText('Games owned');
    expect(tile('Games owned')).toBe('8');
    // 8 games, two of them owned on two stores; hours and achievements count every copy.
    expect(tile('Hours played')).toBe('344');
    expect(tile('Achievements')).toBe('165');
    expect(tile('Perfect games')).toBe('1');
  });

  it('only counts connected stores', async () => {
    renderApp('/profile');
    await disconnectStores(['epic']);
    await screen.findByText('Games owned');
    expect(tile('Games owned')).toBe('6');
  });

  it('ranks the showcase by completion or by play time', async () => {
    const user = userEvent.setup();
    renderApp('/profile');
    const showcase = await screen.findByRole('region', { name: 'Achievement showcase' });
    const first = () => within(showcase).getAllByRole('listitem')[0]?.textContent;
    expect(first()).toContain('Moss & Mortar52/52');

    await user.click(within(showcase).getByRole('button', { name: 'Play time' }));
    expect(first()).toContain('Moss & Mortar120 h');
    expect(within(showcase).getAllByRole('listitem')).toHaveLength(5);
  });
});
