/**
 * @scarlett-player/react: the `<ScarlettPlayer>` component and the
 * `useScarlettPlayer` hook, built on the embed factory
 * (`@scarlett-player/embed/factory`).
 *
 * Importing this module builds nothing and touches no DOM: the factory is
 * imported when the first player is built, inside an effect, so server
 * rendering produces a plain `<div>`. The built file starts with
 * `'use client'`.
 *
 * @packageDocumentation
 */

export { ScarlettPlayer } from './scarlett-player';
export { useScarlettPlayer } from './use-scarlett-player';
export type {
  ScarlettPlayerEventHandlers,
  ScarlettPlayerMethods,
  ScarlettPlayerOptions,
  ScarlettPlayerPluginsFactory,
  ScarlettPlayerProps,
  ScarlettPlayerRef,
  UseScarlettPlayerConfig,
  UseScarlettPlayerResult,
} from './types';

/**
 * The version of @scarlett-player/react this build was produced from.
 */
export { PKG_VERSION as VERSION } from './version';
