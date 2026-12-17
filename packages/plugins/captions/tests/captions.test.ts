/**
 * Tests for Captions Plugin
 */
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import type { IPluginAPI } from '@scarlett-player/core';
import { createCaptionsPlugin } from '../src/index';

/**
 * A stubbed `IPluginAPI` whose methods are vitest mocks, plus the `<video>`
 * element the plugin finds inside the container.
 *
 * Extending `IPluginAPI` is what lets `plugin.init(mockApi)` type-check without
 * a cast at every call site, while each method stays a `Mock` so a case can read
 * `.mock.calls` or install an implementation. Declaring the extension is also
 * what catches drift: this stub had fallen behind the interface (no `pluginId`,
 * no `defineState`) and nothing said so until the package gained a `typecheck`
 * script on 2026-09-02.
 */
interface MockPluginApi extends IPluginAPI {
  video: HTMLVideoElement;
  logger: { debug: Mock; info: Mock; warn: Mock; error: Mock };
  getState: Mock;
  setState: Mock;
  defineState: Mock;
  on: Mock;
  off: Mock;
  emit: Mock;
  getPlugin: Mock;
  onDestroy: Mock;
  subscribeToState: Mock;
}

/**
 * Build a mock plugin API backed by a real container holding a real `<video>`.
 *
 * @returns Mock plugin API
 */
function createMockApi(): MockPluginApi {
  const container = document.createElement('div');
  const video = document.createElement('video');
  container.appendChild(video);

  return {
    pluginId: 'captions',
    container,
    video,
    logger: {
      info: vi.fn(),
      error: vi.fn(),
      warn: vi.fn(),
      debug: vi.fn(),
    },
    on: vi.fn().mockReturnValue(vi.fn()),
    off: vi.fn(),
    emit: vi.fn(),
    setState: vi.fn(),
    defineState: vi.fn(),
    getState: vi.fn().mockReturnValue(null),
    subscribeToState: vi.fn().mockReturnValue(vi.fn()),
    onDestroy: vi.fn(),
    getPlugin: vi.fn().mockReturnValue(null),
  };
}

describe('createCaptionsPlugin', () => {
  it('creates a plugin with correct metadata', () => {
    const plugin = createCaptionsPlugin();

    expect(plugin.id).toBe('captions');
    expect(plugin.name).toBe('Captions');
    expect(plugin.type).toBe('feature');
  });

  it('accepts empty config', () => {
    const plugin = createCaptionsPlugin();
    expect(plugin).toBeDefined();
  });

  it('accepts full config', () => {
    const plugin = createCaptionsPlugin({
      sources: [
        { language: 'en', label: 'English', src: '/subs/en.vtt' },
      ],
      extractFromHLS: true,
      autoSelect: true,
      defaultLanguage: 'en',
    });
    expect(plugin).toBeDefined();
  });
});

describe('init and state', () => {
  let mockApi: ReturnType<typeof createMockApi>;

  beforeEach(() => {
    mockApi = createMockApi();
  });

  it('initializes text track state', () => {
    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);

    expect(mockApi.setState).toHaveBeenCalledWith('textTracks', []);
    expect(mockApi.setState).toHaveBeenCalledWith('currentTextTrack', null);
  });

  it('registers event listeners', () => {
    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);

    // Should listen for track:text, media:loaded, media:load-request
    const registeredEvents = mockApi.on.mock.calls.map((call: unknown[]) => call[0]);
    expect(registeredEvents).toContain('track:text');
    expect(registeredEvents).toContain('media:loaded');
    expect(registeredEvents).toContain('media:load-request');
  });

  it('registers onDestroy callback', () => {
    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);

    expect(mockApi.onDestroy).toHaveBeenCalled();
  });
});

describe('external sources', () => {
  let mockApi: ReturnType<typeof createMockApi>;
  let mediaLoadedCallback: (() => void) | null = null;

  beforeEach(() => {
    mockApi = createMockApi();
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'media:loaded') mediaLoadedCallback = cb as () => void;
      return vi.fn();
    });
  });

  it('adds <track> elements for configured sources on media:loaded', () => {
    const plugin = createCaptionsPlugin({
      sources: [
        { language: 'en', label: 'English', src: '/subs/en.vtt' },
        { language: 'es', label: 'Spanish', src: '/subs/es.vtt' },
      ],
    });
    plugin.init(mockApi);

    mediaLoadedCallback?.();

    const tracks = mockApi.video.querySelectorAll('track');
    expect(tracks.length).toBe(2);
  });

  it('sets correct attributes on <track> elements', () => {
    const plugin = createCaptionsPlugin({
      sources: [
        { language: 'en', label: 'English', src: '/subs/en.vtt', kind: 'captions' },
      ],
    });
    plugin.init(mockApi);

    mediaLoadedCallback?.();

    const track = mockApi.video.querySelector('track');
    expect(track?.getAttribute('srclang')).toBe('en');
    expect(track?.getAttribute('label')).toBe('English');
    expect(track?.getAttribute('src')).toBe('/subs/en.vtt');
    expect(track?.getAttribute('kind')).toBe('captions');
  });

  it('defaults kind to subtitles', () => {
    const plugin = createCaptionsPlugin({
      sources: [
        { language: 'en', label: 'English', src: '/subs/en.vtt' },
      ],
    });
    plugin.init(mockApi);

    mediaLoadedCallback?.();

    const track = mockApi.video.querySelector('track');
    expect(track?.getAttribute('kind')).toBe('subtitles');
  });

  it('syncs tracks to state after adding sources', () => {
    const plugin = createCaptionsPlugin({
      sources: [
        { language: 'en', label: 'English', src: '/subs/en.vtt' },
      ],
    });
    plugin.init(mockApi);

    mediaLoadedCallback?.();

    // State should be synced (setState called with textTracks)
    // The initial call is [], then after adding sources it should update
    const textTracksCalls = mockApi.setState.mock.calls.filter(
      (call: unknown[]) => call[0] === 'textTracks'
    );
    expect(textTracksCalls.length).toBeGreaterThanOrEqual(1);
  });
});

describe('track selection', () => {
  let mockApi: ReturnType<typeof createMockApi>;
  let trackTextCallback: ((data: { trackId: string | null }) => void) | null = null;
  let mediaLoadedCallback: (() => void) | null = null;

  beforeEach(() => {
    mockApi = createMockApi();
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'track:text') trackTextCallback = cb as (data: { trackId: string | null }) => void;
      if (event === 'media:loaded') mediaLoadedCallback = cb as () => void;
      return vi.fn();
    });
  });

  it('handles track:text event for selection', () => {
    const plugin = createCaptionsPlugin({
      sources: [
        { language: 'en', label: 'English', src: '/subs/en.vtt' },
      ],
    });
    plugin.init(mockApi);

    mediaLoadedCallback?.();

    // Select the first track
    trackTextCallback?.({ trackId: 'track-0' });

    // Verify state was updated
    const currentTrackCalls = mockApi.setState.mock.calls.filter(
      (call: unknown[]) => call[0] === 'currentTextTrack'
    );
    expect(currentTrackCalls.length).toBeGreaterThanOrEqual(1);
  });

  it('disables all tracks when trackId is null', () => {
    const plugin = createCaptionsPlugin({
      sources: [
        { language: 'en', label: 'English', src: '/subs/en.vtt' },
      ],
    });
    plugin.init(mockApi);

    mediaLoadedCallback?.();

    // Disable
    trackTextCallback?.({ trackId: null });

    const currentTrackCalls = mockApi.setState.mock.calls.filter(
      (call: unknown[]) => call[0] === 'currentTextTrack' && call[1] === null
    );
    expect(currentTrackCalls.length).toBeGreaterThanOrEqual(1);
  });
});

describe('cleanup on source change', () => {
  let mockApi: ReturnType<typeof createMockApi>;
  let loadRequestCallback: (() => void) | null = null;
  let mediaLoadedCallback: (() => void) | null = null;

  beforeEach(() => {
    mockApi = createMockApi();
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'media:load-request') loadRequestCallback = cb as () => void;
      if (event === 'media:loaded') mediaLoadedCallback = cb as () => void;
      return vi.fn();
    });
  });

  it('removes old <track> elements on media:load-request', () => {
    const plugin = createCaptionsPlugin({
      sources: [
        { language: 'en', label: 'English', src: '/subs/en.vtt' },
      ],
    });
    plugin.init(mockApi);

    // First load
    mediaLoadedCallback?.();
    expect(mockApi.video.querySelectorAll('track').length).toBe(1);

    // Source change
    loadRequestCallback?.();
    expect(mockApi.video.querySelectorAll('track').length).toBe(0);
  });

  it('resets textTracks state on cleanup', () => {
    const plugin = createCaptionsPlugin({
      sources: [
        { language: 'en', label: 'English', src: '/subs/en.vtt' },
      ],
    });
    plugin.init(mockApi);

    mediaLoadedCallback?.();
    loadRequestCallback?.();

    const resetCalls = mockApi.setState.mock.calls.filter(
      (call: unknown[]) => call[0] === 'textTracks' && (call[1] as unknown[]).length === 0
    );
    expect(resetCalls.length).toBeGreaterThanOrEqual(1);
  });
});

/**
 * Build a stand-in TextTrackList. jsdom's own list is not an EventTarget and
 * cannot be populated, so tests that need tracks supply their own.
 */
function fakeTextTrackList(
  tracks: Array<{ kind: string; label: string; language: string; mode?: string }>,
): TextTrackList {
  const target = new EventTarget();
  const list: Record<string | number, unknown> = {
    length: tracks.length,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  };
  tracks.forEach((track, i) => {
    list[i] = { mode: 'disabled', ...track };
  });
  return list as unknown as TextTrackList;
}

/**
 * A TextTrackList double that grows the way a browser's does: the native
 * renditions the element already carried, then one TextTrack per `<track>` the
 * plugin appends.
 *
 * jsdom creates neither the TextTrack nor the list entry for an appended
 * `<track>`, so the object is minted on first read and hung off the element as
 * `.track` - the property the plugin compares against to tell its own track
 * from a native one with the same language and label.
 *
 * @param video - The element the plugin appends its `<track>` elements to
 * @param native - Tracks that precede them in the list
 * @returns A TextTrackList double reflecting both
 */
