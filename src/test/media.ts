import { vi } from 'vitest';

/** Stand-in for HTMLMediaElement.play, which jsdom does not implement. Installed in setup.ts. */
export const playMock = vi.fn<() => Promise<void>>(() => Promise.resolve());
export const pauseMock = vi.fn();
