import { invoke, isTauri } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckoutError, openCheckout } from './checkout';
import { openExternal } from './openExternal';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => true) }));
vi.mock('./openExternal', () => ({ openExternal: vi.fn(() => Promise.resolve()) }));

const PAGE = 'https://store.steampowered.com/app/620';

beforeEach(() => {
  vi.mocked(invoke).mockReset();
  vi.mocked(openExternal).mockClear();
  vi.mocked(isTauri).mockReturnValue(true);
});

describe('checkout window bridge', () => {
  it('asks the shell to open the store page from the product id', async () => {
    vi.mocked(invoke).mockResolvedValueOnce(undefined);
    await openCheckout('steam', '620', PAGE);
    expect(invoke).toHaveBeenCalledWith('open_checkout', { store: 'steam', productId: '620' });
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('shows the shell message when the window cannot open', async () => {
    vi.mocked(invoke).mockRejectedValueOnce('This game has no store page.');
    const error = await openCheckout('steam', 'x', PAGE).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CheckoutError);
    expect((error as Error).message).toBe('This game has no store page.');
  });

  it('opens a browser tab outside the desktop app', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    await openCheckout('steam', '620', PAGE);
    expect(openExternal).toHaveBeenCalledWith(PAGE);
    expect(invoke).not.toHaveBeenCalled();
  });
});
