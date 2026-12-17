/**
 * Tests for Audio UI Plugin
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createAudioUIPlugin, type IAudioUIPlugin } from '../src/index';
import type { Mock } from 'vitest';
import type { IPluginAPI } from '@scarlett-player/core';

/**
 * A stubbed `IPluginAPI` whose methods are vitest mocks.
 *
 * Extending the real interface is what makes the stub usable without a cast at
 * each call site, so it cannot silently drift behind `IPluginAPI`; the members
 * are re-declared as `Mock` so a suite can still call `.mockReturnValue()` or
 * read `.mock.calls` on them.
 */
interface MockPluginAPI extends IPluginAPI {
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
import { PKG_VERSION } from '../src/version';

// Mock requestAnimationFrame
let rafCallbacks: ((time: number) => void)[] = [];
const mockRAF = vi.fn((cb: (time: number) => void) => {
  rafCallbacks.push(cb);
  return rafCallbacks.length;
});
const mockCAF = vi.fn((id: number) => {
  rafCallbacks = rafCallbacks.filter((_, i) => i !== id - 1);
});

// Mock performance.now
const mockPerformanceNow = vi.fn(() => Date.now());

// Setup global mocks
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', mockRAF);
  vi.stubGlobal('cancelAnimationFrame', mockCAF);
  vi.stubGlobal('performance', { now: mockPerformanceNow });
  rafCallbacks = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// Helper to create mock plugin API
function createMockApi(): MockPluginAPI {
  const container = document.createElement('div');
  return {
    pluginId: 'audio-ui',
    container,
    logger: {
      info: vi.fn(),
      error: vi.fn(),
      warn: vi.fn(),
      debug: vi.fn(),
    },
    on: vi.fn().mockReturnValue(vi.fn()),
    emit: vi.fn(),
    setState: vi.fn(),
    getState: vi.fn().mockImplementation((key: string) => {
      const defaults: Record<string, unknown> = {
        playing: false,
        currentTime: 0,
        duration: 0,
        volume: 1,
        muted: false,
        title: '',
        poster: '',
      };
      return defaults[key];
    }),
    defineState: vi.fn(),
    subscribeToState: vi.fn().mockReturnValue(vi.fn()),
    onDestroy: vi.fn(),
    off: vi.fn(),
    getPlugin: vi.fn(),
  };
}

describe('createAudioUIPlugin', () => {
  it('creates a plugin with correct metadata', () => {
    const plugin = createAudioUIPlugin();

    expect(plugin.id).toBe('audio-ui');
    expect(plugin.name).toBe('Audio UI');
    expect(plugin.version).toBe(PKG_VERSION);
    expect(plugin.type).toBe('ui');
    expect(plugin.description).toContain('audio player');
  });

  it('has required methods', () => {
    const plugin = createAudioUIPlugin();

    expect(typeof plugin.init).toBe('function');
    expect(typeof plugin.destroy).toBe('function');
    expect(typeof plugin.getElement).toBe('function');
    expect(typeof plugin.setLayout).toBe('function');
    expect(typeof plugin.setTheme).toBe('function');
    expect(typeof plugin.show).toBe('function');
    expect(typeof plugin.hide).toBe('function');
    expect(typeof plugin.toggle).toBe('function');
  });

  it('accepts custom configuration', () => {
    const plugin = createAudioUIPlugin({
      layout: 'compact',
      showArtwork: false,
      showVolume: false,
      theme: {
        primary: '#ff0000',
        background: '#000000',
      },
    });

    expect(plugin).toBeDefined();
  });
});

describe('init and destroy', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;

  beforeEach(() => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
  });

  afterEach(async () => {
    try {
      await plugin.destroy();
    } catch {
      // Already destroyed
    }
  });

  it('initializes without error', async () => {
    await expect(plugin.init(mockApi)).resolves.not.toThrow();
    expect(mockApi.logger.info).toHaveBeenCalledWith('Audio UI plugin initialized');
  });

  it('creates UI container element', async () => {
    await plugin.init(mockApi);

    const element = plugin.getElement();
    expect(element).not.toBeNull();
    expect(element?.classList.contains('scarlett-audio')).toBe(true);
  });

  it('appends UI to player container', async () => {
    await plugin.init(mockApi);

    expect(mockApi.container.querySelector('.scarlett-audio')).not.toBeNull();
  });

  it('injects styles into document head', async () => {
    await plugin.init(mockApi);

    const styleElement = document.head.querySelector('style');
    expect(styleElement).not.toBeNull();
    expect(styleElement?.textContent).toContain('.scarlett-audio');
  });

  it('registers event listeners', async () => {
    await plugin.init(mockApi);

    expect(mockApi.subscribeToState).toHaveBeenCalled();
    expect(mockApi.on).toHaveBeenCalledWith('playback:timeupdate', expect.any(Function));
    expect(mockApi.on).toHaveBeenCalledWith('playlist:change', expect.any(Function));
  });

  it('registers onDestroy callback', async () => {
    await plugin.init(mockApi);
    expect(mockApi.onDestroy).toHaveBeenCalled();
  });

  it('removes UI element on destroy', async () => {
    await plugin.init(mockApi);
    await plugin.destroy();

    expect(mockApi.container.querySelector('.scarlett-audio')).toBeNull();
  });

  it('removes styles on destroy', async () => {
    await plugin.init(mockApi);
    const stylesBefore = document.head.querySelectorAll('style').length;

    await plugin.destroy();

    // Should have one less style element
    expect(document.head.querySelectorAll('style').length).toBeLessThan(stylesBefore);
  });
});

