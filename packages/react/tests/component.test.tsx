/**
 * `<ScarlettPlayer>` on the real embed factory and the real core, run on
 * React 18 and on React 19 (see react-version.test.tsx for the proof).
 *
 * See harness.tsx for the media stubs: a load stays pending until the test
 * finishes it, and `settle()` settles promise chains inside `act()` without
 * waiting on time. `controls={false}` keeps the UI plugin out where a test is
 * not about it; the rules under test live in the hook's controller, not the
 * UI. The only stand-ins beyond the media element are `navigator.mediaSession`
 * and `MediaMetadata` (jsdom has neither) in the media session case, and a
 * plugin that emits core events in the event-prop case.
 */

import { StrictMode, act, createRef, useEffect } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { IPluginAPI, Plugin } from '@scarlett-player/core';
import { PlayerController } from '../src/controller';
import { ScarlettPlayer, type ScarlettPlayerProps, type ScarlettPlayerRef } from '../src/index';
import {
  installHarness,
  removeHarness,
  render,
  settle,
  drain,
  finishLoad,
  containers,
  recordingPlugin,
  deferred,
  srcOf,
  buildsNeverOverlap,
  loads,
  constructed,
  lifecycle,
  playerLoads,
  SRC_A,
  SRC_B,
  SRC_C,
} from './harness';

let errorSpy: ReturnType<typeof vi.spyOn>;
/** Set by a test that expects `console.error` (the factory logs a failed create). */
let errorsExpected = false;

beforeEach(() => {
  installHarness();
  errorsExpected = false;
  errorSpy = vi.spyOn(console, 'error');
});

afterEach(async () => {
  await removeHarness();
  // No test may log an error it does not expect: React's act() and StrictMode
  // warnings included
  if (!errorsExpected) expect(errorSpy).not.toHaveBeenCalled();
});

/** A mounted `<ScarlettPlayer>`. */
interface Mounted {
  /** The `<div>` the component rendered: the host of every build's container. */
  div: () => HTMLElement | null;
  /** The component's ref. */
  ref: { readonly current: ScarlettPlayerRef | null };
  /** Render again with these props (not merged with the earlier ones), then settle. */
  update: (props: ScarlettPlayerProps) => Promise<void>;
  /** Render again with these props, without settling what it starts. */
  rerender: (props: ScarlettPlayerProps) => Promise<void>;
  /** Unmount the component. */
  unmount: () => Promise<void>;
}

/**
 * Render `<ScarlettPlayer controls={false} {...props}>` and let it settle.
 *
 * @param props - Its props
 * @param strict - Wrap it in StrictMode
 * @returns Controls for the mounted component
 */
async function mount(props: ScarlettPlayerProps, strict = false): Promise<Mounted> {
  const ref = createRef<ScarlettPlayerRef>();
  const tree = (next: ScarlettPlayerProps) => {
    const player = <ScarlettPlayer controls={false} {...next} ref={ref} />;
    return strict ? <StrictMode>{player}</StrictMode> : player;
  };
  const rendered = await render(tree(props));
  await settle();
  return {
    div: () => rendered.host.firstElementChild as HTMLElement | null,
    ref,
    update: async (next) => {
      await rendered.rerender(tree(next));
      await settle();
    },
    rerender: (next) => rendered.rerender(tree(next)),
    unmount: rendered.unmount,
  };
}

/**
 * Mount with a source and finish its first load.
 *
 * @param props - Props besides `controls={false}`
 * @returns The mounted component, with a ready player
 */
async function mountReady(props: ScarlettPlayerProps): Promise<Mounted> {
  const mounted = await mount(props);
  await finishLoad(loads.at(-1));
  return mounted;
}

