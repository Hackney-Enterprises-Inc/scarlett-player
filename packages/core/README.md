# @scarlett-player/core

Core player engine for Scarlett Player - a lightweight, plugin-based video player.

> **Docs:** [scarlettplayer.com/documentation](https://scarlettplayer.com/documentation/) · **For AI coding agents:** [llms.txt](https://scarlettplayer.com/llms.txt) (index) and [llms-full.txt](https://scarlettplayer.com/llms-full.txt) (every guide as one Markdown file)

## Installation

```bash
npm install @scarlett-player/core
```

## Usage

```typescript
import { createPlayer } from '@scarlett-player/core';
import { createHLSPlugin } from '@scarlett-player/hls';
import { uiPlugin } from '@scarlett-player/ui';

// createPlayer() constructs, initialises every plugin, and loads `src`.
const player = await createPlayer({
  container: document.getElementById('player'),
  src: 'https://example.com/video.m3u8',
  plugins: [createHLSPlugin(), uiPlugin()],
});
```

## API

### createPlayer(options)

```typescript
const player = await createPlayer({
  container: HTMLElement | string, // Required: container element or CSS selector
  src?: string,                // Initial source URL
  poster?: string,             // Poster image URL
  autoplay?: boolean,          // Auto-play on load (default: false)
  muted?: boolean,             // Start muted (default: false)
  loop?: boolean,              // Loop playback (default: false)
  volume?: number,             // Initial volume 0-1 (default: 1)
  plugins?: Plugin[],          // Plugins to register
  logLevel?: 'debug' | 'info' | 'warn' | 'error',
});
```

### Methods

```typescript
player.init()                  // Initialise plugins and load `src` (createPlayer calls this)
player.load(src)               // Load a source (initialises the player first if needed)
player.load(src, { autoplay }) // Same, with `autoplay` overriding the option for this load
player.unload()                // Leave the current source, keep the player (see below)
player.play()                  // Start playback
player.pause()                 // Pause playback
player.seek(time)              // Seek to time in seconds
player.setVolume(0-1)          // Set volume
player.setMuted(boolean)       // Mute/unmute
player.setPoster(url)          // Change the poster ('' clears it); load() never touches it
player.setPlaybackRate(rate)   // Set playback speed
player.setAutoplay(boolean)    // Change autoplay after construction
player.requestFullscreen()     // Enter fullscreen
player.exitFullscreen()        // Exit fullscreen
player.toggleFullscreen()      // Toggle fullscreen
player.seekToLive()            // Jump to the live edge (live streams)
player.getQualities()          // QualityLevel[] from the active provider
player.setQuality(index)       // Select a level (-1 for auto)
player.getCurrentQuality()     // Current level index (-1 when auto)
player.requestAirPlay()        // Show the AirPlay picker (needs the airplay plugin)
player.requestChromecast()     // Start a Cast session (needs the chromecast plugin)
player.stopCasting()           // End the active cast session
player.getState()              // Read-only snapshot of the state store
player.getDiagnostics()        // Synchronous, typed and bounded troubleshooting snapshot
player.getPlugin(id)           // Registered plugin instance, or null
player.registerPlugin(plugin)  // Register a plugin after construction
player.on(event, handler)      // Subscribe; returns an unsubscribe function
player.once(event, handler)    // Subscribe for one emission
player.destroy()               // Cleanup and destroy
```

The second argument of `load()` is exported as the `LoadOptions` type
(`{ autoplay?: boolean }`), for hosts and wrappers that pass it along:

```typescript
import type { LoadOptions } from '@scarlett-player/core';

const next: LoadOptions = { autoplay: false }; // stay paused for this load only
await player.load('next.m3u8', next);
```

A load that failed and then recovered through the provider's auto-reconnect
(`error:recovered`; the HLS provider does this after a load timeout) starts
playing when that load's effective autoplay was on: the `autoplay` option, or
the per-load override when one was given. A `play()` or `pause()` made while
that load was still pending, or during the outage after it failed, decides
instead, the latest one winning: after a `play()` it plays on recovery, after a
`pause()` it stays paused. It only plays while the player is still paused, so a
play the provider already resumed never plays twice, and a newer `load()` or
`unload()` cancels it.

### unload()

`player.unload(): Promise<void>` leaves the current source without destroying
the player. It supersedes a `load()` still in flight, destroys the active
provider (closing its connection or pipeline and removing its media element; a
provider still inside its `init()` is destroyed as soon as that settles), then
applies the unloaded state and emits `source:unloaded` with `{ src }`, the
source the last `load()` asked for. The next `load()` works as on a fresh
instance.

The wait for the provider's teardown is bounded at 10 seconds. If the
provider's `init()` or `destroy()` has not settled by then, the player logs a
warning, cuts the provider off and goes ahead: `unload()` applies the unloaded
state and emits `source:unloaded` as usual, and the teardown finishes whenever
it settles. Cutting it off runs the provider's `api.onDestroy()` cleanups, turns
its `setState`, `defineState`, `emit`, `on` and `subscribeToState` into no-ops,
gives it a detached `api.container`, and pauses and removes the media elements
in the player's container, so its late teardown cannot reach whatever loads
next. The same bound applies when `load()` switches away from a provider, or
waits for an `unload()` still tearing one down. The 10 seconds is fixed, not an
option. The bound lets a different provider go ahead; a `load()` that needs the
same provider again still waits until that provider's own teardown has
finished, then initialises it with a working API. `destroy()` releases any such
wait at once, without the warning.

```typescript
await player.unload(); // leave the stream, keep the player
await player.load('next.m3u8');
```

The core unloaded-state reset sets `source`, `buffered` and `error` to null,
`playbackState` to `'idle'`, `playing`, `ended`, `buffering`, `waiting` and
`seeking` to false, `paused` to true, `currentTime`, `duration` and
`bufferedAmount` to 0, and `mediaType` to `'unknown'`. It empties `qualities`,
`audioTracks` and `textTracks`, sets `currentQuality`, `currentAudioTrack` and
`currentTextTrack` to null, and resets `live` and `liveEdge` to false,
`seekableRange` to null, `liveLatency` to 0 and `lowLatencyMode` to false.

That reset leaves the other core keys alone: `poster`, `title`, `chapters`,
`currentChapter`, `thumbnails`, `volume`, `muted`, `playbackRate`, `autoplay`,
`loop`, `fullscreen`, `pip`, `controlsVisible`, `bandwidth`, `airplayAvailable`,
`airplayActive`, `chromecastAvailable`, `chromecastActive`, `interacting`,
`hovering` and `focused`. Plugins can still update their state during teardown.

With nothing loaded or loading it is a no-op and emits nothing. A `load()`
called before the unload finishes owns the state: the unload still destroys the
old provider, but applies no state and emits no `source:unloaded`, and the
load starts its provider only after that teardown (or the 10-second bound). It rejects
once `destroy()` has been called; use `destroy()` to discard the player for
good.

### getDiagnostics()

`player.getDiagnostics(): PlayerDiagnosticsSnapshot` returns a synchronous, typed,
bounded and side-effect free snapshot of playback state, recent structured errors, and
ready-provider contributions. Usable before playback, during outages, and after unload/destroy:

```typescript
const snapshot = player.getDiagnostics();
console.log(snapshot.schemaVersion); // 1
console.log(snapshot.playbackState); // Whitelisted playback state projection
console.log(snapshot.errors);        // Bounded recent structured errors (newest 20)
console.log(snapshot.providers);     // Ready provider contributions keyed by plugin ID
console.log(snapshot.truncatedProviders); // Providers whose contribution lost values to sanitization
```

Provider contributions are untrusted: core keeps finite numbers, booleans, `null`
and a short allowlist of categorical strings (`SAFE_DIAGNOSTIC_STRINGS`) inside plain
objects and arrays, and drops everything else, including every other string. Caps per
contribution: 4 levels of nesting (primitives included), 64 keys per object, 50 items per
array and 500 values in total. Keys must be short identifiers (`[A-Za-z][A-Za-z0-9_]{0,39}`);
identity and location-like keys (`id`, `userId`, `viewerId`, `uid`, `email`, `ip`, `url`,
`uri`, `src`, `href`, `key`) and token-, secret- or credential-like keys are dropped.
Typed arrays, `Map`, `Set`, `Date`, class instances and DOM nodes are dropped.
A provider whose hook throws or returns a promise appears as `{ unavailable: true }`.

### State getters

```typescript
player.playing                 // boolean
player.paused                  // boolean
player.currentTime             // seconds
player.duration                // seconds
player.volume                  // 0-1
player.muted                   // boolean
player.poster                  // Current poster URL, '' when there is none
player.playbackRate            // number
player.bufferedAmount          // seconds buffered ahead
player.autoplay                // boolean
player.fullscreen              // boolean
player.live                    // boolean
player.currentProvider         // Active provider plugin, or null
```

The poster is state, not an element attribute: the provider plugins mirror it
onto the media element and re-apply it whenever it changes, so `setPoster()`
takes effect on a player that is already running. `load()` leaves it alone,
because the poster belongs to whoever set it (a consumer, or the playlist
plugin on a track change) and is written before the load it goes with.

### Events

```typescript
player.on('player:ready', () => {});                  // Fires once, at the end of the first init()/load()
player.on('playback:play', () => {});
player.on('playback:blocked', ({ reason, name }) => {}); // Autoplay refused (NotAllowedError); waiting for the viewer's tap
player.on('playback:pause', () => {});
player.on('playback:ended', () => {});
player.on('playback:timeupdate', ({ currentTime }) => {});
player.on('playback:seeking', ({ time }) => {});
player.on('volume:change', ({ volume, muted }) => {});
player.on('fullscreen:change', ({ fullscreen }) => {});
player.on('quality:change', ({ quality, auto }) => {});  // quality: 'level-<index>' (an id in `qualities`) or 'auto'
player.on('media:segment', ({ durationMs, bytes, ok, kind }) => {}); // hls.js segment request measurement
player.on('error', (error) => {});                    // Structured PlayerError { code, message, fatal, detail? }; detail.reconnecting: true when a self-heal follows
player.on('error:reconnecting', ({ attempt, delayMs }) => {}); // Self-heal attempt scheduled
player.on('error:recovered', () => {});               // Self-heal succeeded, playback resumed
player.on('error:retry', ({ src }) => {});            // Viewer pressed Try Again
player.on('source:unloaded', ({ src }) => {});        // unload() finished (not sent by a no-op or superseded unload)
```

`playback:blocked` is emitted by a provider when the browser's autoplay policy
rejects its `play()` call, after `playback:play` for the same request. It means
"waiting for a tap", not a failure: the element stays paused and the viewer's
own play works. It carries `reason: 'autoplay'` and the rejection's `name`.
Other `play()` rejections are logged, not reported as blocked.

`player:ready` is emitted once, at the end of the first initialisation pass, so
a listener has to be attached before `init()` or `load()` runs. With
`createPlayer()` the returned promise is the readiness signal and the event is
redundant.

`media:segment` is a typed `PlayerEventMap` event for providers that fetch
segments themselves. `durationMs` is the hls.js fragment load interval in
milliseconds, `bytes` is its loaded-byte count (including partial bytes on a
failure), `ok` is `false` for a non-fatal fragment load error/timeout, and
`kind` is `'main' | 'audio' | 'subtitle'`. When hls.js has no valid measurements,
no event is sent; native HLS, progressive MP4 and WHEP do not report segment
measurements. Absence means unavailable, not zero.

## Plugins

The core package provides the foundation. Add plugins for functionality:

- `@scarlett-player/hls` - HLS streaming
- `@scarlett-player/native` - MP4, WebM, MOV, MKV, and progressive audio
- `@scarlett-player/ui` - Player controls
- `@scarlett-player/audio-ui` - Compact audio player UI
- `@scarlett-player/airplay` - AirPlay casting
- `@scarlett-player/chromecast` - Chromecast casting
- `@scarlett-player/playlist` - Playlist management
- `@scarlett-player/analytics` - QoE metrics and beacons
- `@scarlett-player/media-session` - Lock screen and media key controls
- `@scarlett-player/captions` - WebVTT captions
- `@scarlett-player/chapters` - Chapter markers
- `@scarlett-player/gestures` - Touch gestures
- `@scarlett-player/watermark` - Anti-piracy overlay
- `@scarlett-player/share` - Share sheet and embed codes

Framework and drop-in wrappers: `@scarlett-player/vue`,
`@scarlett-player/react` (the `<ScarlettPlayer>` component and
`useScarlettPlayer()` hook), `@scarlett-player/element` (the
`<scarlett-player>` custom element) and `@scarlett-player/embed`.

## License

MIT
