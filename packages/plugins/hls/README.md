# @scarlett-player/hls

HLS playback plugin for Scarlett Player. Uses hls.js with native Safari fallback.

> **Docs:** [scarlettplayer.com/documentation](https://scarlettplayer.com/documentation/) · **For AI coding agents:** [llms.txt](https://scarlettplayer.com/llms.txt) (index) and [llms-full.txt](https://scarlettplayer.com/llms-full.txt) (every guide as one Markdown file)

## Installation

```bash
npm install @scarlett-player/core @scarlett-player/hls
```

## Usage

```typescript
import { createPlayer } from '@scarlett-player/core';
import { createHLSPlugin } from '@scarlett-player/hls';

const player = await createPlayer({
  container: document.getElementById('player'),
  src: 'https://example.com/video.m3u8',
  plugins: [createHLSPlugin()],
});
```

## Features

- Adaptive bitrate streaming with quality level selection
- Live stream support with DVR
- Low-latency HLS (LL-HLS): part loading, latency catch-up, and live metrics
  reported through player state
- Native Safari HLS fallback (and hls.js lazy loading everywhere else)
- Self-healing error recovery: bounded retries with jittered backoff,
  auto-reconnect after mid-playback failures (VOD resumes at position, live
  rejoins the edge), and a load watchdog so a dead source never leaves the
  viewer on an endless spinner
- Playlist refresh validation: a live refresh that returns an error page, a
  master-only response, or an empty document is treated as a transient
  network error instead of being indexed blindly
- Structured error codes (MEDIA_NETWORK_ERROR, MEDIA_APPEND_ERROR,
  MEDIA_BUFFER_FULL, PLAYLIST_INVALID, ...) so UIs can show accurate copy

## Seek state and events

On the media element's `seeking` event, the provider publishes its new
`currentTime` before setting `seeking: true`. This applies to both hls.js and
native Safari playback, and lets state subscribers read the seek target even
before the next timeupdate. It does not emit `playback:seeking` from that
handler: that event is an incoming seek command and re-emitting it would loop.
On completion it sets `seeking: false` and emits `playback:seeked { time }`.
The [analytics plugin](../analytics/README.md#seek-tracking) uses this state
transition to track native/element-driven seeks without duplicating recent
player-requested seeks. When a provider reload or source release aborts an
in-flight seek without firing `seeked` (`!video.seeking` at `loadedmetadata`,
`playing`, `MANIFEST_PARSED`, or source release), the plugin silently
reconciles `seeking` back to `false` without emitting `playback:seeked`, and
clears `seeking: false` on terminal stall teardown.

**Live seeks stop at the live sync position.** A `playback:seeking` request on
a live stream is clamped to the DVR window, and its upper end is the live sync
position (`getLiveInfo().liveSyncPosition`: the stream's target latency behind
the edge), not the end of the seekable range. Nothing is loaded past the last
segment, so a seek to the very end used to pause and buffer; dragging the
progress bar to the end, pressing End, or calling `player.seek()` past the sync
position now lands where `seekToLive()` would and keeps playing. This holds on
both hls.js and native Safari playback. VOD seeks still clamp to
`[0, duration]`.

## Autoplay refusal

When the browser rejects the element's `play()` for a core `play()` request with
a `NotAllowedError` (autoplay policy: no gesture yet, sound on), the plugin
emits `playback:blocked { reason: 'autoplay', name }` and logs at info. The
element stays paused and the viewer's own play works. Any other rejection is
logged as a warning and emits nothing. A resume the browser refuses after a
reconnect or error recovery is logged at info, not emitted. When a post-reload
resume `play()` is rejected while the element stays paused, the plugin syncs
`playing: false`, `paused: true`, `waiting: false`, `buffering: false`, and
`playbackState` (`'paused'` after playback has started, `'ready'` before first
play) without emitting `playback:pause` or `playback:blocked`, so the UI spinner
stops and the stall watchdog and ceiling freeze until the viewer resumes.

## Segment measurements

Both the regular and light hls.js builds emit the core `media:segment` event
when a media fragment request completes, and on a non-fatal fragment load error
or timeout with measurable hls.js stats:

```typescript
player.on('media:segment', ({ durationMs, bytes, ok, kind }) => {
  // durationMs: loading.end - loading.start on completed requests;
  // on incomplete non-fatal failures (loading.end === 0): performance.now() - loading.start
  // bytes: stats.loaded
  // ok: true on load, false on non-fatal load error/timeout
  // kind: 'main' | 'audio' | 'subtitle'
});
```

This event is emitted only for hls.js fragments with valid load timing and
byte measurements. It is not emitted on native Safari HLS, or by progressive
MP4 or WHEP providers; missing events are not zero-byte or zero-duration loads.
The existing `bandwidth` state updates remain unchanged.

## Configuration

All options are optional; defaults shown.

```typescript
createHLSPlugin({
  debug: false,                 // hls.js debug logging

  // Buffering
  maxBufferLength: 30,          // Forward buffer target (seconds)
  maxMaxBufferLength: 600,      // Hard forward buffer cap (seconds)
  backBufferLength: 30,         // Back buffer kept for DVR (seconds)
  enableWorker: true,           // Transmux in a Web Worker
  capLevelToPlayerSize: true,   // Cap ABR to the player element size
  initialBandwidthEstimate: undefined, // Override initial ABR estimate (bps)

  // Loading
  autoStartLoad: true,          // false: fetch nothing until Play (hls.js and native; see below)
  startPosition: -1,
  loadTimeoutMs: 30000,         // Load watchdog, then auto-reconnect; 0 disables
  nativePauseReleaseMs: 0,      // Native live only: release a played source paused this long; 0 = off

  // Live / low latency (see below). Every key here except lowLatencyMode is
  // left to hls.js unless you set it - none is ever passed as undefined.
  lowLatencyMode: false,
  liveSyncDuration: undefined,          // Target latency in seconds
  liveSyncDurationCount: undefined,     // ...or as a count of target durations
  liveMaxLatencyDuration: undefined,    // Seek forward past this latency
  liveMaxLatencyDurationCount: undefined,
  maxLiveSyncPlaybackRate: undefined,   // Defaults to 1.1 when lowLatencyMode
  liveDurationInfinity: undefined,      // Report live duration as Infinity

  // Error recovery
  maxNetworkRetries: 3,
  maxMediaRetries: 2,
  retryDelayMs: 1000,           // Base backoff delay
  retryBackoffFactor: 2,
  validatePlaylists: true,      // Reject malformed playlist refreshes

  // Auto-reconnect (after a fatal error once playback had started)
  autoReconnect: true,
  reconnectBaseDelayMs: 2000,
  reconnectMaxDelayMs: 30000,
  reconnectWindowMs: 300000,    // Keep trying for 5 minutes
  stallTimeoutMs: 120000,       // Fatal error if a mid-playback stall outlasts this; 0 disables
  liveStallNudgeMs: 4000,       // Native live: seek to the live edge after this much stall; 0 disables
});
```

## Low-Latency HLS

`lowLatencyMode` is off by default and opt-in, so upgrading changes nothing for
an existing consumer. Turning it on does more than set the hls.js flag:

```typescript
createHLSPlugin({ lowLatencyMode: true });
```

- hls.js loads `EXT-X-PART` parts and issues blocking playlist reloads.
- **Latency catch-up is enabled.** hls.js ships `maxLiveSyncPlaybackRate: 1`,
  which disables catch-up entirely, so LL-HLS would otherwise parse and load
  parts and then let latency settle wherever the buffer landed and never pull
  it back. The plugin defaults it to `1.1` when (and only when) low latency is
  requested. Override it - `1.05` is gentler and slower to recover.
- `liveSyncDuration` / `liveSyncDurationCount` override the target latency the
  manifest asks for; `liveMaxLatencyDuration` / `liveMaxLatencyDurationCount`
  set the latency at which the player seeks forward instead of speeding up.

**The manifest has to support it.** Low latency needs
`#EXT-X-SERVER-CONTROL:CAN-BLOCK-RELOAD=YES,PART-HOLD-BACK=<n>` and
`#EXT-X-PART` (declared with `#EXT-X-PART-INF:PART-TARGET=<n>`). Setting the
flag against a plain live playlist changes nothing but the config.

### What the player reports

| Key | Meaning |
|---|---|
| `live` | The playlist has no `EXT-X-ENDLIST` |
| `liveLatency` | Seconds behind the live edge |
| `liveEdge` | `latency <= targetLatency + max(1.5, partTarget ?? targetduration / 2)` |
| `seekableRange` | The DVR window, from the playlist rather than `video.seekable` |
| `lowLatencyMode` | Low latency is EFFECTIVE - see below |

Each has a matching event: `live:latency`, `live:edgechange`,
`live:seekablerange`, `live:lowlatency`. All four fire only on change.

`lowLatencyMode` reports effect, not intent: it is true only when the manifest
actually carries parts (or advertises blocking reloads) **and** the config
requested low latency. A host that sets the flag against a plain live manifest
gets no LL badge, and neither does an LL manifest played without the flag,
because hls.js will not load its parts either way.

`getLiveInfo()` returns the same truth from the provider directly:

```typescript
const provider = player.getPlugin('hls-provider');
provider.getLiveInfo();
// { isLive: true, latency: 1.53, targetLatency: 1.5, drift: 1.0,
//   liveSyncPosition: 24.55, lowLatency: true }
```

On native Safari HLS there is no latency API, so `latency` is the distance to
`video.seekable.end` - a buffer distance, not a measured latency - and the edge
threshold stays deliberately loose. Treat those numbers as an approximation.

When a live stream ends with `EXT-X-ENDLIST`, `live` turns false and
`seekableRange` is cleared. On native Safari HLS the signal is the element's
duration: it is `Infinity` while the stream is live and turns finite once the
playlist ends, which sets `live` to false and clears `seekableRange`,
`liveEdge`, `liveLatency` and `lowLatencyMode` as on hls.js (logged at info as
"Native live stream ended (finite duration)"). A `NaN` duration, the element's reset value while a
reload re-runs the load, classifies nothing: it neither sets nor clears `live`.
hls.js reads the end from the playlist instead, because its MSE duration is
finite while the stream is live. `provider.getPlaylistStart()` still answers the
start of the last playlist hls.js loaded, in seconds on the player timeline,
which the UI's Replay uses to restart a finished sliding window at its first
segment (under MSE the element's finite `seekable` range starts at 0). It
returns `null` on native HLS, where the element's `seekable` is accurate, and
before any playlist has loaded.

### Rejoining the live edge

Call `player.seekToLive()`, or emit `live:seektolive` from a control. Both land
on the provider's `liveSyncPosition` before falling back to the end of the
seekable range. Under low latency that distinction matters: the end of the
seekable range is past the last loaded part, and seeking there stalls.

## Error Recovery

Recoverable errors retry with jittered exponential backoff; the retry budget
restores itself once media flows again (the network budget when a fragment
downloads, the media budget when a fragment has been remuxed and buffered), so
a long live event's transient blips never accumulate into a terminal failure.
A terminal failure cancels any recovery still waiting on its backoff. Network errors spend
`maxNetworkRetries`; media errors spend `maxMediaRetries`. hls.js `mux` errors
(remux failures such as `remuxAllocError`) spend the `maxMediaRetries` budget
too: same `recoverMediaError()` recovery, same `error:media` events, with
`detail.type` staying `'mux'` so analytics can still tell the classes apart.
When retries are exhausted after playback had started, the plugin tears down
and rebuilds the pipeline automatically (emitting `error:reconnecting` and
`error:recovered` for the UI), and reconnects immediately when the browser
comes back online. Only after the reconnect window closes does the viewer see
the retry UI.

Where a recovered stream resumes: VOD goes back to the position the viewer had
when the first failure hit. Native HLS live reloads (error recovery and
auto-reconnect) rejoin the live edge even if the viewer was behind it in the
DVR window. The plugin seeks to the last seekable range's end minus target
latency, clamped to that range's start, unless playback already sits within
the edge tolerance or a viewer seek is in progress. If no range exists at
metadata, it waits for `canplay`, `progress` or `durationchange`; a viewer
seek or pipeline teardown cancels that pending rejoin. The first native load
keeps Safari's or the host's chosen start position. On hls.js, reconnect
keeps the configured `startPosition`: the default `-1` selects
`liveSyncPosition` unless the playlist supplies `EXT-X-START`, which takes
precedence. No saved DVR position is restored on a live hls.js reconnect.

The fatal `error` that opens such a reconnect carries `detail.reconnecting:
true`, decided before the event is emitted, so a listener (analytics, a host's
telemetry) can tell a failure the plugin will try to recover from from a
terminal one. Network, media and mux failures qualify on a live source, and on
a VOD once its manifest has loaded (whether or not it has started playing); a
VOD whose manifest never loaded stays manual. A load that hits `loadTimeoutMs`
qualifies even before that, because a stalled load is usually transient (a
wrong URL errors rather than stalls) and live is only known once the source
has loaded; the source then gets the finite `reconnectWindowMs` window until
it is classified live. A failure of a later attempt inside that window is
marked `reconnecting` too, since the plugin keeps retrying. `fatal` stays `true`. Normally `error:reconnecting` follows,
then either `error:recovered` or `error:reconnect-exhausted` and a final fatal
`error` with `detail.reconnectExhausted: true`. If the reconnect window has
already run out, a qualifying fatal error can still carry the marker, but
the scheduler goes straight to `error:reconnect-exhausted` and the final fatal
`error`, with no intervening `error:reconnecting`. The final error has no
`reconnecting` flag.

`maxNetworkRetries` and `maxMediaRetries` also cover the first load on native
HLS (Safari, iOS). A media element error before `loadedmetadata` re-requests
the source on the same backoff instead of failing at once. On that first load,
`MEDIA_ERR_DECODE` spends the media budget and every other code spends the
network budget, including `MEDIA_ERR_SRC_NOT_SUPPORTED`, which is how Safari
reports a manifest that answered 4xx or 5xx. Set `maxNetworkRetries: 0` to fail
on the first error. `loadTimeoutMs` stays one ceiling over the whole load,
retries included, and a timeout ends the load even with budget left. (With
`autoStartLoad: false` the ceiling starts at the first play, see "Deferred
loading on native HLS (iOS)" below.) A
timeout stops the stalled fetch (the element's `src` is removed) and, with
`autoReconnect` on, hands the source to auto-reconnect: the fatal `error` has
`detail.reconnecting: true`, `error:reconnecting` follows, and a source that
comes back recovers with `media:loaded` and `error:recovered`. The viewer's
muted and volume settings are put back on the element after every reconnect,
before `error:recovered`.

A load that fails for good emits a fatal `error` with a structured code
(`MEDIA_NETWORK_ERROR` or `MEDIA_DECODE_ERROR`; a mux failure is classified as
a decode failure) before `load()` settles, so the host never sees a generic
`SOURCE_LOAD_FAILED` for it. Its `detail` carries `type` (`'network'`,
`'media'`, `'mux'` or `'other'`), `attempts` and `retriesExhausted`, and,
where they apply, the fields below (the media error fields are native only):

| Field | Meaning |
|---|---|
| `mediaErrorCode` | `MediaError.code` of the element error (1 aborted, 2 network, 3 decode, 4 source not supported) |
| `mediaErrorMessage` | `MediaError.message`, when the browser gave one |
| `timedOut` | `true` when `loadTimeoutMs` ended the load, on either path (native or hls.js). The message is exactly `Video took too long to load (network timeout)`, `retriesExhausted` is `false`, and on native the media error fields describe the last error seen, if any |
| `stalled` | `true` when `stallTimeoutMs` ended a mid-playback stall (see below); `reconnectExhausted` is `true` too |

### Stall watchdog and `stallTimeoutMs`

Once a source has started playing, a watchdog checks that `currentTime`
advances, every `max(15 s, 4 x target duration)` capped at 30 s, on both hls.js
and native HLS. Stalled time is the sum of the checks in which it did not
advance. When it passes that interval the watchdog starts auto-reconnect, as for
a fatal network error. Startup buffering is never a stall (`loadTimeoutMs` covers
it): counting starts at the source's first `playing`. A pause freezes the clock
without resetting it, so a viewer's pause/play during a stall does not restart
detection, and an element that resumed but is still buffering counts as stalled.
Checks are skipped while the page is hidden or the browser
reports it is offline (the `online` event already retries), and that time is
not counted as stalled time. The same goes for a suspended page: iOS stops
timers while a page is backgrounded or locked, but the clock keeps running, so a
check that runs far late (more than two intervals, and never less than 10 s) and
a `stallTimeoutMs` timer that fires that late start their measurement over
instead of counting the gap as a stall. A seek is not a stall, but one that
never ends is:
when the player has been `seeking` for a whole check interval with no segment
arriving (hls.js then keeps re-seeking to the moving live window, so
`currentTime` jumps forward while nothing is shown), the jumps are ignored and
the seeking time counts as stalled time. Repeated completed seeks without
intervening playback progress are also bounded by an unpaused wall-time budget
of one stall threshold (15 s by default) so they cannot defeat stall detection
or `stallTimeoutMs` (provider seeks never reset the stall clock), while viewer
scrubbing stays uninterrupted. The analytics error beacon carries
`stalled: true` on the terminal error.

**Native live (iOS Safari) is faster.** A native live stream ticks every second
instead of every 15 s; streams that become `live: true` after playback starts
upgrade to the 1 s fast-path cadence without losing accumulated stall time, and
downgrade cleanly when `EXT-X-ENDLIST` ends live. After `liveStallNudgeMs` of
stalled time (default `4000`, `0` disables) the plugin seeks to the live sync
position, once per stall episode, when the playlist has advanced more than a
second past the viewer, and skips the nudge when it has not. If the stall goes
on, the reload hands off to auto-reconnect at 15 s of stalled time (it used to
take 15 to 30 s). The nudge's seek is an ordinary element seek: one
`playback:seeked` per episode. hls.js and native VOD keep the slow cadence.

`stallTimeoutMs` (default `120000`, `0` disables) bounds the whole stall. Its
clock starts at the first detection (on native live, at the nudge) and keeps
running across reconnect attempts, including one that reloads fine and stalls
again; only real playback progress resets it. When it fires less than 1 s after
a seek re-based the stall reference (for example, a late forward seek with
`autoReconnect: false`), a one-shot ~1 s grace re-check prevents a false fatal
on a healthy stream. When `stallTimeoutMs` runs out, live and VOD alike,
reconnecting stops and the player emits `error:reconnect-exhausted` followed by
a fatal `error` (`MEDIA_NETWORK_ERROR`, `detail.stalled: true`) instead of
rebuffering silently forever, preserving the true stall-episode reconnect
attempt count across `loadedmetadata` reconnect reloads (`attempts` on
`error:reconnect-exhausted` and fatal `detail.attempts`; `0` when
`autoReconnect: false`). It does not run while the viewer is paused.

Every media element error is also reported on `media:error`, as an
`Error` whose numeric `code` is the `MediaError.code` and whose `detail`
carries `mediaErrorCode`, `networkState` and `readyState` (the element's state
when the error fired). When the browser gives no message, codes 4 and 2 read
"Media source not supported" and "Media network error" rather than the generic
"Video playback error". The one exception is a code 4 error from an element
that holds no source at all (`networkState` 3, no `src`, no `currentSrc`): that
is the page releasing its media, which iOS reports in bursts as a viewer
leaves, so it is logged at debug and not reported.

The other exception is the plugin's own reload failing on native HLS
(auto-reconnect, native error recovery, an AirPlay switch). A reload re-runs the
element's load algorithm, and Safari reports a failure before `loadedmetadata`
as code 4 with `readyState` 0 whatever the real cause, so for a source that was
playing it is not an unsupported format. Only the first such failure of an
outage is reported on `media:error`, and its `detail` also carries
`reconnecting: true` and `attempts` (the attempt number). Its category stays
that of code 4 (`source`): no `detail.type` is set. The later failures of the
same outage are logged at info ("Native reload failed (not reported)", with the
phase, attempt and element state) and emit nothing. The next outage, after a
reload has loaded, reports its first failure again. Errors from the first load
of a `loadSource()`, other codes and any code 4 with metadata loaded are
reported as before. The same `detail` keys appeared only on fatal `error`
events until now.

`player.load(url)` resolves when the manifest has been parsed and the source is
playable. It stays pending through the in-place retries above, and settles as
soon as the plugin reports a fatal `error`, even when that error carries
`detail.reconnecting: true` and auto-reconnect carries on behind it. It does
not reject on a source failure: core reports the failure through the `error`
event and the error state. This differs from the WHEP provider, whose `load()`
stays pending while its reconnect scheduler works. Hosts that need progress
listen to `error:reconnecting`, `error:recovered` and fatal `error`, not to the
promise. When a load that settled this way later recovers, core starts
playback on `error:recovered` if that load asked for autoplay (the `autoplay`
option, or a per-load `autoplay` override).

A load in progress carries over a provider switch: when AirPlay connects or
disconnects before the source has loaded, and the plugin moves between native
HLS and hls.js, `load()` stays pending and settles with the new pipeline's
load instead of failing.

### Deferred loading on native HLS (iOS)

`autoStartLoad: false` has always kept hls.js idle until the host calls
`startLoad()`. On the native pipeline (iOS Safari, or AirPlay) it now defers the
source itself, so a page that waits for Play downloads nothing until then:

- `loadSource()` / `player.load()` resolve with the element untouched: `preload`
  is `none` (also on a host-supplied `<video>`), no `src`, no `loadTimeoutMs`
  watchdog (the only `load()` call drops a previous source still attached to a
  reused element). State goes to `ready`, so the big play button shows.
- The first `video.play()` on the element, from any caller (the UI plays the
  element directly), sets `src` synchronously inside that call and then plays,
  so the viewer's tap stays the gesture that starts playback. `loadTimeoutMs`
  and the initial retry budget count from that play. Core autoplay after
  `load()` counts as a play. The element is handed back with no own `play`
  property once the fetch starts, and on `destroy()`.
- What arrives late: `media:loaded`, `media:loadedmetadata`, `live` and
  `duration` come after the first play instead of before it, and so does
  everything that waits for them (the captions plugin's native tracks, the
  AirPlay plugin's attach, `data-start-time`). Pass `isLive` yourself if you need
  it before Play. Startup metrics that run from the play request to the first
  frame now include the manifest and first segment on these pages, so iOS
  startup times rise on deferred pages; that is the deferral, not a regression.
- `getHlsInstance()` stays `null` on native, as before.
- An auto-reconnect that fires while the viewer is paused on a **live** or
  not-yet-loaded source loads nothing: it ends with `error:recovered` and the
  next play fetches. A paused VOD source reloads normally and keeps its position.

`nativePauseReleaseMs` (default `0`, off) is the pause policy for a native
**live** source, which WebKit keeps refreshing while paused. When it is above
zero, a viewer pause lasting that long removes the element's `src` and calls
`load()`; `live`, `duration`, `currentTime` and `paused` keep their values, and
no error is raised. The next `play()` fetches the source again (a provider
reload, so a failure hands off to auto-reconnect) and rejoins the live edge. VOD
is never released. While released the element shows its `poster`, or black,
instead of the last frame. A release is not a stall: the stall clock and ceiling
are cleared.

The load that brings a released source back emits `media:loaded` with
`reason: 'native-pause-resume'` beside `src` and `type`, so a plugin can tell
the same media resuming from a new load and keep what the viewer chose (the
captions plugin keeps their caption choice). Its timing and the other fields
are those of any load. One release marks one completed load. If the resume
fails, the mark stays for the retry or reconnect that gets the source back,
including one the next play makes after a reconnect landed while paused. A new
load, a provider switch, `destroy()` and a failure nothing will retry drop it.
Every other `media:loaded` has no `reason`, including the one after a reconnect
that released a source without the pause timer.

The next `play()` is caught by a temporary wrapper on the element's `play`
(the same one a deferred load uses). A wrapper of yours placed over it, or a
reference you kept, stays safe to call: once the plugin's wrapper has run or
been replaced it only forwards, with your receiver and arguments, to the `play`
it wrapped. If a listener loads, switches or destroys from inside that first
`play()`, the old call rejects with `AbortError` without playing, as an
interrupted native play does.

The timer starts on a viewer pause of a source that has been played (and after a
reconnect, a resumed fetch or a provider switch); a native live source loaded
but never played never changes `paused` and so is not released. That case is
covered by `autoStartLoad: false`, which keeps the source and its `load()`
deferred until the first play.

### Unsupported browsers

`canPlay()` accepts a source whose path ends in `.m3u8` or whose URL carries an
mpegurl MIME hint, regardless of browser support, so an HLS source is never
reported as `PROVIDER_NOT_FOUND`. A browser with neither hls.js (MSE) nor
native HLS gets a fatal `SOURCE_NOT_SUPPORTED` from `load()`: the error
message summarises the support probes (both `canPlayType()` answers,
`MediaSource`, `ManagedMediaSource`, `WebKitMediaSource`, hls.js), and
`context.probes` carries them in full along with the user agent.

## Light Build

`@scarlett-player/hls/light` uses hls.js/light (roughly 35% smaller, no
subtitles, ID3, or DRM support). Both entries wrap the same internal factory,
so the light build carries identical error handling and recovery.

```typescript
import { createHLSPlugin } from '@scarlett-player/hls/light';
```

## Quality Selection

```typescript
// Get available qualities (HLSQualityLevel[], empty on native Safari HLS)
const qualities = player.getQualities();
// [{ index: 0, width: 1920, height: 1080, bitrate: 5000000, label: '1080p', codec: 'avc1,mp4a' }, ...]

// Set quality by index (use -1 for auto)
player.setQuality(0);
player.setQuality(-1); // Auto/ABR

// Get current quality index (-1 while auto)
const current = player.getCurrentQuality();
```

## Diagnostics

The plugin implements the optional `getDiagnostics()` hook for troubleshooting snapshots:

```typescript
const hls = player.getPlugin<IHLSPlugin>('hls-provider');
const diag = hls.getDiagnostics();

console.log(diag.engine);            // 'hls.js' | 'native' | null
console.log(diag.selectedLevel);     // Current level index
console.log(diag.quality);           // { bitrate, width, height }
console.log(diag.bandwidthEstimate); // bits per second
console.log(diag.live);              // boolean
console.log(diag.lowLatency);        // boolean
console.log(diag.retryCount);        // Network + media retries
console.log(diag.reconnectAttempts); // Auto-reconnect attempts (current cycle or stall episode)
console.log(diag.buffered);          // Bounded buffered time ranges (max 32)
console.log(diag.seekable);          // Bounded seekable time ranges (max 32)
```

Works in both hls.js and native Safari playback modes, and in the light build.

## License

MIT
