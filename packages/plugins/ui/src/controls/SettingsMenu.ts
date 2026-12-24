/**
 * Settings Menu Control
 *
 * Consolidated gear menu with sub-menus for Quality and Speed.
 * Replaces standalone QualityMenu with a unified settings panel.
 *
 * The panel is bounded to the player through `--sp-menu-max-height`, which is
 * sized for a menu anchored in the control bar. This control is pinned in the
 * bar at every width (`DEFAULT_PRIORITY` in fit.ts), so that assumption always
 * holds here, and pinning it is also what keeps speed, captions and quality
 * reachable once the other controls have left.
 *
 * Speed is withdrawn on a live stream without a real DVR window: with little
 * or nothing behind the edge to play through, a rate above 1 only runs into
 * the edge and one below 1 only drifts behind it. On live it is offered once
 * the seekable window reaches {@link SPEED_SHOW_DVR_WINDOW} seconds and stays
 * until it drops below {@link SPEED_HIDE_DVR_WINDOW} (or `seekableRange` goes
 * null), per source, so a window hovering near a threshold does not flap. When
 * that leaves the menu with no rows at all, the gear itself is hidden.
 */

import type {
  AudioTrack,
  IPluginAPI,
  MediaSource,
  QualityLevel,
  TextTrack,
} from '@scarlett-player/core';
import type { Control } from './Control';
import { icons } from '../icons';
import { createElement, createButton, setAttr } from '../utils';

/** A caption style option list, one per style field. */
type CaptionStyleOptionPanel =
  | 'caption-style:size'
  | 'caption-style:color'
  | 'caption-style:bg-color'
  | 'caption-style:bg-opacity'
  | 'caption-style:edge'
  | 'caption-style:font';

type Panel = 'main' | 'quality' | 'speed' | 'captions' | 'audio' | 'caption-style' | CaptionStyleOptionPanel;

/** The caption style fields the menu can set. */
type CaptionStyleField =
  | 'fontSize'
  | 'color'
  | 'backgroundColor'
  | 'backgroundOpacity'
  | 'edgeStyle'
  | 'fontFamily';

type CaptionStyleValue = string | number;

/**
 * The caption style methods of the captions plugin, as this menu uses them.
 *
 * Declared here and matched by shape (see {@link SettingsMenu.getCaptionStyleApi})
 * so the UI package keeps `@scarlett-player/core` as its only peer.
 */
interface CaptionsStyleLike {
  getCaptionStyle(): Partial<Record<CaptionStyleField, CaptionStyleValue>>;
  getCaptionStyleOverrides(): Partial<Record<CaptionStyleField, CaptionStyleValue>>;
  setCaptionStyle(patch: Partial<Record<CaptionStyleField, CaptionStyleValue | null>>): void;
  resetCaptionStyle(): void;
}

interface CaptionStyleOption {
  label: string;
  value: CaptionStyleValue;
}

interface CaptionStyleFieldDef {
  panel: CaptionStyleOptionPanel;
  field: CaptionStyleField;
  label: string;
  options: CaptionStyleOption[];
}

const CAPTION_COLOR_OPTIONS: CaptionStyleOption[] = [
  { label: 'White', value: 'white' },
  { label: 'Yellow', value: 'yellow' },
  { label: 'Green', value: 'green' },
  { label: 'Cyan', value: 'cyan' },
  { label: 'Blue', value: 'blue' },
  { label: 'Magenta', value: 'magenta' },
  { label: 'Red', value: 'red' },
  { label: 'Black', value: 'black' },
];

/**
 * The caption style screen: one row per field, in display order, with the
 * options each offers. Every option list also gets a leading "Default", which
 * clears the viewer's choice. Values match the captions plugin's `CaptionStyle`.
 */
const CAPTION_STYLE_FIELDS: CaptionStyleFieldDef[] = [
  {
    panel: 'caption-style:size',
    field: 'fontSize',
    label: 'Text size',
    options: [50, 75, 100, 150, 200].map((value) => ({ label: `${value}%`, value })),
  },
  { panel: 'caption-style:color', field: 'color', label: 'Text color', options: CAPTION_COLOR_OPTIONS },
  {
    panel: 'caption-style:bg-color',
    field: 'backgroundColor',
    label: 'Background color',
    options: CAPTION_COLOR_OPTIONS,
  },
  {
    panel: 'caption-style:bg-opacity',
    field: 'backgroundOpacity',
    label: 'Background opacity',
    options: [0, 0.25, 0.5, 0.75, 1].map((value) => ({ label: `${value * 100}%`, value })),
  },
  {
    panel: 'caption-style:edge',
    field: 'edgeStyle',
    label: 'Edge style',
    options: [
      { label: 'None', value: 'none' },
      { label: 'Drop shadow', value: 'drop-shadow' },
      { label: 'Raised', value: 'raised' },
      { label: 'Depressed', value: 'depressed' },
      { label: 'Outline', value: 'outline' },
    ],
  },
  {
    panel: 'caption-style:font',
    field: 'fontFamily',
    label: 'Font',
    options: [
      { label: 'Sans-serif', value: 'sans-serif' },
      { label: 'Serif', value: 'serif' },
      { label: 'Monospace', value: 'monospace' },
    ],
  },
];

