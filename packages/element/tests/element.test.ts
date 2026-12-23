/**
 * `<scarlett-player>` on the real embed factory and the real core.
 *
 * See harness.ts for the media stubs: a load stays pending until the test
 * finishes it, and `drain()` settles promise chains without waiting on time.
 * `data-controls="false"` keeps the UI plugin out where a test is not about
 * it; the rules under test live in the element, not the UI. The only stand-in
 * beyond the media element is `navigator.mediaSession` (jsdom has none) in
 * the media session case.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Plugin } from '@scarlett-player/core';
import { ScarlettPlayerElement } from '../src/index';
import {
  installHarness,
  removeHarness,
  drain,
  makeElement,
  nextTagName,
  track,
  finishLoad,
  containers,
  recordingPlugin,
  deferred,
  srcOf,
  loads,
  constructed,
  lifecycle,
  playerLoads,
  SRC_A,
  SRC_B,
  SRC_C,
} from './harness';

/** Attributes most tests start from. */
const QUIET = { 'data-controls': 'false' };

let errorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  installHarness();
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  await removeHarness();
});

/**
 * Connect an element with a source and finish its first load.
 *
 * @param attributes - Attributes besides `data-controls="false"`
 * @returns The element, with a ready player
 */
async function readyElement(attributes: Record<string, string>): Promise<ScarlettPlayerElement> {
  const element = makeElement({ ...QUIET, ...attributes });
  document.body.appendChild(element);
  await drain();
  finishLoad(loads.at(-1));
  await drain();
  return element;
}

/**
 * Whether every player was destroyed completely before the next one started.
 *
 * @returns True when each `init N+1` follows `destroyed N`
 */
function buildsNeverOverlap(): boolean {
  for (let index = 1; index < constructed.length; index += 1) {
    const destroyed = lifecycle.indexOf(`destroyed ${index - 1}`);
    if (destroyed === -1 || destroyed > lifecycle.indexOf(`init ${index}`)) return false;
  }
  return true;
}

describe('building', () => {
  it('one player for one source, set by attribute', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    document.body.appendChild(element);
    await drain();

    expect(constructed).toHaveLength(1);
    expect(containers(element)).toHaveLength(1);
    expect(element.player).toBe(constructed[0]);
    expect(loads).toHaveLength(1);
    expect(srcOf(loads[0])).toBe(SRC_A);
  });

  it('one player for one source, set by property', async () => {
    const element = makeElement(QUIET);
    document.body.appendChild(element);
    await drain();
    expect(constructed).toHaveLength(0);
    expect(containers(element)).toHaveLength(0);

    element.src = SRC_A;
    await drain();
    finishLoad(loads[0]);
    await drain();

    expect(constructed).toHaveLength(1);
    expect(containers(element)).toHaveLength(1);
    expect(element.player).toBe(constructed[0]);
    expect(element.src).toBe(SRC_A);
  });

  it('builds from a playlist property alone', async () => {
    const element = makeElement(QUIET);
    element.playlist = [{ src: SRC_A }, { src: SRC_B }];
    document.body.appendChild(element);
    await drain();

    expect(constructed).toHaveLength(1);
    expect(srcOf(loads[0])).toBe(SRC_A);
  });

  it('builds nothing while disconnected, then builds on connect', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    await drain();
    expect(constructed).toHaveLength(0);

    document.body.appendChild(element);
    await drain();
    expect(constructed).toHaveLength(1);
  });

  it('a property wins over the attribute, and null hands back to it', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    element.src = SRC_B;
    document.body.appendChild(element);
    await drain();
    expect(srcOf(loads[0])).toBe(SRC_B);

    element.src = null;
    expect(element.src).toBe(SRC_A);
  });

  it('clearing the last source tears the player down; setting one again builds a new one', async () => {
    const element = await readyElement({ src: SRC_A });

    element.removeAttribute('src');
    await drain();
    expect(element.player).toBeNull();
    expect(containers(element)).toHaveLength(0);
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0']);

    element.src = SRC_B;
    await drain();
    expect(constructed).toHaveLength(2);
    expect(element.player).toBe(constructed[1]);
    expect(containers(element)).toHaveLength(1);
  });

  it('each build renders into its own new child div', async () => {
    const element = await readyElement({ src: SRC_A, 'data-title': 'One' });
    const first = containers(element)[0];

    element.src = SRC_B;
    await drain();

    const [second] = containers(element);
    expect(containers(element)).toHaveLength(1);
    expect(second).not.toBe(first);
    expect(first!.isConnected).toBe(false);
  });

  it('a failed build dispatches error and leaves no container', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    const failure = new Error('plugin factory failed');
    element.plugins = () => {
      throw failure;
    };
    const errors: unknown[] = [];
    // lib.dom types `error` as ErrorEvent; this element's is a CustomEvent
    element.addEventListener('error', (event) =>
      errors.push((event as unknown as CustomEvent).detail)
    );
    document.body.appendChild(element);
    await drain();

    expect(errors).toEqual([failure]);
    expect(element.player).toBeNull();
    expect(containers(element)).toHaveLength(0);
  });
});

