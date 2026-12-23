/**
 * SettingsMenu Control Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { MockPluginAPI } from '../mock-api';
import { SettingsMenu } from '../../src/controls/SettingsMenu';
import { uiPlugin } from "../../src/index";
import type { QualityLevel, TextTrack } from '@scarlett-player/core';

function createMockApi(overrides: Record<string, unknown> = {}): MockPluginAPI {
  const state: Record<string, unknown> = {
    qualities: [],
    currentQuality: null,
    playbackRate: 1,
    ...overrides,
  };

  const container = document.createElement('div');
  const video = document.createElement('video');
  video.play = vi.fn(() => Promise.resolve());
  video.pause = vi.fn();
  container.appendChild(video);

  return {
    pluginId: 'test',
    container,
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    getState: vi.fn((key: string) => state[key]),
    setState: vi.fn((key: string, value: unknown) => {
      state[key] = value;
    }),
    on: vi.fn(() => vi.fn()),
    off: vi.fn(),
    emit: vi.fn(),
    getPlugin: vi.fn(() => null),
    defineState: vi.fn(),
    onDestroy: vi.fn(),
    subscribeToState: vi.fn(() => vi.fn()),
  };
}

/**
 * Read a picker's radio group, asserting on the way that every choice has an
 * explicit `aria-checked` that agrees with its checkmark class, and that the
 * glyph is hidden from screen readers.
 *
 * @param root - Element containing the open panel
 * @param name - Accessible name of the group
 * @returns The `data-id` of every checked choice
 */
function checkedIds(root: HTMLElement, name: string): (string | null)[] {
  const group = root.querySelector(`[role="group"][aria-label="${name}"]`);
  expect(group).not.toBeNull();
  const radios = Array.from(group!.querySelectorAll('[role="menuitemradio"]'));
  expect(radios.length).toBeGreaterThan(0);
  // Every choice in the panel is a radio inside the group.
  expect(Array.from(root.querySelectorAll('[role="menuitemradio"]'))).toEqual(
    radios,
  );

  for (const radio of radios) {
    const checked = radio.getAttribute("aria-checked");
    expect(["true", "false"]).toContain(checked);
    expect(radio.classList.contains("sp-settings-panel__item--active")).toBe(
      checked === "true",
    );
    expect(
      radio
        .querySelector(".sp-settings-panel__check")
        ?.getAttribute("aria-hidden"),
    ).toBe("true");
  }

  return radios
    .filter((radio) => radio.getAttribute("aria-checked") === "true")
    .map((radio) => radio.getAttribute("data-id"));
}

/**
 * Assert that every plain menu item (rows, Back header, Reset) carries no
 * checked state and sits outside the radio groups.
 *
 * @param root - Element containing the open panel
 */
function expectPlainActions(root: HTMLElement): void {
  const actions = Array.from(root.querySelectorAll('[role="menuitem"]'));
  expect(actions.length).toBeGreaterThan(0);
  for (const action of actions) {
    expect(action.hasAttribute("aria-checked")).toBe(false);
    expect(action.closest('[role="group"]')).toBeNull();
  }
}

/** @returns A promise resolving after the menu's scheduled first-row focus. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/**
 * Walk an attached, open sub-panel with the arrows and Tab/Shift+Tab, from the
 * scheduled first-row focus, through a full wrap in both directions.
 *
 * @param root - Element containing the open panel
 * @param labels - Text of each focusable item, in order
 */
function expectWrappingOrder(root: HTMLElement, labels: string[]): void {
  const focused = (): string | null | undefined => {
    expect(root.contains(document.activeElement)).toBe(true);
    return document.activeElement?.textContent;
  };
  expect(focused()).toBe(labels[0]);

  const keys: [KeyboardEventInit, 1 | -1][] = [
    [{ key: "ArrowDown" }, 1],
    [{ key: "ArrowUp" }, -1],
    [{ key: "Tab" }, 1],
    [{ key: "Tab", shiftKey: true }, -1],
  ];
  for (const [init, step] of keys) {
    let index = 0;
    for (let i = 0; i < labels.length; i++) {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", {
          ...init,
          bubbles: true,
          cancelable: true,
        }),
      );
      index = (index + step + labels.length) % labels.length;
      expect(focused()).toBe(labels[index]);
    }
  }
}

const MOCK_TRACKS: TextTrack[] = [
  { id: 'en', label: 'English', language: 'en', kind: 'subtitles', active: false },
  { id: 'es', label: 'Spanish', language: 'es', kind: 'subtitles', active: false },
];

const MOCK_QUALITIES: QualityLevel[] = [
  { id: '360p', label: '360p', width: 640, height: 360, bitrate: 800000, active: false },
  { id: '720p', label: '720p', width: 1280, height: 720, bitrate: 2500000, active: false },
  { id: '1080p', label: '1080p', width: 1920, height: 1080, bitrate: 5000000, active: false },
];

