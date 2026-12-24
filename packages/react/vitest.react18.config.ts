import { resolve } from 'path';
import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config';

/** The React 18 copies installed under aliases by this package's devDependencies. */
const REACT_18 = resolve(__dirname, 'node_modules/react-18');
const REACT_DOM_18 = resolve(__dirname, 'node_modules/react-dom-18');

/**
 * The same suite on React 18.
 *
 * `react` and `react-dom`, and every subpath of each (`react/jsx-runtime`,
 * `react-dom/client`, `react-dom/server`), resolve to the `react-18` and
 * `react-dom-18` devDependencies for the source and the tests. That alone is
 * not enough: react-dom 18 was installed beside React 19, and its own
 * CommonJS `require('react')` is Node's, which no Vite alias reaches (inlining
 * it through `server.deps.inline` does not help either: it still crashed on
 * React 19's internals). tests/setup-react18.ts redirects that require with a
 * Node resolve hook, and tests/react-version.test.tsx checks all three.
 */
export default mergeConfig(
  base,
  defineConfig({
    resolve: {
      alias: [
        { find: /^react$/, replacement: `${REACT_18}/index.js` },
        { find: /^react\/(.*)$/, replacement: `${REACT_18}/$1` },
        { find: /^react-dom$/, replacement: `${REACT_DOM_18}/index.js` },
        { find: /^react-dom\/(.*)$/, replacement: `${REACT_DOM_18}/$1` },
      ],
    },
    test: {
      setupFiles: ['./tests/setup-react18.ts'],
      env: { SCARLETT_REACT_MAJOR: '18', SCARLETT_REACT_DOM_DIR: REACT_DOM_18 },
    },
  })
);
