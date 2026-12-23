/**
 * The hook's state values follow the core player's state, not its requests,
 * and an explicit `load()` only stands in for a `src` change made in the same
 * tick. Run on React 18 and on React 19, on the real embed factory and the
 * real core (see harness.tsx for the media stubs).
 *
 * A successful play or pause is the media element's own `playing` / `pause`
 * event, which the native provider writes to state. A feature plugin passed
 * through `plugins` stands in for a provider where the stubs cannot: it writes
 * state keys and emits events the way the providers do.
 */

import { act, createRef, useEffect, useState } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { IPluginAPI, Plugin } from '@scarlett-player/core';
import {
  ScarlettPlayer,
  useScarlettPlayer,
  type ScarlettPlayerProps,
  type ScarlettPlayerRef,
  type UseScarlettPlayerConfig,
  type UseScarlettPlayerResult,
} from '../src/index';
import {
  installHarness,
  removeHarness,
  render,
  settle,
  drain,
  finishLoad,
  srcOf,
  loads,
  playerLoads,
  constructed,
  SRC_A,
  SRC_B,
} from './harness';

/** A source no provider accepts, so a load of it fails within microtasks. */
const SRC_UNPLAYABLE = 'https://example.com/b.unplayable';

let errorSpy: ReturnType<typeof vi.spyOn>;
/** Set by a test that expects the player to log an error. */
let errorsExpected = false;

beforeEach(() => {
  installHarness();
  errorsExpected = false;
  errorSpy = vi.spyOn(console, 'error');
});

afterEach(async () => {
  vi.useRealTimers();
  await removeHarness();
  if (!errorsExpected) expect(errorSpy).not.toHaveBeenCalled();
});

/** Let a test's player log its errors without printing or failing on them. */
function expectErrors(): void {
  errorsExpected = true;
  errorSpy.mockImplementation(() => {});
}

/** The hook's result from the latest render. */
let latest: UseScarlettPlayerResult;

/**
 * A component that renders the hook's container and keeps its result.
 *
 * @param props - The hook's config
 * @returns The container div
 */
function HookPlayer(props: { config: UseScarlettPlayerConfig }) {
  latest = useScarlettPlayer(props.config);
  return <div ref={latest.containerRef} />;
}

/** The plugin API the emitter plugin captured, for the current player. */
let pluginApi: IPluginAPI | null = null;

/** Plugins factory for a plugin that keeps its API. */
const plugins = (): Plugin[] => [
  {
    id: 'emitter',
    name: 'emitter',
    version: '1.0.0',
    type: 'feature',
    init: (api: IPluginAPI) => {
      pluginApi = api;
    },
    destroy: () => {},
  } as unknown as Plugin,
];

/**
 * Emit a core event through the captured plugin API, inside `act()`.
 *
 * @param name - The event
 * @param payload - Its payload
 */
function emit(name: string, payload?: unknown): void {
  const api = pluginApi as unknown as { emit(event: string, value: unknown): void };
  act(() => api.emit(name, payload));
}

/**
 * Write a state key through the captured plugin API, inside `act()`.
 *
 * @param key - The state key
 * @param value - Its value
 */
function write(key: string, value: unknown): void {
  const api = pluginApi as unknown as { setState(name: string, next: unknown): void };
  act(() => api.setState(key, value));
}

/**
 * Dispatch a media element event on the element the player loaded last.
 *
 * @param name - The DOM event
 */
function mediaEvent(name: string): void {
  act(() => void loads.at(-1)!.dispatchEvent(new Event(name)));
}

/**
 * Mount the hook with a source and finish its first load.
 *
 * @param config - Settings besides `src`, `controls` and `plugins`
 * @returns A function that renders again with another config
 */
async function mountHook(config: UseScarlettPlayerConfig = {}) {
  const base = { controls: false, plugins, ...config };
  const rendered = await render(<HookPlayer config={{ src: SRC_A, ...base }} />);
  await settle();
  await finishLoad(loads.at(-1));
  return async (next: UseScarlettPlayerConfig) => {
    await rendered.rerender(<HookPlayer config={{ ...base, ...next }} />);
    await settle();
  };
}

