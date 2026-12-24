# @scarlett-player/element

The `<scarlett-player>` custom element for Scarlett Player. It builds the same
player as the CDN embed, from the same attributes, and works in plain HTML or
with any framework that renders DOM elements.

> **Docs:** [scarlettplayer.com/documentation](https://scarlettplayer.com/documentation/) · **For AI coding agents:** [llms.txt](https://scarlettplayer.com/llms.txt) (index) and [llms-full.txt](https://scarlettplayer.com/llms-full.txt) (every guide as one Markdown file)

## Installation

```bash
npm install @scarlett-player/element
```

This also installs `@scarlett-player/core` and `@scarlett-player/embed` (normal
dependencies, not peers), and through the embed every plugin the embed uses and
`hls.js`. The element is built on the embed's
[factory](../embed/README.md#factory-npm-for-bundlers-and-wrappers).

The element is published to npm only, as ES modules for a bundler. There is no
CDN file for it; CDN pages use the [embed builds](../embed/README.md#cdn-usage-recommended-for-embeds).

## Two imports

| Import | What it does |
|--------|--------------|
| `@scarlett-player/element` | Exports the `ScarlettPlayerElement` class, its types, `TAG_NAME` (`'scarlett-player'`) and `VERSION`. Registers nothing, and is safe to import in Node (server rendering): nothing at module scope touches `customElements`, `window` or the document. |
| `@scarlett-player/element/define` | Registers `<scarlett-player>` and re-exports everything above. Registration is skipped when the tag is already defined, so importing it twice never throws, and it does nothing where there is no `customElements` (Node). It is the package's only `sideEffects` entry, so bundlers keep the import. |

To use a tag name of your own, import the class from `.` and register it
yourself:

```typescript
import { ScarlettPlayerElement } from '@scarlett-player/element';

customElements.define('my-player', ScarlettPlayerElement);
```

## Quick Start

### Plain HTML (with a bundler)

```html
<scarlett-player
  src="https://example.com/video.m3u8"
  poster="https://example.com/poster.jpg"
  data-brand-color="#e50914"
></scarlett-player>

<script type="module">
  import '@scarlett-player/element/define';
</script>
```

### From script

```typescript
import '@scarlett-player/element/define';

const el = document.createElement('scarlett-player'); // typed as ScarlettPlayerElement
el.src = 'https://example.com/video.m3u8';
el.muted = true;
el.volume = 0.5;

el.addEventListener(
  'ready',
  () => {
    console.log('Player ready', el.player);
    void el.play();
  },
  { once: true }
);

document.querySelector('#stage')!.append(el);
```

No player exists until the element is in the document and has a usable `src`
or playlist, from an attribute or a property. Changes made in the same tick are
applied once, the first build included, so properties set on the line after the
element is created or upgraded still count. That also means `el.player` is still
`null` right after `append()`, and `play()` does nothing without a player: call
it from a `ready` listener, or set `autoplay` before appending.

## Attributes

The element reads exactly the attributes the CDN embed reads, with the same
names and values: its `observedAttributes` is the factory's
`PARSED_ATTRIBUTES`. The full list, with what each does, is in the embed's
[Available Data Attributes](../embed/README.md#available-data-attributes) and
the sections after it. In short:

- Source and type: `data-src` (or `src`, `href`), `data-type` (or `type`:
  `video`, `audio`, `audio-mini`).
- Playback: `data-autoplay`, `data-muted`, `data-controls`,
  `data-big-play-button`, `data-gestures`, `data-keyboard`, `data-loop` (each
  also without `data-`), `data-playback-rate`, `data-start-time`,
  `data-hide-delay`. A boolean is on when present, unless its value is exactly
  `"false"`.
- Media and metadata: `data-poster`, `data-artwork`, `data-title`,
  `data-artist`, `data-album` (each also without `data-`), `data-playlist`
  (JSON).
- Look and size: `data-brand-color` (or `data-color`, `color`),
  `data-brand-text-color` (or `brand-text-color`), `data-primary-color`,
  `data-background-color`, `data-width`, `data-height`, `data-aspect-ratio`,
  `data-class`.
- Sharing: `data-share-url`, `data-embed-base-url` (each also without `data-`).
- Analytics, captions, chapters and clips: the `data-analytics-*`,
  `data-captions*`, `data-chapters` and `data-clips-*` attributes.

There are no element-only attribute names. Prefer `data-title` to `title`:
`title` is also the global HTML attribute, so the browser shows it as a
tooltip over the player.

The element carries every plugin the embed's Full build has, plus chapters and
clips, which turn on only when configured (clips also need
`data-clips-csrf="meta"`). There are no addon files to load.

## Properties

| Property | Type | Attribute it overrides | Description |
|----------|------|------------------------|-------------|
| `src` | `string` | `data-src`, `src`, `href` | Source URL |
| `poster` | `string` | `data-poster`, `poster` | Poster image URL |
| `muted` | `boolean` | `data-muted`, `muted` | Muted |
| `autoplay` | `boolean` | `data-autoplay`, `autoplay` | Autoplay |
| `playlist` | `PlaylistItem[]` | `data-playlist` | Playlist items |
| `volume` | `number` | (property only) | Volume, 0 to 1, set on each player as it is created |
| `watermark` | `WatermarkConfig` | (property only) | Watermark overlay |
| `plugins` | `() => Plugin[]` | (property only) | Extra plugins, see [Extra plugins](#extra-plugins) |

A property you set wins over its attribute. Setting it to `null` or
`undefined` hands back to the attribute. `el.src = ''` means no source, even
when a `src` attribute is present (a playlist, if there is one, still plays). `PlaylistItem` and `WatermarkConfig` are
exported by `@scarlett-player/embed/factory`.

Reading `src` and `poster` gives the property, else the attribute, else `''`.
Reading `muted`, `autoplay` and `volume` gives the running player's value, or
the configured one before there is a player (`volume` defaults to 1).

## Live and build-time settings

`src`, `poster`, `muted`, `autoplay` and `volume` update the running player,
from an attribute or a property. Removing `poster`, `muted` or `autoplay`
returns it to its default: no poster (or the `artwork`, when set), unmuted, no
autoplay.

Everything else is read when a player is built: change it and it takes effect
on the next build.

A `src` change calls `load()` on the running player, unless the config the
player was built with, or the latest one, has a setting that belongs to one
source: analytics, clips, chapters, caption sources, a playlist,
title/artist/album/artwork, a share or embed URL, a start time or a playback
rate. Then the player is rebuilt from the latest config, so analytics never
reports the next video under the old ID.

- A rebuild waits for the old player's `destroy()` before building the new one.
- Nothing waits for a pending load. Removing the element or its last source
  destroys the player at once; setting a source again builds a new one.
- Moving the element in the DOM keeps the player.
- If you destroy the player yourself (`el.player.destroy()`), the element drops
  it and removes its container. It builds a new one when the source changes,
  when the element is reconnected, or on the next change after `el.destroy()`;
  a change to anything else does not bring the old source back.
- Each build renders into its own child `<div>` of the element, removed on
  teardown.

## Events

Every event is a `CustomEvent` dispatched on the element, with the payload in
`detail`. They do not bubble and are not composed, so listen on the element
itself. The names match the Vue wrapper's events, with one exception: fullscreen
is `scarlettfullscreenchange`, not `fullscreenchange`. The browser's own
`fullscreenchange` (a plain `Event` with no `detail`) bubbles out of the player
and through the element, so the player's event needs a name of its own.

| Event | `detail` | Description |
|-------|----------|-------------|
| `ready` | `ScarlettPlayer` | A build finished initialising |
| `play` | - | Playback started |
| `pause` | - | Playback paused |
| `seeking` | `{ time: number }` | A seek started |
| `seeked` | - | A seek finished |
| `timeupdate` | `{ currentTime: number }` | The position moved; read `duration` from the element |
| `volumechange` | `{ volume: number, muted: boolean }` | Volume or mute changed |
| `ratechange` | `{ rate: number }` | Playback rate changed |
| `ended` | - | Playback reached the end |
| `error` | the player's error, or an `Error` when a build failed | An error occurred |
| `loaded` | the core `media:loaded` payload | A source loaded |
| `loadedmetadata` | the core `media:loadedmetadata` payload | A source's metadata loaded |
| `qualitychange` | `{ quality: string, auto: boolean }` | The quality level changed |
| `qualitylevels` | the core `quality:levels` payload | The available quality levels are known |
| `scarlettfullscreenchange` | `{ fullscreen: boolean }` | Fullscreen was entered or left |
| `destroy` | - | A player was destroyed: on teardown, on a rebuild, or through `destroy()` |

In TypeScript, `ScarlettPlayerElementEventMap` gives each event's type.
`addEventListener` does not know the element's events, so cast in the
listener. TypeScript's DOM types already map `error` to `ErrorEvent`, so type
that listener's parameter as `Event` before casting:

```typescript
import type { ScarlettPlayerElementEventMap } from '@scarlett-player/element';

el.addEventListener('timeupdate', (event) => {
  const { currentTime } = (event as ScarlettPlayerElementEventMap['timeupdate']).detail;
});

el.addEventListener('error', (event: Event) => {
  const error = (event as ScarlettPlayerElementEventMap['error']).detail;
});
```

## Methods

The methods match the Vue component's exposed API and act on the current
player. Before there is a player they do nothing, and the getters return
defaults.

- `play()` - Start playback
- `pause()` - Pause playback
- `seek(time: number)` - Seek to time in seconds
- `load(src: string, options?: LoadOptions)` - Load a source on the current player, with per-load options (`options.autoplay` decides for this load only). The `src` property and attributes are not changed
- `unload()` - Leave the current source and keep the player for the next `load()`
- `setVolume(volume: number)` - Set the running player's volume (the `volume` property is not changed)
- `setMuted(muted: boolean)` - Set the running player's muted state (the `muted` property is not changed)
- `setPoster(url: string)` - Set the running player's poster ('' clears it)
- `setPlaybackRate(rate: number)` - Set playback speed
- `getQualities()` - Get available quality levels
- `setQuality(index: number)` - Set quality level (-1 for auto)
- `getCurrentQuality()` - Get current quality index
- `requestFullscreen()` - Enter fullscreen. It replaces the element's native `requestFullscreen()`, so the player's own fullscreen handling and events are used
- `exitFullscreen()` - Exit fullscreen
- `toggleFullscreen()` - Toggle fullscreen
- `requestAirPlay()` - Show the AirPlay picker (needs the AirPlay plugin)
- `requestChromecast()` - Request a Chromecast session (needs the Chromecast plugin)
- `stopCasting()` - Stop casting
- `seekToLive()` - Seek to the live edge (for live streams)
- `getState()` - Get the current state snapshot
- `getPlugin(name: string)` - Get a plugin instance
- `registerPlugin(plugin: Plugin)` - Register a plugin on the current player only (use `plugins` to have it on every build)
- `destroy()` - Destroy the current player and remove its container. Returns a promise that resolves when the player has been destroyed. The next change to an attribute or property, or reconnecting the element, builds a new player; a change or build still pending when `destroy()` is called does not

Read-only state: `playing`, `paused`, `currentTime`, `duration`,
`playbackRate`, `bufferedAmount`, `fullscreen`, `live`.

### The core player

`el.player` is the core `ScarlettPlayer` of the current build, from the moment
it is created (before its first load finishes), or `null` when there is none.
Use it for anything not on the element. A rebuild replaces it, so read it again
after a `ready` event rather than keeping it.

## Extra plugins

Plugins the embed does not carry, such as Chromecast, AirPlay and WHEP, go
through the `plugins` property: a function that returns them. It is called
once for every build, so each player gets its own instances, and they are
registered before the player initialises. A change takes effect on the next
build.

```typescript
import '@scarlett-player/element/define';
import { chromecastPlugin } from '@scarlett-player/chromecast';
import { airplayPlugin } from '@scarlett-player/airplay';

const el = document.querySelector('scarlett-player')!;
el.plugins = () => [chromecastPlugin(), airplayPlugin()];
```

Set it in the same tick as the element gets its source (for example on the
line after the `/define` import) and the first player has them too.

## Sizing

The element is `display: block`, through a zero-specificity rule, so your own
CSS wins. It takes the width of its container. A video player keeps its aspect
ratio (`data-aspect-ratio`, 16:9 by default), and an audio player has a fixed
height (120px, or 64px for `audio-mini`).

The player's size is set on the child `<div>` it renders into, not on the
element, so a CSS height on the element alone does not resize the player. To
give it a height of your own, set `data-height`, for example `data-height="100%"`
together with a CSS height on the element:

```html
<scarlett-player
  src="https://example.com/video.m3u8"
  data-height="100%"
  style="height: 480px"
></scarlett-player>
```

## Server rendering

`@scarlett-player/element` is safe to import in Node: it exports the class
without touching the DOM. `@scarlett-player/element/define` also imports
safely in Node and registers nothing there. Render `<scarlett-player>` with its
attributes on the server; the player is built in the browser once the tag is
registered.

## TypeScript Support

```typescript
import type {
  ScarlettPlayerElement,
  ScarlettPlayerElementEventMap,
  ScarlettPlayerPluginsFactory,
} from '@scarlett-player/element';
```

Either import adds `'scarlett-player'` to `HTMLElementTagNameMap`, so
`document.createElement('scarlett-player')` and
`document.querySelector('scarlett-player')` are typed as
`ScarlettPlayerElement`.

## License

MIT

## Credits

Built with Scarlett Player - Modular. Extensible. Yours.
