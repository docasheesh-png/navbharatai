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
import { generateGenreKits } from '../src/server/lib/GameGenreKitsGenerator';
import { generateBoardGames } from '../src/server/lib/BoardGamesGenerator';
import { cricketRulesFileSource, CRICKET_RULES_PATH } from '../src/server/lib/BoardGamesGenerator';
import { gamePlaytestModule, gamePlaytestConfig, parsePlaytest, playtestVerdict, replayFromCode, DIMENSION_WEIGHTS } from '../src/server/AgentV3/gamePlaytest';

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
 * any one starter shows up, including the fighting, tower-defense, board-table and custom starters.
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
  { id: 'fighting', family: 'fighting', mount: 'fighting' },
  { id: 'towerdefense', family: 'tower-defense', mount: 'towerdefense' },
  { id: 'boardtable', family: 'board', mount: 'boardtable' },
  { id: 'custom', family: 'unknown', mount: 'custom' },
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
  Object.assign(files, generateGameRuntime(undefined, { puzzleStarters: [...ALL_PUZZLES], rhythmStarter: true, idleStarter: true, quizStarter: true, farmingStarter: true, customStarter: true } as never).files);
  Object.assign(files, generateGenreKits(undefined, { fightingStarter: true, towerDefenseStarter: true }).files);
  Object.assign(files, generateBoardGames(undefined, { boardTableStarter: true, boardMode: 'chess' }).files);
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
  /** What the read-only state hook saw (NB-10). */
  state?: StateEvidence;
  /** Pixel verdict from the playtest, when the bench verdict differs. */
  pixelVerdict?: string;
  stateCleared?: string[];
  /** The picture-based score, when the bench recomputed the score with the state hook. */
  pixelScore?: number | null;
  /** Bench dimensions after the state hook adjustment. */
  dimensions?: Record<string, number>;
  /** The playtest copy could not be given the state probe (an anchor in the generated playtest moved). */
  stateProbeMissing?: boolean;
  /** Games drawn in the page: what clicking / tapping the page buttons did to the state hook. */
  dom?: DomProbeResult;
}

/** Hard stop for one playtest process (the playtest's own budget is 90 s; this also covers a hung browser launch). */
export const PLAYTEST_HARD_TIMEOUT_MS = 240_000;
/** The playtest clock for the bench's own copy of the playtest script (the production playtest budget is 90 s). */
export const BENCH_PLAYTEST_BUDGET_MS = 180_000;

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
function runPlaytestProcess(script: string, hardTimeoutMs = PLAYTEST_HARD_TIMEOUT_MS): Promise<{ stdout: string; timedOut: boolean }> {
  return new Promise((res) => {
    const child = spawn(process.execPath, [script], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let timedOut = false;
    let done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(timer); res({ stdout, timedOut }); } };
    const killGroup = () => { if (child.pid) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } } };
    const timer = setTimeout(() => { timedOut = true; killGroup(); setTimeout(finish, 2000); }, hardTimeoutMs);
    child.stdout?.on('data', (d: Buffer) => { if (stdout.length < 64 * 1024 * 1024) stdout += d.toString(); });
    // Drain stderr too: an unread pipe fills (64 KB) and the child then blocks on its next write.
    child.stderr?.resume();
    child.on('error', finish);
    child.on('close', () => { killGroup(); finish(); });
  });
}

/**
 * 🎯 STATE-HOOK EVIDENCE (NB-10). The playtest's Controls score compares PICTURES, so a small player in a big scene can move
 * (the read-only window.__nbGame.state() hook shows it) while the pixels barely change — a false "did not respond".
 * The bench adds, to ITS OWN copy of the playtest script only (production playtest untouched), a read of the state hook
 * before and after each keyboard/mouse control and around the phone touch test. Volatile fields that move by themselves
 * (timers, countdowns) are dropped before comparing.
 */
export const STATE_PROBE_SNIPPET = `
  // NB-10 bench: read-only state hook snapshots.
  const nbReadState = async (pg) => { try { return await Promise.race([pg.evaluate(() => { const g = window.__nbGame; if (!g || typeof g.state !== 'function') return null; try { return JSON.parse(JSON.stringify(g.state())); } catch (e) { return null; } }), new Promise((r) => setTimeout(() => r(null), 3000))]); } catch (e) { return null; } };
  const nbState = { idleBefore: null, idleAfter: null, steps: [], phone: null };
  nbState.idleBefore = await nbReadState(page);
  await page.waitForTimeout(700);
  nbState.idleAfter = await nbReadState(page);
`;

