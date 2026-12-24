/**
 * `useScarlettPlayer`: the hook the `<ScarlettPlayer>` component is built on.
 *
 * @packageDocumentation
 */

import { useEffect, useRef, useState } from 'react';
import type { ScarlettPlayer as CorePlayer } from '@scarlett-player/core';
import type { EmbedConfig } from '@scarlett-player/embed/factory';
import {
  PlayerController,
  createMethods,
  type ControllerMethods,
  type ControllerSettings,
  type ControllerSink,
} from './controller';
import type {
  ScarlettPlayerEventHandlers,
  UseScarlettPlayerConfig,
  UseScarlettPlayerResult,
} from './types';

/** The player state the hook keeps as React state. */
interface PlayerState {
  player: CorePlayer | null;
  isReady: boolean;
  error: UseScarlettPlayerResult['error'];
  playing: boolean;
  paused: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  bufferedAmount: number;
  fullscreen: boolean;
  isBuffering: boolean;
  live: boolean;
}

/** The names of every event callback, so they can be split from the settings. */
const HANDLER_NAMES = [
  'onReady',
  'onPlay',
  'onPause',
  'onSeeking',
  'onSeeked',
  'onTimeUpdate',
  'onVolumeChange',
  'onRateChange',
  'onEnded',
  'onError',
  'onLoaded',
  'onLoadedMetadata',
  'onQualityChange',
  'onQualityLevels',
  'onFullscreenChange',
  'onDestroy',
] as const satisfies ReadonlyArray<keyof ScarlettPlayerEventHandlers>;

/**
 * The state with no player: everything at its default, `volume` and `muted`
 * from the settings.
 *
 * @param volume - The `volume` setting
 * @param muted - The `muted` setting
 * @returns The state
 */
function emptyState(volume: number | undefined, muted: boolean | undefined): PlayerState {
  return {
    player: null,
    isReady: false,
    error: null,
    playing: false,
    paused: true,
    currentTime: 0,
    duration: 0,
    volume: volume ?? 1,
    muted: muted ?? false,
    bufferedAmount: 0,
    fullscreen: false,
    isBuffering: false,
    live: false,
  };
}

/**
 * Split the hook's config into the controller's settings and the callbacks.
 *
 * @param config - The hook's config
 * @returns The settings and the callbacks
 */
function splitConfig(config: UseScarlettPlayerConfig): {
  settings: ControllerSettings;
  handlers: ScarlettPlayerEventHandlers;
} {
  const { volume, plugins, ...rest } = config;
  const handlers: Record<string, unknown> = {};
  const embed: Record<string, unknown> = { ...rest };
  for (const name of HANDLER_NAMES) {
    handlers[name] = embed[name];
    delete embed[name];
  }
  // An empty `src` is no source; the playlist (if any) decides
  if (!embed.src) delete embed.src;
  return {
    settings: { embed: embed as Partial<EmbedConfig>, volume, plugins },
    handlers: handlers as ScarlettPlayerEventHandlers,
  };
}

/**
 * A duration as the hook reports it. A live stream announces Infinity or NaN,
 * in state or in its metadata event, which read as 0.
 *
 * @param value - The announced duration
 * @returns It when finite, else 0
 */
