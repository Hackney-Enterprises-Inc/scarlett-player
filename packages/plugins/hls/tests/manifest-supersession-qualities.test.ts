/**
 * HEI-SCARLETT-135: the manifest-parsed handler writes `qualities` and then
 * emits `quality:levels`. Core notifies state subscribers synchronously, so a
 * subscriber of that write can replace the load between the two.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHLSPlugin } from '../src/index';
import type { IPluginAPI } from '@scarlett-player/core';
import * as hlsLoader from '../src/hls-loader';
import {
  type CapturedHls,
  createCapturedHls,
  createMockHlsConstructor,
  createMockAPI,
  installMediaStubs,
  flush,
  fireManifest,
} from './helpers';

describe('HLS manifest supersession from the qualities write', () => {
  let plugin: ReturnType<typeof createHLSPlugin>;
  let api: IPluginAPI;
  /** Every hls.js instance created during the test, in creation order. */
  let created: CapturedHls[];
  const mockCtor = createMockHlsConstructor();

  const SRC_A = 'http://example.com/a.m3u8';
  const SRC_B = 'http://example.com/b.m3u8';

  beforeEach(() => {
    vi.clearAllMocks();
    hlsLoader.resetLoader();
    created = [];
    installMediaStubs();

    vi.spyOn(hlsLoader, 'loadHlsJs').mockResolvedValue(mockCtor as any);
    vi.spyOn(hlsLoader, 'getHlsConstructor').mockReturnValue(mockCtor as any);
    vi.spyOn(hlsLoader, 'createHlsInstance').mockImplementation(() => {
      const captured = createCapturedHls();
      created.push(captured);
      return captured.instance as any;
    });

    plugin = createHLSPlugin();
    api = createMockAPI();

    vi.spyOn(console, 'debug').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(async () => {
    await plugin.destroy();
    vi.restoreAllMocks();
  });

  it('emits no quality:levels for a load replaced by a qualities subscriber', async () => {
    await plugin.init(api);

    let replacement: Promise<void> | null = null;
    let superseded = false;
    /** Emits recorded from the moment A's load was replaced. */
    const postSupersedeEmits: Array<[string, unknown]> = [];
    (api.setState as ReturnType<typeof vi.fn>).mockImplementation((key: string) => {
      if (key === 'qualities' && !superseded) {
        replacement = plugin.loadSource(SRC_B);
        replacement.catch(() => {});
        superseded = true;
      }
    });
    (api.emit as ReturnType<typeof vi.fn>).mockImplementation((event: string, value: unknown) => {
      if (superseded) postSupersedeEmits.push([event, value]);
    });

    const rejectionA = vi.fn();
    const promiseA = plugin.loadSource(SRC_A);
    promiseA.catch(rejectionA);
    await flush();
    expect(created).toHaveLength(1);

    fireManifest(created[0]);
    await flush();

    expect(postSupersedeEmits.filter(([event]) => event === 'quality:levels')).toEqual([]);
    // The replaced load still settles
    expect(rejectionA).toHaveBeenCalled();

    // B owns the pipeline and announces its own levels
    expect(created).toHaveLength(2);
    fireManifest(created[1]);
    await flush();
    await expect(replacement).resolves.toBeUndefined();
    expect(postSupersedeEmits.filter(([event]) => event === 'quality:levels')).toHaveLength(1);
  });

  it('writes qualities then emits quality:levels for a load that is not replaced', async () => {
    await plugin.init(api);

    const order: string[] = [];
    (api.setState as ReturnType<typeof vi.fn>).mockImplementation((key: string) => {
      if (key === 'qualities') order.push('qualities');
    });
    (api.emit as ReturnType<typeof vi.fn>).mockImplementation((event: string) => {
      if (event === 'quality:levels') order.push('quality:levels');
    });

    const promise = plugin.loadSource(SRC_A);
    await flush();
    fireManifest(created[0]);
    await expect(promise).resolves.toBeUndefined();

    expect(order).toEqual(['qualities', 'quality:levels']);
  });
});