describe('the src rule: load() or rebuild', () => {
  it('a src change without per-source settings loads on the same player', async () => {
    const element = await readyElement({ src: SRC_A });

    element.src = SRC_B;
    await drain();

    expect(constructed).toHaveLength(1);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);
  });

  it('rebuilds when a per-source setting is added with the src change', async () => {
    const element = await readyElement({ src: SRC_A });

    element.setAttribute('data-title', 'Two');
    element.src = SRC_B;
    await drain();

    expect(constructed).toHaveLength(2);
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0', 'init 1']);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);
  });

  it('adding a per-source setting alone does not rebuild; the next src change does', async () => {
    const element = await readyElement({ src: SRC_A });

    element.setAttribute('data-analytics-beacon-url', 'https://example.com/beacon');
    await drain();
    expect(constructed).toHaveLength(1);

    element.src = SRC_B;
    await drain();
    expect(constructed).toHaveLength(2);
    expect(buildsNeverOverlap()).toBe(true);
  });

  it('rebuilds when the per-source setting was removed one update before the src change', async () => {
    const element = await readyElement({ src: SRC_A, 'data-title': 'One' });

    element.removeAttribute('data-title');
    await drain();
    expect(constructed).toHaveLength(1);

    element.src = SRC_B;
    await drain();
    // The running player was built with the title: the build-time config counts
    expect(constructed).toHaveLength(2);
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0', 'init 1']);
  });

  it('A to B before A loads: A is destroyed at once and B is built', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    const ready: unknown[] = [];
    element.addEventListener('ready', (event) => ready.push((event as CustomEvent).detail));
    document.body.appendChild(element);
    await drain();
    expect(loads).toHaveLength(1);

    element.src = SRC_B;
    await drain();

    // A's load never finished; nothing waited for it
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0', 'init 1']);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);
    expect(containers(element)).toHaveLength(1);

    finishLoad(loads.at(-1));
    await drain();
    expect(ready).toEqual([constructed[1]]);
    expect(element.player).toBe(constructed[1]);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('clear during a pending autoplay load, then a new source before teardown ends', async () => {
    const gate = deferred();
    const log: string[] = [];
    const element = makeElement({ src: SRC_A, autoplay: '', ...QUIET });
    element.plugins = () => [recordingPlugin('gate', log, gate.promise)];
    document.body.appendChild(element);
    await drain();
    const mediaA = loads[0];

    element.removeAttribute('src');
    await drain();
    // Destroyed at once, not after the load; its teardown is held by the plugin
    expect(element.player).toBeNull();
    expect(lifecycle).toEqual(['init 0', 'destroy 0']);

    element.src = SRC_B;
    await drain();
    expect(constructed).toHaveLength(1);

    gate.resolve();
    await drain();
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0', 'init 1']);
    expect(containers(element)).toHaveLength(1);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);

    // A never plays; B, built with the latest values, autoplays
    finishLoad(mediaA);
    finishLoad(loads.at(-1));
    await drain();
    const played = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts;
    expect(played).not.toContain(mediaA);
    expect(played).toContain(loads.at(-1));
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('quick rebuilds with media session on keep the newest player\'s lock-screen controls', async () => {
    const handlers = new Map<string, unknown>();
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: {
        metadata: null,
        playbackState: 'none',
        setActionHandler: (action: string, handler: unknown) => handlers.set(action, handler),
        setPositionState: () => {},
      },
    });
    vi.stubGlobal(
      'MediaMetadata',
      class {
        constructor(init: object) {
          Object.assign(this, init);
        }
      }
    );

    try {
      const element = await readyElement({ src: SRC_A, 'data-title': 'One' });
      expect(typeof handlers.get('play')).toBe('function');

      element.src = SRC_B;
      await drain();
      element.src = SRC_C;
      await Promise.resolve();
      element.src = SRC_A;
      element.src = SRC_B;
      await drain();
      finishLoad(loads.at(-1));
      await drain();

      expect(buildsNeverOverlap()).toBe(true);
      expect(element.player).toBe(constructed.at(-1));
      expect(srcOf(loads.at(-1))).toBe(SRC_B);
      expect(typeof handlers.get('play')).toBe('function');
      expect(typeof handlers.get('pause')).toBe('function');
    } finally {
      delete (navigator as unknown as Record<string, unknown>).mediaSession;
      vi.unstubAllGlobals();
    }
  });

  it('unmount during load destroys the player at once and nothing is ready later', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    const events: string[] = [];
    element.addEventListener('ready', () => events.push('ready'));
    element.addEventListener('destroy', () => events.push('destroy'));
    document.body.appendChild(element);
    await drain();

    element.remove();
    await drain();
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0']);
    expect(element.player).toBeNull();
    expect(containers(element)).toHaveLength(0);

    finishLoad(loads[0]);
    await drain();
    expect(events).toEqual(['destroy']);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('extra plugins are present after a rebuild', async () => {
    const log: string[] = [];
    const made: Plugin[] = [];
    const element = makeElement({ src: SRC_A, 'data-title': 'One', ...QUIET });
    element.plugins = () => {
      const plugin = recordingPlugin('extra', log);
      made.push(plugin);
      return [plugin];
    };
    document.body.appendChild(element);
    await drain();
    finishLoad(loads.at(-1));
    await drain();

    element.src = SRC_B;
    await drain();
    finishLoad(loads.at(-1));
    await drain();

    expect(constructed).toHaveLength(2);
    expect(made).toHaveLength(2);
    expect(element.getPlugin('extra')).toBe(made[1]);
    expect(log).toEqual(['init extra', 'destroy extra', 'init extra']);
  });
});