/**
 * Mount `<ScarlettPlayer>` with source A and finish its load.
 *
 * @returns Its ref, and a render with other props that does not wait on timers
 */
async function mountComponent() {
  const ref = createRef<ScarlettPlayerRef>();
  const tree = (props: ScarlettPlayerProps) => (
    <ScarlettPlayer controls={false} {...props} ref={ref} />
  );
  const rendered = await render(tree({ src: SRC_A }));
  await settle();
  await finishLoad(loads.at(-1));
  return {
    api: () => ref.current!,
    rerender: async (props: ScarlettPlayerProps) => {
      await rendered.rerender(tree(props));
      // The controller applies the commit at the end of the tick
      await act(async () => {
        await Promise.resolve();
      });
    },
  };
}

describe('playing and paused follow the player, not the request', () => {
  it('a play() the browser refuses leaves playing false and paused true', async () => {
    expectErrors(); // the native provider logs the refusal
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(() =>
      Promise.reject(new DOMException('refused', 'NotAllowedError'))
    );
    const onPlay = vi.fn();
    await mountHook({ onPlay });

    await act(() => latest.play());
    await settle();

    expect(onPlay).toHaveBeenCalledTimes(1);
    expect([latest.playing, latest.paused]).toEqual([false, true]);
  });

  it('a play request followed by playback:blocked leaves playing false', async () => {
    await mountHook();

    await act(() => latest.play());
    emit('playback:blocked', { reason: 'autoplay' });
    await settle();

    expect([latest.playing, latest.paused]).toEqual([false, true]);
  });

  it('a play that succeeds reports playing, and a pause reports paused', async () => {
    const onPlay = vi.fn();
    const onPause = vi.fn();
    await mountHook({ onPlay, onPause });

    await act(() => latest.play());
    mediaEvent('playing');
    expect([latest.playing, latest.paused]).toEqual([true, false]);
    expect(onPlay).toHaveBeenCalledTimes(1);

    mediaEvent('pause');
    expect([latest.playing, latest.paused]).toEqual([false, true]);
    expect(onPause).toHaveBeenCalledTimes(1);
  });
});

describe('state written without an event', () => {
  it('a src change through load() resets playback state and clears the old error', async () => {
    const rerender = await mountHook();
    mediaEvent('playing');
    write('currentTime', 50);
    emit('playback:timeupdate', { currentTime: 50 });
    write('duration', 200);
    emit('media:loadedmetadata', { duration: 200 });
    write('bufferedAmount', 0.4);
    emit('media:progress', { buffered: 0.4 });
    emit('error', { code: 'MEDIA_ERR', message: 'A failed', fatal: false });
    expect(latest).toMatchObject({ playing: true, currentTime: 50, duration: 200 });
    expect(latest.error).not.toBeNull();

    await rerender({ src: SRC_B });

    expect(constructed).toHaveLength(1);
    expect(srcOf(loads.at(-1)!)).toBe(SRC_B);
    expect(latest).toMatchObject({
      playing: false,
      paused: true,
      currentTime: 0,
      duration: 0,
      bufferedAmount: 0,
      progress: 0,
    });

    await finishLoad(loads.at(-1));
    expect(latest.error).toBeNull();
  });

  it('a seek, a duration change, and volume, mute and fullscreen writes reach the hook', async () => {
    await mountHook();

    act(() => latest.seek(30));
    expect(latest.currentTime).toBe(30);
    write('duration', 90);
    expect(latest.duration).toBe(90);
    write('bufferedAmount', 0.5);
    expect(latest.bufferedAmount).toBe(0.5);
    // As the Chromecast plugin mirrors the receiver: state only
    write('volume', 0.2);
    write('muted', true);
    write('fullscreen', true);
    expect([latest.volume, latest.muted, latest.fullscreen]).toEqual([0.2, true, true]);
  });

  it('a duration that is not a finite number reads as 0', async () => {
    await mountHook();

    write('duration', 90);
    write('duration', Infinity);
    expect(latest.duration).toBe(0);
    write('duration', 90);
    write('duration', NaN);
    expect(latest.duration).toBe(0);
  });

  it('a media:loadedmetadata duration that is not a finite number reads as 0', async () => {
    const onLoadedMetadata = vi.fn();
    await mountHook({ onLoadedMetadata });

    // As the native provider reports a live stream: state, then the event
    for (const duration of [Infinity, NaN]) {
      write('duration', duration);
      emit('media:loadedmetadata', { duration });
      expect([latest.duration, latest.progress]).toEqual([0, 0]);
      // The callback still gets the core payload
      expect(onLoadedMetadata).toHaveBeenLastCalledWith({ duration });
    }
  });
});

