/**
 * ⚔️ Game-maker plan P5 (E5 #10): an RTS / real-time strategy game gets the ready 3D top-down RTS with the shell.
 * A user who says 2D, or names another kind of game, is left as before. One starter per game: the user's own words win
 * over the appended intent line.
 */
import { describe, it, expect } from 'vitest';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';

const shellOf = (x: string) => gameKitRecipeInput('generate_game_shell', gameKitPlan(x), x) as { include?: string[] } & Record<string, unknown> | undefined;
const starters = (x: string): string[] => { const s = shellOf(x); return s ? Object.keys(s).filter((k) => k !== 'include').sort() : []; };
const is3D = (x: string) => gameKitPlan(x).includes('generate_game_3d');

describe('an RTS game gets the ready RTS starter', () => {
  it('English and Hinglish', () => {
    for (const t of ['rts game', 'real time strategy game', 'rts game banao']) {
      expect(starters(t), t).toEqual(['rtsStarter']);
      expect(is3D(t), t).toBe(true);
    }
  });

  it('2D, another kind of game, or not an RTS: no RTS starter', () => {
    expect(starters('rts game 2d')).toEqual([]);
    expect(starters('rts racing game')).toEqual([]);
    expect(starters('car driving game')).toEqual([]);
    expect(starters('tower defense game')).toEqual([]);
  });

  it('one starter per game with the intent line', () => {
    expect(starters('racing game\n[intent: rts 3d]')).toEqual([]);
    expect(starters('horror game\n[intent: rts 3d]')).toEqual(['horrorStarter']);
    expect(starters('game banao\n[intent: rts 3d]')).toEqual(['rtsStarter']);
    expect(starters('rts game\n[intent: football game 3d]')).toEqual(['rtsStarter']);
    expect(starters('rts game\n[intent: train simulator 3d]')).toEqual(['rtsStarter']);
    expect(starters('train simulator game\n[intent: rts 3d]')).toEqual(['trainSimStarter']);
    expect(starters('voxel sandbox game\n[intent: rts 3d]')).toEqual(['voxelStarter']);
  });

  it('the shell writes the RTS file only when asked', () => {
    expect(Object.keys(generateGameShell(undefined, { rtsStarter: true }).files)).toContain('src/game/RtsGame.tsx');
    expect(Object.keys(generateGameShell(undefined, {}).files)).not.toContain('src/game/RtsGame.tsx');
  });
});
