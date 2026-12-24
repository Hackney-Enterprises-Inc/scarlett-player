// @vitest-environment node
/**
 * Server rendering, in Vitest's `node` environment (no DOM), on React 18 and
 * on React 19: `react-dom/server` renders a plain `<div>` and no player is
 * created. No stubs: `init()` is only spied on, to count players.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ScarlettPlayer as CorePlayer } from '@scarlett-player/core';
import { ScarlettPlayer, useScarlettPlayer } from '../src/index';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('server render', () => {
  it('renders a plain div and creates no player', async () => {
    const init = vi.spyOn(CorePlayer.prototype, 'init');
    const errors = vi.spyOn(console, 'error');

    const html = renderToString(
      <ScarlettPlayer src="https://example.com/a.mp4" autoplay className="video" onReady={() => {}} />
    );
    // Anything an effect could have queued would run by now
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(typeof document).toBe('undefined');
    expect(html).toBe('<div class="video"></div>');
    expect(init).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it('the hook renders on the server too', () => {
    function HookPlayer() {
      const { containerRef, player, isReady } = useScarlettPlayer({ src: 'https://example.com/a.mp4' });
      return <div ref={containerRef} data-ready={String(isReady)} data-player={String(player)} />;
    }

    expect(renderToString(<HookPlayer />)).toBe('<div data-ready="false" data-player="null"></div>');
  });
});
