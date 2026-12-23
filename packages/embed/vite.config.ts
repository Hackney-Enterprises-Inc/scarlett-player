import { defineConfig, type Plugin, type Rollup } from 'vite';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as {
  version: string;
};

/** Output directory all three builds share. Also passed to `build.outDir`. */
const OUT_DIR = 'dist';

/**
 * Names of the two shared hls.js chunks, stamped with the package version.
 *
 * `latest/` is served at `max-age=3600` while `v<version>/` is immutable
 * (`scripts/upload-cdn.sh`). An unstamped `latest/hls.js` therefore let a
 * browser holding yesterday's cached chunk pair it with a freshly fetched
 * `latest/embed.js` from the next release. Stamping the name means a cached
 * bundle keeps importing the exact chunk it was built against, which is still
 * on the CDN under its own name.
 */
const HLS_CHUNK_NAME = `hls.${pkg.version}.js`;
const HLS_LIGHT_CHUNK_NAME = `hls.light.${pkg.version}.js`;

/**
 * The only chunk names that are allowed to be shared between builds, i.e. the
 * ones `chunkFileNames` deliberately leaves without a build prefix.
 * `scripts/check-embed-chunks.mjs` derives the same set from the same
 * package.json version, and the two must move in lockstep.
 */
const SHARED_CHUNK_NAMES = new Set([HLS_CHUNK_NAME, HLS_LIGHT_CHUNK_NAME]);

/**
 * Build variants:
 * - Default: Full build with all features (embed.js)
 * - BUILD_VIDEO=true: Video-only build (embed.video.js)
 * - BUILD_AUDIO=true: Audio-only build (embed.audio.js)
 * - BUILD_ADDON=<stem>: addon (embed.addon.<stem>.js), see below
 *
 * All embed builds expose window.ScarlettPlayer; addons register into it
 */

const isVideo = process.env.BUILD_VIDEO === 'true';
const isAudio = process.env.BUILD_AUDIO === 'true';

/**
 * BUILD_FACTORY=true: `@scarlett-player/embed/factory` (src/factory.ts).
 *
 * For npm consumers and the wrapper packages, not the CDN, so it is nothing
 * like the other builds: ESM only, unminified, one file per source module
 * under `dist/factory/` (scripts/upload-cdn.sh uploads top-level `dist` files
 * only, so none of it reaches the CDN), and every `@scarlett-player/*` package
 * and `hls.js` left as an import for the consumer's bundler to resolve once.
 * A bundled copy of `@scarlett-player/ui` would carry a second control
 * registry, and the chapters, clip and share buttons, registered by plugins
 * that import the consumer's copy, would never show.
 */
const isFactory = process.env.BUILD_FACTORY === 'true';

/** Where the factory build writes, beside the flat CDN files. */
const FACTORY_OUT_DIR = `${OUT_DIR}/factory`;

/**
 * Whether the factory build leaves an import to the consumer.
 *
 * Matched by package prefix, so a subpath (`@scarlett-player/hls/light`,
 * `@scarlett-player/core/error-handler`, `hls.js/light`) is external too.
 *
 * @param id - The import specifier
 * @returns True for every `@scarlett-player/*` package and `hls.js`
 */
const isFactoryExternal = (id: string): boolean =>
  id.startsWith('@scarlett-player/') || id === 'hls.js' || id.startsWith('hls.js/');

/**
 * Addon builds: BUILD_ADDON=<stem> (embed.addon.<stem>.js).
 *
 * An addon is loaded beside an embed build and registers its plugin through
 * `ScarlettPlayer.use()`. It must not carry its own `@scarlett-player/core` or
 * `@scarlett-player/ui`: the UI control registry is a module-level Map, so a
 * second copy would register the addon's control where the embed's bar never
 * looks. Both specifiers are aliased to shims that delegate, at call time, to
 * the embed's `window.ScarlettPlayer.addonRuntime` (src/addons/runtime.ts).
 *
 * Seven stems as of 1.28: chapters and clips, which no build has ever carried,
 * plus analytics, playlist, media-session, watermark and share, which the
 * builds still bundle but deprecate. A stem is the kebab-case package name the
 * Laravel package builds `embed.addon.<stem>` from, so `media-session` is the
 * one that differs from its `use()` name.
 */
