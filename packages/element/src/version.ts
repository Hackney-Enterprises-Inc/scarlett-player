/**
 * Build-time version of @scarlett-player/element.
 *
 * The value comes from this package's own package.json, injected by the
 * `define` in vite.config.ts as `__PKG_VERSION__`, the same pattern as
 * packages/embed/src/version.ts.
 *
 * The fallback is for vitest, which runs from vitest.config.ts and so never
 * defines the constant. It is a valid semver string on purpose, because the
 * version tests assert a semver shape rather than a literal.
 */
declare const __PKG_VERSION__: string;

/**
 * The package version this build was produced from, or '0.0.0-dev' when the
 * build-time define is absent.
 */
export const PKG_VERSION: string =
  typeof __PKG_VERSION__ !== 'undefined' ? __PKG_VERSION__ : '0.0.0-dev';
