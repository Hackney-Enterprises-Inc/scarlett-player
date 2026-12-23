/**
 * Public types of `@scarlett-player/react`.
 *
 * @packageDocumentation
 */

import type { CSSProperties, RefObject } from 'react';
import type {
  LoadOptions,
  Plugin,
  PlayerEventMap,
  QualityLevel,
  ScarlettPlayer as CorePlayer,
  StateStore,
} from '@scarlett-player/core';
import type { EmbedConfig } from '@scarlett-player/embed/factory';

/**
 * Returns the extra plugins for one build, such as Cast, AirPlay or WHEP.
 *
 * Called once for every build, so each player gets its own instances; the
 * plugins are registered before the player initialises.
 */
export type ScarlettPlayerPluginsFactory = () => Plugin[];

/**
 * The player settings: the embed config (the same options as the CDN embed's
 * data attributes, written in camelCase), plus `volume` and `plugins`.
 *
 * Live, on the running player: `src`, `poster`, `muted`, `autoplay` and
 * `volume`. Every other setting is read when a player is built. A `src`
 * change calls `load()` on the running player, unless the config the player
 * was built with, or the latest one, has a setting that belongs to one source
 * (analytics, clips, chapters, caption sources, a playlist,
 * title/artist/album/artwork, share or embed URL, start time, playback rate):
 * then the player is rebuilt from the latest settings.
 *
 * No player exists until there is a `src` or a playlist.
 */
export interface ScarlettPlayerOptions extends Partial<EmbedConfig> {
  /**
   * Volume, 0 to 1. The embed config has no volume, so it is set on each
   * player as it is created, and live after. Undefined leaves the player's
   * volume as it is.
   */
  volume?: number;
  /**
   * Extra plugins (Cast, AirPlay, WHEP): a function called for each build,
   * whose plugins are registered before the player initialises. A change
   * takes effect on the next build.
   */
  plugins?: ScarlettPlayerPluginsFactory;
}

/**
 * Event callbacks, named after the Vue wrapper's emits in React's spelling.
 *
 * The latest callback is always the one called, so passing a new function on
 * every render is fine and never rebuilds the player.
 */
export interface ScarlettPlayerEventHandlers {
  /** A build finished initialising; receives the core player. */
  onReady?: (player: CorePlayer) => void;
  /** Playback started. */
  onPlay?: () => void;
  /** Playback paused. */
  onPause?: () => void;
  /** A seek started. */
  onSeeking?: (payload: { time: number }) => void;
  /** A seek finished. */
  onSeeked?: () => void;
  /** The position moved. */
  onTimeUpdate?: (payload: { currentTime: number }) => void;
  /** Volume or mute changed. */
  onVolumeChange?: (payload: { volume: number; muted: boolean }) => void;
  /** Playback rate changed. */
  onRateChange?: (payload: { rate: number }) => void;
  /** Playback reached the end. */
  onEnded?: () => void;
  /** The player reported an error, or a build failed (then it receives the thrown `Error`). */
  onError?: (error: PlayerEventMap['error'] | Error) => void;
  /** A source loaded. */
  onLoaded?: (payload: PlayerEventMap['media:loaded']) => void;
  /** A source's metadata loaded. */
  onLoadedMetadata?: (payload: PlayerEventMap['media:loadedmetadata']) => void;
  /** The quality level changed. */
  onQualityChange?: (payload: { quality: string; auto: boolean }) => void;
  /** The available quality levels are known. */
  onQualityLevels?: (payload: PlayerEventMap['quality:levels']) => void;
  /** Fullscreen was entered or left. */
  onFullscreenChange?: (payload: { fullscreen: boolean }) => void;
  /** A player was destroyed: on unmount, on a rebuild, or through `destroy()`. */
  onDestroy?: () => void;
}

/** What `useScarlettPlayer` takes: the player settings and the event callbacks. */
export interface UseScarlettPlayerConfig extends ScarlettPlayerOptions, ScarlettPlayerEventHandlers {}

/**
 * The player methods shared by the hook and the component's ref. Each acts
 * on the current player; before there is one they do nothing and return
 * their defaults.
 */
export interface ScarlettPlayerMethods {
  /**
   * Play.
   *
   * @returns Resolves when the player has started, or at once without a player
   */
  play(): Promise<void>;
  /** Pause. */
  pause(): void;
  /**
   * Seek.
   *
   * @param time - Position in seconds
   */
  seek(time: number): void;
  /**
   * Load a source on the current player, with per-load options. The `src`
   * setting is not changed; a `src` change to the same source in the same
   * render is not loaded a second time, unless the rebuild rule applies.
   *
   * @param src - The source URL
   * @param options - Per-load options; `autoplay` decides for this load only
   * @returns Resolves when the source has loaded, or at once without a player
   * @throws When the player has been destroyed
   */
  load(src: string, options?: LoadOptions): Promise<void>;
  /**
   * Unload the source; the player stays usable for the next `load()`.
   *
   * @returns Resolves when unloaded, or at once without a player
   * @throws When the player has been destroyed
   */
  unload(): Promise<void>;
  /**
   * Set the running player's volume (the `volume` setting is not changed).
   *
   * @param volume - 0 to 1
   */
  setVolume(volume: number): void;
  /**
   * Set the running player's muted state (the `muted` setting is not changed).
   *
   * @param muted - Mute flag
   */
  setMuted(muted: boolean): void;
  /**
   * Set the running player's poster (the `poster` setting is not changed).
   *
   * @param url - Image URL, or '' to clear it
   */
  setPoster(url: string): void;
  /**
   * Put the player into fullscreen.
   *
   * @returns Resolves once the browser has accepted or refused, or at once without a player
   */
  requestFullscreen(): Promise<void>;
  /**
   * Leave fullscreen.
   *
   * @returns Resolves once the browser has accepted or refused, or at once without a player
   */
  exitFullscreen(): Promise<void>;
  /**
   * Toggle fullscreen.
   *
   * @returns Resolves once the browser has accepted or refused, or at once without a player
   */
  toggleFullscreen(): Promise<void>;
  /**
   * The available quality levels.
   *
   * @returns The levels, or [] without a player
   */
  getQualities(): QualityLevel[];
  /**
   * Select a quality level.
   *
   * @param index - Level index, or -1 for automatic
   */
  setQuality(index: number): void;
  /**
   * The current quality level.
   *
   * @returns Its index, or -1 without a player
   */
  getCurrentQuality(): number;
}

