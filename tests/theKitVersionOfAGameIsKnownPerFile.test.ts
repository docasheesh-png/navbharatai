/**
 * 🧬 Game-maker plan P6 (E7): the kit's version is known PER FILE for an existing game, read from the kit history.
 *   • a file exactly the current kit → current;
 *   • a file exactly an older version a recipe wrote → older-kit, with how many versions behind;
 *   • bytes no recipe ever wrote → edited (never a version);
 *   • kit paths the project does not hold → absent.
 * Read-only: the report writes nothing and changes no refresh decision.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { currentKitId, kitFileVersion, kitVersionReport } from '../src/server/lib/gameKitVersion';
import { GAME_KIT_HISTORY } from '../src/server/lib/gameKitHistory';
import { recipeFilePool } from '../src/server/lib/gameRecipeLayers';

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const HISTORY = {
  'src/game/a.ts': [sha('a1'), sha('a2'), sha('a3')],
  'src/game/b.ts': [sha('b1')],
};

describe('the kit version of a game is known per file', () => {
  it('current, older-kit (with versions behind) and edited', () => {
    expect(kitFileVersion('src/game/a.ts', 'a3', HISTORY)).toEqual({ path: 'src/game/a.ts', state: 'current', version: 3, latest: 3, behind: 0 });
    expect(kitFileVersion('src/game/a.ts', 'a1', HISTORY)).toEqual({ path: 'src/game/a.ts', state: 'older-kit', version: 1, latest: 3, behind: 2 });
    expect(kitFileVersion('src/game/a.ts', 'my own a', HISTORY)).toEqual({ path: 'src/game/a.ts', state: 'edited', version: null, latest: 3, behind: null });
    expect(kitFileVersion('src/App.tsx', 'anything', HISTORY)).toBeNull();
  });

  it('the report counts each state and lists kit files the project does not hold', () => {
    const r = kitVersionReport({ 'src/game/a.ts': 'a2', 'src/App.tsx': 'app' }, HISTORY);
    expect(r.files).toEqual([{ path: 'src/game/a.ts', state: 'older-kit', version: 2, latest: 3, behind: 1 }]);
    expect(r.absent).toEqual(['src/game/b.ts']);
    expect(r.counts).toEqual({ current: 0, olderKit: 1, edited: 0 });
    expect(r.oldestVersionHeld).toBe(2);
    expect(r.kitId).toBe(currentKitId(HISTORY));
  });

  it('a present but unreadable kit file is left out, not called edited or absent', () => {
    const r = kitVersionReport({ 'src/game/a.ts': null, 'src/game/b.ts': 'b1' }, HISTORY);
    expect(r.files.map((f) => f.path)).toEqual(['src/game/b.ts']);
    expect(r.absent).toEqual([]);
  });

  it('the kit id changes when a kit file gets a new version', () => {
    const next = { ...HISTORY, 'src/game/b.ts': [sha('b1'), sha('b2')] };
    expect(currentKitId(next)).not.toBe(currentKitId(HISTORY));
    expect(currentKitId(HISTORY)).toMatch(/^[0-9a-f]{12}$/);
  });

  it('every file the recipes ship today is the CURRENT version in the real history', () => {
    const pool = recipeFilePool();
    const project: Record<string, string> = {};
    for (const [p, l] of pool) project[p] = l.content;
    const r = kitVersionReport(project, GAME_KIT_HISTORY);
    const notCurrent = r.files.filter((f) => f.state !== 'current').map((f) => `${f.path} ${f.state}`);
    expect(notCurrent).toEqual([]);
    expect(r.counts.current).toBe(pool.size);
  });

  it('the report does not change its input', () => {
    const project = { 'src/game/a.ts': 'a2' };
    const copy = { ...project };
    kitVersionReport(project, HISTORY);
    expect(project).toEqual(copy);
  });
});

describe('a version that shipped again later', () => {
  it('is read as its newest occurrence', () => {
    const h = { 'src/game/c.ts': [sha('c1'), sha('c2'), sha('c1'), sha('c3')] };
    expect(kitFileVersion('src/game/c.ts', 'c1', h)).toEqual({ path: 'src/game/c.ts', state: 'older-kit', version: 3, latest: 4, behind: 1 });
  });
});