describe('live values', () => {
  it('poster, muted and autoplay update the running player and return to default when removed', async () => {
    const element = await readyElement({ src: SRC_A });
    const player = element.player!;

    element.setAttribute('poster', 'https://example.com/one.jpg');
    element.setAttribute('muted', '');
    element.setAttribute('autoplay', '');
    await drain();
    expect(player.poster).toBe('https://example.com/one.jpg');
    expect(player.muted).toBe(true);
    expect(player.autoplay).toBe(true);

    element.removeAttribute('poster');
    element.removeAttribute('muted');
    element.removeAttribute('autoplay');
    await drain();
    expect(player.poster).toBe('');
    expect(player.muted).toBe(false);
    expect(player.autoplay).toBe(false);
    expect(constructed).toHaveLength(1);
  });

  it('volume is set on the player as it is created, and live after', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    element.volume = 0.3;
    document.body.appendChild(element);
    await drain();
    expect(element.player!.volume).toBe(0.3);

    element.volume = 0.6;
    await drain();
    expect(element.player!.volume).toBe(0.6);
    expect(element.volume).toBe(0.6);
  });

  it('a live value changed during a build is set on the pending player', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    document.body.appendChild(element);
    await drain();
    const player = element.player!;

    element.muted = true;
    element.poster = 'https://example.com/two.jpg';
    await drain();
    expect(player.muted).toBe(true);
    expect(player.poster).toBe('https://example.com/two.jpg');
    expect(constructed).toHaveLength(1);
  });

  it('a setting read at build time does not rebuild the running player', async () => {
    const element = await readyElement({ src: SRC_A });

    element.setAttribute('data-brand-color', '#ff0000');
    element.watermark = { text: 'viewer' };
    await drain();
    expect(constructed).toHaveLength(1);
  });
});

