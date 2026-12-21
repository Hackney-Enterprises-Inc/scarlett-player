import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTransport, type TransportRuntime } from '../src/transport';
import { createHarness } from './harness';
import type { AnalyticsConfig, BeaconPayload } from '../src/types';

const makePayload = (overrides: Record<string, unknown> = {}): BeaconPayload =>
  ({ event: 'heartbeat', timestamp: Date.now(), ...overrides }) as unknown as BeaconPayload;

const fetchMock = vi.fn().mockResolvedValue({ status: 200 });
const logger = { debug: vi.fn() };

const makeTransport = (
  config: Partial<AnalyticsConfig> = {},
  isOptedOut: () => boolean = () => false,
  runtime?: TransportRuntime
) =>
  createTransport(
    { beaconUrl: 'https://example.com/beacon', videoId: 'vid-1', ...config },
    logger,
    isOptedOut,
    runtime
  );

const bodies = (): Array<Record<string, any>> =>
  fetchMock.mock.calls.map((call) => JSON.parse(String((call[1] as RequestInit).body)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(10_000);
  fetchMock.mockReset().mockResolvedValue({ status: 200 });
  logger.debug.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('transport rate limit, queue cap, backoff, circuit breaker, and destroy', () => {
  it('allows a burst of 15 unbatched sends and drains remaining 15 at 1 per 500ms', async () => {
    const t = makeTransport();
    for (let i = 0; i < 30; i++) {
      t.send(makePayload({ seq: i }));
    }

    expect(fetchMock).toHaveBeenCalledTimes(15);
    expect(bodies().map((b) => b.seq)).toEqual(Array.from({ length: 15 }, (_, i) => i));

    await vi.advanceTimersByTimeAsync(499);
    expect(fetchMock).toHaveBeenCalledTimes(15);

    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(16);

    for (let step = 1; step <= 14; step++) {
      await vi.advanceTimersByTimeAsync(500);
      expect(fetchMock).toHaveBeenCalledTimes(16 + step);
    }

    expect(fetchMock).toHaveBeenCalledTimes(30);
    expect(bodies().map((b) => b.seq)).toEqual(Array.from({ length: 30 }, (_, i) => i));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('drops queued unbatched beacons and cancels the drain timer on sendUnload(viewEnd)', async () => {
    vi.stubGlobal('navigator', { userAgent: 'test' });
    const t = makeTransport();

    for (let i = 0; i < 16; i++) {
      t.send(makePayload({ seq: i }));
    }
    expect(fetchMock).toHaveBeenCalledTimes(15);
    expect(vi.getTimerCount()).toBe(1);

    t.sendUnload(makePayload({ event: 'viewEnd', seq: 'final' }));
    expect(vi.getTimerCount()).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(16);
    expect(bodies().filter((body) => body.event === 'viewEnd')).toHaveLength(1);
    expect(bodies()[15]?.seq).toBe('final');

    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(16);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('suppresses a headers-pending seeking beacon that resolves after sendUnload(viewEnd) (R1-B3)', async () => {
    vi.stubGlobal('navigator', { userAgent: 'test' });
    // One controlled headers promise shared by every headers() call: the seeking
    // post() defers on it, while unloadHeaders() drops the promise result, so
    // the viewEnd goes out without waiting for it.
    let resolveHeaders!: (h: Record<string, string>) => void;
    const pendingHeaders = new Promise<Record<string, string>>((resolve) => {
      resolveHeaders = resolve;
    });
    const t = makeTransport({ headers: () => pendingHeaders });

    // Seeking beacon accepted with tokens available: post() is deferred on headers().
    t.send(makePayload({ event: 'seeking', seq: 'seek' }));
    await Promise.resolve(); // headers() consumed; the post is still headers-pending.
    expect(fetchMock).toHaveBeenCalledTimes(0);

    // Page unload: viewEnd goes out immediately through the unload transport.
    t.sendUnload(makePayload({ event: 'viewEnd', seq: 'final' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodies()[0]?.event).toBe('viewEnd');

    // Headers resolve after the unload: the late seeking dispatch must be suppressed.
    resolveHeaders({ Authorization: 'Bearer token' });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodies().map((b) => b.event)).toEqual(['viewEnd']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('dispatches beacons accepted after sendUnload(viewEnd) when a bfcache-restored page resumes on the same transport (R2-B1)', () => {
    vi.stubGlobal('navigator', { userAgent: 'test' });
    const t = makeTransport();

    // Open view: two beacons accepted and dispatched immediately, pre-unload.
    t.send(makePayload({ event: 'playRequest', seq: 'pre-1' }));
    t.send(makePayload({ event: 'heartbeat', seq: 'pre-2' }));

    // Page unload: the view's viewEnd goes out; the transport must not close for good.
    t.sendUnload(makePayload({ event: 'viewEnd', seq: 'end' }));
    expect(bodies().map((b) => b.event)).toEqual(['playRequest', 'heartbeat', 'viewEnd']);

    // A page restored from bfcache (or whose beforeunload was cancelled) resumes
    // on the SAME transport: its new view's beacons are accepted AFTER the unload
    // and must reach the wire.
    t.send(makePayload({ event: 'viewStart', seq: 'post-1' }));
    t.send(makePayload({ event: 'playRequest', seq: 'post-2' }));
    t.send(makePayload({ event: 'heartbeat', seq: 'post-3' }));

    expect(fetchMock).toHaveBeenCalledTimes(6);
    expect(bodies().map((b) => b.seq)).toEqual(['pre-1', 'pre-2', 'end', 'post-1', 'post-2', 'post-3']);
    expect(bodies().map((b) => b.event)).toEqual([
      'playRequest',
      'heartbeat',
      'viewEnd',
      'viewStart',
      'playRequest',
      'heartbeat',
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('suppresses only the headers-pending post accepted before sendUnload and dispatches the one accepted after (R2-B1)', async () => {
    vi.stubGlobal('navigator', { userAgent: 'test' });
    // One controlled headers promise shared by every headers() call: the pre-unload
    // post() defers on it, while unloadHeaders() drops the promise result.
    let resolveHeaders!: (h: Record<string, string>) => void;
    const pendingHeaders = new Promise<Record<string, string>>((resolve) => {
      resolveHeaders = resolve;
    });
    const t = makeTransport({ headers: () => pendingHeaders });

    // Pre-unload seeking beacon accepted with tokens available: post() is headers-pending.
    t.send(makePayload({ event: 'seeking', seq: 'seek' }));
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(0);

    // Page unload: viewEnd goes out immediately without waiting for headers.
    t.sendUnload(makePayload({ event: 'viewEnd', seq: 'final' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodies()[0]?.event).toBe('viewEnd');

    // A resumed page's new-view beacon is accepted AFTER the unload and must dispatch.
    t.send(makePayload({ event: 'viewStart', seq: 'resume' }));

    // Headers settle: only the post-unload beacon reaches the wire.
    resolveHeaders({ Authorization: 'Bearer token' });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies().map((b) => b.seq)).toEqual(['final', 'resume']);
    expect(bodies().map((b) => b.event)).toEqual(['viewEnd', 'viewStart']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps a batched in-flight envelope exactly once when sendUnload races its headers', async () => {
    vi.stubGlobal('navigator', { userAgent: 'test' });
    let resolveHeaders!: (h: Record<string, string>) => void;
    const pendingHeaders = new Promise<Record<string, string>>((resolve) => {
      resolveHeaders = resolve;
    });
    const t = makeTransport({ batch: { maxEvents: 10 }, headers: () => pendingHeaders });

    t.send(makePayload({ seq: 'pending' }));
    t.flush();
    await Promise.resolve(); // headers() consumed; the batched envelope is still headers-pending.
    expect(fetchMock).toHaveBeenCalledTimes(0);

    t.sendUnload(makePayload({ event: 'viewEnd', seq: 'final' }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies().flatMap((body) => body.events.map((event: { seq: string }) => event.seq))).toEqual([
      'pending',
      'final',
    ]);

    resolveHeaders({ Authorization: 'Bearer token' });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies().flatMap((body) => body.events.map((event: { seq: string }) => event.seq))).toEqual([
      'pending',
      'final',
    ]);
  });

  it('delivers an earlier viewEnd from a batched headers-pending envelope exactly once at unload', async () => {
    vi.stubGlobal('navigator', { userAgent: 'test' });
    let resolveHeaders!: (h: Record<string, string>) => void;
    const pendingHeaders = new Promise<Record<string, string>>((resolve) => {
      resolveHeaders = resolve;
    });
    const t = makeTransport({ batch: { maxEvents: 10 }, headers: () => pendingHeaders });

    t.send(makePayload({ event: 'viewEnd', seq: 'earlier-view' }));
    await Promise.resolve(); // headers() consumed; the earlier view's viewEnd is still headers-pending.
    expect(fetchMock).toHaveBeenCalledTimes(0);

    t.sendUnload(makePayload({ event: 'viewEnd', seq: 'current-view' }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies().flatMap((body) => body.events.map((event: { seq: string }) => event.seq))).toEqual([
      'earlier-view',
      'current-view',
    ]);

    resolveHeaders({ Authorization: 'Bearer token' });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies().flatMap((body) => body.events.map((event: { seq: string }) => event.seq))).toEqual([
      'earlier-view',
      'current-view',
    ]);
  });

  it('keeps a permitted headers-pending batch when flushUnload is the no-final-viewEnd fallback', async () => {
    vi.stubGlobal('navigator', { userAgent: 'test' });
    let resolveHeaders!: (h: Record<string, string>) => void;
    const pendingHeaders = new Promise<Record<string, string>>((resolve) => {
      resolveHeaders = resolve;
    });
    const t = makeTransport({ batch: { maxEvents: 10 }, headers: () => pendingHeaders });

    t.send(makePayload({ seq: 'pending' }));
    t.flush();
    await Promise.resolve(); // headers() consumed; the batched envelope is still headers-pending.
    t.send(makePayload({ seq: 'queued' }));

    // This is the fallback used when beforeSend drops the final viewEnd: flush the
    // queued unit without asserting a final unload generation.
    t.flushUnload();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodies()[0]?.events.map((event: { seq: string }) => event.seq)).toEqual(['queued']);

    resolveHeaders({ Authorization: 'Bearer token' });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies().flatMap((body) => body.events.map((event: { seq: string }) => event.seq))).toEqual([
      'queued',
      'pending',
    ]);
  });

  it('does not duplicate a synchronously dispatched batched envelope during sendUnload', () => {
    vi.stubGlobal('navigator', { userAgent: 'test' });
    const t = makeTransport({ batch: { maxEvents: 10 } });

    t.send(makePayload({ seq: 'already-on-wire' }));
    t.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodies()[0]?.events.map((event: { seq: string }) => event.seq)).toEqual(['already-on-wire']);

    t.sendUnload(makePayload({ event: 'viewEnd', seq: 'final' }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies().flatMap((body) => body.events.map((event: { seq: string }) => event.seq))).toEqual([
      'already-on-wire',
      'final',
    ]);
  });

  it('clamps backward clock jumps to >= 0 without NaN or runaway burst', async () => {
    let clock = 20_000;
    const t = makeTransport({}, () => false, { now: () => clock });

    for (let i = 0; i < 15; i++) {
      t.send(makePayload({ seq: i }));
    }
    expect(fetchMock).toHaveBeenCalledTimes(15);

    // Clock steps backward by 10s
    clock = 10_000;
    t.send(makePayload({ seq: 15 }));
    t.send(makePayload({ seq: 16 }));
    expect(fetchMock).toHaveBeenCalledTimes(15);

    // Clock returns to previous high-water mark: must not credit 10s of phantom refill
    clock = 20_000;
    t.flush();
    expect(fetchMock).toHaveBeenCalledTimes(15);

    // Only 500ms past 20_000 refills 1 token (not 2)
    clock = 20_500;
    t.flush();
    expect(fetchMock).toHaveBeenCalledTimes(16);
    const sixteenth = bodies()[15];
    expect(sixteenth).toBeDefined();
    expect(sixteenth?.seq).toBe(15);
    expect(sixteenth?.sentAt).toBe(20_500);
    expect(Number.isNaN(sixteenth?.sentAt)).toBe(false);

    clock = 21_000;
    t.flush();
    expect(fetchMock).toHaveBeenCalledTimes(17);
    expect(bodies()[16]?.seq).toBe(16);
  });

  it('retains the 50 newest queued events (FIFO drop-oldest) in batched and unbatched modes', async () => {
    // Batched mode: maxEvents > 50 keeps events queued until flush()
    const batched = makeTransport({ batch: { intervalMs: 60_000, maxEvents: 100 } });
    for (let i = 0; i < 60; i++) {
      batched.send(makePayload({ seq: i }));
    }
    expect(fetchMock).not.toHaveBeenCalled();

    batched.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const batchBody = bodies()[0];
    expect(batchBody?.events).toHaveLength(50);
    expect(batchBody?.events.map((e: { seq: number }) => e.seq)).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 10)
    );
    batched.destroy();

    // Unbatched mode: 15 immediate + 60 queued -> 10 oldest queued (15..24) dropped, 25..74 retained
    fetchMock.mockClear();
    const unbatched = makeTransport();
    for (let i = 0; i < 75; i++) {
      unbatched.send(makePayload({ seq: i }));
    }
    expect(fetchMock).toHaveBeenCalledTimes(15);

    await vi.advanceTimersByTimeAsync(50 * 500);
    expect(fetchMock).toHaveBeenCalledTimes(65);
    expect(
      bodies()
        .slice(15)
        .map((b) => b.seq)
    ).toEqual(Array.from({ length: 50 }, (_, i) => i + 25));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('sends at most 1 bounded unit on flush() in batched (maxEvents & 60KB) and unbatched modes', async () => {
    // 1. Batched capped by maxEvents
    let clock = 10_000;
    const byCount = makeTransport(
      { batch: { intervalMs: 60_000, maxEvents: 10 } },
      () => false,
      { now: () => clock, random: () => 1 }
    );
    fetchMock
      .mockResolvedValueOnce({ status: 429, headers: new Headers({ 'Retry-After': '5' }) })
      .mockResolvedValue({ status: 200 });

    for (let i = 0; i < 10; i++) byCount.send(makePayload({ seq: i }));
    await Promise.resolve();
    await Promise.resolve();

    // Queue 25 events while in 5s backoff
    for (let i = 0; i < 25; i++) byCount.send(makePayload({ seq: 100 + i }));
    fetchMock.mockClear();

    clock = 15_000;
    byCount.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodies()[0]?.events).toHaveLength(10);
    expect(bodies()[0]?.events[0]?.seq).toBe(100);

    byCount.flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies()[1]?.events).toHaveLength(10);

    byCount.flush();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(bodies()[2]?.events).toHaveLength(5);
    byCount.destroy();

    // 2. Batched capped by 60,000 B
    clock = 10_000;
    fetchMock
      .mockReset()
      .mockResolvedValueOnce({ status: 429, headers: new Headers({ 'Retry-After': '5' }) })
      .mockResolvedValue({ status: 200 });
    const byBytes = makeTransport(
      { batch: { intervalMs: 60_000, maxEvents: 100 } },
      () => false,
      { now: () => clock, random: () => 1 }
    );
    byBytes.send(makePayload({ seq: 0 }));
    byBytes.flush();
    await Promise.resolve();
    await Promise.resolve();

    for (let i = 1; i <= 3; i++) {
      byBytes.send(makePayload({ seq: i, padding: 'x'.repeat(25_000) }));
    }
    fetchMock.mockClear();

    clock = 15_000;
    byBytes.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const firstRaw = String((fetchMock.mock.calls[0]?.[1] as RequestInit).body);
    expect(new TextEncoder().encode(firstRaw).length).toBeLessThanOrEqual(60_000);
    expect(bodies()[0]?.events).toHaveLength(2);

    byBytes.flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies()[1]?.events).toHaveLength(1);
    byBytes.destroy();

    // 3. Unbatched flush() sends at most 1 queued event
    clock = 10_000;
    fetchMock.mockReset().mockResolvedValue({ status: 200 });
    const unbatched = makeTransport({}, () => false, { now: () => clock });
    for (let i = 0; i < 18; i++) unbatched.send(makePayload({ seq: i }));
    expect(fetchMock).toHaveBeenCalledTimes(15);

    fetchMock.mockClear();
    clock = 12_000; // 4 tokens available
    unbatched.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodies()[0]?.seq).toBe(15);
    unbatched.destroy();
  });

  it('honours 429 Retry-After delta-seconds, clamps [1s, 300s], parses HTTP-date, falls back on missing/invalid header, and does not retry failed payloads', async () => {
    // Delta-seconds: '5' -> 5s, and failed seq 1 is never retried
    fetchMock
      .mockResolvedValueOnce({ status: 429, headers: new Headers({ 'Retry-After': '5' }) })
      .mockResolvedValue({ status: 200 });
    const t5 = makeTransport();
    t5.send(makePayload({ seq: 1 }));
    await vi.advanceTimersByTimeAsync(0);
    t5.send(makePayload({ seq: 2 }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(4_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies().map((b) => b.seq)).toEqual([1, 2]);
    t5.destroy();

    // Delta-seconds: '0.1' -> clamped to 1,000ms
    fetchMock
      .mockReset()
      .mockResolvedValueOnce({ status: 429, headers: new Headers({ 'Retry-After': '0.1' }) })
      .mockResolvedValue({ status: 200 });
    const tMin = makeTransport();
    tMin.send(makePayload({ seq: 1 }));
    await vi.advanceTimersByTimeAsync(0);
    tMin.send(makePayload({ seq: 2 }));
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    tMin.destroy();

    // Delta-seconds: '999' -> clamped to 300,000ms
    fetchMock
      .mockReset()
      .mockResolvedValueOnce({ status: 429, headers: new Headers({ 'Retry-After': '999' }) })
      .mockResolvedValue({ status: 200 });
    const tMax = makeTransport();
    tMax.send(makePayload({ seq: 1 }));
    await vi.advanceTimersByTimeAsync(0);
    tMax.send(makePayload({ seq: 2 }));
    await vi.advanceTimersByTimeAsync(299_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    tMax.destroy();

    // HTTP-date: 8s in the future
    const baseEpoch = Date.parse('2026-12-17T12:00:00.000Z');
    vi.setSystemTime(baseEpoch);
    const httpDate = new Date(baseEpoch + 8_000).toUTCString();
    fetchMock
      .mockReset()
      .mockResolvedValueOnce({ status: 429, headers: new Headers({ 'Retry-After': httpDate }) })
      .mockResolvedValue({ status: 200 });
    const tDate = makeTransport();
    tDate.send(makePayload({ seq: 1 }));
    await vi.advanceTimersByTimeAsync(0);
    tDate.send(makePayload({ seq: 2 }));
    await vi.advanceTimersByTimeAsync(7_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    tDate.destroy();

    // Missing and invalid Retry-After fall back to jittered exponential backoff
    fetchMock
      .mockReset()
      .mockResolvedValueOnce({ status: 429 })
      .mockResolvedValueOnce({
        status: 429,
        headers: new Headers({ 'Retry-After': 'not-a-valid-date' }),
      })
      .mockResolvedValue({ status: 200 });
    const tFallback = makeTransport({}, () => false, { random: () => 1 });
    tFallback.send(makePayload({ seq: 1 }));
    await vi.advanceTimersByTimeAsync(0);
    tFallback.send(makePayload({ seq: 2 }));

    // n=1, random=1 -> 1,000ms
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // n=2, invalid Retry-After, random=1 -> 2,000ms
    await vi.advanceTimersByTimeAsync(0);
    tFallback.send(makePayload({ seq: 3 }));
    await vi.advanceTimersByTimeAsync(1_999);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    tFallback.destroy();
  });

  it('applies jittered exponential backoff (0.5x..1.0x) on 5xx, rejected fetch, and synchronously-throwing fetch', async () => {
    // random() = 0 -> 0.5x base: 500ms, 1000ms, 2000ms, 4000ms
    fetchMock
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 503 })
      .mockRejectedValueOnce(new Error('network error'))
      .mockImplementationOnce(() => {
        throw new Error('sync fetch throw');
      })
      .mockResolvedValue({ status: 200 });

    const low = makeTransport({}, () => false, { random: () => 0 });
    const expectedLow = [500, 1_000, 2_000, 4_000];

    low.send(makePayload({ seq: 0 }));
    await vi.advanceTimersByTimeAsync(0);

    for (let i = 0; i < expectedLow.length; i++) {
      const wait = expectedLow[i]!;
      low.send(makePayload({ seq: i + 1 }));
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(fetchMock).toHaveBeenCalledTimes(i + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetchMock).toHaveBeenCalledTimes(i + 2);
      await vi.advanceTimersByTimeAsync(0);
    }
    low.destroy();

    // random() = 1 -> 1.0x base: 1000ms, 2000ms, 4000ms, 8000ms
    fetchMock
      .mockReset()
      .mockResolvedValueOnce({ status: 502 })
      .mockRejectedValueOnce(new Error('reset by peer'))
      .mockImplementationOnce(() => {
        throw new Error('sync offline');
      })
      .mockResolvedValueOnce({ status: 504 })
      .mockResolvedValue({ status: 200 });

    const high = makeTransport({}, () => false, { random: () => 1 });
    const expectedHigh = [1_000, 2_000, 4_000, 8_000];

    high.send(makePayload({ seq: 0 }));
    await vi.advanceTimersByTimeAsync(0);

    for (let i = 0; i < expectedHigh.length; i++) {
      const wait = expectedHigh[i]!;
      high.send(makePayload({ seq: i + 1 }));
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(fetchMock).toHaveBeenCalledTimes(i + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetchMock).toHaveBeenCalledTimes(i + 2);
      await vi.advanceTimersByTimeAsync(0);
    }
    high.destroy();
  });

  it('does not arm backoff or trip circuit breaker on non-429 4xx responses (400, 422)', async () => {
    fetchMock
      .mockResolvedValueOnce({ status: 400 })
      .mockResolvedValueOnce({ status: 422 })
      .mockResolvedValueOnce({ status: 400 })
      .mockResolvedValueOnce({ status: 422 })
      .mockResolvedValueOnce({ status: 400 })
      .mockResolvedValueOnce({ status: 422 })
      .mockResolvedValue({ status: 200 });

    const t = makeTransport();
    for (let i = 0; i < 7; i++) {
      t.send(makePayload({ seq: i }));
      expect(fetchMock).toHaveBeenCalledTimes(i + 1);
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(vi.getTimerCount()).toBe(0);
  });

  it('opens circuit for 300s after 5 consecutive failures, clears queue, skips send/flush/unload, and gates half-open probe', async () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { sendBeacon });

    fetchMock.mockResolvedValue({ status: 503 });
    const t = makeTransport({}, () => false, { random: () => 1 });

    // 15 immediate + 1 queued; when the first 5 settle as 503 at t=10_000, circuit opens until 310_000
    for (let i = 0; i < 16; i++) {
      t.send(makePayload({ seq: i }));
    }
    expect(fetchMock).toHaveBeenCalledTimes(15);
    expect(vi.getTimerCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);

    // Queued 16th event was cleared; all normal and unload methods are skipped while open
    fetchMock.mockClear();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fetchMock).not.toHaveBeenCalled();

    t.send(makePayload({ seq: 100 }));
    t.flush();
    t.sendUnload(makePayload({ seq: 101 }));
    t.flushUnload();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendBeacon).not.toHaveBeenCalled();

    // Still open 1ms before 300s cooldown expires (10_000 + 300_000 = 310_000; currently 11_000)
    await vi.advanceTimersByTimeAsync(298_999);
    t.send(makePayload({ seq: 102 }));
    expect(fetchMock).not.toHaveBeenCalled();

    // Cooldown expires at 310_000 -> allows exactly 1 half-open probe
    await vi.advanceTimersByTimeAsync(1);
    let resolveProbe1!: (res: unknown) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveProbe1 = resolve;
        })
    );

    t.send(makePayload({ seq: 200 }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Additional sends/flushes while probe is in flight do not dispatch a second request
    t.send(makePayload({ seq: 201 }));
    t.send(makePayload({ seq: 202 }));
    t.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Failed probe immediately re-opens circuit for another 300s and drops queued 201, 202
    resolveProbe1({ status: 503 });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);

    await vi.advanceTimersByTimeAsync(299_999);
    t.send(makePayload({ seq: 203 }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second 300s cooldown expires -> probe 2 succeeds and closes circuit
    await vi.advanceTimersByTimeAsync(1);
    let resolveProbe2!: (res: unknown) => void;
    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveProbe2 = resolve;
          })
      )
      .mockResolvedValue({ status: 200 });

    t.send(makePayload({ seq: 300 }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    t.send(makePayload({ seq: 301 }));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    resolveProbe2({ status: 200 });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);

    // Queued 301 drained automatically once probe succeeded, and subsequent sends are immediate
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(bodies()[2]?.seq).toBe(301);

    t.send(makePayload({ seq: 302 }));
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(bodies()[3]?.seq).toBe(302);
  });

  it('counts missing-status mock responses ({} and { ok: true }) as success', async () => {
    fetchMock
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValue({ status: 200 });

    const t = makeTransport({}, () => false, { random: () => 0 });

    const sendAndWait = async (seq: number, backoffMs: number) => {
      if (backoffMs > 0) await vi.advanceTimersByTimeAsync(backoffMs);
      t.send(makePayload({ seq }));
      await vi.advanceTimersByTimeAsync(0);
    };

    // 4 failures -> {} resets consecutiveFailures to 0 so next 4 failures do NOT trip 5-failure circuit
    await sendAndWait(1, 0);
    await sendAndWait(2, 500);
    await sendAndWait(3, 1_000);
    await sendAndWait(4, 2_000);
    await sendAndWait(5, 4_000); // resolves {} -> resets streak!

    // Immediate send succeeds without 300s circuit block
    t.send(makePayload({ seq: 6 })); // 1st failure of second streak
    expect(fetchMock).toHaveBeenCalledTimes(6);
    await vi.advanceTimersByTimeAsync(0);

    await sendAndWait(7, 500);
    await sendAndWait(8, 1_000);
    await sendAndWait(9, 2_000);
    await sendAndWait(10, 4_000); // resolves { ok: true } -> resets streak again!

    t.send(makePayload({ seq: 11 }));
    expect(fetchMock).toHaveBeenCalledTimes(11);
  });

  it('bypasses token bucket, queue cap, backoff, and circuit breaker when customBeacon is provided', () => {
    const customBeacon = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        throw new Error('fetch must not be called');
      })
    );

    const t = makeTransport({ customBeacon, batch: { intervalMs: 60_000, maxEvents: 100 } });
    for (let i = 0; i < 80; i++) {
      t.send(makePayload({ seq: i }));
    }
    for (let i = 80; i < 90; i++) {
      t.sendUnload(makePayload({ seq: i }));
    }

    expect(customBeacon).toHaveBeenCalledTimes(90);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels pending timers and clears queued events when isOptedOut() turns true', async () => {
    let optedOut = false;
    const t = makeTransport({}, () => optedOut);

    for (let i = 0; i < 20; i++) {
      t.send(makePayload({ seq: i }));
    }
    expect(fetchMock).toHaveBeenCalledTimes(15);
    expect(vi.getTimerCount()).toBe(1);

    optedOut = true;
    t.send(makePayload({ seq: 99 }));
    expect(vi.getTimerCount()).toBe(0);

    // Re-enabling consent later must not resurrect pre-opt-out queued events
    optedOut = false;
    await vi.advanceTimersByTimeAsync(10_000);
    t.flush();
    expect(fetchMock).toHaveBeenCalledTimes(15);

    // Timer firing after opt-out in batched mode also drops queue cleanly
    const batched = makeTransport({ batch: { intervalMs: 1_000 } }, () => optedOut);
    batched.send(makePayload({ seq: 200 }));
    expect(vi.getTimerCount()).toBe(1);
    optedOut = true;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(vi.getTimerCount()).toBe(0);
    optedOut = false;
    batched.flush();
    expect(fetchMock).toHaveBeenCalledTimes(15);
  });

  it('destroy() leaves zero timers, clears queue, blocks post-destroy calls, and prevents late in-flight fetch/headers from re-arming timers', async () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { sendBeacon });

    let rejectFlight!: (err: Error) => void;
    let resolve429Flight!: (res: unknown) => void;
    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectFlight = reject;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolve429Flight = resolve;
          })
      )
      .mockResolvedValue({ status: 200 });

    const t = makeTransport();
    for (let i = 0; i < 20; i++) {
      t.send(makePayload({ seq: i }));
    }
    expect(fetchMock).toHaveBeenCalledTimes(15);
    expect(vi.getTimerCount()).toBe(1);

    t.destroy();
    expect(vi.getTimerCount()).toBe(0);

    // Settle in-flight rejected and 429 responses after destroy(): must not re-arm any backoff/drain timer
    rejectFlight(new Error('late network failure'));
    resolve429Flight({ status: 429, headers: new Headers({ 'Retry-After': '10' }) });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);

    // Post-destroy sends, flushes, and unloads are all ignored
    fetchMock.mockClear();
    t.send(makePayload({ seq: 900 }));
    t.flush();
    t.sendUnload(makePayload({ seq: 901 }));
    t.flushUnload();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendBeacon).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    // An already-accepted post() must still dispatch when async headers() settle after destroy();
    // only the late fetch settlement may be dropped, never the request itself.
    fetchMock.mockReset().mockResolvedValue({ status: 429, headers: new Headers({ 'Retry-After': '10' }) });
    let resolveHeaders!: (h: Record<string, string>) => void;
    const withAsyncHeaders = makeTransport({
      headers: () =>
        new Promise((resolve) => {
          resolveHeaders = resolve;
        }),
    });
    withAsyncHeaders.send(makePayload({ seq: 950 }));
    await Promise.resolve();
    withAsyncHeaders.destroy();
    resolveHeaders({ Authorization: 'Bearer token' });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const dispatchedInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((dispatchedInit.headers as Headers).get('Authorization')).toBe('Bearer token');
    // A late 429 settlement must not re-arm backoff or drain timers after destroy().
    expect(vi.getTimerCount()).toBe(0);

    // Post-destroy sends, flushes, and unloads stay ignored.
    fetchMock.mockClear();
    withAsyncHeaders.send(makePayload({ seq: 951 }));
    withAsyncHeaders.flush();
    withAsyncHeaders.sendUnload(makePayload({ seq: 952 }));
    withAsyncHeaders.flushUnload();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    // The rejected-headers fallback still dispatches the accepted post() too.
    fetchMock.mockReset().mockRejectedValue(new Error('headers unavailable'));
    let rejectHeaders!: (err: Error) => void;
    const withRejectingHeaders = makeTransport({
      headers: () =>
        new Promise((_, reject) => {
          rejectHeaders = reject;
        }),
    });
    withRejectingHeaders.send(makePayload({ seq: 960 }));
    await Promise.resolve();
    withRejectingHeaders.destroy();
    rejectHeaders(new Error('headers unavailable'));
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gates sendUnload/flushUnload on open and half-open circuit states, resuming after a probe succeeds', async () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { sendBeacon });

    fetchMock.mockResolvedValue({ status: 503 });
    const t = makeTransport({}, () => false, { random: () => 1 });

    // Open the circuit: 15 immediate 503s, the first 5 of which trip it.
    for (let i = 0; i < 16; i++) t.send(makePayload({ seq: i }));
    expect(fetchMock).toHaveBeenCalledTimes(15);
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);

    fetchMock.mockClear();
    // Open cooldown: unload paths skip and drop their queue.
    t.sendUnload(makePayload({ seq: 100 }));
    t.flushUnload();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendBeacon).not.toHaveBeenCalled();

    // Cooldown expires at t=310_000, but before any probe the circuit is still half-open.
    await vi.advanceTimersByTimeAsync(300_000);
    t.sendUnload(makePayload({ seq: 101 }));
    t.flushUnload();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendBeacon).not.toHaveBeenCalled();

    // Start a probe and hold it unsettled; queue a normal event behind it.
    let resolveProbe!: (res: unknown) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveProbe = resolve;
        })
    );
    t.send(makePayload({ seq: 200 }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    t.send(makePayload({ seq: 201 })); // Queued: probe in flight.
    t.flushUnload();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sendBeacon).not.toHaveBeenCalled();

    // Re-queue, then a probe success clears half-open and lets both unload paths send again.
    t.send(makePayload({ seq: 202 }));
    fetchMock.mockReset().mockResolvedValue({ status: 200 });
    resolveProbe({ status: 200 });
    await Promise.resolve();
    await Promise.resolve();
    // Probe success re-arms the drain for the queued event.
    expect(vi.getTimerCount()).toBe(1);

    // flushUnload delivers the queued event and clears that drain timer.
    t.flushUnload();
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    // sendUnload resumes direct delivery too.
    t.sendUnload(makePayload({ seq: 300 }));
    expect(sendBeacon).toHaveBeenCalledTimes(2);
  });

  it('resets the failure streak on a non-429 4xx so the circuit does not open (R1-A2)', async () => {
    let clock = 10_000;
    const t = makeTransport({}, () => false, { now: () => clock, random: () => 1 });
    fetchMock
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ status: 400 })
      .mockResolvedValueOnce({ status: 500 })
      .mockResolvedValue({ status: 200 });

    // 4 consecutive 5xx, each preceded by its jittered backoff (random=1 -> 1s, 2s, 4s, 8s).
    for (const [seq, wait] of [[0, 0], [1, 1_000], [2, 2_000], [3, 4_000]] as const) {
      clock += wait;
      t.send(makePayload({ seq }));
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(fetchMock).toHaveBeenCalledTimes(4);

    // A 400 breaks the streak; the next 5xx is the first of a new streak, not the fifth.
    clock += 8_000;
    t.send(makePayload({ seq: 4 }));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(5);

    t.send(makePayload({ seq: 5 }));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(6);

    // Backoff for the single new failure is 1s, not a 300s circuit open.
    clock += 1_000;
    t.send(makePayload({ seq: 6 }));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(7);
    expect(bodies()[6]?.seq).toBe(6);
    t.destroy();
  });

  it('falls back to the default maxEvents for a fractional value below 1 (R1-A3)', async () => {
    const t = makeTransport({ batch: { intervalMs: 1_000, maxEvents: 0.5 } });
    for (let i = 0; i < 25; i++) t.send(makePayload({ seq: i }));

    // Default 20 means the first 20 flush as one batch, the rest wait for the timer.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodies()[0]?.events).toHaveLength(20);
    expect(bodies()[0]?.events.map((e: { seq: number }) => e.seq)).toEqual(
      Array.from({ length: 20 }, (_, i) => i)
    );

    await vi.advanceTimersByTimeAsync(1_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies()[1]?.events).toHaveLength(5);
    t.destroy();
  });
});

