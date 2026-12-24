// @vitest-environment node
/**
 * The built `dist/index.js` as a consumer's bundler sees it.
 *
 * Needs `pnpm --filter @scarlett-player/react run build` first. Without a
 * built `dist/` every case is skipped, and the suite title says so, rather
 * than failing on a checkout that has not been built (the same convention as
 * packages/embed/tests/factory-dist.test.ts).
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';

const DIST_FILE = join(resolve(__dirname, '..'), 'dist', 'index.js');
const built = existsSync(DIST_FILE);
const title = built
  ? 'built dist/index.js'
  : 'built dist/index.js (SKIPPED: missing; run `pnpm --filter @scarlett-player/react run build` first)';

describe.skipIf(!built)(title, () => {
  const source = built ? readFileSync(DIST_FILE, 'utf8') : '';

  it("starts with 'use client'", () => {
    expect(source.split('\n')[0]).toMatch(/^['"]use client['"];?$/);
  });

  it('imports the factory dynamically, and leaves react and the scarlett packages as imports', () => {
    expect(source).toMatch(/import\(\s*["']@scarlett-player\/embed\/factory["']\s*\)/);
    expect(source).not.toMatch(/^import[^\n]*["']@scarlett-player\/embed\/factory["']/m);
    expect(source).toMatch(/from ["']react\/jsx-runtime["']/);
    expect(source).toMatch(/from ["']react["']/);
    // Nothing of React, core or the factory is bundled in
    expect(source).not.toMatch(/function createEmbed\b|class ScarlettPlayer\b|__SECRET_INTERNALS|__CLIENT_INTERNALS/);
  });
});
