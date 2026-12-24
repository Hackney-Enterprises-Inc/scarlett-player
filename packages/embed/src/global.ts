/**
 * The `window.ScarlettPlayer` global, declared for the three CDN entries only.
 *
 * It used to sit in `types.ts`, which put it in front of everyone who imported
 * a config type, including `@scarlett-player/embed/factory` users, who get no
 * global at all. Only `index.ts`, `index-video.ts` and `index-audio.ts` import
 * this file, and their declarations keep the import, so the global is typed
 * exactly where it is set.
 *
 * A `.ts` file rather than a `.d.ts`: `tsc` does not copy a hand-written
 * declaration file into `dist`, so the entries' emitted `import './global'`
 * would point at nothing.
 *
 * @packageDocumentation
 */

import type { ScarlettPlayerGlobal } from './types';

declare global {
  interface Window {
    /** The embed API a CDN entry sets when it loads. */
    ScarlettPlayer: ScarlettPlayerGlobal;
  }
}
