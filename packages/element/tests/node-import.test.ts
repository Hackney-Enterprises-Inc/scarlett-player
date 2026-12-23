// @vitest-environment node
/**
 * `@scarlett-player/element` in Node, where there is no DOM.
 *
 * A server render or a test runner may import the package entry, so `.` must
 * import without throwing, register nothing and set no global. `window`,
 * `document` and `customElements` are trapped with getters on `globalThis`
 * before the import, and every read is recorded with its stack: a read from
 * the element's own source fails the test. `HTMLElement` is absent, as in
 * Node; the class falls back to a plain base, which is the one guarded
 * `typeof HTMLElement` the entry makes.
 *
 * `./define` is the side-effect entry: it may look for `customElements`, and
 * in Node it must find none, register nothing and still not throw.
 */

import { describe, it, expect, afterAll } from 'vitest';

/** One read of a trapped global, with the stack that made it. */
interface GlobalRead {
  name: string;
  stack: string;
}

const reads: GlobalRead[] = [];
const TRAPPED = ['window', 'document', 'customElements'] as const;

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
 * Whether a recorded read came from a given file of this package's source.
 *
 * @param read - The recorded read
 * @param file - A pattern for the file name, or any file under src when omitted
 * @returns True when a frame in its stack matches
 */
function fromElementSource(read: GlobalRead, file = '[^\\\\/]+'): boolean {
  const pattern = new RegExp(`packages[\\\\/]element[\\\\/]src[\\\\/]${file}`);
  return read.stack
    .split('\n')
    .slice(1)
    .some((frame) => pattern.test(frame));
}

describe('@scarlett-player/element in Node', () => {
  it('imports `.` without touching window, document or customElements and sets no global', async () => {
    expect(typeof (globalThis as Record<string, unknown>).HTMLElement).toBe('undefined');
    const before = new Set(Object.getOwnPropertyNames(globalThis));

    const entry = await import('../src/index');

    expect(typeof entry.ScarlettPlayerElement).toBe('function');
    expect(entry.TAG_NAME).toBe('scarlett-player');
    expect(entry.ScarlettPlayerElement.observedAttributes).toContain('data-src');
    expect(reads.filter((read) => fromElementSource(read))).toEqual([]);
    const added = Object.getOwnPropertyNames(globalThis).filter((name) => !before.has(name));
    expect(added).toEqual([]);
  });

  it('imports `./define` without throwing and registers nothing', async () => {
    const before = new Set(Object.getOwnPropertyNames(globalThis));

    const define = await import('../src/define');

    expect(typeof define.ScarlettPlayerElement).toBe('function');
    // Only the guarded look for customElements, from define.ts itself
    const elementReads = reads.filter((read) => fromElementSource(read));
    // Seen at all, which also proves the stack matcher finds element frames
    expect(elementReads.length).toBeGreaterThan(0);
    expect(elementReads.every((read) => read.name === 'customElements')).toBe(true);
    expect(elementReads.every((read) => fromElementSource(read, 'define\\.ts'))).toBe(true);
    const added = Object.getOwnPropertyNames(globalThis).filter((name) => !before.has(name));
    expect(added).toEqual([]);
  });
});
