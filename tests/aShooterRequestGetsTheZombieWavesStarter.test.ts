import { describe, expect, it } from 'vitest';
import { generateGameShell, GAME_SHELL_MODULES } from '../src/server/lib/GameShellGenerator';
import { ZOMBIE_WAVES_STARTER, ZOMBIE_WAVES_STARTER_PATH, generateZombieWavesStarter } from '../src/server/lib/GameZombieWavesStarter';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';

// Game-maker plan P3 (E5 #2): a 3D shooter request gets the ready zombie-wave arena starter with the game shell.
describe('a 3D shooter request gets the zombie-wave arena starter', () => {
  const starterFor = (text: string) => {
    const plan = gameKitPlan(text);
    const input = gameKitRecipeInput('generate_game_shell', plan, text) as { include?: string[]; zombieWavesStarter?: boolean } | undefined;
    return { inPlan: plan.includes('generate_game_shell'), starter: input?.zombieWavesStarter === true, include: input?.include };
  };

  it('3D shooter requests get it', () => {
    for (const t of ['fps zombie game', 'first person shooter with zombies', 'third person shooter arena', '3d zombie shooter']) {
      const r = starterFor(t);
      expect(r.inPlan, t).toBe(true);
      expect(r.starter, t).toBe(true);
    }
  });

  it('other games, a royale and a 2D shooter do not', () => {
    for (const t of ['a car racing game', 'Make a 2D platformer game like Mario', 'pubg style game', 'space shooter game', 'make a shooting game']) {
      expect(starterFor(t).starter, t).toBe(false);
    }
  });

  it('the race starter is still left out of a shooter shell (the include filter is unchanged)', () => {
    const r = starterFor('fps zombie game');
    expect(r.include).toBeDefined();
    expect(r.include).not.toContain('racingroadgame');
    expect(r.include!.length).toBeLessThan(GAME_SHELL_MODULES.length);
  });

  it('the shell writes the starter only when asked', () => {
    expect(generateGameShell().files[ZOMBIE_WAVES_STARTER_PATH]).toBeUndefined();
    const withIt = generateGameShell(undefined, { zombieWavesStarter: true });
    expect(withIt.files[ZOMBIE_WAVES_STARTER_PATH]).toBe(ZOMBIE_WAVES_STARTER);
    expect(withIt.instructions).toMatch(/ZOMBIE-WAVE ARENA ALREADY PLAYS ON DISK/);
    expect(generateGameShell().instructions).not.toMatch(/ZOMBIE-WAVE ARENA ALREADY PLAYS ON DISK/);
  });

  it('the starter source is plain text for a template (no backticks, no dollar-brace)', () => {
    expect(ZOMBIE_WAVES_STARTER.includes('`')).toBe(false);
    expect(ZOMBIE_WAVES_STARTER.includes('${')).toBe(false);
  });

  it('the starter is built on the kit: shell, entities, weapon, projectiles, waves, bullet collision', () => {
    for (const imp of ['./GameCanvas', './systems/entities', './systems/weapon', './systems/projectile', './systems/spawner', './play/bulletCollision']) {
      expect(ZOMBIE_WAVES_STARTER, imp).toContain("from '" + imp + "'");
    }
    expect(generateZombieWavesStarter().files[ZOMBIE_WAVES_STARTER_PATH]).toBe(ZOMBIE_WAVES_STARTER);
  });
});
