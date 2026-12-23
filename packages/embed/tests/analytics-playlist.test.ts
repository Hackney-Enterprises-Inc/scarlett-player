/**
 * The embed's playlist and analytics together, on the real plugins.
 *
 * embed.test.ts mocks every plugin creator, which can only show what the embed
 * passes to them. Whether the first playlist item's videoId reaches a beacon
 * depends on how the embed loads that item (as the player's src, not through
 * the playlist), so this drives the actual analytics and playlist sources
 * against core, with a stub provider that accepts any URL.
 *
 * The 1.28 tests below need the real `use()` as well: an addon loaded beside a
 * build that still bundles its plugin replaces the bundled creator, and what
 * that has to guarantee is exactly one analytics plugin per player.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createEmbedPlayer, createScarlettPlayerAPI } from '../src/create-embed';
import { PKG_VERSION } from '../src/version';

// Workspace sources rather than the packages' built dist, which would test the
// last build instead of this tree. Variable specifiers keep tsc from pulling
// the other packages' sources into this program (TS6059, outside rootDir);
// vitest resolves them at run time.
const analyticsSource = '../../plugins/analytics/src/index';
const playlistSource = '../../plugins/playlist/src/index';
const nativeSource = '../../plugins/native/src/index';
const mediaSessionSource = '../../plugins/media-session/src/index';

// Module-local registry of timers started through scheduleTracked. A bare
// setTimeout can fire after Vitest tears the jsdom environment down between
// files, so every timer this file starts is tracked here and swept in the
// lock-screen suite's afterEach. The handle is kept until teardown clears it,
// not dropped when the callback runs, so a leak is observable.
const trackedTimers = new Set<ReturnType<typeof setTimeout>>();

function scheduleTracked(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
  const handle = setTimeout(fn, ms);
  trackedTimers.add(handle);
  return handle;
}

type Beacon = Record<string, unknown>;

const stubProvider = (): any => ({
  id: 'stub-provider',
  name: 'Stub provider',
  version: '1.0.0',
  type: 'provider',
  init: async () => {},
  destroy: async () => {},
  canPlay: () => true,
  loadSource: async () => {},
});

async function embedWith(config: Record<string, unknown>) {
  const { createAnalyticsPlugin } = await import(/* @vite-ignore */ analyticsSource);
  const { createPlaylistPlugin } = await import(/* @vite-ignore */ playlistSource);
  const beacons: Beacon[] = [];

  const player = await createEmbedPlayer(
    document.createElement('div'),
    { controls: false, ...config } as any,
    {
      hls: stubProvider,
      playlist: (c: any) => createPlaylistPlugin({ ...c, preloadNext: false }),
      analytics: (c: any) =>
        createAnalyticsPlugin({
          ...c,
          disableInDev: false,
          customBeacon: (_url: string, payload: Beacon) => beacons.push(payload),
        }),
    },
    ['video']
  );

  return { player, beacons };
}

/**
 * A creators map shaped like the 1.28 full build's, with the analytics slot
 * left for the caller to fill.
 *
 * Both the bundled creator and the addon creator build the real plugin against
 * the same beacon sink, so a player that somehow got both would report two
 * viewStarts and the test could tell.
 *
 * @param beacons - Sink every beacon the plugin builds is pushed into
 * @returns The creators map, analytics included
 */
async function fullBuildCreators(beacons: Beacon[]) {
  const { createAnalyticsPlugin } = await import(/* @vite-ignore */ analyticsSource);
  const { createPlaylistPlugin } = await import(/* @vite-ignore */ playlistSource);

  return {
    hls: stubProvider,
    playlist: (c: any) => createPlaylistPlugin({ ...c, preloadNext: false }),
    analytics: (c: any) =>
      createAnalyticsPlugin({
        ...c,
        disableInDev: false,
        customBeacon: (_url: string, payload: Beacon) => beacons.push(payload),
      }),
  };
}

