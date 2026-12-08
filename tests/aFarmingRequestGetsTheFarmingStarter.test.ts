/**
 * 🏹 An archery request (galaga, space invaders, Hindi स्पेस शूटर) drawn flat gets the ready vertical space
 * shooter with the 2D kit (the 2D kit is laid down for it even when the genre reader did not read it as a moving 2D genre), and
 * the platform mounts it in src/App.tsx. A 3D space shooter keeps the 3D zombie-wave starter. Kill switch
 * AGENTV3_FARMING_STARTER=off restores the old plan.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { gameKitPlan, gameKitRecipeInput, farmingStarterEnabled } from '../src/server/AgentV3/gameKitSeed';
import { starterMountsFromRecipeInputs, starterToMount } from '../src/server/AgentV3/gameStarterMount';

const inputsOf = (x: string) => { const plan = gameKitPlan(x, 'vite-react'); return { plan, inputs: plan.map((r) => gameKitRecipeInput(r, plan, x)) }; };
const starters = (x: string): string[] => starterMountsFromRecipeInputs(inputsOf(x).inputs);
const mounted = (x: string) => {
  const { plan, inputs } = inputsOf(x);
  const shell = plan.includes('generate_game_shell') ? (inputs[plan.indexOf('generate_game_shell')] as { include?: string[] } | undefined)?.include : undefined;
  return starterToMount(starterMountsFromRecipeInputs(inputs), shell, plan.includes('generate_game_shell'));
};
const saved = process.env.AGENTV3_FARMING_STARTER;
afterEach(() => { if (saved === undefined) delete process.env.AGENTV3_FARMING_STARTER; else process.env.AGENTV3_FARMING_STARTER = saved; });

describe('a farming request gets the ready farming starter', () => {
  it('the switch is on by default; only "off" switches it off', () => {
    expect(farmingStarterEnabled({})).toBe(true);
    expect(farmingStarterEnabled({ AGENTV3_FARMING_STARTER: 'off' })).toBe(false);
  });
  it('flat farming requests get the farming starter with the runtime, mounted for the first preview', () => {
    for (const t of ['farming simulator game banao, khet me fasal ugao', 'farming game', 'kheti game banao', 'किसान खेती गेम बनाओ']) {
      expect(starters(t), t).toEqual(['farming']);
      expect(inputsOf(t).plan, t).toContain('generate_game_runtime');
      expect(mounted(t), t).toBe('farming');
    }
  });
  it('a 3D farming request gets no flat farming starter; archery and quiz starters are unchanged', () => {
    expect(starters('3d farming game')).toEqual([]);
    expect(starters('archery game')).toEqual(['archery']);
    expect(starters('GK quiz game banao timer ke saath')).toEqual(['quiz']);
  });
  it('kill switch off: a farming request gets no farming starter, as before', () => {
    process.env.AGENTV3_FARMING_STARTER = 'off';
    expect(starters('farming simulator game banao, khet me fasal ugao')).toEqual([]);
  });
});
