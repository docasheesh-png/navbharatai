import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { RHYTHM_STARTER } from '../src/server/lib/GameRhythmStarter';

// Game-maker plan P3 (E5 #6): the rhythm starter's pure rules — charts from step text, judging windows, accuracy and
// grade, and the latency calibration (median tap-to-beat gap). The starter is source text for the user's app; its pure
// functions are evaluated here with the imports and the class removed.
function loadRules(): Record<string, any> {
  const cut = RHYTHM_STARTER.indexOf('const FONT =');
  const src = RHYTHM_STARTER.slice(0, cut).replace(/^import .*$/gm, '').replace(/\bexport /g, '');
  const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None } }).outputText;
  // eslint-disable-next-line no-new-func
  return new Function(js + '\nreturn { chartFor, judge, noteFor, accuracy, gradeFor, pointsFor, calibrationOffset, RHYTHM_SONGS };')();
}

describe('the rhythm starter rules hold', () => {
  const r = loadRules();

  it('charts read step text: each x is a note, after the count-in, one character per half-beat', () => {
    const song = { name: 't', bpm: 120, tones: [1, 1, 1, 1], lanes: ['x...', '.x..', '....', '...x'] };
    const notes = r.chartFor(song, 4);
    expect(notes.map((n: any) => [n.lane, Number(n.time.toFixed(3))])).toEqual([[0, 2], [1, 2.25], [3, 2.75]]);
    for (const id of Object.keys(r.RHYTHM_SONGS)) {
      const s = r.RHYTHM_SONGS[id];
      expect(new Set(s.lanes.map((l: string) => l.length)).size, id).toBe(1);
      expect(r.chartFor(s).length, id).toBeGreaterThan(10);
    }
  });

  it('judging windows: perfect within 55 ms, good within 120 ms, else miss; the nearest unjudged note wins', () => {
    expect(r.judge(0)).toBe('perfect');
    expect(r.judge(-55)).toBe('perfect');
    expect(r.judge(56)).toBe('good');
    expect(r.judge(-120)).toBe('good');
    expect(r.judge(121)).toBe('miss');
    const notes = [{ lane: 0, time: 1 }, { lane: 0, time: 1.1 }, { lane: 1, time: 1.02 }];
    expect(r.noteFor(notes, 0, 1.08)).toBe(notes[1]);
    notes[1].hit = 'perfect';
    expect(r.noteFor(notes, 0, 1.08)).toBe(notes[0]);
    expect(r.noteFor(notes, 2, 1.0)).toBeNull();
  });

  it('accuracy, grade, points and calibration', () => {
    expect(r.accuracy([{ hit: 'perfect' }, { hit: 'good' }, { hit: 'miss' }, {}])).toBeCloseTo(1.5 / 4);
    expect([0.96, 0.9, 0.75, 0.55, 0.2].map((a) => r.gradeFor(a))).toEqual(['S', 'A', 'B', 'C', 'D']);
    expect(r.pointsFor('perfect', 0)).toBe(100);
    expect(r.pointsFor('perfect', 10)).toBe(200);
    expect(r.pointsFor('good', 100)).toBe(250);
    expect(r.pointsFor('miss', 5)).toBe(0);
    const beats = Array.from({ length: 12 }, (_, b) => 1 + b * 0.6);
    expect(r.calibrationOffset(beats.map((b) => b + 0.08), beats)).toBe(80);
    expect(r.calibrationOffset(beats.map((b) => b - 0.04), beats)).toBe(-40);
    expect(r.calibrationOffset([1.05, 9], beats)).toBeNull();
  });
});
