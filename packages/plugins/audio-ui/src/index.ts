/**
 * Audio UI Plugin for Scarlett Player
 *
 * Provides a compact, beautiful audio player interface:
 * - Album artwork display
 * - Track title and artist
 * - Progress bar with seek
 * - Play/pause, next/previous controls
 * - Volume control
 * - Shuffle/repeat (when playlist plugin present)
 * - Multiple layout modes (full, compact, mini)
 */

import type { IPluginAPI, PluginType, StateChangeEvent } from '@scarlett-player/core';
import { formatTime, SHARED_ICON_PATHS } from '@scarlett-player/core';
import type {
  AudioUIPluginConfig,
  AudioUILayout,
  AudioUITheme,
  IAudioUIPlugin,
} from './types';

// Re-export types
export type {
  AudioUIPluginConfig,
  AudioUILayout,
  AudioUITheme,
  IAudioUIPlugin,
} from './types';
import { PKG_VERSION } from './version';

/** Default theme */
/** Seconds an arrow key moves the progress bar, matching the video UI. */
const SEEK_STEP_SECONDS = 5;

/** Volume an arrow key moves the slider, as a fraction of full scale. */
const VOLUME_STEP = 0.05;

const DEFAULT_THEME: AudioUITheme = {
  primary: '#6366f1',
  background: '#18181b',
  text: '#fafafa',
  textSecondary: '#a1a1aa',
  progressBackground: '#3f3f46',
  progressFill: '#6366f1',
  borderRadius: '12px',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
};

/** Default configuration */
const DEFAULT_CONFIG: AudioUIPluginConfig = {
  layout: 'full',
  showArtwork: true,
  showTitle: true,
  showArtist: true,
  showTime: true,
  showVolume: true,
  showShuffle: true,
  showRepeat: true,
  showNavigation: true,
  classPrefix: 'scarlett-audio',
  theme: DEFAULT_THEME,
};

/**
 * Create styles for the audio UI
 */
function createStyles(prefix: string, theme: AudioUITheme): string {
  return `
    .${prefix} {
      font-family: ${theme.fontFamily};
      background: ${theme.background};
      color: ${theme.text};
      border-radius: ${theme.borderRadius};
      overflow: hidden;
      user-select: none;
    }

    .${prefix}--full {
      display: flex;
      flex-direction: column;
      padding: 20px;
      gap: 16px;
      max-width: 400px;
    }

    .${prefix}--compact {
      display: flex;
      align-items: center;
      padding: 12px 16px;
      gap: 12px;
    }

    .${prefix}--mini {
      display: flex;
      align-items: center;
      padding: 8px 12px;
      gap: 8px;
    }

    .${prefix}__artwork {
      flex-shrink: 0;
      background: ${theme.progressBackground};
      border-radius: 8px;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .${prefix}--full .${prefix}__artwork {
      width: 100%;
      aspect-ratio: 1;
      border-radius: ${theme.borderRadius};
    }

    .${prefix}--compact .${prefix}__artwork {
      width: 56px;
      height: 56px;
    }

    .${prefix}--mini .${prefix}__artwork {
      width: 40px;
      height: 40px;
      border-radius: 6px;
    }

    .${prefix}__artwork img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .${prefix}__artwork-placeholder {
      width: 50%;
      height: 50%;
      opacity: 0.3;
    }

    .${prefix}__artwork img[hidden],
    .${prefix}__artwork-placeholder[hidden] {
      display: none;
    }

    .${prefix}__info {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .${prefix}__title {
      font-size: 16px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .${prefix}--mini .${prefix}__title {
      font-size: 14px;
      display: inline-block;
      animation: none;
    }

    .${prefix}__title-wrapper {
      overflow: hidden;
      width: 100%;
    }

    .${prefix}--mini .${prefix}__title-wrapper .${prefix}__title.scrolling {
      animation: marquee 8s linear infinite;
    }

    @keyframes marquee {
      0% { transform: translateX(0); }
      100% { transform: translateX(-50%); }
    }

    .${prefix}--mini .${prefix}__progress {
      margin-top: 4px;
    }

    .${prefix}--mini .${prefix}__progress-bar {
      height: 4px;
    }

    .${prefix}__artist {
      font-size: 14px;
      color: ${theme.textSecondary};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .${prefix}--mini .${prefix}__artist {
      font-size: 12px;
    }

    .${prefix}__progress {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .${prefix}__progress-bar {
      flex: 1;
      height: 6px;
      background: ${theme.progressBackground};
      border-radius: 3px;
      cursor: pointer;
      position: relative;
      overflow: hidden;
    }

    .${prefix}__progress-bar:hover {
      height: 8px;
    }

    .${prefix}__progress-fill {
      height: 100%;
      background: ${theme.progressFill};
      border-radius: 3px;
      width: 100%;
      transform-origin: left center;
      will-change: transform;
    }

    .${prefix}__progress-buffered {
      position: absolute;
      top: 0;
      left: 0;
      height: 100%;
      background: ${theme.progressBackground};
      opacity: 0.5;
      border-radius: 3px;
    }

    .${prefix}__time {
      font-size: 12px;
      color: ${theme.textSecondary};
      min-width: 40px;
      text-align: center;
    }

    .${prefix}__controls {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }

    .${prefix}__btn {
      background: transparent;
      border: none;
      color: ${theme.text};
      cursor: pointer;
      padding: 8px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.2s, transform 0.1s;
      min-width: 44px;
      min-height: 44px;
    }

    .${prefix}__btn:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .${prefix}__btn:active {
      transform: scale(0.95);
    }

    .${prefix}__btn--primary {
      background: ${theme.primary};
      width: 48px;
      height: 48px;
    }

    .${prefix}__btn--primary:hover {
      background: ${theme.primary};
      opacity: 0.9;
    }

    .${prefix}--mini .${prefix}__btn--primary {
      width: 36px;
      height: 36px;
    }

    .${prefix}__btn--active {
      color: ${theme.primary};
    }

    .${prefix}__btn svg {
      width: 20px;
      height: 20px;
      fill: currentColor;
    }

    .${prefix}__btn--primary svg {
      width: 24px;
      height: 24px;
    }

    .${prefix}__volume {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .${prefix}__volume-slider {
      width: 80px;
      height: 4px;
      background: ${theme.progressBackground};
      border-radius: 2px;
      cursor: pointer;
      position: relative;
    }

    .${prefix}__volume-fill {
      height: 100%;
      background: ${theme.text};
      border-radius: 2px;
    }

    .${prefix}__secondary-controls {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .${prefix}--hidden {
      display: none;
    }
  `;
}