describe('SettingsMenu', () => {
  let api: ReturnType<typeof createMockApi>;
  let menu: SettingsMenu;

  beforeEach(() => {
    api = createMockApi();
    menu = new SettingsMenu(api);
  });

  afterEach(() => {
    menu.destroy();
  });

  // --- Rendering ---
  it('should render a div element with correct class', () => {
    const el = menu.render();
    expect(el.tagName).toBe('DIV');
    expect(el.classList.contains('sp-settings')).toBe(true);
  });

  it('should contain a gear button', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn');
    expect(btn).toBeTruthy();
    expect(btn?.getAttribute('aria-label')).toBe('Settings');
    expect(btn?.getAttribute('aria-haspopup')).toBe('true');
    expect(btn?.getAttribute('aria-expanded')).toBe('false');
  });

  it('should contain a hidden panel', () => {
    const el = menu.render();
    const panel = el.querySelector('.sp-settings-panel');
    expect(panel).toBeTruthy();
    expect(panel?.getAttribute('role')).toBe('menu');
    expect(panel?.classList.contains('sp-settings-panel--open')).toBe(false);
  });

  // --- Open / Close ---
  it('should open menu when gear button is clicked', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();
    expect(menu.isMenuOpen()).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
  });

  it('should close menu when gear button is clicked again', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click(); // open
    btn.click(); // close
    expect(menu.isMenuOpen()).toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  it('should close menu on outside click', () => {
    menu.render();
    const btn = menu.render().querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click(); // open
    expect(menu.isMenuOpen()).toBe(true);

    // Simulate outside click
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(menu.isMenuOpen()).toBe(false);
  });

  // --- Main Panel ---
  it('should show Speed row on main panel', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();
    expect(menu.getPanel()).toBe('main');

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    // No quality levels, so only Speed row
    expect(rows.length).toBe(1);
    const labels = Array.from(rows).map(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent
    );
    expect(labels).toContain('Speed');
  });

  it('should show Quality row when quality levels exist', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    expect(rows.length).toBe(2);
    const labels = Array.from(rows).map(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent
    );
    expect(labels).toContain('Quality');
    expect(labels).toContain('Speed');
  });

  it('should display current speed value in main panel', () => {
    api = createMockApi({ playbackRate: 1.5 });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const speedRow = Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    );
    const value = speedRow?.querySelector('.sp-settings-panel__value');
    expect(value?.textContent).toContain('1.5x');
  });

  it('should display "Normal" for 1x speed in main panel', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const speedRow = Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    );
    const value = speedRow?.querySelector('.sp-settings-panel__value');
    expect(value?.textContent).toContain('Normal');
  });

  it('should display current quality label in main panel', () => {
    api = createMockApi({
      qualities: MOCK_QUALITIES,
      currentQuality: { id: '720p', label: '720p' },
    });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const qualityRow = Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    );
    const value = qualityRow?.querySelector('.sp-settings-panel__value');
    expect(value?.textContent).toContain('720p');
  });

  // --- Quality Sub-Panel ---
  it('should navigate to quality panel when Quality row is clicked', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const qualityRow = Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement;
    qualityRow.click();

    expect(menu.getPanel()).toBe('quality');
  });

  it('should show Auto option and quality levels sorted by height descending', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    // Navigate to quality panel
    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const qualityRow = Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement;
    qualityRow.click();

    const items = el.querySelectorAll('.sp-settings-panel__item');
    const labels = Array.from(items).map((i) => i.querySelector('span')?.textContent);
    // Auto first, then sorted descending: 1080p, 720p, 360p
    expect(labels).toEqual(['Auto', '1080p', '720p', '360p']);
  });

  it('should mark Auto as active when no quality is selected', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES, currentQuality: null });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();

    const autoItem = el.querySelector('.sp-settings-panel__item[data-id="auto"]');
    expect(autoItem?.classList.contains('sp-settings-panel__item--active')).toBe(true);
  });

  it('should emit quality:select when a quality is chosen', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    // Navigate to quality
    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();

    // Select 720p
    const items = el.querySelectorAll('.sp-settings-panel__item');
    const item720 = Array.from(items).find(
      (i) => i.getAttribute('data-id') === '720p'
    ) as HTMLElement;
    item720.click();

    expect(api.emit).toHaveBeenCalledWith('quality:select', {
      quality: '720p',
      auto: false,
    });
    expect(menu.isMenuOpen()).toBe(false);
  });

  it('should emit quality:select with auto flag when Auto is chosen', () => {
    api = createMockApi({
      qualities: MOCK_QUALITIES,
      currentQuality: { id: '720p', label: '720p' },
    });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();

    const autoItem = el.querySelector('.sp-settings-panel__item[data-id="auto"]') as HTMLElement;
    autoItem.click();

    expect(api.emit).toHaveBeenCalledWith('quality:select', {
      quality: 'auto',
      auto: true,
    });
  });

  // --- Speed Sub-Panel ---
  it('should navigate to speed panel when Speed row is clicked', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const speedRow = Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement;
    speedRow.click();

    expect(menu.getPanel()).toBe('speed');
  });

  it('should show all speed options', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();

    const items = el.querySelectorAll('.sp-settings-panel__item');
    const labels = Array.from(items).map((i) => i.querySelector('span')?.textContent);
    expect(labels).toEqual(['0.5x', '0.75x', 'Normal', '1.25x', '1.5x', '2x']);
  });

  it('should mark Normal as active at default speed', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();

    const normalItem = el.querySelector('.sp-settings-panel__item[data-id="1"]');
    expect(normalItem?.classList.contains('sp-settings-panel__item--active')).toBe(true);
  });

  it('should apply playback rate when speed option is clicked', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();

    // Select 2x
    const items = el.querySelectorAll('.sp-settings-panel__item');
    const item2x = Array.from(items).find(
      (i) => i.getAttribute('data-id') === '2'
    ) as HTMLElement;
    item2x.click();

    expect(api.emit).toHaveBeenCalledWith('playback:ratechange', { rate: 2 });

    const video = api.container.querySelector('video') as HTMLVideoElement;
    expect(video.playbackRate).toBe(2);
    expect(menu.isMenuOpen()).toBe(false);
  });

  // --- Navigation (back button) ---
  it('should go back to main panel when sub-panel header is clicked', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    // Go to quality
    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();
    expect(menu.getPanel()).toBe('quality');

    // Click back header
    const header = el.querySelector('.sp-settings-panel__header') as HTMLElement;
    header.click();
    expect(menu.getPanel()).toBe('main');
  });

  // --- Keyboard Navigation ---
  it('should close menu on Escape key from main panel', () => {
    menu.render();
    const btn = menu.render().querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();
    expect(menu.isMenuOpen()).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(menu.isMenuOpen()).toBe(false);
  });

  it('should go back to main panel on Escape from sub-panel', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    // Navigate to speed
    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();
    expect(menu.getPanel()).toBe('speed');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(menu.getPanel()).toBe('main');
    expect(menu.isMenuOpen()).toBe(true); // still open, just went back
  });

  it('should activate row on Enter key', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const row = el.querySelector('.sp-settings-panel__row') as HTMLElement;
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    // Should have navigated to the speed panel (only row without quality data)
    expect(menu.getPanel()).toBe('speed');
  });

  it('should activate row on Space key', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const row = el.querySelector('.sp-settings-panel__row') as HTMLElement;
    row.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(menu.getPanel()).toBe('speed');
  });

  // --- ARIA Attributes ---
  it('should have proper ARIA attributes on menu rows', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    rows.forEach((row) => {
      expect(row.getAttribute('role')).toBe('menuitem');
      expect(row.getAttribute('tabindex')).toBe('0');
      expect(row.getAttribute('aria-haspopup')).toBe('true');
    });
  });

  it('should have proper ARIA attributes on menu items', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    // Go to speed panel
    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();

    const group = el.querySelector('[role="group"][aria-label="Speed"]');
    expect(group).not.toBeNull();
    const radios = Array.from(
      group!.querySelectorAll('[role="menuitemradio"]'),
    );
    expect(radios).toHaveLength(6);
    radios.forEach((item) => {
      expect(item.getAttribute("tabindex")).toBe("0");
    });
    expect(
      radios.map((item) => [
        item.getAttribute("data-id"),
        item.getAttribute("aria-checked"),
      ]),
    ).toEqual([
      ["0.5", "false"],
      ["0.75", "false"],
      ["1", "true"],
      ["1.25", "false"],
      ["1.5", "false"],
      ["2", "false"],
    ]);
  });

  // --- Update ---
  it('should update active states on quality change', () => {
    api = createMockApi({
      qualities: MOCK_QUALITIES,
      currentQuality: { id: '720p', label: '720p' },
    });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    // Go to quality panel
    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();

    // Verify 720p is active
    const item720 = el.querySelector('.sp-settings-panel__item[data-id="720p"]');
    expect(item720?.classList.contains('sp-settings-panel__item--active')).toBe(true);

    // Simulate quality change to 1080p
    (api.getState as any).mockImplementation((key: string) => {
      if (key === 'currentQuality') return { id: '1080p', label: '1080p' };
      if (key === 'qualities') return MOCK_QUALITIES;
      if (key === 'playbackRate') return 1;
      return undefined;
    });
    menu.update();

    const item1080 = el.querySelector('.sp-settings-panel__item[data-id="1080p"]');
    expect(item1080?.classList.contains('sp-settings-panel__item--active')).toBe(true);
    expect(
      el.querySelector('.sp-settings-panel__item[data-id="720p"]')?.classList.contains(
        'sp-settings-panel__item--active'
      )
    ).toBe(false);
  });

  it('should update active states on speed change', () => {
    api = createMockApi({ playbackRate: 1 });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    // Go to speed panel
    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();

    // Verify Normal is active
    const normalItem = el.querySelector('.sp-settings-panel__item[data-id="1"]');
    expect(normalItem?.classList.contains('sp-settings-panel__item--active')).toBe(true);

    // Simulate speed change
    (api.getState as any).mockImplementation((key: string) => {
      if (key === 'playbackRate') return 1.5;
      return undefined;
    });
    menu.update();

    const item15 = el.querySelector('.sp-settings-panel__item[data-id="1.5"]');
    expect(item15?.classList.contains('sp-settings-panel__item--active')).toBe(true);
    expect(
      el.querySelector('.sp-settings-panel__item[data-id="1"]')?.classList.contains(
        'sp-settings-panel__item--active'
      )
    ).toBe(false);
  });

  // --- Captions Sub-Panel ---
  it('should show Captions row when text tracks are available', () => {
    api = createMockApi({ textTracks: MOCK_TRACKS });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const labels = Array.from(rows).map(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent
    );
    expect(labels).toContain('Captions');
  });

  it('should not show Captions row when no text tracks', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const labels = Array.from(rows).map(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent
    );
    expect(labels).not.toContain('Captions');
  });

  it('should display "Off" when no caption track is active', () => {
    api = createMockApi({ textTracks: MOCK_TRACKS, currentTextTrack: null });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const captionsRow = Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Captions'
    );
    const value = captionsRow?.querySelector('.sp-settings-panel__value');
    expect(value?.textContent).toContain('Off');
  });

  it('should display active track label in Captions row', () => {
    api = createMockApi({
      textTracks: MOCK_TRACKS,
      currentTextTrack: MOCK_TRACKS[0],
    });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const captionsRow = Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Captions'
    );
    const value = captionsRow?.querySelector('.sp-settings-panel__value');
    expect(value?.textContent).toContain('English');
  });

  it('should navigate to captions panel and show Off + track options', () => {
    api = createMockApi({ textTracks: MOCK_TRACKS });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Captions'
    ) as HTMLElement).click();

    expect(menu.getPanel()).toBe('captions');

    const items = el.querySelectorAll('.sp-settings-panel__item');
    const labels = Array.from(items).map((i) => i.querySelector('span')?.textContent);
    expect(labels).toEqual(['Off', 'English', 'Spanish']);
  });

  it('should emit track:text when selecting a caption track', () => {
    api = createMockApi({ textTracks: MOCK_TRACKS });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Captions'
    ) as HTMLElement).click();

    const items = el.querySelectorAll('.sp-settings-panel__item');
    const spanishItem = Array.from(items).find(
      (i) => i.getAttribute('data-id') === 'es'
    ) as HTMLElement;
    spanishItem.click();

    expect(api.emit).toHaveBeenCalledWith('track:text', { trackId: 'es' });
    expect(menu.isMenuOpen()).toBe(false);
  });

  it('should emit track:text with null when selecting Off', () => {
    api = createMockApi({
      textTracks: MOCK_TRACKS,
      currentTextTrack: MOCK_TRACKS[0],
    });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Captions'
    ) as HTMLElement).click();

    const offItem = el.querySelector('.sp-settings-panel__item[data-id="off"]') as HTMLElement;
    offItem.click();

    expect(api.emit).toHaveBeenCalledWith('track:text', { trackId: null });
  });

  // --- Cleanup ---
  it('should remove event listeners on destroy', () => {
    const el = menu.render();
    document.body.appendChild(el);

    const removeClickSpy = vi.spyOn(document, 'removeEventListener');
    menu.destroy();

    expect(removeClickSpy).toHaveBeenCalledWith('click', expect.any(Function));
    expect(removeClickSpy).toHaveBeenCalledWith('keydown', expect.any(Function));

    removeClickSpy.mockRestore();
  });

  it('should remove element on destroy', () => {
    const el = menu.render();
    document.body.appendChild(el);
    expect(document.body.contains(el)).toBe(true);

    menu.destroy();
    expect(document.body.contains(el)).toBe(false);
  });

  // --- Keyboard Navigation on Items ---

  it('should activate quality item on Enter key', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    // Navigate to quality panel
    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();

    // Select 720p via Enter key
    const items = el.querySelectorAll('.sp-settings-panel__item');
    const item720 = Array.from(items).find(
      (i) => i.getAttribute('data-id') === '720p'
    ) as HTMLElement;
    item720.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(api.emit).toHaveBeenCalledWith('quality:select', {
      quality: '720p',
      auto: false,
    });
  });

  it('should activate quality item on Space key', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();

    const items = el.querySelectorAll('.sp-settings-panel__item');
    const item360 = Array.from(items).find(
      (i) => i.getAttribute('data-id') === '360p'
    ) as HTMLElement;
    item360.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));

    expect(api.emit).toHaveBeenCalledWith('quality:select', {
      quality: '360p',
      auto: false,
    });
  });

  it('should activate speed item on Enter key', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();

    const items = el.querySelectorAll('.sp-settings-panel__item');
    const item05 = Array.from(items).find(
      (i) => i.getAttribute('data-id') === '0.5'
    ) as HTMLElement;
    item05.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(api.emit).toHaveBeenCalledWith('playback:ratechange', { rate: 0.5 });
  });

  it('should go back from sub-panel header on Enter key', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();
    expect(menu.getPanel()).toBe('quality');

    const header = el.querySelector('.sp-settings-panel__header') as HTMLElement;
    header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(menu.getPanel()).toBe('main');
  });

  it('should go back from sub-panel header on Space key', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();
    expect(menu.getPanel()).toBe('speed');

    const header = el.querySelector('.sp-settings-panel__header') as HTMLElement;
    header.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(menu.getPanel()).toBe('main');
  });

  // --- Edge Cases ---

  it('should close menu when selecting quality (not stay open)', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();

    const autoItem = el.querySelector('.sp-settings-panel__item[data-id="auto"]') as HTMLElement;
    autoItem.click();

    expect(menu.isMenuOpen()).toBe(false);
    expect(menu.getPanel()).toBe('main');
  });

  it('should close menu when selecting speed (not stay open)', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();

    const normalItem = el.querySelector('.sp-settings-panel__item[data-id="1"]') as HTMLElement;
    normalItem.click();

    expect(menu.isMenuOpen()).toBe(false);
  });

  it('should open to main panel each time after being closed and reopened', () => {
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;

    // Open and navigate to speed
    btn.click();
    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();
    expect(menu.getPanel()).toBe('speed');

    // Close
    btn.click();
    expect(menu.isMenuOpen()).toBe(false);

    // Reopen - should be at main panel
    btn.click();
    expect(menu.isMenuOpen()).toBe(true);
    expect(menu.getPanel()).toBe('main');
  });

  it('should handle empty qualities array gracefully', () => {
    api = createMockApi({ qualities: [] });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    // Only Speed row, no Quality
    expect(rows.length).toBe(1);
    const labels = Array.from(rows).map(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent
    );
    expect(labels).not.toContain('Quality');
  });

  it('should handle both qualities and text tracks together', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES, textTracks: MOCK_TRACKS });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const labels = Array.from(rows).map(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent
    );
    expect(labels).toContain('Quality');
    expect(labels).toContain('Captions');
    expect(labels).toContain('Speed');
    expect(rows.length).toBe(3);
  });

  it('should update captions active states when panel is open', () => {
    api = createMockApi({
      textTracks: MOCK_TRACKS,
      currentTextTrack: MOCK_TRACKS[0], // English
    });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    // Navigate to captions
    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Captions'
    ) as HTMLElement).click();

    // Verify English is active
    const enItem = el.querySelector('.sp-settings-panel__item[data-id="en"]');
    expect(enItem?.classList.contains('sp-settings-panel__item--active')).toBe(true);

    // Simulate track change to Spanish
    (api.getState as any).mockImplementation((key: string) => {
      if (key === 'currentTextTrack') return MOCK_TRACKS[1]; // Spanish
      if (key === 'textTracks') return MOCK_TRACKS;
      if (key === 'playbackRate') return 1;
      if (key === 'qualities') return [];
      return undefined;
    });
    menu.update();

    const esItem = el.querySelector('.sp-settings-panel__item[data-id="es"]');
    expect(esItem?.classList.contains('sp-settings-panel__item--active')).toBe(true);
    expect(
      el.querySelector('.sp-settings-panel__item[data-id="en"]')?.classList.contains(
        'sp-settings-panel__item--active'
      )
    ).toBe(false);
  });

  it('should not update active states when menu is closed', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    menu.render();

    // Menu is closed, update should not throw
    expect(() => menu.update()).not.toThrow();
  });

  it('should stop click propagation inside the panel', () => {
    const el = menu.render();
    document.body.appendChild(el);
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();
    expect(menu.isMenuOpen()).toBe(true);

    // Click inside the panel should not close the menu
    const panel = el.querySelector('.sp-settings-panel') as HTMLElement;
    panel.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    // Menu should still be open (click stopped propagation)
    expect(menu.isMenuOpen()).toBe(true);

    document.body.removeChild(el);
  });

  // --- Sub-panel header accessibility ---

  it('should have correct ARIA attributes on sub-panel header', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();

    const header = el.querySelector('.sp-settings-panel__header') as HTMLElement;
    expect(header.getAttribute('role')).toBe('menuitem');
    expect(header.getAttribute('tabindex')).toBe('0');
  });

  // --- Cleanup after outside click ---

  it('should not respond to outside clicks after destroy', () => {
    const el = menu.render();
    document.body.appendChild(el);
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();
    expect(menu.isMenuOpen()).toBe(true);

    menu.destroy();

    // Outside click after destroy should not throw
    expect(() => {
      document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }).not.toThrow();
  });

  it('should not respond to Escape key after destroy', () => {
    menu.render();
    const btn = menu.render().querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    menu.destroy();

    expect(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    }).not.toThrow();
  });

  // --- Mark active quality when matching ---

  it('should mark correct quality as active when currentQuality matches', () => {
    api = createMockApi({
      qualities: MOCK_QUALITIES,
      currentQuality: { id: '360p', label: '360p' },
    });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    (Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Quality'
    ) as HTMLElement).click();

    const item360 = el.querySelector('.sp-settings-panel__item[data-id="360p"]');
    expect(item360?.classList.contains('sp-settings-panel__item--active')).toBe(true);

    const autoItem = el.querySelector('.sp-settings-panel__item[data-id="auto"]');
    expect(autoItem?.classList.contains('sp-settings-panel__item--active')).toBe(false);
  });

  // --- Speed display edge cases ---

  it('should display "0.5x" for 0.5 speed in main panel', () => {
    api = createMockApi({ playbackRate: 0.5 });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const speedRow = Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    );
    const value = speedRow?.querySelector('.sp-settings-panel__value');
    expect(value?.textContent).toContain('0.5x');
  });

  it('should display "2x" for 2x speed in main panel', () => {
    api = createMockApi({ playbackRate: 2 });
    menu.destroy();
    menu = new SettingsMenu(api);
    const el = menu.render();
    const btn = el.querySelector('.sp-settings__btn') as HTMLButtonElement;
    btn.click();

    const rows = el.querySelectorAll('.sp-settings-panel__row');
    const speedRow = Array.from(rows).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    );
    const value = speedRow?.querySelector('.sp-settings-panel__value');
    expect(value?.textContent).toContain('2x');
  });
});

