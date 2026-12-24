# @scarlett-player/react

The `<ScarlettPlayer>` component and the `useScarlettPlayer` hook for Scarlett
Player in React. They build the same player as the CDN embed, from the same
settings, through the embed's
[factory](../embed/README.md#factory-npm-for-bundlers-and-wrappers).

> **Docs:** [scarlettplayer.com/documentation](https://scarlettplayer.com/documentation/) · **For AI coding agents:** [llms.txt](https://scarlettplayer.com/llms.txt) (index) and [llms-full.txt](https://scarlettplayer.com/llms-full.txt) (every guide as one Markdown file)

## Installation

```bash
npm install @scarlett-player/react
```

Requires React 18 or 19 (peer range `^18.0.0 || ^19.0.0`). This also installs
`@scarlett-player/core` and `@scarlett-player/embed` (normal dependencies, not
peers), and through the embed every plugin the embed uses and `hls.js`.

The package is published to npm only, as ES modules for a bundler. There is no
CDN file and no CommonJS build.

## Quick Start

### Component

```tsx
'use client';

import { useRef } from 'react';
import { ScarlettPlayer, type ScarlettPlayerRef } from '@scarlett-player/react';

export function Video() {
  const playerRef = useRef<ScarlettPlayerRef>(null);

  return (
    <>
      <ScarlettPlayer
        ref={playerRef}
        src="https://example.com/video.m3u8"
        poster="https://example.com/poster.jpg"
        brandColor="#e50914"
        onReady={(player) => console.log('Player ready', player)}
        onTimeUpdate={({ currentTime }) => console.log(currentTime)}
      />
      <button onClick={() => playerRef.current?.seek(30)}>Skip to 0:30</button>
    </>
  );
}
```

### Hook

`useScarlettPlayer(config)` returns a `containerRef`, the player's state as
React state, and the methods. Put `containerRef` on an empty `<div>`: each
player build renders into its own child `<div>` inside it, so React must not
render children into that `<div>`.

```tsx
'use client';

import { useScarlettPlayer } from '@scarlett-player/react';

export function Video({ src }: { src: string }) {
  const { containerRef, playing, currentTime, duration, play, pause } = useScarlettPlayer({
    src,
    muted: true,
  });

  return (
    <div>
      <div ref={containerRef} />
      <button onClick={() => (playing ? pause() : play())}>{playing ? 'Pause' : 'Play'}</button>
      <span>
        {Math.floor(currentTime)} / {Math.floor(duration)}
      </span>
    </div>
  );
}
```

The hook returns the same state values and methods as the Vue composable,
except `init` (the hook builds the player itself):

- State: `player`, `isReady`, `error`, `playing`, `paused`, `currentTime`,
  `duration`, `volume`, `muted`, `bufferedAmount`, `fullscreen`, `progress`
  (0 to 100), `isBuffering`, `live`.
- Methods: `play`, `pause`, `seek`, `load`, `unload`, `setVolume`, `setMuted`,
  `setPoster`, `requestFullscreen`, `exitFullscreen`, `toggleFullscreen`,
  `getQualities`, `setQuality`, `getCurrentQuality`.

The state values follow the core player's state. `playing` turns true once
playback has started, not when `play()` is called, and stays false when the
browser refuses to play (unmuted autoplay, for example). `onPlay` also fires for
a `play()` the browser then refuses, so read `playing` to know whether it took
effect.

The config takes the same settings and event callbacks as the component's
props. For anything else, use `player`, the core player.

### Next.js and React Server Components

The built file starts with `'use client'`, so you can render `<ScarlettPlayer>`
from a Server Component. Callbacks (`onReady`, `onTimeUpdate`, ...), a ref,
`plugins` and the hook all need a Client Component, so put them in a file that
starts with `'use client'`, as in the examples above.

## Props

The component takes the embed config as props: the same options as the CDN
embed's data attributes, written in camelCase (`src`, `type`, `poster`,
`autoplay`, `muted`, `loop`, `controls`, `brandColor`, `aspectRatio`, `title`,
`playlist`, `analytics`, `captions`, `chapters`, `clips`, `watermark` and the
rest; the full list is the embed's
[Available Data Attributes](../embed/README.md#available-data-attributes)). The
type is `Partial<EmbedConfig>`, with `EmbedConfig` exported by `@scarlett-player/embed/factory`. On top of
those:

| Prop | Type | Description |
|------|------|-------------|
| `volume` | `number` | Volume, 0 to 1, set on each player as it is created, and live after. Not in the embed config |
| `plugins` | `() => Plugin[]` | Extra plugins, see [Extra plugins](#extra-plugins) |
| `className` | `string` | Class for the `<div>` the component renders |
| `style` | `CSSProperties` | Inline style for the `<div>` the component renders |

The embed's own `className` setting (a class on the player's container inside
that `<div>`) is available through the hook, which has no `<div>` of its own.

No player exists until there is a `src` or a `playlist`. An empty `src` counts
as no source.

## Live and build-time settings

`src`, `poster`, `muted`, `autoplay` and `volume` update the running player.
Removing `poster`, `muted` or `autoplay` returns it to its default: no poster
(or the `artwork`, when set), unmuted, no autoplay. Removing `volume` leaves the
player's volume as it is.

Everything else is read when a player is built: change it and it takes effect
on the next build. To rebuild on purpose, change the component's `key`.

A `src` change calls `load()` on the running player, unless the config the
player was built with, or the latest one, has a setting that belongs to one
source: analytics, clips, chapters, caption sources, a playlist,
title/artist/album/artwork, a share or embed URL, a start time or a playback
rate. Then the player is rebuilt from the latest props, so analytics never
reports the next video under the old ID.

- A rebuild waits for the old player's `destroy()` before building the new one.
- Nothing waits for a pending load. Unmounting or clearing the last source
  destroys the player at once; setting a source again builds a new one.
- Changes in one render are applied once, and a new config object or new
  callback functions on every render never rebuild the player.
- Each build renders into its own child `<div>`, removed on teardown.

After `destroy()` through the ref, a `player.destroy()` called on the core
player, or a build that failed, no player is built again for the same source.
The next player is built when `src` changes (or is cleared and set again) or the
component mounts again. `destroy()` also cancels a build still pending, such as a
rebuild waiting for the old player.

## Events

Events are callback props, named after the Vue wrapper's events in React's
spelling. The latest callback is always the one called.

| Prop | Payload | Description |
|------|---------|-------------|
| `onReady` | `ScarlettPlayer` | A build finished initialising |
| `onPlay` | - | Playback started |
| `onPause` | - | Playback paused |
| `onSeeking` | `{ time: number }` | A seek started |
| `onSeeked` | - | A seek finished |
| `onTimeUpdate` | `{ currentTime: number }` | The position moved |
| `onVolumeChange` | `{ volume: number, muted: boolean }` | Volume or mute changed |
| `onRateChange` | `{ rate: number }` | Playback rate changed |
| `onEnded` | - | Playback reached the end |
| `onError` | the player's error, or an `Error` when a build failed | An error occurred |
| `onLoaded` | the core `media:loaded` payload | A source loaded |
| `onLoadedMetadata` | the core `media:loadedmetadata` payload (`{ duration: number }`) | A source's metadata loaded |
| `onQualityChange` | `{ quality: string, auto: boolean }` | The quality level changed |
| `onQualityLevels` | the core `quality:levels` payload | The available quality levels are known |
| `onFullscreenChange` | `{ fullscreen: boolean }` | Fullscreen was entered or left |
| `onDestroy` | - | A player was destroyed: on unmount, on a rebuild, or through `destroy()` |

The hook takes the same callbacks in its config.

## Ref methods

The ref (`ScarlettPlayerRef`) gives the same API as the Vue component's
exposed one. Methods act on the current player. Before there is a player they
do nothing, and the getters return defaults.

- `play()` - Start playback
- `pause()` - Pause playback
- `seek(time: number)` - Seek to time in seconds
- `load(src: string, options?: LoadOptions)` - Load a source on the current player, with per-load options (`options.autoplay` decides for this load only). The `src` prop is not changed; setting `src` to the same source in the same render does not load it a second time
- `unload()` - Leave the current source and keep the player for the next `load()`
- `setVolume(volume: number)` - Set the running player's volume (the `volume` prop is not changed)
- `setMuted(muted: boolean)` - Set the running player's muted state (the `muted` prop is not changed)
- `setPoster(url: string)` - Set the running player's poster ('' clears it)
- `setPlaybackRate(rate: number)` - Set playback speed
- `getQualities()` - Get available quality levels
- `setQuality(index: number)` - Set quality level (-1 for auto)
- `getCurrentQuality()` - Get current quality index
- `requestFullscreen()` - Enter fullscreen
- `exitFullscreen()` - Exit fullscreen
- `toggleFullscreen()` - Toggle fullscreen
- `requestAirPlay()` - Show the AirPlay picker (needs the AirPlay plugin)
- `requestChromecast()` - Request a Chromecast session (needs the Chromecast plugin)
- `stopCasting()` - Stop casting
- `seekToLive()` - Seek to the live edge (for live streams)
- `getState()` - Get the current state snapshot
- `getPlugin(name: string)` - Get a plugin instance
- `registerPlugin(plugin: Plugin)` - Register a plugin on the current player only (use `plugins` to have it on every build)
- `destroy()` - Destroy the current player and remove its container. Returns a promise that resolves when the player has been destroyed. See the rule above for when the next player is built

Read-only state: `player`, `playing`, `paused`, `currentTime`, `duration`,
`volume`, `muted`, `playbackRate`, `bufferedAmount`, `fullscreen`, `live`,
`autoplay`.

`player` is the core `ScarlettPlayer` of the current build, from the moment it
is created (before its first load finishes), or `null` when there is none. A
rebuild replaces it, so read it again after `onReady` rather than keeping it.

## Extra plugins

Plugins the embed does not carry, such as Chromecast, AirPlay and WHEP, go
through the `plugins` prop: a function that returns them. It is called once for
every build, so each player gets its own instances, and they are registered
before the player initialises. A change takes effect on the next build.

```tsx
'use client';

import { ScarlettPlayer } from '@scarlett-player/react';
import { chromecastPlugin } from '@scarlett-player/chromecast';
import { airplayPlugin } from '@scarlett-player/airplay';

const castPlugins = () => [chromecastPlugin(), airplayPlugin()];

export function Video() {
  return <ScarlettPlayer src="https://example.com/video.m3u8" plugins={castPlugins} />;
}
```

The player otherwise carries every plugin the embed's Full build has, plus
chapters and clips, which turn on only when configured (clips also need
`csrf: 'meta'`). There are no addon files to load.

## Sizing

The component renders one `<div>` and takes the width of its container. A video
player keeps its aspect ratio (`aspectRatio`, 16:9 by default), and an audio
player has a fixed height (120px, or 64px for `audio-mini`).

The player's size is set on the child `<div>` it renders into, not on the
component's `<div>`, so a CSS height on `className` or `style` alone does not
resize the player. To give it a height of your own, set the `height` prop too,
for example:

```tsx
<ScarlettPlayer src="https://example.com/video.m3u8" height="100%" style={{ height: 480 }} />
```

## Server rendering and StrictMode

Importing the package builds nothing and touches no DOM. The embed factory is
imported inside an effect when the first player is built, so the server renders
a plain empty `<div>` and the player is built in the browser after hydration.

Under StrictMode, the extra mount and cleanup build one player, not two: changes
are applied at the end of the tick, so a mount that is cleaned up first never
creates a player.

## TypeScript Support

```typescript
import type {
  ScarlettPlayerEventHandlers,
  ScarlettPlayerMethods,
  ScarlettPlayerOptions,
  ScarlettPlayerPluginsFactory,
  ScarlettPlayerProps,
  ScarlettPlayerRef,
  UseScarlettPlayerConfig,
  UseScarlettPlayerResult,
} from '@scarlett-player/react';
```

`EmbedConfig` comes from `@scarlett-player/embed/factory`; `ScarlettPlayer`,
`LoadOptions`, `Plugin` and `QualityLevel` from `@scarlett-player/core`.

## Development

`pnpm --filter @scarlett-player/react run test` runs the suite twice, on React
19 and on React 18. The React 18 run needs Node 22.15 or later
(`module.registerHooks`).

## License

MIT

## Credits

Built with Scarlett Player - Modular. Extensible. Yours.
