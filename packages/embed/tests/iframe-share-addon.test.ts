/**
 * iframe.html and the share addon.
 *
 * With share-url set, the page loads `embed.addon.share.js` from the same
 * directory it resolved the embed from, before `create()`, so the share button
 * survives 2.0.0 dropping the bundled copy. A page has no way to add that
 * script itself.
 *
 * The loader block is extracted from the shipped file and run with a stand-in
 * for `import()`, rather than restated here.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const IFRAME_HTML = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'iframe.html',
);

const START_ANCHOR = '// Import and initialize player.';
const END_ANCHOR = '\n    }\n  </script>';

const loaderSource = (): string => {
  const html = readFileSync(IFRAME_HTML, 'utf8');
  const start = html.indexOf(START_ANCHOR);
  expect(start).toBeGreaterThan(-1);

  const end = html.indexOf(END_ANCHOR, start);
  expect(end).toBeGreaterThan(start);

  return html.slice(start, end).replace(/\bimport\(/g, 'load(');
};

/**
 * Run the real loader block.
 *
 * @param config - The config the page built from its query string
 * @param failing - Specifiers whose import rejects
 * @returns The ordered log of imports and the create() call
 */
const run = async (config: Record<string, unknown>, failing: string[] = []): Promise<string[]> => {
  const log: string[] = [];
  let settle!: () => void;
  const created = new Promise<void>((done) => (settle = done));

  const create = vi.fn(async () => {
    log.push('create');
    settle();
    return {};
  });

  const load = async (specifier: string): Promise<unknown> => {
    // A macrotask, so create() cannot pass for "after" an import it did not await.
    await new Promise((done) => setTimeout(done, 0));
    if (failing.includes(specifier)) {
      log.push(`failed ${specifier}`);
      throw new Error(`cannot load ${specifier}`);
    }
    log.push(`loaded ${specifier}`);
    return { default: { create } };
  };

  // eslint-disable-next-line no-new-func
  new Function('config', 'load', loaderSource())(config, load);
  await created;
  await new Promise((done) => setTimeout(done, 5));
  return log;
};

describe('iframe.html share addon', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('imports the addon before create() when share-url is set', async () => {
    const log = await run({ src: 'v.m3u8', shareUrl: 'https://example.com/w' });

    expect(log).toEqual(['loaded ./embed.js', 'loaded ./embed.addon.share.js', 'create']);
  });

  it('imports the addon from dist/ when that is where the embed resolved', async () => {
    const log = await run({ src: 'v.m3u8', shareUrl: 'https://example.com/w' }, ['./embed.js']);

    expect(log).toEqual([
      'failed ./embed.js',
      'loaded ./dist/embed.js',
      'loaded ./dist/embed.addon.share.js',
      'create',
    ]);
  });

  it('still creates the player when the addon import fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    document.body.innerHTML = '<div id="player"></div>';

    const log = await run({ src: 'v.m3u8', shareUrl: 'https://example.com/w' }, [
      './embed.addon.share.js',
    ]);

    expect(log).toEqual(['loaded ./embed.js', 'failed ./embed.addon.share.js', 'create']);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('embed.addon.share.js'),
      expect.any(Error)
    );
    expect(error).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain('Error Loading Player');
  });

  it('imports no addon without share-url', async () => {
    const log = await run({ src: 'v.m3u8' });

    expect(log).toEqual(['loaded ./embed.js', 'create']);
  });
});
