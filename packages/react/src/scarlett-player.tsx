/**
 * `<ScarlettPlayer>`: the component, built on `useScarlettPlayer`.
 *
 * @packageDocumentation
 */

import {
  forwardRef,
  useImperativeHandle,
  useState,
  type ForwardedRef,
  type ForwardRefExoticComponent,
  type ReactElement,
  type RefAttributes,
} from 'react';
import { usePlayerBinding } from './use-scarlett-player';
import type { PlayerController, ControllerMethods } from './controller';
import type { ScarlettPlayerProps, ScarlettPlayerRef } from './types';

/**
 * The ref object: the methods, and getters that read the current player.
 *
 * @param controller - The component's controller
 * @param methods - Its methods
 * @returns The ref API
 */
function createHandle(controller: PlayerController, methods: ControllerMethods): ScarlettPlayerRef {
  return {
    ...methods,
    get player() {
      return controller.player;
    },
    get playing() {
      return controller.player?.playing ?? false;
    },
    get paused() {
      return controller.player?.paused ?? true;
    },
    get currentTime() {
      return controller.player?.currentTime ?? 0;
    },
    get duration() {
      return controller.player?.duration ?? 0;
    },
    get volume() {
      return controller.player?.volume ?? 1;
    },
    get muted() {
      return controller.player?.muted ?? false;
    },
    get playbackRate() {
      return controller.player?.playbackRate ?? 1;
    },
    get bufferedAmount() {
      return controller.player?.bufferedAmount ?? 0;
    },
    get fullscreen() {
      return controller.player?.fullscreen ?? false;
    },
    get live() {
      return controller.player?.live ?? false;
    },
    get autoplay() {
      return controller.player?.autoplay ?? false;
    },
  };
}

/**
 * The component's render function.
 *
 * @param props - Settings, callbacks, `className` and `style`
 * @param ref - The forwarded ref
 * @returns One empty `<div>` the player builds into
 */
function render(props: ScarlettPlayerProps, ref: ForwardedRef<ScarlettPlayerRef>): ReactElement {
  const { className, style, ...config } = props;
  const { result, controller, methods } = usePlayerBinding(config);
  const [handle] = useState(() => createHandle(controller, methods));
  useImperativeHandle(ref, () => handle, [handle]);
  return <div ref={result.containerRef} className={className} style={style} />;
}

/**
 * A Scarlett Player, built by the embed factory.
 *
 * Renders one `<div>` (on the server too: no player is built there); each
 * player build renders into its own child `<div>` inside it. Takes the
 * embed's settings as props (see {@link ScarlettPlayerOptions}), the event
 * callbacks (`onReady`, `onPlay`, `onTimeUpdate`, ...) and `className` and
 * `style` for the `<div>`. The ref gives the same API as the Vue component's
 * exposed one (see {@link ScarlettPlayerRef}).
 *
 * `src`, `poster`, `muted`, `autoplay` and `volume` update the running
 * player; every other prop is read when a player is built. Re-key the
 * component to rebuild it on purpose.
 */
export const ScarlettPlayer: ForwardRefExoticComponent<
  ScarlettPlayerProps & RefAttributes<ScarlettPlayerRef>
> = forwardRef(render);

ScarlettPlayer.displayName = 'ScarlettPlayer';
