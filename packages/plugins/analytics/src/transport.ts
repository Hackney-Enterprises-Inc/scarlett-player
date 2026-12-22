import type { AnalyticsConfig, BeaconPayload } from './types';
import { isHttpsUrl, safeStringify } from './helpers';

const TOKEN_BURST = 15;
const TOKEN_REFILL_MS = 500;
const QUEUE_MAX = 50;
const CIRCUIT_FAILURE_THRESHOLD = 5;
const CIRCUIT_OPEN_MS = 300_000;
const BACKOFF_MAX_BASE = 30_000;
const RETRY_AFTER_MIN = 1_000;
const RETRY_AFTER_MAX = 300_000;
const MAX_BATCH_BYTES = 60_000;

/** Opt-in batch: sentAt is wire dispatch time, stamped after asynchronous headers resolve. */
export interface BatchEnvelope {
  batch: 1;
  sentAt: number;
  events: BeaconPayload[];
}

interface PendingBatchBody {
  body: (sentAt: number) => string;
  settled: boolean;
}

/** Optional injectable clock and random source for deterministic transport testing. */
export interface TransportRuntime {
  /** Epoch/monotonic clock in milliseconds; defaults to `Date.now`. */
  now?: () => number;
  /** Uniform random source in `[0, 1)`; defaults to `Math.random`. */
  random?: () => number;
}

/**
 * Dispatch individual 1.19.3 beacons or opt-in, bounded batches with burst rate limiting,
 * bounded FIFO queueing, 429/5xx backoff, and a circuit breaker.
 *
 * @param config - Analytics configuration.
 * @param logger - Debug logger for header-resolution failures.
 * @param isOptedOut - Live privacy check at dispatch time.
 * @param runtime - Optional clock and random overrides for deterministic tests.
 * @returns Transport methods for ordinary/unload dispatch, flush, and teardown.
 */
