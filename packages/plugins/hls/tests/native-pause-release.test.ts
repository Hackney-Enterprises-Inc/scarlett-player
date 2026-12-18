/**
 * Native pause policy (HEI-SCARLETT-68).
 *
 * WebKit keeps refreshing a live playlist and topping up its buffer while the
 * element is paused, and a native source has no buffer controls. With
 * `nativePauseReleaseMs` set, a paused native LIVE source is released after
 * that long (`src` removed, `load()` called) and the next play fetches it again
 * and rejoins the live edge. VOD is never released, and the default (0) changes
 * nothing.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHLSPlugin } from '../src/index';
import * as hlsLoader from '../src/hls-loader';
import { createMockAPI, installMediaStubs, flush, fireVideoError } from './helpers';

const SRC = 'http://example.com/live/stream.m3u8';

describe('native pause release', () => {
  let api: ReturnType<typeof createMockAPI>;
  let state: Record<string, unknown>;
  let listeners: Array<(event: { key: string; value?: unknown }) => void>;
  let seekWrites: number[];

  beforeEach(() => {
    vi.clearAllMocks();
    hlsLoader.resetLoader();
    installMediaStubs();
    vi.spyOn(hlsLoader, 'supportsNativeHLS').mockReturnValue(true);
    vi.spyOn(hlsLoader, 'isHlsJsSupported').mockReturnValue(false);
    vi.spyOn(hlsLoader, 'isHLSSupported').mockReturnValue(true);

    state = { live: false, playing: false, seeking: false, paused: true };
    listeners = [];
    seekWrites = [];
    api = createMockAPI();
    api.getState.mockImplementation((key: string) => state[key]);
    api.setState.mockImplementation((key: string, value: unknown) => {
      state[key] = value;
      listeners.forEach((listener) => listener({ key, value }));
    });
    api.subscribeToState.mockImplementation(
      (listener: (event: { key: string; value?: unknown }) => void) => {
        listeners.push(listener);
        return vi.fn();
      }
    );

    vi.spyOn(console, 'debug').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const getVideo = (): HTMLVideoElement =>
    (api.container as HTMLElement).querySelector('video') as HTMLVideoElement;

  const stubElement = (position: number, end = 60): void => {
    let current = position;
    Object.defineProperty(getVideo(), 'currentTime', {
      get: () => current,
      set: (value: number) => {
        seekWrites.push(value);
        current = value;
      },
      configurable: true,
    });
    Object.defineProperty(getVideo(), 'seekable', {
      value: { length: 1, start: () => 0, end: () => end },
      configurable: true,
    });
  };

  const emits = (name: string) => api.emit.mock.calls.filter(([event]) => event === name);

  /** Load natively and get to "playing". */
  const startPlaying = async (config: Record<string, unknown>, live = true) => {
    const plugin = createHLSPlugin(config);
    await plugin.init(api);
    const promise = plugin.loadSource(SRC);
    promise.catch(() => {});
    await flush();
    if (live) api.setState('live', true);
    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();
    await promise;
    stubElement(40);
    getVideo().dispatchEvent(new Event('play'));
    getVideo().dispatchEvent(new Event('playing'));
    return plugin;
  };

  it('a native live source paused for nativePauseReleaseMs drops its src and rejoins the edge on play', async () => {
    vi.useFakeTimers();
    const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });

    getVideo().dispatchEvent(new Event('pause'));
    await vi.advanceTimersByTimeAsync(29_999);
    expect(getVideo().getAttribute('src')).toBe(SRC);
    await vi.advanceTimersByTimeAsync(2);

    expect(getVideo().getAttribute('src')).toBeNull();
    expect(emits('media:error')).toHaveLength(0);
    expect(emits('error')).toHaveLength(0);
    expect(state.live).toBe(true);

    let srcAtPlay: string | null | undefined;
    (HTMLVideoElement.prototype.play as ReturnType<typeof vi.fn>).mockImplementation(function (
      this: HTMLVideoElement
    ) {
      srcAtPlay = this.getAttribute('src');
      return Promise.resolve();
    });
    void getVideo().play();
    expect(srcAtPlay).toBe(SRC);

    // After metadata, the viewer lands at the sync position (60 - 3)
    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();
    expect(seekWrites).toContain(57);

    await plugin.destroy();
  });

  it('a play before the timer fires keeps the source', async () => {
    vi.useFakeTimers();
    const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });

    getVideo().dispatchEvent(new Event('pause'));
    await vi.advanceTimersByTimeAsync(20_000);
    getVideo().dispatchEvent(new Event('play'));
    getVideo().dispatchEvent(new Event('playing'));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(getVideo().getAttribute('src')).toBe(SRC);

    await plugin.destroy();
  });

  it('is off by default', async () => {
    vi.useFakeTimers();
    const plugin = await startPlaying({});

    getVideo().dispatchEvent(new Event('pause'));
    await vi.advanceTimersByTimeAsync(600_000);
    expect(getVideo().getAttribute('src')).toBe(SRC);

    await plugin.destroy();
  });

  it('never releases a VOD source', async () => {
    vi.useFakeTimers();
    const plugin = await startPlaying({ nativePauseReleaseMs: 30000 }, false);

    getVideo().dispatchEvent(new Event('pause'));
    await vi.advanceTimersByTimeAsync(300_000);
    expect(getVideo().getAttribute('src')).toBe(SRC);

    await plugin.destroy();
  });

  it('a pause of 60 s with release on, then play, is not a stall', async () => {
    vi.useFakeTimers();
    const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });

    getVideo().dispatchEvent(new Event('pause'));
    await vi.advanceTimersByTimeAsync(60_000);
    void getVideo().play();
    getVideo().dispatchEvent(new Event('play'));
    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();
    await vi.advanceTimersByTimeAsync(3000);

    expect(emits('error:reconnecting')).toHaveLength(0);

    await plugin.destroy();
  });

  it('a failed resume hands off to auto-reconnect', async () => {
    vi.useFakeTimers();
    const plugin = await startPlaying({ nativePauseReleaseMs: 30000, loadTimeoutMs: 5000 });

    getVideo().dispatchEvent(new Event('pause'));
    await vi.advanceTimersByTimeAsync(30_001);
    void getVideo().play();
    getVideo().dispatchEvent(new Event('play'));
    // The origin never answers
    await vi.advanceTimersByTimeAsync(5001);

    expect(emits('error:reconnecting')).toHaveLength(1);

    await plugin.destroy();
  });

  /** Every `media:loaded` payload emitted so far. */
  const loads = (): unknown[] => emits('media:loaded').map(([, payload]) => payload);

  const ORDINARY = { src: SRC, type: 'application/x-mpegURL' };
  const MARKED = { ...ORDINARY, reason: 'native-pause-resume' };

  const playStub = (): ReturnType<typeof vi.fn> =>
    HTMLVideoElement.prototype.play as ReturnType<typeof vi.fn>;
  const loadStub = (): ReturnType<typeof vi.fn> =>
    HTMLVideoElement.prototype.load as ReturnType<typeof vi.fn>;

  const metadata = async (): Promise<void> => {
    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();
  };

  /** Pause long enough for the release timer to fire. */
  const releaseByPause = async (): Promise<void> => {
    getVideo().dispatchEvent(new Event('pause'));
    await vi.advanceTimersByTimeAsync(30_001);
    expect(getVideo().getAttribute('src')).toBeNull();
  };

  /** What `video.play()` came to: `resolved`, or the rejection's name. */
  const outcomeOf = (promise: Promise<unknown>): Promise<string> =>
    promise.then(
      () => 'resolved',
      (error: Error) => error.name
    );

  /** Run `act` synchronously inside the first matching state write. */
  const onceOnWrite = (
    match: (event: { key: string; value?: unknown }) => boolean,
    act: () => void
  ): (() => boolean) => {
    let fired = false;
    listeners.push((event) => {
      if (fired || !match(event)) return;
      fired = true;
      act();
    });
    return () => fired;
  };

  /** Run `act` synchronously inside the first emit of `name`. */
  const onceOnEmit = (name: string, act: () => void): (() => boolean) => {
    let fired = false;
    api.emit.mockImplementation((event: string) => {
      if (fired || event !== name) return;
      fired = true;
      act();
    });
    return () => fired;
  };

  describe('the native-pause-resume marker on media:loaded', () => {
    it('marks exactly one load: the one that resumes a timed release', async () => {
      vi.useFakeTimers();
      const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });
      expect(loads()).toEqual([ORDINARY]);
      await releaseByPause();
      api.emit.mockClear();

      void getVideo().play();
      await metadata();
      // A repeated metadata event is not a second load
      await metadata();

      expect(loads()).toStrictEqual([MARKED]);
      await plugin.destroy();
    });

    it('does not mark the recovery of a later playback error', async () => {
      vi.useFakeTimers();
      const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });
      await releaseByPause();
      void getVideo().play();
      await metadata();
      getVideo().dispatchEvent(new Event('playing'));
      api.emit.mockClear();

      fireVideoError(getVideo(), 2, 'blip');
      await vi.advanceTimersByTimeAsync(5000);
      await metadata();

      expect(loads()).toStrictEqual([ORDINARY]);
      await plugin.destroy();
    });

    it('carries the marker from a failed resume through the reconnect', async () => {
      vi.useFakeTimers();
      const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });
      await releaseByPause();
      api.emit.mockClear();

      void getVideo().play();
      api.setState('paused', false);
      fireVideoError(getVideo(), 2, 'origin down');
      await flush();
      expect(emits('error:reconnecting')).toHaveLength(1);
      expect(loads()).toHaveLength(0);

      // The first reconnect fails too; the second one gets the source back
      await vi.advanceTimersByTimeAsync(3000);
      fireVideoError(getVideo(), 2, 'origin still down');
      await flush();
      await vi.advanceTimersByTimeAsync(5000);
      await metadata();

      expect(loads()).toStrictEqual([MARKED]);
      await plugin.destroy();
    });

    it('carries the marker through a paused re-arm to the load the next play makes', async () => {
      vi.useFakeTimers();
      const plugin = createHLSPlugin({ autoStartLoad: false, nativePauseReleaseMs: 30000 });
      await plugin.init(api);
      await plugin.loadSource(SRC);
      api.setState('live', true);
      void getVideo().play();
      await metadata();
      stubElement(40);
      getVideo().dispatchEvent(new Event('playing'));
      await releaseByPause();
      api.emit.mockClear();

      void getVideo().play();
      fireVideoError(getVideo(), 2, 'origin down');
      await flush();
      // The viewer is paused when the reconnect lands, so it only re-arms
      api.setState('paused', true);
      await vi.advanceTimersByTimeAsync(3000);
      expect(emits('error:recovered')).toHaveLength(1);
      expect(getVideo().getAttribute('src')).toBeNull();
      expect(loads()).toHaveLength(0);

      void getVideo().play();
      await metadata();

      expect(loads()).toStrictEqual([MARKED]);
      await plugin.destroy();
    });

    it('forgets the release once reconnect gives up, so a later online load is ordinary', async () => {
      vi.useFakeTimers();
      const plugin = await startPlaying({
        nativePauseReleaseMs: 30000,
        loadTimeoutMs: 1000,
        reconnectWindowMs: 5000,
      });
      await releaseByPause();
      // Without live the reconnect window is finite
      state.live = false;
      api.emit.mockClear();
      void getVideo().play();
      api.setState('paused', false);
      // The origin never answers: the resume and every reconnect time out
      await vi.advanceTimersByTimeAsync(60_000);
      expect(emits('error:reconnect-exhausted')).toHaveLength(1);
      expect(loads()).toHaveLength(0);

      window.dispatchEvent(new Event('online'));
      await flush();
      await metadata();

      expect(loads()).toStrictEqual([ORDINARY]);
      await plugin.destroy();
    });

    it.each(['a new load of the same URL', 'destroy and a new plugin'])(
      'forgets the release after %s',
      async (how) => {
        vi.useFakeTimers();
        let plugin = await startPlaying({ nativePauseReleaseMs: 30000 });
        await releaseByPause();
        api.emit.mockClear();

        if (how.startsWith('destroy')) {
          await plugin.destroy();
          plugin = createHLSPlugin({ nativePauseReleaseMs: 30000 });
          await plugin.init(api);
        }
        void plugin.loadSource(SRC);
        await flush();
        await metadata();

        expect(loads()).toStrictEqual([ORDINARY]);
        await plugin.destroy();
      }
    );
  });

  describe('ordering: a synchronous listener supersedes the resume', () => {
    /** A released live source, with the spies cleared. */
    const released = async () => {
      vi.useFakeTimers();
      const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });
      await releaseByPause();
      api.emit.mockClear();
      playStub().mockClear();
      return plugin;
    };

    /**
     * Start a same-URL replacement load, and note how often the element had
     * been told to `load()` once the replacement had made its own call.
     */
    const replacement = (plugin: ReturnType<typeof createHLSPlugin>) => {
      const record = { outcome: 'pending', loadCalls: 0 };
      const start = (): void => {
        plugin.loadSource(SRC).then(
          () => {
            record.outcome = 'resolved';
          },
          () => {
            record.outcome = 'rejected';
          }
        );
        record.loadCalls = loadStub().mock.calls.length;
      };
      return { record, start };
    };

    /** The replacement is the only thing left, and it finishes cleanly. */
    const expectCleanReplacement = async (record: { outcome: string; loadCalls: number }) => {
      // No stale `src` write: nothing re-ran the element's load algorithm
      expect(loadStub().mock.calls.length).toBe(record.loadCalls);
      expect(getVideo().getAttribute('src')).toBe(SRC);
      await metadata();
      expect(record.outcome).toBe('resolved');
      expect(loads()).toStrictEqual([ORDINARY]);
      expect(state.playbackState).toBe('ready');
      expect(state.buffering).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(getVideo(), 'play')).toBe(false);
      // No stale retry or reconnect left behind
      await vi.advanceTimersByTimeAsync(60_000);
      expect(emits('error:reconnecting')).toHaveLength(0);
      expect(emits('error')).toHaveLength(0);
      expect(loads()).toHaveLength(1);
    };

    it.each([
      ['loading', (e: { key: string; value?: unknown }) => e.key === 'playbackState' && e.value === 'loading'],
      ['buffering', (e: { key: string; value?: unknown }) => e.key === 'buffering' && e.value === true],
    ])('cancels the old play when a load starts from its %s write', async (_name, match) => {
      const plugin = await released();
      const next = replacement(plugin);
      const fired = onceOnWrite(match, next.start);

      const old = outcomeOf(getVideo().play());

      expect(fired()).toBe(true);
      expect(await old).toBe('AbortError');
      expect(playStub()).not.toHaveBeenCalled();
      await expectCleanReplacement(next.record);
      await plugin.destroy();
    });

    it('cancels the old play when its loading write destroys the plugin', async () => {
      const plugin = await released();
      const video = getVideo();
      onceOnWrite(
        (e) => e.key === 'playbackState' && e.value === 'loading',
        () => void plugin.destroy()
      );

      const old = outcomeOf(video.play());

      expect(await old).toBe('AbortError');
      expect(playStub()).not.toHaveBeenCalled();
      expect(video.getAttribute('src')).toBeNull();
      expect(Object.prototype.hasOwnProperty.call(video, 'play')).toBe(false);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(loads()).toHaveLength(0);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('emits nothing for the old load when a load starts from its source write', async () => {
      const plugin = await released();
      const next = replacement(plugin);
      void getVideo().play();
      const fired = onceOnWrite((e) => e.key === 'source', next.start);

      await metadata();

      expect(fired()).toBe(true);
      expect(loads()).toHaveLength(0);
      await expectCleanReplacement(next.record);
      await plugin.destroy();
    });

    it('writes nothing more when a load starts from the resume ready write', async () => {
      const plugin = await released();
      const next = replacement(plugin);
      void getVideo().play();
      const fired = onceOnWrite((e) => e.key === 'playbackState' && e.value === 'ready', next.start);

      await metadata();

      expect(fired()).toBe(true);
      expect(state.playbackState).toBe('loading');
      expect(state.buffering).toBe(true);
      expect(loads()).toStrictEqual([MARKED]);
      api.emit.mockClear();
      await expectCleanReplacement(next.record);
      await plugin.destroy();
    });

    it('gets one ordinary load when the marked load is replaced from its own emit', async () => {
      const plugin = await released();
      const next = replacement(plugin);
      void getVideo().play();
      const fired = onceOnEmit('media:loaded', next.start);

      await metadata();

      expect(fired()).toBe(true);
      expect(loads()).toStrictEqual([MARKED]);
      api.emit.mockClear();
      await expectCleanReplacement(next.record);
      await plugin.destroy();
    });

    /** A timed release whose resume failed, with its reconnect about to land. */
    const reconnecting = async () => {
      const plugin = await released();
      void getVideo().play();
      api.setState('paused', false);
      fireVideoError(getVideo(), 2, 'origin down');
      await flush();
      await vi.advanceTimersByTimeAsync(3000);
      api.emit.mockClear();
      playStub().mockClear();
      return plugin;
    };

    it('stops a marked reconnect at its ready write', async () => {
      const plugin = await reconnecting();
      const next = replacement(plugin);
      const fired = onceOnWrite((e) => e.key === 'playbackState' && e.value === 'ready', next.start);

      await metadata();

      expect(fired()).toBe(true);
      expect(emits('error:recovered')).toHaveLength(0);
      expect(playStub()).not.toHaveBeenCalled();
      expect(state.buffering).toBe(true);
      expect(loads()).toStrictEqual([MARKED]);
      api.emit.mockClear();
      await expectCleanReplacement(next.record);
      await plugin.destroy();
    });

    it('stops a marked reconnect at its error:recovered emit', async () => {
      const plugin = await reconnecting();
      const next = replacement(plugin);
      const fired = onceOnEmit('error:recovered', next.start);

      await metadata();

      expect(fired()).toBe(true);
      expect(playStub()).not.toHaveBeenCalled();
      expect(loads()).toStrictEqual([MARKED]);
      api.emit.mockClear();
      await expectCleanReplacement(next.record);
      await plugin.destroy();
    });

    it('stops an error recovery at its ready write', async () => {
      vi.useFakeTimers();
      const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });
      fireVideoError(getVideo(), 2, 'blip');
      await vi.advanceTimersByTimeAsync(5000);
      api.emit.mockClear();
      playStub().mockClear();
      const next = replacement(plugin);
      const fired = onceOnWrite((e) => e.key === 'playbackState' && e.value === 'ready', next.start);

      await metadata();

      expect(fired()).toBe(true);
      expect(playStub()).not.toHaveBeenCalled();
      expect(state.buffering).toBe(true);
      api.emit.mockClear();
      await expectCleanReplacement(next.record);
      await plugin.destroy();
    });

    it('keeps a newer reconnect attempt marked as running when the older one unwinds', async () => {
      const plugin = await reconnecting();
      expect(plugin.getDiagnostics().isReconnecting).toBe(true);

      // The browser comes back online: a second attempt replaces the first
      window.dispatchEvent(new Event('online'));
      await flush();

      expect(plugin.getDiagnostics().isReconnecting).toBe(true);
      await metadata();
      expect(plugin.getDiagnostics().isReconnecting).toBe(false);
      expect(loads()).toStrictEqual([MARKED]);
      await plugin.destroy();
    });

    /**
     * Run `act` synchronously inside the release's own `load()`: the one made
     * with the source gone.
     */
    const onceOnReleaseLoad = (act: () => void): (() => boolean) => {
      let fired = false;
      loadStub().mockImplementation(() => {
        if (fired || getVideo().getAttribute('src') !== null) return;
        fired = true;
        act();
      });
      return () => fired;
    };

    it('arms nothing over a load started while the timed release reset the element', async () => {
      vi.useFakeTimers();
      const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });
      api.emit.mockClear();
      const next = replacement(plugin);
      const fired = onceOnReleaseLoad(next.start);

      getVideo().dispatchEvent(new Event('pause'));
      await vi.advanceTimersByTimeAsync(30_001);

      expect(fired()).toBe(true);
      expect(Object.prototype.hasOwnProperty.call(getVideo(), 'play')).toBe(false);
      await expectCleanReplacement(next.record);
      await plugin.destroy();
    });

    it('writes nothing for a reconnect whose paused re-arm is replaced while resetting', async () => {
      vi.useFakeTimers();
      const plugin = createHLSPlugin({ autoStartLoad: false, nativePauseReleaseMs: 30000 });
      await plugin.init(api);
      await plugin.loadSource(SRC);
      api.setState('live', true);
      void getVideo().play();
      await metadata();
      stubElement(40);
      getVideo().dispatchEvent(new Event('playing'));
      await releaseByPause();
      void getVideo().play();
      fireVideoError(getVideo(), 2, 'origin down');
      await flush();
      api.setState('paused', true);
      api.emit.mockClear();
      const next = replacement(plugin);
      // The replacement defers too: it fetches nothing and arms its own hook
      let hook: unknown;
      const fired = onceOnReleaseLoad(() => {
        next.start();
        hook = getVideo().play;
      });
      const readyWrites: unknown[] = [];
      listeners.push((event) => {
        if (fired() && event.key === 'playbackState' && event.value === 'ready') {
          readyWrites.push(event);
        }
      });

      await vi.advanceTimersByTimeAsync(3000);
      await flush();

      expect(fired()).toBe(true);
      expect(next.record.outcome).toBe('resolved');
      // The replacement's own `ready`, and none from the stale reconnect
      expect(readyWrites).toHaveLength(1);
      expect(emits('error:recovered')).toHaveLength(0);

      // The replacement's own hook is the one installed, and its tap loads once
      expect(getVideo().play).toBe(hook);
      void getVideo().play();
      expect(getVideo().getAttribute('src')).toBe(SRC);
      await metadata();
      expect(loads()).toStrictEqual([ORDINARY]);
      await plugin.destroy();
    });

    it('leaves no hook or timer when the timed release destroys the plugin', async () => {
      vi.useFakeTimers();
      const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });
      const video = getVideo();
      const fired = onceOnReleaseLoad(() => void plugin.destroy());

      video.dispatchEvent(new Event('pause'));
      await vi.advanceTimersByTimeAsync(30_001);

      expect(fired()).toBe(true);
      expect(Object.prototype.hasOwnProperty.call(video, 'play')).toBe(false);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(vi.getTimerCount()).toBe(0);
    });

    /**
     * A deferred native load whose in-load retry has landed: the site's
     * fire-and-forget resume is one `loadedmetadata` away, and it runs on the
     * element the attachment captured (the videoEl override).
     */
    const retryResumePending = async (): Promise<ReturnType<typeof createHLSPlugin>> => {
      const plugin = createHLSPlugin({ autoStartLoad: false });
      await plugin.init(api);
      await plugin.loadSource(SRC);

      // The tap begins the initial fetch (which carries playAfterRetry) and
      // marks play intent; the first fetch then fails and the backoff retry
      // re-runs the load algorithm on the element
      void getVideo().play();
      getVideo().dispatchEvent(new Event('play'));
      getVideo().dispatchEvent(new Event('waiting'));
      fireVideoError(getVideo(), 4, 'transient 503');
      await vi.advanceTimersByTimeAsync(2_000);
      api.emit.mockClear();
      return plugin;
    };

    it('writes nothing more when a load starts from the refusal playing write', async () => {
      const plugin = await reconnecting();
      playStub().mockRejectedValueOnce(
        new DOMException('Play request was denied', 'NotAllowedError')
      );
      const next = replacement(plugin);
      const fired = onceOnWrite(
        (e) => e.key === 'playing' && e.value === false,
        next.start
      );

      await metadata();
      await flush();

      expect(fired()).toBe(true);
      // The replacement's loading state survives the refused resume: the
      // stale path wrote nothing over it
      expect(state.playbackState).toBe('loading');
      expect(state.buffering).toBe(true);
      expect(state.paused).toBe(false);

      api.emit.mockClear();
      // The helper's own timed release logged before this point; only the
      // replacement's window counts from here
      api.logger.info.mockClear();
      await expectCleanReplacement(next.record);
      // Nothing was armed for the replacement session: past
      // nativePauseReleaseMs the source is still on the element
      expect(getVideo().getAttribute('src')).toBe(SRC);
      expect(
        api.logger.info.mock.calls.filter(([message]) =>
          String(message).includes('releasing it')
        )
      ).toHaveLength(0);
      await plugin.destroy();
    });

    it('leaves no writes or timers when the destroy lands inside the refusal', async () => {
      vi.useFakeTimers();
      const plugin = await retryResumePending();
      let writesAtDestroy = 0;
      const fired = onceOnWrite(
        (e) => e.key === 'playing' && e.value === false,
        () => {
          writesAtDestroy = api.setState.mock.calls.length;
          void plugin.destroy();
        }
      );
      playStub().mockRejectedValueOnce(
        new DOMException('Play request was denied', 'NotAllowedError')
      );

      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();

      expect(fired()).toBe(true);
      // The destroyed plugin left the refusal: only its own teardown writes
      // follow the destroy, none of the abandoned resume's
      const afterDestroy = api.setState.mock.calls
        .slice(writesAtDestroy)
        .map(([key]) => key);
      expect(afterDestroy).not.toContain('paused');
      expect(afterDestroy).not.toContain('playbackState');
      expect(afterDestroy).not.toContain('waiting');
      expect(afterDestroy).not.toContain('buffering');
      await vi.advanceTimersByTimeAsync(60_000);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('writes nothing for the override-element resume when a load starts from its playing write', async () => {
      vi.useFakeTimers();
      const plugin = await retryResumePending();
      const next = replacement(plugin);
      const fired = onceOnWrite(
        (e) => e.key === 'playing' && e.value === false,
        next.start
      );
      playStub().mockRejectedValueOnce(
        new DOMException('Play request was denied', 'NotAllowedError')
      );

      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();

      expect(fired()).toBe(true);
      // The resume ran on the element the attachment captured; the load
      // started from the refusal superseded it, and the abandoned resume
      // wrote nothing after that - no paused bookkeeping for it
      const trigger = api.setState.mock.calls.findIndex(
        ([key, value]) => key === 'playing' && value === false
      );
      expect(trigger).toBeGreaterThanOrEqual(0);
      const afterTrigger = api.setState.mock.calls
        .slice(trigger + 1)
        .map(([key]) => key);
      expect(afterTrigger).not.toContain('paused');

      // What is left is the replacement: it settled, and no release was
      // armed or run for it
      expect(next.record.outcome).toBe('resolved');
      await vi.advanceTimersByTimeAsync(30_001);
      expect(
        api.logger.info.mock.calls.filter(([message]) =>
          String(message).includes('releasing it')
        )
      ).toHaveLength(0);
      await plugin.destroy();
    });

    // Stress pass: every interleaving point against every way of superseding,
    // each on a fresh player, repeated to flush out state left between runs
    it('survives every interleaving point under repeated supersession', async () => {
      const points: Array<{
        name: string;
        arm: (act: () => void) => () => boolean;
      }> = [
        {
          name: 'loading',
          arm: (act) => onceOnWrite((e) => e.key === 'playbackState' && e.value === 'loading', act),
        },
        {
          name: 'buffering',
          arm: (act) => onceOnWrite((e) => e.key === 'buffering' && e.value === true, act),
        },
        { name: 'source', arm: (act) => onceOnWrite((e) => e.key === 'source', act) },
        { name: 'media:loaded', arm: (act) => onceOnEmit('media:loaded', act) },
        {
          name: 'ready',
          arm: (act) => onceOnWrite((e) => e.key === 'playbackState' && e.value === 'ready', act),
        },
      ];
      vi.useFakeTimers();

      for (let round = 0; round < 10; round++) {
        for (const point of points) {
          for (const how of ['load', 'destroy'] as const) {
            const label = `round ${round}, ${point.name}, ${how}`;
            api = createMockAPI();
            state = { live: false, playing: false, seeking: false, paused: true };
            listeners = [];
            api.getState.mockImplementation((key: string) => state[key]);
            api.setState.mockImplementation((key: string, value: unknown) => {
              state[key] = value;
              listeners.forEach((listener) => listener({ key, value }));
            });
            api.subscribeToState.mockImplementation(
              (listener: (event: { key: string; value?: unknown }) => void) => {
                listeners.push(listener);
                return vi.fn();
              }
            );
            const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });
            const video = getVideo();
            await releaseByPause();
            api.emit.mockClear();
            const next = replacement(plugin);
            const fired = point.arm(() => {
              if (how === 'load') next.start();
              else void plugin.destroy();
            });

            void outcomeOf(video.play());
            video.dispatchEvent(new Event('loadedmetadata'));
            await flush();
            expect(fired(), label).toBe(true);

            if (how === 'load') {
              expect(video.getAttribute('src'), label).toBe(SRC);
              video.dispatchEvent(new Event('loadedmetadata'));
              await flush();
              expect(next.record.outcome, label).toBe('resolved');
              expect(loads().at(-1), label).toStrictEqual(ORDINARY);
              expect(state.playbackState, label).toBe('ready');
              expect(state.buffering, label).toBe(false);
              await plugin.destroy();
            }
            expect(Object.prototype.hasOwnProperty.call(video, 'play'), label).toBe(false);
            await vi.advanceTimersByTimeAsync(60_000);
            expect(emits('error:reconnecting'), label).toHaveLength(0);
            expect(vi.getTimerCount(), label).toBe(0);
          }
        }
      }
    });
  });

  it('destroy while released restores the element', async () => {
    vi.useFakeTimers();
    const plugin = await startPlaying({ nativePauseReleaseMs: 30000 });
    const video = getVideo();

    video.dispatchEvent(new Event('pause'));
    await vi.advanceTimersByTimeAsync(30_001);
    expect(Object.prototype.hasOwnProperty.call(video, 'play')).toBe(true);

    await plugin.destroy();
    expect(Object.prototype.hasOwnProperty.call(video, 'play')).toBe(false);
  });
});