describe('an explicit load() stands in for a src change only in its own tick', () => {
  it('load(B), unload(), then src B loads B', async () => {
    const { api, rerender } = await mountComponent();
    // No timer runs from here: only unload() can forget the explicit load
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    act(() => {
      void api().load(SRC_B);
      void api().unload();
    });
    await rerender({ src: SRC_B });

    expect(playerLoads).toEqual([SRC_A, SRC_B, SRC_B]);
  });

  it('a failed load() is forgotten, so the same src loads it', async () => {
    expectErrors(); // no provider for the source
    const { api, rerender } = await mountComponent();
    // No timer runs from here: only the failure can forget the explicit load
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    await act(() => api().load(SRC_UNPLAYABLE));
    await rerender({ src: SRC_UNPLAYABLE });

    expect(playerLoads).toEqual([SRC_A, SRC_UNPLAYABLE, SRC_UNPLAYABLE]);
  });

  it('a later tick does not count: src B after the core player unloaded B loads B', async () => {
    const { api, rerender } = await mountComponent();

    act(() => void api().load(SRC_B));
    await settle();
    await finishLoad(loads.at(-1));
    // Not through the ref: the controller does not see this unload
    await act(() => api().player!.unload());
    await rerender({ src: SRC_B });
    await settle();

    expect(playerLoads).toEqual([SRC_A, SRC_B, SRC_B]);
    expect(srcOf(loads.at(-1)!)).toBe(SRC_B);
  });

  it('a load() that changes no state is still forgotten in a later tick', async () => {
    const { api, rerender } = await mountComponent();
    const load = vi.spyOn(api().player!, 'load').mockResolvedValue();

    await act(() => api().load(SRC_B));
    await settle();
    await rerender({ src: SRC_B });

    expect(load.mock.calls.map(([src]) => src)).toEqual([SRC_B, SRC_B]);
  });

  it('load(B) then src B rendered in a later task loads B once, with its options', async () => {
    const ref = createRef<ScarlettPlayerRef>();
    /** Each `src` once its commit's effects, the player's included, have run. */
    const committed: string[] = [];
    let setSrc!: (src: string) => void;
    function Host() {
      const [src, set] = useState(SRC_A);
      setSrc = set;
      useEffect(() => void committed.push(src), [src]);
      return <ScarlettPlayer controls={false} autoplay src={src} ref={ref} />;
    }
    await render(<Host />);
    await settle();
    await finishLoad(loads.at(-1));
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    play.mockClear();

    // Outside act(), which would flush the render and its effects at once
    const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    environment.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      // From a promise, not an event handler: React renders in a later task
      await Promise.resolve().then(() => {
        void ref.current!.load(SRC_B, { autoplay: false });
        setSrc(SRC_B);
      });
      expect(committed).toEqual([SRC_A]);
      // Any short timer set by that call fires before React gets its turn
      vi.advanceTimersByTime(1);
      vi.useRealTimers();
      for (let task = 0; task < 5; task += 1) await drain();
    } finally {
      environment.IS_REACT_ACT_ENVIRONMENT = true;
    }

    expect(committed).toEqual([SRC_A, SRC_B]);
    expect(playerLoads).toEqual([SRC_A, SRC_B]);
    await finishLoad(loads.at(-1));
    expect(play).not.toHaveBeenCalled();
  });
});
