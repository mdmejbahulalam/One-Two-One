import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Tailwind v4 resolves `text-<name>` against both `--text-<name>` (font size) and
 * `--color-<name>`. A colour token named like a size (e.g. `--color-base`) makes
 * `text-base` paint text in that colour instead of setting the size.
 */
describe('theme tokens', () => {
  it('has no colour token that shares a name with a font-size token', () => {
    const css = readFileSync(join(import.meta.dirname, 'globals.css'), 'utf8');
    const theme = /@theme inline \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    const names = (prefix: string) =>
      new Set([...theme.matchAll(new RegExp(`--${prefix}-([a-z0-9-]+):`, 'g'))].map((m) => m[1]));
    const sizes = names('text');
    const clashes = [...names('color')].filter((c) => sizes.has(c));
    expect(sizes.size).toBeGreaterThan(0);
    expect(clashes).toEqual([]);
  });
});
