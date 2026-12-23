/**
 * The build controller behind `useScarlettPlayer`: decides when a player is
 * built, loaded, updated, rebuilt and torn down. Framework-free; the hook
 * feeds it the latest settings after every commit and turns what it reports
 * into React state and callbacks.
 *
 * Nothing here runs at import time, and nothing touches the DOM until a
 * mounted host and a source exist, so the module is safe on the server.
 *
 * @packageDocumentation
 */

import type {
  LoadOptions,
  Plugin,
  PlayerEventMap,
  QualityLevel,
  ScarlettPlayer as CorePlayer,
  StateStore,
} from '@scarlett-player/core';
import type { EmbedConfig } from '@scarlett-player/embed/factory';
import type { ScarlettPlayerPluginsFactory } from './types';

/** The embed factory module, loaded on the first build. */
type FactoryModule = typeof import('@scarlett-player/embed/factory');

/** The latest settings, as the hook hands them over. */
export interface ControllerSettings {
  /** The embed config, without `volume`, `plugins` or callbacks. */
  embed: Partial<EmbedConfig>;
  /** The `volume` setting. */
  volume: number | undefined;
  /** The `plugins` setting. */
  plugins: ScarlettPlayerPluginsFactory | undefined;
}

/** Core events the controller passes on, while their player is the current one. */
export const REPORTED_EVENTS = [
  'player:destroy',
  'playback:play',
  'playback:pause',
  'playback:seeking',
  'playback:seeked',
  'playback:timeupdate',
  'playback:ended',
  'playback:ratechange',
  'media:loaded',
  'media:loadedmetadata',
  'media:progress',
  'volume:change',
  'volume:mute',
  'quality:change',
  'quality:levels',
  'fullscreen:change',
  'source:unloaded',
  'error',
] as const satisfies ReadonlyArray<keyof PlayerEventMap>;

/** One of the events in {@link REPORTED_EVENTS}. */
export type ReportedEvent = (typeof REPORTED_EVENTS)[number];

/**
 * Core state keys the controller passes on. State is the source of truth: a
 * request event (`playback:play`) can be refused, and `load()`, `unload()`,
 * `seek()` and some providers write these without any event.
 */
export const MIRRORED_STATE = [
  'playing',
  'paused',
  'currentTime',
  'duration',
  'bufferedAmount',
  'volume',
  'muted',
  'fullscreen',
  'error',
  'buffering',
  'live',
] as const satisfies ReadonlyArray<keyof StateStore>;

/** One of the keys in {@link MIRRORED_STATE}. */
export type MirroredStateKey = (typeof MIRRORED_STATE)[number];

/** Where the controller reports what happened. */
export interface ControllerSink {
  /**
   * An explicit `load()` was made: render again, so that the commit of that
   * render can hand the number back to `attach()`.
   *
   * @param call - The call's number, one higher each time
   */
  loading(call: number): void;
  /**
   * The current player changed: a build constructed one, or the current one
   * went away (null).
   *
   * @param player - The new current player, or null
   */
  player(player: CorePlayer | null): void;
  /**
   * The current player finished initialising.
   *
   * @param player - The player
   */
  ready(player: CorePlayer): void;
  /**
   * A build failed.
   *
   * @param error - Why
   */
  failed(error: Error): void;
  /**
   * A core event from the current player (`player:destroy` also from a
   * player being torn down).
   *
   * @param name - The core event
   * @param payload - Its payload
   */
  event<K extends ReportedEvent>(name: K, payload: PlayerEventMap[K]): void;
  /**
   * A mirrored state key changed on the current player.
   *
   * @param key - The key, one of {@link MIRRORED_STATE}
   * @param value - Its new value
   */
  state<K extends MirroredStateKey>(key: K, value: StateStore[K]): void;
}

/** The settings that change on a running player rather than rebuilding it. */
interface LiveValues {
  poster: string;
  muted: boolean;
  autoplay: boolean;
  volume: number | undefined;
}

/** A `load()` call a `src` change may still be rendering for. */
interface ExplicitLoad {
  /** The source it was given. */
  src: string;
  /** The number `loading()` got. */
  call: number;
  /** True once the tick the call was made in has ended. */
  aged: boolean;
}