describe('events and methods', () => {
  it('events are non-bubbling CustomEvents with the payload in detail', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    const parent = document.createElement('div');
    parent.appendChild(element);
    document.body.appendChild(parent);
    const heard: CustomEvent[] = [];
    const bubbled: string[] = [];
    for (const name of ['ready', 'volumechange']) {
      element.addEventListener(name, (event) => heard.push(event as CustomEvent));
      parent.addEventListener(name, () => bubbled.push(name));
    }
    await drain();
    finishLoad(loads[0]);
    await drain();

    element.setVolume(0.5);

    // jsdom's media element echoes the change, so volumechange can come twice
    expect(heard[0]!.type).toBe('ready');
    expect(heard[0]!.detail).toBe(element.player);
    expect(heard.length).toBeGreaterThan(1);
    for (const event of heard.slice(1)) {
      expect(event.type).toBe('volumechange');
      expect(event.detail).toEqual({ volume: 0.5, muted: false });
    }
    expect(heard.every((event) => event instanceof CustomEvent && !event.bubbles)).toBe(true);
    expect(bubbled).toEqual([]);
  });

  it('methods act on the player, and do nothing before there is one', async () => {
    const element = makeElement(QUIET);
    document.body.appendChild(element);
    expect(element.player).toBeNull();
    expect(element.getQualities()).toEqual([]);
    expect(element.getCurrentQuality()).toBe(-1);
    expect(element.getState()).toBeUndefined();
    expect(element.paused).toBe(true);
    await expect(element.play()).resolves.toBeUndefined();

    element.src = SRC_A;
    await drain();
    finishLoad(loads[0]);
    await drain();
    element.setPlaybackRate(1.5);
    expect(element.playbackRate).toBe(1.5);
    element.setMuted(true);
    expect(element.muted).toBe(true);
    expect(element.getState()?.playbackRate).toBe(1.5);
  });

  it('load() with the same src set in the same tick loads once', async () => {
    const element = await readyElement({ src: SRC_A });

    void element.load(SRC_B, { autoplay: false });
    element.src = SRC_B;
    await drain();

    expect(playerLoads).toEqual([SRC_A, SRC_B]);
    expect(constructed).toHaveLength(1);
  });

  it('destroy() tears the player down and removes its container', async () => {
    const element = await readyElement({ src: SRC_A });

    await element.destroy();

    expect(element.player).toBeNull();
    expect(containers(element)).toHaveLength(0);
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0']);
  });
});

describe('fullscreen events', () => {
  afterEach(() => {
    delete (document as unknown as Record<string, unknown>).fullscreenElement;
  });

  it('one scarlettfullscreenchange per transition, and no fullscreenchange of its own', async () => {
    const element = await readyElement({ src: SRC_A });
    const container = containers(element)[0]!;
    const own: Event[] = [];
    const native: Event[] = [];
    element.addEventListener('scarlettfullscreenchange', (event) => own.push(event));
    element.addEventListener('fullscreenchange', (event) => native.push(event));

    // jsdom has no fullscreen: stub `document.fullscreenElement` and fire the
    // browser's own bubbling event from the build's div, which core hears on
    // the document
    const sent: Event[] = [];
    const transition = (active: Element | null): void => {
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        get: () => active,
      });
      const event = new Event('fullscreenchange', { bubbles: true, composed: true });
      sent.push(event);
      container.dispatchEvent(event);
    };

    transition(container);
    transition(null);

    expect(own.every((event) => event instanceof CustomEvent && !event.bubbles)).toBe(true);
    expect(own.map((event) => (event as CustomEvent).detail)).toEqual([
      { fullscreen: true },
      { fullscreen: false },
    ]);
    // Only the browser's two events: the element adds none under that name
    expect(native).toEqual(sent);
  });
});