function liveTextTrackList(
  video: HTMLVideoElement,
  native: Array<{ kind: string; label: string; language: string; mode?: string }>,
): TextTrackList {
  const target = new EventTarget();

  const trackOf = (el: HTMLTrackElement): unknown => {
    const existing = (el as unknown as { track?: unknown }).track;
    if (existing) return existing;

    const created = { kind: el.kind, label: el.label, language: el.srclang, mode: 'disabled' };
    Object.defineProperty(el, 'track', { value: created, configurable: true });
    return created;
  };

  // Mapped once so a write to `mode` survives the next read; the appended
  // tracks are cached on their own elements by trackOf.
  const fixedNative = native.map((track) => ({ mode: 'disabled', ...track }));

  const list = {
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  };

  const all = (): unknown[] => [
    ...fixedNative,
    ...Array.from(video.querySelectorAll('track')).map(trackOf),
  ];

  return new Proxy(list, {
    get(base, prop, receiver) {
      if (prop === 'length') return all().length;
      if (typeof prop === 'string' && /^\d+$/.test(prop)) return all()[Number(prop)];
      return Reflect.get(base, prop, receiver);
    },
  }) as unknown as TextTrackList;
}

/**
 * Wire a mock API's getState/setState into a real store, so code that writes
 * state and reads it back (maybeAutoSelect) behaves as it does in the player.
 */
function withStatefulApi(mockApi: ReturnType<typeof createMockApi>): void {
  const state: Record<string, unknown> = {};
  mockApi.setState.mockImplementation((key: string, value: unknown) => {
    state[key] = value;
  });
  mockApi.getState.mockImplementation((key: string) => state[key] ?? null);
}

/** Minimal hls.js instance double exposing the subtitle surface we read. */
function fakeHlsPlugin(subtitleTracks: Array<{ id: number; name: string; lang: string; url: string }>) {
  const handlers: Record<string, (...args: unknown[]) => void> = {};
  const instance = {
    subtitleTracks,
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers[event] = handler;
    }),
    off: vi.fn(),
  };
  return {
    plugin: { getHlsInstance: () => instance, isNativeHLS: () => false },
    instance,
    fire: (event: string) => handlers[event]?.(),
  };
}

describe('native HLS (Safari/iOS)', () => {
  it('syncs tracks the browser created, with no hls.js instance', () => {
    const mockApi = createMockApi();
    // Initialised to a no-op rather than null: TypeScript does not track the
    // assignment made inside the mockImplementation callback below, so a null
    // initialiser leaves the variable narrowed to null and the call site below
    // is typed `never`.
    let mediaLoadedCallback: () => void = () => {};
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'media:loaded') mediaLoadedCallback = cb as () => void;
      return vi.fn();
    });
    mockApi.getPlugin.mockReturnValue({
      getHlsInstance: () => null,
      isNativeHLS: () => true,
    });

    // Safari parses the manifest itself and populates textTracks before load.
    Object.defineProperty(mockApi.video, 'textTracks', {
      value: fakeTextTrackList([
        { kind: 'subtitles', label: 'English', language: 'en' },
        { kind: 'subtitles', label: 'Spanish', language: 'es' },
      ]),
      configurable: true,
    });

    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    const lastTextTracks = mockApi.setState.mock.calls
      .filter((call: unknown[]) => call[0] === 'textTracks')
      .pop();

    expect((lastTextTracks?.[1] as unknown[]).length).toBe(2);
  });
});

describe('hls.js subtitle extraction', () => {
  let mockApi: ReturnType<typeof createMockApi>;
  let mediaLoadedCallback: (() => void) | null;
  let hls: ReturnType<typeof fakeHlsPlugin>;

  beforeEach(() => {
    mediaLoadedCallback = null;
    mockApi = createMockApi();
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'media:loaded') mediaLoadedCallback = cb as () => void;
      return vi.fn();
    });
    hls = fakeHlsPlugin([
      { id: 0, name: 'English', lang: 'en', url: '/subs/en.m3u8' },
      { id: 1, name: 'Spanish', lang: 'es', url: '/subs/es.m3u8' },
    ]);
    mockApi.getPlugin.mockReturnValue(hls.plugin);
  });

  it('subscribes to the event hls.js actually emits', () => {
    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    expect(hls.instance.on).toHaveBeenCalledWith('hlsSubtitleTracksUpdated', expect.any(Function));
  });

  it('adds NO <track> for hls.js renditions', () => {
    // hls.js owns its subtitle renditions: with renderTextTracksNatively (its default) it has
    // already created a TextTrack per rendition and fetches the VTT segments itself. Adding our
    // own showed the viewer two identical "English" options, and ours was the dead one - its src
    // is the rendition PLAYLIST (subs/en.m3u8), which a <track> cannot parse as WebVTT, so it
    // produced zero cues. Measured in production 2026-08-10.
    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    expect(mockApi.video.querySelectorAll('track').length).toBe(0);
  });

  it('never appends an m3u8 to a track element', () => {
    // The specific defect, asserted directly: a <track> can only parse WebVTT. If a rendition URL
    // ever reaches addTrackElement again, this fails regardless of how the counting changes.
    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    hls.fire('hlsSubtitleTracksUpdated');

    const sources = [...mockApi.video.querySelectorAll('track')].map(el => el.getAttribute('src'));

    expect(sources.some(src => src?.endsWith('.m3u8'))).toBe(false);
  });

  it('reports hls.js renditions through state, not through track elements', () => {
    // The tracks hls.js created are in the TextTrackList before we run, so syncTracksToState()
    // is the whole job.
    Object.defineProperty(mockApi.video, 'textTracks', {
      value: fakeTextTrackList([
        { kind: 'subtitles', label: 'English', language: 'en' },
        { kind: 'subtitles', label: 'Spanish', language: 'es' },
      ]),
      configurable: true,
    });

    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    const lastTextTracks = mockApi.setState.mock.calls
      .filter((call: unknown[]) => call[0] === 'textTracks')
      .pop();

    expect((lastTextTracks?.[1] as unknown[]).length).toBe(2);
    expect(mockApi.video.querySelectorAll('track').length).toBe(0);
  });

  it('keeps configured sources when the rendition event fires again', () => {
    const plugin = createCaptionsPlugin({
      sources: [{ language: 'fr', label: 'French', src: '/subs/fr.vtt' }],
    });
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    hls.fire('hlsSubtitleTracksUpdated');

    // The configured source is a real .vtt and stays ours to manage. Renditions add nothing.
    expect(mockApi.video.querySelectorAll('track').length).toBe(1);
    expect(mockApi.video.querySelector('track[srclang="fr"]')).not.toBeNull();
  });

  it('subscribes to the subtitle switch hls.js emits for its own changes', () => {
    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    expect(hls.instance.on).toHaveBeenCalledWith('hlsSubtitleTrackSwitch', expect.any(Function));
  });

  it('follows a switch hls.js made itself, without going through selectTrack', () => {
    // An automatic switch, or Safari's own subtitle menu, never routes through
    // selectTrack(), so currentTextTrack went stale and the UI kept a checkmark
    // on the wrong entry.
    const list = fakeTextTrackList([
      { kind: 'subtitles', label: 'English', language: 'en' },
      { kind: 'subtitles', label: 'Spanish', language: 'es' },
    ]);
    Object.defineProperty(mockApi.video, 'textTracks', { value: list, configurable: true });

    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    // hls.js flips the rendition on the element behind our back.
    (list[1] as unknown as { mode: string }).mode = 'showing';
    hls.fire('hlsSubtitleTrackSwitch');

    const current = mockApi.setState.mock.calls
      .filter((call: unknown[]) => call[0] === 'currentTextTrack')
      .pop();

    expect((current?.[1] as { label: string } | null)?.label).toBe('Spanish');
  });

  it('adds no duplicate entries when the switch handler resyncs', () => {
    Object.defineProperty(mockApi.video, 'textTracks', {
      value: fakeTextTrackList([
        { kind: 'subtitles', label: 'English', language: 'en' },
        { kind: 'subtitles', label: 'Spanish', language: 'es' },
      ]),
      configurable: true,
    });

    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    hls.fire('hlsSubtitleTrackSwitch');
    hls.fire('hlsSubtitleTrackSwitch');

    const lastTextTracks = mockApi.setState.mock.calls
      .filter((call: unknown[]) => call[0] === 'textTracks')
      .pop();

    expect((lastTextTracks?.[1] as unknown[]).length).toBe(2);
    expect(mockApi.video.querySelectorAll('track').length).toBe(0);
  });

  it('unsubscribes from hls.js on destroy', () => {
    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    plugin.destroy();

    expect(hls.instance.off).toHaveBeenCalledWith('hlsSubtitleTracksUpdated', expect.any(Function));
    expect(hls.instance.off).toHaveBeenCalledWith('hlsSubtitleTrackSwitch', expect.any(Function));
  });
});

