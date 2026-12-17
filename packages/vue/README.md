# @scarlett-player/vue

Vue 3 component wrapper for Scarlett Player.

> **Docs:** [scarlettplayer.com/documentation](https://scarlettplayer.com/documentation/) · **For AI coding agents:** [llms.txt](https://scarlettplayer.com/llms.txt) (index) and [llms-full.txt](https://scarlettplayer.com/llms-full.txt) (every guide as one Markdown file)

## Installation

```bash
npm install @scarlett-player/vue @scarlett-player/core
```

Requires `@scarlett-player/core` 1.18.0 or later (peer range `^1.18.0`), and
Vue 3.3 or later.

## Quick Start

### Basic Component Usage

```vue
<template>
  <div class="video-container">
    <ScarlettPlayer
      ref="playerRef"
      :src="videoUrl"
      :autoplay="false"
      :plugins="plugins"
      @ready="onPlayerReady"
      @play="onPlay"
      @pause="onPause"
      @timeupdate="onTimeUpdate"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { ScarlettPlayerComponent as ScarlettPlayer } from '@scarlett-player/vue';
import { createHLSPlugin } from '@scarlett-player/hls';
import { createNativePlugin } from '@scarlett-player/native';
import { uiPlugin } from '@scarlett-player/ui';

const playerRef = ref();
const videoUrl = ref('https://example.com/video.m3u8');

const plugins = [
  createHLSPlugin(),
  createNativePlugin(),
  uiPlugin({
    theme: {
      accentColor: '#e50914',
    },
  }),
];

function onPlayerReady(player) {
  console.log('Player ready!', player);
}

function onPlay() {
  console.log('Playing');
}

function onPause() {
  console.log('Paused');
}

function onTimeUpdate({ currentTime }) {
  const duration = playerRef.value?.player?.duration ?? 0;
  console.log(`Time: ${currentTime}s / ${duration}s`);
}

// Control player programmatically
async function playVideo() {
  await playerRef.value?.play();
}

function pauseVideo() {
  playerRef.value?.pause();
}

function seekTo(time: number) {
  playerRef.value?.seek(time);
}
</script>

<style scoped>
.video-container {
  width: 100%;
  max-width: 1280px;
  aspect-ratio: 16 / 9;
}
</style>
```

### Using the Composable API

For more control and reactive state management:

```vue
<template>
  <div>
    <div ref="containerRef" class="video-container"></div>

    <div class="controls">
      <button @click="play" :disabled="playing">Play</button>
      <button @click="pause" :disabled="!playing">Pause</button>
      <button @click="toggleFullscreen">Fullscreen</button>

      <div class="time">
        {{ formatTime(currentTime) }} / {{ formatTime(duration) }}
      </div>

      <input
        type="range"
        :value="currentTime"
        :max="duration"
        @input="seek($event.target.value)"
      />

      <div class="volume">
        <button @click="setMuted(!muted)">
          {{ muted ? 'Unmute' : 'Mute' }}
        </button>
        <input
          type="range"
          :value="volume"
          min="0"
          max="1"
          step="0.1"
          @input="setVolume($event.target.value)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useScarlettPlayer } from '@scarlett-player/vue';
import { createHLSPlugin } from '@scarlett-player/hls';
import { createNativePlugin } from '@scarlett-player/native';
import { uiPlugin } from '@scarlett-player/ui';

const containerRef = ref<HTMLElement | null>(null);

const {
  player,
  isReady,
  playing,
  paused,
  currentTime,
  duration,
  volume,
  muted,
  fullscreen,
  play,
  pause,
  seek,
  setVolume,
  setMuted,
  toggleFullscreen,
} = useScarlettPlayer({
  container: containerRef,
  src: 'https://example.com/video.m3u8',
  plugins: [
    createHLSPlugin(),
    createNativePlugin(),
    uiPlugin(),
  ],
  autoInit: true,
});

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
</script>

<style scoped>
.video-container {
  width: 100%;
  max-width: 1280px;
  aspect-ratio: 16 / 9;
  background: #000;
}

.controls {
  margin-top: 1rem;
  display: flex;
  gap: 1rem;
  align-items: center;
}
</style>
```

## Component Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `src` | `string` | - | Video source URL |
| `poster` | `string` | - | Poster image URL, shown until the first frame. Reactive: changing it calls `setPoster()`, unsetting it clears the image |
| `autoplay` | `boolean` | `false` | Auto-play video on load |
| `loop` | `boolean` | `false` | Loop playback |
| `volume` | `number` | `1.0` | Initial volume (0-1) |
| `muted` | `boolean` | `false` | Start muted |
| `logLevel` | `'debug' \| 'info' \| 'warn' \| 'error'` | `'warn'` | Console log level |
| `plugins` | `Plugin[]` | `[]` | Scarlett Player plugins |
| `options` | `PlayerOptions` | `{}` | Additional player options, merged over the props above. Construction-time only (see below) |

`src`, `poster`, `volume`, `muted` and `autoplay` are watched and applied to the
running player. `options` is not: it is merged once, when the player is constructed.
There is no way to re-apply it to a live instance, because plugins cannot be
re-registered, so change one of the watched props at runtime, or re-key the
component to rebuild the player with new options.

## Component Events

| Event | Payload | Description |
|-------|---------|-------------|
| `ready` | `ScarlettPlayer` | Player initialized and ready |
| `play` | - | Playback started |
| `pause` | - | Playback paused |
| `seeking` | `{ time: number }` | Seeking to new time |
| `seeked` | - | Seek completed |
| `timeupdate` | `{ currentTime: number }` | Time updated |
| `volumechange` | `{ volume: number, muted: boolean }` | Volume/mute changed |
| `ratechange` | `{ rate: number }` | Playback rate changed |
| `ended` | - | Playback ended |
| `error` | `PlayerError` (from the player) or `Error` (init failed) | Error occurred |
| `loaded` | `{ src: string, type: string, reason?: 'native-pause-resume' }` | Media loaded. `reason` is absent on an ordinary load; `'native-pause-resume'` marks the load that resumes a native live source the HLS plugin released after a long pause (`nativePauseReleaseMs`) |
| `loadedmetadata` | `{ duration: number }` | Metadata loaded |
| `qualitychange` | `{ quality: string, auto: boolean }` | Quality level changed |
| `qualitylevels` | `{ levels: Array<{ id: string, label: string }> }` | Quality levels available |
| `fullscreenchange` | `{ fullscreen: boolean }` | Fullscreen state changed |
| `destroy` | - | Player destroyed |

## Component Methods (via ref)

Access player methods via template ref:

```vue
<template>
  <ScarlettPlayer ref="playerRef" />
</template>

<script setup>
const playerRef = ref();

// The underlying ScarlettPlayer instance, for anything not proxied below
playerRef.value.player;

// Access methods
playerRef.value.play();
playerRef.value.pause();
playerRef.value.seek(30);
playerRef.value.setVolume(0.5);
playerRef.value.setMuted(true);
playerRef.value.setQuality(2);
playerRef.value.requestFullscreen();
</script>
```

### Available Methods

- `play()` - Start playback
- `pause()` - Pause playback
- `seek(time: number)` - Seek to time in seconds
- `load(src: string, options?: LoadOptions)` - Load new source. `options.autoplay` plays (`true`) or stays paused (`false`) for this load only; omitted, the player's current autoplay state decides (the `autoplay` prop sets it). Setting the `src` prop to the same source in the same update does not load it a second time
- `unload()` - Leave the current source and keep the player: core's [`unload()`](../core/README.md#unload) (destroys the provider, resets the player to its empty state, emits `source:unloaded`). Ready for the next `load()`; a no-op before mounting
- `setVolume(volume: number)` - Set volume (0-1)
- `setMuted(muted: boolean)` - Set muted state
- `setPoster(url: string)` - Set the poster ('' clears it)
- `setPlaybackRate(rate: number)` - Set playback speed
- `getQualities()` - Get available quality levels
- `setQuality(index: number)` - Set quality level (-1 for auto)
- `getCurrentQuality()` - Get current quality index
- `requestFullscreen()` - Enter fullscreen
- `exitFullscreen()` - Exit fullscreen
- `toggleFullscreen()` - Toggle fullscreen
- `requestAirPlay()` - Show AirPlay picker
- `requestChromecast()` - Request Chromecast session
- `stopCasting()` - Stop casting
- `seekToLive()` - Seek to live edge (for live streams)
- `getState()` - Get current state snapshot
- `getPlugin(name: string)` - Get plugin instance
- `registerPlugin(plugin: Plugin)` - Register new plugin
- `destroy()` - Destroy player instance

## Composable API

The `useScarlettPlayer` composable provides reactive state and methods:

```typescript
const {
  // Instance
  player,
  isReady,
  error,

  // Reactive state
  playing,
  paused,
  currentTime,
  duration,
  volume,
  muted,
  bufferedAmount,
  fullscreen,
  live,
  progress,
  isBuffering,

  // Methods
  init,
  play,
  pause,
  seek,
  load,
  unload,
  setVolume,
  setMuted,
  setPoster,
  requestFullscreen,
  exitFullscreen,
  toggleFullscreen,
  getQualities,
  setQuality,
  getCurrentQuality,
} = useScarlettPlayer(options);
```

Inside a component's `setup()` the composable mounts the player for you
(unless `autoInit: false`) and destroys it before unmount. Called anywhere
else (a store, a plain module, a test), there is no component lifecycle to
hook, so it registers none: call `init()` yourself and destroy the player
through `player.value.destroy()` when you are done with it.

`load(src, options?)` forwards its options to core's `load()`, so
`load(src, { autoplay: false })` keeps the next source paused whatever the
`autoplay` option says, for that load only. It does nothing before `init()`.

```typescript
import type { LoadOptions } from '@scarlett-player/core';

const next: LoadOptions = { autoplay: false };
await load('https://cdn.example.com/next.m3u8', next);
```

`unload()` calls core's `unload()`: the provider is destroyed (a WHEP session
closes, HLS stops loading) and the player keeps running for the next `load()`.
`playing`, `paused`, `currentTime`, `duration`, `bufferedAmount` and `error`
reset when the player emits `source:unloaded`. It does nothing before
`init()`.

