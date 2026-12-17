/**
 * Stall recovery loops, post-reload playback sync, reconnect attempt telemetry,
 * and bounded seek/live-watchdog invariants (HEI-SCARLETT-25 & HEI-SCARLETT-93).
 *
 * Uses a de-duplicating state store matching core's StateManager, fake timers,
 * and scripted DOM element event sequences across both native HLS and hls.js.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHLSPlugin } from '../src/index';
import * as hlsLoader from '../src/hls-loader';
import {
  createCapturedHls,
  createMockHlsConstructor,
  createMockAPI,
  installMediaStubs,
  flush,
  fireManifest,
  fireError,
  fireVideoError,
  type CapturedHls,
  type MockPluginAPI,
} from './helpers';

const SRC = 'http://example.com/stream.m3u8';
const SRC_B = 'http://example.com/other.m3u8';

type StateListener = (event: { key: string; value?: unknown }) => void;

/** Wire a mock API's state to a de-duplicating store, as core's StateManager is. */
const wireState = (
  api: MockPluginAPI,
  initial: Record<string, unknown>
): Record<string, unknown> => {
  const state = { ...initial };
  const listeners: StateListener[] = [];
  api.getState.mockImplementation((key: string) => state[key]);
  api.setState.mockImplementation((key: string, value: unknown) => {
    if (state[key] === value) return;
    state[key] = value;
    listeners.forEach((listener) => listener({ key, value }));
  });
  api.subscribeToState.mockImplementation((listener: StateListener) => {
    listeners.push(listener);
    return vi.fn();
  });
  return state;
};

const quiet = (): void => {
  vi.spyOn(console, 'debug').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
};

