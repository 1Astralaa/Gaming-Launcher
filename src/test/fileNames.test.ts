import { describe, expect, it } from 'vitest';

/**
 * Windows ignores letter case in file names, so `./Showcase` can resolve to
 * `showcase.ts` there. Imports leave out the extension, so two files in one
 * folder must not share a name that differs only in case.
 */
const FILES = Object.keys(import.meta.glob('/src/**/*.{ts,tsx,css}'));

function clashes(paths: readonly string[]): string[] {
  const seen = new Map<string, string>();
  const found: string[] = [];
  for (const path of paths) {
    const stem = path.replace(/(\.test|\.module)?\.(ts|tsx|css)$/, '');
    const key = stem.toLowerCase();
    const other = seen.get(key);
    if (other !== undefined && other !== stem) found.push(`${other} / ${stem}`);
    seen.set(key, stem);
  }
  return found;
}

describe('file names', () => {
  it('finds the source files', () => {
    expect(FILES).toContain('/src/main.tsx');
  });

  it('never differ only in letter case (Windows would mix them up)', () => {
    expect(clashes(FILES)).toEqual([]);
  });

  it('spots a clash', () => {
    expect(clashes(['/src/a/Showcase.tsx', '/src/a/showcase.ts'])).toEqual([
      '/src/a/Showcase / /src/a/showcase',
    ]);
  });
});
