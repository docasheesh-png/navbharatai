/**
 * 🎮 THE FREE STARTER PLAYTEST BENCH (NB-10, owner pt426u 2026-12-06: "han test karo, aur kharcha kiye bina").
 *
 * The weekly game bench (.github/workflows/game-bench-weekly.yml) sends REAL builds to production, and every build is
 * written by a model on the Weak ladder (glm-4.7-flashx → kimi-k2.7-code → glm-5.3), which is paid — about $6 a week.
 * This bench spends NOTHING on models: it lays down the platform's own ready starters exactly as the kit seed does
 * (the same generators, plus the src/App.tsx the platform mounts), bundles each one with esbuild, serves it on
 * 127.0.0.1 and PLAYS it with the platform's own playtest (gamePlaytest.ts) in a headless Chromium with the software
 * renderer (SwiftShader — CPU only, no GPU). No API call, no production, no secrets, no Firestore.
 *
 * What it measures: whether each ready starter still runs, responds to controls, works on a phone-sized screen, stays
 * stable and offers Play again — the part of game quality the platform itself owns. It does NOT measure what a model
 * writes on top of the kit; only the paid live bench can do that.
 *
 *   npx tsx scripts/starter-playtest-bench.ts                 # all starters in the set
 *   STARTER_BENCH_ONLY=quiz,archery npx tsx scripts/starter-playtest-bench.ts
 *   STARTER_BENCH_OUT=dir   result JSON + Markdown (default scripts/bench-results/starter-playtest)
 *   STARTER_BENCH_PLAYWRIGHT=/path/to/playwright/index.js or index.mjs (default: the sandbox tools dir, else the repo)
 *   STARTER_BENCH_CHROMIUM=/path/to/chromium (optional; default: Playwright's own browser)
 * Without a browser the bench still bundles every starter and reports "not played (no browser)" — never a fake pass.
 */
import { mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, symlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { GAME_RECIPES } from '../src/server/lib/gameRecipeLayers';
import { starterMountedAppSource, type StarterMountId } from '../src/server/AgentV3/gameStarterMount';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';
import { generateGame2D } from '../src/server/lib/Game2DGenerator';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { cricketRulesFileSource, CRICKET_RULES_PATH } from '../src/server/lib/BoardGamesGenerator';
import { gamePlaytestModule, gamePlaytestConfig, parsePlaytest, playtestVerdict, replayFromCode } from '../src/server/AgentV3/gamePlaytest';

/** One ready game in the bench: a mounted starter, or a shell game the builder mounts itself (racing road, 3D lane runner). */
export interface StarterBenchCase {
  id: string;
  /** Genre family (genreRegistry) this game stands for. */
  family: string;
  mount?: StarterMountId;
  shellComponent?: 'RacingRoadGame' | 'LaneRunnerGame';
  /** Drawn in the page (DOM), not on a game canvas: the canvas playtest cannot score it, and says so. */
  dom?: 'quiz' | 'idle' | 'farming';
}

/**
 * One ready game per genre family the platform has a ready starter for, plus the other mounted starters, so a slide in
 * any one starter shows up. Board / card / tower-defense / fighting are rules kits the builder writes the game around,
 * so they are not here (nothing ready to play without a model).
 */
export const STARTER_BENCH_SET: readonly StarterBenchCase[] = [
  { id: 'racing-road', family: 'racing', shellComponent: 'RacingRoadGame' },
  { id: 'lane-runner-3d', family: 'runner', shellComponent: 'LaneRunnerGame' },
  { id: 'runner2d', family: 'runner', mount: 'runner2d' },
  { id: 'platformer', family: 'platformer', mount: 'platformer' },
  { id: 'spaceshooter', family: 'shooter', mount: 'spaceshooter' },
  { id: 'zombie', family: 'shooter', mount: 'zombie' },
  { id: 'quiz', family: 'quiz', mount: 'quiz', dom: 'quiz' },
  { id: 'sudoku', family: 'puzzle', mount: 'sudoku' },
  { id: '2048', family: 'puzzle', mount: '2048' },
  { id: 'tetris', family: 'puzzle', mount: 'tetris' },
  { id: 'snake', family: 'snake', mount: 'snake' },
  { id: 'flappy', family: 'arcade', mount: 'flappy' },
  { id: 'breakout', family: 'arcade', mount: 'breakout' },
  { id: 'cricket', family: 'sports-cricket', mount: 'cricket' },
  { id: 'football', family: 'sports-football', mount: 'football' },
  { id: 'basketball', family: 'sports-basketball', mount: 'basketball' },
  { id: 'horror', family: 'horror', mount: 'horror' },
  { id: 'idle', family: 'idle', mount: 'idle', dom: 'idle' },
  { id: 'rhythm', family: 'rhythm', mount: 'rhythm' },
  { id: 'farming', family: 'simulator', mount: 'farming', dom: 'farming' },
  { id: 'busdriving', family: 'simulator', mount: 'busdriving' },
  { id: 'trainsim', family: 'simulator', mount: 'trainsim' },
  { id: 'flightsim', family: 'simulator', mount: 'flightsim' },
  { id: 'archery', family: 'archery', mount: 'archery' },
  { id: 'hideseek', family: 'hide-seek', mount: 'hideseek' },
  { id: 'voxel', family: 'voxel', mount: 'voxel' },
  { id: 'rts', family: 'rts', mount: 'rts' },
  { id: 'physics', family: 'physics-sandbox', mount: 'physics' },
];

const ALL_PUZZLES = ['sudoku', '2048', 'tetris', 'snake', 'flappy', 'breakout'] as const;

/** Every kit file the seed can lay down, plus each starter switched on, plus the cricket rules file the dispatcher writes. PURE-ish (generators only). */
export function kitFilesForBench(): Record<string, string> {
  const files: Record<string, string> = Object.assign({}, ...Object.values(GAME_RECIPES).map((g) => g().files));
  Object.assign(files, generateGameShell(undefined, {
    zombieWavesStarter: true, footballStarter: true, basketballStarter: true, physicsSandboxStarter: true, horrorStarter: true,
    busDrivingStarter: true, trainSimStarter: true, flightSimStarter: true, voxelStarter: true, rtsStarter: true, cricketStarter: true,
  }).files);
  Object.assign(files, generateGame2D(undefined, { platformerStarter: true, runner2DStarter: true, spaceShooterStarter: true, archeryStarter: true, hideSeekStarter: true }).files);
  Object.assign(files, generateGameRuntime(undefined, { puzzleStarters: [...ALL_PUZZLES], rhythmStarter: true, idleStarter: true, quizStarter: true, farmingStarter: true } as never).files);
  files[CRICKET_RULES_PATH] = cricketRulesFileSource('cricket game');
  return files;
}

/** src/App.tsx for a bench case: the platform's own mounted-starter App, or a plain render of a shell game. */
export function benchAppSource(c: StarterBenchCase): string {
  if (c.mount) return starterMountedAppSource(c.mount);
  const g = c.shellComponent!;
  return `import { ${g} } from './game/${g}';\n\nexport default function App() {\n  return <${g} />;\n}\n`;
}

const MAIN = "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);\n";
const INDEX = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;height:100%;background:#000}</style></head><body><div id="root"></div><script type="module" src="/bundle.js"></script></body></html>';

export interface StarterBenchRow {
  id: string;
  family: string;
  bundled: boolean;
  bundleError?: string;
  played: 'played-ok' | 'played-issues' | 'not-played' | 'drawn-in-page';
  code?: string;
  score?: number | null;
  weakest?: string | null;
  fps?: number | null;
  moves?: Array<{ label: string; change: number }>;
  idle?: number;
  errorCount?: number;
  why?: string;
  domNote?: string;
  seconds?: number;
}

/** Hard stop for one playtest process (the playtest's own budget is 90 s; this also covers a hung browser launch). */
export const PLAYTEST_HARD_TIMEOUT_MS = 240_000;

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function writeProject(dir: string, kit: Record<string, string>, c: StarterBenchCase): void {
  rmSync(dir, { recursive: true, force: true });
  for (const [p, content] of Object.entries(kit)) { const f = join(dir, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, content); }
  writeFileSync(join(dir, 'src/App.tsx'), benchAppSource(c));
  writeFileSync(join(dir, 'src/main.tsx'), MAIN);
  writeFileSync(join(dir, 'index.html'), INDEX);
  try { symlinkSync(join(REPO, 'node_modules'), join(dir, 'node_modules')); } catch { /* exists */ }
}

function bundle(dir: string): { ok: boolean; error?: string } {
  try {
    execFileSync(join(REPO, 'node_modules/.bin/esbuild'), ['src/main.tsx', '--bundle', '--format=esm', '--outfile=bundle.js', '--log-level=error', '--jsx=automatic'], { cwd: dir, stdio: 'pipe' });
    return { ok: true };
  } catch (e) {
    const err = e as { stderr?: Buffer | string; message?: string };
    return { ok: false, error: String(err.stderr ?? err.message ?? e).split('\n').filter(Boolean).slice(0, 3).join(' | ').slice(0, 400) };
  }
}

function serve(dir: string): Promise<{ base: string; close: () => void }> {
  const server = http.createServer((q, r) => {
    const path = (q.url ?? '/').split('?')[0];
    const file = path === '/bundle.js' ? join(dir, 'bundle.js') : join(dir, 'index.html');
    if (!existsSync(file)) { r.writeHead(404); r.end('no'); return; }
    r.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'text/html' });
    r.end(readFileSync(file));
  });
  return new Promise((res) => server.listen(0, '127.0.0.1', () => res({ base: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, close: () => server.close() })));
}