/** One player build. */
interface Build {
  /** The element the hook's container ref pointed at when this build started. */
  host: HTMLElement;
  /** The child `<div>` this build renders into, removed on teardown. */
  container: HTMLDivElement;
  /** The config the player was built with: the source of the rebuild rule. */
  config: Partial<EmbedConfig>;
  /** The player, from `onCreate`; null only when the create failed before it. */
  player: CorePlayer | null;
  /** True once `createEmbed` has resolved with the player. */
  ready: boolean;
  /** The configured source this build last acted on (built from or loaded). */
  source: string;
  /** The live values last applied, so only a change is written. */
  live: LiveValues;
}

/**
 * Whether a config carries a setting that belongs to one source. A source
 * change on a player built with any of these, or towards a config that has
 * one, rebuilds the player instead of calling `load()`.
 *
 * @param config - An embed config
 * @returns True when a source change must rebuild
 */
export function hasPerSourceSetting(config: Partial<EmbedConfig>): boolean {
  return Boolean(
    config.analytics ||
      config.clips ||
      config.chapters ||
      config.captions?.sources?.length ||
      config.playlist?.length ||
      config.title ||
      config.artist ||
      config.album ||
      config.artwork ||
      config.shareUrl ||
      config.embedBaseUrl ||
      config.startTime ||
      config.playbackRate
  );
}

/**
 * The source a config plays first: `src`, else the first playlist item's.
 *
 * @param config - An embed config
 * @returns The source, or '' when there is none
 */
function sourceOf(config: Partial<EmbedConfig>): string {
  return config.src || config.playlist?.[0]?.src || '';
}

/**
 * The live values a config asks for. Absent `poster`, `muted` and `autoplay`
 * are their defaults ('' and false), so removing one returns it to default.
 *
 * @param config - An embed config
 * @param volume - The `volume` setting
 * @returns The live values
 */
function liveValuesOf(config: Partial<EmbedConfig>, volume: number | undefined): LiveValues {
  return {
    poster: config.poster || config.artwork || '',
    muted: config.muted ?? false,
    autoplay: config.autoplay ?? false,
    volume,
  };
}

/**
 * An unknown rejection as an `Error`.
 *
 * @param error - What was thrown
 * @returns The error, or a new one carrying its text
 */
function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Builds and runs one component's player.
 *
 * Every call that may change the outcome (`attach`, `detach`) queues one
 * reconcile for the end of the tick, so changes that land together, a
 * StrictMode mount, cleanup and remount included, are applied once.
 */
export class PlayerController {
  readonly #sink: ControllerSink;
  #settings: ControllerSettings = { embed: {}, volume: undefined, plugins: undefined };
  #host: HTMLElement | null = null;
  #mounted = false;
  /** The current build, or null when there is no player. */
  #build: Build | null = null;
  /** Teardowns still running; a build waits for all of them. */
  readonly #teardowns = new Set<Promise<void>>();
  /** True while a build is waiting for the teardowns above. */
  #awaitingTeardowns = false;
  /** True while a reconcile is queued for the end of this tick. */
  #queued = false;
  /**
   * The latest `load()` call, so a `src` change to its source rendered with it
   * does not load it twice. Forgotten once its tick has ended and a commit
   * rendered since the call has been seen (React may take several tasks to get
   * there), and by `unload()` or a failed load.
   */
  #explicitLoad: ExplicitLoad | null = null;
  /** How many `load()` calls have reached a player. */
  #loadCalls = 0;
  /** The latest `load()` call the committed render had seen. */
  #renderedLoad = 0;
  /**
   * The source stopped by `destroy()`, a destroy from outside, or a failed
   * build. No player is built for it again until the source changes or is
   * cleared, so a re-render does not rebuild what was just stopped.
   */
  #haltedSource: string | null = null;
  /**
   * True when `destroy()` halted a source before any build work started, until
   * the next reconcile: a `detach()` in between lifts the halt.
   */
  #undoableHalt = false;
  /** The embed factory, once imported. */
  #factory: FactoryModule | null = null;
  /** True while the factory is being imported. */
  #importing = false;

  /**
   * Create a controller. Touches nothing; the first `attach()` starts work.
   *
   * @param sink - Where state changes and events are reported
   */
  constructor(sink: ControllerSink) {
    this.#sink = sink;
  }

