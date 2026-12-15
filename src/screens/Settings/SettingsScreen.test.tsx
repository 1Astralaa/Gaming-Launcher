import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { providers } from '@/data';
import type * as ImageModule from '@/platform/image';
import { imageFileToAvatar } from '@/platform/image';
import { useAppStore } from '@/state/appStore';
import { renderApp } from '@/test/renderApp';

vi.mock('@/platform/image', async (importOriginal) => ({
  ...(await importOriginal<typeof ImageModule>()),
  imageFileToAvatar: vi.fn(() => Promise.resolve('data:image/jpeg;base64,AAAA')),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function section(name: string) {
  return screen.getByRole('region', { name });
}

describe('Settings: profile', () => {
  it('saves name and bio and shows them across the app', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const profile = section('Profile');
    const name = within(profile).getByLabelText('Display name');
    await user.clear(name);
    await user.type(name, '  Wren ');
    await user.clear(within(profile).getByLabelText('Bio'));
    await user.type(within(profile).getByLabelText('Bio'), 'Puzzles.');
    await user.click(within(profile).getByRole('button', { name: 'Save profile' }));

    expect(within(profile).getByRole('status')).toHaveTextContent('Profile saved');
    expect(useAppStore.getState().profile).toMatchObject({ displayName: 'Wren', bio: 'Puzzles.' });
    expect(screen.getByRole('link', { name: /Wren/ })).toBeInTheDocument();
  });

  it('refuses an empty display name', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const profile = section('Profile');
    const name = within(profile).getByLabelText('Display name');
    await user.clear(name);
    await user.click(within(profile).getByRole('button', { name: 'Save profile' }));

    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('Enter a display name.');
    expect(name).toHaveFocus();
    expect(useAppStore.getState().profile.displayName).toBe('Player');
  });

  it('counts bio characters', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const bio = within(section('Profile')).getByLabelText('Bio');
    await user.clear(bio);
    await user.type(bio, 'Hi');
    expect(bio).toHaveAccessibleDescription('2/160 characters');
  });

  it('sets and removes an avatar picture', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const file = new File(['x'], 'me.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('avatar-file'), { target: { files: [file] } });

    await waitFor(() => {
      expect(useAppStore.getState().profile.avatarDataUrl).toBe('data:image/jpeg;base64,AAAA');
    });
    expect(imageFileToAvatar).toHaveBeenCalledWith(file);

    await user.click(screen.getByRole('button', { name: 'Remove picture' }));
    expect(useAppStore.getState().profile.avatarDataUrl).toBeUndefined();
  });

  it('focuses the name field when opened from Edit profile', async () => {
    const user = userEvent.setup();
    renderApp('/profile');
    await user.click(screen.getByRole('link', { name: 'Edit profile' }));
    expect(within(section('Profile')).getByLabelText('Display name')).toHaveFocus();
  });
});

describe('Settings: store accounts', () => {
  it('shows the chosen store’s account and the Xbox membership', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const accounts = section('Store accounts');
    expect(
      await within(accounts).findByText('Connected: Steam, Epic Games, itch.io, Xbox, GOG.'),
    ).toBeInTheDocument();
    await user.click(within(accounts).getByRole('button', { name: 'Xbox' }));
    expect(within(accounts).getByRole('button', { name: 'Xbox' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(accounts).getByText('Kestrel4021')).toBeInTheDocument();
    expect(
      within(accounts).getByText('Game Pass Essential (formerly Xbox Live Gold) · Active'),
    ).toBeInTheDocument();
  });

  it('disconnects a store, which forgets its sign-in', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const accounts = section('Store accounts');
    await user.click(within(accounts).getByRole('button', { name: 'Xbox' }));
    await user.click(await within(accounts).findByRole('button', { name: 'Disconnect Xbox' }));
    expect(
      await within(accounts).findByText('Connecting Xbox works in the Aether desktop app.'),
    ).toBeInTheDocument();
    expect(within(accounts).getByText('Connected: Steam, Epic Games, itch.io, GOG.')).toBeInTheDocument();
    expect(within(accounts).queryByText(/Game Pass Essential/)).not.toBeInTheDocument();
  });

  it('reports a failed disconnect and stays connected', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    vi.spyOn(providers.gog, 'disconnect').mockRejectedValueOnce(new Error('offline'));
    const accounts = section('Store accounts');
    await user.click(within(accounts).getByRole('button', { name: 'GOG' }));
    await user.click(await within(accounts).findByRole('button', { name: 'Disconnect GOG' }));
    expect(await within(accounts).findByRole('alert')).toHaveTextContent('Could not disconnect GOG.');
    expect(within(accounts).getByRole('button', { name: 'Disconnect GOG' })).toBeInTheDocument();
  });
});

describe('Settings: theme, sound and interface', () => {
  it('changes theme and accent', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const theme = section('Theme');
    await user.click(within(theme).getByRole('button', { name: 'Midnight' }));
    await user.click(within(theme).getByRole('button', { name: 'Accent Teal' }));

    expect(useAppStore.getState().settings).toMatchObject({ theme: 'midnight', accent: 'teal' });
    expect(within(theme).getByRole('button', { name: 'Midnight' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(theme).getByRole('button', { name: 'Accent Teal' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(theme).getByText('Preview · Midnight')).toBeInTheDocument();
  });

  it('sets volume, mute and autoplay', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const sound = section('Sound');
    const slider = within(sound).getByRole('slider', { name: 'Trailer and video volume' });
    fireEvent.change(slider, { target: { value: '25' } });
    expect(useAppStore.getState().settings.trailerVolume).toBe(25);
    expect(slider).toHaveAttribute('aria-valuetext', '25%');

    const mute = within(sound).getByRole('switch', { name: 'Mute trailers' });
    await user.click(mute);
    expect(mute).toBeChecked();
    expect(slider).toHaveValue('0');
    expect(slider).toHaveAttribute('aria-valuetext', 'Muted');

    fireEvent.change(slider, { target: { value: '40' } });
    expect(useAppStore.getState().settings).toMatchObject({ trailerVolume: 40, muted: false });

    const autoplay = within(sound).getByRole('switch', { name: 'Autoplay trailers' });
    await user.click(autoplay);
    expect(autoplay).not.toBeChecked();
    expect(useAppStore.getState().settings.autoplayTrailers).toBe(false);
  });

  it('turns hover animations off', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const toggle = within(section('Interface')).getByRole('switch', { name: 'Hover pop-up effects' });
    expect(toggle).toHaveAccessibleDescription('Buttons lift and glow when you hover over them');
    await user.click(toggle);
    expect(useAppStore.getState().settings.hoverAnimations).toBe(false);
  });

  it('reduces motion app-wide', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const group = within(section('Interface')).getByRole('group', { name: 'Motion' });
    expect(within(group).getByRole('button', { name: 'Follow system' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(group).getByRole('button', { name: 'Reduce' }));
    expect(useAppStore.getState().settings.motion).toBe('reduce');
  });
});
