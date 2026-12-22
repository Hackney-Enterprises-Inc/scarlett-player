/**
 * Shared HLS provider factory.
 *
 * The full (`index.ts`) and light (`light.ts`) entries are thin wrappers
 * around this one factory, differing only in which hls.js loader module
 * they inject and how they label themselves. Every piece of error
 * handling, retry, reconnect, teardown, and playlist-validation machinery
 * lives here EXACTLY ONCE, so the two builds can never drift apart again
 * (the pre-1.2.0 light build shipped without any of the hardening).
 *
 * Features:
 * - Lazy loading of hls.js
 * - Native HLS fallback for Safari
 * - Quality level management
 * - Error recovery, auto-reconnect, load watchdog
 * - Playlist refresh validation
 * - Live stream support
 */

import { ErrorCode } from '@scarlett-player/core';
import type { IPluginAPI, PluginType, PlayerErrorDetail } from '@scarlett-player/core';
import type {
  HLSPluginConfig,
  HLSQualityLevel,
  HLSError,
  HLSLiveInfo,
  IHLSPlugin,
  HLSDiagnostics,
  HlsInstance,
  HlsConstructor,
  HlsSupportProbes,
} from './types';
import { audioTrackIndex, setupHlsEventHandlers, setupVideoEventHandlers } from './event-map';
import type { NativeReloadContext } from './event-map';
import type { PlaybackGate } from './event-map';
import { createMediaTypeClassifier } from './media-type';
import type { MediaTypeClassifier } from './media-type';
import {
  computeLiveMetrics,
  DEFAULT_TARGET_LATENCY,
  resetLiveMetrics,
  type HlsLevelDetails,
  type LiveMetrics,
} from './live-metrics';
import { mapLevels, formatLevel, getInitialBandwidthEstimate } from './quality';
import { createValidatingPlaylistLoader, PLAYLIST_INVALID_TEXT } from './playlist-validation';
import { sanitizeUrl } from './sanitize-url';
import { PKG_VERSION } from './version';

/**
 * The loader-module surface a build variant injects: the full build passes
 * the `hls-loader` namespace, the light build `hls-loader-light`.
 */
export interface HlsLoaderModule {
  /** Whether the browser supports native HLS (Safari/iOS) */
  supportsNativeHLS(): boolean;
  /** Whether HLS playback is supported at all (native or hls.js) */
  isHLSSupported(): boolean;
  /** Whether hls.js (MSE) is supported */
  isHlsJsSupported(): boolean;
  /** What every support probe answers, for the SOURCE_NOT_SUPPORTED fatal */
  describeSupport(): HlsSupportProbes;
  /** Lazily load the hls.js constructor */
  loadHlsJs(): Promise<HlsConstructor>;
  /** Create an hls.js instance (loader must be loaded first) */
  createHlsInstance(config?: Record<string, unknown>): HlsInstance;
  /** Cached hls.js constructor, or null before loadHlsJs() resolves */
  getHlsConstructor(): HlsConstructor | null;
}

/**
 * One-line summary of the support probes for an error message.
 *
 * @param probes - A loader's describeSupport() result
 * @returns e.g. `native: ''/'', MediaSource: undefined, ManagedMediaSource:
 *   function, WebKitMediaSource: undefined, hls.js: not loaded`
 */
function summarizeSupport(probes: HlsSupportProbes): string {
  const native = `'${probes.canPlayType['application/vnd.apple.mpegurl']}'/'${probes.canPlayType['application/x-mpegURL']}'`;
  const hlsJs = probes.hlsJsLoaded ? `isSupported ${String(probes.hlsJsSupported)}` : 'not loaded';

  return [
    `native: ${native}`,
    `MediaSource: ${probes.MediaSource}`,
    `ManagedMediaSource: ${probes.ManagedMediaSource}`,
    `WebKitMediaSource: ${probes.WebKitMediaSource}`,
    `hls.js: ${hlsJs}`,
  ].join(', ');
}

/** Build-variant labels for plugin metadata and log lines. */
export interface HlsPluginVariant {
  /** Plugin display name (e.g. "HLS Provider (Light)") */
  name: string;
  /** Plugin description */
  description: string;
  /** Suffix appended to lifecycle log lines ('' or ' (light)') */
  logSuffix: string;
  /** Engine label used in load log lines ('hls.js' or 'hls.js/light') */
  engineLabel: string;
}

/** Default HLS config */
const DEFAULT_CONFIG: HLSPluginConfig = {
  debug: false,
  autoStartLoad: true,
  startPosition: -1,
  lowLatencyMode: false,
  maxBufferLength: 30,
  maxMaxBufferLength: 600,
  backBufferLength: 30,
  enableWorker: true,
  capLevelToPlayerSize: true,
  // Error recovery settings
  maxNetworkRetries: 3,
  maxMediaRetries: 2,
  retryDelayMs: 1000,
  retryBackoffFactor: 2,
  // Load watchdog: never leave the viewer on an endless spinner. One 30 s
  // ceiling over the whole load (retries included), well past a healthy
  // cold start; a load that hits it hands off to auto-reconnect rather than
  // ending in a dead-end error (HEI-SCARLETT-57, Sentry TSP-WEB-2G9)
  loadTimeoutMs: 30000,
  // Self-healing: reconnect automatically after fatal errors mid-playback
  autoReconnect: true,
  reconnectBaseDelayMs: 2000,
  reconnectMaxDelayMs: 30000,
  reconnectWindowMs: 300000,
  // Stall ceiling: a mid-playback stall that survives reconnects for this
  // long ends in a fatal error instead of an endless silent rebuffer
  // (HEI-SCARLETT-70)
  stallTimeoutMs: 120000,
  // Never index a malformed live playlist refresh blindly
  validatePlaylists: true,
};

/**
 * Playback rate ceiling used to catch back up to the live edge when low
 * latency was requested. hls.js defaults `maxLiveSyncPlaybackRate` to 1, which
 * disables catch-up entirely; this single default is the difference between
 * "LL-HLS parses" and "LL-HLS works". Overridable per host.
 */
const LL_CATCH_UP_PLAYBACK_RATE = 1.1;

/** hls.js error details that occur before a manifest has ever parsed */
const MANIFEST_PHASE_ERRORS = [
  'manifestLoadError',
  'manifestLoadTimeOut',
  'manifestParsingError',
];

/**
 * Floor on how late a stall-watchdog check or the stall ceiling may run before
 * the gap reads as a suspended page rather than a stall, in milliseconds.
 * Decoupled from the tick: the native live watchdog ticks every second, and
 * iOS timer coalescing routinely delays a tick by a few seconds, which must
 * not read as a suspension (it would reset the clock, so nothing would ever
 * be detected).
 */
const SUSPEND_GAP_FLOOR_MS = 10000;

/** Stall-watchdog tick on a native live stream, in milliseconds. */
const NATIVE_LIVE_TICK_MS = 1000;

/** Default stalled time before a native live stall is nudged, in milliseconds. */
const DEFAULT_LIVE_STALL_NUDGE_MS = 4000;

/** One-shot stall-ceiling grace after a seek or metadata re-base, in milliseconds. */
const STALL_REBASE_GRACE_MS = 1000;

/**
 * Where a native source is in its load, per source.
 *
 * `deferred`: no `src` yet, waiting for play intent (`autoStartLoad: false`).
 * `loading`: `src` set, no metadata yet. `loaded`: metadata arrived.
 * `released`: `src` removed after a long live pause (`nativePauseReleaseMs`),
 * waiting for play intent. `none`: no native source.
 */
type NativeLoadPhase = 'none' | 'deferred' | 'loading' | 'loaded' | 'released';

/** What the attach half of a native load hands to the fetch half. */
interface NativeAttachment {
  /** The media element the handlers are attached to */
  videoEl: HTMLVideoElement;
  /**
   * True from the moment a provider reload starts until its load settles; the
   * element handlers read it to tag a failed reload (TSP-571).
   */
  reloadInFlight: boolean;
}

/**
 * Message of a load that hit `loadTimeoutMs`, identical on the native and
 * hls.js paths. Hosts' Sentry groups on it (TSP-WEB-2G9, TSP-WEB-2FJ). The
 * fatal carrying it also carries `detail.timedOut` and, with auto-reconnect
 * on, `detail.reconnecting`: a stalled load is retried, not abandoned.
 */
const LOAD_TIMEOUT_MESSAGE = 'Video took too long to load (network timeout)';

/**
 * Build the error a load watchdog reports when `loadTimeoutMs` runs out.
 *
 * Shared by the native and hls.js watchdogs, so both report the same
 * message and shape. It is a network error flagged `timedOut`, which is
 * what lets `canAutoReconnect()` hand it to auto-reconnect before the
 * stream is known to be live, and it is reported with `retriesExhausted:
 * false`: the watchdog ends the load whatever budget is left.
 *
 * @param attempts - Retries the load spent before the watchdog ended it
 * @returns Fatal network error with `timedOut: true`
 */
function buildLoadTimeoutError(attempts: number): NativeHLSError {
  return {
    type: 'network',
    details: LOAD_TIMEOUT_MESSAGE,
    fatal: true,
    timedOut: true,
    attempts,
  };
}

/**
 * When a native media element error arrived: before `loadedmetadata`
 * (`initial`) or once the source had loaded (`playback`).
 */
type NativeErrorPhase = 'initial' | 'playback';

/**
 * An HLS error plus the diagnostics only the native path has: the element's
 * MediaError, and for a load watchdog the timeout and its attempt count.
 */
interface NativeHLSError extends HLSError {
  mediaErrorCode?: number;
  mediaErrorMessage?: string;
  timedOut?: boolean;
  attempts?: number;
}

/** Fatal error `detail` with the native diagnostics added by SCAR-HLS-4. */
interface HLSErrorDetail extends PlayerErrorDetail {
  /** `MediaError.code` of the element error behind the failure */
  mediaErrorCode?: number;
  /** `MediaError.message` of the element error behind the failure */
  mediaErrorMessage?: string;
  /** True when the load watchdog (`loadTimeoutMs`) ended the load */
  timedOut?: boolean;
}

/**
 * Turn a native media element error into an HLSError on a retry budget.
 *
 * The phase decides the budget. During playback only MEDIA_ERR_NETWORK is a
 * network error. During the initial load everything except MEDIA_ERR_DECODE
 * is: Safari reports a 4xx/5xx manifest as MEDIA_ERR_SRC_NOT_SUPPORTED, and a
 * missing code or MEDIA_ERR_ABORTED says nothing about the media (decision
 * #161).
 *
 * @param mediaError - The element's `error`, if any
 * @param phase - Whether the source had loaded when the error arrived
 * @returns Fatal HLSError carrying the MediaError code and message
 */
function nativeMediaError(mediaError: MediaError | null, phase: NativeErrorPhase): NativeHLSError {
  const code = mediaError?.code;
  const is_network =
    phase === 'initial'
      ? code !== MediaError.MEDIA_ERR_DECODE
      : code === MediaError.MEDIA_ERR_NETWORK;

  const error: NativeHLSError = {
    type: is_network ? 'network' : 'media',
    details:
      mediaError?.message ||
      (phase === 'initial' ? 'Failed to load HLS source' : 'Native HLS playback error'),
    fatal: true,
  };
  if (typeof code === 'number' && code > 0) {
    error.mediaErrorCode = code;
  }
  if (mediaError?.message) {
    error.mediaErrorMessage = mediaError.message;
  }
  return error;
}

/**
 * A user `loadSource()` waiting for whichever pipeline load carries it.
 *
 * The user's own pipeline load carries it first. A provider switch during
 * that load takes it over (HEI-SCARLETT-56, Sentry TSP-WEB-2K5): `session`
 * moves to the switch's session and only that load's outcome settles the
 * ticket, so the abandoned pipeline (say an hls.js import still in flight)
 * can neither hold the user load open nor fail it later.
 */
interface UserLoadTicket {
  /** Session of the pipeline load that currently carries the user load */
  session: number;
  /** True once a provider switch has taken the load over */
  takenOver: boolean;
  /** True once settled; later outcomes are ignored */
  done: boolean;
  /** Settle with the owning session, or null when superseded quietly */
  resolve: (owner: number | null) => void;
  /** Settle with the carrying load's failure */
  reject: (error: unknown) => void;
}

/**
 * Create an HLS Provider Plugin instance bound to a loader module and
 * build-variant labels. Not part of the public API: consumers use the
 * `createHLSPlugin` wrappers exported by `index.ts` and `light.ts`.
 *
 * @param loader - hls.js loader module (full or light)
 * @param variant - Build-variant labels for metadata and logging
 * @param config - Plugin configuration
 * @returns HLS Plugin instance
 */