## Global Plugin Installation

You can register the component globally:

```typescript
import { createApp } from 'vue';
import { ScarlettPlayerPlugin } from '@scarlett-player/vue';
import App from './App.vue';

const app = createApp(App);
app.use(ScarlettPlayerPlugin);
app.mount('#app');
```

Then use it without importing:

```vue
<template>
  <ScarlettPlayer :src="videoUrl" :plugins="plugins" />
</template>
```

## TypeScript Support

Full TypeScript support with exported types:

```typescript
import type {
  ScarlettPlayer,
  PlayerOptions,
  QualityLevel,
  ScarlettPlugin,
  EventName,
  StateStore,
} from '@scarlett-player/vue';
```

## Examples

### Custom Controls

```vue
<template>
  <div class="player-wrapper">
    <ScarlettPlayer
      ref="playerRef"
      :src="videoUrl"
      :plugins="plugins"
      @timeupdate="onTimeUpdate"
    />

    <!-- Custom UI overlay -->
    <div class="custom-controls">
      <button @click="playPause">
        {{ playing ? 'Pause' : 'Play' }}
      </button>

      <div class="progress-bar" @click="handleProgressClick">
        <div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
      </div>

      <select @change="handleQualityChange">
        <option value="-1">Auto</option>
        <option
          v-for="(quality, index) in qualities"
          :key="index"
          :value="index"
        >
          {{ quality.label }}
        </option>
      </select>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { ScarlettPlayerComponent as ScarlettPlayer } from '@scarlett-player/vue';
import { createHLSPlugin } from '@scarlett-player/hls';
import { uiPlugin } from '@scarlett-player/ui';

const playerRef = ref();
const videoUrl = ref('https://example.com/video.m3u8');
const playing = ref(false);
const currentTime = ref(0);
const duration = ref(0);
const qualities = ref([]);

const plugins = [
  createHLSPlugin(),
  uiPlugin({ hideDelay: 3000 }),
];

const progressPercent = computed(() => {
  if (duration.value === 0) return 0;
  return (currentTime.value / duration.value) * 100;
});

function onTimeUpdate({ currentTime: ct }) {
  currentTime.value = ct;
  duration.value = playerRef.value?.player?.duration ?? 0;
}

function playPause() {
  if (playing.value) {
    playerRef.value?.pause();
  } else {
    playerRef.value?.play();
  }
  playing.value = !playing.value;
}

function handleProgressClick(e: MouseEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const percent = (e.clientX - rect.left) / rect.width;
  const seekTime = percent * duration.value;
  playerRef.value?.seek(seekTime);
}

function handleQualityChange(e: Event) {
  const index = parseInt((e.target as HTMLSelectElement).value);
  playerRef.value?.setQuality(index);
}

function loadQualities() {
  qualities.value = playerRef.value?.getQualities() ?? [];
}
</script>
```

### Live Stream with DVR

```vue
<template>
  <div>
    <ScarlettPlayer
      ref="playerRef"
      :src="liveStreamUrl"
      :autoplay="true"
      :plugins="plugins"
      @loadedmetadata="onMetadataLoaded"
    />

    <button v-if="isLive" @click="goToLive">
      Go to Live
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { ScarlettPlayerComponent as ScarlettPlayer } from '@scarlett-player/vue';
import { createHLSPlugin } from '@scarlett-player/hls';
import { uiPlugin } from '@scarlett-player/ui';

const playerRef = ref();
const liveStreamUrl = ref('https://example.com/live.m3u8');
const isLive = ref(false);

const plugins = [
  createHLSPlugin({ lowLatencyMode: true }),
  uiPlugin(),
];

function onMetadataLoaded() {
  // The payload is { duration }; the live flag lives on the player instance.
  isLive.value = playerRef.value?.player?.live ?? false;
}

function goToLive() {
  playerRef.value?.seekToLive();
}
</script>
```

## Browser Support

- Chrome 80+
- Firefox 78+
- Safari 14+
- Edge 80+

## License

MIT

## Credits

Built with Scarlett Player - Modular. Extensible. Yours.