describe('auto-select', () => {

  /**
   * Drive a plugin to the point where selection has run once.
   *
   * The element's TextTrackList is replaced with a double because jsdom
   * creates no TextTrack for an appended `<track>`, so the list the plugin
   * reads has to be supplied.
   */
  const loadWith = (
    config: Parameters<typeof createCaptionsPlugin>[0],
    tracks: Array<{ kind: string; label: string; language: string; mode?: string }>,
  ) => {
    const mockApi = createMockApi();
    withStatefulApi(mockApi);
    let mediaLoaded: () => void = () => {};
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'media:loaded') mediaLoaded = cb as () => void;
      return vi.fn();
    });
    mockApi.getPlugin.mockReturnValue({ getHlsInstance: () => null, isNativeHLS: () => true });

    Object.defineProperty(mockApi.video, 'textTracks', {
      value: fakeTextTrackList(tracks),
      configurable: true,
    });

    const plugin = createCaptionsPlugin(config);
    plugin.init(mockApi);
    mediaLoaded();

    return {
      selected: () =>
        (mockApi.getState('currentTextTrack') as { language: string; label: string } | null) ?? null,
    };
  };

  it('selects a source the host marked default, with autoSelect off', () => {
    const { selected } = loadWith(
      {
        sources: [
          { src: 'en.vtt', label: 'English', language: 'en' },
          { src: 'es.vtt', label: 'Spanish', language: 'es', default: true },
        ],
      },
      [
        { kind: 'subtitles', label: 'English', language: 'en' },
        { kind: 'subtitles', label: 'Spanish', language: 'es' },
      ],
    );

    // The flag is the host naming a track, not a preference to weigh against
    // autoSelect - which is off here.
    expect(selected()?.language).toBe('es');
  });

  it('prefers the marked source over defaultLanguage', () => {
    const { selected } = loadWith(
      {
        autoSelect: true,
        defaultLanguage: 'en',
        sources: [
          { src: 'en.vtt', label: 'English', language: 'en' },
          { src: 'es.vtt', label: 'Spanish', language: 'es', default: true },
        ],
      },
      [
        { kind: 'subtitles', label: 'English', language: 'en' },
        { kind: 'subtitles', label: 'Spanish', language: 'es' },
      ],
    );

    expect(selected()?.language).toBe('es');
  });

  it('tells two renditions of one language apart by label', () => {
    const { selected } = loadWith(
      {
        sources: [
          { src: 'en.vtt', label: 'English', language: 'en' },
          { src: 'en-sdh.vtt', label: 'English (SDH)', language: 'en', default: true },
        ],
      },
      [
        { kind: 'subtitles', label: 'English', language: 'en' },
        { kind: 'subtitles', label: 'English (SDH)', language: 'en' },
      ],
    );

    // Language alone would have matched the plain English row above it; the
    // label is what makes the marked rendition reachable at all.
    expect(selected()).toMatchObject({ language: 'en', label: 'English (SDH)' });
  });

  it('selects the configured source, not an identical native track above it', () => {
    const mockApi = createMockApi();
    withStatefulApi(mockApi);
    let mediaLoaded: () => void = () => {};
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'media:loaded') mediaLoaded = cb as () => void;
      return vi.fn();
    });
    mockApi.getPlugin.mockReturnValue({ getHlsInstance: () => null, isNativeHLS: () => true });

    // A rendition the browser parsed from the manifest itself, carrying the
    // same language and label as the source the host configured - which is
    // what native HLS produces when the two overlap.
    Object.defineProperty(mockApi.video, 'textTracks', {
      value: liveTextTrackList(mockApi.video, [
        { kind: 'subtitles', label: 'English', language: 'en' },
      ]),
      configurable: true,
    });

    const plugin = createCaptionsPlugin({
      sources: [{ src: 'en.vtt', label: 'English', language: 'en', default: true }],
    });
    plugin.init(mockApi);
    mediaLoaded();

    // Matched on values the native track above answers first, and the viewer
    // gets a file the host never configured.
    expect(mockApi.getState('currentTextTrack')).toMatchObject({
      id: 'track-1',
      language: 'en',
      label: 'English',
    });
    expect((mockApi.video.textTracks[0] as unknown as { mode: string }).mode).toBe('disabled');
  });

  it('leaves a track the browser is already showing alone', () => {
    const { selected } = loadWith(
      {
        sources: [
          { src: 'en.vtt', label: 'English', language: 'en', default: true },
          { src: 'es.vtt', label: 'Spanish', language: 'es' },
        ],
      },
      [
        { kind: 'subtitles', label: 'English', language: 'en' },
        { kind: 'subtitles', label: 'Spanish', language: 'es', mode: 'showing' },
      ],
    );

    expect(selected()?.language).toBe('es');
  });

  it('selects nothing when no source is marked and autoSelect is off', () => {
    const { selected } = loadWith(
      { sources: [{ src: 'en.vtt', label: 'English', language: 'en' }] },
      [{ kind: 'subtitles', label: 'English', language: 'en' }],
    );

    expect(selected()).toBeNull();
  });
  it('does not override a selection made outside the player', () => {
    const mockApi = createMockApi();
    withStatefulApi(mockApi);
    // Initialised to a no-op rather than null: TypeScript does not track the
    // assignment made inside the mockImplementation callback below, so a null
    // initialiser leaves the variable narrowed to null and the call site below
    // is typed `never`.
    let mediaLoadedCallback: () => void = () => {};
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'media:loaded') mediaLoadedCallback = cb as () => void;
      return vi.fn();
    });
    mockApi.getPlugin.mockReturnValue({ getHlsInstance: () => null, isNativeHLS: () => true });

    // Safari has parsed one rendition so far, and it isn't defaultLanguage -
    // so auto-select finds no match and stays armed.
    const list = fakeTextTrackList([{ kind: 'subtitles', label: 'Spanish', language: 'es' }]);
    Object.defineProperty(mockApi.video, 'textTracks', { value: list, configurable: true });

    const plugin = createCaptionsPlugin({ autoSelect: true, defaultLanguage: 'en' });
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    // The viewer turns on Spanish from Safari's own menu, and an English
    // rendition shows up afterwards.
    (list as unknown as Record<number, { mode: string }>)[0].mode = 'showing';
    (list as unknown as Record<number, unknown>)[1] = {
      kind: 'subtitles',
      label: 'English',
      language: 'en',
      mode: 'disabled',
    };
    (list as unknown as { length: number }).length = 2;

    list.dispatchEvent(new Event('change'));

    // Spanish must survive: auto-select stands down once something is showing.
    expect((mockApi.getState('currentTextTrack') as { language: string } | null)?.language).toBe('es');
  });
});

describe('hls instance retry', () => {
  it('retries once and then stops when no hls.js instance appears', () => {
    vi.useFakeTimers();

    const mockApi = createMockApi();
    // Initialised to a no-op rather than null: TypeScript does not track the
    // assignment made inside the mockImplementation callback below, so a null
    // initialiser leaves the variable narrowed to null and the call site below
    // is typed `never`.
    let mediaLoadedCallback: () => void = () => {};
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'media:loaded') mediaLoadedCallback = cb as () => void;
      return vi.fn();
    });

    const getHlsInstance = vi.fn().mockReturnValue(null);
    mockApi.getPlugin.mockReturnValue({ getHlsInstance, isNativeHLS: () => false });

    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);
    mediaLoadedCallback?.();

    const afterLoad = getHlsInstance.mock.calls.length;

    // One retry fires...
    vi.advanceTimersByTime(600);
    const afterFirstRetry = getHlsInstance.mock.calls.length;
    expect(afterFirstRetry).toBeGreaterThan(afterLoad);

    // ...and nothing re-arms, so further time passes with no new attempts.
    vi.advanceTimersByTime(5000);
    expect(getHlsInstance.mock.calls.length).toBe(afterFirstRetry);

    vi.useRealTimers();
  });
});

describe('destroy', () => {
  it('destroys without error', () => {
    const mockApi = createMockApi();
    const plugin = createCaptionsPlugin();
    plugin.init(mockApi);

    expect(() => plugin.destroy()).not.toThrow();
  });

  it('cleans up <track> elements on destroy', () => {
    const mockApi = createMockApi();
    // Initialised to a no-op rather than null: TypeScript does not track the
    // assignment made inside the mockImplementation callback below, so a null
    // initialiser leaves the variable narrowed to null and the call site below
    // is typed `never`.
    let mediaLoadedCallback: () => void = () => {};
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'media:loaded') mediaLoadedCallback = cb as () => void;
      return vi.fn();
    });

    const plugin = createCaptionsPlugin({
      sources: [
        { language: 'en', label: 'English', src: '/subs/en.vtt' },
      ],
    });
    plugin.init(mockApi);

    mediaLoadedCallback?.();
    expect(mockApi.video.querySelectorAll('track').length).toBe(1);

    plugin.destroy();
    expect(mockApi.video.querySelectorAll('track').length).toBe(0);
  });
});

/**
 * Native pause release: the HLS provider removes `src`, and the play that
 * follows reloads the same source and emits `media:loaded` marked
 * `reason: 'native-pause-resume'`. The viewer's caption choice survives it.
 */
