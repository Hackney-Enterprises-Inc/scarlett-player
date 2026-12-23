/**
 * Test harness for `@scarlett-player/react` on the real embed factory and the
 * real core, in both the React 18 and the React 19 run.
 *
 * The stubs are the ones packages/element/tests/harness.ts uses, for the same
 * reason: jsdom loads and plays no media. `HTMLMediaElement.prototype.load`
 * records the element and does nothing, so a player's first load stays
 * pending until a test dispatches `loadedmetadata` on that element itself;
 * `play()` resolves without playing and `pause()` does nothing, so autoplay
 * does not reach jsdom's "not implemented"; `canPlayType` answers
 * 'probably' so the native provider takes the `.mp4` sources.
 *
 * Nothing here waits on time. `settle()` runs inside `act()` and queues one
 * macrotask, which runs only after every queued microtask (and every
 * microtask those queue) has run, so it settles the dynamic import of the
 * factory, `createEmbed()` and `destroy()` chains without guessing a count;
 * `act()` then flushes React's updates. The native provider's 30 s load
 * watchdog never fires within a test: every player is destroyed long before.
 */

import { vi } from 'vitest';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ScarlettPlayer, type Plugin } from '@scarlett-player/core';
// Loaded here so the component's own `import()` of the factory resolves from
// the module cache, in microtasks, instead of waiting on Vitest's file loading
import '@scarlett-player/embed/factory';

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

/** Sources passed to `ScarlettPlayer.load()`, by any player, in order. */
export let playerLoads: string[] = [];

/** Roots a test rendered, unmounted after it. */
const roots: Root[] = [];

/** React warns about updates outside `act()` only where this is set. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Install the media stubs and the player counters. Call from beforeEach. */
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
  // The factory constructs each player itself and calls init() once on it,
  // so counting init() calls counts the players it built.
  const init = ScarlettPlayer.prototype.init;
  vi.spyOn(ScarlettPlayer.prototype, 'init').mockImplementation(function (this: ScarlettPlayer) {
    constructed.push(this);
    lifecycle.push(`init ${constructed.length - 1}`);
    return init.call(this);
  });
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
 * Unmount every root a test rendered, let their teardowns finish, then
 * restore the stubs. Call from afterEach.
 */
export async function removeHarness(): Promise<void> {
  for (const root of roots.splice(0)) {
    await act(async () => root.unmount());
  }
  await settle();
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
 * Inside `act()`: let every pending promise chain settle, then flush React.
 *
 * @returns Resolves once React has committed
 */
export async function settle(): Promise<void> {
  await act(async () => {
    await drain();
  });
}

/** A rendered tree: its host element and a way to render it again. */
export interface Rendered {
  /** The element React renders into. */
  host: HTMLDivElement;
  /** Render a new tree into the same root, inside `act()`. */
  rerender(node: ReactNode): Promise<void>;
  /** Unmount the root, inside `act()`. */
  unmount(): Promise<void>;
}

/**
 * Render a tree into a new root attached to the document, inside `act()`.
 * The root is unmounted after the test.
 *
 * @param node - What to render
 * @returns The host and controls
 */
export async function render(node: ReactNode): Promise<Rendered> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => root.render(node));
  return {
    host,
    rerender: async (next) => {
      await act(async () => root.render(next));
    },
    unmount: async () => {
      const index = roots.indexOf(root);
      if (index !== -1) roots.splice(index, 1);
      await act(async () => root.unmount());
    },
  };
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
 * Finish the pending first load on a media element, inside `act()`.
 *
 * @param media - The element the native provider is loading
 */
export async function finishLoad(media: HTMLMediaElement | undefined): Promise<void> {
  if (!media) throw new Error('no load in progress');
  await act(async () => {
    media.dispatchEvent(new Event('loadedmetadata'));
    await drain();
  });
}

/**
 * The player containers inside a host: one child `<div>` per live build.
 *
 * @param host - The element the hook's `containerRef` points at
 * @returns Its child divs
 */
export function containers(host: Element | null | undefined): HTMLDivElement[] {
  return Array.from(host?.children ?? []).filter(
    (child): child is HTMLDivElement => child instanceof HTMLDivElement
  );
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

/**
 * Whether every player was destroyed completely before the next one started.
 *
 * @returns True when each `init N+1` follows `destroyed N`
 */
export function buildsNeverOverlap(): boolean {
  for (let index = 1; index < constructed.length; index += 1) {
    const destroyed = lifecycle.indexOf(`destroyed ${index - 1}`);
    if (destroyed === -1 || destroyed > lifecycle.indexOf(`init ${index}`)) return false;
  }
  return true;
}

/** Three progressive sources the native provider accepts and HLS refuses. */
export const SRC_A = 'https://example.com/a.mp4';
export const SRC_B = 'https://example.com/b.mp4';
export const SRC_C = 'https://example.com/c.mp4';
