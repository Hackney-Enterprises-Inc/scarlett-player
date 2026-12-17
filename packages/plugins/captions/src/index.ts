/**
 * Captions Plugin for Scarlett Player
 *
 * Provides WebVTT subtitle/caption support with:
 * - External WebVTT file loading via <track> elements
 * - HLS.js subtitle track extraction, driven by Hls.Events.SUBTITLE_TRACKS_UPDATED
 *   (emitted as 'hlsSubtitleTracksUpdated'), and state resync on
 *   Hls.Events.SUBTITLE_TRACK_SWITCH (emitted as 'hlsSubtitleTrackSwitch')
 * - Native HLS support (Safari/iOS) by observing the video's TextTrackList
 * - Browser-native rendering (no custom VTT parser)
 * - State sync with core textTracks/currentTextTrack
 * - Automatic cleanup on source change
 *
 * Works with existing UI controls:
 * - CaptionsButton (toggle on/off)
 * - SettingsMenu captions submenu
 */

import type { IPluginAPI, PluginType, TextTrack as ScarlettTextTrack } from '@scarlett-player/core';
import type { CaptionsPlugin, CaptionsPluginConfig, CaptionSource } from './types';
import {
  DEFAULT_STYLE_STORAGE_KEY,
  applyStylePatch,
  buildCueCss,
  editStoredStyle,
  isCaptionStyleKey,
  readStoredStyle,
  sanitizeCaptionStyle,
  writeStoredStyle,
  type CaptionStyle,
  type CaptionStylePatch,
} from './caption-style';
import { PKG_VERSION } from './version';

export type { CaptionsPlugin, CaptionsPluginConfig, CaptionSource } from './types';
export type {
  CaptionBackgroundOpacity,
  CaptionColor,
  CaptionEdgeStyle,
  CaptionFontFamily,
  CaptionFontSize,
  CaptionPaletteColor,
  CaptionStyle,
  CaptionStylePatch,
  CaptionsStyleApi,
} from './caption-style';
export { sanitizeCaptionStyle } from './caption-style';

declare module '@scarlett-player/core' {
  interface StateStore {
    /**
     * The caption text style in effect: the integrator's `style` config with
     * the viewer's overrides on top. Written by the captions plugin on init
     * and on every style change. Absent fields use the browser default.
     */
    captionStyle: CaptionStyle;
  }
}

/** Attribute set on the player container to scope its caption stylesheet. */
const SCOPE_ATTRIBUTE = 'data-sp-caption-scope';

/**
 * Key for the scope counter, shared by every copy of this module on a page.
 *
 * `Symbol.for` reaches the global symbol registry, so two separately bundled
 * copies of the plugin - the embed full and video builds, or a host bundle
 * beside the embed - read and write the same counter. A module-local counter
 * restarts at 1 in each copy, and two players sharing a scope value would be
 * styled by each other's rule, because the selector matches by attribute
 * anywhere in the document.
 */
const SCOPE_COUNTER_KEY = Symbol.for('@scarlett-player/captions/scope-counter');

/**
 * The last scope value this copy of the module handed out. It backs the shared
 * counter up: when the global object cannot be used, ids still never repeat
 * within this copy.
 */
let localScopeCounter = 0;

/**
 * The next scope value, unique across every copy of this module on the page.
 *
 * Never throws. A page that froze its globals refuses the write to the shared
 * counter, and an engine without `globalThis` fails on the reference itself;
 * either way the module-local counter answers instead. Uniqueness across
 * separately bundled copies is then best effort, and still holds within this
 * copy.
 *
 * @returns The scope id to put on a player container
 */
function nextScopeId(): string {
  let next = localScopeCounter + 1;

  try {
    const registry = globalThis as typeof globalThis & { [SCOPE_COUNTER_KEY]?: number };
    const shared = registry[SCOPE_COUNTER_KEY];
    if (typeof shared === 'number' && shared >= next) {
      next = shared + 1;
    }
    registry[SCOPE_COUNTER_KEY] = next;
  } catch {
    // Global unusable: `next` already holds the module-local value.
  }

  localScopeCounter = next;
  return String(next);
}

/** HLS.js subtitle track shape (subset we need) */
interface HlsSubtitleTrack {
  id: number;
  name: string;
  lang?: string;
  type: string;
  url: string;
}

/** HLS plugin interface (subset we access) */
interface HlsPluginLike {
  getHlsInstance(): {
    subtitleTracks?: HlsSubtitleTrack[];
    subtitleTrack?: number;
    on(event: string, handler: (...args: unknown[]) => void): void;
    off(event: string, handler: (...args: unknown[]) => void): void;
  } | null;
  isNativeHLS(): boolean;
}

/**
 * hls.js emits this once the manifest's subtitle renditions are known. It can
 * fire before or after media:loaded depending on manifest size, which is why we
 * subscribe rather than sampling on a timer.
 *
 * This is the emitted value of `Hls.Events.SUBTITLE_TRACKS_UPDATED`, not the
 * enum key. Subscribing with the string 'SUBTITLE_TRACKS_UPDATED' silently
 * matches nothing - the bug this constant exists to prevent.
 */
const HLS_SUBTITLE_TRACKS_UPDATED = 'hlsSubtitleTracksUpdated';

/**
 * hls.js emits this when it switches subtitle rendition itself - an automatic
 * switch, or Safari's own subtitle menu. Neither routes through selectTrack(),
 * so without this the player's `currentTextTrack` state goes stale and the UI
 * keeps a checkmark on the wrong entry.
 *
 * The emitted value of `Hls.Events.SUBTITLE_TRACK_SWITCH`, not the enum key -
 * same rule as {@link HLS_SUBTITLE_TRACKS_UPDATED} above.
 */
const HLS_SUBTITLE_TRACK_SWITCH = 'hlsSubtitleTrackSwitch';