describe('native pause resume', () => {
  const SRC = 'https://example.com/live.m3u8';
  const SOURCES = [
    { language: 'en', label: 'English', src: 'en.vtt' },
    { language: 'es', label: 'Spanish', src: 'es.vtt' },
  ];
  /** The same sources with English marked as the integrator's default. */
  const WITH_DEFAULT = [{ ...SOURCES[0], default: true }, SOURCES[1]];

  interface FakeTrack {
    kind: string;
    label: string;
    language: string;
    mode: string;
  }

  const native = (label: string, language: string, mode = 'disabled'): FakeTrack => ({
    kind: 'subtitles',
    label,
    language,
    mode,
  });

  /**
   * A plugin on a stateful mock API, over a `<video>` whose TextTrackList is
   * the browser's own renditions followed by one track per `<track>` child,
   * with `src` and `readyState` the test controls.
   */
  const harness = (
    config: Parameters<typeof createCaptionsPlugin>[0] = {},
    options: { renditions?: FakeTrack[]; syncChange?: boolean } = {},
  ) => {
    const api = createMockApi();
    const video = api.video;
    const state: Record<string, unknown> = {};
    const watchers: Array<(key: string, value: unknown) => void> = [];
    api.setState.mockImplementation((key: string, value: unknown) => {
      state[key] = value;
      for (const watch of [...watchers]) watch(key, value);
    });
    api.getState.mockImplementation((key: string) => state[key] ?? null);

    const handlers: Record<string, (payload?: unknown) => void> = {};
    api.on.mockImplementation((event: string, cb: (payload?: unknown) => void) => {
      handlers[event] = cb;
      return vi.fn();
    });
    api.getPlugin.mockReturnValue({ getHlsInstance: () => null, isNativeHLS: () => true });

    const renditions = [...(options.renditions ?? [])];
    const target = new EventTarget();
    const onModeWrite: Array<(track: FakeTrack, mode: string) => void> = [];
    const observed = new WeakSet<FakeTrack>();

    /** Make `mode` observable: a hook per write, and optionally a sync `change`. */
    const observable = (track: FakeTrack): FakeTrack => {
      if (observed.has(track)) return track;
      observed.add(track);
      let mode = track.mode;
      Object.defineProperty(track, 'mode', {
        get: () => mode,
        set: (value: string) => {
          if (value === mode) return;
          mode = value;
          if (options.syncChange) target.dispatchEvent(new Event('change'));
          for (const hook of [...onModeWrite]) hook(track, value);
        },
        configurable: true,
        enumerable: true,
      });
      return track;
    };
    renditions.forEach(observable);

    const trackOf = (el: HTMLTrackElement): FakeTrack => {
      const existing = (el as unknown as { track?: FakeTrack }).track;
      if (existing) return existing;
      const created = observable({ kind: el.kind, label: el.label, language: el.srclang, mode: 'disabled' });
      Object.defineProperty(el, 'track', { value: created, configurable: true });
      return created;
    };
    const all = (): FakeTrack[] => [
      ...renditions,
      // The element in the container now: a test may have replaced it
      ...Array.from(api.container.querySelector('video')!.querySelectorAll('track')).map(trackOf),
    ];
    const makeList = () =>
      new Proxy(
        {
          addEventListener: target.addEventListener.bind(target),
          removeEventListener: target.removeEventListener.bind(target),
        },
        {
          get(base, prop, receiver) {
            if (prop === 'length') return all().length;
            if (typeof prop === 'string' && /^\d+$/.test(prop)) return all()[Number(prop)];
            return Reflect.get(base, prop, receiver);
          },
        },
      );
    Object.defineProperty(video, 'textTracks', { value: makeList(), configurable: true });

    let readyState = 1;
    Object.defineProperty(video, 'readyState', { get: () => readyState, configurable: true });
    video.setAttribute('src', SRC);

    const plugin = createCaptionsPlugin({ persistStyle: false, ...config });
    plugin.init(api);

    const loaded = (extra: Record<string, unknown> = {}): void => {
      handlers['media:loaded']({ src: SRC, type: 'application/x-mpegURL', ...extra });
    };
    const fire = (type: 'addtrack' | 'removetrack' | 'change'): void => {
      target.dispatchEvent(new Event(type));
    };
    const find = (label: string): FakeTrack => all().find((t) => t.label === label)!;
    const writeRawModes = (label: string | null): void => {
      const wanted = label === null ? null : find(label);
      const writes = all();
      const sync = options.syncChange;
      options.syncChange = false;
      for (const track of writes) track.mode = track === wanted ? 'showing' : 'disabled';
      options.syncChange = sync;
    };

    return {
      api,
      video,
      plugin,
      handlers,
      renditions,
      watchers,
      onModeWrite,
      fire,
      find,
      all,
      loaded,
      /** An ordinary load. */
      load: () => loaded(),
      idOf: (label: string): string => `track-${all().findIndex((t) => t.label === label)}`,
      /** The viewer picks through the player's own UI. */
      select(label: string | null): void {
        handlers['track:text']({ trackId: label === null ? null : this.idOf(label) });
      },
      element: (src: string): HTMLTrackElement | null => video.querySelector(`track[src="${src}"]`),
      showing: (): string[] => all().filter((t) => t.mode === 'showing').map((t) => t.label),
      current: (): string | null =>
        (state.currentTextTrack as { label: string } | null | undefined)?.label ?? null,
      activeInState: (): string[] =>
        ((state.textTracks ?? []) as Array<{ label: string; active: boolean }>)
          .filter((t) => t.active)
          .map((t) => t.label),
      /** Set modes externally while holding `change`. */
      hold(label: string | null): void {
        writeRawModes(label);
      },
      /** A settled change the plugin did not make: Safari's own subtitle menu. */
      browser(label: string | null): void {
        writeRawModes(label);
        fire('change');
      },
      /** Control `video.readyState` directly. */
      setReadyState(next: number): void {
        readyState = next;
      },
      /** Replace `video.textTracks` with a distinct TextTrackList identity without `emptied`. */
      replaceList(): TextTrackList {
        const nextList = makeList() as unknown as TextTrackList;
        Object.defineProperty(video, 'textTracks', { value: nextList, configurable: true });
        return nextList;
      },
      /** Replace `video`'s `src` attribute without firing `emptied`. */
      replaceResource(nextSrc: string): void {
        video.setAttribute('src', nextSrc);
      },
      /** The pause release: `src` gone, metadata lost. */
      release(): void {
        video.removeAttribute('src');
        readyState = 0;
        video.dispatchEvent(new Event('emptied'));
      },
      /** The refetch up to its metadata, with the browser dropping all modes. */
      refetch(clear = true): void {
        video.setAttribute('src', SRC);
        readyState = 1;
        if (clear) for (const track of all()) track.mode = 'disabled';
      },
      resume(): void {
        loaded({ reason: 'native-pause-resume' });
      },
      /** The whole cycle: release, refetch with modes cleared, marked load. */
      pauseResume(): void {
        this.release();
        this.refetch();
        this.resume();
      },
      /** Insert a rendition into the list without firing `addtrack` yet. */
      insert(track: FakeTrack, at: 'start' | 'end' = 'end'): FakeTrack {
        observable(track);
        if (at === 'start') renditions.unshift(track);
        else renditions.push(track);
        return track;
      },
      /** A rendition the browser discovers later. */
      discover(track: FakeTrack, at: 'start' | 'end' = 'end'): FakeTrack {
        this.insert(track, at);
        fire('addtrack');
        return track;
      },
    };
  };

  describe('the viewer’s choice survives', () => {
    it('keeps the surviving external node for a manual choice with no default', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      const node = h.element('es.vtt');

      h.pauseResume();

      expect(h.element('es.vtt')).toBe(node);
      expect(h.video.querySelectorAll('track')).toHaveLength(2);
      expect(h.showing()).toEqual(['Spanish']);
      expect(h.current()).toBe('Spanish');
      expect(h.activeInState()).toEqual(['Spanish']);
    });

    it('shows a retained default node again', () => {
      const h = harness({ sources: WITH_DEFAULT });
      h.load();
      const node = h.element('en.vtt');

      h.pauseResume();

      expect(h.element('en.vtt')).toBe(node);
      expect(h.showing()).toEqual(['English']);
    });

    // Compatibility guard: a rebuild passes this too
    it('shows a lost external default again, by source', () => {
      const h = harness({ sources: WITH_DEFAULT });
      h.load();
      h.release();
      h.element('en.vtt')!.remove();
      h.refetch();
      h.resume();

      expect(h.video.querySelectorAll('track')).toHaveLength(2);
      expect(h.showing()).toEqual(['English']);
    });

    it('repairs a lost external node and keeps the explicit choice of its source', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      h.release();
      h.element('es.vtt')!.remove();
      h.refetch();
      h.resume();

      expect(h.element('es.vtt')).not.toBeNull();
      expect(h.showing()).toEqual(['Spanish']);
    });

    it('keeps Off over a default', () => {
      const h = harness({ sources: WITH_DEFAULT });
      h.load();
      h.select(null);

      h.pauseResume();

      expect(h.showing()).toEqual([]);
      expect(h.current()).toBeNull();
    });

    it('keeps an explicit choice over a default', () => {
      const h = harness({ sources: WITH_DEFAULT });
      h.load();
      h.select('Spanish');

      h.pauseResume();

      expect(h.showing()).toEqual(['Spanish']);
    });

    it('records a choice made while the source is released', () => {
      const h = harness({ sources: WITH_DEFAULT });
      h.load();
      h.release();
      h.select(null);
      h.refetch(false);
      h.resume();

      expect(h.showing()).toEqual([]);
    });

    it('follows the chosen resource, not its index, when the list shifts', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('English');
      h.release();
      // A new rendition takes the index the choice had
      h.discover(native('Native French', 'fr'), 'start');
      h.refetch();
      h.resume();

      expect(h.showing()).toEqual(['English']);
      expect(h.current()).toBe('English');
    });

    it('restores an explicit native choice while its object survives', () => {
      const h = harness({}, { renditions: [native('French', 'fr'), native('German', 'de')] });
      h.load();
      h.select('German');

      h.pauseResume();

      expect(h.showing()).toEqual(['German']);
    });

    it('yields to the browser when an explicit native choice is replaced', () => {
      const h = harness(
        { sources: SOURCES, autoSelect: true, defaultLanguage: 'en' },
        { renditions: [native('French', 'fr')] },
      );
      h.load();
      h.select('French');
      h.release();
      h.renditions.splice(0, 1);
      h.refetch();
      const replacement = h.discover(native('French', 'fr', 'showing'));
      h.resume();

      expect(replacement.mode).toBe('showing');
      expect(h.showing()).toEqual(['French']);
    });
  });

  describe('browser ownership', () => {
    it('restores a settled native switch away from the default', () => {
      const h = harness({ sources: WITH_DEFAULT });
      h.load();
      h.browser('Spanish');

      h.pauseResume();

      expect(h.showing()).toEqual(['Spanish']);
    });

    it('records a native Off with no default, and holds it against a delayed show', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('English');
      h.browser(null);

      h.pauseResume();
      expect(h.showing()).toEqual([]);

      const late = h.discover(native('Late', 'fr'));
      late.mode = 'showing';
      h.fire('change');

      expect(h.showing()).toEqual([]);
      expect(h.current()).toBeNull();
    });

    it.each(['emptied', 'lost src'])('does not read modes cleared by a reset (%s) as Off', (how) => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      if (how === 'emptied') h.release();
      else h.video.removeAttribute('src');
      for (const track of h.all()) track.mode = 'disabled';
      h.fire('change');
      h.refetch();
      h.fire('change');
      h.resume();

      expect(h.showing()).toEqual(['Spanish']);
    });

    it('does not read the removal of the showing track as Off', () => {
      const h = harness({ sources: WITH_DEFAULT }, { renditions: [native('French', 'fr')] });
      h.load();
      h.browser('French');
      h.renditions.splice(0, 1);
      h.fire('removetrack');
      h.fire('change');
      // Browser ownership outlives its track: no default comes back
      h.pauseResume();

      expect(h.showing()).toEqual([]);
      // And it is not Off: what the browser shows next is left alone
      h.discover(native('German', 'de', 'showing'));
      expect(h.showing()).toEqual(['German']);
    });

    it('keeps defaults off when the track the browser was showing disappears', () => {
      const h = harness(
        { autoSelect: true, defaultLanguage: 'en' },
        { renditions: [native('French', 'fr', 'showing'), native('English', 'en')] },
      );
      h.load();
      h.release();
      h.renditions.splice(0, 2);
      h.refetch();
      h.resume();
      h.discover(native('English', 'en'));

      expect(h.showing()).toEqual([]);
    });

    it('lets a showing browser track suppress a lost native default', () => {
      const h = harness(
        { autoSelect: true, defaultLanguage: 'en' },
        { renditions: [native('English', 'en')] },
      );
      h.load();
      h.release();
      h.renditions.splice(0, 1);
      h.refetch();
      h.renditions.push(native('French', 'fr', 'showing'), native('English', 'en'));
      h.resume();

      expect(h.showing()).toEqual(['French']);
    });

    it('reapplies the policy to a lost native default once, on late discovery', () => {
      const h = harness(
        { autoSelect: true, defaultLanguage: 'en' },
        { renditions: [native('English', 'en')] },
      );
      h.load();
      h.release();
      h.renditions.splice(0, 1);
      h.refetch();
      h.resume();
      h.discover(native('French', 'fr'));
      const first = h.discover(native('English', 'en'));

      expect(first.mode).toBe('showing');
      first.mode = 'disabled';
      h.fire('removetrack');
      expect(h.showing()).toEqual([]);
    });

    it('lets a later settled change supersede a restored choice', () => {
      const h = harness({ sources: WITH_DEFAULT });
      h.load();
      h.select(null);
      h.pauseResume();
      h.browser('Spanish');

      h.pauseResume();

      expect(h.showing()).toEqual(['Spanish']);
    });

    it('infers nothing from its own mode writes', () => {
      const h = harness({ sources: WITH_DEFAULT }, { syncChange: true });
      h.load();
      // Disabling English before showing Spanish passes through "none showing"
      h.select('Spanish');

      h.pauseResume();

      expect(h.showing()).toEqual(['Spanish']);
    });
  });

  describe('automatic shows while a choice is current', () => {
    it.each([
      ['an explicit external choice', 'Spanish', ['Spanish']],
      ['Off', null, []],
    ] as const)('holds %s against late renditions', (_name, choice, expected) => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select(choice);
      h.pauseResume();

      h.discover(native('Shown on arrival', 'fr', 'showing'));
      expect(h.showing()).toEqual(expected);

      const delayed = h.discover(native('Shown later', 'de'));
      delayed.mode = 'showing';
      h.fire('change');
      expect(h.showing()).toEqual(expected);
      expect(h.activeInState()).toEqual(expected);

      h.pauseResume();
      expect(h.showing()).toEqual(expected);
    });
  });

  // The browser does not say who showed a track, so the late-show fence only
  // stands where a marked resume is evidence that tracks are being rebuilt
  describe('the scope of the late-show fence', () => {
    type Harness = ReturnType<typeof harness>;

    /** The viewer picks a disabled track in the browser's menu. */
    const menuPickOfLate = (h: Harness, label = 'Late'): void => {
      h.discover(native(label, 'fr'));
      h.browser(label);
    };

    it.each([
      ['an explicit choice', (h: Harness) => h.select('Spanish')],
      ['an explicit Off', (h: Harness) => h.select(null)],
      [
        'a browser Off',
        (h: Harness) => {
          h.select('Spanish');
          h.browser(null);
        },
      ],
    ])(
      'honours the first menu pick of a track found during ordinary playback, over %s',
      (_name, choose) => {
        const h = harness({ sources: SOURCES });
        h.load();
        choose(h);

        menuPickOfLate(h);

        expect(h.showing()).toEqual(['Late']);
        expect(h.current()).toBe('Late');
        expect(h.activeInState()).toEqual(['Late']);

        h.pauseResume();
        expect(h.showing()).toEqual(['Late']);
      },
    );

    it('does not fence, after a resume, a track found during ordinary playback', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      h.discover(native('Late', 'fr'));

      h.pauseResume();
      h.browser('Late');

      expect(h.showing()).toEqual(['Late']);
    });

    it('ends with the next ordinary load', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.pauseResume();

      // An ordinary reload of the same source, with its reset and metadata
      h.release();
      h.refetch();
      h.video.dispatchEvent(new Event('loadedmetadata'));
      h.load();
      h.select('Spanish');
      menuPickOfLate(h);

      expect(h.showing()).toEqual(['Late']);
    });

    // hls.js can reset the element (media recovery) with no media:loaded after
    it('is not raised by a reset and metadata that no marked load follows', () => {
      const h = harness({ sources: SOURCES });
      const hls = fakeHlsPlugin([]);
      h.api.getPlugin.mockReturnValue(hls.plugin);
      h.load();
      h.select(null);

      h.video.dispatchEvent(new Event('emptied'));
      h.video.dispatchEvent(new Event('loadedmetadata'));
      const rebuilt = h.discover(native('Rebuilt', 'fr', 'showing'));

      expect(rebuilt.mode).toBe('showing');
      expect(h.current()).toBe('Rebuilt');
    });

    it('holds the choice against a track found during the reset a marked load ends', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      h.release();
      h.refetch();
      const rebuilt = h.discover(native('Rebuilt', 'fr'));
      h.resume();

      rebuilt.mode = 'showing';
      h.fire('change');

      expect(h.showing()).toEqual(['Spanish']);
    });

    // The ambiguity that remains: during a resume, a menu pick of a newly found
    // track looks the same as its automatic show. The next pick settles it
    it('takes the first show during a resume as automatic, and honours the next', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      h.pauseResume();

      menuPickOfLate(h);
      expect(h.showing()).toEqual(['Spanish']);

      h.browser('Late');
      expect(h.showing()).toEqual(['Late']);

      h.pauseResume();
      expect(h.showing()).toEqual(['Late']);
    });
  });

  describe('fresh setup', () => {
    // Compatibility guards: each of these passes with a rebuild too
    it.each([
      ['an ordinary load', (h: ReturnType<typeof harness>) => h.load()],
      [
        'a marked load for another source',
        (h: ReturnType<typeof harness>) =>
          h.loaded({ src: 'https://example.com/other.m3u8', reason: 'native-pause-resume' }),
      ],
      [
        'a marked load after a load request',
        (h: ReturnType<typeof harness>) => {
          h.handlers['media:load-request']();
          h.resume();
        },
      ],
      [
        'a marked load on a replaced element',
        (h: ReturnType<typeof harness>) => {
          const next = document.createElement('video');
          Object.defineProperty(next, 'textTracks', { value: h.video.textTracks });
          next.append(...Array.from(h.video.children));
          h.video.replaceWith(next);
          h.resume();
        },
      ],
    ])('selects the default again after %s', (_name, act) => {
      const h = harness({ sources: WITH_DEFAULT });
      h.load();
      h.select(null);

      act(h);

      const active = h.activeInState();
      expect(active).toEqual(['English']);
    });

    it('ignores hls.js callbacks left from an earlier attachment', () => {
      const h = harness();
      const hls = fakeHlsPlugin([{ id: 0, name: 'English', lang: 'en', url: 'en.m3u8' }]);
      h.api.getPlugin.mockReturnValue(hls.plugin);
      h.load();
      h.handlers['media:load-request']();
      h.api.setState.mockClear();

      hls.fire('hlsSubtitleTracksUpdated');
      hls.fire('hlsSubtitleTrackSwitch');

      expect(h.api.setState).not.toHaveBeenCalled();
    });
  });

  describe('ordering', () => {
    it('lets Off chosen while textTracks publishes win over the snapshot being written', () => {
      const h = harness({}, { renditions: [native('French', 'fr', 'showing')] });
      h.load();
      h.release();
      h.refetch(false);
      let chose = false;
      h.watchers.push((key, value) => {
        if (chose || key !== 'textTracks') return;
        if (!(value as Array<{ active: boolean }>).some((t) => t.active)) return;
        chose = true;
        h.handlers['track:text']({ trackId: null });
      });

      h.resume();

      expect(chose).toBe(true);
      expect(h.showing()).toEqual([]);
      expect(h.activeInState()).toEqual([]);
      expect(h.current()).toBeNull();
    });

    it('lets Off chosen during a restoring mode write win', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      h.release();
      h.refetch();
      let chose = false;
      h.onModeWrite.push((_track, mode) => {
        if (chose || mode !== 'showing') return;
        chose = true;
        h.handlers['track:text']({ trackId: null });
      });

      h.resume();

      expect(chose).toBe(true);
      expect(h.showing()).toEqual([]);
      expect(h.activeInState()).toEqual([]);
      expect(h.current()).toBeNull();

      h.pauseResume();
      expect(h.showing()).toEqual([]);
    });

    it('abandons a resume whose state write requests another load', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      h.release();
      h.refetch();
      let requested = false;
      h.watchers.push((key) => {
        if (requested || key !== 'textTracks') return;
        requested = true;
        h.handlers['media:load-request']();
      });

      h.resume();

      expect(requested).toBe(true);
      expect(h.video.querySelectorAll('track')).toHaveLength(0);
      expect(h.activeInState()).toEqual([]);
      expect(h.current()).toBeNull();
    });

    it.each([
      ['discovered before owned write', 'before', false],
      ['discovered after owned write', 'after', false],
      ['with synchronous change during owned write', 'before', true],
    ] as const)(
      'honours the first settled native pick of a late track after player show then Off (%s)',
      (_name, discovery, syncChange) => {
        const h = harness({ sources: SOURCES }, { syncChange });
        h.load();
        h.select('Spanish');
        h.pauseResume();

        if (discovery === 'before') h.discover(native('Late', 'fr'));
        else h.insert(native('Late', 'fr'));

        h.select('Late');
        expect(h.showing()).toEqual(['Late']);
        expect(h.activeInState()).toEqual(['Late']);
        expect(h.current()).toBe('Late');

        // Choose Off before queued addtrack/change delivery
        h.select(null);
        if (discovery === 'after') h.fire('addtrack');
        h.fire('change');

        expect(h.showing()).toEqual([]);
        expect(h.activeInState()).toEqual([]);
        expect(h.current()).toBeNull();

        h.browser('Late');
        expect(h.showing()).toEqual(['Late']);
        expect(h.activeInState()).toEqual(['Late']);
        expect(h.current()).toBe('Late');
      },
    );

    it.each([
      ['with addtrack and change held', true],
      ['with only change held after discovery', false],
    ] as const)(
      'honours the first settled native pick of a late track sampled showing before player Off (%s)',
      (_name, holdAddtrack) => {
        const h = harness({ sources: SOURCES });
        h.load();
        h.select('Spanish');
        h.pauseResume();

        const late = holdAddtrack
          ? h.insert(native('Late', 'fr'))
          : h.discover(native('Late', 'fr'));
        late.mode = 'showing';

        // writeModes observes the settled showing mode before disabling it
        h.select(null);
        if (holdAddtrack) h.fire('addtrack');
        h.fire('change');

        expect(h.showing()).toEqual([]);
        expect(h.activeInState()).toEqual([]);
        expect(h.current()).toBeNull();

        h.browser('Late');
        expect(h.showing()).toEqual(['Late']);
        expect(h.activeInState()).toEqual(['Late']);
        expect(h.current()).toBe('Late');
      },
    );

    it.each([
      ['viewer Spanish', 'Spanish', ['Spanish']],
      ['viewer Off', null, []],
    ] as const)(
      'corrects a reset-time auto-show of a known late track under %s and still accepts its first settled pick',
      (_name, standing, expected) => {
        const h = harness({ sources: SOURCES });
        h.load();
        h.select('Spanish');
        h.pauseResume();

        const late = h.discover(native('Late', 'fr'));
        h.select('Late');
        h.select(standing);

        h.release();
        h.refetch();
        late.mode = 'showing';
        h.fire('change');

        // Corrected during reset before marked completion
        expect(h.showing()).toEqual(expected);
        expect(h.activeInState()).toEqual(expected);
        expect(h.current()).toBe(standing);

        h.resume();
        expect(h.showing()).toEqual(expected);
        expect(h.activeInState()).toEqual(expected);
        expect(h.current()).toBe(standing);

        // Prior show evidence survived the same-resource marked reset
        h.browser('Late');
        expect(h.showing()).toEqual(['Late']);
        expect(h.activeInState()).toEqual(['Late']);
        expect(h.current()).toBe('Late');
      },
    );

    it.each([
      ['viewer Spanish', 'Spanish', ['Spanish']],
      ['viewer Off', null, []],
    ] as const)(
      'clears prior-show history on fresh setup when the same object returns late (%s)',
      (_name, standing, expected) => {
        const h = harness({ sources: SOURCES });
        h.load();
        h.select('Spanish');
        h.pauseResume();

        const late = h.discover(native('Late', 'fr'));
        h.select('Late');

        // Omit that object at fresh setup
        h.renditions.splice(0, h.renditions.length);
        h.load();
        h.select(standing);
        h.pauseResume();

        // Reintroduce the exact same TextTrack object late
        late.mode = 'disabled';
        h.discover(late);
        h.browser('Late');

        expect(h.showing()).toEqual(expected);
        expect(h.activeInState()).toEqual(expected);
        expect(h.current()).toBe(standing);

        h.browser('Late');
        expect(h.showing()).toEqual(['Late']);
        expect(h.activeInState()).toEqual(['Late']);
        expect(h.current()).toBe('Late');
      },
    );

    it.each([
      ['during emptied (unsettled)', 'emptied', false],
      ['after refetch before marked completion (awaitingLoad)', 'refetched', false],
      ['after refetch with reset-time addtrack before marked completion', 'refetched', true],
    ] as const)(
      'confers no prior-show evidence on an unsampled or reset-time browser show (%s)',
      (_name, stage, withAddtrack) => {
        const h = harness({ sources: SOURCES });
        h.load();
        h.select('Spanish');
        h.release();
        if (stage === 'refetched') h.refetch();

        const late = withAddtrack
          ? h.discover(native('Late', 'fr', 'showing'))
          : h.insert(native('Late', 'fr', 'showing'));
        expect(late).toBeDefined();

        // Choosing Off before marked completion must not sample reset-time showing as evidence
        h.select(null);
        if (stage === 'emptied') h.refetch();
        h.resume();

        expect(h.showing()).toEqual([]);
        expect(h.activeInState()).toEqual([]);
        expect(h.current()).toBeNull();

        // First settled show is suppressed
        h.browser('Late');
        expect(h.showing()).toEqual([]);
        expect(h.activeInState()).toEqual([]);
        expect(h.current()).toBeNull();

        // Next eligible settled pick is accepted
        h.browser('Late');
        expect(h.showing()).toEqual(['Late']);
        expect(h.activeInState()).toEqual(['Late']);
        expect(h.current()).toBe('Late');
      },
    );

    it.each(['addtrack', 'removetrack'] as const)(
      'preserves a known late native pick across a held %s without premature adoption until change',
      (listEvent) => {
        const prepare = () => {
          const h = harness({ sources: SOURCES });
          h.load();
          h.select('Spanish');
          h.pauseResume();

          if (listEvent === 'removetrack') h.discover(native('Other', 'de'));
          const late = h.discover(native('Late', 'fr'));
          h.select('Late');
          h.select(null);
          h.fire('change');

          // Viewer picks Late natively, with change held behind a list event
          late.mode = 'showing';
          const writes: Array<{ label: string; mode: string }> = [];
          h.onModeWrite.push((track, mode) => writes.push({ label: track.label, mode }));

          if (listEvent === 'addtrack') {
            h.insert(native('Other', 'de'));
            h.fire('addtrack');
          } else {
            const idx = h.renditions.findIndex((t) => t.label === 'Other');
            h.renditions.splice(idx, 1);
            h.fire('removetrack');
          }

          return { h, writes };
        };

        // Replay before `change`: standing choice must still be Off
        const beforeChange = prepare();
        expect(beforeChange.h.showing()).toEqual(['Late']);
        expect(beforeChange.h.activeInState()).toEqual(['Late']);
        expect(beforeChange.h.current()).toBe('Late');
        expect(beforeChange.writes).toEqual([]);
        beforeChange.h.pauseResume();
        expect(beforeChange.h.showing()).toEqual([]);
        expect(beforeChange.h.activeInState()).toEqual([]);
        expect(beforeChange.h.current()).toBeNull();

        // Main run: firing `change` adopts Late with zero correction writes
        const main = prepare();
        expect(main.writes).toEqual([]);
        main.h.fire('change');
        expect(main.writes).toEqual([]);
        expect(main.h.showing()).toEqual(['Late']);
        expect(main.h.activeInState()).toEqual(['Late']);
        expect(main.h.current()).toBe('Late');

        main.h.pauseResume();
        expect(main.h.showing()).toEqual(['Late']);
        expect(main.h.activeInState()).toEqual(['Late']);
        expect(main.h.current()).toBe('Late');
      },
    );

    it('keeps Off on reentrant Off during writeModes while recording evidence for the reached late show', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      h.pauseResume();

      const late = h.discover(native('Late', 'fr'));
      let intercepted = false;
      h.onModeWrite.push((track, mode) => {
        if (intercepted || track !== late || mode !== 'showing') return;
        intercepted = true;
        h.select(null);
      });

      h.select('Late');
      h.fire('change');

      expect(intercepted).toBe(true);
      expect(h.showing()).toEqual([]);
      expect(h.activeInState()).toEqual([]);
      expect(h.current()).toBeNull();

      // `Late` was reached before the callback superseded it, so its first settled pick qualifies
      h.browser('Late');
      expect(h.showing()).toEqual(['Late']);
      expect(h.activeInState()).toEqual(['Late']);
      expect(h.current()).toBe('Late');
    });

    it('confers no prior-show evidence when writeModes is superseded before reaching the target late track', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      h.pauseResume();

      const first = h.discover(native('First', 'de'), 'start');
      h.select('First');
      const late = h.discover(native('Late', 'fr'), 'end');
      let intercepted = false;
      h.onModeWrite.push((track, mode) => {
        if (intercepted || track !== first || mode !== 'disabled') return;
        intercepted = true;
        h.select(null);
      });

      h.select('Late');
      h.fire('change');

      expect(intercepted).toBe(true);
      expect(late.mode).toBe('disabled');
      expect(h.showing()).toEqual([]);
      expect(h.activeInState()).toEqual([]);
      expect(h.current()).toBeNull();

      // `Late` was only nominated, never reached: first settled show is suppressed, next qualifies
      h.browser('Late');
      expect(h.showing()).toEqual([]);
      expect(h.activeInState()).toEqual([]);
      expect(h.current()).toBeNull();

      h.browser('Late');
      expect(h.showing()).toEqual(['Late']);
      expect(h.activeInState()).toEqual(['Late']);
      expect(h.current()).toBe('Late');
    });

    describe('list or resource mismatch without emptied (HEI-SCARLETT-111)', () => {
      const OTHER_SRC = 'https://example.com/other.m3u8';
      const REPLACEMENTS = [
        ['replaced TextTrackList', (h: ReturnType<typeof harness>) => void h.replaceList()],
        ['replaced src', (h: ReturnType<typeof harness>) => h.replaceResource(OTHER_SRC)],
      ] as const;

      it.each(REPLACEMENTS)(
        'keeps Off and does not adopt an unknown auto-show across addtrack and change before media:loaded (%s)',
        (kind, replace) => {
          const h = harness({ sources: SOURCES });
          h.load();
          h.select(null);
          h.pauseResume();

          // readyState stays 1 and no emptied fires
          replace(h);

          const auto = h.discover(native('Auto', 'fr', 'showing'));
          expect(h.showing()).toEqual([]);
          expect(h.activeInState()).toEqual([]);
          expect(h.current()).toBeNull();

          auto.mode = 'showing';
          h.fire('change');
          expect(h.showing()).toEqual([]);
          expect(h.activeInState()).toEqual([]);
          expect(h.current()).toBeNull();

          if (kind === 'replaced TextTrackList') {
            h.resume();
            expect(h.showing()).toEqual([]);
            expect(h.activeInState()).toEqual([]);
            expect(h.current()).toBeNull();
          }
        },
      );

      it.each(REPLACEMENTS)(
        'does not trust a %s when selectTrack runs before any list event',
        (_kind, replace) => {
          const h = harness({ sources: SOURCES });
          h.load();
          h.select('Spanish');
          h.pauseResume();

          replace(h);
          // Viewer chooses Off immediately after replacement, before any list event
          h.select(null);

          const auto = h.discover(native('Auto', 'fr', 'showing'));
          expect(h.showing()).toEqual([]);
          expect(h.activeInState()).toEqual([]);
          expect(h.current()).toBeNull();

          auto.mode = 'showing';
          h.fire('change');
          expect(h.showing()).toEqual([]);
          expect(h.activeInState()).toEqual([]);
          expect(h.current()).toBeNull();
        },
      );

      it.each(REPLACEMENTS)(
        'does not trust a %s on loadedmetadata when media:loaded ran at readyState 0',
        (_kind, replace) => {
          const h = harness({ sources: SOURCES });
          h.load();
          h.select(null);
          h.release();
          h.replaceResource(SRC);
          // readyState is still 0, so baseline starts null at handleMediaLoaded
          h.resume();

          replace(h);
          h.setReadyState(1);
          h.video.dispatchEvent(new Event('loadedmetadata'));

          const auto = h.discover(native('Auto', 'fr', 'showing'));
          expect(h.showing()).toEqual([]);
          expect(h.activeInState()).toEqual([]);
          expect(h.current()).toBeNull();

          auto.mode = 'showing';
          h.fire('change');
          expect(h.showing()).toEqual([]);
          expect(h.activeInState()).toEqual([]);
          expect(h.current()).toBeNull();
        },
      );

      it('does not adopt from loadedmetadata after an ordinary load at readyState 0 when list is replaced', () => {
        const h = harness({ sources: SOURCES });
        h.setReadyState(0);
        h.load();
        h.select('Spanish');

        h.replaceList();
        h.setReadyState(1);
        h.video.dispatchEvent(new Event('loadedmetadata'));

        const auto = h.insert(native('Auto', 'fr'));
        h.hold('Auto');
        h.fire('addtrack');
        auto.mode = 'showing';
        h.fire('change');

        // Same-source marked load completion restores Spanish and treats Auto as unseen
        h.resume();
        expect(h.showing()).toEqual(['Spanish']);
        expect(h.activeInState()).toEqual(['Spanish']);
        expect(h.current()).toBe('Spanish');

        h.browser('Auto');
        expect(h.showing()).toEqual(['Spanish']);
      });
    });

    describe('simultaneous qualifying and unwanted late shows', () => {
      it.each([
        ['Off', null, []],
        ['Spanish', 'Spanish', ['Spanish']],
      ] as const)(
        'disables only the unknown arrival on addtrack while preserving a known late pick from %s',
        (_name, standing, standingExpected) => {
          const prepare = () => {
            const h = harness({ sources: SOURCES });
            h.load();
            h.select('Spanish');
            h.pauseResume();

            h.discover(native('Late', 'fr'));
            h.select('Late');
            h.select(standing);
            h.fire('change');

            // Known `Late` is picked natively with `change` held, then unknown `Auto` arrives showing
            h.hold('Late');
            const auto = h.discover(native('Auto', 'de', 'showing'));
            return { h, auto };
          };

          // Before `change`: only Auto is disabled, Late stays showing, standing choice is intact
          const beforeChange = prepare();
          expect(beforeChange.auto.mode).toBe('disabled');
          expect(beforeChange.h.showing()).toEqual(['Late']);
          expect(beforeChange.h.activeInState()).toEqual(['Late']);
          expect(beforeChange.h.current()).toBe('Late');
          beforeChange.h.pauseResume();
          expect(beforeChange.h.showing()).toEqual(standingExpected);
          expect(beforeChange.h.activeInState()).toEqual(standingExpected);
          expect(beforeChange.h.current()).toBe(standing);

          // Firing `change` adopts Late
          const main = prepare();
          expect(main.auto.mode).toBe('disabled');
          main.h.fire('change');
          expect(main.h.showing()).toEqual(['Late']);
          expect(main.h.activeInState()).toEqual(['Late']);
          expect(main.h.current()).toBe('Late');

          main.h.pauseResume();
          expect(main.h.showing()).toEqual(['Late']);
          expect(main.h.activeInState()).toEqual(['Late']);
          expect(main.h.current()).toBe('Late');
        },
      );

      it.each([
        ['Off', null],
        ['Spanish', 'Spanish'],
      ] as const)(
        'disables only the unknown late track on change while adopting the known late pick from %s',
        (_name, standing) => {
          const h = harness({ sources: SOURCES });
          h.load();
          h.select('Spanish');
          h.pauseResume();

          h.discover(native('Late', 'fr'));
          h.select('Late');
          const auto = h.discover(native('Auto', 'de'));
          h.select(standing);
          h.fire('change');

          // Both known `Late` and unknown `Auto` are showing when `change` fires
          h.hold('Late');
          auto.mode = 'showing';
          h.fire('change');

          expect(auto.mode).toBe('disabled');
          expect(h.showing()).toEqual(['Late']);
          expect(h.activeInState()).toEqual(['Late']);
          expect(h.current()).toBe('Late');

          h.pauseResume();
          expect(h.showing()).toEqual(['Late']);
          expect(h.activeInState()).toEqual(['Late']);
          expect(h.current()).toBe('Late');
        },
      );
    });

    it('does not fence a repaired configured <track> source while still fencing unknown native renditions', () => {
      const h = harness({ sources: SOURCES });
      h.load();
      h.select('Spanish');
      h.release();
      h.element('en.vtt')!.remove();
      h.refetch();
      h.resume();

      // A genuinely new unknown native rendition is still fenced
      h.discover(native('Unknown', 'fr'));
      h.browser('Unknown');
      expect(h.showing()).toEqual(['Spanish']);
      expect(h.activeInState()).toEqual(['Spanish']);
      expect(h.current()).toBe('Spanish');

      // The repaired configured English <track> sticks immediately on its first native pick
      h.browser('English');
      expect(h.showing()).toEqual(['English']);
      expect(h.activeInState()).toEqual(['English']);
      expect(h.current()).toBe('English');

      h.pauseResume();
      expect(h.showing()).toEqual(['English']);
      expect(h.activeInState()).toEqual(['English']);
      expect(h.current()).toBe('English');
    });

    // Stress pass: seeded interleavings of viewer picks, native menu picks,
    // independent list/change flushes, split release/refetch/resume cycles,
    // and late renditions modeled by TextTrack identity.
    it(
      'keeps the last choice through seeded random interleavings',
      () => {
        let seed = 0x2f6e2b1;
        const next = (bound: number): number => {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return (seed >>> 8) % bound;
        };
        const LATE_LABELS = ['Late A', 'Late B'] as const;
        const CHOICES: ReadonlyArray<string | null> = ['English', 'Spanish', ...LATE_LABELS, null];

        for (let run = 0; run < 450; run++) {
          const runSeed = seed;
          const hasDefault = Boolean(next(2));
          const syncChange = Boolean(next(2));
          const h = harness(
            { sources: hasDefault ? WITH_DEFAULT : SOURCES },
            { syncChange },
          );
          h.load();

          const enTrack = h.find('English');
          const esTrack = h.find('Spanish');

          type Phase = 'settled' | 'released' | 'refetched';
          type ModelChoice = {
            owner: 'viewer' | 'browser' | 'default';
            target: FakeTrack | null;
          } | null;

          let phase: Phase = 'settled';
          const getPhase = (): Phase => phase;
          const setPhase = (next: Phase): void => {
            phase = next;
          };
          let reconcilingResume = false;
          const known = new Set<FakeTrack>([enTrack, esTrack]);
          const late = new Set<FakeTrack>();
          const shown = new Set<FakeTrack>(hasDefault ? [enTrack] : []);
          let modelChoice: ModelChoice = hasDefault
            ? { owner: 'default', target: enTrack }
            : null;
          let expectedModes: FakeTrack[] = hasDefault ? [enTrack] : [];
          let baselineShowing: FakeTrack[] | null = hasDefault ? [enTrack] : [];
          let pendingAdd = false;
          let pendingRemove = false;
          let pendingChange = false;
          let rawDirty = false;
          const trace: string[] = [`init(default=${hasDefault},sync=${syncChange})`];

          const listed = (): FakeTrack[] => h.all();
          const isSettledNow = (): boolean => getPhase() !== 'released';
          const awaitingLoadNow = (): boolean => getPhase() !== 'settled';
          const syncExpectedOrder = (): void => {
            const active = new Set(expectedModes);
            expectedModes = listed().filter((t) => active.has(t));
          };
          const isEligibleSettled = (): boolean =>
            !awaitingLoadNow() &&
            isSettledNow() &&
            baselineShowing !== null &&
            baselineShowing.every((t) => listed().includes(t));
          const isApplicableChoice = (c: ModelChoice): boolean =>
            c !== null && (c.target === null || listed().includes(c.target));
          const hasBindingIntent = (): boolean =>
            reconcilingResume &&
            modelChoice !== null &&
            (modelChoice.owner === 'viewer' || modelChoice.target === null) &&
            isApplicableChoice(modelChoice);
          const noteLate = (): void => {
            for (const t of listed()) {
              if (known.has(t)) continue;
              known.add(t);
              if (awaitingLoadNow() || reconcilingResume) late.add(t);
            }
          };

          const assertSynced = (): void => {
            if (rawDirty) return;
            syncExpectedOrder();
            const expectedLabels = expectedModes.map((t) => t.label);
            const expectedCurrent = expectedLabels.at(-1) ?? null;
            const label = `run ${run} (seed=0x${runSeed.toString(16)}): ${trace.join(' > ')}`;
            expect(h.showing(), label).toEqual(expectedLabels);
            expect(h.activeInState(), label).toEqual(expectedLabels);
            expect(h.current(), label).toBe(expectedCurrent);
          };

          const ensureLateSeeded = (): void => {
            for (const label of LATE_LABELS) {
              if (h.renditions.some((t) => t.label === label)) continue;
              const at = next(2) ? 'start' : 'end';
              h.insert(native(label, label === 'Late A' ? 'fr' : 'de'), at);
              if (next(2)) {
                trace.push(`discover(${label},${at})`);
                applyModelEvent('addtrack');
              } else {
                pendingAdd = true;
                trace.push(`insert(${label},${at})`);
              }
            }
          };

          const applyModelSelect = (pick: string | null): void => {
            const targetTrack = pick === null ? null : h.find(pick);
            if (isEligibleSettled()) {
              for (const t of expectedModes) shown.add(t);
            }
            if (targetTrack !== null) shown.add(targetTrack);
            modelChoice = { owner: 'viewer', target: targetTrack };
            expectedModes = targetTrack ? [targetTrack] : [];
            h.select(pick);
            baselineShowing = !awaitingLoadNow() && isSettledNow() ? [...expectedModes] : null;
            rawDirty = false;
            assertSynced();
          };

          const applyModelEvent = (type: 'addtrack' | 'removetrack' | 'change'): void => {
            const isChange = type === 'change';
            if (type === 'addtrack') pendingAdd = false;
            if (type === 'removetrack') pendingRemove = false;
            if (type === 'change') pendingChange = false;

            if (baselineShowing !== null && !isSettledNow()) {
              baselineShowing = null;
            }
            noteLate();
            syncExpectedOrder();

            const eligible = isEligibleSettled();
            const binding = hasBindingIntent();
            const wanted = binding && modelChoice ? modelChoice.target : null;

            if (awaitingLoadNow()) {
              if (binding && expectedModes.some((t) => late.has(t) && t !== wanted)) {
                expectedModes = wanted ? [wanted] : [];
              }
              h.fire(type);
              baselineShowing = null;
              rawDirty = false;
              assertSynced();
              return;
            }

            if (!eligible) {
              h.fire(type);
              baselineShowing = [...expectedModes];
              rawDirty = false;
              assertSynced();
              return;
            }

            const unwanted = binding
              ? expectedModes.filter((t) => late.has(t) && !shown.has(t) && t !== wanted)
              : [];
            const qualifying = expectedModes.filter((t) => !unwanted.includes(t));
            for (const t of expectedModes) shown.add(t);

            if (unwanted.length > 0 && qualifying.length === 0) {
              expectedModes = wanted ? [wanted] : [];
              baselineShowing = [...expectedModes];
            } else {
              expectedModes = qualifying;
              if (isChange) {
                const picked =
                  qualifying.find((t) => !baselineShowing!.includes(t)) ??
                  (qualifying.length < baselineShowing!.length ? qualifying[0] : undefined);
                if (picked) {
                  modelChoice = { owner: 'browser', target: picked };
                } else if (qualifying.length === 0 && baselineShowing!.length > 0) {
                  modelChoice = { owner: 'browser', target: null };
                }
                baselineShowing = [...expectedModes];
              }
            }

            h.fire(type);
            rawDirty = false;
            assertSynced();
          };

          const applyModelResume = (): void => {
            setPhase('settled');
            reconcilingResume = true;
            noteLate();
            syncExpectedOrder();

            if (modelChoice !== null) {
              const wanted =
                modelChoice.target !== null && listed().includes(modelChoice.target)
                  ? modelChoice.target
                  : null;
              if (modelChoice.owner !== 'viewer' && modelChoice.target !== null) {
                const other = expectedModes.find((t) => t !== wanted);
                if (other) {
                  modelChoice = { owner: 'browser', target: other };
                } else if (isApplicableChoice(modelChoice)) {
                  if (wanted) shown.add(wanted);
                  expectedModes = wanted ? [wanted] : [];
                }
              } else if (isApplicableChoice(modelChoice)) {
                if (wanted) shown.add(wanted);
                expectedModes = wanted ? [wanted] : [];
              }
            }

            baselineShowing = [...expectedModes];
            h.resume();
            rawDirty = false;
            assertSynced();
          };

          // Establish an initial viewer choice and a marked resume so disabled late
          // objects in CHOICES are genuinely late renditions from step 0 onward.
          const initialPick: string | null = ['English', 'Spanish', null][next(3)] ?? null;
          trace.push(`select(${initialPick})`);
          applyModelSelect(initialPick);

          h.release();
          h.hold(null);
          setPhase('released');
          baselineShowing = null;
          rawDirty = true;
          h.refetch(true);
          setPhase('refetched');
          expectedModes = [];
          trace.push('pauseResume');
          applyModelResume();
          ensureLateSeeded();

          for (let step = 0; step < 22; step++) {
            const action = next(9);

            if (action === 0) {
              // Player UI pick (`track:text`)
              const pool =
                getPhase() === 'settled'
                  ? CHOICES.filter((c) => c === null || listed().some((t) => t.label === c))
                  : (['English', 'Spanish', null] as const);
              const pick = pool[next(pool.length)] ?? null;
              trace.push(`select(${pick})`);
              applyModelSelect(pick);
            } else if (action === 1 && getPhase() === 'settled') {
              // Settled native menu pick (`browser`: write modes + `change`)
              const pool = CHOICES.filter((c) => c === null || listed().some((t) => t.label === c));
              const pick = pool[next(pool.length)] ?? null;
              const targetTrack = pick === null ? null : h.find(pick);
              h.hold(pick);
              expectedModes = targetTrack ? [targetTrack] : [];
              rawDirty = true;
              trace.push(`browser(${pick})`);
              applyModelEvent('change');
            } else if (action === 2 && getPhase() === 'settled') {
              // Raw native mode write holding `change`: either a qualified/non-late pick
              // (safe across independent list events) or an unqualified late pick followed
              // by player Off (Variant 2 pre-disable sampling) or `change`.
              const pool = CHOICES.filter((c) => c === null || listed().some((t) => t.label === c));
              const pick = pool[next(pool.length)] ?? null;
              const targetTrack = pick === null ? null : h.find(pick);
              const unqualifiedLate =
                targetTrack !== null && late.has(targetTrack) && !shown.has(targetTrack);
              h.hold(pick);
              expectedModes = targetTrack ? [targetTrack] : [];
              pendingChange = true;
              rawDirty = true;
              trace.push(`hold(${pick})`);
              if (unqualifiedLate) {
                if (next(2)) {
                  trace.push('select(null)');
                  applyModelSelect(null);
                } else {
                  trace.push('fire(change)');
                  applyModelEvent('change');
                }
              }
            } else if (action === 3) {
              // Flush `addtrack` independently (or seed missing disabled late object)
              if (!pendingAdd) ensureLateSeeded();
              if (pendingAdd || next(2)) {
                trace.push('fire(addtrack)');
                applyModelEvent('addtrack');
              }
            } else if (action === 4) {
              // Remove a late rendition and flush `removetrack` now or later
              if (h.renditions.length > 0 && !pendingRemove) {
                const idx = next(h.renditions.length);
                const [removed] = h.renditions.splice(idx, 1);
                expectedModes = expectedModes.filter((t) => t !== removed);
                pendingRemove = true;
                rawDirty = true;
                trace.push(`remove(${removed.label})`);
                if (next(2)) {
                  trace.push('fire(removetrack)');
                  applyModelEvent('removetrack');
                }
              } else if (pendingRemove) {
                trace.push('fire(removetrack)');
                applyModelEvent('removetrack');
              }
            } else if (action === 5) {
              // Flush `change` independently
              if (pendingChange || rawDirty || next(2)) {
                trace.push('fire(change)');
                applyModelEvent('change');
              }
            } else if (action === 6) {
              // Split pause/refetch/resume lifecycle by one stage, or reset-time late show
              if (getPhase() === 'settled') {
                h.release();
                h.hold(null);
                setPhase('released');
                expectedModes = [];
                pendingChange = false;
                baselineShowing = null;
                rawDirty = true;
                trace.push('release');
              } else if (getPhase() === 'released') {
                h.refetch(true);
                setPhase('refetched');
                expectedModes = [];
                rawDirty = true;
                trace.push('refetch');
                if (hasBindingIntent() && h.renditions.length > 0 && next(2)) {
                  const lateTrack = h.renditions[next(h.renditions.length)]!;
                  h.hold(lateTrack.label);
                  expectedModes = [lateTrack];
                  rawDirty = true;
                  trace.push(`resetShow(${lateTrack.label})`);
                  applyModelEvent('change');
                }
              } else {
                trace.push('resume');
                applyModelResume();
                ensureLateSeeded();
              }
            } else if (action === 7 && getPhase() === 'settled' && hasBindingIntent()) {
              // One-off unknown automatic late arrival (`mode = 'showing'`), including mixed showing
              const autoLabel = `Auto ${step}`;
              const at = next(2) ? 'start' : 'end';
              const auto = h.insert(native(autoLabel, 'it', 'showing'), at);
              expectedModes.push(auto);
              syncExpectedOrder();
              rawDirty = true;
              trace.push(`discoverAuto(${autoLabel},${at})`);
              applyModelEvent('addtrack');
            } else if (action === 8) {
              // Re-seed any removed disabled late object (fresh replacement identity)
              ensureLateSeeded();
            }
          }

          // Finish any split reset cycle and flush any pending raw mutation, then verify
          // choice retention across a clean pause/resume cycle.
          if (getPhase() === 'released') {
            h.refetch(true);
            setPhase('refetched');
            expectedModes = [];
            rawDirty = true;
            trace.push('finish-refetch');
          }
          if (getPhase() === 'refetched') {
            trace.push('finish-resume');
            applyModelResume();
          } else if (rawDirty) {
            trace.push('finish-change');
            applyModelEvent('change');
          }

          h.release();
          h.hold(null);
          setPhase('released');
          baselineShowing = null;
          rawDirty = true;
          h.refetch(true);
          setPhase('refetched');
          expectedModes = [];
          trace.push('final-pauseResume');
          applyModelResume();

          h.plugin.destroy();
        }
      },
      30_000,
    );
  });
});

