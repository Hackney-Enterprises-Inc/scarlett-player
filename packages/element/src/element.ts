/**
 * The `<scarlett-player>` element class.
 *
 * Safe to import anywhere, Node included: the class extends `HTMLElement` only
 * where one exists, and nothing at module scope touches `customElements`,
 * `window` or the document. `./define` is what registers the tag.
 *
 * @packageDocumentation
 */

import {
  injectSharedStyles,
  type LoadOptions,
  type Plugin,
  type PlayerEventMap,
  type QualityLevel,
  type ReleaseStyles,
  type ScarlettPlayer,
  type StateStore,
} from '@scarlett-player/core';
import {
  createEmbed,
  parseDataAttributes,
  PARSED_ATTRIBUTES,
  type EmbedConfig,
  type PlaylistItem,
  type WatermarkConfig,
} from '@scarlett-player/embed/factory';

/**
 * The events `<scarlett-player>` dispatches, by name, with the type of each
 * event's `detail`. The names match the Vue wrapper's emits, except
 * `scarlettfullscreenchange` (Vue's `fullscreenchange`): a DOM event under that
 * name would collide with the browser's own, which bubbles through the element.
 *
 * Every one is a `CustomEvent` that does not bubble and is not composed:
 * listen on the element itself.
 */
export interface ScarlettPlayerElementEventMap {
  /** A build finished initialising; `detail` is the core player. */
  ready: CustomEvent<ScarlettPlayer>;
  /** Playback started. */
  play: CustomEvent<undefined>;
  /** Playback paused. */
  pause: CustomEvent<undefined>;
  /** A seek started. */
  seeking: CustomEvent<{ time: number }>;
  /** A seek finished. */
  seeked: CustomEvent<undefined>;
  /** The position moved; read `duration` from the element. */
  timeupdate: CustomEvent<{ currentTime: number }>;
  /** Volume or mute changed. */
  volumechange: CustomEvent<{ volume: number; muted: boolean }>;
  /** Playback rate changed. */
  ratechange: CustomEvent<{ rate: number }>;
  /** Playback reached the end. */
  ended: CustomEvent<undefined>;
  /** The player reported an error, or a build failed (then `detail` is the thrown `Error`). */
  error: CustomEvent<PlayerEventMap['error'] | Error>;
  /** A source loaded. */
  loaded: CustomEvent<PlayerEventMap['media:loaded']>;
  /** A source's metadata loaded. */
  loadedmetadata: CustomEvent<PlayerEventMap['media:loadedmetadata']>;
  /** The quality level changed. */
  qualitychange: CustomEvent<{ quality: string; auto: boolean }>;
  /** The available quality levels are known. */
  qualitylevels: CustomEvent<PlayerEventMap['quality:levels']>;
  /** Fullscreen was entered or left. */
  scarlettfullscreenchange: CustomEvent<{ fullscreen: boolean }>;
  /** A player was destroyed: on teardown, on a rebuild, or through `destroy()`. */
  destroy: CustomEvent<undefined>;
}

/**
 * Returns the extra plugins for one build, such as Cast, AirPlay or WHEP.
 *
 * Called once for every build, so each player gets its own instances.
 */
export type ScarlettPlayerPluginsFactory = () => Plugin[];

/** Core events forwarded as element events, core name first. */
const FORWARDED_EVENTS = [
  ['player:destroy', 'destroy'],
  ['playback:play', 'play'],
  ['playback:pause', 'pause'],
  ['playback:seeking', 'seeking'],
  ['playback:seeked', 'seeked'],
  ['playback:timeupdate', 'timeupdate'],
  ['playback:ended', 'ended'],
  ['playback:ratechange', 'ratechange'],
  ['media:loaded', 'loaded'],
  ['media:loadedmetadata', 'loadedmetadata'],
  ['volume:change', 'volumechange'],
  ['quality:change', 'qualitychange'],
  ['quality:levels', 'qualitylevels'],
  ['fullscreen:change', 'scarlettfullscreenchange'],
  ['error', 'error'],
] as const satisfies ReadonlyArray<
  readonly [keyof PlayerEventMap, keyof ScarlettPlayerElementEventMap]
