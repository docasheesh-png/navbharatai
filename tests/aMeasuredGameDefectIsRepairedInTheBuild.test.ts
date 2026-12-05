/**
 * 🎮🔧 Game-maker plan P4 (E6) — ONE bounded in-build repair for MEASURED game defects on a short allow-list and the
 * genre bot's checks that did not hold, using the placeholder repair's byte-exact backup → one file-tools pass → replay
 * → keep only if strictly better rule. ON by default; AGENTV3_GAME_DEFECT_REPAIR=off switches it off.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  REPAIRABLE_DEFECTS, defectRepairEnabled, defectRepairPrompt, defectRepairRecord, defectRepairTargets, defectReplayBetter,
  genreBotFailures, runDefectRepair, type DefectMeasure, type DefectRepairIO,
} from '../src/server/AgentV3/gameDefectRepair';

const saved = process.env.AGENTV3_GAME_DEFECT_REPAIR;
afterEach(() => { if (saved === undefined) delete process.env.AGENTV3_GAME_DEFECT_REPAIR; else process.env.AGENTV3_GAME_DEFECT_REPAIR = saved; });

const d = (code: string, evidence = 'measured') => ({ code: code as never, evidence });
const m = (targets: string[], defects: string[] = targets, score: number | null = 60, extra: Partial<DefectMeasure> = {}): DefectMeasure =>
  ({ targets, defects, score, played: true, ...extra });

describe('scope and switch', () => {
  it('only the allow-list of measured defects and genre-bot checks that did NOT hold are targets', () => {
    expect([...REPAIRABLE_DEFECTS].sort()).toEqual([
      'GAME_DEFECT_CAMERA_WRONG', 'GAME_DEFECT_INPUT_IGNORED', 'GAME_DEFECT_NO_TOUCH',
      'GAME_DEFECT_RESTART_BROKEN', 'GAME_DEFECT_START_STUCK', 'GAME_DEFECT_VEHICLE_STALLED',
    ]);
    const t = defectRepairTargets([d('GAME_DEFECT_INPUT_IGNORED'), d('GAME_DEFECT_BLANK'), d('GAME_DEFECT_RUNTIME_ERROR'), d('GAME_DEFECT_NO_TOUCH'), d('GAME_DEFECT_NO_TOUCH')]);
    expect(t.map((x) => x.kind)).toEqual(['GAME_DEFECT_INPUT_IGNORED', 'GAME_DEFECT_NO_TOUCH']);
    expect(t[0].fix).toMatch(/input/);
  });

  it('a genre bot that did not run or could not read a check is never a failure; one whose check did not hold is', () => {
    expect(genreBotFailures({ ran: false, why: 'no hook' })).toEqual([]);
    expect(genreBotFailures({ ran: true, family: 'platformer', before: {}, after: {} })).toEqual([]); // not verified
    const stuck = genreBotFailures({ ran: true, family: 'platformer', before: { player: { x: 0, y: 0, z: 0 } }, after: { player: { x: 0, y: 0, z: 0 } } });
    expect(stuck.map((x) => x.kind)).toContain('GENRE_PLAYER_MOVED');
    const moved = genreBotFailures({ ran: true, family: 'platformer', before: { player: { x: 0, y: 0, z: 0 } }, after: { player: { x: 5, y: 0, z: 0 } } });
    expect(moved).toEqual([]);
  });

  it('is ON by default; only AGENTV3_GAME_DEFECT_REPAIR=off switches it off', () => {
    delete process.env.AGENTV3_GAME_DEFECT_REPAIR;
    expect(defectRepairEnabled()).toBe(true);
    process.env.AGENTV3_GAME_DEFECT_REPAIR = 'off';
    expect(defectRepairEnabled()).toBe(false);
    process.env.AGENTV3_GAME_DEFECT_REPAIR = 'on';
    expect(defectRepairEnabled()).toBe(true);
  });

  it('the other game-maker switches are ON by default too (kill switch =off)', async () => {
    const { playtestVirtualClockEnabled } = await import('../src/server/AgentV3/gamePlaytest');
    const { gameWorldGlitchDefectEnabled } = await import('../src/server/AgentV3/gameGeometryProbe');
    const { genreBotForRequest } = await import('../src/server/AgentV3/gamePlaytest');
    for (const k of ['AGENTV3_GAME_PLAYTEST_CLOCK', 'AGENTV3_GAME_WORLD_GLITCH_DEFECT', 'AGENTV3_GAME_GENRE_BOT']) delete process.env[k];
    expect(playtestVirtualClockEnabled()).toBe(true);
    expect(gameWorldGlitchDefectEnabled()).toBe(true);
    process.env.AGENTV3_GAME_PLAYTEST_CLOCK = 'off';
    expect(playtestVirtualClockEnabled()).toBe(false);
    process.env.AGENTV3_GAME_WORLD_GLITCH_DEFECT = 'off';
    expect(gameWorldGlitchDefectEnabled()).toBe(false);
    expect(genreBotForRequest('a platformer game')).not.toBeNull();
    process.env.AGENTV3_GAME_GENRE_BOT = 'off';
    expect(genreBotForRequest('a platformer game')).toBeNull();
    for (const k of ['AGENTV3_GAME_PLAYTEST_CLOCK', 'AGENTV3_GAME_WORLD_GLITCH_DEFECT', 'AGENTV3_GAME_GENRE_BOT']) delete process.env[k];
  });

  it('the prompt names each target and the file-tools-only rule', () => {
    const p = defectRepairPrompt('a platformer', defectRepairTargets([d('GAME_DEFECT_RESTART_BROKEN', 'Play again did nothing')]));
    expect(p).toContain('GAME_DEFECT_RESTART_BROKEN: Play again did nothing');
    expect(p).toContain('file tools only');
    expect(p).toContain('Never delete a feature');
  });
});

describe('keep only when strictly better', () => {
  it('fewer targets, no new defect, no new stand-in, no lost feature, score not lower, played', () => {
    expect(defectReplayBetter(m(['A', 'B']), m(['A'])).better).toBe(true);
    expect(defectReplayBetter(m(['A']), m(['A'])).better).toBe(false);
    expect(defectReplayBetter(m(['A']), m(['B'])).better).toBe(false);
    expect(defectReplayBetter(m(['A', 'B']), m(['A'], ['A', 'GAME_DEFECT_BLANK'])).better).toBe(false);
    expect(defectReplayBetter(m(['A', 'B'], undefined, 60), m(['A'], undefined, 50)).better).toBe(false);
    expect(defectReplayBetter(m(['A', 'B']), m(['A'], undefined, 60, { scopeMissing: ['score'] })).better).toBe(false);
    expect(defectReplayBetter(m(['A', 'B']), m(['A'], undefined, 60, { placeholders: ['EMPTY_MAP'] })).better).toBe(false);
    expect(defectReplayBetter(m(['A', 'B']), m([], undefined, 60, { played: false })).better).toBe(false);
    expect(defectReplayBetter(m(['A', 'B']), null).better).toBe(false);
  });
});

type R = { tag: string };
function io(opts: { writes?: boolean; replay?: DefectMeasure | null; backupOk?: boolean; restoreOk?: boolean; touchedOutside?: boolean }): DefectRepairIO<R> & { log: string[] } {
  const log: string[] = [];
  const before = new Map([['src/game/a.ts', 'a']]);
  const now = new Map(before);
  return {
    log,
    backup: async () => { log.push('backup'); return opts.backupOk === false ? { ok: false, reason: 'tar failed' } : { ok: true, digest: 'x', entries: 1 }; },
    repair: async () => {
      log.push('repair');
      if (opts.writes !== false) now.set(opts.touchedOutside ? 'node_modules/x.js' : 'src/game/a.ts', 'b');
      return true;
    },
    touched: () => [...new Set([...now.keys(), ...before.keys()])].filter((p) => now.get(p) !== before.get(p)),
    replay: async () => { log.push('replay'); return opts.replay === null ? null : { measure: opts.replay ?? m(['A']), result: { tag: 'replay' } }; },
    restore: async () => { log.push('restore'); return opts.restoreOk === false ? { ok: false, verified: false, reason: 'mismatch' } : { ok: true, digest: 'x' }; },
    cleanup: async () => { log.push('cleanup'); },
  };
}
const targets = defectRepairTargets([d('GAME_DEFECT_INPUT_IGNORED'), d('GAME_DEFECT_NO_TOUCH')]);
const input = () => ({ targets, before: m(['GAME_DEFECT_INPUT_IGNORED', 'GAME_DEFECT_NO_TOUCH']), userPrompt: 'g', repairMs: 60_000, buildSignal: new AbortController().signal, tokenCapped: () => false });

describe('one pass, kept or put back', () => {
  it('a strictly better replay is KEPT; the backup is removed', async () => {
    const x = io({ replay: m(['GAME_DEFECT_NO_TOUCH']) });
    const o = await runDefectRepair(input(), x);
    expect(o.state).toBe('kept');
    expect(o.result).toEqual({ tag: 'replay' });
    expect(x.log).toEqual(['backup', 'repair', 'replay', 'cleanup']);
    expect(defectRepairRecord(o).message).toContain('KEPT');
  });

  it('a replay that is not better is DISCARDED and every file put back and verified', async () => {
    const x = io({ replay: m(['GAME_DEFECT_INPUT_IGNORED', 'GAME_DEFECT_NO_TOUCH']) });
    const o = await runDefectRepair(input(), x);
    expect(o.state).toBe('undone');
    expect(x.log).toEqual(['backup', 'repair', 'replay', 'restore', 'cleanup']);
  });

  it('no complete backup ⇒ no repair at all', async () => {
    const x = io({ backupOk: false });
    const o = await runDefectRepair(input(), x);
    expect(o.state).toBe('skipped');
    expect(x.log).toEqual(['backup']);
  });

  it('an unverifiable restore is a WARNING and the backup is kept for recovery', async () => {
    const x = io({ replay: null, restoreOk: false });
    const o = await runDefectRepair(input(), x);
    expect(o.state).toBe('restore-unverified');
    expect(defectRepairRecord(o).severity).toBe('warning');
    expect(x.log).not.toContain('cleanup');
  });

  it('a write outside the backup is never kept', async () => {
    const x = io({ touchedOutside: true });
    const o = await runDefectRepair(input(), x);
    expect(o.kept).toBe(false);
    expect(x.log).not.toContain('replay');
  });

  it('switched off, or no target, ⇒ nothing is touched', async () => {
    const x = io({});
    expect((await runDefectRepair({ ...input(), enabled: false }, x)).state).toBe('skipped');
    expect((await runDefectRepair({ ...input(), targets: [] }, x)).state).toBe('skipped');
    expect(x.log).toEqual([]);
  });
});

describe('the pass is judged on the build clock too', () => {
  it('a pass still running when the build clock has spent its cap is stopped and put back, even if the timer never fired', async () => {
    vi.useFakeTimers();
    try {
      const x = io({});
      let release: () => void = () => {};
      x.repair = async (_p, ctl) => {
        x.log.push('repair');
        await new Promise<void>((res) => { release = res; ctl.signal.addEventListener('abort', () => res()); });
        return false;
      };
      let buildSpent = 0;
      const run = runDefectRepair({ ...input(), repairMs: 10_000, headroomSpent: () => buildSpent, settleMs: 0 }, { ...x, setTimer: () => 0, clearTimer: () => {} });
      await vi.advanceTimersByTimeAsync(500);
      buildSpent = 10_000; // the build's own clock says the cap is spent; the pass's timer (disabled here) would not have fired
      await vi.advanceTimersByTimeAsync(2_500);
      release();
      const o = await run;
      expect(o.timedOut).toBe(true);
      expect(o.kept).toBe(false);
      expect(o.state).toBe('undone');
      expect(x.log).toContain('restore');
    } finally { vi.useRealTimers(); }
  });
});

describe('wiring (source guards)', () => {
  const phase = readFileSync('src/server/AgentV3/buildPhases/gamePlaytestPhase.ts', 'utf8');
  const route = readFileSync('src/server/routes/agentv3.ts', 'utf8');
  it('the phase carries the genre bot run on the played facts, and the route runs the defect repair after the placeholder repair with its own backup id', () => {
    expect(phase).toContain('if (out.played) out.played.genreBot = playRun.genreBot ?? null;');
    const ph = route.indexOf('runGamePlaceholderRepairPhase(gamePlaceholderRepairPorts())');
    const df = route.indexOf('runGameDefectRepairPhase({');
    expect(ph).toBeGreaterThan(0);
    expect(df).toBeGreaterThan(ph);
    expect(route).toContain('if (repairedPlay) gamePlayKeep.play = repairedPlay;');
    expect(route).toContain('if (defectRepairedPlay) applyGamePlayed(defectRepairedPlay);');
    // The defect repair runs after the completion-gate block (so that block keeps its source guard), and re-judges the gate on a kept, played replay.
    expect(route.indexOf('runGameDefectRepairPhase({')).toBeGreaterThan(route.indexOf("'GAME_COMPLETE_GATE_BLOCKED'"));
    expect(route).toContain('if (defectRepairedPlay?.played?.played === true && gameCompleteGateEnabled()) {');
    expect(route).toContain('else delete gateEvidence.gameIncomplete;');
    expect(route).toContain("backupId: 'd-' + gamePlaceholderRepairPorts().backupId");
  });
});

describe('the two in-build repairs share one free-tier allowance check', () => {
  it('the route memoises the allowance promise, so a build is counted once', () => {
    const route = readFileSync('src/server/routes/agentv3.ts', 'utf8');
    expect(route).toContain('const gameRepairAllowance');
    expect(route).toContain('allowed: () => (gameRepairAllowance.p ??= (async () => {');
  });
});

describe('the report code is an engine fact, like the placeholder repair line', () => {
  it('GAME_DEFECT_REPAIR is listed beside GAME_PLACEHOLDER_REPAIR in the engine-fact lists', () => {
    for (const f of ['src/server/AgentV3/BuildDiagnostics.ts', 'src/server/AgentV3/buildFindingSuggestions.ts']) {
      expect(readFileSync(f, 'utf8')).toContain("'GAME_PLACEHOLDER_REPAIR', 'GAME_DEFECT_REPAIR'");
    }
  });
});
