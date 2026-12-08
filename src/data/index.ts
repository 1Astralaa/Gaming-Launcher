import { createProviders } from './providers/registry';

/** App-wide providers. Mock latency keeps loading states visible during development. */
export const providers = createProviders({ latencyMs: import.meta.env.MODE === 'test' ? 0 : 250 });
