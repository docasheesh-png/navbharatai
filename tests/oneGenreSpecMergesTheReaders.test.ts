/**
 * P1b — ONE GENRE SPEC AND ONE GENRE REGISTRY (game-maker plan, owner-approved 2026-12-04).
 * The spec merges the scope contract, the map reader, the kit's 3D reader and the on-foot reader, and names the families
 * the contract reads as "unknown" (rhythm, idle, horror, voxel, archery, hide-seek) plus FPS / TPS and the sports.
 * It is read-only: the readers' own answers (and so every kit plan) are unchanged.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CANONICAL_GAMES } from '../src/server/AgentV3/gameCoverage';
import { buildGameContract } from '../src/server/AgentV3/gameIntent';
import { gameKitPlan, gameKitWants3D, openWorldOnFoot, turnIsGame } from '../src/server/AgentV3/gameKitSeed';
import { mapProfileFor } from '../src/server/lib/athreeMap/athreeMapIntent';
import { GENRE_REGISTRY, buildGenreSpec, genreFamilyFor, genreRegistryRow } from '../src/server/AgentV3/genreRegistry';

const bench = JSON.parse(readFileSync(join(__dirname, '../scripts/fixtures/game-bench-prompts.json'), 'utf8'));
const benchPrompts: string[] = (Array.isArray(bench) ? bench : bench.prompts).map((x: { prompt: string }) => x.prompt);
const allPrompts = [...CANONICAL_GAMES.map((g) => g.prompt), ...benchPrompts];

describe('🗂️ the spec reports exactly what each reader says', () => {
  it.each(allPrompts)('%s', (p) => {
    const s = buildGenreSpec(p);
    const c = buildGameContract(p);
    expect(s.genre).toBe(c.genre);
    expect(s.camera).toBe(c.camera);
    expect(s.contractDimension).toBe(c.dimension);
    expect(s.drawnIn3D).toBe(gameKitWants3D(p));
    expect(s.mapProfile).toBe(mapProfileFor(p));
    expect(s.onFoot).toBe(openWorldOnFoot(p));
    expect(s.plan).toEqual(gameKitPlan(p, 'vite-react'));
    expect(s.isGame).toBe(turnIsGame(p));
  });
});

describe('🏷️ the finer family names the genres the contract reads as unknown', () => {
  it.each([
    ['a rhythm game where you tap to the beat of the music', 'rhythm'],
    ['an idle tycoon game where I run a chai shop and upgrade it', 'idle'],
    ['ek horror game banao, andhere ghar me bhoot', 'horror'],
    ['minecraft jaisa block building sandbox game banao', 'voxel'],
    ['archery game banao, teer se nishana lagao', 'archery'],
    ['hide and seek game banao bachon ke liye', 'hide-seek'],
    ['a real time strategy game where I build a base and an army', 'rts'],
    ['tower defense game banao, qila bachao', 'tower-defense'],
    ['a first person shooter with enemies, health and a restart button', 'fps'],
    ['third person shooter game', 'tps'],
    ['mujhe bgmi jaisa game chahiye, bada map aur parachute', 'battle-royale'],
    ['3d football game banao, goal karo', 'sports-football'],
    ['cricket game banao jisme batting aur bowling ho', 'sports-cricket'],
    ['basketball shooting game', 'sports-basketball'],
    ['football quiz game', 'quiz'],
  ])('%s → %s', (p, family) => {
    expect(buildGenreSpec(p).family).toBe(family);
  });

  it('a genre the contract already names is never renamed by an unknown-family word', () => {
    expect(buildGenreSpec('horror racing game').family).toBe('racing');
    expect(buildGenreSpec('rhythm platformer game').family).toBe('platformer');
  });

  it.each(['scary movie streaming website', 'idle animation for my website', 'block building toy shop website'])(
    'a request that is not a game gets no new family: %s', (p) => {
      const s = buildGenreSpec(p);
      expect(s.isGame).toBe(false);
      expect(s.family).toBe(s.genre);
    });

  it('a declined family is not read ("no horror")', () => {
    const p = 'a puzzle game. no horror.';
    expect(genreFamilyFor(p, buildGameContract(p))).toBe('puzzle');
  });
});

describe('📚 the registry is one complete table', () => {
  const families = new Set(GENRE_REGISTRY.map((r) => r.family));

  it('has one row per family, including every new family', () => {
    expect(families.size).toBe(GENRE_REGISTRY.length);
    for (const f of ['rhythm', 'idle', 'horror', 'voxel', 'rts', 'fps', 'tps', 'sports-football', 'sports-cricket', 'sports-basketball', 'archery', 'hide-seek', 'unknown'] as const) {
      expect(families.has(f), f).toBe(true);
    }
  });

  it('every spec points at a registry row for its own family', () => {
    for (const p of allPrompts) {
      const s = buildGenreSpec(p);
      expect(families.has(s.family), `${p} → ${s.family}`).toBe(true);
      expect(s.registry.family).toBe(s.family);
    }
  });

  it('the fallback row is unknown', () => {
    expect(genreRegistryRow('unknown').family).toBe('unknown');
  });

  it('a row that claims a starter or rules kit names one the kit plan really lays down for some canonical game of that family', () => {
    const rows = CANONICAL_GAMES.map((g) => ({ family: buildGenreSpec(g.prompt).family, plan: gameKitPlan(g.prompt, 'vite-react') }));
    const laid = (family: string, recipe: string) => rows.some((x) => x.family === family && (x.plan as string[]).includes(recipe));
    expect(laid('racing', 'generate_game_shell')).toBe(true);
    expect(laid('runner', 'generate_game_shell')).toBe(true);
    expect(laid('rpg', 'generate_open_world')).toBe(true);
    expect(laid('sports-football', 'generate_board_games')).toBe(true);
    expect(laid('sports-cricket', 'generate_board_games')).toBe(true);
    expect(laid('fighting', 'generate_genre_kits')).toBe(true);
    expect(laid('tower-defense', 'generate_genre_kits')).toBe(true);
  });
});