describe('mounting', () => {
  it('StrictMode double mount leaves one player and no console error', async () => {
    const { div } = await mount({ src: SRC_A }, true);

    expect(constructed).toHaveLength(1);
    expect(lifecycle).toEqual(['init 0']);
    expect(containers(div())).toHaveLength(1);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('StrictMode: the player is ready, and unmounting destroys it', async () => {
    const onReady = vi.fn();
    const { ref, unmount } = await mount({ src: SRC_A, onReady }, true);
    await finishLoad(loads.at(-1));
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(ref.current?.player).toBe(constructed[0]);

    await unmount();
    await settle();
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0']);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('renders one plain div, and builds into a new child div', async () => {
    const { div, ref } = await mount({ src: SRC_A, className: 'host', style: { height: 200 } });

    expect(div()!.tagName).toBe('DIV');
    expect(div()!.className).toBe('host');
    expect(div()!.style.height).toBe('200px');
    expect(containers(div())).toHaveLength(1);
    expect(ref.current!.player).toBe(constructed[0]);
    expect(srcOf(loads[0])).toBe(SRC_A);
  });

  it('builds no player until there is a source or playlist', async () => {
    const { div, update } = await mount({});
    expect(constructed).toHaveLength(0);
    expect(containers(div())).toHaveLength(0);

    await update({ playlist: [{ src: SRC_A }, { src: SRC_B }] });
    expect(constructed).toHaveLength(1);
    expect(srcOf(loads[0])).toBe(SRC_A);
  });

  it('clearing the last source tears the player down; setting one again builds a new one', async () => {
    const { div, ref, update } = await mountReady({ src: SRC_A });

    await update({});
    expect(ref.current!.player).toBeNull();
    expect(containers(div())).toHaveLength(0);
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0']);

    await update({ src: SRC_B });
    expect(constructed).toHaveLength(2);
    expect(ref.current!.player).toBe(constructed[1]);
    expect(containers(div())).toHaveLength(1);
  });

  it('each build renders into its own new child div', async () => {
    const { div, update } = await mountReady({ src: SRC_A, title: 'One' });
    const first = containers(div())[0];

    await update({ src: SRC_B, title: 'One' });

    const [second] = containers(div());
    expect(containers(div())).toHaveLength(1);
    expect(second).not.toBe(first);
    expect(first!.isConnected).toBe(false);
  });

  it('a failed build reports onError, leaves no container, and is not retried until the source changes', async () => {
    errorsExpected = true;
    errorSpy.mockImplementation(() => {});
    const failure = new Error('plugin factory failed');
    const onError = vi.fn();
    // Throws in onCreate, before init(): `constructed` stays empty, so the
    // calls to this factory count the builds
    const plugins = vi.fn((): Plugin[] => {
      throw failure;
    });
    const { div, ref, update } = await mount({ src: SRC_A, plugins, onError });

    expect(plugins).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(failure);
    expect(ref.current!.player).toBeNull();
    expect(containers(div())).toHaveLength(0);

    // A re-render for any other reason does not build again
    await update({ src: SRC_A, plugins, onError, poster: 'https://example.com/p.jpg' });
    expect(plugins).toHaveBeenCalledTimes(1);

    await update({ src: SRC_B, onError });
    expect(constructed).toHaveLength(1);
    expect(ref.current!.player).toBe(constructed[0]);
  });
});

describe('the src rule: load() or rebuild', () => {
  it('a src change without per-source settings loads on the same player', async () => {
    const { update } = await mountReady({ src: SRC_A });

    await update({ src: SRC_B });

    expect(constructed).toHaveLength(1);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);
  });

  it('rebuilds when a per-source setting is added with the src change', async () => {
    const { update } = await mountReady({ src: SRC_A });

    await update({ src: SRC_B, title: 'Two' });

    expect(constructed).toHaveLength(2);
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0', 'init 1']);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);
  });

  it('adding a per-source setting alone does not rebuild; the next src change does', async () => {
    const analytics = { beaconUrl: 'https://example.com/beacon' };
    const { update } = await mountReady({ src: SRC_A });

    await update({ src: SRC_A, analytics });
    expect(constructed).toHaveLength(1);

    await update({ src: SRC_B, analytics });
    expect(constructed).toHaveLength(2);
    expect(buildsNeverOverlap()).toBe(true);
  });

  it('rebuilds when the per-source setting was removed one update before the src change', async () => {
    const { update } = await mountReady({ src: SRC_A, title: 'One' });

    await update({ src: SRC_A });
    expect(constructed).toHaveLength(1);

    await update({ src: SRC_B });
    // The running player was built with the title: the build-time config counts
    expect(constructed).toHaveLength(2);
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0', 'init 1']);
  });

  it('A to B before A loads: A is destroyed at once and B is built', async () => {
    const onReady = vi.fn();
    const { div, ref, update } = await mount({ src: SRC_A, onReady });
    expect(loads).toHaveLength(1);

    await update({ src: SRC_B, onReady });

    // A's load never finished; nothing waited for it
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0', 'init 1']);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);
    expect(containers(div())).toHaveLength(1);

    await finishLoad(loads.at(-1));
    expect(onReady.mock.calls).toEqual([[constructed[1]]]);
    expect(ref.current!.player).toBe(constructed[1]);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('clear during a pending autoplay load, then a new source before teardown ends', async () => {
    const gate = deferred();
    const log: string[] = [];
    const plugins = () => [recordingPlugin('gate', log, gate.promise)];
    const { div, ref, update } = await mount({ src: SRC_A, autoplay: true, plugins });
    const mediaA = loads[0];

    await update({ autoplay: true, plugins });
    // Destroyed at once, not after the load; its teardown is held by the plugin
    expect(ref.current!.player).toBeNull();
    expect(lifecycle).toEqual(['init 0', 'destroy 0']);

    await update({ src: SRC_B, autoplay: true, plugins });
    expect(constructed).toHaveLength(1);

    gate.resolve();
    await settle();
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0', 'init 1']);
    expect(containers(div())).toHaveLength(1);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);

    // A never plays; B, built with the latest values, autoplays
    await finishLoad(mediaA);
    await finishLoad(loads.at(-1));
    const played = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts;
    expect(played).not.toContain(mediaA);
    expect(played).toContain(loads.at(-1));
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("quick rebuilds with media session on keep the newest player's lock-screen controls", async () => {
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
      const { ref, update, rerender } = await mountReady({ src: SRC_A, title: 'One' });
      expect(typeof handlers.get('play')).toBe('function');

      // One settled rebuild, then three commits that do not wait for theirs
      await update({ src: SRC_B, title: 'One' });
      await rerender({ src: SRC_C, title: 'One' });
      await rerender({ src: SRC_A, title: 'One' });
      await rerender({ src: SRC_B, title: 'One' });
      await settle();
      await finishLoad(loads.at(-1));

      expect(buildsNeverOverlap()).toBe(true);
      expect(ref.current!.player).toBe(constructed.at(-1));
      expect(srcOf(loads.at(-1))).toBe(SRC_B);
      expect(typeof handlers.get('play')).toBe('function');
      expect(typeof handlers.get('pause')).toBe('function');
    } finally {
      delete (navigator as unknown as Record<string, unknown>).mediaSession;
      vi.unstubAllGlobals();
    }
  });

  it('unmount during load destroys the player at once and nothing is ready later', async () => {
    const events: string[] = [];
    const { div, unmount } = await mount({
      src: SRC_A,
      onReady: () => events.push('ready'),
      onDestroy: () => events.push('destroy'),
    });
    const host = div();

    await unmount();
    await settle();
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0']);
    expect(containers(host)).toHaveLength(0);

    await finishLoad(loads[0]);
    expect(events).toEqual(['destroy']);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('extra plugins are present after a rebuild', async () => {
    const log: string[] = [];
    const made: Plugin[] = [];
    const plugins = () => {
      const plugin = recordingPlugin('extra', log);
      made.push(plugin);
      return [plugin];
    };
    const { ref, update } = await mountReady({ src: SRC_A, title: 'One', plugins });

    await update({ src: SRC_B, title: 'One', plugins });
    await finishLoad(loads.at(-1));

    expect(constructed).toHaveLength(2);
    expect(made).toHaveLength(2);
    expect(ref.current!.getPlugin('extra')).toBe(made[1]);
    expect(log).toEqual(['init extra', 'destroy extra', 'init extra']);
  });
});

describe('live values', () => {
  it('poster, muted and autoplay update the running player and return to default when removed', async () => {
    const { ref, update } = await mountReady({ src: SRC_A });
    const player = ref.current!.player!;

    await update({ src: SRC_A, poster: 'https://example.com/one.jpg', muted: true, autoplay: true });
    expect(player.poster).toBe('https://example.com/one.jpg');
    expect(player.muted).toBe(true);
    expect(player.autoplay).toBe(true);

    await update({ src: SRC_A });
    expect(player.poster).toBe('');
    expect(player.muted).toBe(false);
    expect(player.autoplay).toBe(false);
    expect(constructed).toHaveLength(1);
  });

  it('volume is set on the player as it is created, and live after', async () => {
    const { ref, update } = await mount({ src: SRC_A, volume: 0.3 });
    expect(ref.current!.player!.volume).toBe(0.3);

    await update({ src: SRC_A, volume: 0.6 });
    expect(ref.current!.player!.volume).toBe(0.6);
    expect(ref.current!.volume).toBe(0.6);
  });

  it('a live value changed during a build is set on the pending player', async () => {
    const { ref, update } = await mount({ src: SRC_A });
    const player = ref.current!.player!;

    await update({ src: SRC_A, muted: true, poster: 'https://example.com/two.jpg' });
    expect(player.muted).toBe(true);
    expect(player.poster).toBe('https://example.com/two.jpg');
    expect(constructed).toHaveLength(1);
  });

  it('changes in one render are applied once', async () => {
    const { ref, update } = await mountReady({ src: SRC_A });

    await update({ src: SRC_C, poster: 'https://example.com/one.jpg', muted: true, volume: 0.4 });

    expect(playerLoads).toEqual([SRC_A, SRC_C]);
    expect(constructed).toHaveLength(1);
    expect(ref.current!.player!.poster).toBe('https://example.com/one.jpg');
    expect(ref.current!.player!.muted).toBe(true);
    expect(ref.current!.player!.volume).toBe(0.4);
  });

  it('a setting read at build time, or a new callback, does not rebuild the running player', async () => {
    const { update } = await mountReady({ src: SRC_A });

    await update({ src: SRC_A, brandColor: '#ff0000', watermark: { text: 'viewer' }, onPlay: () => {} });
    await update({ src: SRC_A, brandColor: '#00ff00', watermark: { text: 'viewer' }, onPlay: () => {} });
    expect(constructed).toHaveLength(1);
  });
});

describe('event props', () => {
  it('every event prop fires, with the core payload, and the latest callback is the one called', async () => {
    let api: IPluginAPI | null = null;
    const emitter = {
      id: 'emitter',
      name: 'emitter',
      version: '1.0.0',
      type: 'feature',
      init: (pluginApi: IPluginAPI) => {
        api = pluginApi;
      },
      destroy: () => {},
    } as unknown as Plugin;
    const failure = new Error('boom');

    // [prop, core event, payload, expected arguments]
    const cases = [
      ['onPlay', 'playback:play', undefined, []],
      ['onPause', 'playback:pause', undefined, []],
      ['onSeeking', 'playback:seeking', { time: 3 }, [{ time: 3 }]],
      ['onSeeked', 'playback:seeked', undefined, []],
      ['onTimeUpdate', 'playback:timeupdate', { currentTime: 4 }, [{ currentTime: 4 }]],
      ['onVolumeChange', 'volume:change', { volume: 0.5, muted: false }, [{ volume: 0.5, muted: false }]],
      ['onRateChange', 'playback:ratechange', { rate: 1.5 }, [{ rate: 1.5 }]],
      ['onEnded', 'playback:ended', undefined, []],
      ['onError', 'error', failure, [failure]],
      ['onLoaded', 'media:loaded', { src: SRC_A, type: 'video/mp4' }, [{ src: SRC_A, type: 'video/mp4' }]],
      ['onLoadedMetadata', 'media:loadedmetadata', { duration: 60 }, [{ duration: 60 }]],
      ['onQualityChange', 'quality:change', { quality: '720p', auto: false }, [{ quality: '720p', auto: false }]],
      [
        'onQualityLevels',
        'quality:levels',
        { levels: [{ id: '0', label: '720p' }] },
        [{ levels: [{ id: '0', label: '720p' }] }],
      ],
      ['onFullscreenChange', 'fullscreen:change', { fullscreen: true }, [{ fullscreen: true }]],
    ] as const;

    const stale = Object.fromEntries(cases.map(([prop]) => [prop, vi.fn()]));
    const { update, unmount } = await mount({ src: SRC_A, plugins: () => [emitter], ...stale });
    const onReady = vi.fn();
    const onDestroy = vi.fn();
    const latest = Object.fromEntries(cases.map(([prop]) => [prop, vi.fn()]));
    await update({ src: SRC_A, plugins: () => [emitter], ...latest, onReady, onDestroy });
    await finishLoad(loads.at(-1));
    expect(onReady).toHaveBeenCalledWith(constructed[0]);

    const plugin = api as unknown as { emit(name: string, value: unknown): void };
    for (const [prop, event, payload, expected] of cases) {
      latest[prop]!.mockClear();
      act(() => plugin.emit(event, payload));
      // First call: jsdom's media element echoes a volume change once more
      expect(latest[prop], prop).toHaveBeenNthCalledWith(1, ...expected);
    }
    await settle();

    await unmount();
    await settle();
    expect(onDestroy).toHaveBeenCalledTimes(1);
    // Sixteen props in all, the Vue wrapper's sixteen emits
    expect(cases.length + 2).toBe(16);
    expect(Object.values(stale).every((spy) => spy.mock.calls.length === 0)).toBe(true);
    expect(constructed).toHaveLength(1);
  });
});

describe('ref methods', () => {
  it('do nothing and return defaults before there is a player', async () => {
    const { ref } = await mount({});
    const api = ref.current!;

    expect(api.player).toBeNull();
    expect(api.getQualities()).toEqual([]);
    expect(api.getCurrentQuality()).toBe(-1);
    expect(api.getState()).toBeUndefined();
    expect(api.getPlugin('anything')).toBeNull();
    expect([api.playing, api.paused, api.currentTime, api.duration]).toEqual([false, true, 0, 0]);
    expect([api.volume, api.muted, api.playbackRate, api.bufferedAmount]).toEqual([1, false, 1, 0]);
    expect([api.fullscreen, api.live, api.autoplay]).toEqual([false, false, false]);
    await expect(api.play()).resolves.toBeUndefined();
    await expect(api.load(SRC_A)).resolves.toBeUndefined();
    await expect(api.unload()).resolves.toBeUndefined();
    await expect(api.requestChromecast()).resolves.toBeUndefined();
    await expect(api.destroy()).resolves.toBeUndefined();
    api.pause();
    api.seek(1);
    api.setVolume(0.5);
    api.setMuted(true);
    api.setPoster('');
    api.setPlaybackRate(2);
    api.setQuality(0);
    api.requestAirPlay();
    api.stopCasting();
    api.seekToLive();
    api.registerPlugin(recordingPlugin('x', []));
    await api.requestFullscreen();
    await api.exitFullscreen();
    await api.toggleFullscreen();
    expect(constructed).toHaveLength(0);
  });

  it('act on the player: every method of the Vue component, and the getters read it live', async () => {
    const { ref } = await mountReady({ src: SRC_A });
    const api = ref.current!;
    const player = api.player!;
    expect(player).toBe(constructed[0]);

    const spies = {
      play: vi.spyOn(player, 'play').mockResolvedValue(),
      pause: vi.spyOn(player, 'pause'),
      seek: vi.spyOn(player, 'seek').mockImplementation(() => {}),
      unload: vi.spyOn(player, 'unload').mockResolvedValue(),
      setQuality: vi.spyOn(player, 'setQuality'),
      requestFullscreen: vi.spyOn(player, 'requestFullscreen').mockResolvedValue(),
      exitFullscreen: vi.spyOn(player, 'exitFullscreen').mockResolvedValue(),
      toggleFullscreen: vi.spyOn(player, 'toggleFullscreen').mockResolvedValue(),
      requestAirPlay: vi.spyOn(player, 'requestAirPlay').mockImplementation(() => {}),
      requestChromecast: vi.spyOn(player, 'requestChromecast').mockResolvedValue(),
      stopCasting: vi.spyOn(player, 'stopCasting').mockImplementation(() => {}),
      seekToLive: vi.spyOn(player, 'seekToLive').mockImplementation(() => {}),
    };
    await act(async () => {
      await api.play();
      api.pause();
      api.seek(12);
      await api.unload();
      api.setQuality(-1);
      await api.requestFullscreen();
      await api.exitFullscreen();
      await api.toggleFullscreen();
      api.requestAirPlay();
      await api.requestChromecast();
      api.stopCasting();
      api.seekToLive();
    });
    expect(spies.seek).toHaveBeenCalledWith(12);
    expect(spies.setQuality).toHaveBeenCalledWith(-1);
    for (const [name, spy] of Object.entries(spies)) {
      expect(spy, name).toHaveBeenCalledTimes(1);
    }

    act(() => {
      api.setPlaybackRate(1.5);
      api.setVolume(0.25);
      api.setMuted(true);
      api.setPoster('https://example.com/p.jpg');
    });
    expect(api.playbackRate).toBe(1.5);
    expect(api.volume).toBe(0.25);
    expect(api.muted).toBe(true);
    expect(player.poster).toBe('https://example.com/p.jpg');
    expect(api.getState()?.playbackRate).toBe(1.5);
    expect(api.getQualities()).toEqual([]);
    expect(api.getCurrentQuality()).toBe(-1);
    expect([api.playing, api.paused, api.fullscreen, api.live]).toEqual([
      player.playing,
      player.paused,
      false,
      false,
    ]);
    expect([api.currentTime, api.duration, api.bufferedAmount, api.autoplay]).toEqual([
      player.currentTime,
      player.duration,
      player.bufferedAmount,
      false,
    ]);

    const extra = recordingPlugin('late', []);
    act(() => api.registerPlugin(extra));
    expect(api.getPlugin('late')).toBe(extra);
    await settle();
  });

  it('load() with the same src set in the same render loads once', async () => {
    const { ref, update } = await mountReady({ src: SRC_A });

    act(() => void ref.current!.load(SRC_B, { autoplay: false }));
    await update({ src: SRC_B });

    expect(playerLoads).toEqual([SRC_A, SRC_B]);
    expect(constructed).toHaveLength(1);
  });

  it('destroy() tears the player down; a re-render does not rebuild it, a new source does', async () => {
    const onDestroy = vi.fn();
    const { div, ref, update } = await mountReady({ src: SRC_A, onDestroy });

    await act(() => ref.current!.destroy());
    await settle();
    expect(ref.current!.player).toBeNull();
    expect(containers(div())).toHaveLength(0);
    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0']);
    expect(onDestroy).toHaveBeenCalledTimes(1);

    await update({ src: SRC_A, onDestroy, muted: true });
    expect(constructed).toHaveLength(1);

    await update({ src: SRC_B, onDestroy });
    expect(constructed).toHaveLength(2);
    expect(ref.current!.player).toBe(constructed[1]);
  });

  it('destroy() while a rebuild waits for the old player cancels the rebuild', async () => {
    const gate = deferred();
    const log: string[] = [];
    const plugins = () => [recordingPlugin('gate', log, gate.promise)];
    const { div, ref, update } = await mountReady({ src: SRC_A, title: 'One', plugins });
    await update({ src: SRC_B, title: 'One', plugins });
    expect(constructed).toHaveLength(1);

    let destroyed = false;
    act(() => {
      void ref.current!.destroy().then(() => {
        destroyed = true;
      });
    });
    await settle();
    expect(destroyed).toBe(false);

    gate.resolve();
    await settle();
    expect(destroyed).toBe(true);
    expect(constructed).toHaveLength(1);
    expect(containers(div())).toHaveLength(0);

    await update({ src: SRC_B, title: 'One', plugins, muted: true });
    expect(constructed).toHaveLength(1);
    await update({ src: SRC_C, title: 'One', plugins });
    expect(constructed).toHaveLength(2);
  });

  it('destroy() before the first build cancels it; a new source builds', async () => {
    const ref = createRef<ScarlettPlayerRef>();
    /** Destroys from its own effect, which runs right after the player's. */
    function Host({ src }: { src: string }) {
      useEffect(() => void ref.current!.destroy(), []);
      return <ScarlettPlayer controls={false} src={src} ref={ref} />;
    }
    const rendered = await render(<Host src={SRC_A} />);
    await settle();
    expect(constructed).toHaveLength(0);

    await rendered.rerender(<Host src={SRC_B} />);
    await settle();
    expect(constructed).toHaveLength(1);
    expect(srcOf(loads.at(-1))).toBe(SRC_B);
  });

  it('destroy() while the factory is importing holds through a re-render', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const controller = new PlayerController({
      loading() {},
      player() {},
      ready() {},
      failed() {},
      event() {},
      state() {},
    });
    const settings = {
      embed: { src: SRC_A, controls: false },
      volume: undefined,
      plugins: undefined,
    };

    controller.attach(settings, host, 0);
    await Promise.resolve(); // the first reconcile: the import starts
    void controller.destroy();
    // A re-render before the import resolves
    controller.detach();
    controller.attach(settings, host, 0);
    await drain();
    expect(constructed).toHaveLength(0);

    controller.detach();
    await drain();
  });

  it("StrictMode: a host cleanup that calls destroy() does not stop the remount's build", async () => {
    const ref = createRef<ScarlettPlayerRef>();
    function Host() {
      useEffect(() => {
        const api = ref.current!;
        return () => void api.destroy();
      }, []);
      return <ScarlettPlayer controls={false} src={SRC_A} ref={ref} />;
    }
    await render(
      <StrictMode>
        <Host />
      </StrictMode>
    );
    await settle();

    expect(constructed).toHaveLength(1);
  });

  it('a player destroyed through the core API is dropped, not rebuilt on the next render', async () => {
    const { div, ref, update } = await mountReady({ src: SRC_A });

    await act(() => ref.current!.player!.destroy());
    await settle();
    expect(ref.current!.player).toBeNull();
    expect(containers(div())).toHaveLength(0);

    await update({ src: SRC_A, muted: true });
    expect(constructed).toHaveLength(1);
  });
});
