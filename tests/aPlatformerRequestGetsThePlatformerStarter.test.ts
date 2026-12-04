import { describe, expect, it } from 'vitest';
import { generateGame2D } from '../src/server/lib/Game2DGenerator';
import { PLATFORMER_STARTER, PLATFORMER_STARTER_PATH } from '../src/server/lib/GamePlatformerStarter';

/** The starter's own LEVELS, read out of its source (the starter is source text for the user's project). */
const LEVELS: string[][] = (() => {
  const from = PLATFORMER_STARTER.indexOf('export const LEVELS');
  const body = PLATFORMER_STARTER.slice(from).replace('export const LEVELS: string[][]', 'const LEVELS');
  const end = body.indexOf('\n];') + 3;
  return new Function(body.slice(0, end) + ' return LEVELS;')() as string[][];
})();
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { genreRegistryRow } from '../src/server/AgentV3/genreRegistry';

// Game-maker plan P3: a platformer request gets the ready, playable 2D platformer starter with the 2D kit.
describe('a platformer request gets the platformer starter', () => {
  const starterFor = (text: string) => {
    const plan = gameKitPlan(text);
    const input = gameKitRecipeInput('generate_game_2d', plan, text) as { platformerStarter?: boolean } | undefined;
    return { inPlan: plan.includes('generate_game_2d'), starter: input?.platformerStarter === true };
  };

  it('platformer requests get it', () => {
    for (const t of ['Make a 2D platformer game like Mario', 'platformer game banao', 'a jumping game with coins and enemies']) {
      expect(starterFor(t), t).toEqual({ inPlan: true, starter: true });
    }
  });

  it('other games do not', () => {
    for (const t of ['make a snake game', 'a 2048 puzzle', 'a car racing game', 'an endless runner']) {
      expect(starterFor(t).starter, t).toBe(false);
    }
  });

  it('the 2D kit writes the starter only when asked', () => {
    expect(generateGame2D().files[PLATFORMER_STARTER_PATH]).toBeUndefined();
    expect(generateGame2D(undefined, { platformerStarter: true }).files[PLATFORMER_STARTER_PATH]).toBe(PLATFORMER_STARTER);
    expect(generateGame2D(undefined, { platformerStarter: true }).instructions).toMatch(/PLATFORMER ALREADY PLAYS ON DISK/);
  });

  it('the starter source is plain text for a template (no backticks, no dollar-brace)', () => {
    expect(PLATFORMER_STARTER.includes('`')).toBe(false);
    expect(PLATFORMER_STARTER.includes('${')).toBe(false);
  });

  it('every level is rectangular and has a start and a goal on reachable ground rows', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(3);
    for (const rows of LEVELS) {
      const w = rows[0].length;
      for (const r of rows) { expect(r.length).toBe(w); expect(r).toMatch(/^[.#=^CEKGP]*$/); }
      expect(rows.join('')).toContain('P');
      expect(rows.join('')).toContain('G');
      // The goal and the start sit on the row just above the ground (the last two rows are ground).
      // The start and the goal stand on solid ground: the tile under them (searching down) is solid, within a short fall.
      for (const ch of ['P', 'G']) {
        const r = rows.findIndex((x) => x.includes(ch));
        const c = rows[r].indexOf(ch);
        let below = r + 1;
        while (below < rows.length && rows[below][c] === '.') below++;
        expect(below, ch + ' has ground under it').toBeLessThan(rows.length);
        expect(rows[below][c]).toBe('#');
        expect(below - r).toBeLessThanOrEqual(3);
      }
    }
  });

  it('the registry names the platformer starter', () => {
    expect(genreRegistryRow('platformer').starter).toBe('platformer-2d');
  });
});