describe('caption style lifecycle', () => {
  it('keeps the caption style across a source change', () => {
    const mockApi = createMockApi();
    const handlers: Record<string, () => void> = {};
    mockApi.on.mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
      handlers[event] = cb as () => void;
      return vi.fn();
    });

    const plugin = createCaptionsPlugin({ style: { fontSize: 150 }, persistStyle: false });
    plugin.init(mockApi);
    const scope = mockApi.container.getAttribute('data-sp-caption-scope');
    const css = mockApi.container.querySelector('style')!.textContent;

    // A source change replaces the <video>; the rule targets any video in the
    // container, so it must still be there, untouched.
    handlers['media:load-request']();
    mockApi.video.remove();
    mockApi.container.appendChild(document.createElement('video'));
    handlers['media:loaded']();

    expect(mockApi.container.getAttribute('data-sp-caption-scope')).toBe(scope);
    expect(mockApi.container.querySelectorAll('style')).toHaveLength(1);
    expect(mockApi.container.querySelector('style')!.textContent).toBe(css);
  });

  it('initialises with a scope attribute when the global scope counter cannot be written', () => {
    // A locked-down page (frozen globals) refuses the write to the shared
    // counter. That must not abort init, even with no style configured.
    const key = Symbol.for('@scarlett-player/captions/scope-counter');
    const registry = globalThis as unknown as Record<symbol, unknown>;
    const previous = Object.getOwnPropertyDescriptor(registry, key);
    Object.defineProperty(registry, key, { value: 7, writable: false, configurable: true });

    try {
      const first = createMockApi();
      const second = createMockApi();
      const pluginA = createCaptionsPlugin();
      const pluginB = createCaptionsPlugin();

      expect(() => pluginA.init(first)).not.toThrow();
      expect(() => pluginB.init(second)).not.toThrow();

      const scopeA = first.container.getAttribute('data-sp-caption-scope');
      const scopeB = second.container.getAttribute('data-sp-caption-scope');
      expect(scopeA).toBeTruthy();
      expect(scopeB).toBeTruthy();
      expect(scopeB).not.toBe(scopeA);
    } finally {
      if (previous) {
        Object.defineProperty(registry, key, previous);
      } else {
        delete registry[key];
      }
    }
  });

  it('initialises with a scope attribute when the global registry object is frozen', () => {
    const real = globalThis;
    const descriptor = Object.getOwnPropertyDescriptor(real, 'globalThis')!;
    Object.defineProperty(real, 'globalThis', { ...descriptor, value: Object.freeze({}) });

    let error: unknown;
    let scopeA: string | null = null;
    let scopeB: string | null = null;
    const first = createMockApi();
    const second = createMockApi();
    const pluginA = createCaptionsPlugin();
    const pluginB = createCaptionsPlugin();

    try {
      pluginA.init(first);
      pluginB.init(second);
      scopeA = first.container.getAttribute('data-sp-caption-scope');
      scopeB = second.container.getAttribute('data-sp-caption-scope');
    } catch (caught) {
      error = caught;
    } finally {
      Object.defineProperty(real, 'globalThis', descriptor);
    }

    expect(error).toBeUndefined();
    expect(scopeA).toBeTruthy();
    expect(scopeB).toBeTruthy();
    expect(scopeB).not.toBe(scopeA);
  });

  it('initialises with a scope attribute when globalThis does not exist', () => {
    // An old engine has no `globalThis` binding at all: reading it is a
    // ReferenceError, not undefined. The test runner and jsdom need the
    // binding themselves, so it is taken away from the plugin module only.
    const real = globalThis;
    const descriptor = Object.getOwnPropertyDescriptor(real, 'globalThis')!;
    let denied = 0;
    Object.defineProperty(real, 'globalThis', {
      configurable: true,
      enumerable: descriptor.enumerable,
      get() {
        if (/captions[\\/]src[\\/]index/.test(new Error().stack ?? '')) {
          denied += 1;
          throw new ReferenceError('globalThis is not defined');
        }
        return real;
      },
    });

    let error: unknown;
    let scope: string | null = null;
    const mockApi = createMockApi();
    const plugin = createCaptionsPlugin();

    try {
      plugin.init(mockApi);
      scope = mockApi.container.getAttribute('data-sp-caption-scope');
    } catch (caught) {
      error = caught;
    } finally {
      Object.defineProperty(real, 'globalThis', descriptor);
    }

    expect(error).toBeUndefined();
    expect(scope).toBeTruthy();
    // Proof the stub reached the plugin: it did ask for `globalThis`.
    expect(denied).toBeGreaterThan(0);
  });

  it('removes the <style> and the scope attribute on destroy', () => {
    const mockApi = createMockApi();
    const plugin = createCaptionsPlugin({ style: { fontSize: 150 }, persistStyle: false });
    plugin.init(mockApi);
    expect(mockApi.container.querySelector('style')).not.toBeNull();

    plugin.destroy();

    expect(mockApi.container.querySelector('style')).toBeNull();
    expect(mockApi.container.hasAttribute('data-sp-caption-scope')).toBe(false);
  });

  it('removes the <style> and the scope attribute through the onDestroy callback', () => {
    const mockApi = createMockApi();
    const plugin = createCaptionsPlugin({ style: { fontSize: 150 }, persistStyle: false });
    plugin.init(mockApi);

    const cleanup = mockApi.onDestroy.mock.calls[0][0] as () => void;
    cleanup();

    expect(mockApi.container.querySelector('style')).toBeNull();
    expect(mockApi.container.hasAttribute('data-sp-caption-scope')).toBe(false);
  });
});
