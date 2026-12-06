/**
 * 🏹 An archery request (galaga, space invaders, Hindi स्पेस शूटर) drawn flat gets the ready vertical space
 * shooter with the 2D kit (the 2D kit is laid down for it even when the genre reader did not read it as a moving 2D genre), and
 * the platform mounts it in src/App.tsx. A 3D space shooter keeps the 3D zombie-wave starter. Kill switch
 * AGENTV3_HIDE_SEEK_STARTER=off restores the old plan.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { gameKitPlan, gameKitRecipeInput, hideSeekStarterEnabled } from '../src/server/AgentV3/gameKitSeed';
import { starterMountsFromRecipeInputs, starterToMount } from '../src/server/AgentV3/gameStarterMount';

const inputsOf = (x: string) => { const plan = gameKitPlan(x, 'vite-react'); return { plan, inputs: plan.map((r) => gameKitRecipeInput(r, plan, x)) }; };
const starters = (x: string): string[] => starterMountsFromRecipeInputs(inputsOf(x).inputs);
const mounted = (x: string) => {
  const { plan, inputs } = inputsOf(x);
  const shell = plan.includes('generate_game_shell') ? (inputs[plan.indexOf('generate_game_shell')] as { include?: string[] } | undefined)?.include : undefined;
  return starterToMount(starterMountsFromRecipeInputs(inputs), shell, plan.includes('generate_game_shell'));
};
const saved = process.env.AGENTV3_HIDE_SEEK_STARTER;
afterEach(() => { if (saved === undefined) delete process.env.AGENTV3_HIDE_SEEK_STARTER; else process.env.AGENTV3_HIDE_SEEK_STARTER = saved; });

describe('a hide-and-seek request gets the ready hide-and-seek starter', () => {
  it('the switch is on by default; only "off" switches it off', () => {
    expect(hideSeekStarterEnabled({})).toBe(true);
    expect(hideSeekStarterEnabled({ AGENTV3_HIDE_SEEK_STARTER: 'off' })).toBe(false);
  });
  it('flat hide-and-seek requests get the hide-and-seek starter with the 2D kit, mounted for the first preview', () => {
    for (const t of ['hide and seek game banao bachon ke liye', 'hide and seek game', 'hide & seek game', 'lukka chhipi game', 'लुका-छिपी गेम बनाओ']) {
      expect(starters(t), t).toEqual(['hideseek']);
      expect(inputsOf(t).plan, t).toContain('generate_game_2d');
      expect(mounted(t), t).toBe('hideseek');
    }
  });
  it('a 3D hide-and-seek request gets no flat starter; farming and archery starters are unchanged', () => {
    expect(starters('3d hide and seek game')).toEqual([]);
    expect(starters('farming game')).toEqual(['farming']);
    expect(starters('archery game')).toEqual(['archery']);
  });
  it('one starter per game: a quiz about hide and seek, farming, space shooters or archery keeps the quiz starter', () => {
    expect(starters('hide and seek quiz game')).toEqual(['quiz']);
    expect(starters('space shooter quiz')).toEqual(['quiz']);
    expect(starters('archery quiz game')).toEqual(['quiz']);
  });
  it('kill switch off: a hide-and-seek request gets no hide-and-seek starter, as before', () => {
    process.env.AGENTV3_HIDE_SEEK_STARTER = 'off';
    expect(starters('hide and seek game banao bachon ke liye')).toEqual([]);
  });
});
