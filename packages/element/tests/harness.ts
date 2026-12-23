/**
 * Test harness for `<scarlett-player>` on the real embed factory and the real
 * core.
 *
 * jsdom loads no media, so `HTMLMediaElement.prototype.load` is stubbed to
 * record the element and do nothing: a player's first load stays pending
 * until a test dispatches `loadedmetadata` on that element itself (as
 * packages/embed/tests/create-hook.test.ts does). `play()` resolves without
 * playing, so an autoplay load does not reach jsdom's "not implemented".
 *
 * Nothing here waits on time. `drain()` queues one macrotask, which runs only
 * after every queued microtask (and every microtask those queue) has run, so
 * it settles promise chains such as `destroy()` without guessing a count.
 * The native provider's 30 s load watchdog never fires within a test: every
 * player is destroyed long before it.
 */

import { vi } from 'vitest';
import { ScarlettPlayer, type Plugin } from '@scarlett-player/core';
import { ScarlettPlayerElement } from '../src/index';

/** Media elements whose `load()` the native provider has called, oldest first. */
export let loads: HTMLMediaElement[] = [];

/** Every core player built through the embed factory, in construction order. */
export let constructed: ScarlettPlayer[] = [];

/**
 * Player lifecycle in order: `init N`, `destroy N` when a destroy starts and
 * `destroyed N` when it has finished, N being the player's index in
 * `constructed`.
 */
export let lifecycle: string[] = [];

/**
 * Sources passed to `ScarlettPlayer.load()`, by any player, in order. The
 * native provider may call `media.load()` more than once per source (it
 * resets the old one), so this, not `loads`, counts loads.
 */
export let playerLoads: string[] = [];

/** Elements a test created, removed (and so torn down) after it. */
const created: HTMLElement[] = [];

/** Tags registered by this file, so each test can take a fresh one. */
let tagCounter = 0;

/**
 * Install the media stubs and the construction counter. Call from beforeEach.
 */
export function installHarness(): void {
  loads = [];
  constructed = [];
  lifecycle = [];
  playerLoads = [];
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (this: HTMLMediaElement) {
    loads.push(this);
  });
  // The factory always constructs the player itself and calls init() once on
  // it, so counting init() calls counts the players it built.
  const init = ScarlettPlayer.prototype.init;
  vi.spyOn(ScarlettPlayer.prototype, 'init').mockImplementation(function (this: ScarlettPlayer) {
    constructed.push(this);
    lifecycle.push(`init ${constructed.length - 1}`);
    return init.call(this);
  });
  // Sources passed to player.load(), the first load of each player included
  const load = ScarlettPlayer.prototype.load;
  vi.spyOn(ScarlettPlayer.prototype, 'load').mockImplementation(function (
    this: ScarlettPlayer,
    ...args: Parameters<ScarlettPlayer['load']>
  ) {
    playerLoads.push(args[0]);
    return load.apply(this, args);
  });
  // destroy() returns one shared promise per player, so log its start once
  const destroy = ScarlettPlayer.prototype.destroy;
  const destroying = new WeakSet<ScarlettPlayer>();
  vi.spyOn(ScarlettPlayer.prototype, 'destroy').mockImplementation(function (this: ScarlettPlayer) {
    const result = destroy.call(this);
    if (!destroying.has(this)) {
      destroying.add(this);
      const index = constructed.indexOf(this);
      lifecycle.push(`destroy ${index}`);
      void result.then(() => void lifecycle.push(`destroyed ${index}`));
    }
    return result;
  });
}

/**
 * The `src` the native provider set on a media element.
 *
 * @param media - The element
 * @returns Its src attribute
 */
export function srcOf(media: HTMLMediaElement | undefined): string | null {
  return media?.getAttribute('src') ?? null;
}

/**
 * A promise with its resolver, for a plugin whose teardown the test releases.
 *
 * @returns The promise and its resolve function
 */
export function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/**
 * Remove every element a test made, let their teardowns finish, then restore
 * the stubs. Call from afterEach.
 */
export async function removeHarness(): Promise<void> {
  for (const element of created.splice(0)) element.remove();
  await drain();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
}

/**
 * Let every queued microtask, and the microtasks they queue, run.
 *
 * @returns Resolves on the next macrotask
 */
export function drain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Register the element class under a tag no other test has used.
 *
 * jsdom keeps one registry per test file, and a class can be registered only
 * once per name, so each test defines its own subclass under its own tag.
 *
 * @returns The new tag name
 */
export function freshTag(): string {
  const tag = nextTagName();
  customElements.define(tag, class extends ScarlettPlayerElement {});
  return tag;
}

/**
 * A tag name no test has used, not yet registered (for upgrade tests).
 *
 * @returns The tag name
 */
export function nextTagName(): string {
  tagCounter += 1;
  return `test-player-${tagCounter}`;
}

/**
 * Create an element under a fresh tag, set its attributes, and track it for
 * cleanup. It is not connected: the caller appends it.
 *
 * @param attributes - Attributes to set before it is connected
 * @returns The element
 */
export function makeElement(attributes: Record<string, string> = {}): ScarlettPlayerElement {
  const element = document.createElement(freshTag()) as ScarlettPlayerElement;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  created.push(element);
  return element;
}

/**
 * Track an element made some other way (an upgrade test) for cleanup.
 *
 * @param element - The element
 */
export function track(element: HTMLElement): void {
  created.push(element);
}

/**
 * Finish the pending first load on a media element.
 *
 * @param media - The element the native provider is loading
 */
export function finishLoad(media: HTMLMediaElement | undefined): void {
  if (!media) throw new Error('no load in progress');
  media.dispatchEvent(new Event('loadedmetadata'));
}

/**
 * The player containers an element holds: one child `<div>` per live build.
 *
 * @param element - The element
 * @returns Its child divs
 */
export function containers(element: HTMLElement): HTMLDivElement[] {
  return Array.from(element.children).filter(
    (child): child is HTMLDivElement => child instanceof HTMLDivElement
  );
}

/**
 * A feature plugin that records its init and destroy, for `plugins` tests.
 *
 * @param id - Plugin id
 * @param log - Where init/destroy are recorded
 * @param destroyGate - When given, the plugin's destroy waits for it
 * @returns The plugin
 */
export function recordingPlugin(id: string, log: string[], destroyGate?: Promise<void>): Plugin {
  return {
    id,
    name: id,
    version: '1.0.0',
    type: 'feature',
    init: async () => {
      log.push(`init ${id}`);
    },
    destroy: async () => {
      log.push(`destroy ${id}`);
      await destroyGate;
    },
  } as unknown as Plugin;
}

/** Two progressive sources the native provider accepts and HLS refuses. */
export const SRC_A = 'https://example.com/a.mp4';
export const SRC_B = 'https://example.com/b.mp4';
export const SRC_C = 'https://example.com/c.mp4';