describe('SettingsMenu - focus restoration', () => {
  let api: ReturnType<typeof createMockApi>;
  let menu: SettingsMenu;
  let el: HTMLElement;

  const gear = (): HTMLButtonElement => el.querySelector('.sp-settings__btn') as HTMLButtonElement;

  beforeEach(() => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu = new SettingsMenu(api);
    el = menu.render();
    // Attached: focus() is a no-op on a detached element.
    document.body.appendChild(el);
  });

  afterEach(() => {
    menu.destroy();
    el.remove();
  });

  it('returns focus to the gear button after choosing an option', () => {
    gear().click();
    expect(menu.isMenuOpen()).toBe(true);

    const speedRow = Array.from(el.querySelectorAll<HTMLElement>('.sp-settings-panel__row')).find(
      (row) => row.textContent?.includes('Speed')
    );
    speedRow?.click();

    const normal = Array.from(
      el.querySelectorAll<HTMLElement>('.sp-settings-panel__item')
    ).find((item) => item.getAttribute('data-id') === '1');
    normal?.click();

    expect(menu.isMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(gear());
  });

  it('returns focus to the gear button on Escape', () => {
    gear().click();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(menu.isMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(gear());
  });

  it('does not steal focus when the viewer clicks elsewhere', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);

    gear().click();
    outside.focus();
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(menu.isMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(outside);

    outside.remove();
  });

  it('does not move focus when it was already closed', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();

    menu.close();

    expect(document.activeElement).toBe(outside);

    outside.remove();
  });
});

describe('SettingsMenu - audio tracks', () => {
  const MOCK_AUDIO = [
    { id: 'audio-0', label: 'English', language: 'en', active: true },
    { id: 'audio-1', label: 'Director Commentary', language: 'en', active: false },
  ];

  const rows = (el: HTMLElement): string[] =>
    Array.from(el.querySelectorAll('.sp-settings-panel__label')).map(
      (label) => label.textContent ?? ''
    );

  it('offers no Audio row when the stream has one rendition', () => {
    const api = createMockApi({
      audioTracks: [MOCK_AUDIO[0]],
      currentAudioTrack: MOCK_AUDIO[0],
    });
    const menu = new SettingsMenu(api);
    const el = menu.render();
    el.querySelector<HTMLButtonElement>('.sp-settings__btn')?.click();

    expect(rows(el)).not.toContain('Audio');

    menu.destroy();
  });

  it('offers an Audio row showing the active rendition', () => {
    const api = createMockApi({
      audioTracks: MOCK_AUDIO,
      currentAudioTrack: MOCK_AUDIO[0],
    });
    const menu = new SettingsMenu(api);
    const el = menu.render();
    el.querySelector<HTMLButtonElement>('.sp-settings__btn')?.click();

    expect(rows(el)).toContain('Audio');
    expect(el.textContent).toContain('English');

    menu.destroy();
  });

  it('emits track:audio for the chosen rendition and closes', () => {
    const api = createMockApi({
      audioTracks: MOCK_AUDIO,
      currentAudioTrack: MOCK_AUDIO[0],
    });
    const menu = new SettingsMenu(api);
    const el = menu.render();
    el.querySelector<HTMLButtonElement>('.sp-settings__btn')?.click();

    const audioRow = Array.from(el.querySelectorAll<HTMLElement>('.sp-settings-panel__row')).find(
      (row) => row.textContent?.startsWith('Audio')
    );
    audioRow?.click();

    const items = Array.from(el.querySelectorAll<HTMLElement>('.sp-settings-panel__item'));
    expect(items.map((item) => item.getAttribute('data-id'))).toEqual(['audio-0', 'audio-1']);
    expect(items[0].classList.contains('sp-settings-panel__item--active')).toBe(true);

    items[1].click();

    expect(api.emit).toHaveBeenCalledWith('track:audio', { trackId: 'audio-1' });
    expect(menu.isMenuOpen()).toBe(false);

    menu.destroy();
  });
});

