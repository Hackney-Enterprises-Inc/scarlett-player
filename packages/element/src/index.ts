/**
 * @scarlett-player/element: the `<scarlett-player>` custom element.
 *
 * This entry exports the class and registers nothing, so it is safe to import
 * anywhere, Node included: nothing at module scope touches `customElements`,
 * `window` or `HTMLElement`. Import `@scarlett-player/element/define` to
 * register the tag, or register the class under a tag of your own.
 *
 * @packageDocumentation
 */

import type { ScarlettPlayerElement } from './element';

export {
  ScarlettPlayerElement,
  type ScarlettPlayerElementEventMap,
  type ScarlettPlayerPluginsFactory,
} from './element';

/**
 * The tag name `./define` registers the element under.
 */
export const TAG_NAME = 'scarlett-player';

/**
 * The version of @scarlett-player/element this build was produced from.
 */
export { PKG_VERSION as VERSION } from './version';

declare global {
  interface HTMLElementTagNameMap {
    'scarlett-player': ScarlettPlayerElement;
  }
}
