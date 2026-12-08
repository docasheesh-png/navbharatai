/**
 * 🧱 Game-maker plan P5 (E5 #9): a voxel / block-building / Minecraft-style game gets the ready 3D voxel sandbox with the
 * shell. A user who says 2D, or names another kind of game, is left as before. One starter per game.
 */
import { describe, it, expect } from 'vitest';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';

const shellOf = (x: string) => gameKitRecipeInput('generate_game_shell', gameKitPlan(x), x) as { include?: string[] } & Record<string, unknown> | undefined;
const starters = (x: string): string[] => { const s = shellOf(x); return s ? Object.keys(s).filter((k) => k !== 'include').sort() : []; };
const is3D = (x: string) => gameKitPlan(x).includes('generate_game_3d');

describe('a voxel game gets the ready voxel sandbox starter', () => {
  it('English and Hinglish', () => {
    for (const t of ['voxel sandbox game', 'minecraft style block building game', 'block building game banao']) {
      expect(starters(t), t).toEqual(['voxelStarter']);
      expect(is3D(t), t).toBe(true);
    }
  });

  it('2D, another kind of game, or not a voxel game: no voxel starter', () => {
    expect(starters('voxel game 2d')).toEqual([]);
    expect(starters('voxel racing game')).toEqual([]);
    expect(starters('car driving game')).toEqual([]);
  });

  it('one starter per game with the intent line', () => {
    expect(starters('racing game\n[intent: voxel sandbox 3d]')).toEqual([]);
    expect(starters('horror game\n[intent: voxel sandbox 3d]')).toEqual(['horrorStarter']);
    expect(starters('game banao\n[intent: voxel sandbox 3d]')).toEqual(['voxelStarter']);
    // The user's own words win over the intent line, and the shell carries one starter (bus, train and flight are ready simulators).
    expect(starters('voxel sandbox game\n[intent: football game 3d]')).toEqual(['voxelStarter']);
    expect(starters('voxel sandbox game\n[intent: train simulator 3d]')).toEqual(['voxelStarter']);
    expect(starters('train simulator game\n[intent: voxel sandbox 3d]')).toEqual(['trainSimStarter']);
    expect(starters('minecraft sandbox game')).toEqual(['voxelStarter']);
  });

  it('the shell writes the voxel file only when asked', () => {
    expect(Object.keys(generateGameShell(undefined, { voxelStarter: true }).files)).toContain('src/game/VoxelGame.tsx');
    expect(Object.keys(generateGameShell(undefined, {}).files)).not.toContain('src/game/VoxelGame.tsx');
  });
});