export function createTransport(
  config: AnalyticsConfig,
  logger: { debug(message: string, data?: unknown): void },
  isOptedOut: () => boolean,
  runtime?: TransportRuntime
): {
  send(payload: BeaconPayload): void;
  sendUnload(payload: BeaconPayload): void;
  flush(): void;
  flushUnload(): void;
  destroy(): void;
} {
  const now = runtime?.now ?? (() => Date.now());
  const random = runtime?.random ?? (() => Math.random());
  const batch = config.batch;
  const enabled = Boolean(batch);
  const options = typeof batch === 'object' ? batch : {};
  const intervalMs =
    typeof options.intervalMs === 'number' && Number.isFinite(options.intervalMs) && options.intervalMs > 0
      ? options.intervalMs
      : 10000;
  const maxEvents =
    typeof options.maxEvents === 'number' && Number.isFinite(options.maxEvents) && options.maxEvents >= 1
      ? Math.floor(options.maxEvents)
      : 20;

  /** Queued events, each serialized when the transport accepted it. */
  const queue: string[] = [];
  /** Batched bodies removed from the queue but still waiting for asynchronous headers. */
  const pendingBatches: PendingBatchBody[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let tokens = TOKEN_BURST;
  let lastRefillAt = now();
  let backoffUntil = 0;
  let consecutiveFailures = 0;
  let circuitOpenUntil = 0;
  let halfOpenInFlight = false;
  let batchDueAt = 0;
  let destroyed = false;
  /**
   * Raised by any `sendUnload()` call that reaches the send, not only a
   * final viewEnd: once the guards pass (not destroyed/blocked, no
   * `customBeacon`, circuit not open) the generation increments
   * unconditionally, including for non-viewEnd payloads such as
   * `finalizeView(false)`'s held trailing seek arriving via `emitUnload` ->
   * `sendUnloadBeacon('seeking')`. An unbatched post captures the generation
   * when accepted and is suppressed if its dispatch is deferred past a later
   * unload; if `beforeSend` then drops the viewEnd, earlier unbatched posts
   * still waiting on headers are suppressed even though no viewEnd went out.
   * A post accepted after the unload - a bfcache-restored or cancelled-unload
   * page's new view on this same transport - captures the current generation
   * and dispatches normally.
   *
   * Residual 1.28.3 contract: in unbatched mode, a headers-pending post
   * accepted before the unload is suppressed by design. This includes
   * an earlier view's pending viewEnd and `finalizeView(false)`'s same-task
   * held beacons (`flushPluginError`, `commitPendingPause`, `seekWindow.end`)
   * when `headers` is a function. Batched bodies are retained instead and the
   * final unload path sends them exactly once.
   */
  let unloadGeneration = 0;

  const bytes = (body: string) => new TextEncoder().encode(body).length;
  // Events are snapshotted as JSON when accepted, so a caller mutating a
  // payload afterwards (during a headers() wait or a batch interval) cannot
  // change what is sent; only the wire-only sentAt is added at dispatch.
  // A same-width dispatch-time placeholder keeps the queue size check bounded.
  const bodyFor = (events: string[], sentAt = 1000000000000) =>
    `{"batch":1,"sentAt":${sentAt},"events":[${events.join(',')}]}`;
  /** @param json - An event serialized at accept time. @returns A factory adding `sentAt` as its last key. */
  const singleBody = (json: string) => (sentAt: number) =>
    json.length > 2 && json.endsWith('}') ? `${json.slice(0, -1)},"sentAt":${sentAt}}` : `{"sentAt":${sentAt}}`;

  /** Stop the pending flush/drain timer. */
  function clearTimer(): void {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  /** Drop pending work whenever an active privacy signal is observed. */
  function blocked(): boolean {
    if (!isOptedOut()) return false;
    clearTimer();
    queue.length = 0;
    return true;
  }

  /** Settle a retained batched body so it can neither dispatch nor unload twice. */
  function settlePendingBatch(pendingBatch: PendingBatchBody | undefined): void {
    if (!pendingBatch || pendingBatch.settled) return;
    pendingBatch.settled = true;
    const index = pendingBatches.indexOf(pendingBatch);
    if (index !== -1) pendingBatches.splice(index, 1);
  }

  /** Claim retained batched bodies for the unload path, preventing a later duplicate dispatch. */
  function claimPendingBatches(): PendingBatchBody[] {
    const batches = pendingBatches.splice(0);
    for (const batch of batches) batch.settled = true;
    return batches;
  }

  /** Whether the circuit breaker cooldown is currently active. */
  function isCircuitOpen(t: number): boolean {
    return circuitOpenUntil > 0 && t < circuitOpenUntil;
  }

  /** Refill fractional tokens monotonically without crediting backward clock jumps. */
  function refillTokens(): number {
    const currentNow = now();
    const elapsed = Math.max(0, currentNow - lastRefillAt);
    if (currentNow > lastRefillAt) {
      tokens = Math.min(TOKEN_BURST, tokens + elapsed / TOKEN_REFILL_MS);
      lastRefillAt = currentNow;
    }
    return currentNow;
  }

  /** Enqueue one serialized event with FIFO drop-oldest cap of 50. */
  function enqueue(json: string): void {
    if (queue.length >= QUEUE_MAX) queue.shift();
    queue.push(json);
  }

  /** Extract a case-insensitive Retry-After header from a Response or mock object. */
  function getRetryAfterHeader(res: unknown): string | null {
    if (!res || typeof res !== 'object') return null;
    const headers = (res as { headers?: unknown }).headers;
    if (!headers || typeof headers !== 'object') return null;
    if (typeof (headers as { get?: unknown }).get === 'function') {
      const getter = (headers as { get(name: string): string | null | undefined }).get.bind(headers);
      return getter('Retry-After') ?? getter('retry-after') ?? null;
    }
    for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
      if (key.toLowerCase() === 'retry-after' && typeof value === 'string') return value;
    }
    return null;
  }

  /** Parse Retry-After delta-seconds or HTTP-date into clamped milliseconds `[1000, 300000]`. */
  function parseRetryAfterMs(raw: string | null, currentNow: number): number | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\+?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
      const seconds = Number(trimmed);
      if (!Number.isFinite(seconds)) return null;
      return Math.min(RETRY_AFTER_MAX, Math.max(RETRY_AFTER_MIN, Math.round(seconds * 1000)));
    }
    if (/^-(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return null;
    if (!/\d{4}|\d{2}:\d{2}/.test(trimmed)) return null;
    const parsedDate = Date.parse(trimmed);
    if (!Number.isFinite(parsedDate)) return null;
    return Math.min(RETRY_AFTER_MAX, Math.max(RETRY_AFTER_MIN, parsedDate - currentNow));
  }

  /** Compute jittered exponential backoff (`0.5x..1.0x` of `1s * 2^(n-1)`, base capped at `30s`). */
  function computeBackoffMs(failures: number): number {
    const base = Math.min(BACKOFF_MAX_BASE, 1000 * 2 ** (failures - 1));
    const rawRandom = random();
    const r = Number.isFinite(rawRandom) ? Math.min(1, Math.max(0, rawRandom)) : 0.5;
    return Math.round(base * (0.5 + 0.5 * r));
  }

  /** Schedule a single timer for the next allowed drain or batch deadline. */
  function scheduleDrain(): void {
    clearTimer();
    if (destroyed || blocked()) return;
    if (queue.length === 0 || halfOpenInFlight) return;
    const currentNow = refillTokens();
    if (isCircuitOpen(currentNow)) {
      queue.length = 0;
      return;
    }
    const tokenWait = tokens >= 1 ? 0 : Math.ceil((1 - tokens) * TOKEN_REFILL_MS);
    const backoffWait = Math.max(0, backoffUntil - currentNow);
    const batchWait = enabled ? Math.max(0, batchDueAt - currentNow) : 0;
    const wait = Math.max(tokenWait, backoffWait, batchWait);
    timer = setTimeout(() => {
      timer = null;
      drainOne();
    }, wait);
  }

  /** Record a 2xx/3xx or missing-status completion, closing half-open when probing. */
  function handleSuccess(wasHalfOpenProbe: boolean): void {
    if (destroyed || blocked()) {
      if (wasHalfOpenProbe) halfOpenInFlight = false;
      return;
    }
    consecutiveFailures = 0;
    if (wasHalfOpenProbe) {
      circuitOpenUntil = 0;
      halfOpenInFlight = false;
      backoffUntil = 0;
      if (queue.length > 0) scheduleDrain();
      return;
    }
    if (queue.length > 0 && timer === null) scheduleDrain();
  }

  /** Record a non-429 4xx response: no backoff, and the consecutive-failure streak resets. */
  function handleClientError(wasHalfOpenProbe: boolean): void {
    if (destroyed || blocked()) {
      if (wasHalfOpenProbe) halfOpenInFlight = false;
      return;
    }
    consecutiveFailures = 0;
    if (wasHalfOpenProbe) {
      circuitOpenUntil = 0;
      halfOpenInFlight = false;
      backoffUntil = 0;
    }
    if (queue.length > 0 && (wasHalfOpenProbe || timer === null)) scheduleDrain();
  }

  /** Record a 429, 5xx, rejected, or throwing fetch; arm backoff or open circuit. */
  function handleFailure(resForRetryAfter: unknown, wasHalfOpenProbe: boolean): void {
    if (destroyed || blocked()) {
      if (wasHalfOpenProbe) halfOpenInFlight = false;
      return;
    }
    const currentNow = now();
    if (wasHalfOpenProbe) {
      halfOpenInFlight = false;
      circuitOpenUntil = currentNow + CIRCUIT_OPEN_MS;
      consecutiveFailures = CIRCUIT_FAILURE_THRESHOLD;
      backoffUntil = 0;
      clearTimer();
      queue.length = 0;
      return;
    }
    if (isCircuitOpen(currentNow)) {
      clearTimer();
      queue.length = 0;
      return;
    }
    consecutiveFailures += 1;
    if (consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
      circuitOpenUntil = currentNow + CIRCUIT_OPEN_MS;
      halfOpenInFlight = false;
      backoffUntil = 0;
      clearTimer();
      queue.length = 0;
      return;
    }
    const retryAfterMs =
      resForRetryAfter !== null ? parseRetryAfterMs(getRetryAfterHeader(resForRetryAfter), currentNow) : null;
    const delay = retryAfterMs ?? computeBackoffMs(consecutiveFailures);
    backoffUntil = Math.max(backoffUntil, currentNow + delay);
    if (queue.length > 0) scheduleDrain();
  }

  /** Merge header names case-insensitively, preserving the existing HTTPS-only key rule. */
  function beaconHeaders(extra: Record<string, string>): Headers {
    const headers = new Headers({
      'Content-Type': 'application/json',
      ...(config.apiKey && isHttpsUrl(config.beaconUrl) ? { 'X-API-Key': config.apiKey } : {}),
    });
    for (const [name, value] of Object.entries(extra)) headers.set(name, value);
    return headers;
  }

  /**
   * Dispatch after headers resolve, stamping wire time immediately before fetch.
   *
   * @param body - Factory building the request body from the wire `sentAt`.
   * @param wasHalfOpenProbe - Whether this request is the single half-open probe.
   * @param pendingBatch - Retained batched body that the unload path may claim.
   */
  function post(
    body: (sentAt: number) => string,
    wasHalfOpenProbe: boolean,
    pendingBatch?: PendingBatchBody
  ): void {
    const acceptedAtUnloadGeneration = unloadGeneration;
    const dispatch = (extra: Record<string, string>) => {
      if (pendingBatch?.settled) {
        // The final unload path already claimed and sent this batched body.
        if (wasHalfOpenProbe) halfOpenInFlight = false;
        return;
      }
      if (unloadGeneration !== acceptedAtUnloadGeneration) {
        // An unbatched post was accepted before a final unload and resolved
        // afterwards, so it is suppressed by design (no beacon follows a view's
        // unload). A post accepted after the unload captured the current
        // generation and dispatches normally.
        settlePendingBatch(pendingBatch);
        if (wasHalfOpenProbe) halfOpenInFlight = false;
        return;
      }
      if (blocked()) {
        settlePendingBatch(pendingBatch);
        if (wasHalfOpenProbe) halfOpenInFlight = false;
        return;
      }
      if (isCircuitOpen(now())) {
        settlePendingBatch(pendingBatch);
        if (wasHalfOpenProbe) halfOpenInFlight = false;
        clearTimer();
        queue.length = 0;
        return;
      }
      try {
        settlePendingBatch(pendingBatch);
        Promise.resolve(
          fetch(config.beaconUrl, {
            method: 'POST',
            headers: beaconHeaders(extra),
            body: body(now()),
            keepalive: true,
          })
        ).then(
          (res) => {
            if (destroyed || blocked()) {
              if (wasHalfOpenProbe) halfOpenInFlight = false;
              return;
            }
            if (res == null || typeof (res as { status?: unknown }).status !== 'number') {
              handleSuccess(wasHalfOpenProbe);
              return;
            }
            const status = (res as { status: number }).status;
            if (status === 429) {
              handleFailure(res, wasHalfOpenProbe);
            } else if (status >= 500) {
              handleFailure(null, wasHalfOpenProbe);
            } else if (status >= 400) {
              handleClientError(wasHalfOpenProbe);
            } else {
              handleSuccess(wasHalfOpenProbe);
            }
          },
          () => {
            handleFailure(null, wasHalfOpenProbe);
          }
        );
      } catch {
        handleFailure(null, wasHalfOpenProbe);
      }
    };
    const configured = config.headers;
    if (typeof configured !== 'function') {
      dispatch(configured ?? {});
      return;
    }
    Promise.resolve()
      .then(() => configured())
      .then(dispatch)
      .catch((error) => {
        if (blocked()) {
          settlePendingBatch(pendingBatch);
          if (wasHalfOpenProbe) halfOpenInFlight = false;
          return;
        }
        logger.debug('Analytics headers() failed; sending without them', { error });
        dispatch({});
      });
  }

  /**
   * Headers for the unload fetch fallback, resolved without waiting: pagehide
   * cannot await, so a headers() function is called once and only a plain
   * object result is used. A promise result is dropped, with a rejection
   * handler so a failing token fetch never becomes an unhandled rejection.
   */
  function unloadHeaders(): Record<string, string> {
    const configured = config.headers;
    if (typeof configured !== 'function') return configured ?? {};
    try {
      const result = configured();
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        Promise.resolve(result).catch((error) => {
          logger.debug('Analytics headers() rejected on unload; sent without them', { error });
        });
        return {};
      }
      if (result && typeof result === 'object') {
        const prototype = Object.getPrototypeOf(result);
        if (prototype === Object.prototype || prototype === null) return result as Record<string, string>;
      }
      return {};
    } catch (error) {
      logger.debug('Analytics headers() failed on unload; sending without them', { error });
      return {};
    }
  }

  /**
   * Stamp each unload attempt independently, including the keepalive fallback.
   * This sends without changing the unload generation; only a `sendUnload()`
   * call that reaches the send raises it.
   *
   * @param body - Factory building the request body from the wire `sentAt`.
   */
  function unload(body: (sentAt: number) => string): void {
    if (destroyed || blocked()) return;
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      let url = config.beaconUrl;
      if (config.apiKey && isHttpsUrl(config.beaconUrl)) {
        try {
          const base = typeof window !== 'undefined' && window.location?.href ? window.location.href : undefined;
          const parsed = base ? new URL(url, base) : new URL(url);
          parsed.searchParams.set('api_key', config.apiKey);
          url = parsed.toString();
        } catch {
          url = `${url}${url.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(config.apiKey)}`;
        }
      }
      try {
        if (!destroyed && !blocked() && navigator.sendBeacon(url, new Blob([body(now())], { type: 'application/json' }))) {
          return;
        }
      } catch {
        /* Fetch fallback. */
      }
    }
    if (destroyed || blocked()) return;
    const extra = unloadHeaders();
    if (destroyed || blocked()) return;
    try {
      Promise.resolve(
        fetch(config.beaconUrl, {
          method: 'POST',
          headers: beaconHeaders(extra),
          body: body(now()),
          keepalive: true,
        })
      ).catch(() => {
        /* Transport must never interrupt playback. */
      });
    } catch {
      /* Transport must never interrupt playback. */
    }
  }

  /** Pop at most `limit` queued events fitting within 60,000 bytes (or 1 oversized event). */
  function popBatchUnit(limit = maxEvents): ((sentAt: number) => string) | null {
    const first = queue[0];
    if (first === undefined) return null;
    if (bytes(bodyFor([first])) > MAX_BATCH_BYTES) {
      queue.shift();
      return singleBody(first);
    }
    const events: string[] = [];
    while (queue.length > 0 && events.length < limit) {
      const next = queue[0];
      if (next === undefined) break;
      if (bytes(bodyFor([...events, next])) > MAX_BATCH_BYTES) break;
      queue.shift();
      events.push(next);
    }
    if (events.length === 0) return null;
    return (sentAt) => bodyFor(events, sentAt);
  }

  /** Drain at most one bounded unit when allowed by circuit, half-open probe, backoff, and token bucket. */
  function drainOne(): void {
    if (destroyed || blocked()) return;
    if (config.customBeacon) return;
    const currentNow = refillTokens();
    if (isCircuitOpen(currentNow)) {
      clearTimer();
      queue.length = 0;
      return;
    }
    batchDueAt = 0;
    if (queue.length === 0 || halfOpenInFlight) {
      clearTimer();
      return;
    }
    if (currentNow < backoffUntil || tokens < 1) {
      scheduleDrain();
      return;
    }
    clearTimer();
    let unit: ((sentAt: number) => string) | null = null;
    if (enabled) {
      unit = popBatchUnit();
    } else {
      const first = queue.shift();
      if (first !== undefined) unit = singleBody(first);
    }
    if (!unit) return;
    let pendingBatch: PendingBatchBody | undefined;
    if (enabled) {
      pendingBatch = { body: unit, settled: false };
      pendingBatches.push(pendingBatch);
    }
    tokens -= 1;
    const wasProbe = circuitOpenUntil > 0;
    if (wasProbe) halfOpenInFlight = true;
    post(unit, wasProbe, pendingBatch);
    if (!destroyed && !blocked() && !isCircuitOpen(now()) && queue.length > 0) {
      scheduleDrain();
    }
  }

  /**
   * Enqueue or immediately dispatch one payload under burst, backoff, and circuit rules.
   *
   * @param payload - Event payload to transport.
   */
  function send(payload: BeaconPayload): void {
    if (destroyed || blocked()) return;
    if (config.customBeacon) {
      config.customBeacon(config.beaconUrl, payload);
      return;
    }
    const currentNow = refillTokens();
    if (isCircuitOpen(currentNow)) {
      clearTimer();
      queue.length = 0;
      return;
    }
    const json = safeStringify(payload);
    if (!enabled) {
      if (!halfOpenInFlight && currentNow >= backoffUntil && queue.length === 0 && tokens >= 1) {
        tokens -= 1;
        const wasProbe = circuitOpenUntil > 0;
        if (wasProbe) halfOpenInFlight = true;
        post(singleBody(json), wasProbe);
        return;
      }
      enqueue(json);
      scheduleDrain();
      return;
    }

    if (bytes(bodyFor([json])) > MAX_BATCH_BYTES) {
      if (queue.length > 0) drainOne();
      const afterNow = refillTokens();
      if (destroyed || blocked()) return;
      if (isCircuitOpen(afterNow)) {
        clearTimer();
        queue.length = 0;
        return;
      }
      if (!halfOpenInFlight && afterNow >= backoffUntil && queue.length === 0 && tokens >= 1) {
        tokens -= 1;
        const wasProbe = circuitOpenUntil > 0;
        if (wasProbe) halfOpenInFlight = true;
        const body = singleBody(json);
        const pendingBatch: PendingBatchBody = { body, settled: false };
        pendingBatches.push(pendingBatch);
        post(body, wasProbe, pendingBatch);
        return;
      }
      enqueue(json);
      batchDueAt = 0;
      scheduleDrain();
      return;
    }

    if (queue.length > 0 && bytes(bodyFor([...queue, json])) > MAX_BATCH_BYTES) {
      drainOne();
      if (destroyed || blocked()) return;
      if (isCircuitOpen(now())) {
        clearTimer();
        queue.length = 0;
        return;
      }
    }

    const wasEmpty = queue.length === 0;
    enqueue(json);
    if (
      queue.length >= maxEvents ||
      payload.event === 'viewEnd' ||
      (payload.event === 'error' && payload.fatal === true)
    ) {
      drainOne();
    } else if (wasEmpty) {
      batchDueAt = now() + intervalMs;
      scheduleDrain();
    } else if (timer === null) {
      if (batchDueAt === 0) batchDueAt = now() + intervalMs;
      scheduleDrain();
    }
  }

  /** Flush at most one bounded unit over the unload transport without raising the generation. */
  function flushUnload(): void {
    if (destroyed || blocked()) return;
    if (config.customBeacon) return;
    if (circuitOpenUntil > 0) {
      clearTimer();
      queue.length = 0;
      return;
    }
    clearTimer();
    if (!enabled) {
      const first = queue.shift();
      if (first !== undefined) unload(singleBody(first));
      return;
    }
    const unit = popBatchUnit();
    if (unit) unload(unit);
  }

  /**
   * Send the final payload on the unload transport. Batched mode first sends
   * any batched body already removed from the queue while waiting for headers,
   * then drains the pending queue and the payload as bounded units, splitting
   * before 60,000 bytes; unbatched mode discards the pending queue and the
   * drain timer and sends only the final payload.
   *
   * @param payload - Final event payload to transport.
   */
  function sendUnload(payload: BeaconPayload): void {
    if (destroyed || blocked()) return;
    if (config.customBeacon) {
      config.customBeacon(config.beaconUrl, payload);
      return;
    }
    if (circuitOpenUntil > 0) {
      clearTimer();
      queue.length = 0;
      return;
    }
    const json = safeStringify(payload);
    unloadGeneration += 1;
    if (!enabled) {
      clearTimer();
      queue.length = 0;
      unload(singleBody(json));
      return;
    }
    clearTimer();
    for (const pendingBatch of claimPendingBatches()) unload(pendingBatch.body);
    if (queue.length > 0 && bytes(bodyFor([...queue, json])) > MAX_BATCH_BYTES) {
      while (queue.length > 0) {
        const unit = popBatchUnit(QUEUE_MAX);
        if (!unit) break;
        unload(unit);
      }
    }
    if (bytes(bodyFor([json])) > MAX_BATCH_BYTES) {
      unload(singleBody(json));
      return;
    }
    enqueue(json);
    while (queue.length > 0) {
      const unit = popBatchUnit(QUEUE_MAX);
      if (!unit) break;
      unload(unit);
    }
  }

  /** Permanently stop timers, clear queued events, and silence in-flight callbacks. */
  function destroy(): void {
    destroyed = true;
    halfOpenInFlight = false;
    clearTimer();
    queue.length = 0;
  }

  return { send, sendUnload, flush: drainOne, flushUnload, destroy };
}
