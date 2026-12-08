import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearResourceCache, useResource } from './useResource';

function Probe({ id, load }: { id: string; load: () => Promise<string> }) {
  const r = useResource(id, load);
  return (
    <div>
      <span data-testid="status">{r.status}</span>
      <span data-testid="data">{r.data ?? ''}</span>
      <button type="button" onClick={r.reload}>
        reload
      </button>
    </div>
  );
}

beforeEach(() => {
  clearResourceCache();
});

describe('useResource', () => {
  it('loads once and shares the result between components with the same key', async () => {
    const load = vi.fn(() => Promise.resolve('hello'));
    render(
      <>
        <Probe id="k" load={load} />
        <Probe id="k" load={load} />
      </>,
    );
    expect(await screen.findAllByText('hello')).toHaveLength(2);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps the last data while reloading and reports errors', async () => {
    const load = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce('first')
      .mockRejectedValueOnce(new Error('x'));
    render(<Probe id="k2" load={load} />);
    expect(await screen.findByText('first')).toBeInTheDocument();

    await act(async () => {
      screen.getByRole('button', { name: 'reload' }).click();
      await Promise.resolve();
    });
    expect(screen.getByTestId('status')).toHaveTextContent('error');
    expect(screen.getByTestId('data')).toHaveTextContent('first');
  });
});
