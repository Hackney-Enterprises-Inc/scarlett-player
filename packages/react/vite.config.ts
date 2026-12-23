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
 * Matched by package prefix, not a fixed list of specifiers: `react` alone
 * would not match `react/jsx-runtime`, which the automatic JSX runtime
 * imports, and a bundled copy of it pins the consumer to our React. The same
 * holds for `@scarlett-player/embed/factory`, where a bundled copy carries a
 * second core and ui control registry.
 *
 * @param id - The import specifier Rollup is resolving
 * @returns True when the import must stay a bare import in the output
 */
const isExternal = (id: string): boolean =>
  EXTERNAL_PACKAGES.some((name) => id === name || id.startsWith(`${name}/`));

export default defineConfig({
  // JSX through esbuild's automatic runtime (`react/jsx-runtime`), matching
  // `"jsx": "react-jsx"` in tsconfig.json. No @vitejs/plugin-react: the
  // library needs no Fast Refresh or Babel transforms, only the JSX transform.
  esbuild: {
    jsx: 'automatic',
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es'],
      fileName: () => 'index.js',
    },
    rollupOptions: {
      external: isExternal,
      output: {
        exports: 'named',
        // The component and hook run only on the client (effects, refs), and
        // a library build drops module-level directives from its sources, so
        // the directive is written back as the file's first line here. React
        // Server Components frameworks read it to treat the import as a
        // client boundary. tests/dist.test.ts checks it.
        banner: "'use client';",
      },
    },
    sourcemap: true,
    // A library for bundlers: the consumer's build minifies.
    minify: false,
    target: 'es2020',
    // NEVER true. The build runs `tsc` first, which emits the dist/*.d.ts that
    // `types` and `exports["."].types` point at, and Vite then writes
    // index.js beside them. `outDir` is inside the project root, so Vite's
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