const STATE_STEP_OLD = `  const step = async (label, act) => {
    await act();`;
const STATE_STEP_NEW = `  const step = async (label, act) => {
    const nbS0 = await nbReadState(page);
    await act();
    const nbS1 = await nbReadState(page);
    nbState.steps.push({ label, before: nbS0, after: nbS1 });`;

const STATE_PHONE_OLD = `    const t2 = await shot(mp, mbox);
    out.touchIdle = Math.round(tIdle * 100) / 100;`;
const STATE_PHONE_NEW = `    const t2 = await shot(mp, mbox);
    nbState.phone = { before: nbPhoneS1 ?? null, after: await nbReadState(mp) };
    out.touchIdle = Math.round(tIdle * 100) / 100;`;

const STATE_PHONE_IDLE_OLD = `    const t1 = await shot(mp, mbox);
    const tIdle = (await compare(mp, t0, t1)).change;`;
const STATE_PHONE_IDLE_NEW = `    const t1 = await shot(mp, mbox);
    const nbPhoneS1 = await nbReadState(mp);
    const tIdle = (await compare(mp, t0, t1)).change;`;

const STATE_OUT_OLD = `\n  say(out);\n} catch (e) {`;
const STATE_OUT_NEW = `\n  try { out.nbState = nbState; } catch (e) { /* probe only */ }\n  say(out);\n} catch (e) {`;



// ── NB-10 (second bench pass): three probes the playtest's own gestures miss ─────────────────────────────────────────────
// 1. SWIPE PUZZLES (snake, 2048, Tetris) count a swipe only when the finger lifts within 800 ms of touching down. The phone
//    stage's joystick probe holds the finger for 600 ms after moving it (~850 ms in all), so it never reads as a swipe and
//    the phone score was 0. The bench adds quick swipes (up, then left) after that probe, before the phone snapshot, dispatched inside the
//    page so touch-to-lift is a few ms even when the machine is loaded.
// 2. HIDE-AND-SEEK covers the screen for a 5 s "Counting…" phase after Play and ignores movement until it ends. The bench
//    waits (at most 8 s) until the state hook says counting is over, on the desktop page and on the phone page.
// 3. PHYSICS SANDBOX places props when the ground is clicked; arrows and drags do nothing there. The bench adds a
//    "ground click" control (five clicks on the ground) to the desktop control steps.
const QUICK_PHONE_SWIPE_OLD = `    await mp.touchscreen.tap(mbox.x + mbox.w * 0.85, mbox.y + mbox.h * 0.8).catch(() => {});
    await mp.waitForTimeout(300);
    const t2 = await shot(mp, mbox);`;
const QUICK_PHONE_SWIPE_NEW = `    await mp.touchscreen.tap(mbox.x + mbox.w * 0.85, mbox.y + mbox.h * 0.8).catch(() => {});
    await mp.waitForTimeout(300);
    // NB-10 bench: quick swipes (up, then left) dispatched INSIDE the page as pointer events straight on the canvas, so the
    // touch-to-lift time is a few ms whatever the machine load. Swipe puzzles ignore a swipe that lasts 800 ms or more, and
    // touch events sent from outside through CDP took ~2 s per step on a loaded machine (measured).
    try {
      const nbSwipe = (dx, dy) => mp.evaluate(([dx, dy]) => {
        const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
        if (!c) return false;
        const r = c.getBoundingClientRect();
        const x0 = r.left + r.width * 0.5, y0 = r.top + r.height * 0.55;
        const mk = (type, x, y) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 });
        c.dispatchEvent(mk('pointerdown', x0, y0));
        c.dispatchEvent(mk('pointermove', x0 + dx / 2, y0 + dy / 2));
        c.dispatchEvent(mk('pointermove', x0 + dx, y0 + dy));
        c.dispatchEvent(mk('pointerup', x0 + dx, y0 + dy));
        return true;
      }, [dx, dy]);
      await nbSwipe(0, -120);
      await mp.waitForTimeout(500);
      await nbSwipe(-120, 0);
      await mp.waitForTimeout(500);
    } catch (e) { /* probe only */ }
    const t2 = await shot(mp, mbox);`;

