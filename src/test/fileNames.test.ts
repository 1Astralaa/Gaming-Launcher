import { readdirSync } from 'node:fs';
import { join, parse } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Windows ignores letter case in file names, so `./Showcase` can resolve to
 * `showcase.ts` there. Imports leave out the extension, so two files in one
 * folder must not share a name that differs only in case.
 */
function clashes(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const seen = new Map<string, string>();
  const found: string[] = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      found.push(...clashes(join(dir, entry.name)));
      continue;
    }
    const name = parse(entry.name).name.replace(/\.(test|module)$/, '');
    const key = name.toLowerCase();
    const other = seen.get(key);
    if (other !== undefined && other !== name) found.push(`${join(dir, other)} / ${join(dir, name)}`);
    seen.set(key, name);
  }
  return found;
}

describe('file names', () => {
  it('never differ only in letter case (Windows would mix them up)', () => {
    expect(clashes('src')).toEqual([]);
  });
});
