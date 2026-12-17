# @scarlett-player/analytics

Analytics plugin for Scarlett Player that collects Quality of Experience (QoE) metrics and engagement data for live events and VOD content.

> **Docs:** [scarlettplayer.com/documentation](https://scarlettplayer.com/documentation/) · **For AI coding agents:** [llms.txt](https://scarlettplayer.com/llms.txt) (index) and [llms-full.txt](https://scarlettplayer.com/llms-full.txt) (every guide as one Markdown file)

## Features

- **Quality of Experience (QoE) Metrics**
  - Startup time tracking
  - Rebuffering detection and measurement
  - Quality level changes
  - Error tracking

- **Engagement Analytics**
  - Watch time vs. play time
  - Pause/seek behavior
  - Completion rates
  - Exit type detection

- **Automatic Tracking**
  - Periodic heartbeat reporting
  - Page visibility handling
  - Persistent viewer identification
  - Session management

- **Custom Events**
  - Track business events (purchases, signups, etc.)
  - Custom dimensions support
  - Flexible data collection

## Installation

```bash
npm install @scarlett-player/analytics
```

Or with pnpm:

```bash
pnpm add @scarlett-player/analytics
```

## Basic Usage

```typescript
import { createPlayer } from '@scarlett-player/core';
import { createHLSPlugin } from '@scarlett-player/hls';
import { createAnalyticsPlugin } from '@scarlett-player/analytics';
import { uiPlugin } from '@scarlett-player/ui';

const player = await createPlayer({
  container: '#player',
  src: 'https://example.com/stream.m3u8',
  plugins: [
    createHLSPlugin(),
    createAnalyticsPlugin({
      beaconUrl: 'https://api.example.com/analytics/beacon',
      videoId: 'event-123',
      videoTitle: 'Live Fight Night',
      isLive: true,
      viewerId: user?.id,
      viewerPlan: 'ppv',
    }),
    uiPlugin(),
  ],
});
```

## Configuration

### Required Options

```typescript
{
  beaconUrl: string;    // Your analytics API endpoint
  videoId: string;      // Unique video identifier
}
```

### Optional Options

```typescript
{
  // Video metadata
  videoTitle?: string;
  videoSeries?: string;
  videoDuration?: number;
  isLive?: boolean;

  // Viewer information
  viewerId?: string;              // Auto-generated if not provided
  viewerPlan?: string;            // 'free', 'ppv', 'subscriber', 'premium', or your own

  // Custom dimensions (string, number or boolean values; merged into every beacon without redaction)
  customDimensions?: Record<string, string | number | boolean>;

  // Behavior
  heartbeatInterval?: number;     // Default: 10000ms (10 seconds); minimum 1000ms (<= 0 or non-finite falls back to 10000ms)
  rebufferGraceMs?: number;       // Default: 250ms; 0 opens synchronously; negative/non-finite uses 250
  idleTimeout?: number;           // Default: 1800000ms (30 min); 0 disables; negative/non-finite uses the default (see Idle views)
  errorSampleRate?: number;       // Default: 1.0 (100%)
  disableInDev?: boolean;         // Default: false
  respectDoNotTrack?: boolean;    // Default: false; suppress beacons for DNT=1 or GPC
  anonymous?: boolean;            // Default: false; per-view IDs without storage
  beforeSend?: (payload: BeaconPayload) => BeaconPayload | null; // Alter/drop each beacon
  playerInitTime?: number;        // Host epoch ms; used for viewStart.playerInitMs
  batch?: boolean | { intervalMs?: number; maxEvents?: number }; // Off by default; 10s/20 events
  apiKey?: string;                // HTTPS endpoints only: X-API-Key header, or ?api_key= on unload (see API key transport)
  headers?: Record<string, string> | (() => Record<string, string> | Promise<Record<string, string>>);
                                  // Extra headers for the fetch transport; a function is resolved per beacon (CSRF, Bearer), unload has limits (see Extra headers)
  customBeacon?: (url: string, payload: BeaconPayload) => void; // Replace the transport (see Testing)
}
```

## Events Tracked

### Automatic Events

The plugin automatically tracks these events:

| Event | Description | Data |
|-------|-------------|------|
| `viewStart` | A view began: player initialized, another video (see [Views and track changes](#views-and-track-changes)), or a replay after `ended` | viewId, sessionId, environment, pageUrl (origin + pathname only), optional referrerOrigin, pageLoadToInitMs, optional playerInitMs |
| `playRequest` | Play requested: core `play()`, a control or autoplay | timestamp, readyState (element readiness), resume (`currentTime > 0` at the request) |
| `playBlocked` | The browser refused a play request (autoplay policy, a `NotAllowedError`): the view is waiting for the viewer to tap play. Sent when the provider emits `playback:blocked`; a core or provider older than that event never sends it | reason: `autoplay`, optional errorName (`NotAllowedError`), readyState. See [Start state](#start-state) |
| `videoStart` | First frame confirmed by rVFC or advancing timeupdate, once per view | firstFrameSource: `rvfc` or `progress`; startupTime: play request (core `play()`, control or autoplay) to first frame, in ms |
| `heartbeat` | Periodic update (10s default) while the view is open | watchTime (time the view has been open), playTime (only the time actually spent playing, not stalled or paused), rebufferCount, rebufferDuration, reconnectCount, reconnectDuration, avgBitrate, maxBitrate, qualityChanges, pauseCount, pauseDuration (a pause still in progress included), seekCount, elementSeekCount, errorCount, warningCount, qoeScore, qoeVersion: 3, currentTime, duration; on live views the [latency fields](#live-latency) and dvrTime; optional measurement fields segmentCount, segmentBytes, segmentLoadAvgMs, segmentLoadMaxMs, segmentErrors, segmentThroughputBps, decodedFrames, droppedFrames, decodedFramesTotal, droppedFramesTotal (see below) |
| `pause` | Playback paused by the viewer. Not sent, and not counted in pauseCount, for the pause the element fires when the media ends (the one `ended` follows). A pause in the last half-second of VOD is sent a moment later, once `ended` has not followed it | currentTime, pauseCount |
| `seeking` | A player-requested seek started: the first request of a burst, then the burst's latest target once per second; or the first element-driven seek of a burst (see [Seek tracking](#seek-tracking)) | seekTo: the seek target in seconds (not the position the seek left), seekCount at emission, seekSource: `'player'` or `'element'`; on live seeks with an available window, seekableStart and seekableEnd (seconds) |
| `rebufferStart` | Waiting persisted through `rebufferGraceMs`, visible playback froze for 2 s, or a provider reconnect began; duration starts at waiting, the last sampled advance, or reconnect | rebufferCount, cause: `waiting`, `progress` or `reconnect` |
| `rebufferEnd` | Confirmed buffering ended, whether by resuming or the stall ending in a pause or the view ending (another video, `ended`, a fatal error, `destroy()`) | duration, totalRebufferTime (ms, including the grace) |
| `qualityChange` | Quality level changed (manual selection or an automatic ABR switch) | bitrate, width, height, auto |
| `error` | Error occurred: a media element error or player `error` event | errorType, errorMessage (URL query/fragment stripped), optional errorCode (string or number), fatal, errorCategory, errorSeverity; validated httpStatus, mediaErrorCode, networkState, readyState, attempts, retriesExhausted, reconnectExhausted, reconnecting, timedOut, stalled (true on the terminal error of the HLS stall ceiling) when the provider supplies them; online (boolean, when `navigator.onLine` is available); sourceHost (the source's host name only: no scheme, port, path, query or fragment; absent for `blob:`/`data:` sources). Classification uses code/detail, not message text: an element error with no player code is classified by its MediaError code (2 `network`, 3 `media`, 4 `source`). No raw detail or signed URL is sent. A fatal error marked `reconnecting` is sent with errorSeverity `warning` (see [Reconnects](#reconnects)) |
| `reconnecting` | The provider started auto-reconnecting (see [Reconnects](#reconnects)) | reconnectCount; attempt, delayMs and elapsedMs when supplied as finite numbers; longOutage (when true) |
| `recovered` | A reconnect succeeded (see [Reconnects](#reconnects)) | duration (ms of the outage), reconnectCount; attempt and elapsedMs when supplied as finite numbers |
| `viewEnd` | View ended: the video ended, a terminal fatal error, another video, `player.unload()`, the [idle timeout](#idle-views), the page unloading, or the plugin being destroyed | Everything the heartbeat carries except currentTime and duration, plus startupTime, rebufferRatio, exitType, startState (see [Start state](#start-state)), optional fatalErrorCategory, completionRate and gaugeScale. The unload `viewEnd` carries the same fields. watchTime and playTime include the time since the last heartbeat; pauseDuration includes a pause still open when the view ends. completionRate is null on every live view, 100 for a `completed` view, otherwise the position over the duration, or the last known pair when a `load()` has already zeroed them, or null when no finite duration is known. startupTime is null until the first frame. Both gauges are declared by gaugeScale and bounded as described in [Gauge units](#gauge-units) |

Segment fields and the original frame fields are interval measurements.
`segmentCount`, `segmentBytes`, `segmentLoadAvgMs`, `segmentLoadMaxMs` and
`segmentErrors` are present only when measurable segment requests arrived since
the previous metrics beacon; load times are in ms. `segmentThroughputBps` is
present only with a positive main-segment load interval and measures bits per
second. `decodedFrames` and `droppedFrames` are deltas between valid readings
of the same media element's `getVideoPlaybackQuality()` counters; unavailable
or reset counters omit them. `decodedFramesTotal` and `droppedFramesTotal`
count every frame the view's elements reported and reset only on a new view.
They also take in what the deltas cannot: the frames since the last reading
when a source re-write (a reconnect reload) rebaselines mid-view, the frames
counted since a counter reset, and, when the element is replaced or removed,
what the old element decoded since the last reading plus the new element's
own count. A visibility heartbeat can consume the last delta, so pagehide may
send a zero delta while retaining the view's total. Both `viewEnd` paths use
these same rules. Previously measured view totals survive an unavailable
reading or element teardown. A view that never supplied valid counters omits
frame totals as well.

A closed view stays closed. Once its `viewEnd` has gone, no `error`, `pause`,
`rebufferStart`, `qualityChange` or visibility heartbeat is sent for it and its
counters stay as they were; a second fatal error sends no second `viewEnd`.
Custom events from `trackEvent()` still go out. What opens the next view is
covered in [Views and track changes](#views-and-track-changes).

`maxBitrate` and `avgBitrate` are `null`, not 0, until a quality change reports
a level with a bitrate above 0 (native HLS, MP4 and WHEP often never do), in
beacons and in `getMetrics()`. `avgBitrate` is weighted by time at each level
and current on every heartbeat and `viewEnd`.

### Gauge units

Every `viewEnd` declares the units of its two gauges with `gaugeScale`. This
plugin always sends `gaugeScale: 'percent'`:

| Gauge | Meaning | Bounds |
|-------|---------|--------|
| `completionRate` | Percent of the media watched: position over duration, 100 for a `completed` VOD, null on every live view and whenever no finite duration is known | 0..100 or null |
| `rebufferRatio` | Percent of watch time spent rebuffering: rebufferDuration over watchTime, 0 when the view accrued no watch time, null when either input is unusable | 0..100 or null |

Finite positions are bounded to the contract: a negative position reports 0, a
position beyond the duration reports 100. The raw counters the gauges derive
from (`currentTime`, `duration`, `rebufferDuration`, `watchTime`) are sent as
measured and are not clamped. An unavailable gauge is `null`, never `NaN` or
`Infinity`; the plugin keeps the last known finite position/duration pair for
completion when a `load()` zeroes the state, and a non-finite state (a live
element's `Infinity` duration, `NaN` positions) cannot overwrite it.

`'ratio'` (0..1) is reserved for explicitly compatible external producers; an
ingest that stores these gauges normalizes the declared scale into canonical
0..1 columns and never infers units from a value's magnitude. A host
`customDimensions` entry named `gaugeScale` cannot override the marker: the
plugin's own value is applied after custom dimensions.

### First-frame confirmation

`playing` arms confirmation; it does not send `videoStart`. The first
`requestVideoFrameCallback` (rVFC) or a `timeupdate` advancing past the position
at the play request wins, and sends `firstFrameSource: 'rvfc'` or `'progress'`.
The progress fallback also works when a supported rVFC never fires. While a
Chromecast session is active (`chromecastActive`) the local element stays
paused, so the receiver's position (the `currentTime` state key) advancing
past its position at the play request confirms instead, with
`firstFrameSource: 'progress'`.
`startupTime` ends at that confirmation. No `playTime` accrues before it, so
startup and play time do not overlap. A frozen start has no `videoStart` and
its `startupTime` stays null. Pause, seek, viewEnd, a new view and destroy
cancel pending confirmation and any rVFC handle. The next play re-arms it after
a pause; a seek re-arms it when the seek ends while playback is still running
(providers keep `playing` true across a seek), and progress is then measured
from the post-seek position. Progress is read from the bus `timeupdate` and
from the element's own `timeupdate`, so a provider that emits no bus
`timeupdate` (WHEP) still confirms in a browser without rVFC.
`playRequest.readyState` and `resume` describe readiness and a nonzero request
position, so a warm resume can be distinguished from a cold start.

### Start state

A view that never plays used to look the same whatever the cause. `viewEnd`
carries `startState` to tell them apart:

| `startState` | Meaning |
|---|---|
| `played` | A first frame was confirmed (`videoStart` was sent), whatever happened afterwards |
| `awaitingTap` | The browser refused autoplay (a `playBlocked` beacon was sent) and the viewer has not tapped again since. Nothing is broken |
| `failed` | No first frame, and an `error` beacon was sent or the view ended with exitType `error` (a stream that is offline and errors lands here, with `fatalErrorCategory`) |
| `never` | No first frame and nothing explains it: no error, no refusal. A native Safari stream that retries silently, a stall before the first frame, or a page left open |

While a view is `awaitingTap` no `playTime` accrues and the idle timeout still
applies, so such a view ends as `abandoned` with `startState: 'awaitingTap'`.
Group by `startState` rather than counting `abandoned` exits to separate
autoplay blocks from real failures. `startState` also decides the QoE score of a
view that never played (see [QoE](#quality-of-experience-qoe-score)). `startState` is
additive: an ingest that does not know it keeps it as an extra field.

A plugin that fails to initialise (core's `plugin:error`) is sent as a
non-fatal `error` beacon with errorCode `PLUGIN_SETUP_FAILED` and
errorCategory `player`, naming the plugin in errorMessage; it does not end the
view. An `error` event with neither a string `code` nor a string `message` is
no longer dropped: it is sent as errorType `CoreError`, errorMessage
`Unknown core error`, category `unknown`.

### Rebuffer grace and time accounting

`rebufferGraceMs` defaults to **250 ms**. Waiting before the first frame or
while seeking is not a rebuffer. After playback has started, an eligible
`waiting` opens a pending stall; repeated waiting does not restart its timer.
Resuming, pausing, seeking (either path below), ending or switching the view,
unloading, or destroying the plugin during the grace cancels it without
rebuffer beacons or an increase in `rebufferCount`.

- `rebufferGraceMs: 0` restores immediate counting: `rebufferStart` is sent
  synchronously on eligible waiting, without a timer.
- Negative or non-finite values (`NaN`, `Infinity`, `-Infinity`) fall back to
  250 ms; they do not disable tracking.
- A confirmed stall sends `rebufferStart` after the grace. Its `timestamp` is
  the send time (about 250 ms after waiting by default), **not backdated**.
  `rebufferEnd.duration`, `totalRebufferTime` and the `rebufferDuration` metric
  include the full stall from the original waiting, including the grace. Do
  not derive stall duration by subtracting the two beacon timestamps.
- `watchTime` is the time the view was open: wall time from `viewStart` to the
  view's end, paused, stalled and pending waiting included. `playTime` is
  engaged time and accrues only while playing, with neither a pending nor a confirmed
  stall, and only after a confirmed first frame. Playing also requires the
  player's `playing` state key to be true: a play
  request still waiting for its first frame, and a view whose playback a
  `load()` stopped with no pause, accrue none. A custom provider must
  therefore keep the `playing` key current. Even an 11 ms blip that is dropped from rebuffer metrics counts as
  watch time but not play time; a heartbeat during the grace follows the same
  rule. A 400 ms stall confirmed at 250 ms therefore excludes all 400 ms from
  play time, not just the final 150 ms.

This reduces short Safari post-seek rebuffer rows and counts without hiding
the full duration of a real stall. This is a JavaScript analytics option;
there is no embed data attribute for it.

A progress detector samples the media element every **500 ms**, after first-frame
confirmation, while playback is active, visible, unpaused, not seeking or
ended, at a positive playback rate, and not cast to a Chromecast receiver (the
local element stays paused while `chromecastActive` is true). Two seconds
without an advance opens one `cause: 'progress'` rebuffer, with duration
backdated to the last sampled advance. That frozen interval is removed from
credited `playTime` and `dvrTime`. A beacon sent while the element has not
moved since the last sample reports only the credit up to that sample, so the
cumulative `playTime` and `dvrTime` never decrease from one beacon to the next,
and play time never overlaps the backdated rebuffer. A freeze shorter than two
seconds is play time and appears on the next beacon. The next sampled advance
closes the rebuffer; another `playing` without progress does not.
Sampling stops on pause, seek, hidden, viewEnd and destroy. An existing progress
episode remains one episode across hidden/visible transitions. `waiting` and
provider reconnect takeovers never open a duplicate rebuffer. Ordinary waiting
and reconnect rebuffers carry `cause: 'waiting'` and `'reconnect'` respectively.

Startup and rebuffer metrics change in player 1.25. Compare dashboards by
`playerVersion`; `firstFrameSource` and `cause` identify the new measurements.

### Seek tracking

While the view is open, both seek paths count in `seekCount`, which is player
seeks plus element seek bursts:

- **`seekSource: 'player'`**: a `playback:seeking { time }` bus request. This
  includes core `player.seek()`, gesture seeks, media-session seek actions,
  audio UI and playlist seek requests, and the video UI's progress-bar
  presses/releases, keyboard arrows and Home/End on the focused progress bar,
  the skip-backward/forward buttons, and control-bar replay to zero. `seekTo` uses the requested target.
  Every request counts in `seekCount`, but beacons are bounded by a fixed
  one-second emission window per view: the first request sends immediately,
  further requests inside the window replace one pending target, and that
  latest target sends once at the window's deadline. Continuous scrubbing
  therefore sends at most one `seeking` beacon per second after the first,
  always with the most recent target, and a single isolated seek stays a
  single immediate beacon. A trailing beacon's `seekCount` is the cumulative
  count at emission, so it includes element seeks counted in between, and
  its timestamp is its send time. A target still held when an element seek
  beacon is due is sent first, so beacons keep the order the seeks happened
  in. The window is an internal policy, not a configuration option.
- **`seekSource: 'element'`**: the provider reports `seeking` changing from
  false to true without a recent pending bus echo. This covers browser/native
  controls, OS seeks that reach the media element directly, and direct
  `currentTime` writes (including the video UI's big-overlay replay, which
  does not emit a seek request). HLS (including native Safari) and native providers
  publish the element's new `currentTime` before setting `seeking: true`, so
  `seekTo` is the target rather than the previous timeupdate position.
  Element seeks each within 2 s of the previous one are one burst: only its
  first sends `seeking` and counts in `seekCount`. A view sends at most 30
  element `seeking` beacons; bursts after that still count in `seekCount`.
  `elementSeekCount` (heartbeat and both `viewEnd`s) counts every element seek
  that was not a player seek's echo, uncoalesced, so a seek storm shows in one number rather than a flood of
  beacons.

`seekSource` identifies the path, not a particular input device: an OS action
handled by media-session is `'player'`, not `'element'`. Analytics consumes
pending bus echoes within 1000 ms (inclusive) to avoid double-counting; an echo
after that window is treated as element-driven. Before a new bus request is
recorded, expired pending echoes are discarded, so a coalesced or missing echo
cannot be revived by the new request. The video progress bar emits on press
and release (two bus requests for a drag), not each throttled mid-drag write.
Mid-drag element transitions not absorbed as echoes can still count as element
seeks. Providers do not re-emit `playback:seeking` from the element, which
would feed back into their seek command handler. WHEP is not seekable.

A player target held by the emission window is never lost with its view: it
flushes ahead of the `viewEnd` when the view ends (the media ending, a fatal
error, a video change, an explicit new view, the idle timeout or `destroy()`),
ahead of the heartbeat and batch flush when the page goes to background, and
on page unload through the synchronous unload transport, ahead of the unload
`viewEnd`. No `seeking` beacon is sent after a view's `viewEnd`, and the
window's timer never crosses into the next view.

After `viewEnd`, both bus requests and element transitions are ignored for
seek accounting until the next view starts. In particular, a replay's
pre-play seek does not change the finalized view's `seekCount` or send a
post-end `seeking` beacon. Seeking alone does not create a view; the replay's
play request still starts exactly one new view with fresh counts and sequence.

### Exit Types

- `completed` - VOD played to the end
- `liveEnded` - The media element reported an end on a live-classified view;
  this does not establish whether the broadcast is over. The QoE score treats
  it like `completed`
- `abandoned` - User left before completion, moved to another video, the host
  called `player.unload()`, or the view hit the [idle timeout](#idle-views)
- `error` - Fatal error stopped playback (a failure the provider will
  reconnect from does not; see [Reconnects](#reconnects))
- `background` - Tab/window was backgrounded

### Idle views

A view that has not been playing for `idleTimeout` (default 30 minutes) ends:
it sends its `viewEnd` with exitType `abandoned` and its heartbeat stops.
Paused, stalled, still loading, never started, a play request that never
reached a frame, and stopped by a `load()` without autoplay all count as not
playing. The
check runs on the heartbeat tick, so the end can come up to one
`heartbeatInterval` late. `0` disables it; negative or non-finite values use
the default. Before this, a tab left paused kept its view open and its
heartbeat running for as long as the page stayed open.

What reopens a view afterwards: loading another source opens the next view at
the load (see [Views and track changes](#views-and-track-changes)), and a play
request reopens any ended view (as a replay does), including after `pagehide`
or `beforeunload`. A passive resume, meaning `playing` turning true, a stall
recovering, or `error:recovered` while the player is not paused, reopens only
a view that the idle timeout ended. Either way it is a new view of the same
video, with its own `viewStart`.

### Live latency

On live views, heartbeats and both `viewEnd` paths carry `liveLatencySamples`
(a count), `liveLatencyMean`, `liveLatencyP95` and `liveLatencyMax` (seconds) and
`lowLatency` (whether the stream was ever effectively low latency), from the
first sampled reading on. They are absent on VOD.
They measure delivery latency at the live edge: readings before the view's
first frame are left out, and so are readings while the viewer watches the
DVR window after seeking back, since that offset is the viewer's choice. After
a seek, sampling waits until seeking settles and a fresh reading (or the next
heartbeat's state check) determines whether playback is at the edge. Sampling
resumes at the edge; time awaiting that decision counts as neither latency nor
`dvrTime`. A viewer who
drifts behind without seeking is still sampled.

`dvrTime` (ms, live views only) is the play time spent behind the edge after a
seek, counted by the same rule as `playTime`.

### Reconnects

The HLS and WHEP providers auto-reconnect after some failures, and mark the
fatal `error` that opens such an outage with `detail.reconnecting: true`. The
plugin follows that marker:

- The marked error is sent as an `error` beacon with `errorSeverity: 'warning'`
  and `reconnecting: true`, counts in `warningCount` (and `errorCount`), and
  does not end the view.
- The first `error:reconnecting` of an outage sends a `reconnecting` beacon
  (reconnectCount, and the provider's attempt, delayMs and elapsedMs), counts
  the outage in `reconnectCount` and starts its `reconnectDuration` clock.
  Later attempts in the same outage send nothing, except the first one
  flagged as a long outage, which sends `reconnecting` once more with
  `longOutage: true`.
- After the first frame, and unless the viewer is paused, the outage is also a
  rebuffer: `rebufferStart` goes out at once and the outage's time counts in
  `rebufferDuration`.
- `error:recovered` sends `recovered` (duration of the outage in ms,
  reconnectCount, and the provider's attempt and elapsedMs), closes the
  rebuffer with `rebufferEnd`, and adds the outage to `reconnectDuration`.
- The view ends as `error` only on a terminal failure: a reconnect that gave
  up (`detail.reconnectExhausted`), or a fatal error without the marker.
  An outage still open when the view ends for another reason is counted up to
  that end.

`reconnectCount` and `reconnectDuration` (ms, an open outage included) are on
every heartbeat and both `viewEnd`s. A provider without the marker behaves as
before: every fatal error ends the view.

## Custom Event Tracking

Track custom business events. Event data is merged into the beacon without redaction;
only send necessary data after applying the [privacy guidance](#privacy-considerations) below.

```typescript
import type { IAnalyticsPlugin } from '@scarlett-player/analytics';

const analytics = player.getPlugin<IAnalyticsPlugin>('analytics');

// Track PPV purchase
analytics.trackEvent('ppv_purchase', {
  price: 49.99,
  currency: 'USD',
  paymentMethod: 'stripe',
});

// Track user signup
analytics.trackEvent('user_signup', {
  plan: 'premium',
  referral: 'social',
});

// Track engagement
analytics.trackEvent('share_clicked', {
  platform: 'twitter',
});
```

### Calling before `init()`

A host plugin is built before `player.init()` initialises analytics, so
`trackEvent()` is safe to call early. Until `init()` opens the first view the
event is queued (at most 50; past that the oldest is dropped, so the newest
survive). Right after the first `viewStart` the queue is sent on that view in
call order, each event with an extra `queuedForMs` field: how many
milliseconds it waited, so the original time is `timestamp - queuedForMs`.
`queuedForMs` is a new top-level key in the beacon JSON, because event data is
spread into the beacon root like any other custom field. A backend that stores
unknown keys keeps it with the custom data (laravel-scarlett-player does);
a strict schema must allow it. `destroy()` discards anything still queued; it is never replayed on a
later `init()`. The usual privacy, `disableInDev` and `beforeSend` rules apply
when the queue is sent.

`getViewId()` and `getSessionId()` return `null` before `init()`, so check
before using them.

## Beacon Payload Structure

Every beacon sent includes:

```typescript
{
  // Event info
  event: string;              // Event type
  timestamp: number;          // Event creation time in epoch milliseconds
  sentAt: number;             // Default transport only: browser dispatch time, after headers resolve

  // View context
  viewId: string;             // Unique per playback attempt
  sessionId: string;          // Persists across views in session
  viewerId: string;           // Persists across sessions

  // Video context
  videoId: string;
  videoTitle?: string;
  isLive: boolean | null;     // null until known (see below)

  // Player context
  playerVersion: string;
  playerName: string;

  // Environment
  browser: string;            // 'Chrome' (Chrome on iOS too), 'Safari', etc.; in-app browsers are named:
                              // 'Instagram', 'Facebook', 'Google App', 'LinkedIn', 'TikTok'
  os: string;                 // 'Windows', 'macOS', 'iOS' (iPhone, iPad), 'Android', etc.
  deviceType: string;         // 'desktop', 'mobile', 'tablet'
  screenSize: string;         // '1920x1080'
  playerSize: string;         // '1280x720'
  connectionType: string;     // '4g', 'wifi', etc.

  // Custom dimensions
  ...customDimensions,

  // Event-specific data
  ...eventData,

  beaconSeq: number;          // Reserved per-view sequence; cannot be overwritten by the spreads above
}
```

### Beacon ordering

Every beacon carries `beaconSeq`, starting at **1 on `viewStart`** and
increasing by one per dispatched beacon in that view. It restarts for a new
view (including `setVideo()` changing the video, a playlist track change, or
replay after `ended`). Heartbeats, custom events and the unload `viewEnd` all
use the same counter, including when using `customBeacon`.

The counter increments only after `disableInDev` and error-sampling filters:
a suppressed beacon does not consume a number. Custom dimensions and event
data cannot override `beaconSeq`. A receiver can nevertheless see gaps from
transport loss or ingest filtering; an ingest that drops heartbeats from its
raw event table **will see gaps**, which alone do not prove missing seeks.

Within each `viewId`, sort by **`timestamp, beaconSeq`**, never by HTTP arrival
order or database row ID. Requests can arrive out of order, and `beaconSeq`
breaks ties when timestamps share a millisecond. `sentAt` measures dispatch
delay and is not the event ordering key. `seekSource` is added by the
plugin only to `seeking` beacons, not to the common fields of other events.

### Clock skew

The default transport adds `sentAt` immediately before fetch or sendBeacon,
after asynchronous `headers()` resolves. `timestamp` retains the event time,
so queuing and header delays are measurable as `sentAt - timestamp`.
`sentAt` is wire-only: `beforeSend` receives the event payload before it is
added, and cannot remove or override the transport's dispatch value. A
`sentAt` from a custom dimension, or one `beforeSend` returns or writes into
the payload (even if it then throws), is dropped from the payload, so the events inside a batch never carry one that disagrees with
the envelope's. `customBeacon` receives that same payload, without `sentAt`,
and may add its own at dispatch.

An ingest can capture HTTP receipt time and compute a per-view clock offset
as `receiptTime - sentAt`, applying that offset to event timestamps. Capture
receipt before queueing server work. With older players, fall back to
`timestamp` (batch/header delays are then included in the inferred offset).
The player supplies the timing measurement; the ingest corrects the clock.

### `isLive`

`isLive` is `config.isLive` when you set it. Otherwise it is the view's last
known classification, taken from the player's `live` state:

- `null` means not yet known. Every `viewStart` without `config.isLive` carries
  `null`, because it leaves before any manifest is read. Treat `null` as absent
  and merge the view's beacons true-wins.
- It becomes `true` or `false` at the source's `media:loadedmetadata`, or
  `true` as soon as the provider reports the stream live.
- Another video starts a new view, which starts unknown again. A `load()`
  that keeps the same video (a token refresh) keeps the view, and with it the
  last classification until the new source's metadata replaces it.
- `setVideo({ isLive })` sets it for that video the way `config.isLive` does
  for the first one.

Before 1.18, `isLive` was `false` rather than `null` while unknown, so a live
view's `viewStart` said `false`.

## Views and track changes

A view is one video played from start to finish or exit. It has its own
`viewId`, `viewStart`, heartbeat and `viewEnd`, and its watch time counts from
its own `viewStart`.

- **Another video** starts a new view. The current one ends with exit type
  `abandoned` (or keeps the `viewEnd` it already sent, such as a pre-roll that
  played to the end), and the new one starts with a new `viewId` and the new
  `videoId`. The heartbeat carries on for the new view.
- **The same video re-loaded** (a token refresh, a re-signed URL) is not a new
  view. The plugin only knows the video changed when told its ID, never from
  the URL.
- **Playing again after the view ended** (a replay after `ended`, a retry
  after a fatal error, a play after `player.unload()` or the
  [idle timeout](#idle-views)) starts a new view of the same video. A replay
  keeps the ended view's `isLive`, since nothing reloads the source to
  classify it again.
- **Loading a source after the view ended** (a `player.load()` after `ended`,
  a fatal error, the idle timeout or `player.unload()`) starts the new view at
  the load, before any play request, so a source that fails before it plays
  still sends its `error` beacon and `viewEnd`. The view starts unclassified
  (`isLive: null`) until the new source's metadata lands, and it counts as a
  view even if it is never played. Source URLs are compared without their
  query strings, so a provider re-writing the same source (hls.js on manifest
  parsed, WHEP on join and on recovery) never opens one; for the same reason a
  `load()` of the SAME URL after a fatal or idle end, with no
  `player.unload()` between, opens none either; its play request still does.
  A missing provider or a failed provider init never writes the source state,
  so such a load is never reported.
- **`player.unload()`** ends the open view as `abandoned` with the full
  `viewEnd` (the `source:unloaded` event). The next source load starts a new
  view, even of the same URL, as does a play request with no load between.

A playlist tells the plugin by itself. After `playlist:change`, the next
source load starts a view for that track. The view reports the track's
`videoId` when it has one, and the plugin's configured `videoId` when it does
not. The track's `id` is never reported: it is the playlist's own identity,
positional in the embed (`item-0`) and generated for a track without one.

- Every track that loads gets its own view, even two that report the same
  `videoId`. Re-loading the current track (a token refresh) keeps its view.
- The switch waits for that track's own source to load, because the event
  alone does not mean another track is playing. Removing the current track
  moves the playlist onto the next one without loading it, so the view stays
  with the track still on screen, including through a token refresh of it.
  The load matches on the track's `src` without its query string, so a signed
  URL for the track counts; a host that loads a track from another URL names
  it with `setVideo()`.
- A playlist announcing its first track before anything has played takes over
  the first view when it reports the same video, rather than ending it empty,
  and the view carries the track's title from then on. Only the first track
  does this; a later one always gets its own view. A first track reporting
  another video ends that view and starts its own.
- It works whether the playlist loads the track itself (`autoLoad`) or your
  code calls `player.load()`, and `setVideo()` overrides a track still waiting
  to load.

```typescript
createPlaylistPlugin({
  tracks: [
    { id: 'preroll', src: preroll, videoId: 'ad-42' },
    { id: 'main', src: main, videoId: 'event-123', title: 'Main Event' },
  ],
});
```

A host that calls `player.load()` itself, a pre-roll followed by the main video
for instance, names the video with `setVideo()` before loading it:

```typescript
const analytics = player.getPlugin<IAnalyticsPlugin>('analytics');

// Pre-roll ended: the main video gets its own view
analytics.setVideo({ videoId: 'event-123', videoTitle: 'Main Event' });
await player.load(mainUrl);

// Token refresh on the same video: same videoId, same view
analytics.setVideo({ videoId: 'event-123' });
await player.load(refreshedUrl);
```

`setVideo()` before the plugin initialises only changes the video the first
view reports. Before 1.19, the view was bound to `config.videoId` for the
plugin's lifetime: after a pre-roll's `viewEnd` the main video ran with no
heartbeat and no final beacon, and a replay after `ended` was not measured.

## Quality of Experience (QoE) Score

`qoeVersion: 3` identifies the continuous scoring contract on each heartbeat
and ordinary `viewEnd` carrying `qoeScore`. Compare scores only within one
version:

| `qoeVersion` | Producer | What changed |
|---|---|---|
| 1 | player 1.19 and earlier | Startup always counted as 100 (the play request was taken as the start) |
| 2 | 1.20 to 1.26 | Continuous scoring; a view with no first frame still scored near 100 |
| 3 | the release after 1.26 | A view that never showed a first frame is scored by cause (below) |

For a view that **played** (a first frame was confirmed), the score averages the available
components: startup `100 × 0.5^(startupTime/4000)` (100 if unknown), smoothness
`min(100 / sqrt(1 + (rebufferCount/2)^2), 100 × exp(-10 × rebufferDuration/watchTime))`,
and bitrate quality `clamp(20 + 15 × log2(maxBitrate/250000), 10, 100)`.
Bitrate quality is **omitted** when unknown (native HLS, MP4, WHEP), not scored
as low quality. Non-fatal warnings subtract `min(20, 3 × warningCount)` from
the mean. A fatal playback exit scores 0; a view ended by a structured 401,
403 or 451 access error scores **null**, rather than counting an entitlement
denial as playback failure. The final result is rounded and clamped to 0–100.

A view that **never showed a first frame** is not scored on its measurements
(its startup, rebuffer and bitrate inputs say nothing about a view that
never played). Under `qoeVersion: 3` it is scored by cause, decided when the
view ends:

| Cause | `startState` | Score |
|---|---|---|
| It asked to play (a `playRequest`) or errored, and no frame came | `failed`, or `never` after a play request | **0** |
| It never asked to play (a page opened and left), or autoplay was refused and the viewer never tapped | `never` without a play request, `awaitingTap` | **null** |
| A blocked play that was tapped but still produced no frame | `never` (the tap ended `awaitingTap`) | **0** |

While such a view is still open, heartbeats carry `qoeScore: null` (there is
nothing to measure yet) rather than a running score that would read as healthy.
A null is "not measured", not zero: leave it out of averages (`AVG` ignores it)
and count views with `qoeScore IS NULL` separately if you want the share that
never started. An error exit is decided first: fatal exits score 0, access
denials null. `getQoEScore()` therefore returns `number | null`.

Access the score:

```typescript
const analytics = player.getPlugin<IAnalyticsPlugin>('analytics');
const qoeScore = analytics.getQoEScore(); // 0–100, or null (access denial, or a view that could not be measured)
```

## Metrics API

Get current session metrics:

```typescript
const analytics = player.getPlugin<IAnalyticsPlugin>('analytics');
const metrics = analytics.getMetrics();

console.log({
  viewId: analytics.getViewId(), // null before init()
  sessionId: analytics.getSessionId(), // null before init()
  watchTime: metrics.watchTime,
  playTime: metrics.playTime,
  rebufferCount: metrics.rebufferCount,
  qoeScore: analytics.getQoEScore(),
});
```

## Diagnostics API

Get a synchronous, side-effect free snapshot of player state, provider contributions,
whitelisted session metrics, and continuous QoE v3:

```typescript
const analytics = player.getPlugin<IAnalyticsPlugin>('analytics');
const snapshot = analytics.getDiagnostics();

console.log(snapshot.schemaVersion); // 1
console.log(snapshot.viewId);        // Current generated view ID
console.log(snapshot.playbackState); // Whitelisted playback state projection
console.log(snapshot.providers);     // Ready provider contributions
console.log(snapshot.metrics);       // Whitelisted session totals (settled vs open)
console.log(snapshot.qoe);           // { score: number | null, version: 3 }
console.log(snapshot.errors);        // Bounded recent structured errors (max 20)
```

`getDiagnostics()` is side-effect free: repeated calls never mutate session metrics,
never start timers, never send beacons, and never alter heartbeat sequence numbers.

## Backend Integration

### Laravel release prerequisite

For `hei/laravel-scarlett-player` integrations, install **v0.3.0 before or
together with player 1.19.3**. That ingest recognises `beaconSeq` and
`seekSource` and adds the `seq` column. In tsp-web, update the Composer package,
publish and run its new migration, then bump the npm player packages in the
same deploy. Older ingests still accept the payload, but store the new keys
as host custom dimensions in `scarlett_views.custom`, not as recognised
ordering/source fields. Recapture the Laravel wire fixtures after the player
release and repin their `player_version`.

**Batching is not supported by Laravel v0.3.0:** it rejects batch envelopes
with HTTP 422. Leave `batch` off with that version. Only enable batching for a
custom ingest that explicitly accepts both the single-event and batch shapes;
do not infer compatibility from the client version.

Player 1.25 also requires the Laravel ingest release that recognises `sentAt`,
`decodedFramesTotal`, `droppedFramesTotal`, `seekableStart`, `seekableEnd`,
`cause`, `firstFrameSource`, `readyState` and `resume`, and performs server-side
clock correction. That release must ship first or on the same day; older
ingests accept these additive fields but store them as custom dimensions.
The release lead pins the minimum Laravel version once that package ships.

### Opt-in batching

`batch` defaults to **off**. The off path keeps one POST per beacon, the same
`beaconSeq`/`seekSource` order, fetch keepalive and unload fallback as 1.19.3.
With `batch: true` (or `{ intervalMs: 10000, maxEvents: 20 }`), queued events
flush on the timer, count limit, viewEnd, fatal error, hidden tab, pagehide or
destroy. The JSON body is `{ "batch": 1, "sentAt": <epoch ms>, "events": [ ... ] }`;
the envelope's `sentAt` is stamped at dispatch after headers resolve, while its events
retain their original timestamps; each envelope is at most **60,000 UTF-8 bytes**. An individual beacon too large
for an envelope is sent alone without wrapping. Event timestamps and sequence
numbers are assigned when events occur, not at flush time. Dynamic `headers()`
is called once per batch. On pagehide the queued events and unload viewEnd use
`navigator.sendBeacon()` (including the HTTPS-only `api_key` URL parameter),
falling back to keepalive fetch. `customBeacon` always receives individual
payloads without transport-added `sentAt`, even when batching is enabled.

### Rate limiting, backoff, and circuit breaker

A single **token bucket** is shared across unbatched (default) and batched modes:
it allows a **15-request burst**, refilling **1 token every 500ms** (120/min).
When throttled or backed off, a **50-event FIFO drop-oldest queue** holds
overflow events. **`customBeacon` bypasses these transport limits.**

**Visibility handling:** hiding the tab debounces the hide heartbeat to at
least **5000ms** (the first hide per view always sends) and flushes at most
one unit: ≤ `maxEvents` / ≤ 60,000 UTF-8 bytes batched, ≤ 1 event unbatched.
Returning to the foreground flushes at most one unit.

**Backoff on 429, 5xx, and network errors:** failed payloads are dropped and
never retried in a loop; `beaconSeq` gaps are expected. On **429**, the
transport honours `Retry-After` (delta-seconds or HTTP-date, clamped to
**1s..300s**). When the header is missing, unreadable, or the failure is a
**5xx** or network error, the transport applies **jittered exponential
backoff**: `1s * 2^(n-1)`, capped at **30s**, with **0.5x..1.0x jitter**.

**Circuit breaker:** **5 consecutive failures** open the circuit for **300s**,
clearing queued events and skipping normal and unload sends. After cooldown
a single half-open probe is sent; success closes the circuit, failure restarts
the 300s cool-off.

### Endpoint Requirements

Your beacon endpoint should:

1. Accept `POST` requests
2. Handle `application/json` content type
3. Support the `navigator.sendBeacon()` API (for reliability)
4. Return quickly (don't block analytics on slow processing)
5. Authenticate from either the `X-API-Key` header or the `api_key` query
   parameter, if you set `apiKey` (see below)

Cross-origin endpoints returning **429** must include
`Access-Control-Expose-Headers: Retry-After` so browser `fetch` can read the
header; otherwise the transport falls back to exponential backoff.

### API key transport

`apiKey` reaches your endpoint two different ways, and an endpoint that only
reads the header will reject the most important beacon you get.

| Path | Transport | Where the key is |
|------|-----------|------------------|
| Every in-session beacon (`viewStart`, `heartbeat`, `pause`, `error`, ...) | `fetch` with `keepalive` | `X-API-Key` request header |
| `viewEnd` on `pagehide` / `beforeunload` | `navigator.sendBeacon` | `api_key` query parameter |
| `viewEnd` when `sendBeacon` is missing or refuses the payload | `fetch` with `keepalive` | `X-API-Key` request header |

The unload path cannot use the header: `navigator.sendBeacon()` takes a URL and
a body and has no way to set one, and it is the only transport that survives
iOS Safari terminating the page on `pagehide`. Dropping the key there would
cost you every `viewEnd` - the beacon carrying watch time, exit type and the
final QoE score - so the key goes on the URL instead.

Two consequences worth designing for:

- **Accept both.** Read `X-API-Key`, and fall back to the `api_key` query
  parameter. Rejecting the query form loses `viewEnd` and nothing else, which
  looks like viewers who never stop watching.
- **Treat the key as logged.** Query strings land in access logs, proxy logs
  and `Referer` headers. Issue the player a key scoped to beacon ingest only -
  write-only, no read access to analytics - and rotate it on its own schedule.

### Extra headers

`headers` adds to the fetch transport - an object, or a function resolved per
beacon so a rotating CSRF or Bearer token is current when it is sent:

```typescript
createAnalyticsPlugin({
  beaconUrl: '/analytics/beacon',
  videoId: 'abc123',
  headers: () => ({ 'X-CSRF-TOKEN': document.querySelector('meta[name=csrf-token]')!.content }),
});
```

They merge over `Content-Type` and `X-API-Key`, so either can be overridden -
in whatever case you spell it, since header names are matched the way a server
matches them. A function that rejects, or throws where it stands, costs the
headers and not the beacon: the request still goes out without them rather than
being dropped.

The unload beacon is the exception, and it is the same exception as everywhere
else here: it travels by `navigator.sendBeacon`, which carries no headers at
all. Its fetch fallback merges a static object, and calls a function once
without waiting: a plain object it returns synchronously is used, but an async
result is neither awaited nor used - the handler runs during pagehide, where a
promise may never settle and a beacon that waits for a token is a beacon that
never leaves. A function that throws or rejects there is logged at debug and
the beacon still goes out without its headers. Authenticate that one with
`apiKey`: `sendBeacon` uses the URL query parameter; the fetch fallback uses
`X-API-Key` on HTTPS endpoints.

The key is attached only when `beaconUrl` resolves to HTTPS (a relative URL
counts when the page itself is HTTPS). Over plain HTTP it is sent on neither
path, header or query, so a local `http://` endpoint will see unauthenticated
beacons by design.

### Example Express.js Handler

```javascript
app.post('/analytics/beacon', async (req, res) => {
  // Either transport, or the unload beacon is turned away (see above)
  const key = req.get('X-API-Key') ?? req.query.api_key;
  if (key !== process.env.BEACON_KEY) {
    return res.status(401).send();
  }

  // Immediately respond
  res.status(204).send();

  // Process asynchronously
  const event = req.body;

  // Validate event
  if (!event.viewId || !event.videoId) {
    return;
  }

  // Store in database
  await db.analyticsEvents.insert({
    event_type: event.event,
    view_id: event.viewId,
    session_id: event.sessionId,
    viewer_id: event.viewerId,
    video_id: event.videoId,
    timestamp: new Date(event.timestamp),
    payload: event,
  });

  // Update aggregations if needed
  if (event.event === 'viewEnd') {
    await updateVideoStats(event.videoId, event);
  }
});
```

### Laravel Example

```php
Route::post('/analytics/beacon', function (Request $request) {
    // Immediately respond
    return response('', 204);
})->middleware(['throttle:1000,1']); // Rate limit

// Queue processing
Queue::push(new ProcessAnalyticsEvent($request->all()));
```

## TSP Integration Example

For The Stream Platform (TSP) live events:

```typescript
const player = await createPlayer({
  container: '#player',
  src: event.streamUrl,
  plugins: [
    createHLSPlugin({
      lowLatencyMode: true,
    }),
    createAnalyticsPlugin({
      beaconUrl: `${import.meta.env.VITE_API_URL}/analytics/beacon`,
      apiKey: import.meta.env.VITE_ANALYTICS_KEY,

      // Video context
      videoId: event.id,
      videoTitle: event.title,
      isLive: true,

      // Viewer context
      viewerId: user?.id,
      viewerPlan: user?.subscription ? 'subscriber' : 'ppv',

      // Custom dimensions for TSP
      customDimensions: {
        eventType: 'fight',
        promoter: event.promoter,
        isPpv: event.isPpv,
        price: event.price,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },

      // Behavior
      heartbeatInterval: 15000, // 15s for live
      errorSampleRate: 1.0,     // Track all errors
      disableInDev: false,       // Track even in dev
    }),
    uiPlugin(),
  ],
});

// Track PPV purchase
if (purchaseSuccessful) {
  const analytics = player.getPlugin<IAnalyticsPlugin>('analytics');
  analytics.trackEvent('ppv_purchase', {
    price: event.price,
    currency: 'USD',
    paymentMethod: paymentData.method,
    promotionCode: paymentData.promoCode,
  });
}
```

## Privacy Considerations

The plugin does not guarantee that analytics data is free of personally identifiable information (PII).

- **Viewer Identification**: Beacon payloads contain `viewerId`. If not provided, the plugin generates an ID stored in localStorage (with sessionStorage or ephemeral fallback). A persistent ID is not a guarantee of anonymity.
- **Data Minimization and Redaction**: Callers must limit collected data to what is necessary and remove or redact personal or sensitive information before supplying `customDimensions`, custom event data, or other metadata. Custom dimensions and event data are merged into payloads without automatic PII filtering or redaction.
- **Consent and Opt-out**: Callers are responsible for obtaining any required consent before initializing analytics and for honoring opt-out or consent withdrawal. `disableInDev` only suppresses beacons in development; it is not a production consent control.
- **Environment Data**: The plugin also collects browser, OS, device, screen/player size, and connection information using browser APIs.

### Privacy controls and page context

Analytics is never installed implicitly: a host must supply `beaconUrl` and
`videoId`; there is **no default endpoint**. In normal mode the plugin uses
`sp_session_id` in sessionStorage and `sp_viewer_id` in localStorage (falling
back to sessionStorage and then ephemeral IDs when storage is unavailable).
`anonymous: true` ignores even an explicit `viewerId`, never reads or writes
storage, generates fresh viewer/session IDs per view, and adds `anonymous: true`
to its beacons. `analytics.setAnonymous(true | false)` changes identity mode at
the **next view** only (for example, on a video switch or replay), not mid-view.

`respectDoNotTrack: true` suppresses each beacon while `navigator.doNotTrack`
is `'1'` or Global Privacy Control is `true`; the default is false. This does
not replace your consent gate. `beforeSend(payload)` receives each payload
after custom dimensions and event data are merged, including unload events and
events destined for batches. Return a modified payload or `null` to drop it;
if the hook throws, the original beacon is sent and the error is debug-logged.
Returning `undefined` or another non-object value also sends the original
payload, consuming its sequence number once. Object results remain valid transformations.
It is the host's responsibility to redact sensitive custom fields there.

`viewStart.pageUrl` includes **only origin + pathname**, never URL query or
fragment. `referrerOrigin` contains only the referrer's origin when parseable;
`pageLoadToInitMs` uses `performance.now()` at plugin initialization. If the
host supplies an epoch-ms `playerInitTime`, `playerInitMs` measures elapsed time
to that initialization. Other beacons do not carry these page-context fields.

### Consent-Gated Initialization Example

```typescript
const hasAnalyticsConsent = cookieConsent.analytics;

const player = await createPlayer({
  container: '#player',
  plugins: [
    createHLSPlugin(),
    // Only load analytics if user consented
    ...(hasAnalyticsConsent ? [
      createAnalyticsPlugin({
        beaconUrl: API_URL,
        videoId: video.id,
      })
    ] : []),
    uiPlugin(),
  ],
});
```

## Testing

The plugin includes comprehensive tests. Run them:

```bash
pnpm test
```

For coverage:

```bash
pnpm test:coverage
```

### Mock Beacon for Testing

```typescript
import { createAnalyticsPlugin } from '@scarlett-player/analytics';

const beacons = [];
const mockBeacon = (url, payload) => {
  beacons.push(payload);
};

const plugin = createAnalyticsPlugin({
  beaconUrl: 'http://test',
  videoId: 'test-123',
  customBeacon: mockBeacon, // Use mock instead of real beacon
});

// ... test your code ...

expect(beacons).toHaveLength(1);
expect(beacons[0].event).toBe('viewStart');
```

## Performance

The plugin is designed for minimal performance impact:

- **Async Beacons**: Uses keepalive fetch for normal events; `navigator.sendBeacon()` on unload
- **Efficient Timers**: Single heartbeat interval per player
- **Lazy Calculation**: QoE score calculated only when needed
- **Memory Efficient**: Limits error history and bitrate tracking

## Troubleshooting

### Beacons Not Sending

1. Check browser console for CORS errors
2. Verify `beaconUrl` is correct
3. Check network tab for beacon requests
4. Ensure endpoint accepts POST with JSON
5. If only `viewEnd` is missing, check the endpoint's auth: that beacon
   carries the key as `?api_key=` rather than a header (see
   [API key transport](#api-key-transport))

### Views that never play

Read `startState` on `viewEnd`. `awaitingTap` with a `playBlocked` beacon is
the browser's autoplay policy, not a fault: start muted, or show a play button.
`failed` has an `error` beacon with a category. `never` with no `error` and no
`playBlocked` means the player saw neither a frame nor a failure, such as a
live stream that is offline and retrying; it needs a look at the source, not
the player.

### Missing Events

1. Verify plugin is loaded before playback
2. Check event subscriptions in browser DevTools
3. Enable debug logging: `disableInDev: false`

### Incorrect Metrics

1. Verify player state is correct
2. Check for multiple plugin instances
3. Ensure cleanup on destroy

## License

MIT

## Support

For issues and questions:
- GitHub: https://github.com/Hackney-Enterprises-Inc/scarlett-player/issues
- Docs: https://scarlettplayer.com

## Related Packages

- [@scarlett-player/core](../../core) - Core player
- [@scarlett-player/hls](../hls) - HLS provider
- [@scarlett-player/ui](../ui) - UI components