describe('layouts', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;

  afterEach(async () => {
    try {
      await plugin.destroy();
    } catch {
      // Already destroyed
    }
  });

  it('creates full layout by default', async () => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
    await plugin.init(mockApi);

    const element = plugin.getElement();
    expect(element?.classList.contains('scarlett-audio--full')).toBe(true);
  });

  it('creates compact layout when specified', async () => {
    plugin = createAudioUIPlugin({ layout: 'compact' });
    mockApi = createMockApi();
    await plugin.init(mockApi);

    const element = plugin.getElement();
    expect(element?.classList.contains('scarlett-audio--compact')).toBe(true);
  });

  it('creates mini layout when specified', async () => {
    plugin = createAudioUIPlugin({ layout: 'mini' });
    mockApi = createMockApi();
    await plugin.init(mockApi);

    const element = plugin.getElement();
    expect(element?.classList.contains('scarlett-audio--mini')).toBe(true);
  });

  it('changes layout dynamically', async () => {
    plugin = createAudioUIPlugin({ layout: 'full' });
    mockApi = createMockApi();
    await plugin.init(mockApi);

    plugin.setLayout('compact');

    const element = plugin.getElement();
    expect(element?.classList.contains('scarlett-audio--compact')).toBe(true);
    expect(element?.classList.contains('scarlett-audio--full')).toBe(false);
  });
});

describe('UI elements', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;

  beforeEach(async () => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
    await plugin.init(mockApi);
  });

  afterEach(async () => {
    await plugin.destroy();
  });

  it('creates play button', () => {
    const element = plugin.getElement();
    const playBtn = element?.querySelector('.scarlett-audio__btn--play');

    expect(playBtn).not.toBeNull();
  });

  it('creates progress bar', () => {
    const element = plugin.getElement();
    const progressBar = element?.querySelector('.scarlett-audio__progress-bar');

    expect(progressBar).not.toBeNull();
  });

  it('creates time displays in full layout', async () => {
    const element = plugin.getElement();
    const currentTime = element?.querySelector('.scarlett-audio__time--current');
    const duration = element?.querySelector('.scarlett-audio__time--duration');

    expect(currentTime).not.toBeNull();
    expect(duration).not.toBeNull();
  });

  it('creates artwork in full layout', () => {
    const element = plugin.getElement();
    const artwork = element?.querySelector('.scarlett-audio__artwork');

    expect(artwork).not.toBeNull();
  });

  it('creates title element', () => {
    const element = plugin.getElement();
    const title = element?.querySelector('.scarlett-audio__title');

    expect(title).not.toBeNull();
  });

  it('creates volume control in full layout', () => {
    const element = plugin.getElement();
    const volume = element?.querySelector('.scarlett-audio__volume');

    expect(volume).not.toBeNull();
  });

  it('creates shuffle button in full layout', () => {
    const element = plugin.getElement();
    const shuffleBtn = element?.querySelector('.scarlett-audio__btn--shuffle');

    expect(shuffleBtn).not.toBeNull();
  });

  it('creates repeat button in full layout', () => {
    const element = plugin.getElement();
    const repeatBtn = element?.querySelector('.scarlett-audio__btn--repeat');

    expect(repeatBtn).not.toBeNull();
  });

  it('creates navigation buttons in full layout', () => {
    const element = plugin.getElement();
    const prevBtn = element?.querySelector('.scarlett-audio__btn--prev');
    const nextBtn = element?.querySelector('.scarlett-audio__btn--next');

    expect(prevBtn).not.toBeNull();
    expect(nextBtn).not.toBeNull();
  });
});

describe('conditional elements', () => {
  afterEach(async () => {
    // Clean up any style elements
    document.head.querySelectorAll('style').forEach(s => s.remove());
  });

  it('hides artwork when showArtwork is false', async () => {
    const plugin = createAudioUIPlugin({ showArtwork: false });
    const mockApi = createMockApi();
    await plugin.init(mockApi);

    const element = plugin.getElement();
    const artwork = element?.querySelector('.scarlett-audio__artwork');

    expect(artwork).toBeNull();

    await plugin.destroy();
  });

  it('hides time when showTime is false', async () => {
    const plugin = createAudioUIPlugin({ showTime: false });
    const mockApi = createMockApi();
    await plugin.init(mockApi);

    const element = plugin.getElement();
    const time = element?.querySelector('.scarlett-audio__time');

    expect(time).toBeNull();

    await plugin.destroy();
  });

  it('hides volume when showVolume is false', async () => {
    const plugin = createAudioUIPlugin({ showVolume: false });
    const mockApi = createMockApi();
    await plugin.init(mockApi);

    const element = plugin.getElement();
    const volume = element?.querySelector('.scarlett-audio__volume');

    expect(volume).toBeNull();

    await plugin.destroy();
  });

  it('hides shuffle when showShuffle is false', async () => {
    const plugin = createAudioUIPlugin({ showShuffle: false });
    const mockApi = createMockApi();
    await plugin.init(mockApi);

    const element = plugin.getElement();
    const shuffle = element?.querySelector('.scarlett-audio__btn--shuffle');

    expect(shuffle).toBeNull();

    await plugin.destroy();
  });

  it('hides repeat when showRepeat is false', async () => {
    const plugin = createAudioUIPlugin({ showRepeat: false });
    const mockApi = createMockApi();
    await plugin.init(mockApi);

    const element = plugin.getElement();
    const repeat = element?.querySelector('.scarlett-audio__btn--repeat');

    expect(repeat).toBeNull();

    await plugin.destroy();
  });

  it('hides navigation when showNavigation is false', async () => {
    const plugin = createAudioUIPlugin({ showNavigation: false });
    const mockApi = createMockApi();
    await plugin.init(mockApi);

    const element = plugin.getElement();
    const prev = element?.querySelector('.scarlett-audio__btn--prev');
    const next = element?.querySelector('.scarlett-audio__btn--next');

    expect(prev).toBeNull();
    expect(next).toBeNull();

    await plugin.destroy();
  });
});

