<p align="center">
  <a href="https://scarlettplayer.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/brand/signal-on-dark.svg">
      <img src="docs/assets/brand/signal.svg" alt="Scarlett Player" width="280">
    </picture>
  </a>
</p>

# Scarlett Player

**A lightweight, plugin-based media player for the modern web**

**[scarlettplayer.com](https://scarlettplayer.com/)** | **[Docs](https://scarlettplayer.com/documentation/)** | **[Playground](https://scarlettplayer.com/demo/)** | **[Architecture](./docs/architecture.md)** | **[Writing a plugin](./docs/plugin-authoring.md)** | **[Embed](./packages/embed/README.md)**

For AI coding agents: [llms.txt](https://scarlettplayer.com/llms.txt) indexes the guides, comparisons and packages, and [llms-full.txt](https://scarlettplayer.com/llms-full.txt) holds every guide and comparison as one Markdown file.

> **Built for [The Stream Platform](https://thestreamplatform.com)** - the official player powering live streaming, VOD, and PPV for combat sports events.

## Features

- **Plugin Architecture** - Modular core + plugins. Only bundle what you need.
- **HLS Playback** - Native Safari HLS + hls.js fallback with quality selection and live DVR
- **Self-Healing Playback** - Auto-reconnect with backoff, load watchdog, playlist refresh validation, structured error codes, and a retry UI; a playback fault recovers silently or offers Try Again, never a dead end
- **Native Media** - Video (MP4, WebM, MOV, MKV, OGV) and audio (MP3, WAV, OGG, FLAC, AAC, M4A, Opus)
- **Poster & Big Play Button** - Artwork before the first frame, a centred play affordance over it, and `setPoster()` to change it mid-session (the playlist swaps it per track)
- **Adaptive Bitrate** - ABR with manual quality override
- **Live Streaming** - Live indicator, DVR seeking, seek-to-live, latency tracking
- **WHEP Monitoring** - Sub-second WebRTC playback over WHEP for a producer's low-delay preview (Tmesis, MediaMTX, any server that answers offers), with the HLS provider's reconnect scheduler
- **AirPlay & Chromecast** - Built-in casting with session management
- **Playlists** - Queue management, shuffle, repeat modes, auto-advance
- **Analytics** - QoE v3 metrics, structured errors, opt-in privacy controls and beacon batching for compatible ingests
- **Sharing** - Native share sheet on mobile, copy link, social targets, embed codes, timestamped links
- **Chapters** - Markers on the progress bar, a chapter list, and seek to chapter
- **Touch Gestures** - Double-tap left or right to seek, keep tapping to go further
- **Clips** - Two-handle in/out range selection, loop preview, and host submission (callback or built-in POST); the player captures the range, the server renders the clip
- **Captions** - WebVTT subtitles and closed captions, HLS subtitle extraction, auto-select by language, viewer-adjustable caption styling
- **Watermark** - Anti-piracy text or image overlay with dynamic repositioning
- **Audio Player** - Compact audio UI with artwork, progress, and media session integration
- **Modern UI** - Video and audio controls with keyboard shortcuts and theming
- **Vue 3 Integration** - Component wrapper and composable with reactive state
- **Web Component** - A `<scarlett-player>` custom element, configured with the embed's attributes, for plain HTML or any framework
- **React Integration** - A `<ScarlettPlayer>` component with a ref and a `useScarlettPlayer()` hook, for React 18 and 19, safe in server rendering
- **CDN Embed** - Drop-in script tag, no bundler required
- **TypeScript** - Fully typed API across all packages
- **2,700+ Tests** - Vitest unit coverage plus a headless-Chrome verification harness with local HLS fixtures

## Installation

```bash
# Core + HLS + UI (most common video setup)
npm install @scarlett-player/core @scarlett-player/hls @scarlett-player/ui

# Audio setup (compact player with lock screen controls)
npm install @scarlett-player/core @scarlett-player/native @scarlett-player/audio-ui @scarlett-player/media-session

# Optional plugins
npm install @scarlett-player/native        # Native media (MP4, WebM, MP3, WAV, FLAC, etc.)
npm install @scarlett-player/whep          # WebRTC over WHEP: sub-second live monitoring
npm install @scarlett-player/airplay       # AirPlay casting
npm install @scarlett-player/chromecast    # Chromecast casting
npm install @scarlett-player/analytics     # QoE metrics & engagement tracking
npm install @scarlett-player/playlist      # Playlist/queue management
npm install @scarlett-player/media-session # Lock screen & media key controls
npm install @scarlett-player/audio-ui      # Compact audio player UI
npm install @scarlett-player/captions      # Closed captions (WebVTT)
npm install @scarlett-player/watermark     # Anti-piracy watermark overlay
npm install @scarlett-player/share         # Share sheet, copy link, social targets, embed codes
npm install @scarlett-player/chapters      # Chapter markers, chapter list, seek to chapter
npm install @scarlett-player/gestures      # Double-tap to seek, tap to toggle controls (touch)
npm install @scarlett-player/clips         # Viewer-created clips: range selection, loop preview, host submission

# Vue 3 wrapper
npm install @scarlett-player/vue

# <scarlett-player> custom element (npm only, for a bundler)
npm install @scarlett-player/element

# React 18/19 component and hook (npm only, for a bundler)
npm install @scarlett-player/react

# CDN embed script (drop-in, no bundler required)
npm install @scarlett-player/embed
```

## Quick Start

### Video (HLS)

```typescript
import { createPlayer } from '@scarlett-player/core';
import { createHLSPlugin } from '@scarlett-player/hls';
import { createNativePlugin } from '@scarlett-player/native';
import { uiPlugin } from '@scarlett-player/ui';

// createPlayer() constructs the player, initialises every plugin and loads
// `src`, in one call. It is the documented entry point for every consumer.
const player = await createPlayer({
  container: document.getElementById('player'),
  src: 'https://example.com/video.m3u8',
  // Shown until the first frame renders, with a big play button over it.
  // Change it later with player.setPoster(url), or '' to clear it.
  poster: 'https://example.com/poster.jpg',
  plugins: [
    createHLSPlugin(),       // HLS streams (.m3u8)
    createNativePlugin(),    // Native formats (MP4, WebM, MOV, MKV)
    uiPlugin({
      theme: { accentColor: '#e50914' },
    }),
  ],
});
```

### Live monitor (WHEP, WebRTC)

```typescript
import { createPlayer } from '@scarlett-player/core';
import { createWHEPPlugin } from '@scarlett-player/whep';
import { uiPlugin } from '@scarlett-player/ui';

// Sub-second playback of a producer's preview. The plugin claims any URL
// with a `whep` path segment (a Tmesis box's /whep/v1/streams/<id>,
// MediaMTX's /<path>/whep), so it can sit next to the HLS and native
// providers and the core picks it per source.
const monitor = await createPlayer({
  container: document.getElementById('monitor'),
  src: 'https://box.example.com:8889/whep/v1/streams/show-1',
  plugins: [
    createWHEPPlugin({
      tokenProvider: async () => await fetchPreviewToken(), // omit for an open endpoint
      reconnectWindowMs: Infinity, // keep polling until the producer goes live
    }),
    uiPlugin(),
  ],
});

// `live`, `liveEdge` and `liveLatency` state are set the way the HLS
// provider sets them; `liveLatency` is the receiver's share only (jitter
// buffer plus half the round trip), refreshed once a second.
monitor.on('live:latency', ({ latency }) => console.log(`${latency.toFixed(3)}s`));
```

### Audio (with playlist and lock screen controls)

```typescript
import { createPlayer } from '@scarlett-player/core';
import { createNativePlugin } from '@scarlett-player/native';
import { createAudioUIPlugin } from '@scarlett-player/audio-ui';
import { createPlaylistPlugin, type IPlaylistPlugin } from '@scarlett-player/playlist';
import { createMediaSessionPlugin } from '@scarlett-player/media-session';

const player = await createPlayer({
  container: document.getElementById('audio-player'),
  plugins: [
    createNativePlugin(),
    createAudioUIPlugin({ layout: 'full' }),
    createPlaylistPlugin({
      tracks: [
        { id: '1', src: '/track1.mp3', title: 'Track 1', artist: 'Artist', artwork: '/art1.jpg' },
        { id: '2', src: '/track2.mp3', title: 'Track 2', artist: 'Artist', artwork: '/art2.jpg' },
      ],
    }),
    createMediaSessionPlugin(),
  ],
});

// Start the first track through the playlist, not through `src` or
// player.load(). The playlist owns the current index: play() sets it, writes
// the track's title and artwork into state, and emits `media:load-request`,
// which the player loads and plays. Loading a source behind the playlist's
// back leaves its index pointing at nothing, so next/previous and
// auto-advance start from the wrong place.
const playlist = player.getPlugin<IPlaylistPlugin>('playlist');
playlist?.play(0);
```

## Vue 3

### Component

```vue
<template>
  <ScarlettPlayer
    :src="videoUrl"
    :plugins="plugins"
    @ready="onPlayerReady"
  />
</template>

<script setup>
import ScarlettPlayer from '@scarlett-player/vue';
import { createHLSPlugin } from '@scarlett-player/hls';
import { uiPlugin } from '@scarlett-player/ui';

const videoUrl = 'https://example.com/video.m3u8';
const plugins = [createHLSPlugin(), uiPlugin()];

function onPlayerReady(player) {
  console.log('Player ready!', player);
}
</script>
```

### Composable

```vue
<template>
  <div ref="container" style="width: 100%; aspect-ratio: 16/9;"></div>
  <p>{{ currentTime }}s / {{ duration }}s ({{ progress.toFixed(0) }}%)</p>
</template>

<script setup>
import { ref } from 'vue';
import { useScarlettPlayer } from '@scarlett-player/vue';
import { createHLSPlugin } from '@scarlett-player/hls';
import { uiPlugin } from '@scarlett-player/ui';

const container = ref(null);
const { player, isReady, currentTime, duration, progress, play, pause, seek } =
  useScarlettPlayer({
    container,
    plugins: [createHLSPlugin(), uiPlugin()],
    src: 'https://example.com/video.m3u8',
  });
</script>
```

[See full Vue 3 docs ->](./packages/vue/README.md)

## Web Component

```html
<scarlett-player
  src="https://example.com/video.m3u8"
  poster="https://example.com/poster.jpg"
></scarlett-player>

<script type="module">
  // Registers <scarlett-player>. Import '@scarlett-player/element' instead
  // for the class alone (safe in Node, registers nothing).
  import '@scarlett-player/element/define';

  const el = document.querySelector('scarlett-player');
  el.addEventListener('ready', () => console.log('Player ready!', el.player));
</script>
```

The element reads the same attributes as the CDN embed and builds the same
player. `src`, `poster`, `muted`, `autoplay` and `volume` update the running
player; events are non-bubbling `CustomEvent`s with the payload in `detail`.
It is published to npm only, for a bundler.

[See full element docs ->](./packages/element/README.md)

## React

```tsx
'use client';

import { useRef } from 'react';
import { ScarlettPlayer, type ScarlettPlayerRef } from '@scarlett-player/react';

export function Video() {
  const playerRef = useRef<ScarlettPlayerRef>(null);

  return (
    <ScarlettPlayer
      ref={playerRef}
      src="https://example.com/video.m3u8"
      poster="https://example.com/poster.jpg"
      onReady={(player) => console.log('Player ready!', player)}
      onTimeUpdate={({ currentTime }) => console.log(currentTime)}
    />
  );
}
```

The component takes the embed's settings as props and builds the same player
as the CDN embed; `useScarlettPlayer()` gives the same player as React state and
methods. `src`, `poster`, `muted`, `autoplay` and `volume` update the running
player. The server renders a plain `<div>`, and the built file starts with
`'use client'`. React 18 and 19; published to npm only, for a bundler.

[See full React docs ->](./packages/react/README.md)

## CDN Embed (No Bundler)

```html
<!-- Full build: video UI + audio UI, HLS, native, analytics, playlist,
     media session, captions, gestures, watermark, share -->
<script src="https://assets.thestreamplatform.com/scarlett-player/latest/embed.umd.cjs"></script>

<!-- Or pin a version: .../scarlett-player/v1.28.0/embed.umd.cjs -->

<!-- Optional addons, after the embed and from the same version directory:
     chapters (data-chapters), clips (data-clips-*), analytics (data-analytics-*),
     playlist (data-playlist), media session (audio title/artist/album/artwork),
     watermark (create({ watermark })), share (data-share-url) -->
<script src="https://assets.thestreamplatform.com/scarlett-player/latest/embed.addon.chapters.umd.cjs"></script>
<script src="https://assets.thestreamplatform.com/scarlett-player/latest/embed.addon.clips.umd.cjs"></script>
<script src="https://assets.thestreamplatform.com/scarlett-player/latest/embed.addon.analytics.umd.cjs"></script>
<script src="https://assets.thestreamplatform.com/scarlett-player/latest/embed.addon.playlist.umd.cjs"></script>
<script src="https://assets.thestreamplatform.com/scarlett-player/latest/embed.addon.media-session.umd.cjs"></script>
<script src="https://assets.thestreamplatform.com/scarlett-player/latest/embed.addon.watermark.umd.cjs"></script>
<script src="https://assets.thestreamplatform.com/scarlett-player/latest/embed.addon.share.umd.cjs"></script>

<!-- Video player via data attributes -->
<div data-scarlett-player
     data-type="video"
     data-src="https://example.com/video.m3u8"
     data-poster="https://example.com/poster.jpg"
     style="aspect-ratio: 16/9;">
</div>

<!-- Audio player -->
<div data-scarlett-player
     data-type="audio"
     data-src="https://example.com/track.mp3"
     data-title="Track Name"
     data-artist="Artist">
</div>
```

Lighter builds available: `embed.video.umd.cjs` (video only) and `embed.audio.umd.cjs`
(audio only). ESM equivalents ship alongside them as `embed.js`, `embed.video.js` and
`embed.audio.js`.

[See every supported data attribute ->](./packages/embed/README.md)

## Packages

| Package | Description |
|---------|-------------|
| `@scarlett-player/core` | Core engine - reactive state, event bus (including measured `media:segment`), plugin system, error handling, `getDiagnostics()` troubleshooting snapshots with provider contributions |
| `@scarlett-player/hls` | HLS provider - hls.js + native Safari fallback, ABR, quality selection, live DVR, self-healing error recovery, measured hls.js fragment success/failure via `media:segment` (not native HLS). A smaller `@scarlett-player/hls/light` entry (hls.js/light, no subtitles/ID3/DRM) shares the same machinery |
| `@scarlett-player/native` | Native provider - video (MP4, WebM, MOV, MKV, OGV) and audio (MP3, WAV, OGG, FLAC, AAC, M4A, Opus) |
| `@scarlett-player/whep` | WHEP provider - WebRTC playback over WHEP for sub-second live monitoring; bearer token or async token provider, the HLS provider's reconnect knobs, a receiver-side latency estimate. Answers only (no server counter-offers) |
| `@scarlett-player/ui` | Video UI - play/pause, progress, volume, fullscreen, PiP, quality menu, live indicator, keyboard shortcuts |
| `@scarlett-player/audio-ui` | Audio UI - compact player with artwork, progress, shuffle/repeat controls, multiple layouts |
| `@scarlett-player/airplay` | AirPlay casting - Safari AirPlay with auto-detect |
| `@scarlett-player/chromecast` | Chromecast - Google Cast SDK, session management, remote control |
| `@scarlett-player/analytics` | Analytics - QoE v3, structured error diagnostics, grace-filtered rebuffers, bitrate and engagement metrics, per-view beacon sequence, privacy/context controls, opt-in batching for compatible ingests, and a `getDiagnostics()` snapshot of current metrics |
| `@scarlett-player/playlist` | Playlist - queue management, shuffle (Fisher-Yates), repeat modes, auto-advance, persistence |
| `@scarlett-player/media-session` | Media Session - lock screen controls, media keys, album art, seek bar |
| `@scarlett-player/captions` | Captions - WebVTT subtitles/closed captions, HLS subtitle extraction, auto-select by language, viewer-adjustable caption styling |
| `@scarlett-player/watermark` | Watermark - anti-piracy text/image overlay, configurable position, opacity, dynamic repositioning |
| `@scarlett-player/share` | Share - native share sheet on mobile, copy link, social targets, embed codes, playback timestamps |
| `@scarlett-player/chapters` | Chapters - markers on the progress bar, chapter list, seek to chapter, WebVTT chapters track support |
| `@scarlett-player/gestures` | Gestures - double-tap left/right to seek with accumulation, tap to toggle controls, touch only |
| `@scarlett-player/clips` | Clips - two-handle in/out range selection, loop preview, submission through a host callback or a built-in POST. VOD only in v1; the player captures the range, the server produces the clip |
| `@scarlett-player/vue` | Vue 3 - `<ScarlettPlayer>` component + `useScarlettPlayer()` composable |
| `@scarlett-player/element` | Web Component - `<scarlett-player>` custom element built on the embed factory, configured with the embed's attributes; npm only |
| `@scarlett-player/react` | React 18/19 - `<ScarlettPlayer>` component with a ref + `useScarlettPlayer()` hook, built on the embed factory; server-render safe, npm only |
| `@scarlett-player/embed` | CDN embed - auto-init via data attributes, UMD + ESM bundles, video/audio/full entry points |

## Analytics

Analytics requires a host-supplied `beaconUrl`; there is no default collection
endpoint. Its 250 ms rebuffer grace (`rebufferGraceMs: 0` restores immediate
counting) excludes short waits from play time while retaining confirmed stalls'
full duration. Every sent beacon carries per-view `beaconSeq`; `seeking` has
`seekSource: 'player' | 'element'`. Heartbeats and both `viewEnd`s (ordinary
and page unload) carry the same counters, `qoeVersion: 3` and a continuous
`qoeScore` (`null` for fatal access denial or a view that never played and never asked to). Error beacons include a
structured category, severity and validated diagnostics, not raw detail URLs.
Player-requested `seeking` beacons are coalesced to at most one per second
per view (the first seek of a burst sends at once, then the latest target), while
`seekCount` still counts every request. Both `viewEnd`s mark their gauges with
`gaugeScale: 'percent'`: `completionRate` and `rebufferRatio` stay percentages,
bounded to 0..100, and `completionRate` is `null` when no finite duration is known.
A failure the provider auto-reconnects from keeps the view open and is
reported as `reconnecting`/`recovered` beacons; a view not playing for
`idleTimeout` (30 minutes by default) ends as `abandoned`.

`respectDoNotTrack` suppresses sends when DNT/GPC opts out; `anonymous` uses
new IDs per view without storage. `beforeSend` can alter or drop beacons
(non-object results other than `null` preserve the original payload), and
`playerInitTime` supplies optional view-start timing. `pageUrl` contains only
origin and pathname; `referrerOrigin` is origin-only. The full embed bundle,
or any embed build with the analytics addon, supports
`data-analytics-anonymous`, `data-analytics-respect-dnt` and
`data-analytics-batch`, but none enables analytics without
`data-analytics-beacon-url`. In 1.28 the analytics plugin is still bundled in
the Full build; in 2.0.0 it moves to `embed.addon.analytics`, so a full-build
page that wants beacons keeps them by loading the addon beside the embed. The
analytics addon also works beside the Video and Audio builds, which do not
bundle it today. The Laravel Composer package's default pinned **1.19.1**
embed bundle does not have these newer attributes; repin that bundle separately
before using them. Batching defaults **off** (one POST per beacon). Opting in
sends `{ batch: 1, sentAt, events }` and requires a compatible custom ingest:
**Laravel v0.3.0 rejects batches (422)**. See the
[analytics README](./packages/plugins/analytics/README.md) for the full wire
contract and [embed README](./packages/embed/README.md) for bundle attributes.
Load `embed.addon.analytics` before any player on the page is created. What a
late addon costs depends on the build. In the 1.28 Full build, players created
before it use the bundled analytics and still send beacons. In a build that
needs the addon (Video and Audio, and Full from 2.0.0), those players never
send any.

On hls.js HLS, the core `media:segment` event reports measured fragment
`durationMs`, `bytes`, `ok` and `kind`; analytics includes interval segment
counts, bytes, load timing, throughput and errors on heartbeats/final view
ends. Native HLS, progressive media and WHEP do not emit this event, so
segment metrics are omitted instead of reported as zero.

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| Space / K | Play/Pause |
| M | Toggle mute |
| F | Toggle fullscreen |
| ? | Open the keyboard shortcut dialog |
| C | Toggle captions (needs caption tracks) |
| 0-9 | Seek to 0-90% of the video (of the DVR window on live; no-op on live without DVR) |
| Left Arrow | Seek -5s |
| Right Arrow | Seek +5s |
| Up Arrow | Volume +10% |
| Down Arrow | Volume -10% |

The UI package's optional `keyboard-help` control opens the same dialog from the
control bar. See the [UI README](./packages/plugins/ui/README.md#keyboard-shortcuts).

## Theming

```typescript
uiPlugin({
  theme: {
    accentColor: '#e50914',    // Progress bar, highlights
    primaryColor: '#ffffff',    // Text, icons
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    controlBarHeight: 48,
    iconSize: 24,
  },
});
```

## Writing a Plugin

Plugins add events, state, and control-bar controls without editing the core or
UI packages.

```typescript
import { registerControl } from '@scarlett-player/ui';
import type { IPluginAPI, Plugin } from '@scarlett-player/core';

// 1. Your own events - PlayerEventMap is open for declaration merging
declare module '@scarlett-player/core' {
  interface PlayerEventMap {
    'example:started': { at: number };
  }
  interface StateStore {
    exampleActive: boolean;
  }
}

// 2. Your own control
registerControl('example', (api) => new ExampleButton(api));

export function createExamplePlugin(): Plugin {
  return {
    id: 'example',
    name: 'Example',
    version: '1.0.0',
    type: 'feature',
    init(api: IPluginAPI) {
      api.defineState('exampleActive', false);  // state needs registering
      api.emit('example:started', { at: 0 });
    },
    destroy() {},
  };
}
```

The host decides where the control appears - registering alone does not place a
button anywhere:

```typescript
uiPlugin({ controls: ['play', 'volume', 'time', 'spacer', 'example', 'fullscreen'] })
```

Namespace your events and state keys with the plugin id. Order does not matter:
a control registered after the control bar was built triggers a rebuild.

[Full plugin authoring guide ->](./docs/plugin-authoring.md) - events, state,
controls, testing, and the checklist for a new package.
[Architecture ->](./docs/architecture.md) |
[Contributing ->](./docs/contributing.md)

## Development

### Requirements

Node `>=18` and pnpm `>=8`, per `engines` in the root `package.json`. pnpm
`10.25.0` is pinned by `packageManager`, and CI installs pnpm from that field
rather than from a version pin of its own.

CI runs on Node 24, and `pnpm test` needs no extra flags there since the
move to vitest 3.

```bash
pnpm install          # Install dependencies
pnpm build            # Build all packages (core first, then plugins)
pnpm test             # Run all tests (2,700+)
pnpm typecheck        # Type check all packages
pnpm lint             # ESLint
pnpm format           # Prettier
pnpm validate         # package-script check + lint + build + package-type check + typecheck + test
node demo/build.cjs   # Rebuild the site outputs: demo bundle, homepage entry (docs/site/), stamped pages, mirrored site.css + assets
```

`docs/` is what scarlettplayer.com serves. `docs/index.html`, `docs/site.css`
and `docs/assets/` are authored; `docs/demo/` and `docs/site/` are generated
by `node demo/build.cjs`, which also mirrors `site.css` and `assets/` beside
each generated page (every page references them as siblings). CI rebuilds and
commits those outputs on every push to `main`, so leave the rebuilt files out
of a branch's commits.

### Browser verification harness

Real-browser checks that jsdom cannot cover (error recovery, reconnects,
destroy-mid-append races, malformed live playlist refreshes, and narrow-viewport
control reachability, which needs a layout engine and a coarse pointer). Requires
Playwright's bundled Chromium (`npx playwright install --with-deps chromium`) and
ffmpeg on PATH; the HLS fixture is generated on first run into the gitignored
`scripts/fixtures/`.

Scenario 1 exercises the committed demo bundle, so on a branch run `node
demo/build.cjs` first and leave the rebuilt bundle out of the commit (CI
rebuilds it on main); against a bundle older than 1.7.1 the `setPoster` check
fails because that version is where `setPoster()` was added.

```bash
pnpm build && node demo/build.cjs
python3 -m http.server 8899 --bind 127.0.0.1   # from repo root, separate shell
node scripts/verify-browser.mjs                # playback scenarios, exits non-zero on failure
node scripts/verify-site.mjs                   # site pages: overflow 320-1440, player placement, asset resolution, no media before Play
node scripts/hls-fixture.mjs                   # (re)generate the HLS fixture only
node scripts/capture-wire-fixtures.mjs --smoke # wire-contract capture; starts its own servers, needs openssl too
```

`capture-wire-fixtures.mjs` records the requests the real analytics and clips
transports send (one JSON per event and transport, plus a `manifest.json`),
checks them against the wire contract, and writes them only if every check
passes; the output belongs to the Laravel package
(`tests/Fixtures/wire/<version>/` in `laravel-scarlett-player`), not to this
repo, and `--smoke` writes to a temp directory instead. Existing versioned
captures are never overwritten: choose a new output directory for a recapture.
`--batch` additionally records an opt-in envelope on the local recorder; it
does not demonstrate Laravel ingest compatibility.

`verify-browser.mjs` drives the source demo at `/demo/`; `verify-site.mjs`
covers the homepage (`/docs/`) and both demo routes (`/docs/demo/` is what
production serves at `/demo/`), every scenario hash, and every stylesheet,
image, icon and font a page links. Both abort every request to an origin other
than `127.0.0.1`, so neither needs the public internet.

The harness has no WHEP scenario: WebRTC needs a real server, not a static
fixture. To exercise `@scarlett-player/whep` end to end, run MediaMTX locally
with an ffmpeg test publisher (the exact commands are printed in the demo's
WHEP Monitor panel and in the package README) and join
`http://localhost:8889/live/whep` from the demo's WHEP box.

### Versioning

Uses [Changesets](https://github.com/changesets/changesets) with fixed versioning - all 21 packages share the same version number. Releases are automated on merge to `main`; see [Releasing](docs/contributing.md#releasing).

```bash
pnpm changeset        # Create a changeset for your changes
pnpm version          # Bump versions + update changelogs
pnpm release          # Build + publish to npm
```

## Project Structure

```
packages/
  core/             # Core engine - state, events, plugins, error handling
  plugins/
    hls/            # HLS provider (hls.js + native Safari)
    native/         # Native media (video + audio formats)
    whep/           # WHEP provider (WebRTC, sub-second live monitoring)
    ui/             # Video UI controls
    audio-ui/       # Audio player UI (full, compact, mini layouts)
    airplay/        # AirPlay casting
    chromecast/     # Chromecast casting
    analytics/      # QoE metrics & engagement
    playlist/       # Queue, shuffle, repeat
    media-session/  # Lock screen & media keys
    captions/       # WebVTT closed captions
    watermark/      # Anti-piracy watermark overlay
    share/          # Share sheet, copy link, social targets, embed codes
    chapters/       # Chapter markers, list and seek
    gestures/       # Double-tap seek, tap to toggle controls
    clips/          # Viewer-created clips (range selection, loop preview, host submission)
  vue/              # Vue 3 component + composable
  element/          # <scarlett-player> custom element (built on the embed factory)
  react/            # React component + hook (built on the embed factory)
  embed/            # CDN embed (video, audio, and full builds)
demo/               # Playground source: index.html, demo.ts, site-controller.ts, scenarios.ts, snippets.ts;
                    # home.ts + home-player.ts (homepage entry, player loaded on Play); build.cjs
docs/               # scarlettplayer.com root: index.html, site.css, assets/ (brand, key art, fonts, icons),
                    # robots.txt, sitemap.xml, the Markdown guides; demo/ and site/ are generated
scripts/            # CI guards, browser verification harness, HLS fixture, CDN upload
```

## Browser Support

- Chrome / Edge 80+
- Firefox 78+
- Safari 14+
- iOS Safari 14+
- Android Chrome 90+

The published bundles target ES2020 (`build.target` in the core and embed Vite
configs), so no transpilation below that is applied.

## Roadmap

- [x] Core player engine
- [x] HLS playback (hls.js + native)
- [x] Native video (MP4, WebM, MOV, MKV)
- [x] UI controls plugin
- [x] Quality selection
- [x] AirPlay & Chromecast casting
- [x] Vue 3 component wrapper
- [x] Playlists & queue management
- [x] Media Session API (lock screen controls)
- [x] Audio player UI
- [x] Thumbnail preview on seek
- [x] Analytics & QoE tracking
- [x] Live DVR controls
- [x] Touch/mobile support (basic)
- [x] Closed captions (WebVTT)
- [x] Anti-piracy watermark overlay
- [x] Sharing (native share sheet, copy link, social targets, embed codes)
- [x] Self-healing error recovery (auto-reconnect, load watchdog, playlist validation, PiP readiness gate)
- [x] Chapter markers (progress bar dividers, chapter list, seek to chapter)
- [x] Mobile gesture controls (double-tap seek)
- [x] Viewer-created clips (range selection, loop preview, host submission)
- [x] Low-latency HLS (LL-HLS) - part loading, latency catch-up, live metrics, GO LIVE
- [x] WHEP (WebRTC) live monitoring - sub-second preview, bearer tokens, the HLS reconnect scheduler, receiver-side latency
- [x] Web Component wrapper (`<scarlett-player>`, npm)
- [x] React component wrapper (`<ScarlettPlayer>` and `useScarlettPlayer()`, npm)
- [ ] DRM support - Sprint 2
- [ ] Internationalization (i18n) - Sprint 2

## License

MIT License - see [LICENSE](./LICENSE).

Inspired by [Vidstack Player](https://github.com/vidstack/player) (Copyright 2023 Rahim Alwer, MIT License).