/**
 * The panel "back" leads to: option lists return to the caption style screen,
 * that screen to Captions, and every other panel to the main menu.
 *
 * @param panel - Panel being left
 * @returns Its parent panel
 */
function parentOf(panel: Panel): Panel {
  if (panel === 'caption-style') return 'captions';
  if (panel.startsWith('caption-style:')) return 'caption-style';
  return 'main';
}

/**
 * Live seekable window, in seconds, at which Speed is first offered on a
 * source (decision #254). Higher than {@link SPEED_HIDE_DVR_WINDOW} so a
 * window hovering around one value does not make the row flap; on live the
 * menu errs towards not offering Speed.
 */
const SPEED_SHOW_DVR_WINDOW = 90;

/**
 * Live seekable window, in seconds, below which Speed is withdrawn again once
 * it was offered on a source. A sliding window of a few segments is not
 * something to play through.
 */
const SPEED_HIDE_DVR_WINDOW = 60;

const SPEED_OPTIONS = [
  { label: '0.5x', value: 0.5 },
  { label: '0.75x', value: 0.75 },
  { label: 'Normal', value: 1 },
  { label: '1.25x', value: 1.25 },
  { label: '1.5x', value: 1.5 },
  { label: '2x', value: 2 },
];

/** Consolidated settings control with per-source live Speed availability. */
export class SettingsMenu implements Control {
  private el: HTMLDivElement;
  private api: IPluginAPI;
  private btn: HTMLButtonElement;
  private panel: HTMLDivElement;
  private isOpen = false;
  private currentPanel: Panel = 'main';
  /**
   * Frame handle of the focus {@link SettingsMenu.scheduleFocus} left pending,
   * or 0 when none is. A newer request cancels the pending frame first.
   */
  private pendingFocusFrame = 0;
  private closeHandler: (e: MouseEvent) => void;
  private keyHandler: (e: KeyboardEvent) => void;
  private lastQualitiesJson = '';
  private lastSpeedAvailable = true;
  /**
   * The caption style the open caption-style panel was rendered from, so
   * {@link SettingsMenu.update} re-renders only when it changed.
   */
  private lastCaptionStyleJson = '';
  /** Rate taken away while Speed was withdrawn, and the source it belonged to. */
  private withdrawnRate: { rate: number; src: string | undefined } | null = null;
  /**
   * Live Speed latch: set once the window reaches {@link SPEED_SHOW_DVR_WINDOW}
   * on the source, cleared below {@link SPEED_HIDE_DVR_WINDOW} or on a new source.
   */
  private speedLatch: { source: MediaSource | null | undefined; shown: boolean } = { source: undefined, shown: false };

