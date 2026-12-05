/**
 * 🕯️ Game-maker plan P5 (E5 #11): a horror / scary / haunted game — and Hindi "भूतिया गेम" — gets the ready first-person
 * horror starter with the 3D shell. A user who says 2D is left as before. One starter per game: the user's own words win
 * over the appended intent line, and a horror request that asks for a big / open world keeps the open-world starter only.
 */
import { describe, it, expect } from 'vitest';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';

const starters = (x: string): string[] => {
  const plan = gameKitPlan(x);
  const shell = gameKitRecipeInput('generate_game_shell', plan, x) as Record<string, unknown> | undefined;
  return shell ? Object.keys(shell).filter((k) => k !== 'include').sort() : [];
};
const is3D = (x: string) => gameKitPlan(x).includes('generate_game_3d');
const bigWorld = (x: string) => gameKitPlan(x).some((r) => r === 'generate_athree_map' || r === 'generate_open_world');

describe('a horror game gets the ready horror starter', () => {
  it('English and Hindi', () => {
    for (const t of ['horror game', 'make a scary horror game', 'haunted house game', 'horror survival game', 'भूतिया गेम', 'डरावना गेम']) {
      expect(starters(t), t).toEqual(['horrorStarter']);
      expect(is3D(t), t).toBe(true);
    }
  });

  it('a horror game the user says is 2D gets no horror starter', () => {
    expect(starters('horror game 2d')).toEqual([]);
  });

  it('one starter per game: a sport or the physics sandbox named beside horror keeps its own starter', () => {
    expect(starters('horror football game')).toEqual(['footballStarter']);
    expect(starters('physics sandbox horror game')).toEqual(['physicsSandboxStarter']);
  });

  it('the user\'s own horror words win over an appended intent line; the intent line fills a gap', () => {
    expect(starters('horror game\n[intent: football game 3d]')).toEqual(['horrorStarter']);
    expect(starters('horror game\n[intent: physics sandbox game 3d]')).toEqual(['horrorStarter']);
    expect(starters('football game\n[intent: horror game 3d]')).toEqual(['footballStarter']);
    expect(starters('zombie game\n[intent: horror game 3d]')).toEqual(['zombieWavesStarter']);
    expect(starters('game banao\n[intent: horror game 3d]')).toEqual(['horrorStarter']);
  });

  it('a horror word beside another kind of game keeps that kind\'s build (no horror house)', () => {
    for (const t of ['horror tower defense game', 'horror racing game 3d', 'horror platformer game', 'scary runner game', 'horror idle game', 'horror puzzle game']) {
      expect(starters(t), t).toEqual([]);
    }
  });

  it('the user\'s own horror words keep the racing road / lane runner modules out when an intent line names racing', () => {
    const x = 'horror game\n[intent: racing game 3d]';
    const shell = gameKitRecipeInput('generate_game_shell', gameKitPlan(x), x) as { include?: string[]; horrorStarter?: boolean };
    expect(shell.horrorStarter).toBe(true);
    expect(shell.include).not.toContain('racingroadgame');
    expect(shell.include).not.toContain('lanerunnergame');
  });

  it('a horror request that asks for a big / open world keeps the big world and no horror house', () => {
    expect(bigWorld('horror game open world')).toBe(true);
    expect(starters('horror game open world')).toEqual([]);
    expect(bigWorld('horror game')).toBe(false);
  });

  it('the shell writes the horror file only when asked', () => {
    expect(Object.keys(generateGameShell(undefined, { horrorStarter: true }).files)).toContain('src/game/HorrorGame.tsx');
    expect(Object.keys(generateGameShell(undefined, {}).files)).not.toContain('src/game/HorrorGame.tsx');
  });
});
