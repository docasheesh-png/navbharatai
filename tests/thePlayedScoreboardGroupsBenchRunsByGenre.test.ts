/**
 * 🎮 Game-maker plan E4: the played-game scoreboard groups an existing game-bench result by genre family. It never builds
 * anything; with no result file it says "not measured". A build counts as played-pass only if its class is ok, the playtest
 * ran and passed, and the gate did not block.
 */
import { describe, it, expect } from 'vitest';
import { playedScoreboard, playedScoreboardText, playedVerdictOf } from '../src/server/AgentV3/playedScoreboard';
import type { BenchResultFile } from '../src/server/AgentV3/reliability/benchHarness';

type Run = BenchResultFile['runs'][number];
const run = (id: string, cls: string | null, playtest: 'passed' | 'failed' | 'not-run' | null, gateBlocked = false): Run => ({
  id, lang: 'english', complexity: 'medium', attempt: 1, seconds: 1, metrics: {}, success: cls === 'ok',
  ...(cls === null ? {} : { game: { signals: { kitSeeded: true, playtest, gqs: null, defects: [], scope: null, repair: null, gateBlocked, askNotMet: false }, cls } }),
} as unknown as Run);
const file = (runs: Run[]): BenchResultFile => ({ label: 't', set: 'smoke', baseUrl: '', startedAt: '', flags: [], runs });
const prompts = [
  { id: 'r1', prompt: 'Make a racing game' },
  { id: 'r2', prompt: 'ek 3d racing game banao' },
  { id: 'c1', prompt: 'Make a realistic cricket game' },
];

describe('the played-game scoreboard (E4)', () => {
  it('verdicts: played and passed / played but not passed / not played', () => {
    expect(playedVerdictOf(run('r1', 'ok', 'passed'))).toBe('played-pass');
    expect(playedVerdictOf(run('r1', 'ok', 'passed', true))).toBe('not-passed');
    expect(playedVerdictOf(run('r1', 'not-playable', 'failed'))).toBe('not-passed');
    expect(playedVerdictOf(run('r1', 'not-played', 'not-run'))).toBe('not-played');
    expect(playedVerdictOf(run('r1', null, null))).toBe('not-played');
  });

  it('groups by genre family and counts each verdict', () => {
    const b = playedScoreboard(file([run('r1', 'ok', 'passed'), run('r2', 'not-playable', 'failed'), run('c1', 'not-played', 'not-run')]), prompts);
    expect(b.measured).toBe(true);
    expect(b.runs).toBe(3);
    expect(b.playedPass).toBe(1);
    const racing = b.rows.find((r) => r.family === 'racing')!;
    expect(racing).toMatchObject({ runs: 2, playedPass: 1, notPassed: 1, notPlayed: 0 });
    expect(racing.passRate).toBeCloseTo(0.5);
    expect(b.rows.find((r) => r.family === 'sports-cricket')).toMatchObject({ runs: 1, notPlayed: 1 });
  });

  it('no result file: not measured, and the report says so', () => {
    const b = playedScoreboard(null, prompts);
    expect(b.measured).toBe(false);
    expect(playedScoreboardText(b)).toMatch(/not measured/);
    expect(playedScoreboard(file([]), prompts).measured).toBe(false);
  });
});
