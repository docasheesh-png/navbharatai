import { describe, expect, it } from 'vitest';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { IDLE_STARTER, IDLE_STARTER_PATH } from '../src/server/lib/GameIdleStarter';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';

// Game-maker plan P3 (E5 #7): a idle request gets the ready idle tycoon game with the runtime.
describe('a idle request gets the idle starter', () => {
  const starterFor = (text: string) => {
    const plan = gameKitPlan(text);
    const input = gameKitRecipeInput('generate_game_runtime', plan, text) as { idleStarter?: boolean } | undefined;
    return { inPlan: plan.includes('generate_game_runtime'), idle: input?.idleStarter === true };
  };

  it('idle requests get it', () => {
    for (const t of ['idle game', 'tycoon game', 'clicker game', 'chai stall tycoon game', 'टाइकून गेम']) {
      expect(starterFor(t), t).toEqual({ inPlan: true, idle: true });
    }
  });

  it('other games and non-games do not', () => {
    for (const t of ['snake game', '2d platformer game', '3d idle game', 'rhythm game', 'idle animation for my website']) {
      expect(starterFor(t).idle, t).toBe(false);
    }
  });

  it('the runtime writes the starter only when asked', () => {
    expect(generateGameRuntime().files[IDLE_STARTER_PATH]).toBeUndefined();
    const on = generateGameRuntime(undefined, { idleStarter: true });
    expect(on.files[IDLE_STARTER_PATH]).toBe(IDLE_STARTER);
    expect(on.files['src/game/core/loop.ts']).toBeTruthy();
    expect(on.instructions).toMatch(/IDLE TYCOON GAME ALREADY PLAYS ON DISK/);
    expect(generateGameRuntime().instructions).not.toMatch(/IDLE GAME/);
  });

  it('the starter source is plain text for a template (no backticks, no dollar-brace)', () => {
    for (const c of [IDLE_STARTER]) {
      expect(c.includes('`')).toBe(false);
      expect(c.includes('${')).toBe(false);
    }
  });
});
