/**
 * `createEmbedPlayer`'s `hooks.onCreate`, on the real core and the real native
 * provider.
 *
 * embed.test.ts mocks core's `createPlayer()`, which is exactly the path a
 * hooked create no longer takes, so these cases build the real stack instead.
 * jsdom loads no media: `HTMLMediaElement.prototype.load` is stubbed to record
 * the element and do nothing, and each test decides when (or whether) the
 * first load finishes by dispatching `loadedmetadata` itself. No sleeps and no
 * real timers: the native provider's load watchdog is turned off.
 *
 * The no-hooks path is covered by embed.test.ts, unedited: its mocked
 * `createPlayer()` still has to be what `createEmbedPlayer` resolves with.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ScarlettPlayer, type Plugin } from '@scarlett-player/core';
import { createEmbedPlayer, createScarlettPlayerAPI, type PluginCreators } from '../src/create-embed';

// Workspace source, as in analytics-playlist.test.ts: a variable specifier
// keeps tsc from pulling another package's sources into this program.
const nativeSource = '../../plugins/native/src/index';

/** A provider that claims nothing, so selectProvider() falls through to native. */
const refusingProvider = (): Plugin =>
  ({
    id: 'refusing-provider',
    name: 'Refusing provider',
    version: '1.0.0',
    type: 'provider',
    init: async () => {},
    destroy: async () => {},
    canPlay: () => false,
  }) as unknown as Plugin;

/**
 * Creators for a video player on the real native provider, with no watchdog.
 *
 * @param extra - Creators to add, such as a UI plugin that fails its init
 * @returns The creators map
 */
async function nativeCreators(extra: Partial<PluginCreators> = {}): Promise<PluginCreators> {
  const { createNativePlugin } = await import(/* @vite-ignore */ nativeSource);
  return {
    hls: refusingProvider,
    native: () => createNativePlugin({ loadTimeoutMs: 0 }),
    ...extra,
  };
}

/** Elements whose `load()` the native provider has called, oldest first. */
let loads: HTMLMediaElement[] = [];
/** Resolvers waiting for the next `load()` call. */
let loadWaiters: Array<() => void> = [];

/**
 * Resolve once the native provider has called `load()` on its element, which
 * is the first load in progress.
 *
 * @returns The element being loaded
 */
function firstLoadStarted(): Promise<HTMLMediaElement> {
  if (loads[0]) return Promise.resolve(loads[0]);
  return new Promise((resolve) => {
    loadWaiters.push(() => resolve(loads[0]!));
  });
}

/** Errors logged through console.error during a test. */
let errorSpy: ReturnType<typeof vi.spyOn>;
/** The player each test built, destroyed afterwards. */
let built: ScarlettPlayer | undefined;

beforeEach(() => {
  loads = [];
  loadWaiters = [];
  built = undefined;
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (this: HTMLMediaElement) {
    loads.push(this);
    for (const wake of loadWaiters.splice(0)) wake();
  });
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  await built?.destroy();
  vi.restoreAllMocks();
});

const config = { src: 'https://example.com/movie.mp4', controls: false };