describe('stall recovery loops and bounded stall invariants', () => {
  let api: MockPluginAPI;
  let state: Record<string, unknown>;
  let position = 0;
  let seekEnd = 60;
  let seekWrites: number[];
  let isVideoSeeking = false;
  let hidden = false;
  let created: CapturedHls[];
  const mockCtor = createMockHlsConstructor();

  beforeEach(() => {
    vi.clearAllMocks();
    hlsLoader.resetLoader();
    installMediaStubs();
    created = [];
    position = 0;
    seekEnd = 60;
    seekWrites = [];
    isVideoSeeking = false;
    hidden = false;

    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => hidden,
    });

    vi.spyOn(hlsLoader, 'supportsNativeHLS').mockReturnValue(true);
    vi.spyOn(hlsLoader, 'isHlsJsSupported').mockReturnValue(false);
    vi.spyOn(hlsLoader, 'isHLSSupported').mockReturnValue(true);
    vi.spyOn(hlsLoader, 'loadHlsJs').mockResolvedValue(mockCtor as never);
    vi.spyOn(hlsLoader, 'getHlsConstructor').mockReturnValue(mockCtor as never);
    vi.spyOn(hlsLoader, 'createHlsInstance').mockImplementation(() => {
      const captured = createCapturedHls();
      created.push(captured);
      return captured.instance as never;
    });

    api = createMockAPI();
    state = wireState(api, {
      live: false,
      playing: false,
      seeking: false,
      paused: false,
      waiting: false,
      buffering: false,
      ended: false,
    });
    quiet();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete (document as { hidden?: boolean }).hidden;
  });

  const useHlsJsOnly = (): void => {
    vi.spyOn(hlsLoader, 'supportsNativeHLS').mockReturnValue(false);
    vi.spyOn(hlsLoader, 'isHlsJsSupported').mockReturnValue(true);
  };

  const useBothPipelines = (): void => {
    vi.spyOn(hlsLoader, 'supportsNativeHLS').mockReturnValue(true);
    vi.spyOn(hlsLoader, 'isHlsJsSupported').mockReturnValue(true);
  };

  const getVideo = (): HTMLVideoElement =>
    (api.container as HTMLElement).querySelector('video') as HTMLVideoElement;

  const stubVideoTimeline = (initialPos: number, initialEnd = 60): void => {
    position = initialPos;
    seekEnd = initialEnd;
    const video = getVideo();
    Object.defineProperty(video, 'currentTime', {
      get: () => position,
      set: (value: number) => {
        seekWrites.push(value);
        position = value;
      },
      configurable: true,
    });
    Object.defineProperty(video, 'seeking', {
      get: () => isVideoSeeking,
      configurable: true,
    });
    Object.defineProperty(video, 'seekable', {
      get: () =>
        seekEnd > 0
          ? { length: 1, start: () => 0, end: () => seekEnd }
          : { length: 0, start: () => 0, end: () => 0 },
      configurable: true,
    });
  };

  const announceDuration = (duration: number): void => {
    Object.defineProperty(getVideo(), 'duration', { value: duration, configurable: true });
    getVideo().dispatchEvent(new Event('durationchange'));
  };

  const emits = (name: string) => api.emit.mock.calls.filter(([event]) => event === name);

  const stalledFatals = () =>
    emits('error').filter(
      ([, payload]) =>
        (payload as { fatal?: boolean; detail?: { stalled?: boolean } })?.fatal === true &&
        (payload as { detail?: { stalled?: boolean } })?.detail?.stalled === true
    );

  const busHandler = (event: string): ((payload?: unknown) => unknown) =>
    api.on.mock.calls.find(([name]) => name === event)?.[1] as (payload?: unknown) => unknown;

  const startNativePlaying = async (
    config: Record<string, unknown>,
    live: boolean,
    at = 40,
    end = 60
  ) => {
    const plugin = createHLSPlugin(config);
    await plugin.init(api);
    const load = plugin.loadSource(SRC);
    load.catch(() => {});
    await flush();
    stubVideoTimeline(at, end);
    if (live) {
      announceDuration(Infinity);
    } else {
      announceDuration(3600);
    }
    getVideo().dispatchEvent(new Event('loadedmetadata'));
    await flush();
    await load;
    seekWrites.length = 0;
    getVideo().dispatchEvent(new Event('play'));
    getVideo().dispatchEvent(new Event('playing'));
    return plugin;
  };

  const startHlsJsPlaying = async (
    config: Record<string, unknown>,
    live: boolean,
    at = 40,
    end = 60
  ) => {
    const plugin = createHLSPlugin(config);
    await plugin.init(api);
    const load = plugin.loadSource(SRC);
    load.catch(() => {});
    await flush();
    stubVideoTimeline(at, end);
    const current = created[created.length - 1]!;
    fireManifest(current);
    if (live) {
      current.handlers['hlsLevelLoaded']?.('hlsLevelLoaded', {
        details: { live: true, fragmentStart: 0, edge: end, totalduration: end, targetduration: 4 },
      });
    }
    await flush();
    await load;
    seekWrites.length = 0;
    getVideo().dispatchEvent(new Event('play'));
    getVideo().dispatchEvent(new Event('playing'));
    return plugin;
  };

  // ---------------------------------------------------------------------------
  // Step 1 (Bug 3 + R2-P3-1): Stall-episode reconnect attempts telemetry
  // ---------------------------------------------------------------------------
  describe('Step 1: stall-episode reconnect attempts across cancelReconnect(true)', () => {
    it.each([
      ['live', true],
      ['VOD', false],
    ])(
      'preserves 2 frozen loadedmetadata reconnect attempts on native %s through ceiling exhaustion',
      async (_label, isLive) => {
        vi.useFakeTimers();
        const plugin = await startNativePlaying({ stallTimeoutMs: 60_000 }, isLive, 40, 60);

        let diagInsideErrorListener: number | null = null;
        api.emit.mockImplementation((event: string, payload?: unknown) => {
          if (
            event === 'error' &&
            (payload as { detail?: { stalled?: boolean } })?.detail?.stalled === true
          ) {
            diagInsideErrorListener = plugin.getDiagnostics().reconnectAttempts;
          }
        });

        if (isLive) {
          // t=4s: nudge arms 60s ceiling (due at t=64s); t=15s: 1st reconnect scheduled
          await vi.advanceTimersByTimeAsync(17_500);
          expect(emits('error:reconnecting')).toHaveLength(1);

          // Settle 1st reload at t=30s while still frozen -> cancelReconnect(true) runs
          await vi.advanceTimersByTimeAsync(12_500);
          getVideo().dispatchEvent(new Event('loadedmetadata'));
          await flush();
          expect(emits('error:recovered')).toHaveLength(1);

          // t=45s (30+15): 2nd reconnect scheduled; settle at t=55s while still frozen
          await vi.advanceTimersByTimeAsync(17_500);
          expect(emits('error:reconnecting')).toHaveLength(2);
          await vi.advanceTimersByTimeAsync(7_500);
          getVideo().dispatchEvent(new Event('loadedmetadata'));
          await flush();
          expect(emits('error:recovered')).toHaveLength(2);

          // t=64s: ceiling fires before a 3rd 15s watchdog cycle (55+15=70s)
          await vi.advanceTimersByTimeAsync(10_000);
        } else {
          // VOD: t=30s stall detected -> 60s ceiling due at t=90s; 1st reconnect scheduled
          await vi.advanceTimersByTimeAsync(33_000);
          expect(emits('error:reconnecting')).toHaveLength(1);
          getVideo().dispatchEvent(new Event('loadedmetadata'));
          await flush();
          expect(emits('error:recovered')).toHaveLength(1);

          // t=63s (33+30): 2nd reconnect scheduled; settle at t=66s
          await vi.advanceTimersByTimeAsync(33_000);
          expect(emits('error:reconnecting')).toHaveLength(2);
          getVideo().dispatchEvent(new Event('loadedmetadata'));
          await flush();
          expect(emits('error:recovered')).toHaveLength(2);

          // t=90s: ceiling fires before a 3rd 30s VOD cycle (66+30=96s)
          await vi.advanceTimersByTimeAsync(25_000);
        }

        const exhausted = emits('error:reconnect-exhausted');
        expect(exhausted).toHaveLength(1);
        expect((exhausted[0]![1] as { attempts: number }).attempts).toBe(2);

        const fatals = stalledFatals();
        expect(fatals).toHaveLength(1);
        expect((fatals[0]![1] as { detail: { attempts: number } }).detail.attempts).toBe(2);

        expect(diagInsideErrorListener).toBe(2);
        expect(plugin.getDiagnostics().reconnectAttempts).toBe(2);

        await plugin.destroy();
      }
    );

    it('preserves stallReconnectAttempts across a ceiling suspend-restart (>10s late timer)', async () => {
      vi.useFakeTimers();
      const plugin = await startNativePlaying({ stallTimeoutMs: 60_000 }, false, 40, 60);

      // 1st reconnect at ~32s, settled at 33s
      await vi.advanceTimersByTimeAsync(33_000);
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();
      expect(plugin.getDiagnostics().reconnectAttempts).toBe(1);

      // 2nd reconnect at ~65s, settled at 66s
      await vi.advanceTimersByTimeAsync(33_000);
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();
      expect(plugin.getDiagnostics().reconnectAttempts).toBe(2);

      // Page is suspended for 10 minutes before the t=90s ceiling timer runs
      vi.setSystemTime(Date.now() + 600_000);
      await vi.advanceTimersByTimeAsync(25_000);
      expect(stalledFatals()).toHaveLength(0);
      expect(plugin.getDiagnostics().reconnectAttempts).toBe(2);

      // One more post-suspend reconnect settles, then the restarted 60s ceiling expires
      await vi.advanceTimersByTimeAsync(33_000);
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();
      expect(plugin.getDiagnostics().reconnectAttempts).toBe(3);

      await vi.advanceTimersByTimeAsync(30_000);
      expect(stalledFatals()).toHaveLength(1);
      expect((stalledFatals()[0]![1] as { detail: { attempts: number } }).detail.attempts).toBe(3);
      expect(plugin.getDiagnostics().reconnectAttempts).toBe(3);

      await plugin.destroy();
    });

    it('reports attempts === 0 when autoReconnect is false', async () => {
      vi.useFakeTimers();
      const plugin = await startNativePlaying(
        { autoReconnect: false, stallTimeoutMs: 40_000 },
        false,
        10,
        60
      );

      await vi.advanceTimersByTimeAsync(71_000);

      const exhausted = emits('error:reconnect-exhausted');
      expect(exhausted).toHaveLength(1);
      expect((exhausted[0]![1] as { attempts: number }).attempts).toBe(0);
      expect(stalledFatals()).toHaveLength(1);
      expect((stalledFatals()[0]![1] as { detail: { attempts: number } }).detail.attempts).toBe(0);
      expect(plugin.getDiagnostics().reconnectAttempts).toBe(0);

      await plugin.destroy();
    });
  });

  // ---------------------------------------------------------------------------
  // Step 2 (Bug 1 + R2-P3-2): Aborted seeking reconciliation & ceiling race
  // ---------------------------------------------------------------------------
  describe('Step 2: reconcile aborted seeking: true and guard onStallCeiling progress', () => {
    it('reconciles aborted nudge seeking on native live reconnect loadedmetadata, rejoins at 117, and plays 140s with 0 fatals or playback:seeked', async () => {
      vi.useFakeTimers();
      const plugin = await startNativePlaying({ stallTimeoutMs: 120_000 }, true, 40, 60);

      // t=4s: nudge seeks to 57; element starts seeking but never finishes before reload
      await vi.advanceTimersByTimeAsync(4_000);
      expect(position).toBe(57);
      isVideoSeeking = true;
      getVideo().dispatchEvent(new Event('seeking'));
      expect(state.seeking).toBe(true);

      // t=15s: reconnect scheduled; t=18s: reload resets video.seeking=false & currentTime=0
      await vi.advanceTimersByTimeAsync(14_000);
      expect(emits('error:reconnecting')).toHaveLength(1);

      isVideoSeeking = false;
      position = 0;
      seekEnd = 120;
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();

      expect(state.seeking).toBe(false);
      expect(position).toBe(117);
      expect(emits('playback:seeked')).toHaveLength(0);

      // Healthy playback advancing +1s/s for 140s past the 120s ceiling
      getVideo().dispatchEvent(new Event('playing'));
      for (let i = 0; i < 140; i++) {
        position += 1;
        seekEnd += 1;
        await vi.advanceTimersByTimeAsync(1_000);
      }

      expect(state.seeking).toBe(false);
      expect(emits('error:reconnecting')).toHaveLength(1);
      expect(stalledFatals()).toHaveLength(0);
      expect(emits('playback:seeked')).toHaveLength(0);

      await plugin.destroy();
    });

    it('reconciles aborted seeking and re-bases stallStartedPosition across recoverNative()', async () => {
      vi.useFakeTimers();
      const plugin = await startNativePlaying(
        { autoReconnect: false, stallTimeoutMs: 40_000, maxMediaRetries: 2 },
        false,
        50,
        300
      );

      // Arm stall ceiling at t=30s (due at t=70s)
      await vi.advanceTimersByTimeAsync(31_000);

      // Aborted seek followed by decode error recovery
      isVideoSeeking = true;
      getVideo().dispatchEvent(new Event('seeking'));
      expect(state.seeking).toBe(true);

      fireVideoError(getVideo(), 3, 'decode hiccup');
      await vi.advanceTimersByTimeAsync(1_500);

      // Reload resets element to 0 with video.seeking=false; recoverNative writes resumePosition=50
      isVideoSeeking = false;
      position = 0;
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();

      expect(state.seeking).toBe(false);
      expect(position).toBe(50);
      expect(emits('playback:seeked')).toHaveLength(0);

      // Stays frozen at 50: 0 -> 50 restore must not count as >0.5s progress
      await vi.advanceTimersByTimeAsync(40_000);
      expect(stalledFatals()).toHaveLength(1);

      await plugin.destroy();
    });

    it('reconciles aborted seeking and re-bases stallStartedPosition on hls.js MANIFEST_PARSED and recoverMediaError playing', async () => {
      vi.useFakeTimers();
      useHlsJsOnly();

      // Part A: hls.js reconnect MANIFEST_PARSED (no loadedmetadata)
      // 20s ceiling expires at t=50s (after reconnect #1 settles at t=33.5s and before
      // the next 30s watchdog hand-off at t=63.5s, when !isReconnecting && !reconnectTimer)
      const pluginA = await startHlsJsPlaying({ stallTimeoutMs: 20_000 }, true, 40, 120);
      await vi.advanceTimersByTimeAsync(31_000); // stall detected, ceiling armed at 40
      expect(emits('error:reconnecting')).toHaveLength(1);

      isVideoSeeking = true;
      getVideo().dispatchEvent(new Event('seeking'));
      expect(state.seeking).toBe(true);

      await vi.advanceTimersByTimeAsync(2_500);
      expect(created).toHaveLength(2);
      // hls.destroy() aborted the seek; new instance parses manifest at MSE position 80
      isVideoSeeking = false;
      position = 80;
      fireManifest(created[1]!);
      await flush();

      expect(state.seeking).toBe(false);
      expect(emits('playback:seeked')).toHaveLength(0);

      // Stays frozen at 80: re-based stallStartedPosition=80 ensures ceiling fires at t=50s
      await vi.advanceTimersByTimeAsync(20_000);
      expect(stalledFatals()).toHaveLength(1);
      await pluginA.destroy();

      // Part B (R2-P3-2): MSE hls.recoverMediaError() -> playing without re-parsed manifest
      created = [];
      api.emit.mockClear();
      state = wireState(api, {
        live: false,
        playing: false,
        seeking: false,
        paused: false,
        waiting: false,
        buffering: false,
        ended: false,
      });

      const pluginB = await startHlsJsPlaying(
        { autoReconnect: false, stallTimeoutMs: 40_000, maxMediaRetries: 2 },
        false,
        40,
        300
      );
      await vi.advanceTimersByTimeAsync(31_000); // ceiling armed with stallStartedPosition=40

      isVideoSeeking = true;
      getVideo().dispatchEvent(new Event('seeking'));
      expect(state.seeking).toBe(true);

      fireError(created[0]!, { type: 'mediaError', details: 'bufferStalledError', fatal: true });
      await vi.advanceTimersByTimeAsync(1_500);
      expect(created[0]!.instance.recoverMediaError).toHaveBeenCalledTimes(1);

      // recoverMediaError aborts seek and jumps MSE currentTime to 85, firing `playing`
      isVideoSeeking = false;
      position = 85;
      getVideo().dispatchEvent(new Event('playing'));

      expect(state.seeking).toBe(false);
      expect(emits('playback:seeked')).toHaveLength(0);

      // Stays frozen at 85: onSeekingReconciled re-based stallStartedPosition to 85
      await vi.advanceTimersByTimeAsync(40_000);
      expect(stalledFatals()).toHaveLength(1);

      await pluginB.destroy();
    });

    it('preserves seeking: true across loadedmetadata and playing while video.seeking === true', async () => {
      const plugin = await startNativePlaying({ autoReconnect: false }, false, 20, 120);

      isVideoSeeking = true;
      getVideo().dispatchEvent(new Event('seeking'));
      expect(state.seeking).toBe(true);

      getVideo().dispatchEvent(new Event('loadedmetadata'));
      getVideo().dispatchEvent(new Event('playing'));

      expect(state.seeking).toBe(true);

      await plugin.destroy();
    });

    it('clears seeking: false when a terminal stuckSeeking ceiling fatal fires', async () => {
      vi.useFakeTimers();
      const plugin = await startNativePlaying({ stallTimeoutMs: 40_000 }, true, 10, 120);

      isVideoSeeking = true;
      getVideo().dispatchEvent(new Event('seeking'));
      expect(state.seeking).toBe(true);

      for (let i = 0; i < 15 && stalledFatals().length === 0; i++) {
        position += 6;
        await vi.advanceTimersByTimeAsync(6_000);
      }

      expect(stalledFatals()).toHaveLength(1);
      expect(state.seeking).toBe(false);

      await plugin.destroy();
    });

    it.each(['nudge', 'rejoin', 'recoverNative', 'attemptReconnect'] as const)(
      'provider currentTime write (%s) without seeked on a frozen stream still fires ceiling fatal',
      async (site) => {
        vi.useFakeTimers();

        if (site === 'nudge') {
          const plugin = await startNativePlaying(
            { autoReconnect: false, stallTimeoutMs: 30_000 },
            true,
            40,
            60
          );
          // t=4s: nudge writes 57 without seeked and arms 30s ceiling
          await vi.advanceTimersByTimeAsync(4_000);
          expect(position).toBe(57);
          await vi.advanceTimersByTimeAsync(31_000);
          expect(stalledFatals()).toHaveLength(1);
          await plugin.destroy();
          return;
        }

        if (site === 'rejoin') {
          // 10s ceiling armed at t=15s -> fires at t=25s (after t=18s rejoin and before
          // the next 15s watchdog cycle at t=33s, when !isReconnecting && !reconnectTimer)
          const plugin = await startNativePlaying({ stallTimeoutMs: 10_000 }, true, 57, 60);
          await vi.advanceTimersByTimeAsync(18_000);
          expect(emits('error:reconnecting')).toHaveLength(1);
          // Reload metadata lands at 0 with empty seekable, then canplay rejoins to 117 without seeked
          position = 0;
          seekEnd = 0;
          getVideo().dispatchEvent(new Event('loadedmetadata'));
          await flush();
          seekEnd = 120;
          getVideo().dispatchEvent(new Event('canplay'));
          expect(position).toBe(117);

          await vi.advanceTimersByTimeAsync(10_000);
          expect(stalledFatals()).toHaveLength(1);
          await plugin.destroy();
          return;
        }

        if (site === 'recoverNative') {
          const plugin = await startNativePlaying(
            { autoReconnect: false, stallTimeoutMs: 35_000, maxMediaRetries: 2 },
            false,
            90,
            300
          );
          await vi.advanceTimersByTimeAsync(31_000); // ceiling armed at 90
          fireVideoError(getVideo(), 3, 'decode error');
          await vi.advanceTimersByTimeAsync(1_500);
          position = 0;
          getVideo().dispatchEvent(new Event('loadedmetadata'));
          await flush();
          expect(position).toBe(90); // written after loadedmetadata without seeked

          await vi.advanceTimersByTimeAsync(35_000);
          expect(stalledFatals()).toHaveLength(1);
          await plugin.destroy();
          return;
        }

        // site === 'attemptReconnect': 20s ceiling armed at t=30s -> fires at t=50s
        // (after t=33s reload and before next 30s VOD hand-off at t=63s)
        const plugin = await startNativePlaying({ stallTimeoutMs: 20_000 }, false, 90, 300);
        await vi.advanceTimersByTimeAsync(33_000); // ceiling armed, reconnect #1 running
        position = 0;
        getVideo().dispatchEvent(new Event('loadedmetadata'));
        await flush();
        expect(position).toBe(90); // written after loadedmetadata without seeked

        await vi.advanceTimersByTimeAsync(20_000);
        expect(stalledFatals()).toHaveLength(1);
        await plugin.destroy();
      }
    );
  });

  // ---------------------------------------------------------------------------
  // Step 3 (Bug 2 + R2-P3-6 / N4): Shared resumePlaybackAfterReload across 5 sites
  // ---------------------------------------------------------------------------
  describe('Step 3: post-reload rejected play() reconciliation across all 5 sites', () => {
    const buildRejection = (kind: 'NotAllowedError' | 'GenericError'): Error =>
      kind === 'NotAllowedError'
        ? new DOMException('Play request was denied', 'NotAllowedError')
        : new Error('Interrupted by low-power suspension');

    it.each([
      ['attemptReconnect', 'NotAllowedError'],
      ['attemptReconnect', 'GenericError'],
      ['recoverNative', 'NotAllowedError'],
      ['recoverNative', 'GenericError'],
      ['switchToNative', 'NotAllowedError'],
      ['switchToNative', 'GenericError'],
      ['switchToHlsJs', 'NotAllowedError'],
      ['switchToHlsJs', 'GenericError'],
      ['playAfterRetry', 'NotAllowedError'],
      ['playAfterRetry', 'GenericError'],
    ] as const)(
      'syncs store without playback:blocked or playback:pause on %s (%s)',
      async (site, errorKind) => {
        vi.useFakeTimers();

        if (site === 'attemptReconnect') {
          const plugin = await startNativePlaying({ maxNetworkRetries: 0 }, true, 40, 60);
          getVideo().dispatchEvent(new Event('waiting'));
          expect(state.waiting).toBe(true);
          expect(state.buffering).toBe(true);

          fireVideoError(getVideo(), 2, 'network drop');
          await vi.advanceTimersByTimeAsync(2_500);
          api.emit.mockClear();

          vi.spyOn(getVideo(), 'play').mockRejectedValueOnce(buildRejection(errorKind));
          getVideo().dispatchEvent(new Event('loadedmetadata'));
          await flush();

          expect(emits('playback:blocked')).toHaveLength(0);
          expect(emits('playback:pause')).toHaveLength(0);
          expect(state.playing).toBe(false);
          expect(state.paused).toBe(true);
          expect(state.playbackState).toBe('paused');
          expect(state.waiting).toBe(false);
          expect(state.buffering).toBe(false);

          await plugin.destroy();
          return;
        }

        if (site === 'recoverNative') {
          const plugin = await startNativePlaying(
            { autoReconnect: false, maxMediaRetries: 2 },
            false,
            30,
            120
          );
          getVideo().dispatchEvent(new Event('waiting'));
          fireVideoError(getVideo(), 3, 'decode error');
          await vi.advanceTimersByTimeAsync(1_500);
          api.emit.mockClear();

          vi.spyOn(getVideo(), 'play').mockRejectedValueOnce(buildRejection(errorKind));
          getVideo().dispatchEvent(new Event('loadedmetadata'));
          await flush();

          expect(emits('playback:blocked')).toHaveLength(0);
          expect(emits('playback:pause')).toHaveLength(0);
          expect(state.playing).toBe(false);
          expect(state.paused).toBe(true);
          expect(state.playbackState).toBe('paused');
          expect(state.waiting).toBe(false);
          expect(state.buffering).toBe(false);

          await plugin.destroy();
          return;
        }

        if (site === 'switchToNative') {
          useBothPipelines();
          const plugin = await startHlsJsPlaying({}, false, 25, 120);
          getVideo().dispatchEvent(new Event('waiting'));
          api.emit.mockClear();

          vi.spyOn(getVideo(), 'play').mockRejectedValueOnce(buildRejection(errorKind));
          const switching = plugin.switchToNative();
          await flush();
          getVideo().dispatchEvent(new Event('loadedmetadata'));
          await switching;

          expect(emits('playback:blocked')).toHaveLength(0);
          expect(emits('playback:pause')).toHaveLength(0);
          expect(state.playing).toBe(false);
          expect(state.paused).toBe(true);
          expect(state.playbackState).toBe('paused');
          expect(state.waiting).toBe(false);
          expect(state.buffering).toBe(false);

          await plugin.destroy();
          return;
        }

        if (site === 'switchToHlsJs') {
          useBothPipelines();
          state.airplayActive = true;
          const plugin = await startNativePlaying({}, false, 25, 120);
          getVideo().dispatchEvent(new Event('waiting'));
          state.airplayActive = false;
          api.emit.mockClear();

          vi.spyOn(getVideo(), 'play').mockRejectedValueOnce(buildRejection(errorKind));
          const switching = plugin.switchToHlsJs();
          await flush();
          fireManifest(created[created.length - 1]!);
          await switching;

          expect(emits('playback:blocked')).toHaveLength(0);
          expect(emits('playback:pause')).toHaveLength(0);
          expect(state.playing).toBe(false);
          expect(state.paused).toBe(true);
          expect(state.playbackState).toBe('paused');
          expect(state.waiting).toBe(false);
          expect(state.buffering).toBe(false);

          await plugin.destroy();
          return;
        }

        // site === 'playAfterRetry' (!stallCountable -> playbackState: 'ready', non-blocking metadata)
        const plugin = createHLSPlugin({ autoStartLoad: false });
        await plugin.init(api);
        await plugin.loadSource(SRC);

        // Initial tap begins native fetch and marks play intent (paused: false)
        void getVideo().play();
        getVideo().dispatchEvent(new Event('play'));
        getVideo().dispatchEvent(new Event('waiting'));
        expect(state.paused).toBe(false);
        expect(state.waiting).toBe(true);

        // First fetch fails -> retry scheduled
        fireVideoError(getVideo(), 4, 'transient 503');
        await vi.advanceTimersByTimeAsync(2_000);
        api.emit.mockClear();

        let rejectRetryPlay!: (err: Error) => void;
        vi.spyOn(getVideo(), 'play').mockImplementationOnce(
          () =>
            new Promise<void>((_resolve, reject) => {
              rejectRetryPlay = reject;
            })
        );

        // loadedmetadata settles fire-and-forget without waiting on play() (R2-P3-6 / N4)
        getVideo().dispatchEvent(new Event('loadedmetadata'));
        await flush();
        expect(emits('media:loaded')).toHaveLength(1);

        rejectRetryPlay(buildRejection(errorKind));
        await flush();

        expect(emits('playback:blocked')).toHaveLength(0);
        expect(emits('playback:pause')).toHaveLength(0);
        expect(state.playing).toBe(false);
        expect(state.paused).toBe(true);
        expect(state.playbackState).toBe('ready');
        expect(state.waiting).toBe(false);
        expect(state.buffering).toBe(false);

        await plugin.destroy();
      }
    );

    it('freezes watchdog and ceiling for 180s with 0 further reconnects and 0 fatals when attemptReconnect play() is refused', async () => {
      vi.useFakeTimers();
      const plugin = await startNativePlaying({ stallTimeoutMs: 60_000 }, true, 40, 60);

      // Stall triggers reconnect #1 at t=15s
      await vi.advanceTimersByTimeAsync(18_000);
      expect(emits('error:reconnecting')).toHaveLength(1);

      vi.spyOn(getVideo(), 'play').mockRejectedValueOnce(
        new DOMException('Autoplay refused', 'NotAllowedError')
      );
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();

      expect(state.paused).toBe(true);
      expect(state.playing).toBe(false);

      // Sit idle for 180s (3x ceiling): paused state must freeze both watchdog and ceiling
      await vi.advanceTimersByTimeAsync(180_000);

      expect(emits('error:reconnecting')).toHaveLength(1);
      expect(emits('error').filter(([, p]) => (p as { fatal?: boolean }).fatal)).toHaveLength(0);

      await plugin.destroy();
    });

    it('does not clobber playing state on a concurrent tap (video.paused === false) and ignores a superseded loadSession', async () => {
      vi.useFakeTimers();
      const plugin = await startNativePlaying({ maxNetworkRetries: 0 }, false, 20, 120);

      // Part A: concurrent viewer tap succeeds before rejected reload play settles
      fireVideoError(getVideo(), 2, 'drop');
      await vi.advanceTimersByTimeAsync(2_500);

      let rejectReloadPlay!: (err: Error) => void;
      vi.spyOn(getVideo(), 'play').mockImplementationOnce(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectReloadPlay = reject;
          })
      );

      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();

      // Viewer taps concurrently: element is now playing (video.paused === false)
      Object.defineProperty(getVideo(), 'paused', { value: false, configurable: true });
      getVideo().dispatchEvent(new Event('play'));
      getVideo().dispatchEvent(new Event('playing'));
      expect(state.playing).toBe(true);
      expect(state.paused).toBe(false);

      rejectReloadPlay(new DOMException('interrupted by new play', 'AbortError'));
      await flush();

      expect(state.playing).toBe(true);
      expect(state.paused).toBe(false);
      expect(state.playbackState).toBe('playing');

      // Part B: superseded loadSession is ignored when rejection settles late
      Object.defineProperty(getVideo(), 'paused', { value: true, configurable: true });
      fireVideoError(getVideo(), 2, 'drop 2');
      await vi.advanceTimersByTimeAsync(2_500);

      let rejectStalePlay!: (err: Error) => void;
      vi.spyOn(getVideo(), 'play').mockImplementationOnce(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectStalePlay = reject;
          })
      );
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();

      // Load a new source before rejectStalePlay settles
      const loadB = plugin.loadSource(SRC_B);
      await flush();
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await loadB;
      getVideo().dispatchEvent(new Event('play'));
      getVideo().dispatchEvent(new Event('playing'));
      expect(state.playing).toBe(true);
      expect(state.paused).toBe(false);

      rejectStalePlay(new DOMException('stale rejection', 'NotAllowedError'));
      await flush();

      expect(state.playing).toBe(true);
      expect(state.paused).toBe(false);

      await plugin.destroy();
    });

    it('maintains recoverNative paused vs unpaused parity and restores watchdog across switchToNative / switchToHlsJs under de-duplicating store', async () => {
      vi.useFakeTimers();

      // 1. recoverNative while paused: does not call play(), re-arms pause release
      const pausedPlugin = await startNativePlaying(
        { autoReconnect: false, maxMediaRetries: 2, nativePauseReleaseMs: 30_000 },
        true,
        40,
        60
      );
      getVideo().dispatchEvent(new Event('pause'));
      expect(state.paused).toBe(true);

      const playSpy = vi.spyOn(getVideo(), 'play');
      playSpy.mockClear();

      fireVideoError(getVideo(), 3, 'decode while paused');
      await vi.advanceTimersByTimeAsync(1_500);
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();

      expect(playSpy).not.toHaveBeenCalled();
      expect(state.paused).toBe(true);
      await vi.advanceTimersByTimeAsync(30_001);
      expect(getVideo().getAttribute('src')).toBeNull();
      await pausedPlugin.destroy();

      // 2. recoverNative while unpaused: calls play() and restores stall watchdog
      api.emit.mockClear();
      state = wireState(api, {
        live: false,
        playing: false,
        seeking: false,
        paused: false,
        waiting: false,
        buffering: false,
        ended: false,
      });
      const unpausedPlugin = await startNativePlaying({ maxMediaRetries: 2 }, false, 30, 120);
      fireVideoError(getVideo(), 3, 'decode while playing');
      await vi.advanceTimersByTimeAsync(1_500);
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();

      // Frozen after recoverNative (no new `playing` state transition under wireState): watchdog catches stall
      await vi.advanceTimersByTimeAsync(31_000);
      expect(emits('error:reconnecting')).toHaveLength(1);
      await unpausedPlugin.destroy();

      // 3. switchToNative & switchToHlsJs restore watchdog when wasPlaying under de-duplicating store
      useBothPipelines();
      created = [];
      api.emit.mockClear();
      state = wireState(api, {
        live: false,
        playing: false,
        seeking: false,
        paused: false,
        waiting: false,
        buffering: false,
        ended: false,
      });
      const switchPlugin = await startHlsJsPlaying({}, false, 20, 120);
      expect(state.playing).toBe(true);

      const toNative = switchPlugin.switchToNative();
      await flush();
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await toNative;

      // Frozen on native without firing another `playing` event: restored watchdog catches it
      await vi.advanceTimersByTimeAsync(31_000);
      expect(emits('error:reconnecting')).toHaveLength(1);

      // Settle reconnect or switch straight back to hls.js while playing
      api.emit.mockClear();
      const toHlsJs = switchPlugin.switchToHlsJs();
      await flush();
      fireManifest(created[created.length - 1]!);
      await toHlsJs;

      await vi.advanceTimersByTimeAsync(31_000);
      expect(emits('error:reconnecting')).toHaveLength(1);

      await switchPlugin.destroy();
    });
  });

  // ---------------------------------------------------------------------------
  // Step 4 (93-1, 93-2a, 93-2b + R2-P3-4/N2 + R2-P3-5/N3)
  // ---------------------------------------------------------------------------
  describe('Step 4: late-seek ceiling grace, rejoin providerSeekActive, and bounded seek-only resets', () => {
    it('93-1: grants one-shot ~1s grace for a forward seek at 69.8s + 1s/s playback, fires fatal in ~1s on frozen late seeks, and resets grace on suspend-restart', async () => {
      vi.useFakeTimers();

      // Case A: healthy seek at 69.8s (200ms before 70s ceiling) + 1s/s playback -> 0 fatals
      const healthy = await startNativePlaying(
        { autoReconnect: false, stallTimeoutMs: 40_000 },
        false,
        10,
        300
      );
      await vi.advanceTimersByTimeAsync(69_800); // handoff at 30s, ceiling due at 70.0s
      getVideo().dispatchEvent(new Event('seeking'));
      position = 100;
      getVideo().dispatchEvent(new Event('seeked'));

      // Advance in 200ms steps (+0.2s/200ms = 1s/s) across 70.0s and 70.8s
      for (let step = 0; step < 15; step++) {
        await vi.advanceTimersByTimeAsync(200);
        position += 0.2;
      }
      for (let s = 0; s < 60; s++) {
        await vi.advanceTimersByTimeAsync(1_000);
        position += 1;
      }
      expect(stalledFatals()).toHaveLength(0);
      await healthy.destroy();

      // Case B: frozen late seeks -> grace is one-shot, fatal fires in ~1s
      api.emit.mockClear();
      state = wireState(api, {
        live: false,
        playing: false,
        seeking: false,
        paused: false,
        waiting: false,
        buffering: false,
        ended: false,
      });
      const frozen = await startNativePlaying(
        { autoReconnect: false, stallTimeoutMs: 40_000 },
        false,
        10,
        300
      );
      await vi.advanceTimersByTimeAsync(69_800);
      getVideo().dispatchEvent(new Event('seeking'));
      position = 100;
      getVideo().dispatchEvent(new Event('seeked'));

      // At 70.0s, one-shot grace defers fatal for ~800ms
      await vi.advanceTimersByTimeAsync(200);
      expect(stalledFatals()).toHaveLength(0);

      // A second frozen seek at 70.5s cannot re-extend the one-shot grace
      await vi.advanceTimersByTimeAsync(500);
      getVideo().dispatchEvent(new Event('seeking'));
      position = 150;
      getVideo().dispatchEvent(new Event('seeked'));

      await vi.advanceTimersByTimeAsync(400); // 70.9s (~1.1s after 69.8s)
      expect(stalledFatals()).toHaveLength(1);
      await frozen.destroy();

      // Case C: suspend-restart resets one-shot grace for the fresh window
      api.emit.mockClear();
      state = wireState(api, {
        live: false,
        playing: false,
        seeking: false,
        paused: false,
        waiting: false,
        buffering: false,
        ended: false,
      });
      const suspended = await startNativePlaying(
        { autoReconnect: false, stallTimeoutMs: 40_000 },
        false,
        10,
        300
      );
      await vi.advanceTimersByTimeAsync(69_800);
      getVideo().dispatchEvent(new Event('seeking'));
      position = 100;
      getVideo().dispatchEvent(new Event('seeked'));
      await vi.advanceTimersByTimeAsync(200); // uses grace at 70.0s, due at 70.8s
      expect(stalledFatals()).toHaveLength(0);

      // Suspend page for 10 minutes before 70.8s fires -> restarts 40s ceiling and resets grace
      vi.setSystemTime(Date.now() + 600_000);
      await vi.advanceTimersByTimeAsync(800);
      expect(stalledFatals()).toHaveLength(0);

      // 39.8s into the restarted 40s ceiling, another late seek + 1s/s playback succeeds
      await vi.advanceTimersByTimeAsync(39_800);
      expect(stalledFatals()).toHaveLength(0);
      getVideo().dispatchEvent(new Event('seeking'));
      position = 180;
      getVideo().dispatchEvent(new Event('seeked'));
      for (let step = 0; step < 15; step++) {
        await vi.advanceTimersByTimeAsync(200);
        position += 0.2;
      }
      expect(stalledFatals()).toHaveLength(0);
      await suspended.destroy();
    });

    it('93-2a: rejoinNativeLiveEdge() preserves stalledMs and does not leak providerSeekActive onto a later viewer seek', async () => {
      vi.useFakeTimers();

      // Part A: deferred rejoin on canplay preserves accumulated stalledMs
      const pluginA = await startNativePlaying(
        { liveStallNudgeMs: 0, maxNetworkRetries: 0 },
        true,
        40,
        60
      );
      fireVideoError(getVideo(), 2, 'drop');
      await vi.advanceTimersByTimeAsync(2_500);
      expect(emits('error:reconnecting')).toHaveLength(1);

      // Reload settles metadata with empty seekable window; watchdog begins counting
      position = 0;
      seekEnd = 0;
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();

      await vi.advanceTimersByTimeAsync(10_000); // stalledMs === 10_000
      seekEnd = 7200;
      getVideo().dispatchEvent(new Event('canplay')); // rejoins to 7197
      expect(position).toBe(7197);
      getVideo().dispatchEvent(new Event('seeking'));
      getVideo().dispatchEvent(new Event('seeked'));

      // Still frozen: remaining 5s (total 15s, not 10+15=25s) triggers reconnect #2
      await vi.advanceTimersByTimeAsync(5_000);
      expect(emits('error:reconnecting')).toHaveLength(2);
      await pluginA.destroy();

      // Part B: paused/completed rejoin does not leak providerSeekActive onto a subsequent viewer seek
      api.emit.mockClear();
      state = wireState(api, {
        live: false,
        playing: false,
        seeking: false,
        paused: false,
        waiting: false,
        buffering: false,
        ended: false,
      });
      const pluginB = await startNativePlaying(
        { liveStallNudgeMs: 0, maxNetworkRetries: 0 },
        true,
        40,
        7200
      );
      getVideo().dispatchEvent(new Event('pause'));
      expect(state.paused).toBe(true);

      fireVideoError(getVideo(), 2, 'drop while paused');
      await vi.advanceTimersByTimeAsync(2_500);
      expect(emits('error:reconnecting')).toHaveLength(1);

      // Reconnect finishes while paused: rejoin synchronously writes 7197 with video.seeking=false
      position = 0;
      seekEnd = 7200;
      getVideo().dispatchEvent(new Event('loadedmetadata'));
      await flush();
      expect(position).toBe(7197);

      // Viewer resumes playback, stalls 10s, then performs a viewer seek
      getVideo().dispatchEvent(new Event('play'));
      getVideo().dispatchEvent(new Event('playing'));
      await vi.advanceTimersByTimeAsync(10_000);

      getVideo().dispatchEvent(new Event('seeking'));
      position = 3600;
      getVideo().dispatchEvent(new Event('seeked'));

      // Viewer seek reset stalledMs to 0 (providerSeekActive did not leak), so 6s later no reconnect fires
      await vi.advanceTimersByTimeAsync(6_000);
      expect(emits('error:reconnecting')).toHaveLength(1);
      await pluginB.destroy();
    });

    it('93-2a: viewer playback:seeking overlapping an in-flight rejoin seek clears providerSeekActive and resets stalledMs', async () => {
      vi.useFakeTimers();
      const plugin = await startNativePlaying(
        { liveStallNudgeMs: 0, maxNetworkRetries: 0 },
        true,
        40,
        7200
      );

      fireVideoError(getVideo(), 2, 'drop');
      await vi.advanceTimersByTimeAsync(2_500);
      expect(emits('error:reconnecting')).toHaveLength(1);

      // Reconnect calls rejoinNativeLiveEdge() synchronously on loadedmetadata;
      // enter seeking state on that write so providerSeekActive stays true across
      // startStallWatchdog().
      const video = getVideo();
      position = 0;
      seekEnd = 7200;
      Object.defineProperty(video, 'currentTime', {
        get: () => position,
        set: (value: number) => {
          seekWrites.push(value);
          position = value;
          isVideoSeeking = true;
          video.dispatchEvent(new Event('seeking'));
        },
        configurable: true,
      });

      video.dispatchEvent(new Event('loadedmetadata'));
      await flush();

      expect(position).toBe(7197);
      expect(isVideoSeeking).toBe(true);
      expect(state.seeking).toBe(true);

      // Rejoin seek stays in flight for 10s: providerSeekActive keeps counting stalledMs
      await vi.advanceTimersByTimeAsync(10_000);
      expect(emits('error:reconnecting')).toHaveLength(1);

      // While the rejoin seek is still in flight, viewer scrubs to DVR position 3600
      busHandler('playback:seeking')?.({ time: 3600 });
      expect(position).toBe(3600);
      isVideoSeeking = false;
      video.dispatchEvent(new Event('seeked'));
      expect(state.seeking).toBe(false);

      // playback:seeking cleared providerSeekActive so stalledMs reset cleanly:
      // advancing 6s must not trigger reconnect #2 (10s + 6s >= 15s without the fix)
      await vi.advanceTimersByTimeAsync(6_000);
      expect(emits('error:reconnecting')).toHaveLength(1);
      expect(position).toBe(3600);

      await plugin.destroy();
    });

    it('93-2b: native live DVR scrubbing (>2s taps and drags) never triggers nudgeNativeLiveStall', async () => {
      vi.useFakeTimers();
      const plugin = await startNativePlaying({ liveStallNudgeMs: 4_000 }, true, 40, 120);

      const nudgeLogs = () =>
        api.logger.info.mock.calls.filter(([msg]) =>
          String(msg).includes('Native live stall: nudging to the live edge')
        );

      // 1. 8-second continuous DVR drag back to 30s (outlives 4s liveStallNudgeMs)
      isVideoSeeking = true;
      busHandler('playback:seeking')?.({ time: 30 });
      getVideo().dispatchEvent(new Event('seeking'));
      for (let s = 0; s < 8; s++) {
        busHandler('playback:seeking')?.({ time: 30 - s });
        await vi.advanceTimersByTimeAsync(1_000);
      }
      isVideoSeeking = false;
      getVideo().dispatchEvent(new Event('seeked'));

      // Play DVR for 3s
      for (let s = 0; s < 3; s++) {
        position += 1;
        await vi.advanceTimersByTimeAsync(1_000);
      }

      // 2. Repeated 2.5s DVR tap-seeks without edge jump
      for (const target of [20, 15, 10, 5]) {
        busHandler('playback:seeking')?.({ time: target });
        getVideo().dispatchEvent(new Event('seeking'));
        getVideo().dispatchEvent(new Event('seeked'));
        await vi.advanceTimersByTimeAsync(2_500);
      }

      // Resume normal DVR playback
      for (let s = 0; s < 5; s++) {
        position += 1;
        await vi.advanceTimersByTimeAsync(1_000);
      }

      expect(nudgeLogs()).toHaveLength(0);
      expect(position).toBe(10);

      await plugin.destroy();
    });

    it.each(['native live', 'hls.js'] as const)(
      '93-2b: frozen 6s repeated completed seeks on %s exhaust the 15s budget and hit armStallCeiling + fatal',
      async (pipeline) => {
        vi.useFakeTimers();
        let plugin: ReturnType<typeof createHLSPlugin>;
        if (pipeline === 'hls.js') {
          useHlsJsOnly();
          plugin = await startHlsJsPlaying({ stallTimeoutMs: 40_000 }, true, 20, 200);
        } else {
          plugin = await startNativePlaying({ stallTimeoutMs: 40_000 }, true, 20, 200);
        }

        let handledReconnects = 0;
        let handledHlsInstances = created.length;

        for (let elapsedSec = 1; elapsedSec <= 150 && stalledFatals().length === 0; elapsedSec++) {
          await vi.advanceTimersByTimeAsync(1_000);

          // Settle any reconnect attempts still frozen so seek-only loops cannot survive reconnects either
          if (pipeline === 'hls.js' && created.length > handledHlsInstances) {
            handledHlsInstances = created.length;
            fireManifest(created[created.length - 1]!);
            await flush();
          } else if (pipeline === 'native live') {
            const reconnectCount = emits('error:reconnecting').length;
            if (reconnectCount > handledReconnects && getVideo().getAttribute('src') === SRC) {
              handledReconnects = reconnectCount;
              getVideo().dispatchEvent(new Event('loadedmetadata'));
              await flush();
            }
          }

          if (elapsedSec % 6 === 0 && stalledFatals().length === 0) {
            getVideo().dispatchEvent(new Event('seeking'));
            position += 6;
            seekEnd = Math.max(seekEnd, position + 30);
            getVideo().dispatchEvent(new Event('seeked'));
          }
        }

        expect(stalledFatals()).toHaveLength(1);
        await plugin.destroy();
      }
    );
  });

  // ---------------------------------------------------------------------------
  // Step 5 (93-3 + R2-P3-3 / N1): Late live: true upgrade & ENDLIST downgrade
  // ---------------------------------------------------------------------------
  describe('Step 5: native watchdog cadence upgrade/downgrade on live transitions', () => {
    it.each([
      { flipAtMs: 2_000, expectedNudgeAtMs: 4_000 },
      { flipAtMs: 12_000, expectedNudgeAtMs: 13_000 },
    ])(
      'upgrades frozen native at 40 (seekable=[0,60]) on late live: true at $flipAtMs ms -> nudges at $expectedNudgeAtMs ms, reconnects at 15000 ms',
      async ({ flipAtMs, expectedNudgeAtMs }) => {
        vi.useFakeTimers();
        const plugin = createHLSPlugin();
        await plugin.init(api);
        const load = plugin.loadSource(SRC);
        await flush();

        stubVideoTimeline(40, 60);
        // Metadata and playing arrive before Safari knows duration is Infinity (live: false)
        Object.defineProperty(getVideo(), 'duration', { value: NaN, configurable: true });
        getVideo().dispatchEvent(new Event('loadedmetadata'));
        await load;
        seekWrites.length = 0;
        getVideo().dispatchEvent(new Event('play'));
        getVideo().dispatchEvent(new Event('playing'));
        expect(state.live).toBe(false);

        // Frozen until flipAtMs, then durationchange announces Infinity -> live: true
        await vi.advanceTimersByTimeAsync(flipAtMs);
        expect(seekWrites).toEqual([]);
        expect(emits('error:reconnecting')).toHaveLength(0);
        announceDuration(Infinity);
        expect(state.live).toBe(true);

        // Step 1s at a time up to expectedNudgeAtMs: must not nudge early
        const toNudgeMs = expectedNudgeAtMs - flipAtMs;
        if (toNudgeMs > 1_000) {
          await vi.advanceTimersByTimeAsync(toNudgeMs - 1_000);
          expect(seekWrites).toEqual([]);
        }
        await vi.advanceTimersByTimeAsync(1_000);
        expect(seekWrites).toEqual([57]);
        expect(emits('error:reconnecting')).toHaveLength(0);

        // Must not double-count pre-upgrade gap: reconnect fires at exactly t=15s, not earlier
        const toFourteenSec = 14_000 - expectedNudgeAtMs;
        if (toFourteenSec > 0) {
          await vi.advanceTimersByTimeAsync(toFourteenSec);
          expect(emits('error:reconnecting')).toHaveLength(0);
        }
        await vi.advanceTimersByTimeAsync(1_000);
        expect(emits('error:reconnecting')).toHaveLength(1);

        await plugin.destroy();
      }
    );

    it('does not fold stall time or false-nudge on healthy advancing (40 -> 52), paused, or hidden late live: true at t=12s', async () => {
      vi.useFakeTimers();

      const setupUnclassifiedNative = async () => {
        const plugin = createHLSPlugin();
        await plugin.init(api);
        const load = plugin.loadSource(SRC);
        await flush();
        stubVideoTimeline(40, 80);
        Object.defineProperty(getVideo(), 'duration', { value: NaN, configurable: true });
        getVideo().dispatchEvent(new Event('loadedmetadata'));
        await load;
        seekWrites.length = 0;
        getVideo().dispatchEvent(new Event('play'));
        getVideo().dispatchEvent(new Event('playing'));
        return plugin;
      };

      // 1. Healthy advancing 40 -> 52 before late live: true at t=12s
      const advancing = await setupUnclassifiedNative();
      for (let s = 0; s < 12; s++) {
        await vi.advanceTimersByTimeAsync(1_000);
        position += 1;
      }
      expect(position).toBe(52);
      announceDuration(Infinity);

      // Even if it freezes right at t=12s, 3s later (t=15s) is below 4s nudge threshold
      await vi.advanceTimersByTimeAsync(3_000);
      expect(seekWrites).toEqual([]);
      expect(emits('error:reconnecting')).toHaveLength(0);
      await advancing.destroy();

      // 2. Paused during 0..12s before late live: true
      api.emit.mockClear();
      state = wireState(api, {
        live: false,
        playing: false,
        seeking: false,
        paused: false,
        waiting: false,
        buffering: false,
        ended: false,
      });
      const paused = await setupUnclassifiedNative();
      getVideo().dispatchEvent(new Event('pause'));
      await vi.advanceTimersByTimeAsync(12_000);
      announceDuration(Infinity);
      getVideo().dispatchEvent(new Event('play'));
      getVideo().dispatchEvent(new Event('playing'));

      await vi.advanceTimersByTimeAsync(3_000);
      expect(seekWrites).toEqual([]);
      expect(emits('error:reconnecting')).toHaveLength(0);
      await paused.destroy();

      // 3. Hidden tab during 0..12s before late live: true
      api.emit.mockClear();
      state = wireState(api, {
        live: false,
        playing: false,
        seeking: false,
        paused: false,
        waiting: false,
        buffering: false,
        ended: false,
      });
      const backgrounded = await setupUnclassifiedNative();
      hidden = true;
      await vi.advanceTimersByTimeAsync(12_000);
      announceDuration(Infinity);
      hidden = false;

      await vi.advanceTimersByTimeAsync(3_000);
      expect(seekWrites).toEqual([]);
      expect(emits('error:reconnecting')).toHaveLength(0);
      await backgrounded.destroy();
    });

    it('downgrades cleanly on native EXT-X-ENDLIST (live: true -> false) while preserving stall detection', async () => {
      vi.useFakeTimers();
      const plugin = await startNativePlaying({ liveStallNudgeMs: 0 }, true, 40, 60);

      // Accumulate 5.5s of stall on the 1s live fast path
      await vi.advanceTimersByTimeAsync(5_500);
      expect(emits('error:reconnecting')).toHaveLength(0);

      const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
      setTimeoutSpy.mockClear();

      // EXT-X-ENDLIST arrives: finite duration flips live -> false
      announceDuration(60);
      expect(state.live).toBe(false);

      const delays = setTimeoutSpy.mock.calls
        .map(([, delay]) => delay)
        .filter((delay): delay is number => typeof delay === 'number');
      expect(delays).toContain(15_000);
      expect(delays).not.toContain(1_000);

      // Preserved 5.5s + 15s VOD tick = 20.5s > 15s -> stall detected on the first 15s check
      await vi.advanceTimersByTimeAsync(15_000);
      expect(emits('error:reconnecting')).toHaveLength(1);

      await plugin.destroy();
    });
  });
});