const ADDONS = [
  'chapters',
  'clips',
  'analytics',
  'playlist',
  'media-session',
  'watermark',
  'share',
] as const;
const addon = process.env.BUILD_ADDON as (typeof ADDONS)[number] | undefined;
if (addon !== undefined && !ADDONS.includes(addon)) {
  throw new Error(`BUILD_ADDON must be one of ${ADDONS.join(', ')}; got "${addon}"`);
}
if (isFactory && (addon !== undefined || isVideo || isAudio)) {
  throw new Error('BUILD_FACTORY cannot be combined with BUILD_ADDON, BUILD_VIDEO or BUILD_AUDIO');
}

/**
 * Exact-match aliases for an addon build. Anchored so a subpath such as
 * `@scarlett-player/ui/something` is never silently redirected to a shim.
 *
 * The third is the one exception to "core resolves to the shim": the two pure
 * values `core-shim.ts` re-exports as bundled copies (`ErrorCode`,
 * `sanitizeUrl`) come from core's own source, so an addon carries a copy of
 * each rather than a second delegate that would have to resolve at call time.
 * Anchored to those two paths and nothing else, so any other core subpath
 * still fails the build the way a new run-time import does.
 */
const addonAliases = addon
  ? [
      { find: /^@scarlett-player\/core$/, replacement: resolve(__dirname, 'src/addons/core-shim.ts') },
      { find: /^@scarlett-player\/ui$/, replacement: resolve(__dirname, 'src/addons/ui-shim.ts') },
      {
        find: /^@scarlett-player\/core\/(error-handler|utils\/url)$/,
        replacement: resolve(__dirname, '../core/src/$1.ts'),
      },
    ]
  : [];

/**
 * The UMD global name for an addon build.
 *
 * Inert today: an addon entry has no exports, so the UMD wrapper assigns no
 * global and this name changes no output byte. It only matters if an entry
 * ever gains exports, and then it has to be a valid identifier (a kebab stem
 * like `ScarlettPlayerAddonMedia-session` is not one), so the step is derived
 * rather than special-cased.
 *
 * @param stem - The addon's file stem
 * @returns `ScarlettPlayerAddon<Pascal>`, e.g. `ScarlettPlayerAddonMediaSession`
 */
const addonGlobalName = (stem: string): string =>
  `ScarlettPlayerAddon${stem
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')}`;

// Determine entry point and output name
let entry: string;
let baseName: string;

if (isFactory) {
  entry = resolve(__dirname, 'src/factory.ts');
  baseName = 'factory';
} else if (addon) {
  entry = resolve(__dirname, `src/addons/${addon}.ts`);
  baseName = `embed.addon.${addon}`;
} else if (isVideo) {
  entry = resolve(__dirname, 'src/index-video.ts');
  baseName = 'embed.video';
} else if (isAudio) {
  entry = resolve(__dirname, 'src/index-audio.ts');
  baseName = 'embed.audio';
} else {
  // Default: full build
  entry = resolve(__dirname, 'src/index.ts');
  baseName = 'embed';
}

const fileName = (format: string) => {
  if (format === 'umd') {
    return `${baseName}.umd.cjs`;
  }
  return `${baseName}.js`;
};

/**
 * Name a shared chunk stably, so the CDN can serve it from a fixed path.
 *
 * Rollup's default name carries a content hash, which the CDN layout cannot
 * use: `latest/embed.audio.js` has to keep importing the same filename across
 * releases. The previous fixed string `'hls.js'` assumed there was exactly one
 * chunk and one build. Neither holds:
 *
 * - The playlist plugin registers its controls through
 *   `void import('@scarlett-player/ui')`, so the audio build (which has no
 *   static ui import) gets a SECOND chunk. Rollup deduplicated the fixed name
 *   to `hls2.js`, which `scripts/upload-cdn.sh` never uploaded, so
 *   `embed.audio.js` on the CDN imported a URL that 404s. Live from the
 *   v1.6.0 release on 2026-08-11 (the commit that added the dynamic import is
 *   55cf252, 2026-08-11, first released in v1.6.0) until this fix; still
 *   reproducible on 2026-09-02 against v1.6.0, v1.7.0 and latest.
 * - The three builds share one `dist`. The audio build's chunk is the
 *   hls.js LIGHT bundle, so a single fixed name would let it overwrite the
 *   full and video builds' `hls.js` with a smaller, feature-reduced file.
 *
 * So: name the hls.js chunk after which hls.js entry it came from, and give
 * every other chunk the build's own prefix plus the chunk name
 * (`embed.audio.index.js` for the ui registry chunk the audio build emits).
 *
 * The prefix is what makes the shared directory safe. An unprefixed chunk name
 * is only unambiguous while at most one of the three builds emits a chunk by
 * that name, and the moment two do, the later build overwrites the earlier
 * one with content built for a different module graph.
 * `scripts/check-embed-chunks.mjs` could not catch that, because the file
 * would still exist. It also keeps an anonymous `index.js` off the CDN, where
 * everything shares one flat directory.
 *
 * The two hls.js chunks stay unprefixed on purpose: the full and video builds
 * emit a byte-identical `hls.<version>.js`, so one copy serves both, and the
 * audio build's light chunk has a distinct name of its own. That
 * "byte-identical" is not an assumption any more: `guardSharedChunks()` below
 * compares the bytes on every build, so a divergence fails the build instead of
 * shipping whichever copy was written last.
 *
 * They carry the package version instead of a build prefix. `latest/` is
 * mutable and cached for an hour, so an unstamped name let a stale cached
 * `latest/embed.js` pair with a newer `latest/hls.js`. See HLS_CHUNK_NAME.
 *
 * @param chunkInfo - Rollup's pre-render chunk metadata
 * @returns Stable, unhashed file name for the chunk
 */