/**
 * SVG Icons
 */
/**
 * Icon markup for this package's buttons.
 *
 * The three glyphs `ui` draws identically come from core's SHARED_ICON_PATHS;
 * this package's `<svg>` wrapper carries no `fill`, so it inherits colour from
 * the audio stylesheet instead.
 */
const ICONS = {
  play: `<svg viewBox="0 0 24 24"><path d="${SHARED_ICON_PATHS.play}"/></svg>`,
  pause: `<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`,
  previous: `<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>`,
  next: `<svg viewBox="0 0 24 24"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>`,
  shuffle: `<svg viewBox="0 0 24 24"><path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/></svg>`,
  repeatOff: `<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>`,
  repeatAll: `<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>`,
  repeatOne: `<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2V9h-1l-2 1v1h1.5v4H13z"/></svg>`,
  volumeHigh: `<svg viewBox="0 0 24 24"><path d="${SHARED_ICON_PATHS.volumeHigh}"/></svg>`,
  volumeMuted: `<svg viewBox="0 0 24 24"><path d="${SHARED_ICON_PATHS.volumeMuted}"/></svg>`,
  music: `<svg viewBox="0 0 24 24"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>`,
};

/**
 * A URL without its query string and fragment.
 *
 * A signed or refreshed URL for the same media differs only there, so two
 * URLs that agree without them are the same track's source.
 *
 * @param src - Media source URL
 * @returns The URL up to its query string or fragment
 */