/** Only used when the HLS instance isn't reachable yet at media:loaded. */
const HLS_INSTANCE_RETRY_MS = 500;

/** `HTMLMediaElement.HAVE_METADATA`. */
const HAVE_METADATA = 1;

/**
 * What a standing caption choice names: nothing, a configured source (which
 * survives its `<track>` element being rebuilt), or a track the browser owns
 * (which lasts only as long as that object).
 */
type ChoiceTarget =
  | { kind: 'off' }
  | { kind: 'source'; source: CaptionSource }
  | { kind: 'track'; track: globalThis.TextTrack };

/**
 * The standing choice for the current media, and who made it: the viewer
 * through `track:text`, the browser (its own menu or an automatic show), or
 * this plugin applying the configured default.
 */
interface CaptionChoice {
  owner: 'viewer' | 'browser' | 'default';
  target: ChoiceTarget;
}

/** The showing tracks of a loaded, undisturbed element, to compare a change to. */
interface ShowingBaseline {
  list: TextTrackList;
  resource: string;
  showing: globalThis.TextTrack[];
}

/** The subtitle and caption tracks of an element, with their state ids. */
function captionTracks(video: HTMLVideoElement): Array<{ track: globalThis.TextTrack; id: string }> {
  const tracks: Array<{ track: globalThis.TextTrack; id: string }> = [];
  for (let i = 0; i < video.textTracks.length; i++) {
    const track = video.textTracks[i];
    // Only subtitles/captions (skip chapters, metadata, etc.)
    if (track.kind !== 'subtitles' && track.kind !== 'captions') continue;
    tracks.push({ track, id: `track-${i}` });
  }
  return tracks;
}

/** The caption tracks that are showing. */
function showingTracks(video: HTMLVideoElement): globalThis.TextTrack[] {
  return captionTracks(video)
    .map(({ track }) => track)
    .filter((track) => track.mode === 'showing');
}

/** The URL the element is playing, or an empty string when it has none. */
function resourceOf(video: HTMLVideoElement): string {
  return video.getAttribute('src') || video.currentSrc || '';
}

/** Whether the element has a source and its metadata, so its modes mean something. */
function isSettled(video: HTMLVideoElement): boolean {
  return resourceOf(video) !== '' && video.readyState >= HAVE_METADATA;
}

/**
 * Create a Captions Plugin instance.
 *
 * Each `media:loaded` sets the tracks up afresh and applies the configured
 * default. The exception is a load marked `reason: 'native-pause-resume'` for
 * the source and element already attached: the configured `<track>` elements
 * are kept or repaired, and the viewer's choice (or Off) is applied again.
 *
 * Besides managing tracks, the plugin styles the cue text. When a `style` is
 * configured or the viewer saved one, `init` adds a `<style>` inside the
 * player container holding one `video::cue` rule scoped to that container, so
 * it survives source changes and container fullscreen and never reaches
 * another player. With nothing configured and nothing saved, no stylesheet is
 * added. The effective style is published as the `captionStyle` state key, and
 * the returned plugin carries `getCaptionStyle`, `getCaptionStyleOverrides`,
 * `setCaptionStyle` and `resetCaptionStyle`. `destroy` removes the stylesheet
 * and the scope attribute.
 *
 * @param config - Plugin configuration
 * @returns Captions Plugin instance, including the caption style methods
 *
 * @example
 * ```ts
 * import { createPlayer } from '@scarlett-player/core';
 * import { createCaptionsPlugin } from '@scarlett-player/captions';
 *
 * const player = await createPlayer({
 *   container: '#player',
 *   plugins: [
 *     createCaptionsPlugin({
 *       sources: [
 *         { language: 'en', label: 'English', src: '/subs/en.vtt' },
 *         { language: 'es', label: 'Spanish', src: '/subs/es.vtt' },
 *       ],
 *       autoSelect: true,
 *       defaultLanguage: 'en',
 *     }),
 *   ],
 * });
 * ```
 */
