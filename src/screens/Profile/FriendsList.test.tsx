import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type * as social from '@/data/social';
import { getFriends } from '@/data/social';
import { renderApp } from '@/test/renderApp';

vi.mock('@/data/social', async (importOriginal) => {
  const actual = await importOriginal<typeof social>();
  return { ...actual, getFriends: vi.fn(actual.getFriends) };
});

describe('Profile friends list', () => {
  it('reports a failure and loads on retry', async () => {
    const user = userEvent.setup();
    vi.mocked(getFriends).mockRejectedValueOnce(new Error('offline'));
    renderApp('/profile');
    expect(await screen.findByText('Friends could not be loaded.')).toHaveAttribute('role', 'alert');

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Rowan')).toBeInTheDocument();
    expect(screen.queryByText('Friends could not be loaded.')).not.toBeInTheDocument();
  });
});
