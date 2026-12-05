import { describe, expect, it } from 'vitest';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { RHYTHM_STAGE, RHYTHM_STAGE_PATH, RHYTHM_STARTER, RHYTHM_STARTER_PATH } from '../src/server/lib/GameRhythmStarter';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';

// Game-maker plan P3 (E5 #6): a rhythm request gets the ready four-lane rhythm game with the runtime.
describe('a rhythm request gets the rhythm starter', () => {
  const starterFor = (text: string) => {
    const plan = gameKitPlan(text);
    const input = gameKitRecipeInput('generate_game_runtime', plan, text) as { rhythmStarter?: boolean } | undefined;
    return { inPlan: plan.includes('generate_game_runtime'), rhythm: input?.rhythmStarter === true };
  };

  it('rhythm requests get it', () => {
    for (const t of ['rhythm game', 'piano tiles game', 'music game', 'tap to the beat game', 'रिदम गेम']) {
      expect(starterFor(t), t).toEqual({ inPlan: true, rhythm: true });
    }
  });

  it('other games and non-games do not', () => {
    for (const t of ['snake game', '2d platformer game', '3d rhythm game', 'music streaming website', 'idle animation for my website']) {
      expect(starterFor(t).rhythm, t).toBe(false);
    }
  });

  it('the runtime writes the starter and its stage only when asked', () => {
    expect(generateGameRuntime().files[RHYTHM_STARTER_PATH]).toBeUndefined();
    const on = generateGameRuntime(undefined, { rhythmStarter: true });
    expect(on.files[RHYTHM_STARTER_PATH]).toBe(RHYTHM_STARTER);
    expect(on.files[RHYTHM_STAGE_PATH]).toBe(RHYTHM_STAGE);
    expect(on.files['src/game/core/loop.ts']).toBeTruthy();
    expect(on.instructions).toMatch(/RHYTHM GAME ALREADY PLAYS ON DISK/);
    expect(generateGameRuntime().instructions).not.toMatch(/RHYTHM GAME/);
  });

  it('the starter source is plain text for a template (no backticks, no dollar-brace)', () => {
    for (const c of [RHYTHM_STARTER, RHYTHM_STAGE]) {
      expect(c.includes('`')).toBe(false);
      expect(c.includes('${')).toBe(false);
    }
  });
});
