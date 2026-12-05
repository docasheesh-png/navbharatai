/**
 * 🚌 Game-maker plan P5 (E5 #8): a bus driving / bus simulator game — and Hindi "बस ड्राइविंग गेम" — gets the ready 3D bus
 * driving simulator with the shell. A user who says 2D, or names another kind of game ("bus racing game"), is left as
 * before. One starter per game: the user's own words win over the appended intent line.
 */
import { describe, it, expect } from 'vitest';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';

const shellOf = (x: string) => gameKitRecipeInput('generate_game_shell', gameKitPlan(x), x) as { include?: string[] } & Record<string, unknown> | undefined;
const starters = (x: string): string[] => { const s = shellOf(x); return s ? Object.keys(s).filter((k) => k !== 'include').sort() : []; };
const is3D = (x: string) => gameKitPlan(x).includes('generate_game_3d');

describe('a bus driving game gets the ready bus driving starter', () => {
  it('English, Hinglish and Hindi', () => {
    for (const t of ['bus driving game', 'bus driving simulator game, passengers ko stop par utaro', 'city bus driving game', 'बस ड्राइविंग गेम']) {
      expect(starters(t), t).toEqual(['busDrivingStarter']);
      expect(is3D(t), t).toBe(true);
    }
  });

  it('2D, another kind of game, or not a bus game: no bus starter', () => {
    expect(starters('bus driving game 2d')).toEqual([]);
    expect(starters('bus racing game')).toEqual([]);
    expect(starters('car driving game')).toEqual([]);
    expect(starters('train simulator game banao')).toEqual(['trainSimStarter']); // a train simulator has its own starter
  });

  it('one starter per game with the intent line', () => {
    const own = shellOf('bus driving game\n[intent: racing game 3d]')!;
    expect(own.busDrivingStarter).toBe(true);
    expect(own.include).not.toContain('racingroadgame');
    expect(starters('racing game\n[intent: bus driving simulator 3d]')).toEqual([]);
    expect(starters('platformer game\n[intent: bus driving simulator 3d]')).toEqual([]);
    expect(starters('game banao\n[intent: bus driving simulator 3d]')).toEqual(['busDrivingStarter']);
    expect(starters('physics sandbox bus game')).toEqual(['physicsSandboxStarter']);
    // Horror and the bus simulator are both ready starters: the user's own words win, and the shell carries one starter.
    expect(starters('bus driving game\n[intent: horror game 3d]')).toEqual(['busDrivingStarter']);
    expect(starters('horror game\n[intent: bus driving simulator 3d]')).toEqual(['horrorStarter']);
    expect(starters('horror bus driving game')).toEqual([]);
    // The user's own words name another simulator (a train or a flight simulator): the intent line's bus simulator is not added.
    expect(starters('train simulator game\n[intent: bus driving simulator 3d]')).toEqual(['trainSimStarter']);
    expect(starters('flight simulator game\n[intent: bus driving simulator 3d]')).toEqual(['flightSimStarter']);
    expect(starters('ट्रेन सिम्युलेटर गेम\n[intent: bus driving simulator 3d]')).toEqual(['trainSimStarter']);
  });

  it('a big / open world wish drives on the big map, without the bus starter', () => {
    expect(starters('bus driving game open world')).toEqual([]);
  });

  it('the shell writes the bus file only when asked', () => {
    expect(Object.keys(generateGameShell(undefined, { busDrivingStarter: true }).files)).toContain('src/game/BusDrivingGame.tsx');
    expect(Object.keys(generateGameShell(undefined, {}).files)).not.toContain('src/game/BusDrivingGame.tsx');
  });
});
