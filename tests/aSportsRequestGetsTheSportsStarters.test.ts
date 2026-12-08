import { describe, expect, it } from 'vitest';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';
import {
  FOOTBALL_STARTER, FOOTBALL_STARTER_PATH, BASKETBALL_STARTER, BASKETBALL_STARTER_PATH, generateSportsStarters,
} from '../src/server/lib/GameSportsStarters';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { GENRE_REGISTRY } from '../src/server/AgentV3/genreRegistry';

// Game-maker plan P3 (E5 #3): a football or basketball request drawn in 3D gets the ready 3D sports starter with the shell.
describe('a 3D sports request gets the football / basketball starter', () => {
  const flagsFor = (text: string) => {
    const plan = gameKitPlan(text);
    const input = gameKitRecipeInput('generate_game_shell', plan, text) as
      { include?: string[]; footballStarter?: boolean; basketballStarter?: boolean } | undefined;
    return {
      inPlan: plan.includes('generate_game_shell'),
      football: input?.footballStarter === true,
      basketball: input?.basketballStarter === true,
    };
  };

  it('3D football requests get the football starter', () => {
    for (const t of ['3d football game', '3d soccer game', '3d football aur basketball game']) {
      const r = flagsFor(t);
      expect(r.inPlan, t).toBe(true);
      expect(r.football, t).toBe(true);
    }
  });

  it('3D basketball requests get the basketball starter', () => {
    for (const t of ['3d basketball game', 'make a 3d basketball shooting game']) {
      const r = flagsFor(t);
      expect(r.inPlan, t).toBe(true);
      expect(r.basketball, t).toBe(true);
      expect(r.football, t).toBe(false);
    }
    expect(flagsFor('3d football game').basketball).toBe(false);
  });

  it('flat sports, cricket and other games do not', () => {
    // Owner t420u follow-up b (2026-12-05): a plain "football game" / "basketball game" is now drawn in 3D and gets its starter.
    for (const t of ['2d football game', '2d basketball game', '3d cricket game', 'fps zombie game', 'football quiz game']) {
      const r = flagsFor(t);
      expect(r.football, t).toBe(false);
      expect(r.basketball, t).toBe(false);
    }
  });

  it('a plain football / basketball game (English or Hindi) gets its 3D starter', () => {
    expect(flagsFor('football game').football).toBe(true);
    expect(flagsFor('basketball game').basketball).toBe(true);
    expect(flagsFor('फुटबॉल गेम').football).toBe(true);
    expect(flagsFor('बास्केटबॉल गेम').basketball).toBe(true);
  });

  it('the shell writes each starter only when asked', () => {
    const plain = generateGameShell();
    expect(plain.files[FOOTBALL_STARTER_PATH]).toBeUndefined();
    expect(plain.files[BASKETBALL_STARTER_PATH]).toBeUndefined();
    const fb = generateGameShell(undefined, { footballStarter: true });
    expect(fb.files[FOOTBALL_STARTER_PATH]).toBe(FOOTBALL_STARTER);
    expect(fb.files[BASKETBALL_STARTER_PATH]).toBeUndefined();
    expect(fb.instructions).toMatch(/3D FOOTBALL MATCH ALREADY PLAYS ON DISK/);
    const bb = generateGameShell(undefined, { basketballStarter: true });
    expect(bb.files[BASKETBALL_STARTER_PATH]).toBe(BASKETBALL_STARTER);
    expect(bb.files[FOOTBALL_STARTER_PATH]).toBeUndefined();
    expect(bb.instructions).toMatch(/3D BASKETBALL GAME ALREADY PLAYS ON DISK/);
    expect(plain.instructions).not.toMatch(/ALREADY PLAYS ON DISK/);
  });

  it('the starter sources are plain text for a template (no backticks, no dollar-brace)', () => {
    for (const src of [FOOTBALL_STARTER, BASKETBALL_STARTER]) {
      expect(src.includes('`')).toBe(false);
      expect(src.includes('${')).toBe(false);
    }
    const out = generateSportsStarters().files;
    expect(out[FOOTBALL_STARTER_PATH]).toBe(FOOTBALL_STARTER);
    expect(out[BASKETBALL_STARTER_PATH]).toBe(BASKETBALL_STARTER);
  });

  it('football is built on the kit: shell, entities and the India games pack football rules', () => {
    for (const imp of ['./GameCanvas', './systems/entities', './board/football']) {
      expect(FOOTBALL_STARTER, imp).toContain("from '" + imp + "'");
    }
    expect(BASKETBALL_STARTER).toContain("from './GameCanvas'");
  });

  it('the registry names the sports starters', () => {
    expect(GENRE_REGISTRY.find((r) => r.family === 'sports-football')?.starter).toBe('football-3d');
    expect(GENRE_REGISTRY.find((r) => r.family === 'sports-basketball')?.starter).toBe('basketball-3d');
  });
});
