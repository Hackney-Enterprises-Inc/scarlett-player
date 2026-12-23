// @vitest-environment node
/**
 * `@scarlett-player/embed/factory` in Node, where there is no DOM.
 *
 * A wrapper imports the factory from code that also runs on a server (a React
 * component rendered there, an element module imported by a test runner), so
 * importing it must not touch `window` or `document`, must not set a global and
 * must not start an auto-init scan. The CDN entries do all three on import.
 *
 * `window` and `document` are trapped with getters on `globalThis` before the
 * import, and every read is recorded with the stack that made it. A read from
 * the embed's own source fails the test; a `typeof window` guard counts as a
 * read too, so the factory's modules may not even look.
 */

import { describe, it, expect, afterAll } from 'vitest';

/** One read of a trapped global, with the stack that made it. */
interface GlobalRead {
  name: string;
  stack: string;
}

const reads: GlobalRead[] = [];
const TRAPPED = ['window', 'document'] as const;

for (const name of TRAPPED) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    get() {
      reads.push({ name, stack: new Error().stack ?? '' });
      return undefined;
    },
  });
}

afterAll(() => {
  for (const name of TRAPPED) {
    delete (globalThis as Record<string, unknown>)[name];
  }
});

/**
 * Whether a recorded read came from this package's own source.
 *
 * @param read - The recorded read
 * @returns True when a frame in its stack is under packages/embed/src
 */
function fromEmbedSource(read: GlobalRead): boolean {
  return read.stack
    .split('\n')
    .slice(1)
    .some((frame) => /packages[\\/]embed[\\/]src[\\/]/.test(frame));
}

describe('@scarlett-player/embed/factory in Node', () => {
  it('imports without touching window or document and sets no global', async () => {
    const before = new Set(Object.getOwnPropertyNames(globalThis));

    const factory = await import('../src/factory');

    expect(typeof factory.createEmbed).toBe('function');
    expect(typeof factory.parseDataAttributes).toBe('function');
    expect(Array.isArray(factory.PARSED_ATTRIBUTES)).toBe(true);

    const ownReads = reads.filter(fromEmbedSource).map((read) => `${read.name}\n${read.stack}`);
    expect(ownReads).toEqual([]);

    const added = Object.getOwnPropertyNames(globalThis).filter((key) => !before.has(key));
    expect(added).toEqual([]);
    expect((globalThis as Record<string, unknown>).ScarlettPlayer).toBeUndefined();
  });

  it('exports no use(), initAll() or default API object', async () => {
    const factory = (await import('../src/factory')) as Record<string, unknown>;

    expect(factory.use).toBeUndefined();
    expect(factory.initAll).toBeUndefined();
    expect(factory.default).toBeUndefined();
  });
});
