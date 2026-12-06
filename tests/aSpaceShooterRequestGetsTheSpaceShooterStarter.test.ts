/**
 * 🚀 A space / spaceship shooter request (galaga, space invaders, Hindi स्पेस शूटर) drawn flat gets the ready vertical space
 * shooter with the 2D kit (the 2D kit is laid down for it even when the genre reader did not read it as a moving 2D genre), and
 * the platform mounts it in src/App.tsx. A 3D space shooter keeps the 3D zombie-wave starter. Kill switch
 * AGENTV3_SPACE_SHOOTER_STARTER=off restores the old plan.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { gameKitPlan, gameKitRecipeInput, spaceShooterStarterEnabled } from '../src/server/AgentV3/gameKitSeed';
import { starterMountsFromRecipeInputs, starterToMount } from '../src/server/AgentV3/gameStarterMount';

const inputsOf = (x: string) => { const plan = gameKitPlan(x, 'vite-react'); return { plan, inputs: plan.map((r) => gameKitRecipeInput(r, plan, x)) }; };
const starters = (x: string): string[] => starterMountsFromRecipeInputs(inputsOf(x).inputs);
const mounted = (x: string) => {
  const { plan, inputs } = inputsOf(x);
  const shell = plan.includes('generate_game_shell') ? (inputs[plan.indexOf('generate_game_shell')] as { include?: string[] } | undefined)?.include : undefined;
  return starterToMount(starterMountsFromRecipeInputs(inputs), shell, plan.includes('generate_game_shell'));
};
const saved = process.env.AGENTV3_SPACE_SHOOTER_STARTER;
afterEach(() => { if (saved === undefined) delete process.env.AGENTV3_SPACE_SHOOTER_STARTER; else process.env.AGENTV3_SPACE_SHOOTER_STARTER = saved; });

describe('a space shooter request gets the ready space shooter starter', () => {
  it('the switch is on by default; only "off" switches it off', () => {
    expect(spaceShooterStarterEnabled({})).toBe(true);
    expect(spaceShooterStarterEnabled({ AGENTV3_SPACE_SHOOTER_STARTER: 'off' })).toBe(false);
  });
  it('flat space shooter requests get the space shooter starter with the 2D kit, mounted for the first preview', () => {
    for (const t of ['space shooter game with asteroids and a boss', 'space shooter game banao', '2d space shooter', 'spaceship shooting game', 'galaga jaisa game banao', 'स्पेस शूटर गेम बनाओ']) {
      expect(starters(t), t).toEqual(['spaceshooter']);
      expect(inputsOf(t).plan, t).toContain('generate_game_2d');
      expect(mounted(t), t).toBe('spaceshooter');
    }
  });
  it('a 3D space shooter keeps the 3D zombie-wave starter; other 2D starters are unchanged', () => {
    expect(starters('3d space shooter game')).toEqual(['zombie']);
    expect(starters('2d endless runner game')).toEqual(['runner2d']);
    expect(starters('GK quiz game banao timer ke saath')).toEqual(['quiz']);
  });
  it('kill switch off: a space shooter request gets no space shooter starter, as before', () => {
    process.env.AGENTV3_SPACE_SHOOTER_STARTER = 'off';
    expect(starters('space shooter game with asteroids and a boss')).toEqual([]);
    expect(inputsOf('galaga jaisa game banao').plan).not.toContain('generate_game_2d');
  });
});