>;

/** One player build: its container, the config it was built from, and what it has applied. */
interface Build {
  /** The child `<div>` this build renders into, removed on teardown. */
  container: HTMLDivElement;
  /** The config the player was built with: the source of the rebuild rule. */
  config: Partial<EmbedConfig>;
  /** The player, from `onCreate`; null only when the create failed before it. */
  player: ScarlettPlayer | null;
  /** True once `createEmbed` has resolved with the player. */
  ready: boolean;
  /**
   * The configured source this build last acted on (built from or loaded).
   * Compared with the latest config's, so a `load()` call never makes an
   * unrelated attribute change reload the configured source.
   */
  source: string;
  /** The live values last applied, so only a change is written. */
  live: LiveValues;
}

/** The settings that change on a running player rather than rebuilding it. */
interface LiveValues {
  poster: string;
  muted: boolean;
  autoplay: boolean;
  volume: number | undefined;
}

/** Properties that may be set before the element is upgraded, and so shadow the accessors. */
const UPGRADED_PROPERTIES = [
  'src',
  'poster',
  'muted',
  'autoplay',
  'volume',
  'playlist',
  'watermark',
  'plugins',
] as const;

/**
 * `HTMLElement` where it exists. In Node there is none, and a class that
 * extends `undefined` throws when the module is evaluated, so the import of
 * this package would throw; a plain class stands in so the import succeeds.
 */
const ElementBase: typeof HTMLElement =
  typeof HTMLElement === 'undefined'
    ? (class {} as unknown as typeof HTMLElement)
    : HTMLElement;

/**
 * Whether a config carries a setting that belongs to one source.
 *
 * A source change on a player built with any of these, or towards a config
 * that has one, rebuilds the player instead of calling `load()`: analytics
 * would report the next video under the old id, a playlist, chapters, clips
 * or caption sources describe the old video, title/artist/album/artwork and
 * the share or embed URL name it, and start time and playback rate are set on
 * the media element once, at build.
 *
 * @param config - A merged config
 * @returns True when a source change must rebuild
 */
