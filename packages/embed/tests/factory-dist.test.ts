// @vitest-environment node
/**
 * The built `dist/` as a consumer's bundler sees it: the `/factory` subpath
 * and the `sideEffects` field.
 *
 * Needs `pnpm --filter @scarlett-player/embed run build` first. Without a
 * built `dist/` every case is skipped, and the suite title says so, rather
 * than failing on a checkout that has not been built.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, relative, resolve } from 'path';
import { build, type Plugin as VitePlugin, type Rollup } from 'vite';

const PACKAGE_DIR = resolve(__dirname, '..');
const DIST_DIR = join(PACKAGE_DIR, 'dist');
const FACTORY_DIR = join(DIST_DIR, 'factory');
const SOURCE_DIR = join(PACKAGE_DIR, 'src');

const pkg = JSON.parse(readFileSync(join(PACKAGE_DIR, 'package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
  exports: Record<string, { types?: string; import?: string }>;
};

const built = existsSync(join(FACTORY_DIR, 'factory.js')) && existsSync(join(DIST_DIR, 'embed.js'));
const title = built
  ? 'built dist/'
  : 'built dist/ (SKIPPED: dist/factory or dist/embed.js is missing; run `pnpm --filter @scarlett-player/embed run build` first)';

/**
 * Every file under a directory, recursively.
 *
 * @param dir - Directory to walk
 * @returns Absolute file paths
 */
function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

/**
 * The module specifiers a built ES module imports, statically or dynamically.
 *
 * @param code - The module's source
 * @returns Every specifier, in order
 */
function specifiersOf(code: string): string[] {
  const pattern = /(?:\bfrom\s*|\bimport\s*\(?\s*)(["'])([^"']+)\1/g;
  return [...code.matchAll(pattern)].map((match) => match[2]!);
}

/**
 * The package name a bare specifier imports from.
 *
 * @param specifier - A bare specifier, subpath allowed
 * @returns `@scope/name` or `name`
 */
function packageOf(specifier: string): string {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]!;
}

/** Temporary consumer projects, removed after the suite. */
const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

/**
 * Bundle a one-line consumer that imports a specifier for its side effects
 * only, resolving `@scarlett-player/embed` through `node_modules` the way an
 * installed copy resolves, so its `package.json` `sideEffects` applies.
 *
 * @param specifier - What the consumer imports
 * @param plugins - Extra Vite plugins for the consumer build
 * @returns The code of every emitted chunk, joined
 */
async function bundleConsumer(specifier: string, plugins: VitePlugin[] = []): Promise<string> {
  const root = mkdtempSync(join(tmpdir(), 'scarlett-embed-consumer-'));
  tempDirs.push(root);
  mkdirSync(join(root, 'node_modules', '@scarlett-player'), { recursive: true });
  symlinkSync(PACKAGE_DIR, join(root, 'node_modules', '@scarlett-player', 'embed'), 'dir');
  writeFileSync(join(root, 'main.js'), `import '${specifier}';\n`);

  const result = await build({
    configFile: false,
    root,
    logLevel: 'silent',
    plugins,
    build: {
      write: false,
      minify: false,
      modulePreload: false,
      rollupOptions: { input: join(root, 'main.js') },
    },
  });

  const outputs = (Array.isArray(result) ? result : [result]) as Rollup.RollupOutput[];
  return outputs
    .flatMap((output) => output.output)
    .map((file) => (file.type === 'chunk' ? file.code : ''))
    .join('\n');
}

describe.skipIf(!built)(title, () => {
  const factoryFiles = built ? filesUnder(FACTORY_DIR) : [];
  const factoryModules = factoryFiles.filter((file) => file.endsWith('.js'));

  it('emits the factory as ES modules under dist/factory', () => {
    expect(factoryModules.map((file) => relative(FACTORY_DIR, file)).sort()).toEqual(
      expect.arrayContaining(['create-embed.js', 'factory.js', 'parser.js'])
    );
    const exported = pkg.exports['./factory'];
    expect(exported).toEqual({ types: './dist/factory.d.ts', import: './dist/factory/factory.js' });
    expect(existsSync(join(PACKAGE_DIR, exported!.types!))).toBe(true);
    expect(existsSync(join(PACKAGE_DIR, exported!.import!))).toBe(true);
  });

  it('has no relative import that does not resolve inside dist/factory', () => {
    const broken: string[] = [];
    for (const file of factoryModules) {
      for (const specifier of specifiersOf(readFileSync(file, 'utf8'))) {
        if (!specifier.startsWith('.')) continue;
        const target = resolve(dirname(file), specifier);
        if (!existsSync(target) || relative(FACTORY_DIR, target).startsWith('..')) {
          broken.push(`${relative(DIST_DIR, file)} -> ${specifier}`);
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it('leaves every package import to the consumer, and each is a declared dependency', () => {
    const bare = new Set<string>();
    for (const file of factoryModules) {
      for (const specifier of specifiersOf(readFileSync(file, 'utf8'))) {
        if (!specifier.startsWith('.')) bare.add(packageOf(specifier));
      }
    }
    expect(bare.has('@scarlett-player/core')).toBe(true);
    expect(bare.has('@scarlett-player/ui')).toBe(true);
    for (const name of bare) {
      expect(name.startsWith('@scarlett-player/') || name === 'hls.js', name).toBe(true);
      expect(pkg.dependencies[name], `${name} is not in dependencies`).toBeDefined();
    }
  });

  it('carries no inlined copy of core, ui or any other package', () => {
    const maps = factoryFiles.filter((file) => file.endsWith('.js.map'));
    expect(maps.length).toBe(factoryModules.length);
    for (const map of maps) {
      const { sources } = JSON.parse(readFileSync(map, 'utf8')) as { sources: string[] };
      for (const source of sources) {
        const path = resolve(dirname(map), source);
        expect(relative(SOURCE_DIR, path).startsWith('..'), `${relative(DIST_DIR, map)}: ${source}`).toBe(false);
      }
    }

    const code = factoryModules.map((file) => readFileSync(file, 'utf8')).join('\n');
    // core's player class and ui's module-level control registry
    expect(code).not.toMatch(/\bclass ScarlettPlayer\b/);
    expect(code).not.toMatch(/\b(globalRegistry|scopedRegistries)\b/);
  });

  it.each(['@scarlett-player/embed', '@scarlett-player/embed/video', '@scarlett-player/embed/audio'])(
    "a consumer bundle of `import '%s'` keeps auto-init and the global",
    async (specifier) => {
      const code = await bundleConsumer(specifier);

      expect(code).toContain('DOMContentLoaded');
      expect(code).toContain('[data-scarlett-player]');
      expect(code).toMatch(/window\.ScarlettPlayer\s*=/);
    },
    60_000
  );

  it('the auto-init check fails when the package is treated as side-effect free', async () => {
    // The control: the same consumer with every embed dist file marked
    // side-effect free, which is what a plain `"sideEffects": false` does.
    const sideEffectFree: VitePlugin = {
      name: 'mark-embed-side-effect-free',
      enforce: 'post',
      transform(_code, id) {
        return id.startsWith(DIST_DIR) ? { code: _code, moduleSideEffects: false } : null;
      },
    };

    const code = await bundleConsumer('@scarlett-player/embed', [sideEffectFree]);

    expect(code).not.toContain('DOMContentLoaded');
  }, 60_000);
});
