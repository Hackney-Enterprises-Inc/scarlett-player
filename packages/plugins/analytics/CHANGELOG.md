# @scarlett-player/analytics

## 1.29.0

## 1.28.3

### Patch Changes

- [#152](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/152) [`06905dd`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/06905dd3ee9e3d810bb7c5919db4985721921181) Thanks [@alexhackney](https://github.com/alexhackney)! - An unbatched `sendUnload()` now discards queued overflow beacons and cancels the drain timer before sending the final `viewEnd`, so a cancelled page unload or a BFCache-restored page can no longer flush older beacons after the view has ended.

- [#152](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/152) [`06905dd`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/06905dd3ee9e3d810bb7c5919db4985721921181) Thanks [@alexhackney](https://github.com/alexhackney)! - Batched analytics beacons already in flight now survive page unload exactly once on the final unload send. When the final unload payload itself is dropped, a headers-pending batch survives only while the page stays alive and is lost if the page terminates. Unbatched headers-pending beacons accepted before a final unload—including an earlier view's pending viewEnd and same-task held beacons—remain suppressed by design.

## 1.28.2

### Patch Changes

- [#149](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/149) [`25377ac`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/25377ac5b01a938f5cb6a004f5d744a513b436c0) Thanks [@alexhackney](https://github.com/alexhackney)! - Add beacon burst cap (15/120-per-min token bucket), 429 Retry-After and exponential backoff with circuit breaker, heartbeat floor, and visibility-flush debounce.

## 1.28.1

## 1.28.0

## 1.27.1

## 1.27.0

### Minor Changes

- [#143](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/143) [`2da2572`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/2da2572cb432f69b82c378e2ad1a5058ceb7867a) Thanks [@alexhackney](https://github.com/alexhackney)! - Report why a view never played: a `playBlocked` beacon, a `startState` on `viewEnd` (`played`, `awaitingTap`, `failed`, `never`), and error beacons for failed plugin init and code-less errors that used to be dropped.

- [#143](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/143) [`2da2572`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/2da2572cb432f69b82c378e2ad1a5058ceb7867a) Thanks [@alexhackney](https://github.com/alexhackney)! - Scores of views that never showed a first frame change and `qoeVersion` moves from 2 to 3: a view that asked to play and got no frame now scores 0, one that never asked or is still waiting for a tap scores null, and heartbeats before the first frame carry a null score instead of reading near 100; views that played score as before.

- [#143](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/143) [`2da2572`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/2da2572cb432f69b82c378e2ad1a5058ceb7867a) Thanks [@alexhackney](https://github.com/alexhackney)! - The error beacon carries `stalled: true` when playback ended in the HLS stall ceiling, so an ingest can tell a stall from a reconnect window that ran out.

## 1.26.0

### Minor Changes

- [#142](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/142) [`70b170c`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/70b170c34728dd069cfcb4b3467f2ad264ec4d3b) Thanks [@alexhackney](https://github.com/alexhackney)! - Calling `trackEvent()` before `init()` now queues the event (up to 50, oldest dropped) and sends it on the first view with a `queuedForMs` field instead of throwing; `getViewId()` and `getSessionId()` now return `string | null` (null before `init()`), a typing change for callers that assumed `string`.

## 1.25.0

### Minor Changes

- [#141](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/141) [`b1eaa79`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/b1eaa798118f9ea4164d99414f2cc569af998e8a) Thanks [@alexhackney](https://github.com/alexhackney)! - `videoStart` now waits for a frame to actually be shown, and a stall where the picture freezes without the browser reporting buffering now counts as a rebuffer, so startup times and rebuffer counts (mostly on iOS Safari) will read higher than on 1.24.

- [#141](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/141) [`b1eaa79`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/b1eaa798118f9ea4164d99414f2cc569af998e8a) Thanks [@alexhackney](https://github.com/alexhackney)! - Heartbeats and viewEnd carry view totals for decoded and dropped frames, and live seeks carry the seekable window.

- [#141](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/141) [`b1eaa79`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/b1eaa798118f9ea4164d99414f2cc569af998e8a) Thanks [@alexhackney](https://github.com/alexhackney)! - Every beacon the built-in transport sends now carries `sentAt`, the time it left the browser, so an ingest can correct for a viewer's clock being wrong. A batch carries it once on its envelope, and `customBeacon` payloads have none.

## 1.24.0

### Minor Changes

- [#140](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/140) [`78343b4`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/78343b49d9e6787c6d3795c1db40ab8ede8c8d6a) Thanks [@alexhackney](https://github.com/alexhackney)! - Loading a new source after a view has ended now starts a new view right away, so a source that fails before it plays is still reported.

## 1.23.0

### Minor Changes

- [#137](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/137) [`74e81b9`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/74e81b9ec3f79164313e649dad902d4cd9dfd269) Thanks [@alexhackney](https://github.com/alexhackney)! - Add synchronous, typed, and bounded diagnostics troubleshooting snapshots and provider contributions

### Patch Changes

- [#137](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/137) [`74e81b9`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/74e81b9ec3f79164313e649dad902d4cd9dfd269) Thanks [@alexhackney](https://github.com/alexhackney)! - viewEnd beacons declare their gauge units with `gaugeScale: 'percent'` and keep the released percentage meaning. `completionRate` and `rebufferRatio` are finite and bounded to 0..100; a completion with no known finite duration is null (was 0), live views stay null, and non-finite positions or durations can no longer reach the wire or overwrite the last known good pair. Raw counters are unchanged.

- [#137](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/137) [`74e81b9`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/74e81b9ec3f79164313e649dad902d4cd9dfd269) Thanks [@alexhackney](https://github.com/alexhackney)! - Player-requested `seeking` beacons are coalesced into a fixed one-second window per view: the first seek of a burst sends at once and continuous scrubbing sends its latest target once per second, instead of one beacon per request. `seekCount` and `elementSeekCount` still count every request (a trailing beacon carries the cumulative count at emission), and element-seek coalescing, echo suppression, live and rebuffer bookkeeping are unchanged. A held player seek is sent before a later element-seek beacon, so beacons keep seek order, and a trailing beacon's timestamp is its send time.

## 1.22.0

### Minor Changes

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - Heartbeats now include pause, seek, error and quality counters and maximum bitrate; page-unload `viewEnd` includes the same metrics and scores as a normal `viewEnd`, including completion. `pauseDuration` includes a pause still in progress, final average bitrate is current between heartbeats, and `maxBitrate`/`avgBitrate` are `null` instead of `0` until the player reports a positive bitrate.

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - Video element errors are now classified from their MediaError code (2 network, 3 media, 4 source) instead of reporting `unknown`, and every `error` beacon carries `online`, `sourceHost` (host name only) and, when the provider supplies them, the element's `networkState` and `readyState`.

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - A view that has not been playing for `idleTimeout` (default 30 minutes, `0` disables) now ends as `abandoned` and stops its heartbeat, and playback that comes back later (a play, a stall that recovers by itself, a successful reconnect) starts a new view instead of going unreported.

  A late resume signal after a fatal error, completion or page unload no longer starts an unintended view; only a new play request does.

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - A live stream that ends now reports exitType `liveEnded` instead of `completed`, and live views report `completionRate: null` however they end, since a position in a sliding window is not a completion.

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - A view now stays open while the player auto-reconnects: the failure is reported as a warning, the outage as `reconnecting` and `recovered` beacons and a rebuffer, and every view carries `reconnectCount` and `reconnectDuration`; only a reconnect that gives up or a terminal failure ends the view as `error`. `player.unload()` now ends the open view as `abandoned`.

### Patch Changes

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - Once a view has sent its `viewEnd`, later errors, pauses, stalls, quality changes and page visibility changes no longer send beacons or change its counters, so a second fatal error no longer sends a second `viewEnd`.

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - Element seeks (native controls, or the browser seeking by itself) that follow each other within 2 seconds now send one `seeking` beacon and count once in `seekCount`, with at most 30 such beacons per view. Bursts still count in `seekCount` after the cap; the new `elementSeekCount` on heartbeats and `viewEnd` counts every non-echo element seek. Echoes of player seeks are excluded, so a seek storm no longer floods the beacons.

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - Analytics now names in-app browsers (Instagram, Facebook, Google App, LinkedIn, TikTok) instead of reporting them as Safari, Chrome or Unknown, recognizes Chrome on iOS, and the page-unload fetch fallback now uses plain headers returned synchronously by a `headers()` function while safely ignoring invalid or async results (async results are still not awaited on unload).

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - `liveLatency*` now measures delivery latency at the live edge only: readings before the first frame, and readings while a viewer watches the DVR window after seeking back, are left out, and the time played back there is reported as a new `dvrTime` (ms) on live heartbeats and `viewEnd`.

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - `playTime` no longer counts time while the player is not actually playing: a play request that never reaches its first frame, or playback stopped by a `load()` without autoplay, used to keep accruing play time and kept the view from ever reaching `idleTimeout`.

## 1.21.0

## 1.20.0

### Minor Changes

- [#131](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/131) [`c0843ea`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/c0843ea3bb237eb25817c609823f5df4df6bbf85) Thanks [@alexhackney](https://github.com/alexhackney)! - Add privacy and page context controls, structured error categories and QoE v2 (including null access-denial scores), plus opt-in bounded batch beacons for compatible ingests. Pending batches are discarded if DNT/GPC opts out before dispatch.

### Patch Changes

- [#131](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/131) [`47f0191`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/47f019144cd3cff72e0a12de143796c6ec2b4086) Thanks [@alexhackney](https://github.com/alexhackney)! - Preserve the original analytics beacon when beforeSend returns undefined or another non-object value.

## 1.19.3

### Patch Changes

- [#129](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/129) [`886bc0d`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/886bc0d3cf16ea14b114a1c0b6492c738001258e) Thanks [@alexhackney](https://github.com/alexhackney)! - Add `beaconSeq` to every beacon, starting at 1 per view and incrementing only
  after development and error-sampling filters, including custom events and
  unload beacons. Custom dimensions cannot override it. Order each view by
  `timestamp, beaconSeq`, not arrival order; ingests that drop heartbeats will
  see sequence gaps. Add `seekSource: 'player' | 'element'` to `seeking` beacons
  to distinguish bus requests from element-driven seeks.

  Release prerequisite: install `hei/laravel-scarlett-player` 0.3.0 and publish/run
  its new migration before or together with player 1.19.3 in tsp-web. That ingest
  recognises both keys and has the `seq` column; older ingests accept them but
  store them as host custom dimensions. Recapture and repin the Laravel wire
  fixtures after the player release.

- [#129](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/129) [`886bc0d`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/886bc0d3cf16ea14b114a1c0b6492c738001258e) Thanks [@alexhackney](https://github.com/alexhackney)! - Track progress-bar, keyboard and native/OS element seeks in open views
  with `seeking` beacons and `seekCount`, deduplicating recent element echoes of
  player seek requests without reviving expired echoes. Ignore seek accounting
  after `viewEnd`, including pre-play replay seeks, so finalized metrics stay
  unchanged. HLS and native providers publish the target `currentTime`
  before `seeking: true`, so analytics reports the target, not the previous
  timeupdate position.

  The video UI now emits `playback:seeking { time }` after its direct seeks:
  progress-bar press/release, keyboard and replay. Throttled mid-drag writes stay
  silent on the bus; a drag emits at its two endpoints. Providers continue to
  report element seeking through state rather than re-emitting the seek command.

- [#129](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/129) [`886bc0d`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/886bc0d3cf16ea14b114a1c0b6492c738001258e) Thanks [@alexhackney](https://github.com/alexhackney)! - Filter short post-seek waiting blips with a 250 ms rebuffer grace, reducing
  Safari `rebufferStart`/`rebufferEnd` rows and `rebufferCount`. A confirmed
  `rebufferStart` is sent about 250 ms after waiting began; its timestamp is not
  backdated, while the measured stall duration includes the full grace.

  Set `rebufferGraceMs: 0` to restore synchronous, immediate counting. Negative
  or non-finite values fall back to 250 ms. Pending waiting counts as watch time
  but never play time, even when cancelled before it becomes a rebuffer. No
  embed data attribute is added.

## 1.19.2

### Patch Changes

- [#127](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/127) [`22ca150`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/22ca150490173f2be4237f83325d9d3839aa122c) Thanks [@alexhackney](https://github.com/alexhackney)! - Fix a rebuffer that never closes when a stall ends in something other than a resume. Until now `onPlaying()` was the only place that added a stall's duration to `rebufferDuration`, so a viewer pausing mid-stall, the video ending, a fatal error, a view switch, `destroy()`, or the page unloading all left the rebuffer open and its time uncounted - understating `rebufferDuration`, `rebufferRatio` and the QoE score on exactly the views with the worst stalls. A pause or a view ending (`ended`, a fatal error, a view switch, `destroy()`) now closes an open rebuffer and sends the same `rebufferEnd` beacon resume already sends; the unload path closes it too, folding the time into the unload `viewEnd`, but without a separate beacon since the page is already going away.

- [#127](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/127) [`22ca150`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/22ca150490173f2be4237f83325d9d3839aa122c) Thanks [@alexhackney](https://github.com/alexhackney)! - Report iOS correctly in analytics beacons. `getOSInfo()` checked for "Mac OS X" before iOS, and iPhone, iPad and iPod user agents contain "like Mac OS X", so every iOS viewer was reported as `os: "macOS"`. iOS is now detected first, and iPadOS Safari in its default desktop mode (a Macintosh user agent on a touch device, `navigator.maxTouchPoints > 1`) is reported as `os: "iOS"` with `deviceType: "tablet"` instead of macOS on a desktop. Existing rows with `os: "macOS"` and `deviceType: "mobile"` were iOS devices.

- [#127](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/127) [`22ca150`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/22ca150490173f2be4237f83325d9d3839aa122c) Thanks [@alexhackney](https://github.com/alexhackney)! - Fix the `seeking` beacon's `seekTo` reporting the position the seek started from instead of its target. Core emits `playback:seeking` with the target as `{ time }` before it updates `currentTime`, but the plugin read `currentTime` from state, so a resume seek to 19805 s was reported as `seekTo: 0.000002`. `seekTo` now comes from the event payload's `time`, falling back to the current state only when an emit carries no finite `time`.

- [#127](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/127) [`22ca150`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/22ca150490173f2be4237f83325d9d3839aa122c) Thanks [@alexhackney](https://github.com/alexhackney)! - Fix three inaccuracies in `viewEnd` seen on production pre-rolls. Watch and play time accrued only at heartbeats, so the time since the last one was dropped: with a 30 s heartbeat a 16 s pre-roll reported `playTime` 0, and a heartbeat credited its whole interval as play time if playback happened to be running at the tick. Time now accrues up to every playback, pause, stall and end transition and before both `viewEnd` payloads, so `viewEnd` carries the final partial interval and `playTime` excludes stalls and pauses to the millisecond. A completed view now reports `completionRate` 100 even when a host's own `ended` listener has already called `load()`, which zeroes `currentTime` and `duration`; any other view falls back to the last position reported by `playback:timeupdate` (or a heartbeat) while the duration was known, so a view switched away before its first heartbeat still reports how far it got. And the pause the media element fires just before `ended` is no longer reported as a viewer pause: no `pause` beacon, no `pauseCount` increment and no pause duration when `ended` follows it. A pause in the last half-second of VOD is held for one task to see whether `ended` follows; if not, it is counted as the viewer's with its original time and position.

## 1.19.1

### Patch Changes

- [#125](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/125) [`0f5b20b`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/0f5b20bac18d12cee43aa22a1fb5b36b178bf3e5) Thanks [@alexhackney](https://github.com/alexhackney)! - Analytics: playlist views report the track's `videoId`, never the playlist's internal track `id`. A playlist track without a `videoId` reports the plugin's configured `videoId`, so an embed `data-playlist` no longer reports positional ids (`item-0`, `item-1`) and a track without an `id` no longer reports a generated `track-<time>-<random>` that no backend can map. Every playlist track that loads still gets its own view, and re-loading the current track (a token refresh) keeps it. A track's view starts when its own `src` loads (query string ignored), so an unrelated load no longer claims a track waiting to load; a host that loads a track from another URL names it with `setVideo()`. A playlist announcing its first track before anything has played takes over the first view instead of ending it empty. `PlaylistTrack` gains an optional `videoId`, and each `data-playlist` item can carry one; the first item's applies from the embed's first view. Calling `setVideo()` for another video and then going back to a playlist track starts that track's view again.

## 1.19.0

### Minor Changes

- [#123](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/123) [`01d3d79`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/01d3d79e466a2040d31986f5ab49c827105b52e6) Thanks [@alexhackney](https://github.com/alexhackney)! - Analytics: a new video is a new view. A playlist track change (`playlist:change`, committed when that track's source loads) or the new `setVideo({ videoId, videoTitle?, isLive? })` with a different `videoId` ends the current view and starts one with a new view ID, the new video ID and a running heartbeat. The same `videoId` (a token refresh re-loading the same video) keeps the view. Playing again after a view ended, such as a replay after `ended`, starts a new view of the same video, keeping its live classification. Previously the view was bound to `config.videoId` for the plugin's lifetime, so after a pre-roll ended the main video sent no heartbeat, no watch time and no final `viewEnd`, and a replay was not measured.

## 1.18.0

### Minor Changes

- [#121](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/121) [`b29d9ba`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/b29d9ba2a378fc94601b0166bfec54aa87c15c85) Thanks [@alexhackney](https://github.com/alexhackney)! - `isLive` is `null`, not `false`, on any beacon sent before live-ness is known
  (decision #159). Without `config.isLive`, every `viewStart` now carries `null`:
  it leaves before any manifest is read, and a live view used to start with
  `false`. Consumers should treat `null` as absent and merge true-wins.

  The value is the view's last known classification: set at each
  `media:loadedmetadata`, and to `true` as soon as the player's `live` state turns
  true. Core's `live: false` reset on `load()` is ignored, so after a playlist
  advance a view keeps the previous item's value until the new item's metadata.
  `config.isLive`, when set, still wins.

  `BeaconPayload.isLive` is typed `boolean | null`, and `ViewSession` (returned
  by `getMetrics()`) gains `lastKnownIsLive`.

### Patch Changes

- [#121](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/121) [`b29d9ba`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/b29d9ba2a378fc94601b0166bfec54aa87c15c85) Thanks [@alexhackney](https://github.com/alexhackney)! - `videoStart.startupTime` now measures the play request to the first frame.
  Until now `playback:play` sent both `playRequest` and `videoStart` from one
  handler, so `startupTime` was always about 0 ms and the QoE startup factor
  always 100.

  The request is the earliest of core's `play()` (`playback:play`) or the
  `paused` state key going false (a control or autoplay calling `video.play()`
  directly); the first frame is the view's first `playing: true`. The late
  `playback:play` a provider emits for an element-driven start is not a second
  request, and neither is the one it emits when a stall ends, so recovering from
  a rebuffer no longer sends a `playRequest`. Startup buffering before the first
  frame is no longer counted as a rebuffer.

## 1.17.0

### Patch Changes

- [#119](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/119) [`05f70e1`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/05f70e1a9e0fd393d7f3f1fec8035f7584d59e83) Thanks [@alexhackney](https://github.com/alexhackney)! - Record structured player errors. The `error` event carries a `PlayerError`, and providers emit it as a plain `{ code, message, fatal }` object (the HLS provider's fatal path, reconnect exhaustion and probe failure), but analytics only accepted an `Error` instance, so every HLS fatal error was dropped: no `error` beacon, `errorCount` stayed 0, and the view never ended with `exitType: 'error'`. A payload with a string `code` or `message` is now recorded, with `errorType` set to the code, and a fatal one ends the view as an error. The `error` beacon from the `error` event also carries `errorCode` (the player error code) whichever shape it arrived in. (SCAR-ANALYTICS-5)

## 1.16.3

## 1.16.2

## 1.16.1

### Patch Changes

- [#112](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/112) [`705f8ec`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/705f8eccf08bd97dea716d7d521408dbf6316d15) Thanks [@alexhackney](https://github.com/alexhackney)! - Each package README now links the documentation site (scarlettplayer.com/documentation/) and the Markdown published for AI coding agents: llms.txt, an index of the guides and packages, and llms-full.txt, every guide in one file. Documentation only; no code changes.

## 1.16.0

### Minor Changes

- [#110](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/110) [`d7fce95`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/d7fce95ca3fa4e293dc4636f961c894698edee97) Thanks [@alexhackney](https://github.com/alexhackney)! - Config options that were declared but never read are now wired up or gone, the
  accent-text token reaches hosts that cannot write CSS, and a WHEP endpoint that
  does not speak WHEP fails in seconds instead of five minutes.

  **Playlist: `preloadNext` does something.** It was declared and defaulted to
  `true` while no code path read it. When a track starts, the next one is now
  warmed through a detached media element with `preload="metadata"` - DNS, TLS
  and the container header done before the viewer gets there, without pulling the
  next file down while the current one still needs the bandwidth. Nothing is
  warmed at the end of a playlist that does not repeat, or when `repeat` is
  `'one'`, and the element is released as soon as there is no next track left -
  on `clear()` and on destroy too - rather than left fetching one the viewer has
  moved past.

  **Captions: `CaptionSource.default` does something.** A source marked `default`
  is now selected when the media loads. It beats `defaultLanguage` and applies
  even with `autoSelect` off - the flag is the host naming a track, not a
  preference to weigh - while a track the browser is already showing still
  stands, so a viewer's own pick is never overridden. The marked source is found
  through the TextTrack of the `<track>` element added for it, not by language
  and label: a native rendition carrying the same pair - which is what the
  manifest offers on the native HLS path - would otherwise answer for it.
  `<track default>` is still never set on the element itself:
  the browser would show it before the plugin has synced any state.

  **Audio UI: `autoHide` is removed** from `AudioUIPluginConfig`. It was declared,
  defaulted to `0` and read nowhere, and there is no hide path to hang it off.
  Nothing breaks if you still pass it - the config carries an index signature for
  `PluginConfig` compatibility, so the key still compiles and is still ignored -
  but it is no longer documented or suggested, and deleting the line is the whole
  migration.

  **Analytics: `headers` on `AnalyticsConfig`**, mirroring `ClipEndpointConfig`:
  an object, or a function resolved per beacon for a rotating CSRF or Bearer
  token, merged over `Content-Type` and `X-API-Key` case-insensitively, so a
  host's `content-type` replaces ours instead of being comma-joined onto it. A
  function that rejects, or throws where it stands, costs the headers and not the
  beacon. The unload beacon is the exception, as it is
  for the API key: it travels by `navigator.sendBeacon`, which carries no headers
  at all, and its fetch fallback merges a static object but never calls a
  function, because a promise awaited in a pagehide handler may never settle.

  **UI: `theme.accentTextColor`, and an exported `accentTextTone()`.** The
  `--sp-accent-text` token that shipped in 1.15.4 was reachable only from CSS, so
  an iframe embed - whose host has no CSS inside the player - could not set it at
  all. `setTheme({ accentTextColor })` writes it, and `accentTextTone(color)`
  returns a colour unchanged when it already clears 4.5:1 on the menus, or the
  nearest lighter tone of the same hue that does. A theme that sets only
  `accentColor` behaves exactly as before. The LIVE label - the one place accent
  text sits on the control bar rather than on a menu - now carries its own opaque
  `#202020` chip, since the bar is a gradient over the picture and reached about
  `#333` over a bright frame, lighter than any surface a tone is measured
  against.

  **Embed: `data-brand-text-color`, and a readable default.** The embed now
  derives the accent-text tone from `data-brand-color` unless the new attribute
  overrides it, so a dark brand colour no longer renders sub-AA labels that the
  host cannot reach. Audio-only bundles are unaffected: the helper rides on the
  plugin creators, so nothing pulls the UI package into a build that has no video
  UI.

  **WHEP: 501 and 505 are permanent failures.** Every `status >= 500` was treated
  as recoverable, so a URL that is not a WHEP endpoint at all - a plain HTTP
  server answers a WHEP POST with 501 - entered the reconnect scheduler and held
  `load()` pending for the whole `reconnectWindowMs`, five minutes by default.
  500, 502, 503 and 504 still reconnect.

  **Docs: what `load()` promises.** The whep and hls READMEs and
  `docs/architecture.md` now say that `load()` stays pending while a provider's
  reconnect scheduler is working, that a stream which is not live yet is a wait
  rather than a failure, and that hosts needing progress listen to
  `error:reconnecting` / `error:recovered` / fatal `error` instead of awaiting
  the promise.

## 1.15.4

### Patch Changes

- [#108](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/108) [`52b5f84`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/52b5f84efc3bf2d91ac4895f991a158970befed6) Thanks [@alexhackney](https://github.com/alexhackney)! - Accessibility, error-state and analytics-auth fixes.

  UI: the player container shows a focus ring again. The plugin makes the
  container a tab stop (`tabindex="0"`) so the keyboard shortcuts have somewhere
  to land, while the stylesheet cleared its outline unconditionally - so tabbing
  into the player moved focus somewhere invisible. The outline stays suppressed
  for a pointer press and is drawn on `:focus-visible` only, inset by 3px so a
  host page's own overflow cannot clip it.

  UI: accent text meets WCAG AA. The LIVE label, the active rows in the settings
  and quality menus and the active captions/cast glyphs read a new
  `--sp-accent-text` token instead of `--sp-accent`; the brand red is 4.38:1 on
  black and 3.84:1 on the menus' own background, against the 4.5:1 AA asks for
  11-13px labels, and the default tone here clears it at 6.4:1 and 5.7:1 - and
  at 5.0:1 against the worst case, those same menus over a white video frame,
  since their background is 95% opaque rather than opaque.
  `--sp-accent` is unchanged and still colours the progress fill, big play button
  and focus rings, which are non-text and answer to 3:1. `--sp-accent-text` falls
  back to `--sp-accent`, so `theme.accentColor` still colours that text for a
  host that themes the player; set the new token as well when the accent is too
  dark to read at that size (see the ui README).

  Native provider: a source that fails to load now leaves `playbackState` at
  `'error'` with `buffering` false, matching what the HLS and WHEP providers
  already write on their fatal path. The element fires nothing after a failed
  load, so both keys kept the values the load set - the UI drew its error overlay
  over a spinner that never stopped. The load watchdog (a source that stalls
  without ever erroring) writes the same two keys, since on that path the
  element's own `error` listener never runs.

  Analytics: the unload beacon's `?api_key=` is now appended correctly for a
  relative `beaconUrl`. `new URL()` was called without a base, so every relative
  endpoint fell through to the string fallback, and on one that already carried a
  query string (`/analytics/beacon?tenant=42`) the key was appended with a second
  `?` - the server read the previous parameter's value as `42?api_key=...` and
  the authenticated `viewEnd` beacon failed. The README now documents both
  transports: `X-API-Key` on every in-session beacon, `?api_key=` on the unload
  beacon that `navigator.sendBeacon` sends, which cannot carry headers at all.

## 1.15.3

## 1.15.2

## 1.15.1

### Patch Changes

- [#102](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/102) [`60b4b1e`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/60b4b1eef739007a29cec6d990fdaef8f6bcd27a) Thanks [@alexhackney](https://github.com/alexhackney)! - Maintenance release: the demo page and the browser verification harness, no
  change to the published package code.

  Demo: the WHEP Monitor panel's 500ms readout timer now stops on
  `player:destroy`. It held the player instance in a closure, so once the
  player was destroyed it threw `Cannot call methods on destroyed player` on
  every tick as an uncaught error; the page's own stats poller reads
  `window.player` and never had the problem.

  Browser harness (`scripts/verify-browser.mjs`): the clip editor's touch-drag
  check now aims CDP touch input in visual-viewport coordinates. Under mobile
  emulation the demo page lays out wider than 320px, so Chromium keeps a 320x568
  visual viewport inside a 431x766 layout viewport, and focusing the editor's
  toolbar on open scrolls the visual viewport by its full 198px. The check took
  its target from `getBoundingClientRect()` (layout viewport) and every touch
  landed 198px low, on the page below the player. It had passed until 1.13.0
  only because the toolbar's bottom edge happened to sit 4px inside the visual
  viewport; the slimmer minimal-layout lanes in 1.14.0 crossed it, and the WHEP
  URL bar in 1.15.0 pushed the player further still. The `main` verification
  step has failed on every push since 2026-09-11 for these two reasons.

## 1.15.0

### Minor Changes

- [#99](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/99) [`23d8708`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/23d87081d4628b753ddcb5bf4b00a845205b3069) Thanks [@alexhackney](https://github.com/alexhackney)! - WHEP: new `@scarlett-player/whep` provider plugin - WebRTC playback over WHEP
  (WebRTC-HTTP Egress Protocol) for sub-second live monitoring.

  `createWHEPPlugin(config)` claims any URL with a path segment named `whep`
  (`/whep/v1/streams/<id>` on a Tmesis box, `/<path>/whep` on MediaMTX),
  offers receive-only H.264 and Opus, `POST`s the offer as `application/sdp`
  (with `Authorization: Bearer` from `token` or an async `tokenProvider`),
  applies the `201` answer, remembers the session `Location`, and plays the
  remote tracks into a video element created the way the native provider
  creates its own. It reports the live keys the HLS provider sets for a source
  with no DVR (`live`, `liveEdge`, `seekableRange: null`, `lowLatencyMode`) and
  a receiver-side `liveLatency` estimate from `getStats()` (the jitter buffer
  over the last second's frames plus half the round trip), emitted as
  `live:latency`.

  Failures map onto the core's error codes (the package README carries the
  table: `401`/`404`/`406`/`415` are `SOURCE_LOAD_FAILED`, `409 not_live` and
  `503 max_monitors`/`preview_disabled` are `MEDIA_NETWORK_ERROR`) and the
  recoverable ones enter a WHEP-specific reconnect scheduler, with the same
  configurable knobs and base defaults as the HLS provider (`autoReconnect`, `reconnectBaseDelayMs`,
  `reconnectMaxDelayMs`, `reconnectWindowMs`) plus `loadTimeoutMs` (10 s), the
  server's `Retry-After` setting the first delay. `destroy()` and `pagehide`
  `DELETE` the session (`keepalive`) so a closed tab frees its monitor slot at
  once. Server counter-offers (`406` with an SDP body) and trickle ICE are not
  supported in v1.

  Built for the Tmesis low-delay preview; plays any WHEP server that answers
  offers. The demo page gains a WHEP Monitor panel: a URL box for an endpoint
  (there is no public WHEP stream to preload), the session, the latency
  estimate and the reconnect state.

## 1.14.0

### Patch Changes

- [#97](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/97) [`f4908eb`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/f4908eb42d3f3816afeb691d1a2ef05d56c0c1ba) Thanks [@alexhackney](https://github.com/alexhackney)! - Make the clip editor usable on a portrait-phone player.

  **`@scarlett-player/clips`**
  - **The details dialog was crushed.** `applyAnchor()` applied the range stage's
    anchor formula on every layout, but below `regular` the details stage covers
    the picture and the CSS stretches it to `top: 8px / bottom: 8px` — the anchor
    bounds nothing there. The panel came out 81px tall on a 197px player: an 8px
    body over 199px of content, with the time fields, the readout and the title
    all out of reach behind 8px-at-a-time scrolling. The covering stage now gets
    the player, less the 8px inset top and bottom; `tiny` and `regular` are
    unchanged.
  - **Handle labels no longer leave the player.** The `IN 0:12` / `OUT 0:47`
    pill is centred on its handle, so at either end of the rail a ~60px label
    hung half its width past it and the player's `overflow: hidden` cut the
    prefix off (measured on a 350px player: the IN pill spanned x=2..63 against a
    player starting at 20). Only the label slides now, by the smallest shift that
    brings it back inside the track. The handle and its stem stay exactly on the
    timestamp they point at, and the clamp is recomputed on resize.
  - **Slimmer chrome on a phone.** Under `.sp-clip-editing--minimal` only — the
    layout that has already given up the control bar, which is where every
    portrait phone lands — the handle lanes drop from 44px to 32px, the pills to
    10px/2px-6px, and the timeline sits 36px off the bottom instead of 44px. The
    range stage's chrome goes from 143px to ~123px, so a 197px player keeps ~74px
    of picture instead of ~45px. Desktop and tablet keep the 44px lanes.
    Documented trade-off: the pill's touch target is 32px tall on a phone (it
    stays ~55px wide); the toolbar and the IN/OUT-here buttons keep the 44px
    floor.
  - **The clamp stopped measuring twice per pointermove.** Placing the pills
    needs the track's width, and the render read it back after repositioning the
    handles - a layout flush the browser had to do mid-drag, for a box the move
    itself had just measured to map its `clientX`. That measurement is now passed
    through to the render, and the pill (as wide as its text and nothing else) is
    re-measured only when it has actually been relabelled. Same clamping, same
    pixels; the reads just no longer follow the writes.

- [#97](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/97) [`f4908eb`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/f4908eb42d3f3816afeb691d1a2ef05d56c0c1ba) Thanks [@alexhackney](https://github.com/alexhackney)! - Stand the gesture surface down while a clip session is open.

  **`@scarlett-player/gestures`**
  - `syncSurface()` keyed on `mediaType` alone, so the full-bleed
    double-tap-to-seek layer stayed armed over an open clip editor — two features
    competing for the same finger on the one screen where both are touch-only.
    The surface is now torn down while `clipOpen` is true and rebuilt when the
    session closes, through the existing construct/destroy path.
  - The key belongs to `@scarlett-player/clips` and is tracked from the state
    stream rather than read back, so a player with no clips plugin installed is
    unaffected.

- [#97](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/97) [`f4908eb`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/f4908eb42d3f3816afeb691d1a2ef05d56c0c1ba) Thanks [@alexhackney](https://github.com/alexhackney)! - Emit `playback:play` and `playback:pause` from the HLS provider's own media
  element, so the bus hears about playback the viewer started.

  **`@scarlett-player/hls`**
  - The element handlers wrote state on `playing` and `pause` and emitted
    nothing. Every play control in the UI package calls `video.play()` /
    `video.pause()` on the element directly, so on an HLS source `playback:play`
    never fired at all — for the whole session. Anything waiting on it was dark:
    the watermark (which is hidden until the first play by contract), the
    analytics QoE timeline, media-session, the clips preview. Measured on the
    demo 2026-09-09: video playing, `.sp-watermark` still `visibility: hidden`.
    The native provider has always emitted play from its element; this is the
    same bridge on the shared factory, so both the hls.js and the native-HLS
    pipeline get it.
  - `playback:pause` is emitted the same way, on both providers. Nothing emitted
    it before except `ScarlettPlayer.pause()`, so a viewer pausing with the play
    button, the keyboard or the browser's own controls produced no event.
  - Neither is emitted twice. `ScarlettPlayer.play()` / `.pause()` put their
    event on the bus before the provider touches the element, and a shared
    `PlaybackGate` swallows exactly one matching element event. Commands that
    have nothing to do (play on a playing element, pause on a paused one) return
    without arming the gate, since no element event follows them and a flag left
    standing would swallow the viewer's next real transition instead. The one
    exception is a pause command that arrives while a play command is still in
    flight: it cancels that play rather than passing over it, and clears its
    flag, so the play the viewer makes next is heard.
  - A load that replaces the source clears both gate flags. They are armed
    before the element is touched and consumed by the element event that
    follows, and once the source is abandoned that event never arrives — the
    handlers are detached, and on the hls.js path the new ones wait behind the
    loader import. A `pause()` a playlist issues just before advancing therefore
    left the flag standing, and it swallowed the viewer's first real pause on the
    new item. A same-source pipeline switch (`switchToNative()` /
    `switchToHlsJs()`) deliberately keeps the flags, which is what the gate
    outliving a pipeline is for.
  - **Behaviour note:** the watermark stays hidden until the first play, which is
    its documented lifecycle. What changes is that on an HLS source the first
    play now arrives. A consumer who had grown used to never seeing the mark on
    HLS will see it from the first play onwards.

- [#97](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/97) [`f4908eb`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/f4908eb42d3f3816afeb691d1a2ef05d56c0c1ba) Thanks [@alexhackney](https://github.com/alexhackney)! - Emit `playback:pause` from the native provider's media element.

  **`@scarlett-player/native`**
  - The `pause` handler wrote state and emitted nothing, so a pause the viewer
    made through the play button, the keyboard or the browser's native controls
    never reached the bus — only `ScarlettPlayer.pause()` did. Analytics,
    media-session, chromecast and the clips preview all read that event.
  - Deduped against core-issued commands with `isCorePauseRequested`, mirroring
    the `isCorePlayRequested` guard the play path has always had, and a pause
    command on an already-paused element now returns before arming it — unless a
    play command is still in flight, which that pause cancels rather than passing
    over, clearing its flag so the viewer's next play is heard.
  - Both guards are cleared when a source is torn down, so a command left in
    flight by the previous source cannot dedupe an event belonging to the next
    one. The consuming element event cannot arrive once the listeners are gone,
    and the standing flag swallowed the viewer's first real pause (or play) after
    a playlist advance.

## 1.13.0

### Patch Changes

- [#95](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/95) [`9cef6a8`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/9cef6a8f698b2cbc607839deb35223852da77ffa) Thanks [@alexhackney](https://github.com/alexhackney)! - Fixes from review of the clip-editing pass: guards that were written but never
  took effect, and two classifications that believed stale evidence.

  **`@scarlett-player/clips`**
  - The exact-time field the viewer is editing is now re-rendered on Enter and
    Escape. `renderTimeFields()` skipped any focused input so as not to overwrite
    typing, but Enter and Escape are both handled with the input still focused -
    so the one field the viewer had just acted on was the one field never updated.
    Escape left the half-typed value on screen, a refused value stayed next to the
    notice rejecting it, and a committed value never showed the snapped, clamped
    time the endpoint actually landed on. Other fields are still left alone.
  - The preview loop rewinds again when the out point is pinned at the media's
    duration. It asked `paused` state inside its `playback:ended` handler, and a
    media element that reaches its end sets `paused` and fires `pause` _before_
    `ended` - so state said "the viewer stopped" for every natural end and the
    rewind never ran. Playback intent is now tracked as playback happens, which
    still declines to restart a video the viewer paused and walked away from.
  - `setInteractive(false)` now holds against the keyboard and the pointer.
    `tabindex="-1"` keeps a frozen handle out of tabbing but does not blur one
    that already had focus, and a focused element still receives keydown, so the
    range could be walked out from under a submission already carrying it. The
    freeze is enforced in the handlers rather than only in CSS and the tab order.
  - The range toolbar buttons and the details Back button are 44px tall, matching
    the touch-target floor the other clip controls already used.

  **`@scarlett-player/hls`**
  - `mediaType` no longer inherits the previous source's frame size. The
    classifier attaches to a _reused_ `<video>` before `attachMedia()`/
    `loadSource()` has replaced anything, so an audio-only source loaded after a
    video one arrived with `videoWidth` still measuring the old frame. Believing
    it was permanent: video evidence is sticky, so the manifest's `video: false`
    could no longer correct it, and an audio-only source stayed labelled `video`.
    Intrinsic dimensions now count only once the element has reported on the
    source now loading.

  **`@scarlett-player/gestures`**
  - The tap surface is built for `mediaType: 'video'`, not for anything that is
    not `'audio'`. `'unknown'` means "not established yet": an audio-only source
    the classifier cannot prove (native HLS where the browser ships no track
    lists) stays unknown for its whole life, and was getting a full-bleed tap
    surface over the audio UI. Nothing is lost by waiting - the surface is built
    the moment the source is confirmed as video.

  **`@scarlett-player/ui`**
  - The progress handle stops growing on hover while a timeline extension owns the
    pointer. The `--ext-dragging` rule sat above the `:hover` rule it was meant to
    beat and at lower specificity, and an extension drag is a pointer drag, so the
    hover rule always won and the override never applied.

  **`@scarlett-player/watermark`**
  - `playback:ended` cancels a pending `showDelay`. The handler hid the watermark
    but left the timer armed, so media shorter than the delay ended hidden and
    then went visible - and, with `dynamic` on, started repositioning itself over
    a finished player.

- [#95](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/95) [`9cef6a8`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/9cef6a8f698b2cbc607839deb35223852da77ffa) Thanks [@alexhackney](https://github.com/alexhackney)! - Clips on the playback timeline, and an end to video being mislabelled as audio.

  **Video is no longer classified as audio because nobody measured it yet.**
  `@scarlett-player/hls` derived `mediaType` from one expression in its
  `loadedmetadata` handler - `video.videoWidth > 0 ? 'video' : 'audio'` - which
  reads a _missing_ measurement as positive evidence of audio. Intrinsic
  dimensions are simply not available at that point on several mobile browsers, so
  an ordinary phone playing an ordinary video was labelled `audio`, and everything
  gated on that quietly refused to work. Classification now needs evidence:
  positive dimensions or a present native video track establish video and stay
  sticky for the source; hls.js's `MANIFEST_PARSED` flags establish it before a
  frame decodes; native track lists (feature-detected, consulted only from
  `HAVE_METADATA`) establish audio. Anything else stays `unknown`, which is a
  third answer and not a synonym for audio. Evidence survives retries, native
  error-recovery reloads and AirPlay handoffs, and resets on a new source.

  **The clip IN/OUT handles now live on the playback timeline.**
  `@scarlett-player/ui` gains `registerTimelineExtension(owner, factory)`, a
  second extension seam beside the control registry: it offers a positioned layer
  over the rail, the rail's measured geometry, and leases for holding the control
  bar visible and suppressing ordinary seeking while an extension owns a pointer.
  One extension per player, keyed by container, registerable before or after the
  UI plugin initialises. The UI package reads no plugin-specific state and gains
  no `IPluginAPI` surface for it.

  `@scarlett-player/clips` mounts its handles there in two 44px lanes, IN above
  the rail and OUT below, each labelled with its own timestamp. Two lanes because
  a 30-second selection on a two-hour source is about a pixel wide, and two
  targets on one line cannot both be hit. Presses that miss a handle fall through
  and seek as usual. Without the seam - no UI package, or one too old to have it -
  the same selector instance renders on its own rail, and it moves between the two
  without losing the selection, the title or the request id.

  **Editing and preview stopped fighting the viewer.** Drags preserve the grab
  offset, lock one pointer, survive a failed pointer capture, apply the release
  position once, and treat a cancelled gesture as a cancellation (range kept,
  playback not resumed). Endpoints can also be placed at the playhead, stepped
  with the keyboard against their own reachable limits, or typed exactly
  (`93`, `1:33.5`, `0:01:33.250`). An ordinary seek takes the preview loop's
  ownership of the playhead and keeps it, so scrubbing past the out point no
  longer snaps back; "Preview clip" is how it is asked for again.

  **The editor fits on a phone.** Layout is measured on the player, never the
  device. Below 600x360 range editing and naming become two steps so neither is
  cut off; below 220px tall the control bar is given up for the duration of the
  edit with Play/Pause moved into the toolbar; below 160px the editor becomes a
  bounded scrollable sheet. Range editing is a nonmodal labelled region (no
  document-wide focus trap), the details step is a labelled `aria-modal="false"`
  dialog, and Escape is scoped to focus inside its own player so two players never
  answer each other.

  New clip error codes: `media-type-unknown` ("Video information is not available
  yet. Press Play and try again.") and `native-fullscreen-active`, for the iPhone's
  own fullscreen player where no custom DOM control can exist. The gate is
  re-checked at commit, so a selection is never submitted against a source that
  has changed under it.

- [#95](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/95) [`9cef6a8`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/9cef6a8f698b2cbc607839deb35223852da77ffa) Thanks [@alexhackney](https://github.com/alexhackney)! - Fix the watermark runtime API, which the plugin's own anti-tamper observer had
  been undoing.

  **`@scarlett-player/watermark`**
  - `setOpacity()` now sticks. The `MutationObserver` installed by `init()` wrote
    `element.style.opacity = String(opacity)` from the original config on every
    style mutation, so a runtime opacity was reverted on the next microtask.
    Opacity is runtime state now, and the observer restores the value the plugin
    last applied. The existing tests passed only because they asserted
    synchronously, before the observer callback ran; the new ones await it.
  - `setPosition()`, `setPadding()` and `setImageHeight()` no longer reset
    opacity as a side effect — each of them writes inline styles, and every write
    triggered that same revert.
  - The observer's style branch is scoped to the watermark element. It observes
    the player container with `subtree: true` (needed to catch the mark being
    removed), so a style write anywhere else under the container — the control
    bar animating, the progress bar, the clip range selector — was treated as
    tampering and re-asserted the config opacity. It also only writes a property
    when it differs, instead of queueing another mutation record for itself on
    every callback.
  - `show()` / `hide()` do something. They only swapped `sp-watermark--visible` /
    `sp-watermark--hidden`, and no stylesheet in the repo defines either class,
    so the calls were inert and the mark was visible from `init()`. Visibility is
    now an inline `visibility` (the classes stay as consumer hooks), and the
    observer restores the tracked state rather than forcing the mark visible.
  - **Behaviour change:** the documented lifecycle now actually happens — the
    mark is hidden until the first `playback:play` (after `showDelay`), stays
    visible while paused, and hides on `playback:ended`. A consumer who was
    seeing it over the poster will no longer see it there.
  - README: the overlay stays visible while paused, which is what the code has
    always done; "hidden on pause" was wrong.

## 1.12.0

### Minor Changes

- [#93](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/93) [`274ed3e`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/274ed3e47fbac1eddf9f01d3362e9f06e236f806) Thanks [@alexhackney](https://github.com/alexhackney)! - Low-latency HLS (LL-HLS). `lowLatencyMode` stays off by default, so nothing
  changes for an existing consumer; turning it on now produces a complete
  low-latency configuration instead of a single flag, and the live state keys that
  had been declared since the first release are finally written.

  **`@scarlett-player/hls`**
  - `lowLatencyMode: true` now also enables latency catch-up. hls.js ships
    `maxLiveSyncPlaybackRate: 1`, which disables catch-up entirely, so LL-HLS
    previously parsed and loaded parts and then let latency settle wherever the
    buffer landed and never pulled it back. It defaults to `1.1` under low latency
    only, and is overridable.
  - New config: `liveSyncDuration`, `liveSyncDurationCount`,
    `liveMaxLatencyDuration`, `liveMaxLatencyDurationCount`,
    `maxLiveSyncPlaybackRate`, `liveDurationInfinity`. Only keys a host actually
    sets are passed to hls.js — it merges config by assignment, so forwarding
    `undefined` would have overridden its defaults and broken standard live. The
    seconds-based and count-based options are mutually exclusive (hls.js throws on
    a config carrying both), so a mixed config forwards one group and logs which
    half was dropped rather than failing the load.
  - New `live-metrics.ts` is the single writer for `liveLatency`, `liveEdge`,
    `seekableRange` and `lowLatencyMode`. Previously `hlsLevelLoaded` computed an
    edge flag from the playlist and the `timeupdate` handler then recomputed it
    four times a second as `latency < 10` from `video.seekable` — the wrong source
    under MSE, and a threshold that is unconditionally true at a low-latency
    target, so **"GO LIVE" could never appear** no matter how far a viewer
    drifted. The threshold is now latency-relative:
    `latency <= targetLatency + max(1.5, partTarget ?? targetduration / 2)`.
  - `liveLatency` is now real latency from hls.js (measured against
    `EXT-X-PROGRAM-DATE-TIME` drift where the manifest carries it) rather than the
    distance to the end of the loaded playlist. On native Safari HLS it remains an
    approximation, and is documented as one.
  - `lowLatencyMode` state and `live:lowlatency` report whether low latency is
    _effective_ — the manifest carries `EXT-X-PART` or advertises
    `CAN-BLOCK-RELOAD=YES`, and the host asked for it — not what was requested.
  - `getLiveInfo()` gains `lowLatency`, and its native branch stops parking a
    viewer a hard-coded 3 seconds behind the edge on a 2-second-target stream.
  - `live:latency`, `live:edgechange`, `live:seekablerange` and `live:lowlatency`
    are emitted for the first time, each only on change.
  - A playlist that stops being live (`EXT-X-ENDLIST`, or a VOD source after a
    live one) clears the latency readout, LL badge and DVR window instead of
    leaving the previous stream's values on screen.

  **`@scarlett-player/core`**
  - New `live:seektolive` event. `ScarlettPlayer` subscribes and calls
    `seekToLive()`, so the live-sync-position ladder lives in one place.

  **`@scarlett-player/ui`**
  - `LiveIndicator`'s "GO LIVE" emits `live:seektolive` instead of seeking to
    `seekableRange.end` itself. Under low latency that end is beyond the last
    loaded part, and seeking there stalls and rebuffers.

  **`@scarlett-player/analytics`**
  - Live sessions report `liveLatencyMean`, `liveLatencyP95`, `liveLatencyMax`,
    `liveLatencySamples` and `lowLatency` on heartbeat and viewEnd beacons.
    Accumulated into a fixed histogram rather than stored, so memory does not grow
    with watch time and the percentile covers the whole session. The unload
    (`pagehide`/`beforeunload`) beacon carries them too, which is where an
    abandoned live view is recorded. VOD beacons are unchanged — the keys are
    absent.

### Patch Changes

- [#91](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/91) [`52568a9`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/52568a9b2540096f84f741f4541549642e734725) Thanks [@alexhackney](https://github.com/alexhackney)! - Documentation reconcile against the shipped code. No runtime changes.
  - The package count is 18 everywhere it is stated; the root changelog,
    `docs/contributing.md` and the scarlettplayer.com package table said 17 and
    omitted `@scarlett-player/clips`.
  - The CI checklists in `docs/contributing.md` and the development guide now list
    `scripts/check-package-types.mjs` and the push-only real-browser verification
    job, and describe `pnpm validate` in the order it actually runs.
  - `docs/architecture.md` and `docs/plugin-authoring.md` carry the current version
    and list `clips` as a feature plugin.
  - The README test count is 2,300+, measured, and the roadmap records clips as
    shipped.
  - `docs/embed-implementation.md` is rewritten against the package as built: the
    three build entries, the real source layout, the async `create()` contract,
    the actual auto-init selectors, measured bundle sizes, and the automated CDN
    and npm release path. The stale data-attribute table now links to
    `packages/embed/README.md`, and the obsolete manual-publishing section is gone.

## 1.11.0

### Minor Changes

- [#88](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/88) [`e2ebd22`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/e2ebd22b3fde1a38e18e81ee8a1aef0afa7e892c) Thanks [@alexhackney](https://github.com/alexhackney)! - Clips: new `@scarlett-player/clips` plugin - viewer-created clips, player side.
  - `createClipsPlugin(config)` adds a `'clip'` control (when `@scarlett-player/ui` is
    present) that opens a two-handle in/out selector anchored above the control bar:
    Pointer Events, touch and keyboard (arrows, Shift, Home/End), ARIA sliders with
    `formatTime` labels, an optional title field with a live counter, and clamp
    feedback that never pushes the other handle. A drag is owned by the pointer
    that started it: a second finger landing on the track is ignored until the
    first lifts.
  - `minDuration` / `maxDuration` / `defaultDuration` / `step` are all host
    configuration (fallbacks 5 / 60 / 30 / 1s), enforced in a pure range model and
    adjustable at runtime via `configure()`; `open()` pre-rolls a selection behind
    the playhead.
  - The selection loops in a preview while the selector is open; dragging a handle
    pauses and scrubs (100ms throttle) and restores play state on release.
  - v1 is VOD-only: the control hides on live and audio, and `open()` errors
    ('live-unsupported') rather than opening. Live/DVR reconciliation and
    wall-clock mapping are designed and deferred to Phase 2.
  - Two submission paths, host picks one: `onCreate(range)` for hosts with their
    own HTTP client, or a built-in `endpoint` POST transport (per-request header
    resolution, `same-origin` credentials by default, and an `AbortController`
    timeout that covers the response body as well as the headers - a stalled body
    fails as a `status: 0` timeout instead of hanging).
    The wire contract is the `ClipRange` object verbatim, camelCase, with a
    `clientRequestId` minted per open session as the idempotency key and no `src`.
    The player never polls; `clip:created` hands the host the server's `result`.
  - Fully headless with `ui: 'none'`: `open` / `setRange` / `setTitle` / `getRange` /
    `commit` / `close` / `configure`, the `clip:opened|changed|created|cancelled|error`
    events, and the `clipSelection` / `clipOpen` / `clipTitle` state keys all work
    with no UI package installed.
  - Peer ranges state what the package actually needs, as audited at 1.10.0:
    `@scarlett-player/clips` requires core `^1.10.0` (the release that added the
    `formatTime` export it imports); its optional ui peer is `^1.9.0`, which added
    the owner-scoped `registerControl`/`unregisterControl` options it registers with.
  - Core: the `defineState` and `StateStore` declaration-merging docblock examples
    now use `clipSelection`, matching the shipped plugin (comment-only).

## 1.10.0

### Minor Changes

- [#86](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/86) [`9b04fc4`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/9b04fc4408821eff0ce3d11cfba6c70784c2a9e8) Thanks [@alexhackney](https://github.com/alexhackney)! - Testing: the browser harness runs on bundled Chromium against local fixtures
  and runs in CI, and an HLS integration suite loads the real hls.js.
  - `scripts/verify-browser.mjs` launches Playwright's bundled Chromium instead
    of requiring a system Google Chrome, which is what kept it out of CI. Every
    scenario now plays the local HLS fixture, and each page hard-blocks
    non-local origins, so a run cannot depend on the demo origin being up - the
    503 that produced the URL-recovery fix above would otherwise have taken the
    harness down with it. Scenario 7 also waits for the control bar to settle
    before measuring, rather than racing the rebuild that follows a late control
    registration.
  - CI installs Chromium, generates the fixture and runs the harness after the
    unit tests. `scripts/hls-fixture.mjs` now reports a missing ffmpeg instead of
    surfacing a raw spawn error.
  - New `packages/plugins/hls/tests/integration.test.ts` imports hls.js itself
    and asserts what the mocks cannot: that the event names and error-detail
    strings the plugin switches on still exist, that `parseHlsError` recovers the
    URL from a fragment error built the way hls.js builds it, and that the
    `MANIFEST_PARSED` and `LEVEL_LOADED` payloads carry the fields `event-map.ts`
    reads - checked against manifests hls.js actually parsed.
  - Two tests that encoded current behaviour were rewritten: analytics'
    `startupTime` assertion no longer passes for `null`, and `seekToLive()` now
    covers the fallback chain a real provider reaches instead of only the mocked
    `getLiveInfo()` branch.

## 1.9.0

### Minor Changes

- [#84](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/84) [`48ffe30`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/48ffe30b5246e478e175ff9790d62f4ff68665e8) Thanks [@alexhackney](https://github.com/alexhackney)! - Accessibility, multi-player safety, casting stability, audio renditions and
  reactive Vue bindings.

  **UI controls and accessibility**
  - Keyboard shortcuts now stand down for modifier chords (Cmd/Ctrl/Alt), for a
    key another handler already consumed (`defaultPrevented`), and for the keys a
    focused widget acts on itself - Space and Enter on a button or menu item, the
    arrows and Home/End on a slider. One ArrowLeft on the progress bar seeks 5s
    again instead of 10s. Letter shortcuts (`f`, `m`, `k`) still work with a
    control focused.
  - Closing the settings menu returns focus to the gear button instead of dropping
    it to `<body>`, so a keyboard viewer is not stranded outside the player.
    Clicking elsewhere still leaves focus where the viewer put it.
  - Touching the control bar or the scrubber restarts the auto-hide timer even
    when a gestures plugin owns taps on the picture, and the bar no longer hides
    while a settings menu, quality menu or overflow tray is open.
  - The error overlay is cleared when a new source loads, and dismissing an error
    brings the big play button back instead of hiding it for the session.
  - `.sp-container` sets `isolation: isolate`, so the player's overlays stay
    inside the player rather than competing with the host page's layers.

  **Multi-player safety**
  - Plugin-contributed controls can be registered against one player
    (`registerControl(id, factory, { owner: api.container })`), and are dropped on
    that player's teardown. `chapters`, `playlist` and `share` now do this, so a
    second player on the page can no longer take over the first one's controls.
  - Shared stylesheets are reference-counted through the new
    `injectSharedStyles()` helper in core, so destroying one player no longer
    strips the styling from the players still mounted (`ui`, `gestures`,
    `chapters`, `share`, `playlist`).

  **Casting**
  - AirPlay re-attaches to the media element after a provider swap instead of
    holding the first one forever, cancels its Remote Playback availability watch
    on teardown, and opens the device picker inside the user's click gesture. The
    switch to native HLS now happens when a device actually connects, so
    cancelling the picker no longer traps the viewer on the native path.
  - The Cast SDK load times out after 10s instead of hanging player
    initialisation, and chains an existing `__onGCastApiAvailable` callback rather
    than clobbering another sender's.

  **Playback**
  - The native provider reports distinct error codes (`MEDIA_NETWORK_ERROR`,
    `MEDIA_DECODE_ERROR`, `SOURCE_LOAD_FAILED`) instead of collapsing everything
    into `PLAYBACK_FAILED`, and treats a "source not supported" error after the
    stream has parsed as a network failure, which is how Safari's native HLS
    reports a mid-stream outage. It also carries a load-session guard, so a
    superseded `load()` settles its promise and cannot fire a stale watchdog.
  - HLS exposes alternate audio renditions: `audioTracks` and `currentAudioTrack`
    state, selection through the `track:audio` event, and an Audio panel in the
    settings menu when a manifest declares more than one.

  **Embed**
  - `initAll()` initialises every player on the page concurrently, and one bad
    embed no longer stops the rest.
  - `startTime` is applied once metadata has loaded, rather than being dropped on
    a cold load.
  - Class names are tokenised on whitespace runs (a double space no longer throws)
    and a video embed with neither height nor aspect ratio falls back to 16:9
    instead of rendering 0px tall.

  **Core reactivity**
  - `effect()` keeps a stack of executing effects, so nested effects and computeds
    restore the enclosing tracking context, and re-collects dependencies on every
    run, so a signal an effect stops reading stops waking it.
  - `EventBus.once()` removes each handler individually before invoking it, so a
    handler registered from inside another once-handler survives the emit.
  - `StateChangeEvent.previousValue` reports the value the key actually held.
  - New: `ScarlettPlayer.subscribeToState()`, the push side of `getState()`.

  **Vue**
  - The player instance is held in a `shallowRef` and `markRaw`'d, removing the
    reactive-proxy overhead and the broken private-field access.
  - `isBuffering` updates when playback buffers instead of being permanently
    false, and a `live` ref is exposed alongside it.
  - Declarations are emitted with `vue-tsc`, so `@scarlett-player/vue` no longer
    ships a `dist/index.d.ts` importing a `.vue` path consumers cannot resolve.
    `publint` runs as part of the package's build.

  **Build guards**
  - Every package now type-checks its tests (`tsconfig.typecheck.json` added to
    `ui`, `audio-ui`, `playlist`, `media-session`, `embed` and `vue`).
  - New `scripts/check-package-types.mjs` compiles a throwaway consumer against
    every package's published declarations, catching a `.d.ts` that exists but
    does not resolve. Wired into CI and the release workflow.

- [#83](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/83) [`9999776`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/9999776062e8e4191a0f542dc4033e8a4a17958c) Thanks [@alexhackney](https://github.com/alexhackney)! - Release v1.9.0

  ### Core
  - Asynchronous `destroy()`: Player destruction now awaits asynchronous plugin teardowns before tearing down the event bus and state manager, and returns a cached promise for concurrent teardown calls.
  - Concurrent and re-entrant plugin initialization: In-flight plugin initialization promises are cached and shared across concurrent callers, with cycle detection preserved.
  - Event contracts: Added `longOutage?: boolean` property to `error:reconnecting` event payload for extended outage notifications.
  - Source loading: Resets live state classification when starting each new source.

  ### HLS Plugin
  - Playback stall watchdog: Added bounded stall watchdog using level target duration that monitors playback progress and synthesizes recoverable errors if playback stalls.
  - Live stream auto-reconnect: Tracks explicit live classification to prevent unclassified or stale live states from bypassing playback checks.
  - Online reconnect guard: Restricts browser online event reconnects to active or in-flight reconnect cycles.
  - Extended outage notifications: Emits `longOutage: true` after prolonged reconnect attempts on live streams.
  - Seekable range fallback: Non-negative clamping for `liveSyncPosition` fallback.

  ### Analytics Plugin
  - Fetch transport: Migrated primary beacon transport to `fetch` with `keepalive: true` to support custom headers (`X-API-Key`).
  - Unload transport fallback: When `navigator.sendBeacon` returns false, falls back to keepalive `fetch`.
  - Query parameter preservation: Constructs unload beacon URL via URL searchParams to cleanly append `api_key`.
  - Unload deduplication: Deduplicates `beforeunload` and `pagehide` invocations via `session.viewEnd`.

  ### Chromecast & Native Providers
  - Chromecast ended detection: Reads `playerState` and `idleReason` from the active media session.
  - Native provider command guard: Suppresses native playback actions while `chromecastActive` is true.
  - Playback event lifecycle: Preserves single `playback:play` emission across core commands and direct element play calls without recursion.

  ### Watermark Plugin
  - Content state handling: Setting text clears previously active image URL, and setting an image clears previously active text.

  ### Vue Integration
  - Stable instance reference: Captures local reference during asynchronous setup and teardown in `ScarlettPlayer.vue`.

  ### UI & Embed
  - Container class management: Preserves host-owned `sp-container` classes during plugin teardown.
  - Seek safety: Non-finite seek position guards preventing unexpected seeks to beginning.
  - Embed release alignment: Deployment documentation aligned with `v${VERSION}` CDN release contracts.

## 1.8.1

### Patch Changes

- [#79](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/79) [`71863ee`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/71863ee8681a29d847da079218a6bfe410f722d1) Thanks [@alexhackney](https://github.com/alexhackney)! - Ensure fetch fallback only attaches apiKey as X-API-Key header when beaconUrl uses HTTPS.

- [#79](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/79) [`71863ee`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/71863ee8681a29d847da079218a6bfe410f722d1) Thanks [@alexhackney](https://github.com/alexhackney)! - Clarify analytics privacy responsibilities for consent, data minimization, and redaction, including viewer IDs in beacon payloads.

- [#79](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/79) [`71863ee`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/71863ee8681a29d847da079218a6bfe410f722d1) Thanks [@alexhackney](https://github.com/alexhackney)! - Peer dependency ranges now name the current major line: `@scarlett-player/core`
  and `@scarlett-player/ui` move from `^1.7.0` to `^1.8.0` in the Vue wrapper and
  in every plugin that had not already been bumped, leaving the whole fixed
  version group asking for one range. Nothing was resolving wrongly before, since
  `^1.7.0` already admits 1.8.0, but the declared floor now matches the version
  these packages are actually built and tested against rather than trailing a
  release behind it.

## 1.8.0

## 1.7.1

### Patch Changes

- [#74](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/74) [`170dba5`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/170dba59110517acdb214099414052c99a2d6ad8) Thanks [@alexhackney](https://github.com/alexhackney)! - Every beacon now carries the real player version, and the plugin requires
  `@scarlett-player/core@^1.7.0`.

  `PLUGIN_VERSION` was the hand-written literal '0.1.0' while the package
  published at 1.7.0 (measured 2026-09-02). It is not only the descriptor's
  `version`: it is the `playerVersion` field stamped on every beacon, so every row
  collected so far records a player version that never matched a release, and no
  analytics query can tell one player build from another. It comes from the
  package's own package.json now: `src/version.ts` reads a `__PKG_VERSION__`
  define set by the new `tsup.config.ts`, with a '0.0.0-dev' fallback for test
  runs. The `build` and `dev` scripts call plain `tsup`, so the entry point,
  formats and `--dts` flag are written down once in the config instead of twice in
  package.json. The move does not change what tsup emits: the md5 of
  `dist/index.d.ts` and `dist/index.d.cts` is unchanged across it (compared
  2026-09-02).

  The `@scarlett-player/core` peer range moves from `^1.0.3` to `^1.7.0`.
  The old ranges were wrong across the workspace, not merely inconsistent: three
  of the packages declaring `^1.0.3` (audio-ui, media-session, ui) call
  `defineState`, which core gained in 1.4.0. Changesets is configured with
  `onlyUpdatePeerDependentsWhenOutOfRange`, so future minors of core will not
  cascade this into a major.

## 1.7.0

## 1.6.0

## 1.5.1

## 1.5.0

## 1.4.0

## 1.3.0

## 1.2.0

## 1.1.1

## 1.1.0

## 1.0.3

### Patch Changes

- Updated dependencies []:
  - @scarlett-player/core@1.0.3

## 1.0.2

### Patch Changes

- Updated dependencies []:
  - @scarlett-player/core@1.0.2

## 1.0.1

### Patch Changes

- Updated dependencies []:
  - @scarlett-player/core@1.0.1

## 1.0.0

### Patch Changes

- Updated dependencies [[`96bbb45`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/96bbb45881c45f2a183d1a56337bab1e47648ba7)]:
  - @scarlett-player/core@1.0.0

## 0.5.3

### Patch Changes

- Bug fixes, stability improvements, and live DVR wiring

  **Bug Fixes:**
  - Fix MIME type detection for URLs with query params/fragments (e.g., `video.m3u8?token=abc`)
  - Fix spinner stuck on screen - `playing` event handler now clears `waiting` and `buffering` states
  - Fix `setPlaybackRate()` accepting invalid values - now clamped to 0.0625-16 range
  - Fix `setQuality()` accepting out-of-bounds indices - now validates against available quality levels
  - Fix analytics memory leak - cap `errors` array at 100 and `bitrateHistory` at 500 entries for long sessions
  - Fix HLS error test expecting `logger.warn` for fatal errors (should be `logger.error`)
  - Fix demo page crash when `getState` called before player initialization

  **Live DVR:**
  - Wire up `seekableRange`, `liveEdge`, and `liveLatency` state in HLS plugin - existing UI controls (LiveIndicator, ProgressBar DVR, TimeDisplay, SkipButton) now receive live stream data

  **Dependencies:**
  - Remove unused `hls.js` dependency from `@scarlett-player/core`
  - Align `hls.js` versions: embed and HLS plugin dev dep updated to `^1.6.0`, peer dep to `^1.5.0`

  **Docs:**
  - Update README roadmap - mark captions and mobile gestures as planned (Sprint 1), add Sprint 2/3 items
  - Update CHANGELOG with entries for versions 0.3.0 through 0.5.2
  - Update package version table to 0.5.2

- Updated dependencies []:
  - @scarlett-player/core@0.5.3

## 0.5.2

### Patch Changes

- [#30](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/30) [`42b224b`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/42b224b65270277e28097af5d31f69a3c24ab471) Thanks [@alexhackney](https://github.com/alexhackney)! - Stability, accessibility, and test coverage improvements

  **Bug Fixes:**
  - Fix memory leak in effect system - unsubscribe now properly removes effects from all signal subscriber sets
  - Fix analytics avgBitrate calculation - was dividing by total watch time (including paused), now uses actual playback time span
  - Fix race condition in load() - concurrent load calls no longer cause undefined behavior; stale loads are discarded
  - Add stall detection to native provider - handles `stalled`, `suspend`, and `abort` media events

  **Accessibility (WCAG):**
  - Add keyboard navigation to SettingsMenu (Arrow Up/Down, Enter/Space, Escape, focus trap)
  - Add 44x44px minimum touch targets to all button controls (WCAG 2.5.5)
  - Add descriptive ARIA labels to LiveIndicator (not just color-dependent)
  - Add aria-valuetext to VolumeControl and default ARIA values to ProgressBar
  - Add comprehensive ARIA labels to all Audio UI interactive elements

  **Test Coverage:**
  - Add 105 new tests for UI controls (ProgressBar, VolumeControl, SettingsMenu, TimeDisplay, LiveIndicator, ErrorOverlay)
  - Total test count: 1,214 (up from 1,109)

- Updated dependencies [[`42b224b`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/42b224b65270277e28097af5d31f69a3c24ab471)]:
  - @scarlett-player/core@0.5.2

## 0.5.1

### Patch Changes

- Updated dependencies [[`4ddc188`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/4ddc18809b81f98133cfe816a857d6f2b5916c59)]:
  - @scarlett-player/core@0.5.1

## 0.5.0

### Patch Changes

- Updated dependencies [[`0eeb5c1`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/0eeb5c19777298371490cfad60bca4ef9b4c8734)]:
  - @scarlett-player/core@0.5.0