describe('a player destroyed from outside', () => {
  it('drops the build, and a src change builds a new working player', async () => {
    const element = await readyElement({ src: SRC_A });
    const lost = element.player!;
    const seen: unknown[] = [];
    element.addEventListener('destroy', () => seen.push(element.player));

    await lost.destroy();
    await drain();
    expect(element.player).toBeNull();
    expect(containers(element)).toHaveLength(0);
    // The element had already let go when it announced the destroy
    expect(seen).toEqual([null]);

    element.src = SRC_B;
    await drain();
    finishLoad(loads.at(-1));
    await drain();

    expect(constructed).toHaveLength(2);
    expect(element.player).toBe(constructed[1]);
    expect(containers(element)).toHaveLength(1);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);
  });

  it('a live value changed afterwards throws nothing and does not bring the source back', async () => {
    const element = await readyElement({ src: SRC_A });
    const thrown: unknown[] = [];
    const queue = globalThis.queueMicrotask.bind(globalThis);
    vi.stubGlobal('queueMicrotask', (callback: () => void) =>
      queue(() => {
        try {
          callback();
        } catch (error) {
          thrown.push(error);
        }
      })
    );

    try {
      await element.player!.destroy();
      element.muted = true;
      element.poster = 'https://example.com/one.jpg';
      element.volume = 0.2;
      await drain();
    } finally {
      vi.unstubAllGlobals();
    }

    expect(thrown).toEqual([]);
    expect(constructed).toHaveLength(1);
    expect(element.muted).toBe(true);
  });

  it('reconnecting the element builds its source again', async () => {
    const element = await readyElement({ src: SRC_A });
    await element.player!.destroy();

    element.remove();
    await drain();
    document.body.appendChild(element);
    await drain();

    expect(constructed).toHaveLength(2);
    expect(element.player).toBe(constructed[1]);
    expect(srcOf(loads.at(-1))).toBe(SRC_A);
  });

  it('clearing the source and setting it again builds it again', async () => {
    const element = await readyElement({ src: SRC_A });
    await element.player!.destroy();

    element.src = '';
    await drain();
    element.src = SRC_A;
    await drain();

    expect(constructed).toHaveLength(2);
    expect(element.player).toBe(constructed[1]);
  });

  it('after destroy() the next change builds its source again', async () => {
    const element = await readyElement({ src: SRC_A });
    await element.player!.destroy();

    await element.destroy();
    element.muted = true;
    await drain();

    expect(constructed).toHaveLength(2);
    expect(element.player).toBe(constructed[1]);
  });

  it('the next build and destroy() both wait for the lost player to finish', async () => {
    const gate = deferred();
    const log: string[] = [];
    const element = makeElement({ src: SRC_A, ...QUIET });
    element.plugins = () => [recordingPlugin('gate', log, gate.promise)];
    document.body.appendChild(element);
    await drain();
    finishLoad(loads.at(-1));
    await drain();

    void element.player!.destroy();
    element.src = SRC_B;
    await drain();
    expect(constructed).toHaveLength(1);

    let destroyed = false;
    void element.destroy().then(() => {
      destroyed = true;
    });
    // destroy() drops the waiting build: only a later change builds again
    element.muted = true;
    await drain();
    expect(destroyed).toBe(false);

    gate.resolve();
    await drain();
    expect(destroyed).toBe(true);
    expect(lifecycle.indexOf('destroyed 0')).toBeLessThan(lifecycle.indexOf('init 1'));
    expect(containers(element)).toHaveLength(1);
  });

  it('destroyed during init: no ready, no error, and a new source builds', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    const events: string[] = [];
    element.addEventListener('ready', () => events.push('ready'));
    element.addEventListener('error', () => events.push('error'));
    document.body.appendChild(element);
    await drain();

    await element.player!.destroy();
    await drain();
    expect(element.player).toBeNull();
    expect(containers(element)).toHaveLength(0);
    expect(events).toEqual([]);

    element.muted = true;
    await drain();
    expect(constructed).toHaveLength(1);

    element.src = SRC_B;
    await drain();
    expect(element.player).toBe(constructed[1]);
    expect(containers(element)).toHaveLength(1);
  });

  it('a failed build is still retried on the next change', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    element.plugins = () => {
      throw new Error('plugin factory failed');
    };
    document.body.appendChild(element);
    await drain();
    expect(element.player).toBeNull();

    element.plugins = undefined;
    await drain();

    expect(element.player).not.toBeNull();
    expect(containers(element)).toHaveLength(1);
  });
});

