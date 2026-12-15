import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { pauseMock, playMock } from './media';

afterEach(() => {
  cleanup();
});

// jsdom has no media playback. Stub it so components that call play() can be tested.
Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: playMock });
Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: pauseMock });

// Screens read store data from fixtures: every store connected, Steam and GOG catalogs.
// Tests of the real start (nothing connected) call vi.unmock('@/data/index').
vi.mock('@/data/index', async () => {
  const { createFixtureCatalog, createFixtureProviders, fixtureStorefront } = await import('./fixtures');
  return { providers: createFixtureProviders(), catalog: createFixtureCatalog(fixtureStorefront) };
});
