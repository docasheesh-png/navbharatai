/**
 * Small starter gaps (2026-12-06):
 *  • "idle quiz game" named both the idle and the quiz starter, so automount mounted nothing. One starter per game: the user's
 *    main noun (the noun next to "game") wins — "idle quiz game" → quiz, "quiz idle game" → idle.
 *  • Roman-Hindi spellings get the same starter as their English / Devanagari forms: luka chupi / luka chipi → hide-and-seek,
 *    sawal jawab → quiz, kriket / kiriket → cricket, kisaan → farming, zombi → zombie, bhutiya → horror, saanp → snake,
 *    futbol → football. Roman "saanp seedhi" (snakes and ladders) is not the snake starter.
 */
import { describe, it, expect } from 'vitest';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { starterMountsFromRecipeInputs, starterToMount } from '../src/server/AgentV3/gameStarterMount';

const inputsOf = (x: string) => { const plan = gameKitPlan(x, 'vite-react'); return { plan, inputs: plan.map((r) => gameKitRecipeInput(r, plan, x)) }; };
const starters = (x: string): string[] => starterMountsFromRecipeInputs(inputsOf(x).inputs);
const mounted = (x: string) => {
  const { plan, inputs } = inputsOf(x);
  const shell = plan.includes('generate_game_shell') ? (inputs[plan.indexOf('generate_game_shell')] as { include?: string[] } | undefined)?.include : undefined;
  return starterToMount(starterMountsFromRecipeInputs(inputs), shell, plan.includes('generate_game_shell'));
};

describe('idle vs quiz: the user\'s main noun wins, so exactly one starter', () => {
  it('"idle quiz game" keeps the quiz starter', () => {
    for (const t of ['idle quiz game', 'idle tycoon quiz game', 'clicker quiz game', 'idle quiz game banao', 'quiz game with idle rewards']) {
      expect(starters(t), t).toEqual(['quiz']);
      expect(mounted(t), t).toBe('quiz');
    }
  });
  it('"quiz idle game" keeps the idle starter', () => {
    for (const t of ['quiz idle game', 'trivia idle game', 'idle game with quiz rounds', 'idle tycoon game with trivia questions', 'sawal jawab idle game']) {
      expect(starters(t), t).toEqual(['idle']);
      expect(mounted(t), t).toBe('idle');
    }
  });
  it('an appended intent line is not the user: the user\'s own words decide', () => {
    expect(starters('idle quiz game [intent: build an idle tycoon]')).toEqual(['quiz']);
    expect(starters('quiz idle game [intent: quiz]')).toEqual(['idle']);
  });
  it('plain idle and plain quiz are unchanged', () => {
    expect(starters('idle tycoon game')).toEqual(['idle']);
    expect(starters('GK quiz game')).toEqual(['quiz']);
  });
});

describe('roman-Hindi spellings get the same ready starter', () => {
  it('luka chupi / luka chipi → hide-and-seek, with the 2D kit', () => {
    for (const t of ['luka chupi game', 'luka chipi game', 'luka chhipi game banao', 'luka chhupi game', 'looka choopi game', 'lukka chhipi game']) {
      expect(starters(t), t).toEqual(['hideseek']);
      expect(inputsOf(t).plan, t).toContain('generate_game_2d');
    }
    expect(starters('luka chupi quiz game')).toEqual(['quiz']);
    expect(starters('3d luka chupi game')).toEqual([]);
  });
  it('sawal jawab → quiz', () => {
    for (const t of ['sawal jawab game', 'sawal jawab ka game', 'sawaal jawaab game', 'sawal jawab quiz game']) expect(starters(t), t).toEqual(['quiz']);
  });
  it('kriket / kiriket / crickat → cricket', () => {
    for (const t of ['kriket game banao', 'kiriket game', 'crickat game', 'criccket game', 'cricket game']) expect(starters(t), t).toEqual(['cricket']);
    expect(starters('kriket quiz game')).toEqual(['quiz']);
  });
  it('kisaan → farming; zombi → zombie; bhutiya / bhoot wala / darawana → horror; saanp → snake; futbol → football', () => {
    expect(starters('kisaan game')).toEqual(['farming']);
    expect(starters('zombi game')).toEqual(['zombie']);
    for (const t of ['bhutiya game', 'bhoot wala game', 'darawana game']) expect(starters(t), t).toEqual(['horror']);
    expect(starters('saanp game')).toEqual(['snake']);
    expect(starters('saanp seedhi game')).toEqual([]);
    expect(starters('futbol game')).toEqual(['football']);
  });
});
