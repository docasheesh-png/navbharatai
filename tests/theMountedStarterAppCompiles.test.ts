/**
 * ▶️ Owner priority 3a: the src/App.tsx the platform writes to mount a ready starter must typecheck beside the kit and
 * that starter (strict on), for every wave-1 starter.
 */
import { describe, it, expect, afterAll } from 'vitest';
import ts from 'typescript';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { GAME_RECIPES } from '../src/server/lib/gameRecipeLayers';
import { STARTER_MOUNTS, starterMountedAppSource, type StarterMountId } from '../src/server/AgentV3/gameStarterMount';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';
import { generateGame2D } from '../src/server/lib/Game2DGenerator';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { generateGenreKits } from '../src/server/lib/GameGenreKitsGenerator';
import { generateBoardGames } from '../src/server/lib/BoardGamesGenerator';

const DIR = join(__dirname, `.tmp-mounted-starter-${process.pid}`);
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

function threeShim(sources: string[]): string {
  const names = new Set<string>();
  for (const s of sources) for (const m of s.matchAll(/THREE\.([A-Za-z_]\w*)/g)) names.add(m[1]);
  const members = [...names].sort().map((n) => `  export const ${n}: any;\n  export type ${n}<A = any, B = any, C = any, D = any> = any;`);
  return `declare module 'three' {\n${members.join('\n')}\n}\ndeclare module 'three/addons/*' { const x: any; export = x; }\n`;
}

const REACT_SHIM = `declare module 'react' {
  export function useEffect(fn: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useRef<T>(initial: T | null): { current: T | null };
  export function useState<T>(initial: T | (() => T)): [T, (v: T | ((p: T) => T)) => void];
  export type CSSProperties = Record<string, string | number | undefined>;
  const React: any; export default React;
}
declare module 'react/jsx-runtime' { export const jsx: any; export const jsxs: any; export const Fragment: any; }
interface ImportMeta { glob: any; env: any; }
declare namespace JSX { interface IntrinsicElements { [name: string]: any } interface IntrinsicAttributes { key?: unknown } type Element = any; }
`;

const ALL_PUZZLES = ['sudoku', '2048', 'tetris', 'snake', 'flappy', 'breakout'] as const;

describe('the mounted starter App typechecks', () => {
  it('for every wave-1 starter', () => {
    const files: Record<string, string> = Object.assign({}, ...Object.values(GAME_RECIPES).map((g) => g().files));
    Object.assign(files, generateGameShell(undefined, { zombieWavesStarter: true, footballStarter: true, basketballStarter: true, physicsSandboxStarter: true, horrorStarter: true, busDrivingStarter: true, trainSimStarter: true, flightSimStarter: true, voxelStarter: true, rtsStarter: true, cricketStarter: true }).files);
    Object.assign(files, generateGame2D(undefined, { platformerStarter: true, runner2DStarter: true, spaceShooterStarter: true, archeryStarter: true, hideSeekStarter: true }).files);
    Object.assign(files, generateGameRuntime(undefined, { puzzleStarters: [...ALL_PUZZLES], rhythmStarter: true, idleStarter: true, quizStarter: true, farmingStarter: true, customStarter: true } as never).files);
    Object.assign(files, generateGenreKits(undefined, { fightingStarter: true, towerDefenseStarter: true }).files);
    Object.assign(files, generateBoardGames(undefined, { boardTableStarter: true, boardMode: 'chess' }).files);
    const ids = Object.keys(STARTER_MOUNTS) as StarterMountId[];
    const missing = ids.filter((id) => typeof files[STARTER_MOUNTS[id].path] !== 'string');
    expect(missing, 'starter files on disk').toEqual([]);
    const apps: string[] = [];
    for (const id of ids) {
      const p = `src/Mounted_${id.replace(/[^a-z0-9]/gi, '_')}.tsx`;
      files[p] = starterMountedAppSource(id);
      apps.push(p);
    }
    files['app-shims.d.ts'] = threeShim(Object.values(files)) + REACT_SHIM;
    rmSync(DIR, { recursive: true, force: true });
    for (const [p, c] of Object.entries(files)) { const f = join(DIR, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, c); }
    const program = ts.createProgram(Object.keys(files).map((p) => join(DIR, p)), {
      target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
      lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], jsx: ts.JsxEmit.ReactJSX,
      strict: true, isolatedModules: true, allowImportingTsExtensions: true, noEmit: true, skipLibCheck: true, types: [],
    });
    const wanted = new Set(apps.map((p) => join(DIR, p)));
    const errors = ts.getPreEmitDiagnostics(program)
      .filter((d) => d.file && wanted.has(d.file.fileName))
      .map((d) => { const at = d.file!.getLineAndCharacterOfPosition(d.start ?? 0); return `${d.file!.fileName.split('/').pop()}:${at.line + 1} TS${d.code} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`; });
    expect(errors).toEqual([]);
  }, 120_000);
});
