# @scarlett-player/hls

## 1.29.0

## 1.28.3

### Patch Changes

- [#152](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/152) [`06905dd`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/06905dd3ee9e3d810bb7c5919db4985721921181) Thanks [@alexhackney](https://github.com/alexhackney)! - A playback resume refused after a reload now rechecks load and element ownership around its synchronous state writes, so a listener that starts a replacement load or destroys the plugin mid-refusal is no longer overwritten by stale state or left with a pause-release timer armed for the abandoned resume.

- [#152](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/152) [`06905dd`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/06905dd3ee9e3d810bb7c5919db4985721921181) Thanks [@alexhackney](https://github.com/alexhackney)! - An HLS manifest parse superseded mid-flight — a listener of the source write starts a replacement load, or the media-type write changes the media during processing — now rechecks load and element ownership around its state writes and the media:loaded emit, so the abandoned load no longer writes stale state or emits events for the replacement's source. A load replaced by a listener of the qualities write also no longer emits its quality:levels.

## 1.28.2

### Patch Changes

- [#149](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/149) [`25377ac`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/25377ac5b01a938f5cb6a004f5d744a513b436c0) Thanks [@alexhackney](https://github.com/alexhackney)! - A long pause on native HLS no longer turns off the captions a viewer chose, and players sharing saved caption styles no longer overwrite each other's choices.

- [#149](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/149) [`25377ac`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/25377ac5b01a938f5cb6a004f5d744a513b436c0) Thanks [@alexhackney](https://github.com/alexhackney)! - Fix iOS Safari and live/VOD stall recovery loops, post-reload play() state desyncs, stall-exhaustion attempt telemetry, and native live watchdog follow-ups.

## 1.28.1

## 1.28.0

### Minor Changes

- [#146](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/146) [`ce35f99`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/ce35f993de840f3523b3437ebea102a460eb5f86) Thanks [@alexhackney](https://github.com/alexhackney)! - On iOS and other native-HLS browsers, `autoStartLoad: false` now loads nothing until the viewer presses Play, an optional `nativePauseReleaseMs` stops a paused live stream from downloading, and a stalled native live stream is nudged to the live edge after 4 seconds; pausing no longer resets stall detection.

## 1.27.1

### Patch Changes

- [#144](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/144) [`3881dc4`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/3881dc474c45bf96a14b49b8a1deab66c5757d46) Thanks [@alexhackney](https://github.com/alexhackney)! - The hls.js library load is retried once after a short delay on a failed download; this is best-effort, as some browsers cache a failed import and will not refetch.

- [#144](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/144) [`3881dc4`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/3881dc474c45bf96a14b49b8a1deab66c5757d46) Thanks [@alexhackney](https://github.com/alexhackney)! - Native HLS live streams now report `live: false` once the stream ends, as hls.js does, and a reloaded native VOD is no longer marked live by a NaN duration.

- [#144](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/144) [`3881dc4`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/3881dc474c45bf96a14b49b8a1deab66c5757d46) Thanks [@alexhackney](https://github.com/alexhackney)! - On iOS/Safari, the first failed reload of an outage (auto-reconnect, error recovery or the AirPlay switch reload) is still reported as a `source` media error tagged `reconnecting` with its attempt number, while repeat failures are only logged instead of raising a "Media source not supported" warning per attempt, and a suspended page is no longer mistaken for a playback stall.

## 1.27.0

### Minor Changes

- [#143](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/143) [`2da2572`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/2da2572cb432f69b82c378e2ad1a5058ceb7867a) Thanks [@alexhackney](https://github.com/alexhackney)! - A playback stall that outlasts the new `stallTimeoutMs` (default 120 s, 0 disables) now ends in a fatal error with `detail.stalled: true` instead of rebuffering silently, a seek that never ends (no segment arriving) now counts as a stall, and the stall watchdog no longer fires while the tab is hidden or the browser is offline.

### Patch Changes

- [#143](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/143) [`2da2572`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/2da2572cb432f69b82c378e2ad1a5058ceb7867a) Thanks [@alexhackney](https://github.com/alexhackney)! - Emit `playback:blocked` when the browser refuses autoplay, log other play failures as warnings, and log refused resumes instead of swallowing them.

## 1.26.0

### Patch Changes

- [#142](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/142) [`70b170c`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/70b170c34728dd069cfcb4b3467f2ad264ec4d3b) Thanks [@alexhackney](https://github.com/alexhackney)! - An iOS element error that only reports the page releasing the video's source (code 4, no source on the element) is no longer recorded as a playback warning, so viewers leaving a page stop adding bursts of "Media source not supported" warnings to analytics.

- [#142](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/142) [`70b170c`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/70b170c34728dd069cfcb4b3467f2ad264ec4d3b) Thanks [@alexhackney](https://github.com/alexhackney)! - `sanitizeUrl` now also redacts token-looking path segments (long hex, or `<expiry>_<nonce>_<sig>`) as `:redacted`, so path-signed CDN URLs no longer leak into logs and error details.

## 1.25.0

### Minor Changes

- [#141](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/141) [`b1eaa79`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/b1eaa798118f9ea4164d99414f2cc569af998e8a) Thanks [@alexhackney](https://github.com/alexhackney)! - A load that times out (`loadTimeoutMs`) now hands off to auto-reconnect instead of ending in a dead-end error, even before the stream is known to be live, and both playback paths report it as `Video took too long to load (network timeout)` with `detail.timedOut`. The viewer's muted and volume settings are applied after every reconnect.

- [#141](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/141) [`b1eaa79`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/b1eaa798118f9ea4164d99414f2cc569af998e8a) Thanks [@alexhackney](https://github.com/alexhackney)! - Replay restarts a finished stream at the start of its window instead of position 0 (on hls.js, the playlist's real start, which the HLS provider now reports through `getPlaylistStart()`), and reloads a live stream that stopped without ending so it rejoins the live edge.

### Patch Changes

- [#141](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/141) [`b1eaa79`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/b1eaa798118f9ea4164d99414f2cc569af998e8a) Thanks [@alexhackney](https://github.com/alexhackney)! - A load in progress is no longer reported as a fatal error when an AirPlay switch hands it between native HLS and hls.js; it now finishes on the new pipeline.

- [#141](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/141) [`b1eaa79`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/b1eaa798118f9ea4164d99414f2cc569af998e8a) Thanks [@alexhackney](https://github.com/alexhackney)! - Leaving fullscreen on iPhone no longer resumes a video the viewer paused; only leaving picture-in-picture does.

## 1.24.0

### Patch Changes

- [#140](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/140) [`78343b4`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/78343b49d9e6787c6d3795c1db40ab8ede8c8d6a) Thanks [@alexhackney](https://github.com/alexhackney)! - hls.js mux errors now get the same retries and live auto-reconnect as media errors instead of failing at once. The media retry budget now refills only once a fragment is buffered, not merely downloaded, and a terminal error cancels any recovery still waiting to run.

## 1.23.0

### Minor Changes

- [#137](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/137) [`74e81b9`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/74e81b9ec3f79164313e649dad902d4cd9dfd269) Thanks [@alexhackney](https://github.com/alexhackney)! - Add synchronous, typed, and bounded diagnostics troubleshooting snapshots and provider contributions

## 1.22.0

### Patch Changes

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - Video element errors now include the element's `networkState` and `readyState` in `detail`, and name codes 4 ("Media source not supported") and 2 ("Media network error") when the browser gives no message.

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - Native HLS (Safari/iOS) live streams now resume at the live edge after a reconnect or error recovery, instead of at the start of a long DVR window.

- [#135](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/135) [`8af72af`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/8af72af75a4cefed37cefa0e17404a033053656d) Thanks [@alexhackney](https://github.com/alexhackney)! - A fatal `error` that auto-reconnect will recover from now carries `detail.reconnecting: true`, so listeners can tell it from a terminal failure; the event and its order are otherwise unchanged.

## 1.21.0

### Patch Changes

- [#133](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/133) [`90dede3`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/90dede3d9d5382bd3bac16fc54af9c7be92df6e2) Thanks [@alexhackney](https://github.com/alexhackney)! - Live streams no longer stall when scrubbed to the very end: a seek on live now stops at the live sync position (a safe distance behind the live edge), so dragging the progress bar to the end lands at live and keeps playing. On native Safari playback, a live seek no longer jumps to 0 when the stream reports no duration. VOD seeking is unchanged.

## 1.20.0

### Minor Changes

- [#131](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/131) [`c0843ea`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/c0843ea3bb237eb25817c609823f5df4df6bbf85) Thanks [@alexhackney](https://github.com/alexhackney)! - Preserve Safari native MediaError codes in playback errors for diagnostics and analytics.

- [#131](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/131) [`c0843ea`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/c0843ea3bb237eb25817c609823f5df4df6bbf85) Thanks [@alexhackney](https://github.com/alexhackney)! - Expose typed segment request measurements from hls.js for successful fragments and non-fatal load failures.

### Patch Changes

- [#131](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/131) [`c0843ea`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/c0843ea3bb237eb25817c609823f5df4df6bbf85) Thanks [@alexhackney](https://github.com/alexhackney)! - Report measurable failed HLS fragment requests when hls.js leaves the load end time unset.

## 1.19.3

### Patch Changes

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

## 1.19.2

### Patch Changes

- [#127](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/127) [`22ca150`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/22ca150490173f2be4237f83325d9d3839aa122c) Thanks [@alexhackney](https://github.com/alexhackney)! - Fix the playback stall watchdog re-checking every ~15ms instead of every ~15s while playing. The target duration it re-arms on was computed in seconds but handed to `setTimeout` unconverted, so the interval cap of 30000 never applied and the watchdog spun continuously instead of polling on a sane cadence; stall detection itself (which compares against a millisecond threshold) was unaffected and still worked.

## 1.19.1

## 1.19.0

## 1.18.0

### Patch Changes

- [#121](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/121) [`b29d9ba`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/b29d9ba2a378fc94601b0166bfec54aa87c15c85) Thanks [@alexhackney](https://github.com/alexhackney)! - Native HLS (Safari, iOS) now retries the first load. A media element error before `loadedmetadata` used to fail the load at once, and core reported it as `SOURCE_LOAD_FAILED` without the `MediaError` code. The first load now spends `maxNetworkRetries` / `maxMediaRetries` with the usual backoff (`MEDIA_ERR_DECODE` on the media budget, every other code, including `MEDIA_ERR_SRC_NOT_SUPPORTED`, on the network budget). `loadTimeoutMs` remains one ceiling over the whole load. A load that fails for good, or times out, emits a structured fatal `error` (`MEDIA_NETWORK_ERROR` or `MEDIA_DECODE_ERROR`) whose `detail` adds `mediaErrorCode`, `mediaErrorMessage` and, for a timeout, `timedOut`. Set `maxNetworkRetries: 0` to keep failing on the first error.

## 1.17.0

### Patch Changes

- [#119](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/119) [`05f70e1`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/05f70e1a9e0fd393d7f3f1fec8035f7584d59e83) Thanks [@alexhackney](https://github.com/alexhackney)! - Fix the HLS provider's `quality:change` payload: `quality` is now the level id (`level-<index>`, or `'auto'` when no level is known), the form core emits for a manual selection and the `qualities` state uses, instead of the display label (`'720p'`). Analytics matches the event against `qualities[].id`, so before this fix automatic hls.js level switches were counted in `qualityChanges` but never reached `bitrateHistory`, `avgBitrate` or `maxBitrate` and sent no `qualityChange` beacon. The label is still available on the `currentQuality` state. (SCAR-HLS-3)

## 1.16.3

### Patch Changes

- [#117](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/117) [`f55b02a`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/f55b02a6137450219694ee96ae35edf2168002e7) Thanks [@alexhackney](https://github.com/alexhackney)! - Playlist auto-advance starts the next track again when the viewer was playing. The `playback:ended` handler read the `paused` state key, which the media element had already set to true (it fires `pause` before `ended`), so every advance loaded the next track paused. The plugin now tracks whether the current source actually played, ignores the element's end-of-media pause, and forgets the answer when the source changes.

  `load()` takes an optional `{ autoplay }` override, and the `media:load-request` handler passes the request's flag through it. A request carrying `autoplay: false` now stays paused on a player constructed with `autoplay: true`, and a request carrying `autoplay: true` no longer calls `play()` twice.

  The big play button returns for a source that loads and sits paused after something has already played (a paused playlist advance, a second `load()`). It latched on the first `playing` for the whole session; it now resets when the source changes, and stays hidden while a `play()` is in flight.

  The AirPlay plugin no longer reads or writes player state after `destroy()`. A provider switch that settled after teardown read `airplayActive` from the destroyed StateManager and surfaced as an unhandled rejection (Sentry TSP-WEB-2HT); `isActive()` and `isAvailable()` now answer false after destroy instead of throwing.

  The Chromecast plugin gets the same guard: its SDK listeners and `isAvailable()` / `isConnected()` no longer read player state after `destroy()`, the two getters answer false instead of throwing, and a Cast SDK that finishes loading after the player was destroyed installs no listeners.

  The UI no longer calls `Element.replaceChildren()`, which is Chrome 86 / Safari 14 and missing on LG NetCast TVs (Sentry TSP-WEB-2JN) while the documented floor is Chrome 80.

  The HLS provider claims every `.m3u8` source and, in a browser with neither hls.js (MSE) nor native HLS, fails `load()` with `SOURCE_NOT_SUPPORTED`, the support probes summarised in the error message and in full under `context.probes`, instead of the undiagnosable `PROVIDER_NOT_FOUND` (Sentry TSP-WEB-2JP). The native-HLS probe also accepts `application/x-mpegURL`.

## 1.16.2

## 1.16.1

### Patch Changes

- [#112](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/112) [`705f8ec`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/705f8eccf08bd97dea716d7d521408dbf6316d15) Thanks [@alexhackney](https://github.com/alexhackney)! - Each package README now links the documentation site (scarlettplayer.com/documentation/) and the Markdown published for AI coding agents: llms.txt, an index of the guides and packages, and llms-full.txt, every guide in one file. Documentation only; no code changes.

## 1.16.0

### Patch Changes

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

- [#86](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/86) [`9b04fc4`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/9b04fc4408821eff0ce3d11cfba6c70784c2a9e8) Thanks [@alexhackney](https://github.com/alexhackney)! - HLS: recover the request URL from fragment and key load errors so error
  diagnostics and logs carry the failing segment and its HTTP status.

  `parseHlsError` read only `data.url`, which hls.js sets on playlist errors and
  never sets on a fragment or key load failure - it carries the URL on
  `data.frag.url` and `data.response.url` instead. So the diagnostic block on
  fatal errors, which exists because the 2026-08-29 origin outage could not be
  diagnosed without a status and a URL, has never carried a URL for exactly the
  error class an origin outage produces. The URL is now read from whichever field
  the originating error type populated, and both log sites report the HTTP status
  that was already being parsed and thrown away.

- [#86](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/86) [`9b04fc4`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/9b04fc4408821eff0ce3d11cfba6c70784c2a9e8) Thanks [@alexhackney](https://github.com/alexhackney)! - Playlist: validate persisted state, respect caller tracks, stop double-arming
  auto-advance and carry an explicit autoplay intent. Chapters: load `config.src`
  once a media element exists. Gestures: follow `mediaType` changes. HLS: remove
  the unused `shouldPreferNativeHLS` helper.

  **Playlist**
  - Restored state is validated. Storage is untrusted input - another tab, an
    older release, a hand-edited key - and a non-array `tracks`, entries without a
    `src`, an out-of-range `currentIndex` or an unknown `repeat` mode were all
    restored as-is.
  - A caller that supplied `config.tracks` now keeps them. Storage silently
    overrode them, so two players sharing a `persistKey` could replace each
    other's list.
  - Auto-advance clears a pending timer before arming the next one. Two `ended`
    events inside `advanceDelay` armed two timers and loaded the track twice.
  - `setCurrentTrack` takes an explicit `{ autoplay }`. Auto-advance passes
    whether playback was actually running, so a paused playlist no longer starts
    playing on its own; manual selection still passes `true`.

  **Chapters**

  `config.src` was attached during `init()`, and the WebVTT loader returns a no-op
  cleanup and never retries when the container has no media element yet. A
  provider that had not attached its element lost its chapters permanently. The
  attach is now retried on `media:loadedmetadata`, and is idempotent.

  **Gestures**

  `mediaType` was sampled once during `init()`, where it still defaults to
  `'unknown'`, so an audio source that loaded a moment later kept a tap surface
  over an audio player. The surface is now built and torn down as `mediaType`
  changes, and `ownsTapInteraction()` follows the surface rather than the enabled
  flag.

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

- [#86](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/86) [`9b04fc4`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/9b04fc4408821eff0ce3d11cfba6c70784c2a9e8) Thanks [@alexhackney](https://github.com/alexhackney)! - UI: the progress tooltip returns after a mouse leave, a leaked keydown listener
  is removed, `--sp-*` is no longer declared on `:root`, and a window-resize
  fallback covers viewports without `ResizeObserver`. Audio UI: keyboard support
  on the progress and volume sliders, and no more per-tick `innerHTML` rewrites.

  **UI**
  - `ProgressBar` set `tooltip.style.opacity = '0'` on mouse leave and touch end.
    An inline style outranks the stylesheet's hover rule, so the tooltip never
    came back on a later hover. The inline value is now cleared instead.
  - `ProgressBar.destroy()` removes its `keydown` listener, which was the only
    one it left attached.
  - The stylesheet no longer declares `--sp-accent`, `--sp-color`, `--sp-bg`,
    `--sp-control-height` and `--sp-icon-size` on `:root`, which wrote five names
    into the host document. Defaults live at the use sites as `var()` fallbacks,
    so a host theming through its own `:root` keeps working and `setTheme()`
    still wins on the container.
  - Where `ResizeObserver` is unavailable the bar refits on a debounced window
    resize. It was previously fitted at init and on control changes and never
    again.

  **Audio UI**
  - The progress bar and volume slider respond to arrow keys, Home and End. Both
    already carried `role="slider"` and `tabindex="0"`, so a keyboard viewer
    could focus them and had nothing to press.
  - Button icons are only rewritten when they change. `updateUI()` runs on every
    `currentTime` tick and each `innerHTML` write reparsed the SVG.

  **Shared code**

  `formatTime`/`formatLiveTime` and the SVG paths both UI packages draw now live
  in `@scarlett-player/core`, which is already a peer dependency of both. `ui`
  re-exports the formatters, so its public surface is unchanged.
  `@scarlett-player/hls`'s `sanitizeUrl` re-exports core's implementation rather
  than duplicating it; it remains exported from both HLS entries.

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

### Patch Changes

- [#84](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/84) [`48ffe30`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/48ffe30b5246e478e175ff9790d62f4ff68665e8) Thanks [@alexhackney](https://github.com/alexhackney)! - Review fixes: AirPlay provider switches survive a disconnect mid-switch.

  **HLS**
  - `switchToNative()` and `switchToHlsJs()` restore the source identity after
    their `cleanup()`. Neither reload path re-sets `currentSrc`, so every provider
    switch left it null: the switch back that AirPlay asks for on disconnect
    bailed with 'No source loaded' and stranded the viewer on native HLS, and
    auto-reconnect stayed disabled for the rest of the session.
  - Both switches now cancel a pending auto-reconnect before tearing the old
    pipeline down. `cleanup()` leaves the reconnect timer armed, so a reconnect
    scheduled by the failure that preceded an AirPlay switch fired into the
    pipeline that replaced it, destroying a healthy player and seeking it back
    to the position captured before the switch.

  **AirPlay**
  - Connect and disconnect now run through one `syncProviderToAirPlay()` that
    serialises provider switches and re-checks the connection state once the
    switch settles. A viewer who disconnected while the switch to native was
    still loading was dropped twice over: the provider had not flipped to native
    yet, so the disconnect branch saw hls.js and did nothing, and the switch then
    landed on native with no device attached.

- [#84](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/84) [`48ffe30`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/48ffe30b5246e478e175ff9790d62f4ff68665e8) Thanks [@alexhackney](https://github.com/alexhackney)! - Review fixes: control-registration scoping, plugin teardown and reactive
  context correctness.

  **Core**
  - `setCurrentEffect()` now replaces the innermost tracking frame instead of
    pushing a new one. The documented save/restore idiom
    (`const prev = getCurrentEffect(); setCurrentEffect(x); setCurrentEffect(prev)`)
    grew the effect stack by a frame on every restore, so the enclosing
    `effect()`'s own unwind landed on `x` rather than clearing the context.
  - `StateManager` dispatches change events over a snapshot of its subscribers. A
    subscriber that unsubscribed and resubscribed while handling an event was
    re-added mid-iteration and notified twice for one change.
  - `injectSharedStyles()` holds the element it claimed rather than resolving the
    id again at release time. A host that swapped the sheet for its own `<style>`
    under the same id had the replacement deleted by a release that never owned
    it.

  **Control registration (chapters, playlist, share)**
  - Teardown unregisters only the ids the plugin registered.
    `unregisterControlsFor(owner)` dropped every control scoped to the player's
    container, so destroying one plugin also unregistered the controls its
    neighbours had registered against the same container.
  - The runtime `import('@scarlett-player/ui')` is guarded by an init generation.
    A resolve that landed after `destroy()` registered a control wired to a
    torn-down instance, and overwrote a later lifecycle's registration.

  **UI**
  - `QualityMenu` closes itself when the rendition list empties. The control bar's
    auto-hide waits on `isMenuOpen()`, so a menu left open behind the now hidden
    control kept the bar on screen for the rest of the session.
  - Every handler that changes the error overlay's visibility (`error`,
    `error:reconnecting`, `error:recovered`, `media:loaded`) now schedules a
    render. The big play button reads the overlay's visibility rather than state,
    and `media:loaded` carries no state write to drive one, so the button stayed
    hidden over a freshly loaded source.

  **HLS**
  - Tearing down the event handlers clears `audioTracks` and `currentAudioTrack`.
    Neither was reset on a source switch, and the native provider clears
    `qualities` but has never touched these, so the previous stream's audio menu
    survived into the next one.
  - `audioTrackIndex()` requires the whole id to match the canonical `audio-N`
    form. Stripping the prefix and calling `parseInt` accepted `audio-2invalid`
    and `audio-02` as rendition 2.

  **Chromecast**
  - `resetCastLoader()` rejects the in-flight load instead of muting it. Callers
    holding the promise from `loadCastSDK()` were left awaiting one that nothing
    would ever settle.

  **AirPlay**
  - `destroy()` always detaches from the video element. Gating it on
    `isAirPlaySupported()` leaked the listeners whenever support was reported
    differently at teardown than at init.

## 1.8.1

### Patch Changes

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

- [#74](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/74) [`170dba5`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/170dba59110517acdb214099414052c99a2d6ad8) Thanks [@alexhackney](https://github.com/alexhackney)! - Reports its real version, and requires `@scarlett-player/core@^1.7.0`.

  The descriptor's `version` was the hand-written literal '1.0.0' while the
  package published at 1.7.0, so anything that read a version off the plugin
  reported a number that had not been true since the descriptor was written
  (measured 2026-09-02). It comes from the package's own package.json now:
  `src/version.ts` reads a `__PKG_VERSION__` define set by the new
  `tsup.config.ts`, with a '0.0.0-dev' fallback for test runs. The value is set in
  `src/create-hls-plugin.ts`, the one factory both entries wrap, so the full and
  light builds cannot report different versions. The `build` and `dev` scripts
  call plain `tsup`, so the two entry points, the formats and the `--dts` flag are
  written down once in the config instead of twice in package.json. The move does
  not change what tsup emits: the md5 of `dist/index.d.ts`, `dist/index.d.cts`,
  `dist/light.d.ts` and `dist/light.d.cts` is unchanged across it (compared
  2026-09-02).

  The `@scarlett-player/core` peer range moves from `^1.0.3` to `^1.7.0`.
  The old ranges were wrong across the workspace, not merely inconsistent: three
  of the packages declaring `^1.0.3` (audio-ui, media-session, ui) call
  `defineState`, which core gained in 1.4.0. Changesets is configured with
  `onlyUpdatePeerDependentsWhenOutOfRange`, so future minors of core will not
  cascade this into a major. The `hls.js` peer floor moves to `^1.6.0` in the same release (see the separate entry).

  The `@example` docblock shows `createPlayer()`. The `new ScarlettPlayer(...)`
  shape it used to show left the player with a provider and nothing else before
  core 1.7.1, so anyone copying the example got no controls and no working
  "Try Again".

- [#74](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/74) [`170dba5`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/170dba59110517acdb214099414052c99a2d6ad8) Thanks [@alexhackney](https://github.com/alexhackney)! - Applies the poster on every load, and when it changes.

  The provider set `video.poster` once, when it created the element, and never
  again. The attribute survives an `src` change, so a playlist moving from a
  copyright pre-roll to the feature kept showing the pre-roll's frame over the
  gap, and `setPoster()` plus the Vue `poster` prop did nothing. One
  `applyPoster()` now serves element creation, the top of `loadSource()` and a
  `subscribeToState()` subscription released through `api.onDestroy()`; an empty
  poster clears the attribute.

  First tests to assert `video.poster` on this provider at all.

- [#74](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/74) [`170dba5`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/170dba59110517acdb214099414052c99a2d6ad8) Thanks [@alexhackney](https://github.com/alexhackney)! - Clears the `ended` state key when playback leaves the end of the media.

  The `ended` handler set the key true and nothing in the provider ever set it
  back: the only writer that cleared it was core's `load()`. After one replay it
  stayed true for the rest of the session while `HTMLMediaElement.ended` was
  false, so the control bar's play button kept the Replay glyph over playing
  video (the reason `@scarlett-player/ui`'s big play button reads `video.ended`
  instead of the key).

  The `play`, `playing` and `seeking` handlers now mirror the element's own flag
  back onto the key, which covers the three ways the position can leave the end:
  `play()` rewinds an ended element before firing `play`, the first frame fires
  `playing`, and a paused viewer scrubbing back from the end fires neither. The
  element is asked rather than assumed, so a seek that lands on the end leaves
  the key set; writing it true stays the `ended` handler's job.

- [#74](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/74) [`170dba5`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/170dba59110517acdb214099414052c99a2d6ad8) Thanks [@alexhackney](https://github.com/alexhackney)! - Raises the `hls.js` peer floor to `^1.6.0`, and keeps `playbackState` honest
  after a scrub away from the end.

  The `hls.js` peer range was `^1.5.0` while the devDependency, the lockfile
  (1.6.15) and every test in this package have been on 1.6 for the whole 1.7.x
  line, and `@scarlett-player/embed` depends on `^1.6.0`. The floor now names the
  version the plugin is actually built and tested against, so an installer
  resolving 1.5 no longer looks supported.

  `playbackState` used to stay at `'ended'` after a paused viewer scrubbed back
  from the end: the `ended` handler wrote it and only `playing`, `pause` and
  core's `load()` ever wrote it again. The handlers that clear the `ended` key
  now re-derive `playbackState` from the element in the same breath, `'paused'`
  or `'playing'` from `video.paused`. Both writes are gated on the key having
  been set, so an ordinary mid-video seek restates neither. This is the same
  disagreement between the element and the state key that the `ended` key itself
  was fixed for in this release, and it is now fixed identically in
  `@scarlett-player/native`, so the two providers write the key in one shape.

## 1.7.0

### Minor Changes

- [#72](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/72) [`2194db7`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/2194db7037aec7456475d7f9da0fc4a0fb1facb0) Thanks [@alexhackney](https://github.com/alexhackney)! - Core lifecycle and error telemetry hardening.

  **Core**
  - `ScarlettPlayer.destroy()` now bumps the load generation, so a destroy during an in-flight `load()` self-cancels the continuation instead of reading a torn-down state manager. Destroying a player mid-load (navigation, SPA unmount, a consumer rebuilding the player) no longer crashes.
  - The `error:retry` and `media:load-request` handlers re-check `destroyed` after their awaits. Both are unawaited async closures, so a throw there previously escaped as an unhandled rejection.
  - `StateManager` reads after `destroy()` now throw `[StateManager] Manager is destroyed (reading '<key>')` instead of the misleading `Unknown state key` message, which reported a typo-class error for a lifecycle-class problem. A genuine typo still fails with the unknown-key message.
  - `PlayerError` gains an optional `detail` block (new exported `PlayerErrorDetail` type) for provider diagnostics.

  **HLS**
  - The native (Safari/iOS) path now has the same retry budgets as the hls.js path. A media element error is retried up to `maxMediaRetries` (media) or `maxNetworkRetries` (network) by reloading the source and restoring position, instead of the first error being declared fatal. Both budgets reset once playback is flowing again. Exhausting a budget emits the same "(max retries exceeded)" fatal error as the hls.js branch.
  - Fatal errors carry a `detail` block: `type`, `retriesExhausted`, `attempts`, plus `httpStatus` and a sanitized `url` for network failures. The new exported `sanitizeUrl()` helper strips the query string and fragment, so signed-URL tokens never reach a consumer's telemetry.
  - `error:reconnecting` gains optional `elapsedMs` and `windowMs` so a UI can show progress toward giving up (reconnect is capped by a time window, not an attempt count). `error:recovered` can now carry `{ attempt, elapsedMs }`. Both are additive and neither compile-breaks a third-party provider: the new `error:reconnecting` fields are optional, and `error:recovered` is a union with its previous `void` payload, so existing emitters keep working. `attempt` and `delayMs` keep their names and meanings. A consumer reading the `error:recovered` fields narrows first (`if (payload) ...`).
  - Reconnect-window exhaustion is no longer silent. It used to log a warning and return, emitting nothing, so a consumer that showed "Reconnecting..." had no signal to ever take it down and an outage longer than the window left a permanent spinner. Exhaustion now emits a new `error:reconnect-exhausted` event (`{ attempts, elapsedMs, windowMs }`) followed by a final fatal `error` carrying `detail.reconnectExhausted`. A reconnect cycle is now guaranteed to end in exactly one of `error:recovered` or `error:reconnect-exhausted`; the ordering guarantee is documented in the event map TSDoc.

  **UI**
  - The error overlay drops its reconnecting presentation and restores Try Again when a reconnect cycle ends in exhaustion, via the terminal fatal error the HLS plugin now emits.

## 1.6.0

## 1.5.1

## 1.5.0

## 1.4.0

## 1.3.0

## 1.2.0

### Minor Changes

- [#55](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/55) [`2828556`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/2828556b09bd2cc2e9c62d7f8e74ce325984c34c) Thanks [@alexhackney](https://github.com/alexhackney)! - Playback fault absorption for the watch-page cutover. The HLS plugin now has a unified pipeline teardown with a load-session guard, so a superseded load, watchdog, retry timer, or reconnect attempt can never fire into the current session or leave a load promise hanging. MSE append and quota failures are classified as their own recoverable error codes (MEDIA_APPEND_ERROR, MEDIA_BUFFER_FULL) and still ride the media-recovery and auto-reconnect path. Live playlist refreshes are validated before parsing: an error page, master-only response, or empty document becomes a normal bounded network retry (PLAYLIST_INVALID when exhausted) instead of being indexed blindly, and playback continues on the previous playlist during retries. The light build now shares the full build's machinery (auto-reconnect, load watchdog, structured error codes, playlist validation) through one factory instead of drifting behind it. Core gains ErrorHandler.record() for advisory errors and records media element errors in history without flipping the player's error state.

## 1.1.1

## 1.1.0

### Minor Changes

- [#46](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/46) [`29c560d`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/29c560d3a199acb598f99ff1226b7c602775839f) Thanks [@alexhackney](https://github.com/alexhackney)! - Make failure handling viewer-friendly: no silent hangs, self-healing reconnects, accurate error messages, and a Try Again that actually recovers.

  **No more permanent spinners.** Manifest-phase network errors (404/403, expired token, origin down) previously died silently after one recovery attempt because `startLoad()` cannot retry a manifest that never parsed, leaving `player.init()` pending forever. Manifest errors now retry with `loadSource()`, and a load watchdog (`loadTimeoutMs`, default 30s) guarantees every load attempt terminates with a real error.

  **Self-healing playback.** After a fatal network/media error mid-playback, the HLS provider now auto-reconnects with capped exponential backoff (configurable via `autoReconnect`, `reconnectBaseDelayMs`, `reconnectMaxDelayMs`, `reconnectWindowMs`), reconnects immediately when the browser comes back online, restores the viewer's VOD position from the moment of failure, and rejoins live streams at the live edge. The overlay shows "Connection lost. Reconnecting..." while working and hides itself on recovery. Retry budgets also reset once media flows again, so transient blips spread across a long live event no longer permanently consume them.

  **Accurate error messages.** Fatal HLS errors now carry structured codes (`MEDIA_NETWORK_ERROR`, `MEDIA_DECODE_ERROR`, `PLAYBACK_FAILED`) and the overlay maps codes before falling back to prose matching, so a network outage shows the connection message instead of "Something went wrong." The `error` state key is now populated from every error event (and cleared on successful load); it was previously declared but never written. New events: `error:reconnecting` and `error:recovered`.

  **Try Again fixed.** The overlay's retry now emits `error:retry`, which the core handles by reloading through the provider path and restoring position (live streams rejoin the live edge). It previously wrote the raw manifest URL onto the MSE-backed video element and reset playback to 0.

  Native HLS (Safari) fatal video errors are now surfaced as structured player errors instead of failing silently, and the native provider gained the same load watchdog.

## 1.0.3

### Patch Changes

- [#43](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/43) [`5125447`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/5125447248d1c6579db18f5d64585016e02a26a9) Thanks [@alexhackney](https://github.com/alexhackney)! - Reject the pending load() promise when HLS error recovery is exhausted (network/media retries spent, error storm, or unrecoverable fatal error) instead of leaving it pending forever. Previously a stream that failed to load (e.g. manifest 403/404 on a live event) left `player.init()` hanging, so consumers never got control back to tear down or retry cleanly.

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

### Minor Changes

- [#35](https://github.com/Hackney-Enterprises-Inc/scarlett-player/pull/35) [`96bbb45`](https://github.com/Hackney-Enterprises-Inc/scarlett-player/commit/96bbb45881c45f2a183d1a56337bab1e47648ba7) Thanks [@alexhackney](https://github.com/alexhackney)! - Automatic playlist loading, Chromecast playlist support, AirPlay improvements, watermark and captions plugins

  **Core:**
  - Added `media:load-request` event for plugins to request media loading without direct `player.load()` access
  - Promoted playlist events (`playlist:change`, `playlist:add`, `playlist:remove`, `playlist:clear`, `playlist:shuffle`, `playlist:repeat`, `playlist:reorder`, `playlist:ended`) to core `PlayerEventMap`
  - Added minimal `PlaylistTrack` interface to core types
  - Core player listens for `media:load-request` and routes load to local player (skips when Chromecast is active)

  **Playlist:**
  - New `autoLoad` config option (default: `true`) - automatically emits `media:load-request` on track change, eliminating the need for manual `player.load()` wiring
  - New `advanceDelay` config option - milliseconds to wait before auto-advancing to next track
  - Removed all `as any` casts from event emissions (events now typed in core)

  **Chromecast:**
  - Detects media-ended on Cast device via `isMediaLoaded` state transition (true → false), emitting `playback:ended` so playlists auto-advance during casting
  - Listens for `media:load-request` to load new media on Cast device when Chromecast is active
  - Registered `IS_MEDIA_LOADED_CHANGED` event listener for reliable detection

  **HLS:**
  - Forces native HLS when AirPlay is active during `loadSource()`, preventing hls.js from interfering with wireless playback

  **AirPlay:**
  - Automatically switches back to hls.js when AirPlay disconnects, restoring quality control

  **Watermark (NEW):**
  - Anti-piracy watermark overlay plugin with text or image rendering
  - Configurable position, opacity, font size
  - Dynamic repositioning mode (moves to random position periodically)
  - Configurable show delay
  - Per-track watermark updates via playlist metadata (`watermarkUrl`, `watermarkText`)

  **Captions (NEW):**
  - WebVTT subtitle/caption plugin using browser-native `<track>` element rendering
  - External WebVTT source loading
  - HLS.js subtitle track extraction
  - Track selection via existing `track:text` event (works with CaptionsButton and SettingsMenu)
  - Auto-select with configurable default language
  - Automatic cleanup on source change

  **Embed:**
  - Added watermark and captions plugins to full and video embed builds

  **Breaking Change Note:**
  Existing consumers that manually wire `playlist:change` to `player.load()` will get double-loads when `autoLoad` is `true` (the new default). Set `autoLoad: false` to preserve the previous manual behavior, or remove the manual wiring.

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