function sourceKey(src: string): string {
  return src.split(/[?#]/, 1)[0];
}

/**
 * Create an Audio UI Plugin instance.
 */
export function createAudioUIPlugin(config?: Partial<AudioUIPluginConfig>): IAudioUIPlugin {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config };
  const theme = { ...DEFAULT_THEME, ...mergedConfig.theme };
  const prefix = mergedConfig.classPrefix!;

  // Plugin state
  let api: IPluginAPI | null = null;
  let container: HTMLElement | null = null;
  let styleElement: HTMLStyleElement | null = null;
  let layout: AudioUILayout = mergedConfig.layout!;
  let isVisible = true;

  // Committed track metadata: the artist shown under the title, and the
  // sourceKey of the media it belongs to. Queue-only `playlist:change`
  // events (removing the playing entry, clearing the queue) never touch
  // these directly; the artist commits once the pending track's own source
  // loads, mirroring the analytics plugin's deferral.
  let currentArtist = '';
  let currentSourceKey: string | null = null;
  let pendingTrack: { src: string | null; artist: string } | null = null;

  // Smooth progress animation state
  let animationFrameId: number | null = null;
  let lastKnownTime = 0;
  let lastUpdateTimestamp = 0;
  let isPlaying = false;

  // UI Elements
  let artworkImg: HTMLImageElement | null = null;
  let artworkPlaceholder: HTMLElement | null = null;
  let titleEl: HTMLElement | null = null;
  let artistEl: HTMLElement | null = null;
  let progressFill: HTMLElement | null = null;
  let currentTimeEl: HTMLElement | null = null;
  let durationEl: HTMLElement | null = null;
  let playPauseBtn: HTMLButtonElement | null = null;
  let shuffleBtn: HTMLButtonElement | null = null;
  let repeatBtn: HTMLButtonElement | null = null;
  let volumeBtn: HTMLButtonElement | null = null;
  let volumeFill: HTMLElement | null = null;

  /**
   * Start smooth progress animation using requestAnimationFrame
   */
  const startProgressAnimation = (): void => {
    if (animationFrameId !== null) return;

    const animate = (timestamp: number): void => {
      if (!api || !isPlaying) {
        animationFrameId = null;
        return;
      }

      const duration = api.getState('duration') || 0;
      if (duration <= 0) {
        animationFrameId = requestAnimationFrame(animate);
        return;
      }

      // Calculate interpolated time based on elapsed time since last update
      const elapsed = (timestamp - lastUpdateTimestamp) / 1000;
      const interpolatedTime = Math.min(lastKnownTime + elapsed, duration);
      const scale = interpolatedTime / duration;

      if (progressFill) {
        progressFill.style.transform = `scaleX(${scale})`;
      }

      if (currentTimeEl) {
        currentTimeEl.textContent = formatTime(interpolatedTime);
      }

      animationFrameId = requestAnimationFrame(animate);
    };

    lastUpdateTimestamp = performance.now();
    animationFrameId = requestAnimationFrame(animate);
  };

  /**
   * Stop smooth progress animation
   */
  const stopProgressAnimation = (): void => {
    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
  };

  /**
   * Create the UI elements
   */
  const createUI = (): void => {
    if (!api) return;

    // Inject styles
    styleElement = document.createElement('style');
    styleElement.textContent = createStyles(prefix, theme);
    document.head.appendChild(styleElement);

    // Create container
    container = document.createElement('div');
    container.className = `${prefix} ${prefix}--${layout}`;
    container.setAttribute('role', 'region');
    container.setAttribute('aria-label', 'Audio player');

    // Build UI based on layout
    if (layout === 'full') {
      container.innerHTML = buildFullLayout();
    } else if (layout === 'compact') {
      container.innerHTML = buildCompactLayout();
    } else {
      container.innerHTML = buildMiniLayout();
    }

    // Cache element references
    artworkImg = container.querySelector(`.${prefix}__artwork img`);
    artworkPlaceholder = container.querySelector(`.${prefix}__artwork-placeholder`);
    titleEl = container.querySelector(`.${prefix}__title`);
    artistEl = container.querySelector(`.${prefix}__artist`);
    progressFill = container.querySelector(`.${prefix}__progress-fill`);
    currentTimeEl = container.querySelector(`.${prefix}__time--current`);
    durationEl = container.querySelector(`.${prefix}__time--duration`);
    playPauseBtn = container.querySelector(`.${prefix}__btn--play`);
    shuffleBtn = container.querySelector(`.${prefix}__btn--shuffle`);
    repeatBtn = container.querySelector(`.${prefix}__btn--repeat`);
    volumeBtn = container.querySelector(`.${prefix}__btn--volume`);
    volumeFill = container.querySelector(`.${prefix}__volume-fill`);

    // Attach event listeners
    attachEventListeners();

    // Append to player container
    api.container.appendChild(container);
  };

  /**
   * Build full layout HTML
   */
  const buildFullLayout = (): string => {
    return `
      ${mergedConfig.showArtwork ? `
        <div class="${prefix}__artwork">
          <img alt="Album art" hidden />
          <div class="${prefix}__artwork-placeholder" hidden>${ICONS.music}</div>
        </div>
      ` : ''}
      <div class="${prefix}__info">
        ${mergedConfig.showTitle ? `<div class="${prefix}__title">-</div>` : ''}
        ${mergedConfig.showArtist ? `<div class="${prefix}__artist">-</div>` : ''}
      </div>
      <div class="${prefix}__progress">
        ${mergedConfig.showTime ? `<span class="${prefix}__time ${prefix}__time--current" aria-label="Current time">0:00</span>` : ''}
        <div class="${prefix}__progress-bar" role="slider" aria-label="Seek" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" aria-valuetext="0:00" tabindex="0">
          <div class="${prefix}__progress-fill" style="transform: scaleX(0)"></div>
        </div>
        ${mergedConfig.showTime ? `<span class="${prefix}__time ${prefix}__time--duration" aria-label="Duration">0:00</span>` : ''}
      </div>
      <div class="${prefix}__controls" role="group" aria-label="Playback controls">
        ${mergedConfig.showShuffle ? `<button class="${prefix}__btn ${prefix}__btn--shuffle" title="Shuffle" aria-label="Shuffle" aria-pressed="false">${ICONS.shuffle}</button>` : ''}
        ${mergedConfig.showNavigation ? `<button class="${prefix}__btn ${prefix}__btn--prev" title="Previous" aria-label="Previous track">${ICONS.previous}</button>` : ''}
        <button class="${prefix}__btn ${prefix}__btn--primary ${prefix}__btn--play" title="Play" aria-label="Play">${ICONS.play}</button>
        ${mergedConfig.showNavigation ? `<button class="${prefix}__btn ${prefix}__btn--next" title="Next" aria-label="Next track">${ICONS.next}</button>` : ''}
        ${mergedConfig.showRepeat ? `<button class="${prefix}__btn ${prefix}__btn--repeat" title="Repeat" aria-label="Repeat" aria-pressed="false">${ICONS.repeatOff}</button>` : ''}
      </div>
      ${mergedConfig.showVolume ? `
        <div class="${prefix}__secondary-controls">
          <div class="${prefix}__volume" role="group" aria-label="Volume controls">
            <button class="${prefix}__btn ${prefix}__btn--volume" title="Volume" aria-label="Mute">${ICONS.volumeHigh}</button>
            <div class="${prefix}__volume-slider" role="slider" aria-label="Volume" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" aria-valuetext="100%" tabindex="0">
              <div class="${prefix}__volume-fill" style="width: 100%"></div>
            </div>
          </div>
        </div>
      ` : ''}
    `;
  };

  /**
   * Build compact layout HTML
   */
  const buildCompactLayout = (): string => {
    return `
      ${mergedConfig.showArtwork ? `
        <div class="${prefix}__artwork">
          <img alt="Album art" hidden />
        </div>
      ` : ''}
      <div class="${prefix}__info">
        ${mergedConfig.showTitle ? `<div class="${prefix}__title">-</div>` : ''}
        ${mergedConfig.showArtist ? `<div class="${prefix}__artist">-</div>` : ''}
        <div class="${prefix}__progress">
          <div class="${prefix}__progress-bar" role="slider" aria-label="Seek" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" aria-valuetext="0:00" tabindex="0">
            <div class="${prefix}__progress-fill" style="transform: scaleX(0)"></div>
          </div>
        </div>
      </div>
      <div class="${prefix}__controls" role="group" aria-label="Playback controls">
        ${mergedConfig.showNavigation ? `<button class="${prefix}__btn ${prefix}__btn--prev" title="Previous" aria-label="Previous track">${ICONS.previous}</button>` : ''}
        <button class="${prefix}__btn ${prefix}__btn--primary ${prefix}__btn--play" title="Play" aria-label="Play">${ICONS.play}</button>
        ${mergedConfig.showNavigation ? `<button class="${prefix}__btn ${prefix}__btn--next" title="Next" aria-label="Next track">${ICONS.next}</button>` : ''}
      </div>
    `;
  };

  /**
   * Build mini layout HTML
   */
  const buildMiniLayout = (): string => {
    return `
      <button class="${prefix}__btn ${prefix}__btn--primary ${prefix}__btn--play" title="Play" aria-label="Play">${ICONS.play}</button>
      ${mergedConfig.showArtwork ? `
        <div class="${prefix}__artwork">
          <img alt="Album art" hidden />
        </div>
      ` : ''}
      <div class="${prefix}__info">
        ${mergedConfig.showTitle ? `<div class="${prefix}__title-wrapper"><div class="${prefix}__title">-</div></div>` : ''}
        <div class="${prefix}__progress">
          <div class="${prefix}__progress-bar" role="slider" aria-label="Seek" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" aria-valuetext="0:00" tabindex="0">
            <div class="${prefix}__progress-fill" style="transform: scaleX(0)"></div>
          </div>
        </div>
      </div>
    `;
  };

  /**
   * Attach event listeners to UI elements
   */
  const attachEventListeners = (): void => {
    if (!container || !api) return;

    // Play/Pause button
    playPauseBtn?.addEventListener('click', () => {
      const playing = api?.getState('playing');
      if (playing) {
        api?.emit('playback:pause', undefined as any);
      } else {
        api?.emit('playback:play', undefined as any);
      }
    });

    // Previous button
    container.querySelector(`.${prefix}__btn--prev`)?.addEventListener('click', () => {
      const playlist = api?.getPlugin<{ previous: () => Promise<void> }>('playlist');
      if (playlist) {
        playlist.previous();
      } else {
        api?.emit('playback:seeking', { time: 0 });
      }
    });

    // Next button
    container.querySelector(`.${prefix}__btn--next`)?.addEventListener('click', () => {
      const playlist = api?.getPlugin<{ next: () => Promise<void> }>('playlist');
      playlist?.next();
    });

    // Shuffle button
    shuffleBtn?.addEventListener('click', () => {
      const playlist = api?.getPlugin<{ toggleShuffle: () => void; getState: () => { shuffle: boolean } }>('playlist');
      playlist?.toggleShuffle();
    });

    // Repeat button
    repeatBtn?.addEventListener('click', () => {
      const playlist = api?.getPlugin<{ cycleRepeat: () => void }>('playlist');
      playlist?.cycleRepeat();
    });

    // Volume button
    volumeBtn?.addEventListener('click', () => {
      const muted = api?.getState('muted');
      api?.emit('volume:mute', { muted: !muted });
    });

    // Progress bar seek
    const progressBar = container.querySelector(`.${prefix}__progress-bar`);
    progressBar?.addEventListener('click', (e: Event) => {
      const mouseEvent = e as MouseEvent;
      const rect = (mouseEvent.currentTarget as HTMLElement).getBoundingClientRect();
      const percent = (mouseEvent.clientX - rect.left) / rect.width;
      const duration = api?.getState('duration') || 0;
      const time = percent * duration;
      api?.emit('playback:seeking', { time });
    });

    // Progress bar keyboard seek. Both sliders carry role="slider" and
    // tabindex="0" already, so a keyboard viewer could focus them and then had
    // nothing to press.
    progressBar?.addEventListener('keydown', (e: Event) => {
      const key = (e as KeyboardEvent).key;
      const duration = api?.getState('duration') || 0;
      const currentTime = api?.getState('currentTime') || 0;
      // On live DVR the seekable window, not [0, duration], bounds a seek - the
      // same rule the chapters plugin's seekTo applies. Home and ArrowLeft must
      // not target a time before the window start, and End rides the window
      // edge rather than duration, which a live stream reports as Infinity.
      const live = api?.getState('live') === true;
      const seekableRange = live ? api?.getState('seekableRange') : null;
      const min = seekableRange?.start ?? 0;
      const max = seekableRange?.end ?? duration;
      let time: number | null = null;

      if (key === 'ArrowLeft') time = currentTime - SEEK_STEP_SECONDS;
      else if (key === 'ArrowRight') time = currentTime + SEEK_STEP_SECONDS;
      else if (key === 'Home') time = min;
      else if (key === 'End') time = max;
      if (time === null) return;

      // A stale currentTime can sit outside the live window (e.g. after the
      // window slides past the last reported playhead), so every computed
      // seek is clamped into [min, max] before emitting.
      time = Math.min(max, Math.max(min, time));

      e.preventDefault();
      api?.emit('playback:seeking', { time });
    });

    // Volume slider
    const volumeSlider = container.querySelector(`.${prefix}__volume-slider`);
    volumeSlider?.addEventListener('click', (e: Event) => {
      const mouseEvent = e as MouseEvent;
      const rect = (mouseEvent.currentTarget as HTMLElement).getBoundingClientRect();
      const percent = Math.max(0, Math.min(1, (mouseEvent.clientX - rect.left) / rect.width));
      api?.emit('volume:change', { volume: percent, muted: false });
    });

    volumeSlider?.addEventListener('keydown', (e: Event) => {
      const key = (e as KeyboardEvent).key;
      const current = api?.getState('volume') ?? 1;
      let volume: number | null = null;

      if (key === 'ArrowLeft' || key === 'ArrowDown') {
        volume = Math.max(0, current - VOLUME_STEP);
      } else if (key === 'ArrowRight' || key === 'ArrowUp') {
        volume = Math.min(1, current + VOLUME_STEP);
      } else if (key === 'Home') {
        volume = 0;
      } else if (key === 'End') {
        volume = 1;
      }
      if (volume === null) return;

      e.preventDefault();
      // Any deliberate volume change unmutes: a viewer pressing ArrowUp on a
      // muted player means "louder", not "louder but still silent".
      api?.emit('volume:change', { volume, muted: false });
    });
  };

  /**
   * Write an icon into a button, but only when it actually changed.
   *
   * `updateUI()` runs on every state change, including every `currentTime`
   * tick, and each `innerHTML` write reparses the SVG and discards the live
   * node. Keyed by the icon string itself rather than by a remembered state
   * flag, so it cannot go stale after a layout rebuild replaces the elements.
   *
   * @param el - Button to update, if it exists in the current layout
   * @param icon - Icon markup to render
   */
  const setIcon = (el: HTMLElement | null, icon: string): void => {
    if (!el || el.dataset.icon === icon) return;

    el.dataset.icon = icon;
    el.innerHTML = icon;
  };

  /**
   * Render the artwork tile of the current layout: the `poster` state, else
   * `defaultArtwork`, else empty. An empty tile has an image with no source,
   * hidden, and in the full layout shows the music icon.
   *
   * This runs on every tick, so an unchanged source is not written again.
   */
  const renderArtwork = (): void => {
    if (!api || !artworkImg) return;

    const url = api.getState('poster') || mergedConfig.defaultArtwork || '';

    if (!url) {
      artworkImg.removeAttribute('src');
    } else if (artworkImg.getAttribute('src') !== url) {
      artworkImg.setAttribute('src', url);
    }
    artworkImg.toggleAttribute('hidden', !url);
    artworkPlaceholder?.toggleAttribute('hidden', Boolean(url));
  };

  /**
   * Commit or clear the displayed artist when the `source` state changes.
   *
   * A pending track that names its own source commits when that source (matched
   * on its base URL) loads; a src-less pending track, such as a queue-only
   * neighbour, commits only when the load differs from the source still playing.
   * A token refresh of the track still playing after its entry was removed has
   * the same sourceKey, so it leaves the committed artist and the pending track
   * as they are; a load of an unrelated URL clears the artist. `source: null`
   * (unload) clears the committed artist but keeps a pending track for the next
   * load.
   *
   * @param source - The new `source` state value
   */
  const onSourceChange = (source: { src?: string } | null): void => {
    const src = source?.src;
    if (!src) {
      currentArtist = '';
      currentSourceKey = null;
      return;
    }

    const key = sourceKey(src);
    if (pendingTrack && pendingTrack.src !== null && sourceKey(pendingTrack.src) === key) {
      currentArtist = pendingTrack.artist;
      currentSourceKey = key;
      pendingTrack = null;
    } else if (pendingTrack && pendingTrack.src === null && key !== currentSourceKey) {
      currentArtist = pendingTrack.artist;
      currentSourceKey = key;
      pendingTrack = null;
    } else if (key !== currentSourceKey) {
      currentArtist = '';
      currentSourceKey = key;
    }
  };

  /**
   * Update UI based on state
   */
  const updateUI = (): void => {
    if (!api || !container) return;

    // Update play/pause button and animation state
    const playing = api.getState('playing');
    const wasPlaying = isPlaying;
    isPlaying = playing;

    if (playPauseBtn) {
      setIcon(playPauseBtn, playing ? ICONS.pause : ICONS.play);
      playPauseBtn.title = playing ? 'Pause' : 'Play';
      playPauseBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    }

    // Update progress animation state
    const currentTime = api.getState('currentTime') || 0;
    const duration = api.getState('duration') || 0;

    // Always update last known time for animation interpolation
    lastKnownTime = currentTime;
    lastUpdateTimestamp = performance.now();

    // Start/stop animation based on play state
    if (playing && !wasPlaying) {
      startProgressAnimation();
    } else if (!playing && wasPlaying) {
      stopProgressAnimation();
    }

    // Only update progress directly when not playing (animation handles it when playing)
    if (!playing) {
      const scale = duration > 0 ? currentTime / duration : 0;
      if (progressFill) {
        progressFill.style.transform = `scaleX(${scale})`;
      }
      if (currentTimeEl) {
        currentTimeEl.textContent = formatTime(currentTime);
      }
    }

    if (durationEl) {
      durationEl.textContent = formatTime(duration);
    }

    // Update progress bar ARIA attributes
    const progressBar = container?.querySelector(`.${prefix}__progress-bar`);
    if (progressBar) {
      progressBar.setAttribute('aria-valuemax', String(Math.floor(duration)));
      progressBar.setAttribute('aria-valuenow', String(Math.floor(currentTime)));
      progressBar.setAttribute('aria-valuetext', formatTime(currentTime));
    }

    // Update title/artist. The title follows the `title` state key; the
    // artist is the committed artist, which layout rebuilds restore through
    // this function instead of resetting to the placeholder.
    const title = api.getState('title') || '';

    if (titleEl) {
      if (title) {
        titleEl.textContent = title;

        // Check if title needs scrolling in mini mode
        if (layout === 'mini') {
          const wrapper = titleEl.parentElement;
          if (wrapper && titleEl.scrollWidth > wrapper.clientWidth) {
            // Duplicate text for seamless scroll
            titleEl.textContent = `${title}     -     ${title}     -     `;
            titleEl.classList.add('scrolling');
          } else {
            titleEl.classList.remove('scrolling');
          }
        }
      } else {
        titleEl.textContent = '-';
        titleEl.classList.remove('scrolling');
      }
    }

    if (artistEl) {
      artistEl.textContent = currentArtist || '-';
    }

    renderArtwork();

    // Update volume
    const volume = api.getState('volume') || 1;
    const muted = api.getState('muted');

    if (volumeFill) {
      volumeFill.style.width = `${(muted ? 0 : volume) * 100}%`;
    }

    if (volumeBtn) {
      setIcon(volumeBtn, muted || volume === 0 ? ICONS.volumeMuted : ICONS.volumeHigh);
      volumeBtn.setAttribute('aria-label', muted || volume === 0 ? 'Unmute' : 'Mute');
    }

    // Update volume slider ARIA attributes
    const volumeSlider = container?.querySelector(`.${prefix}__volume-slider`);
    if (volumeSlider) {
      const displayVolume = Math.round((muted ? 0 : volume) * 100);
      volumeSlider.setAttribute('aria-valuenow', String(displayVolume));
      volumeSlider.setAttribute('aria-valuetext', `${displayVolume}%`);
    }

    // Update shuffle/repeat from playlist
    const playlist = api.getPlugin<{ getState: () => { shuffle: boolean; repeat: string } }>('playlist');
    if (playlist) {
      const state = playlist.getState();

      if (shuffleBtn) {
        shuffleBtn.classList.toggle(`${prefix}__btn--active`, state.shuffle);
        shuffleBtn.setAttribute('aria-pressed', String(state.shuffle));
        shuffleBtn.setAttribute('aria-label', state.shuffle ? 'Shuffle on' : 'Shuffle off');
      }

      if (repeatBtn) {
        repeatBtn.classList.toggle(`${prefix}__btn--active`, state.repeat !== 'none');
        repeatBtn.setAttribute('aria-pressed', String(state.repeat !== 'none'));
        if (state.repeat === 'one') {
          setIcon(repeatBtn, ICONS.repeatOne);
          repeatBtn.setAttribute('aria-label', 'Repeat one');
        } else if (state.repeat === 'all') {
          setIcon(repeatBtn, ICONS.repeatAll);
          repeatBtn.setAttribute('aria-label', 'Repeat all');
        } else {
          setIcon(repeatBtn, ICONS.repeatOff);
          repeatBtn.setAttribute('aria-label', 'Repeat off');
        }
      }
    }
  };

  // Plugin implementation
  const plugin: IAudioUIPlugin = {
    id: 'audio-ui',
    name: 'Audio UI',
    version: PKG_VERSION,
    type: 'ui' as PluginType,
    description: 'Compact audio player interface',

    async init(pluginApi: IPluginAPI): Promise<void> {
      api = pluginApi;
      api.logger.info('Audio UI plugin initialized');

      // A source already loaded when the UI mounts owns the artist slot: a
      // later refresh of the same URL must not clear it, and an unrelated
      // URL must clear it cleanly.
      const existingSource = api.getState('source');
      if (existingSource?.src) {
        currentSourceKey = sourceKey(existingSource.src);
      }

      // Create UI
      createUI();

      // Listen for state changes. The `source` key commits or clears the
      // displayed artist before the UI renders it.
      const unsubState = api.subscribeToState((event: StateChangeEvent) => {
        if (event.key === 'source') {
          onSourceChange(event.value as { src?: string } | null);
        }
        updateUI();
      });

      // Listen for time updates
      const unsubTime = api.on('playback:timeupdate', () => {
        updateUI();
      });

      // Listen for playlist changes. Artwork is deliberately not read from the
      // payload: selecting a track writes `poster` first, and queue-only events
      // name a track whose media is not loaded. The handler never writes the
      // DOM either: the artist waits in `pendingTrack` until the track's own
      // `source` loads (see onSourceChange), and the title always comes from
      // the `title` state key.
      const unsubPlaylist = api.on('playlist:change' as any, (payload: any) => {
        const track = payload?.track;
        if (!track) {
          pendingTrack = null;
          return;
        }
        pendingTrack = {
          src: typeof track.src === 'string' && track.src.length > 0 ? track.src : null,
          artist: typeof track.artist === 'string' ? track.artist : '',
        };
      });

      const unsubShuffle = api.on('playlist:shuffle' as any, () => {
        updateUI();
      });

      const unsubRepeat = api.on('playlist:repeat' as any, () => {
        updateUI();
      });

      // Register cleanup
      api.onDestroy(() => {
        unsubState();
        unsubTime();
        unsubPlaylist();
        unsubShuffle();
        unsubRepeat();
      });

      // Initial UI update
      updateUI();
    },

    async destroy(): Promise<void> {
      api?.logger.info('Audio UI plugin destroying');

      // Stop animation
      stopProgressAnimation();

      if (container?.parentNode) {
        container.parentNode.removeChild(container);
      }

      if (styleElement?.parentNode) {
        styleElement.parentNode.removeChild(styleElement);
      }

      container = null;
      styleElement = null;
      api = null;

      // Reset committed track metadata and cached element references so a
      // re-init starts from the placeholder state.
      currentArtist = '';
      currentSourceKey = null;
      pendingTrack = null;
      artworkImg = null;
      artworkPlaceholder = null;
      titleEl = null;
      artistEl = null;
      progressFill = null;
      currentTimeEl = null;
      durationEl = null;
      playPauseBtn = null;
      shuffleBtn = null;
      repeatBtn = null;
      volumeBtn = null;
      volumeFill = null;
    },

    getElement(): HTMLElement | null {
      return container;
    },

    setLayout(newLayout: AudioUILayout): void {
      if (!container) return;

      // Stop animation before rebuilding UI
      stopProgressAnimation();

      layout = newLayout;
      container.className = `${prefix} ${prefix}--${layout}`;

      // Rebuild UI
      if (layout === 'full') {
        container.innerHTML = buildFullLayout();
      } else if (layout === 'compact') {
        container.innerHTML = buildCompactLayout();
      } else {
        container.innerHTML = buildMiniLayout();
      }

      // Re-cache elements and attach listeners
      artworkImg = container.querySelector(`.${prefix}__artwork img`);
      artworkPlaceholder = container.querySelector(`.${prefix}__artwork-placeholder`);
      titleEl = container.querySelector(`.${prefix}__title`);
      artistEl = container.querySelector(`.${prefix}__artist`);
      progressFill = container.querySelector(`.${prefix}__progress-fill`);
      currentTimeEl = container.querySelector(`.${prefix}__time--current`);
      durationEl = container.querySelector(`.${prefix}__time--duration`);
      playPauseBtn = container.querySelector(`.${prefix}__btn--play`);
      shuffleBtn = container.querySelector(`.${prefix}__btn--shuffle`);
      repeatBtn = container.querySelector(`.${prefix}__btn--repeat`);
      volumeBtn = container.querySelector(`.${prefix}__btn--volume`);
      volumeFill = container.querySelector(`.${prefix}__volume-fill`);

      attachEventListeners();
      updateUI();

      // Restart animation if playing
      if (isPlaying) {
        startProgressAnimation();
      }
    },

    setTheme(newTheme: Partial<AudioUITheme>): void {
      Object.assign(theme, newTheme);

      if (styleElement) {
        styleElement.textContent = createStyles(prefix, theme);
      }
    },

    show(): void {
      isVisible = true;
      container?.classList.remove(`${prefix}--hidden`);
    },

    hide(): void {
      isVisible = false;
      container?.classList.add(`${prefix}--hidden`);
    },

    toggle(): void {
      if (isVisible) {
        this.hide();
      } else {
        this.show();
      }
    },
  };

  return plugin;
}

// Default export
export default createAudioUIPlugin;
