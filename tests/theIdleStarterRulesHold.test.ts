import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { IDLE_STARTER } from '../src/server/lib/GameIdleStarter';

// Game-maker plan P3 (E5 #7): the idle starter's pure rules — short coin numbers and offline earnings (half rate, capped,
// never for a clock set back). The starter is source text for the user's app; its pure functions are evaluated here.
function loadRules(): Record<string, any> {
  const a = IDLE_STARTER.indexOf('/** Short coin numbers');
  const b = IDLE_STARTER.indexOf('interface IdleSave');
  const src = IDLE_STARTER.slice(a, b).replace(/\bexport /g, '');
  const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None } }).outputText;
  // eslint-disable-next-line no-new-func
  return new Function(js + '\nreturn { formatCoins, offlineEarnings, UPGRADE_AT, upgradeId };')();
}

describe('the idle starter rules hold', () => {
  const r = loadRules();

  it('short coin numbers', () => {
    expect([0, 9, 12.5, 950, 1200, 340000, 5.6e9, 7.8e12].map((n) => r.formatCoins(n))).toEqual(['0', '9', '12', '950', '1.2K', '340K', '5.6B', '7.8T']);
  });

  it('offline earnings: half rate, capped at 8 hours, zero for a clock set back or no businesses', () => {
    const h = 3600 * 1000;
    expect(r.offlineEarnings(1000, 1000 + 2 * h, 1, 8, 0.5).coins).toBe(3600);
    expect(r.offlineEarnings(1000, 1000 + 48 * h, 1, 8, 0.5).coins).toBe(8 * 3600 * 0.5);
    expect(r.offlineEarnings(5000, 1000, 1, 8, 0.5).coins).toBe(0);
    expect(r.offlineEarnings(0, 1e9, 1, 8, 0.5).coins).toBe(0);
    expect(r.offlineEarnings(1000, 1000 + h, 0, 8, 0.5).coins).toBe(0);
  });

  it('upgrade tiers unlock at 10, 25, 50 and 100 owned', () => {
    expect(r.UPGRADE_AT).toEqual([10, 25, 50, 100]);
    expect(r.upgradeId('stall', 2)).toBe('stall-x2-2');
  });
});