const nbCounting = (pg: string) => `${pg}.evaluate(() => { try { const g = window.__nbGame; const s = g && typeof g.state === 'function' ? g.state() : null; return !!(s && s.hideSeek && s.hideSeek.counting); } catch (e) { return false; } }).catch(() => false)`;
const waitCounting = (pg: string) => `  // NB-10 bench: hide-and-seek — wait past the "Counting…" phase (at most 8 s).
  for (let nbC = 0; nbC < 16 && await ${nbCounting(pg)}; nbC++) await ${pg}.waitForTimeout(500);
`;
const COUNT_DESKTOP_OLD = `  enter('driving it with the keyboard');
`;
const COUNT_PHONE_OLD = `    const t0 = await shot(mp, mbox);
`;

const GROUND_OLD = `  out.moves = moves;
`;
const GROUND_NEW = `  // NB-10 bench: physics sandbox — clicking the ground places props (the game's own control).
  await step('ground click', async () => {
    for (const [gx, gy] of [[0.3, 0.4], [0.5, 0.5], [0.7, 0.4], [0.4, 0.62], [0.6, 0.62]]) {
      await page.mouse.click(box.x + box.w * gx, box.y + box.h * gy).catch(() => {});
      await page.waitForTimeout(350);
    }
  });
  out.moves = moves;
`;

export interface BenchProbeOptions {
  /** Hide-and-seek: wait past the counting phase before the controls. */
  waitForCounting?: boolean;
  /** Physics sandbox: add a ground-click control. */
  groundClicks?: boolean;
}

// When the playtest clock runs out after the keyboard stage, the watchdog sends what was measured and exits before the end
// of the script — so the state snapshots are attached there too.
const STATE_PARTIAL_OLD = `    say({ ...out, ok: true, partial: true, unfinished: out.stage, phoneChecked: out.phoneChecked === true });`;
const STATE_PARTIAL_NEW = `    try { if (typeof nbState !== 'undefined') out.nbState = nbState; } catch (e) { /* probe only */ }
    say({ ...out, ok: true, partial: true, unfinished: out.stage, phoneChecked: out.phoneChecked === true });`;

/** Adds the state-hook probe to a generated playtest module. Returns the module unchanged (and ok=false) if an anchor moved. */
export function instrumentPlaytestForState(module: string, opts: BenchProbeOptions = {}): { module: string; ok: boolean } {
  const anchors: Array<[string, string]> = [
    [`  const moves = [];\n  let prev = b;\n`, `  const moves = [];\n  let prev = b;\n${STATE_PROBE_SNIPPET}`],
    [QUICK_PHONE_SWIPE_OLD, QUICK_PHONE_SWIPE_NEW],
    [STATE_STEP_OLD, STATE_STEP_NEW],
    [STATE_PHONE_IDLE_OLD, STATE_PHONE_IDLE_NEW],
    [STATE_PHONE_OLD, STATE_PHONE_NEW],
    [STATE_OUT_OLD, STATE_OUT_NEW],
    [STATE_PARTIAL_OLD, STATE_PARTIAL_NEW],
  ];
  if (opts.waitForCounting) {
    anchors.push([COUNT_DESKTOP_OLD, COUNT_DESKTOP_OLD + waitCounting('page')]);
    anchors.push([COUNT_PHONE_OLD, waitCounting('mp').replace(/^  /gm, '    ') + COUNT_PHONE_OLD]);
  }
  if (opts.groundClicks) anchors.push([GROUND_OLD, GROUND_NEW]);
  let out = module;
  for (const [a, b] of anchors) {
    if (out.split(a).length !== 2) return { module, ok: false };
    out = out.replace(a, b);
  }
  return { module: out, ok: true };
}

/** Fields of the state hook that change by themselves (timers), so they never prove a control worked. */
const VOLATILE_STATE_KEY = /^(timeLeft|time|elapsed|elapsedMs|remaining|countdown|counting|timer|clock|fps|t)$/i;

type Leaves = Map<string, string>;

/** Flattens a state snapshot to leaf paths ("player.x", "snake.dir", "board[1][2]"), volatile timer keys dropped. PURE. */
export function stateLeaves(v: unknown, prefix = '', out: Leaves = new Map()): Leaves {
  if (Array.isArray(v)) {
    v.forEach((x, i) => stateLeaves(x, `${prefix}[${i}]`, out));
    if (v.length === 0) out.set(prefix, '[]');
    return out;
  }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as Record<string, unknown>).sort();
    let n = 0;
    for (const k of keys) {
      if (VOLATILE_STATE_KEY.test(k)) continue;
      n++;
      stateLeaves((v as Record<string, unknown>)[k], prefix ? `${prefix}.${k}` : k, out);
    }
    if (n === 0) out.set(prefix, '{}');
    return out;
  }
  const val = typeof v === 'number' ? (Number.isFinite(v) ? String(Math.round(v * 100) / 100) : 'null') : JSON.stringify(v ?? null);
  out.set(prefix, val);
  return out;
}

