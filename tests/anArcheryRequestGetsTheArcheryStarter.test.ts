/**
 * 🏹 An archery request (galaga, space invaders, Hindi स्पेस शूटर) drawn flat gets the ready vertical space
 * shooter with the 2D kit (the 2D kit is laid down for it even when the genre reader did not read it as a moving 2D genre), and
 * the platform mounts it in src/App.tsx. A 3D space shooter keeps the 3D zombie-wave starter. Kill switch
 * AGENTV3_ARCHERY_STARTER=off restores the old plan.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { gameKitPlan, gameKitRecipeInput, archeryStarterEnabled } from '../src/server/AgentV3/gameKitSeed';
import { starterMountsFromRecipeInputs, starterToMount } from '../src/server/AgentV3/gameStarterMount';

const inputsOf = (x: string) => { const plan = gameKitPlan(x, 'vite-react'); return { plan, inputs: plan.map((r) => gameKitRecipeInput(r, plan, x)) }; };
const starters = (x: string): string[] => starterMountsFromRecipeInputs(inputsOf(x).inputs);
const mounted = (x: string) => {
  const { plan, inputs } = inputsOf(x);
  const shell = plan.includes('generate_game_shell') ? (inputs[plan.indexOf('generate_game_shell')] as { include?: string[] } | undefined)?.include : undefined;
  return starterToMount(starterMountsFromRecipeInputs(inputs), shell, plan.includes('generate_game_shell'));
};
const saved = process.env.AGENTV3_ARCHERY_STARTER;
afterEach(() => { if (saved === undefined) delete process.env.AGENTV3_ARCHERY_STARTER; else process.env.AGENTV3_ARCHERY_STARTER = saved; });

describe('an archery request gets the ready archery starter', () => {
  it('the switch is on by default; only "off" switches it off', () => {
    expect(archeryStarterEnabled({})).toBe(true);
    expect(archeryStarterEnabled({ AGENTV3_ARCHERY_STARTER: 'off' })).toBe(false);
  });
  it('flat archery requests get the archery starter with the 2D kit, mounted for the first preview', () => {
    for (const t of ['archery game banao, teer se nishana lagao', 'archery game', 'bow and arrow game', 'तीरंदाजी गेम बनाओ']) {
      expect(starters(t), t).toEqual(['archery']);
      expect(inputsOf(t).plan, t).toContain('generate_game_2d');
      expect(mounted(t), t).toBe('archery');
    }
  });
  it('roman-Hindi archery (teerandazi, tirandazi, teer se nishana, dhanush baan) gets the archery starter with the 2D kit', () => {
    for (const t of ['teerandazi game', 'tirandazi game', 'teer andaazi game', 'teer-andazi game', 'teerandaz game', 'teer se nishana lagao game', 'dhanush baan game', 'धनुष बाण गेम']) {
      expect(starters(t), t).toEqual(['archery']);
      expect(inputsOf(t).plan, t).toContain('generate_game_2d');
      expect(mounted(t), t).toBe('archery');
    }
  });
  it('roman-Hindi archery keeps the one-starter rules: a quiz about it keeps the quiz starter, a 3D one gets no flat starter, and the kill switch still turns it off', () => {
    expect(starters('teerandazi quiz game')).toEqual(['quiz']);
    expect(starters('3d teerandazi game')).toEqual([]);
    process.env.AGENTV3_ARCHERY_STARTER = 'off';
    expect(starters('teerandazi game')).toEqual([]);
  });
  it('a 3D archery request gets no flat archery starter; the space shooter starter is unchanged', () => {
    expect(starters('3d archery game')).toEqual([]);
    expect(starters('space shooter game banao')).toEqual(['spaceshooter']);
  });
  it('kill switch off: an archery request gets no archery starter, as before', () => {
    process.env.AGENTV3_ARCHERY_STARTER = 'off';
    expect(starters('archery game banao, teer se nishana lagao')).toEqual([]);
  });
});