// --- Speed on live streams (HEI-SCARLETT-19) ---
//
// A live stream with no DVR window (`live: true`, `seekableRange: null`) has
// nothing to play faster or slower against: the edge is the only position. The
// Speed row is withdrawn there and stays on VOD and on live with DVR.
describe('SettingsMenu speed on live streams', () => {
  let api: MockPluginAPI;
  let menu: SettingsMenu;

  const openRowLabels = (m: SettingsMenu): string[] => {
    const el = m.render();
    el.querySelector<HTMLButtonElement>('.sp-settings__btn')?.click();
    return Array.from(el.querySelectorAll('.sp-settings-panel__row')).map(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent ?? ''
    );
  };

  afterEach(() => {
    menu.destroy();
  });

  it('omits the Speed row on a live stream without a DVR window', () => {
    api = createMockApi({ live: true, seekableRange: null, qualities: MOCK_QUALITIES });
    menu = new SettingsMenu(api);
    menu.update();

    expect(openRowLabels(menu)).toEqual(['Quality']);
  });

  it('keeps the Speed row on a live stream with a DVR window', () => {
    api = createMockApi({ live: true, seekableRange: { start: 0, end: 600 } });
    menu = new SettingsMenu(api);
    menu.update();

    expect(openRowLabels(menu)).toEqual(['Speed']);
  });

  it('keeps the Speed row on VOD', () => {
    api = createMockApi({ live: false, seekableRange: null });
    menu = new SettingsMenu(api);
    menu.update();

    expect(openRowLabels(menu)).toEqual(['Speed']);
  });

  it('hides the gear when a live-only stream leaves the menu with nothing in it', () => {
    api = createMockApi({ live: true, seekableRange: null });
    menu = new SettingsMenu(api);
    menu.update();

    expect(menu.render().style.display).toBe('none');
  });

  it('brings the gear back when the stream turns out to have a DVR window', () => {
    api = createMockApi({ live: true, seekableRange: null });
    menu = new SettingsMenu(api);
    menu.update();
    expect(menu.render().style.display).toBe('none');

    api.setState('seekableRange', { start: 0, end: 600 });
    menu.update();

    expect(menu.render().style.display).toBe('');
    expect(openRowLabels(menu)).toEqual(['Speed']);
  });

  it('withdraws Speed when live state arrives after load, with the menu open', () => {
    // Before the manifest: no live flag yet, so this looks like VOD
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu = new SettingsMenu(api);
    menu.update();
    expect(openRowLabels(menu)).toEqual(['Quality', 'Speed']);

    api.setState('live', true);
    api.setState('seekableRange', null);
    menu.update();

    const labels = Array.from(menu.render().querySelectorAll('.sp-settings-panel__row')).map(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent
    );
    expect(labels).toEqual(['Quality']);
    expect(menu.isMenuOpen()).toBe(true);
  });

  it('leaves the Speed sub-panel for the main panel when speed is withdrawn', () => {
    api = createMockApi({ qualities: MOCK_QUALITIES });
    menu = new SettingsMenu(api);
    menu.update();
    const el = menu.render();
    el.querySelector<HTMLButtonElement>('.sp-settings__btn')?.click();
    (Array.from(el.querySelectorAll<HTMLElement>('.sp-settings-panel__row')).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === 'Speed'
    ) as HTMLElement).click();
    expect(menu.getPanel()).toBe('speed');

    api.setState('live', true);
    api.setState('seekableRange', null);
    menu.update();

    expect(menu.getPanel()).toBe('main');
    expect(el.querySelectorAll('.sp-settings-panel__item').length).toBe(0);
  });

  it('closes an open menu that a live-only stream leaves empty', () => {
    api = createMockApi();
    menu = new SettingsMenu(api);
    menu.update();
    menu.render().querySelector<HTMLButtonElement>('.sp-settings__btn')?.click();
    expect(menu.isMenuOpen()).toBe(true);

    api.setState('live', true);
    api.setState('seekableRange', null);
    menu.update();

    expect(menu.isMenuOpen()).toBe(false);
    expect(menu.render().style.display).toBe('none');
  });

  it('closes an open menu when its last row goes while Speed is already withdrawn', () => {
    api = createMockApi({
      live: true,
      seekableRange: null,
      textTracks: [{ id: 'en', label: 'English', language: 'en', kind: 'subtitles' }],
    });
    menu = new SettingsMenu(api);
    menu.update();
    expect(openRowLabels(menu)).toEqual(['Captions']);
    expect(menu.isMenuOpen()).toBe(true);

    // Speed availability does not change here; only the last other row goes.
    api.setState('textTracks', []);
    menu.update();

    expect(menu.isMenuOpen()).toBe(false);
    expect(menu.render().style.display).toBe('none');

    // A closed menu must not trap Tab on the document.
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
  });

  it('resets a non-1 rate to 1 when speed is withdrawn', () => {
    api = createMockApi({ playbackRate: 1.5 });
    const video = api.container.querySelector('video') as HTMLVideoElement;
    video.playbackRate = 1.5;
    menu = new SettingsMenu(api);
    menu.update();
    expect(api.emit).not.toHaveBeenCalledWith('playback:ratechange', expect.anything());

    api.setState('live', true);
    api.setState('seekableRange', null);
    menu.update();

    expect(api.emit).toHaveBeenCalledWith('playback:ratechange', { rate: 1 });
    expect(video.playbackRate).toBe(1);
  });

  it('resets a rate the provider never reported to state', () => {
    // WHEP does not mirror `ratechange` into state, so the element is the
    // source of truth: state still says 1 while the element plays at 2x.
    api = createMockApi({ live: true, seekableRange: null, playbackRate: 1 });
    const video = api.container.querySelector('video') as HTMLVideoElement;
    video.playbackRate = 2;
    menu = new SettingsMenu(api);
    menu.update();

    expect(api.emit).toHaveBeenCalledWith('playback:ratechange', { rate: 1 });
    expect(video.playbackRate).toBe(1);
  });

  it('restores the rate when the DVR window arrives after live (native HLS)', () => {
    // Native HLS sets `live` on durationchange and `seekableRange` only on
    // the next timeupdate; a render in that gap must not lose the rate.
    api = createMockApi({ playbackRate: 1.5, source: { src: 'https://x/live.m3u8', type: 'hls' } });
    const video = api.container.querySelector('video') as HTMLVideoElement;
    video.playbackRate = 1.5;
    menu = new SettingsMenu(api);
    menu.update();

    api.setState('live', true);
    api.setState('seekableRange', null);
    menu.update();
    expect(video.playbackRate).toBe(1);

    api.setState('seekableRange', { start: 0, end: 600 });
    menu.update();

    expect(api.emit).toHaveBeenLastCalledWith('playback:ratechange', { rate: 1.5 });
    expect(video.playbackRate).toBe(1.5);
  });

  it('does not carry a withdrawn rate over to another source', () => {
    api = createMockApi({
      live: true,
      seekableRange: null,
      source: { src: 'https://x/a/whep', type: 'whep' },
    });
    const video = api.container.querySelector('video') as HTMLVideoElement;
    video.playbackRate = 2;
    menu = new SettingsMenu(api);
    menu.update();
    expect(video.playbackRate).toBe(1);

    api.setState('source', { src: 'https://x/vod.m3u8', type: 'hls' });
    api.setState('live', false);
    menu.update();

    expect(video.playbackRate).toBe(1);
    expect(api.emit).not.toHaveBeenCalledWith('playback:ratechange', { rate: 2 });
  });

  it('does not touch the rate on a live stream with DVR', () => {
    api = createMockApi({ live: true, seekableRange: { start: 0, end: 600 }, playbackRate: 1.5 });
    const video = api.container.querySelector('video') as HTMLVideoElement;
    video.playbackRate = 1.5;
    menu = new SettingsMenu(api);
    menu.update();

    expect(api.emit).not.toHaveBeenCalledWith('playback:ratechange', expect.anything());
    expect(video.playbackRate).toBe(1.5);
  });

  it('does not re-emit once the rate is already 1', () => {
    api = createMockApi({ live: true, seekableRange: null });
    menu = new SettingsMenu(api);
    menu.update();
    menu.update();

    expect(api.emit).not.toHaveBeenCalledWith('playback:ratechange', expect.anything());
  });
});

