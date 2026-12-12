import { storefrontBridge } from '@/platform/storefront';
import { createCatalog } from './catalog';
import { createProviders } from './providers/registry';

/** App-wide store accounts. Tests replace this module with fixture data (src/test/setup.ts). */
export const providers = createProviders();

/** Steam and GOG catalogs, read through the desktop shell. */
export const catalog = createCatalog(storefrontBridge);
