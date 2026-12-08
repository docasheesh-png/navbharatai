/**
 * NB-10: the free starter playtest bench saw the ready space shooter throw "ReferenceError: FONT is not defined"
 * hundreds of times while it was played (Stable 20). The starter's source uses FONT for its canvas text but never
 * declared it. Every generated starter that uses FONT must declare it.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SPACE_SHOOTER_STARTER } from '../src/server/lib/GameSpaceShooterStarter';

describe('generated game starters that draw text with FONT', () => {
  it('the space shooter starter declares FONT before using it', () => {
    expect(SPACE_SHOOTER_STARTER).toMatch(/\bFONT\b/);
    expect(SPACE_SHOOTER_STARTER).toMatch(/const FONT = '[^']+';/);
  });

  it('every starter generator source that uses FONT declares it', () => {
    const dir = 'src/server/lib';
    const missing: string[] = [];
    for (const f of readdirSync(dir)) {
      if (!/^Game.*Starter.*\.ts$/.test(f) || /\.test\.ts$/.test(f)) continue;
      const src = readFileSync(join(dir, f), 'utf8');
      if (/\+ FONT\b|\bFONT \+/.test(src) && !/(const|let|var) FONT\s*=/.test(src)) missing.push(f);
    }
    expect(missing).toEqual([]);
  });
});
