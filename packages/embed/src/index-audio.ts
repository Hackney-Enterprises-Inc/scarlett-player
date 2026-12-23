/**
 * Scarlett Player - Audio Only Build
 *
 * Audio player with:
 * - Audio UI (full + mini layouts)
 * - HLS streaming (hls.js/light)
 * - Native progressive playback (MP3, AAC, M4A, WAV, ...)
 * - Playlist management
 * - Media Session (lock screen controls)
 *
 * Does NOT include: Video UI, Analytics
 * Use embed.js for full features or embed.video.js for video.
 *
 * Playlist and media session stay bundled here past 2.0.0 as well (O2: they
 * are why this build exists), so they are not deprecated and `use()` still
 * refuses them as already provided. Analytics is the one plugin this build
 * never carries: load `embed.addon.analytics` for beacons.
 *
 * @packageDocumentation
 */

// hls.js/light, not the full build. The light build of hls.js drops in-stream
// subtitle parsing, ID3 tag parsing and EME/DRM. This build ships no captions
// plugin and audio embeds are not DRM sources, so ID3 timed metadata is the one
// capability an audio embed gives up for the smaller bundle (documented in
// README.md under "Audio build: hls.js/light").
import { createHLSPlugin } from '@scarlett-player/hls/light';
import { createNativePlugin } from '@scarlett-player/native';
import { createAudioUIPlugin } from '@scarlett-player/audio-ui';
import { createPlaylistPlugin } from '@scarlett-player/playlist';
import { createMediaSessionPlugin } from '@scarlett-player/media-session';
import type { ScarlettPlayerGlobal, PlayerType } from './types';
import { createScarlettPlayerAPI, setupAutoInit, type PluginCreators } from './create-embed';
import { PKG_VERSION } from './version';
import './global';

// Re-export types
export type { EmbedConfig, EmbedPlayerOptions, ScarlettPlayerGlobal, PlayerType } from './types';
export {
  parseDataAttributes,
  applyContainerStyles,
  aspectRatioToPercent,
  DEFAULT_ASPECT_RATIO,
} from './parser';

const VERSION = `${PKG_VERSION}-audio`;

const AVAILABLE_TYPES: PlayerType[] = ['audio', 'audio-mini'];

const pluginCreators: PluginCreators = {
  hls: createHLSPlugin,
  native: createNativePlugin,
  audioUI: createAudioUIPlugin,
  playlist: createPlaylistPlugin,
  mediaSession: createMediaSessionPlugin,
  // Video UI not available in this build
  // Analytics not available in this build
  // Share not available in this build: the share button is a registered
  // control in @scarlett-player/ui, and the audio UIs render a fixed template
  // with no control registry, so there is nowhere to put it.
};

// Create and expose global API
const ScarlettPlayerAPI: ScarlettPlayerGlobal = createScarlettPlayerAPI(
  pluginCreators,
  AVAILABLE_TYPES,
  VERSION
  // No UI functions: this build ships no @scarlett-player/ui. `use()` and
  // `addonRuntime` still exist, so an addon loaded beside it registers and
  // createEmbedPlayer then warns that the addon needs a video build.
  //
  // No `deprecatedBundled` either: O2 keeps playlist and media session in
  // this build for 2.0.0, so they are not deprecated and `use()` refuses them
  // with "already provided by this build", as SCAR-EMBED-3 does today.
);

if (typeof window !== 'undefined') {
  window.ScarlettPlayer = ScarlettPlayerAPI;
}

// Auto-initialize on DOMContentLoaded
setupAutoInit(pluginCreators, AVAILABLE_TYPES);

export default ScarlettPlayerAPI;