  /**
   * The component committed: take the latest settings and host element.
   *
   * @param settings - The latest settings
   * @param host - The element the container ref points at, or null
   * @param renderedLoad - The last `loading()` number the committed render had
   *   seen, 0 before the first
   */
  attach(settings: ControllerSettings, host: HTMLElement | null, renderedLoad: number): void {
    this.#settings = settings;
    this.#host = host;
    this.#renderedLoad = renderedLoad;
    this.#mounted = true;
    this.#schedule();
  }

  /**
   * The component's effect was cleaned up: on unmount, or before the next
   * `attach()` in the same commit. Teardown happens at the end of the tick
   * unless an `attach()` comes first.
   */
  detach(): void {
    // A StrictMode remount: React 19 runs a host's cleanup, which may call
    // destroy(), before this one
    if (this.#undoableHalt) {
      this.#undoableHalt = false;
      this.#haltedSource = null;
    }
    this.#mounted = false;
    this.#schedule();
  }

  /**
   * The current player, from the moment it is constructed (before its first
   * load finishes), or null when there is none.
   *
   * @returns The player, or null
   */
  get player(): CorePlayer | null {
    return this.#build?.player ?? null;
  }

  /**
   * Load a source on the current player, with per-load options.
   *
   * @param src - The source URL
   * @param options - Per-load options
   * @returns Resolves when the source has loaded, or at once without a player
   * @throws When the player has been destroyed
   */
  async load(src: string, options?: LoadOptions): Promise<void> {
    const player = this.player;
    if (!player) return;
    const marker = { src, call: ++this.#loadCalls, aged: false };
    this.#explicitLoad = marker;
    setTimeout(() => {
      marker.aged = true;
      this.#expireLoad(marker);
    }, 0);
    // React batches the render this asks for with a `src` set alongside this
    // call, so one commit brings both, however late React gets to it
    this.#sink.loading(marker.call);
    await player.load(src, options);
    // Core reports a failed load in state rather than by rejecting
    if (this.player === player && player.getState().error) this.#forgetLoad(marker);
  }

  /**
   * Unload the current player's source.
   *
   * @returns Resolves when unloaded, or at once without a player
   * @throws When the player has been destroyed
   */
  async unload(): Promise<void> {
    this.#explicitLoad = null;
    await this.player?.unload();
  }

  /**
   * Destroy the current player and remove its container; a build still pending
   * does not happen. A new one is built when the source changes, or after a
   * remount.
   *
   * @returns Resolves when the player, and any still being torn down, has been destroyed
   */
  destroy(): Promise<void> {
    // Halting the latest source stops a commit not yet applied, and a build
    // waiting on the factory or an old player
    const source = sourceOf(this.#settings.embed);
    if (this.#build || this.#teardowns.size > 0 || this.#importing) {
      this.#haltedSource = source;
      this.#undoableHalt = false;
    } else if (this.#mounted && this.#haltedSource !== source) {
      this.#haltedSource = source;
      this.#undoableHalt = true;
    }
    void this.#teardown();
    return Promise.all(this.#teardowns).then(() => {});
  }

  /**
   * Forget an explicit load, unless a newer `load()` has replaced it.
   *
   * @param marker - The load to forget
   */
  #forgetLoad(marker: ExplicitLoad): void {
    if (this.#explicitLoad === marker) this.#explicitLoad = null;
  }

  /**
   * Forget an explicit load whose tick has ended and whose render has committed.
   *
   * @param marker - The load
   */
  #expireLoad(marker: ExplicitLoad): void {
    if (marker.aged && marker.call <= this.#renderedLoad) this.#forgetLoad(marker);
  }

  /** Queue one reconcile for the end of this tick, however many changes land in it. */
  #schedule(): void {
    if (this.#queued) return;
    this.#queued = true;
    queueMicrotask(() => {
      this.#queued = false;
      this.#reconcile();
    });
  }

  /** Bring the player in line with the settings: build, tear down, rebuild, load, or apply live values. */
  #reconcile(): void {
    const build = this.#build;
    const host = this.#mounted ? this.#host : null;
    this.#undoableHalt = false;
    // Kept for this pass: these settings may be the first to carry its source
    const load = this.#explicitLoad;
    if (load) this.#expireLoad(load);

    if (!host) {
      if (build) void this.#teardown();
      return;
    }

    const config = this.#settings.embed;
    const source = sourceOf(config);

    if (!source) {
      this.#haltedSource = null;
      if (build) void this.#teardown();
      return;
    }

    if (build) {
      if (build.host !== host) {
        void this.#teardown();
      } else if (source !== build.source) {
        const consumed = load?.src === source;
        this.#explicitLoad = null;
        const rebuild =
          !build.ready || hasPerSourceSetting(build.config) || hasPerSourceSetting(config);
        if (rebuild) {
          void this.#teardown();
        } else {
          build.source = source;
          this.#applyLive(build, config);
          if (!consumed) build.player?.load(source).catch(() => {});
          return;
        }
      } else {
        this.#applyLive(build, config);
        return;
      }
    }

    if (source === this.#haltedSource) return;
    this.#haltedSource = null;
    this.#explicitLoad = null;
    this.#start(host, config, source);
  }

  /**
   * Build a player from the latest settings, once the factory is imported and
   * every earlier teardown has finished: the media session plugin clears the
   * browser-wide lock-screen handlers when it is destroyed, so an overlapping
   * new player would lose its own. Either wait ends in a new reconcile, so the
   * build uses the values current by then.
   *
   * @param host - The element to build in
   * @param config - The latest embed config
   * @param source - Its source
   */
  #start(host: HTMLElement, config: Partial<EmbedConfig>, source: string): void {
    if (this.#teardowns.size > 0) {
      if (this.#awaitingTeardowns) return;
      this.#awaitingTeardowns = true;
      void Promise.all(this.#teardowns).then(() => {
        this.#awaitingTeardowns = false;
        this.#schedule();
      });
      return;
    }

    const factory = this.#factory;
    if (!factory) {
      if (this.#importing) return;
      this.#importing = true;
      import('@scarlett-player/embed/factory').then(
        (module) => {
          this.#importing = false;
          this.#factory = module;
          this.#schedule();
        },
        (error: unknown) => {
          this.#importing = false;
          this.#haltedSource = source;
          this.#sink.failed(toError(error));
        }
      );
      return;
    }

    const container = host.ownerDocument.createElement('div');
    host.appendChild(container);

    const settings = this.#settings;
    const build: Build = {
      host,
      container,
      config,
      player: null,
      ready: false,
      source,
      live: liveValuesOf(config, settings.volume),
    };
    this.#build = build;

    factory
      .createEmbed(container, config, {
        onCreate: (player) => {
          build.player = player;
          this.#wire(build, player);
          if (build.live.volume !== undefined) player.setVolume(build.live.volume);
          for (const plugin of settings.plugins?.() ?? []) player.registerPlugin(plugin);
          this.#sink.player(player);
        },
      })
      .then(
        (player) => {
          // Null: destroyed during init from outside; the destroy listener handled it
          if (this.#build !== build || !player) return;
          build.ready = true;
          this.#sink.ready(player);
        },
        (error: unknown) => {
          if (this.#build === build) {
            this.#build = null;
            this.#haltedSource = build.source;
            container.remove();
            this.#sink.player(null);
          }
          this.#sink.failed(toError(error));
        }
      );
  }

  /**
   * Report the player's events and state while it is the current one.
   *
   * @param build - The build the player belongs to
   * @param player - The constructed player
   */
  #wire(build: Build, player: CorePlayer): void {
    for (const name of REPORTED_EVENTS) {
      player.on(name, (payload: unknown) => {
        if (this.#build === build || name === 'player:destroy') {
          this.#sink.event(name, payload as PlayerEventMap[typeof name]);
        }
      });
    }
    // Destroyed by someone else (`player.destroy()`, or a failing create):
    // drop the build rather than rebuild on the next render
    player.on('player:destroy', () => {
      if (this.#build === build) this.#lose(build);
    });
    player.subscribeToState((event) => {
      if (this.#build !== build) return;
      const key = MIRRORED_STATE.find((mirrored) => mirrored === event.key);
      if (key) this.#sink.state(key, event.value as StateStore[typeof key]);
    });
  }

  /**
   * Write the live values that changed since this build last applied them.
   *
   * @param build - The current build
   * @param config - The latest embed config
   */
  #applyLive(build: Build, config: Partial<EmbedConfig>): void {
    const player = build.player;
    if (!player) return;
    const next = liveValuesOf(config, this.#settings.volume);
    const last = build.live;
    build.live = { ...next, volume: next.volume ?? last.volume };
    if (next.poster !== last.poster) player.setPoster(next.poster);
    if (next.muted !== last.muted) player.setMuted(next.muted);
    if (next.autoplay !== last.autoplay) player.setAutoplay(next.autoplay);
    if (next.volume !== undefined && next.volume !== last.volume) player.setVolume(next.volume);
  }

  /**
   * Destroy the current build at once, without waiting for a pending load.
   * Its container is removed once the destroy has finished.
   *
   * @returns Resolves when the destroy has finished
   */
  #teardown(): Promise<void> {
    const build = this.#build;
    if (!build) return Promise.resolve();
    this.#build = null;
    this.#sink.player(null);
    return this.#track(build, build.player ? build.player.destroy() : Promise.resolve());
  }

  /**
   * The current build's player was destroyed from outside: forget the build,
   * and do not rebuild its source until it changes.
   *
   * @param build - The current build
   */
  #lose(build: Build): void {
    this.#build = null;
    this.#haltedSource = build.source;
    this.#sink.player(null);
    // Read destroy() a microtask later: inside its own `player:destroy` event
    // the shared destroy promise is not yet stored, and a second call would
    // resolve at once, before the plugins have finished.
    void this.#track(
      build,
      Promise.resolve().then(() => build.player?.destroy())
    );
  }

  /**
   * Remember a running teardown, so the next build waits for it, and remove
   * the build's container when it is done.
   *
   * @param build - The build being torn down
   * @param destroying - Its player's destroy
   * @returns Resolves when the teardown has finished
   */
  #track(build: Build, destroying: Promise<void>): Promise<void> {
    const done = destroying
      .catch(() => {})
      .then(() => {
        build.container.remove();
        this.#teardowns.delete(done);
      });
    this.#teardowns.add(done);
    return done;
  }
}

/**
 * The methods both the hook and the component's ref offer, bound to one
 * controller. Each acts on the current player and does nothing without one.
 *
 * @param controller - The controller
 * @returns The methods
 */
export function createMethods(controller: PlayerController) {
  return {
    play: async (): Promise<void> => {
      await controller.player?.play();
    },
    pause: (): void => controller.player?.pause(),
    seek: (time: number): void => controller.player?.seek(time),
    load: (src: string, options?: LoadOptions): Promise<void> => controller.load(src, options),
    unload: (): Promise<void> => controller.unload(),
    setVolume: (volume: number): void => controller.player?.setVolume(volume),
    setMuted: (muted: boolean): void => controller.player?.setMuted(muted),
    setPoster: (url: string): void => controller.player?.setPoster(url),
    setPlaybackRate: (rate: number): void => controller.player?.setPlaybackRate(rate),
    requestFullscreen: async (): Promise<void> => {
      await controller.player?.requestFullscreen();
    },
    exitFullscreen: async (): Promise<void> => {
      await controller.player?.exitFullscreen();
    },
    toggleFullscreen: async (): Promise<void> => {
      await controller.player?.toggleFullscreen();
    },
    getQualities: (): QualityLevel[] => controller.player?.getQualities() ?? [],
    setQuality: (index: number): void => controller.player?.setQuality(index),
    getCurrentQuality: (): number => controller.player?.getCurrentQuality() ?? -1,
    requestAirPlay: (): void => controller.player?.requestAirPlay(),
    requestChromecast: async (): Promise<void> => {
      await controller.player?.requestChromecast();
    },
    stopCasting: (): void => controller.player?.stopCasting(),
    seekToLive: (): void => controller.player?.seekToLive(),
    getState: (): Readonly<StateStore> | undefined => controller.player?.getState(),
    getPlugin: <T extends Plugin>(name: string): T | null =>
      controller.player?.getPlugin<T>(name) ?? null,
    registerPlugin: (plugin: Plugin): void => controller.player?.registerPlugin(plugin),
    destroy: (): Promise<void> => controller.destroy(),
  };
}

/** The methods {@link createMethods} returns. */
export type ControllerMethods = ReturnType<typeof createMethods>;
