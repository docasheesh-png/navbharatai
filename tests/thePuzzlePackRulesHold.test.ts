import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { PUZZLE_BASE, SUDOKU_STARTER, GAME_2048_STARTER, TETRIS_STARTER } from '../src/server/lib/GamePuzzlePackStarter';

// Game-maker plan P3 (E5 #4): the puzzle pack's rules, run from the starter source itself (it is source text for the
// user's project): sudoku puzzles have exactly one solution, 2048 merges once per tile, Tetris turns with SRS.

/** Evaluate the shared stage plus a starter's source (imports removed) and hand back the named top-level declarations. */
function loadFrom(source: string, names: string[]): Record<string, (...a: any[]) => any> {
  const js = (src: string) => ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText
    .replace(/^import[^;]*;\s*$/gm, '').replace(/^export /gm, '');
  return new Function(js(PUZZLE_BASE) + '\n' + js(source) + '\nreturn { ' + names.join(', ') + ' };')();
}

describe('the puzzle pack rules hold', () => {
  it('every sudoku puzzle has exactly one solution, with the givens of its difficulty', () => {
    const m = loadFrom(SUDOKU_STARTER, ['makeSudoku', 'countSudokuSolutions']);
    for (const [d, givens] of [['easy', 40], ['medium', 32], ['hard', 26]] as const) {
      for (const seed of [1, 2, 3, 4]) {
        const { puzzle, solution } = m.makeSudoku(d, seed);
        expect(puzzle.filter(Boolean).length, d).toBe(givens);
        expect(m.countSudokuSolutions(puzzle, 2)).toBe(1);
        puzzle.forEach((v: number, i: number) => { if (v) expect(v).toBe(solution[i]); });
        for (let r = 0; r < 9; r++) {
          expect(new Set(solution.slice(r * 9, r * 9 + 9)).size).toBe(9);
          expect(new Set(Array.from({ length: 9 }, (_, k) => solution[k * 9 + r])).size).toBe(9);
        }
      }
    }
  });

  it('2048 slides and merges each tile once', () => {
    const m = loadFrom(GAME_2048_STARTER, ['slideLine']);
    expect(m.slideLine([2, 2, 2, 2])).toEqual({ line: [4, 4, 0, 0], gained: 8 });
    expect(m.slideLine([4, 4, 8, 0])).toEqual({ line: [8, 8, 0, 0], gained: 8 });
    expect(m.slideLine([2, 0, 2, 4])).toEqual({ line: [4, 4, 0, 0], gained: 4 });
    expect(m.slideLine([2, 4, 8, 16])).toEqual({ line: [2, 4, 8, 16], gained: 0 });
  });

  it('Tetris rotations are SRS: four turns return the spawn shape, and the kick tables cover every turn', () => {
    const m = loadFrom(TETRIS_STARTER, ['pieceCells', 'kicksFor']);
    const key = (cells: Array<[number, number]>) => cells.map((c) => c.join(',')).sort().join(' ');
    for (const p of ['I', 'J', 'L', 'O', 'S', 'T', 'Z']) {
      expect(key(m.pieceCells(p, 4))).toBe(key(m.pieceCells(p, 0)));
      for (let r = 0; r < 4; r++) expect(m.pieceCells(p, r)).toHaveLength(4);
    }
    expect(key(m.pieceCells('T', 1))).toBe(key([[0, 1], [1, 1], [2, 1], [1, 2]]));
    for (const [a, b] of [[0, 1], [1, 0], [1, 2], [2, 1], [2, 3], [3, 2], [3, 0], [0, 3]]) {
      expect(m.kicksFor('T', a, b)).toHaveLength(5);
      expect(m.kicksFor('I', a, b)).toHaveLength(5);
    }
    expect(m.kicksFor('O', 0, 1)).toEqual([[0, 0]]);
  });
});
