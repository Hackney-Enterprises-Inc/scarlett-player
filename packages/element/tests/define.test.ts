/**
 * `@scarlett-player/element/define`: registers `<scarlett-player>` once.
 *
 * Its own file because the tag registry is per window and cannot be
 * cleared: the order of these cases is the scenario. `vi.resetModules()`
 * makes the second import evaluate define.ts again with a fresh copy of the
 * class, which is what a page with two bundled copies of the package does.
 */

import { describe, it, expect, vi } from 'vitest';

describe('@scarlett-player/element/define', () => {
  it('registers scarlett-player with the package class', async () => {
    expect(customElements.get('scarlett-player')).toBeUndefined();

    const define = await import('../src/define');

    expect(customElements.get('scarlett-player')).toBe(define.ScarlettPlayerElement);
    expect(document.createElement('scarlett-player')).toBeInstanceOf(define.ScarlettPlayerElement);
  });

  it('importing it twice skips the second registration without throwing', async () => {
    const first = customElements.get('scarlett-player');
    vi.resetModules();

    const second = await import('../src/define');

    // A different class under the same tag would throw in define(); the
    // check skips it, so whoever registered first (a host's own class too) wins
    expect(second.ScarlettPlayerElement).not.toBe(first);
    expect(customElements.get('scarlett-player')).toBe(first);
  });
});
