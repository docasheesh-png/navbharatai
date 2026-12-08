/**
 * ✈️ Game-maker plan P5 (E5 #8): a flight / plane simulator game — and Hindi "फ्लाइट सिम्युलेटर गेम" — gets the ready 3D flight
 * simulator with the shell. A user who says 2D, or names another kind of game ("flight racing game"), is left as before.
 * One starter per game: the user's own words win over the appended intent line.
 */
import { describe, it, expect } from 'vitest';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';

const shellOf = (x: string) => gameKitRecipeInput('generate_game_shell', gameKitPlan(x), x) as { include?: string[] } & Record<string, unknown> | undefined;
const starters = (x: string): string[] => { const s = shellOf(x); return s ? Object.keys(s).filter((k) => k !== 'include').sort() : []; };
const is3D = (x: string) => gameKitPlan(x).includes('generate_game_3d');

describe('a flight simulator game gets the ready flight simulator starter', () => {
  it('English, Hinglish and Hindi', () => {
    for (const t of ['flight simulator game', '3d flight simulator game banao, plane udao aur land karo', 'plane simulator game', 'फ्लाइट सिम्युलेटर गेम']) {
      expect(starters(t), t).toEqual(['flightSimStarter']);
      expect(is3D(t), t).toBe(true);
    }
  });

  it('2D, another kind of game, or not a flight game: no flight starter', () => {
    expect(starters('flight simulator game 2d')).toEqual([]);
    expect(starters('flight racing game')).toEqual([]);
    expect(starters('car driving game')).toEqual([]);
    expect(starters('horror flight game')).toEqual(['horrorStarter']); // the user's own horror word keeps the horror house
  });

  it('one starter per game with the intent line', () => {
    const own = shellOf('flight simulator game\n[intent: racing game 3d]')!;
    expect(own.flightSimStarter).toBe(true);
    expect(own.include).not.toContain('racingroadgame');
    expect(starters('racing game\n[intent: flight simulator 3d]')).toEqual([]);
    expect(starters('platformer game\n[intent: flight simulator 3d]')).toEqual([]);
    expect(starters('game banao\n[intent: flight simulator 3d]')).toEqual(['flightSimStarter']);
    expect(starters('horror game\n[intent: flight simulator 3d]')).toEqual(['horrorStarter']);
    // Bus, train and flight are all ready simulators: the user's own words win, and the shell carries one starter.
    expect(starters('bus driving game\n[intent: flight simulator 3d]')).toEqual(['busDrivingStarter']);
    expect(starters('train simulator game\n[intent: flight simulator 3d]')).toEqual(['trainSimStarter']);
    expect(starters('flight simulator game\n[intent: bus driving simulator 3d]')).toEqual(['flightSimStarter']);
    expect(starters('flight simulator game\n[intent: train simulator 3d]')).toEqual(['flightSimStarter']);
    expect(starters('flight simulator game\n[intent: football game 3d]')).toEqual(['flightSimStarter']);
    expect(starters('flight simulator game\n[intent: basketball game 3d]')).toEqual(['flightSimStarter']);
  });

  it('a big / open world wish drives on the big map, without the flight starter', () => {
    expect(starters('flight simulator game open world')).toEqual([]);
  });

  it('the shell writes the flight file only when asked', () => {
    expect(Object.keys(generateGameShell(undefined, { flightSimStarter: true }).files)).toContain('src/game/FlightSimGame.tsx');
    expect(Object.keys(generateGameShell(undefined, {}).files)).not.toContain('src/game/FlightSimGame.tsx');
  });
});
