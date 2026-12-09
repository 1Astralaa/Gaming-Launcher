/**
 * WCAG AA contrast check for the design tokens. Reads tokens.css itself, so
 * changing a colour that breaks contrast fails the test suite.
 * Normal text needs 4.5:1; large or bold-large text and UI parts need 3:1.
 */
import { describe, expect, it } from 'vitest';
import tokensCss from './tokens.css?raw';

type Vars = Record<string, string>;

function blocks(css: string): { selector: string; vars: Vars }[] {
  const out: { selector: string; vars: Vars }[] = [];
  const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const match of cleaned.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const vars: Vars = {};
    for (const decl of (match[2] ?? '').matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
      vars[decl[1] ?? ''] = (decl[2] ?? '').trim();
    }
    out.push({ selector: (match[1] ?? '').trim(), vars });
  }
  return out;
}

const parsed = blocks(tokensCss);
const rootVars = Object.assign(
  {},
  ...parsed.filter((b) => b.selector === ':root').map((b) => b.vars),
) as Vars;
const themeVars = (theme: string): Vars =>
  Object.assign(
    {},
    ...parsed.filter((b) => b.selector.includes(`[data-theme='${theme}']`)).map((b) => b.vars),
  ) as Vars;
const accentVars = (accent: string): Vars =>
  parsed.find((b) => b.selector === `[data-accent='${accent}']`)?.vars ?? {};

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function toOklab([r, g, b]: Rgb): Rgb {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.min(1, Math.max(0, fromLinear(c)))) as Rgb;
}

/** Resolves a token to an sRGB colour, following var() and color-mix(in oklab, ...). */
function resolve(value: string, vars: Vars, depth = 0): Rgb {
  if (depth > 10) throw new Error(`Token cycle at ${value}`);
  const v = value.trim();
  if (v.startsWith('#')) return hexToRgb(v);
  const ref = /^var\((--[a-z0-9-]+)\)$/.exec(v);
  if (ref?.[1]) {
    const next = vars[ref[1]];
    if (next === undefined) throw new Error(`Unknown token ${ref[1]}`);
    return resolve(next, vars, depth + 1);
  }
  const mix = /^color-mix\(in oklab,\s*(.+?)\s+(\d+)%,\s*(.+)\)$/.exec(v);
  if (mix?.[1] && mix[2] && mix[3]) {
    const p = Number(mix[2]) / 100;
    const a = toOklab(resolve(mix[1], vars, depth + 1));
    const b = toOklab(resolve(mix[3], vars, depth + 1));
    return fromOklab([0, 1, 2].map((i) => (a[i] ?? 0) * p + (b[i] ?? 0) * (1 - p)) as Rgb);
  }
  throw new Error(`Cannot resolve colour ${v}`);
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(toLinear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const THEMES = ['dark', 'midnight', 'light'] as const;
const ACCENTS = ['violet', 'blue', 'teal', 'orange', 'pink'] as const;
const AA_TEXT = 4.5;
const AA_UI = 3;

/** [foreground, background, minimum] */
const THEME_PAIRS: [string, string, number][] = [
  ['--color-text', '--color-bg', AA_TEXT],
  ['--color-text', '--color-surface', AA_TEXT],
  ['--color-text', '--color-surface-raised', AA_TEXT],
  ['--color-text', '--color-control', AA_TEXT],
  ['--color-text-strong', '--color-sidebar', AA_TEXT],
  ['--color-text-strong', '--color-danger-subtle', AA_TEXT],
  ['--color-text-muted', '--color-bg', AA_TEXT],
  ['--color-text-muted', '--color-surface', AA_TEXT],
  ['--color-text-muted', '--color-sidebar', AA_TEXT],
  ['--color-text-muted', '--color-surface-sunken', AA_TEXT],
  ['--color-text-chip', '--color-surface', AA_TEXT],
  ['--color-positive', '--color-surface', AA_TEXT],
  ['--color-positive', '--color-sidebar', AA_TEXT],
  ['--color-warning', '--color-surface', AA_TEXT],
  ['--color-link', '--color-bg', AA_TEXT],
  ['--color-link', '--color-surface', AA_TEXT],
  ['--color-focus-ring', '--color-bg', AA_UI],
  ['--color-focus-ring', '--color-surface', AA_UI],
  ['--color-border-strong', '--color-bg', 1.2],
];

/** Pairs that sit on fixed colours, the same in every theme. */
const FIXED_PAIRS: [string, string, number][] = [
  ['--color-on-art', '--color-art-chip', AA_TEXT],
  ['--color-on-art', '--color-art-local', AA_TEXT],
  ['--color-on-art-subtle', '--color-art-local', AA_TEXT],
  ['--color-hero-button-text', '--color-hero-button', AA_TEXT],
  ['--color-on-gamepass', '--color-gamepass', AA_TEXT],
  ['--color-on-sale', '--color-sale', AA_TEXT],
  ['--color-on-accent', '--color-in-cart', AA_TEXT],
  ['--color-on-accent', '--color-muted-on', AA_TEXT],
];

describe('token contrast (WCAG AA)', () => {
  for (const theme of THEMES) {
    for (const accent of ACCENTS) {
      const vars = { ...rootVars, ...themeVars(theme), ...accentVars(accent) };
      describe(`${theme} theme, ${accent} accent`, () => {
        it.each(THEME_PAIRS)('%s on %s', (fg, bg, min) => {
          const ratio = contrast(resolve(`var(${fg})`, vars), resolve(`var(${bg})`, vars));
          expect(ratio, `${fg} on ${bg}: ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
        });

        it('white text on the accent', () => {
          const ratio = contrast(
            resolve('var(--color-on-accent)', vars),
            resolve('var(--color-accent)', vars),
          );
          expect(ratio).toBeGreaterThanOrEqual(AA_TEXT);
        });

        it('accent marks stand out from the sidebar and surfaces', () => {
          for (const bg of ['--color-sidebar', '--color-surface']) {
            expect(
              contrast(resolve('var(--color-accent)', vars), resolve(`var(${bg})`, vars)),
            ).toBeGreaterThanOrEqual(theme === 'light' ? AA_UI : 2.5);
          }
        });
      });
    }
  }

  it('on-art text stays readable over a white cover image under the scrim', () => {
    const scrim = rootVars['--color-art-scrim'] ?? '';
    expect(scrim).toMatch(/^#000000[0-9a-f]{2}$/);
    // Black at this opacity over pure white, the worst case for white text.
    const alpha = parseInt(scrim.slice(7), 16) / 255;
    const worst: Rgb = [1 - alpha, 1 - alpha, 1 - alpha];
    for (const fg of ['--color-on-art', '--color-on-art-muted', '--color-on-art-subtle']) {
      const ratio = contrast(resolve(`var(${fg})`, rootVars), worst);
      expect(ratio, `${fg}: ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it.each(FIXED_PAIRS)('%s on %s', (fg, bg, min) => {
    const ratio = contrast(resolve(`var(${fg})`, rootVars), resolve(`var(${bg})`, rootVars));
    expect(ratio, ratio.toFixed(2)).toBeGreaterThanOrEqual(min);
  });
});
