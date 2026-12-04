/**
 * 🔎 THE PLAYTEST'S GEOMETRY LOOK (admin 2026-11-23: "NavBharatAI ko perfectionist banao — jo bhi banaye real lage, aise
 * glitch na ho"). The maps-do-not-join autopsy found glitches no screenshot score catches: a flat grass plane the game laid
 * that hills poke through and that floats over valleys, road ribbons whose faces point down (so from above they are not
 * drawn), the player standing in the air. The kit's open world now answers, read-only, what is drawn
 * (window.__nbWorld.geometry in openWorld.ts) and the kit's Game what models are still loading (window.__nbKit.models).
 *
 * This file turns that answer into findings and a repair note FOR THE BUILDER ONLY. It is advisory: it never changes the
 * score, never gates a release by itself, never starts a repair or a paid call, and never reaches the user (its diag code is on the
 * never-suggest list). Every number from the page is clamped and every name stripped to letters, digits and a few marks,
 * because the page runs the game's code. Kill switch: AGENTV3_GAME_GEOMETRY_PROBE=off. PURE except the env read.
 * The one exception (game-maker plan P2 item 6): worldGlitches below, in plain words, becomes a defect the completion gate reads.
 */

export const GAME_GEOMETRY_CODE = 'GAME_GEOMETRY_FINDINGS';

export interface GeometryRead {
  /** notNumber (failedbr #2499): sampled points where the drawn terrain or heightAt was not a number (NaN reads as null in JSON). */
  terrain?: { samples?: number; off?: number; worst?: number; notNumber?: number } | null;
  /**
   * failedbr #2559–#2561: how far the world's OWN containers (the terrain, highways, map edge, each place's root) stand from
   * where the world put them. A moved container moves the whole drawn ground — a kit defect, never the game's.
   */
  moved?: { worst?: number; name?: string } | null;
  slabs?: Array<{ name?: string; size?: number; above?: number; below?: number }> | null;
  roads?: Array<{ name?: string; down?: number; faces?: number }> | null;
  player?: number | null;
  /**
   * Map expansion item 12 (read when a kit reports them; an older kit leaves them out and nothing is said):
   * seams — the worst height step, in metres, where two joined places or lands meet;
   * venues — each venue's level pad against the land drawn under it (metres off);
   * pending — terrain chunks changed after they were drawn (a late edit) and not yet redrawn.
   */
  seams?: { samples?: number; worst?: number } | null;
  venues?: Array<{ name?: string; off?: number }> | null;
  pending?: { dirty?: number; rebuilt?: number } | null;
  ms?: number;
}
export interface ModelsRead { pending?: number; stuck?: number }
/** The page's JS heap (bytes, Chromium's performance.memory) after the start and at the end of a round of play. */
export interface HeapRead { start?: number | null; end?: number | null }

/** Memory that grew by at least this much over ONE short round of play (and by half again) is a leak worth naming. */
export const HEAP_GROWTH_BYTES = 150 * 1024 * 1024;
/** A seam or a venue this far off the ground is visible (a step, a floating pitch). */
export const SEAM_STEP_M = 0.5;

export function gameGeometryProbeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_GAME_GEOMETRY_PROBE ?? '').trim().toLowerCase() !== 'off';
}

const num = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
};
const name = (v: unknown): string => {
  const s = String(v ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 40);
  return s || 'a mesh';
};

/** How far the player's feet may be from the ground before it reads as floating (a jump, a step) or sunk. */
export const PLAYER_FLOAT_M = 3;
export const PLAYER_SUNK_M = -1.5;

/**
 * The findings, one plain line each with its fix, written for the builder. Empty when nothing looks wrong or nothing was
 * measured. At most 6 lines. PURE.
 */
