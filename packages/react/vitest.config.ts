import { resolve } from 'path';
import { defineConfig } from 'vitest/config';

/**
 * Test config, kept apart from vite.config.ts so the build's
 * `__PKG_VERSION__` define never reaches the suite (the version test asserts
 * the '0.0.0-dev' fallback's shape, as embed's does).
 *
 * This is the React 19 run; vitest.react18.config.ts runs the same suite on
 * React 18, and the package's `test` script runs both.
 *
 * jsdom is the default environment. A server-render test can override it per
 * file with a `// @vitest-environment node` comment. JSX in `.tsx` tests uses
 * esbuild's automatic runtime, the same transform as the build.
 */
export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    env: {
      SCARLETT_REACT_MAJOR: '19',
      SCARLETT_REACT_DOM_DIR: resolve(__dirname, 'node_modules/react-dom'),
    },
  },
});
