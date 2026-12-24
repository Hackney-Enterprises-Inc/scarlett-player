/**
 * `@scarlett-player/embed/factory`: the embed as an importable function, for
 * wrappers (`<scarlett-player>`, the React component) and apps that bundle it.
 *
 * Unlike the CDN entries it sets no `window.ScarlettPlayer`, scans no DOM,
 * runs no auto-init and offers no `use()`: importing it does nothing but
 * define functions, so it is safe to import in Node. Every plugin the full
 * build carries is here with the same defaults, plus chapters and clips,
 * which turn on only when their config is given.
 *
 * Built ESM only, unminified, into `dist/factory/`, with every
 * `@scarlett-player/*` package and `hls.js` left as imports, so the app's
 * bundler resolves one copy of each. A second copy of `@scarlett-player/ui`
 * would carry a second control registry, and the chapters, clip and share
 * buttons would register where the control bar never looks.
 *
 * @packageDocumentation
 */

import type { ScarlettPlayer } from '@scarlett-player/core';
import { createHLSPlugin } from '@scarlett-player/hls';
import { createNativePlugin } from '@scarlett-player/native';
import { uiPlugin, accentTextTone } from '@scarlett-player/ui';
import { createAudioUIPlugin } from '@scarlett-player/audio-ui';
import { createAnalyticsPlugin } from '@scarlett-player/analytics';
import { createPlaylistPlugin } from '@scarlett-player/playlist';
import { createMediaSessionPlugin } from '@scarlett-player/media-session';
import { createWatermarkPlugin } from '@scarlett-player/watermark';
import { createCaptionsPlugin } from '@scarlett-player/captions';
import { createGesturesPlugin } from '@scarlett-player/gestures';
import { createSharePlugin } from '@scarlett-player/share';
import { createChaptersPlugin } from '@scarlett-player/chapters';
import { createClipsPlugin } from '@scarlett-player/clips';
import type { EmbedConfig, PlayerType } from './types';
import { createEmbedPlayer, type EmbedPlayerHooks, type PluginCreators } from './create-embed';

export type {
  EmbedConfig,
  PlayerType,
  PlaylistItem,
  AnalyticsConfig,
  EmbedBeaconPayload,
  WatermarkConfig,
  CaptionsConfig,
  EmbedCaptionColor,
  EmbedCaptionStyle,
  EmbedChapter,
  EmbedChaptersConfig,
  EmbedClipsConfig,
} from './types';
export type { EmbedPlayerHooks } from './create-embed';
export { parseDataAttributes, PARSED_ATTRIBUTES } from './parser';

/** Every player type: the factory carries both UIs. */
const AVAILABLE_TYPES: PlayerType[] = ['video', 'audio', 'audio-mini'];

/**
 * The factory's own creators map.
 *
 * A fresh object, never the one a CDN entry builds, and never handed to
 * `createScarlettPlayerAPI()`: nothing can `use()` into it, and no
 * `deprecatedBundled` list is registered for it, so an npm user is never told
 * to load a CDN addon file. Chapters and clips are in the map, but
 * `createEmbedPlayer()` installs them only when `chapters` or `clips` (with
 * `csrf: 'meta'`) is configured on a video player.
 */
const pluginCreators: PluginCreators = {
  hls: createHLSPlugin,
  native: createNativePlugin,
  videoUI: uiPlugin,
  accentTextTone,
  audioUI: createAudioUIPlugin,
  analytics: createAnalyticsPlugin,
  playlist: createPlaylistPlugin,
  mediaSession: createMediaSessionPlugin,
  watermark: createWatermarkPlugin,
  captions: createCaptionsPlugin,
  gestures: createGesturesPlugin,
  share: createSharePlugin,
  chapters: createChaptersPlugin,
  clips: createClipsPlugin,
};

/**
 * Build a player into a container from an embed config.
 *
 * The config is the one `parseDataAttributes()` returns, or the same shape
 * written by hand. The player is always constructed here rather than through
 * core's `createPlayer()`, so `hooks.onCreate` (when given) sees it before
 * `init()`, and a failed `init()` destroys the half-built player whether or
 * not a hook was passed. Container styles are applied to `container` itself.
 *
 * @param container - Element the player renders into
 * @param config - The embed config
 * @param hooks - Lifecycle hooks; `onCreate` runs after construction, before `init()`
 * @returns The player, or `null` when the config has no source or playlist, or
 *   when the player was destroyed before `init()` settled
 * @throws When the config's `type` is not video, audio or audio-mini, or when
 *   `onCreate` or `init()` fails (the player is destroyed first)
 */
export function createEmbed(
  container: HTMLElement,
  config: Partial<EmbedConfig>,
  hooks?: EmbedPlayerHooks
): Promise<ScarlettPlayer | null> {
  return createEmbedPlayer(container, config, pluginCreators, AVAILABLE_TYPES, hooks ?? {});
}
