import { describe, expect, it } from 'vitest';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';
import { PHYSICS_SANDBOX_STARTER, PHYSICS_SANDBOX_STARTER_PATH } from '../src/server/lib/GamePhysicsSandboxStarter';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { buildGenreSpec } from '../src/server/AgentV3/genreRegistry';

// Game-maker plan P5 (E5 #12): a physics sandbox request gets the ready 3D physics sandbox with the shell.
describe('a physics sandbox request gets the physics sandbox starter', () => {
  const starterFor = (text: string) => {
    const plan = gameKitPlan(text);
    const input = gameKitRecipeInput('generate_game_shell', plan, text) as { physicsSandboxStarter?: boolean } | undefined;
    return { inShell: plan.includes('generate_game_shell'), sandbox: input?.physicsSandboxStarter === true, map: plan.some((r) => /world_map|athree/.test(r)) };
  };

  it('physics sandbox requests get it, without a big map', () => {
    for (const t of ['physics sandbox game', 'make a physics sandbox game', 'physics playground game', 'ragdoll sandbox game']) {
      const r = starterFor(t);
      expect(r.inShell, t).toBe(true);
      expect(r.sandbox, t).toBe(true);
      expect(r.map, t).toBe(false);
    }
  });

  it('other sandbox and non-game requests do not', () => {
    for (const t of ['open world sandbox game', 'minecraft sandbox game', 'make a website about a physics sandbox', 'racing game']) {
      expect(starterFor(t).sandbox, t).toBe(false);
    }
  });

  it('other sandbox requests still get their map', () => {
    for (const t of ['open world sandbox game', 'minecraft sandbox game']) {
      expect(starterFor(t).map, t).toBe(true);
    }
  });

  it('the shell writes the starter only when asked', () => {
    expect(generateGameShell().files[PHYSICS_SANDBOX_STARTER_PATH]).toBeUndefined();
    const on = generateGameShell(undefined, { physicsSandboxStarter: true });
    expect(on.files[PHYSICS_SANDBOX_STARTER_PATH]).toBe(PHYSICS_SANDBOX_STARTER);
    expect(on.instructions).toMatch(/PHYSICS SANDBOX ALREADY PLAYS ON DISK/);
  });

  it('the genre registry knows the family', () => {
    expect(buildGenreSpec('make a physics sandbox game').family).toBe('physics-sandbox');
    expect(buildGenreSpec('racing game').family).not.toBe('physics-sandbox');
  });

  it('the starter source is plain text for a template (no backticks, no dollar-brace)', () => {
    expect(PHYSICS_SANDBOX_STARTER.includes('`')).toBe(false);
    expect(PHYSICS_SANDBOX_STARTER.includes('${')).toBe(false);
  });
});
