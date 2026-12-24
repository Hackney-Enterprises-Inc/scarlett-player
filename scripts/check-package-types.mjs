/**
 * Post-build guard: a consumer must be able to import every package's types.
 *
 * `check-package-artifacts.mjs` proves the file a manifest advertises exists.
 * It cannot prove the file is usable, and those are different failures.
 * `@scarlett-player/vue` shipped a `dist/index.d.ts` that existed and began
 * `import ScarlettPlayerComponent from './ScarlettPlayer.vue'` - a path the
 * package does not publish and a consumer cannot resolve without its own
 * `*.vue` shim, so every TypeScript build that imported the package broke on
 * a declaration file that was present and green in every check we had.
 *
 * So: for each workspace package with a `types` entry, write a throwaway
 * consumer that imports the package by name, and compile it with `tsc` in a
 * scratch directory with no shims, no workspace tsconfig, and `paths` pointing
 * each @scarlett-player/* name, and each subpath, at the declaration file its
 * `exports` gives a bundler - the resolution a real consumer performs. Every
 * `exports` subpath that declares types (`/video`, `/factory`, ...) gets its
 * own consumer, compiled on its own, so one entry's ambient declarations
 * cannot satisfy another's check. Subpaths without types are listed as
 * skipped. Run it after a full build.
 *
 * Compiling `import * as pkg` proves the declarations compile, not that a
 * named API a consumer relies on exists with the right signature. An import
 * specifier listed in `CONSUMER_SNIPPETS` (a package name or a subpath) also
 * gets its snippet appended to that consumer, so a missing export or a
 * narrowed parameter fails here too.
 *
 * `skipLibCheck` is deliberately OFF for the packages' own declarations: with
 * it on, TypeScript suppresses errors reported inside .d.ts files, which is
 * exactly where an unresolvable import shows up.
 *
 * Usage: node scripts/check-package-types.mjs
 * Exit code: 0 when every package's public types compile, 1 with the errors.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Every workspace package directory.
 *
 * @returns Absolute paths to each package with a package.json
 */