export function geometryFindings(geometry: GeometryRead | null | undefined, models?: ModelsRead | null, heap?: HeapRead | null): string[] {
  const out: string[] = [];
  const g = geometry && typeof geometry === 'object' ? geometry : null;
  if (g) {
    const off = num(g.terrain?.off, 0, 1e6) ?? 0, worst = num(g.terrain?.worst, 0, 1e5) ?? 0;
    const notNumber = num(g.terrain?.notNumber, 0, 1e6) ?? 0, samples = num(g.terrain?.samples, 0, 1e6) ?? 0;
    // First, because nothing else on the map is true while it holds: with the ground not a number, no terrain is drawn, the
    // player falls into the sea and every place hangs in the sky at its own height (failedbr #2499, "vertical layers").
    if (notNumber > 0) out.push(`The map's ground is NOT A NUMBER at ${notNumber}${samples ? ` of ${samples}` : ''} sampled points: no terrain is drawn there, the player drops into the sea and the places float above it as flat layers. A ground edit or a region got a value that is not a number — check every levelGround/setLand/addRoad call and every region's toward (one of the eight directions) and distance (metres) in WORLD.regions.`);
    const moved = num(g.moved?.worst, 0, 1e5) ?? 0;
    if (moved > 0.5) out.push(`The world's own part "${name(g.moved?.name)}" was drawn ${moved.toFixed(1)} m away from where the world put it, so everything standing on the real ground looks sunk under it or floating over it. This is a fault in the game kit, not in this game's code: do NOT move levelGround/addRoad or change the ground to "fix" it — tell the user plainly that the kit's world was moved, and change nothing for it.`);
    else if (off > 0 && worst > 0.5) out.push(`The drawn terrain is up to ${worst.toFixed(1)} m away from map.world.heightAt at ${off} sampled points — the ground was changed after it was drawn. Call levelGround/addRoad before the world's first update (at the top of the world file), never from a feature.`);
    for (const s of (Array.isArray(g.slabs) ? g.slabs : []).slice(0, 3)) {
      const size = num(s?.size, 0, 1e6) ?? 0, above = num(s?.above, -1e5, 1e5) ?? 0, below = num(s?.below, -1e5, 1e5) ?? 0;
      out.push(`"${name(s?.name)}" is a flat ${Math.round(size)} m mesh the game added that does not follow the land: it floats up to ${Math.max(0, above).toFixed(1)} m above the ground and the ground pokes up to ${Math.max(0, below).toFixed(1)} m through it. Make it follow the land, or leave the ground to the open world, which already draws it; for a flat place, use world.levelGround on that spot before the first update. (If it is water on purpose, ignore this.)`);
    }
    for (const r of (Array.isArray(g.roads) ? g.roads : []).slice(0, 2)) {
      const down = num(r?.down, 0, 1e6) ?? 0, faces = num(r?.faces, 0, 1e6) ?? 0;
      out.push(`"${name(r?.name)}": ${down} of ${faces} sampled road faces point DOWN, so from above the road is not drawn. Flip the triangle order (a, c, b instead of a, b, c), or use the kit's map.world.addRoad which draws roads facing up.`);
    }
    const seamSamples = num(g.seams?.samples, 0, 1e6) ?? 0, seamWorst = num(g.seams?.worst, 0, 1e5) ?? 0;
    if (seamSamples > 0 && seamWorst > SEAM_STEP_M) out.push(`Two joined places meet with a ${seamWorst.toFixed(1)} m step in the ground. Join a place with joinTo in WORLD.regions (the kit lays it at its neighbour's level); never place one by hand beside the list.`);
    for (const v of (Array.isArray(g.venues) ? g.venues : []).slice(0, 2)) {
      const off = num(v?.off, 0, 1e5) ?? 0;
      if (off > SEAM_STEP_M) out.push(`The ground "${name(v?.name)}" stands ${off.toFixed(1)} m off the land drawn under it. A sports ground on the map is a venue region in WORLD.regions (kind: 'venue'), which levels its pad before the world is drawn — not a mesh laid by hand.`);
    }
    const dirty = num(g.pending?.dirty, 0, 1e6) ?? 0;
    if (dirty > 0) out.push(`${dirty} piece${dirty === 1 ? '' : 's'} of ground changed after ${dirty === 1 ? 'it was' : 'they were'} drawn and ${dirty === 1 ? 'was' : 'were'} not redrawn. Make ground changes (levelGround, setLand, addRoad) before the world's first update, at the top of the world file.`);
    const p = num(g.player, -1e5, 1e5);
    if (p !== null && (p > PLAYER_FLOAT_M || p < PLAYER_SUNK_M)) out.push(p > 0 ? `The player stood ${p.toFixed(1)} m ABOVE the ground at the start. Spawn on map.world.heightAt(x, z) and let the kit's character keep it on the ground.` : `The player stood ${Math.abs(p).toFixed(1)} m UNDER the ground at the start. Spawn on map.world.heightAt(x, z), not at a fixed y.`);
  }
  const stuck = num(models?.stuck, 0, 1e4) ?? 0;
  const h0 = num(heap?.start, 0, 1e12), h1 = num(heap?.end, 0, 1e12);
  if (h0 !== null && h1 !== null && h0 > 0 && h1 - h0 >= HEAP_GROWTH_BYTES && h1 >= h0 * 1.5) {
    out.push(`The page's memory grew by ${Math.round((h1 - h0) / 1048576)} MB in one short round of play (${Math.round(h0 / 1048576)} → ${Math.round(h1 / 1048576)} MB): something is made over and over and never let go — a mesh, geometry, material or texture created every frame or on every event without dispose(), or a list that only grows. Create it once and reuse it; dispose what is removed. On a phone this ends in a crash.`);
  }
  if (stuck > 0) out.push(`${stuck} model${stuck === 1 ? '' : 's'} never got past 0% loading after a round of play. Check the model's path exists under public/models and that it is loaded once, through the kit's loader.`);
  return out.slice(0, 6);
}