export function createHLSPluginWith(
  loader: HlsLoaderModule,
  variant: HlsPluginVariant,
  config?: Partial<HLSPluginConfig>
): IHLSPlugin {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config };

  // Plugin state
  let api: IPluginAPI | null = null;
  let hls: HlsInstance | null = null;
  let video: HTMLVideoElement | null = null;
  let isNative = false;
  let currentSrc: string | null = null;
  let cleanupHlsEvents: (() => void) | null = null;
  let cleanupVideoEvents: (() => void) | null = null;
  let isAutoQuality = true; // Track if user has selected auto quality

  /**
   * Play/pause commands this plugin put in flight, shared by both pipelines.
   *
   * One object for the plugin's lifetime rather than one per load: a pipeline
   * switch tears the element handlers down and builds new ones, and a command
   * issued either side of that must still be deduped exactly once.
   */
  const playbackGate: PlaybackGate = {
    corePlayRequested: false,
    corePauseRequested: false,
  };

  /**
   * Evidence-based `mediaType` classification (./media-type.ts).
   *
   * Owned by the plugin rather than by a pipeline, because that is the point:
   * evidence a source has already produced must survive a retry, a native
   * error-recovery reload and an AirPlay handoff between hls.js and native.
   * Created in `init()`, torn down in `destroy()`.
   */
  let mediaTypeClassifier: MediaTypeClassifier | null = null;

  // Live metrics bookkeeping. `lastLevelDetails` is the most recent live
  // playlist hls.js reported: the timeupdate path and getLiveInfo() measure
  // against it so every live reading in the plugin comes from one playlist
  // rather than from whatever video.seekable happens to say. The target
  // latency survives a switchToNative() handoff, which is the only way the
  // native path can ever know a stream's real hold-back.
  let lastLevelDetails: HlsLevelDetails | null = null;
  let lastLiveMetrics: LiveMetrics | null = null;
  let lastKnownTargetLatency: number | null = null;
  // Start of the last playlist hls.js loaded, live or ended (getPlaylistStart())
  let lastPlaylistStart: number | null = null;

  // Load-session guard. Bumped by every entry point that starts or stops a
  // pipeline (loadSource, destroy, provider switches, reconnect attempts).
  // Async continuations capture the value when they start and bail once it
  // no longer matches, so a superseded session can never fire a timer,
  // settle a promise, or write state against the current one.
  let loadSession = 0;

  /**
   * The user `loadSource()` still waiting on a pipeline, or null.
   *
   * A provider switch that finds one takes the load over (see
   * `takeOverUserLoad()`), so its native load is the user's initial load: it
   * gets the initial retry budget and a watchdog that reports its own
   * timeout, instead of a bare rejection.
   */
  let pendingUserLoad: UserLoadTicket | null = null;

  // Settles the pending load promise (if any) when the pipeline is torn down
  let abortPendingLoad: ((reason: Error) => void) | null = null;

  // Retry state
  let networkRetryCount = 0;
  let mediaRetryCount = 0;
  let retryTimeout: ReturnType<typeof setTimeout> | null = null;

  // Non-fatal error tracking - give up if too many errors in a short time
  let errorCount = 0;
  let errorWindowStart = 0;
  const MAX_ERRORS_IN_WINDOW = 10;
  const ERROR_WINDOW_MS = 5000; // 5 seconds

  // Auto-reconnect state - self-healing after a terminal error mid-playback
  let hasPlayedContent = false; // Manifest parsed at least once for this source
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempts = 0;
  let reconnectWindowStart = 0;
  let reconnectResumePosition = 0; // Viewer position captured at first failure
  let onlineListener: (() => void) | null = null;
  // Error that opened the current reconnect window, reused to classify the
  // terminal error emitted when the window closes
  let reconnectTriggerError: NativeHLSError | null = null;
  // Latched once the window closes so exhaustion is announced exactly once
  // and no further attempt can be scheduled against a closed window
  let reconnectExhausted = false;
  let isReconnecting = false;
  let isRecoveringNative = false;
  let recoveringNativeSession = 0;
  let isLiveClassified = false;

  // Playback stall watchdog: if timeupdate stops advancing while playing,
  // synthesize a recoverable error into the reconnect scheduler.
  let stallWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  let watchdogFastPath = false;
  let lastStallCheckPosition = 0;
  // Stall ceiling: armed at the first stall detection and kept across
  // reconnect attempts (a "successful" reconnect that stalls again must not
  // buy the stream a fresh clock). Cleared only by real playback progress,
  // a paused/hidden/offline viewer, a new source, or destroy.
  let stallCeilingTimer: ReturnType<typeof setTimeout> | null = null;
  let stallStartedAt = 0;
  let stallReconnectAttempts = 0;
  // When the watchdog first saw the player `seeking` in the current unbroken
  // run of checks (0 = not seeking). A seek that never ends is a stall.
  let seekingSince = 0;
  // When the watchdog's check last ran, and how often it is meant to. A check
  // that runs far later than that means timers were suspended (iOS background,
  // lock, app switch), not that the stream stalled.
  let lastCheckRanAt = 0;
  // pausedClock() when the check last ran
  let lastCheckPausedClock = 0;
  let stallCheckIntervalMs = 15000;
  // Stalled time accumulated as the sum of eligible tick gaps without
  // progress. A pause adds nothing and resets nothing, so a viewer's
  // pause/play during a stall no longer restarts the clock.
  let stalledMs = 0;
  // Whether this source has produced its first `playing`. Startup buffering is
  // never a stall (`loadTimeoutMs` covers it), so counting starts here. Reset
  // by cleanup() and by a source release; a pipeline reload keeps it.
  let stallCountable = false;
  // Whether the current stall episode has had its live-edge nudge
  let nudgedThisStall = false;
  // A seek this plugin issued (the nudge) that has not completed. It is
  // neither progress nor a viewer seek, so it must not reset the stall clock.
  let providerSeekActive = false;
  // The element finished a seek since the watchdog's last check
  let seekedSinceCheck = false;
  // Unpaused wall-time budget consumed by seek-only watchdog resets without real progress
  let seekOnlyElapsedMs = 0;
  let stallSeekedCleanup: (() => void) | null = null;
  // Wall time the viewer has spent paused, as a monotonic counter (closed
  // intervals plus the open one, see pausedClock()). The stall watchdog and the
  // stall ceiling measure against it, so paused seconds are never stalled ones.
  let pausedTotalMs = 0;
  let pausedSince = 0;
  // Whether the viewer has asked to play this source (a `playing`, or `paused`
  // going false). A switch to native defers only before any play intent.
  let playIntentSeen = false;
  // pausedClock() at the start of the current stall episode (ceiling clock)
  let stallStartedPausedClock = 0;
  // `currentTime` when the stall episode started or was last re-based. The
  // ceiling compares against it, so playback that resumed without anything
  // re-arming the watchdog is still recognised as recovery.
  let stallStartedPosition = 0;
  /** Removes the ceiling's `seeked` / `loadedmetadata` re-base listeners. */
  let stallCeilingRebaseCleanup: (() => void) | null = null;
  let stallRebasedAt = 0;
  let stallRebaseGraceUsed = false;

  // Native load phase and play-intent hook (deferred load, pause release)
  let nativePhase: NativeLoadPhase = 'none';
  let removePlayHook: (() => void) | null = null;
  // Which arming of the play hook is the latest, so work started by an older
  // one can tell the source was re-armed under it within the same session
  let playArmId = 0;
  // A timed pause release of the current source whose reload has not completed
  // yet. That load's `media:loaded` carries the marker. It outlives the retry
  // and reconnect teardowns; cleanup() and a terminal failure end it
  let pauseResumePending = false;
  // The latest core play command: only it may take back the gate's play flag
  let playCommandId = 0;
  // The latest auto-reconnect attempt: only it may mark reconnecting as over
  let reconnectAttemptId = 0;
  let pauseReleaseTimer: ReturnType<typeof setTimeout> | null = null;
  // Whether this outage's first failed provider reload has been reported on
  // `media:error`. Later failures of the same outage are logged only. Reset
  // when the outage ends (a successful load, `cancelReconnect`, `cleanup`).
  let reloadErrorReported = false;

  /**
   * Measure the live state of the active pipeline.
   *
   * The single entry point every live reading in this plugin goes through:
   * the `timeupdate` handler (via the callback handed to
   * `setupVideoEventHandlers`) and `getLiveInfo()`. Which source it measures
   * from follows the pipeline - hls.js when it owns playback, the media
   * element on the native path.
   *
   * Remembers the snapshot, and the target latency inside it, so a
   * `switchToNative()` handoff keeps measuring against the manifest's real
   * hold-back instead of falling back to the 3s default.
   *
   * @returns The snapshot, or null when nothing measurable is available
   */
  const readLiveMetrics = (): LiveMetrics | null => {
    const metrics =
      hls && !isNative
        ? computeLiveMetrics({
            kind: 'hls',
            hls,
            details: lastLevelDetails,
            lowLatencyRequested: mergedConfig.lowLatencyMode === true,
          })
        : video
          ? computeLiveMetrics({
              kind: 'media',
              media: video,
              targetLatency: lastKnownTargetLatency ?? undefined,
              lowLatency: lastLiveMetrics?.lowLatency,
            })
          : null;

    if (metrics) {
      lastLiveMetrics = metrics;
      if (hls && !isNative) lastKnownTargetLatency = metrics.targetLatency;
    }

    return metrics;
  };

  /**
   * End of the element's `seekable` ranges, when it reports any.
   *
   * @returns The last seekable end in seconds, or undefined
   */
  const seekableEnd = (): number | undefined =>
    video?.seekable?.length ? video.seekable.end(video.seekable.length - 1) : undefined;

  /**
   * Where a live viewer should sit: the stream's target latency behind the edge.
   *
   * hls.js computes this itself on the MSE path (`hls.liveSyncPosition`); before
   * it has one, and always on the native path, it is `seekable.end` minus the
   * target latency.
   *
   * @param metrics - Current snapshot from {@link readLiveMetrics}
   * @param targetLatency - Target latency to hold back by, in seconds
   * @returns The sync position in seconds, or undefined when nothing reveals the edge
   */
  const computeLiveSyncPosition = (
    metrics: LiveMetrics | null,
    targetLatency: number
  ): number | undefined => {
    if (hls && !isNative && typeof hls.liveSyncPosition === 'number') {
      return hls.liveSyncPosition;
    }
    const end = seekableEnd() ?? metrics?.seekableRange?.end;
    return end !== undefined ? Math.max(0, end - targetLatency) : undefined;
  };

  /**
   * Clamp a seek target to a position playback can continue from.
   *
   * VOD clamps to `[0, duration]`, as it always has. Live clamps to
   * `[window start, live sync position]`: the end of the seekable range is
   * the newest media the playlist announces, with nothing buffered past it,
   * so a seek there pauses and buffers until the next segment arrives
   * (HEI-SCARLETT-18). Holding it at the sync position lands a viewer who
   * drags to the end exactly where "go live" would put them. The window start
   * comes from the playlist on the hls.js path, because under MSE
   * `seekable.start(0)` stays 0. While nothing reveals the live edge yet, a
   * finite duration is the upper bound, and without one the seek goes through
   * as requested.
   *
   * @param time - Requested position in seconds (already known to be finite)
   * @returns The position to write to the element
   */
  const safeSeekTarget = (time: number): number => {
    if (!video) return time;

    if (api?.getState('live')) {
      const metrics = readLiveMetrics();
      const targetLatency =
        (hls && !isNative ? hls.targetLatency : undefined) ||
        metrics?.targetLatency ||
        DEFAULT_TARGET_LATENCY;
      const start = metrics?.seekableRange?.start ?? 0;
      const syncPosition = computeLiveSyncPosition(metrics, targetLatency);
      if (syncPosition !== undefined) {
        return Math.max(start, Math.min(time, Math.max(start, syncPosition)));
      }
      // Nothing reveals the edge yet (no playlist window, no seekable range).
      // Keep the pre-clamp behaviour: a finite duration still bounds the
      // seek, and otherwise it goes through. Dropping it instead would lose
      // an early player.seek(), and the UI offers no live seeking without a
      // seekable range anyway.
      const duration = video.duration;
      const upper = Number.isFinite(duration) && duration > 0 ? duration : time;
      return Math.max(start, Math.min(time, upper));
    }

    return Math.max(0, Math.min(time, video.duration || 0));
  };

  /**
   * The position a native live viewer should be put at: the live sync
   * position, held inside the newest seekable range.
   *
   * Shared by the reload rejoin and the stall nudge, so both clamp the same
   * way. The newest range can be shorter than the hold-back, and landing in
   * the gap before it (a discontinuity splits the window) goes nowhere.
   *
   * @param media - The native media element
   * @param metrics - Current snapshot from {@link readLiveMetrics}
   * @returns The target in seconds, or undefined when nothing reveals the edge
   */
  const nativeLiveRejoinTarget = (
    media: HTMLVideoElement,
    metrics: LiveMetrics
  ): number | undefined => {
    const syncPosition = computeLiveSyncPosition(
      metrics,
      metrics.targetLatency ?? DEFAULT_TARGET_LATENCY
    );
    if (syncPosition === undefined || !media.seekable?.length) return undefined;
    const start = media.seekable.start(media.seekable.length - 1);
    return Math.max(start, safeSeekTarget(syncPosition));
  };

  /**
   * Nudge a stalled native live stream to the live edge.
   *
   * Seeks to the live sync position when the playlist has advanced more than a
   * second past the viewer, and does nothing when no window lies ahead (the
   * playlist is not advancing, so a seek would only stall somewhere else). The
   * seek is flagged as the provider's own, so the stall watchdog treats its
   * position jump as neither progress nor a viewer seek.
   *
   * @returns True when a seek was issued
   */
  const nudgeNativeLiveStall = (): boolean => {
    if (!video || !isNative || !api?.getState('live')) return false;
    if (video.seeking || api.getState('seeking')) return false;
    const metrics = readLiveMetrics();
    if (!metrics) return false;
    const target = nativeLiveRejoinTarget(video, metrics);
    if (target === undefined || target - video.currentTime <= 1) return false;

    api.logger.info('Native live stall: nudging to the live edge', {
      from: Math.round(video.currentTime),
      to: Math.round(target),
    });
    providerSeekActive = true;
    // Re-based first: the jump is not progress
    lastStallCheckPosition = target;
    if (stallStartedAt !== 0) stallStartedPosition = target;
    video.currentTime = target;
    return true;
  };

  /**
   * Put a reloaded native live source at the live sync position.
   *
   * Wait for a seekable window when metadata arrives first. A viewer seek
   * cancels the pending rejoin; pipeline teardown removes its listeners.
   * hls.js owns its own start selection and never enters this path.
   */
  const rejoinNativeLiveEdge = (): void => {
    if (!video || !isNative || !api?.getState('live')) return;
    const media = video;
    const events = ['canplay', 'progress', 'durationchange'];
    const remove = (): void => {
      for (const event of events) media.removeEventListener(event, rejoin);
      media.removeEventListener('seeking', remove);
    };
    const rejoin = (): void => {
      if (media.seeking || api?.getState('seeking')) {
        remove();
        return;
      }
      const metrics = readLiveMetrics();
      if (!metrics) return;
      remove();
      if (metrics.atEdge) return;
      const target = nativeLiveRejoinTarget(media, metrics);
      if (target === undefined) return;
      providerSeekActive = true;
      lastStallCheckPosition = target;
      if (stallStartedAt !== 0) stallStartedPosition = target;
      media.currentTime = target;
    };
    for (const event of events) media.addEventListener(event, rejoin);
    media.addEventListener('seeking', remove);
    const previousCleanup = cleanupVideoEvents;
    cleanupVideoEvents = () => {
      remove();
      previousCleanup?.();
    };
    rejoin();
  };

  /**
   * Mirror the `poster` state key onto the media element.
   *
   * Called at element creation, at the top of every `loadSource()`, and from
   * the state subscription in `init()`. Until 2026-09-02 this provider set the
   * poster once, when it created the element, and never again: the attribute
   * survives an `src` change, so a playlist moving from a pre-roll to the
   * feature showed the PREVIOUS item's art over the gap, and `setPoster()`
   * plus the Vue `poster` prop did nothing at all.
   *
   * An empty state value clears the attribute, so an item without artwork
   * cannot inherit the last one's image.
   */
  const applyPoster = (): void => {
    if (!video) return;

    video.poster = api?.getState('poster') || '';
  };

  /** Get video element from container */
  const getOrCreateVideo = (): HTMLVideoElement => {
    if (video) return video;

    // Look for existing video element
    const existing = api?.container.querySelector('video');
    if (existing) {
      video = existing as HTMLVideoElement;
      return video;
    }

    // Create new video element
    video = document.createElement('video');
    video.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;display:block;object-fit:contain;background:#000';
    video.preload = 'metadata';
    video.controls = false;
    video.playsInline = true;

    applyPoster();

    api?.container.appendChild(video);
    return video;
  };

  /**
   * Tear down the active playback pipeline.
   *
   * Every teardown path in this plugin (source switch, destroy, load
   * watchdog, error-storm bail, reconnect attempt) must run through here so
   * no path can leave a timer armed, a handler attached, or a load promise
   * pending against a dead hls.js instance.
   *
   * Keeps source identity, retry budgets, and reconnect bookkeeping intact;
   * callers abandoning the source entirely use cleanup() instead.
   *
   * @param reason - Error used to settle a still-pending load promise
   */
  const teardownPipeline = (reason?: Error) => {
    abortPendingLoad?.(reason ?? new Error('HLS load cancelled'));
    abortPendingLoad = null;

    cleanupHlsEvents?.();
    cleanupHlsEvents = null;

    cleanupVideoEvents?.();
    cleanupVideoEvents = null;

    if (retryTimeout) {
      clearTimeout(retryTimeout);
      retryTimeout = null;
    }

    // Stop the stall watchdog — no point monitoring a pipeline being torn down
    stopStallWatchdog();
    providerSeekActive = false;

    // A pending pause release and a waiting play-intent hook both belong to
    // the pipeline being torn down; whoever tears down re-arms what it needs
    clearPauseReleaseTimer();
    removePlayHook?.();

    if (hls) {
      hls.destroy();
      hls = null;
    }
  };

  /**
   * Full source teardown: the pipeline plus source identity and budgets.
   *
   * @param reason - Error used to settle a still-pending load promise
   */
  const cleanup = (reason?: Error) => {
    teardownPipeline(reason);

    currentSrc = null;
    isNative = false;
    isAutoQuality = true; // Reset to auto when loading new source
    networkRetryCount = 0;
    mediaRetryCount = 0;
    errorCount = 0;
    errorWindowStart = 0;
    reloadErrorReported = false;
    isRecoveringNative = false;
    recoveringNativeSession = 0;
    nativePhase = 'none';
    pauseResumePending = false;
    stallCountable = false;
    stallReconnectAttempts = 0;
    stallRebasedAt = 0;
    stallRebaseGraceUsed = false;
    providerSeekActive = false;
    seekOnlyElapsedMs = 0;
    api?.setState('seeking', false);

    // Live bookkeeping belongs to the playlist being abandoned. Left behind,
    // the next source (or the other side of a provider switch) inherits the
    // previous stream's LL badge, latency readout and DVR window.
    lastLevelDetails = null;
    lastLiveMetrics = null;
    lastKnownTargetLatency = null;
    lastPlaylistStart = null;
    if (api) resetLiveMetrics(api);
  };

  /**
   * Put the viewer's muted and volume state onto the video element.
   *
   * Runs before every play this plugin's loads can lead to: the end of a
   * user `loadSource()` (including one a provider switch took over) and a
   * successful auto-reconnect. A new or reloaded element starts unmuted, and
   * Safari refuses muted autoplay on an element that is not muted yet.
   */
  const applyAudioState = (): void => {
    if (!video || !api) return;
    const muted = api.getState('muted');
    const volume = api.getState('volume');
    if (muted !== undefined) video.muted = muted;
    if (volume !== undefined) video.volume = volume;
  };

  /**
   * Attempt to resume element playback after a provider reload or pipeline switch.
   *
   * A reload (`video.load()` or `hls.destroy()`) resets `video.paused = true`
   * without firing a `pause` event. When the browser refuses the post-reload
   * `play()`, sync the store to a clean paused/ready state without emitting
   * `playback:blocked` (reserved for core `playback:play` commands) or a
   * synthetic `playback:pause`.
   *
   * Each state write notifies subscribers synchronously, and a listener
   * reacting to one may start a replacement load, a provider switch or a
   * destroy. Load and element ownership are therefore rechecked after every
   * write and before the pause bookkeeping, the same guard the sibling resume
   * paths use: when superseded mid-refusal, the abandoned resume stops there,
   * so it never overwrites the superseder's state nor runs `syncPaused()` and
   * `onPausedChanged()` - and its pause-release timer - for a session it no
   * longer owns.
   *
   * @param session - `loadSession` active when the reload began
   * @param context - Log prefix identifying which reload site tried to resume
   * @param media - Optional element override (defaults to active `video`)
   */
  const resumePlaybackAfterReload = async (
    session: number,
    context: string,
    media?: HTMLVideoElement | null
  ): Promise<void> => {
    const el = media ?? video;
    if (!el) return;
    try {
      await el.play();
    } catch (err) {
      if (session !== loadSession || !api) return;
      const reason = err instanceof Error ? (err.message || err.name) : String(err);
      api.logger.info(`${context}: resume refused; waiting for the viewer`, { reason });
      if (el.paused) {
        // Each write runs listeners that may start something else: a
        // replacement load, switch or destroy supersedes the refusal, and the
        // abandoned resume must not write over it or release for it
        const superseded = (): boolean =>
          session !== loadSession || !api || el !== video;
        api.setState('playing', false);
        if (superseded()) return;
        api.setState('paused', true);
        if (superseded()) return;
        api.setState('playbackState', stallCountable ? 'paused' : 'ready');
        if (superseded()) return;
        api.setState('waiting', false);
        if (superseded()) return;
        api.setState('buffering', false);
        if (superseded()) return;
        syncPaused(true);
        onPausedChanged(true);
      }
    }
  };

  /**
   * Settle a user load with the outcome of the pipeline load carrying it.
   *
   * Only the carrying load counts (`ticket.session`): once a switch has taken
   * the load over, the abandoned pipeline's outcome is ignored. A carrying
   * load that settles on the current session decides it: resolved with that
   * session, or rejected with the failure. One superseded by a new
   * `loadSource()` or a destroy (a switch would have moved `ticket.session`)
   * settles as user loads always have: rejected with its cancellation, or
   * resolved quietly when it had loaded or a switch had taken it over.
   *
   * @param ticket - The user load
   * @param session - Session of the pipeline load reporting
   * @param failed - Whether that load rejected
   * @param error - Its rejection, when it failed
   */
  const reportUserLoad = (
    ticket: UserLoadTicket,
    session: number,
    failed: boolean,
    error: unknown
  ): void => {
    if (ticket.done || ticket.session !== session) return;
    if (session === loadSession) {
      if (failed) ticket.reject(error);
      else ticket.resolve(session);
    } else if (failed && !ticket.takenOver) {
      ticket.reject(error);
    } else {
      ticket.resolve(null);
    }
  };

  /**
   * Report a pipeline load's outcome to the user load it carries.
   *
   * @param ticket - The user load
   * @param session - Session the pipeline load started
   * @param load - The pipeline load
   */
  const trackUserLoad = (ticket: UserLoadTicket, session: number, load: Promise<void>): void => {
    load.then(
      () => reportUserLoad(ticket, session, false, undefined),
      (error: unknown) => reportUserLoad(ticket, session, true, error)
    );
  };

  /**
   * Open a user-load ticket before its initial pipeline is attached, so a
   * synchronous provider switch inside the attach can take it over.
   *
   * @param session - The session the user load started
   * @returns The ticket and the promise resolving with the session that
   *          finished the load (the user's own, or the switch that took it
   *          over), or null when it was superseded quietly
   */
  const beginUserLoad = (
    session: number
  ): { ticket: UserLoadTicket; promise: Promise<number | null> } => {
    let settleResolve: (owner: number | null) => void = () => {};
    let settleReject: (error: unknown) => void = () => {};
    const promise = new Promise<number | null>((resolve, reject) => {
      settleResolve = resolve;
      settleReject = reject;
    });
    const ticket: UserLoadTicket = {
      session,
      takenOver: false,
      done: false,
      resolve: (owner) => {
        ticket.done = true;
        if (pendingUserLoad === ticket) pendingUserLoad = null;
        settleResolve(owner);
      },
      reject: (error) => {
        ticket.done = true;
        if (pendingUserLoad === ticket) pendingUserLoad = null;
        settleReject(error);
      },
    };
    pendingUserLoad = ticket;
    return { ticket, promise };
  };

  /**
   * Settle and detach the pending user load because the user load itself is
   * over: a new `loadSource()` or a destroy (which is also how core's
   * `unload()` reaches this plugin).
   *
   * Settled here, not left to its carrying pipeline load: that load may be an
   * hls.js import with no abort hook yet, which would hold the user load
   * open until the import settled, or forever if it stalls. A load a switch
   * took over resolves quietly, as it does when its carrying load is
   * cancelled; one still on its own pipeline rejects with `reason`, as its
   * own load's cancellation would. Never called from `cleanup()`: provider
   * switches run that too, and they hand the user load over instead.
   *
   * @param reason - Cancellation for a user load no switch had taken over
   */
  const releaseUserLoad = (reason: Error): void => {
    const ticket = pendingUserLoad;
    pendingUserLoad = null;
    if (!ticket || ticket.done) return;
    if (ticket.takenOver) ticket.resolve(null);
    else ticket.reject(reason);
  };

  /**
   * Hand a pending user load to a provider switch's pipeline load.
   *
   * From here on only the switch's load settles the user load, and a newer
   * switch takes it over again the same way. A no-op when no user load is
   * pending.
   *
   * @param session - The session the switch started
   * @param load - The switch's pipeline load
   */
  const takeOverUserLoad = (session: number, load: Promise<void>): void => {
    const ticket = pendingUserLoad;
    if (!ticket || ticket.done) return;
    ticket.session = session;
    ticket.takenOver = true;
    trackUserLoad(ticket, session, load);
  };

  /** Build hls.js config */
  const buildHlsConfig = (): Record<string, unknown> => {
    const config: Record<string, unknown> = buildBaseHlsConfig();

    // Validate playlist refreshes so a garbage document becomes a normal
    // network error instead of being indexed blindly (Sentry 2D8 class)
    if (mergedConfig.validatePlaylists !== false) {
      const Hls = loader.getHlsConstructor();
      if (Hls && (Hls as any).DefaultConfig?.loader) {
        config.pLoader = createValidatingPlaylistLoader(Hls);
      }
    }

    return config;
  };

  /**
   * Build the hls.js live-latency block.
   *
   * Only keys the host actually set are emitted. hls.js merges config by
   * assignment, so handing it `liveSyncDurationCount: undefined` OVERRIDES its
   * own default with undefined - spreading these blindly would silently break
   * standard live playback while adding a low-latency feature.
   *
   * `maxLiveSyncPlaybackRate` is the one key with a Scarlett default: hls.js
   * ships 1, which disables latency catch-up entirely, so LL-HLS would parse
   * and load parts and then let latency settle wherever the buffer landed.
   * 1.1 applies only when low latency was requested, and only when the host
   * did not pick its own value.
   *
   * The seconds-based keys (`liveSyncDuration`, `liveMaxLatencyDuration`) and
   * the count-based ones (`liveSyncDurationCount`,
   * `liveMaxLatencyDurationCount`) are mutually exclusive: hls.js THROWS on a
   * config carrying both ("don't mix up ..."), which would take the load down
   * inside `new Hls()` before a frame plays. Either group is forwarded on its
   * own, including explicit host overrides; a config mixing them forwards one
   * group and logs which half was dropped.
   *
   * @returns Live config keys, with no key present holding `undefined`
   */
  const buildLiveHlsConfig = (): Record<string, unknown> => {
    const live: Record<string, unknown> = {};

    const set = (key: string, value: number | boolean | undefined): void => {
      if (value !== undefined) live[key] = value;
    };

    const syncDuration = mergedConfig.liveSyncDuration as number | undefined;
    const syncCount = mergedConfig.liveSyncDurationCount as number | undefined;
    const maxDuration = mergedConfig.liveMaxLatencyDuration as number | undefined;
    const maxCount = mergedConfig.liveMaxLatencyDurationCount as number | undefined;

    // Which group survives a mixed config: the seconds-based one when it can
    // stand alone, matching hls.js's own precedence (it reads `liveSyncDuration`
    // before `liveSyncDurationCount`). Without `liveSyncDuration` the seconds
    // group cannot stand alone - hls.js rejects a `liveMaxLatencyDuration` with
    // no sync duration beside it - so the count group wins instead.
    const mixed =
      (syncDuration !== undefined || maxDuration !== undefined) &&
      (syncCount !== undefined || maxCount !== undefined);
    const dropCount = mixed && syncDuration !== undefined;
    const dropDuration = mixed && !dropCount;

    if (mixed) {
      api?.logger.warn(
        `Ignoring ${
          dropCount
            ? 'liveSyncDurationCount/liveMaxLatencyDurationCount'
            : 'liveSyncDuration/liveMaxLatencyDuration'
        }: hls.js rejects a config mixing seconds-based and count-based live latency options`
      );
    }

    set('liveSyncDuration', dropDuration ? undefined : syncDuration);
    set('liveSyncDurationCount', dropCount ? undefined : syncCount);
    set('liveMaxLatencyDuration', dropDuration ? undefined : maxDuration);
    set('liveMaxLatencyDurationCount', dropCount ? undefined : maxCount);
    set('liveDurationInfinity', mergedConfig.liveDurationInfinity as boolean | undefined);
    set(
      'maxLiveSyncPlaybackRate',
      (mergedConfig.maxLiveSyncPlaybackRate as number | undefined) ??
        (mergedConfig.lowLatencyMode === true ? LL_CATCH_UP_PLAYBACK_RATE : undefined)
    );

    return live;
  };

  /**
   * Base hls.js config values (everything except the pLoader wrapper).
   *
   * The retry budgets below are deliberately NOT widened under low latency,
   * although LL-HLS issues part requests at several times the segment rate
   * and a miss at the edge is routine. Measured against the harness's LL
   * fixture (verify-browser.mjs scenario 8b), a single part 404 punches a
   * `fragGap` regardless of `fragLoadingMaxRetry`: hls.js counts fragment
   * errors cumulatively per level rather than per request
   * (`getFragRetryOrSwitchAction`), so a larger budget delays the level
   * switch without preventing the gap. Raising it changed nothing a viewer
   * could see, and would have changed ABR level-switch behaviour on
   * multi-rendition streams for no measured benefit.
   *
   * What matters is that the gap IS absorbed - no fatal error, no
   * auto-reconnect, no error overlay, playback continues - and that is what
   * scenario 8b pins. Revisit against a real LL origin.
   */
  const buildBaseHlsConfig = (): Record<string, unknown> => {
    return {
      debug: mergedConfig.debug,
      autoStartLoad: mergedConfig.autoStartLoad,
      startPosition: mergedConfig.startPosition,
      startLevel: -1, // Auto quality selection (ABR)
      abrEwmaDefaultEstimate: getInitialBandwidthEstimate(mergedConfig.initialBandwidthEstimate as number | undefined),
      lowLatencyMode: mergedConfig.lowLatencyMode,
      maxBufferLength: mergedConfig.maxBufferLength,
      maxMaxBufferLength: mergedConfig.maxMaxBufferLength,
      backBufferLength: mergedConfig.backBufferLength,
      enableWorker: mergedConfig.enableWorker,
      capLevelToPlayerSize: mergedConfig.capLevelToPlayerSize,
      // Minimize hls.js internal retries - we handle retries ourselves
      fragLoadingMaxRetry: 1,
      manifestLoadingMaxRetry: 1,
      levelLoadingMaxRetry: 1,
      fragLoadingRetryDelay: 500,
      manifestLoadingRetryDelay: 500,
      levelLoadingRetryDelay: 500,
      ...buildLiveHlsConfig(),
    };
  };

  /** Calculate retry delay with exponential backoff and jitter */
  const getRetryDelay = (retryCount: number): number => {
    const baseDelay = mergedConfig.retryDelayMs ?? 1000;
    const backoffFactor = mergedConfig.retryBackoffFactor ?? 2;
    const delay = baseDelay * Math.pow(backoffFactor, retryCount);
    // Add jitter (70-100% of calculated delay) to prevent thundering herd
    const jitter = delay * (0.7 + Math.random() * 0.3);
    return jitter;
  };

  /** hls.js error details indicating an MSE append failure */
  const APPEND_ERROR_DETAILS = [
    'bufferAppendError',
    'bufferAppendingError',
    'bufferAddCodecError',
  ];

  /**
   * Map an HLS error to a structured player error code.
   *
   * MSE buffer classes (quota exhaustion, append failures such as the
   * detached-ArrayBuffer teardown race) are branched on error.details so
   * the UI can show accurate copy instead of the generic decode message.
   */
  const mapFatalErrorCode = (error: HLSError): ErrorCode => {
    // Synthetic loader error from the validating pLoader: the "network"
    // failure is actually a malformed playlist document
    if (error.response?.text === PLAYLIST_INVALID_TEXT) {
      return ErrorCode.PLAYLIST_INVALID;
    }
    if (error.details === 'bufferFullError') {
      return ErrorCode.MEDIA_BUFFER_FULL;
    }
    if (APPEND_ERROR_DETAILS.includes(error.details)) {
      return ErrorCode.MEDIA_APPEND_ERROR;
    }
    switch (error.type) {
      case 'network':
        return ErrorCode.MEDIA_NETWORK_ERROR;
      case 'media':
      case 'mux':
        return ErrorCode.MEDIA_DECODE_ERROR;
      default:
        return ErrorCode.PLAYBACK_FAILED;
    }
  };

  /**
   * Build the diagnostic `detail` block carried by a fatal error event.
   *
   * `{ code, message }` alone could not answer why a stream died during the
   * 2026-08-29 origin outage: no HTTP status, no URL, no attempt count, so
   * diagnosis meant correlating timestamps across viewers. The URL goes
   * through sanitizeUrl() because signed-URL tokens live in the query.
   * Native errors add the element's MediaError code and message, and a
   * load watchdog (either path) adds `timedOut` with its own attempt count:
   * the 30 s `loadTimeoutMs` ceiling ran out, and the load was handed to
   * auto-reconnect when that is on (TSP-WEB-2G9).
   *
   * @param error - Parsed HLS error, or a native one with its diagnostics
   * @param retriesExhausted - Whether the retry budget ran out
   * @returns Detail block for the fatal error event
   */
  const buildErrorDetail = (error: NativeHLSError, retriesExhausted: boolean): HLSErrorDetail => {
    // mux attempts come from mediaRetryCount: the mux class spends the media
    // retry budget (see handleHlsError()).
    const attempts =
      error.attempts ??
      (error.type === 'network'
        ? networkRetryCount
        : error.type === 'media' || error.type === 'mux'
          ? mediaRetryCount
          : 0);

    const detail: HLSErrorDetail = {
      type: error.type,
      retriesExhausted,
      attempts,
    };

    if (error.mediaErrorCode !== undefined) {
      detail.mediaErrorCode = error.mediaErrorCode;
    }
    if (error.mediaErrorMessage !== undefined) {
      detail.mediaErrorMessage = error.mediaErrorMessage;
    }
    if (error.timedOut) {
      detail.timedOut = true;
    }

    // Only network failures carry a request; a synthetic playlist-validation
    // error reports code 0, which is not an HTTP status
    if (typeof error.response?.code === 'number' && error.response.code > 0) {
      detail.httpStatus = error.response.code;
    }

    const url = sanitizeUrl(error.url);
    if (url) {
      detail.url = url;
    }

    return detail;
  };

  /**
   * Emit fatal error and stop playback.
   *
   * Emits a structured error code (network vs decode) so the UI can show an
   * accurate message instead of a generic fallback, attaches diagnostics for
   * the consumer's telemetry, then hands off to the auto-reconnect scheduler
   * when the failure class is worth reconnecting for.
   *
   * Bound to the session that raised it: when a synchronous state or `error`
   * listener starts a new load, switches provider or destroys the plugin,
   * no reconnect is scheduled, since it would attach to the replacement.
   *
   * @param error - Parsed HLS error
   * @param retriesExhausted - Whether the retry budget ran out (adds the
   *        "(max retries exceeded)" message suffix)
   * @param messageOverride - Exact message to emit instead of the built one
   */
  const emitFatalError = (
    error: NativeHLSError,
    retriesExhausted: boolean,
    messageOverride?: string
  ) => {
    const session = loadSession;
    const message =
      messageOverride ??
      (retriesExhausted
        ? `HLS error: ${error.details} (max retries exceeded)`
        : `HLS error: ${error.details}`);

    api?.logger.error(message, { type: error.type, details: error.details });
    api?.setState('playbackState', 'error');
    api?.setState('buffering', false);

    // Decided before emitting so listeners (analytics) can tell a failure
    // auto-reconnect will handle from a terminal one. `fatal` stays true.
    const detail = buildErrorDetail(error, retriesExhausted);
    if (canAutoReconnect(error) && !reconnectExhausted) {
      detail.reconnecting = true;
    } else {
      // Nothing will bring the released source back
      pauseResumePending = false;
    }

    api?.emit('error', {
      code: mapFatalErrorCode(error),
      message,
      fatal: true,
      timestamp: Date.now(),
      detail,
    });

    // A listener replaced or destroyed this session while it was reported
    if (session !== loadSession) return;
    maybeScheduleReconnect(error);
  };

  /**
   * Cancel an in-place recovery still waiting on its backoff. A terminal
   * failure calls this before reporting, so a recovery scheduled by an
   * earlier error in the same burst (audio then video remux, say) cannot
   * fire after the fatal. Auto-reconnect has its own timer and is untouched.
   */
  const cancelPendingRetry = (): void => {
    if (retryTimeout) {
      clearTimeout(retryTimeout);
      retryTimeout = null;
    }
  };

  /**
   * Handle HLS errors with recovery and retry limits.
   *
   * mux errors (hls.js remux failures) spend the media budget and share the
   * media recovery: same `maxMediaRetries`, same `recoverMediaError()`,
   * same `error:media` event.
   *
   * @param error - Parsed HLS error
   * @returns True when the error is terminal (fatal emitted, no further
   *          recovery will be attempted) so pending load promises can settle
   */
  const handleHlsError = (error: HLSError): boolean => {
    const Hls = loader.getHlsConstructor();
    if (!Hls || !hls) return false;

    if (error.fatal) {
      // Only count fatal errors toward the storm counter. Non-fatal buffer
      // nudges and fragment retries are normal recovery actions, not a sign
      // the stream is dead — ten of them during an encoder discontinuity
      // must not trip the kill switch.
      const now = Date.now();
      if (now - errorWindowStart > ERROR_WINDOW_MS) {
        errorCount = 1;
        errorWindowStart = now;
      } else {
        errorCount++;
      }

      if (errorCount >= MAX_ERRORS_IN_WINDOW) {
        api?.logger.error(`Too many fatal errors (${errorCount} in ${ERROR_WINDOW_MS}ms), giving up`);
        cancelPendingRetry();
        emitFatalError(error, true);
        teardownPipeline(new Error(error.details));
        return true;
      }

      api?.logger.error('Fatal HLS error', { type: error.type, details: error.details });

      switch (error.type) {
        case 'network': {
          const maxRetries = mergedConfig.maxNetworkRetries ?? 3;

          if (networkRetryCount >= maxRetries) {
            api?.logger.error(`Network error recovery failed after ${networkRetryCount} attempts`);
            cancelPendingRetry();
            emitFatalError(error, true);
            return true;
          }

          networkRetryCount++;
          const delay = getRetryDelay(networkRetryCount - 1);

          api?.logger.info(`Attempting network error recovery (attempt ${networkRetryCount}/${maxRetries}) in ${delay}ms`);
          api?.emit('error:network', { error: new Error(error.details) });

          // Clear any existing retry timeout
          if (retryTimeout) {
            clearTimeout(retryTimeout);
          }

          // Retry with exponential backoff.
          //
          // startLoad() resumes loading of an already-parsed manifest - it
          // cannot recover when the manifest itself failed to load (404/403,
          // expired token, origin down). In that phase no further ERROR event
          // would ever fire and the retry chain would silently die at attempt
          // one, leaving the viewer on an endless spinner. Re-issue
          // loadSource() instead so the manifest request actually repeats.
          const isManifestPhase = MANIFEST_PHASE_ERRORS.includes(error.details);
          const retry_session = loadSession;
          retryTimeout = setTimeout(() => {
            if (retry_session !== loadSession || !hls) return;
            if (isManifestPhase && currentSrc) {
              hls.loadSource(currentSrc);
            } else {
              hls.startLoad();
            }
          }, delay);
          break;
        }

        // hls.js mux errors (fatal remux failures such as remuxAllocError)
        // share the media budget and recovery: recoverMediaError() tears down
        // and re-attaches the buffer pipeline the remuxer died in, which is
        // the media-stage recovery hls.js documents for the host.
        // `detail.type` stays 'mux' (from error.type) so analytics and the
        // error table can still tell the classes apart.
        case 'media':
        case 'mux': {
          const maxRetries = mergedConfig.maxMediaRetries ?? 2;

          if (mediaRetryCount >= maxRetries) {
            api?.logger.error(`Media error recovery failed after ${mediaRetryCount} attempts`);
            cancelPendingRetry();
            emitFatalError(error, true);
            return true;
          }

          mediaRetryCount++;
          const delay = getRetryDelay(mediaRetryCount - 1);

          api?.logger.info(`Attempting media error recovery (attempt ${mediaRetryCount}/${maxRetries}) in ${delay}ms`);
          api?.emit('error:media', { error: new Error(error.details) });

          // Clear any existing retry timeout
          if (retryTimeout) {
            clearTimeout(retryTimeout);
          }

          // Retry with exponential backoff
          const retry_session = loadSession;
          retryTimeout = setTimeout(() => {
            if (retry_session !== loadSession || !hls) return;
            hls.recoverMediaError();
          }, delay);
          break;
        }

        default:
          // Unrecoverable error - no retry
          cancelPendingRetry();
          emitFatalError(error, false);
          return true;
      }
    }

    return false;
  };

  /**
   * Handle a fatal media-element error on the native (Safari/iOS) path.
   *
   * The MSE branch gives network errors `maxNetworkRetries` and media errors
   * `maxMediaRetries` before anything is declared fatal. Native had no budget
   * at all: the FIRST media element error went straight to emitFatalError, so
   * during the 2026-08-29 outage a single transient decode hiccup flashed the
   * error overlay on iOS streams the reconnect scheduler then healed 2.15
   * seconds later. Both budgets apply here because the native recovery action
   * is identical for either class: reload the source.
   *
   * @param error - Error synthesized from the media element's MediaError
   * @param resumePosition - Position to restore, captured at the FIRST
   *        failure. A failed reload resets the element to 0, so re-sampling
   *        per attempt would resume a recovered VOD from the start.
   */
  const handleNativeFatalError = (error: HLSError, resumePosition?: number): void => {
    const is_network = error.type === 'network';
    const max_retries = is_network
      ? (mergedConfig.maxNetworkRetries ?? 3)
      : (mergedConfig.maxMediaRetries ?? 2);
    const used = is_network ? networkRetryCount : mediaRetryCount;

    // No source to reload means nothing to recover with
    if (!currentSrc || used >= max_retries) {
      emitFatalError(error, used >= max_retries);
      return;
    }

    const resume_position = resumePosition ?? video?.currentTime ?? 0;

    if (is_network) {
      networkRetryCount++;
    } else {
      mediaRetryCount++;
    }

    const attempt = used + 1;
    const delay = getRetryDelay(attempt - 1);

    api?.logger.info(
      `Attempting native ${error.type} error recovery (attempt ${attempt}/${max_retries}) in ${delay}ms`
    );
    api?.emit(is_network ? 'error:network' : 'error:media', {
      error: new Error(error.details),
    });

    if (retryTimeout) {
      clearTimeout(retryTimeout);
    }

    const retry_session = loadSession;
    retryTimeout = setTimeout(() => {
      if (retry_session !== loadSession) return;
      void recoverNative(error, resume_position);
    }, delay);
  };

  /**
   * Recovery action for the native path: reload the source in place.
   *
   * Native HLS has no hls.js error channel and no `recoverMediaError()`, so
   * the only recovery available is a reload. It goes through loadNative()
   * rather than re-setting `videoEl.src` directly, because loadNative is what
   * re-wires the fatal-error listener and participates in the loadSession
   * supersede bookkeeping.
   *
   * @param error - Error being recovered from, re-entered on failure so the
   *        remaining budget is spent before anything is declared fatal
   * @param resumePosition - Viewer position captured at the first failure
   */
  const recoverNative = async (error: HLSError, resumePosition: number): Promise<void> => {
    if (!currentSrc) return;

    // Tearing down and restarting a pipeline is a new session
    const session = ++loadSession;
    const saved_src = currentSrc;
    const was_live = api?.getState('live') ?? false;
    const wasPausedBeforeReload = api?.getState('paused') === true;
    isRecoveringNative = true;
    recoveringNativeSession = session;

    try {
      // Detaches the dead pipeline's video handlers (including the fatal
      // listener loadNative is about to re-attach) while keeping source
      // identity and the retry budgets this recovery is spending
      teardownPipeline(new Error('HLS load cancelled: native error recovery'));

      api?.setState('playbackState', 'loading');
      if (session !== loadSession) return;

      await loadNative(saved_src, false, {
        phase: 'recovery',
        attempt: networkRetryCount + mediaRetryCount,
      });

      // A user load, a destroy, or a reconnect superseded this recovery
      if (session !== loadSession) return;

      // Live streams rejoin at the live edge, which is where a viewer of a
      // live event wants to be after a blip
      if (was_live) {
        rejoinNativeLiveEdge();
      } else if (video && resumePosition > 0) {
        if (stallStartedAt !== 0) stallStartedPosition = resumePosition;
        video.currentTime = resumePosition;
      }

      // Each write runs listeners that may start something else
      api?.setState('playbackState', 'ready');
      if (session !== loadSession) return;
      api?.setState('buffering', false);
      if (session !== loadSession) return;

      const wasPaused = wasPausedBeforeReload || api?.getState('paused') === true;
      if (!wasPaused) {
        if (stallCountable) startStallWatchdog();
        await resumePlaybackAfterReload(session, 'Native error recovery');
      } else {
        syncPaused(true);
        onPausedChanged(true);
      }
    } catch {
      if (session !== loadSession) return;
      api?.logger.warn('Native error recovery attempt failed');
      // The reload itself failed: re-enter so the remaining budget is spent
      // and the error goes fatal exactly when it runs out
      handleNativeFatalError(error, resumePosition);
    } finally {
      if (recoveringNativeSession === session) {
        isRecoveringNative = false;
      }
    }
  };

  /**
   * Load source using native HLS.
   *
   * On an initial load (a user `loadSource()`), an element error before
   * `loadedmetadata` spends the same network/media budget as playback,
   * re-setting `src` on the retry backoff inside this one promise. Once the
   * budget is spent the failure is emitted as a structured fatal `error`
   * before the promise rejects, so core keeps its code. `loadTimeoutMs` stays
   * one ceiling over the whole load, retries included, and wins over any
   * budget left. 30 s covers the manifest, the first segments and every
   * retry; a stalled Safari load never fires `error`, so without it the
   * viewer would spin forever (TSP-WEB-2G9). When it runs out the pipeline
   * is torn down, the element's fetch aborted, and the timeout emitted as a
   * fatal that hands off to auto-reconnect (when on) before the promise
   * rejects.
   *
   * Recovery, reconnect and AirPlay-switch reloads are not initial: they
   * reject on the first error, as the caller runs its own budget, and a
   * timeout rejects without emitting. The exception is a switch that takes
   * over a user load still pending: that reload is the user's initial load.
   *
   * Those reloads pass `reload`, which makes the element's own code 4 /
   * `readyState` 0 failure (WebKit's report of any pre-metadata failure) a
   * provider reload failure until the load settles: the first of an outage
   * is reported tagged, the rest are logged (TSP-571).
   *
   * @param src - Source URL
   * @param initial - Whether this is the first load of a user `loadSource()`
   * @param reload - Which provider path started this reload and its attempt
   *        number. Omitted for an initial load, where a wrong URL must stay
   *        an ordinary, untagged element error.
   * @returns Resolves on `loadedmetadata`
   * @throws Error when the load fails, times out, or is superseded. A
   *         superseded load rejects with "HLS load cancelled..."; a user
   *         `loadSource()` superseded by a provider switch does not surface
   *         that, it waits for the switch's load instead (`awaitUserLoad()`)
   */
  const loadNative = async (
    src: string,
    initial = false,
    reload?: Pick<NativeReloadContext, 'phase' | 'attempt'>
  ): Promise<void> => {
    const session = loadSession;
    const attachment = attachNative(src, reload);
    // A listener the attach notified started something else: no fetch
    if (session !== loadSession) throw new Error('HLS load cancelled');
    return fetchNative(src, initial, attachment);
  };

  /**
   * First half of a native load: the element, its event handlers and the
   * media-type evidence. Touches no `src`, so a deferred load (and a released
   * source) can sit in this state with nothing fetched.
   *
   * @param src - Source URL
   * @param reload - The provider reload this attach belongs to, if any
   * @returns The attachment {@link fetchNative} completes
   */
  const attachNative = (
    src: string,
    reload?: Pick<NativeReloadContext, 'phase' | 'attempt'>
  ): NativeAttachment => {
    const session = loadSession;
    const videoEl = getOrCreateVideo();
    isNative = true;

    // True from the moment this reload starts until its load settles. The
    // element handlers read it through the getter below; `settle()` clears it.
    const attachment: NativeAttachment = { videoEl, reloadInFlight: reload !== undefined };

    // Same single entry point as the hls.js path below: readLiveMetrics()
    // picks its source from the live pipeline, so on this branch it measures
    // the element's own `seekable` range - the only source there is here.
    if (api) {
      cleanupVideoEvents = setupVideoEventHandlers(videoEl, api, readLiveMetrics, playbackGate, {
        native: true,
        reload: () => {
          if (!reload || !attachment.reloadInFlight) return null;
          const report = !reloadErrorReported;
          reloadErrorReported = true;
          return { phase: reload.phase, attempt: reload.attempt, report };
        },
        onSeekingReconciled: () => {
          if (stallStartedAt !== 0) {
            stallStartedPosition = videoEl.currentTime;
          }
        },
      });
    }

    // Native HLS has no manifest event to classify from, so the element's
    // track lists (where the browser ships them) are the only pre-decode
    // evidence there is. Same source as a previous pipeline keeps its
    // evidence; a new one is reset to `unknown` before its metadata lands.
    // beginSource() publishes `mediaType`: a listener there may have replaced
    // this load, and the classifier then belongs to the replacement
    mediaTypeClassifier?.beginSource(src);
    if (session === loadSession) mediaTypeClassifier?.attach(videoEl);

    return attachment;
  };

  /**
   * Second half of a native load: set `src`, start the `loadTimeoutMs`
   * watchdog and settle on `loadedmetadata`. Runs synchronously up to the
   * `src` write, which is what lets a deferred load's play-intent hook fetch
   * inside the viewer's tap. Semantics (initial budget, fatal before reject,
   * timeout hand-off) are those documented on {@link loadNative}.
   *
   * @param src - Source URL
   * @param initial - Whether this is the first load of a user `loadSource()`
   *        (or the first fetch of a deferred one)
   * @param attachment - What {@link attachNative} returned
   * @param playAfterRetry - Play again once an in-load retry's metadata lands.
   *        The retry re-runs the load algorithm, which pauses the element
   *        without a `pause` event, so a deferred load whose play intent was
   *        already seen would otherwise sit paused behind a "playing" state
   * @returns Resolves on `loadedmetadata`
   */
  const fetchNative = (
    src: string,
    initial: boolean,
    attachment: NativeAttachment,
    playAfterRetry = false
  ): Promise<void> => {
    const session = loadSession;
    const { videoEl } = attachment;
    nativePhase = 'loading';

    return new Promise((resolve, reject) => {
      let retried = false;
      let watchdog: ReturnType<typeof setTimeout> | null = null;
      let settled = false;
      // Last element error of an initial load, reported if the watchdog wins
      let last_error: NativeHLSError | null = null;

      const settle = () => {
        settled = true;
        // The reload (if this was one) is over: later element errors are the
        // playback's own again
        attachment.reloadInFlight = false;
        // Only release the abort hook if it is still ours - a newer load may
        // have installed its own by the time a stale listener fires
        if (abortPendingLoad === abort) {
          abortPendingLoad = null;
        }
        videoEl.removeEventListener('loadedmetadata', onLoaded);
        videoEl.removeEventListener('error', onError);
        if (watchdog !== null) {
          clearTimeout(watchdog);
          watchdog = null;
        }
      };

      /** Settle-with-rejection hook invoked by teardownPipeline() */
      const abort = (reason: Error) => {
        if (settled) return;
        settle();
        reject(reason);
      };
      abortPendingLoad = abort;

      const onLoaded = () => {
        if (settled) return;
        if (session !== loadSession) {
          // Superseded while metadata was loading; do not touch shared state
          settle();
          reject(new Error('HLS load cancelled'));
          return;
        }
        settle();

        nativePhase = 'loaded';
        hasPlayedContent = true;
        // The source loaded: whatever outage was reporting is over, so the
        // next one's first failed reload is reported again
        reloadErrorReported = false;

        // Retries spent getting the source up must not shorten playback's
        // budget; a recovery reload keeps its count so it can still run out
        if (initial) {
          networkRetryCount = 0;
          mediaRetryCount = 0;
        }

        // Native HLS has no hls.js error channel. Route subsequent fatal
        // video element errors through the native retry budget so a
        // transient hiccup is absorbed, and only a genuinely dead stream
        // reaches the error overlay (and auto-reconnect) on Safari.
        const onFatalVideoError = () => {
          handleNativeFatalError(nativeMediaError(videoEl.error, 'playback'));
        };
        videoEl.addEventListener('error', onFatalVideoError);

        // Media is flowing again: restore the full retry budget. This is the
        // native analog of the MSE branch's onFragLoaded and onFragBuffered
        // resets - without it, blips spread across a long live event
        // permanently consume the budget and an outage hours in becomes
        // instantly terminal.
        const onPlayingResetBudget = () => {
          if (networkRetryCount > 0 || mediaRetryCount > 0) {
            api?.logger.debug('Native playback recovered, resetting retry budgets');
            networkRetryCount = 0;
            mediaRetryCount = 0;
          }
        };
        videoEl.addEventListener('playing', onPlayingResetBudget);

        const removeFatalListener = () => {
          videoEl.removeEventListener('error', onFatalVideoError);
          videoEl.removeEventListener('playing', onPlayingResetBudget);
        };
        const previous_cleanup = cleanupVideoEvents;
        cleanupVideoEvents = () => {
          removeFatalListener();
          previous_cleanup?.();
        };

        // The abort hook is already released, so a listener that replaces
        // this load cannot reject it: each notification is followed by a
        // check, and a superseded load rejects here
        const superseded = (): boolean => {
          if (session === loadSession && videoEl === video) return false;
          reject(new Error('HLS load cancelled'));
          return true;
        };

        api?.setState('source', { src, type: 'application/x-mpegURL' });
        if (superseded()) return;

        // Consumed before the emit: one release marks one load, whatever a
        // listener starts from it
        const resumed = pauseResumePending;
        pauseResumePending = false;
        api?.emit('media:loaded', {
          src,
          type: 'application/x-mpegURL',
          ...(resumed ? { reason: 'native-pause-resume' as const } : {}),
        });
        if (superseded()) return;

        if (retried && playAfterRetry) {
          // Intent survives the retry (see `playAfterRetry`) unless the viewer
          // paused during the backoff. Already past the viewer's tap, so a
          // refusal is the autoplay policy's, not a bug
          if (api?.getState('paused') !== true) {
            void resumePlaybackAfterReload(session, 'Native retry resume', videoEl);
          }
        }

        resolve();
      };

      const onError = () => {
        if (settled) return;

        if (!initial || session !== loadSession) {
          settle();
          reject(new Error(videoEl.error?.message || 'Failed to load HLS source'));
          return;
        }

        const error = nativeMediaError(videoEl.error, 'initial');
        last_error = error;

        const is_network = error.type === 'network';
        const max_retries = is_network
          ? (mergedConfig.maxNetworkRetries ?? 3)
          : (mergedConfig.maxMediaRetries ?? 2);
        const used = is_network ? networkRetryCount : mediaRetryCount;

        if (used >= max_retries) {
          settle();
          api?.logger.error(`Native HLS load failed after ${used} ${error.type} retries`, {
            src: sanitizeUrl(src),
          });
          emitFatalError(error, true);
          reject(new Error(error.details));
          return;
        }

        if (is_network) {
          networkRetryCount++;
        } else {
          mediaRetryCount++;
        }

        const delay = getRetryDelay(used);
        api?.logger.info(
          `Retrying native HLS load after ${error.type} error (attempt ${used + 1}/${max_retries}) in ${delay}ms`
        );
        api?.emit(is_network ? 'error:network' : 'error:media', {
          error: new Error(error.details),
        });

        if (retryTimeout) {
          clearTimeout(retryTimeout);
        }
        // teardownPipeline() clears this on a new load or destroy, and the
        // watchdog clears it when it ends the load
        retryTimeout = setTimeout(() => {
          retryTimeout = null;
          if (settled || session !== loadSession) return;
          retried = true;
          videoEl.src = src;
          videoEl.load();
        }, delay);
      };

      // Watchdog: a load must terminate. Without this, a request that never
      // errors and never produces metadata pins the viewer on a spinner. On an
      // initial load it is one ceiling over every retry, and it wins over any
      // budget left: the pending retry is cancelled and the timeout reported.
      const timeout_ms = mergedConfig.loadTimeoutMs ?? 30000;
      if (timeout_ms > 0) {
        watchdog = setTimeout(() => {
          if (settled || session !== loadSession) return;
          settle();

          if (!initial) {
            reject(new Error(LOAD_TIMEOUT_MESSAGE));
            return;
          }

          api?.logger.error(`Native HLS load timed out after ${timeout_ms}ms`, {
            src: sanitizeUrl(src),
          });

          // The attempt count first: teardown leaves the budgets alone, but
          // read them before anything else touches the pipeline
          const timeout_error = buildLoadTimeoutError(networkRetryCount + mediaRetryCount);

          // Stop the stalled load for real. Teardown detaches the handlers
          // and clears the pending retry; only then is the element's fetch
          // aborted, so the `emptied` it fires reaches no handler, and a late
          // `loadedmetadata` from the abandoned fetch cannot load anything
          // behind the reconnect that takes over below.
          teardownPipeline();
          videoEl.removeAttribute('src');
          videoEl.load();

          if (last_error?.mediaErrorCode !== undefined) {
            timeout_error.mediaErrorCode = last_error.mediaErrorCode;
          }
          if (last_error?.mediaErrorMessage !== undefined) {
            timeout_error.mediaErrorMessage = last_error.mediaErrorMessage;
          }
          // Emitted before the rejection, so the reconnect is scheduled (and
          // the fatal marked `reconnecting`) before core's catch runs
          emitFatalError(timeout_error, false, LOAD_TIMEOUT_MESSAGE);
          reject(new Error(LOAD_TIMEOUT_MESSAGE));
        }, timeout_ms);
      }

      videoEl.addEventListener('loadedmetadata', onLoaded);
      videoEl.addEventListener('error', onError);
      videoEl.src = src;
      videoEl.load();
    });
  };

  /**
   * Load a source through the hls.js pipeline.
   *
   * Wires the video handlers, the media-type classifier and the hls.js event
   * map, then returns the pipeline load. Every event callback bails when its
   * session is stale, and the manifest-parsed callback additionally rechecks
   * ownership after each synchronous notification inside it (the media-type
   * publish, the `source` write, the `media:loaded` emit): a subscriber of
   * any of those may call `loadSource()` or `destroy()` mid-callback, and a
   * superseded load then rejects its own promise - by that point its abort
   * hook has been released, so nothing else would settle it.
   *
   * @param src - Source URL to load
   * @returns Resolves once the manifest has parsed; rejects when the load
   *          fails or is superseded by a newer load, a switch or destroy
   */
  const loadWithHlsJs = async (src: string): Promise<void> => {
    const session = loadSession;

    // Lazy load hls.js
    await loader.loadHlsJs();

    // A destroy() or new load during the dynamic import supersedes this call
    if (session !== loadSession) {
      throw new Error('HLS load cancelled');
    }

    const videoEl = getOrCreateVideo();
    isNative = false;

    // Create hls.js instance
    hls = loader.createHlsInstance(buildHlsConfig());

    // Setup video event handlers. hls.js owns latency truth here, so the
    // timeupdate handler measures through readLiveMetrics() rather than off
    // video.seekable, which under MSE reports neither the sliding window nor
    // anything resembling wall-clock latency.
    if (api) {
      cleanupVideoEvents = setupVideoEventHandlers(videoEl, api, readLiveMetrics, playbackGate, {
        onSeekingReconciled: () => {
          if (stallStartedAt !== 0) {
            stallStartedPosition = videoEl.currentTime;
          }
        },
      });
    }

    mediaTypeClassifier?.beginSource(src);
    if (session !== loadSession || !api) {
      throw new Error('HLS load cancelled');
    }
    mediaTypeClassifier?.attach(videoEl);

    return new Promise((resolve, reject) => {
      if (!hls || !api) {
        reject(new Error('HLS not initialized'));
        return;
      }

      let resolved = false;
      let watchdog: ReturnType<typeof setTimeout> | null = null;

      const clearWatchdog = () => {
        if (watchdog !== null) {
          clearTimeout(watchdog);
          watchdog = null;
        }
      };

      /** Settle-with-rejection hook invoked by teardownPipeline() */
      const abort = (reason: Error) => {
        if (resolved) return;
        resolved = true;
        clearWatchdog();
        reject(reason);
      };
      abortPendingLoad = abort;

      // Only release the abort hook if it is still ours - a newer load may
      // have installed its own by the time this session settles
      const releaseAbort = () => {
        if (abortPendingLoad === abort) {
          abortPendingLoad = null;
        }
      };

      // A listener notified below (the media-type classifier's publish, the
      // `source` write, the `media:loaded` emit) may call loadSource() or
      // destroy() synchronously - core notifies subscribers inline. That
      // replacement tears this pipeline down, but by the settle block the
      // abort hook is already released, so its cleanup cannot reject this
      // promise for us: every notification is re-checked and a superseded
      // load settles here, mirroring the native path's superseded() in
      // fetchNative()'s onLoaded.
      const superseded = (): boolean => {
        if (session === loadSession && api) return false;
        resolved = true;
        releaseAbort();
        clearWatchdog();
        reject(new Error('HLS load cancelled'));
        return true;
      };

      // Setup hls.js event handlers. Every callback bails when the session
      // is stale: a queued event from a torn-down pipeline (the real analog
      // is an in-flight worker message) must not write state, arm timers,
      // or settle promises against the current session. onManifestParsed
      // re-checks after each synchronous notification it makes, because a
      // subscriber of that notification can replace this load mid-callback.
      cleanupHlsEvents = setupHlsEventHandlers(hls, api, {
        isSessionCurrent: () => session === loadSession,
        onManifestParsed: (_levels, manifestData) => {
          if (session !== loadSession) return;
          // hls.js knows whether the manifest yielded video before a frame is
          // decoded; that beats waiting for intrinsic dimensions on a phone.
          mediaTypeClassifier?.noteManifestParsed(manifestData);
          // The classifier publishes synchronously: a subscriber of that
          // write may already have replaced this load
          if (superseded()) return;
          if (!videoEl.seeking && api?.getState('seeking')) {
            api.setState('seeking', false);
            if (stallStartedAt !== 0) {
              stallStartedPosition = videoEl.currentTime;
            }
          }
          if (!resolved) {
            resolved = true;
            releaseAbort();
            clearWatchdog();
            hasPlayedContent = true;
            api?.setState('source', { src, type: 'application/x-mpegURL' });
            // The `source` write notifies synchronously: a subscriber of it
            // may already have replaced this load
            if (superseded()) return;
            api?.emit('media:loaded', { src, type: 'application/x-mpegURL' });
            // Same for the emit: a listener that replaces the load here
            // leaves this promise pending unless it settles here
            if (superseded()) return;
            resolve();
          }
        },
        onLevelSwitched: () => {
          // Already handled in event-map
        },
        onLevelDetails: (details) => {
          if (session !== loadSession) return;
          lastLevelDetails = details;
          // Refresh the cache from the playlist that just arrived, rather than
          // waiting for the next timeupdate. It is what carries the stream's
          // target latency across a switchToNative() handoff, and an AirPlay
          // switch can happen before any timeupdate fires.
          readLiveMetrics();
        },
        onPlaylistDetails: (details) => {
          if (session !== loadSession) return;
          const start = details.fragmentStart ?? details.fragments?.[0]?.start ?? 0;
          lastPlaylistStart = Number.isFinite(start) ? start : null;
        },
        isLowLatencyRequested: () => mergedConfig.lowLatencyMode === true,
        onError: (error) => {
          if (session !== loadSession) return;
          // Reject the pending load once recovery is exhausted (or the error
          // is unrecoverable) so load()/init() never hang forever. Network and
          // media errors that are still being retried keep the promise pending
          // until a retry succeeds (manifest parsed) or gives up.
          const terminal = handleHlsError(error);
          if (terminal && !resolved) {
            resolved = true;
            releaseAbort();
            clearWatchdog();
            reject(new Error(error.details));
          }
        },
        onFragLoaded: () => {
          if (session !== loadSession) return;
          // A fragment downloaded: the network recovered, so restore the
          // network budget. Without this, transient blips spread across a
          // long live event permanently consume the budget and an outage
          // hours in becomes instantly terminal. The media budget waits for
          // onFragBuffered: hls.js reports FRAG_LOADED before the remuxer
          // runs, so a fragment that then fails to remux would otherwise
          // refill the budget it is about to spend, and never exhaust it.
          if (networkRetryCount > 0) {
            api?.logger.debug('Fragment loaded, resetting network retry budget');
            networkRetryCount = 0;
          }
        },
        onFragBuffered: () => {
          if (session !== loadSession) return;
          // A fragment was remuxed and appended: media and mux recovery
          // worked, so restore the media budget
          if (mediaRetryCount > 0) {
            api?.logger.debug('Fragment buffered, resetting media retry budget');
            mediaRetryCount = 0;
          }
        },
        getIsAutoQuality: () => isAutoQuality,
      });

      // event-map handles completed fragment failures; hls.js leaves
      // loading.end at 0 on XHR errors/timeouts, so measure only those from
      // the failure event itself. Bind to this pipeline's cleanup and session
      // so a queued event cannot report against a replacement source.
      const activeHls = hls;
      const onIncompleteFragmentError = (_event: string, data: {
        fatal?: boolean;
        details?: string;
        frag?: {
          type?: unknown;
          stats?: { loading?: { start?: unknown; end?: unknown }; loaded?: unknown };
        };
      }): void => {
        if (session !== loadSession || hls !== activeHls || !api || data?.fatal !== false ||
          (data.details !== 'fragLoadError' && data.details !== 'fragLoadTimeOut')) return;

        const kind = data.frag?.type;
        const start = data.frag?.stats?.loading?.start;
        const end = data.frag?.stats?.loading?.end;
        const bytes = data.frag?.stats?.loaded;
        if ((kind !== 'main' && kind !== 'audio' && kind !== 'subtitle') ||
          typeof start !== 'number' || !Number.isFinite(start) || end !== 0 ||
          typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return;

        const durationMs = performance.now() - start;
        if (!Number.isFinite(durationMs) || durationMs < 0) return;
        api.emit('media:segment', { kind, durationMs, bytes, ok: false });
      };
      activeHls.on('hlsError', onIncompleteFragmentError);
      const cleanupMappedHlsEvents = cleanupHlsEvents;
      cleanupHlsEvents = () => {
        activeHls.off('hlsError', onIncompleteFragmentError);
        cleanupMappedHlsEvents?.();
      };

      // Watchdog: no code path may leave this promise pending forever. If the
      // manifest has not parsed and recovery has not reported terminal within
      // the window, tear down and fail with a real error the UI can show,
      // handing the source to auto-reconnect when that is on.
      const timeout_ms = mergedConfig.loadTimeoutMs ?? 30000;
      if (timeout_ms > 0) {
        watchdog = setTimeout(() => {
          if (resolved || session !== loadSession) return;
          resolved = true;
          releaseAbort();
          api?.logger.error(`HLS load timed out after ${timeout_ms}ms`, { src: sanitizeUrl(src) });

          // Same report as the native watchdog: a timeout, not an exhausted
          // budget. The reconnect timer emitFatalError() may schedule
          // survives the teardown below, which leaves it alone.
          emitFatalError(buildLoadTimeoutError(networkRetryCount), false, LOAD_TIMEOUT_MESSAGE);
          // Unless a listener already replaced this pipeline: the teardown
          // would then destroy the replacement it started
          if (session === loadSession) teardownPipeline();

          reject(new Error(LOAD_TIMEOUT_MESSAGE));
        }, timeout_ms);
      }

      // Attach to video and load
      hls.attachMedia(videoEl);
      hls.loadSource(src);
    });
  };

  /**
   * Cancel any pending auto-reconnect and reset its bookkeeping.
   *
   * @param keepStall - Keep the stall ceiling clock running. A reconnect that
   *        merely reloaded the source has not proven playback works again;
   *        every other caller (new source, switch, destroy) ends the stall.
   */
  const cancelReconnect = (keepStall = false) => {
    if (!keepStall) {
      clearStallCeiling();
      stallReconnectAttempts = 0;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    reconnectAttempts = 0;
    reconnectWindowStart = 0;
    reconnectResumePosition = 0;
    reconnectTriggerError = null;
    reconnectExhausted = false;
    isReconnecting = false;
    reloadErrorReported = false;
  };

  /**
   * Whether stall detection is meaningful right now.
   *
   * A hidden tab (timers and decoding are throttled, mobile browsers suspend
   * the page) and an offline browser both stop `currentTime` without the
   * stream being at fault; the `online` listener already retries the second.
   *
   * @returns True when the page is visible and the browser reports a network
   */
  const stallCheckable = (): boolean => {
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return true;
  };

  /**
   * Fold the viewer's pause state into the paused-time counter.
   *
   * The `paused` state events call this with the new value; the stall checks
   * call it with no argument to reconcile against `getState('paused')`, so a
   * missed event cannot leave an interval open or closed wrongly.
   *
   * @param paused - The new value, when the caller has it
   */
  const syncPaused = (paused?: boolean): void => {
    const isPaused = paused ?? api?.getState('paused') === true;
    const now = Date.now();
    if (isPaused && pausedSince === 0) {
      pausedSince = now;
    } else if (!isPaused && pausedSince !== 0) {
      pausedTotalMs += now - pausedSince;
      pausedSince = 0;
    }
  };

  /**
   * Total wall time the viewer has been paused, up to now.
   *
   * @returns A counter that only grows; the difference of two readings is the
   *          paused time between them
   */
  const pausedClock = (): number => {
    syncPaused();
    return pausedTotalMs + (pausedSince !== 0 ? Date.now() - pausedSince : 0);
  };

  /** Arm the stall ceiling at the first detection of a stall episode. */
  const armStallCeiling = (): void => {
    if (stallStartedAt !== 0) return;
    stallReconnectAttempts = 0;
    stallRebasedAt = 0;
    stallRebaseGraceUsed = false;
    const ceilingMs = mergedConfig.stallTimeoutMs ?? 0;
    if (ceilingMs <= 0) return;
    stallStartedAt = Date.now();
    stallStartedPausedClock = pausedClock();
    stallStartedPosition = video?.currentTime ?? 0;
    stallCeilingTimer = setTimeout(onStallCeiling, ceilingMs) as unknown as ReturnType<typeof setTimeout>;

    // A finished seek (viewer's, the live-edge rejoin's, a reconnect reload's)
    // or a reloaded source moves the position without any playback: re-base
    // the reference so only what plays after it counts as progress.
    stallCeilingRebaseCleanup?.();
    const media = video;
    if (media) {
      const rebase = (): void => {
        stallStartedPosition = media.currentTime;
        stallRebasedAt = Date.now();
      };
      media.addEventListener('seeked', rebase);
      media.addEventListener('loadedmetadata', rebase);
      stallCeilingRebaseCleanup = () => {
        media.removeEventListener('seeked', rebase);
        media.removeEventListener('loadedmetadata', rebase);
      };
    }
  };

  /**
   * Disarm the stall ceiling and forget when the current stall began.
   *
   * @param keepAttempts - Keep `stallReconnectAttempts` so post-ceiling
   *        `error` listeners and `getDiagnostics()` retain the episode's count
   */
  const clearStallCeiling = (keepAttempts = false): void => {
    stallCeilingRebaseCleanup?.();
    stallCeilingRebaseCleanup = null;
    if (stallCeilingTimer) {
      clearTimeout(stallCeilingTimer);
      stallCeilingTimer = null;
    }
    stallStartedAt = 0;
    stallRebasedAt = 0;
    stallRebaseGraceUsed = false;
    if (!keepAttempts) {
      stallReconnectAttempts = 0;
    }
  };

  /**
   * Give up on a stall that outlived `stallTimeoutMs`.
   *
   * Stops the reconnect loop (live included, which has no window of its
   * own) and reports through the same terminal path as an exhausted window,
   * with `detail.stalled: true`. While the viewer is paused the episode's
   * clock is kept and the ceiling looks again once the unpaused remainder
   * could have run out: that is not the stream's stall, but the episode is not
   * over. A hidden or offline page clears the clock for the next detection to
   * restart. Skipped, with the clock restarted, when the timer fires more than
   * two check intervals late: the page was suspended and the wall clock
   * counted time nothing could stall. Time the viewer spent paused is
   * excluded: a timer that fires with less than `stallTimeoutMs` of unpaused
   * stall behind it re-arms for the remainder.
   *
   * It also checks progress itself: the reference position is re-based on
   * every `seeked` and `loadedmetadata` for the life of the episode, so a seek
   * or reload is never read as playback. If `currentTime` (not seeking) has
   * then advanced more than half a second past the reference, playback
   * recovered, so the episode is cleared and the watchdog re-armed instead of
   * reporting a fatal on a healthy stream.
   */
  const onStallCeiling = (): void => {
    stallCeilingTimer = null;
    if (!api || stallStartedAt === 0) return;
    const ceilingMs = mergedConfig.stallTimeoutMs ?? 0;
    if (api.getState('paused')) {
      // The viewer's pause is not the stream's stall, but the episode is not
      // over: keep its clock. The watchdog may be stopped (a hand-off with
      // auto-reconnect off), so nothing else would re-arm the ceiling after
      // the resume. Look again once the unpaused remainder could have run out.
      const unpaused = Date.now() - stallStartedAt - (pausedClock() - stallStartedPausedClock);
      const remaining = Math.max(1000, ceilingMs - unpaused);
      stallCeilingTimer = setTimeout(onStallCeiling, remaining) as unknown as ReturnType<typeof setTimeout>;
      return;
    }
    if (!stallCheckable()) {
      clearStallCeiling();
      return;
    }
    // Playback that advanced since the episode began is not a stall, whatever
    // the watchdog (possibly stopped by a hand-off with auto-reconnect off, or
    // a check away from seeing it) has or has not noticed yet. End the episode
    // and make sure a watchdog is running. A reconnect in progress re-arms it
    // itself.
    if (
      video &&
      !isReconnecting &&
      !isRecoveringNative &&
      !reconnectTimer &&
      !video.seeking &&
      !api.getState('seeking') &&
      video.currentTime - stallStartedPosition > 0.5
    ) {
      api.logger.info('Stall ceiling found playback advancing; the stall is over');
      clearStallCeiling();
      if (stallCountable && !isReconnecting && !reconnectTimer) startStallWatchdog();
      return;
    }
    // Paused time is not stalled time: only the part of the wall time the
    // viewer was playing counts toward the ceiling
    const elapsed = Date.now() - stallStartedAt - (pausedClock() - stallStartedPausedClock);
    if (elapsed < ceilingMs) {
      stallCeilingTimer = setTimeout(onStallCeiling, ceilingMs - elapsed) as unknown as ReturnType<typeof setTimeout>;
      return;
    }
    // The timer ran far too late (more than two check intervals, and never
    // less than SUSPEND_GAP_FLOOR_MS): the page was suspended (iOS background,
    // lock), and the wall clock kept counting. That is not `stallTimeoutMs` of
    // stall, so restart the clock rather than give up.
    if (elapsed - ceilingMs > Math.max(2 * stallCheckIntervalMs, SUSPEND_GAP_FLOOR_MS)) {
      api.logger.info('Stall ceiling ran late; page was suspended, restarting the clock', {
        elapsedMs: Math.round(elapsed),
      });
      stallStartedAt = Date.now();
      stallStartedPausedClock = pausedClock();
      stallStartedPosition = video?.currentTime ?? 0;
      stallRebasedAt = 0;
      stallRebaseGraceUsed = false;
      stallCeilingTimer = setTimeout(onStallCeiling, ceilingMs) as unknown as ReturnType<typeof setTimeout>;
      return;
    }
    if (
      !isReconnecting &&
      !isRecoveringNative &&
      !reconnectTimer &&
      !stallRebaseGraceUsed &&
      stallRebasedAt > 0 &&
      Date.now() - stallRebasedAt < STALL_REBASE_GRACE_MS
    ) {
      stallRebaseGraceUsed = true;
      const graceMs = Math.max(100, STALL_REBASE_GRACE_MS - (Date.now() - stallRebasedAt));
      stallCeilingTimer = setTimeout(onStallCeiling, graceMs) as unknown as ReturnType<typeof setTimeout>;
      return;
    }
    api.logger.warn(`Playback stalled for ${Math.round(elapsed / 1000)}s, giving up`);
    stopStallWatchdog();
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    // Supersede a reconnect attempt that is mid-load, so it cannot "recover"
    // after the fatal error has been reported
    loadSession++;
    teardownPipeline(new Error('HLS load cancelled: playback stalled'));
    isReconnecting = false;
    isRecoveringNative = false;
    recoveringNativeSession = 0;
    if (api.getState('seeking')) {
      api.setState('seeking', false);
    }
    const stallAttempts = Math.max(stallReconnectAttempts, reconnectAttempts);
    stallReconnectAttempts = stallAttempts;
    clearStallCeiling(true);
    emitReconnectExhausted(elapsed, mergedConfig.stallTimeoutMs ?? 0, true, stallAttempts);
  };

  /**
   * Compute the stall-watchdog target duration (seconds) and threshold (ms).
   *
   * @returns `{ targetDuration, thresholdMs }` for the active pipeline
   */
  const getWatchdogThreshold = (): { targetDuration: number; thresholdMs: number } => {
    const levelTargetDuration =
      (hls as any)?.targetDuration ??
      (hls as any)?.levels?.[(hls as any)?.currentLevel]?.details?.targetduration ??
      0;
    const targetDuration = Math.max(15, 4 * (levelTargetDuration || 0) || 15);
    return { targetDuration, thresholdMs: targetDuration * 1000 };
  };

  /**
   * Nothing countable now: forget the stalled time and start over.
   *
   * @param keepSeekingSince - Leave the run of `seeking` checks alone, so a
   *        seek that never ends can still be recognised as one
   */
  const resetWatchdogClock = (keepSeekingSince = false): void => {
    stalledMs = 0;
    nudgedThisStall = false;
    providerSeekActive = false;
    lastStallCheckPosition = video?.currentTime ?? 0;
    if (!keepSeekingSince) seekingSince = 0;
  };

  /**
   * Fold elapsed unpaused time since `lastCheckRanAt` into `stalledMs`,
   * applying the exact suspension, pause, eligibility, seeking, and progress
   * guards of a watchdog tick.
   *
   * Shared by the periodic watchdog `check()` and `unsubLive` (which folds the
   * pre-transition partial interval against the active `stallCheckIntervalMs`
   * before re-arming at the new cadence, advancing `lastCheckRanAt` and
   * `lastCheckPausedClock` so the next tick never double-counts).
   *
   * @param thresholdMs - Active stall threshold in milliseconds
   * @returns Whether stalled time accrued and whether continuous seeking crossed `thresholdMs`
   */
  const foldWatchdogGap = (
    thresholdMs: number
  ): { countable: boolean; stuckSeeking: boolean } => {
    if (!video || !api) return { countable: false, stuckSeeking: false };

    // Timers do not run while iOS suspends the page (background, lock, app
    // switch), but the wall clock does. A check that runs far later than
    // its interval would read that suspension as a stall of the whole gap
    // and reload while the network is still coming back. Start the
    // measurement over instead. The floor keeps a 1 s tick that iOS delayed
    // by a few seconds from reading as a suspension.
    const ranAt = Date.now();
    const sinceLastCheck = ranAt - lastCheckRanAt;
    const late = sinceLastCheck > Math.max(2 * stallCheckIntervalMs, SUSPEND_GAP_FLOOR_MS);
    lastCheckRanAt = ranAt;
    // Paused seconds inside this tick are not stalled seconds
    const pausedNow = pausedClock();
    const pausedInTick = pausedNow - lastCheckPausedClock;
    lastCheckPausedClock = pausedNow;
    if (late) {
      api.logger.info('Stall check ran late; page was suspended, not stalled', {
        sinceLastCheckMs: Math.round(sinceLastCheck),
      });
      resetWatchdogClock();
      seekOnlyElapsedMs = 0;
      seekedSinceCheck = false;
      return { countable: false, stuckSeeking: false };
    }

    // A pause freezes the clock: it adds nothing and resets nothing, so a
    // viewer's pause/play during a stall does not restart detection. The
    // position is re-based, because the viewer may have seeked meanwhile.
    if (api.getState('paused')) {
      if (providerSeekActive && !api.getState('seeking') && !video.seeking) {
        providerSeekActive = false;
      }
      lastStallCheckPosition = video.currentTime;
      seekedSinceCheck = false;
      seekingSince = 0;
      return { countable: false, stuckSeeking: false };
    }

    const isSeeking = Boolean(api.getState('seeking'));
    const eligible = stallCountable && !api.getState('ended') && stallCheckable();

    // A seek that outlives one stall threshold is not a seek any more: with
    // no segment arriving, hls.js keeps re-seeking to the moving live window
    // and `currentTime` jumps forward while nothing is shown. Count the
    // seeking time as stalled time and ignore those jumps.
    let stuckSeeking = false;
    if (eligible && isSeeking) {
      if (seekingSince === 0) seekingSince = ranAt;
      stuckSeeking = ranAt - seekingSince >= thresholdMs;
    } else {
      seekingSince = 0;
    }

    // A short viewer seek is not meaningful stall evidence. The provider's
    // own nudge/rejoin is: it is still waiting for the stream to answer.
    const viewerSeeking = isSeeking && !providerSeekActive;
    if (!eligible) {
      // Not in a state where stall detection is meaningful (startup, ended,
      // hidden, offline). Start over so that time is not counted.
      resetWatchdogClock(true);
      seekOnlyElapsedMs = 0;
      seekedSinceCheck = false;
      return { countable: false, stuckSeeking: false };
    }

    const tickStallMs = Math.max(0, sinceLastCheck - pausedInTick);
    if (viewerSeeking && !stuckSeeking) {
      if (seekOnlyElapsedMs > 0) {
        seekOnlyElapsedMs += tickStallMs;
      }
      resetWatchdogClock(true);
      seekedSinceCheck = false;
      return { countable: false, stuckSeeking: false };
    }

    const positionDelta = video.currentTime - lastStallCheckPosition;
    const madeProgress = !stuckSeeking && positionDelta > 0.5;

    // A seek finished since the last check (its jump was re-based by the
    // `seeked` listener). A viewer's seek ends the stall episode while the
    // unpaused seek-only budget remains below one stall threshold; repeated
    // seeks on a frozen stream exhaust that budget and fall through.
    let didSeekOnlyReset = false;
    if (seekedSinceCheck) {
      seekedSinceCheck = false;
      if (!providerSeekActive && !madeProgress) {
        if (seekOnlyElapsedMs < thresholdMs) {
          stalledMs = 0;
          nudgedThisStall = false;
        }
        didSeekOnlyReset = true;
      }
    }
    if (providerSeekActive && !isSeeking) providerSeekActive = false;

    if (madeProgress) {
      // Making progress: reset the watchdog and the stall ceiling
      stalledMs = 0;
      nudgedThisStall = false;
      providerSeekActive = false;
      seekOnlyElapsedMs = 0;
      lastStallCheckPosition = video.currentTime;
      clearStallCeiling();
      return { countable: false, stuckSeeking: false };
    }

    if (didSeekOnlyReset || seekOnlyElapsedMs > 0) {
      seekOnlyElapsedMs += tickStallMs;
    }
    stalledMs += tickStallMs;
    return { countable: true, stuckSeeking };
  };

  /**
   * Start the playback stall watchdog.
   *
   * Monitors `video.currentTime`: stalled time is the sum of check gaps in
   * which it advanced by no more than half a second, while the viewer is not
   * paused and the source has played (armed by its first `playing`). Past the
   * threshold a recoverable network error is synthesized into
   * `maybeScheduleReconnect` and the stall ceiling (`stallTimeoutMs`) is armed.
   * A pause freezes the clock (nothing added, nothing reset), so a pause/play
   * during a stall does not restart detection; an element that resumed but is
   * still buffering counts. Hidden, offline, ended and mid-seek checks reset
   * it. So does a check that runs far late (more than two intervals, and never
   * less than 10 s): timers were suspended (iOS background, lock, app switch),
   * and the gap is not a stall. A position jump from a finished seek is
   * re-based, not progress.
   *
   * Cadence: 15 s (or four target durations, capped at 30 s) for hls.js and
   * native VOD. A native live stream ticks every second, nudges to the live
   * edge at `liveStallNudgeMs` of stalled time (once per episode, and the
   * ceiling arms there), and hands off to the reload at 15 s of stalled time.
   * Shared by the hls.js and native pipelines.
   *
   * @param preserveClock - Preserve folded stall clocks and baselines across a
   *        cadence transition (`live` classification or `EXT-X-ENDLIST`)
   */
  const startStallWatchdog = (preserveClock = false): void => {
    if (!video || stallWatchdogTimer) return;

    // Defensive: a hand-off or stop already removed the previous arming's
    // `seeked` listener; make sure none is left before adding this one's
    stallSeekedCleanup?.();
    stallSeekedCleanup = null;

    providerSeekActive =
      providerSeekActive && Boolean(video.seeking || api?.getState('seeking'));
    seekedSinceCheck = false;

    if (!preserveClock) {
      lastStallCheckPosition = video.currentTime;
      stalledMs = 0;
      nudgedThisStall = false;
      seekOnlyElapsedMs = 0;
      seekingSince = 0;
      lastCheckRanAt = Date.now();
      lastCheckPausedClock = pausedClock();
    }

    // The native live fast path: a 1 s tick, so the nudge and the reload land
    // close to their thresholds. hls.js and native VOD keep the slow cadence
    const fastPath = isNative && api?.getState('live') === true;
    watchdogFastPath = fastPath;

    const { targetDuration, thresholdMs } = getWatchdogThreshold();
    // targetDuration is in seconds; setTimeout wants ms, so convert before capping.
    const checkInterval = fastPath
      ? NATIVE_LIVE_TICK_MS
      : Math.min(thresholdMs, 30000);
    stallCheckIntervalMs = checkInterval;

    // The element's own report that a seek finished. The position is re-based
    // right here, so the jump the seek caused is not read as progress while
    // anything the stream plays after it still is.
    const media = video;
    const onSeeked = (): void => {
      lastStallCheckPosition = media.currentTime;
      seekedSinceCheck = true;
    };
    media.addEventListener('seeked', onSeeked);
    stallSeekedCleanup = () => media.removeEventListener('seeked', onSeeked);

    const schedule = (): void => {
      stallWatchdogTimer = setTimeout(check, checkInterval) as unknown as ReturnType<typeof setTimeout>;
    };

    const check = () => {
      if (!video || !api) return;

      const { countable, stuckSeeking } = foldWatchdogGap(thresholdMs);
      if (!countable) {
        schedule();
        return;
      }

      const elapsed = stuckSeeking ? Date.now() - seekingSince : stalledMs;
      // The legacy cadence compares strictly (its first check lands exactly on
      // the threshold); the 1 s tick compares inclusively so it lands on it
      const overThreshold = fastPath ? elapsed >= thresholdMs : elapsed > thresholdMs;

      if (stuckSeeking || overThreshold) {
        // Stalled: time hasn't advanced for longer than the target duration.
        // Synthesize a recoverable network error.
        api.logger.warn('Playback stall detected — no timeupdate progress', {
          elapsed: Math.round(elapsed),
          currentTime: video.currentTime,
          targetDuration: Math.round(targetDuration),
        });

        // The ceiling clock starts at the FIRST detection and survives the
        // reconnects that follow
        armStallCeiling();

        seekingSince = 0;
        stalledMs = 0;
        nudgedThisStall = false;
        providerSeekActive = false;
        seekOnlyElapsedMs = 0;
        const stallError: HLSError = {
          type: 'network',
          details: 'Playback stalled — no data received',
          fatal: true,
        };
        // This arming's life ends here. A fresh one starts from the
        // reconnect's own re-arm, or from the element's recovery (`waiting`
        // clearing), and it is that one that sees progress and clears the
        // ceiling.
        stopStallWatchdog();
        maybeScheduleReconnect(stallError);
        return;
      }

      const nudgeMs = mergedConfig.liveStallNudgeMs ?? DEFAULT_LIVE_STALL_NUDGE_MS;
      if (fastPath && nudgeMs > 0 && !nudgedThisStall && stalledMs >= nudgeMs) {
        if (nudgeNativeLiveStall()) {
          nudgedThisStall = true;
          // The ceiling clock starts at the first nudge (the first detection)
          armStallCeiling();
        }
      }

      schedule();
    };

    schedule();
  };

  /** Stop the playback stall watchdog */
  const stopStallWatchdog = (): void => {
    if (stallWatchdogTimer) {
      clearTimeout(stallWatchdogTimer);
      stallWatchdogTimer = null;
    }
    stallSeekedCleanup?.();
    stallSeekedCleanup = null;
    watchdogFastPath = false;
  };

  /**
   * Announce that auto-reconnect has given up.
   *
   * Window exhaustion used to log a warning and return, emitting nothing.
   * A consumer that put up "Reconnecting..." on `error:reconnecting` then had
   * no signal to ever take it down, so an outage longer than the window
   * (the 2026-08-29 one was) left a permanent spinner with no way back.
   *
   * Two events fire, exactly once per window: the dedicated
   * `error:reconnect-exhausted` for lifecycle-driven UIs, then a final fatal
   * `error` for error-driven ones. The fatal error deliberately does NOT go
   * through emitFatalError(), which would re-enter the reconnect scheduler.
   *
   * @param elapsedMs - How long the provider kept trying
   * @param windowMs - The window it was working against
   * @param stalled - True when the stall ceiling (`stallTimeoutMs`) ended it
   *        rather than the reconnect window; the fatal error then carries
   *        `detail.stalled: true`
   * @param attemptsOverride - Optional episode reconnect count preserved across
   *        `cancelReconnect(true)` when the stall ceiling closes the episode
   */
  const emitReconnectExhausted = (
    elapsedMs: number,
    windowMs: number,
    stalled = false,
    attemptsOverride?: number
  ) => {
    if (reconnectExhausted) return;
    reconnectExhausted = true;
    pauseResumePending = false;

    const attempts = attemptsOverride ?? reconnectAttempts;
    const trigger = reconnectTriggerError;

    api?.emit('error:reconnect-exhausted', { attempts, elapsedMs, windowMs });

    api?.setState('playbackState', 'error');
    api?.setState('buffering', false);
    api?.emit('error', {
      code: stalled
        ? ErrorCode.MEDIA_NETWORK_ERROR
        : trigger ? mapFatalErrorCode(trigger) : ErrorCode.PLAYBACK_FAILED,
      message: stalled
        ? `Playback stalled for ${Math.round(elapsedMs / 1000)}s and did not recover`
        : `HLS auto-reconnect gave up after ${attempts} attempts over ${Math.round(elapsedMs / 1000)}s`,
      fatal: true,
      timestamp: Date.now(),
      detail: {
        type: trigger?.type ?? (stalled ? 'network' : 'other'),
        retriesExhausted: true,
        attempts,
        reconnectExhausted: true,
        ...(stalled ? { stalled: true } : {}),
      },
    });
  };

  /**
   * Schedule the next auto-reconnect attempt with capped exponential backoff.
   *
   * Emits `error:reconnecting` so the UI can tell the viewer the player is
   * working on it rather than showing a dead-end error. The payload reports
   * `elapsedMs`/`windowMs` rather than a max attempt count because giving up
   * is decided by the TIME WINDOW, not by an attempt cap.
   */
  const scheduleReconnectAttempt = () => {
    if (reconnectExhausted) return; // Window already closed and announced
    if (reconnectTimer) return; // Already scheduled
    // Every emit below runs listeners synchronously; one that starts a new
    // load or destroys the plugin must not be left with a timer armed
    // against the source it replaced
    const session = loadSession;

    // Live streams get an indefinite window: the event may resume after an
    // extended intermission. VOD keeps the finite window from config.
    const isLive = (api?.getState('live') ?? false) && isLiveClassified;
    const configWindowMs = mergedConfig.reconnectWindowMs ?? 300000;
    const window_ms = isLive ? Infinity : configWindowMs;
    const elapsed_ms = Date.now() - reconnectWindowStart;
    if (elapsed_ms > window_ms) {
      api?.logger.warn(`Auto-reconnect window exhausted after ${reconnectAttempts} attempts`);
      emitReconnectExhausted(elapsed_ms, window_ms);
      return;
    }

    // After 10 minutes of retrying a live stream, emit a long-outage status
    // so the UI can inform the viewer the event may have ended.
    const LONG_OUTAGE_MS = 600000;
    if (isLive && elapsed_ms > LONG_OUTAGE_MS) {
      api?.emit('error:reconnecting', {
        attempt: reconnectAttempts + 1,
        delayMs: 0,
        elapsedMs: elapsed_ms,
        windowMs: window_ms,
        longOutage: true,
      });
      if (session !== loadSession) return;
    }

    const base_delay = mergedConfig.reconnectBaseDelayMs ?? 2000;
    const max_delay = mergedConfig.reconnectMaxDelayMs ?? 30000;
    const backoff = Math.min(base_delay * Math.pow(2, reconnectAttempts), max_delay);
    // After reaching the cap, poll at a steady 30s interval for live streams
    const isAtCap = backoff >= max_delay;
    const delay = isLive && isAtCap
      ? 30000
      : Math.round(backoff * (0.7 + Math.random() * 0.3));

    api?.logger.info(`Scheduling auto-reconnect attempt ${reconnectAttempts + 1} in ${delay}ms`);
    api?.emit('error:reconnecting', {
      attempt: reconnectAttempts + 1,
      delayMs: delay,
      elapsedMs: elapsed_ms,
      windowMs: window_ms,
    });
    if (session !== loadSession) return;

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void attemptReconnect();
    }, delay);
  };

  /**
   * Whether a fatal error qualifies for auto-reconnect.
   *
   * The gate of maybeScheduleReconnect(), shared with emitFatalError() so the
   * fatal `error` can carry `detail.reconnecting` before the reconnect is
   * scheduled. A window that has already run out is still reported by the
   * scheduler, with its own terminal error.
   *
   * A source that is neither classified live nor has loaded once is refused,
   * so a wrong URL does not retry forever, unless the failure is a load
   * timeout (`timedOut`). Live is only classified after metadata, so a
   * stalled live load could never qualify otherwise (Sentry TSP-WEB-2G9).
   * A stall is transient, a wrong URL errors rather than stalls, and an
   * unclassified source keeps the finite `reconnectWindowMs` window.
   *
   * @param error - Parsed HLS error, or a native one with its diagnostics
   * @returns True when auto-reconnect is on, a source is loaded, the stream
   *          is live, has played, or timed out loading, and the failure is
   *          network, media, or mux (which shares the media retry budget)
   */
  const canAutoReconnect = (error: NativeHLSError): boolean => {
    if (mergedConfig.autoReconnect === false) return false;
    if (!currentSrc) return false;
    // Live streams reconnect even before first playback (a viewer loading
    // during a pre-event intermission), but only once classified. VOD needs
    // a manifest that loaded once. A load timeout qualifies regardless, and
    // so does any later failure inside the window that timeout opened: the
    // loop keeps retrying, so its errors must keep saying so.
    const isLive = (api?.getState('live') ?? false) && isLiveClassified;
    const timeoutWindowOpen = reconnectTriggerError?.timedOut === true;
    if (!isLive && !hasPlayedContent && !error.timedOut && !timeoutWindowOpen) return false;
    // mux joins media here as in handleHlsError(): a fatal remux failure on a
    // stream worth reconnecting is just as recoverable as a media one.
    return error.type === 'network' || error.type === 'media' || error.type === 'mux';
  };

  /**
   * Start auto-reconnecting after a fatal error, when it makes sense.
   *
   * Kicks in when the stream is classified live or had previously worked
   * (manifest parsed), or the load timed out, and the failure class is
   * plausibly transient (network/media/mux); see canAutoReconnect(). Other
   * initial-load failures stay manual: the viewer sees an error with a
   * working Try Again, because auto-retrying a wrong URL forever would just
   * mask the problem.
   *
   * @param error - Parsed HLS error, or a native one with its diagnostics
   */
  const maybeScheduleReconnect = (error: NativeHLSError) => {
    if (!canAutoReconnect(error)) return;

    if (reconnectWindowStart === 0) {
      reconnectWindowStart = Date.now();
      // Capture the viewer's position NOW, at the first failure. Failed
      // reconnect attempts reset the video element to 0, so sampling the
      // position per-attempt would resume a recovered VOD from the start.
      reconnectResumePosition = video?.currentTime ?? 0;
      // Remembered so the terminal error emitted when the window closes
      // carries the same classification as the failure that opened it
      reconnectTriggerError = error;
    }
    scheduleReconnectAttempt();
  };

  /**
   * Tear down the dead pipeline and reload the source in place.
   *
   * On success the viewer is put back where they were: live streams rejoin
   * at the live edge, VOD resumes at the previous position, the viewer's
   * muted/volume go back on the element, and playback restarts without any
   * interaction unless the player is paused. A load that failed into this
   * reconnect (a timeout) is still paused: core plays it on
   * `error:recovered` when that load asked for autoplay.
   */
  const attemptReconnect = async (): Promise<void> => {
    if (!api || !currentSrc) return;
    isReconnecting = true;

    // New pipeline session: continuations from the dead one must bail, and
    // this attempt itself must bail if a user load or destroy supersedes it
    const session = ++loadSession;
    const attempt_id = ++reconnectAttemptId;
    const superseded = (): boolean => session !== loadSession;

    reconnectAttempts++;
    if (stallStartedAt !== 0) stallReconnectAttempts++;
    const saved_src = currentSrc;
    const was_live = api.getState('live');
    const was_native = isNative;
    // A native source still waiting for play intent (deferred, or released
    // after a long pause) has nothing loaded to reconnect
    const was_idle = nativePhase === 'deferred' || nativePhase === 'released';
    // Position from the first failure, not the current (possibly reset) element
    const resume_position = reconnectResumePosition;

    api.logger.info(`Auto-reconnect attempt ${reconnectAttempts}`, { src: sanitizeUrl(saved_src) });

    try {
      // Tear down the dead instance but keep reconnect bookkeeping intact
      teardownPipeline(new Error('HLS load cancelled: reconnecting'));

      // Fresh retry budgets for the new attempt
      networkRetryCount = 0;
      mediaRetryCount = 0;
      errorCount = 0;
      errorWindowStart = 0;

      currentSrc = saved_src;
      api.setState('playbackState', 'loading');
      if (superseded()) return;

      if (was_native && loader.supportsNativeHLS()) {
        // A paused viewer on a deferred or released native source is not
        // reconnected: setting `src` would start the very download the
        // deferral exists to prevent. The next play fetches, through the
        // intent hook. The outage ends here, as a successful "nothing to
        // load", so the reconnecting overlay comes down.
        // Only a LIVE source is released this way (plan D9: VOD is never
        // released, and a VOD reconnect keeps the viewer's position). A source
        // that was already idle stays idle either way
        if (
          api.getState('paused') &&
          (was_idle || (mergedConfig.autoStartLoad === false && was_live))
        ) {
          if (!releaseNativeSource(saved_src, () => !superseded())) return;
          api.setState('playbackState', 'ready');
          if (superseded()) return;
          // A play from that write has started the fetch and owns `buffering`
          if (nativePhase !== 'loading') api.setState('buffering', false);
          if (superseded()) return;
          api.emit('error:recovered', {
            attempt: reconnectAttempts,
            elapsedMs: Date.now() - reconnectWindowStart,
          });
          if (superseded()) return;
          api.logger.info('Auto-reconnect: viewer is paused; the next play loads the source');
          cancelReconnect();
          return;
        }
        await loadNative(saved_src, false, { phase: 'reconnect', attempt: reconnectAttempts });
      } else {
        // loadWithHlsJs creates its own fresh hls.js instance
        await loadWithHlsJs(saved_src);
      }

      // A user-initiated load or destroy superseded this reconnect mid-flight
      if (session !== loadSession) return;

      // Restore position for VOD; live streams rejoin at the live edge,
      // which is where a viewer of a live event wants to be after an outage
      // (hls.js picks it itself, native is seeked there)
      if (was_live) {
        rejoinNativeLiveEdge();
      } else if (video && resume_position > 0) {
        if (stallStartedAt !== 0) stallStartedPosition = resume_position;
        video.currentTime = resume_position;
      }

      // Before `ready` and `error:recovered`: whichever play follows (the
      // resume below, or core's autoplay for a load that failed into this
      // reconnect) must start with the viewer's muted/volume, or Safari
      // refuses a muted autoplay on the fresh element
      applyAudioState();

      api.setState('playbackState', 'ready');
      if (superseded()) return;
      api.setState('buffering', false);
      if (superseded()) return;
      // Emitted before cancelReconnect(), which resets the bookkeeping the
      // payload reports
      api.emit('error:recovered', {
        attempt: reconnectAttempts,
        elapsedMs: Date.now() - reconnectWindowStart,
      });
      if (superseded()) return;
      api.logger.info('Auto-reconnect succeeded');
      cancelReconnect(true);

      // Respect the paused state: do not blare audio for viewers who had
      // explicitly paused before the outage.
      const wasPaused = api.getState('paused');
      // The reload tore the watchdog down: re-arm it so a stream that comes
      // back and stalls again keeps counting toward the stall ceiling. Armed
      // whether `playing` is true yet or not: nothing counts until the
      // source's first `playing`, and a stalled element never fires another
      if (!wasPaused) startStallWatchdog();
      if (!wasPaused) {
        await resumePlaybackAfterReload(session, 'Auto-reconnect resume');
      } else {
        api.logger.info('Stream reconnected while paused; maintaining pause at live edge');
        // The reload tore down the pause-release timer: a pause that outlasts
        // the reconnect still releases the source
        syncPaused(true);
        onPausedChanged(true);
      }
    } catch {
      // A superseded attempt must not respawn the reconnect loop
      if (session !== loadSession) return;
      api?.logger.warn(`Auto-reconnect attempt ${reconnectAttempts} failed`);
      scheduleReconnectAttempt();
    } finally {
      // An older attempt unwinding must leave a newer one marked as running
      if (attempt_id === reconnectAttemptId) isReconnecting = false;
    }
  };

  /** Cancel a pending native pause release. */
  const clearPauseReleaseTimer = (): void => {
    if (pauseReleaseTimer) {
      clearTimeout(pauseReleaseTimer);
      pauseReleaseTimer = null;
    }
  };

  /**
   * Wait for play intent on the native element.
   *
   * Play intent is any `video.play()`: the UI plays the element directly, so a
   * core event alone would miss most plays. Setting `src` after `play()` runs
   * the load algorithm and rejects the pending play with `AbortError`, and a
   * second `play()` from the element's `play` event runs outside the viewer's
   * tap, where iOS may refuse it. So the hook is an own-property wrapper on the
   * element's `play`: it runs `start` (which sets `src` synchronously), then
   * calls the element's original `play`, so the tap stays the gesture that
   * starts playback.
   *
   * The wrapper removes itself on the first call, from `teardownPipeline()`
   * (so `cleanup()` and `destroy()` restore the element), and a host-supplied
   * element comes back with no own `play` property it did not have.
   *
   * A host wrapper or a captured reference can still call a retired wrapper. It
   * owns nothing once it has run, been removed, or been outlived by its load
   * session or element, even when the host's wrapper keeps it installed: it
   * then only forwards to the `play` it captured, with the caller's receiver
   * and arguments, and returns that result unchanged.
   *
   * When `start` is superseded from inside the call (a listener it notified
   * loaded, switched or destroyed), the captured `play` is not called and the
   * returned promise rejects with `AbortError`, as an interrupted native play
   * does. Whatever replaced the source keeps its own hook and state.
   *
   * @param start - Begins the fetch; runs at most once, inside the play call.
   *        `owned` answers whether this play's work is still the current one
   */
  const armPlayIntent = (start: (owned: () => boolean) => void): void => {
    removePlayHook?.();
    const el = video;
    if (!el) return;
    const session = loadSession;
    const arm = ++playArmId;
    const hadOwnPlay = Object.prototype.hasOwnProperty.call(el, 'play');
    const prior = el.play;
    const owned = (): boolean =>
      api !== null && session === loadSession && el === video && arm === playArmId;

    const remove = (): void => {
      if (removePlayHook === remove) removePlayHook = null;
      // Someone else replaced it since: leave their wrapper alone
      if (el.play !== wrapper) return;
      if (hadOwnPlay) el.play = prior;
      else delete (el as { play?: unknown }).play;
    };
    const wrapper = function (this: unknown, ...args: []): Promise<void> {
      if (removePlayHook !== remove || !owned()) {
        return prior.apply(this as HTMLVideoElement, args);
      }
      remove();
      start(owned);
      if (!owned()) {
        return Promise.reject(
          new DOMException('HLS play cancelled: the source was replaced', 'AbortError')
        );
      }
      return prior.apply(el, args);
    };

    el.play = wrapper;
    removePlayHook = remove;
  };

  /**
   * Begin the network fetch of a native source that was waiting for play
   * intent: the first fetch of a deferred load, or the resume of a released
   * live source. Runs inside the viewer's `play()` call.
   *
   * The first fetch is the load's initial one (initial retry budget, the
   * fatal reported before the rejection, the timeout hand-off to
   * auto-reconnect), which nobody awaits any more, so the rejection is
   * swallowed after it has reported. A resume is a provider reload: the first
   * failure of an outage is reported tagged, the live edge is rejoined on
   * success, and a failure hands off to auto-reconnect.
   *
   * @param src - Source URL
   * @param resume - Whether this resumes a released source
   * @param owned - Whether the caller's work is still current. Asked again
   *        after every call that runs listeners synchronously
   * @param attached - The attachment made at deferral, when there is one
   */
  const beginNativeFetch = (
    src: string,
    resume: boolean,
    owned: () => boolean,
    attached?: NativeAttachment
  ): void => {
    if (!api || !owned() || src !== currentSrc) return;
    const session = loadSession;
    const attachment = attached ?? attachNative(src, resume ? { phase: 'resume', attempt: 1 } : undefined);
    if (!owned()) return;

    if (!resume) {
      fetchNative(src, true, attachment, true).catch(() => {
        // Reported through emitFatalError() or superseded; nobody is waiting
      });
      return;
    }

    api.setState('playbackState', 'loading');
    if (!owned()) return;
    api.setState('buffering', true);
    if (!owned()) return;
    fetchNative(src, false, attachment).then(
      () => {
        if (!api || !owned()) return;
        applyAudioState();
        rejoinNativeLiveEdge();
        api.setState('playbackState', 'ready');
        if (!api || !owned()) return;
        api.setState('buffering', false);
        if (!api || !owned()) return;
        // The fetch tore down the pause-release timer: a viewer who paused
        // while it loaded still gets the release
        if (api.getState('paused')) onPausedChanged(true);
      },
      (error: unknown) => {
        if (session !== loadSession || !api) return;
        const message = error instanceof Error ? error.message : 'Failed to load HLS source';
        const failure: NativeHLSError =
          message === LOAD_TIMEOUT_MESSAGE
            ? buildLoadTimeoutError(0)
            : { type: 'network', details: message, fatal: true };
        if (!canAutoReconnect(failure)) {
          // Nothing will retry this (autoReconnect off): report it for real,
          // or the loading and buffering state set above never comes down
          api.logger.warn('Native live resume failed and auto-reconnect is off', { message });
          // Stop the fetch for real, as a failed initial load does: handlers
          // off first, then `src` away, so a late manifest cannot play behind
          // the error overlay
          teardownPipeline();
          video?.removeAttribute('src');
          video?.load();
          emitFatalError(failure, false, message === LOAD_TIMEOUT_MESSAGE ? LOAD_TIMEOUT_MESSAGE : undefined);
          return;
        }
        api.logger.warn('Native live resume failed; handing off to auto-reconnect', { message });
        maybeScheduleReconnect(failure);
      }
    );
  };

  /**
   * Leave the native element with no source, waiting for play intent.
   *
   * Used by a long live pause (`nativePauseReleaseMs`) and by a reconnect that
   * lands while the viewer is paused and loading is deferred. The handlers go
   * first (the `emptied` and `durationchange` the reset fires reach nobody, so
   * `live`, `duration`, `currentTime` and `paused` keep their values), then
   * `src` is removed and the fetch aborted. A release is not a stall: the
   * stall ceiling is cleared and the watchdog stays off until the next
   * `playing`.
   *
   * @param src - Source URL the next play fetches again
   * @param callerOwns - Whether the caller's work is still current. Asked,
   *        with the element and play arm captured here, after every call that
   *        can run other code synchronously
   * @returns False when the release was superseded; it then wrote nothing
   *          more, so the replacement keeps its timers, phase and play hook
   */
  const releaseNativeSource = (src: string, callerOwns: () => boolean): boolean => {
    const el = video;
    if (!el || !api) return false;
    const arm = playArmId;
    const owned = (): boolean => api !== null && el === video && arm === playArmId && callerOwns();
    teardownPipeline(new Error('HLS load cancelled: native source released'));
    if (!owned()) return false;
    el.removeAttribute('src');
    el.load();
    // A load, switch or destroy can run inside load()
    if (!owned()) return false;
    if (!el.seeking && api.getState('seeking')) {
      api.setState('seeking', false);
      if (!owned()) return false;
    }
    clearStallCeiling();
    stallCountable = false;

    // A source that never loaded is fetched like a first load, not a resume
    const resume = hasPlayedContent;
    nativePhase = resume ? 'released' : 'deferred';
    armPlayIntent((owns) => beginNativeFetch(src, resume, owns));
    return true;
  };

  /**
   * Defer a native source until play intent (`autoStartLoad: false`).
   *
   * Attaches the element handlers and the media-type classifier, writes
   * `preload = 'none'` (also on a host-supplied element), and hooks `play()`.
   * Sets no `src` and starts no `loadTimeoutMs` watchdog, so the returned
   * load is already settled. The only `load()` call is the one that drops a
   * previous source still attached to a reused element.
   *
   * @param src - Source URL
   * @returns A resolved promise, or a rejected one when a listener the attach
   *          notified replaced this load, which then arms nothing
   */
  const deferNativeLoad = (src: string): Promise<void> => {
    const session = loadSession;
    const el = getOrCreateVideo();
    el.preload = 'none';
    // A previous source may still be attached (loaded, then replaced by this
    // one): the caller's cleanup already detached its handlers, so dropping
    // the `src` here keeps it from downloading behind the deferral
    if (el.getAttribute('src') !== null) {
      el.removeAttribute('src');
      el.load();
      if (session !== loadSession || !api) {
        return Promise.reject(new Error('HLS load cancelled'));
      }
    }
    const attachment = attachNative(src);
    if (session !== loadSession || !api) {
      return Promise.reject(new Error('HLS load cancelled'));
    }
    nativePhase = 'deferred';
    armPlayIntent((owned) => beginNativeFetch(src, false, owned, attachment));
    return Promise.resolve();
  };

  /**
   * Start or cancel the native pause release as the viewer pauses and plays.
   *
   * Applies to a loaded native LIVE source only. The timer is a plain
   * `setTimeout`, so a page iOS suspended may release late, which is harmless.
   *
   * @param paused - The new value of the `paused` state key
   */
  const onPausedChanged = (paused: boolean): void => {
    clearPauseReleaseTimer();
    const releaseMs = mergedConfig.nativePauseReleaseMs ?? 0;
    if (!paused || releaseMs <= 0) return;
    if (!isNative || nativePhase !== 'loaded' || !api?.getState('live')) return;

    const session = loadSession;
    pauseReleaseTimer = setTimeout(() => {
      pauseReleaseTimer = null;
      if (session !== loadSession || !isNative || nativePhase !== 'loaded') return;
      if (!api?.getState('paused') || !api.getState('live') || !currentSrc) return;
      api.logger.info('Native live source paused; releasing it', { afterMs: releaseMs });
      // Recorded here, not in releaseNativeSource(): a reconnect releases too,
      // and only this timed release marks the load that resumes it
      pauseResumePending = true;
      releaseNativeSource(currentSrc, () => session === loadSession);
    }, releaseMs);
  };

  // Plugin implementation
  const plugin: IHLSPlugin = {
    id: 'hls-provider',
    name: variant.name,
    version: PKG_VERSION,
    type: 'provider' as PluginType,
    description: variant.description,

    /**
     * Claim a source by its shape: an `.m3u8` path or an mpegurl MIME hint.
     *
     * Deliberately NOT gated on browser support. Support is loadSource()'s
     * question: a browser with neither hls.js (MSE) nor native HLS must fail
     * as HLS, with SOURCE_NOT_SUPPORTED and the probe values, not as core's
     * undiagnosable PROVIDER_NOT_FOUND (Sentry TSP-WEB-2JP).
     *
     * @param src - Source URL
     * @returns Whether this provider owns the source
     */
    canPlay(src: string): boolean {
      // Check file extension (strip query strings and fragments first)
      const url = src.toLowerCase();
      const urlWithoutQuery = url.split('?')[0].split('#')[0];
      if (urlWithoutQuery.endsWith('.m3u8')) return true;

      // Check MIME type hint in URL
      if (url.includes('application/x-mpegurl')) return true;
      if (url.includes('application/vnd.apple.mpegurl')) return true;

      return false;
    },

    async init(pluginApi: IPluginAPI): Promise<void> {
      api = pluginApi;
      api.logger.info(`HLS plugin${variant.logSuffix} initialized`);

      // One classifier for the whole plugin lifetime: its evidence is what
      // carries a confirmed `mediaType` across retries and pipeline handoffs.
      mediaTypeClassifier = createMediaTypeClassifier(api);

      // Setup playback control listeners
      //
      // The `paused` guards are what keep the gate honest: a command that has
      // nothing to do produces no element event, so setting a flag for it would
      // leave it standing and swallow the NEXT transition the viewer caused.
      // (The play guard also prevents recursing when the command was itself
      // triggered by an element event.)
      const unsubPlay = api.on('playback:play', async () => {
        const el = video;
        if (!el) return;
        if (!el.paused) return;
        const session = loadSession;
        // Replaced before the flag is armed, so an older command's failure
        // cannot take back a newer one's
        const command = ++playCommandId;
        try {
          // Armed before the call: `playing` can arrive inside it
          playbackGate.corePlayRequested = true;
          await el.play();
        } catch (e) {
          // By command, not by load session: a provider switch keeps the gate,
          // and a flag left standing would swallow the viewer's next start
          if (command === playCommandId && playbackGate.corePlayRequested) {
            playbackGate.corePlayRequested = false;
          }
          // The failure of a play aimed at a replaced pipeline or element,
          // including a cancelled stale start, is nothing to report
          if (session !== loadSession || el !== video) return;
          const name = (e as { name?: unknown } | null)?.name;
          if (name === 'NotAllowedError') {
            // The autoplay policy, not a fault: the element stays paused and
            // the viewer's own tap works. Tell the bus so analytics can
            // separate "waiting for a tap" from a stream that never started.
            api?.logger.info('Play blocked by the autoplay policy; waiting for the viewer');
            api?.emit('playback:blocked', {
              reason: 'autoplay',
              name: 'NotAllowedError',
            });
          } else {
            api?.logger.warn('Play failed', e);
          }
        }
      });

      const unsubPause = api.on('playback:pause', () => {
        if (!video) return;
        if (video.paused) {
          // Nothing to pause, so no element event follows and arming the
          // dedupe here would swallow the viewer's next real pause. A play
          // command still in flight is the exception: the element has not
          // reported it started yet, so nothing has cancelled it and playback
          // would begin moments after the viewer asked it to stop. Cancel it
          // (an already-paused element fires no `pause` for this, hence no
          // pause flag) and drop the play flag, which would otherwise swallow
          // the `playing` of the next element-driven start.
          if (playbackGate.corePlayRequested) {
            playbackGate.corePlayRequested = false;
            video.pause();
          }
          return;
        }
        playbackGate.corePauseRequested = true;
        playbackGate.corePlayRequested = false;
        video.pause();
      });

      const unsubSeek = api.on('playback:seeking', ({ time }: { time: number }) => {
        if (!video) return;
        if (!Number.isFinite(time)) return;
        providerSeekActive = false;
        // Every seek source ends here (progress bar, keyboard, player.seek(),
        // seekToLive()), so this is the one place the live clamp protects all.
        video.currentTime = safeSeekTarget(time);
      });

      const unsubVolume = api.on('volume:change', ({ volume }: { volume: number }) => {
        if (video) video.volume = volume;
      });

      const unsubMute = api.on('volume:mute', ({ muted }: { muted: boolean }) => {
        if (video) video.muted = muted;
      });

      const unsubRate = api.on('playback:ratechange', ({ rate }: { rate: number }) => {
        if (video) video.playbackRate = rate;
      });

      // Handle quality selection from UI
      const unsubQuality = api.on('quality:select', ({ quality, auto }: { quality: string; auto?: boolean }) => {
        if (!hls || isNative) {
          api?.logger.warn('Quality selection not available');
          return;
        }

        if (auto || quality === 'auto') {
          // Enable auto quality selection
          isAutoQuality = true;
          hls.currentLevel = -1;
          api?.logger.debug('Quality: auto selection enabled');

          // Update state immediately to show "Auto"
          api?.setState('currentQuality', {
            id: 'auto',
            label: 'Auto',
            width: 0,
            height: 0,
            bitrate: 0,
            active: true,
          });
        } else {
          // Find level index by id (e.g., 'level-0', 'level-1')
          isAutoQuality = false;
          const levelIndex = parseInt(quality.replace('level-', ''), 10);
          if (!isNaN(levelIndex) && levelIndex >= 0 && levelIndex < hls.levels.length) {
            hls.nextLevel = levelIndex;
            api?.logger.debug(`Quality: queued switch to level ${levelIndex}`);

            // Show pending state - actual switch happens when chunks load
            const targetLevel = hls.levels[levelIndex];
            if (targetLevel) {
              const label = formatLevel(targetLevel);
              api?.setState('currentQuality', {
                id: `level-${levelIndex}`,
                label: `${label}...`, // Ellipsis indicates switching in progress
                width: targetLevel.width,
                height: targetLevel.height,
                bitrate: targetLevel.bitrate,
                active: false, // Not yet active
              });
            }
          }
        }
      });

      // Handle alternate audio rendition selection from the UI
      const unsubAudioTrack = api.on('track:audio', ({ trackId }: { trackId: string | null }) => {
        if (!hls || isNative) {
          // Native HLS switches renditions through the element's own
          // AudioTrackList, which the browser drives; there is nothing to do.
          api?.logger.warn('Audio track selection not available');
          return;
        }

        const index = audioTrackIndex(trackId);
        const tracks = hls.audioTracks ?? [];

        if (index < 0 || index >= tracks.length) {
          api?.logger.warn('Ignoring unknown audio track selection', { trackId });
          return;
        }

        hls.audioTrack = index;
        api?.logger.debug(`Audio: queued switch to track ${index}`);
      });

      // Reconnect immediately when the browser reports the network is back.
      // A viewer whose wifi dropped should not wait out a 30s backoff after
      // their connection has already returned.
      if (typeof window !== 'undefined') {
        onlineListener = () => {
          const hasActiveReconnect =
            reconnectTimer !== null ||
            reconnectWindowStart > 0 ||
            isReconnecting ||
            (reconnectAttempts > 0 && !reconnectExhausted);

          if (!hasActiveReconnect) {
            return;
          }

          if (reconnectTimer) {
            api?.logger.info('Browser back online, reconnecting immediately');
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
          }
          void attemptReconnect();
        };
        window.addEventListener('online', onlineListener);
      }

      // Re-apply the poster whenever it changes. Without this the element
      // keeps whatever image it was created with, so setPoster(), a playlist
      // track change and a Vue prop change were all invisible to the viewer.
      const unsubPoster = api.subscribeToState((event) => {
        if (event.key === 'poster') applyPoster();
      });

      // Track explicit live classification for the current source
      const unsubLive = api.subscribeToState((event) => {
        if (event.key === 'live') {
          isLiveClassified = true;
          if (isNative && stallWatchdogTimer) {
            if (
              (event.value === true && !watchdogFastPath) ||
              (event.value === false && watchdogFastPath)
            ) {
              const { thresholdMs } = getWatchdogThreshold();
              foldWatchdogGap(thresholdMs);
              stopStallWatchdog();
              startStallWatchdog(true);
            }
          }
        }
      });

      // Register cleanup
      api.onDestroy(() => {
        unsubPlay();
        unsubPause();
        unsubSeek();
        unsubVolume();
        unsubMute();
        unsubRate();
        unsubQuality();
        unsubAudioTrack();
        unsubPoster();
        unsubLive();
      });

      // Stall watchdog: armed by the source's first `playing`, so startup
      // buffering is never a stall, and kept armed until teardown, a new
      // source or a stall hand-off. A pause or a `playing: false` does not
      // stop it: the check freezes the clock while `paused` and counts a
      // resumed-but-buffering element as stalled. Monitors timeupdate
      // advancement and synthesizes a recoverable error if playback stalls
      // without an HLS error event.
      const unsubPlayState = api.subscribeToState((event) => {
        if (event.key === 'playing' && event.value) {
          stallCountable = true;
          playIntentSeen = true;
          startStallWatchdog();
        }
        // Recovery after a stall hand-off: `playing` is still true then, so
        // core publishes no change for it, but the element's `playing` (or
        // `canplay`) clears `waiting`. Startup buffering is not a recovery:
        // nothing counts until the source's first `playing`. A reconnect in
        // progress re-arms itself.
        if (
          event.key === 'waiting' &&
          !event.value &&
          stallCountable &&
          !isReconnecting &&
          !reconnectTimer
        ) {
          startStallWatchdog();
        }
        if (event.key === 'paused') {
          // Paused time is excluded from the stall clocks
          syncPaused(Boolean(event.value));
          if (!event.value) playIntentSeen = true;
          // Native pause policy: a long live pause releases the source
          onPausedChanged(Boolean(event.value));
        }
      });
      api.onDestroy(unsubPlayState);
    },

    async destroy(): Promise<void> {
      api?.logger.info(`HLS plugin${variant.logSuffix} destroying`);
      // Supersede any in-flight load or reconnect continuation
      loadSession++;
      cancelReconnect();
      if (onlineListener && typeof window !== 'undefined') {
        window.removeEventListener('online', onlineListener);
        onlineListener = null;
      }
      const reason = new Error('HLS load cancelled: player destroyed');
      releaseUserLoad(reason);
      cleanup(reason);

      // After cleanup(), so a teardown-time event on the element cannot
      // classify anything on the way out.
      mediaTypeClassifier?.destroy();
      mediaTypeClassifier = null;

      if (video?.parentNode) {
        video.parentNode.removeChild(video);
      }
      video = null;
      api = null;
    },

    async loadSource(src: string): Promise<void> {
      if (!api) throw new Error('Plugin not initialized');

      api.logger.info(`Loading HLS source${variant.logSuffix}`, { src: sanitizeUrl(src) });

      // A user-initiated load supersedes any in-flight load or auto-reconnect
      const session = ++loadSession;
      cancelReconnect();
      hasPlayedContent = false;
      playIntentSeen = false;
      isLiveClassified = false;
      api.setState('live', false);

      // Cleanup previous source (also settles a pending load promise). The
      // previous user load is settled first, whatever its pipeline is doing.
      const superseded = new Error('HLS load cancelled: superseded by a new load');
      releaseUserLoad(superseded);
      cleanup(superseded);
      currentSrc = src;

      // A new source is a new playback session: no command aimed at the old
      // one may dedupe an event belonging to this one. Both flags are armed
      // before the element is touched and consumed by the element event that
      // follows, and that event cannot arrive once the source is abandoned -
      // the handlers are detached, and on the hls.js path re-attachment waits
      // behind the loader import. A `pause()` a playlist issues just before
      // advancing therefore left `corePauseRequested` standing, and it
      // swallowed the viewer's first real pause on the new item.
      //
      // Deliberately not part of cleanup(): switchToNative() and
      // switchToHlsJs() call it for the SAME source and re-attach their
      // handlers in the same task, so a command spanning that handoff must
      // still be deduped exactly once - the reason the gate outlives a
      // pipeline in the first place.
      playbackGate.corePlayRequested = false;
      playbackGate.corePauseRequested = false;

      // Before the load, not after: the poster is what the viewer looks at
      // while the next source is fetched, and on a reused element it is still
      // showing the previous item's art until this runs.
      applyPoster();

      // Update state
      api.setState('playbackState', 'loading');
      if (session !== loadSession || !api) throw new Error('HLS load cancelled');
      api.setState('buffering', true);
      if (session !== loadSession || !api) throw new Error('HLS load cancelled');

      // Force native HLS when AirPlay is active (required for wireless playback)
      const useAirPlayNative = Boolean(api.getState('airplayActive')) && loader.supportsNativeHLS();
      const useHlsJs = !useAirPlayNative && loader.isHlsJsSupported();
      const useNativeFallback = !useAirPlayNative && !useHlsJs && loader.supportsNativeHLS();

      if (!useAirPlayNative && !useHlsJs && !useNativeFallback) {
        const probes = loader.describeSupport();
        const message = `HLS playback not supported in this browser (${summarizeSupport(probes)})`;

        // Reported the way emitReconnectExhausted() reports: core's load()
        // catch sees `error` already set and only logs, so the code stays
        // SOURCE_NOT_SUPPORTED. The summary is in the message because hosts
        // that log only code and message (tsp-web) would otherwise drop it.
        api.setState('playbackState', 'error');
        api.setState('buffering', false);
        api.emit('error', {
          code: ErrorCode.SOURCE_NOT_SUPPORTED,
          message,
          fatal: true,
          timestamp: Date.now(),
          context: { probes },
        });
        throw new Error(message);
      }

      // Open the user-load ticket before attaching any pipeline, so a
      // synchronous provider switch inside the attach takes it over rather than
      // running with no pending user load.
      const { ticket, promise } = beginUserLoad(session);

      let load: Promise<void>;
      if (useAirPlayNative) {
        api.logger.info('Using native HLS (AirPlay active)');
        load = mergedConfig.autoStartLoad === false ? deferNativeLoad(src) : loadNative(src, true);
      } else if (useHlsJs) {
        api.logger.info(`Using ${variant.engineLabel} for HLS playback`);
        load = loadWithHlsJs(src);
      } else {
        api.logger.info('Using native HLS playback (hls.js not supported)');
        load = mergedConfig.autoStartLoad === false ? deferNativeLoad(src) : loadNative(src, true);
      }

      trackUserLoad(ticket, session, load);

      // A provider switch during the load takes it over rather than failing
      // it. Ownership is checked again right here, after the await: a new
      // load or a destroy between the load settling and this continuation
      // must not get this load's audio state and `ready`.
      const owner = await promise;
      if (owner === null || owner !== loadSession || !api) return;

      // Before autoplay, for muted autoplay to work
      applyAudioState();

      api.setState('playbackState', 'ready');
      if (owner !== loadSession || !api) return;
      api.setState('buffering', false);
    },

    getCurrentLevel(): number {
      if (isNative || !hls) return -1;
      return hls.currentLevel;
    },

    setLevel(index: number): void {
      if (isNative || !hls) {
        api?.logger.warn('Quality selection not available in native HLS mode');
        return;
      }
      hls.currentLevel = index;
    },

    getLevels(): HLSQualityLevel[] {
      if (isNative || !hls) return [];
      return mapLevels(hls.levels, hls.currentLevel);
    },

    getHlsInstance(): HlsInstance | null {
      return hls;
    },

    isNativeHLS(): boolean {
      return isNative;
    },

    /**
     * Report the live state of the stream.
     *
     * `latency` and `targetLatency` come from hls.js on the MSE path, where
     * they are measured against `EXT-X-PROGRAM-DATE-TIME` drift when the
     * manifest carries it. On the native path there is no latency API, so both
     * are approximations: latency is the distance to `seekable.end`, and the
     * target is whatever an earlier hls.js session on this source measured
     * (an AirPlay handoff) before it falls back to 3 seconds. Parking a viewer
     * of a 2-second-target stream 3 seconds back was the previous behaviour,
     * and it is a full target latency of drift.
     *
     * @returns Live info, or null for VOD and before a pipeline exists
     */
    getLiveInfo(): HLSLiveInfo | null {
      const live = api?.getState('live') || false;
      if (!live) return null;

      const metrics = readLiveMetrics();

      if (isNative) {
        const targetLatency = metrics?.targetLatency ?? DEFAULT_TARGET_LATENCY;

        return {
          isLive: true,
          latency: metrics?.latency ?? 0,
          targetLatency,
          drift: 0,
          liveSyncPosition: computeLiveSyncPosition(metrics, targetLatency),
          lowLatency: metrics?.lowLatency ?? false,
        };
      }

      if (!hls) return null;

      const targetLatency = hls.targetLatency || metrics?.targetLatency || DEFAULT_TARGET_LATENCY;

      return {
        isLive: true,
        latency: hls.latency || 0,
        targetLatency,
        drift: hls.drift || 0,
        liveSyncPosition: computeLiveSyncPosition(metrics, targetLatency),
        lowLatency: metrics?.lowLatency ?? false,
      };
    },

    /**
     * Switch from hls.js to native HLS playback.
     * Used for AirPlay compatibility in Safari.
     * Preserves current playback position.
     *
     * A user `loadSource()` still pending when the switch starts is taken
     * over, not failed: it resolves once this switch's native load does.
     *
     * @returns Resolves once the native pipeline has loaded the source
     * @throws Error when the native load fails or is superseded
     */
    async switchToNative(): Promise<void> {
      if (isNative) {
        api?.logger.debug('Already using native HLS');
        return;
      }

      if (!loader.supportsNativeHLS()) {
        api?.logger.warn('Native HLS not supported in this browser');
        return;
      }

      if (!currentSrc) {
        api?.logger.warn('No source loaded');
        return;
      }

      api?.logger.info('Switching to native HLS for AirPlay');

      // Save current state. The target latency goes with it: the switch keeps
      // the SAME source, and its hold-back is the only thing that lets the
      // native branch measure against the stream's real target instead of the
      // 3s default. cleanup() clears it along with the rest of the pipeline.
      const wasPlaying = api?.getState('playing') || false;
      const currentTime = video?.currentTime || 0;
      const savedSrc = currentSrc;
      const savedTargetLatency = lastKnownTargetLatency;

      // Cleanup hls.js; the switch is a new session. cancelReconnect() first:
      // cleanup() leaves the reconnect timer armed, and a reconnect scheduled
      // against the old pipeline would fire into the newly switched one,
      // tearing down a healthy player and seeking it to a stale position.
      // A user load still waiting on its pipeline is taken over (see
      // takeOverUserLoad()), so the native load below is its initial load
      const takes_over = pendingUserLoad !== null;
      const session = ++loadSession;
      cancelReconnect();
      cleanup(new Error('HLS load cancelled: switching to native HLS'));

      // Same source, different pipeline: cleanup() drops the source identity,
      // so put it back before anything can read it. Left null, the switch back
      // that AirPlay asks for on disconnect bailed with 'No source loaded' and
      // stranded the viewer on native HLS, and auto-reconnect stayed disabled
      // for the rest of the session.
      currentSrc = savedSrc;
      lastKnownTargetLatency = savedTargetLatency;

      // Load with native HLS. A viewer who has not asked to play yet on a page
      // that defers loading gets a deferred native source too: the switch must
      // not start the download the deferral exists to prevent
      // A viewer who has played (then paused) has already asked for the
      // stream: loading as before, at the saved position, is what they expect
      const deferred =
        mergedConfig.autoStartLoad === false &&
        !wasPlaying &&
        !playIntentSeen &&
        api?.getState('paused') !== false;
      const load = deferred
        ? deferNativeLoad(savedSrc)
        : loadNative(
            savedSrc,
            takes_over,
            takes_over ? undefined : { phase: 'switch', attempt: 1 }
          );
      // Not when a listener the attach notified has already superseded this
      // switch: a pending user load would then be the replacement's
      if (session === loadSession) takeOverUserLoad(session, load);
      await load;

      // Superseded mid-switch by a newer load or destroy
      if (session !== loadSession) return;

      // Restore position
      if (!deferred && video && currentTime > 0) {
        video.currentTime = currentTime;
      }

      // The load tore down the pause-release timer, and a viewer who is still
      // paused (played, then paused) never changes `paused` again
      if (!deferred && api?.getState('paused')) onPausedChanged(true);

      // Resume if was playing
      if (wasPlaying && video) {
        stallCountable = true;
        startStallWatchdog();
        await resumePlaybackAfterReload(session, 'Switch to native resume');
      }

      api?.logger.info('Switched to native HLS');
    },

    /**
     * Switch from native HLS back to hls.js.
     * Restores quality control after AirPlay session ends.
     *
     * A user `loadSource()` still pending when the switch starts is taken
     * over, not failed: it resolves once this switch's hls.js load does.
     *
     * @returns Resolves once hls.js has parsed the manifest
     * @throws Error when the hls.js load fails or is superseded
     */
    async switchToHlsJs(): Promise<void> {
      if (!isNative) {
        api?.logger.debug('Already using hls.js');
        return;
      }

      if (!loader.isHlsJsSupported()) {
        api?.logger.warn('hls.js not supported in this browser');
        return;
      }

      if (!currentSrc) {
        api?.logger.warn('No source loaded');
        return;
      }

      api?.logger.info('Switching back to hls.js');

      // Save current state - see switchToNative() for the target latency
      const wasPlaying = api?.getState('playing') || false;
      const currentTime = video?.currentTime || 0;
      const savedSrc = currentSrc;
      const savedTargetLatency = lastKnownTargetLatency;

      // Cleanup native; the switch is a new session. cancelReconnect() first —
      // see switchToNative().
      const session = ++loadSession;
      cancelReconnect();
      cleanup(new Error('HLS load cancelled: switching to hls.js'));

      // Same source, different pipeline - see switchToNative().
      currentSrc = savedSrc;
      lastKnownTargetLatency = savedTargetLatency;

      // Load with hls.js
      const load = loadWithHlsJs(savedSrc);
      if (session === loadSession) takeOverUserLoad(session, load);
      await load;

      // Superseded mid-switch by a newer load or destroy
      if (session !== loadSession) return;

      // Restore position
      if (video && currentTime > 0) {
        video.currentTime = currentTime;
      }

      // Resume if was playing
      if (wasPlaying && video) {
        stallCountable = true;
        startStallWatchdog();
        await resumePlaybackAfterReload(session, 'Switch to hls.js resume');
      }

      api?.logger.info('Switched to hls.js');
    },

    /**
     * Start of the last playlist hls.js loaded, live or ended.
     *
     * Kept after EXT-X-ENDLIST, when `live` and `seekableRange` are cleared,
     * so Replay can restart a finished sliding window at its first segment
     * rather than at the MSE range start (0). Forgotten with the source.
     *
     * @returns The window start in seconds, or null on native HLS and before
     *          any playlist loaded
     */
    getPlaylistStart(): number | null {
      if (isNative) return null;
      return lastPlaylistStart;
    },

    getDiagnostics(): HLSDiagnostics {
      const engine = isNative ? 'native' : (hls ? 'hls.js' : null);
      let selectedLevel: number | null = null;
      let levelDetails: { bitrate?: number; width?: number; height?: number } | null = null;

      if (hls && typeof hls.currentLevel === 'number') {
        selectedLevel = hls.currentLevel;
        if (hls.levels && selectedLevel >= 0 && hls.levels[selectedLevel]) {
          const lvl = hls.levels[selectedLevel];
          levelDetails = {};
          if (typeof lvl.bitrate === 'number' && Number.isFinite(lvl.bitrate)) levelDetails.bitrate = lvl.bitrate;
          if (typeof lvl.width === 'number' && Number.isFinite(lvl.width)) levelDetails.width = lvl.width;
          if (typeof lvl.height === 'number' && Number.isFinite(lvl.height)) levelDetails.height = lvl.height;
        }
      }

      let bandwidthEstimate: number | null = null;
      if (hls && typeof hls.bandwidthEstimate === 'number' && Number.isFinite(hls.bandwidthEstimate)) {
        bandwidthEstimate = Math.round(hls.bandwidthEstimate);
      } else if (api) {
        const bw = api.getState('bandwidth');
        if (typeof bw === 'number' && Number.isFinite(bw) && bw > 0) {
          bandwidthEstimate = Math.round(bw);
        }
      }

      const live = api ? Boolean(api.getState('live')) : false;
      const lowLatency = api ? Boolean(api.getState('lowLatencyMode')) : false;

      const extractRanges = (timeRanges: TimeRanges | null): Array<{ start: number; end: number }> => {
        if (!timeRanges) return [];
        const ranges: Array<{ start: number; end: number }> = [];
        const count = Math.min(timeRanges.length, 32);
        for (let i = 0; i < count; i++) {
          try {
            const start = timeRanges.start(i);
            const end = timeRanges.end(i);
            if (Number.isFinite(start) && Number.isFinite(end)) {
              ranges.push({ start, end });
            }
          } catch {
            // Detached buffer / state error
          }
        }
        return ranges;
      };

      const currentVideo = video ?? (api?.container?.querySelector('video') as HTMLVideoElement | null);

      return {
        engine,
        selectedLevel,
        quality: levelDetails,
        bandwidthEstimate,
        live,
        lowLatency,
        retryCount: (networkRetryCount || 0) + (mediaRetryCount || 0),
        networkRetryCount: networkRetryCount || 0,
        mediaRetryCount: mediaRetryCount || 0,
        reconnectAttempts: Math.max(reconnectAttempts || 0, stallReconnectAttempts || 0),
        isReconnecting: Boolean(isReconnecting),
        readyState: currentVideo ? currentVideo.readyState : null,
        networkState: currentVideo ? currentVideo.networkState : null,
        buffered: extractRanges(currentVideo ? currentVideo.buffered : null),
        seekable: extractRanges(currentVideo ? currentVideo.seekable : null),
      };
    },
  };

  return plugin;
}