function hasPerSourceSetting(config: Partial<EmbedConfig>): boolean {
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
 * @param config - A merged config
 * @returns The source, or '' when there is none
 */
function sourceOf(config: Partial<EmbedConfig>): string {
  return config.src || config.playlist?.[0]?.src || '';
}

/**
 * The live values a config asks for. Absent `poster`, `muted` and `autoplay`
 * are their defaults ('' and false), so removing one returns it to default.
 *
 * @param config - A merged config
 * @param volume - The `volume` property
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
 * `<scarlett-player>`: a Scarlett Player built by the embed factory, from the
 * same attributes the CDN embed reads.
 *
 * Light DOM, `display: block` (a zero-specificity rule, so a host's own CSS
 * wins). Each build renders into its own child `<div>`, removed on teardown.
 *
 * Lifecycle:
 * - No player exists until the element is connected and has a usable `src`
 *   or playlist, from an attribute or a property.
 * - Changes made in the same tick are applied once, the first build included,
 *   so properties set on the line after the element is upgraded still count.
 * - `src`, `poster`, `muted`, `autoplay` and `volume` update the running
 *   player. A `src` change calls `load()`, unless the config the player was
 *   built with, or the latest one, has a per-source setting (analytics, clips,
 *   chapters, caption sources, a playlist, title/artist/album/artwork, share
 *   or embed URL, start time, playback rate): then the player is rebuilt from
 *   the latest config. Every other attribute and property is read when a
 *   player is built.
 * - A rebuild waits for the old player's `destroy()` before building the new
 *   one. Nothing waits for a pending load: removing the element or its last
 *   source destroys the player at once, and a new `src` during a build
 *   destroys it, then builds again with the latest values.
 * - Moving the element in the DOM keeps the player: teardown waits a
 *   microtask and checks `isConnected`.
 * - A player destroyed by someone else (`el.player.destroy()`) is dropped and
 *   its container removed. Its source is not built again until the source
 *   changes, the element is reconnected, or a change follows `destroy()`.
 *
 * Attributes: exactly those `parseDataAttributes()` reads (`observedAttributes`
 * is `PARSED_ATTRIBUTES`). Properties: `src`, `poster`, `muted`, `autoplay`,
 * `playlist` (any value but `null`/`undefined` wins over the attribute), and
 * the property-only `volume`, `watermark` and `plugins`.
 *
 * Events: see {@link ScarlettPlayerElementEventMap}. Methods and getters
 * match the Vue wrapper's exposed API and act on the current player; before
 * there is one they do nothing and the getters return defaults.
 */
export class ScarlettPlayerElement extends ElementBase {
  /**
   * The attributes the element watches: every name `parseDataAttributes()` reads.
   *
   * @returns The attribute names
   */
  static get observedAttributes(): string[] {
    return [...PARSED_ATTRIBUTES];
  }

  /** The current build, or null when there is no player. */
  #build: Build | null = null;
  /** Teardowns still running; a build waits for all of them. */
  readonly #teardowns = new Set<Promise<void>>();
  /** True while a build is waiting for the teardowns above. */
  #awaitingTeardowns = false;
  /** True while a reconcile is queued for the end of this tick. */
  #queued = false;
  /** Counts the `destroy()` calls that dropped queued work: what was queued before one does nothing. */
  #destroys = 0;
  /** Releases this element's claim on the `display: block` stylesheet. */
  #releaseStyles: ReleaseStyles | null = null;
  /** The source of a `load()` call made this tick: the next reconcile takes it. */
  #explicitLoadSrc: string | null = null;
  /** The source of a player destroyed from outside: not built again while it is current. */
  #haltedSource: string | null = null;

  #src: string | undefined;
  #poster: string | undefined;
  #muted: boolean | undefined;
  #autoplay: boolean | undefined;
  #volume: number | undefined;
  #playlist: PlaylistItem[] | undefined;
  #watermark: WatermarkConfig | undefined;
  #plugins: ScarlettPlayerPluginsFactory | undefined;

  /** Create the element. A property set before the upgrade is moved onto its accessor. */
  constructor() {
    super();
    const self = this as unknown as Record<string, unknown>;
    for (const name of UPGRADED_PROPERTIES) {
      if (Object.prototype.hasOwnProperty.call(self, name)) {
        const value = self[name];
        delete self[name];
        self[name] = value;
      }
    }
  }

  // ===== Lifecycle callbacks =====

  /** Custom element callback: claims the stylesheet and schedules a build. */
  connectedCallback(): void {
    if (!this.#releaseStyles) {
      const tag = this.localName;
      this.#releaseStyles = injectSharedStyles(
        `${tag}-element-styles`,
        `:where(${tag}) { display: block; }`
      );
    }
    this.#schedule();
  }

  /** Custom element callback: schedules teardown, which a move in the same tick cancels. */
  disconnectedCallback(): void {
    this.#schedule();
  }

  /**
   * Custom element callback: schedules an update for a changed attribute.
   *
   * @param _name - The attribute
   * @param oldValue - Its previous value
   * @param newValue - Its new value
   */
  attributeChangedCallback(_name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue !== newValue) this.#schedule();
  }

  // ===== Configuration properties =====

  /**
   * The source URL. Setting it wins over the `src`/`data-src`/`href`
   * attributes; `null` or `undefined` hands back to them, '' means no source.
   * Live: see the class notes for when a change loads and when it rebuilds.
   *
   * @returns The property, else the attribute, else ''
   */
  get src(): string {
    return this.#src ?? this.#attribute('data-src', 'src', 'href') ?? '';
  }

  set src(value: string | null | undefined) {
    this.#src = value ?? undefined;
    this.#schedule();
  }

  /**
   * The poster URL. Wins over the `poster`/`data-poster` attributes; `null`
   * or `undefined` hands back to them. Live: removing it clears the poster.
   *
   * @returns The property, else the attribute, else ''
   */
  get poster(): string {
    return this.#poster ?? this.#attribute('data-poster', 'poster') ?? '';
  }

  set poster(value: string | null | undefined) {
    this.#poster = value ?? undefined;
    this.#schedule();
  }

  /**
   * Muted. Setting it wins over the `muted`/`data-muted` attributes; `null`
   * or `undefined` hands back to them, and with neither the player is
   * unmuted. Live.
   *
   * @returns The player's muted state, or the configured one before a player exists
   */
  get muted(): boolean {
    return this.player ? this.player.muted : (this.#config().muted ?? false);
  }

  set muted(value: boolean | null | undefined) {
    this.#muted = value ?? undefined;
    this.#schedule();
  }

  /**
   * Autoplay. Setting it wins over the `autoplay`/`data-autoplay` attributes;
   * `null` or `undefined` hands back to them, and with neither it is off. Live:
   * it decides whether the next load plays.
   *
   * @returns The player's autoplay state, or the configured one before a player exists
   */
  get autoplay(): boolean {
    return this.player ? this.player.autoplay : (this.#config().autoplay ?? false);
  }

  set autoplay(value: boolean | null | undefined) {
    this.#autoplay = value ?? undefined;
    this.#schedule();
  }

  /**
   * Volume, 0 to 1. Property only (the embed config has no volume); set on
   * each player as it is created, and live after. `null` or `undefined`
   * leaves the player's volume as it is.
   *
   * @returns The player's volume, or the configured one (default 1) before a player exists
   */
  get volume(): number {
    return this.player ? this.player.volume : (this.#volume ?? 1);
  }

  set volume(value: number | null | undefined) {
    this.#volume = value ?? undefined;
    this.#schedule();
  }

  /**
   * Playlist items. Wins over `data-playlist`; `null` or `undefined` hands
   * back to it. Read when a player is built; a playlist also makes a `src`
   * change rebuild.
   *
   * @returns The property, or undefined when unset
   */
  get playlist(): PlaylistItem[] | undefined {
    return this.#playlist;
  }

  set playlist(value: PlaylistItem[] | null | undefined) {
    this.#playlist = value ?? undefined;
    this.#schedule();
  }

  /**
   * Watermark overlay config. Property only; read when a player is built.
   *
   * @returns The property, or undefined when unset
   */
  get watermark(): WatermarkConfig | undefined {
    return this.#watermark;
  }

  set watermark(value: WatermarkConfig | null | undefined) {
    this.#watermark = value ?? undefined;
    this.#schedule();
  }

  /**
   * Extra plugins (Cast, AirPlay, WHEP): a function called for each build,
   * whose plugins are registered before the player initialises. Property only;
   * a change takes effect on the next build.
   *
   * @returns The property, or undefined when unset
   */
  get plugins(): ScarlettPlayerPluginsFactory | undefined {
    return this.#plugins;
  }

  set plugins(value: ScarlettPlayerPluginsFactory | null | undefined) {
    this.#plugins = value ?? undefined;
    this.#schedule();
  }

  // ===== Player access =====

  /**
   * The core player of the current build, from the moment it is constructed
   * (before its first load finishes), or null when there is none.
   *
   * @returns The player, or null
   */
  get player(): ScarlettPlayer | null {
    return this.#build?.player ?? null;
  }

  /**
   * Play.
   *
   * @returns Resolves when the player has started, or at once without a player
   */
  async play(): Promise<void> {
    await this.player?.play();
  }

  /** Pause. */
  pause(): void {
    this.player?.pause();
  }

  /**
   * Seek.
   *
   * @param time - Position in seconds
   */
  seek(time: number): void {
    this.player?.seek(time);
  }

  /**
   * Set the running player's volume (the `volume` property is not changed).
   *
   * @param volume - 0 to 1
   */
  setVolume(volume: number): void {
    this.player?.setVolume(volume);
  }

  /**
   * Set the running player's muted state (the `muted` property is not changed).
   *
   * @param muted - Mute flag
   */
  setMuted(muted: boolean): void {
    this.player?.setMuted(muted);
  }

  /**
   * Set the running player's poster (the `poster` property is not changed).
   *
   * @param url - Image URL, or '' to clear it
   */
  setPoster(url: string): void {
    this.player?.setPoster(url);
  }

  /**
   * Set the playback rate.
   *
   * @param rate - 1 is normal speed
   */
  setPlaybackRate(rate: number): void {
    this.player?.setPlaybackRate(rate);
  }

  /**
   * The available quality levels.
   *
   * @returns The levels, or [] without a player
   */
  getQualities(): QualityLevel[] {
    return this.player?.getQualities() ?? [];
  }

  /**
   * Select a quality level.
   *
   * @param index - Level index, or -1 for automatic
   */
  setQuality(index: number): void {
    this.player?.setQuality(index);
  }

  /**
   * The current quality level.
   *
   * @returns Its index, or -1 without a player
   */
  getCurrentQuality(): number {
    return this.player?.getCurrentQuality() ?? -1;
  }

  /**
   * Put the player into fullscreen. Overrides `Element.requestFullscreen()`
   * so the player's own fullscreen handling (and its events) are used.
   *
   * @returns Resolves once the browser has accepted or refused, or at once without a player
   */
  override async requestFullscreen(): Promise<void> {
    await this.player?.requestFullscreen();
  }

  /**
   * Leave fullscreen.
   *
   * @returns Resolves once the browser has accepted or refused, or at once without a player
   */
  async exitFullscreen(): Promise<void> {
    await this.player?.exitFullscreen();
  }

  /**
   * Toggle fullscreen.
   *
   * @returns Resolves once the browser has accepted or refused, or at once without a player
   */
  async toggleFullscreen(): Promise<void> {
    await this.player?.toggleFullscreen();
  }

  /** Open the AirPlay picker (needs an AirPlay plugin, through `plugins`). */
  requestAirPlay(): void {
    this.player?.requestAirPlay();
  }

  /**
   * Start Chromecast (needs a Chromecast plugin, through `plugins`).
   *
   * @returns Resolves when the request settles, or at once without a player
   */
  async requestChromecast(): Promise<void> {
    await this.player?.requestChromecast();
  }

  /** Stop AirPlay or Chromecast. */
  stopCasting(): void {
    this.player?.stopCasting();
  }

  /** Jump to the live edge of a live stream. */
  seekToLive(): void {
    this.player?.seekToLive();
  }

  /**
   * The player's state snapshot.
   *
   * @returns The state, or undefined without a player
   */
  getState(): Readonly<StateStore> | undefined {
    return this.player?.getState();
  }

  /**
   * A registered plugin by name.
   *
   * @param name - Plugin name
   * @returns The plugin, or null
   */
  getPlugin<T extends Plugin>(name: string): T | null {
    return this.player?.getPlugin<T>(name) ?? null;
  }

  /**
   * Register a plugin on the current player only. To have a plugin on every
   * build, use the `plugins` property.
   *
   * @param plugin - The plugin
   */
  registerPlugin(plugin: Plugin): void {
    this.player?.registerPlugin(plugin);
  }

  /**
   * Load a source on the current player, with per-load options. The `src`
   * property and attributes are not changed. A `src` change to the same
   * source in the same tick is not loaded a second time, unless the rebuild
   * rule applies to it (see the class notes), which then rebuilds.
   *
   * @param src - The source URL
   * @param options - Per-load options; `autoplay` decides for this load only
   * @returns Resolves when the source has loaded, or at once without a player
   * @throws When the player has been destroyed
   */
  async load(src: string, options?: LoadOptions): Promise<void> {
    const player = this.player;
    if (!player) return;
    this.#explicitLoadSrc = src;
    // This tick's reconcile takes the marker, so one is queued if none is
    this.#schedule();
    await player.load(src, options);
  }

  /**
   * Unload the source; the player stays usable for the next `load()`.
   *
   * @returns Resolves when unloaded, or at once without a player
   * @throws When the player has been destroyed
   */
  async unload(): Promise<void> {
    // Whatever was loaded is leaving, so a `src` change to it has to load it
    this.#explicitLoadSrc = null;
    await this.player?.unload();
  }

  /**
   * Destroy the current player and remove its container. The next change to
   * an attribute or property, or reconnecting the element, builds a new one;
   * a change or build still pending from before this call does not.
   *
   * @returns Resolves when the player, and any still being torn down, has been destroyed
   */
  destroy(): Promise<void> {
    // Drop the queued reconcile and any build waiting for a teardown. Not on a
    // disconnected element: nothing builds there, and its reconcile has to run
    if (this.isConnected) {
      this.#destroys += 1;
      this.#queued = false;
      this.#awaitingTeardowns = false;
    }
    this.#explicitLoadSrc = null;
    this.#haltedSource = null;
    void this.#teardown();
    return Promise.all(this.#teardowns).then(() => {});
  }

  // ===== Read-only state =====

  /** @returns Whether the player is playing (false without one) */
  get playing(): boolean {
    return this.player?.playing ?? false;
  }

  /** @returns Whether the player is paused (true without one) */
  get paused(): boolean {
    return this.player?.paused ?? true;
  }

  /** @returns Position in seconds (0 without a player) */
  get currentTime(): number {
    return this.player?.currentTime ?? 0;
  }

  /** @returns Duration in seconds (0 without a player) */
  get duration(): number {
    return this.player?.duration ?? 0;
  }

  /** @returns Playback rate (1 without a player) */
  get playbackRate(): number {
    return this.player?.playbackRate ?? 1;
  }

  /** @returns Buffered fraction, 0 to 1 (0 without a player) */
  get bufferedAmount(): number {
    return this.player?.bufferedAmount ?? 0;
  }

  /** @returns Whether the player is fullscreen (false without one) */
  get fullscreen(): boolean {
    return this.player?.fullscreen ?? false;
  }

  /** @returns Whether the source is live (false without a player) */
  get live(): boolean {
    return this.player?.live ?? false;
  }

  // ===== Internals =====

  /**
   * The first of the given attributes that is present.
   *
   * @param names - Attribute names, in priority order
   * @returns Its value, or null
   */
  #attribute(...names: string[]): string | null {
    for (const name of names) {
      const value = this.getAttribute(name);
      if (value !== null) return value;
    }
    return null;
  }

  /**
   * The latest config: the attributes, with every set property over them.
   *
   * @returns The merged config
   */
  #config(): Partial<EmbedConfig> {
    const config = parseDataAttributes(this);
    if (this.#src !== undefined) config.src = this.#src;
    if (this.#poster !== undefined) config.poster = this.#poster;
    if (this.#muted !== undefined) config.muted = this.#muted;
    if (this.#autoplay !== undefined) config.autoplay = this.#autoplay;
    if (this.#playlist !== undefined) config.playlist = this.#playlist;
    if (this.#watermark !== undefined) config.watermark = this.#watermark;
    if (!config.src) delete config.src;
    return config;
  }

  /** Queue one reconcile for the end of this tick, however many changes land in it. */
  #schedule(): void {
    if (this.#queued) return;
    this.#queued = true;
    const destroys = this.#destroys;
    queueMicrotask(() => {
      // Dropped by a destroy(); a change made after it queued its own
      if (destroys !== this.#destroys) return;
      this.#queued = false;
      this.#reconcile();
    });
  }

  /**
   * Bring the player in line with the element: build, tear down, rebuild,
   * load, or apply live values.
   */
  #reconcile(): void {
    const build = this.#build;
    // A `load()` call covers only a `src` change made in its own tick
    const explicit = this.#explicitLoadSrc;
    this.#explicitLoadSrc = null;

    if (!this.isConnected) {
      this.#haltedSource = null;
      if (build) void this.#teardown();
      this.#releaseStyles?.();
      this.#releaseStyles = null;
      return;
    }

    const config = this.#config();
    const source = sourceOf(config);

    if (!source) {
      this.#haltedSource = null;
      if (build) void this.#teardown();
      return;
    }

    if (build) {
      if (source !== build.source) {
        const consumed = explicit === source;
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
    this.#start(config, source);
  }

  /**
   * Build a player from the latest config, once every earlier teardown has
   * finished: the media session plugin clears the browser-wide lock-screen
   * handlers when it is destroyed, so an overlapping new player would lose
   * its own.
   *
   * @param config - The latest config
   * @param source - Its source
   */
  #start(config: Partial<EmbedConfig>, source: string): void {
    if (this.#teardowns.size > 0) {
      if (this.#awaitingTeardowns) return;
      this.#awaitingTeardowns = true;
      const destroys = this.#destroys;
      void Promise.all(this.#teardowns).then(() => {
        if (destroys !== this.#destroys) return;
        this.#awaitingTeardowns = false;
        // Reconcile again rather than build: the values may have changed meanwhile
        this.#schedule();
      });
      return;
    }

    const container = this.ownerDocument.createElement('div');
    this.appendChild(container);

    const build: Build = {
      container,
      config,
      player: null,
      ready: false,
      source,
      live: liveValuesOf(config, this.#volume),
    };
    this.#build = build;

    createEmbed(container, config, {
      onCreate: (player) => {
        build.player = player;
        // First, so a `destroy` listener already sees the element without it.
        // The element's own teardowns let go of the build before destroying.
        player.on('player:destroy', () => {
          if (this.#build === build) this.#lose(build);
        });
        this.#forwardEvents(player);
        if (build.live.volume !== undefined) player.setVolume(build.live.volume);
        for (const plugin of this.#plugins?.() ?? []) player.registerPlugin(plugin);
      },
    }).then(
      (player) => {
        // Null: destroyed during init from outside, and `#lose` has handled it
        if (this.#build !== build || !player) return;
        build.ready = true;
        this.#dispatch('ready', player);
      },
      (error: unknown) => {
        if (this.#build === build) {
          this.#build = null;
          container.remove();
        }
        // A failing create destroys its own player, which `#lose` saw: that
        // is no outside destroy, so the next change tries the source again
        if (this.#haltedSource === build.source) this.#haltedSource = null;
        this.#dispatch('error', error instanceof Error ? error : new Error(String(error)));
      }
    );
  }

  /**
   * Write the live values that changed since this build last applied them.
   *
   * @param build - The current build
   * @param config - The latest config
   */
  #applyLive(build: Build, config: Partial<EmbedConfig>): void {
    const player = build.player;
    if (!player) return;
    const next = liveValuesOf(config, this.#volume);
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
    return this.#track(build, build.player ? build.player.destroy() : Promise.resolve());
  }

  /**
   * The current build's player was destroyed from outside: forget the build,
   * and do not build its source again until it changes.
   *
   * @param build - The current build
   */
  #lose(build: Build): void {
    this.#build = null;
    this.#haltedSource = build.source;
    // Read destroy() a microtask later: inside its own `player:destroy` event
    // the shared destroy promise is not yet stored, and a second call would
    // resolve at once, before the plugins have finished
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

  /**
   * Re-dispatch the player's events as element events.
   *
   * @param player - A player this element built
   */
  #forwardEvents(player: ScarlettPlayer): void {
    for (const [coreEvent, elementEvent] of FORWARDED_EVENTS) {
      player.on(coreEvent as keyof PlayerEventMap, (payload: unknown) =>
        this.#dispatch(elementEvent, payload)
      );
    }
  }

  /**
   * Dispatch a non-bubbling `CustomEvent` on the element.
   *
   * @param name - The event name
   * @param detail - The payload
   */
  #dispatch(name: keyof ScarlettPlayerElementEventMap, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: false, composed: false }));
  }
}