function packageDirs() {
  const roots = [join(ROOT, 'packages'), join(ROOT, 'packages', 'plugins')];
  const dirs = [];

  for (const parent of roots) {
    if (!existsSync(parent)) continue;

    for (const entry of readdirSync(parent, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;

      const dir = join(parent, entry.name);
      if (existsSync(join(dir, 'package.json'))) dirs.push(dir);
    }
  }

  return dirs;
}

/**
 * Extra consumer code per package, compiled after the namespace import.
 *
 * Each snippet uses the public API the way a host does, against the built
 * declarations. It may import only the package itself and what the package
 * declares (see `dependencyClosure`).
 */
const CONSUMER_SNIPPETS = {
  '@scarlett-player/core': `
import type { LoadOptions, ScarlettPlayer } from '@scarlett-player/core';
declare const player: ScarlettPlayer;
const loadOptions: LoadOptions = { autoplay: false };
export const loaded: Promise<void> = player.load('x.m3u8', loadOptions);
`,
  '@scarlett-player/vue': `
import type { LoadOptions } from '@scarlett-player/core';
import ScarlettPlayerComponent, { useScarlettPlayer } from '@scarlett-player/vue';
import { ref } from 'vue';
declare const exposed: InstanceType<typeof ScarlettPlayerComponent>;
const loadOptions: LoadOptions = { autoplay: false };
export const viaComponent: Promise<void> = exposed.load('x.m3u8', loadOptions);
export const viaComposable: Promise<void> = useScarlettPlayer({
  container: ref<HTMLElement | null>(null),
}).load('x.m3u8', { autoplay: false });
`,
  '@scarlett-player/embed/factory': `
import type { ScarlettPlayer } from '@scarlett-player/core';
import {
  createEmbed,
  parseDataAttributes,
  PARSED_ATTRIBUTES,
  type EmbedConfig,
} from '@scarlett-player/embed/factory';
declare const container: HTMLElement;
const config: Partial<EmbedConfig> = { ...parseDataAttributes(container), src: 'x.m3u8' };
export const created: Promise<ScarlettPlayer | null> = createEmbed(container, config, {
  onCreate(player) {
    const early: ScarlettPlayer = player;
    early.on('playback:play', () => undefined);
  },
});
export const attributes: readonly string[] = PARSED_ATTRIBUTES;
// The factory sets no global, so its types must not declare one: if the
// CDN entries' \`window.ScarlettPlayer\` leaks back in, this directive is unused
// and the check fails with TS2578.
// @ts-expect-error - no window.ScarlettPlayer for factory consumers
export const leaked: unknown = window.ScarlettPlayer;
`,
  '@scarlett-player/element': `
import type { ScarlettPlayer } from '@scarlett-player/core';
import {
  ScarlettPlayerElement,
  TAG_NAME,
  type ScarlettPlayerElementEventMap,
  type ScarlettPlayerPluginsFactory,
} from '@scarlett-player/element';
// The tag is in HTMLElementTagNameMap, so createElement returns the class.
const el: ScarlettPlayerElement = document.createElement(TAG_NAME);
const byTag: ScarlettPlayerElement | null = document.querySelector('scarlett-player');
el.src = 'x.m3u8';
el.src = null;
el.volume = 0.5;
const plugins: ScarlettPlayerPluginsFactory = () => [];
el.plugins = plugins;
export const core: ScarlettPlayer | null = byTag?.player ?? el.player;
export const played: Promise<void> = el.play();
export const loaded: Promise<void> = el.load('y.m3u8', { autoplay: false });
export const destroyed: Promise<void> = el.destroy();
el.addEventListener('ready', (event) => {
  const player: ScarlettPlayer = (event as ScarlettPlayerElementEventMap['ready']).detail;
  player.pause();
});
el.addEventListener('timeupdate', (event) => {
  const time: number = (event as ScarlettPlayerElementEventMap['timeupdate']).detail.currentTime;
  void time;
});
// The DOM map types 'error' as ErrorEvent, so a listener takes Event and casts.
el.addEventListener('error', (event: Event) => {
  const detail = (event as ScarlettPlayerElementEventMap['error']).detail;
  void detail;
});
`,
  '@scarlett-player/react': `
import { createElement, useRef, type ReactElement } from 'react';
import type { QualityLevel, ScarlettPlayer as CorePlayer } from '@scarlett-player/core';
import {
  ScarlettPlayer,
  useScarlettPlayer,
  type ScarlettPlayerEventHandlers,
  type ScarlettPlayerPluginsFactory,
  type ScarlettPlayerProps,
  type ScarlettPlayerRef,
  type UseScarlettPlayerResult,
} from '@scarlett-player/react';
const onTimeUpdate: NonNullable<ScarlettPlayerEventHandlers['onTimeUpdate']> = ({ currentTime }) => {
  const time: number = currentTime;
  void time;
};
const plugins: ScarlettPlayerPluginsFactory = () => [];
// The component, through its ref (createElement: this consumer is .ts, not .tsx).
export function Host(): ReactElement {
  const playerRef = useRef<ScarlettPlayerRef>(null);
  const props: ScarlettPlayerProps = {
    src: 'x.m3u8',
    muted: true,
    volume: 0.5,
    plugins,
    className: 'stage',
    style: { height: 480 },
    onTimeUpdate,
    onReady: (player: CorePlayer) => player.pause(),
    onError: (error) => void error,
  };
  const handle: ScarlettPlayerRef | null = playerRef.current;
  const loaded: Promise<void> | undefined = handle?.load('y.m3u8', { autoplay: false });
  const destroyed: Promise<void> | undefined = handle?.destroy();
  const core: CorePlayer | null = handle?.player ?? null;
  const rate: number | undefined = handle?.playbackRate;
  void [loaded, destroyed, core, rate];
  return createElement(ScarlettPlayer, { ...props, ref: playerRef });
}
// The hook: state values and methods, and a ref for the container.
export function HookHost(): ReactElement {
  const result: UseScarlettPlayerResult = useScarlettPlayer({
    src: 'x.m3u8',
    onLoadedMetadata: ({ duration }) => void duration,
  });
  const levels: QualityLevel[] = result.getQualities();
  const position: number = result.currentTime;
  const played: Promise<void> = result.play();
  void [levels, position, played];
  return createElement('div', { ref: result.containerRef });
}
`,
};

const workspacePackages = packageDirs()
  .map((dir) => ({ dir, manifest: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) }))
  .filter(({ manifest }) => manifest.name);