// --- Speed needs a real DVR window (decision #254) ---
//
// A short sliding window (a few segments) is not a DVR window. On live, Speed
// is offered once the seekable range reaches 90 s and withdrawn when it drops
// below 60 s, per source, so a window hovering near one threshold never makes
// the row (or the remembered rate) flap.
describe('SettingsMenu speed needs a 60 s DVR window', () => {
  let api: MockPluginAPI;
  let menu: SettingsMenu;

  const openRowLabels = (m: SettingsMenu): string[] => {
    const el = m.render();
    el.querySelector<HTMLButtonElement>('.sp-settings__btn')?.click();
    return Array.from(el.querySelectorAll('.sp-settings-panel__row')).map(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent ?? ''
    );
  };

  /** Speed row present on the main panel, without leaving the menu open. */
  const speedShown = (m: SettingsMenu): boolean => {
    const labels = openRowLabels(m);
    m.close(false);
    return labels.includes('Speed');
  };

  /** Set a live window of `length` seconds ending at `end` and re-render. */
  const setWindow = (length: number, end = 1000): void => {
    api.setState('seekableRange', { start: end - length, end });
    menu.update();
  };

  const rateEvents = (): unknown[][] =>
    api.emit.mock.calls.filter((c: unknown[]) => c[0] === 'playback:ratechange');

  afterEach(() => {
    menu.destroy();
  });

  it('omits the Speed row on a 3-segment sliding window', () => {
    api = createMockApi({
      live: true,
      seekableRange: { start: 1200, end: 1218 },
      qualities: MOCK_QUALITIES,
    });
    menu = new SettingsMenu(api);
    menu.update();

    expect(openRowLabels(menu)).toEqual(['Quality']);
  });

  it('omits the Speed row on a window just short of 60 s', () => {
    api = createMockApi({ live: true, seekableRange: { start: 100, end: 159.9 }, qualities: MOCK_QUALITIES });
    menu = new SettingsMenu(api);
    menu.update();

    expect(openRowLabels(menu)).toEqual(['Quality']);
  });

  it('does not offer Speed on a window of 60 to 89 s that never reached 90 s', () => {
    api = createMockApi({ live: true, seekableRange: { start: 100, end: 160 }, qualities: MOCK_QUALITIES });
    menu = new SettingsMenu(api);
    menu.update();
    expect(openRowLabels(menu)).toEqual(['Quality']);
    menu.close(false);

    for (const length of [60, 75, 89, 89.9]) {
      setWindow(length);
      expect(speedShown(menu)).toBe(false);
    }
  });

  it('offers the Speed row on a window of exactly 90 s', () => {
    api = createMockApi({ live: true, seekableRange: { start: 100, end: 190 } });
    menu = new SettingsMenu(api);
    menu.update();

    expect(openRowLabels(menu)).toEqual(['Speed']);
  });

  it('keeps Speed down to 60 s once shown, withdraws it below 60 s, and needs 90 s again', () => {
    api = createMockApi({ live: true, seekableRange: null, qualities: MOCK_QUALITIES });
    menu = new SettingsMenu(api);
    menu.update();
    expect(speedShown(menu)).toBe(false);

    setWindow(90);
    expect(speedShown(menu)).toBe(true);

    for (const length of [89, 75, 60.1, 60]) {
      setWindow(length);
      expect(speedShown(menu)).toBe(true);
    }

    setWindow(59.9);
    expect(speedShown(menu)).toBe(false);

    for (const length of [60, 75, 89.9]) {
      setWindow(length);
      expect(speedShown(menu)).toBe(false);
    }

    setWindow(90);
    expect(speedShown(menu)).toBe(true);
  });

  it('withdraws a shown Speed when the seekable range goes null', () => {
    api = createMockApi({ live: true, seekableRange: { start: 0, end: 120 }, qualities: MOCK_QUALITIES });
    menu = new SettingsMenu(api);
    menu.update();
    expect(speedShown(menu)).toBe(true);

    api.setState('seekableRange', null);
    menu.update();
    expect(speedShown(menu)).toBe(false);

    setWindow(75);
    expect(speedShown(menu)).toBe(false);
  });

  it('does not depend on how often availability is checked', () => {
    api = createMockApi({ live: true, seekableRange: { start: 0, end: 75 }, qualities: MOCK_QUALITIES });
    menu = new SettingsMenu(api);
    for (let i = 0; i < 5; i++) menu.update();
    expect(speedShown(menu)).toBe(false);

    setWindow(95);
    for (let i = 0; i < 5; i++) menu.update();
    setWindow(75);
    for (let i = 0; i < 5; i++) menu.update();
    expect(speedShown(menu)).toBe(true);
  });

  it('never flaps on a window oscillating between 58 and 62 s', () => {
    api = createMockApi({
      live: true,
      seekableRange: { start: 0, end: 58 },
      playbackRate: 1.5,
      qualities: MOCK_QUALITIES,
      source: { src: 'https://x/event.m3u8', type: 'hls' },
    });
    const video = api.container.querySelector('video') as HTMLVideoElement;
    video.playbackRate = 1.5;
    menu = new SettingsMenu(api);
    menu.update();
    expect(rateEvents()).toEqual([['playback:ratechange', { rate: 1 }]]);
    api.emit.mockClear();

    for (let i = 0; i < 10; i++) {
      setWindow(i % 2 === 0 ? 62 : 58, 1000 + i * 2);
      expect(speedShown(menu)).toBe(false);
      expect(video.playbackRate).toBe(1);
    }
    expect(rateEvents()).toEqual([]);
  });

  it('does not carry the latch over to another source', () => {
    api = createMockApi({
      live: true,
      seekableRange: { start: 0, end: 120 },
      qualities: MOCK_QUALITIES,
      source: { src: 'https://x/a.m3u8', type: 'hls' },
    });
    menu = new SettingsMenu(api);
    menu.update();
    expect(speedShown(menu)).toBe(true);

    setWindow(75);
    expect(speedShown(menu)).toBe(true);

    // Same window length on a new source: unlatched, so no Speed until 90 s.
    api.setState('source', { src: 'https://x/b.m3u8', type: 'hls' });
    menu.update();
    expect(speedShown(menu)).toBe(false);

    setWindow(90);
    expect(speedShown(menu)).toBe(true);
  });

  it('keeps the Speed row on VOD whatever the seekable range', () => {
    api = createMockApi({ live: false, seekableRange: { start: 0, end: 10 } });
    menu = new SettingsMenu(api);
    menu.update();

    expect(openRowLabels(menu)).toEqual(['Speed']);
  });

  it('resets a non-1 rate to 1 on a short window', () => {
    api = createMockApi({ live: true, seekableRange: { start: 0, end: 18 }, playbackRate: 1.5 });
    const video = api.container.querySelector('video') as HTMLVideoElement;
    video.playbackRate = 1.5;
    menu = new SettingsMenu(api);
    menu.update();

    expect(api.emit).toHaveBeenCalledWith('playback:ratechange', { rate: 1 });
    expect(video.playbackRate).toBe(1);
  });

  it('resets a non-1 rate on a 60 to 89 s window that never reached 90 s', () => {
    api = createMockApi({ live: true, seekableRange: { start: 0, end: 75 }, playbackRate: 1.5 });
    const video = api.container.querySelector('video') as HTMLVideoElement;
    video.playbackRate = 1.5;
    menu = new SettingsMenu(api);
    menu.update();

    expect(api.emit).toHaveBeenCalledWith('playback:ratechange', { rate: 1 });
    expect(video.playbackRate).toBe(1);
  });

  it('restores the rate once the window reaches 90 s, and follows the latch after', () => {
    api = createMockApi({
      live: true,
      seekableRange: { start: 0, end: 30 },
      playbackRate: 1.5,
      source: { src: 'https://x/event.m3u8', type: 'hls' },
    });
    const video = api.container.querySelector('video') as HTMLVideoElement;
    video.playbackRate = 1.5;
    menu = new SettingsMenu(api);
    menu.update();
    expect(video.playbackRate).toBe(1);
    expect(menu.render().style.display).toBe('none');

    api.setState('seekableRange', { start: 0, end: 61 });
    menu.update();
    api.setState('seekableRange', { start: 0, end: 89 });
    menu.update();
    expect(video.playbackRate).toBe(1);
    expect(menu.render().style.display).toBe('none');

    api.setState('seekableRange', { start: 0, end: 90 });
    menu.update();

    expect(api.emit).toHaveBeenLastCalledWith('playback:ratechange', { rate: 1.5 });
    expect(video.playbackRate).toBe(1.5);
    expect(menu.render().style.display).toBe('');
    expect(openRowLabels(menu)).toEqual(['Speed']);

    // Shrinking to 60 s keeps the latched rate.
    api.emit.mockClear();
    api.setState('seekableRange', { start: 10, end: 70 });
    menu.update();
    expect(video.playbackRate).toBe(1.5);
    expect(api.emit).not.toHaveBeenCalled();

    // Below 60 s the rate is withdrawn again, once.
    api.setState('seekableRange', { start: 10, end: 69 });
    menu.update();
    expect(video.playbackRate).toBe(1);
    expect(api.emit).toHaveBeenCalledExactlyOnceWith('playback:ratechange', { rate: 1 });
    expect(menu.render().style.display).toBe('none');
    expect(menu.isMenuOpen()).toBe(false);

    menu.update();
    expect(api.emit).toHaveBeenCalledTimes(1);

    // Back to 60 to 89 s: still withdrawn.
    api.setState('seekableRange', { start: 10, end: 89 });
    menu.update();
    expect(video.playbackRate).toBe(1);
    expect(api.emit).toHaveBeenCalledTimes(1);

    api.setState('seekableRange', { start: 10, end: 100 });
    menu.update();
    expect(video.playbackRate).toBe(1.5);
    expect(api.emit).toHaveBeenLastCalledWith('playback:ratechange', { rate: 1.5 });
    expect(menu.render().style.display).toBe('');
  });

  it.each(['same URL', 'null', 'different URL'])('starts unlatched on a %s source replacement', (kind) => {
    const source = { src: 'https://x/a.m3u8', type: 'hls' };
    api = createMockApi({ live: true, source, seekableRange: { start: 0, end: 90 }, qualities: MOCK_QUALITIES });
    menu = new SettingsMenu(api);
    menu.update();
    setWindow(75);
    expect(speedShown(menu)).toBe(true);
    api.setState('source', kind === 'null' ? null : { ...source, src: kind === 'same URL' ? source.src : 'https://x/b.m3u8' });
    menu.update();
    expect(speedShown(menu)).toBe(false);
    for (let i = 0; i < 3; i++) {
      api.setState('currentTime', i);
      menu.update();
      expect(speedShown(menu)).toBe(false);
    }
    setWindow(90);
    expect(speedShown(menu)).toBe(true);
  });

  it.each(['same URL', 'null round trip', 'VOD round trip'])('drops a withdrawn rate on a %s source replacement', (kind) => {
    const source = { src: 'https://x/a.m3u8', type: 'hls' };
    api = createMockApi({ live: true, source, seekableRange: null });
    const video = api.container.querySelector('video')!;
    video.playbackRate = 1.5;
    menu = new SettingsMenu(api);
    menu.update();
    expect(video.playbackRate).toBe(1);
    if (kind === 'null round trip') {
      api.setState('source', null);
      menu.update();
    }
    if (kind === 'VOD round trip') api.setState('live', false);
    api.setState('source', { ...source });
    menu.update();
    api.setState('live', true);
    setWindow(90);
    expect(video.playbackRate).toBe(1);
  });

  it('clears the live latch when the range goes null during VOD on the same source', () => {
    api = createMockApi({ live: true, seekableRange: { start: 0, end: 90 } });
    menu = new SettingsMenu(api);
    menu.update();
    api.setState('live', false);
    api.setState('seekableRange', null);
    menu.update();
    expect(speedShown(menu)).toBe(true);
    api.setState('live', true);
    setWindow(75);
    expect(speedShown(menu)).toBe(false);
  });

  it.each(['click', 'Enter', ' '])('cannot apply a withdrawn Speed option with %s', (key) => {
    api = createMockApi({ live: true, seekableRange: { start: 0, end: 90 } });
    menu = new SettingsMenu(api);
    document.body.appendChild(menu.render());
    menu.update();
    openRowLabels(menu);
    menu.render().querySelector<HTMLElement>('.sp-settings-panel__row')!.click();
    const option = menu.render().querySelector<HTMLElement>('[data-id="1.5"]')!;
    option.focus();
    setWindow(59);
    expect(menu.isMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(option);
    api.emit.mockClear();
    if (key === 'click') option.click();
    else option.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    expect(api.container.querySelector('video')!.playbackRate).toBe(1);
    expect(rateEvents()).toEqual([]);
  });


  it('keeps a valid latch across live false then true on the same source', () => {
    api = createMockApi({ live: true, seekableRange: { start: 0, end: 90 } });
    menu = new SettingsMenu(api);
    menu.update();
    setWindow(75);
    api.setState('live', false);
    menu.update();
    expect(speedShown(menu)).toBe(true);
    api.setState('live', true);
    menu.update();
    expect(speedShown(menu)).toBe(true);
  });

  it('does not latch from a VOD window before live becomes known', () => {
    api = createMockApi({ live: false, seekableRange: { start: 0, end: 90 } });
    menu = new SettingsMenu(api);
    menu.update();
    expect(speedShown(menu)).toBe(true);
    setWindow(75);
    api.setState('live', true);
    menu.update();
    expect(speedShown(menu)).toBe(false);
  });

  it('keeps latch and rate transitions independent of unrelated state updates', () => {
    api = createMockApi({ live: true, seekableRange: { start: 0, end: 75 } });
    const video = api.container.querySelector('video')!;
    video.playbackRate = 1.5;
    menu = new SettingsMenu(api);
    menu.update();
    const checkUnrelated = (shown: boolean, rate: number): void => {
      api.emit.mockClear();
      for (const [key, value] of [['currentTime', 20], ['qualities', MOCK_QUALITIES], ['playbackRate', rate], ['paused', true]] as const) {
        api.setState(key, value);
        for (let i = 0; i < 3; i++) menu.update();
        expect(speedShown(menu)).toBe(shown);
        expect(video.playbackRate).toBe(rate);
      }
      expect(rateEvents()).toEqual([]);
    };
    checkUnrelated(false, 1);
    setWindow(90);
    expect(video.playbackRate).toBe(1.5);
    setWindow(75);
    checkUnrelated(true, 1.5);
    setWindow(59);
    checkUnrelated(false, 1);
  });

});

describe('SettingsMenu - caption style', () => {
  type StyleValues = Record<string, string | number>;

  /**
   * A stand-in for the captions plugin's style methods, holding a viewer layer
   * over fixed integrator defaults the way the real plugin does.
   *
   * @param defaults - Integrator defaults under the viewer's overrides
   * @returns The stub, with vitest mocks for each method
   */
  function createStylePlugin(defaults: StyleValues = {}) {
    let overrides: StyleValues = {};
    return {
      getCaptionStyle: vi.fn(() => ({ ...defaults, ...overrides })),
      getCaptionStyleOverrides: vi.fn(() => ({ ...overrides })),
      setCaptionStyle: vi.fn((patch: Record<string, string | number | null>) => {
        for (const [key, value] of Object.entries(patch)) {
          if (value === null) delete overrides[key];
          else overrides[key] = value;
        }
      }),
      resetCaptionStyle: vi.fn(() => {
        overrides = {};
      }),
    };
  }

  let api: ReturnType<typeof createMockApi>;
  let menu: SettingsMenu;
  let el: HTMLElement;
  let plugin: ReturnType<typeof createStylePlugin>;

  /**
   * Build a menu whose API returns `stylePlugin` for the `captions` plugin id.
   *
   * @param stylePlugin - Value `getPlugin('captions')` returns
   */
  function mount(stylePlugin: unknown): void {
    api = createMockApi({ textTracks: MOCK_TRACKS });
    api.getPlugin.mockImplementation((id: string) => (id === 'captions' ? stylePlugin : null));
    menu = new SettingsMenu(api);
    el = menu.render();
    (el.querySelector('.sp-settings__btn') as HTMLButtonElement).click();
  }

  /**
   * Click the chevron row carrying a label.
   *
   * @param label - Row label text
   */
  function clickRow(label: string): void {
    const row = Array.from(el.querySelectorAll<HTMLElement>('.sp-settings-panel__row')).find(
      (r) => r.querySelector('.sp-settings-panel__label')?.textContent === label
    );
    if (!row) throw new Error(`No row labelled ${label}`);
    row.click();
  }

  /**
   * Click the option item carrying a data-id.
   *
   * @param id - The item's data-id
   */
  function clickItem(id: string): void {
    const item = el.querySelector<HTMLElement>(`.sp-settings-panel__item[data-id="${id}"]`);
    if (!item) throw new Error(`No item with data-id ${id}`);
    item.click();
  }

  /** @returns Label to value text for every chevron row in the open panel. */
  function rowValues(): Record<string, string> {
    const values: Record<string, string> = {};
    el.querySelectorAll('.sp-settings-panel__row').forEach((r) => {
      values[r.querySelector('.sp-settings-panel__label')!.textContent!] =
        r.querySelector('.sp-settings-panel__value')!.textContent!;
    });
    return values;
  }

  /** @returns The data-id of the checked item in the open panel. */
  function activeId(): string | null | undefined {
    return el.querySelector('.sp-settings-panel__item--active')?.getAttribute('data-id');
  }

  beforeEach(() => {
    plugin = createStylePlugin();
  });

  afterEach(() => {
    menu.destroy();
    el.remove();
  });

  const STYLE_GROUPS: [row: string, field: string, value: string | number][] = [
    ["Text size", "fontSize", 150],
    ["Text color", "color", "red"],
    ["Background color", "backgroundColor", "blue"],
    ["Background opacity", "backgroundOpacity", 0.25],
    ["Edge style", "edgeStyle", "raised"],
    ["Font", "fontFamily", "serif"],
  ];

  it.each(STYLE_GROUPS)(
    "announces the viewer choice in the %s group",
    (row, field, value) => {
      // An integrator default is in effect, but the viewer has chosen nothing.
      plugin = createStylePlugin({ [field]: value });
      mount(plugin);
      clickRow("Captions");
      clickRow("Style");
      clickRow(row);

      expect(checkedIds(el, row)).toEqual(["default"]);
      expectPlainActions(el);

      // Changed outside the menu, in both directions.
      plugin.setCaptionStyle({ [field]: value });
      menu.update();
      expect(checkedIds(el, row)).toEqual([String(value)]);

      plugin.setCaptionStyle({ [field]: null });
      menu.update();
      expect(checkedIds(el, row)).toEqual(["default"]);
    },
  );

  it.each(STYLE_GROUPS)(
    "checks nothing in the %s group for an unmatched override",
    (row, field) => {
      plugin.setCaptionStyle({ [field]: "unlisted" });
      mount(plugin);
      clickRow("Captions");
      clickRow("Style");
      clickRow(row);

      expect(checkedIds(el, row)).toEqual([]);
    },
  );

  it("restores the focused row when an external style change rebuilds the group", () => {
    mount(plugin);
    document.body.appendChild(el);
    clickRow("Captions");
    clickRow("Style");
    clickRow("Text size");
    const before = el.querySelector<HTMLElement>(
      '[role="menuitemradio"][data-id="150"]',
    )!;
    before.focus();

    plugin.setCaptionStyle({ fontSize: 200 });
    menu.update();

    const after = el.querySelector<HTMLElement>(
      '[role="menuitemradio"][data-id="150"]',
    )!;
    expect(after).not.toBe(before);
    expect(document.activeElement).toBe(after);
    expect(checkedIds(el, "Text size")).toEqual(["200"]);
  });

  it("keeps Style, the field rows and Reset as plain actions outside any group", () => {
    mount(plugin);
    clickRow("Captions");
    expect(checkedIds(el, "Captions")).toEqual(["off"]);
    expectPlainActions(el);

    clickRow("Style");
    expect(el.querySelector('[role="group"]')).toBeNull();
    const reset = el.querySelector(
      '.sp-settings-panel__item[data-id="reset"]',
    )!;
    expect(reset.getAttribute("role")).toBe("menuitem");
    expect(reset.getAttribute("tabindex")).toBe("0");
    expectPlainActions(el);
  });

  it.each(["Enter", " "])(
    "runs Reset once from the keyboard with %j and stays on Caption style",
    (key) => {
      plugin.setCaptionStyle({ fontSize: 200 });
      mount(plugin);
      document.body.appendChild(el);
      clickRow("Captions");
      clickRow("Style");
      const reset = el.querySelector<HTMLElement>(
        '.sp-settings-panel__item[data-id="reset"]',
      )!;
      reset.focus();

      const event = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
      });
      reset.dispatchEvent(event);

      expect(event.defaultPrevented).toBe(true);
      expect(plugin.resetCaptionStyle).toHaveBeenCalledTimes(1);
      expect(menu.isMenuOpen()).toBe(true);
      expect(menu.getPanel()).toBe("caption-style");
      expect(reset.hasAttribute("aria-checked")).toBe(false);
    },
  );

  it("wraps arrows and Tab through the Captions radios and the Style row", async () => {
    mount(plugin);
    document.body.appendChild(el);
    clickRow("Captions");
    await nextFrame();

    expectWrappingOrder(el, [
      "Captions",
      "Off",
      "English",
      "Spanish",
      "StyleDefault",
    ]);
  });

  it('shows a Style row in the Captions panel when the captions plugin exposes setCaptionStyle', () => {
    mount(plugin);
    clickRow('Captions');

    expect(rowValues()).toEqual({ Style: 'Default' });
    // The row comes after the track items.
    const last = el.querySelector('.sp-settings-panel')!.lastElementChild!;
    expect(last.querySelector('.sp-settings-panel__label')?.textContent).toBe('Style');
  });

  it('shows no Style row without a captions style API', () => {
    mount(null);
    clickRow('Captions');
    expect(el.querySelector('.sp-settings-panel__row')).toBeNull();
    menu.destroy();

    // An older captions plugin: present, but without the style methods.
    mount({ id: 'captions' });
    clickRow('Captions');
    expect(el.querySelector('.sp-settings-panel__row')).toBeNull();
  });

  it('labels the Style row Custom once the viewer has overrides', () => {
    plugin.setCaptionStyle({ fontSize: 150 });
    mount(plugin);
    clickRow('Captions');

    expect(rowValues()).toEqual({ Style: 'Custom' });
  });

  it('lists one row per field with the effective value, plus Reset', () => {
    plugin = createStylePlugin({ color: 'yellow', backgroundColor: '#1a2b3c', edgeStyle: 'drop-shadow' });
    plugin.setCaptionStyle({ fontSize: 150, backgroundOpacity: 0.25, fontFamily: 'serif' });
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');

    expect(menu.getPanel()).toBe('caption-style');
    expect(rowValues()).toEqual({
      'Text size': '150%',
      'Text color': 'Yellow',
      'Background color': '#1a2b3c',
      'Background opacity': '25%',
      'Edge style': 'Drop shadow',
      Font: 'Serif',
    });
    expect(el.querySelector('.sp-settings-panel__item[data-id="reset"]')?.textContent).toContain('Reset');
  });

  it('shows Default for every field when nothing is set', () => {
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');

    expect(new Set(Object.values(rowValues()))).toEqual(new Set(['Default']));
  });

  it('picking 150% calls setCaptionStyle({ fontSize: 150 }) and keeps the menu open on the caption-style panel', () => {
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');
    clickRow('Text size');
    expect(menu.getPanel()).toBe('caption-style:size');
    expect(activeId()).toBe('default');

    clickItem('150');

    expect(plugin.setCaptionStyle).toHaveBeenCalledWith({ fontSize: 150 });
    expect(menu.isMenuOpen()).toBe(true);
    expect(menu.getPanel()).toBe('caption-style');
    expect(rowValues()['Text size']).toBe('150%');
  });

  it('picking Default clears the field with null', () => {
    plugin.setCaptionStyle({ color: 'red' });
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');
    clickRow('Text color');
    expect(activeId()).toBe('red');

    clickItem('default');

    expect(plugin.setCaptionStyle).toHaveBeenLastCalledWith({ color: null });
    expect(menu.getPanel()).toBe('caption-style');
  });

  it('passes numbers for opacity and strings for colour, edge and font', () => {
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');

    const picks: [string, string, Record<string, string | number>][] = [
      ['Background color', 'black', { backgroundColor: 'black' }],
      ['Background opacity', '0.75', { backgroundOpacity: 0.75 }],
      ['Edge style', 'outline', { edgeStyle: 'outline' }],
      ['Font', 'monospace', { fontFamily: 'monospace' }],
    ];
    for (const [row, id, patch] of picks) {
      clickRow(row);
      clickItem(id);
      expect(plugin.setCaptionStyle).toHaveBeenLastCalledWith(patch);
    }
  });

  it('checks Default, not the integrator value, when the viewer has no override', () => {
    plugin = createStylePlugin({ fontSize: 75 });
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');
    expect(rowValues()['Text size']).toBe('75%');

    clickRow('Text size');
    expect(activeId()).toBe('default');
  });

  it('Reset calls resetCaptionStyle and stays on the caption-style panel', () => {
    plugin.setCaptionStyle({ fontSize: 200 });
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');

    clickItem('reset');

    expect(plugin.resetCaptionStyle).toHaveBeenCalledTimes(1);
    expect(menu.isMenuOpen()).toBe(true);
    expect(menu.getPanel()).toBe('caption-style');
    expect(rowValues()['Text size']).toBe('Default');
  });

  it('Escape from size options returns to style panel, then captions, then main', () => {
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');
    clickRow('Text size');

    const escape = (): boolean => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    escape();
    expect(menu.getPanel()).toBe('caption-style');
    escape();
    expect(menu.getPanel()).toBe('captions');
    escape();
    expect(menu.getPanel()).toBe('main');
    expect(menu.isMenuOpen()).toBe(true);
    escape();
    expect(menu.isMenuOpen()).toBe(false);
  });

  it('the back header walks the same way up', () => {
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');
    clickRow('Font');

    const back = (): void => (el.querySelector('.sp-settings-panel__header') as HTMLElement).click();

    back();
    expect(menu.getPanel()).toBe('caption-style');
    back();
    expect(menu.getPanel()).toBe('captions');
    back();
    expect(menu.getPanel()).toBe('main');
  });

  it('update while on a caption-style panel re-renders checkmarks when the style changed elsewhere', () => {
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');
    clickRow('Text size');
    expect(activeId()).toBe('default');

    plugin.setCaptionStyle({ fontSize: 200 });
    menu.update();

    expect(menu.getPanel()).toBe('caption-style:size');
    expect(activeId()).toBe('200');
  });

  it('update leaves the panel DOM alone when the style did not change', () => {
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');
    const firstRow = el.querySelector('.sp-settings-panel__row');

    api.setState('currentTime', 12);
    menu.update();
    menu.update();

    expect(el.querySelector('.sp-settings-panel__row')).toBe(firstRow);
  });

  it('falls back to main when the tracks go away while on a style panel', () => {
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');
    clickRow('Text size');

    api.setState('textTracks', []);
    menu.update();

    expect(menu.isMenuOpen()).toBe(true);
    expect(menu.getPanel()).toBe('main');
    expect(Object.keys(rowValues())).toEqual(['Speed']);
  });

  it('keeps every row and option reachable by the menu keyboard handling', () => {
    mount(plugin);
    clickRow('Captions');
    clickRow('Style');

    // Back header, six field rows, Reset.
    expect(el.querySelectorAll('[role="menuitem"]')).toHaveLength(8);
    expect(el.querySelectorAll('[role="menuitemradio"]')).toHaveLength(0);

    clickRow("Text color");
    // Back header, then Default and eight colours.
    expect(el.querySelectorAll('[role="menuitem"]')).toHaveLength(1);
    expect(
      el.querySelectorAll(
        '[role="group"][aria-label="Text color"] [role="menuitemradio"]',
      ),
    ).toHaveLength(9);
  });

  describe('focus after picking an option', () => {
    /**
     * Mount attached to the document and open one field's option list, with
     * the focus scheduled on the way there already run.
     *
     * @param row - Field row label
     */
    async function openOptions(row: string): Promise<void> {
      mount(plugin);
      // Attached: focus() is a no-op on a detached element.
      document.body.appendChild(el);
      clickRow('Captions');
      clickRow('Style');
      clickRow(row);
      await nextFrame();
    }

    /**
     * @param label - Row label text
     * @returns The chevron row carrying the label in the open panel
     */
    function rowFor(label: string): HTMLElement {
      return Array.from(el.querySelectorAll<HTMLElement>('.sp-settings-panel__row')).find(
        (r) => r.querySelector('.sp-settings-panel__label')?.textContent === label
      )!;
    }

    /** @returns The Back header of the open sub-panel. */
    const header = (): HTMLElement => el.querySelector<HTMLElement>('.sp-settings-panel__header')!;

    const press = (key: string): void => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    };

    it.each(STYLE_GROUPS)('focuses the %s row', async (row, _field, value) => {
      await openOptions(row);

      clickItem(String(value));
      await nextFrame();

      expect(document.activeElement).toBe(rowFor(row));
    });

    it('focuses the row after picking Default', async () => {
      plugin.setCaptionStyle({ color: 'red' });
      await openOptions('Text color');

      clickItem('default');
      await nextFrame();

      expect(document.activeElement).toBe(rowFor('Text color'));
    });

    it('reaches the next row with one ArrowDown', async () => {
      await openOptions('Text size');
      clickItem('150');
      await nextFrame();

      press('ArrowDown');

      expect(document.activeElement).toBe(rowFor('Text color'));
    });

    it('still focuses the Back header on Escape out of an option list', async () => {
      await openOptions('Text size');

      press('Escape');
      await nextFrame();

      expect(menu.getPanel()).toBe('caption-style');
      expect(document.activeElement).toBe(header());
    });

    it('focuses the first item when the field row is not there', async () => {
      await openOptions('Text size');
      // The style API goes away, so the screen renders with its header only.
      api.getPlugin.mockImplementation(() => null);

      clickItem('150');
      await nextFrame();

      expect(document.activeElement).toBe(header());
    });

    it('focuses the rebuilt row after an outside style change before the frame', async () => {
      await openOptions('Text size');
      clickItem('150');
      const before = rowFor('Text size');

      plugin.setCaptionStyle({ color: 'red' });
      menu.update();
      const after = rowFor('Text size');
      await nextFrame();

      expect(after).not.toBe(before);
      expect(document.activeElement).toBe(after);
    });

    it('leaves focus on the gear when the menu closes before the frame', async () => {
      await openOptions('Text size');
      clickItem('150');

      menu.close();
      await nextFrame();

      expect(document.activeElement).toBe(el.querySelector('.sp-settings__btn'));
    });

    it('leaves focus on an outside element clicked before the frame', async () => {
      const outside = document.createElement('button');
      document.body.appendChild(outside);
      try {
        await openOptions('Text size');
        clickItem('150');

        outside.focus();
        outside.click();
        await nextFrame();

        expect(menu.isMenuOpen()).toBe(false);
        expect(document.activeElement).toBe(outside);
      } finally {
        outside.remove();
      }
    });

    it('focuses only the latest row when a same-frame round trip supersedes the pending frame', async () => {
      await openOptions('Text size');
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      try {
        // Pick, open another field's list and pick again, all before the frame.
        clickItem('150');
        clickRow('Text color');
        clickItem('red');
        await nextFrame();

        expect(focus).toHaveBeenCalledTimes(1);
        expect(focus.mock.contexts[0]).toBe(rowFor('Text color'));
        expect(document.activeElement).toBe(rowFor('Text color'));
      } finally {
        focus.mockRestore();
      }
    });

    it('focuses the first item of a screen opened before the frame', async () => {
      await openOptions('Text size');
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      try {
        clickItem('150');

        clickRow('Text color');
        await nextFrame();

        expect(menu.getPanel()).toBe('caption-style:color');
        expect(focus).toHaveBeenCalledTimes(1);
        expect(focus.mock.contexts[0]).toBe(header());
        expect(document.activeElement).toBe(header());
      } finally {
        focus.mockRestore();
      }
    });
  });
});

