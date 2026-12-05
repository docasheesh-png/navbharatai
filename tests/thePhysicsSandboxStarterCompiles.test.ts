import { describe, it, expect, afterAll } from 'vitest';
import ts from 'typescript';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { GAME_RECIPES } from '../src/server/lib/gameRecipeLayers';
import { generatePhysicsSandboxStarter } from '../src/server/lib/GamePhysicsSandboxStarter';

// Game-maker plan P5 (E5 #12): the physics sandbox starter is written into the user's app beside the kit, so it must
// typecheck there (strict on, as the strict-trial cohort). `three` and `react` have no type package here, so they are
// declared with every member the kit and the starter touch as `any`; what stays checked is the KIT's own names.
const DIR = join(__dirname, `.tmp-physics-sandbox-starter-${process.pid}`);
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

function threeShim(sources: string[]): string {
  const names = new Set<string>();
  for (const s of sources) for (const m of s.matchAll(/THREE\.([A-Za-z_]\w*)/g)) names.add(m[1]);
  const members = [...names].sort().map((n) => `  export const ${n}: any;\n  export type ${n}<A = any, B = any, C = any, D = any> = any;`);
  return `declare module 'three' {\n${members.join('\n')}\n}\ndeclare module 'three/addons/*' { const x: any; export = x; }\n`;
}

const REACT_SHIM = `declare module 'react' {
  export function useEffect(fn: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useRef<T>(initial: T): { current: T };
  export function useState<T>(initial: T | (() => T)): [T, (v: T | ((p: T) => T)) => void];
  export type CSSProperties = Record<string, string | number | undefined>;
  const React: any; export default React;
}
declare module 'react/jsx-runtime' { export const jsx: any; export const jsxs: any; export const Fragment: any; }
interface ImportMeta { glob: any; env: any; }
declare namespace JSX { interface IntrinsicElements { [name: string]: any } interface IntrinsicAttributes { key?: unknown } type Element = any; }
`;

describe('the physics sandbox starter typechecks beside the runtime', () => {
  it('has no type errors', () => {
    const files: Record<string, string> = Object.assign({}, ...Object.values(GAME_RECIPES).map((g) => g().files));
    const sandbox = generatePhysicsSandboxStarter().files;
    Object.assign(files, sandbox);
    files['app-shims.d.ts'] = threeShim(Object.values(files)) + REACT_SHIM;
    rmSync(DIR, { recursive: true, force: true });
    for (const [p, c] of Object.entries(files)) { const f = join(DIR, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, c); }
    const program = ts.createProgram(Object.keys(files).map((p) => join(DIR, p)), {
      target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
      lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], jsx: ts.JsxEmit.ReactJSX,
      strict: true, isolatedModules: true, allowImportingTsExtensions: true, noEmit: true, skipLibCheck: true, types: [],
    });
    const wanted = new Set(Object.keys(sandbox).map((p) => join(DIR, p)));
    const errors = ts.getPreEmitDiagnostics(program)
      .filter((d) => d.file && wanted.has(d.file.fileName))
      .map((d) => { const at = d.file!.getLineAndCharacterOfPosition(d.start ?? 0); return `${d.file!.fileName.split('/').pop()}:${at.line + 1} TS${d.code} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`; });
    expect(errors).toEqual([]);
  }, 120_000);
});