/**
 * 🧱 GAME-MAKER PLAN P2 ITEM 6: THE WORLD GLITCHES WITH A MEASURED THRESHOLD ARE A DEFECT, NOT ONLY A NOTE.
 * Only what is measured on the drawn world and cannot be on purpose: the ground not a number, the drawn ground off the
 * game's own heightAt, a step where two joined places meet, a venue pad off its land, the player started under the
 * ground. NOT here (they stay advisory): a kit container that moved (the kit's fault — the game cannot fix it), flat slabs
 * and down-facing roads (water or a ceiling can be on purpose), a player above the ground (a plane, a jump), ground waiting
 * to be redrawn, memory and models. Nothing read = nothing said, so "could not look" is never "broken".
 * Kill switch: AGENTV3_GAME_WORLD_GLITCH_DEFECT=off (the findings then stay an advisory line only). PURE except the env read.
 */
export const WORLD_GLITCH_DEFECT = 'GAME_DEFECT_WORLD_GLITCH' as const;

export function gameWorldGlitchDefectEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_GAME_WORLD_GLITCH_DEFECT ?? '').trim().toLowerCase() !== 'off';
}

/** The measured world glitches in plain words for the user (empty when none, or nothing was read). At most 4. PURE. */
export function worldGlitches(geometry: GeometryRead | null | undefined): string[] {
  const g = geometry && typeof geometry === 'object' ? geometry : null;
  if (!g) return [];
  const out: string[] = [];
  const notNumber = num(g.terrain?.notNumber, 0, 1e6) ?? 0;
  if (notNumber > 0) out.push(`the ground is missing at ${notNumber} measured point${notNumber === 1 ? '' : 's'} of the map`);
  const moved = num(g.moved?.worst, 0, 1e5) ?? 0;
  const off = num(g.terrain?.off, 0, 1e6) ?? 0, worst = num(g.terrain?.worst, 0, 1e5) ?? 0;
  // Same rule as the finding: a moved kit part explains the offset, so it is not counted against the game.
  if (!(moved > 0.5) && off > 0 && worst > 0.5) out.push(`the drawn ground is up to ${worst.toFixed(1)} m off where the game stands things`);
  const seamSamples = num(g.seams?.samples, 0, 1e6) ?? 0, seamWorst = num(g.seams?.worst, 0, 1e5) ?? 0;
  if (seamSamples > 0 && seamWorst > SEAM_STEP_M) out.push(`two joined places meet with a ${seamWorst.toFixed(1)} m step in the ground`);
  const venue = (Array.isArray(g.venues) ? g.venues : []).map((v) => ({ n: name(v?.name), off: num(v?.off, 0, 1e5) ?? 0 })).find((v) => v.off > SEAM_STEP_M);
  if (venue) out.push(`the ground "${venue.n}" stands ${venue.off.toFixed(1)} m off the land under it`);
  const p = num(g.player, -1e5, 1e5);
  if (p !== null && p < PLAYER_SUNK_M) out.push(`the player started ${Math.abs(p).toFixed(1)} m under the ground`);
  return out.slice(0, 4);
}

/** The admin line recorded as GAME_GEOMETRY_FINDINGS ('' when there is nothing to say). PURE. */
export function geometryFindingsMessage(findings: readonly string[]): string {
  if (!findings.length) return '';
  return `Geometry look (advisory, builder-only): ${findings.map((f, i) => `(${i + 1}) ${f}`).join(' ')}`.slice(0, 2000);
}

interface IssueLike { code?: unknown; message?: unknown }
/**
 * The builder's repair note for the NEXT turn, from the last build report's GAME_GEOMETRY_FINDINGS line, or null.
 * It goes into the builder's prompt only — never to the user. PURE.
 */
export function geometryRepairNote(issues: ReadonlyArray<IssueLike> | null | undefined): string | null {
  const list = Array.isArray(issues) ? issues : [];
  const hit = [...list].reverse().find((i) => String(i?.code ?? '') === GAME_GEOMETRY_CODE);
  const msg = hit ? String(hit.message ?? '').replace(/^Geometry look \(advisory, builder-only\):\s*/, '').trim() : '';
  if (!msg) return null;
  return [
    'GEOMETRY LOOK FROM THE LAST PLAYTEST (builder-only; do not mention it to the user). The game was looked at after the last turn, read-only, and these looked wrong in what was drawn:',
    msg.slice(0, 1800),
    'If this turn touches the world or these meshes, fix them as said so the world looks real. Do not change unrelated files for it, and never remove the kit\'s own ground, places or highways.',
  ].join('\n');
}