describe('button interactions', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;

  beforeEach(async () => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
    await plugin.init(mockApi);
  });

  afterEach(async () => {
    await plugin.destroy();
  });

  it('emits playback:play when play button clicked while paused', () => {
    mockApi.getState.mockReturnValue(false); // Not playing
    const playBtn = plugin.getElement()?.querySelector('.scarlett-audio__btn--play') as HTMLButtonElement;

    playBtn.click();

    expect(mockApi.emit).toHaveBeenCalledWith('playback:play', undefined);
  });

  it('emits playback:pause when play button clicked while playing', () => {
    mockApi.getState.mockImplementation((key: string) => {
      if (key === 'playing') return true;
      return 0;
    });
    const playBtn = plugin.getElement()?.querySelector('.scarlett-audio__btn--play') as HTMLButtonElement;

    playBtn.click();

    expect(mockApi.emit).toHaveBeenCalledWith('playback:pause', undefined);
  });

  it('calls playlist.previous when prev button clicked', () => {
    const mockPlaylist = { previous: vi.fn() };
    mockApi.getPlugin.mockReturnValue(mockPlaylist);

    const prevBtn = plugin.getElement()?.querySelector('.scarlett-audio__btn--prev') as HTMLButtonElement;
    prevBtn.click();

    expect(mockPlaylist.previous).toHaveBeenCalled();
  });

  it('emits seeking to 0 when prev clicked without playlist', () => {
    mockApi.getPlugin.mockReturnValue(null);

    const prevBtn = plugin.getElement()?.querySelector('.scarlett-audio__btn--prev') as HTMLButtonElement;
    prevBtn.click();

    expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 0 });
  });

  it('calls playlist.next when next button clicked', () => {
    const mockPlaylist = { next: vi.fn() };
    mockApi.getPlugin.mockReturnValue(mockPlaylist);

    const nextBtn = plugin.getElement()?.querySelector('.scarlett-audio__btn--next') as HTMLButtonElement;
    nextBtn.click();

    expect(mockPlaylist.next).toHaveBeenCalled();
  });

  it('calls playlist.toggleShuffle when shuffle button clicked', () => {
    const mockPlaylist = { toggleShuffle: vi.fn(), getState: vi.fn().mockReturnValue({ shuffle: false }) };
    mockApi.getPlugin.mockReturnValue(mockPlaylist);

    const shuffleBtn = plugin.getElement()?.querySelector('.scarlett-audio__btn--shuffle') as HTMLButtonElement;
    shuffleBtn.click();

    expect(mockPlaylist.toggleShuffle).toHaveBeenCalled();
  });

  it('calls playlist.cycleRepeat when repeat button clicked', () => {
    const mockPlaylist = { cycleRepeat: vi.fn(), getState: vi.fn().mockReturnValue({ repeat: 'none' }) };
    mockApi.getPlugin.mockReturnValue(mockPlaylist);

    const repeatBtn = plugin.getElement()?.querySelector('.scarlett-audio__btn--repeat') as HTMLButtonElement;
    repeatBtn.click();

    expect(mockPlaylist.cycleRepeat).toHaveBeenCalled();
  });

  it('toggles mute when volume button clicked', () => {
    mockApi.getState.mockImplementation((key: string) => {
      if (key === 'muted') return false;
      return 0;
    });

    const volumeBtn = plugin.getElement()?.querySelector('.scarlett-audio__btn--volume') as HTMLButtonElement;
    volumeBtn.click();

    expect(mockApi.emit).toHaveBeenCalledWith('volume:mute', { muted: true });
  });
});