describe('embed playlist analytics', () => {
  let destroy: (() => Promise<void>) | undefined;

  afterEach(async () => {
    await destroy?.();
    destroy = undefined;
  });

  it('reports the first playlist item videoId from the first view', async () => {
    const { player, beacons } = await embedWith({
      playlist: [{ src: 'one.mp4', videoId: 'first-video', title: 'First' }, { src: 'two.mp4' }],
      analytics: { videoId: 'configured', beaconUrl: 'https://example.com/beacon' },
    });
    expect(player).not.toBeNull();
    destroy = () => player!.destroy();

    expect(beacons[0]).toMatchObject({ event: 'viewStart', videoId: 'first-video', videoTitle: 'First' });
    (player!.getPlugin('analytics') as any).trackEvent('probe');
    expect(beacons.at(-1)?.videoId).toBe('first-video');
  });

  it('keeps the configured videoId when a standalone src is not the first item', async () => {
    const { player, beacons } = await embedWith({
      src: 'standalone.mp4',
      playlist: [{ src: 'one.mp4', videoId: 'first-video' }],
      analytics: { videoId: 'configured', beaconUrl: 'https://example.com/beacon' },
    });
    expect(player).not.toBeNull();
    destroy = () => player!.destroy();

    expect(beacons[0]).toMatchObject({ event: 'viewStart', videoId: 'configured' });
  });

  it('reports exactly one viewStart per player when the bundled copy and the addon are both present', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const beacons: Beacon[] = [];
    const creators = (await fullBuildCreators(beacons)) as any;
    const bundled = vi.fn(creators.analytics);
    const addon = vi.fn(creators.analytics);
    creators.analytics = bundled;

    // The full build's shape: it still carries analytics and lists it as
    // deprecated, so the addon takes the bundled creator's place.
    const api = createScarlettPlayerAPI(creators, ['video'], `${PKG_VERSION}-video`, undefined, {
      deprecatedBundled: ['analytics'],
    });
    api.use('analytics', addon);

    const player = await api.create({
      container: document.createElement('div'),
      controls: false,
      src: 'one.mp4',
      analytics: { beaconUrl: 'https://example.com/beacon' },
    });
    expect(player).not.toBeNull();
    destroy = () => player!.destroy();

    // One plugin, one view: the addon replaced the bundled creator rather
    // than being installed beside it.
    expect(bundled).not.toHaveBeenCalled();
    expect(addon).toHaveBeenCalledTimes(1);
    expect(beacons.filter((beacon) => beacon.event === 'viewStart')).toHaveLength(1);

    // And a host that migrated is not told the bundled copy is on its way out.
    const messages = warn.mock.calls.map((call) => String(call[0]));
    expect(messages.filter((message) => message.includes('bundled in this build'))).toHaveLength(0);
    warn.mockRestore();
  });

  it('warns once and sends no beacons when no analytics creator is present', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const beacons: Beacon[] = [];
    const creators = (await fullBuildCreators(beacons)) as any;
    delete creators.analytics;

    const player = await createEmbedPlayer(
      document.createElement('div'),
      {
        controls: false,
        src: 'one.mp4',
        analytics: { beaconUrl: 'https://example.com/beacon' },
      } as any,
      creators,
      ['video']
    );
    expect(player).not.toBeNull();
    destroy = () => player!.destroy();

    expect(beacons).toHaveLength(0);

    const messages = warn.mock.calls.map((call) => String(call[0]));
    expect(messages.filter((message) => message.includes('data-analytics-beacon-url'))).toHaveLength(1);
    expect(messages.some((message) => message.includes('embed.addon.analytics'))).toBe(true);
    warn.mockRestore();
  });
});

/**
 * Lock-screen metadata on a progressive audio source, on the real native,
 * playlist and media session plugins: the native provider writes a filename
 * title into state during the first load, and media session copies it.
 */