describe("SettingsMenu - checked state announcements", () => {
  const AUDIO = [
    { id: "audio-0", label: "English", language: "en", active: true },
    {
      id: "audio-1",
      label: "Director Commentary",
      language: "en",
      active: false,
    },
  ];

  let api: MockPluginAPI;
  let menu: SettingsMenu | undefined;
  let el: HTMLElement;

  const gear = (): HTMLButtonElement =>
    el.querySelector(".sp-settings__btn") as HTMLButtonElement;

  /**
   * Build an attached menu and open one picker from the main panel.
   *
   * @param picker - Main row label
   * @param state - Player state overrides
   */
  const openPicker = (picker: string, state: Record<string, unknown>): void => {
    api = createMockApi(state);
    menu = new SettingsMenu(api);
    el = menu.render();
    document.body.appendChild(el);
    gear().click();
    const row = Array.from(
      el.querySelectorAll<HTMLElement>(".sp-settings-panel__row"),
    ).find(
      (r) =>
        r.querySelector(".sp-settings-panel__label")?.textContent === picker,
    );
    if (!row) throw new Error(`No row labelled ${picker}`);
    row.click();
  };

  const radio = (id: string): HTMLElement =>
    el.querySelector<HTMLElement>(`[role="menuitemradio"][data-id="${id}"]`)!;

  /** Set one state key and let the open menu follow it. */
  const change = (key: string, value: unknown): void => {
    api.setState(key, value);
    menu!.update();
  };

  afterEach(() => {
    menu?.destroy();
    menu = undefined;
    el?.remove();
  });

  it.each<[string, Record<string, unknown>, string[]]>([
    ["no current quality", { currentQuality: null }, ["auto"]],
    [
      "the auto id under ABR",
      { currentQuality: { id: "auto", label: "Auto (720p)" } },
      ["auto"],
    ],
    [
      "a matching level",
      { currentQuality: { id: "720p", label: "720p" } },
      ["720p"],
    ],
    ["an unmatched id", { currentQuality: { id: "4k", label: "4k" } }, []],
  ])("checks the Quality group for %s", (_name, state, expected) => {
    openPicker("Quality", {
      qualities: [
        { ...MOCK_QUALITIES[0], id: "auto", label: "Auto", height: 0 },
        ...MOCK_QUALITIES,
      ],
      ...state,
    });

    expect(checkedIds(el, "Quality")).toEqual(expected);
    expect(el.querySelectorAll('[data-id="auto"]')).toHaveLength(1);
    expect(
      Array.from(
        el.querySelectorAll('[role="menuitemradio"]'),
        (i) => i.textContent,
      ),
    ).toEqual(["Auto", "1080p", "720p", "360p"]);
    expectPlainActions(el);
  });

  it.each<[string, number | undefined, string[]]>([
    ["an unset rate", undefined, ["1"]],
    ["a rate within tolerance", 1.505, ["1.5"]],
    ["an unmatched rate", 1.1, []],
  ])(
    "checks the Speed group for %s, on render and on update",
    (_name, rate, expected) => {
      openPicker("Speed", { playbackRate: rate });
      expect(checkedIds(el, "Speed")).toEqual(expected);
      expectPlainActions(el);

      change("playbackRate", 2);
      change("playbackRate", rate);
      expect(checkedIds(el, "Speed")).toEqual(expected);
    },
  );

  it("follows rate changes in both directions in the open Speed panel", () => {
    openPicker("Speed", {});
    const normal = radio("1");

    change("playbackRate", 1.5);
    expect(checkedIds(el, "Speed")).toEqual(["1.5"]);
    change("playbackRate", 1.1);
    expect(checkedIds(el, "Speed")).toEqual([]);
    change("playbackRate", 1);
    expect(checkedIds(el, "Speed")).toEqual(["1"]);
    expect(radio("1")).toBe(normal);
  });

  it.each<[string, TextTrack | null, string[]]>([
    ["no active track", null, ["off"]],
    ["an active track", MOCK_TRACKS[1], ["es"]],
    ["an unmatched id", { ...MOCK_TRACKS[1], id: "fr" }, []],
  ])("checks the Captions group for %s", (_name, track, expected) => {
    openPicker("Captions", {
      textTracks: MOCK_TRACKS,
      currentTextTrack: track,
    });

    expect(checkedIds(el, "Captions")).toEqual(expected);
    expectPlainActions(el);
  });

  it("follows text track changes in both directions in the open Captions panel", () => {
    openPicker("Captions", { textTracks: MOCK_TRACKS, currentTextTrack: null });
    const off = radio("off");

    change("currentTextTrack", MOCK_TRACKS[0]);
    expect(checkedIds(el, "Captions")).toEqual(["en"]);
    change("currentTextTrack", { ...MOCK_TRACKS[0], id: "fr" });
    expect(checkedIds(el, "Captions")).toEqual([]);
    change("currentTextTrack", null);
    expect(checkedIds(el, "Captions")).toEqual(["off"]);
    expect(radio("off")).toBe(off);
  });

  it("distinguishes Off from a text track whose id is off", () => {
    const offTrack: TextTrack = {
      id: "off",
      label: "Literal off track",
      language: "en",
      kind: "subtitles",
      active: false,
    };
    const emptyIdTrack: TextTrack = {
      ...offTrack,
      id: "",
      label: "Empty id track",
    };
    openPicker("Captions", {
      textTracks: [offTrack, emptyIdTrack],
      currentTextTrack: null,
    });

    const group = el.querySelector('[role="group"][aria-label="Captions"]')!;
    const radios = Array.from(
      group.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    );
    const offAction = radios[0];
    const offTrackRow = radios[1];
    const checkedLabels = (): string[] =>
      radios
        .filter((item) => item.getAttribute("aria-checked") === "true")
        .map((item) => item.querySelector("span")?.textContent ?? "");

    expect(checkedLabels()).toEqual(["Off"]);
    expect(offAction.getAttribute("data-id")).toBe("off");
    expect(offTrackRow.getAttribute("data-id")).toBe("off");

    change("currentTextTrack", offTrack);
    expect(checkedLabels()).toEqual(["Literal off track"]);
    expect(el.querySelector('[aria-label="Captions"]')).toBe(group);
    expect(group.querySelectorAll('[role="menuitemradio"]')[0]).toBe(offAction);
    expect(group.querySelectorAll('[role="menuitemradio"]')[1]).toBe(
      offTrackRow,
    );

    change("currentTextTrack", emptyIdTrack);
    expect(checkedLabels()).toEqual(["Empty id track"]);
    change("currentTextTrack", null);
    expect(checkedLabels()).toEqual(["Off"]);

    offAction.click();
    expect(api.emit).toHaveBeenCalledWith("track:text", { trackId: null });
    expect(menu!.isMenuOpen()).toBe(false);

    menu!.destroy();
    api = createMockApi({ textTracks: [offTrack], currentTextTrack: offTrack });
    menu = new SettingsMenu(api);
    el = menu.render();
    document.body.appendChild(el);
    gear().click();
    Array.from(el.querySelectorAll<HTMLElement>(".sp-settings-panel__row"))
      .find(
        (row) =>
          row.querySelector(".sp-settings-panel__label")?.textContent ===
          "Captions",
      )!
      .click();
    const selectedRadios = Array.from(
      el.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    );
    expect(
      selectedRadios
        .filter((item) => item.getAttribute("aria-checked") === "true")
        .map((item) => item.querySelector("span")?.textContent ?? ""),
    ).toEqual(["Literal off track"]);
    Array.from(el.querySelectorAll<HTMLElement>('[role="menuitemradio"]'))
      .find((item) => item.textContent?.includes("Literal off track"))!
      .click();
    expect(api.emit).toHaveBeenCalledWith("track:text", { trackId: "off" });
  });

  it("checks the empty-id track on first render, not the Off row", () => {
    const offTrack: TextTrack = {
      id: "off",
      label: "Literal off track",
      language: "en",
      kind: "subtitles",
      active: false,
    };
    const emptyIdTrack: TextTrack = {
      id: "",
      label: "Empty id track",
      language: "en",
      kind: "subtitles",
      active: false,
    };
    // The empty-id track is current from the very first render, before any
    // updateCaptionsActiveStates call: renderCaptionsPanel reads the id with
    // `?? null`, so `''` stays the active id and the Off row stays unchecked.
    openPicker("Captions", {
      textTracks: [offTrack, emptyIdTrack],
      currentTextTrack: emptyIdTrack,
    });

    const radios = Array.from(
      el.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    );
    const rowFor = (label: string): HTMLElement =>
      radios.find(
        (item) => item.querySelector("span")?.textContent === label,
      )!;

    expect(checkedIds(el, "Captions")).toEqual([""]);
    expect(rowFor("Off").getAttribute("aria-checked")).toBe("false");
    expect(rowFor("Literal off track").getAttribute("aria-checked")).toBe(
      "false",
    );
    expect(rowFor("Empty id track").getAttribute("aria-checked")).toBe("true");

    rowFor("Empty id track").click();
    expect(api.emit).toHaveBeenCalledWith("track:text", { trackId: "" });
  });

  it.each<[string, (typeof AUDIO)[number] | null, string[]]>([
    ["an active rendition", AUDIO[1], ["audio-1"]],
    ["no active rendition", null, []],
    ["an unmatched id", { ...AUDIO[1], id: "audio-9" }, []],
  ])("checks the Audio group for %s", (_name, track, expected) => {
    openPicker("Audio", { audioTracks: AUDIO, currentAudioTrack: track });

    expect(checkedIds(el, "Audio")).toEqual(expected);
    expectPlainActions(el);
  });

  it("follows audio changes, including to and from none, in the open Audio panel", () => {
    openPicker("Audio", { audioTracks: AUDIO, currentAudioTrack: null });
    const first = radio("audio-0");

    for (const [track, expected] of [
      [AUDIO[0], ["audio-0"]],
      [AUDIO[1], ["audio-1"]],
      [AUDIO[0], ["audio-0"]],
      [null, []],
      [AUDIO[1], ["audio-1"]],
    ] as const) {
      change("currentAudioTrack", track);
      expect(checkedIds(el, "Audio")).toEqual(expected);
    }
    expect(radio("audio-0")).toBe(first);
  });

  it("updates checked state on the same Quality rows while the ids are stable", () => {
    openPicker("Quality", {
      qualities: MOCK_QUALITIES,
      currentQuality: { id: "360p", label: "360p" },
    });
    // Prime the id-list signature, so later updates do not rebuild the rows.
    menu!.update();
    const rows = Array.from(el.querySelectorAll('[role="menuitemradio"]'));
    const old = radio("360p");
    const next = radio("720p");

    change("currentQuality", { id: "720p", label: "720p" });
    expect(radio("360p")).toBe(old);
    expect(radio("720p")).toBe(next);
    expect(old.getAttribute("aria-checked")).toBe("false");
    expect(next.getAttribute("aria-checked")).toBe("true");
    expect(checkedIds(el, "Quality")).toEqual(["720p"]);

    change("currentQuality", { id: "auto", label: "Auto (360p)" });
    expect(checkedIds(el, "Quality")).toEqual(["auto"]);
    expect(el.querySelectorAll('[role="menuitemradio"]')).toHaveLength(
      rows.length,
    );
    rows.forEach((row, i) =>
      expect(el.querySelectorAll('[role="menuitemradio"]')[i]).toBe(row),
    );
  });

  it("rebuilds the Quality rows with the right checked state when the id list changes", () => {
    openPicker("Quality", {
      qualities: MOCK_QUALITIES,
      currentQuality: { id: "720p", label: "720p" },
    });
    menu!.update();
    const old = radio("720p");

    change("qualities", MOCK_QUALITIES.slice(1));

    expect(radio("720p")).not.toBe(old);
    expect(old.isConnected).toBe(false);
    expect(checkedIds(el, "Quality")).toEqual(["720p"]);
    expect(el.querySelectorAll('[role="group"]')).toHaveLength(1);
  });

  it.each(["Enter", " "])(
    "activates an attached radio once with %j and returns to the gear",
    (key) => {
      openPicker("Speed", {});
      const item = radio("1.5");
      item.focus();
      api.emit.mockClear();

      const event = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
      });
      item.dispatchEvent(event);

      expect(event.defaultPrevented).toBe(true);
      expect(api.emit).toHaveBeenCalledExactlyOnceWith("playback:ratechange", {
        rate: 1.5,
      });
      expect(menu!.isMenuOpen()).toBe(false);
      expect(document.activeElement).toBe(gear());
    },
  );

  it("keeps the gear popup and expanded state", () => {
    openPicker("Speed", {});

    expect(gear().getAttribute("aria-haspopup")).toBe("true");
    expect(gear().getAttribute("aria-expanded")).toBe("true");
    radio("2").click();
    expect(gear().getAttribute("aria-expanded")).toBe("false");
  });

  it("wraps arrows and Tab through the Speed header and radios in DOM order", async () => {
    openPicker("Speed", {});
    await nextFrame();

    expectWrappingOrder(el, [
      "Speed",
      "0.5x",
      "0.75x",
      "Normal",
      "1.25x",
      "1.5x",
      "2x",
    ]);
  });
});

