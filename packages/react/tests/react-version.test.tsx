/**
 * Which React each run really uses.
 *
 * The suite runs twice: on React 19 (vitest.config.ts) and on React 18
 * (vitest.react18.config.ts). pnpm installed `react-dom-18` next to React 19,
 * so its own `require('react')` would find React 19 unless the 18 run
 * redirects it. These assertions read the versions from the modules the
 * component and the tests actually load: `react`, `react-dom`, and the
 * `react` that `react-dom` itself requires.
 */

import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import * as ReactDOMClient from 'react-dom/client';
import { renderToString } from 'react-dom/server';

/** The major version this run is configured for. */
const MAJOR = process.env.SCARLETT_REACT_MAJOR ?? '19';

describe(`React ${MAJOR} run (react ${React.version}, react-dom ${ReactDOM.version})`, () => {
  it('imports react and react-dom of that major', () => {
    expect(React.version.startsWith(`${MAJOR}.`)).toBe(true);
    expect(ReactDOM.version.startsWith(`${MAJOR}.`)).toBe(true);
  });

  it('react-dom requires the same react', () => {
    // The react-dom package this run aliases `react-dom` to, set by the config;
    // its real path, as Node gives a module's requires (pnpm links the name).
    const reactDomDir = realpathSync(process.env.SCARLETT_REACT_DOM_DIR ?? '');
    const fromReactDom = createRequire(`${reactDomDir}/index.js`)('react') as typeof React;
    expect(fromReactDom.version).toBe(React.version);
  });

  it('renders hooks through react-dom/client and react-dom/server', async () => {
    const container = document.createElement('div');
    function Counter(): React.ReactElement {
      const [count] = React.useState(1);
      return <span>{count}</span>;
    }
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const root = ReactDOMClient.createRoot(container);
    await React.act(async () => root.render(<Counter />));
    expect(container.innerHTML).toBe('<span>1</span>');
    await React.act(async () => root.unmount());
    expect(renderToString(<Counter />)).toBe('<span>1</span>');
  });
});
