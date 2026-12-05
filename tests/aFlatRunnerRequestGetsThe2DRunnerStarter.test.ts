import { describe, expect, it } from 'vitest';
import { generateGame2D } from '../src/server/lib/Game2DGenerator';
import { CANVAS_STAGE, CANVAS_STAGE_PATH, RUNNER_2D_STARTER, RUNNER_2D_STARTER_PATH } from '../src/server/lib/GameRunner2DStarter';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';

// Game-maker plan P3 (E5 #5): a runner request drawn flat gets the ready 2D runner with the 2D kit.
describe('a flat runner request gets the 2D runner starter', () => {
  const starterFor = (text: string) => {
    const plan = gameKitPlan(text);
    const input = gameKitRecipeInput('generate_game_2d', plan, text) as { runner2DStarter?: boolean; platformerStarter?: boolean } | undefined;
    return { inPlan: plan.includes('generate_game_2d'), runner: input?.runner2DStarter === true, platformer: input?.platformerStarter === true };
  };

  it('flat runner requests get it', () => {
    for (const t of ['2d runner game', 'dino runner game', 'side scrolling runner game']) {
      expect(starterFor(t), t).toEqual({ inPlan: true, runner: true, platformer: false });
    }
  });

  it('3D runners, platformers and other games do not', () => {
    for (const t of ['runner game', '3d runner game', '2d platformer game', 'snake game']) {
      expect(starterFor(t).runner, t).toBe(false);
    }
    expect(starterFor('2d platformer game').platformer).toBe(true);
  });

  it('the 2D kit writes the starter and its stage only when asked', () => {
    expect(generateGame2D().files[RUNNER_2D_STARTER_PATH]).toBeUndefined();
    const on = generateGame2D(undefined, { runner2DStarter: true });
    expect(on.files[RUNNER_2D_STARTER_PATH]).toBe(RUNNER_2D_STARTER);
    expect(on.files[CANVAS_STAGE_PATH]).toBe(CANVAS_STAGE);
    expect(on.instructions).toMatch(/2D RUNNER ALREADY PLAYS ON DISK/);
    expect(generateGame2D().instructions).not.toMatch(/2D RUNNER/);
  });

  it('the starter source is plain text for a template (no backticks, no dollar-brace)', () => {
    for (const c of [RUNNER_2D_STARTER, CANVAS_STAGE]) {
      expect(c.includes('`')).toBe(false);
      expect(c.includes('${')).toBe(false);
    }
  });
});