/** Every workspace package by name, including those that publish no types. */
const byName = new Map(workspacePackages.map((pkg) => [pkg.manifest.name, pkg]));

const packages = workspacePackages.filter(({ manifest }) => manifest.types);

/**
 * What a consumer of one package can actually resolve.
 *
 * A consumer installs the package and, through it, whatever the package
 * declares - nothing else. Mapping every workspace package for every consumer
 * would hide the failure this script exists to catch: a declaration file
 * importing a sibling the manifest never declares resolves fine here and
 * breaks the moment someone installs the package on its own.
 *
 * @param name - Package under test
 * @returns Workspace names it may resolve, and the external ones it declares
 */
function dependencyClosure(name) {
  const workspace = new Set();
  const external = new Set();
  const queue = [name];

  while (queue.length > 0) {
    const current = queue.pop();
    if (workspace.has(current)) continue;
    workspace.add(current);

    const pkg = byName.get(current);
    if (!pkg) continue;

    const declared = {
      ...(pkg.manifest.dependencies ?? {}),
      ...(pkg.manifest.peerDependencies ?? {}),
    };

    for (const dep of Object.keys(declared)) {
      if (byName.has(dep)) queue.push(dep);
      else external.add(dep);
    }
  }

  return { workspace, external };
}

/**
 * The declaration file a bundler-mode consumer gets for one `exports` target.
 *
 * Follows TypeScript's rule: the first condition it recognises wins, and a
 * nested object is followed the same way. Both shapes in this repo resolve:
 * `{ types, import, require }` and `{ import: { types, default }, require }`.
 * A condition that settles on a JavaScript file declares no types.
 *
 * @param target - An `exports` value
 * @returns The types path, or null when the target declares none
 */
function declaredTypes(target) {
  if (typeof target !== 'object' || target === null) return null;

  for (const [condition, value] of Object.entries(target)) {
    if (!['types', 'import', 'default'].includes(condition)) continue;
    if (typeof value === 'string') return condition === 'types' ? value : null;
    return declaredTypes(value);
  }

  return null;
}

/**
 * Every `exports` subpath of a package, split by whether it declares types.
 *
 * @param manifest - The package's manifest
 * @returns Subpaths (`./video`, not `.`) with their types file, and those without
 */
function subpathsOf(manifest) {
  const typed = [];
  const untyped = [];
  const exportsField = manifest.exports;
  if (typeof exportsField !== 'object' || exportsField === null) return { typed, untyped };

  for (const [subpath, target] of Object.entries(exportsField)) {
    if (subpath === '.' || !subpath.startsWith('./')) continue;

    const types = declaredTypes(target);
    if (types) typed.push({ subpath, types });
    else untyped.push(subpath);
  }

  return { typed, untyped };
}

/**
 * One consumer per main entry and per typed subpath, each compiled on its own
 * so one entry's ambient declarations (embed's `window.ScarlettPlayer`) cannot
 * satisfy another's check.
 */
const targets = packages.flatMap(({ dir, manifest }) => [
  { pkg: manifest.name, specifier: manifest.name, types: join(dir, manifest.types) },
  ...subpathsOf(manifest).typed.map(({ subpath, types }) => ({
    pkg: manifest.name,
    specifier: `${manifest.name}/${subpath.slice(2)}`,
    types: join(dir, types),
  })),
]);

const missing = targets.filter(({ types }) => !existsSync(types));
if (missing.length > 0) {
  console.error('Declarations are missing - run `pnpm build` first:');
  for (const { specifier, types } of missing) console.error(`  ${specifier} -> ${types}`);
  process.exit(1);
}

