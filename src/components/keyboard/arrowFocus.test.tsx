import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { moveFocusWithArrows } from './arrowFocus';

function Row() {
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- mirrors ChipGroup
    <div role="group" aria-label="Row" onKeyDown={moveFocusWithArrows}>
      <button type="button">One</button>
      <button type="button" disabled>
        Off
      </button>
      <button type="button">Two</button>
      <button type="button">Three</button>
    </div>
  );
}

describe('moveFocusWithArrows', () => {
  it('moves focus with arrows, wraps, and skips disabled buttons', async () => {
    const user = userEvent.setup();
    render(<Row />);
    await user.click(screen.getByRole('button', { name: 'One' }));
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Two' })).toHaveFocus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('button', { name: 'One' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: 'Three' })).toHaveFocus();
  });

  it('jumps to the ends with Home and End', async () => {
    const user = userEvent.setup();
    render(<Row />);
    await user.click(screen.getByRole('button', { name: 'Two' }));
    await user.keyboard('{End}');
    expect(screen.getByRole('button', { name: 'Three' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('button', { name: 'One' })).toHaveFocus();
  });

  it('leaves Tab alone', async () => {
    const user = userEvent.setup();
    render(<Row />);
    await user.click(screen.getByRole('button', { name: 'One' }));
    await user.tab();
    expect(screen.getByRole('button', { name: 'Two' })).toHaveFocus();
  });
});
