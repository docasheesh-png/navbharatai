import { describe, it, expect } from 'vitest';
import { gamePlaytestModule, gamePlaytestConfig, LATE_LOOKS, LATE_MIN_MS, STILL_BELOW } from '../src/server/AgentV3/gamePlaytest';

// 🔴 THE LATE ACCELERATOR LOOK IS A WINDOW OF SECONDS, NOT A COUNT OF LOOKS (NB-11). In CI's real browser a game that
// ignores every control came back GAME_PLAYTEST_NOT_RUN ("ran out of time while driving it with the keyboard") instead of
// GAME_PLAYTEST_ISSUES: each of the 8 looks was a 1 s wait plus a screenshot and a compare, ~4 s on a slow page, so the
// "8 s" look ate ~35 s of the 90 s budget. This runs the probe's own late-look block (cut from the script the sandbox
// runs) against a fake page on a fake clock.
const SCRIPT = gamePlaytestModule(gamePlaytestConfig('http://127.0.0.1:1/'), 'const chromium = null;');

function lateLookBlock(): string {
  const start = SCRIPT.indexOf('if (out.gas < cfg.stillBelow) {');
  expect(start).toBeGreaterThan(0);
  let depth = 0;
  for (let i = SCRIPT.indexOf('{', start); i < SCRIPT.length; i++) {
    if (SCRIPT[i] === '{') depth++;
    else if (SCRIPT[i] === '}' && --depth === 0) return SCRIPT.slice(start, i + 1);
  }
  throw new Error('late-look block not closed');
}

async function runLateLook(shotMs: number, changeAt = Infinity) {
  let now = 1_000_000;
  const clock = { now: () => now };
  let looks = 0;
  const page = {
    waitForTimeout: async (ms: number) => { now += ms; },
    keyboard: { down: async () => {}, up: async () => {} },
    evaluate: async () => Math.round((now - 1_000_000) / 16), // a page drawing ~60 fps of fake time
  };
  const shot = async () => { now += shotMs; return now; };
  const compare = async () => { looks++; return { change: now - 1_000_000 >= changeAt ? 1 : 0 }; };
  const out: Record<string, number> = { gas: 0 };
  const cfg = { stillBelow: STILL_BELOW, lateLooks: LATE_LOOKS };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  await new AsyncFunction('page', 'box', 'cfg', 'out', 'shot', 'compare', 'Date', lateLookBlock())(page, {}, cfg, out, shot, compare, clock);
  return { out, looks };
}

describe('the late accelerator look', () => {
  it('on a fast page still takes all its looks, one a second, and reaches the "never moves" minimum', async () => {
    const { out, looks } = await runLateLook(0);
    expect(looks).toBe(LATE_LOOKS);
    expect(out.gasLate).toBe(0);
    expect(out.gasLateMs).toBeGreaterThanOrEqual(LATE_MIN_MS);
  });

  it('on a slow page (4 s screenshots) ends after its seconds, not after 8 slow looks, and still reaches the minimum', async () => {
    const { out, looks } = await runLateLook(4000);
    // Before the fix: 8 looks x 9 s = 72+ s of a 90 s budget.
    expect(out.gasLateMs).toBeLessThan(LATE_LOOKS * 1000 + 2 * (1000 + 4000));
    expect(out.gasLateMs).toBeGreaterThanOrEqual(LATE_MIN_MS);
    expect(looks).toBeLessThan(LATE_LOOKS);
  });

  it('still stops the moment anything moves', async () => {
    const { out, looks } = await runLateLook(0, 3000);
    expect(out.gasLate).toBe(1);
    expect(looks).toBeLessThanOrEqual(4);
  });
});