describe('progress bar interaction', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;

  beforeEach(async () => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
    mockApi.getState.mockImplementation((key: string) => {
      if (key === 'duration') return 100;
      return 0;
    });
    await plugin.init(mockApi);
  });

  afterEach(async () => {
    await plugin.destroy();
  });

  it('seeks when progress bar clicked', () => {
    const progressBar = plugin.getElement()?.querySelector('.scarlett-audio__progress-bar') as HTMLElement;

    // Mock getBoundingClientRect
    progressBar.getBoundingClientRect = vi.fn().mockReturnValue({
      left: 0,
      width: 200,
    });

    // Simulate click at 50% position
    const clickEvent = new MouseEvent('click', {
      clientX: 100, // 50% of 200
      bubbles: true,
    });
    progressBar.dispatchEvent(clickEvent);

    expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 50 });
  });

  describe('keyboard', () => {
    /** The progress bar, which already carries role="slider" and tabindex="0". */
    const bar = (): HTMLElement =>
      plugin.getElement()?.querySelector('.scarlett-audio__progress-bar') as HTMLElement;

    /** Press a key on the progress bar with the playhead at `at` seconds. */
    const press = (key: string, at: number): void => {
      mockApi.getState.mockImplementation((k: string) => {
        if (k === 'duration') return 100;
        if (k === 'currentTime') return at;
        return 0;
      });
      bar().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    };

    it('seeks back 5s on ArrowLeft', () => {
      press('ArrowLeft', 40);

      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 35 });
    });

    it('seeks forward 5s on ArrowRight', () => {
      press('ArrowRight', 40);

      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 45 });
    });

    it('clamps at both ends', () => {
      press('ArrowLeft', 2);
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 0 });

      press('ArrowRight', 98);
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 100 });
    });

    it('jumps to the ends on Home and End', () => {
      press('Home', 40);
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 0 });

      press('End', 40);
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 100 });
    });

    it('leaves other keys to whoever else wants them', () => {
      const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
      bar().dispatchEvent(event);

      expect(event.defaultPrevented).toBe(false);
      expect(mockApi.emit).not.toHaveBeenCalledWith('playback:seeking', expect.anything());
    });

    /**
     * Press a key with live state: playhead at `at` seconds, optional DVR
     * window, and a duration that defaults to Infinity, as a live stream
     * reports. Proves seeks ride the window edge rather than duration.
     */
    const pressLive = (
      key: string,
      at: number,
      range: { start: number; end: number } | null,
      duration = Infinity
    ): void => {
      mockApi.getState.mockImplementation((k: string) => {
        if (k === 'live') return true;
        if (k === 'seekableRange') return range;
        if (k === 'duration') return duration;
        if (k === 'currentTime') return at;
        return 0;
      });
      // Each press must be judged on its own emission, not on whatever an
      // earlier key in the same test happened to emit.
      mockApi.emit.mockClear();
      bar().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    };

    it('bounds live seeks to the DVR window when one is reported', () => {
      // Home and ArrowLeft stop at the window start, not 0.
      pressLive('Home', 1200, { start: 600, end: 3600 });
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 600 });

      pressLive('ArrowLeft', 602, { start: 600, end: 3600 });
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 600 });

      // End rides the window edge, not duration (Infinity on live).
      pressLive('End', 1200, { start: 600, end: 3600 });
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 3600 });

      // ArrowRight clamps at the window end.
      pressLive('ArrowRight', 3598, { start: 600, end: 3600 });
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 3600 });
    });

    it('falls back to [0, duration] on live when no window is reported', () => {
      pressLive('Home', 40, null, 100);
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 0 });

      pressLive('ArrowRight', 98, null, 100);
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 100 });
    });

    it('clamps a stale playhead outside the window back into it', () => {
      pressLive('ArrowLeft', 5000, { start: 600, end: 3600 });
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 3600 });

      pressLive('ArrowRight', 100, { start: 600, end: 3600 });
      expect(mockApi.emit).toHaveBeenCalledWith('playback:seeking', { time: 600 });
    });
  });
});

describe('volume slider interaction', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;

  beforeEach(async () => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
    await plugin.init(mockApi);
  });

  afterEach(async () => {
    await plugin.destroy();
  });

  it('changes volume when slider clicked', () => {
    const volumeSlider = plugin.getElement()?.querySelector('.scarlett-audio__volume-slider') as HTMLElement;

    // Mock getBoundingClientRect
    volumeSlider.getBoundingClientRect = vi.fn().mockReturnValue({
      left: 0,
      width: 80,
    });

    // Simulate click at 50% position
    const clickEvent = new MouseEvent('click', {
      clientX: 40, // 50% of 80
      bubbles: true,
    });
    volumeSlider.dispatchEvent(clickEvent);

    expect(mockApi.emit).toHaveBeenCalledWith('volume:change', { volume: 0.5, muted: false });
  });

  describe('keyboard', () => {
    /** The volume slider, which already carries role="slider" and tabindex="0". */
    const slider = (): HTMLElement =>
      plugin.getElement()?.querySelector('.scarlett-audio__volume-slider') as HTMLElement;

    /** Press a key on the volume slider with the volume at `at`. */
    const press = (key: string, at: number): void => {
      mockApi.getState.mockImplementation((k: string) => (k === 'volume' ? at : 0));
      slider().dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      );
    };

    /** The volume carried by the last volume:change emit. */
    const lastVolume = (): number => {
      const calls = mockApi.emit.mock.calls.filter(([event]) => event === 'volume:change');
      return (calls[calls.length - 1]?.[1] as { volume: number }).volume;
    };

    it('steps down on ArrowLeft and ArrowDown', () => {
      press('ArrowLeft', 0.5);
      expect(lastVolume()).toBeCloseTo(0.45);

      press('ArrowDown', 0.5);
      expect(lastVolume()).toBeCloseTo(0.45);
    });

    it('steps up on ArrowRight and ArrowUp', () => {
      press('ArrowRight', 0.5);
      expect(lastVolume()).toBeCloseTo(0.55);

      press('ArrowUp', 0.5);
      expect(lastVolume()).toBeCloseTo(0.55);
    });

    it('clamps to [0, 1]', () => {
      press('ArrowDown', 0.02);
      expect(lastVolume()).toBe(0);

      press('ArrowUp', 0.98);
      expect(lastVolume()).toBe(1);
    });

    it('jumps to silence and full on Home and End', () => {
      press('Home', 0.5);
      expect(lastVolume()).toBe(0);

      press('End', 0.5);
      expect(lastVolume()).toBe(1);
    });

    it('unmutes on a deliberate change', () => {
      press('ArrowUp', 0.5);

      expect(mockApi.emit).toHaveBeenLastCalledWith('volume:change', {
        volume: expect.any(Number),
        muted: false,
      });
    });
  });
});