  /**
   * Create the settings control and attach its document listeners.
   * @param api - Player state, events and container.
   */
  constructor(api: IPluginAPI) {
    this.api = api;

    // Container
    this.el = createElement('div', { className: 'sp-settings' });

    // Gear button
    this.btn = createButton('sp-settings__btn', 'Settings', icons.settings);
    this.btn.setAttribute('aria-haspopup', 'true');
    this.btn.setAttribute('aria-expanded', 'false');
    this.btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggle();
    });

    // Panel container
    this.panel = createElement('div', { className: 'sp-settings-panel' });
    this.panel.setAttribute('role', 'menu');
    this.panel.addEventListener('click', (e) => e.stopPropagation());

    this.el.appendChild(this.btn);
    this.el.appendChild(this.panel);

    // Close on outside click. No focus restore: the viewer just clicked
    // something else, and yanking focus back to the gear would fight them.
    this.closeHandler = (e: MouseEvent) => {
      if (!this.el.contains(e.target as Node)) {
        this.close(false);
      }
    };
    document.addEventListener('click', this.closeHandler);

    // Keyboard handler
    this.keyHandler = (e: KeyboardEvent) => {
      if (!this.isOpen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (this.currentPanel !== 'main') {
          this.showPanel(parentOf(this.currentPanel));
        } else {
          this.close();
        }
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        this.navigateItems(e.key === 'ArrowDown' ? 1 : -1);
        return;
      }

      // Focus trap: Tab and Shift+Tab stay within the menu
      if (e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        this.navigateItems(e.shiftKey ? -1 : 1);
      }
    };
    document.addEventListener('keydown', this.keyHandler);
  }

  /** @returns The settings control element. */
  render(): HTMLElement {
    return this.el;
  }

  /**
   * Sync the menu with player state. Called by the UI plugin on every state
   * change.
   *
   * Live and DVR state usually arrive after the manifest, so this is also where
   * Speed is withdrawn or restored: an open menu is re-rendered when the
   * Speed row comes or goes, and the gear is hidden while the menu would be
   * empty. While Speed is withdrawn, a rate other than 1 is reset to 1 (see
   * {@link SettingsMenu.isSpeedAvailable}).
   */
  update(): void {
    const speedAvailable = this.isSpeedAvailable();
    if (!speedAvailable) {
      this.resetRate();
    } else {
      this.restoreRate();
    }

    const hasRows = this.hasRows();
    this.el.style.display = hasRows ? '' : 'none';

    // An empty menu is hidden, so it must not stay open behind the scenes: the
    // focus trap would keep swallowing Tab. This holds whichever row went
    // last, not only Speed (a caption track can be removed at any time).
    if (this.isOpen && !hasRows) {
      this.close(false);
    }

    if (speedAvailable !== this.lastSpeedAvailable) {
      this.lastSpeedAvailable = speedAvailable;
      if (this.isOpen && (this.currentPanel === 'main' || this.currentPanel === 'speed')) {
        this.showPanel('main');
      }
    }

    const qualities = this.api.getState('qualities') || [];

    // Only rebuild when qualities change
    const qualitiesJson = JSON.stringify(qualities.map((q: QualityLevel) => q.id));
    if (qualitiesJson !== this.lastQualitiesJson) {
      this.lastQualitiesJson = qualitiesJson;
      if (this.isOpen && this.currentPanel === 'quality') {
        this.renderQualityPanel();
      }
    }

    // Update active states if panel is open
    if (this.isOpen) {
      if (this.currentPanel === 'quality') {
        this.updateQualityActiveStates();
      } else if (this.currentPanel === 'speed') {
        this.updateSpeedActiveStates();
      } else if (this.currentPanel === 'captions') {
        this.updateCaptionsActiveStates();
      } else if (this.currentPanel === 'audio') {
        this.updateAudioActiveStates();
      } else if (this.currentPanel.startsWith('caption-style')) {
        this.updateCaptionStylePanel();
      }
    }
  }

  /**
   * Keep an open caption-style panel in step with the captions plugin.
   *
   * The style screens hang off Captions, so they go when the tracks do (or the
   * style API does): the menu falls back to the main panel. Otherwise the panel
   * is rebuilt only when the style changed since it was rendered, because
   * {@link SettingsMenu.update} runs on every state change and a rebuild on
   * each one would keep taking focus and hover away from the viewer. Focus is
   * put back on the same position after a rebuild.
   */
  private updateCaptionStylePanel(): void {
    const textTracks: TextTrack[] = this.api.getState('textTracks') || [];
    if (textTracks.length === 0 || !this.getCaptionStyleApi()) {
      this.showPanel('main');
      return;
    }

    if (this.captionStyleJson() === this.lastCaptionStyleJson) return;

    const focusedIndex = this.getFocusableItems().indexOf(document.activeElement as HTMLElement);
    this.renderPanel(this.currentPanel);
    if (focusedIndex !== -1) {
      this.getFocusableItems()[focusedIndex]?.focus();
    }
  }

  /**
   * The captions plugin's style methods, when the installed captions plugin
   * has them.
   *
   * Matched by shape, like the cast plugins in CastButton, so there is no
   * dependency on `@scarlett-player/captions`. A captions plugin from before
   * caption styling (or none at all) gives null, and the menu then shows no
   * Style row.
   *
   * @returns The style API, or null when it is not available
   */
  private getCaptionStyleApi(): CaptionsStyleLike | null {
    const plugin = this.api.getPlugin<Partial<CaptionsStyleLike>>('captions');
    if (
      !plugin ||
      typeof plugin.getCaptionStyle !== 'function' ||
      typeof plugin.getCaptionStyleOverrides !== 'function' ||
      typeof plugin.setCaptionStyle !== 'function' ||
      typeof plugin.resetCaptionStyle !== 'function'
    ) {
      return null;
    }
    return plugin as CaptionsStyleLike;
  }

  /**
   * A signature of the current caption style (effective and viewer layers).
   *
   * @returns JSON text, empty when there is no style API
   */
  private captionStyleJson(): string {
    const styleApi = this.getCaptionStyleApi();
    if (!styleApi) return '';
    return JSON.stringify([styleApi.getCaptionStyle(), styleApi.getCaptionStyleOverrides()]);
  }

  /**
   * Whether the Speed control is offered for the current stream. The single
   * decision behind the Speed row, the gear's visibility and the rate
   * reset/restore.
   *
   * Always true on VOD. On live (`live` true) it uses hysteresis per source:
   * Speed is offered once the `seekableRange` spans
   * {@link SPEED_SHOW_DVR_WINDOW} seconds and stays offered until the window
   * drops below {@link SPEED_HIDE_DVR_WINDOW} seconds or `seekableRange` goes
   * null; then it needs the show threshold again. A window between the two
   * that never reached the show threshold on this source does not offer
   * Speed. A new source object starts unlatched, including a reload of the same
   * URL. This is stricter than the null test SkipButton and ProgressBar use.
   *
   * hls.js sets `live` from the level playlist and the native HLS path from an
   * infinite duration; `seekableRange` is written by the hls plugin's live
   * metrics. WHEP sets `live` true with `seekableRange` null, so it never
   * offers Speed. {@link SettingsMenu.update} re-checks on every state change.
   * The latch only moves on a threshold crossing, so calling this several
   * times for the same state gives the same answer.
   *
   * @returns True on VOD, and on live while the DVR window latch is set
   */
  private isSpeedAvailable(): boolean {
    const source = this.api.getState('source');
    if (this.speedLatch.source !== source) {
      this.speedLatch = { source, shown: false };
      this.withdrawnRate = null;
    }
    const live = this.api.getState('live');

    const range = this.api.getState('seekableRange');
    const length = range ? range.end - range.start : 0;
    if (!range || length < SPEED_HIDE_DVR_WINDOW) {
      this.speedLatch.shown = false;
    } else if (live && length >= SPEED_SHOW_DVR_WINDOW) {
      this.speedLatch.shown = true;
    }
    return !live || this.speedLatch.shown;
  }

  /**
   * Put playback back to normal speed while Speed is withdrawn.
   *
   * Reads the video element first: WHEP never mirrors `ratechange` into
   * state, so state can say 1 while the element still plays at the rate the
   * viewer (or an embed's `data-playback-rate`) chose before the stream was
   * known to be live. A no-op when the rate is already 1.
   *
   * The rate is remembered with its source so {@link SettingsMenu.restoreRate}
   * can give it back: native HLS reports `live` one event before its
   * `seekableRange`, so a DVR stream looks live-only for a moment, and a
   * live window can start short and grow past the threshold.
   */
  private resetRate(): void {
    const video = this.api.container.querySelector('video');
    const rate = video ? video.playbackRate : (this.api.getState('playbackRate') ?? 1);
    if (rate === 1) return;

    this.withdrawnRate = { rate, src: this.api.getState('source')?.src };
    this.api.emit('playback:ratechange', { rate: 1 });
    if (video) {
      video.playbackRate = 1;
    }
  }

  /**
   * Give back a rate {@link SettingsMenu.resetRate} took, once Speed is
   * offered again on the same source (its DVR window arrived late or grew to
   * {@link SPEED_SHOW_DVR_WINDOW} seconds). A rate taken on one source is
   * dropped, never applied to the next.
   */
  private restoreRate(): void {
    const withdrawn = this.withdrawnRate;
    if (!withdrawn) return;
    this.withdrawnRate = null;
    if (withdrawn.src !== this.api.getState('source')?.src) return;

    this.api.emit('playback:ratechange', { rate: withdrawn.rate });
    const video = this.api.container.querySelector('video');
    if (video) {
      video.playbackRate = withdrawn.rate;
    }
  }

  /**
   * Whether the main panel would have at least one row, mirroring the
   * conditions in {@link SettingsMenu.renderMainPanel}.
   */
  private hasRows(): boolean {
    return (
      this.isSpeedAvailable() ||
      (this.api.getState('qualities') || []).length > 0 ||
      (this.api.getState('textTracks') || []).length > 0 ||
      (this.api.getState('audioTracks') || []).length > 1
    );
  }

  private toggle(): void {
    this.isOpen ? this.close() : this.open();
  }

  /** Open the menu on the main panel and schedule focus into it. */
  private open(): void {
    this.isOpen = true;
    this.currentPanel = 'main';
    this.renderMainPanel();
    this.panel.classList.add('sp-settings-panel--open');
    this.btn.setAttribute('aria-expanded', 'true');
    this.scheduleFocus();
  }

  /**
   * Close the panel.
   *
   * Choosing an item tears down the row that had focus, which drops focus to
   * `<body>` and strands keyboard viewers outside the player entirely. Hand it
   * back to the button that opened the menu instead. A focus frame left
   * pending is canceled, so it cannot fire after the menu closed.
   *
   * @param restoreFocus - Return focus to the gear button. The outside-click
   *   handler passes false, so a click elsewhere is not pulled back into the bar.
   */
  close(restoreFocus = true): void {
    const wasOpen = this.isOpen;

    // A focus frame left pending must not fire after the menu closed.
    cancelAnimationFrame(this.pendingFocusFrame);
    this.pendingFocusFrame = 0;

    this.isOpen = false;
    this.currentPanel = 'main';
    this.panel.classList.remove('sp-settings-panel--open');
    this.btn.setAttribute('aria-expanded', 'false');

    if (wasOpen && restoreFocus) {
      this.btn.focus();
    }
  }

  /**
   * Switch to a panel, render it and schedule focus into it.
   *
   * @param panel - Panel to show
   * @param focusSelector - Item to focus instead of the first, see
   *   {@link SettingsMenu.scheduleFocus}
   */
  private showPanel(panel: Panel, focusSelector?: string): void {
    this.currentPanel = panel;
    this.renderPanel(panel);
    this.scheduleFocus(focusSelector);
  }

  /**
   * Render a panel's rows into the menu, without moving focus.
   *
   * @param panel - Panel to render
   */
  private renderPanel(panel: Panel): void {
    switch (panel) {
      case 'main':
        this.renderMainPanel();
        break;
      case 'quality':
        this.renderQualityPanel();
        break;
      case 'speed':
        this.renderSpeedPanel();
        break;
      case 'captions':
        this.renderCaptionsPanel();
        break;
      case 'audio':
        this.renderAudioPanel();
        break;
      case 'caption-style':
        this.renderCaptionStylePanel();
        break;
      default:
        this.renderCaptionStyleOptionPanel(panel);
        break;
    }
  }

  private renderMainPanel(): void {
    this.panel.innerHTML = '';
    this.panel.className = 'sp-settings-panel sp-settings-panel--open sp-settings-panel--main';

    const qualities = this.api.getState('qualities') || [];
    const currentQuality = this.api.getState('currentQuality');
    const playbackRate = this.api.getState('playbackRate') ?? 1;

    // Quality row (only show if quality levels available)
    if (qualities.length > 0) {
      const qualityRow = this.createMainRow(
        'Quality',
        currentQuality?.label || 'Auto',
        () => this.showPanel('quality')
      );
      this.panel.appendChild(qualityRow);
    }

    // Captions row (only show if text tracks available)
    const textTracks: TextTrack[] = this.api.getState('textTracks') || [];
    if (textTracks.length > 0) {
      const currentTextTrack: TextTrack | null = this.api.getState('currentTextTrack');
      const captionsLabel = currentTextTrack ? currentTextTrack.label : 'Off';
      const captionsRow = this.createMainRow(
        'Captions',
        captionsLabel,
        () => this.showPanel('captions')
      );
      this.panel.appendChild(captionsRow);
    }

    // Audio row. Only worth a row when there is a choice to make: a single
    // rendition is what every stream has, and a menu row that leads to one
    // option is noise.
    const audioTracks: AudioTrack[] = this.api.getState('audioTracks') || [];
    if (audioTracks.length > 1) {
      const currentAudioTrack: AudioTrack | null = this.api.getState('currentAudioTrack');
      const audioRow = this.createMainRow(
        'Audio',
        currentAudioTrack?.label || 'Default',
        () => this.showPanel('audio')
      );
      this.panel.appendChild(audioRow);
    }

    // Speed row (not on live without a DVR window)
    if (!this.isSpeedAvailable()) return;
    const speedLabel = playbackRate === 1 ? 'Normal' : `${playbackRate}x`;
    const speedRow = this.createMainRow(
      'Speed',
      speedLabel,
      () => this.showPanel('speed')
    );
    this.panel.appendChild(speedRow);
  }

  private createMainRow(
    label: string,
    value: string,
    onClick: () => void
  ): HTMLDivElement {
    const row = createElement('div', { className: 'sp-settings-panel__row' });
    row.setAttribute('role', 'menuitem');
    row.setAttribute('tabindex', '0');
    row.setAttribute('aria-haspopup', 'true');

    const labelEl = createElement('span', { className: 'sp-settings-panel__label' });
    labelEl.textContent = label;

    const rightSide = createElement('span', { className: 'sp-settings-panel__value' });
    rightSide.textContent = value;

    const arrow = createElement('span', { className: 'sp-settings-panel__arrow' });
    arrow.innerHTML = icons.chevronDown;

    rightSide.appendChild(arrow);
    row.appendChild(labelEl);
    row.appendChild(rightSide);

    row.addEventListener('click', (e) => {
      e.preventDefault();
      onClick();
    });

    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClick();
      }
    });

    return row;
  }

  private renderQualityPanel(): void {
    this.panel.innerHTML = '';
    this.panel.className = 'sp-settings-panel sp-settings-panel--open sp-settings-panel--sub';

    // Back header
    const header = this.createSubHeader('Quality');
    this.panel.appendChild(header);

    const qualities = this.api.getState('qualities') || [];
    const currentQuality = this.api.getState('currentQuality');
    const activeId = currentQuality?.id || 'auto';

    const group = this.createChoiceGroup('Quality');

    // Auto option
    const autoItem = this.createChoiceItem('Auto', 'auto', activeId === 'auto');
    autoItem.addEventListener('click', (e) => {
      e.preventDefault();
      this.selectQuality('auto');
    });
    group.appendChild(autoItem);

    // Quality levels sorted by height descending
    const sorted = [...qualities].sort(
      (a: QualityLevel, b: QualityLevel) => b.height - a.height
    );
    for (const q of sorted) {
      if (q.id === 'auto') continue;
      const item = this.createChoiceItem(q.label, q.id, q.id === activeId);
      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.selectQuality(q.id);
      });
      group.appendChild(item);
    }

    this.panel.appendChild(group);
  }

  private renderSpeedPanel(): void {
    this.panel.innerHTML = '';
    this.panel.className = 'sp-settings-panel sp-settings-panel--open sp-settings-panel--sub';

    // Back header
    const header = this.createSubHeader('Speed');
    this.panel.appendChild(header);

    const currentRate = this.api.getState('playbackRate') ?? 1;
    const group = this.createChoiceGroup('Speed');

    for (const opt of SPEED_OPTIONS) {
      const isActive = Math.abs(currentRate - opt.value) < 0.01;
      const item = this.createChoiceItem(
        opt.label,
        String(opt.value),
        isActive,
      );
      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.selectSpeed(opt.value);
      });
      group.appendChild(item);
    }

    this.panel.appendChild(group);
  }

  private renderCaptionsPanel(): void {
    this.panel.innerHTML = '';
    this.panel.className = 'sp-settings-panel sp-settings-panel--open sp-settings-panel--sub';

    // Back header
    const header = this.createSubHeader('Captions');
    this.panel.appendChild(header);

    const textTracks: TextTrack[] = this.api.getState('textTracks') || [];
    const currentTextTrack: TextTrack | null = this.api.getState('currentTextTrack');
    const activeId = currentTextTrack?.id ?? null;

    const group = this.createChoiceGroup('Captions');

    // Off option
    const offItem = this.createChoiceItem('Off', 'off', activeId === null);
    offItem.setAttribute('data-settings-action', 'captions-off');
    offItem.addEventListener('click', (e) => {
      e.preventDefault();
      this.selectCaption(null);
    });
    group.appendChild(offItem);

    // Text tracks
    for (const track of textTracks) {
      const item = this.createChoiceItem(
        track.label,
        track.id,
        activeId !== null && track.id === activeId,
      );
      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.selectCaption(track.id);
      });
      group.appendChild(item);
    }

    this.panel.appendChild(group);

    // Style row, only with a captions plugin that can style cues.
    const styleApi = this.getCaptionStyleApi();
    if (styleApi) {
      const hasOverrides = Object.keys(styleApi.getCaptionStyleOverrides()).length > 0;
      const styleRow = this.createMainRow(
        'Style',
        hasOverrides ? 'Custom' : 'Default',
        () => this.showPanel('caption-style')
      );
      this.panel.appendChild(styleRow);
    }
  }

  /**
   * Render the caption style screen: one row per style field showing the value
   * in effect (the viewer's choice, else the integrator's default, else
   * "Default"), then a Reset item that drops every viewer choice.
   */
  private renderCaptionStylePanel(): void {
    this.panel.innerHTML = '';
    this.panel.className = 'sp-settings-panel sp-settings-panel--open sp-settings-panel--sub';

    this.panel.appendChild(this.createSubHeader('Caption style', 'captions'));

    const styleApi = this.getCaptionStyleApi();
    this.lastCaptionStyleJson = this.captionStyleJson();
    if (!styleApi) return;

    const effective = styleApi.getCaptionStyle();
    for (const def of CAPTION_STYLE_FIELDS) {
      const value = effective[def.field];
      // An integrator default can be a hex colour, which has no option label.
      const valueLabel =
        value === undefined
          ? 'Default'
          : (def.options.find((opt) => opt.value === value)?.label ?? String(value));
      const row = this.createMainRow(def.label, valueLabel, () => this.showPanel(def.panel));
      row.setAttribute('data-field', def.field);
      this.panel.appendChild(row);
    }

    // An action, not a choice: a plain menu item with no checked state.
    const resetItem = this.createMenuItem('Reset', 'reset');
    resetItem.addEventListener('click', (e) => {
      e.preventDefault();
      this.getCaptionStyleApi()?.resetCaptionStyle();
      this.showPanel('caption-style');
    });
    this.panel.appendChild(resetItem);
  }

  /**
   * Render the option list for one caption style field: "Default" plus the
   * field's options. The checked state (checkmark and `aria-checked`) follows
   * the viewer's own choice, so "Default" is checked while the viewer has not
   * set the field, even when an integrator default is in effect.
   *
   * @param panel - The option panel to render
   */
  private renderCaptionStyleOptionPanel(panel: CaptionStyleOptionPanel): void {
    this.panel.innerHTML = '';
    this.panel.className = 'sp-settings-panel sp-settings-panel--open sp-settings-panel--sub';

    const def = CAPTION_STYLE_FIELDS.find((d) => d.panel === panel);
    if (!def) return;

    this.panel.appendChild(this.createSubHeader(def.label, 'caption-style'));

    const styleApi = this.getCaptionStyleApi();
    this.lastCaptionStyleJson = this.captionStyleJson();
    if (!styleApi) return;

    const override = styleApi.getCaptionStyleOverrides()[def.field];

    const group = this.createChoiceGroup(def.label);

    const defaultItem = this.createChoiceItem(
      'Default',
      'default',
      override === undefined,
    );
    defaultItem.addEventListener('click', (e) => {
      e.preventDefault();
      this.selectCaptionStyle(def.field, null);
    });
    group.appendChild(defaultItem);

    for (const opt of def.options) {
      const item = this.createChoiceItem(
        opt.label,
        String(opt.value),
        opt.value === override,
      );
      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.selectCaptionStyle(def.field, opt.value);
      });
      group.appendChild(item);
    }

    this.panel.appendChild(group);
  }

  /**
   * Apply one caption style choice and return to the caption style screen, with
   * focus on the row of the field just changed.
   *
   * Unlike the other pickers this does not close the menu: a viewer setting up
   * captions usually changes several fields in a row.
   *
   * @param field - Style field to change
   * @param value - New value, or null to clear the viewer's choice
   */
  private selectCaptionStyle(field: CaptionStyleField, value: CaptionStyleValue | null): void {
    this.getCaptionStyleApi()?.setCaptionStyle({ [field]: value });
    this.showPanel('caption-style', `[data-field="${field}"]`);
  }

  private renderAudioPanel(): void {
    this.panel.innerHTML = '';
    this.panel.className = 'sp-settings-panel sp-settings-panel--open sp-settings-panel--sub';

    // Back header
    const header = this.createSubHeader('Audio');
    this.panel.appendChild(header);

    const audioTracks: AudioTrack[] = this.api.getState('audioTracks') || [];
    const currentAudioTrack: AudioTrack | null = this.api.getState('currentAudioTrack');
    const activeId = currentAudioTrack?.id ?? null;

    const group = this.createChoiceGroup('Audio');

    for (const track of audioTracks) {
      const item = this.createChoiceItem(
        track.label,
        track.id,
        track.id === activeId,
      );
      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.selectAudioTrack(track.id);
      });
      group.appendChild(item);
    }

    this.panel.appendChild(group);
  }

  private selectAudioTrack(trackId: string): void {
    this.api.emit('track:audio', { trackId });
    this.close();
  }

  private updateAudioActiveStates(): void {
    const currentAudioTrack: AudioTrack | null = this.api.getState('currentAudioTrack');
    const activeId = currentAudioTrack?.id ?? null;
    this.updateCheckedStates((id) => id === activeId);
  }

  private selectCaption(trackId: string | null): void {
    this.api.emit('track:text', { trackId });
    this.close();
  }

  private updateCaptionsActiveStates(): void {
    const currentTextTrack: TextTrack | null = this.api.getState('currentTextTrack');
    const activeId = currentTextTrack?.id ?? null;
    this.updateCheckedStates((id, item) => {
      if (item.getAttribute('data-settings-action') === 'captions-off') {
        return activeId === null;
      }
      return activeId !== null && id === activeId;
    });
  }

  /**
   * Build a sub-panel's header, which doubles as its back control.
   *
   * @param title - Header text
   * @param back - Panel the header returns to
   * @returns The header element
   */
  private createSubHeader(title: string, back: Panel = 'main'): HTMLDivElement {
    const header = createElement('div', { className: 'sp-settings-panel__header' });
    header.setAttribute('role', 'menuitem');
    header.setAttribute('tabindex', '0');

    const backArrow = createElement('span', { className: 'sp-settings-panel__back' });
    backArrow.innerHTML = icons.chevronUp;

    const label = createElement('span', { className: 'sp-settings-panel__header-label' });
    label.textContent = title;

    header.appendChild(backArrow);
    header.appendChild(label);

    header.addEventListener('click', (e) => {
      e.preventDefault();
      this.showPanel(back);
    });

    header.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.showPanel(back);
      }
    });

    return header;
  }

  /**
   * Build the named group that holds one picker's choices.
   *
   * @param label - Accessible name of the group
   * @returns The empty group element
   */
  private createChoiceGroup(label: string): HTMLDivElement {
    const group = createElement('div');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    return group;
  }

  /**
   * Build one choice of a picker: a menu item announced as a radio button.
   *
   * @param label - Visible text
   * @param dataId - Value of the `data-id` attribute
   * @param checked - Whether this choice is the selected one
   * @returns The choice element
   */
  private createChoiceItem(
    label: string,
    dataId: string,
    checked: boolean,
  ): HTMLDivElement {
    const item = this.createMenuItem(label, dataId);
    item.setAttribute('role', 'menuitemradio');
    this.setChecked(item, checked);
    return item;
  }

  /**
   * Show and announce whether a choice is selected. The one writer of the
   * checkmark class and `aria-checked`, so the two cannot disagree.
   *
   * @param item - A choice from {@link SettingsMenu.createChoiceItem}
   * @param checked - Whether it is the selected one
   */
  private setChecked(item: HTMLElement, checked: boolean): void {
    item.classList.toggle('sp-settings-panel__item--active', checked);
    setAttr(item, 'aria-checked', String(checked));
  }

  /**
   * Re-apply the checked state of every choice in the open picker, in place.
   *
   * The callback takes the row's `data-id` (null when the row carries none)
   * and the row `HTMLElement` itself, so a caller can decide from the row as
   * well as the id: {@link SettingsMenu.updateCaptionsActiveStates} uses the
   * row to tell the `Off` action apart from a real track whose id is `'off'`,
   * which the `data-id` alone cannot.
   *
   * @param isChecked - Whether the choice with this `data-id` and row element
   *   is selected
   */
  private updateCheckedStates(
    isChecked: (id: string | null, item: HTMLElement) => boolean,
  ): void {
    this.panel
      .querySelectorAll<HTMLElement>('[role="menuitemradio"]')
      .forEach((item) => {
        this.setChecked(item, isChecked(item.getAttribute('data-id'), item));
      });
  }

  /**
   * Build a plain menu item that clicks itself on Enter or Space.
   *
   * @param label - Visible text
   * @param dataId - Value of the `data-id` attribute
   * @returns The item element
   */
  private createMenuItem(label: string, dataId: string): HTMLDivElement {
    const item = createElement('div', { className: 'sp-settings-panel__item' });
    item.setAttribute('role', 'menuitem');
    item.setAttribute('tabindex', '0');
    item.setAttribute('data-id', dataId);

    const labelEl = createElement('span');
    labelEl.textContent = label;

    const check = createElement('span', {
      className: 'sp-settings-panel__check',
    });
    check.innerHTML = icons.checkmark;
    check.setAttribute('aria-hidden', 'true');

    item.appendChild(labelEl);
    item.appendChild(check);

    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        item.click();
      }
    });

    return item;
  }

  private selectQuality(qualityId: string): void {
    this.api.emit('quality:select', {
      quality: qualityId,
      auto: qualityId === 'auto',
    });
    this.close();
  }

  private selectSpeed(rate: number): void {
    if (!this.isSpeedAvailable()) return;
    this.api.emit('playback:ratechange', { rate });

    // Apply to video element directly
    const video = this.api.container.querySelector('video');
    if (video) {
      video.playbackRate = rate;
    }

    this.close();
  }

  private updateQualityActiveStates(): void {
    const currentQuality = this.api.getState('currentQuality');
    const activeId = currentQuality?.id || 'auto';
    this.updateCheckedStates((id) => id === activeId);
  }

  private updateSpeedActiveStates(): void {
    const currentRate = this.api.getState('playbackRate') ?? 1;
    this.updateCheckedStates(
      (id) => Math.abs(currentRate - parseFloat(id || '1')) < 0.01,
    );
  }

  private getFocusableItems(): HTMLElement[] {
    // One selector list, so actions and choices come back in DOM order.
    return Array.from(
      this.panel.querySelectorAll<HTMLElement>(
        '[role="menuitem"], [role="menuitemradio"]',
      ),
    );
  }

  /**
   * Focus an item of the current panel on the next frame. A newer request
   * cancels the frame a pending one left behind, so only the latest request
   * focuses.
   *
   * Does nothing if by then the menu has closed or another panel is showing, so
   * a late frame never takes focus from where the viewer has gone.
   *
   * @param selector - Item to focus, looked up when the frame runs because the
   *   panel may have been rebuilt; the first item when omitted or not found
   */
  private scheduleFocus(selector?: string): void {
    const scheduledFor = this.currentPanel;
    // A newer request replaces the pending one before it can fire.
    cancelAnimationFrame(this.pendingFocusFrame);
    // Defer to next frame so the DOM is ready
    this.pendingFocusFrame = requestAnimationFrame(() => {
      this.pendingFocusFrame = 0;
      if (!this.isOpen || this.currentPanel !== scheduledFor) return;
      const preferred = selector ? this.panel.querySelector<HTMLElement>(selector) : null;
      (preferred ?? this.getFocusableItems()[0])?.focus();
    });
  }

  private navigateItems(direction: 1 | -1): void {
    const items = this.getFocusableItems();
    if (items.length === 0) return;

    const active = document.activeElement as HTMLElement;
    const currentIndex = items.indexOf(active);
    let nextIndex: number;

    if (currentIndex === -1) {
      nextIndex = direction === 1 ? 0 : items.length - 1;
    } else {
      nextIndex = (currentIndex + direction + items.length) % items.length;
    }

    items[nextIndex].focus();
  }

  /** @returns The currently selected settings panel. */
  getPanel(): Panel {
    return this.currentPanel;
  }

  /** @returns Whether the settings menu is open. */
  isMenuOpen(): boolean {
    return this.isOpen;
  }

  /** Remove the control element, its document listeners and any pending focus frame. */
  destroy(): void {
    cancelAnimationFrame(this.pendingFocusFrame);
    this.pendingFocusFrame = 0;
    document.removeEventListener('click', this.closeHandler);
    document.removeEventListener('keydown', this.keyHandler);
    this.el.remove();
  }
}
