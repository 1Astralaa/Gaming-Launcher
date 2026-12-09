import type { KeyboardEvent } from 'react';

const NEXT = new Set(['ArrowRight', 'ArrowDown']);
const PREVIOUS = new Set(['ArrowLeft', 'ArrowUp']);

/**
 * Keydown handler for a row or list of controls: arrow keys move focus to the
 * next or previous control (wrapping), Home and End to the first and last.
 * Focus moves only; activating still needs Enter or Space, and Tab still
 * visits every control, so nothing changes for people who don't use arrows.
 */
export function moveFocusWithArrows(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const { key } = event;
  if (!NEXT.has(key) && !PREVIOUS.has(key) && key !== 'Home' && key !== 'End') return;

  const items = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'),
  );
  if (items.length === 0) return;
  const current = items.findIndex((item) => item === document.activeElement);
  if (current === -1) return;

  let target = current;
  if (key === 'Home') target = 0;
  else if (key === 'End') target = items.length - 1;
  else if (NEXT.has(key)) target = (current + 1) % items.length;
  else target = (current - 1 + items.length) % items.length;

  event.preventDefault();
  items[target]?.focus();
}