/** Stable JSON of a state snapshot with volatile fields removed and numbers rounded. PURE. */
export function stableStateJson(v: unknown): string {
  return JSON.stringify([...stateLeaves(v).entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** Leaf paths whose value differs between two snapshots (a path missing on one side counts as different). PURE. */
export function changedPaths(a: unknown, b: unknown): string[] {
  const la = stateLeaves(a);
  const lb = stateLeaves(b);
  const paths = new Set([...la.keys(), ...lb.keys()]);
  return [...paths].filter((p) => la.get(p) !== lb.get(p)).sort();
}

export interface StateProbe {
  idleBefore?: unknown;
  idleAfter?: unknown;
  steps?: Array<{ label: string; before: unknown; after: unknown }>;
  phone?: { before: unknown; after: unknown } | null;
}

export interface StateEvidence {
  /** The page exposes the read-only state hook. */
  hook: boolean;
  /** Paths of the state that changed by themselves between two idle reads (moving enemies, the snake crawling). */
  idleChangedPaths: string[];
  /** The whole state changed by itself while idle. */
  idleChanged: boolean;
  /** Controls after which a part of the state that does NOT move by itself differed from before. */
  respondedTo: string[];
  /** For each such control, the paths that changed. */
  respondedPaths?: Record<string, string[]>;
  /** Phone touch changed a part of the state that does not move by itself. */
  phoneResponded: boolean | null;
}

/**
 * A control "answered" when a leaf that did not change by itself during the idle reads changed across that control.
 * Paths that move by themselves (an enemy walking, the snake crawling forward) are left out, so they neither hide a real
 * response (platformer: the player jumps while an enemy walks) nor fake one.
 */
function answeredPaths(before: unknown, after: unknown, idlePaths: ReadonlySet<string>): string[] {
  if (before == null || after == null) return [];
  return changedPaths(before, after).filter((p) => !idlePaths.has(p));
}

/** PURE: what the state hook says about the controls. */
export function stateEvidence(p: StateProbe | null | undefined): StateEvidence {
  const none: StateEvidence = { hook: false, idleChangedPaths: [], idleChanged: false, respondedTo: [], phoneResponded: null };
  if (!p) return none;
  const hook = p.idleBefore != null || (p.steps ?? []).some((s) => s.before != null || s.after != null);
  if (!hook) return none;
  const idleChangedPaths = p.idleBefore != null && p.idleAfter != null ? changedPaths(p.idleBefore, p.idleAfter) : [];
  const idleSet = new Set(idleChangedPaths);
  const respondedTo: string[] = [];
  const respondedPaths: Record<string, string[]> = {};
  for (const s of p.steps ?? []) {
    const paths = answeredPaths(s.before, s.after, idleSet);
    if (paths.length > 0) { respondedTo.push(s.label); respondedPaths[s.label] = paths; }
  }
  let phoneResponded: boolean | null = null;
  if (p.phone && p.phone.before != null && p.phone.after != null) phoneResponded = answeredPaths(p.phone.before, p.phone.after, idleSet).length > 0;
  return { hook: true, idleChangedPaths, idleChanged: idleChangedPaths.length > 0, respondedTo, respondedPaths, phoneResponded };
}

const NEW_BENCH_DIMENSIONS = ['feel', 'progression', 'visual'];

export interface BenchScore {
  overall: number;
  dimensions: Record<string, number>;
  unmeasured?: string[];
  notMeasured?: string[];
}

/** What one control that answered the state hook is worth, as the playtest scores one answered control (65 of 100). */
export const STATE_ANSWERED_CONTROLS = 65;
export const STATE_ANSWERED_PHONE = 60;

function weightedOverall(dimensions: Record<string, number>, skip: ReadonlySet<string>): number {
  let total = 0, weight = 0;
  for (const [d, w] of Object.entries(DIMENSION_WEIGHTS)) { if (skip.has(d)) continue; total += (dimensions[d] ?? 0) * w; weight += w; }
  return weight ? Math.round(total / weight) : 0;
}

/**
 * PURE: the bench's own verdict. The playtest verdict is kept, except that a 0 for Controls or Phone that the state hook
 * contradicts (a part of the state that does not move by itself changed after that control) is raised to what one answered
 * control is worth, and the overall score is recomputed with the same weights. Never turns "not played" into a pass, and
 * never hides errors (Stable) or other zeros.
 */
export function benchVerdictFromState(
  pixel: 'played-ok' | 'played-issues' | 'not-played',
  score: BenchScore | null | undefined,
  ev: StateEvidence,
): { verdict: 'played-ok' | 'played-issues' | 'not-played'; cleared: string[]; dimensions?: Record<string, number>; overall?: number } {
  if (pixel !== 'played-issues' || !score || !ev.hook) return { verdict: pixel, cleared: [] };
  // Same weights and same skipped dimensions as the playtest's overall score.
  const skip = new Set([...(score.unmeasured ?? []), ...(score.notMeasured ?? [])]);
  // A zero in Replay or in S4's three never makes a played game "issues" in the playtest (see playtestVerdict).
  const zeroSkip = new Set([...skip, ...NEW_BENCH_DIMENSIONS, 'replay']);
  const zeros = Object.keys(score.dimensions).filter((d) => score.dimensions[d] === 0 && !zeroSkip.has(d));
  const cleared: string[] = [];
  const dimensions = { ...score.dimensions };
  if (zeros.includes('responds') && ev.respondedTo.length > 0) { cleared.push('responds'); dimensions.responds = Math.max(dimensions.responds, STATE_ANSWERED_CONTROLS); }
  if (zeros.includes('mobile') && ev.phoneResponded === true) { cleared.push('mobile'); dimensions.mobile = Math.max(dimensions.mobile, STATE_ANSWERED_PHONE); }
  if (cleared.length === 0) return { verdict: pixel, cleared };
  const overall = weightedOverall(dimensions, skip);
  const left = zeros.filter((d) => !cleared.includes(d));
  const verdict = left.length === 0 && overall >= 75 ? 'played-ok' : pixel;
  return { verdict, cleared, dimensions, overall };
}

/**
 * 🖱️ GAMES DRAWN IN THE PAGE (NB-10): quiz, idle and farming have no game canvas, so the canvas playtest cannot score them.
 * They do expose the read-only state hook. The bench opens the page itself (desktop, then a phone-sized touch screen),
 * presses Start when there is one, waits to see what changes by itself, then clicks the page's own buttons one by one and
 * compares the state. No model, no network beyond 127.0.0.1.
 */
export interface DomProbeResult {
  hook: boolean;
  started?: string | null;
  idleChangedPaths: string[];
  clicks: Array<{ button: string; changed: boolean; paths: string[] }>;
  phone: { idleChangedPaths: string[]; taps: Array<{ button: string; changed: boolean; paths: string[] }> } | null;
  errors: string[];
  timedOut?: boolean;
}

export const DOM_PROBE_HARD_TIMEOUT_MS = 120_000;

export function domProbeScript(base: string, pw: string, chromium: string | undefined): string {
  return `import playwright from ${JSON.stringify(pw)};
const chromium = playwright.chromium ?? playwright.default.chromium;
const BASE = ${JSON.stringify(base)};
const EXEC = ${JSON.stringify(chromium ?? '')};
const VOL = ${VOLATILE_STATE_KEY.toString()};
const SKIP = /play again|restart|resume|menu|settings|sound|mute|pause|queue|practice/i;
const START = /^(start|play|शुरू)/i;
const leaves = (v, prefix = '', out = new Map()) => {
  if (Array.isArray(v)) { v.forEach((x, i) => leaves(x, prefix + '[' + i + ']', out)); if (!v.length) out.set(prefix, '[]'); return out; }
  if (v && typeof v === 'object') { let n = 0; for (const k of Object.keys(v).sort()) { if (VOL.test(k)) continue; n++; leaves(v[k], prefix ? prefix + '.' + k : k, out); } if (!n) out.set(prefix, '{}'); return out; }
  out.set(prefix, typeof v === 'number' ? (Number.isFinite(v) ? String(Math.round(v * 100) / 100) : 'null') : JSON.stringify(v ?? null));
  return out;
};
const changed = (a, b) => { if (a == null || b == null) return null; const la = leaves(a), lb = leaves(b); return [...new Set([...la.keys(), ...lb.keys()])].filter((p) => la.get(p) !== lb.get(p)).sort(); };
const readState = (pg) => pg.evaluate(() => { try { const g = window.__nbGame; return g && typeof g.state === 'function' ? JSON.parse(JSON.stringify(g.state())) : null; } catch (e) { return null; } }).catch(() => null);
const listButtons = (pg) => pg.evaluate(() => [...document.querySelectorAll('button,[role=button]')].map((e, i) => {
  const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
  return { i, text: ((e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\\s+/g, ' ')).slice(0, 40),
    vis: r.width > 4 && r.height > 4 && s.display !== 'none' && s.visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight, disabled: e.disabled === true };
}).filter((x) => x.vis && !x.disabled));
// Plots and the main tap come before chooser buttons (a seed chooser can pick a seed the player cannot afford).
const rank = (t) => /empty plot|earn coins/i.test(t) ? 0 : /^[A-D]\\.\\s/.test(t) ? 1 : 2;
async function session(browser, phone, errors) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => errors.push((phone ? 'phone: ' : '') + String(e && e.message || e).slice(0, 160)));
  await pg.goto(BASE, { waitUntil: 'load', timeout: 20000 });
  await pg.waitForTimeout(2000);
  const press = async (i) => { const h = await pg.evaluateHandle((k) => document.querySelectorAll('button,[role=button]')[k], i); const el = h.asElement(); if (!el) return; try { if (phone) await el.tap({ timeout: 3000 }); else await el.click({ timeout: 3000 }); } catch (e) { /* not clickable */ } };
  let started = null;
  const start = (await listButtons(pg)).find((x) => START.test(x.text) && !/again/i.test(x.text));
  if (start) { await press(start.i); started = start.text; await pg.waitForTimeout(1000); }
  const i0 = await readState(pg);
  await pg.waitForTimeout(1500);
  const i1 = await readState(pg);
  const idle = changed(i0, i1) ?? [];
  const idleSet = new Set(idle);
  const steps = [];
  const tried = new Set();
  for (let round = 0; round < 4; round++) {
    const list = (await listButtons(pg)).filter((x) => !SKIP.test(x.text) && !(START.test(x.text) && !/again/i.test(x.text)) && !tried.has(x.text + '#' + x.i));
    if (!list.length) break;
    list.sort((a, b) => rank(a.text) - rank(b.text));
    const pick = list[0];
    tried.add(pick.text + '#' + pick.i);
    const before = await readState(pg);
    await press(pick.i);
    await pg.waitForTimeout(1700);
    const after = await readState(pg);
    const paths = (changed(before, after) ?? []).filter((p) => !idleSet.has(p));
    steps.push({ button: pick.text || '(no text)', changed: paths.length > 0, paths });
  }
  const hook = i0 != null || i1 != null;
  await ctx.close();
  return { hook, started, idle, steps };
}
const errors = [];
const browser = await chromium.launch(Object.assign({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }, EXEC ? { executablePath: EXEC } : {}));
try {
  const d = await session(browser, false, errors);
  const p = await session(browser, true, errors);
  console.log('NB_DOM_PROBE:' + JSON.stringify({ hook: d.hook || p.hook, started: d.started, idleChangedPaths: d.idle, clicks: d.steps, phone: { idleChangedPaths: p.idle, taps: p.steps }, errors: [...new Set(errors)].slice(0, 5) }));
} catch (e) {
  console.log('NB_DOM_PROBE:' + JSON.stringify({ hook: false, idleChangedPaths: [], clicks: [], phone: null, errors: [String(e && e.message || e).slice(0, 200)] }));
} finally {
  await browser.close();
}
`;
}

export function parseDomProbe(stdout: string): DomProbeResult | null {
  for (const line of stdout.split('\n').reverse()) {
    const at = line.indexOf('NB_DOM_PROBE:');
    if (at < 0) continue;
    try { return JSON.parse(line.slice(at + 'NB_DOM_PROBE:'.length)) as DomProbeResult; } catch { return null; }
  }
  return null;
}

export type DomVerdict = 'played-ok' | 'played-issues' | 'not-played';

/** PURE: a page-drawn game is played OK when a click on the desktop page AND a tap on the phone page changed its state. */
export function domVerdict(r: DomProbeResult | null): { verdict: DomVerdict; why: string } {
  if (!r || !r.hook) return { verdict: 'not-played', why: 'The page has no read-only state hook, so the bench could not tell whether its buttons work.' };
  const desk = r.clicks.filter((c) => c.changed).map((c) => c.button);
  const phone = (r.phone?.taps ?? []).filter((c) => c.changed).map((c) => c.button);
  const err = r.errors.length ? ` ${r.errors.length} page error(s): ${r.errors[0]}` : '';
  if (desk.length && phone.length && r.errors.length === 0) return { verdict: 'played-ok', why: `Drawn in the page: clicking "${desk[0]}" and a phone tap on "${phone[0]}" changed the game state.` };
  const miss = [desk.length ? '' : 'no desktop click changed the game state', phone.length ? '' : 'no phone tap changed the game state'].filter(Boolean).join('; ');
  return { verdict: 'played-issues', why: `Drawn in the page: ${[desk.length ? `clicking "${desk[0]}" changed the game state` : '', phone.length ? `a phone tap on "${phone[0]}" changed the game state` : '', miss].filter(Boolean).join('; ')}.${err}` };
}

async function play(dir: string, pw: string, probes: BenchProbeOptions = {}): Promise<{ run: ReturnType<typeof parsePlaytest> | null; error?: string; stateProbe?: boolean }> {
  const srv = await serve(dir);
  try {
    const script = join(dir, 'playtest.mjs');
    const cfg = gamePlaytestConfig(srv.base) as Record<string, unknown>;
    // NB-10 bench: the bench's own copy gets a longer clock (production playtest keeps 90 s). Several 3D starters ran past 90 s
    // on a loaded machine and came back partial before the phone stage ("Phone not checked"), and hide-and-seek waits out its 5 s count.
    cfg.budgetMs = BENCH_PLAYTEST_BUDGET_MS;
    const chromium = process.env.STARTER_BENCH_CHROMIUM?.trim();
    if (chromium) cfg.browserArgs = [...((cfg.browserArgs as string[]) ?? [])];
    let module = gamePlaytestModule(cfg, `import playwright from '${pw}';\nconst { chromium } = playwright;`);
    if (chromium) {
      // Optional explicit browser binary (e.g. a system Chrome). Only the launch line changes.
      module = module.replace('chromium.launch({ args: cfg.browserArgs })', `chromium.launch({ args: cfg.browserArgs, executablePath: ${JSON.stringify(chromium)} })`);
    }
    const inst = instrumentPlaytestForState(module, probes);
    module = inst.module;
    const stateProbe = inst.ok;
    writeFileSync(script, module);
    // Own process group, so a timeout kills the browser too (a surviving Chromium holds the output pipe open and the
    // bench would wait for it: basketball/flightsim sat 7+ min in the first local run). SIGKILL: nothing to clean up.
    const { stdout, timedOut } = await runPlaytestProcess(script);
    const run = parsePlaytest(stdout);
    if (!run && timedOut) return { run: null, error: `the playtest browser did not finish within ${PLAYTEST_HARD_TIMEOUT_MS / 1000} s and was stopped`, stateProbe };
    return { run, stateProbe };
  } catch (e) {
    return { run: null, error: String((e as Error).message ?? e).slice(0, 300) };
  } finally {
    srv.close();
  }
}

async function probeDomGame(dir: string, pw: string): Promise<DomProbeResult | null> {
  const srv = await serve(dir);
  try {
    const script = join(dir, 'domprobe.mjs');
    writeFileSync(script, domProbeScript(srv.base, pw, process.env.STARTER_BENCH_CHROMIUM?.trim() || undefined));
    const { stdout, timedOut } = await runPlaytestProcess(script, DOM_PROBE_HARD_TIMEOUT_MS);
    const r = parseDomProbe(stdout);
    if (r) return r;
    return { hook: false, idleChangedPaths: [], clicks: [], phone: null, errors: [], timedOut };
  } catch {
    return null;
  } finally {
    srv.close();
  }
}

export function starterBenchMarkdown(rows: readonly StarterBenchRow[], browser: boolean): string {
  const lines = ['## Free starter playtest bench (no model calls)', ''];
  lines.push(browser ? 'Headless Chromium with the software renderer (CPU only).' : 'No browser was available: starters were bundled only, none was played.');
  lines.push('', '| starter | family | bundled | played | score | weakest | fps | state hook saw |', '|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    let hook = '—';
    if (r.dom) {
      const d = r.dom.clicks.filter((c) => c.changed).map((c) => `click "${c.button}"`);
      const t = (r.dom.phone?.taps ?? []).filter((c) => c.changed).map((c) => `phone tap "${c.button}"`);
      hook = [...new Set([...d.slice(0, 1), ...t.slice(0, 1)])].join(', ') || (r.dom.hook ? 'no change' : 'no hook');
    } else if (r.state) {
      const parts = [...r.state.respondedTo, ...(r.state.phoneResponded ? ['phone touch'] : [])];
      hook = parts.length ? parts.join(', ') : 'no change';
      if (r.pixelScore != null) hook += ` (picture score ${r.pixelScore})`;
    } else if (r.stateProbeMissing) hook = 'probe not installed';
    lines.push(`| ${r.id} | ${r.family} | ${r.bundled ? 'yes' : 'NO'} | ${r.played} | ${r.score ?? '—'} | ${r.weakest ?? '—'} | ${r.fps ?? '—'} | ${hook.replace(/\|/g, '/')} |`);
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
    else if (c.dom) {
      // Drawn in the page: the canvas playtest has nothing to look at, so the bench clicks the page's own buttons and
      // reads the state hook instead (desktop and phone-sized touch screen).
      const d = await probeDomGame(dir, pw);
      const dv = domVerdict(d);
      if (d) row.dom = d;
      row.played = dv.verdict;
      row.why = d?.timedOut ? `The page probe did not finish within ${DOM_PROBE_HARD_TIMEOUT_MS / 1000} s and was stopped.` : dv.why;
    }
    else {
      const { run, error, stateProbe } = await play(dir, pw, { waitForCounting: c.id === 'hideseek', groundClicks: c.id === 'physics' });
      if (!run) { row.why = error ?? 'playtest wrote no result'; }
      else {
        const files: Record<string, string> = {};
        for (const [p, content] of Object.entries(kit)) files[p] = content;
        files['src/App.tsx'] = benchAppSource(c);
        const v = playtestVerdict(run, replayFromCode(files));
        row.code = v.code;
        row.played = v.code === 'GAME_PLAYTEST_OK' ? 'played-ok' : v.code === 'GAME_PLAYTEST_ISSUES' ? 'played-issues' : 'not-played';
        row.score = v.score?.overall ?? null;
        row.weakest = v.score?.weakest ?? null;
        row.fps = typeof run.fps === 'number' ? Math.round(run.fps * 10) / 10 : null;
        // Evidence for a "did not respond" line: how much the picture changed for each control, the idle change, and errors.
        const r = run as unknown as { moves?: Array<{ label: string; change: number }>; idle?: number; errorCount?: number; errors?: unknown[] };
        if (Array.isArray(r.moves)) row.moves = r.moves.map((m) => ({ label: String(m.label), change: Number(m.change) }));
        if (typeof r.idle === 'number') row.idle = r.idle;
        if (typeof r.errorCount === 'number') row.errorCount = r.errorCount;
        const probe = (run as unknown as { nbState?: StateProbe }).nbState;
        const ev = stateEvidence(probe);
        if (ev.hook) row.state = ev;
        if (stateProbe === false) row.stateProbeMissing = true;
        if (row.played === 'played-issues') {
          const bv = benchVerdictFromState(row.played, v.score as never, ev);
          if (bv.cleared.length) {
            row.stateCleared = bv.cleared;
            row.pixelScore = row.score ?? null;
            if (bv.overall != null) row.score = bv.overall;
            if (bv.dimensions) row.dimensions = bv.dimensions;
          }
          if (bv.verdict !== row.played) { row.pixelVerdict = row.played; row.played = bv.verdict; }
        }
        const answered = [...ev.respondedTo, ...(ev.phoneResponded ? ['phone touch'] : [])].join(', ');
        if (row.played !== 'played-ok') row.why = (row.domNote ? row.domNote + ' ' : '') + v.message.slice(0, 300);
        else if (row.stateCleared?.length) row.why = `Picture score said issues, but the state hook saw the game answer: ${answered}.`;
        if (row.stateCleared?.length && row.played !== 'played-ok') {
          const picture = v.message.slice(0, 300).replace(/^Game Quality Score \d+\/100/, `Picture score ${row.pixelScore ?? '?'}/100`);
          row.why = `Bench score ${row.score ?? '?'} with the state hook (${row.stateCleared.map((d) => (d === 'responds' ? 'Controls' : d === 'mobile' ? 'Phone' : d)).join(', ')} answered: ${answered}). ${picture}`;
        }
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