describe('the explicit load() marker', () => {
  /**
   * Call `load()` on a ready element and settle it.
   *
   * @param element - The element
   * @param src - The source
   * @param outcome - Whether the media element loads it or fails
   */
  async function explicitLoad(
    element: ScarlettPlayerElement,
    src: string,
    outcome: 'loads' | 'fails' = 'loads'
  ): Promise<void> {
    const pending = element.load(src);
    await drain();
    if (outcome === 'loads') finishLoad(loads.at(-1));
    else loads.at(-1)!.dispatchEvent(new Event('error'));
    await pending;
    await drain();
  }

  it('load(), unload(), then src of the same source loads it', async () => {
    const element = await readyElement({ src: SRC_A });
    await explicitLoad(element, SRC_B);
    await element.unload();

    element.src = SRC_B;
    await drain();

    expect(playerLoads).toEqual([SRC_A, SRC_B, SRC_B]);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);
  });

  it('a failed load(), then src of the same source loads it', async () => {
    const element = await readyElement({ src: SRC_A });
    await explicitLoad(element, SRC_B, 'fails');
    expect(element.getState()?.error).not.toBeNull();

    element.src = SRC_B;
    await drain();

    expect(playerLoads).toEqual([SRC_A, SRC_B, SRC_B]);
  });

  it('load() and unload() in the same tick as the src change: src loads it', async () => {
    const element = await readyElement({ src: SRC_A });

    void element.load(SRC_B);
    void element.unload();
    element.src = SRC_B;
    await drain();

    expect(playerLoads).toEqual([SRC_A, SRC_B, SRC_B]);
  });

  it('src set then load() of it in the same tick loads once', async () => {
    const element = await readyElement({ src: SRC_A });

    element.src = SRC_B;
    void element.load(SRC_B, { autoplay: false });
    await drain();

    expect(playerLoads).toEqual([SRC_A, SRC_B]);
  });
});

describe('nothing queued before destroy() builds after it', () => {
  /**
   * A ready element whose next source change rebuilds, and whose old player's
   * teardown waits for the returned gate.
   *
   * @returns The element and the gate
   */
  async function gatedElement() {
    const gate = deferred();
    const log: string[] = [];
    const element = makeElement({ src: SRC_A, 'data-title': 'One', ...QUIET });
    element.plugins = () => [recordingPlugin('gate', log, gate.promise)];
    document.body.appendChild(element);
    await drain();
    finishLoad(loads.at(-1));
    await drain();
    return { element, gate };
  }

  it('load() then destroy() in the same tick builds nothing', async () => {
    const element = await readyElement({ src: SRC_A });

    void element.load(SRC_B);
    void element.destroy();
    await drain();

    expect(constructed).toHaveLength(1);
    expect(element.player).toBeNull();
    expect(containers(element)).toHaveLength(0);
  });

  it('a change then destroy() in the same tick builds nothing', async () => {
    const element = await readyElement({ src: SRC_A });

    element.muted = true;
    element.src = SRC_B;
    void element.destroy();
    await drain();

    expect(constructed).toHaveLength(1);
    expect(containers(element)).toHaveLength(0);
  });

  it('destroy() right after connecting builds nothing until the next change', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    document.body.appendChild(element);
    void element.destroy();
    await drain();
    expect(constructed).toHaveLength(0);

    element.muted = true;
    await drain();
    expect(constructed).toHaveLength(1);
  });

  it('destroy() while a rebuild waits for the old player cancels the rebuild', async () => {
    const { element, gate } = await gatedElement();
    element.src = SRC_B;
    await drain();
    expect(constructed).toHaveLength(1);

    let destroyed = false;
    void element.destroy().then(() => {
      destroyed = true;
    });
    await drain();
    expect(destroyed).toBe(false);

    gate.resolve();
    await drain();
    expect(destroyed).toBe(true);
    expect(constructed).toHaveLength(1);
    expect(containers(element)).toHaveLength(0);

    element.muted = true;
    await drain();
    expect(constructed).toHaveLength(2);
  });

  it('a change after destroy(), with the old teardown still running, builds once it ends', async () => {
    const { element, gate } = await gatedElement();
    element.src = SRC_B;
    await drain();

    void element.destroy();
    element.muted = true;
    await drain();
    expect(constructed).toHaveLength(1);

    gate.resolve();
    await drain();
    expect(constructed).toHaveLength(2);
    expect(buildsNeverOverlap()).toBe(true);
    expect(containers(element)).toHaveLength(1);
  });

  it('a change made in the same tick after destroy() builds', async () => {
    const element = await readyElement({ src: SRC_A });

    void element.destroy();
    element.src = SRC_B;
    await drain();

    expect(constructed).toHaveLength(2);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);
  });
});

