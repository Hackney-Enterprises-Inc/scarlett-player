/**
 * @scarlett-player/element/define: importing this file registers the
 * `<scarlett-player>` tag.
 *
 * Registration is skipped when the tag is already defined, by this package
 * (a second copy, or this file evaluated twice) or by anything else, so
 * importing it more than once never throws. It also does nothing where there
 * is no `customElements` (Node). The built file (dist/define.js) is the only
 * entry in the package's `sideEffects`, so bundlers keep this import.
 *
 * Everything `.` exports is re-exported here, so one import can both register
 * the tag and reach the class and its types.
 *
 * @packageDocumentation
 */

import { ScarlettPlayerElement, TAG_NAME } from './index';

export * from './index';

if (typeof customElements !== 'undefined' && !customElements.get(TAG_NAME)) {
  customElements.define(TAG_NAME, ScarlettPlayerElement);
}
