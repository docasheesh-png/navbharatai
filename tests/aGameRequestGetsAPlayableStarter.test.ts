/**
 * Whatever game the user asks for, the platform lays a playable starter when no named starter already owns the request.
 * Fighting, tower defense and the India board/card tables used to stop at rules. An unmatched request used to stop at
 * the shared kit. These tests lock the new starters, the blueprint modes, and that named starters still win.
 */
import { describe, expect, it } from 'vitest';
import { compileGameBlueprint } from '../src/server/lib/GameBlueprint';
import { boardTableModeFor } from '../src/server/lib/GameBoardTableStarter';
import { generateGenreKits } from '../src/server/lib/GameGenreKitsGenerator';
import { generateBoardGames } from '../src/server/lib/BoardGamesGenerator';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import {
  boardTableStarterWanted, customStarterWanted, fightingStarterWanted, gameKitPlan, gameKitRecipeInput,
  towerDefenseStarterWanted,
} from '../src/server/AgentV3/gameKitSeed';
import { starterMountsFromRecipeInputs, starterToMount } from '../src/server/AgentV3/gameStarterMount';
import { coverageOf } from '../src/server/AgentV3/gameCoverage';

const inputsOf = (x: string) => {
  const plan = gameKitPlan(x, 'vite-react');
  return { plan, inputs: plan.map((r) => gameKitRecipeInput(r, plan, x)) };
};
const starters = (x: string): string[] => starterMountsFromRecipeInputs(inputsOf(x).inputs);
const mounted = (x: string) => {
  const { plan, inputs } = inputsOf(x);
  const shell = plan.includes('generate_game_shell') ? (inputs[plan.indexOf('generate_game_shell')] as { include?: string[] } | undefined)?.include : undefined;
  return starterToMount(starterMountsFromRecipeInputs(inputs), shell, plan.includes('generate_game_shell'));
};

describe('fighting and tower defense play from the first preview', () => {
  it.each([
    'a boxing game against a computer opponent',
    'kushti wala game banao, dangal me ladai',
    'tekken jaisa 3d fighting game banao',
  ])('%s gets the fighting starter', (prompt) => {
    expect(fightingStarterWanted(prompt), prompt).toBe(true);
    expect(starters(prompt), prompt).toEqual(['fighting']);
    expect(mounted(prompt), prompt).toBe('fighting');
    expect(coverageOf(prompt).coverage, prompt).toBe('starter');
  });

  it('a tower defense request gets the tower-defense starter', () => {
    const prompt = 'tower defense game banao, qila bachao';
    expect(towerDefenseStarterWanted(prompt)).toBe(true);
    expect(starters(prompt)).toEqual(['towerdefense']);
    expect(mounted(prompt)).toBe('towerdefense');
    expect(coverageOf(prompt).coverage).toBe('starter');
  });

  it('the genre-kit recipe writes the playable files only when asked', () => {
    const plain = generateGenreKits(['fighting']);
    expect(plain.files['src/game/fighting/FightingGame.ts']).toBeUndefined();
    const ready = generateGenreKits(['fighting'], { fightingStarter: true });
    expect(ready.files['src/game/fighting/FightingGame.ts']).toContain('mountFightingGame');
    expect(ready.files['src/game/genres/fighting.ts']).toContain('createMatch');
    const td = generateGenreKits(['towerDefense'], { towerDefenseStarter: true });
    expect(td.files['src/game/towerdefense/TowerDefenseGame.ts']).toContain('mountTowerDefenseGame');
  });
});

describe('India board and card games get a playable table', () => {
  it.each([
    ['chess game banao computer ke against', 'chess'],
    ['ludo game banao 4 players ke liye', 'ludo'],
    ['carrom board game banao', 'carrom'],
    ['saanp seedhi (snakes and ladders) game banao', 'snakes'],
    ['teen patti card game banao, sirf points ke saath', 'teenpatti'],
    ['business (vyapaar) board game banao', 'business'],
    ['candy crush jaisa match-3 game', 'match3'],
  ] as const)('%s → %s', (prompt, mode) => {
    expect(boardTableModeFor(prompt)).toBe(mode);
    expect(boardTableStarterWanted(prompt), prompt).toBe(true);
    expect(starters(prompt), prompt).toEqual(['boardtable']);
    expect(mounted(prompt), prompt).toBe('boardtable');
    expect(coverageOf(prompt).coverage, prompt).toBe('starter');
  });

  it('a classic snake game keeps the puzzle-pack snake, not snakes and ladders', () => {
    expect(boardTableModeFor('classic snake game banao')).toBeNull();
    expect(starters('classic snake game banao')).toEqual(['snake']);
  });

  it('the board recipe writes the table and the mode file', () => {
    const files = generateBoardGames(undefined, { boardTableStarter: true, boardMode: 'ludo' }).files;
    expect(files['src/game/board/BoardTableGame.ts']).toContain('mountBoardTableGame');
    expect(files['src/game/board/tableMode.ts']).toContain("'ludo'");
  });
});

describe('an unmatched game request still gets a playable custom game', () => {
  it.each([
    ['rock paper scissors game', 'rps'],
    ['a memory matching cards game', 'memory'],
    ['hangman word game', 'hangman'],
    ['pong game banao', 'paddle'],
    ['tennis game banao', 'rally'],
    ['golf game banao', 'golf'],
    ['ek game banao jisme billi gems collect kare', 'arena'],
  ] as const)('%s compiles to mode %s and mounts the custom starter', (prompt, mode) => {
    expect(compileGameBlueprint(prompt).mode).toBe(mode);
    expect(customStarterWanted(prompt), prompt).toBe(true);
    expect(starters(prompt), prompt).toEqual(['custom']);
    expect(mounted(prompt), prompt).toBe('custom');
  });

  it('named starters still win over the custom starter', () => {
    expect(customStarterWanted('mario jaisa platformer game banao')).toBe(false);
    expect(starters('mario jaisa platformer game banao')).toEqual(['platformer']);
    expect(customStarterWanted('sudoku puzzle game banao')).toBe(false);
    expect(customStarterWanted('chess game banao computer ke against')).toBe(false);
    expect(customStarterWanted('a boxing game against a computer opponent')).toBe(false);
    expect(customStarterWanted('2d cricket game')).toBe(false);
    expect(starters('2d cricket game')).toEqual([]);
  });

  it('switching a named starter off does not fall through to the custom game', () => {
    const saved = process.env.AGENTV3_QUIZ_STARTER;
    process.env.AGENTV3_QUIZ_STARTER = 'off';
    try {
      expect(customStarterWanted('GK quiz game banao timer ke saath')).toBe(false);
      expect(starters('GK quiz game banao timer ke saath')).toEqual([]);
    } finally {
      if (saved === undefined) delete process.env.AGENTV3_QUIZ_STARTER;
      else process.env.AGENTV3_QUIZ_STARTER = saved;
    }
  });

  it('the runtime writes the custom starter and the blueprint from the request', () => {
    const bp = compileGameBlueprint('rock paper scissors game');
    const files = generateGameRuntime(undefined, { customStarter: true, blueprint: bp }).files;
    expect(files['src/game/custom/CustomGame.ts']).toContain('mountCustomGame');
    expect(files['src/game/custom/blueprint.ts']).toContain('"mode": "rps"');
  });

  it('a 3D racing request does not get the custom starter', () => {
    expect(customStarterWanted('ek 3D car racing game banao jisme nitro aur drift ho')).toBe(false);
  });
});