describe('visibility controls', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;

  beforeEach(async () => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
    await plugin.init(mockApi);
  });

  afterEach(async () => {
    await plugin.destroy();
  });

  it('hides UI with hide()', () => {
    plugin.hide();

    const element = plugin.getElement();
    expect(element?.classList.contains('scarlett-audio--hidden')).toBe(true);
  });

  it('shows UI with show()', () => {
    plugin.hide();
    plugin.show();

    const element = plugin.getElement();
    expect(element?.classList.contains('scarlett-audio--hidden')).toBe(false);
  });

  it('toggles visibility with toggle()', () => {
    plugin.toggle();
    expect(plugin.getElement()?.classList.contains('scarlett-audio--hidden')).toBe(true);

    plugin.toggle();
    expect(plugin.getElement()?.classList.contains('scarlett-audio--hidden')).toBe(false);
  });
});

describe('theming', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;

  beforeEach(async () => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
    await plugin.init(mockApi);
  });

  afterEach(async () => {
    await plugin.destroy();
  });

  it('applies custom theme on init', async () => {
    await plugin.destroy();

    const customPlugin = createAudioUIPlugin({
      theme: {
        primary: '#ff0000',
        background: '#000000',
      },
    });
    await customPlugin.init(mockApi);

    const styleElement = document.head.querySelector('style');
    expect(styleElement?.textContent).toContain('#ff0000');
    expect(styleElement?.textContent).toContain('#000000');

    await customPlugin.destroy();
  });

  it('updates theme dynamically', () => {
    plugin.setTheme({ primary: '#00ff00' });

    const styleElement = document.head.querySelector('style');
    expect(styleElement?.textContent).toContain('#00ff00');
  });
});

describe('custom class prefix', () => {
  it('uses custom class prefix', async () => {
    const plugin = createAudioUIPlugin({ classPrefix: 'custom-player' });
    const mockApi = createMockApi();
    await plugin.init(mockApi);

    const element = plugin.getElement();
    expect(element?.classList.contains('custom-player')).toBe(true);

    await plugin.destroy();
  });
});

describe('getElement', () => {
  it('returns null before init', () => {
    const plugin = createAudioUIPlugin();
    expect(plugin.getElement()).toBeNull();
  });

  it('returns element after init', async () => {
    const plugin = createAudioUIPlugin();
    const mockApi = createMockApi();
    await plugin.init(mockApi);

    expect(plugin.getElement()).not.toBeNull();

    await plugin.destroy();
  });

  it('returns null after destroy', async () => {
    const plugin = createAudioUIPlugin();
    const mockApi = createMockApi();
    await plugin.init(mockApi);
    await plugin.destroy();

    expect(plugin.getElement()).toBeNull();
  });
});

describe('time formatting', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;
  let stateCallback: (event: { key: string; value: unknown }) => void;

  beforeEach(async () => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
    mockApi.subscribeToState.mockImplementation((cb) => {
      stateCallback = cb;
      return vi.fn();
    });
    await plugin.init(mockApi);
  });

  afterEach(async () => {
    await plugin.destroy();
  });

  it('displays duration in correct format', () => {
    mockApi.getState.mockImplementation((key: string) => {
      if (key === 'duration') return 125; // 2:05
      return 0;
    });

    // Trigger state update
    stateCallback({ key: 'duration', value: 125 });

    const duration = plugin.getElement()?.querySelector('.scarlett-audio__time--duration');
    expect(duration?.textContent).toBe('2:05');
  });

  it('displays hours for long durations', () => {
    mockApi.getState.mockImplementation((key: string) => {
      if (key === 'duration') return 3725; // 1:02:05
      return 0;
    });

    stateCallback({ key: 'duration', value: 3725 });

    const duration = plugin.getElement()?.querySelector('.scarlett-audio__time--duration');
    expect(duration?.textContent).toBe('1:02:05');
  });
});

describe('playlist state updates', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;

  beforeEach(async () => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
    await plugin.init(mockApi);
  });

  afterEach(async () => {
    await plugin.destroy();
  });

  it('updates shuffle button state', () => {
    const mockPlaylist = { getState: vi.fn().mockReturnValue({ shuffle: true, repeat: 'none' }) };
    mockApi.getPlugin.mockReturnValue(mockPlaylist);

    // Trigger UI update by simulating state change
    const stateCallback = mockApi.subscribeToState.mock.calls[0][0];
    stateCallback({ key: 'playing', value: false });

    const shuffleBtn = plugin.getElement()?.querySelector('.scarlett-audio__btn--shuffle');
    expect(shuffleBtn?.classList.contains('scarlett-audio__btn--active')).toBe(true);
  });

  it('updates repeat button state', () => {
    const mockPlaylist = { getState: vi.fn().mockReturnValue({ shuffle: false, repeat: 'all' }) };
    mockApi.getPlugin.mockReturnValue(mockPlaylist);

    const stateCallback = mockApi.subscribeToState.mock.calls[0][0];
    stateCallback({ key: 'playing', value: false });

    const repeatBtn = plugin.getElement()?.querySelector('.scarlett-audio__btn--repeat');
    expect(repeatBtn?.classList.contains('scarlett-audio__btn--active')).toBe(true);
  });
});

