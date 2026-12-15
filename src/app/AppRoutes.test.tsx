import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from './AppRoutes';
import { navIndexForPath } from './routes';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

function indicator() {
  return screen.getByTestId('nav-indicator');
}

describe('navIndexForPath', () => {
  it('maps menu paths to their position and others to -1', () => {
    expect(navIndexForPath('/')).toBe(0);
    expect(navIndexForPath('/store')).toBe(1);
    expect(navIndexForPath('/library')).toBe(2);
    expect(navIndexForPath('/settings')).toBe(3);
    expect(navIndexForPath('/profile')).toBe(-1);
  });
});

describe('app shell navigation', () => {
  it('marks the current page in the side menu', () => {
    renderAt('/library');
    expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toBeInTheDocument();
  });

  it('moves the highlight to the clicked item', async () => {
    const user = userEvent.setup();
    renderAt('/');
    expect(indicator().style.getPropertyValue('--nav-index')).toBe('0');

    await user.click(screen.getByRole('link', { name: 'Settings' }));
    expect(indicator().style.getPropertyValue('--nav-index')).toBe('3');
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  });

  it('fades the highlight in place on Profile, which has no menu item', async () => {
    const user = userEvent.setup();
    renderAt('/store');
    await user.click(screen.getByRole('link', { name: /Kestrel/ }));

    expect(indicator()).toHaveAttribute('data-visible', 'false');
    expect(indicator().style.getPropertyValue('--nav-index')).toBe('1');
  });

  it('shows the wordmark as text, not a link', () => {
    renderAt('/');
    expect(screen.getByText('AETHER')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /aether/i })).not.toBeInTheDocument();
  });

  it('redirects unknown paths to Home', () => {
    renderAt('/nowhere');
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back, Kestrel' })).toBeInTheDocument();
  });
});

describe('keyboard', () => {
  it('leaves focus alone on first load', () => {
    renderAt('/settings');
    expect(document.body).toHaveFocus();
  });

  it('moves focus to the new page title after navigating', async () => {
    const user = userEvent.setup();
    renderAt('/settings');
    await user.click(screen.getByRole('link', { name: 'Library' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toHaveFocus();
  });

  it('skips past the side menu to the page title', async () => {
    const user = userEvent.setup();
    renderAt('/settings');
    await user.tab();
    const skip = screen.getByRole('button', { name: 'Skip to content' });
    expect(skip).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toHaveFocus();
  });

  it('moves between side menu items with the arrow keys', async () => {
    const user = userEvent.setup();
    renderAt('/');
    screen.getByRole('link', { name: 'Home' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('link', { name: 'Store' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveFocus();
  });
});