describe('embed lock-screen metadata', () => {
  let destroy: (() => Promise<void>) | undefined;

  beforeEach(() => {
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: {
        metadata: null,
        playbackState: 'none',
        setActionHandler: () => {},
        setPositionState: () => {},
      },
    });
    vi.stubGlobal(
      'MediaMetadata',
      class {
        constructor(init: Record<string, unknown>) {
          Object.assign(this, init);
        }
      }
    );
    // jsdom loads no media: answer canPlayType, and report metadata on load().
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (this: HTMLMediaElement) {
      scheduleTracked(() => this.dispatchEvent(new Event('loadedmetadata')), 0);
    });
  });

  // One lock-screen teardown — what the inline afterEach did: destroy the
  // player, restore the jsdom scaffolding, sweep the tracked timers. Named as
  // a function so a test can drive the exact sequence the hook runs.
  async function teardownLockScreen(): Promise<void> {
    try {
      await destroy?.();
    } finally {
      destroy = undefined;
      delete (navigator as unknown as Record<string, unknown>).mediaSession;
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      // Sweep every timer this test started, so none can fire after the jsdom
      // environment is torn down. A handle is only dropped here, never when its
      // callback runs, so a timer that already fired is still cleared harmlessly.
      // In the finally so a rejecting destroy cannot skip it: the rejection
      // still surfaces, but no timer leaks past the sweep. The old post-sweep
      // `expect(trackedTimers.size).toBe(0)` is gone — the sweep deletes every
      // handle it iterates, so it could never fail; the falsifiable check that
      // the sweep actually ran lives in the "sweeps tracked timers even when
      // destroy rejects" case, which drives this function with a rejecting
      // destroy and asserts its scheduled handle is gone.
      for (const handle of trackedTimers) {
        clearTimeout(handle);
        trackedTimers.delete(handle);
      }
    }
  }

  afterEach(async () => {
    await teardownLockScreen();
  });

  async function audioEmbed(config: Record<string, unknown>) {
    const { createNativePlugin } = await import(/* @vite-ignore */ nativeSource);
    const { createPlaylistPlugin } = await import(/* @vite-ignore */ playlistSource);
    const { createMediaSessionPlugin } = await import(/* @vite-ignore */ mediaSessionSource);

    const player = await createEmbedPlayer(
      document.createElement('div'),
      { type: 'audio', controls: false, ...config } as any,
      {
        // Claims nothing, so selectProvider() falls through to native.
        hls: () => ({ ...stubProvider(), canPlay: () => false }),
        native: createNativePlugin,
        playlist: (c: any) => createPlaylistPlugin({ ...c, preloadNext: false }),
        mediaSession: createMediaSessionPlugin,
      },
      ['audio']
    );
    expect(player).not.toBeNull();
    destroy = () => player!.destroy();
    return player!;
  }

  const lockScreen = (): any => (navigator as any).mediaSession.metadata;

  it('shows the configured metadata, not the filename, after a progressive mp3 loads', async () => {
    await audioEmbed({
      src: 'https://example.com/episode_01.mp3',
      title: 'The Pilot',
      artist: 'The Hosts',
      album: 'Season One',
      artwork: 'https://example.com/art.jpg',
    });

    expect(lockScreen()).toMatchObject({
      title: 'The Pilot',
      artist: 'The Hosts',
      album: 'Season One',
      artwork: [{ src: 'https://example.com/art.jpg', sizes: '512x512', type: 'image/png' }],
    });
  });

  it('keeps the filename title when only the artist is configured', async () => {
    await audioEmbed({ src: 'https://example.com/episode_01.mp3', artist: 'The Hosts' });

    expect(lockScreen()).toMatchObject({ title: 'episode 01', artist: 'The Hosts' });
  });

  it('shows the first playlist item, then lets a playlist change override it', async () => {
    const player = await audioEmbed({
      playlist: [
        { src: 'https://example.com/a_1.mp3', title: 'One', artist: 'A', artwork: 'one.jpg' },
        { src: 'https://example.com/b_2.mp3', title: 'Two', artist: 'B', artwork: 'two.jpg' },
      ],
    });

    expect(lockScreen()).toMatchObject({ title: 'One', artist: 'A' });
    expect(lockScreen().artwork[0].src).toBe('one.jpg');

    await (player.getPlugin('playlist') as any).next();
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(lockScreen()).toMatchObject({ title: 'Two', artist: 'B' });
    expect(lockScreen().artwork[0].src).toBe('two.jpg');
  });

  it('does not use the first playlist item when src is a different source', async () => {
    await audioEmbed({
      src: 'https://example.com/standalone.mp3',
      playlist: [{ src: 'https://example.com/a_1.mp3', title: 'One', artist: 'A' }],
    });

    expect(lockScreen()).toMatchObject({ title: 'standalone', artist: '' });
  });

  it('does not overwrite a track the viewer moved to while the first source was loading', async () => {
    vi.mocked(HTMLMediaElement.prototype.load).mockImplementation(function (this: HTMLMediaElement) {
      scheduleTracked(() => this.dispatchEvent(new Event('loadedmetadata')), 20);
    });
    let playlist: any;
    const { createPlaylistPlugin } = await import(/* @vite-ignore */ playlistSource);
    const { createNativePlugin } = await import(/* @vite-ignore */ nativeSource);
    const { createMediaSessionPlugin } = await import(/* @vite-ignore */ mediaSessionSource);
    scheduleTracked(() => playlist.next(), 5);

    const player = await createEmbedPlayer(
      document.createElement('div'),
      {
        type: 'audio',
        controls: false,
        title: 'Configured',
        playlist: [
          { src: 'https://example.com/a_1.mp3', title: 'One' },
          { src: 'https://example.com/b_2.mp3', title: 'Two' },
        ],
      } as any,
      {
        hls: () => ({ ...stubProvider(), canPlay: () => false }),
        native: createNativePlugin,
        playlist: (c: any) => (playlist = createPlaylistPlugin({ ...c, preloadNext: false })),
        mediaSession: createMediaSessionPlugin,
      },
      ['audio']
    );
    destroy = () => player!.destroy();

    expect(lockScreen()).toMatchObject({ title: 'Two' });
  });

  it('sweeps tracked timers even when destroy rejects', async () => {
    // A destroy handle that rejects models the race test's null-player path:
    // player.destroy() blowing up mid-teardown. Drive the exact teardown the
    // afterEach runs. The rejection must surface (it is not swallowed), and
    // the sweep must still clear the handle this test scheduled — only the
    // sweep loop deletes from the registry, so membership is its effect.
    const handle = scheduleTracked(() => {}, 60_000);
    destroy = () => Promise.reject(new Error('destroy failed'));

    await expect(teardownLockScreen()).rejects.toThrow('destroy failed');

    // The drive already consumed destroy; leave the hook a clean run of its own.
    destroy = undefined;
    expect(
      trackedTimers.has(handle),
      'tracked-timer sweep did not run after destroy rejected'
    ).toBe(false);
  });
});