function playwrightPath(): string | null {
  const fromEnv = process.env.STARTER_BENCH_PLAYWRIGHT?.trim();
  const candidates = [fromEnv, '/home/user/.e-tools/node_modules/playwright/index.js', join(REPO, 'node_modules/playwright/index.js'), join(REPO, 'node_modules/playwright/index.mjs')].filter(Boolean) as string[];
  return candidates.find((p) => existsSync(p)) ?? null;
}

/**
 * Runs one playtest script in its OWN process group and hard-stops the whole group (the browser included) after
 * PLAYTEST_HARD_TIMEOUT_MS. Without the group kill a surviving Chromium keeps the output pipe open and the bench waits
 * for it (basketball and flightsim sat 7+ minutes in the first local run).
 */
function runPlaytestProcess(script: string): Promise<{ stdout: string; timedOut: boolean }> {
  return new Promise((res) => {
    const child = spawn(process.execPath, [script], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let timedOut = false;
    let done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(timer); res({ stdout, timedOut }); } };
    const killGroup = () => { if (child.pid) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } } };
    const timer = setTimeout(() => { timedOut = true; killGroup(); setTimeout(finish, 2000); }, PLAYTEST_HARD_TIMEOUT_MS);
    child.stdout?.on('data', (d: Buffer) => { if (stdout.length < 64 * 1024 * 1024) stdout += d.toString(); });
    child.on('error', finish);
    child.on('close', () => { killGroup(); finish(); });
  });
}

async function play(dir: string, pw: string): Promise<{ run: ReturnType<typeof parsePlaytest> | null; error?: string }> {
  const srv = await serve(dir);
  try {
    const script = join(dir, 'playtest.mjs');
    const cfg = gamePlaytestConfig(srv.base) as Record<string, unknown>;
    const chromium = process.env.STARTER_BENCH_CHROMIUM?.trim();
    if (chromium) cfg.browserArgs = [...((cfg.browserArgs as string[]) ?? [])];
    let module = gamePlaytestModule(cfg, `import playwright from '${pw}';\nconst { chromium } = playwright;`);
    if (chromium) {
      // Optional explicit browser binary (e.g. a system Chrome). Only the launch line changes.
      module = module.replace('chromium.launch({ args: cfg.browserArgs })', `chromium.launch({ args: cfg.browserArgs, executablePath: ${JSON.stringify(chromium)} })`);
    }
    writeFileSync(script, module);
    // Own process group, so a timeout kills the browser too (a surviving Chromium holds the output pipe open and the
    // bench would wait for it: basketball/flightsim sat 7+ min in the first local run). SIGKILL: nothing to clean up.
    const { stdout, timedOut } = await runPlaytestProcess(script);
    const run = parsePlaytest(stdout);
    if (!run && timedOut) return { run: null, error: `the playtest browser did not finish within ${PLAYTEST_HARD_TIMEOUT_MS / 1000} s and was stopped` };
    return { run };
  } catch (e) {
    return { run: null, error: String((e as Error).message ?? e).slice(0, 300) };
  } finally {
    srv.close();
  }
}

export function starterBenchMarkdown(rows: readonly StarterBenchRow[], browser: boolean): string {
  const lines = ['## Free starter playtest bench (no model calls)', ''];
  lines.push(browser ? 'Headless Chromium with the software renderer (CPU only).' : 'No browser was available: starters were bundled only, none was played.');
  lines.push('', '| starter | family | bundled | played | score | weakest | fps |', '|---|---|---|---|---|---|---|');
  for (const r of rows) {
    lines.push(`| ${r.id} | ${r.family} | ${r.bundled ? 'yes' : 'NO'} | ${r.played} | ${r.score ?? '—'} | ${r.weakest ?? '—'} | ${r.fps ?? '—'} |`);
  }
  const ok = rows.filter((r) => r.played === 'played-ok').length;
  const issues = rows.filter((r) => r.played === 'played-issues').length;
  const not = rows.filter((r) => r.played === 'not-played').length;
  const dom = rows.filter((r) => r.played === 'drawn-in-page').length;
  lines.push('', `Played OK: ${ok} · played with issues: ${issues} · not played: ${not} · drawn in the page (canvas playtest does not score it): ${dom} · starters: ${rows.length}. Model spend: $0.`);
  return lines.join('\n');
}

