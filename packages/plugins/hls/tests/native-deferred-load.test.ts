/**
 * Deferred native load (HEI-SCARLETT-68).
 *
 * With `autoStartLoad: false` the native (iOS Safari) pipeline used to set
 * `src` and call `load()` at once, so a page that waits for the viewer's Play
 * still fetched the playlist and segments. Now `loadSource()` resolves with the
 * element untouched, and the first `video.play()` (the UI plays the element
 * directly) sets `src` synchronously, inside the tap, before it plays.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHLSPlugin } from '../src/index';
import * as hlsLoader from '../src/hls-loader';
import { createMockAPI, installMediaStubs, flush, fireVideoError } from './helpers';

const SRC = 'http://example.com/live/stream.m3u8';

describe('deferred native load (autoStartLoad: false)', () => {
  let api: ReturnType<typeof createMockAPI>;
  let state: Record<string, unknown>;
  let listeners: Array<(event: { key: string; value?: unknown }) => void>;

  beforeEach(() => {
    vi.clearAllMocks();
    hlsLoader.resetLoader();
    installMediaStubs();
    vi.spyOn(hlsLoader, 'supportsNativeHLS').mockReturnValue(true);
    vi.spyOn(hlsLoader, 'isHlsJsSupported').mockReturnValue(false);
    vi.spyOn(hlsLoader, 'isHLSSupported').mockReturnValue(true);

    state = { live: false, playing: false, seeking: false, paused: true };
    listeners = [];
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

  const emits = (name: string) => api.emit.mock.calls.filter(([event]) => event === name);

  it('resolves loadSource without setting src, and the first video.play() sets src before playing', async () => {
    vi.useFakeTimers();
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);

    // Resolves with no `loadedmetadata` dispatched
    await plugin.loadSource(SRC);

    const video = getVideo();
    expect(video.getAttribute('src')).toBeNull();
    expect(video.preload).toBe('none');
    expect(state.playbackState).toBe('ready');
    expect(emits('media:loaded')).toHaveLength(0);
    expect(plugin.isNativeHLS()).toBe(true);
    // No `loadTimeoutMs` watchdog (nor anything else) is pending
    expect(vi.getTimerCount()).toBe(0);

    let srcAtPlay: string | null | undefined;
    (HTMLVideoElement.prototype.play as ReturnType<typeof vi.fn>).mockImplementation(function (
      this: HTMLVideoElement
    ) {
      srcAtPlay = this.getAttribute('src');
      return Promise.resolve();
    });
    void video.play();
    expect(srcAtPlay).toBe(SRC);

    await plugin.destroy();
  });

  it('media:loaded waits for real metadata after the first play', async () => {
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);
    await plugin.loadSource(SRC);

    void getVideo().play();
    expect(emits('media:loaded')).toHaveLength(0);

    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();
    expect(emits('media:loaded')).toHaveLength(1);

    await plugin.destroy();
  });

  it('loads normally when autoStartLoad is left on', async () => {
    const plugin = createHLSPlugin();
    await plugin.init(api);
    const promise = plugin.loadSource(SRC);
    await flush();

    expect(getVideo().getAttribute('src')).toBe(SRC);
    expect(getVideo().preload).toBe('metadata');
    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await promise;

    await plugin.destroy();
  });

  it('puts the element back without an own play property once the fetch starts', async () => {
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);
    await plugin.loadSource(SRC);

    const video = getVideo();
    expect(Object.prototype.hasOwnProperty.call(video, 'play')).toBe(true);
    void video.play();
    expect(Object.prototype.hasOwnProperty.call(video, 'play')).toBe(false);

    await plugin.destroy();
  });

  it('destroy before any play restores the element and never fetches', async () => {
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);
    await plugin.loadSource(SRC);
    const video = getVideo();

    await plugin.destroy();
    expect(Object.prototype.hasOwnProperty.call(video, 'play')).toBe(false);
    void video.play();
    expect(video.getAttribute('src')).toBeNull();
  });

  it('a new source before any play does not leave the old one to fetch', async () => {
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);
    await plugin.loadSource(SRC);
    const next = 'http://example.com/live/next.m3u8';
    await plugin.loadSource(next);

    void getVideo().play();
    expect(getVideo().getAttribute('src')).toBe(next);

    await plugin.destroy();
  });

  it('starts the load watchdog at the play, not at loadSource', async () => {
    vi.useFakeTimers();
    const plugin = createHLSPlugin({ autoStartLoad: false, loadTimeoutMs: 5000 });
    await plugin.init(api);
    await plugin.loadSource(SRC);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(emits('error')).toHaveLength(0);

    void getVideo().play();
    await vi.advanceTimersByTimeAsync(4999);
    expect(emits('error')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2);
    const fatals = emits('error').filter(([, payload]) => (payload as any).fatal);
    expect(fatals).toHaveLength(1);
    expect((fatals[0][1] as any).detail.timedOut).toBe(true);

    await plugin.destroy();
  });

  it('a first-load failure on the tap reports a fatal and leaves no unhandled rejection', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const plugin = createHLSPlugin({ autoStartLoad: false, maxNetworkRetries: 0 });
    await plugin.init(api);
    await plugin.loadSource(SRC);

    void getVideo().play();
    fireVideoError(getVideo(), 2, 'Network error');
    await flush();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(emits('error').filter(([, payload]) => (payload as any).fatal)).toHaveLength(1);
    expect(unhandled).not.toHaveBeenCalled();
    process.off('unhandledRejection', unhandled);

    await plugin.destroy();
  });

  it('plays again after an in-load retry, so the tap is not lost', async () => {
    vi.useFakeTimers();
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);
    await plugin.loadSource(SRC);

    const play = HTMLVideoElement.prototype.play as ReturnType<typeof vi.fn>;
    play.mockClear();
    void getVideo().play();
    // The tap's `play` event takes the core state off paused
    api.setState('paused', false);
    expect(play).toHaveBeenCalledTimes(1);

    // One 403 on the first tap: the retry re-runs the load algorithm
    fireVideoError(getVideo(), 4, 'forbidden');
    await vi.advanceTimersByTimeAsync(5000);
    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();

    expect(play).toHaveBeenCalledTimes(2);

    await plugin.destroy();
  });

  it('a play after a reconnect re-armed the source, with no timed release, loads unmarked', async () => {
    vi.useFakeTimers();
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);
    await plugin.loadSource(SRC);
    void getVideo().play();
    api.setState('live', true);
    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();
    Object.defineProperty(getVideo(), 'currentTime', { value: 10, writable: true, configurable: true });
    getVideo().dispatchEvent(new Event('playing'));
    await vi.advanceTimersByTimeAsync(15_000);
    getVideo().dispatchEvent(new Event('pause'));
    await vi.advanceTimersByTimeAsync(3000);
    await flush();
    expect(getVideo().getAttribute('src')).toBeNull();
    api.emit.mockClear();

    void getVideo().play();
    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();

    expect(emits('media:loaded').map(([, payload]) => payload)).toStrictEqual([
      { src: SRC, type: 'application/x-mpegURL' },
    ]);
    await plugin.destroy();
  });

  it('does not arm the old source over a load started while it was attaching', async () => {
    const next = 'http://example.com/live/next.m3u8';
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);
    let replaced = false;
    let second: Promise<void> | undefined;
    listeners.push((event) => {
      // The media-type classifier's reset for the new source, mid-attach
      if (event.key !== 'mediaType' || replaced) return;
      replaced = true;
      second = plugin.loadSource(next);
    });

    const first = plugin.loadSource(SRC).then(
      () => 'resolved',
      (error: Error) => error.message
    );

    expect(await first).toMatch(/HLS load cancelled/);
    await second;
    void getVideo().play();
    expect(getVideo().getAttribute('src')).toBe(next);
    await plugin.destroy();
  });

  it('does not play for the old load when its retried media:loaded is replaced', async () => {
    vi.useFakeTimers();
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);
    await plugin.loadSource(SRC);
    const play = HTMLVideoElement.prototype.play as ReturnType<typeof vi.fn>;
    void getVideo().play();
    api.setState('paused', false);
    fireVideoError(getVideo(), 4, 'forbidden');
    await vi.advanceTimersByTimeAsync(5000);
    play.mockClear();
    let replaced = false;
    api.emit.mockImplementation((event: string) => {
      if (event !== 'media:loaded' || replaced) return;
      replaced = true;
      void plugin.loadSource(SRC);
    });

    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();

    expect(replaced).toBe(true);
    expect(play).not.toHaveBeenCalled();
    await plugin.destroy();
  });

  describe('a wrapper retained above the play hook', () => {
    /**
     * A host element whose own `play` is the spy the hook captures as its
     * prior, with a deferred source loaded and a forwarding wrapper on top.
     */
    const wrapped = async () => {
      const video = document.createElement('video');
      const calls: Array<{ receiver: unknown; args: unknown[]; src: string | null }> = [];
      const result = Promise.resolve();
      const prior = function (this: unknown, ...args: unknown[]): Promise<void> {
        calls.push({ receiver: this, args, src: video.getAttribute('src') });
        return result;
      };
      video.play = prior;
      (api.container as HTMLElement).appendChild(video);

      const plugin = createHLSPlugin({ autoStartLoad: false });
      await plugin.init(api);
      await plugin.loadSource(SRC);

      const hook = video.play as unknown as (...args: unknown[]) => Promise<void>;
      expect(hook).not.toBe(prior);
      const forwarding = function (this: unknown, ...args: unknown[]): Promise<void> {
        return hook.apply(this, args);
      };
      video.play = forwarding;
      return { plugin, video, calls, result, forwarding };
    };

    /** Invoke the retained chain, and require a pure pass-through. */
    const expectPassThrough = (ctx: Awaited<ReturnType<typeof wrapped>>): void => {
      const { video, calls, result, forwarding } = ctx;
      const receiver = { tag: 'distinct receiver' };
      const argument = { tag: 'argument' };
      const loadStub = HTMLVideoElement.prototype.load as ReturnType<typeof vi.fn>;
      const installed = video.play;
      const loadsBefore = loadStub.mock.calls.length;
      const srcBefore = video.getAttribute('src');
      calls.length = 0;
      api.setState.mockClear();

      const returned = (forwarding as (...args: unknown[]) => unknown).apply(receiver, [argument, 2]);

      expect(calls).toHaveLength(1);
      expect(calls[0].receiver).toBe(receiver);
      expect(calls[0].args).toEqual([argument, 2]);
      expect(calls[0].args[0]).toBe(argument);
      expect(returned).toBe(result);
      expect(loadStub.mock.calls.length).toBe(loadsBefore);
      expect(video.getAttribute('src')).toBe(srcBefore);
      expect(api.setState).not.toHaveBeenCalled();
      expect(video.play).toBe(installed);
    };

    it('fetches before the prior once, then only forwards in the same session', async () => {
      const ctx = await wrapped();

      void ctx.video.play();

      expect(ctx.calls).toHaveLength(1);
      expect(ctx.calls[0].src).toBe(SRC);
      expect(ctx.video.play).toBe(ctx.forwarding);

      expectPassThrough(ctx);
      await ctx.plugin.destroy();
    });

    it('only forwards after a new source retired it', async () => {
      const ctx = await wrapped();
      await ctx.plugin.loadSource('http://example.com/live/next.m3u8');

      expectPassThrough(ctx);
      await ctx.plugin.destroy();
    });
  });

  it('a reconnect that lands while paused loads nothing and ends the cycle', async () => {
    vi.useFakeTimers();
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);
    await plugin.loadSource(SRC);

    // Tap, load, play
    void getVideo().play();
    api.setState('live', true);
    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();
    Object.defineProperty(getVideo(), 'currentTime', { value: 10, writable: true, configurable: true });
    getVideo().dispatchEvent(new Event('playing'));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(emits('error:reconnecting').length).toBeGreaterThan(0);

    // The viewer pauses before the attempt lands
    getVideo().dispatchEvent(new Event('pause'));
    await vi.advanceTimersByTimeAsync(3000);
    await flush();

    expect(getVideo().getAttribute('src')).toBeNull();
    expect(emits('error:recovered')).toHaveLength(1);
    expect(state.playbackState).toBe('ready');

    // The next tap loads again
    void getVideo().play();
    expect(getVideo().getAttribute('src')).toBe(SRC);

    await plugin.destroy();
  });

  it('does not attach stale handlers when el.load() synchronously reenters loadSource', async () => {
    const srcA = 'http://example.com/live/source-a.m3u8';
    const srcB = 'http://example.com/live/source-b.m3u8';
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);

    // Play an initial native source so the element carries a `src` attribute
    await plugin.loadSource(SRC);
    const video = getVideo();
    void video.play();
    video.dispatchEvent(new Event('loadedmetadata'));
    await flush();
    expect(video.getAttribute('src')).toBe(SRC);

    let reentered = false;
    let loadB: Promise<void> | undefined;
    (HTMLVideoElement.prototype.load as ReturnType<typeof vi.fn>).mockImplementation(function (
      this: HTMLVideoElement
    ) {
      if (!reentered && this.getAttribute('src') === null) {
        reentered = true;
        loadB = plugin.loadSource(srcB);
      }
    });

    const outcomeA = plugin.loadSource(srcA).then(
      () => 'resolved',
      (error: Error) => error.message
    );

    expect(reentered).toBe(true);
    expect(await outcomeA).toMatch(/HLS load cancelled/);
    await expect(loadB).resolves.toBeUndefined();

    // Deferred B leaves `src` unset until B plays
    expect(video.getAttribute('src')).toBeNull();
    expect(state.playbackState).toBe('ready');

    api.emit.mockClear();
    void video.play();
    expect(video.getAttribute('src')).toBe(srcB);

    // `playing` must fire B's handler once, with no leaked/overwritten handler from A
    video.dispatchEvent(new Event('playing'));
    expect(emits('playback:play')).toHaveLength(1);

    await plugin.destroy();
    api.emit.mockClear();
    api.setState.mockClear();
    video.dispatchEvent(new Event('playing'));
    video.dispatchEvent(new Event('pause'));
    expect(api.emit).not.toHaveBeenCalled();
    expect(api.setState).not.toHaveBeenCalled();
  });

  it('leaves no attached handlers or play hook when el.load() synchronously destroys the plugin', async () => {
    const srcA = 'http://example.com/live/source-a.m3u8';
    const plugin = createHLSPlugin({ autoStartLoad: false });
    await plugin.init(api);

    // Play an initial native source so `deferNativeLoad(srcA)` clears `src` and calls `el.load()`
    await plugin.loadSource(SRC);
    const video = getVideo();
    void video.play();
    video.dispatchEvent(new Event('loadedmetadata'));
    await flush();
    expect(video.getAttribute('src')).toBe(SRC);

    let destroyedInLoad = false;
    let destroyResult: ReturnType<typeof plugin.destroy> | undefined;
    (HTMLVideoElement.prototype.load as ReturnType<typeof vi.fn>).mockImplementation(function (
      this: HTMLVideoElement
    ) {
      if (!destroyedInLoad && this.getAttribute('src') === null) {
        destroyedInLoad = true;
        destroyResult = plugin.destroy();
      }
    });

    const outcomeA = plugin.loadSource(srcA).then(
      () => 'resolved',
      (error: Error) => error.message
    );

    expect(destroyedInLoad).toBe(true);
    expect(await outcomeA).toMatch(/HLS load cancelled/);
    await destroyResult;

    expect(plugin.isNativeHLS()).toBe(false);
    expect(plugin.getDiagnostics().engine).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(video, 'play')).toBe(false);

    api.emit.mockClear();
    api.setState.mockClear();
    void video.play();
    expect(video.getAttribute('src')).toBeNull();
    video.dispatchEvent(new Event('playing'));
    video.dispatchEvent(new Event('pause'));
    expect(api.emit).not.toHaveBeenCalled();
    expect(api.setState).not.toHaveBeenCalled();
  });
});
