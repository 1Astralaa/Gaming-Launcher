import { z } from 'zod';

/**
 * Shape of the test fixtures in src/test/fixtures. Parsed at load time so a typo
 * in a fixture fails loudly instead of rendering undefined.
 */

const pence = z.number().int().nonnegative();
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const mockGame = z.object({
  productId: z.string().min(1),
  canonicalId: z.string().min(1),
  title: z.string().min(1),
  genre: z.string(),
  color: hexColor,
  playtimeMinutes: z.number().int().nonnegative(),
  /** Days before "now"; null if never played. Relative so the fixtures never go stale. */
  lastPlayedDaysAgo: z.number().int().nonnegative().nullable(),
  achievementsUnlocked: z.number().int().nonnegative(),
  achievementsTotal: z.number().int().nonnegative(),
  viaSubscription: z.boolean().default(false),
  achievements: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        description: z.string(),
        unlockedDaysAgo: z.number().int().nonnegative().nullable(),
      }),
    )
    .default([]),
});

const mockOffer = z.object({
  productId: z.string().min(1),
  canonicalId: z.string().min(1),
  title: z.string().min(1),
  genre: z.string(),
  color: hexColor,
  pricePence: pence,
  regularPricePence: pence.optional(),
  inSubscription: z.boolean().default(false),
  featured: z.boolean().default(false),
  description: z.string().optional(),
  trailer: z
    .object({
      sources: z.array(z.object({ url: z.string().min(1), type: z.string().min(1) })).min(1),
      posterUrl: z.string().optional(),
      captionsUrl: z.string().optional(),
    })
    .optional(),
});

export const fixtureStoreSchema = z.object({
  currency: z.string().length(3),
  account: z.object({
    username: z.string().min(1),
    membership: z.object({ name: z.string().min(1), active: z.boolean() }).optional(),
  }),
  library: z.array(mockGame),
  catalog: z.array(mockOffer),
});

export type FixtureStoreData = z.infer<typeof fixtureStoreSchema>;
