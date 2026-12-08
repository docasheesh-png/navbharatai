/**
 * ⚽🏀🧟 Owner t420u follow-up (b), 2026-12-05: a plain "football game", "basketball game" or "zombie game" — and the Hindi
 * "फुटबॉल गेम", "बास्केटबॉल गेम", "ज़ॉम्बी गेम" — gets the ready 3D starter. A user who says 2D, a keypad phone, cricket,
 * a quiz / app request and "Plants vs Zombies" are left as they were. One starter per game.
 */
import { describe, it, expect } from 'vitest';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { buildGenreSpec } from '../src/server/AgentV3/genreRegistry';

const starters = (x: string): string[] => {
  const plan = gameKitPlan(x);
  const shell = gameKitRecipeInput('generate_game_shell', plan, x) as Record<string, unknown> | undefined;
  return shell ? Object.keys(shell).filter((k) => k !== 'include').sort() : [];
};
const is3D = (x: string) => gameKitPlan(x).includes('generate_game_3d');

describe('a plain football / basketball / zombie game gets its ready starter', () => {
  it('English', () => {
    expect(starters('football game')).toEqual(['footballStarter']);
    expect(starters('basketball game')).toEqual(['basketballStarter']);
    expect(starters('zombie game')).toEqual(['zombieWavesStarter']);
    for (const t of ['football game', 'basketball game', 'zombie game']) expect(is3D(t), t).toBe(true);
  });

  it('Hindi', () => {
    expect(starters('फुटबॉल गेम')).toEqual(['footballStarter']);
    expect(starters('बास्केटबॉल गेम')).toEqual(['basketballStarter']);
    expect(starters('ज़ॉम्बी गेम')).toEqual(['zombieWavesStarter']);
    expect(buildGenreSpec('फुटबॉल गेम').family).toBe('sports-football');
    expect(buildGenreSpec('बास्केटबॉल गेम').family).toBe('sports-basketball');
  });

  it('a user who says 2D, a keypad phone, cricket stay as before', () => {
    expect(starters('2d football game')).toEqual([]);
    expect(starters('2d zombie game')).toEqual([]);
    expect(is3D('football game for nokia keypad phone')).toBe(false);
    // Cricket now gets the ready 3D cricket starter (P3, E5 #3); see aCricketRequestGetsTheCricketStarter.
    expect(is3D('cricket game')).toBe(true);
  });

  it('app requests are not games', () => {
    expect(gameKitPlan('football quiz app')).toEqual([]);
    expect(gameKitPlan('make a football website')).toEqual([]);
  });

  it('Plants vs Zombies is not given the zombie arena', () => {
    expect(starters('plants vs zombies game')).toEqual([]);
  });

  it('mixed words get ONE starter: the sport wins', () => {
    expect(starters('zombie football game')).toEqual(['footballStarter']);
    expect(starters('basketball zombie game')).toEqual(['basketballStarter']);
  });

  it('independent review: a side-scrolling zombie game stays flat; one starter per game with the physics sandbox', () => {
    expect(is3D('side scrolling zombie game')).toBe(false);
    expect(starters('side scrolling zombie game')).toEqual([]);
    expect(starters('zombie physics sandbox game')).toEqual(['physicsSandboxStarter']);
  });

  it('independent review: a zombie game that names another kind of game keeps the build of that kind, as on main', () => {
    for (const t of ['zombie tower defense game', 'zombie runner game', 'zombie idle game', 'zombie racing game', 'zombie platformer game', 'zombie survival horror game']) {
      expect(starters(t), t).not.toContain('zombieWavesStarter');
    }
    expect(is3D('zombie tower defense game')).toBe(false);
    expect(is3D('zombie idle game')).toBe(false);
    expect(is3D('zombie platformer game')).toBe(false);
  });

  it("independent review: the user's own zombie word wins over an intent line that names another kind", () => {
    expect(starters('zombie game\n[intent: racing game 3d]')).toEqual(['zombieWavesStarter']);
  });

  it('CI coverage benchmark: a zombie survival game gets the walled zombie arena, not also a big map and the open world', () => {
    for (const t of ['zombie survival game', 'zombie shooting survival game banao, waves me zombie aaye']) {
      expect(gameKitPlan(t), t).not.toContain('generate_athree_map');
      expect(gameKitPlan(t), t).not.toContain('generate_open_world');
      expect(starters(t), t).toEqual(['zombieWavesStarter']);
    }
  });

  it('a zombie game whose user asked for a big / open world keeps the open world and gets no zombie arena', () => {
    for (const t of ['zombie game open world', 'zombie game with big map']) {
      expect(gameKitPlan(t), t).toContain('generate_open_world');
      expect(starters(t), t).not.toContain('zombieWavesStarter');
    }
  });
});