const chunkFileNames = (chunkInfo: Rollup.PreRenderedChunk): string => {
  const modules = chunkInfo.moduleIds ?? [];
  const isHlsChunk = chunkInfo.name === 'hls' || modules.some((id) => id.includes('hls.js'));

  if (isHlsChunk) {
    // hls.js/light resolves through .../hls.js/dist/hls.light.mjs
    const isLight = modules.some((id) => /hls\.js[\\/].*light/.test(id));
    return isLight ? HLS_LIGHT_CHUNK_NAME : HLS_CHUNK_NAME;
  }

  return `${baseName}.${chunkInfo.name}.js`;
};

/**
 * Fail the build when one build would overwrite a shared chunk with different
 * bytes.
 *
 * The three builds write into one `dist` with `emptyOutDir: false`, and
 * `chunkFileNames` hands two chunk names out unprefixed on the strength of a
 * claim: the full and video builds' `hls.<version>.js` are the same file, so
 * whichever writes second is harmless. Nothing enforced that.
 * `scripts/check-embed-chunks.mjs` cannot: it only asserts that every chunk a
 * bundle imports exists, and after a silent overwrite the file still exists.
 * A hls.js major bump that changed the two module graphs, or a build that
 * started passing different `define` values, would ship one build's chunk to
 * the other's bundle and show up only as a runtime failure in a browser.
 *
 * The check is a byte comparison, done at the moment the overwrite happens.
 * `generateBundle` runs before anything is written, so it is the last point
 * where the previous build's copy is still on disk; `writeBundle` then
 * compares what was actually written against it. Both sides are therefore
 * bytes that were written to disk, which sidesteps the question of whether an
 * in-memory chunk already carries the sourcemap comment Rollup appends.
 *
 * A fresh `dist` passes: with nothing at the path there is nothing to compare,
 * which is also why the first build of a run is never checked against a stale
 * file. The package's build script starts with `rimraf dist`, so the full,
 * video and audio builds always run against a directory this run created. Run
 * one build alone against a `dist` left by an older commit and a mismatch here
 * is telling you the truth about those two files, not about a bug: rebuild
 * with `pnpm --filter @scarlett-player/embed build`.
 *
 * @returns Vite plugin that guards the shared, unprefixed chunk names
 */
const guardSharedChunks = (): Plugin => {
  const previous = new Map<string, Buffer>();

  return {
    name: 'scarlett-guard-shared-chunks',

    generateBundle(_options, bundle) {
      previous.clear();

      for (const fileName of Object.keys(bundle)) {
        if (!SHARED_CHUNK_NAMES.has(fileName)) continue;

        const target = resolve(__dirname, OUT_DIR, fileName);
        if (existsSync(target)) {
          previous.set(fileName, readFileSync(target));
        }
      }
    },

    writeBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        const before = previous.get(fileName);
        if (!before) continue;

        const after = readFileSync(resolve(__dirname, OUT_DIR, fileName));
        if (before.equals(after)) continue;

        this.error(
          `Shared chunk "${fileName}" differs from the copy already in ${OUT_DIR}/. ` +
          `The ${baseName} build just overwrote another build's chunk with different bytes ` +
          `(${before.length} bytes before, ${after.length} after). ` +
          `Unprefixed chunk names are only safe while every build that emits them emits the ` +
          `same file. Give this one a build prefix in chunkFileNames (see its docblock), and ` +
          `update SHARED_CHUNK_NAMES here and in scripts/check-embed-chunks.mjs to match.`
        );
      }
    },
  };
};

