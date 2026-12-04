/**
 * P1a — THE GAME KIT READS WHAT THE REQUEST ASKS FOR (owner's game-maker plan, approved 2026-12-04).
 * Four reader defects, each measured on main 32684c9a6 before the fix:
 *   • "a first person shooter with enemies, health and a restart button" got the 2D kit (no "game" word, no title);
 *   • "gta jaisa open world game banao jisme gaadi chura sako" got the big map with nobody standing on it (Q-3484);
 *   • "an endless runner through a jungle temple" got the 2D kit (Q-3483);
 *   • "3d football game banao, goal karo" never got the football rules, because only the flat branch laid the pack.
 * The guards below are the flat games, the races and the non-games that must NOT change.
 */
import { describe, expect, it } from 'vitest';
import { gameKitPlan, gameKitWants3D, openWorldOnFoot } from '../src/server/AgentV3/gameKitSeed';

const plan = (p: string) => gameKitPlan(p, 'vite-react');

describe('🎯 a shooter played from a 3D view is 3D, even with no "game" word', () => {
  it.each([
    'a first person shooter with enemies, health and a restart button',
    'a third-person shooter',
    'third person shooter with zombies',
  ])('%s → 3D kit', (p) => {
    expect(gameKitWants3D(p)).toBe(true);
    expect(plan(p)).toContain('generate_game_3d');
    expect(plan(p)).not.toContain('generate_game_2d');
  });

  it.each([
    'a 2d first person shooter',
    'first person shooter puzzle game',
    'a first person shooter for nokia keypad phone',
    'fps counter app',
  ])('%s stays out of the 3D kit', (p) => {
    expect(plan(p)).not.toContain('generate_game_3d');
  });

  it('a non-game first-person app gets no game kit at all', () => {
    expect(plan('first person camera app')).toEqual([]);
  });
});

describe('🏃 an unnamed endless runner is a 3D lane runner', () => {
  it.each(['endless runner', 'an endless runner through a jungle temple with coins and jumps', 'build an endless runner for mobile'])(
    '%s → 3D kit with the shell', (p) => {
      expect(plan(p)).toContain('generate_game_3d');
      expect(plan(p)).toContain('generate_game_shell');
      expect(plan(p)).not.toContain('generate_game_2d');
    });

  it.each(['2d endless runner', 'temple run jaisa 2D game banao', 'chrome dino jaisa runner game, cactus se bacho', 'a side-scrolling endless runner'])(
    '%s keeps the 2D kit', (p) => {
      expect(plan(p)).toContain('generate_game_2d');
      expect(plan(p)).not.toContain('generate_game_3d');
    });
});

describe('🧍 a GTA-style world is on foot even when it names a car', () => {
  it.each(['gta jaisa open world game banao jisme gaadi chura sako aur police peeche aaye', 'gta vice city jaisa game banao jisme car chori karni ho'])(
    '%s → on-foot starter on the big map', (p) => {
      expect(openWorldOnFoot(p)).toBe(true);
      expect(plan(p)).toContain('generate_open_world');
    });

  it.each(['gta jaisa racing game banao', 'gta 5 jaisa game banao car racing ke saath', 'gta style bike race', 'open world game with cars', 'car game banao'])(
    '%s → no on-foot starter (a race, or not a GTA world)', (p) => {
      expect(plan(p)).not.toContain('generate_open_world');
    });
});

describe('⚽ football and cricket get their rules from the India games pack, 3D or flat', () => {
  it.each([
    'football game banao', 'soccer game', '3d football game banao, goal karo', 'फुटबॉल गेम बनाओ',
    'cricket game banao jisme batting aur bowling ho', 'क्रिकेट गेम बनाओ', '3d cricket game banao',
  ])('%s → rules pack', (p) => {
    expect(plan(p)).toContain('generate_board_games');
  });

  it.each(['football quiz game', 'cricket quiz game'])('%s is a quiz: no sports rules', (p) => {
    expect(plan(p)).not.toContain('generate_board_games');
  });

  it.each(['a football website', 'cricket score website'])('%s is not a game: no kit', (p) => {
    expect(plan(p)).toEqual([]);
  });
});
