// A WORD IN A COMMENT IS NEVER A PACKAGE (admin report 2026-12-18, verbatim: "navbharatai me bane games ko open karne par
// hang hote hai, mobile me theek se open nahi hote").
//
// Measured on the open-world starter as the kit writes it, served through the real preview page (the page App Mart and the
// builder's preview both use): the loader asked third-party CDNs for five "packages" that are English, not code, and did not
// start the game until each had failed on three CDN rungs. With a CDN that never answers, the game had not started after
// 40 s; with the fix it starts in under 2 s. The class: the list of packages to download was read from the source TEXT, so a
// message or a comment that contains the word "from" or "import" before a quote was a package. It is now read from each
// module's syntax tree by the server compile, and the browser uses that list for every module the server compiled.
import { describe, it, expect } from 'vitest';
import { precompileModulesWithImports } from '../src/server/runtime/PreviewPrecompile';
import { renderPreview } from '../src/server/runtime/renderPreview';
import { VirtualFileSystem } from '../src/server/project/ProjectModel';
import { recipeFilePool } from '../src/server/lib/gameRecipeLayers';

// The three real lines (kit files fx/audio.ts, play/openWorld.ts, three/citytraffic.ts) the text scan read as imports.
const REAL_LINES = [
  "export function warn(name: string, url: string) { console.warn('[audio] could not load ' + name + ' from ' + url); return false; }",
  "// its kind and size, from \"a 10 km map\" in the request",
  "/** Where a vehicle is: on the street from 'from' to 'to', in the LEFT lane. */",
  "export const why = (m: { id: string }, u: string) => 'the map \"' + m.id + '\" could not be loaded from ' + u + ' at all';",
].join('\n');

const APP: Record<string, string> = {
  'index.html': '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
  'package.json': JSON.stringify({ dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0', three: '^0.180.0' } }),
  'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);\n",
  'src/App.tsx': "import * as THREE from 'three';\nimport type { Object3D } from 'three';\nimport type { Only } from 'a-types-only-package';\nimport { warn } from './words';\n"
    + "export { Vector3 } from 'three';\nexport default function App() { const o: Object3D | Only | null = null; void o; void warn; void import('three/addons/loaders/GLTFLoader.js'); return <p>{THREE.REVISION}</p>; }\n",
  'src/words.ts': REAL_LINES + '\n',
};

/** The loader's own collectBare, cut out of the page that ships and run on the page's own bundle. */
function shippedBareList(html: string): string[] {
  const bundle = JSON.parse(/<script type="application\/json" id="__bundle__">([\s\S]*?)<\/script>/.exec(html)![1]);
  const start = html.indexOf('var IMPORTS = bundle.imports || null;'), end = html.indexOf('function specUrl(spec)');
  expect(start, 'the loader no longer reads bundle.imports').toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  const run = new Function('bundle', 'SOURCES', 'NON_RUNTIME', 'applyAlias', 'isLocalRootSpec', html.slice(start, end) + '\nreturn collectBare();');
  return run(bundle, bundle.modules, /\.(?:test|spec)\.[jt]sx?$/, (s: string) => s, (s: string) => s.startsWith('src/')) as string[];
}

describe('🧬 the packages a page downloads come from its imports, never from its words', () => {
  it('🔴 the real lines: a message and two comments name no package', () => {
    const pre = precompileModulesWithImports({ 'src/words.ts': REAL_LINES })!;
    expect(pre.imports['src/words.ts']).toEqual([]);
  });

  it('every kind of real import is found; a type-only import is not downloaded', () => {
    const pre = precompileModulesWithImports({ 'src/App.tsx': APP['src/App.tsx'], 'src/r.js': "const a = require('lodash/get'); module.exports = a;" })!;
    expect(pre.imports['src/App.tsx'].sort()).toEqual(['./words', 'react/jsx-runtime', 'three', 'three/addons/loaders/GLTFLoader.js']);
    expect(pre.imports['src/r.js']).toEqual(['lodash/get']);
  });

  it('🔴 the page that ships: the loader asks for the app\'s real packages and nothing else', () => {
    const bare = shippedBareList(renderPreview(VirtualFileSystem.fromRecord(APP), 'https://example.test', 'ws-test'));
    expect(bare.sort()).toEqual(['react-dom/client', 'react/jsx-runtime', 'three', 'three/addons/loaders/GLTFLoader.js']);
  });

  it('a module the server did not compile is still scanned, so nothing it imports is lost', () => {
    const html = renderPreview(VirtualFileSystem.fromRecord(APP), 'https://example.test', 'ws-test');
    const bundle = JSON.parse(/id="__bundle__">([\s\S]*?)<\/script>/.exec(html)![1]);
    delete bundle.imports['src/App.tsx'];
    const start = html.indexOf('var IMPORTS = bundle.imports || null;'), end = html.indexOf('function specUrl(spec)');
    const run = new Function('bundle', 'SOURCES', 'NON_RUNTIME', 'applyAlias', 'isLocalRootSpec', html.slice(start, end) + '\nreturn collectBare();');
    expect(run(bundle, bundle.modules, /never/, (s: string) => s, () => false)).toContain('three');
  });

  it('🧮 census: across every file the game kit can write, no "package" is a sentence', () => {
    const files: Record<string, string> = {};
    for (const [path, f] of recipeFilePool()) if (/\.(?:tsx?|jsx?)$/.test(path) && !/\.test\.tsx?$/.test(path)) files[path] = f.content;
    const pre = precompileModulesWithImports(files);
    expect(pre, 'a kit file no longer compiles').not.toBeNull();
    const odd: string[] = [];
    for (const [path, specs] of Object.entries(pre!.imports)) for (const s of specs) if (!/^(?:\.{1,2}\/|@?[\w.-]+(?:\/[\w.@-]+)*$)/.test(s)) odd.push(path + ' → ' + JSON.stringify(s));
    expect(odd).toEqual([]);
    const bare = new Set(Object.values(pre!.imports).flat().filter((s) => !s.startsWith('.')).map((s) => s.split('/')[0]));
    expect([...bare].sort()).toEqual(['cannon-es', 'react', 'three']);
  }, 120_000);
});
