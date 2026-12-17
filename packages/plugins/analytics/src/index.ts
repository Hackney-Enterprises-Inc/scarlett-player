/**
 * Analytics Plugin for Scarlett Player
 *
 * Collects Quality of Experience (QoE) metrics and engagement data.
 * Designed for live event monitoring and viewer analytics.
 *
 * Features:
 * - QoE metrics (startup time, rebuffering, errors)
 * - Engagement tracking (watch time, pause/seek behavior)
 * - Quality tracking (bitrate changes, quality levels)
 * - Custom event tracking
 * - Automatic heartbeat reporting
 * - Persistent viewer identification
 */

import {
  ErrorCode,
  type IPluginAPI,
  type PlayerEventMap,
  type QualityLevel,
  type StateChangeEvent,
} from '@scarlett-player/core';
import type {
  AnalyticsConfig,
  ViewSession,
  BitrateChange,
  ErrorEvent,
  BeaconPayload,
  AnalyticsPluginInstance,
  AnalyticsEventType,
  StartState,
  AnalyticsVideo,
  AnalyticsDiagnosticsSnapshot,
  AnalyticsMetricsSnapshot,
  AnalyticsQoESnapshot,
  ErrorCategory,
  AnalyticsDiagnosticsPlaybackState,
  AnalyticsDiagnosticError,
} from './types';
import {
  generateId,
  getSessionId,
  getAnonymousViewerId,
  getBrowserInfo,
  getOSInfo,
  getDeviceType,
  getScreenSize,
  getPlayerSize,
  getConnectionType,
  calculateQoEScore,
  QOE_VERSION,
  createLatencySampler,
  finitePercent,
  isDevelopment,
} from './helpers';
import { createTransport } from './transport';
import { createStallProgress, PROGRESS_SAMPLE_MS } from './stall-progress';
import { createSeekEmissionWindow } from './seek-window';
import { privacyOptOut } from './privacy';
import { pageContext } from './context';
import { classifyError, errorDetail, safeErrorMessage, sourceHost } from './errors';
import { PKG_VERSION } from './version';

/** Error codes the diagnostics snapshot may export (core's ErrorCode values). */
const KNOWN_ERROR_CODES: ReadonlySet<string> = new Set(Object.values(ErrorCode) as string[]);

/** Error categories the diagnostics snapshot may export. */
const KNOWN_ERROR_CATEGORIES: ReadonlySet<string> = new Set<ErrorCategory>([
  'access',
  'network',
  'media',
  'source',
  'playback',
  'player',
  'unknown',
]);

/**
 * Whether a value is a plain object usable as the providers map: not null,
 * an array, a promise/thenable, or a class instance.
 *
 * @param value - Value returned by the API's getProviderDiagnostics
 * @returns True for a plain object (Object.prototype or null prototype)
 */
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  if (typeof (value as { then?: unknown }).then === 'function') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// Re-export types
export type {
  AnalyticsConfig,
  ViewSession,
  BitrateChange,
  ErrorEvent,
  BeaconPayload,
  IAnalyticsPlugin,
  AnalyticsPluginInstance,
  AnalyticsEventType,
  StartState,
  AnalyticsVideo,
  AnalyticsDiagnosticsSnapshot,
  AnalyticsMetricsSnapshot,
  AnalyticsQoESnapshot,
} from './types';

/**
 * Version this plugin reports, both as its descriptor `version` and as the
 * `playerVersion` on every beacon.
 *
 * It was the literal '0.1.0' while the package published at 1.7.0 (measured
 * 2026-09-02), so every beacon in the analytics store carries a version string
 * that never matched a release. It now comes from the package's own
 * package.json through the build-time define in tsup.config.ts.
 */
const PLUGIN_VERSION = PKG_VERSION;
const PLUGIN_NAME = 'scarlett-player';

/**
 * Most `trackEvent()` calls kept while the plugin has not been initialised.
 * Past it the oldest queued event is dropped, so the newest taps survive.
 */
export const MAX_PRE_INIT_EVENTS = 50;

/** How long a view may go without playing before it ends (ms): 30 minutes. */
const DEFAULT_IDLE_TIMEOUT = 30 * 60 * 1000;

/**
 * The fixed emission window for player-requested `seeking` beacons, in ms
 * (HEI-SCARLETT-42): at most one beacon per window after the leading send.
 * An internal policy constant, not a configuration switch.
 */
const SEEK_EMISSION_INTERVAL_MS = 1000;

/** Minimum allowed heartbeat interval (ms) to prevent beacon storms. */
const MIN_HEARTBEAT_INTERVAL_MS = 1000;

/** Default heartbeat interval (ms) used when unconfigured or invalid. */
const DEFAULT_HEARTBEAT_INTERVAL_MS = 10000;

/** Minimum interval (ms) between visibility-hide heartbeats in the same view. */
const HIDE_HEARTBEAT_DEBOUNCE_MS = 5000;

/**
 * Clamp `heartbeatInterval` to at least 1000ms, falling back to 10000ms for
 * missing, non-finite, or non-positive values.
 */
function resolveHeartbeatInterval(raw: number | undefined): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return DEFAULT_HEARTBEAT_INTERVAL_MS;
  }
  return Math.max(MIN_HEARTBEAT_INTERVAL_MS, raw);
}

/**
 * Default analytics configuration.
 */
const DEFAULT_CONFIG: Partial<AnalyticsConfig> = {
  heartbeatInterval: 10000,
  rebufferGraceMs: 250,
  idleTimeout: DEFAULT_IDLE_TIMEOUT,
  errorSampleRate: 1.0,
  disableInDev: false,
};

/**
 * Create an Analytics Plugin instance.
 *
 * @param config - Plugin configuration
 * @returns Analytics Plugin instance
 *
 * @example
 * ```ts
 * import { createAnalyticsPlugin } from '@scarlett-player/analytics';
 *
 * const player = await createPlayer({
 *   container: '#player',
 *   src: 'video.m3u8',
 *   plugins: [
 *     hlsPlugin(),
 *     createAnalyticsPlugin({
 *       beaconUrl: 'https://api.example.com/analytics',
 *       videoId: 'event-123',
 *       videoTitle: 'Live Event',
 *       isLive: true,
 *       viewerId: user?.id,
 *       viewerPlan: 'ppv',
 *     }),
 *     uiPlugin(),
 *   ],
 * });
 * ```
 */
