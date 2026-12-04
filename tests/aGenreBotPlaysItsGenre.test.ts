// 🤖 SCRIPTED GENRE BOTS (game-maker plan P2, E3 items 3 and 5; owner-approved 2026-12-04).
//
// A bot per genre family drives input counted in logic steps, and its run is judged from the read-only state snapshot.
// A check that cannot be read is NOT VERIFIED, never failed.

import { describe, it, expect } from 'vitest';
import { genreBotFor, familiesWithBots, judgeGenreBot } from '../src/server/AgentV3/genrePlaytestBot';
import { GENRE_REGISTRY } from '../src/server/AgentV3/genreRegistry';

describe('genre bots', () => {
  it('every bot names a family the registry has, and carries its registry playtest adapter', () => {
    for (const f of familiesWithBots()) {
      const bot = genreBotFor(f);
      const row = GENRE_REGISTRY.find((r) => r.family === f);
      expect(row, f).toBeTruthy();
      expect(bot?.adapter).toBe(row?.playtestAdapter);
      expect(bot?.steps.length).toBeGreaterThan(0);
      expect(bot?.steps.every((s) => Number.isInteger(s.steps) && s.steps > 0)).toBe(true);
    }
  });

  it('the action genres have bots; turn-based and page games do not', () => {
    for (const f of ['racing', 'runner', 'rpg', 'shooter', 'fps', 'tps', 'fighting', 'sports-football', 'platformer'] as const) expect(genreBotFor(f), f).not.toBeNull();
    for (const f of ['board', 'card', 'quiz', 'puzzle', 'idle'] as const) expect(genreBotFor(f), f).toBeNull();
  });

  it('bots use only keys the kit input reads', () => {
    const known = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyF', 'KeyJ', 'ShiftLeft']);
    for (const f of familiesWithBots()) for (const s of genreBotFor(f)!.steps) for (const k of s.keys) expect(known.has(k), `${f}: ${k}`).toBe(true);
  });
});

describe('judging a bot run', () => {
  const p = (x: number, z = 0) => ({ x, y: 0, z });

  it('racing: the vehicle moved ≥ 1 m → held; did not → not-held; no position → not-verified', () => {
    expect(judgeGenreBot('racing', { vehicle: p(0), status: 'playing' }, { vehicle: p(20), status: 'playing' }).verdict).toBe('held');
    expect(judgeGenreBot('racing', { vehicle: p(0), status: 'playing' }, { vehicle: p(0.2), status: 'playing' }).verdict).toBe('not-held');
    expect(judgeGenreBot('racing', {}, {}).verdict).toBe('not-verified');
  });

  it('shooter: an enemy lost health or went down → held; enemies untouched → not-held; no enemies → not-verified', () => {
    const e = (health: number, alive = true) => ({ hostile: true, alive, health });
    expect(judgeGenreBot('fps', { enemies: 3, actors: [e(100)] }, { enemies: 3, actors: [e(60)] }).verdict).toBe('held');
    expect(judgeGenreBot('fps', { enemies: 3 }, { enemies: 2 }).verdict).toBe('held');
    expect(judgeGenreBot('fps', { enemies: 3, actors: [e(100)] }, { enemies: 3, actors: [e(100)] }).verdict).toBe('not-held');
    expect(judgeGenreBot('fps', { enemies: 0 }, { enemies: 0 }).verdict).toBe('not-verified');
  });

  it('runner: game over during the bot → not-held; still playing → held', () => {
    expect(judgeGenreBot('runner', { status: 'playing' }, { status: 'gameover' }).verdict).toBe('not-held');
    expect(judgeGenreBot('runner', { status: 'playing' }, { status: 'playing' }).verdict).toBe('held');
  });

  it('a family without a bot, or missing snapshots → not-verified', () => {
    expect(judgeGenreBot('quiz', {}, {}).verdict).toBe('not-verified');
    expect(judgeGenreBot('rpg', null, null).verdict).toBe('not-verified');
  });

  it('NaN positions are not a movement', () => {
    expect(judgeGenreBot('rpg', { player: p(NaN) }, { player: p(5) }).verdict).toBe('not-verified');
  });
});