describe('analytics plugin lifecycle, heartbeat floor, and visibility guards (Step 2)', () => {
  let h: Awaited<ReturnType<typeof createHarness>> | undefined;

  afterEach(async () => {
    await h?.plugin.destroy();
    h = undefined;
  });

  it('clamps heartbeatInterval below 1000ms to 1000ms', async () => {
    h = await createHarness({ heartbeatInterval: 50 });
    vi.advanceTimersByTime(999);
    expect(h.sent('heartbeat')).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(h.sent('heartbeat')).toHaveLength(1);
  });

  it.each([0, Number.NaN, -1, Infinity])(
    'falls back to 10000ms for invalid heartbeatInterval %s',
    async (heartbeatInterval) => {
      h = await createHarness({ heartbeatInterval });
      vi.advanceTimersByTime(9999);
      expect(h.sent('heartbeat')).toHaveLength(0);
      vi.advanceTimersByTime(1);
      expect(h.sent('heartbeat')).toHaveLength(1);
    }
  );

  it('debounces hide heartbeats to 5000ms per view and resets on view switch', async () => {
    h = await createHarness({ heartbeatInterval: 60_000 });
    let hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    const setHidden = (next: boolean) => {
      hidden = next;
      document.dispatchEvent(new Event('visibilitychange'));
    };

    setHidden(true);
    expect(h.sent('heartbeat')).toHaveLength(1);

    setHidden(false);
    vi.advanceTimersByTime(1000);
    setHidden(true);
    expect(h.sent('heartbeat')).toHaveLength(1);

    setHidden(false);
    vi.advanceTimersByTime(3999);
    setHidden(true);
    expect(h.sent('heartbeat')).toHaveLength(1);

    setHidden(false);
    vi.advanceTimersByTime(1);
    setHidden(true);
    expect(h.sent('heartbeat')).toHaveLength(2);

    setHidden(false);
    vi.advanceTimersByTime(500);
    h.plugin.setVideo({ videoId: 'v2' });
    setHidden(true);
    expect(h.sent('heartbeat')).toHaveLength(3);
    expect(h.sent('heartbeat')[2]?.videoId).toBe('v2');
  });

  it('flushes one unit on hide and foreground resume without bypassing burst limits', async () => {
    let hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    const setHidden = (next: boolean) => {
      hidden = next;
      document.dispatchEvent(new Event('visibilitychange'));
    };

    h = await createHarness({
      customBeacon: undefined,
      heartbeatInterval: 60_000,
      batch: { maxEvents: 4, intervalMs: 60_000 },
    });
    h.plugin.trackEvent('queued-before-hide');
    expect(fetchMock).toHaveBeenCalledTimes(0);

    setHidden(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodies()[0].events.map((e: { event: string }) => e.event)).toEqual([
      'viewStart',
      'custom:queued-before-hide',
      'heartbeat',
    ]);

    h.plugin.trackEvent('queued-while-hidden');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    setHidden(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies()[1].events.map((e: { event: string }) => e.event)).toEqual([
      'custom:queued-while-hidden',
    ]);
    await h.plugin.destroy();
    h = undefined;

    // Unbatched after exhausting the 15-token burst: hide does not bypass rate limit and drains 1 unit per 500ms
    fetchMock.mockClear();
    h = await createHarness({ customBeacon: undefined, heartbeatInterval: 60_000 });
    for (let i = 0; i < 14; i++) h.plugin.trackEvent(`burst-${i}`);
    expect(fetchMock).toHaveBeenCalledTimes(15);

    h.plugin.trackEvent('queued-1');
    h.plugin.trackEvent('queued-2');
    setHidden(true);
    expect(fetchMock).toHaveBeenCalledTimes(15);

    await vi.advanceTimersByTimeAsync(500);
    expect(fetchMock).toHaveBeenCalledTimes(16);
    await vi.advanceTimersByTimeAsync(500);
    expect(fetchMock).toHaveBeenCalledTimes(17);
  });

  it('does not flush on foreground resume during active backoff or open circuit', async () => {
    let hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    const setHidden = (next: boolean) => {
      hidden = next;
      document.dispatchEvent(new Event('visibilitychange'));
    };

    fetchMock.mockResolvedValueOnce({ status: 429, headers: { 'Retry-After': '5' } });
    h = await createHarness({ customBeacon: undefined, heartbeatInterval: 60_000 });
    await Promise.resolve();
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    h.plugin.trackEvent('during-backoff');
    setHidden(true);
    await vi.advanceTimersByTimeAsync(1000);
    setHidden(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await h.plugin.destroy();
    h = undefined;

    vi.spyOn(Math, 'random').mockReturnValue(0);
    fetchMock.mockReset().mockResolvedValue({ status: 500 });
    h = await createHarness({ customBeacon: undefined, heartbeatInterval: 60_000 });
    await vi.advanceTimersByTimeAsync(10_000);
    for (let i = 0; i < 4; i++) {
      h.plugin.trackEvent(`fail-${i}`);
      await vi.advanceTimersByTimeAsync(10_000);
    }
    expect(fetchMock).toHaveBeenCalledTimes(5);

    fetchMock.mockClear();
    h.plugin.trackEvent('during-open-circuit');
    setHidden(true);
    setHidden(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cancels pending transport backoff and drain timers on plugin destroy()', async () => {
    fetchMock.mockResolvedValueOnce({ status: 429, headers: { 'Retry-After': '5' } });
    h = await createHarness({ customBeacon: undefined, heartbeatInterval: 60_000 });
    await Promise.resolve();
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    h.plugin.trackEvent('queued-before-destroy');
    expect(vi.getTimerCount()).toBeGreaterThan(1);

    await h.plugin.destroy();
    h = undefined;
    expect(vi.getTimerCount()).toBe(0);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('re-init after destroy() delivers viewStart through a fresh transport', async () => {
    fetchMock.mockResolvedValueOnce({ status: 429, headers: { 'Retry-After': '5' } });
    h = await createHarness({ customBeacon: undefined, heartbeatInterval: 60_000 });
    await Promise.resolve();
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    h.plugin.trackEvent('queued-before-destroy');
    await h.plugin.destroy();
    expect(vi.getTimerCount()).toBe(0);

    // A re-init must get a fresh transport: the destroyed one drops every send
    await h.plugin.init(h.api);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies()[1]?.event).toBe('viewStart');

    await h.plugin.destroy();
    h = undefined;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps viewEnd with resolved function headers when destroy() races async headers', async () => {
    h = await createHarness({
      customBeacon: undefined,
      heartbeatInterval: 60_000,
      headers: () => ({ 'X-CSRF-TOKEN': 'csrf-1' }),
    });
    // Let the viewStart beacon clear the headers() microtask.
    await vi.advanceTimersByTimeAsync(0);

    await h.plugin.destroy();
    h = undefined;
    await vi.advanceTimersByTimeAsync(0);

    const viewEndCall = fetchMock.mock.calls.find(
      (call) => JSON.parse(String((call[1] as RequestInit).body)).event === 'viewEnd'
    );
    expect(viewEndCall).toBeDefined();
    expect(((viewEndCall![1] as RequestInit).headers as Headers).get('X-CSRF-TOKEN')).toBe('csrf-1');
    expect(vi.getTimerCount()).toBe(0);
  });
});