export function createAnalyticsPlugin(
  config: AnalyticsConfig
): AnalyticsPluginInstance {
  // Validate required config
  if (!config.beaconUrl) {
    throw new Error('Analytics plugin requires beaconUrl');
  }
  if (!config.videoId) {
    throw new Error('Analytics plugin requires videoId');
  }

  // Merge with defaults
  const mergedConfig = { ...DEFAULT_CONFIG, ...config } as AnalyticsConfig;
  let nextAnonymous = mergedConfig.anonymous === true;
  const rebufferGraceMs = typeof mergedConfig.rebufferGraceMs === 'number'
    && Number.isFinite(mergedConfig.rebufferGraceMs) && mergedConfig.rebufferGraceMs >= 0
    ? mergedConfig.rebufferGraceMs
    : 250;
  const idleTimeout = typeof mergedConfig.idleTimeout === 'number'
    && Number.isFinite(mergedConfig.idleTimeout) && mergedConfig.idleTimeout >= 0
    ? mergedConfig.idleTimeout
    : DEFAULT_IDLE_TIMEOUT;

  // The configured video: the first view's, and the one a playlist track
  // without its own `videoId` reports.
  const configuredVideo: AnalyticsVideo = {
    videoId: mergedConfig.videoId,
    videoTitle: mergedConfig.videoTitle,
    isLive: mergedConfig.isLive,
  };

  // The video the current view is about. Replaced by setVideo() or a playlist
  // track loading, each of which starts a new view.
  let video: AnalyticsVideo = { ...configuredVideo };

  // Plugin state
  let api: IPluginAPI | null = null;
  // Unassigned until init() opens the first view; hasSession says whether it is
  let session!: ViewSession;
  let hasSession = false;
  // trackEvent() calls made before init(), sent on the first view (bounded by
  // MAX_PRE_INIT_EVENTS, cleared by destroy())
  let preInitEvents: Array<{ name: string; data: Record<string, unknown>; queuedAt: number }> = [];
  let heartbeatTimer: NodeJS.Timeout | null = null;
  // When watch/play time was last accrued (see accrueTime)
  let lastHeartbeatTime = 0;
  // When the view was last seen playing, or its start (see onHeartbeatTick)
  let lastPlayingAt = 0;
  // The player's `playing` state key as of the last accrual. `playbackState`
  // alone says playing from a core play request that has not reached a frame,
  // and after a load() that stopped playback with no pause event.
  let statePlaying = false;
  // Only idle ends may reopen on a passive signal, without a new play request
  // (a new source's load reopens any closed view, see onStateChange).
  let idleEnded = false;
  // The last position and duration seen with a duration, so a view whose
  // state was already reset by a load() still reports how far it got (see
  // onTimeUpdate)
  let lastKnownCurrentTime = 0;
  let lastKnownDuration = 0;
  let isRebuffering = false;
  let rebufferStartTime: number | null = null;
  let waitingSince: number | null = null;
  let graceTimer: ReturnType<typeof setTimeout> | null = null;
  // The provider auto-reconnect outage open in this view, from its first
  // `error:reconnecting`, and whether its long-outage beacon went (see
  // onReconnecting). Reset with every view, so nothing crosses a view end.
  let outageStartedAt: number | null = null;
  let outageLongSent = false;
  // Bus seeks precede asynchronous element events. Keep one echo per request,
  // expiring the batch so a coalesced/missing echo cannot hide a later seek.
  let pendingEchoes = 0;
  let lastBusSeekAt = 0;
  // Player-requested seeking beacons are bounded by one fixed per-view
  // emission window (HEI-SCARLETT-42). Raw accounting stays in onSeeking: every
  // request still counts in seekCount, reserves its echo, marks live seeks and
  // cancels pending waiting, beacon or not. The callbacks read the CURRENT
  // session at emission, so a trailing beacon carries the cumulative
  // seekCount, intervening element bursts included. The guards keep a stray
  // callback from emitting into a closed or replaced view.
  const seekWindow = createSeekEmissionWindow({
    intervalMs: SEEK_EMISSION_INTERVAL_MS,
    emit: (seekTo) => {
      if (!api || session.viewEnd !== null) return;
      sendBeacon('seeking', { seekCount: session.seekCount, seekSource: 'player', seekTo });
    },
    emitUnload: (seekTo) => {
      if (!api || session.viewEnd !== null) return;
      sendUnloadBeacon('seeking', { seekCount: session.seekCount, seekSource: 'player', seekTo });
    },
  });
  // Element seek bursts (see onStateChange): when the last non-echo element
  // seek happened, and how many element seeking beacons this view has sent.
  let lastElementSeekAt: number | null = null;
  let elementSeekBeacons = 0;
  let pauseStartTime: number | null = null;
  // A pause near the end of the media, held until it is known whether
  // `ended` follows it (see onPause)
  let pendingPause: {
    time: number;
    currentTime: number;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;
  // A play request is waiting for its first frame (see onPlayRequest)
  let playRequestPending = false;
  let playRequestPosition = 0;
  let frameConfirmationArmed = false;
  let frameConfirmationGeneration = 0;
  let pendingFrame: { video: HTMLVideoElement; handle: number | null; onTimeUpdate: () => void } | null = null;
  // A playlist track that has not been loaded yet (see onPlaylistChange)
  let pendingTrack: { trackId: string; src: string | null; video: AnalyticsVideo } | null = null;
  // The playlist track the current view is about, null outside a playlist
  let currentTrackId: string | null = null;
  // The last source written, by `sourceKey`. A load of another source on a
  // closed view opens the next view (HEI-52); a provider re-writing the same
  // src (hls.js manifest parsed, WHEP recovery) never does. Cleared on unload.
  let lastSourceKey: string | null = null;
  let cleanupFns: Array<() => void> = [];
  // Live latency, accumulated at constant memory across the whole session.
  // Reset alongside the session so a second view does not inherit the first
  // one's readings.
  let latencySampler = createLatencySampler();
  // Whether latency readings are delivery latency: 'edge' samples them,
  // 'awaiting' waits for the first reading after a seek on a live view, and
  // 'dvr' (behind the edge after a seek) counts play time as dvrTime instead
  // (see onLiveLatency)
  let liveMode: 'edge' | 'awaiting' | 'dvr' = 'edge';
  // Finish a reading once its edge flag lands, or before the next reading.
  let pendingLiveReading: (() => void) | null = null;
  let lastHideHeartbeatAt: number | null = null;
  /**
   * Build a fresh transport for one lifecycle. A transport's `destroy()` is
   * permanent, so every `init()` replaces the instance instead of reusing a
   * silenced one (HEI-SCARLETT-120).
   * @returns A new transport over the merged config, debug logger, and privacy check.
   */
  function createPluginTransport(): ReturnType<typeof createTransport> {
    return createTransport(mergedConfig, { debug: (...args) => api?.logger.debug(...args) }, () => privacyOptOut(mergedConfig.respectDoNotTrack));
  }
  let transport = createPluginTransport();
  let viewContext: Record<string, string | number> = {};
  // Only retain interval totals, never fragment data or signed segment URLs.
  let segmentCount = 0;
  let segmentBytes = 0;
  let segmentDurationMs = 0;
  let segmentMaxMs = 0;
  let segmentErrors = 0;
  let mainBytes = 0;
  let mainDurationMs = 0;
  let frameTotalsKnown = false;
  let decodedFramesTotal = 0;
  let droppedFramesTotal = 0;
  let progressTimer: ReturnType<typeof setInterval> | null = null;
  let progressRebuffer = false;
  let progressPlayCredit = 0;
  let progressDvrCredit = 0;
  const stallProgress = createStallProgress({
    now: () => Date.now(),
    position: () => api?.container.querySelector('video')?.currentTime ?? null,
    onProgress: () => {
      accrueTime();
      progressPlayCredit = session.playTime;
      progressDvrCredit = session.dvrTime;
    },
    onStall: (startedAt) => {
      accrueTime();
      // Sampling confirms the preceding frozen interval retrospectively. Remove
      // its credited play/DVR time, even if heartbeats accrued it meanwhile.
      session.playTime = progressPlayCredit;
      session.dvrTime = progressDvrCredit;
      lastPlayingAt = startedAt;
      progressRebuffer = true;
      openRebuffer(startedAt, 'progress');
    },
    onResume: () => closeRebuffer(true),
  });
  let frameBaseline: { video: HTMLVideoElement; decoded: number; dropped: number } | null = null;

  /**
   * Play and DVR credit safe to put on a beacon. While the element has not
   * advanced since the last sample, the time since that advance may yet be
   * confirmed as a progress stall and removed, so only the credit at the
   * last advance is reported. Sent cumulative counters therefore never go
   * down, and a later stall backdated to that advance never overlaps
   * reported play time.
   * @returns The play and DVR time to report
   */
  function reportedCredit(): { playTime: number; dvrTime: number } {
    if (progressTimer !== null && stallProgress.holding()) {
      return { playTime: progressPlayCredit, dvrTime: progressDvrCredit };
    }
    return { playTime: session.playTime, dvrTime: session.dvrTime };
  }

  /** Stop sampling and discard its baseline at a lifecycle boundary. */
  function stopStallProgress(): void {
    if (progressTimer !== null) clearInterval(progressTimer);
    progressTimer = null;
    stallProgress.reset();
  }

  /**
   * Sample only confirmed, visible playback. Keep a progress episode sampled
   * while open so its next actual advance can close it, even without playing.
   */
  function syncStallProgress(): void {
    const eligible = api && session.viewEnd === null && session.firstFrameTime !== null
      && statePlaying && session.playbackState === 'playing' && !api.getState('paused')
      && !api.getState('seeking') && !api.getState('ended') && !document.hidden
      && api.getState('playbackRate') > 0 && waitingSince === null
      // A Chromecast receiver plays while the local element stays paused
      && api.getState('chromecastActive') !== true
      && (!isRebuffering || progressRebuffer) && api.container.querySelector('video');
    if (!eligible) { stopStallProgress(); return; }
    if (progressTimer !== null) return;
    stallProgress.reset(progressRebuffer);
    stallProgress.sample();
    progressTimer = setInterval(() => {
      syncStallProgress();
      if (progressTimer !== null) stallProgress.sample();
    }, PROGRESS_SAMPLE_MS);
  }

  /** Record a measured fragment; failed requests and alternate renditions count too. */
  function onSegment(segment: PlayerEventMap['media:segment']): void {
    if (session.viewEnd !== null || !segment ||
      !Number.isFinite(segment.bytes) || segment.bytes < 0 ||
      !Number.isFinite(segment.durationMs) || segment.durationMs < 0 ||
      (segment.kind !== 'main' && segment.kind !== 'audio' && segment.kind !== 'subtitle')) return;
    segmentCount++;
    segmentBytes += segment.bytes;
    segmentDurationMs += segment.durationMs;
    segmentMaxMs = Math.max(segmentMaxMs, segment.durationMs);
    if (segment.ok === false) segmentErrors++;
    if (segment.kind === 'main') {
      mainBytes += segment.bytes;
      mainDurationMs += segment.durationMs;
    }
  }

  /** Take and clear the measured fragment interval, omitting unavailable throughput. */
  function segmentSummary(): Record<string, number> {
    if (segmentCount === 0) return {};
    const result = {
      segmentCount, segmentBytes,
      segmentLoadAvgMs: segmentDurationMs / segmentCount,
      segmentLoadMaxMs: segmentMaxMs,
      segmentErrors,
      ...(mainDurationMs > 0 ? { segmentThroughputBps: mainBytes * 8 * 1000 / mainDurationMs } : {}),
    };
    resetSegments();
    return result;
  }

  /** Reset interval totals when starting a new view. */
  function resetSegments(): void {
    segmentCount = segmentBytes = segmentDurationMs = segmentMaxMs = segmentErrors = 0;
    mainBytes = mainDurationMs = 0;
  }

  /** Read the current video's counters, when it has the standard playback-quality API. */
  function readFrames(): { video: HTMLVideoElement; decoded: number; dropped: number } | null {
    const video = api?.container.querySelector('video');
    return video ? readFramesOf(video) : null;
  }

  /**
   * Read one element's playback-quality counters; a detached element still answers.
   * @param video - The element to read
   * @returns Valid counters, or null when unavailable
   */
  function readFramesOf(video: HTMLVideoElement): { video: HTMLVideoElement; decoded: number; dropped: number } | null {
    if (typeof video.getVideoPlaybackQuality !== 'function') return null;
    try {
      const quality = video.getVideoPlaybackQuality();
      const decoded = quality?.totalVideoFrames;
      const dropped = quality?.droppedVideoFrames;
      if (!Number.isFinite(decoded) || decoded < 0 || !Number.isFinite(dropped) || dropped < 0) return null;
      return { video, decoded, dropped };
    } catch {
      return null;
    }
  }

  /**
   * Rebaseline the frame counters. Mid-view (a source re-write) the frames
   * since the previous baseline are folded into the view totals first.
   * @param settle - False at a view boundary, whose pending frames belong to
   *   the view that already ended
   */
  function resetFrames(settle = true): void {
    const current = readFrames();
    if (settle) settleFrames(current);
    frameBaseline = current;
    if (current) frameTotalsKnown = true;
  }

  /**
   * Add the frames counted since the baseline to the view totals.
   *
   * The same element with counters at or above the baseline gives a delta.
   * Counters that went down restarted (a reload), so everything they now
   * hold is this view's. A replaced or removed element first settles what it
   * decoded since the baseline, then the new element counts from zero. With
   * no baseline the first reading is a baseline only.
   *
   * @param current - The current element's reading, or null
   * @returns The same-element delta, or null when there is none to report
   */
  function settleFrames(current: { video: HTMLVideoElement; decoded: number; dropped: number } | null): { decoded: number; dropped: number } | null {
    const previous = frameBaseline;
    if (!previous) return null;
    const add = (decoded: number, dropped: number) => {
      decodedFramesTotal += decoded;
      droppedFramesTotal += dropped;
    };
    if (current && current.video === previous.video) {
      if (current.decoded >= previous.decoded && current.dropped >= previous.dropped) {
        const delta = { decoded: current.decoded - previous.decoded, dropped: current.dropped - previous.dropped };
        add(delta.decoded, delta.dropped);
        return delta;
      }
      add(current.decoded, current.dropped);
      return null;
    }
    const old = readFramesOf(previous.video);
    if (old && old.decoded >= previous.decoded && old.dropped >= previous.dropped) {
      add(old.decoded - previous.decoded, old.dropped - previous.dropped);
    }
    if (current) add(current.decoded, current.dropped);
    return null;
  }

  /** Frame increments since the previous heartbeat (or source/view boundary), with the view totals. */
  function frameSummary(): Record<string, number> {
    const current = readFrames();
    const delta = settleFrames(current);
    frameBaseline = current;
    if (current) frameTotalsKnown = true;
    if (!frameTotalsKnown) return {};
    const totals = { decodedFramesTotal, droppedFramesTotal };
    return delta ? { decodedFrames: delta.decoded, droppedFrames: delta.dropped, ...totals } : totals;
  }

  /**
   * Initialize view session.
   */
  function initSession(): ViewSession {
    latencySampler = createLatencySampler();

    const anonymous = nextAnonymous;

    return {
      viewId: generateId(),
      beaconSeq: 0,
      sessionId: anonymous ? generateId() : getSessionId(),
      viewerId: anonymous ? generateId() : mergedConfig.viewerId || getAnonymousViewerId(),
      anonymous,
      viewStart: Date.now(),
      playRequestTime: null,
      firstFrameTime: null,
      viewEnd: null,
      watchTime: 0,
      playTime: 0,
      dvrTime: 0,
      pauseCount: 0,
      pauseDuration: 0,
      seekCount: 0,
      elementSeekCount: 0,
      startupTime: null,
      rebufferCount: 0,
      rebufferDuration: 0,
      reconnectCount: 0,
      reconnectDuration: 0,
      errorCount: 0,
      warningCount: 0,
      fatalErrorCategory: null,
      errors: [],
      bitrateHistory: [],
      qualityChanges: 0,
      maxBitrate: null,
      avgBitrate: null,
      playbackState: 'loading',
      exitType: null,
      playBlocked: false,
      lastKnownIsLive: null,
    };
  }

  /**
   * The `isLive` a beacon carries.
   *
   * The current video's `isLive` when the host set it (`config.isLive`, or
   * `setVideo()`), otherwise the view's last known
   * classification: `null` until the provider has classified the source, so
   * a consumer can tell "not yet known" from VOD.
   *
   * @returns Whether the view is live, or null while unknown
   */
  function resolveIsLive(): boolean | null {
    return video.isLive ?? session.lastKnownIsLive;
  }

  /** Build once for both normal and unload paths, applying all per-beacon guards. */
  function buildPayload(eventType: AnalyticsEventType | string, data: Record<string, unknown>): BeaconPayload | null {
    if (mergedConfig.disableInDev && isDevelopment()) return null;
    if (privacyOptOut(mergedConfig.respectDoNotTrack)) {
      transport.flush(); // Also discard beacons queued before the signal changed.
      return null;
    }
    if (eventType === 'error' && Math.random() > (mergedConfig.errorSampleRate ?? 1.0)) return null;
    const seekableWindow = eventType === 'seeking' && resolveIsLive() === true ? api?.getState('seekableRange') : null;
    const payload: BeaconPayload = {
      event: eventType,
      timestamp: Date.now(),
      viewId: session.viewId,
      sessionId: session.sessionId,
      viewerId: session.viewerId,
      videoId: video.videoId,
      videoTitle: video.videoTitle,
      isLive: resolveIsLive(),
      playerVersion: PLUGIN_VERSION,
      playerName: PLUGIN_NAME,
      browser: getBrowserInfo().name,
      os: getOSInfo().name,
      deviceType: getDeviceType(),
      screenSize: getScreenSize(),
      playerSize: getPlayerSize(api?.container ?? null),
      connectionType: getConnectionType(),
      ...(session.anonymous ? { anonymous: true as const } : {}),
      ...mergedConfig.customDimensions,
      ...data,
      ...(seekableWindow && Number.isFinite(seekableWindow.start) && Number.isFinite(seekableWindow.end)
        ? { seekableStart: seekableWindow.start, seekableEnd: seekableWindow.end } : {}),
      beaconSeq: session.beaconSeq + 1,
    };
    // sentAt is the transport's wire-only dispatch time: a custom dimension
    // or beforeSend can't supply one, so batched events never disagree with
    // their envelope. Every path that sends strips it, including a hook that
    // wrote it in place and then returned nothing or threw.
    delete payload.sentAt;
    if (mergedConfig.beforeSend) {
      try {
        const result = mergedConfig.beforeSend(payload);
        if (result === null) return null;
        if (typeof result !== 'object') {
          session.beaconSeq++;
          return withoutSentAt(payload);
        }
        session.beaconSeq++;
        return withoutSentAt({ ...result, beaconSeq: session.beaconSeq });
      } catch (error) {
        api?.logger.debug('Analytics beforeSend() failed; sending unmodified beacon', { error });
      }
    }
    session.beaconSeq++;
    return withoutSentAt(payload);
  }

  /**
   * Drop any `sentAt` from an outgoing payload; only the transport stamps it.
   * @param payload - The payload about to be sent
   * @returns The same payload, without `sentAt`
   */
  function withoutSentAt(payload: BeaconPayload): BeaconPayload {
    delete payload.sentAt;
    return payload;
  }

  /** Send a normal event, preserving creation order and per-view sequence. */
  function sendBeacon(eventType: AnalyticsEventType | string, data: Record<string, unknown> = {}): void {
    const payload = buildPayload(eventType, data);
    if (payload) transport.send(payload);
  }

  /** Send an unload event without waiting for asynchronous headers. */
  function sendUnloadBeacon(eventType: AnalyticsEventType | string, data: Record<string, unknown> = {}): void {
    const payload = buildPayload(eventType, data);
    if (payload) transport.sendUnload(payload);
    else transport.flushUnload();
  }

  /**
   * Accrue watch and play time up to now.
   *
   * Adds the time since the last accrual to `watchTime`, and to `playTime`
   * only after first-frame confirmation while playback is running and not stalled: the view's
   * `playbackState` is playing and the player's `playing` state key is true.
   * Called by every heartbeat, before every change to `playbackState`,
   * `isRebuffering` or the `playing` key (so each stretch is credited under
   * the state it was spent in), and
   * before either viewEnd payload (so the final partial interval is not
   * lost). Also records the position and duration while both are finite and
   * the duration is known, for `completionRate` once a `load()` has zeroed
   * them, and the last time the view was playing, for the idle timeout.
   *
   * @param now - The accrual time; defaults to `Date.now()`
   */
  function accrueTime(now: number = Date.now()): void {
    const elapsed = now - lastHeartbeatTime;
    session.watchTime += elapsed;
    if (session.firstFrameTime !== null && session.playbackState === 'playing' && statePlaying && !isRebuffering && waitingSince === null) {
      session.playTime += elapsed;
      if (liveMode === 'dvr') session.dvrTime += elapsed;
      lastPlayingAt = now;
    }
    lastHeartbeatTime = now;

    // Only a pair that is finite right now is trustworthy later, once a load()
    // has zeroed the state: Infinity durations and NaN positions must not
    // clobber the last good one (see viewEndMetrics).
    const duration = api?.getState('duration');
    const position = api?.getState('currentTime');
    if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0
      && typeof position === 'number' && Number.isFinite(position)) {
      lastKnownDuration = duration;
      lastKnownCurrentTime = position;
    }
  }

  /**
   * Pure derivation of current average bitrate without mutating session state.
   *
   * @param now - The end of the last level's stretch
   * @returns Weighted average bitrate or null if no history
   */
  function computeAvgBitrate(now: number): number | null {
    const history = session.bitrateHistory;
    if (!history || history.length === 0) return session.avgBitrate;
    const totalBitrateTime = history.reduce((sum, b, i, arr) => {
      const nextTime = i < arr.length - 1 ? arr[i + 1].time : now;
      return sum + b.bitrate * (nextTime - b.time);
    }, 0);
    const timeSpan = now - history[0].time;
    return timeSpan > 0
      ? Math.round(totalBitrateTime / timeSpan)
      : history[history.length - 1].bitrate;
  }

  /**
   * Update `avgBitrate` to now: the bitrate of each level weighted by the
   * time spent at it. Left null while no level has supplied a bitrate.
   *
   * @param now - The end of the last level's stretch
   */
  function updateAvgBitrate(now: number): void {
    const avg = computeAvgBitrate(now);
    if (avg !== null) {
      session.avgBitrate = avg;
    }
  }

  /**
   * Time spent paused in this view up to `now`, the pause still in progress
   * included. Reads only: `settlePause()` folds the open interval in.
   *
   * @param now - The time to measure an open pause up to
   * @returns Total pause time (ms)
   */
  function pauseDurationAt(now: number): number {
    return session.pauseDuration + (pauseStartTime !== null ? Math.max(0, now - pauseStartTime) : 0);
  }

  /**
   * Fold the pause still in progress into `pauseDuration` and close it. No-op
   * when none is open. Called when playback resumes and by every finalizer
   * of a view, so each pause is counted exactly once.
   *
   * @param now - When the pause ended
   */
  function settlePause(now: number = Date.now()): void {
    if (pauseStartTime === null) return;
    session.pauseDuration = pauseDurationAt(now);
    pauseStartTime = null;
  }

  /**
   * Time spent in reconnect outages in this view up to `now`, the outage
   * still open included. Reads only: `settleOutage()` folds the open one in.
   *
   * @param now - The time to measure an open outage up to
   * @returns Total outage time (ms)
   */
  function reconnectDurationAt(now: number): number {
    return session.reconnectDuration + (outageStartedAt !== null ? Math.max(0, now - outageStartedAt) : 0);
  }

  /**
   * Fold the open reconnect outage into `reconnectDuration` and close it.
   * No-op when none is open. Called at `error:recovered` and by every
   * finalizer of a view, so each outage is counted exactly once and none
   * reaches the next view.
   *
   * @param now - When the outage ended
   */
  function settleOutage(now: number = Date.now()): void {
    if (outageStartedAt !== null) session.reconnectDuration = reconnectDurationAt(now);
    outageStartedAt = null;
    outageLongSent = false;
  }

  /**
   * The cumulative metrics of the current view, current to `now`.
   *
   * The one builder behind the heartbeat and both viewEnd payloads (see
   * `viewEndMetrics()`), so no payload can drift from the others. Updates
   * `avgBitrate`; otherwise reads only, and reports an open pause without
   * settling it. Callers accrue time first.
   *
   * @param now - The time the metrics are measured at
   * @returns The counters and running scores every one of those beacons carries
   */
  function cumulativeMetrics(now: number): Record<string, unknown> {
    updateAvgBitrate(now);
    return {
      watchTime: session.watchTime,
      playTime: reportedCredit().playTime,
      rebufferCount: session.rebufferCount,
      rebufferDuration: session.rebufferDuration,
      reconnectCount: session.reconnectCount,
      reconnectDuration: reconnectDurationAt(now),
      avgBitrate: session.avgBitrate,
      maxBitrate: session.maxBitrate,
      qualityChanges: session.qualityChanges,
      pauseCount: session.pauseCount,
      pauseDuration: pauseDurationAt(now),
      seekCount: session.seekCount,
      elementSeekCount: session.elementSeekCount,
      errorCount: session.errorCount,
      warningCount: session.warningCount,
      qoeScore: getQoEScore(),
      qoeVersion: QOE_VERSION,
      // Absent entirely on VOD: nothing ever emitted a live:latency reading
      ...(latencySampler.summary() ?? {}),
      ...(resolveIsLive() === true ? { dvrTime: reportedCredit().dvrTime } : {}),
      ...segmentSummary(),
      ...frameSummary(),
    };
  }

  /**
   * The final metrics of a view: the cumulative ones plus startup time,
   * rebuffer ratio, exit type and completion. Shared by the full and the
   * unload viewEnd so the two carry the same fields.
   *
   * @param now - The time the view ended
   * @returns The viewEnd payload data
   */
  function viewEndMetrics(now: number): Record<string, unknown> {
    const currentTime = api?.getState('currentTime');
    const duration = api?.getState('duration');

    // A completed view is 100 even when a host's own `ended` listener already
    // called load(), which zeroes currentTime and duration before this runs.
    // A live view has none: a position over a sliding window is no completion.
    // Otherwise the position over the duration, or the last known pair when a
    // load() has already zeroed the state. When neither pair is usable the
    // gauge is unavailable (null), never an accidental 0. Finite positions
    // are bounded to 0..100.
    let completionRate: number | null;
    if (resolveIsLive() === true) {
      completionRate = null;
    } else if (session.exitType === 'completed') {
      completionRate = 100;
    } else {
      completionRate = finitePercent(currentTime, duration)
        ?? finitePercent(lastKnownCurrentTime, lastKnownDuration);
    }

    // Zero finite watch time has no rebuffer share. Invalid or non-finite
    // inputs are unavailable rather than a fabricated number. The public gauge
    // is bounded to 0..100; the raw counters keep whatever the accounting
    // produced.
    const watchTime = session.watchTime;
    const rebufferDuration = session.rebufferDuration;
    let rebufferRatio: number | null;
    if (!Number.isFinite(rebufferDuration) || rebufferDuration < 0
      || !Number.isFinite(watchTime) || watchTime < 0) {
      rebufferRatio = null;
    } else {
      rebufferRatio = watchTime === 0 ? 0 : finitePercent(rebufferDuration, watchTime);
    }

    return {
      ...cumulativeMetrics(now),
      startupTime: session.startupTime,
      rebufferRatio,
      ...(session.fatalErrorCategory ? { fatalErrorCategory: session.fatalErrorCategory } : {}),
      exitType: session.exitType,
      startState: resolveStartState(),
      completionRate,
      // Declares the units of both gauges. It rides the viewEnd data, which
      // buildPayload spreads after customDimensions, so a host dimension of
      // the same name cannot override it.
      gaugeScale: 'percent',
    };
  }

  /**
   * The heartbeat timer's tick: end the view as abandoned when it has not been
   * playing for `idleTimeout`, otherwise send the heartbeat.
   *
   * A view counts as playing only while it accrues play time, so a pause, a
   * stall, a load that never reached a frame, or no play at all lets the
   * timeout run. Checked here rather than on a timer of its own, so the end
   * comes at the first tick past the timeout.
   */
  function onHeartbeatTick(): void {
    if (!api) return;

    const now = Date.now();
    accrueTime(now);

    if (idleTimeout > 0 && now - lastPlayingAt >= idleTimeout) {
      session.exitType = 'abandoned';
      sendViewEnd();
      idleEnded = true;
      api.logger.debug('Analytics ended an idle view', { viewId: session.viewId, idleTimeout });
      return;
    }

    sendHeartbeat(now);
  }

  /**
   * Send periodic heartbeat with current metrics.
   *
   * @param now - The heartbeat time; the tick passes the one it accrued at,
   *   so the accrual here adds nothing a second time
   */
  function sendHeartbeat(now: number = Date.now()): void {
    if (!api) return;

    accrueTime(now);
    // A seek that no fresh reading followed is decided from state instead
    settleLiveMode();

    sendBeacon('heartbeat', {
      ...cumulativeMetrics(now),
      currentTime: api.getState('currentTime'),
      duration: api.getState('duration'),
    });
  }

  /**
   * Calculate current QoE score.
   */
  function getQoEScore(): number | null {
    return calculateQoEScore({
      startupTime: session.startupTime,
      rebufferCount: session.rebufferCount,
      rebufferDuration: session.rebufferDuration,
      watchTime: session.watchTime,
      maxBitrate: session.maxBitrate,
      exitType: session.exitType,
      warningCount: session.warningCount,
      fatalErrorCategory: session.fatalErrorCategory,
      noFrameCause: qoeNoFrameCause(),
    });
  }

  /**
   * Why this view has no first frame, for its QoE score (HEI-SCARLETT-87).
   *
   * A running view is `open`: there is nothing to measure yet, so a heartbeat
   * carries a null score rather than a flattering one. Once it has ended, a
   * view that errored or asked to play without getting a frame `tried`; one
   * that never asked, or was refused autoplay and is still waiting for a tap,
   * is `idle` (not the player's fault).
   *
   * @returns The cause, or undefined when a first frame was confirmed
   */
  function qoeNoFrameCause(): 'tried' | 'idle' | 'open' | undefined {
    if (session.firstFrameTime !== null) return undefined;
    // Open means no viewEnd yet. exitType is not the test: a hidden tab sets
    // 'background' while the view is still running.
    if (session.viewEnd === null) return 'open';
    if (session.errorCount > 0) return 'tried';
    if (session.playBlocked && session.playbackState === 'awaitingTap') return 'idle';
    return session.playRequestTime !== null ? 'tried' : 'idle';
  }

  /**
   * Close the current view: the steps every finalizer shares (the full
   * viewEnd, which the idle end and every other in-page end use, and the
   * unload viewEnd).
   *
   * Delivers a player seek target still held by the emission window (ahead
   * of the viewEnd it precedes in creation order, on the unload transport
   * when `sendRebufferEnd` is false), accrues the last interval, commits a
   * held near-end pause, closes an open rebuffer, stops the heartbeat,
   * stamps `viewEnd`, settles an open pause, and clears the per-request
   * state, so a play request still waiting for a first frame or a seek echo
   * cannot reach into the next view.
   *
   * @param sendRebufferEnd - Send `rebufferEnd` for a rebuffer still open.
   *   False on unload, where only the unload viewEnd should go out.
   * @returns The time the view ended
   */
  function finalizeView(sendRebufferEnd: boolean): number {
    // A player seek target still held by the emission window belongs to this
    // view: deliver it once, ahead of the viewEnd it precedes in creation
    // order, and close the window so nothing seek-related outlives the view.
    // The unload path (sendRebufferEnd false) uses the synchronous unload
    // transport, so the trailing seeking and the unload viewEnd go out as two
    // dispatches in creation order; no seeking beacon may follow a viewEnd.
    // A plugin failure still held for dedupe goes out before this view closes
    flushPluginError();
    stopStallProgress();
    cancelFrameConfirmation();
    seekWindow.end(!sendRebufferEnd);

    // The time since the last heartbeat belongs to this view too
    accrueTime();

    // A near-end pause still held when the view ends was the viewer's
    commitPendingPause();

    // A rebuffer still open when the view ends (ended, a fatal error, a view
    // switch, destroy(), idle, unload) would otherwise lose its time entirely.
    closeRebuffer(sendRebufferEnd);

    // Stop heartbeat so it does not keep ticking after viewEnd
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }

    playRequestPending = false;
    pendingEchoes = 0;

    idleEnded = false;
    session.viewEnd = Date.now();
    settlePause(session.viewEnd);
    // An outage still open (exhaustion, idle, unload) ends with its view
    settleOutage(session.viewEnd);
    return session.viewEnd;
  }

  /**
   * Send view end event with final metrics.
   */
  function sendViewEnd(): void {
    if (!api) return;

    const viewEnd = finalizeView(true);
    sendBeacon('viewEnd', viewEndMetrics(viewEnd));
  }

  /**
   * Start a view: new view ID, `viewStart`, and a heartbeat counted from now.
   *
   * Used for the first view at init and for every one after it (another
   * video, or a replay after the previous view ended). Per-view trackers are
   * reset with the session so the new view inherits nothing from the last.
   *
   * @param lastKnownIsLive - Classification to carry over. A replay of the
   *   same source passes the ended view's value, because nothing reloads the
   *   source to classify it again; another video starts unknown.
   */
  function startView(lastKnownIsLive: boolean | null = null): void {
    // A held pause belongs to the view it happened in, never the next one
    commitPendingPause();
    cancelPendingRebuffer();
    cancelFrameConfirmation();
    stopStallProgress();
    progressRebuffer = false;
    idleEnded = false;
    session = initSession();
    hasSession = true;
    resetSegments();
    frameTotalsKnown = false;
    decodedFramesTotal = droppedFramesTotal = 0;
    resetFrames(false);
    session.lastKnownIsLive = lastKnownIsLive;
    lastHeartbeatTime = Date.now();
    lastPlayingAt = lastHeartbeatTime;
    lastKnownCurrentTime = 0;
    lastKnownDuration = 0;
    isRebuffering = false;
    rebufferStartTime = null;
    outageStartedAt = null;
    outageLongSent = false;
    pendingEchoes = 0;
    lastBusSeekAt = 0;
    // The new view inherits nothing from the last view's emission window.
    seekWindow.reset();
    lastElementSeekAt = null;
    elementSeekBeacons = 0;
    pauseStartTime = null;
    playRequestPending = false;
    liveMode = 'edge';
    lastHideHeartbeatAt = null;

    sendBeacon('viewStart', viewContext);

    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
    }
    heartbeatTimer = setInterval(
      onHeartbeatTick,
      resolveHeartbeatInterval(mergedConfig.heartbeatInterval)
    );
  }

  /**
   * Send the events queued by `trackEvent()` before `init()`, on the view
   * `startView()` just opened. Each carries `queuedForMs`, how long it waited.
   */
  function flushPreInitEvents(): void {
    const queued = preInitEvents;
    preInitEvents = [];
    for (const event of queued) {
      // The clock is read per event: a slow beforeSend or customBeacon moves
      // each later event's `timestamp`, and `timestamp - queuedForMs` must
      // still be when trackEvent() was called.
      sendBeacon(`custom:${event.name}`, {
        ...event.data,
        queuedForMs: Math.max(0, Date.now() - event.queuedAt),
      });
    }
  }

  /**
   * Move to another video: end the current view if it is still open, then
   * start one for `next`.
   *
   * The same `videoId` does nothing. That is what keeps a token refresh, which
   * re-loads a new URL for the video already playing, inside its view.
   *
   * @param next - The video now playing
   */
  function switchVideo(next: AnalyticsVideo): void {
    if (next.videoId === video.videoId) return;

    if (!api) {
      // Not initialised: the first view has not started, so it simply
      // reports the new video.
      video = { ...next };
      return;
    }

    beginView(next);
  }

  /**
   * End the current view if it is still open and start one for `next`,
   * whether or not `next` has the same `videoId`.
   *
   * @param next - The video the new view is about
   */
  function beginView(next: AnalyticsVideo): void {
    if (!api) return;

    if (session.viewEnd === null) {
      session.exitType = session.exitType || 'abandoned';
      sendViewEnd();
    }

    video = { ...next };
    startView();

    api.logger.debug('Analytics started a view', {
      viewId: session.viewId,
      videoId: video.videoId,
    });
  }

  /**
   * The video a playlist track reports.
   *
   * The track's own `videoId` when the host gave one. Otherwise the configured
   * video, never the track's `id`: that is the playlist's internal identity,
   * positional in the embed (`item-0`) and generated for a track without one
   * (`track-<time>-<random>`), and no backend can map it to a video.
   *
   * @param track - The playlist track
   * @returns The video for the track's view
   */
  function trackVideo(track: { videoId?: unknown; title?: unknown }): AnalyticsVideo {
    const title = typeof track.title === 'string' && track.title !== '' ? track.title : undefined;

    if (typeof track.videoId === 'string' && track.videoId !== '') {
      return { videoId: track.videoId, videoTitle: title };
    }

    return { ...configuredVideo, videoTitle: title ?? configuredVideo.videoTitle };
  }

  /**
   * Handle a playlist track change: remember the track, switch on its load.
   *
   * The event alone does not mean another track is playing. Removing the
   * current track moves the playlist onto the next one without loading it,
   * so the removed track keeps playing. The track is held as pending and
   * starts its view at the next source load (`onSourceChange`), which covers
   * the playlist's own `media:load-request` and a host that loads the track
   * itself. A change back to the current track, or an empty playlist, drops
   * anything pending.
   *
   * @param payload - The current track, or null when the playlist is empty
   */
  function onPlaylistChange(
    payload: { track: { id: string; src?: unknown; videoId?: unknown; title?: unknown } | null }
  ): void {
    const track = payload?.track;
    if (!track || typeof track.id !== 'string' || track.id === '' || track.id === currentTrackId) {
      pendingTrack = null;
      return;
    }

    pendingTrack = {
      trackId: track.id,
      src: typeof track.src === 'string' && track.src !== '' ? track.src : null,
      video: trackVideo(track),
    };
  }

  /**
   * A URL without its query string and fragment.
   *
   * A signed or refreshed URL for the same media differs only there, so two
   * URLs that agree without them are the same track's source.
   *
   * @param url - Media source URL
   * @returns The URL up to its query string or fragment
   */
  function sourceKey(url: string): string {
    return url.split(/[?#]/, 1)[0];
  }

  /**
   * Start the view for a pending playlist track once its source loads.
   *
   * Core writes the `source` state in `load()` before the provider loads, so
   * the new view exists before that source's play request and metadata.
   *
   * Only the pending track's own source commits it. Any other load, such as
   * a token refresh of the track still playing after its entry was removed,
   * leaves the view and the pending track as they are. A host that loads a
   * track from a URL other than its `src` names the video with `setVideo()`.
   *
   * Every track gets its own view, including two tracks that report the same
   * `videoId` (both falling back to the configured one, say). The exception is
   * the first track of a view no track owns yet, before anything has
   * happened in it, when it reports the video that view already reports: it
   * takes that view over rather than ending it empty, so a playlist
   * announcing its first track does not cost a view.
   *
   * @param src - URL of the source now loading
   */
  function onSourceChange(src: string): void {
    if (!pendingTrack) return;
    if (pendingTrack.src !== null && sourceKey(pendingTrack.src) !== sourceKey(src)) return;

    const { trackId, video: next } = pendingTrack;
    const ownedByTrack = currentTrackId !== null;
    pendingTrack = null;
    currentTrackId = trackId;

    const untouched =
      !ownedByTrack &&
      session.viewEnd === null &&
      session.playRequestTime === null &&
      session.firstFrameTime === null;

    if (untouched && next.videoId === video.videoId) {
      // Same view, but the track's metadata from here on: its title is the
      // one the rest of the view should carry.
      video = { ...next };
      return;
    }

    beginView(next);
  }

  // === Event Handlers ===

  /**
   * Record a play request: the start of a startup-time measurement.
   *
   * Two signals can announce the same request. Core's `play()` emits
   * `playback:play` synchronously, before the element's `play` event; a
   * control or autoplay calling `video.play()` directly is seen first as the
   * `paused` key going false. Whichever arrives first wins, and the other is
   * absorbed until the request settles at the next `playing: true` or pause.
   */
  /**
   * The playback position that first-frame confirmation measures from.
   *
   * While a Chromecast session owns playback, the local element stays paused
   * and the receiver's position is mirrored into the `currentTime` state key,
   * so that key is the position; otherwise the element's own, falling back to
   * the state key when there is no element.
   *
   * @returns The current playback position in seconds
   */
  function currentPosition(): number {
    if (!api) return 0;
    if (api.getState('chromecastActive') === true) return api.getState('currentTime');
    return api.container.querySelector('video')?.currentTime ?? api.getState('currentTime');
  }

  function onPlayRequest(): void {
    // Before the dedup: a request the closed view left pending must not
    // swallow the one that reopens it
    if (!api) return;
    ensureOpenView(true);
    if (playRequestPending) return;

    playRequestPending = true;
    session.playRequestTime = Date.now();
    const element = api.container.querySelector('video');
    playRequestPosition = currentPosition();
    sendBeacon('playRequest', { readyState: element?.readyState ?? 0, resume: playRequestPosition > 0 });
  }

  /**
   * Start a new view of the same video if the current one has ended.
   *
   * Playing again after the view ended (a replay after `ended`, a retry after
   * a fatal error, a resume after an idle end) is a new view, not activity
   * inside one that already sent its viewEnd. Passive signals only reopen
   * idle-ended views. A play request reopens any closed view, one closed by
   * the unload viewEnd included: a page restored from bfcache, or one whose
   * beforeunload was cancelled, is still there. Called by the play-request path
   * and by the paths where playback resumes with no request: `playing` turning
   * true, `playback:play` while already playing (a stall recovering), and
   * `error:recovered`.
   *
   * @param playRequest - A new request may replay a completed or failed view.
   *   Passive resume signals may reopen only an idle-ended view.
   * @returns True when a new view was started
   */
  function ensureOpenView(playRequest = false): boolean {
    if (session.viewEnd === null || !api) return false;
    if (!playRequest && !idleEnded) return false;
    startView(session.lastKnownIsLive);
    return true;
  }

  /**
   * Handle `error:recovered`: the end of a reconnect outage.
   *
   * In a view that saw the outage's `error:reconnecting`, closes it: folds
   * its time into `reconnectDuration`, closes the rebuffer it opened, and
   * sends `recovered` with the outage's `duration` (plus the provider's
   * `attempt` and `elapsedMs` when the payload has them). A view that never
   * saw the `error:reconnecting` (one the outage outlasted, or a recovery
   * with no reconnect) gets no `recovered` beacon.
   *
   * A reconnect that succeeds resumes playback, so it also reopens a view
   * the outage outlasted. Not while the viewer is paused: the provider keeps
   * a paused player paused, and nothing is being watched. Its `videoStart`
   * confirmation is armed now if `playing` is already true, otherwise from
   * the `playing` change that follows; videoStart still waits for a frame.
   *
   * @param payload - `{ attempt, elapsedMs }`, or nothing from an older provider
   */
  function onRecovered(payload?: PlayerEventMap['error:recovered']): void {
    if (!api) return;
    if (session.viewEnd === null && outageStartedAt !== null) {
      const now = Date.now();
      const duration = Math.max(0, now - outageStartedAt);
      settleOutage(now);
      closeRebuffer(true);
      sendBeacon('recovered', {
        duration,
        reconnectCount: session.reconnectCount,
        ...finiteFields(payload, ['attempt', 'elapsedMs']),
      });
    }
    if (api.getState('paused') === true) return;
    if (ensureOpenView() && api.getState('playing')) onFirstFrame();
  }

  /**
   * The finite numeric fields of a provider payload, by name.
   *
   * @param payload - The event payload, possibly absent
   * @param keys - The fields to copy
   * @returns Only those of `keys` the payload has as finite numbers
   */
  function finiteFields(payload: unknown, keys: string[]): Record<string, number> {
    const result: Record<string, number> = {};
    if (!payload || typeof payload !== 'object') return result;
    for (const key of keys) {
      const value = (payload as Record<string, unknown>)[key];
      if (typeof value === 'number' && Number.isFinite(value)) result[key] = value;
    }
    return result;
  }

  /**
   * Handle `error:reconnecting`: the provider is auto-reconnecting.
   *
   * The first one in a view opens an outage: counts it in `reconnectCount`,
   * starts its `reconnectDuration` clock, and sends `reconnecting` with the
   * `attempt`, `delayMs` and `elapsedMs` the payload provides. The outage is
   * also a stall: a rebuffer opens at once (a `waiting` still in its grace is
   * confirmed from when it began), unless one is open already, or nobody is
   * waiting on playback: before the first frame or while paused the outage
   * still counts in `reconnectCount` and `reconnectDuration`, but not as a
   * rebuffer. Later attempts send
   * nothing, except the first carrying `longOutage`, which sends
   * `reconnecting` once more with `longOutage: true`. Ignored after the
   * view's viewEnd: a closed view hears nothing of an outage.
   *
   * @param payload - The provider's attempt, delay and window progress
   */
  function onReconnecting(payload: PlayerEventMap['error:reconnecting']): void {
    if (!api || session.viewEnd !== null) return;

    const first = outageStartedAt === null;
    const long = payload?.longOutage === true && !outageLongSent;
    if (!first && !long) return;

    if (first) {
      stopStallProgress();
      progressRebuffer = false;
      const now = Date.now();
      outageStartedAt = now;
      session.reconnectCount++;
      // A stall only where a viewer is waiting on playback, the same rule as
      // onWaiting(): not before the first frame (that is startup) and not
      // while paused (a pause closes a rebuffer, see onPause)
      if (!isRebuffering && session.firstFrameTime !== null && api.getState('paused') !== true) {
        const startedAt = waitingSince ?? now;
        cancelPendingRebuffer();
        openRebuffer(startedAt, 'reconnect');
      }
    }
    if (long) outageLongSent = true;

    sendBeacon('reconnecting', {
      reconnectCount: session.reconnectCount,
      ...finiteFields(payload, ['attempt', 'delayMs', 'elapsedMs']),
      ...(payload?.longOutage === true ? { longOutage: true } : {}),
    });
  }

  /**
   * Handle `source:unloaded` (`player.unload()`): the host stopped playback,
   * so the open view ends as `abandoned` with the full viewEnd. A no-op on a
   * closed view. The next source's load starts a new view (HEI-52), as does a
   * play request with no load between.
   */
  function onSourceUnloaded(): void {
    if (!api || session.viewEnd !== null) return;
    session.exitType = 'abandoned';
    sendViewEnd();
  }

  /**
   * Whether a player error's `detail` says the provider will auto-reconnect
   * (`reconnecting: true`). A fatal error so marked is reported as a
   * warning and the view stays open.
   *
   * @param detail - The error's `detail`, if any
   * @returns True when marked `reconnecting`
   */
  function markedReconnecting(detail: unknown): boolean {
    return !!detail && typeof detail === 'object'
      && (detail as Record<string, unknown>).reconnecting === true;
  }

  /**
   * How this view started, for `viewEnd`.
   *
   * A confirmed first frame is `played` whatever happened after. Without one,
   * an error beacon (or an error exit) is `failed`, a refused play request the
   * viewer has not tapped again since is `awaitingTap`, and nothing else is
   * `never` (a tap after a refusal that still produced no frame included).
   *
   * @returns The view's start state
   */
  function resolveStartState(): StartState {
    if (session.firstFrameTime !== null) return 'played';
    if (session.exitType === 'error' || session.errorCount > 0) return 'failed';
    if (session.playBlocked && session.playbackState === 'awaitingTap') return 'awaitingTap';
    return 'never';
  }

  /**
   * Handle `playback:blocked`: the browser refused a play request.
   *
   * `playback:play` has already marked the view playing; nothing is playing,
   * so it goes back to `awaitingTap` and accrues no play time. Sends one
   * `playBlocked` beacon per refusal. Ignored after the view's viewEnd. A
   * block after a first frame (a resume the browser refused) is reported but
   * leaves the view's state alone.
   *
   * @param payload - Reason and rejection name from the provider
   */
  function onPlayBlocked(payload?: { reason?: string; name?: string }): void {
    if (!api || session.viewEnd !== null) return;
    accrueTime();
    session.playBlocked = true;
    // The refused request is settled: the viewer's tap is a new request, with its
    // own playRequest beacon and its own start for the startup time
    playRequestPending = false;
    if (session.firstFrameTime === null) session.playbackState = 'awaitingTap';
    sendBeacon('playBlocked', {
      reason: 'autoplay',
      ...(typeof payload?.name === 'string' && payload.name ? { errorName: payload.name } : {}),
      readyState: api.container.querySelector('video')?.readyState ?? 0,
    });
  }

  /**
   * A `plugin:error` waiting one task for the general `error` that may follow.
   *
   * `PluginManager.initPlugin()` emits `plugin:error` and rethrows, and a
   * provider that fails inside `load()` is then reported again by core through
   * `error`, carrying the very same Error as `originalError`. Reporting both
   * would count one failure twice, so the plugin report waits: when the
   * matching `error` arrives it takes the plugin's name and is the only beacon;
   * otherwise (a plugin that failed outside load()) the held report goes out
   * unchanged.
   */
  let pendingPluginError: { name: string; cause: unknown; timer: ReturnType<typeof setTimeout> } | null = null;

  /**
   * Handle a plugin that failed to initialise (`plugin:error`).
   *
   * Reported as a non-fatal `PLUGIN_SETUP_FAILED` error beacon (category
   * `player`) naming the plugin, so a silent init failure shows up server
   * side. It does not end the view: core reports a fatal error of its own
   * when the player cannot play. The report is held for one task so that a
   * failure core also reports through `error` is sent once (see
   * `pendingPluginError`).
   *
   * @param payload - The plugin name and the error it threw
   */
  function onPluginError(payload: { name?: string; error?: unknown }): void {
    flushPluginError();
    const name = typeof payload?.name === 'string' ? payload.name : 'unknown';
    pendingPluginError = {
      name,
      cause: payload?.error,
      timer: setTimeout(flushPluginError, 0),
    };
  }

  /** Send the held `plugin:error` report now, if there is one. */
  function flushPluginError(): void {
    const held = pendingPluginError;
    if (!held) return;
    pendingPluginError = null;
    clearTimeout(held.timer);
    const cause = held.cause as { message?: unknown; name?: unknown } | undefined;
    onCoreError({
      code: 'PLUGIN_SETUP_FAILED',
      name: typeof cause?.name === 'string' ? cause.name : undefined,
      message: typeof cause?.message === 'string' && cause.message ? cause.message : 'init failed',
      fatal: false,
    }, held.name);
  }

  /**
   * Handle `playback:play`.
   *
   * A request unless playback is already running: an element-driven start
   * reaches the bus only at `playing`, after the `paused` key announced it,
   * and a stall ending emits it again while `playing` never went false. It
   * still ends a rebuffer, which no state key can do, because `playing` does
   * not change across a stall.
   */
  function onPlayEvent(): void {
    if (!api?.getState('playing')) {
      onPlayRequest();
    }
    onPlaying();
  }

  /**
   * The allowlisted part of a provider's error detail, for retention in the
   * view's error list; raw detail can carry request and response objects.
   *
   * @param detail - The provider's error detail, if any
   * @returns The allowlisted keys, or undefined when none apply
   */
  function retainedDetail(detail: unknown): Record<string, number | boolean> | undefined {
    const kept = errorDetail(detail);
    return Object.keys(kept).length > 0 ? kept : undefined;
  }

  /**
   * Handle a player state change.
   *
   * @param event - The change, dispatched only when the value actually changed
   */
  function onStateChange(event: StateChangeEvent): void {
    handleStateChange(event);
    syncStallProgress();
  }

  /** Apply one state transition before reconciling the progress sampler. @param event - Changed state key. */
  function handleStateChange(event: StateChangeEvent): void {
    if (event.key === 'seeking' && event.previousValue === false && event.value === true) {
      // Replay preparation must not change an already-finalized view.
      if (session.viewEnd !== null) return;
      cancelFrameConfirmation();
      markLiveSeek();
      if (pendingEchoes > 0 && Date.now() - lastBusSeekAt <= 1000) {
        pendingEchoes--;
        return;
      }
      pendingEchoes = 0;
      cancelPendingRebuffer();
      // Element seeks each within 2 s of the previous one are one burst: only
      // its first counts in seekCount and may send a beacon (HEI-32).
      const now = Date.now();
      session.elementSeekCount++;
      const inBurst = lastElementSeekAt !== null && now >= lastElementSeekAt && now - lastElementSeekAt <= 2000;
      lastElementSeekAt = now;
      if (inBurst) return;
      seekWindow.flushPending(false);
      session.seekCount++;
      if (elementSeekBeacons >= 30) return;
      elementSeekBeacons++;
      // Providers write the element's target before setting seeking true.
      sendBeacon('seeking', {
        seekCount: session.seekCount,
        seekTo: api?.getState('currentTime'),
        seekSource: 'element',
      });
      return;
    }

    if (event.key === 'seeking' && event.previousValue === true && event.value === false) {
      onSeekEnded();
      return;
    }

    if (event.key === 'paused') {
      if (event.value === true) cancelFrameConfirmation();
      if (event.previousValue === true && event.value === false && !api?.getState('playing')) {
        onPlayRequest();
      }
      // A provider that reports playing before paused (Chromecast's receiver
      // sync) found the view still paused when playing armed confirmation.
      if (event.previousValue === true && event.value === false && statePlaying) onFirstFrame();
      return;
    }

    // While casting, the local element never advances: the receiver position
    // mirrored into state is the progress that confirms the first frame.
    if (event.key === 'currentTime') {
      if (frameConfirmationArmed && api?.getState('chromecastActive') === true
        && typeof event.value === 'number' && Number.isFinite(event.value) && event.value > playRequestPosition) {
        confirmFirstFrame('progress');
      }
      return;
    }

    if (event.key === 'playing') {
      // Credit the stretch that just ended under the value it was spent in
      if (session.viewEnd === null) accrueTime();
      statePlaying = event.value === true;
    }

    if (event.key === 'playing' && event.value === true) {
      ensureOpenView();
      playRequestPending = false;
      onFirstFrame();
      return;
    }

    if (event.key === 'source') {
      if (!event.value) {
        // unload() writes source null, so even the same URL loading again is
        // a new source afterwards
        lastSourceKey = null;
        return;
      }
      const src = (event.value as { src?: unknown }).src;
      // A pending playlist track wins the load and starts its own view
      onSourceChange(typeof src === 'string' ? src : '');
      if (typeof src === 'string' && src !== '') {
        // A load on a closed view opens the next one now, so a source that
        // fails before it plays still sends its error. Same-src re-writes
        // (manifest parsed, WHEP recovery) never open a view.
        if (session.viewEnd !== null && sourceKey(src) !== lastSourceKey) {
          startView(null);
        }
        lastSourceKey = sourceKey(src);
      }
      resetFrames();
      return;
    }

    // Only a change to true classifies. Core writes `live: false` on every
    // load(), which is a reset rather than a classification: the next
    // media:loadedmetadata re-classifies.
    if (event.key === 'live' && event.value === true) {
      session.lastKnownIsLive = true;
    }
  }

  /**
   * Classify the source once its metadata has loaded.
   *
   * Every provider has written `live` by then: hls.js at `hlsLevelLoaded`,
   * native HLS at `durationchange`, WHEP before `media:loaded`.
   */
  function onLoadedMetadata(): void {
    if (!api) return;
    session.lastKnownIsLive = api.getState('live') === true;
  }

  /**
   * Arm the first-frame race once playing is reported. Neither playing nor
   * a play request proves a frame was shown: rVFC or advancing timeupdate
   * confirms it. A resume after the view's first frame needs no new start.
   *
   * Progress is read from the bus `playback:timeupdate` and from the
   * element's own `timeupdate`, so a provider that emits no bus timeupdate
   * (WHEP) still confirms in a browser without rVFC.
   *
   * @param rebase - Measure progress from the element's current position
   *   rather than the play request's (after a seek moved it)
   */
  function onFirstFrame(rebase = false): void {
    if (!api || session.viewEnd !== null || session.firstFrameTime !== null || frameConfirmationArmed
      || !statePlaying || api.getState('paused') || api.getState('seeking')) return;
    const element = api.container.querySelector('video');
    if (rebase || session.playRequestTime === null) {
      playRequestPosition = currentPosition();
    }
    frameConfirmationArmed = true;
    // The Chromecast receiver sync writes the position before playing/paused,
    // so the progress that confirms may already be in state when this arms.
    if (api.getState('chromecastActive') === true && currentPosition() > playRequestPosition) {
      confirmFirstFrame('progress');
      return;
    }
    const generation = frameConfirmationGeneration;
    if (!element) return;
    const onTimeUpdate = (): void => {
      if (generation === frameConfirmationGeneration && Number.isFinite(element.currentTime)
        && element.currentTime > playRequestPosition) confirmFirstFrame('progress');
    };
    element.addEventListener('timeupdate', onTimeUpdate);
    const pending: { video: HTMLVideoElement; handle: number | null; onTimeUpdate: () => void } = { video: element, handle: null, onTimeUpdate };
    pendingFrame = pending;
    if (typeof element.requestVideoFrameCallback === 'function') {
      try {
        pending.handle = element.requestVideoFrameCallback(() => {
          if (generation !== frameConfirmationGeneration) return;
          pending.handle = null;
          confirmFirstFrame('rvfc');
        });
      } catch { /* Progress confirmation still works on an unsupported pipeline. */ }
    }
  }

  /**
   * Re-arm confirmation when a seek ends during playback that has not shown
   * its first frame. A seek cancels pending confirmation, and providers keep
   * the `playing` key true across it, so no `playing` change re-arms it.
   * Progress is then measured from the post-seek position.
   */
  function onSeekEnded(): void {
    if (!api || session.viewEnd !== null || session.firstFrameTime !== null || frameConfirmationArmed) return;
    onFirstFrame(true);
  }

  /** Cancel a pending frame and invalidate callbacks across view/lifecycle boundaries. */
  function cancelFrameConfirmation(): void {
    frameConfirmationArmed = false;
    frameConfirmationGeneration++;
    if (pendingFrame) {
      pendingFrame.video.removeEventListener('timeupdate', pendingFrame.onTimeUpdate);
      if (pendingFrame.handle !== null) {
        try { pendingFrame.video.cancelVideoFrameCallback?.(pendingFrame.handle); } catch { /* Already detached. */ }
      }
      pendingFrame = null;
    }
  }

  /**
   * Commit a confirmed first frame, accruing startup exclusively of play time.
   * @param source - The signal that won the frame-confirmation race
   */
  function confirmFirstFrame(source: 'rvfc' | 'progress'): void {
    if (!api || !frameConfirmationArmed || session.viewEnd !== null || session.firstFrameTime !== null
      || !statePlaying || api.getState('paused') || api.getState('seeking')) return;
    const now = Date.now();
    accrueTime(now);
    cancelFrameConfirmation();
    session.firstFrameTime = now;
    session.startupTime = session.playRequestTime !== null ? now - session.playRequestTime : null;
    sendBeacon('videoStart', { startupTime: session.startupTime, firstFrameSource: source });
    syncStallProgress();
  }

  /**
   * Close an open rebuffer, if one is open: add its elapsed time to
   * `session.rebufferDuration` and clear the tracking flags.
   *
   * The resume path (`onPlaying`) is not the only way a stall ends - the
   * viewer can pause mid-stall, the view can end (`ended`, a fatal error, a
   * view switch, `destroy()`), or the page can unload. Every one of those
   * closes the rebuffer through this helper so its time is never lost.
   *
   * @param sendEndBeacon - Send the same `rebufferEnd` beacon `onPlaying()`
   *   sends on resume. False on unload, where only the unload `viewEnd`
   *   should go out.
   */
  function closeRebuffer(sendEndBeacon: boolean): void {
    cancelPendingRebuffer();
    if (!isRebuffering || rebufferStartTime === null) return;

    // The stall's time is watch time, never play time
    accrueTime();

    const rebufferDuration = Date.now() - rebufferStartTime;
    session.rebufferDuration += rebufferDuration;
    isRebuffering = false;
    progressRebuffer = false;
    rebufferStartTime = null;

    if (sendEndBeacon) {
      sendBeacon('rebufferEnd', {
        duration: rebufferDuration,
        totalRebufferTime: session.rebufferDuration,
      });
    }
  }

  /**
   * Handle playback started/resumed.
   *
   * A resume with no request (a stall recovering on its own after the view
   * ended) opens a new view and arms its first-frame confirmation.
   */
  function onPlaying(): void {
    ensureOpenView();
    if (api?.getState('playing')) onFirstFrame();
    if (!api || session.viewEnd !== null) return;

    const now = Date.now();
    accrueTime(now);

    if (!progressRebuffer) closeRebuffer(true);

    // A held near-end pause that playback resumed from was the viewer's
    commitPendingPause();

    // End pause?
    settlePause(now);

    session.playbackState = 'playing';
    syncStallProgress();
  }

  /**
   * Handle pause.
   *
   * The element fires `pause` just before `ended` when the media runs out,
   * in the same task, and the providers emit `playback:ended` synchronously
   * from the element's `ended`. That pause is not the viewer's, so it is not
   * counted: no `pause` beacon, no `pauseCount` increment, no pause duration.
   * A pause while the `ended` state is already set is dropped at once. A
   * pause near the end of VOD media is held for one macrotask
   * (`setTimeout(0)`): `onEnded()` discards it, and otherwise it is counted
   * as the viewer's, with its own time and position. A pause anywhere else
   * is counted immediately. Every pause still settles a pending play request
   * and closes an open rebuffer. A pause after the view's viewEnd is ignored.
   */
  function onPause(): void {
    if (!api || session.viewEnd !== null) return;

    accrueTime();

    stopStallProgress();
    // A stall that ends in a pause rather than a resume still closes.
    closeRebuffer(true);

    // A pause settles any request still waiting for its first frame
    cancelFrameConfirmation();
    playRequestPending = false;
    session.playbackState = 'paused';

    if (api.getState('ended') === true || pendingPause) return;

    const now = Date.now();
    const currentTime = api.getState('currentTime');

    if (isNearEndOfMedia()) {
      pendingPause = {
        time: now,
        currentTime,
        timer: setTimeout(commitPendingPause, 0),
      };
      return;
    }

    recordPause(now, currentTime);
  }

  /**
   * Count a viewer pause: `pauseCount`, the start of its duration, and the
   * `pause` beacon.
   *
   * @param time - When the pause happened
   * @param currentTime - The position it happened at
   */
  function recordPause(time: number, currentTime: number): void {
    session.pauseCount++;
    pauseStartTime = time;

    sendBeacon('pause', { currentTime });
  }

  /**
   * Count a held near-end pause as the viewer's (see onPause). No-op when
   * none is held. Called when its deferral runs out, and before anything
   * that would otherwise leave it held: playback resuming, the view ending,
   * the page unloading, a new view starting.
   */
  function commitPendingPause(): void {
    if (!pendingPause) return;

    const { time, currentTime, timer } = pendingPause;
    clearTimeout(timer);
    pendingPause = null;
    recordPause(time, currentTime);
  }

  /**
   * Drop a held near-end pause: `ended` followed it, so it was the
   * element's. No-op when none is held.
   */
  function discardPendingPause(): void {
    if (!pendingPause) return;

    clearTimeout(pendingPause.timer);
    pendingPause = null;
  }

  /**
   * Whether a VOD position is within half a second of a known duration.
   *
   * Only a reason to hold a pause until `ended` has had its chance, never
   * proof of the end on its own: a viewer can pause there too.
   *
   * @returns True when a pause now may be the element's end-of-media pause
   */
  function isNearEndOfMedia(): boolean {
    if (!api) return false;
    if (resolveIsLive() === true || api.getState('live') === true) return false;

    const duration = api.getState('duration');
    const currentTime = api.getState('currentTime');
    return typeof duration === 'number' && Number.isFinite(duration) && duration > 0
      && typeof currentTime === 'number' && currentTime >= duration - 0.5;
  }

  /**
   * Record the view's progress from a `playback:timeupdate`.
   *
   * The position is the payload's, the duration the state's, and only while
   * the duration is known. Core's load() zeroes both in state but emits no
   * timeupdate, so the outgoing view's last snapshot survives the reset for
   * its `completionRate`. accrueTime() records the same pair from state, as a
   * fallback for a provider that emits no timeupdate.
   *
   * @param payload - The `playback:timeupdate` payload, `{ currentTime }`
   */
  function onTimeUpdate(payload?: { currentTime?: number }): void {
    if (!api) return;

    const currentTime = payload?.currentTime;
    if (typeof currentTime === 'number' && Number.isFinite(currentTime) && currentTime > playRequestPosition) {
      confirmFirstFrame('progress');
    }
    const duration = api.getState('duration');
    if (
      typeof currentTime === 'number' && Number.isFinite(currentTime)
      && typeof duration === 'number' && Number.isFinite(duration) && duration > 0
    ) {
      lastKnownCurrentTime = currentTime;
      lastKnownDuration = duration;
    }
  }

  /**
   * Handle buffering/waiting. Ignored after the view's viewEnd.
   */
  function onWaiting(): void {
    if (!api || session.viewEnd !== null) return;

    // Only count as rebuffer if we've started playing AND are not
    // mid-seek (seeks trigger waiting which is not a rebuffer).
    if (session.firstFrameTime !== null && !isRebuffering && waitingSince === null && !api.getState('seeking')) {
      // Time up to the stall was spent playing
      accrueTime();
      waitingSince = Date.now();
      stopStallProgress();
      if (rebufferGraceMs === 0) {
        openRebuffer(waitingSince);
        waitingSince = null;
      } else {
        graceTimer = setTimeout(() => {
          if (waitingSince !== null && !api?.getState('seeking')) {
            openRebuffer(waitingSince);
          }
          cancelPendingRebuffer();
        }, rebufferGraceMs);
      }
    }
  }

  /**
   * Count a confirmed stall, including its grace in the measured duration.
   * The beacon timestamp stays the send time, never backdated to waiting.
   * @param startedAt - Time of the original waiting or last progress
   * @param cause - Signal that confirmed the rebuffer
   */
  function openRebuffer(startedAt: number, cause: 'waiting' | 'progress' | 'reconnect' = 'waiting'): void {
    accrueTime();
    isRebuffering = true;
    rebufferStartTime = startedAt;
    session.rebufferCount++;
    sendBeacon('rebufferStart', {
      cause,
      rebufferCount: session.rebufferCount,
      currentTime: api?.getState('currentTime'),
    });
  }

  /** Drop unconfirmed waiting without counting or beaconing a rebuffer. */
  function cancelPendingRebuffer(): void {
    // Credit pending waiting as watch time before clearing its play-time guard.
    if (waitingSince !== null) accrueTime();
    if (graceTimer !== null) clearTimeout(graceTimer);
    graceTimer = null;
    waitingSince = null;
  }

  /**
   * Handle seeking in an open view: count the seek and route its beacon
   * through the per-view emission window (HEI-SCARLETT-42). Ignore seeks
   * after viewEnd, while no view is open; a play request or a new source's
   * load starts the next one.
   *
   * The raw accounting is unbounded by design: every request increments
   * `seekCount`, reserves one element echo (expiring unused ones), marks a
   * live seek for latency classification and cancels pending waiting,
   * whether or not it produces a beacon. The window bounds only emission:
   * the first request of a burst sends at once, a scrub sends its latest
   * target once per second, and the trailing beacon reads the cumulative
   * `seekCount` at emission.
   *
   * `seekTo` is the seek target from the event payload. Core emits
   * `playback:seeking` before it writes `currentTime`, so the state still
   * holds the position the seek started from; it is only the fallback for an
   * emit without a finite `time`. The target is resolved to a scalar at
   * request time and never re-read at the trailing flush.
   *
   * @param payload - The `playback:seeking` payload, `{ time }` (the target)
   */
  function onSeeking(payload?: { time?: number }): void {
    if (!api || session.viewEnd !== null) return;

    stopStallProgress();
    cancelFrameConfirmation();
    markLiveSeek();
    cancelPendingRebuffer();
    const now = Date.now();
    // Coalesced requests can leave unused echoes. Do not renew expired ones.
    if (now - lastBusSeekAt > 1000) pendingEchoes = 0;
    pendingEchoes++;
    lastBusSeekAt = now;
    session.seekCount++;

    const target = payload?.time;
    seekWindow.request(
      typeof target === 'number' && Number.isFinite(target)
        ? target
        : api.getState('currentTime')
    );
  }

  /**
   * Handle playback ended: `completed` for VOD, `liveEnded` for a live
   * stream, whose end is the broadcast's, not the viewer finishing it.
   */
  function onEnded(): void {
    // The pause just before this was the element's, not the viewer's
    discardPendingPause();
    accrueTime();
    session.playbackState = 'ended';
    session.exitType = resolveIsLive() === true ? 'liveEnded' : 'completed';
    sendViewEnd();
  }

  /**
   * Context for an error beacon: whether the browser reports itself online,
   * and the playing source's host name (no scheme, path, query or fragment).
   * @returns `online`, and `sourceHost` when the source has one
   */
  function errorContext(): { online?: boolean; sourceHost?: string } {
    const context: { online?: boolean; sourceHost?: string } = {};
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      context.online = navigator.onLine;
    }
    const host = sourceHost(api?.getState('source')?.src);
    if (host) context.sourceHost = host;
    return context;
  }

  /**
   * Handle errors (from media:error subscription).
   *
   * An error after the view's viewEnd belongs to no open view: no beacon,
   * no count. A fatal error marked `detail.reconnecting` is sent as a
   * warning and leaves the view open; the outage is reported by
   * onReconnecting and onRecovered.
   */
  function onError(payload: { error: Error }): void {
    if (session.viewEnd !== null) return;
    const error = payload.error;
    session.errorCount++;
    const category = classifyError(error as Error & { code?: unknown; detail?: unknown });
    const fatal = (error as Error & { fatal?: boolean }).fatal === true;
    // A fatal the provider will reconnect from does not end the view
    const terminal = fatal && !markedReconnecting((error as Error & { detail?: unknown }).detail);
    if (terminal) session.fatalErrorCategory = category;
    else session.warningCount++;

    const errorEvent: ErrorEvent & { category?: ErrorCategory; detail?: unknown } = {
      time: Date.now(),
      type: error.name || 'Error',
      message: error.message || 'Unknown error',
      fatal,
      code: (error as any).code,
      category,
      detail: retainedDetail((error as Error & { detail?: unknown }).detail),
    };

    session.errors.push(errorEvent);
    // Cap errors array to prevent memory growth during long sessions
    if (session.errors.length > 100) {
      session.errors = session.errors.slice(-100);
    }

    sendBeacon('error', {
      errorType: errorEvent.type,
      errorMessage: safeErrorMessage(errorEvent.message),
      ...((typeof (error as any).code === 'string' || typeof (error as any).code === 'number')
        ? { errorCode: (error as any).code } : {}),
      fatal: errorEvent.fatal,
      errorCategory: category,
      errorSeverity: terminal ? 'fatal' : 'warning',
      ...errorDetail((error as Error & { detail?: unknown }).detail),
      ...errorContext(),
    });

    if (terminal) {
      accrueTime();
      session.playbackState = 'error';
      session.exitType = 'error';
      sendViewEnd();
    }
  }

  /**
   * Handle core error events (in addition to media:error).
   *
   * Core errors (e.g. provider not found, plugin init failure) are not
   * reported through media:error but should still be counted and sent.
   *
   * The payload is a `PlayerError`, a plain object: core's ErrorHandler may
   * wrap an `Error` in `originalError`, while providers (the HLS fatal path)
   * emit `{ code, message, fatal }` with no `Error` at all. An `Error` keeps
   * its `name` as the error type; a structured error without one reports its
   * `code`. Either way `errorCode` carries the code when there is one. A
   * payload with neither a string `code` nor a string `message` is sent as a
   * generic `CoreError`, never dropped; an error after the view's viewEnd is
   * ignored. A fatal error marked
   * `detail.reconnecting` is sent as a warning and leaves the view open.
   *
   * @param err - The core `PlayerError`, or a hand-built payload
   * @param pluginName - Set for a plugin init failure: the beacon names the plugin
   */
  function onCoreError(err: any, pluginName?: string): void {
    if (!err || session.viewEnd !== null) return;
    // The same Error as a held plugin:error: one failure, one beacon, naming the plugin
    const held = pendingPluginError;
    if (held && !pluginName && err.originalError !== undefined && err.originalError === held.cause) {
      pendingPluginError = null;
      clearTimeout(held.timer);
      pluginName = held.name;
    }
    const original = err.originalError || err;
    const code: string | undefined =
      typeof err.code === 'string' ? err.code
        : typeof original.code === 'string' ? original.code
          : undefined;

    let type: string;
    let message: string;
    if (original instanceof Error) {
      type = original.name || 'CoreError';
      message = original.message || 'Unknown core error';
    } else if (code !== undefined || typeof err.message === 'string') {
      // Only strings reach the beacon: a structured `name` or `message` on a
      // hand-built payload falls back rather than being serialised in.
      const name = typeof err.name === 'string' ? err.name : '';
      type = code || name || 'CoreError';
      message = (typeof err.message === 'string' && err.message) || 'Unknown core error';
    } else {
      // No string code or message: still a failure, and the one that used to
      // vanish. Reported generically rather than dropped.
      type = 'CoreError';
      message = 'Unknown core error';
    }

    if (pluginName) message = `Plugin ${pluginName}: ${message}`;

    session.errorCount++;
    const category = classifyError(err);
    const fatal = err.fatal === true;
    // A fatal the provider will reconnect from does not end the view
    const terminal = fatal && !markedReconnecting(err.detail);
    if (terminal) session.fatalErrorCategory = category;
    else session.warningCount++;
    const errorEvent: ErrorEvent & { category?: ErrorCategory; detail?: unknown } = {
      time: Date.now(),
      type,
      message,
      fatal,
      code,
      category,
      detail: retainedDetail(err.detail),
    };

    session.errors.push(errorEvent);
    if (session.errors.length > 100) {
      session.errors = session.errors.slice(-100);
    }

    sendBeacon('error', {
      errorType: errorEvent.type,
      errorMessage: safeErrorMessage(errorEvent.message),
      ...(code !== undefined ? { errorCode: code } : {}),
      fatal: errorEvent.fatal,
      errorCategory: category,
      errorSeverity: terminal ? 'fatal' : 'warning',
      ...errorDetail(err.detail),
      ...errorContext(),
    });

    if (terminal) {
      accrueTime();
      session.playbackState = 'error';
      session.exitType = 'error';
      sendViewEnd();
    }
  }

  /**
   * Handle quality/bitrate changes. Ignored after the view's viewEnd.
   */
  function onQualityChange(payload: { quality: string; auto: boolean }): void {
    if (!api || session.viewEnd !== null) return;

    const now = Date.now();
    session.qualityChanges++;

    // Try to get bitrate from quality levels
    const qualities = api.getState('qualities');
    const currentQuality = qualities.find((q: QualityLevel) => q.id === payload.quality);

    if (currentQuality) {
      // A level with no known bitrate (0) leaves the bitrate fields null
      // rather than averaging a 0 into them
      if (currentQuality.bitrate > 0) recordBitrate(now, currentQuality);

      sendBeacon('qualityChange', {
        bitrate: currentQuality.bitrate,
        width: currentQuality.width,
        height: currentQuality.height,
        auto: payload.auto,
      });
    }
  }

  /**
   * Add a level's bitrate to the history and to `maxBitrate`.
   *
   * @param now - When playback switched to the level
   * @param currentQuality - The level switched to, with a known bitrate
   */
  function recordBitrate(now: number, currentQuality: QualityLevel): void {
    const bitrateChange: BitrateChange = {
      time: now,
      bitrate: currentQuality.bitrate,
      width: currentQuality.width,
      height: currentQuality.height,
    };

    session.bitrateHistory.push(bitrateChange);
    // Cap bitrate history to prevent memory growth during long sessions
    if (session.bitrateHistory.length > 500) {
      session.bitrateHistory = session.bitrateHistory.slice(-500);
    }

    if (session.maxBitrate === null || currentQuality.bitrate > session.maxBitrate) {
      session.maxBitrate = currentQuality.bitrate;
    }
  }

  /**
   * Record a live latency reading.
   *
   * Accumulated rather than beaconed: the provider emits this several times a
   * second, and one beacon per reading would be a denial of service against
   * the host's own endpoint. The heartbeat and viewEnd payloads carry the
   * mean, p95 and max instead.
   *
   * Only readings at the live edge are latency. A reading before the view's
   * first frame is dropped (the position is not yet where playback will be),
   * and so is one taken while the viewer watches the DVR window after a seek:
   * that offset is the viewer's choice, not delivery latency. A viewer who
   * drifts behind without seeking is still sampled.
   *
   * After a seek the first reading with `seeking` false decides, from the
   * `liveEdge` state, whether the view is back at the edge or in DVR mode.
   * The provider emits `live:latency` before it writes `liveEdge` for the
   * same reading (hls `applyLiveMetrics`), so the decision waits for its edge
   * event or a microtask. A following reading finishes the preceding one
   * before its own edge flag is written; a new seek discards a pending reading.
   *
   * @param payload - Latency behind the live edge, in seconds
   */
  function onLiveLatency(payload: { latency: number }): void {
    pendingLiveReading?.();
    if (session.firstFrameTime === null) return;
    if (liveMode === 'edge') {
      latencySampler.add(payload.latency);
      return;
    }
    if (api?.getState('seeking')) return;

    const reading = session;
    const finish = () => {
      if (pendingLiveReading !== finish) return;
      pendingLiveReading = null;
      if (!api || session !== reading || session.viewEnd !== null || api.getState('seeking')) return;
      settleLiveMode();
      if (liveMode === 'edge') latencySampler.add(payload.latency);
    };
    pendingLiveReading = finish;
    void Promise.resolve().then(finish);
  }

  /**
   * Finish a pending fresh reading with its edge flag, and leave DVR mode
   * when playback reaches the live edge again. Without a pending reading,
   * an edge change does not settle an awaiting seek.
   *
   * @param payload - The `live:edgechange` payload
   */
  function onLiveEdgeChange(payload: { atEdge: boolean }): void {
    pendingLiveReading?.();
    if (!api || session.viewEnd !== null) return;
    if (liveMode === 'dvr' && payload.atEdge) setLiveMode('edge');
  }

  /**
   * Mark a seek on a live view: latency readings wait for the first fresh
   * reading after the seek settles. No-op on VOD.
   */
  function markLiveSeek(): void {
    if (resolveIsLive() !== true && api?.getState('live') !== true) return;
    pendingLiveReading = null;
    setLiveMode('awaiting');
  }

  /**
   * Decide a pending or DVR live mode from the `liveEdge` state: at the edge,
   * sampling resumes; behind it, the view is in DVR mode. No-op at the edge
   * or while a seek is still in progress.
   */
  function settleLiveMode(): void {
    if (liveMode === 'edge' || !api || api.getState('seeking')) return;
    setLiveMode(api.getState('liveEdge') === true ? 'edge' : 'dvr');
  }

  /**
   * Switch live mode, accruing first so each stretch of play time is credited
   * to the mode it was spent in.
   *
   * @param next - The mode to switch to
   */
  function setLiveMode(next: typeof liveMode): void {
    if (next === liveMode) return;
    accrueTime();
    liveMode = next;
  }

  /**
   * Record the stream turning out to be effectively low latency.
   *
   * Sticky for the session, and separate from the latency readings because the
   * event can fire before the first one: `hlsLevelLoaded` announces effective
   * LL from the manifest, ahead of any `timeupdate`.
   *
   * @param payload - Whether low latency is effective
   */
  function onLowLatencyChange(payload: { enabled: boolean }): void {
    if (payload.enabled) latencySampler.markLowLatency();
  }

  /**
   * Handle page visibility change. Ignored after the view's viewEnd, whose
   * exit type stands.
   */
  function onVisibilityChange(): void {
    if (session.viewEnd !== null) return;
    syncStallProgress();
    if (document.hidden) {
      session.exitType = 'background';
      // A held player seek target goes out ahead of the heartbeat/flush.
      seekWindow.flushPending(false);
      const hideNow = Date.now();
      if (lastHideHeartbeatAt === null || hideNow - lastHideHeartbeatAt >= HIDE_HEARTBEAT_DEBOUNCE_MS) {
        lastHideHeartbeatAt = hideNow;
        sendHeartbeat();
      }
      transport.flush();
    } else {
      // Reset exitType when returning to foreground so that a subsequent
      // pagehide does not inherit the stale 'background' label.
      session.exitType = null;
      transport.flush();
    }
  }

  /**
   * Handle page unload (beforeunload + pagehide).
   *
   * `pagehide` is essential for iOS Safari where `beforeunload` is not
   * reliably fired. Both handlers use `sendUnloadBeacon` which falls back
   * to `navigator.sendBeacon` (the only API that survives process
   * termination).
   */
  function onBeforeUnload(): void {
    if (session.viewEnd) return;

    // The page is going away: fold an open rebuffer's time into
    // rebufferDuration, but without its own beacon - only the unload viewEnd
    // below is sent.
    const viewEnd = finalizeView(false);

    if (!session.exitType) {
      session.exitType = 'abandoned';
    }
    // The same metrics as sendViewEnd(), latency included: an abandoned live
    // view is the one most worth having it for
    sendUnloadBeacon('viewEnd', viewEndMetrics(viewEnd));
  }

  // === Plugin Interface ===

  return {
    id: 'analytics',
    name: 'Analytics',
    version: PLUGIN_VERSION,
    type: 'analytics',
    description: 'Quality of Experience and engagement analytics',

    /** Begin the first view and subscribe to player and page events. @param pluginApi - Core plugin API. */
    async init(pluginApi: IPluginAPI): Promise<void> {
      api = pluginApi;
      // A prior destroy() permanently silences its transport; a re-init needs
      // a fresh instance or every beacon of the new lifecycle is dropped.
      transport.destroy();
      transport = createPluginTransport();
      lastHideHeartbeatAt = null;
      statePlaying = api.getState('playing') === true;
      // A source already loaded when the plugin starts (an init after load())
      // is the one whose provider re-writes must not reopen a closed view
      const initialSrc = api.getState('source')?.src;
      lastSourceKey = typeof initialSrc === 'string' && initialSrc !== '' ? sourceKey(initialSrc) : null;
      viewContext = pageContext(mergedConfig.playerInitTime);

      // First view: viewStart and the heartbeat
      startView();
      flushPreInitEvents();

      // Subscribe to player events
      const unsubPlay = api.on('playback:play', onPlayEvent);
      const unsubState = api.subscribeToState(onStateChange);
      const unsubMetadata = api.on('media:loadedmetadata', onLoadedMetadata);
      const unsubPause = api.on('playback:pause', onPause);
      const unsubWaiting = api.on('media:waiting', onWaiting);
      const unsubSeeking = api.on('playback:seeking', onSeeking);
      const unsubEnded = api.on('playback:ended', onEnded);
      const unsubTimeUpdate = api.on('playback:timeupdate', onTimeUpdate);
      const unsubSeeked = api.on('playback:seeked', onSeekEnded);
      const unsubError = api.on('media:error', onError);
      const unsubCoreError = api.on('error', onCoreError);
      const unsubPluginError = api.on('plugin:error', onPluginError);
      // Absent from a core older than this event: it just never fires
      const unsubBlocked = api.on('playback:blocked', onPlayBlocked);
      const unsubRecovered = api.on('error:recovered', onRecovered);
      const unsubReconnecting = api.on('error:reconnecting', onReconnecting);
      const unsubUnloaded = api.on('source:unloaded', onSourceUnloaded);
      const unsubQuality = api.on('quality:change', onQualityChange);
      const unsubSegment = api.on('media:segment', onSegment);
      // Live latency. The HLS provider emits this at the timeupdate cadence
      // for live content only, so a VOD session records nothing and the live
      // keys stay out of its beacons entirely.
      const unsubLatency = api.on('live:latency', onLiveLatency);
      const unsubEdgeChange = api.on('live:edgechange', onLiveEdgeChange);
      const unsubLowLatency = api.on('live:lowlatency', onLowLatencyChange);
      // A playlist track change is a new video once its source loads
      const unsubPlaylist = api.on('playlist:change', onPlaylistChange);

      cleanupFns.push(
        unsubPlay,
        unsubState,
        unsubMetadata,
        unsubPause,
        unsubWaiting,
        unsubSeeking,
        unsubEnded,
        unsubError,
        unsubCoreError,
        unsubPluginError,
        unsubBlocked,
        unsubRecovered,
        unsubReconnecting,
        unsubUnloaded,
        unsubQuality,
        unsubSegment,
        unsubLatency,
        unsubEdgeChange,
        unsubLowLatency,
        unsubPlaylist,
        unsubTimeUpdate,
        unsubSeeked
      );

      // Page lifecycle events
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('beforeunload', onBeforeUnload);
      window.addEventListener('pagehide', onBeforeUnload);

      cleanupFns.push(() => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('beforeunload', onBeforeUnload);
        window.removeEventListener('pagehide', onBeforeUnload);
      });

      api.logger.info('Analytics plugin initialized', {
        viewId: session.viewId,
        videoId: video.videoId,
      });
    },

    /** End an open view, flush pending batches and remove all listeners. */
    async destroy(): Promise<void> {
      // Stop heartbeat
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }

      // Send final view end if not already sent
      flushPluginError();
      preInitEvents = [];
      if (hasSession && !session.viewEnd) {
        session.exitType = session.exitType || 'abandoned';
        sendViewEnd();
      }
      transport.flush();
      transport.destroy();
      // No stale hide-debounce state survives a destroyed plugin.
      lastHideHeartbeatAt = null;

      discardPendingPause();
      cancelPendingRebuffer();
      cancelFrameConfirmation();
      stopStallProgress();
      // Defensive: a finalized view already closed its emission window.
      seekWindow.reset();

      // Cleanup event listeners
      cleanupFns.forEach((fn) => fn());
      cleanupFns = [];

      api?.logger.info('Analytics plugin destroyed');
      api = null;
    },

    // === Public API ===

    /** @returns Current view ID. */
    getViewId(): string | null {
      return hasSession ? session.viewId : null;
    },

    /** @returns Current session ID. */
    getSessionId(): string | null {
      return hasSession ? session.sessionId : null;
    },

    /** @returns QoE v2 score or null after fatal access denial. */
    getQoEScore(): number | null {
      return getQoEScore();
    },

    /** Set the identity mode for the next view; current IDs remain unchanged. @param anonymous - Disable storage for future views. */
    setAnonymous(anonymous: boolean): void {
      nextAnonymous = anonymous;
    },

    /** @returns Shallow snapshot of the current view metrics. */
    getMetrics(): Partial<ViewSession> {
      return { ...session };
    },

    /** Switch videos at a view boundary, ignoring same-video token refreshes. @param next - New video metadata. @throws Error if videoId is missing. */
    setVideo(next: AnalyticsVideo): void {
      if (!next || typeof next.videoId !== 'string' || next.videoId === '') {
        throw new Error('Analytics setVideo() requires videoId');
      }
      // The host named the video; a playlist track still waiting to load
      // must not replace it at the next load.
      pendingTrack = null;
      // Moving to another video leaves the playlist track behind, so loading
      // that track again is a return to it, not a reload of the current one.
      if (next.videoId !== video.videoId) {
        currentTrackId = null;
      }
      switchVideo(next);
    },

    /** Send a host event through the normal privacy and transport rules. @param name - Custom event name. @param data - Event fields. */
    trackEvent(name: string, data: Record<string, unknown> = {}): void {
      if (!hasSession) {
        // Before init() there is no view to send on: hold it for the first one.
        // Copied now: the caller may reuse or mutate `data` before init(), and a
        // sent beacon is a snapshot of the call (top-level keys; nested values are shared).
        preInitEvents.push({ name, data: { ...data }, queuedAt: Date.now() });
        if (preInitEvents.length > MAX_PRE_INIT_EVENTS) preInitEvents.shift();
        return;
      }
      sendBeacon(`custom:${name}`, data);
    },

    /**
     * Get synchronous troubleshooting snapshot of player state, provider contributions,
     * whitelisted session metrics and QoE v2.
     *
     * Side-effect free; does not alter heartbeats, timers, sequence numbers or session metrics.
     *
     * @returns AnalyticsDiagnosticsSnapshot adhering to schemaVersion: 1
     */
    getDiagnostics(): AnalyticsDiagnosticsSnapshot {
      const now = Date.now();
      const playerVersion = PKG_VERSION;

      if (!api) {
        return {
          schemaVersion: 1,
          timestamp: now,
          playerVersion,
          viewId: null,
          playbackState: {
            playbackState: 'destroyed',
            playing: false,
            paused: false,
            ended: false,
            buffering: false,
            seeking: false,
            currentTime: null,
            duration: null,
            volume: null,
            muted: null,
            playbackRate: null,
            mediaType: null,
            live: null,
            seekableRange: null,
            liveEdge: null,
            liveLatency: null,
            dimensions: null,
            source: null,
          },
          errors: [],
          providers: {},
          metrics: {
            watchTime: 0,
            playTime: 0,
            settledPlayTime: 0,
            rebufferCount: 0,
            rebufferDuration: 0,
            reconnectCount: 0,
            reconnectDuration: 0,
            settledReconnectDuration: 0,
            pauseCount: 0,
            pauseDuration: 0,
            settledPauseDuration: 0,
            seekCount: 0,
            errorCount: 0,
            warningCount: 0,
            qualityChanges: 0,
            avgBitrate: null,
            maxBitrate: null,
            startupTime: null,
          },
          qoe: {
            score: null,
            version: QOE_VERSION,
          },
        };
      }

      const isViewEnded = !!session.viewEnd;
      const elapsed = isViewEnded ? 0 : Math.max(0, now - lastHeartbeatTime);
      const isActivelyPlaying =
        session.firstFrameTime !== null &&
        session.playbackState === 'playing' &&
        statePlaying &&
        !isRebuffering &&
        waitingSince === null &&
        !isViewEnded;
      const openPlay = isActivelyPlaying ? elapsed : 0;
      const currentWatchTime = session.watchTime + elapsed;
      const currentPlayTime = session.playTime + openPlay;
      const currentPauseDuration = isViewEnded ? session.pauseDuration : pauseDurationAt(now);
      const currentReconnectDuration = isViewEnded ? session.reconnectDuration : reconnectDurationAt(now);
      const currentAvgBitrate = isViewEnded ? session.avgBitrate : computeAvgBitrate(now);

      const metrics: AnalyticsMetricsSnapshot = {
        watchTime: currentWatchTime,
        playTime: currentPlayTime,
        settledPlayTime: session.playTime,
        rebufferCount: session.rebufferCount,
        rebufferDuration: session.rebufferDuration,
        reconnectCount: session.reconnectCount,
        reconnectDuration: currentReconnectDuration,
        settledReconnectDuration: session.reconnectDuration,
        pauseCount: session.pauseCount,
        pauseDuration: currentPauseDuration,
        settledPauseDuration: session.pauseDuration,
        seekCount: session.seekCount,
        errorCount: session.errorCount,
        warningCount: session.warningCount,
        qualityChanges: session.qualityChanges,
        avgBitrate: currentAvgBitrate,
        maxBitrate: Number.isFinite(session.maxBitrate) ? session.maxBitrate : null,
        startupTime: Number.isFinite(session.startupTime) ? session.startupTime : null,
        ...(resolveIsLive() === true
          ? { dvrTime: session.dvrTime + (liveMode === 'dvr' ? openPlay : 0) }
          : {}),
      };

      const qoe: AnalyticsQoESnapshot = {
        score: getQoEScore(),
        version: QOE_VERSION,
      };

      const rawPlaybackState = api.getState('playbackState') || 'idle';
      const currentTime = Number.isFinite(api.getState('currentTime')) ? api.getState('currentTime') : null;
      const duration = Number.isFinite(api.getState('duration')) ? api.getState('duration') : null;
      const volume = Number.isFinite(api.getState('volume')) ? api.getState('volume') : null;
      const playbackRate = Number.isFinite(api.getState('playbackRate')) ? api.getState('playbackRate') : null;

      let mediaType: string | null = null;
      const rawMediaType = api.getState('mediaType');
      if (rawMediaType === 'video' || rawMediaType === 'audio') {
        mediaType = rawMediaType;
      }

      let seekableRange: { start: number; end: number } | null = null;
      const rawSr = api.getState('seekableRange');
      if (
        rawSr &&
        typeof rawSr.start === 'number' &&
        typeof rawSr.end === 'number' &&
        Number.isFinite(rawSr.start) &&
        Number.isFinite(rawSr.end)
      ) {
        seekableRange = { start: rawSr.start, end: rawSr.end };
      }

      const isLive = Boolean(api.getState('live'));
      const liveEdge = isLive
        ? typeof api.getState('liveEdge') === 'boolean'
          ? api.getState('liveEdge')
          : null
        : null;
      const liveLatency =
        isLive && Number.isFinite(api.getState('liveLatency'))
          ? api.getState('liveLatency')
          : null;

      let dimensions: { width: number; height: number } | null = null;
      if (api.container) {
        const video = api.container.querySelector('video') as HTMLVideoElement | null;
        if (video && video.videoWidth > 0 && video.videoHeight > 0) {
          dimensions = { width: video.videoWidth, height: video.videoHeight };
        }
      }

      let source: { hostname: string | null; type?: string | null } | null = null;
      const rawSource = api.getState('source');
      if (rawSource && rawSource.src) {
        source = {
          hostname: typeof rawSource.src === 'string' && rawSource.src.trim() === '' ? null : (sourceHost(rawSource.src) ?? null),
          ...(rawSource.type ? { type: rawSource.type } : {}),
        };
      }

      const playbackState: AnalyticsDiagnosticsPlaybackState = {
        playbackState: rawPlaybackState,
        playing: Boolean(api.getState('playing')),
        paused: Boolean(api.getState('paused')),
        ended: Boolean(api.getState('ended')),
        buffering: Boolean(api.getState('buffering')),
        seeking: Boolean(api.getState('seeking')),
        currentTime,
        duration,
        volume,
        muted: typeof api.getState('muted') === 'boolean' ? api.getState('muted') : false,
        playbackRate,
        mediaType,
        live: isLive,
        seekableRange,
        liveEdge,
        liveLatency,
        dimensions,
        source,
      };

      let providers: Record<string, unknown> = {};
      if (typeof (api as any)?.getProviderDiagnostics === 'function') {
        try {
          const raw: unknown = (api as any).getProviderDiagnostics();
          if (isPlainRecord(raw)) providers = raw;
        } catch {
          providers = {};
        }
      }

      const errors: AnalyticsDiagnosticError[] = (session.errors || []).slice(-20).map((err) => {
        // Only known enum strings leave the snapshot; an error name or a
        // host-supplied code becomes the unknown marker.
        const rawCode = (err as any).code;
        const code = typeof rawCode === 'string' && KNOWN_ERROR_CODES.has(rawCode) ? rawCode : 'UNKNOWN_ERROR';
        const rawCategory = (err as any).category;
        const category =
          typeof rawCategory === 'string' && KNOWN_ERROR_CATEGORIES.has(rawCategory) ? rawCategory : 'unknown';
        const fatal = Boolean(err.fatal);
        const timestamp = Number.isFinite(err.time) ? err.time : Date.now();
        const entry: AnalyticsDiagnosticError = {
          code,
          category,
          fatal,
          timestamp,
        };
        const detail = (err as any).detail;
        if (detail && typeof detail === 'object') {
          const d = errorDetail(detail);
          if (Object.keys(d).length > 0) {
            entry.detail = d;
          }
        }
        return entry;
      });

      return {
        schemaVersion: 1,
        timestamp: now,
        playerVersion,
        viewId: session.viewId,
        playbackState,
        errors,
        providers,
        metrics,
        qoe,
      };
    },
  };
}

// Default export
export default createAnalyticsPlugin;