export function createCaptionsPlugin(config: CaptionsPluginConfig = {}): CaptionsPlugin {
  let api: IPluginAPI | null = null;
  let video: HTMLVideoElement | null = null;
  /**
   * The `<track>` elements added for configured sources.
   *
   * A source is found again through its element's own TextTrack object:
   * language and label do not identify it, and indexes move.
   */
  let externalTracks: Array<{ source: CaptionSource; element: HTMLTrackElement }> = [];
  let hlsSubtitleHandler: ((...args: unknown[]) => void) | null = null;
  let hlsSubtitleSwitchHandler: ((...args: unknown[]) => void) | null = null;
  /** Removes the element and TextTrackList listeners of this attachment. */
  let stopObserving: (() => void) | null = null;
  let hlsRetryTimer: ReturnType<typeof setTimeout> | null = null;
  let hlsRetryUsed = false;
  let hasAutoSelected = false;

  /** What `media:loaded` last attached to, to match a resume against it. */
  let loadedSrc: string | null = null;
  let loadedVideo: HTMLVideoElement | null = null;
  /** The list and resource pinned at `media:loaded`, to detect an unmarked swap. */
  let attachedList: TextTrackList | null = null;
  let attachedResource = '';

  let choice: CaptionChoice | null = null;
  let baseline: ShowingBaseline | null = null;
  /** The element was reset: no baseline, and no inference, until the next load. */
  let awaitingLoad = false;
  /** Every caption track already seen for this media. */
  let knownTracks = new WeakSet<globalThis.TextTrack>();
  /**
   * Tracks first discovered while the element was reset or while a marked
   * resume is being reconciled.
   */
  let lateTracks = new WeakSet<globalThis.TextTrack>();
  /**
   * Tracks already shown for this media through a reached owned assignment or
   * on an eligible settled source.
   */
  let shownTracks = new WeakSet<globalThis.TextTrack>();
  /**
   * A marked native pause resume attached this media. Only that is evidence
   * the browser is rebuilding tracks; it lasts until the next fresh setup.
   */
  let reconcilingResume = false;
  /** Non-zero while this plugin writes modes: those changes are not inferred from. */
  let writingModes = 0;
  // Versions let work that a synchronous callback overtook notice, and stop
  let choiceVersion = 0;
  let attachmentVersion = 0;
  let publishVersion = 0;

  const extractFromHLS = config.extractFromHLS !== false;
  const autoSelect = config.autoSelect ?? false;
  const defaultLanguage = config.defaultLanguage ?? 'en';
  /**
   * The configured source the host marked `default`, if any.
   *
   * Read once: `config.sources` is fixed for the life of the plugin, and the
   * track it names may not exist in the element's TextTrackList yet.
   */
  const defaultSource = config.sources?.find((source) => source.default) ?? null;

  const persistStyle = config.persistStyle !== false;
  const styleStorageKey =
    typeof config.styleStorageKey === 'string' && config.styleStorageKey
      ? config.styleStorageKey
      : DEFAULT_STYLE_STORAGE_KEY;
  /** Integrator defaults, validated once. Rejected keys are logged at init. */
  const { style: configStyle, rejected: rejectedConfigKeys } = sanitizeCaptionStyle(config.style);
  /** The viewer's overrides. Read from storage at init, changed by the style methods. */
  let viewerStyle: CaptionStyle = {};
  /**
   * Style changes made before init (`null` is a reset), replayed over the saved
   * style so init cannot undo them. Null once init has run.
   */
  let earlyStyleChanges: Array<CaptionStylePatch | null> | null = [];
  /** The `<style>` holding this player's `video::cue` rule, when one is needed. */
  let styleEl: HTMLStyleElement | null = null;
  /** The container carrying the scope attribute, kept for teardown after `api` is gone. */
  let scopedContainer: HTMLElement | null = null;
  let scopeId = '';

  /**
   * The style in effect: integrator defaults with the viewer's overrides on top.
   */
  const effectiveStyle = (): CaptionStyle => ({ ...configStyle, ...viewerStyle });

  /**
   * Write the effective style to the container's stylesheet and to state.
   *
   * The `<style>` lives inside the container so it follows the player into
   * container fullscreen and leaves with it. It exists only while there is
   * something to say: an empty style removes it, so an unstyled player carries
   * no stylesheet at all.
   */
  const applyStyle = (): void => {
    if (!api || !scopedContainer) return;

    const effective = effectiveStyle();
    const css = buildCueCss(`[${SCOPE_ATTRIBUTE}="${scopeId}"]`, effective);

    if (!css) {
      styleEl?.remove();
      styleEl = null;
    } else {
      if (!styleEl || styleEl.parentNode !== scopedContainer) {
        styleEl?.remove();
        styleEl = document.createElement('style');
        styleEl.setAttribute('data-sp-caption-style', '');
        scopedContainer.appendChild(styleEl);
      }
      styleEl.textContent = css;
    }

    api.setState('captionStyle', effective);
  };

  /**
   * Remove the stylesheet and the scope attribute. Safe to call twice.
   */
  const removeStyle = (): void => {
    styleEl?.remove();
    styleEl = null;
    scopedContainer?.removeAttribute(SCOPE_ATTRIBUTE);
    scopedContainer = null;
  };

  /**
   * Get video element from container.
   */
  const getVideo = (): HTMLVideoElement | null => {
    if (video) return video;
    video = api?.container.querySelector('video') ?? null;
    return video;
  };

  /**
   * Remove the <track> elements we added, and reset track state.
   *
   * Tracks the browser owns (native HLS renditions) are not ours to remove -
   * they go away with the source change, and the TextTrackList listener picks
   * up their replacements.
   */
  const cleanupTracks = (): void => {
    for (const { element } of externalTracks) {
      element.parentNode?.removeChild(element);
    }
    externalTracks = [];

    // Reset state
    publishTracks([], null);
  };

  /**
   * Write both track state keys. A subscriber to the first can publish a newer
   * snapshot (by selecting, or by loading something else) before the second is
   * written; the older one then stops.
   */
  const publishTracks = (
    tracks: ScarlettTextTrack[],
    current: ScarlettTextTrack | null
  ): void => {
    const publication = ++publishVersion;
    api?.setState('textTracks', tracks);
    if (publication !== publishVersion) return;
    api?.setState('currentTextTrack', current);
  };

  /**
   * Add a <track> element to the video.
   *
   * Only ever used for externally configured sources, which are real `.vtt` URLs. HLS renditions
   * are NOT added this way - hls.js creates and drives those itself (see extractHlsSubtitles).
   *
   * @param source - Caption source to attach
   */
  const addTrackElement = (source: CaptionSource): HTMLTrackElement => {
    const videoEl = getVideo();
    if (!videoEl) throw new Error('No video element');

    const trackEl = document.createElement('track');
    trackEl.kind = source.kind || 'subtitles';
    trackEl.label = source.label;
    trackEl.srclang = source.language;
    trackEl.src = source.src;
    // Selection is managed here, not by the element: `default` on a <track>
    // makes the browser show it before the plugin has synced any state, and a
    // second source with the flag would then fight the first. A source's own
    // `default` is honoured in maybeAutoSelect() instead.
    trackEl.default = false;

    videoEl.appendChild(trackEl);
    externalTracks.push({ source, element: trackEl });

    // Ensure the track starts disabled
    if (trackEl.track) {
      trackEl.track.mode = 'disabled';
    }

    return trackEl;
  };

  /**
   * Sync browser TextTrack state to Scarlett state.
   *
   * Reads the video's TextTrackList directly, so it covers tracks we appended
   * and tracks the browser created itself for native HLS.
   */
  const syncTracksToState = (): void => {
    const videoEl = getVideo();
    if (!videoEl) return;

    const tracks: ScarlettTextTrack[] = [];
    let currentTrack: ScarlettTextTrack | null = null;

    for (const { track, id } of captionTracks(videoEl)) {
      const scarlettTrack: ScarlettTextTrack = {
        id,
        label: track.label || `Track ${Number(id.slice('track-'.length)) + 1}`,
        language: track.language || '',
        kind: track.kind as 'subtitles' | 'captions',
        active: track.mode === 'showing',
      };

      tracks.push(scarlettTrack);

      if (track.mode === 'showing') {
        currentTrack = scarlettTrack;
      }
    }

    publishTracks(tracks, currentTrack);
  };

  /** Record a new standing choice. Work begun for the older one then stops. */
  const setChoice = (next: CaptionChoice): void => {
    choice = next;
    choiceVersion++;
  };

  /** Drop the choice and what was learnt about the tracks: the media changed. */
  const forgetChoice = (): void => {
    choice = null;
    choiceVersion++;
    hasAutoSelected = false;
    baseline = null;
    awaitingLoad = false;
    knownTracks = new WeakSet();
    lateTracks = new WeakSet();
    shownTracks = new WeakSet();
    reconcilingResume = false;
    attachedList = null;
    attachedResource = '';
  };

  /** Name a track as a choice target: by its source when it is one of ours. */
  const targetFor = (track: globalThis.TextTrack): ChoiceTarget => {
    const own = externalTracks.find((entry) => entry.element.track === track);
    return own ? { kind: 'source', source: own.source } : { kind: 'track', track };
  };

  /**
   * The track a target names, when the element has it now.
   *
   * @returns The track, or null for Off and for a track that is gone
   */
  const trackFor = (target: ChoiceTarget): globalThis.TextTrack | null => {
    const videoEl = getVideo();
    if (!videoEl || target.kind === 'off') return null;

    const wanted =
      target.kind === 'track'
        ? target.track
        : externalTracks.find((entry) => entry.source === target.source)?.element.track;

    return captionTracks(videoEl).find(({ track }) => track === wanted)?.track ?? null;
  };

  /** Whether the choice can be put on the element as it stands. */
  const isApplicable = (target: ChoiceTarget): boolean =>
    target.kind === 'off' || trackFor(target) !== null;

  /**
   * Whether the element still carries the list and resource `media:loaded`
   * attached to.
   *
   * @param videoEl - The observed element
   * @returns True when the element, its TextTrackList, and its pinned resource match
   */
  const matchesAttachment = (videoEl: HTMLVideoElement): boolean =>
    videoEl === loadedVideo &&
    (attachedList === null || videoEl.textTracks === attachedList) &&
    (attachedResource === '' || resourceOf(videoEl) === attachedResource);

  /**
   * Whether the element is settled on the current attachment with an intact
   * baseline, so browser shows carry evidence and prior shows preserve late modes.
   *
   * @param videoEl - The observed element
   * @returns True when settled, attached, not awaiting load, and matching the baseline
   */
  const isEligibleSettled = (videoEl: HTMLVideoElement): boolean => {
    if (awaitingLoad || !isSettled(videoEl) || !matchesAttachment(videoEl) || !baseline) {
      return false;
    }
    if (baseline.list !== videoEl.textTracks || baseline.resource !== resourceOf(videoEl)) {
      return false;
    }
    const listed = captionTracks(videoEl).map(({ track }) => track);
    return baseline.showing.every((track) => listed.includes(track));
  };

  /**
   * Whether a marked resume is being reconciled under an applicable viewer
   * choice or Off from either side.
   *
   * @returns True when automatic first shows of unshown late tracks must yield
   */
  const hasBindingIntent = (): boolean =>
    reconcilingResume &&
    choice !== null &&
    (choice.owner === 'viewer' || choice.target.kind === 'off') &&
    isApplicable(choice.target);

  /**
   * Show one caption track and disable the rest, or disable them all.
   *
   * Records a reached owned showing write before its callback runs, and
   * samples any track already showing on an eligible settled source before
   * disabling it.
   *
   * @param wanted - Track to show, or null for none
   * @returns False when a callback made a newer choice or moved to another
   *          load during a write; this one then stopped, and the newer work
   *          leaves modes and state complete
   */
  const writeModes = (wanted: globalThis.TextTrack | null): boolean => {
    const videoEl = getVideo();
    if (!videoEl) return false;

    const canSampleSettled = isEligibleSettled(videoEl);
    const version = choiceVersion;
    const attachment = attachmentVersion;
    writingModes++;
    try {
      for (const { track } of captionTracks(videoEl)) {
        if (track === wanted) {
          shownTracks.add(track);
          track.mode = 'showing';
        } else {
          if (canSampleSettled && track.mode === 'showing') {
            shownTracks.add(track);
          }
          track.mode = 'disabled';
        }
        if (version !== choiceVersion || attachment !== attachmentVersion) return false;
      }
    } finally {
      writingModes--;
    }
    return true;
  };

  /**
   * Disable only the given tracks, leaving other showing tracks untouched.
   *
   * @param tracksToDisable - Tracks whose modes should be set to disabled
   * @returns False when a synchronous callback superseded this choice or attachment
   */
  const disableTracks = (tracksToDisable: globalThis.TextTrack[]): boolean => {
    const version = choiceVersion;
    const attachment = attachmentVersion;
    writingModes++;
    try {
      for (const track of tracksToDisable) {
        track.mode = 'disabled';
        if (version !== choiceVersion || attachment !== attachmentVersion) return false;
      }
    } finally {
      writingModes--;
    }
    return true;
  };

  /** The element was reset: its modes say nothing until the next load. */
  const resetBaseline = (): void => {
    baseline = null;
    awaitingLoad = true;
  };

  /** Note what is showing now, for the next change to be compared with. */
  const refreshBaseline = (): void => {
    const videoEl = getVideo();
    if (!videoEl) {
      baseline = null;
      return;
    }
    if (!matchesAttachment(videoEl)) {
      resetBaseline();
      return;
    }
    baseline =
      !awaitingLoad && isSettled(videoEl)
        ? { list: videoEl.textTracks, resource: resourceOf(videoEl), showing: showingTracks(videoEl) }
        : null;
  };

  /**
   * Adopt a settled browser `change` against the previous baseline and refresh
   * the baseline. On a `change` of the same settled resource, a newly showing
   * track is the browser's pick, and the showing track going off while it stays
   * listed is the browser's Off.
   *
   * @param before - The settled baseline before the change
   * @param qualifying - Currently showing tracks that qualified to stay showing
   */
  const adoptBrowserChoice = (
    before: ShowingBaseline,
    qualifying: globalThis.TextTrack[]
  ): void => {
    const picked =
      qualifying.find((track) => !before.showing.includes(track)) ??
      (qualifying.length < before.showing.length ? qualifying[0] : undefined);

    if (picked) {
      setChoice({ owner: 'browser', target: targetFor(picked) });
      hasAutoSelected = true;
    } else if (qualifying.length === 0 && before.showing.length > 0) {
      setChoice({ owner: 'browser', target: { kind: 'off' } });
      hasAutoSelected = true;
    }

    refreshBaseline();
  };

  /**
   * Remember tracks seen for the first time since setup. One found during a
   * reset or a resume (other than a configured `<track>` element) is a late
   * arrival; one found during ordinary playback is not, so the viewer's first
   * pick of it in the browser's menu stands.
   *
   * @param videoEl - The observed element
   */
  const noteLateTracks = (videoEl: HTMLVideoElement): void => {
    for (const { track } of captionTracks(videoEl)) {
      if (knownTracks.has(track)) continue;
      knownTracks.add(track);
      const isConfigured = externalTracks.some((entry) => entry.element.track === track);
      if (!isConfigured && (awaitingLoad || reconcilingResume)) {
        lateTracks.add(track);
      }
    }
  };

  /**
   * Put the standing choice back on the element after a native pause resume.
   *
   * The viewer's choice and an observed Off are applied again while they can be;
   * a choice whose track was replaced leaves the replacements to the browser.
   * A track the browser is showing takes over from a default or an earlier
   * browser pick. A default whose track is gone goes through the load policy
   * again, once.
   */
  const restoreChoice = (): void => {
    const videoEl = getVideo();
    if (!videoEl) return;

    noteLateTracks(videoEl);

    if (!choice) return;

    const wanted = trackFor(choice.target);

    if (choice.owner !== 'viewer' && choice.target.kind !== 'off') {
      const other = showingTracks(videoEl).find((track) => track !== wanted);
      if (other) {
        setChoice({ owner: 'browser', target: targetFor(other) });
        return;
      }
      if (!wanted && choice.owner === 'default') {
        choice = null;
        choiceVersion++;
        hasAutoSelected = false;
        return;
      }
    }

    if (isApplicable(choice.target)) writeModes(wanted);
  };

  /**
   * Select a track for the viewer (`track:text`), or disable all with null.
   *
   * The choice is recorded before any mode is touched, so work that a mode
   * write or state write interrupts sees it.
   */
  const selectTrack = (trackId: string | null): void => {
    const videoEl = getVideo();
    if (!videoEl) return;

    if (
      !matchesAttachment(videoEl) ||
      (baseline !== null &&
        (baseline.list !== videoEl.textTracks || baseline.resource !== resourceOf(videoEl)))
    ) {
      resetBaseline();
    }

    // An explicit choice ends auto-selection for this media, so re-syncing
    // never reinstates the default language over the user's pick.
    hasAutoSelected = true;

    const picked = trackId
      ? captionTracks(videoEl).find(({ id }) => id === trackId)?.track
      : undefined;

    // An id naming no track disables everything but records no choice
    if (!trackId || picked) {
      setChoice({ owner: 'viewer', target: picked ? targetFor(picked) : { kind: 'off' } });
    }

    if (!writeModes(picked ?? null)) return;
    refreshBaseline();
    syncTracksToState();
  };

  /**
   * The state track for the source the host marked `default`.
   *
   * Resolved through the TextTrack object of the `<track>` element we added,
   * because language and label do not identify that source: a native rendition
   * carrying the same pair can sit ABOVE ours in the TextTrackList - the shape
   * native HLS produces when the manifest already offers the subtitle the host
   * also configured - and a value match would select that one instead.
   *
   * Falls back to the value match when the element has no TextTrack to compare
   * (nothing has created one yet), which keeps the marked source reachable
   * rather than unselectable.
   *
   * @param tracks - The synced `textTracks` state
   * @returns The marked source's state track, or undefined when none matches
   */
  const markedTrack = (tracks: ScarlettTextTrack[]): ScarlettTextTrack | undefined => {
    if (!defaultSource) return undefined;

    const videoEl = getVideo();
    const textTrack = externalTracks.find((entry) => entry.source === defaultSource)?.element.track;

    if (videoEl && textTrack) {
      for (let i = 0; i < videoEl.textTracks.length; i++) {
        if (videoEl.textTracks[i] !== textTrack) continue;

        const own = tracks.find((t) => t.id === `track-${i}`);
        if (own) return own;
      }
    }

    return tracks.find(
      (t) =>
        t.language === defaultSource.language &&
        (!defaultSource.label || t.label === defaultSource.label)
    );
  };

  /**
   * Select a track on load, at most once per media.
   *
   * Two things can ask for one: a source the host marked `default`, and
   * `autoSelect` with `defaultLanguage`. The marked source wins, and is
   * honoured even when `autoSelect` is off - the flag is the host naming a
   * track, not a preference to be weighed.
   *
   * A track that is already showing counts as the selection for this media -
   * whether the browser restored it or the viewer picked it from Safari's own
   * subtitle menu, neither of which routes through selectTrack. Standing down
   * keeps a later re-sync from replacing that pick.
   */
  const maybeAutoSelect = (): void => {
    if ((!autoSelect && !defaultSource) || hasAutoSelected) return;

    const videoEl = getVideo();
    if (!videoEl) return;
    if (!matchesAttachment(videoEl)) {
      resetBaseline();
      return;
    }

    if (api?.getState('currentTextTrack')) {
      hasAutoSelected = true;
      const shown = showingTracks(videoEl)[0];
      if (shown && !choice) setChoice({ owner: 'browser', target: targetFor(shown) });
      return;
    }

    const tracks = api?.getState('textTracks') || [];

    const marked = markedTrack(tracks);
    const match = marked ?? (autoSelect ? tracks.find(t => t.language === defaultLanguage) : undefined);
    if (!match) return;

    hasAutoSelected = true;

    const selected = captionTracks(videoEl).find(({ id }) => id === match.id)?.track;
    if (!selected) return;

    setChoice({ owner: 'default', target: targetFor(selected) });
    if (!writeModes(selected)) return;
    refreshBaseline();
    syncTracksToState();
    api?.logger.debug('Selected caption track on load', {
      language: match.language,
      id: match.id,
      reason: marked ? 'source default' : 'defaultLanguage',
    });
  };

  /**
   * Re-read the TextTrackList after the browser changed it.
   *
   * Fires for native HLS renditions appearing after load, for our own appended
   * tracks, and when something outside the player (Safari's native subtitle
   * menu) switches tracks.
   *
   * @param isChange - Whether the list fired `change`
   */
  const handleTextTracksChanged = (isChange: boolean): void => {
    const videoEl = getVideo();
    // A change raised from inside one of our own mode writes: that writer syncs
    if (!videoEl || writingModes > 0) return;

    if (
      !matchesAttachment(videoEl) ||
      (baseline !== null &&
        (baseline.list !== videoEl.textTracks ||
          baseline.resource !== resourceOf(videoEl) ||
          !isSettled(videoEl)))
    ) {
      resetBaseline();
    }
    noteLateTracks(videoEl);

    const binding = hasBindingIntent();
    const wanted = binding && choice ? trackFor(choice.target) : null;

    if (!isEligibleSettled(videoEl)) {
      if (
        binding &&
        showingTracks(videoEl).some((track) => lateTracks.has(track) && track !== wanted)
      ) {
        if (!writeModes(wanted)) return;
      }
      refreshBaseline();
    } else if (baseline) {
      const before = baseline;
      const showing = showingTracks(videoEl);
      const unwanted = binding
        ? showing.filter(
            (track) => lateTracks.has(track) && !shownTracks.has(track) && track !== wanted
          )
        : [];
      const qualifying = showing.filter((track) => !unwanted.includes(track));

      for (const track of showing) shownTracks.add(track);

      if (unwanted.length > 0 && qualifying.length === 0) {
        if (!writeModes(wanted)) return;
        refreshBaseline();
      } else if (unwanted.length > 0) {
        if (!disableTracks(unwanted)) return;
        if (isChange) adoptBrowserChoice(before, qualifying);
      } else if (isChange) {
        adoptBrowserChoice(before, qualifying);
      }
    }

    const attachment = attachmentVersion;
    syncTracksToState();
    if (attachment === attachmentVersion) maybeAutoSelect();
  };

  /**
   * Observe the video's TextTrackList so track changes reach Scarlett state
   * regardless of who created the tracks, and the element's reset and metadata
   * so the browser's choices are only read from a settled element. The
   * listeners act for the current attachment only.
   */
  const observeTextTracks = (): void => {
    unobserveTextTracks();

    const videoEl = getVideo();
    if (!videoEl) return;

    const attachment = attachmentVersion;
    const isCurrent = (): boolean => attachment === attachmentVersion;
    const onListEvent = (): void => {
      if (isCurrent()) handleTextTracksChanged(false);
    };
    const onChange = (): void => {
      if (isCurrent()) handleTextTracksChanged(true);
    };
    const onEmptied = (): void => {
      if (isCurrent()) resetBaseline();
    };
    const onMetadata = (): void => {
      if (!isCurrent()) return;
      if (!matchesAttachment(videoEl)) {
        resetBaseline();
        return;
      }
      if (!baseline && !awaitingLoad) refreshBaseline();
    };

    videoEl.addEventListener('emptied', onEmptied);
    videoEl.addEventListener('loadedmetadata', onMetadata);

    // TextTrackList is an EventTarget in every browser we support, but not in
    // every test environment - degrade to the one-shot sync rather than throwing.
    const list = typeof videoEl.textTracks?.addEventListener === 'function' ? videoEl.textTracks : null;
    list?.addEventListener('addtrack', onListEvent);
    list?.addEventListener('removetrack', onListEvent);
    list?.addEventListener('change', onChange);

    stopObserving = (): void => {
      videoEl.removeEventListener('emptied', onEmptied);
      videoEl.removeEventListener('loadedmetadata', onMetadata);
      list?.removeEventListener?.('addtrack', onListEvent);
      list?.removeEventListener?.('removetrack', onListEvent);
      list?.removeEventListener?.('change', onChange);
    };
  };

  /**
   * Stop observing the current element and its TextTrackList.
   */
  const unobserveTextTracks = (): void => {
    stopObserving?.();
    stopObserving = null;
  };

  /**
   * Mirror the hls.js subtitle renditions onto <track> elements.
   *
   * Safe to call repeatedly - previously derived tracks are replaced, not
   * appended to.
   */
  const extractHlsSubtitles = (): void => {
    if (!extractFromHLS || !api) return;

    const hlsPlugin = api.getPlugin<HlsPluginLike>('hls-provider');
    if (!hlsPlugin || hlsPlugin.isNativeHLS()) return;

    const hlsInstance = hlsPlugin.getHlsInstance();
    if (!hlsInstance?.subtitleTracks?.length) return;

    api.logger.debug('Syncing HLS subtitle tracks', {
      count: hlsInstance.subtitleTracks.length,
    });

    // We do NOT create track elements for these. hls.js owns its subtitle renditions: with
    // renderTextTracksNatively (its default) it has already created a TextTrack per rendition and
    // fetches and parses the VTT segments itself, so they are in videoEl.textTracks before we get
    // here and syncTracksToState() below picks them up.
    //
    // Appending a <track> per rendition duplicated every entry in the picker, and our copy was dead
    // on arrival: hlsTrack.url is the rendition PLAYLIST (subs/en.m3u8), which a <track> element
    // cannot parse as WebVTT, so it produced zero cues. Measured in production 2026-08-10 on a
    // premium HLS asset:
    //
    //   0 'English' 'disabled' undefined   <- ours
    //   1 'English' 'showing'  110         <- hls.js's
    //
    // The viewer saw two identical "English" options, one of which did nothing.
    syncTracksToState();
    maybeAutoSelect();
  };

  /**
   * Stop listening for hls.js subtitle updates.
   */
  const unsubscribeFromHls = (): void => {
    if (hlsRetryTimer) {
      clearTimeout(hlsRetryTimer);
      hlsRetryTimer = null;
    }

    if (!hlsSubtitleHandler && !hlsSubtitleSwitchHandler) return;

    const hlsInstance = api?.getPlugin<HlsPluginLike>('hls-provider')?.getHlsInstance();

    if (hlsSubtitleHandler) {
      hlsInstance?.off(HLS_SUBTITLE_TRACKS_UPDATED, hlsSubtitleHandler);
      hlsSubtitleHandler = null;
    }

    if (hlsSubtitleSwitchHandler) {
      hlsInstance?.off(HLS_SUBTITLE_TRACK_SWITCH, hlsSubtitleSwitchHandler);
      hlsSubtitleSwitchHandler = null;
    }
  };

  /**
   * Subscribe to hls.js subtitle updates and pick up anything already parsed.
   *
   * The manifest may be parsed before or after media:loaded, so we do both:
   * read what's there now, and listen for what arrives later.
   */
  const syncFromHls = (): void => {
    if (!extractFromHLS || !api) return;

    const hlsPlugin = api.getPlugin<HlsPluginLike>('hls-provider');
    if (!hlsPlugin || hlsPlugin.isNativeHLS()) return;

    const hlsInstance = hlsPlugin.getHlsInstance();

    const attachment = attachmentVersion;
    const isCurrent = (): boolean => attachment === attachmentVersion;

    if (!hlsInstance) {
      // The provider hasn't built its instance yet. Retry exactly once - a
      // still-missing instance after that means this source isn't running
      // through hls.js, and polling would never resolve it. Guarded by a flag
      // rather than by hlsRetryTimer being null, so the retry cannot re-arm
      // itself from inside its own callback.
      if (!hlsRetryUsed) {
        hlsRetryUsed = true;
        hlsRetryTimer = setTimeout(() => {
          hlsRetryTimer = null;
          if (isCurrent()) syncFromHls();
        }, HLS_INSTANCE_RETRY_MS);
      }
      return;
    }

    unsubscribeFromHls();
    hlsSubtitleHandler = (): void => {
      if (isCurrent()) extractHlsSubtitles();
    };
    hlsInstance.on(HLS_SUBTITLE_TRACKS_UPDATED, hlsSubtitleHandler);

    // Follow the switch, but only to re-read the element. Writing back to
    // hlsInstance.subtitleTrack from here would put us back in the territory of
    // the 2026-08-10 duplicate-track incident documented in
    // extractHlsSubtitles(); syncTracksToState() is the single writer of
    // textTracks/currentTextTrack and stays that way.
    hlsSubtitleSwitchHandler = (): void => {
      if (isCurrent()) syncTracksToState();
    };
    hlsInstance.on(HLS_SUBTITLE_TRACK_SWITCH, hlsSubtitleSwitchHandler);

    extractHlsSubtitles();
  };

  /**
   * Initialize external sources from config.
   */
  const initSources = (): void => {
    if (!config.sources?.length) return;

    for (const source of config.sources) {
      addTrackElement(source);
    }
  };

  /**
   * Keep each source's `<track>` element across a native pause resume, so its
   * TextTrack survives, and replace only one that is gone from the video or no
   * longer points at its file. Repaired configured tracks are recorded as known
   * sources rather than late arrivals.
   */
  const repairSources = (): void => {
    const videoEl = getVideo();

    for (const source of config.sources ?? []) {
      const entry = externalTracks.find((candidate) => candidate.source === source);
      if (entry?.element.parentNode === videoEl && entry.element.getAttribute('src') === source.src) {
        continue;
      }

      entry?.element.remove();
      externalTracks = externalTracks.filter((candidate) => candidate !== entry);
      addTrackElement(source);
    }

    if (videoEl) {
      for (const { track } of captionTracks(videoEl)) {
        if (externalTracks.some((entry) => entry.element.track === track)) {
          knownTracks.add(track);
          lateTracks.delete(track);
        }
      }
    }
  };

  /**
   * Attach to the media that just loaded.
   *
   * A load marked `native-pause-resume` for the source and element already
   * attached keeps the tracks and puts the caption choice back. Every other
   * load starts over: new `<track>` elements, no choice, defaults armed.
   *
   * @param payload - The `media:loaded` payload
   */
  const handleMediaLoaded = (payload?: { src: string; reason?: string }): void => {
    const previousVideo = loadedVideo;
    // Reset video reference (may be new element after source switch)
    video = null;
    const videoEl = getVideo();
    const resumed =
      payload?.reason === 'native-pause-resume' &&
      videoEl !== null &&
      videoEl === previousVideo &&
      payload.src === loadedSrc;
    loadedSrc = payload?.src ?? null;
    loadedVideo = videoEl;

    const attachment = ++attachmentVersion;
    const isStale = (): boolean => attachment !== attachmentVersion;
    hlsRetryUsed = false;
    unsubscribeFromHls();
    unobserveTextTracks();

    if (resumed) {
      repairSources();
      attachedList = videoEl.textTracks;
      attachedResource = resourceOf(videoEl);
      baseline = null;
      awaitingLoad = false;
      reconcilingResume = true;
    } else {
      forgetChoice();
      // Clean up previous tracks
      cleanupTracks();
      if (isStale()) return;
      // Add external sources
      initSources();
      attachedList = videoEl?.textTracks ?? null;
      attachedResource = videoEl ? resourceOf(videoEl) : '';
    }

    // Watch the TextTrackList before syncing, so nothing added between the
    // two is missed.
    observeTextTracks();

    if (resumed) {
      restoreChoice();
      if (isStale()) return;
    } else if (videoEl) {
      // What is here at setup is not a late arrival
      for (const { track } of captionTracks(videoEl)) knownTracks.add(track);
    }
    refreshBaseline();

    // Pick up whatever already exists - our own <track> elements, and the
    // renditions the browser parsed itself on the native HLS path, which
    // never emit an addtrack event we could have waited for.
    syncTracksToState();
    if (isStale()) return;
    maybeAutoSelect();
    if (isStale()) return;

    // hls.js path: subscribe, and read anything already parsed.
    syncFromHls();
  };

  /** Let go of the media: nothing about it carries into the next load. */
  const detach = (): void => {
    attachmentVersion++;
    loadedSrc = null;
    loadedVideo = null;
    forgetChoice();
    unsubscribeFromHls();
    unobserveTextTracks();
    cleanupTracks();
  };

  return {
    id: 'captions',
    name: 'Captions',
    version: PKG_VERSION,
    type: 'feature' as PluginType,
    description: 'WebVTT subtitles and closed captions with HLS extraction',

    init(pluginApi: IPluginAPI): void {
      api = pluginApi;
      api.logger.debug('Captions plugin initialized');

      // Initialize state
      api.setState('textTracks', []);
      api.setState('currentTextTrack', null);

      // Caption style. Scope first, so the rule can only ever match this player.
      scopedContainer = api.container;
      scopeId = nextScopeId();
      scopedContainer.setAttribute(SCOPE_ATTRIBUTE, scopeId);

      if (rejectedConfigKeys.length > 0) {
        api.logger.warn('Ignoring invalid caption style config', { rejected: rejectedConfigKeys });
      }

      if (persistStyle) {
        // A change made before init wins over what was saved.
        viewerStyle = (earlyStyleChanges ?? []).reduce<CaptionStyle>(
          (style, change) => (change === null ? {} : applyStylePatch(style, change)),
          readStoredStyle(styleStorageKey)
        );
      }
      earlyStyleChanges = null;

      api.defineState('captionStyle', effectiveStyle());
      applyStyle();

      // Listen for track:text events (from CaptionsButton / SettingsMenu)
      const unsubTrackText = api.on('track:text', ({ trackId }) => {
        selectTrack(trackId);
      });

      // On media loaded, initialize tracks
      const unsubLoaded = api.on('media:loaded', handleMediaLoaded);

      // On source change via load-request, clean up
      const unsubLoadRequest = api.on('media:load-request', () => {
        video = null;
        hlsRetryUsed = false;
        detach();
      });

      // Register cleanup
      api.onDestroy(() => {
        unsubTrackText();
        unsubLoaded();
        unsubLoadRequest();
        detach();
        removeStyle();
      });
    },

    destroy(): void {
      api?.logger.debug('Captions plugin destroyed');
      detach();
      removeStyle();
      video = null;
      api = null;
    },

    getCaptionStyle(): CaptionStyle {
      return effectiveStyle();
    },

    getCaptionStyleOverrides(): CaptionStyle {
      return { ...viewerStyle };
    },

    setCaptionStyle(patch: CaptionStylePatch): void {
      if (typeof patch !== 'object' || patch === null) return;

      const deletes: Record<string, null> = {};
      const values: Record<string, unknown> = {};

      for (const [key, value] of Object.entries(patch)) {
        if (value === null && isCaptionStyleKey(key)) {
          deletes[key] = null;
        } else {
          values[key] = value;
        }
      }

      const { style, rejected } = sanitizeCaptionStyle(values);
      if (rejected.length > 0) {
        api?.logger.warn('Ignoring invalid caption style values', { rejected });
      }

      // Only what this call changes is saved: players sharing the key keep
      // each other's other choices
      const edit: CaptionStylePatch = { ...deletes, ...style };
      if (Object.keys(edit).length > 0) {
        viewerStyle = applyStylePatch(viewerStyle, edit);
        earlyStyleChanges?.push(edit);
        if (persistStyle) editStoredStyle(styleStorageKey, edit);
      }
      applyStyle();
    },

    resetCaptionStyle(): void {
      viewerStyle = {};
      earlyStyleChanges?.push(null);
      if (persistStyle) writeStoredStyle(styleStorageKey, null);
      applyStyle();
    },
  };
}

export default createCaptionsPlugin;
