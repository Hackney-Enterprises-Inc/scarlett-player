/**
 * Version reporting for @scarlett-player/element.
 *
 * Same contract as the embed and core packages: the version comes from this
 * package's own package.json through the `__PKG_VERSION__` define in
 * vite.config.ts, so a release never needs a hand-edited literal.
 *
 * The assertions are shapes, never literals: a test that pinned the number
 * would have to be edited on every release, which is the habit that let the
 * embed's hand-written constants drift. vitest runs from vitest.config.ts and
 * so does not apply the `define` in vite.config.ts, which means the value
 * under test is the '0.0.0-dev' fallback from src/version.ts.
 */

import { describe, it, expect } from 'vitest';
import { PKG_VERSION } from '../src/version';
import { VERSION } from '../src/index';

/** Semver core with an optional prerelease tag, which '0.0.0-dev' also matches. */
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

describe('@scarlett-player/element version', () => {
  it('exposes a semver build constant', () => {
    expect(PKG_VERSION).toMatch(SEMVER);
  });

  it('the package entry exports the build constant as VERSION', () => {
    expect(VERSION).toBe(PKG_VERSION);
    expect(VERSION).toMatch(SEMVER);
  });
});
