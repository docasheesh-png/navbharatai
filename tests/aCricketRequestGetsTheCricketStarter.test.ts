/**
 * 🏏 Game-maker plan P3 (E5 #3): a cricket request — "cricket game banao", Hindi "क्रिकेट गेम" — gets the ready 3D cricket
 * batting game with the shell, and it is 3D unless the user says 2D. Kill switch AGENTV3_CRICKET_STARTER=off restores the
 * old plan (flat kit + the India games pack's cricket rules). A quiz about cricket, a 2D cricket game, and a request that
 * also names football or basketball never get the cricket starter (one starter per game).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { gameKitPlan, gameKitRecipeInput, cricketStarterEnabled } from '../src/server/AgentV3/gameKitSeed';
import { starterMountsFromRecipeInputs } from '../src/server/AgentV3/gameStarterMount';

const starters = (x: string): string[] => {
  const plan = gameKitPlan(x, 'vite-react');
  return starterMountsFromRecipeInputs(plan.map((r) => gameKitRecipeInput(r, plan, x)));
};
const is3D = (x: string) => gameKitPlan(x, 'vite-react').includes('generate_game_3d');
const saved = process.env.AGENTV3_CRICKET_STARTER;
afterEach(() => { if (saved === undefined) delete process.env.AGENTV3_CRICKET_STARTER; else process.env.AGENTV3_CRICKET_STARTER = saved; });

describe('a cricket request gets the ready 3D cricket starter', () => {
  it('the switch is on by default; only "off" switches it off', () => {
    expect(cricketStarterEnabled({})).toBe(true);
    expect(cricketStarterEnabled({ AGENTV3_CRICKET_STARTER: 'off' })).toBe(false);
    expect(cricketStarterEnabled({ AGENTV3_CRICKET_STARTER: ' OFF ' })).toBe(false);
  });

  it('English, Hinglish and Hindi cricket requests are 3D and get the cricket starter', () => {
    for (const t of ['cricket game', 'cricket game banao jisme batting aur bowling ho', 'gully cricket game banao', 'a 3d cricket game with batting and bowling', 'क्रिकेट गेम बनाओ']) {
      expect(is3D(t), t).toBe(true);
      expect(starters(t), t).toEqual(['cricket']);
    }
  });

  it('the user\'s own cricket words win over an appended intent line', () => {
    expect(starters('cricket game banao\n[intent: first person shooter game 3d]')).toEqual(['cricket']);
  });

  it('a 2D cricket game and a cricket quiz get no cricket starter', () => {
    expect(starters('2d cricket game')).toEqual([]);
    expect(is3D('2d cricket game')).toBe(false);
    expect(starters('cricket quiz game'), 'a cricket quiz is a quiz: it gets the quiz starter, not the 3D cricket one').toEqual(['quiz']);
  });

  it('one starter per game: cricket with football keeps the football starter; football and basketball are unchanged', () => {
    expect(starters('cricket football game')).toEqual(['football']);
    expect(starters('football game')).toEqual(['football']);
    expect(starters('basketball game')).toEqual(['basketball']);
  });

  it('kill switch off: a plain cricket request is flat with the rules only, as before', () => {
    process.env.AGENTV3_CRICKET_STARTER = 'off';
    expect(starters('cricket game')).toEqual([]);
    expect(is3D('cricket game')).toBe(false);
    expect(gameKitPlan('cricket game', 'vite-react')).toContain('generate_board_games');
  });
});