function finiteDuration(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/** What the component needs beyond the hook's public result. */
export interface PlayerBinding {
  /** The hook's public result. */
  result: UseScarlettPlayerResult;
  /** The controller, for the component's ref getters. */
  controller: PlayerController;
  /** The methods bound to the controller, the ref-only ones included. */
  methods: ControllerMethods;
}

/**
 * The hook's implementation, also used by the component, which needs the
 * controller and every method for its ref.
 *
 * @param config - The settings and callbacks
 * @returns The public result, the controller and the methods
 */
export function usePlayerBinding(config: UseScarlettPlayerConfig): PlayerBinding {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handlersRef = useRef<ScarlettPlayerEventHandlers>({});
  const [state, setState] = useState<PlayerState>(() => emptyState(config.volume, config.muted));
  // The latest load() call this render has seen, handed to the controller
  const [renderedLoad, setRenderedLoad] = useState(0);

  // Created once, and touching nothing until the first effect: safe in
  // render, on the server and in StrictMode's double render.
  const [binding] = useState(() => {
    const update = (patch: Partial<PlayerState>): void =>
      setState((previous) => ({ ...previous, ...patch }));
    const handlers = (): ScarlettPlayerEventHandlers => handlersRef.current;

    const sink: ControllerSink = {
      loading(call) {
        setRenderedLoad(call);
      },
      player(player) {
        if (player) {
          update({
            ...emptyState(player.volume, player.muted),
            player,
          });
        } else {
          setState((previous) => ({
            ...emptyState(previous.volume, previous.muted),
            error: previous.error,
          }));
        }
      },
      ready(player) {
        update({ isReady: true });
        handlers().onReady?.(player);
      },
      failed(error) {
        update({ error });
        handlers().onError?.(error);
      },
      state(key, value) {
        if (key === 'duration') {
          update({ duration: finiteDuration(value as number) });
        } else {
          update({ [key === 'buffering' ? 'isBuffering' : key]: value } as Partial<PlayerState>);
        }
      },
      event(name, payload) {
        const on = handlers();
        switch (name) {
          case 'player:destroy':
            on.onDestroy?.();
            break;
          // Requests, not facts: `playing` and `paused` come from state
          case 'playback:play':
            on.onPlay?.();
            break;
          case 'playback:pause':
            on.onPause?.();
            break;
          case 'playback:seeking':
            on.onSeeking?.(payload as { time: number });
            break;
          case 'playback:seeked':
            on.onSeeked?.();
            break;
          case 'playback:timeupdate': {
            const time = payload as { currentTime: number };
            update({ currentTime: time.currentTime });
            on.onTimeUpdate?.(time);
            break;
          }
          case 'playback:ended':
            on.onEnded?.();
            break;
          case 'playback:ratechange':
            on.onRateChange?.(payload as { rate: number });
            break;
          case 'media:loaded':
            on.onLoaded?.(payload as Parameters<NonNullable<typeof on.onLoaded>>[0]);
            break;
          case 'media:loadedmetadata': {
            const metadata = payload as { duration: number };
            update({ duration: finiteDuration(metadata.duration) });
            on.onLoadedMetadata?.(metadata);
            break;
          }
          case 'media:progress':
            update({ bufferedAmount: (payload as { buffered: number }).buffered });
            break;
          case 'volume:change': {
            const volume = payload as { volume: number; muted: boolean };
            update({ volume: volume.volume, muted: volume.muted });
            on.onVolumeChange?.(volume);
            break;
          }
          case 'volume:mute':
            update({ muted: (payload as { muted: boolean }).muted });
            break;
          case 'quality:change':
            on.onQualityChange?.(payload as { quality: string; auto: boolean });
            break;
          case 'quality:levels':
            on.onQualityLevels?.(payload as Parameters<NonNullable<typeof on.onQualityLevels>>[0]);
            break;
          case 'fullscreen:change': {
            const change = payload as { fullscreen: boolean };
            update({ fullscreen: change.fullscreen });
            on.onFullscreenChange?.(change);
            break;
          }
          case 'source:unloaded':
            // For a provider that sends the events above without writing state
            update({ currentTime: 0, duration: 0, bufferedAmount: 0, error: null });
            break;
          case 'error': {
            const error = payload as UseScarlettPlayerResult['error'];
            update({ error });
            if (error) on.onError?.(error);
            break;
          }
        }
      },
    };

    const controller = new PlayerController(sink);
    return { controller, methods: createMethods(controller) };
  });

  const { settings, handlers } = splitConfig(config);

  // After every commit: hand over the latest settings, callbacks and host.
  // The cleanup runs before the next run and on unmount; the controller
  // applies what is left at the end of the tick, so StrictMode's mount,
  // cleanup and remount build one player, and an unmount tears it down.
  useEffect(() => {
    handlersRef.current = handlers;
    binding.controller.attach(settings, containerRef.current, renderedLoad);
    return () => binding.controller.detach();
  });

  const { methods } = binding;
  const progress = state.duration === 0 ? 0 : (state.currentTime / state.duration) * 100;

  return {
    controller: binding.controller,
    methods,
    result: {
      containerRef,
      ...state,
      progress,
      play: methods.play,
      pause: methods.pause,
      seek: methods.seek,
      load: methods.load,
      unload: methods.unload,
      setVolume: methods.setVolume,
      setMuted: methods.setMuted,
      setPoster: methods.setPoster,
      requestFullscreen: methods.requestFullscreen,
      exitFullscreen: methods.exitFullscreen,
      toggleFullscreen: methods.toggleFullscreen,
      getQualities: methods.getQualities,
      setQuality: methods.setQuality,
      getCurrentQuality: methods.getCurrentQuality,
    },
  };
}

/**
 * A Scarlett Player built by the embed factory into a `<div>` you render.
 *
 * Put `containerRef` on an empty `<div>`. No player exists until there is a
 * `src` or playlist; the factory is imported when the first player is built,
 * so the server and a StrictMode mount that is cleaned up first never create
 * one. Each build renders into its own child `<div>`, removed on teardown.
 *
 * `src`, `poster`, `muted`, `autoplay` and `volume` update the running
 * player; every other setting is read when a player is built (see
 * {@link UseScarlettPlayerConfig}). A rebuild waits for the old player's
 * `destroy()`; nothing waits for a pending load. Changes in one render are
 * applied once.
 *
 * @param config - The player settings and event callbacks; a new object on
 *   every render is fine
 * @returns The container ref, the player's state, and the methods: the same
 *   as the Vue composable's, except `init`
 */
export function useScarlettPlayer(config: UseScarlettPlayerConfig = {}): UseScarlettPlayerResult {
  return usePlayerBinding(config).result;
}
