/**
 * 🚆 Game-maker plan P5 (E5 #8): a train / railway simulator game — and Hindi "ट्रेन सिम्युलेटर गेम" — gets the ready 3D train
 * simulator with the shell. A user who says 2D, or names another kind of game ("train racing game"), is left as before.
 * One starter per game: the user's own words win over the appended intent line.
 */
import { describe, it, expect } from 'vitest';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';

const shellOf = (x: string) => gameKitRecipeInput('generate_game_shell', gameKitPlan(x), x) as { include?: string[] } & Record<string, unknown> | undefined;
const starters = (x: string): string[] => { const s = shellOf(x); return s ? Object.keys(s).filter((k) => k !== 'include').sort() : []; };
const is3D = (x: string) => gameKitPlan(x).includes('generate_game_3d');

describe('a train simulator game gets the ready train simulator starter', () => {
  it('English, Hinglish and Hindi', () => {
    for (const t of ['train simulator game', 'train simulator game banao, signal aur station ke saath', 'railway simulator game', 'ट्रेन सिम्युलेटर गेम']) {
      expect(starters(t), t).toEqual(['trainSimStarter']);
      expect(is3D(t), t).toBe(true);
    }
  });

  it('2D, another kind of game, or not a train game: no train starter', () => {
    expect(starters('train simulator game 2d')).toEqual([]);
    expect(starters('train racing game')).toEqual([]);
    expect(starters('car driving game')).toEqual([]);
    expect(starters('horror train game')).toEqual([]);
  });

  it('one starter per game with the intent line', () => {
    const own = shellOf('train simulator game\n[intent: racing game 3d]')!;
    expect(own.trainSimStarter).toBe(true);
    expect(own.include).not.toContain('racingroadgame');
    expect(starters('racing game\n[intent: train simulator 3d]')).toEqual([]);
    expect(starters('platformer game\n[intent: train simulator 3d]')).toEqual([]);
    expect(starters('game banao\n[intent: train simulator 3d]')).toEqual(['trainSimStarter']);
    expect(starters('horror game\n[intent: train simulator 3d]')).toEqual(['horrorStarter']);
    // Bus and train are both ready simulators: the user's own words win, and the shell carries one starter.
    expect(starters('bus driving game\n[intent: train simulator 3d]')).toEqual(['busDrivingStarter']);
    expect(starters('train simulator game\n[intent: bus driving simulator 3d]')).toEqual(['trainSimStarter']);
    expect(starters('bus train simulator game')).toEqual([]);
    // The user's own train simulator words win over an intent line that names a sport (review of the train PR, 2026-12-05).
    expect(starters('train simulator game\n[intent: football game 3d]')).toEqual(['trainSimStarter']);
    expect(starters('train simulator game\n[intent: basketball game 3d]')).toEqual(['trainSimStarter']);
  });

  it('a big / open world wish drives on the big map, without the train starter', () => {
    expect(starters('train simulator game open world')).toEqual([]);
  });

  it('the shell writes the train file only when asked', () => {
    expect(Object.keys(generateGameShell(undefined, { trainSimStarter: true }).files)).toContain('src/game/TrainSimGame.tsx');
    expect(Object.keys(generateGameShell(undefined, {}).files)).not.toContain('src/game/TrainSimGame.tsx');
  });
});
