/**
 * Scarlett Player - Video Only Build
 *
 * Lightweight video player with:
 * - Video UI (full video player controls)
 * - HLS streaming
 * - Native progressive playback (MP4, WebM, MOV, ...)
 * - Sharing (opt in via `shareUrl`)
 *
 * Does NOT include: Audio UI, Analytics, Playlist, Media Session
 * Use embed.js for full features or embed.audio.js for audio.
 *
 * Chapters and clips are addons: load `embed.addon.chapters` /
 * `embed.addon.clips` after this file and they register through `use()`.
 * Watermark and share are still bundled here, but deprecated as of 1.28:
 * load `embed.addon.watermark` / `embed.addon.share` beside this file to take
 * over from the bundled copies, and to keep them in 2.0.0.
 *
 * @packageDocumentation
 */

import { createHLSPlugin } from '@scarlett-player/hls';
import { createNativePlugin } from '@scarlett-player/native';
import { uiPlugin, accentTextTone, registerControl, unregisterControl } from '@scarlett-player/ui';
import { createWatermarkPlugin } from '@scarlett-player/watermark';
import { createCaptionsPlugin } from '@scarlett-player/captions';
import { createGesturesPlugin } from '@scarlett-player/gestures';
import { createSharePlugin } from '@scarlett-player/share';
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

const VERSION = `${PKG_VERSION}-video`;

const AVAILABLE_TYPES: PlayerType[] = ['video'];

const pluginCreators: PluginCreators = {
  hls: createHLSPlugin,
  native: createNativePlugin,
  videoUI: uiPlugin,
  accentTextTone,
  watermark: createWatermarkPlugin,
  captions: createCaptionsPlugin,
  gestures: createGesturesPlugin,
  share: createSharePlugin,
  // Audio UI not available in this build
  // Analytics not available in this build
  // Playlist not available in this build
  // Media Session not available in this build
};

// Create and expose global API
const ScarlettPlayerAPI: ScarlettPlayerGlobal = createScarlettPlayerAPI(
  pluginCreators,
  AVAILABLE_TYPES,
  VERSION,
  // The addon runtime hands addons THIS bundle's control registry, so a
  // control an addon registers lands in this build's control bar.
  { registerControl, unregisterControl },
  // 1.28: the two plugins this build still carries but deprecates. See the
  // full entry for what the list does.
  { deprecatedBundled: ['watermark', 'share'] }
);

if (typeof window !== 'undefined') {
  window.ScarlettPlayer = ScarlettPlayerAPI;
}

// Auto-initialize on DOMContentLoaded
setupAutoInit(pluginCreators, AVAILABLE_TYPES);

export default ScarlettPlayerAPI;