for (const { manifest } of packages) {
  const { untyped } = subpathsOf(manifest);
  if (untyped.length > 0) {
    console.log(`skip ${manifest.name}: ${untyped.join(', ')} (no types declared)`);
  }
}

const scratch = mkdtempSync(join(tmpdir(), 'sp-types-'));
let failed = false;

try {
  for (const { pkg, specifier } of targets) {
    const file = `consumer-${specifier.replace(/[^a-z0-9]+/gi, '-')}.ts`;

    // Scoped to this consumer: the package under test plus its declared
    // dependency closure, so an undeclared sibling stays unresolvable and the
    // import fails here rather than in someone's build.
    const { workspace, external } = dependencyClosure(pkg);
    // Each name and subpath goes where the package's `exports` sends a bundler,
    // never `name/*` -> `dir/*`: that would resolve `embed/factory` to
    // `packages/embed/factory` (nothing) and accept a deep path the package
    // does not export.
    const paths = Object.fromEntries(
      [...workspace].flatMap((name) => {
        const dep = byName.get(name);
        if (!dep) return [];

        const main = declaredTypes(dep.manifest.exports?.['.']) ?? dep.manifest.types;

        return [
          [name, [main ? join(dep.dir, main) : dep.dir]],
          ...subpathsOf(dep.manifest).typed.map(({ subpath, types }) => [
            `${name}/${subpath.slice(2)}`,
            [join(dep.dir, types)],
          ]),
        ];
      })
    );

    // Peer dependencies a consumer would have installed themselves. pnpm
    // installs `vue` and `react` (with `@types/react`) under the declaring
    // package, not at the root, so a consumer snippet importing them needs the
    // package's copy, then the root's.
    const peerCopies = (installed) =>
      [...workspace]
        .map((name) => byName.get(name))
        .filter((dep) => dep && existsSync(join(dep.dir, 'node_modules', installed)))
        .map((dep) => join(dep.dir, 'node_modules', installed))
        .concat(join(ROOT, 'node_modules', installed));

    if (external.has('vue')) paths.vue = peerCopies('vue');

    // `react` ships no types; a consumer's compiler finds `@types/react`.
    if (external.has('react')) {
      paths.react = peerCopies(join('@types', 'react'));
      paths['react/*'] = paths.react.map((dir) => join(dir, '*'));
    }

    writeFileSync(
      join(scratch, file),
      `import * as pkg from '${specifier}';\nexport const used: unknown = pkg;\n` +
        (CONSUMER_SNIPPETS[specifier] ?? '')
    );

    const config = {
      compilerOptions: {
        strict: true,
        noEmit: true,
        module: 'ESNext',
        moduleResolution: 'bundler',
        target: 'ES2020',
        lib: ['ES2020', 'DOM', 'DOM.Iterable'],
        // Third-party declarations only; the packages under test are checked.
        skipDefaultLibCheck: true,
        types: [],
        baseUrl: '.',
        paths,
      },
      include: [file],
    };
    const configFile = join(scratch, `tsconfig.${file}.json`);
    writeFileSync(configFile, JSON.stringify(config, null, 2));

    const result = spawnSync(
      process.execPath,
      [join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', configFile],
      { encoding: 'utf8' }
    );

    // Only errors inside the workspace matter here: a consumer's own toolchain
    // owns whatever its copy of `vue` or the DOM lib reports.
    const errors = `${result.stdout}${result.stderr}`
      .split('\n')
      .filter((line) => line.includes('error TS'))
      .filter((line) => !line.includes(`${join(ROOT, 'node_modules')}`));

    if (errors.length > 0) {
      failed = true;
      console.error(`FAIL ${specifier}`);
      for (const line of errors) console.error(`  ${line.trim()}`);
    } else {
      console.log(`ok   ${specifier}`);
    }
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

if (failed) {
  console.error('\nA published declaration file does not compile for a consumer.');
  process.exit(1);
}

const subpathCount = targets.length - packages.length;
console.log(
  `\n${packages.length} package(s) and ${subpathCount} subpath(s) expose types a consumer can import.`
);
