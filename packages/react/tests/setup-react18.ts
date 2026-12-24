/**
 * Setup for the React 18 run (vitest.react18.config.ts) only.
 *
 * pnpm installed `react-dom-18` as `react-dom@18.3.1_react@19.3.1`, so the
 * `require('react')` inside react-dom 18 finds React 19 beside it. Vite's
 * `resolve.alias` cannot reach that call: react-dom is CommonJS and its
 * `require` is Node's own, inlined or not. This resolve hook (Node's
 * synchronous module hooks, `module.registerHooks`, which cover `require` and
 * `import`; Node 22.15 or later) answers `react` and `react/*` asked for from
 * inside react-dom 18 with the React 18 copy, as if it had been resolved from
 * React 18's own directory.
 *
 * tests/react-version.test.tsx proves the result in both runs.
 */

import { realpathSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** What a resolve hook receives about the importing module. */
interface ResolveContext {
  parentURL?: string;
}

/** What a resolve hook returns. */
interface ResolveResult {
  url: string;
  format?: string;
  shortCircuit?: boolean;
}

/**
 * `module.registerHooks`, typed here: the repo's `@types/node` (20) predates
 * it, and this package may not change its dependencies.
 */
type RegisterHooks = (hooks: {
  resolve(
    specifier: string,
    context: ResolveContext,
    nextResolve: (specifier: string, context: ResolveContext) => ResolveResult
  ): ResolveResult;
}) => void;

const registerHooks = (nodeModule as unknown as { registerHooks?: RegisterHooks }).registerHooks;
if (!registerHooks) {
  throw new Error(
    `The React 18 test run needs module.registerHooks (Node 22.15 or later); this is Node ${process.version}`
  );
}

/** `require` as seen from inside the React 18 package: `react` there is React 18. */
const requireFromReact18 = nodeModule.createRequire(
  resolve(realpathSync(resolve(__dirname, '../node_modules/react-18')), 'index.js')
);

/** The real directory of react-dom 18, whose requests are redirected. */
const REACT_DOM_18_URL = pathToFileURL(
  realpathSync(resolve(__dirname, '../node_modules/react-dom-18'))
).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    const fromReactDom18 = context.parentURL?.startsWith(`${REACT_DOM_18_URL}/`) ?? false;
    if (fromReactDom18 && (specifier === 'react' || specifier.startsWith('react/'))) {
      // Resolved here, not by passing another parentURL on: for require(),
      // Node's default step resolves from the original parent module.
      return {
        url: pathToFileURL(requireFromReact18.resolve(specifier)).href,
        format: 'commonjs',
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});