async function main(): Promise<void> {
  const only = (process.env.STARTER_BENCH_ONLY ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const set = only.length ? STARTER_BENCH_SET.filter((c) => only.includes(c.id)) : STARTER_BENCH_SET;
  if (only.length && set.length !== only.length) {
    const known = new Set(STARTER_BENCH_SET.map((c) => c.id));
    console.error(`STARTER_BENCH_ONLY names unknown starters: ${only.filter((o) => !known.has(o)).join(', ')}. Known: ${[...known].join(', ')}`);
    process.exit(2);
  }
  const outDir = process.env.STARTER_BENCH_OUT?.trim() || join(REPO, 'scripts/bench-results/starter-playtest');
  mkdirSync(outDir, { recursive: true });
  const work = join(tmpdir(), `nbai-starter-bench-${process.pid}`);
  const kit = kitFilesForBench();
  const pw = playwrightPath();
  const rows: StarterBenchRow[] = [];
  for (const c of set) {
    const t0 = Date.now();
    const dir = join(work, c.id);
    writeProject(dir, kit, c);
    const b = bundle(dir);
    const row: StarterBenchRow = { id: c.id, family: c.family, bundled: b.ok, played: 'not-played' };
    if (!b.ok) row.bundleError = b.error;
    else if (!pw) row.why = 'no browser (Playwright not found)';
    else {
      const { run, error } = await play(dir, pw);
      if (!run) { row.why = error ?? 'playtest wrote no result'; }
      else {
        const files: Record<string, string> = {};
        for (const [p, content] of Object.entries(kit)) files[p] = content;
        files['src/App.tsx'] = benchAppSource(c);
        const v = playtestVerdict(run, replayFromCode(files));
        row.code = v.code;
        row.played = v.code === 'GAME_PLAYTEST_OK' ? 'played-ok' : v.code === 'GAME_PLAYTEST_ISSUES' ? 'played-issues' : 'not-played';
        // A game drawn in the page (quiz, idle, farming) has no game canvas, so the canvas playtest cannot score it. Say that,
        // instead of a bare "not played" that reads like a broken starter. Never a pass and never a score.
        if (c.dom && row.played === 'not-played') {
          row.played = 'drawn-in-page';
          row.domNote = `This ${c.dom} game is drawn in the page, not on a game canvas, so the canvas playtest does not score it.`;
        }
        row.score = v.score?.overall ?? null;
        row.weakest = v.score?.weakest ?? null;
        row.fps = typeof run.fps === 'number' ? Math.round(run.fps * 10) / 10 : null;
        // Evidence for a "did not respond" line: how much the picture changed for each control, the idle change, and errors.
        const r = run as unknown as { moves?: Array<{ label: string; change: number }>; idle?: number; errorCount?: number; errors?: unknown[] };
        if (Array.isArray(r.moves)) row.moves = r.moves.map((m) => ({ label: String(m.label), change: Number(m.change) }));
        if (typeof r.idle === 'number') row.idle = r.idle;
        if (typeof r.errorCount === 'number') row.errorCount = r.errorCount;
        if (row.played !== 'played-ok') row.why = (row.domNote ? row.domNote + ' ' : '') + v.message.slice(0, 300);
      }
    }
    row.seconds = Math.round((Date.now() - t0) / 100) / 10;
    rows.push(row);
    console.log(`${row.id}: bundled=${row.bundled} ${row.played}${row.score != null ? ` score=${row.score}` : ''}${row.why ? ` — ${row.why}` : ''}`);
  }
  const md = starterBenchMarkdown(rows, !!pw);
  writeFileSync(join(outDir, 'starter-playtest.json'), JSON.stringify({ startedAt: new Date().toISOString(), browser: !!pw, modelSpendUsd: 0, rows }, null, 2));
  writeFileSync(join(outDir, 'starter-playtest.md'), md + '\n');
  console.log('\n' + md);
  rmSync(work, { recursive: true, force: true });
}

if (process.argv[1] && /starter-playtest-bench\.(ts|mjs|js)$/.test(process.argv[1])) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