describe("SettingsMenu - radio keys inside the UI plugin", () => {
  let plugin: ReturnType<typeof uiPlugin>;
  let api: MockPluginAPI;

  beforeEach(async () => {
    // The plugin's document shortcut handler runs alongside the menu's own.
    api = createMockApi({
      playing: false,
      paused: true,
      ended: false,
      currentTime: 0,
      duration: 100,
      volume: 1,
      muted: false,
      live: false,
      liveEdge: false,
      fullscreen: false,
      pip: false,
      controlsVisible: true,
      textTracks: [],
      currentTextTrack: null,
      chromecastAvailable: false,
      chromecastActive: false,
      airplayAvailable: false,
      airplayActive: false,
      playbackState: "ready",
      error: null,
      buffered: null,
      seekableRange: null,
    });
    document.body.appendChild(api.container);
    plugin = uiPlugin();
    await plugin.init(api);
  });

  afterEach(async () => {
    await plugin.destroy?.();
    api.container.remove();
    document.querySelectorAll("style").forEach((s) => s.remove());
  });

  it.each(["Enter", " "])(
    "changes the rate once with %j and leaves playback alone",
    (key) => {
      const video = api.container.querySelector("video") as HTMLVideoElement;
      api.container
        .querySelector<HTMLButtonElement>(".sp-settings__btn")!
        .click();
      Array.from(
        api.container.querySelectorAll<HTMLElement>(".sp-settings-panel__row"),
      )
        .find(
          (r) =>
            r.querySelector(".sp-settings-panel__label")?.textContent ===
            "Speed",
        )!
        .click();
      const item = api.container.querySelector<HTMLElement>(
        '[role="menuitemradio"][data-id="1.5"]',
      );
      expect(item).not.toBeNull();
      item!.focus();
      expect(document.activeElement).toBe(item);
      api.emit.mockClear();

      item!.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );

      expect(
        api.emit.mock.calls.filter((c) => c[0] === "playback:ratechange"),
      ).toEqual([["playback:ratechange", { rate: 1.5 }]]);
      expect(video.playbackRate).toBe(1.5);
      expect(video.play).not.toHaveBeenCalled();
      expect(video.pause).not.toHaveBeenCalled();
    },
  );
});
