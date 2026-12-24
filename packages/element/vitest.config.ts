import { defineConfig } from 'vitest/config';

/**
 * Test config, kept apart from vite.config.ts so the build's
 * `__PKG_VERSION__` define never reaches the suite (the version test asserts
 * the '0.0.0-dev' fallback's shape, as embed's does).
 *
 * jsdom is the default environment. A test that must prove `.` imports cleanly
 * in Node overrides it per file with a `// @vitest-environment node` comment.
 */
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
  },
});
