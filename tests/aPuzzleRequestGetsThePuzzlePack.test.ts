import { describe, expect, it } from 'vitest';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { PUZZLE_STARTERS, PUZZLE_BASE_PATH, puzzleStarterFiles } from '../src/server/lib/GamePuzzlePackStarter';
import { gameKitPlan, gameKitRecipeInput, puzzleStartersFor } from '../src/server/AgentV3/gameKitSeed';
import { genreRegistryRow } from '../src/server/AgentV3/genreRegistry';

// Game-maker plan P3 (E5 #4): a puzzle-pack request gets the ready games with the runtime.
describe('a puzzle request gets the puzzle pack', () => {
  const seeded = (text: string) => {
    const plan = gameKitPlan(text);
    const input = gameKitRecipeInput('generate_game_runtime', plan, text) as { puzzleStarters?: string[] } | undefined;
    return { inPlan: plan.includes('generate_game_runtime'), starters: input?.puzzleStarters ?? [] };
  };

  it('a named game gets that game', () => {
    expect(seeded('sudoku game')).toEqual({ inPlan: true, starters: ['sudoku'] });
    expect(seeded('make a 2048 game')).toEqual({ inPlan: true, starters: ['2048'] });
    expect(seeded('tetris game banao')).toEqual({ inPlan: true, starters: ['tetris'] });
    expect(seeded('snake game')).toEqual({ inPlan: true, starters: ['snake'] });
    expect(seeded('flappy bird game')).toEqual({ inPlan: true, starters: ['flappy'] });
    expect(seeded('breakout game')).toEqual({ inPlan: true, starters: ['breakout'] });
    expect(seeded('brick breaker game')).toEqual({ inPlan: true, starters: ['breakout'] });
    expect(seeded('sudoku aur 2048 game').starters).toEqual(['sudoku', '2048']);
  });

  it('a plain puzzle game gets sudoku, 2048 and tetris', () => {
    expect(seeded('puzzle game').starters).toEqual(['sudoku', '2048', 'tetris']);
  });

  it('other games, match-3, board games, other puzzles and 3D requests do not', () => {
    for (const t of ['match 3 puzzle game', 'candy crush game', 'ludo board game', 'snake and ladder board game', 'snake ladder game',
      'word puzzle game', 'jigsaw puzzle game', '3d puzzle game', 'tetris 3d game', 'platformer game', 'a car racing game', 'to-do app']) {
      expect(puzzleStartersFor(t), t).toEqual([]);
    }
  });

  it('the runtime writes the named games with the shared stage, and only when asked', () => {
    const none = generateGameRuntime().files;
    expect(none[PUZZLE_BASE_PATH]).toBeUndefined();
    const some = generateGameRuntime(undefined, { puzzleStarters: ['snake', 'tetris'] });
    expect(Object.keys(some.files)).toEqual(expect.arrayContaining([PUZZLE_BASE_PATH, PUZZLE_STARTERS.snake.path, PUZZLE_STARTERS.tetris.path]));
    expect(some.files[PUZZLE_STARTERS.sudoku.path]).toBeUndefined();
    expect(some.instructions).toMatch(/PUZZLE PACK ALREADY PLAYS ON DISK/);
    expect(some.instructions).toMatch(/mountSnakeGame/);
    expect(generateGameRuntime().instructions).not.toMatch(/PUZZLE PACK/);
  });

  it('every starter source is plain text for a template (no backticks, no dollar-brace)', () => {
    for (const [p, c] of Object.entries(puzzleStarterFiles(['sudoku', '2048', 'tetris', 'snake', 'flappy', 'breakout']))) {
      expect(c.includes('`'), p).toBe(false);
      expect(c.includes('${'), p).toBe(false);
    }
  });

  it('the registry names the puzzle pack for puzzle, snake and arcade', () => {
    expect(genreRegistryRow('puzzle').starter).toBe('puzzle-pack');
    expect(genreRegistryRow('snake').starter).toBe('puzzle-pack');
    expect(genreRegistryRow('arcade').starter).toBe('puzzle-pack');
  });
});