describe('artwork', () => {
  const FIRST = 'https://example.com/one.jpg';

  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;
  let state: Record<string, unknown>;

  const img = (): HTMLImageElement =>
    plugin.getElement()?.querySelector('.scarlett-audio__artwork img') as HTMLImageElement;

  /** Mount a plugin whose mocked state is read live from `state`. */
  const mount = async (
    config: Parameters<typeof createAudioUIPlugin>[0] = {},
    poster = '',
  ): Promise<void> => {
    plugin = createAudioUIPlugin(config);
    mockApi = createMockApi();
    state = {
      playing: false,
      currentTime: 0,
      duration: 100,
      volume: 1,
      muted: false,
      title: '',
      poster,
      source: null,
    };
    mockApi.getState.mockImplementation((key: string) => state[key]);
    await plugin.init(mockApi);
  };

  /** Write the poster state and notify the registered state subscriber. */
  const setPoster = (poster: string): void => {
    state.poster = poster;
    mockApi.subscribeToState.mock.calls[0][0]({ key: 'poster', value: poster });
  };

  /** Write the source state and notify the registered state subscriber. */
  const setSource = (source: { src?: string } | null): void => {
    state.source = source;
    mockApi.subscribeToState.mock.calls[0][0]({ key: 'source', value: source });
  };

  afterEach(async () => {
    await plugin.destroy();
  });

  it('drops the previous cover when the poster clears', async () => {
    await mount({}, FIRST);
    expect(img().getAttribute('src')).toBe(FIRST);

    setPoster('');

    expect(img().getAttribute('src')).toBeNull();
    expect(img().hasAttribute('hidden')).toBe(true);
  });

  const SECOND = 'https://example.com/two.jpg';
  const FALLBACK = 'https://example.com/default.jpg';
  const LAYOUTS = ['full', 'compact', 'mini'] as const;

  const placeholder = (): Element | null =>
    plugin.getElement()?.querySelector('.scarlett-audio__artwork-placeholder') ?? null;

  const artistText = (): string | null | undefined =>
    plugin.getElement()?.querySelector('.scarlett-audio__artist')?.textContent;

  /** Invoke the handler the plugin registered for an event. */
  const fire = (event: string, payload?: unknown): void => {
    const call = mockApi.on.mock.calls.find(([name]) => name === event);
    (call?.[1] as (data: unknown) => void)(payload);
  };

  /** Both tick paths: a currentTime state change and a timeupdate event. */
  const tick = (time: number): void => {
    state.currentTime = time;
    mockApi.subscribeToState.mock.calls[0][0]({ key: 'currentTime', value: time });
    fire('playback:timeupdate', { currentTime: time });
  };

  /** The tile shows `url`, with no music icon over it. */
  const expectCover = (url: string): void => {
    expect(img().getAttribute('src')).toBe(url);
    expect(img().hasAttribute('hidden')).toBe(false);
    expect(placeholder()?.hasAttribute('hidden') ?? true).toBe(true);
  };

  /** The tile is empty: no source, and the music icon in the full layout only. */
  const expectEmpty = (layout: string): void => {
    expect(img().getAttribute('src')).toBeNull();
    expect(img().hasAttribute('hidden')).toBe(true);
    if (layout === 'full') {
      expect(placeholder()?.hasAttribute('hidden')).toBe(false);
    } else {
      expect(placeholder()).toBeNull();
    }
  };

  describe.each(LAYOUTS)('%s layout', (layout) => {
    it('mounts empty when there is no poster or default', async () => {
      await mount({ layout });

      expectEmpty(layout);
    });

    it('follows the poster through clear and replacement', async () => {
      await mount({ layout }, FIRST);
      expectCover(FIRST);

      setPoster('');
      expectEmpty(layout);

      setPoster(SECOND);
      expectCover(SECOND);
    });

    it('restores the configured default when the poster clears', async () => {
      await mount({ layout, defaultArtwork: FALLBACK });
      expectCover(FALLBACK);

      setPoster(FIRST);
      expectCover(FIRST);

      setPoster('');
      expectCover(FALLBACK);
    });

    it.each([
      ['absent', undefined],
      ['empty', ''],
    ])('stays empty after a playlist event with %s artwork, across ticks', async (_, artwork) => {
      await mount({ layout }, FIRST);

      setPoster('');
      fire('playlist:change', { track: { title: 'Two', artwork }, index: 1 });
      tick(1);
      tick(2);

      expectEmpty(layout);
    });

    it('does not rewrite an unchanged source on ticks', async () => {
      await mount({ layout }, FIRST);
      const observer = new MutationObserver(() => {});
      observer.observe(img(), { attributes: true, attributeFilter: ['src'] });

      tick(1);
      tick(2);

      expect(observer.takeRecords()).toHaveLength(0);
      observer.disconnect();
    });
  });

  it('ignores playlist event artwork that conflicts with the poster', async () => {
    await mount({}, FIRST);

    setPoster('');
    fire('playlist:change', { track: { title: 'Two', artwork: FIRST }, index: 1 });
    tick(1);
    expectEmpty('full');

    setPoster(SECOND);
    fire('playlist:change', { track: { title: 'Three', artwork: FIRST }, index: 2 });
    expectCover(SECOND);
  });

  it('keeps the media poster on queue-only playlist events', async () => {
    await mount({}, FIRST);

    // Removing the selected entry reports its neighbour without switching media.
    fire('playlist:change', { track: { title: 'Neighbour', artwork: SECOND }, index: 0 });
    expectCover(FIRST);

    // Clearing the queue reports no track.
    fire('playlist:change', { track: null, index: -1 });
    expectCover(FIRST);
  });

  it('updates the artist from playlist events once the source loads', async () => {
    await mount();

    // The track has no src, so any source load commits its artist. Until
    // then the event only stages it.
    fire('playlist:change', { track: { title: 'One', artist: 'First Artist' }, index: 0 });
    expect(artistText()).toBe('-');
    setSource({ src: 'https://example.com/one.mp3' });
    expect(artistText()).toBe('First Artist');

    fire('playlist:change', { track: { title: 'Two' }, index: 1 });
    expect(artistText()).toBe('First Artist');
    setSource({ src: 'https://example.com/two.mp3' });
    expect(artistText()).toBe('-');
  });

  it('renders the empty tile and later covers across layout rebuilds', async () => {
    await mount({}, FIRST);
    setPoster('');

    for (const layout of ['compact', 'mini', 'full'] as const) {
      plugin.setLayout(layout);
      expectEmpty(layout);
    }

    // Updates must reach the rebuilt nodes, not the detached ones.
    plugin.setLayout('compact');
    setPoster(SECOND);
    expectCover(SECOND);

    plugin.setLayout('full');
    expectCover(SECOND);
    setPoster('');
    expectEmpty('full');
  });

  it('restores the default across layout rebuilds', async () => {
    await mount({ defaultArtwork: FALLBACK }, FIRST);
    setPoster('');

    for (const layout of ['compact', 'mini', 'full'] as const) {
      plugin.setLayout(layout);
      expectCover(FALLBACK);
    }
  });

  it('hides empty tile contents even against a host display rule', async () => {
    await mount();

    const css = Array.from(document.head.querySelectorAll('style'))
      .map((style) => style.textContent)
      .join('\n');
    expect(css).toMatch(
      /\.scarlett-audio__artwork img\[hidden\],\s*\.scarlett-audio__artwork-placeholder\[hidden\]\s*\{\s*display: none;/,
    );
  });

  it('renders no tile when artwork is disabled', async () => {
    await mount({ showArtwork: false, defaultArtwork: FALLBACK }, FIRST);

    for (const layout of LAYOUTS) {
      plugin.setLayout(layout);
      setPoster('');
      setPoster(SECOND);

      expect(plugin.getElement()?.querySelector('.scarlett-audio__artwork')).toBeNull();
      expect(plugin.getElement()?.querySelector('img')).toBeNull();
      expect(placeholder()).toBeNull();
    }
  });
});

describe('track metadata deferral', () => {
  const SRC_A = 'https://example.com/a.mp3';
  const SRC_B = 'https://example.com/b.mp3';
  const SRC_C = 'https://example.com/c.mp3';

  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;
  let state: Record<string, unknown>;

  const titleEl = (): HTMLElement | null =>
    plugin.getElement()?.querySelector('.scarlett-audio__title') ?? null;
  const titleText = (): string | null | undefined => titleEl()?.textContent;
  const artistText = (): string | null | undefined =>
    plugin.getElement()?.querySelector('.scarlett-audio__artist')?.textContent;

  /** Mount a plugin whose mocked state is read live from `state`. */
  const mount = async (
    config: Parameters<typeof createAudioUIPlugin>[0] = {},
  ): Promise<void> => {
    plugin = createAudioUIPlugin(config);
    mockApi = createMockApi();
    state = {
      playing: false,
      currentTime: 0,
      duration: 100,
      volume: 1,
      muted: false,
      title: '',
      poster: '',
      source: null,
    };
    mockApi.getState.mockImplementation((key: string) => state[key]);
    await plugin.init(mockApi);
  };

  /** Invoke the handler the plugin registered for an event. */
  const fire = (event: string, payload?: unknown): void => {
    const call = mockApi.on.mock.calls.find(([name]) => name === event);
    (call?.[1] as (data: unknown) => void)(payload);
  };

  /** Write the title state and notify the registered state subscriber. */
  const setTitle = (title: string): void => {
    state.title = title;
    mockApi.subscribeToState.mock.calls[0][0]({ key: 'title', value: title });
  };

  /** Write the source state and notify the registered state subscriber. */
  const setSource = (source: { src?: string } | null): void => {
    state.source = source;
    mockApi.subscribeToState.mock.calls[0][0]({ key: 'source', value: source });
  };

  /** Select a track, write its title, and load its source so the artist commits. */
  const loadTrack = (title: string, artist: string, src: string): void => {
    fire('playlist:change', { track: { title, artist, src }, index: 0 });
    setTitle(title);
    setSource({ src });
  };

  afterEach(async () => {
    await plugin.destroy();
  });

  it('keeps the playing title and artist on queue-only playlist events', async () => {
    await mount();
    loadTrack('Song A', 'Artist A', SRC_A);
    expect(titleText()).toBe('Song A');
    expect(artistText()).toBe('Artist A');

    // Removing the selected entry reports its neighbour without switching media.
    fire('playlist:change', { track: { title: 'Neighbour', artist: 'Neighbour Artist', src: SRC_B }, index: 0 });
    expect(titleText()).toBe('Song A');
    expect(artistText()).toBe('Artist A');

    // Clearing the queue reports no track.
    fire('playlist:change', { track: null, index: -1 });
    expect(titleText()).toBe('Song A');
    expect(artistText()).toBe('Artist A');
  });

  it('commits the artist when the pending track source loads, matching on the base URL', async () => {
    await mount();
    loadTrack('Song A', 'Artist A', SRC_A);
    expect(artistText()).toBe('Artist A');

    // The next track's artist waits until its own source loads.
    fire('playlist:change', { track: { title: 'Song B', artist: 'Artist B', src: SRC_B }, index: 1 });
    expect(artistText()).toBe('Artist A');

    // A signed URL matches the track's plain src up to its query and fragment.
    setSource({ src: `${SRC_B}?token=abc#t=5` });
    expect(artistText()).toBe('Artist B');

    // A track without an artist commits the empty string: '-' again.
    fire('playlist:change', { track: { title: 'Song C', src: SRC_A }, index: 2 });
    setSource({ src: SRC_A });
    expect(artistText()).toBe('-');
  });

  it('preserves the artist on a same-URL refresh and leaves an unrelated pending track', async () => {
    await mount();
    loadTrack('Song A', 'Artist A', SRC_A);

    // A neighbour is selected but its media has not loaded.
    fire('playlist:change', { track: { title: 'Song B', artist: 'Artist B', src: SRC_B }, index: 1 });

    // A token refresh of the still-playing URL: same sourceKey, so the
    // committed artist survives and the neighbour stays uncommitted.
    setSource({ src: `${SRC_A}?token=2` });
    expect(artistText()).toBe('Artist A');

    fire('playlist:change', { track: { title: 'Song C', artist: 'Artist C', src: SRC_C }, index: 2 });
    setSource({ src: `${SRC_A}?token=3` });
    expect(artistText()).toBe('Artist A');
  });

  it('preserves the artist when a same-URL refresh races a src-less pending neighbour', async () => {
    await mount();
    loadTrack('Song A', 'Artist A', SRC_A);

    // A queue-only event stages a neighbour that carries no source of its own.
    fire('playlist:change', { track: { title: 'Neighbour', artist: 'Neighbour Artist' }, index: 0 });
    expect(artistText()).toBe('Artist A');

    // A signed-URL refresh of the still-playing track keeps its committed
    // artist and leaves the src-less neighbour uncommitted, because matching
    // on the base URL alone would wrongly commit it.
    setSource({ src: `${SRC_A}?token=2` });
    expect(artistText()).toBe('Artist A');

    // Loading a genuinely different URL commits the staged neighbour.
    setSource({ src: SRC_B });
    expect(artistText()).toBe('Neighbour Artist');
  });

  it('clears the artist on an unrelated load and on unload', async () => {
    await mount();
    loadTrack('Song A', 'Artist A', SRC_A);

    // Loading a different URL with nothing pending clears the artist.
    setSource({ src: SRC_B });
    expect(artistText()).toBe('-');

    // Reloading the track re-commits it; unload() clears it again.
    loadTrack('Song A', 'Artist A', SRC_A);
    expect(artistText()).toBe('Artist A');
    setSource(null);
    expect(artistText()).toBe('-');
  });

  it('resets the title to the placeholder and drops the marquee when it clears', async () => {
    await mount({ layout: 'mini' });
    loadTrack('Song A', 'Artist A', SRC_A);
    expect(titleText()).toBe('Song A');

    titleEl()?.classList.add('scrolling');
    setTitle('');
    expect(titleText()).toBe('-');
    expect(titleEl()?.classList.contains('scrolling')).toBe(false);
  });

  it('preserves the committed artist and title across layout rebuilds', async () => {
    await mount();
    loadTrack('Song A', 'Artist A', SRC_A);

    plugin.setLayout('compact');
    expect(artistText()).toBe('Artist A');
    expect(titleText()).toBe('Song A');

    plugin.setLayout('full');
    expect(artistText()).toBe('Artist A');
    expect(titleText()).toBe('Song A');
  });
});

describe('icon writes', () => {
  let plugin: IAudioUIPlugin;
  let mockApi: ReturnType<typeof createMockApi>;

  beforeEach(async () => {
    plugin = createAudioUIPlugin();
    mockApi = createMockApi();
    await plugin.init(mockApi);
  });

  afterEach(async () => {
    await plugin.destroy();
  });

  it('does not rewrite an unchanged icon on every currentTime tick', () => {
    const playBtn = plugin.getElement()?.querySelector(
      '.scarlett-audio__btn--play'
    ) as HTMLElement;
    const stateCallback = mockApi.subscribeToState.mock.calls[0][0];

    // Enter the playing state once, then tick the clock 20 times.
    mockApi.getState.mockImplementation((key: string) => {
      if (key === 'playing') return true;
      if (key === 'duration') return 100;
      return 0;
    });
    stateCallback({ key: 'playing', value: true });

    const svg = playBtn.querySelector('svg');
    for (let i = 1; i <= 20; i++) {
      stateCallback({ key: 'currentTime', value: i });
    }

    // Each innerHTML write reparses the SVG and discards the live node, so the
    // node surviving is the proof that only one write happened.
    expect(playBtn.querySelector('svg')).toBe(svg);
  });

  it('still swaps the icon when the state actually changes', () => {
    const playBtn = plugin.getElement()?.querySelector(
      '.scarlett-audio__btn--play'
    ) as HTMLElement;
    const stateCallback = mockApi.subscribeToState.mock.calls[0][0];

    mockApi.getState.mockImplementation((key: string) => (key === 'playing' ? true : 0));
    stateCallback({ key: 'playing', value: true });
    expect(playBtn.getAttribute('aria-label')).toBe('Pause');
    const playing = playBtn.innerHTML;

    mockApi.getState.mockImplementation(() => 0);
    stateCallback({ key: 'playing', value: false });

    expect(playBtn.getAttribute('aria-label')).toBe('Play');
    expect(playBtn.innerHTML).not.toBe(playing);
  });
});
