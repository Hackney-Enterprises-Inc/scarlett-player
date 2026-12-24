/**
 * `useScarlettPlayer` on the real embed factory and the real core, run on
 * React 18 and on React 19: its result matches the Vue composable's (minus
 * `init`), and its state follows the player.
 *
 * Stubs: the harness's media element stubs (see harness.tsx), and a feature
 * plugin passed through `plugins` that emits core events and writes state
 * keys, the way the providers do, so each state value can be driven without
 * real media.
 */

import { act } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { IPluginAPI, Plugin } from '@scarlett-player/core';
import { useScarlettPlayer, type UseScarlettPlayerConfig, type UseScarlettPlayerResult } from '../src/index';
import {
  installHarness,
  removeHarness,
  render,
  settle,
  finishLoad,
  containers,
  loads,
  constructed,
  lifecycle,
  SRC_A,
  SRC_B,
} from './harness';

let errorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  installHarness();
  errorSpy = vi.spyOn(console, 'error');
});

afterEach(async () => {
  await removeHarness();
  expect(errorSpy).not.toHaveBeenCalled();
});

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
  return <div ref={latest.containerRef} data-testid="host" />;
}

/** The plugin API the emitter plugin captured, for the current player. */
let pluginApi: IPluginAPI | null = null;

/**
 * A feature plugin that keeps its API, so a test can emit events and write
 * state as a provider would.
 *
 * @returns The plugin
 */
function emitterPlugin(): Plugin {
  return {
    id: 'emitter',
    name: 'emitter',
    version: '1.0.0',
    type: 'feature',
    init: (api: IPluginAPI) => {
      pluginApi = api;
    },
    destroy: () => {},
  } as unknown as Plugin;
}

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

/** The Vue composable's returned keys (packages/vue/src/composables/useScarlettPlayer.ts), without `init`. */
const VUE_KEYS = [
  'player',
  'isReady',
  'error',
  'playing',
  'paused',
  'currentTime',
  'duration',
  'volume',
  'muted',
  'bufferedAmount',
  'fullscreen',
  'progress',
  'isBuffering',
  'live',
  'play',
  'pause',
  'seek',
  'load',
  'unload',
  'setVolume',
  'setMuted',
  'setPoster',
  'requestFullscreen',
  'exitFullscreen',
  'toggleFullscreen',
  'getQualities',
  'setQuality',
  'getCurrentQuality',
];

describe('useScarlettPlayer', () => {
  it('returns containerRef plus the Vue composable\'s state values and methods, except init', async () => {
    await render(<HookPlayer config={{}} />);

    expect(Object.keys(latest).sort()).toEqual(['containerRef', ...VUE_KEYS].sort());
    expect(latest).toMatchObject({
      player: null,
      isReady: false,
      error: null,
      playing: false,
      paused: true,
      currentTime: 0,
      duration: 0,
      volume: 1,
      muted: false,
      bufferedAmount: 0,
      fullscreen: false,
      progress: 0,
      isBuffering: false,
      live: false,
    });
    expect(latest.getQualities()).toEqual([]);
    expect(latest.getCurrentQuality()).toBe(-1);
    expect(constructed).toHaveLength(0);
  });

  it('builds into a child of the containerRef div, and its methods are stable across renders', async () => {
    const config = { src: SRC_A, controls: false };
    const { host, rerender } = await render(<HookPlayer config={config} />);
    await settle();
    const first = latest;

    expect(latest.containerRef.current).toBe(host.firstElementChild);
    expect(containers(latest.containerRef.current)).toHaveLength(1);
    expect(latest.player).toBe(constructed[0]);
    expect(latest.isReady).toBe(false);

    await finishLoad(loads[0]);
    expect(latest.isReady).toBe(true);

    await rerender(<HookPlayer config={{ ...config }} />);
    expect(latest.play).toBe(first.play);
    expect(latest.load).toBe(first.load);
    expect(constructed).toHaveLength(1);
  });

  it('state values follow the player', async () => {
    const plugins = () => [emitterPlugin()];
    await render(<HookPlayer config={{ src: SRC_A, controls: false, plugins, volume: 0.8 }} />);
    await settle();
    await finishLoad(loads[0]);
    expect(latest.volume).toBe(0.8);

    act(() => {
      pluginApi!.setState('playing', true);
      pluginApi!.setState('paused', false);
    });
    expect([latest.playing, latest.paused]).toEqual([true, false]);
    emit('media:loadedmetadata', { duration: 200 });
    emit('playback:timeupdate', { currentTime: 50 });
    expect([latest.currentTime, latest.duration, latest.progress]).toEqual([50, 200, 25]);
    act(() => {
      pluginApi!.setState('playing', false);
      pluginApi!.setState('paused', true);
    });
    expect([latest.playing, latest.paused]).toEqual([false, true]);
    emit('media:progress', { buffered: 0.4 });
    expect(latest.bufferedAmount).toBe(0.4);
    emit('fullscreen:change', { fullscreen: true });
    expect(latest.fullscreen).toBe(true);

    act(() => latest.setVolume(0.3));
    expect(latest.volume).toBe(0.3);
    act(() => latest.setMuted(true));
    expect(latest.muted).toBe(true);

    act(() => pluginApi!.setState('buffering', true));
    act(() => pluginApi!.setState('live', true));
    expect([latest.isBuffering, latest.live]).toEqual([true, true]);

    const failure = { code: 'MEDIA_ERR', message: 'x', fatal: false } as unknown;
    emit('error', failure);
    expect(latest.error).toBe(failure);

    emit('source:unloaded', { src: SRC_A });
    expect(latest).toMatchObject({
      playing: false,
      paused: true,
      currentTime: 0,
      duration: 0,
      bufferedAmount: 0,
      error: null,
    });
  });

  it('a rebuild resets the state to the new player\'s', async () => {
    const config = { controls: false, title: 'One', muted: true };
    const { rerender } = await render(<HookPlayer config={{ src: SRC_A, ...config }} />);
    await settle();
    await finishLoad(loads[0]);
    act(() => latest.setVolume(0.5));
    expect(latest.isReady).toBe(true);

    await rerender(<HookPlayer config={{ src: SRC_B, ...config }} />);
    await settle();

    expect(lifecycle).toEqual(['init 0', 'destroy 0', 'destroyed 0', 'init 1']);
    expect(latest.player).toBe(constructed[1]);
    expect(latest.isReady).toBe(false);
    expect(latest.volume).toBe(1);
    expect(latest.muted).toBe(true);
  });

  it('clearing the source returns the state to no player', async () => {
    const { rerender } = await render(<HookPlayer config={{ src: SRC_A, controls: false }} />);
    await settle();
    await finishLoad(loads[0]);

    await rerender(<HookPlayer config={{ controls: false }} />);
    await settle();

    expect(latest.player).toBeNull();
    expect(latest.isReady).toBe(false);
    expect(containers(latest.containerRef.current)).toHaveLength(0);
  });
});
