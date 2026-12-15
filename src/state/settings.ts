import { z } from 'zod';
import { sanitizePlayWith } from '@/data/owned';

export const THEMES = ['dark', 'midnight', 'light'] as const;
export type Theme = (typeof THEMES)[number];

export const ACCENTS = ['violet', 'blue', 'teal', 'orange', 'pink'] as const;
export type Accent = (typeof ACCENTS)[number];

export const MOTION = ['system', 'reduce', 'full'] as const;
/** "system" follows the operating system's reduced-motion preference. */
export type Motion = (typeof MOTION)[number];

export const CHECKOUT_IN = ['nexus', 'browser'] as const;
/** Where Buy opens the store's page: a Aether window, or the default browser. */
export type CheckoutIn = (typeof CHECKOUT_IN)[number];

export interface Settings {
  theme: Theme;
  accent: Accent;
  /** Trailer and video volume, 0 to 100. */
  trailerVolume: number;
  muted: boolean;
  autoplayTrailers: boolean;
  /** Lift-and-brighten effect on hover. */
  hoverAnimations: boolean;
  /** Slides, fades and pulses. */
  motion: Motion;
  checkoutIn: CheckoutIn;
}

export interface Profile {
  displayName: string;
  bio: string;
  /** Small square image as a data URL. Absent means the initial is shown. */
  avatarDataUrl?: string;
}

/** Changes to the profile. `avatarDataUrl: null` removes the picture. */
export type ProfilePatch = Partial<Omit<Profile, 'avatarDataUrl'>> & { avatarDataUrl?: string | null };

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  accent: 'violet',
  trailerVolume: 60,
  muted: false,
  autoplayTrailers: true,
  hoverAnimations: true,
  motion: 'system',
  checkoutIn: 'nexus',
};

export const DEFAULT_PROFILE: Profile = {
  displayName: 'Player',
  bio: '',
};

/** The sample profile older versions started with; reset to the plain default on upgrade. */
export const OLD_SAMPLE_PROFILE: Profile = {
  displayName: 'Kestrel',
  bio: 'Roguelikes, city builders and long nights.',
};

export const PROFILE_LIMITS = { displayName: 32, bio: 160, avatarChars: 300_000 } as const;

const AVATAR_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isValidAvatar(value: string): boolean {
  return value.length <= PROFILE_LIMITS.avatarChars && AVATAR_PATTERN.test(value);
}

/** Volume the player should actually use, after mute. */
export function effectiveVolume(settings: Pick<Settings, 'trailerVolume' | 'muted'>): number {
  return settings.muted ? 0 : settings.trailerVolume;
}

/**
 * Schema for what is saved to disk. Each field falls back to its default on
 * its own, so one bad value (say, from an older version) does not reset the rest.
 */
export const persistedSchema = z.object({
  settings: z
    .object({
      theme: z.enum(THEMES).catch(DEFAULT_SETTINGS.theme),
      accent: z.enum(ACCENTS).catch(DEFAULT_SETTINGS.accent),
      trailerVolume: z.number().int().min(0).max(100).catch(DEFAULT_SETTINGS.trailerVolume),
      muted: z.boolean().catch(DEFAULT_SETTINGS.muted),
      autoplayTrailers: z.boolean().catch(DEFAULT_SETTINGS.autoplayTrailers),
      hoverAnimations: z.boolean().catch(DEFAULT_SETTINGS.hoverAnimations),
      motion: z.enum(MOTION).catch(DEFAULT_SETTINGS.motion),
      checkoutIn: z.enum(CHECKOUT_IN).catch(DEFAULT_SETTINGS.checkoutIn),
    })
    .catch(DEFAULT_SETTINGS),
  profile: z
    .object({
      displayName: z
        .string()
        .trim()
        .min(1)
        .max(PROFILE_LIMITS.displayName)
        .catch(DEFAULT_PROFILE.displayName),
      bio: z.string().max(PROFILE_LIMITS.bio).catch(DEFAULT_PROFILE.bio),
      avatarDataUrl: z.string().refine(isValidAvatar).optional().catch(undefined),
    })
    .catch(DEFAULT_PROFILE),
  /** Which store copy Play uses, per game. Invalid entries are dropped one by one. */
  playWith: z.unknown().transform(sanitizePlayWith).catch({}),
});

export type PersistedState = z.infer<typeof persistedSchema>;