describe('createEmbedPlayer hooks.onCreate', () => {
  it('runs onCreate before init(), so a listener added there hears events fired during init()', async () => {
    const creators = await nativeCreators();
    const seen: string[] = [];
    let created: ScarlettPlayer | undefined;

    const pending = createEmbedPlayer(document.createElement('div'), config, creators, ['video'], {
      onCreate(player) {
        created = player;
        seen.push(`onCreate, loads so far: ${loads.length}`);
        player.on('player:ready', () => void seen.push('player:ready'));
        player.on('media:loaded', () => void seen.push('media:loaded'));
      },
    });

    const element = await firstLoadStarted();
    element.dispatchEvent(new Event('loadedmetadata'));
    const player = await pending;
    built = player ?? undefined;

    expect(player).toBeInstanceOf(ScarlettPlayer);
    expect(player).toBe(created);
    expect(seen).toEqual(['onCreate, loads so far: 0', 'player:ready', 'media:loaded']);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('resolves null quietly when onCreate itself destroys the player', async () => {
    const creators = await nativeCreators();

    const player = await createEmbedPlayer(document.createElement('div'), config, creators, ['video'], {
      onCreate(created) {
        void created.destroy();
      },
    });

    expect(player).toBeNull();
    expect(loads).toHaveLength(0);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('resolves null quietly when the player is destroyed before the first load (core rejects init)', async () => {
    const creators = await nativeCreators();
    let initOutcome: Promise<string> | undefined;

    const player = await createEmbedPlayer(document.createElement('div'), config, creators, ['video'], {
      onCreate(created) {
        initOutcome = observeInit(created);
        // player:ready fires at the end of plugin init, before init() loads
        created.once('player:ready', () => void created.destroy());
      },
    });

    expect(player).toBeNull();
    expect(await initOutcome).toBe('rejected');
    expect(loads).toHaveLength(0);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('resolves null quietly and skips the post-init steps when destroyed during the first load (core resolves init)', async () => {
    const creators = await nativeCreators();
    const container = document.createElement('div');
    const onceSpy = vi.spyOn(ScarlettPlayer.prototype, 'once');
    let created: ScarlettPlayer | undefined;
    let initOutcome: Promise<string> | undefined;

    const pending = createEmbedPlayer(
      container,
      { ...config, startTime: 30, playbackRate: 2 },
      creators,
      ['video'],
      {
        onCreate(player) {
          created = player;
          initOutcome = observeInit(player);
        },
      }
    );

    const element = await firstLoadStarted();
    await created!.destroy();
    const player = await pending;

    expect(player).toBeNull();
    expect(await initOutcome).toBe('resolved');
    // startTime would have waited for media:loadedmetadata through once()
    expect(onceSpy.mock.calls.filter(([event]) => event === 'media:loadedmetadata')).toHaveLength(0);
    expect((element as HTMLVideoElement).playbackRate).not.toBe(2);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('destroys the player and rejects when onCreate throws', async () => {
    const creators = await nativeCreators();
    const failure = new Error('hook failed');
    let destroyed = false;

    const pending = createEmbedPlayer(document.createElement('div'), config, creators, ['video'], {
      onCreate(player) {
        player.on('player:destroy', () => {
          destroyed = true;
        });
        throw failure;
      },
    });

    await expect(pending).rejects.toBe(failure);
    expect(destroyed).toBe(true);
    expect(loads).toHaveLength(0);
    expect(errorSpy).toHaveBeenCalledWith('[ScarlettPlayer] Failed to create player:', failure);
  });

  it('destroys the player and rejects when init() fails', async () => {
    const failure = new Error('ui init failed');
    const brokenUI = (): Plugin =>
      ({
        id: 'broken-ui',
        name: 'Broken UI',
        version: '1.0.0',
        type: 'ui',
        init: async () => {
          throw failure;
        },
        destroy: async () => {},
      }) as unknown as Plugin;
    const creators = await nativeCreators({ videoUI: brokenUI });
    let destroyed = false;

    const pending = createEmbedPlayer(
      document.createElement('div'),
      { src: config.src },
      creators,
      ['video'],
      {
        onCreate(player) {
          player.on('player:destroy', () => {
            destroyed = true;
          });
        },
      }
    );

    await expect(pending).rejects.toBe(failure);
    expect(destroyed).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith('[ScarlettPlayer] Failed to create player:', failure);
  });

  it.each([
    ['destroyed before the first load', 'destroy'],
    ['onCreate throws', 'throw'],
  ] as const)('releases the live-player count when %s', async (_label, outcome) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const creators = await nativeCreators();
    const api = createScarlettPlayerAPI(creators, ['video'], 'test');

    const pending = createEmbedPlayer(document.createElement('div'), config, creators, ['video'], {
      onCreate(player) {
        if (outcome === 'throw') throw new Error('hook failed');
        void player.destroy();
      },
    });
    await pending.catch(() => null);

    api.use('chapters', () => refusingProvider());
    const late = warn.mock.calls.filter(([message]) => String(message).includes('after players were created'));
    expect(late).toHaveLength(0);
  });
});

/**
 * Wrap the player's `init()` so a test can tell which way core settled it.
 *
 * @param player - The player, from inside onCreate (before init() is called)
 * @returns Resolves 'resolved' or 'rejected' once init() settles
 */
function observeInit(player: ScarlettPlayer): Promise<string> {
  const original = player.init.bind(player);
  let settle: (outcome: string) => void = () => {};
  const outcome = new Promise<string>((resolve) => {
    settle = resolve;
  });
  player.init = () => {
    const result = original();
    result.then(
      () => settle('resolved'),
      () => settle('rejected')
    );
    return result;
  };
  return outcome;
}
