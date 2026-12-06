/**
 * ❓ A quiz / GK / trivia request (and Hindi क्विज़) gets the ready quiz game with the runtime, and the platform mounts it
 * in src/App.tsx. A 3D quiz, a quiz app / website get none. Kill switch AGENTV3_QUIZ_STARTER=off restores the old plan.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { gameKitPlan, gameKitRecipeInput, quizStarterEnabled } from '../src/server/AgentV3/gameKitSeed';
import { starterMountsFromRecipeInputs, starterToMount } from '../src/server/AgentV3/gameStarterMount';

const inputsOf = (x: string) => { const plan = gameKitPlan(x, 'vite-react'); return { plan, inputs: plan.map((r) => gameKitRecipeInput(r, plan, x)) }; };
const starters = (x: string): string[] => { const { inputs } = inputsOf(x); return starterMountsFromRecipeInputs(inputs); };
const mounted = (x: string) => {
  const { plan, inputs } = inputsOf(x);
  const shell = plan.includes('generate_game_shell') ? (inputs[plan.indexOf('generate_game_shell')] as { include?: string[] } | undefined)?.include : undefined;
  return starterToMount(starterMountsFromRecipeInputs(inputs), shell, plan.includes('generate_game_shell'));
};
const saved = process.env.AGENTV3_QUIZ_STARTER;
afterEach(() => { if (saved === undefined) delete process.env.AGENTV3_QUIZ_STARTER; else process.env.AGENTV3_QUIZ_STARTER = saved; });

describe('a quiz request gets the ready quiz starter', () => {
  it('the switch is on by default; only "off" switches it off', () => {
    expect(quizStarterEnabled({})).toBe(true);
    expect(quizStarterEnabled({ AGENTV3_QUIZ_STARTER: 'off' })).toBe(false);
  });
  it('English, Hinglish and Hindi quiz requests get the quiz starter, mounted for the first preview', () => {
    for (const t of ['GK quiz game banao timer ke saath', 'create a quiz game with 10 questions', 'a physics quiz game for class 10', 'क्विज़ गेम बनाओ']) {
      expect(starters(t), t).toEqual(['quiz']);
      expect(mounted(t), t).toBe('quiz');
    }
  });
  it('a 3D quiz, a quiz app and a quiz website get no quiz starter', () => {
    expect(starters('3d quiz game')).toEqual([]);
    expect(starters('quiz app')).toEqual([]);
    expect(starters('make a quiz website')).toEqual([]);
  });
  it('other flat starters are unchanged', () => {
    expect(starters('idle tycoon game')).toEqual(['idle']);
    expect(starters('rhythm game')).toEqual(['rhythm']);
  });
  it('kill switch off: a quiz request gets no quiz starter, as before', () => {
    process.env.AGENTV3_QUIZ_STARTER = 'off';
    expect(starters('GK quiz game banao timer ke saath')).toEqual([]);
  });
});
