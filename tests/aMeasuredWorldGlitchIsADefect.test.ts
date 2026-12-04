import { describe, expect, it } from 'vitest';
import { gameWorldGlitchDefectEnabled, worldGlitches, WORLD_GLITCH_DEFECT } from '../src/server/AgentV3/gameGeometryProbe';
import { gameIncompleteReason, HARD_DEFECTS } from '../src/server/AgentV3/gameRepair';
import { placeholderReplayBetter } from '../src/server/AgentV3/gamePlaceholderRepair';

// Game-maker plan P2 item 6: the geometry look's glitches that have a measured threshold become a defect the completion
// gate reads; the rest stay advisory, and nothing read means nothing said.
describe('a measured world glitch is a defect', () => {
  it('nothing read, or a clean world → no glitch', () => {
    expect(worldGlitches(null)).toEqual([]);
    expect(worldGlitches(undefined)).toEqual([]);
    expect(worldGlitches({})).toEqual([]);
    expect(worldGlitches({ terrain: { samples: 100, off: 0, worst: 0, notNumber: 0 }, seams: { samples: 20, worst: 0.2 }, venues: [{ name: 'pitch', off: 0.1 }], player: 0.2 })).toEqual([]);
  });

  it('each measured glitch over its threshold is named in plain words', () => {
    const g = worldGlitches({ terrain: { samples: 100, off: 4, worst: 2.3, notNumber: 3 }, seams: { samples: 20, worst: 0.8 }, venues: [{ name: 'pitch', off: 1.2 }], player: -2 });
    expect(g).toHaveLength(4);
    expect(g[0]).toMatch(/ground is missing at 3 measured points/);
    expect(g.join(' ')).toMatch(/2\.3 m off/);
    expect(g.join(' ')).toMatch(/0\.8 m step/);
    expect(g.join(' ')).toMatch(/"pitch" stands 1\.2 m/);
    expect(worldGlitches({ player: -2 })).toEqual(['the player started 2.0 m under the ground']);
  });

  it('what can be on purpose or is the kit\'s fault stays advisory', () => {
    expect(worldGlitches({ player: 8 })).toEqual([]); // a plane, a jump
    expect(worldGlitches({ slabs: [{ name: 'water', size: 200, above: 3, below: 2 }], roads: [{ name: 'r', down: 5, faces: 9 }] })).toEqual([]);
    expect(worldGlitches({ pending: { dirty: 3 } })).toEqual([]);
    expect(worldGlitches({ moved: { worst: 4, name: 'terrain' }, terrain: { samples: 10, off: 5, worst: 4 } })).toEqual([]);
    expect(worldGlitches({ seams: { samples: 0, worst: 9 } })).toEqual([]); // no samples = not measured
    expect(worldGlitches({ terrain: { notNumber: Number.NaN } as never })).toEqual([]);
  });

  it('the gate names it, but it is not "unplayable"', () => {
    expect(HARD_DEFECTS.has(WORLD_GLITCH_DEFECT)).toBe(false);
    const why = gameIncompleteReason([{ code: WORLD_GLITCH_DEFECT, evidence: 'the player started 2.0 m under the ground' }], [], { played: true });
    expect(why).toMatch(/world has a visible glitch — the player started 2\.0 m under the ground/);
    expect(why).not.toMatch(/not playable/);
  });

  it('a placeholder repair is not undone only because a world glitch appeared', () => {
    const before = { placeholders: [{ kind: 'EMPTY_MAP' }] as never, defects: [], score: 50, played: true };
    const after = { placeholders: [] as never, defects: [WORLD_GLITCH_DEFECT], score: 60, played: true };
    expect(placeholderReplayBetter(before, after).better).toBe(true);
    expect(placeholderReplayBetter(before, { ...after, defects: ['GAME_DEFECT_BLANK'] }).better).toBe(false);
  });

  it('kill switch', () => {
    expect(gameWorldGlitchDefectEnabled({})).toBe(true);
    expect(gameWorldGlitchDefectEnabled({ AGENTV3_GAME_WORLD_GLITCH_DEFECT: 'off' })).toBe(false);
  });
});