describe('element only', () => {
  it('a DOM move keeps the player', async () => {
    const element = await readyElement({ src: SRC_A });
    const player = element.player;
    const other = document.createElement('section');
    document.body.appendChild(other);

    other.appendChild(element);
    await drain();

    expect(element.player).toBe(player);
    expect(lifecycle).toEqual(['init 0']);
    expect(containers(element)).toHaveLength(1);
  });

  it('same-tick changes build once, with the latest values', async () => {
    const element = makeElement(QUIET);
    document.body.appendChild(element);
    element.src = SRC_A;
    element.setAttribute('data-src', SRC_C);
    element.src = SRC_B;
    element.setAttribute('poster', 'https://example.com/one.jpg');
    element.poster = 'https://example.com/two.jpg';
    element.muted = true;
    await drain();

    expect(constructed).toHaveLength(1);
    expect(srcOf(loads[0])).toBe(SRC_B);
    expect(element.player!.poster).toBe('https://example.com/two.jpg');
    expect(element.player!.muted).toBe(true);
  });

  it('same-tick src changes on a running player load once, the last one', async () => {
    const element = await readyElement({ src: SRC_A });

    element.src = SRC_B;
    element.src = SRC_C;
    await drain();

    expect(playerLoads).toEqual([SRC_A, SRC_C]);
    expect(srcOf(loads.at(-1))).toBe(SRC_C);
    expect(constructed).toHaveLength(1);
  });

  it('plugins set on the line after the upgrade are in the first build', async () => {
    const tag = nextTagName();
    document.body.insertAdjacentHTML('beforeend', `<${tag} src="${SRC_A}" data-controls="false"></${tag}>`);
    const element = document.querySelector(tag) as ScarlettPlayerElement;
    track(element);
    const log: string[] = [];

    // What `import '@scarlett-player/element/define'` does, then the next line
    customElements.define(tag, class extends ScarlettPlayerElement {});
    element.plugins = () => [recordingPlugin('extra', log)];
    await drain();

    expect(constructed).toHaveLength(1);
    expect(log).toEqual(['init extra']);
    expect(element.getPlugin('extra')).not.toBeNull();
  });

  it('a property set before the upgrade is kept', async () => {
    const tag = nextTagName();
    const element = document.createElement(tag) as ScarlettPlayerElement;
    element.setAttribute('data-controls', 'false');
    track(element);
    const log: string[] = [];
    (element as unknown as Record<string, unknown>).plugins = () => [recordingPlugin('extra', log)];
    (element as unknown as Record<string, unknown>).src = SRC_A;
    document.body.appendChild(element);

    customElements.define(tag, class extends ScarlettPlayerElement {});
    await drain();

    expect(element.src).toBe(SRC_A);
    expect(constructed).toHaveLength(1);
    expect(log).toEqual(['init extra']);
  });

  it('observes exactly the attributes the embed parser reads', async () => {
    const { PARSED_ATTRIBUTES } = await import('@scarlett-player/embed/factory');
    expect(ScarlettPlayerElement.observedAttributes).toEqual([...PARSED_ATTRIBUTES]);
  });

  it('is display: block through a rule the host can override', async () => {
    const element = makeElement({ src: SRC_A, ...QUIET });
    document.body.appendChild(element);

    expect(getComputedStyle(element).display).toBe('block');
    expect(element.getAttribute('style')).toBeNull();
  });
});
