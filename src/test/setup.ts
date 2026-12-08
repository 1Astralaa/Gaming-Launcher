import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { pauseMock, playMock } from './media';

afterEach(() => {
  cleanup();
});

// jsdom has no media playback. Stub it so components that call play() can be tested.
Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: playMock });
Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: pauseMock });
