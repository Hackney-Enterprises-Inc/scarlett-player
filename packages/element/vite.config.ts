import { defineConfig } from 'vite';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as {
  version: string;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

/** Every package this one depends on or peers, read from the manifest. */
const EXTERNAL_PACKAGES = [
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.peerDependencies ?? {}),
];

/**
 * Keep every dependency and peer, and every subpath of one, out of the bundle.
 *
 * Matched by package prefix, not a fixed list of specifiers: a fixed list let
 * `@scarlett-player/embed/factory` (or any later subpath) be bundled, and a
 * bundled copy carries a second core and ui control registry, so chapter,
 * clip and share buttons would register where the player's bar never looks.
 *
 * @param id - The import specifier Rollup is resolving
 * @returns True when the import must stay a bare import in the output
 */
const isExternal = (id: string): boolean =>
  EXTERNAL_PACKAGES.some((name) => id === name || id.startsWith(`${name}/`));

export default defineConfig({
  build: {
    lib: {
      // Two entries: `.` is safe to import anywhere (Node included); `./define`
      // registers the tag and is the only file listed in `sideEffects`, so its
      // output name must stay `define.js` to match package.json.
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        define: resolve(__dirname, 'src/define.ts'),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    rollupOptions: {
      external: isExternal,
      output: {
        exports: 'named',
      },
    },
    sourcemap: true,
    // A library for bundlers: the consumer's build minifies.
    minify: false,
    target: 'es2020',
    // NEVER true. The build runs `tsc` first, which emits the dist/*.d.ts that
    // `types` and `exports[*].types` point at, and Vite then writes the
    // bundles beside them. `outDir` is inside the project root, so Vite's
    // default is to empty it: it deleted the declarations tsc had just
    // emitted, and @scarlett-player/vue@1.7.0 on npm lists 8 files and not one
    // .d.ts while its `types` field still promises ./dist/index.d.ts (measured
    // 2026-09-02 with `npm pack --dry-run`). The same defect shipped in
    // @scarlett-player/embed@1.7.0. The `rimraf dist` in the package's build
    // script is what cleans the directory now, once, before tsc runs.
    emptyOutDir: false,
  },
  define: {
    // src/version.ts reads this; vitest runs from vitest.config.ts and gets the
    // '0.0.0-dev' fallback instead.
    __PKG_VERSION__: JSON.stringify(pkg.version),
  },
});
