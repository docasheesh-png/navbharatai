// ⏱️ THE PLAYTEST VIRTUAL CLOCK (game-maker plan P2, E3 item 2; owner-approved 2026-12-04).
//
// NavBharatAI's playtest runs in a sandbox with a SOFTWARE renderer that draws 1–4 frames a second. The kit's loop
// simulates real time, clamped at 0.25 s a frame, so in the playtest the game crawled and a 90 s playtest played only a
// few seconds of game. With ?nbPlaytest=1 on the address (NavBharatAI's playtest adds it) the rendered frame is the
// clock: every rendered frame runs exactly one 1/60 s logic step, so the same inputs give the same game however slow the
// browser draws. A player on the plain address keeps the real clock, byte for byte the old behaviour.
//
// These tests RUN the real generated loop.ts (transpiled) with a fake requestAnimationFrame and drive it with slow,
// fast and janky frame timings.

import { describe, it, expect, afterEach } from 'vitest';
import ts from 'typescript';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { gamePlaytestConfig, withPlaytestClock, playtestVirtualClockEnabled } from '../src/server/AgentV3/gamePlaytest';

const LOOP = generateGameRuntime().files['src/game/core/loop.ts'];
const js = ts.transpileModule(LOOP, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;

type LoopModule = {
  GameLoop: new (u: (d: number) => void, r: (a: number, fd: number) => void, o?: Record<string, unknown>) => {
    start(): void; setPaused(p: boolean): void; readonly tick: number; readonly isPlaytestClock: boolean;
  };
  playtestClockRequested: () => boolean;
};

function loadLoop(search: string | undefined): LoopModule {
  const mod = { exports: {} as LoopModule };
  const loc = search === undefined ? undefined : { search };
  new Function('module', 'exports', 'require', 'location', js)(mod, mod.exports, () => ({}), loc);
  return mod.exports;
}

const g = globalThis as unknown as { requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown; performance?: { now(): number } };
const savedRaf = g.requestAnimationFrame;
const savedCancel = g.cancelAnimationFrame;
afterEach(() => { g.requestAnimationFrame = savedRaf; g.cancelAnimationFrame = savedCancel; });

function drive(search: string | undefined, gaps: readonly number[], opts: Record<string, unknown> = {}, pauseAt = -1) {
  const queue: Array<(t: number) => void> = [];
  g.requestAnimationFrame = (cb: (t: number) => void) => { queue.push(cb); return queue.length; };
  g.cancelAnimationFrame = () => {};
  const m = loadLoop(search);
  let updates = 0;
  const updateDeltas: number[] = [];
  const renders: Array<{ alpha: number; frameDelta: number }> = [];
  const loop = new m.GameLoop((d) => { updates++; updateDeltas.push(d); }, (alpha, frameDelta) => { renders.push({ alpha, frameDelta }); }, opts);
  loop.start();
  let t = 1000;
  gaps.forEach((gap, i) => {
    t += gap;
    const cb = queue.shift();
    if (i === pauseAt) loop.setPaused(true);
    cb?.(t);
  });
  return { updates, updateDeltas, renders, tick: loop.tick, playtest: loop.isPlaytestClock, requested: m.playtestClockRequested() };
}

const SLOW = [0, 400, 400, 400, 400, 400];   // 2.5 fps — the software renderer
const FAST = [0, 16, 16, 16, 16, 16];       // 60 fps
const JANKY = [0, 16, 300, 16, 500, 90];

describe('the playtest virtual clock (kit loop)', () => {
  it('?nbPlaytest=1: every rendered frame is exactly one 1/60 s logic step, whatever the real frame time', () => {
    for (const gaps of [SLOW, FAST, JANKY]) {
      const r = drive('?nbPlaytest=1', gaps);
      expect(r.playtest).toBe(true);
      expect(r.updates).toBe(gaps.length);
      expect(r.tick).toBe(gaps.length);
      expect(r.updateDeltas.every((d) => Math.abs(d - 1 / 60) < 1e-12)).toBe(true);
    }
  });

  it('slow, fast and janky browsers play the same number of steps — deterministic by frame count', () => {
    const a = drive('?nbPlaytest=1', SLOW).tick;
    const b = drive('?foo=1&nbPlaytest=1', FAST).tick;
    const c = drive('?nbPlaytest=1', JANKY).tick;
    expect([a, b, c]).toEqual([6, 6, 6]);
  });

  it('paused on the playtest clock: no logic step, still rendering', () => {
    const r = drive('?nbPlaytest=1', SLOW, {}, 2);
    expect(r.updates).toBe(2);
    expect(r.renders.length).toBe(SLOW.length);
  });

  it('the REAL frame time still reaches render, so auto quality and the fps report see the slow renderer', () => {
    const r = drive('?nbPlaytest=1', SLOW);
    // Frames after the first: 0.4 s apart.
    for (const x of r.renders.slice(2)) expect(x.frameDelta).toBeCloseTo(0.4, 6);
  });

  it('stepsPerFrame runs 1–4 steps a frame on the playtest clock', () => {
    expect(drive('', SLOW, { playtestClock: true, stepsPerFrame: 3 }).updates).toBe(18);
    expect(drive('', SLOW, { playtestClock: true, stepsPerFrame: 99 }).updates).toBe(24);
    expect(drive('', SLOW, { playtestClock: true, stepsPerFrame: 0 }).updates).toBe(6);
  });

  it('a player on the plain address keeps the real clock (unchanged behaviour)', () => {
    const r = drive('', SLOW);
    expect(r.playtest).toBe(false);
    // Real clock, clamped at 0.25 s a frame ≈ 15 steps of 1/60 s per 0.4 s frame.
    expect(r.updates).toBeGreaterThan(SLOW.length);
  });

  it('nbPlaytest=0 / =true do not switch it on; the option overrides the address', () => {
    expect(drive('?nbPlaytest=0', FAST).playtest).toBe(false);
    expect(drive('?nbPlaytest=true', FAST).playtest).toBe(false);
    expect(drive('?nbPlaytest=1', FAST, { playtestClock: false }).playtest).toBe(false);
    expect(drive('', FAST, { playtestClock: true }).playtest).toBe(true);
  });

  it('no address at all (server-side render): the real clock, no throw', () => {
    const r = drive(undefined, FAST);
    expect(r.playtest).toBe(false);
    expect(r.requested).toBe(false);
  });
});

describe("NavBharatAI's playtest opens the game on the playtest clock", () => {
  it('adds ?nbPlaytest=1 to the preview address, keeping a query and a #fragment', () => {
    expect(withPlaytestClock('https://p.example/')).toBe('https://p.example/?nbPlaytest=1');
    expect(withPlaytestClock('https://p.example/?a=1')).toBe('https://p.example/?a=1&nbPlaytest=1');
    expect(withPlaytestClock('https://p.example/#/game')).toBe('https://p.example/?nbPlaytest=1#/game');
    expect(withPlaytestClock('https://p.example/?nbPlaytest=1')).toBe('https://p.example/?nbPlaytest=1');
    expect(withPlaytestClock('')).toBe('');
  });

  it('the playtest config uses it; AGENTV3_GAME_PLAYTEST_CLOCK=off keeps the plain address', () => {
    expect(gamePlaytestConfig('https://p.example/', null, [], {}).base).toBe('https://p.example/?nbPlaytest=1');
    expect(gamePlaytestConfig('https://p.example/', null, [], { AGENTV3_GAME_PLAYTEST_CLOCK: 'off' }).base).toBe('https://p.example/');
    expect(playtestVirtualClockEnabled({ AGENTV3_GAME_PLAYTEST_CLOCK: 'OFF' })).toBe(false);
    expect(playtestVirtualClockEnabled({})).toBe(true);
  });
});
