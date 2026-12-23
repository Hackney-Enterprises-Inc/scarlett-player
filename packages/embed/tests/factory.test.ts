/**
 * `@scarlett-player/embed/factory` on the real core and the real plugins.
 *
 * jsdom loads no media: `HTMLMediaElement.prototype.load` is stubbed to record
 * the element, and each test finishes the first load itself by dispatching
 * `loadedmetadata`, as in create-hook.test.ts. The factory's creators are its
 * own and cannot be swapped, so a failing `init()` is made by stubbing core's
 * `ScarlettPlayer.prototype.init`.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ScarlettPlayer } from '@scarlett-player/core';
import { createEmbed, parseDataAttributes, PARSED_ATTRIBUTES } from '../src/factory';

/** Elements whose `load()` a provider has called, oldest first. */
let loads: HTMLMediaElement[] = [];
/** Resolvers waiting for the next `load()` call. */
let loadWaiters: Array<() => void> = [];
/** Players each test built, destroyed afterwards. */
let built: ScarlettPlayer[] = [];

/**
 * Resolve once a provider has called `load()` on its element.
 *
 * @returns The element being loaded
 */
function firstLoadStarted(): Promise<HTMLMediaElement> {
  if (loads[0]) return Promise.resolve(loads[0]);
  return new Promise((resolve) => {
    loadWaiters.push(() => resolve(loads[0]!));
  });
}

/**
 * Create a player through the factory and finish its first load.
 *
 * @param container - Element to build into
 * @param config - The embed config
 * @returns The player
 */
async function createLoaded(
  container: HTMLElement,
  config: Parameters<typeof createEmbed>[1]
): Promise<ScarlettPlayer> {
  const pending = createEmbed(container, config);
  const element = await firstLoadStarted();
  element.dispatchEvent(new Event('loadedmetadata'));
  const player = await pending;
  expect(player).toBeInstanceOf(ScarlettPlayer);
  built.push(player!);
  return player!;
}

beforeEach(() => {
  loads = [];
  loadWaiters = [];
  built = [];
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (this: HTMLMediaElement) {
    loads.push(this);
    for (const wake of loadWaiters.splice(0)) wake();
  });
});

afterEach(async () => {
  for (const player of built) await player.destroy();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('createEmbed', () => {
  it('builds a video player with controls into the container', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const player = await createLoaded(container, { src: 'https://example.com/movie.mp4' });

    expect(container.querySelector('video')).not.toBeNull();
    expect(container.querySelector('.sp-controls')).not.toBeNull();
    expect(player.container).toBe(container);
  });

  it('builds an audio player with the audio UI', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    await createLoaded(container, { src: 'https://example.com/song.mp3', type: 'audio' });

    expect(container.querySelector('audio, video')).not.toBeNull();
    expect(container.style.height).toBe('120px');
  });

  it('shows the chapters control for a chapters config', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    await createLoaded(container, {
      src: 'https://example.com/movie.mp4',
      chapters: { chapters: [{ time: 0, label: 'Intro' }, { time: 30, label: 'Main' }] },
    });

    await vi.waitFor(() => {
      expect(container.querySelector('.sp-chapters__button')).not.toBeNull();
    });
    expect(container.querySelector('.sp-chapters__panel')?.textContent).toContain('Main');
  });

  it('installs no chapters control without a chapters config', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    await createLoaded(container, { src: 'https://example.com/movie.mp4' });
    // The chapters plugin registers through a dynamic import; give it the turn.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(container.querySelector('.sp-chapters__button')).toBeNull();
  });

  it('never tells an npm user to load a CDN addon file', async () => {
    const warn = vi.spyOn(console, 'warn');
    const error = vi.spyOn(console, 'error');
    const container = document.createElement('div');
    document.body.appendChild(container);

    await createLoaded(container, {
      src: 'https://example.com/movie.mp4',
      title: 'A title',
      shareUrl: 'https://example.com/watch/1',
      watermark: { text: 'viewer@example.com' },
      analytics: { beaconUrl: 'https://example.com/beacon', videoId: 'v1' },
    });

    const said = [...warn.mock.calls, ...error.mock.calls].map((call) => String(call[0]));
    expect(said.filter((message) => message.includes('embed.addon.'))).toEqual([]);
  });

  it('without a hook, destroys the player and rejects when init() fails', async () => {
    const failure = new Error('init failed');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(ScarlettPlayer.prototype, 'init').mockRejectedValue(failure);
    const destroy = vi.spyOn(ScarlettPlayer.prototype, 'destroy');

    await expect(
      createEmbed(document.createElement('div'), { src: 'https://example.com/movie.mp4' })
    ).rejects.toBe(failure);

    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('runs onCreate before init() and resolves the same player', async () => {
    const container = document.createElement('div');
    let created: ScarlettPlayer | undefined;
    let loadsAtCreate = -1;

    const pending = createEmbed(container, { src: 'https://example.com/movie.mp4' }, {
      onCreate(player) {
        created = player;
        loadsAtCreate = loads.length;
      },
    });
    const element = await firstLoadStarted();
    element.dispatchEvent(new Event('loadedmetadata'));
    const player = await pending;
    built.push(player!);

    expect(player).toBe(created);
    expect(loadsAtCreate).toBe(0);
  });

  it('rejects a player type outside video, audio and audio-mini', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      createEmbed(document.createElement('div'), {
        src: 'https://example.com/movie.mp4',
        type: 'radio' as never,
      })
    ).rejects.toThrow(/not available/);
  });
});

/** Attributes the parser reads only when another attribute is also set. */
const PREREQUISITES: Record<string, string> = {
  'data-analytics-beacon-url': 'https://example.com/beacon',
  'data-clips-endpoint': 'https://example.com/clips',
};

/**
 * A value that the parser accepts for an attribute, so setting it changes the
 * parsed config.
 *
 * @param name - The attribute name
 * @returns The value to set
 */
function acceptedValue(name: string): string {
  if (name === 'data-type' || name === 'type') return 'audio';
  if (name === 'data-playlist' || name === 'data-captions') return '[]';
  if (name === 'data-clips-csrf') return 'meta';
  return '2';
}

describe('PARSED_ATTRIBUTES', () => {
  it('lists each name once', () => {
    expect(new Set(PARSED_ATTRIBUTES).size).toBe(PARSED_ATTRIBUTES.length);
  });

  it('is exactly the set of names parseDataAttributes() reads', () => {
    // With only the two prerequisites set, every alias chain is walked to its
    // end and every conditional block runs, so each read happens.
    const element = document.createElement('div');
    for (const [name, value] of Object.entries(PREREQUISITES)) element.setAttribute(name, value);
    const getAttribute = vi.spyOn(element, 'getAttribute');

    parseDataAttributes(element);

    const read = new Set(getAttribute.mock.calls.map(([name]) => name));
    expect([...read].sort()).toEqual([...PARSED_ATTRIBUTES].sort());
  });

  it.each(PARSED_ATTRIBUTES.map((name) => [name]))('%s changes the parsed config', (name) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const baseline = document.createElement('div');
    for (const [prerequisite, value] of Object.entries(PREREQUISITES)) {
      baseline.setAttribute(prerequisite, value);
    }
    const element = baseline.cloneNode() as HTMLElement;
    element.setAttribute(name, acceptedValue(name));

    expect(parseDataAttributes(element)).not.toEqual(parseDataAttributes(baseline));
  });
});