/**
 * What `useScarlettPlayer` returns: a ref for the container, the player's
 * state as React state, and the methods. The same state values and methods as
 * the Vue composable, except `init` (the hook builds the player itself).
 */
export interface UseScarlettPlayerResult extends ScarlettPlayerMethods {
  /**
   * Put this on an empty `<div>`: each build renders into its own child
   * `<div>` inside it. React must not render children into it.
   */
  containerRef: RefObject<HTMLDivElement | null>;
  /** The core player, from the moment it is constructed, or null when there is none. */
  player: CorePlayer | null;
  /** True once the current player has finished initialising. */
  isReady: boolean;
  /** The last error the player reported, or the error a build failed with. */
  error: PlayerEventMap['error'] | Error | null;
  /** Whether the player is playing. */
  playing: boolean;
  /** Whether the player is paused. */
  paused: boolean;
  /** Position in seconds. */
  currentTime: number;
  /** Duration in seconds, once the metadata has loaded. */
  duration: number;
  /** Volume, 0 to 1. */
  volume: number;
  /** Whether the player is muted. */
  muted: boolean;
  /** Buffered fraction, 0 to 1. */
  bufferedAmount: number;
  /** Whether the player is fullscreen. */
  fullscreen: boolean;
  /** Position as a percentage of the duration, 0 to 100 (0 without a duration). */
  progress: number;
  /** Whether the player is buffering. */
  isBuffering: boolean;
  /** Whether the source is live. */
  live: boolean;
}

/**
 * The `<ScarlettPlayer>` ref: the same API as the Vue component's exposed
 * one. Methods and getters act on the current player; before there is one
 * they do nothing and the getters return defaults.
 */
export interface ScarlettPlayerRef extends ScarlettPlayerMethods {
  /** The core player, from the moment it is constructed, or null when there is none. */
  readonly player: CorePlayer | null;
  /**
   * Set the playback rate.
   *
   * @param rate - 1 is normal speed
   */
  setPlaybackRate(rate: number): void;
  /** Open the AirPlay picker (needs an AirPlay plugin, through `plugins`). */
  requestAirPlay(): void;
  /**
   * Start Chromecast (needs a Chromecast plugin, through `plugins`).
   *
   * @returns Resolves when the request settles, or at once without a player
   */
  requestChromecast(): Promise<void>;
  /** Stop AirPlay or Chromecast. */
  stopCasting(): void;
  /** Jump to the live edge of a live stream. */
  seekToLive(): void;
  /**
   * The player's state snapshot.
   *
   * @returns The state, or undefined without a player
   */
  getState(): Readonly<StateStore> | undefined;
  /**
   * A registered plugin by name.
   *
   * @param name - Plugin name
   * @returns The plugin, or null
   */
  getPlugin<T extends Plugin>(name: string): T | null;
  /**
   * Register a plugin on the current player only. To have a plugin on every
   * build, use the `plugins` prop.
   *
   * @param plugin - The plugin
   */
  registerPlugin(plugin: Plugin): void;
  /**
   * Destroy the current player and remove its container. A new player is
   * built when the source changes (or the component mounts again).
   *
   * @returns Resolves when the player has been destroyed
   */
  destroy(): Promise<void>;
  /** Whether the player is playing (false without one). */
  readonly playing: boolean;
  /** Whether the player is paused (true without one). */
  readonly paused: boolean;
  /** Position in seconds (0 without a player). */
  readonly currentTime: number;
  /** Duration in seconds (0 without a player). */
  readonly duration: number;
  /** Volume, 0 to 1 (1 without a player). */
  readonly volume: number;
  /** Whether the player is muted (false without one). */
  readonly muted: boolean;
  /** Playback rate (1 without a player). */
  readonly playbackRate: number;
  /** Buffered fraction, 0 to 1 (0 without a player). */
  readonly bufferedAmount: number;
  /** Whether the player is fullscreen (false without one). */
  readonly fullscreen: boolean;
  /** Whether the source is live (false without a player). */
  readonly live: boolean;
  /** Whether the player autoplays the next load (false without one). */
  readonly autoplay: boolean;
}

/**
 * `<ScarlettPlayer>` props: the player settings, the event callbacks, and
 * `className` and `style` for the element it renders.
 */
export interface ScarlettPlayerProps extends Omit<UseScarlettPlayerConfig, 'className'> {
  /**
   * Class for the `<div>` the component renders (the embed's own `className`
   * setting, for the player's container inside it, is available through the
   * hook).
   */
  className?: string;
  /** Inline style for the `<div>` the component renders. */
  style?: CSSProperties;
}