/**
 * The factory build's whole config. Kept apart from the CDN config below so
 * that none of the ten CDN builds' options can change because of it.
 *
 * `preserveModules` writes each source module the factory needs as its own
 * file (`dist/factory/factory.js`, `create-embed.js`, `parser.js`,
 * `addons/runtime.js`, ...), so every relative import resolves inside
 * `dist/factory/`. The types come from `tsc`, as `dist/factory.d.ts`.
 */
const factoryConfig = defineConfig({
  build: {
    lib: {
      entry,
      formats: ['es'],
    },
    rollupOptions: {
      external: isFactoryExternal,
      output: {
        preserveModules: true,
        preserveModulesRoot: resolve(__dirname, 'src'),
        entryFileNames: '[name].js',
        exports: 'named',
      },
    },
    minify: false,
    sourcemap: true,
    target: 'es2020',
    outDir: FACTORY_OUT_DIR,
    // NEVER true, as for the CDN builds: the factory writes into dist/, which
    // tsc and the other builds have already filled.
    emptyOutDir: false,
  },
  define: {
    // src/version.ts reads it; see the CDN config's define below.
    __PKG_VERSION__: JSON.stringify(pkg.version),
  },
});

export default isFactory ? factoryConfig : defineConfig({
  plugins: [guardSharedChunks()],
  resolve: { alias: addonAliases },
  build: {
    lib: {
      entry,
      // Every embed build owns window.ScarlettPlayer. An addon must NOT use that
      // name: if an entry ever gained exports, its UMD wrapper would assign them
      // over the embed API it is about to call. Today the entries have no
      // exports, so no global is assigned whatever the name. scripts/verify-browser.mjs
      // scenario 12 pins window.ScarlettPlayer.create after both addons load.
      name: addon ? addonGlobalName(addon) : 'ScarlettPlayer',
      formats: ['es', 'umd'],
      fileName,
    },
    rollupOptions: {
      external: [],
      output: {
        globals: {},
        // Each entry assigns its API object to window.ScarlettPlayer inside the
        // module body AND default-exports it, which Rollup warns about ("using
        // named and default exports together"). 'named' picks the behaviour the
        // published UMD already has, so the warning goes away without changing
        // what a <script> tag sees. scripts/verify-browser.mjs pins that:
        // window.ScarlettPlayer.create must stay a function.
        exports: 'named',
        // Stable chunk names for CDN deployment (no hash). See chunkFileNames.
        chunkFileNames,
        // An addon is one file per format: the plugins' dynamic
        // import('@scarlett-player/ui') resolves to the ui shim and is inlined
        // rather than emitted as a chunk the CDN would have to serve.
        ...(addon ? { inlineDynamicImports: true } : {}),
        assetFileNames: (assetInfo) => {
          if (assetInfo.name === 'style.css') {
            return `${baseName}.css`;
          }
          return assetInfo.name || 'asset';
        },
      },
    },
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: false,
        drop_debugger: true,
      },
      format: {
        comments: false,
      },
    },
    sourcemap: true,
    target: 'es2020',
    outDir: OUT_DIR,
    // NEVER true. The build runs `tsc` first, which emits the dist/*.d.ts that
    // `types` and all three `exports[*].types` point at, and Vite then writes
    // the bundles beside them. With `true` on the full build, Vite deleted the
    // declarations tsc had just emitted: @scarlett-player/embed@1.7.0 on npm
    // lists 20 files and not one .d.ts. The three builds also share this
    // directory, so emptying it in any of them discards the earlier builds'
    // output. The `rimraf dist` in the package's build script is what cleans
    // the directory now, once, before tsc runs.
    emptyOutDir: false,
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'production'),
    // src/version.ts reads this; the three entries build their reported
    // `version` from it (plus the '-video' / '-audio' suffix) instead of the
    // hand-written '0.5.3' literals they carried while the package published
    // at 1.7.0. The CDN's latest/embed.umd.cjs still answered
    // window.ScarlettPlayer.version === '0.5.3' on 2026-09-02, so support had
    // no way to tell which build a viewer was running.
    // scripts/verify-browser.mjs pins the built UMD's value to this one.
    __PKG_VERSION__: JSON.stringify(pkg.version),
  },
});
