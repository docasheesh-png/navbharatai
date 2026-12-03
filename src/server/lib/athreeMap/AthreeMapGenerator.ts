// ATHREE MAP — phase 1 (the world core) and phase 2a (the ocean) (admin-approved plan: docs/game-engine/athree-map-plan.md).
//
// One big, seeded, streaming world that every game can stand on: racing, open world, battle royale, flight, exploring. This phase is the
// FOUNDATION the later phases (water, grass and trees, desert and sky, roads and racing, aircraft and life) are built on:
//   • a deterministic height / biome / wind / spawn API, identical for the renderer and for the physics colliders;
//   • an exactly seamless LOOP world (100 km period) or a bounded island (battle-royale arena), from the same code;
//   • chunk streaming with levels of detail, crack-hiding skirts and a floating origin, so float precision never breaks 50 km out;
//   • heightfield data for a Rapier collider, node-for-node equal to what is drawn;
//   • three quality tiers with a computed triangle budget.
//
// 🔑 100% OURS. Every line below is written here. The TECHNIQUES are public ideas (value noise with a quintic fade, fractal sums,
// ridged noise, a Gerstner-free sea plane placeholder until phase 2); each emitted file names its technique in its header, and no
// third-party code or asset is used. The generator is ON unless AGENTV3_ATHREE_MAP=off (default on since 2026-11-19; see ToolDispatcher).
//
// PURE builder → the caller writes the files.

import { WATER, OCEAN } from './athreeWaterSource';
import { VEGETATION, PLANTS } from './athreeVegetationSource';
import { RIVERS, RIVERWATER } from './athreeRiverSource';
import { DUNES, SKY } from './athreeSkySource';
import { mapOptionsFor, describeMap, type MapChoice } from './athreeMapKinds';
import { ROADS, ROADMESH } from './athreeRoadSource';
import { VEHICLES } from './athreeVehicleSource';
import { BUDGET } from './athreeBudgetSource';
import { BOUNDARY, MOVERS } from './athreeBoundarySource';
import { COLONIES } from './athreeColonySource';

export interface AthreeMapResult {
  files: Record<string, string>;
  dependencies: Array<{ name: string; version: string }>;
  instructions: string;
}

const DIR = 'src/game/athree';

const NOISE = `// Athree map — seeded noise.
// Technique: lattice value noise with a quintic fade, summed over octaves (fractal Brownian motion); made TILEABLE by wrapping the
// lattice coordinates. Own implementation; no third-party code.

export function hash2(ix: number, iz: number, seed: number): number {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263) + Math.imul(seed | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function wrap(i: number, period: number): number {
  return period > 0 ? ((i % period) + period) % period : i;
}

/** Smooth noise in [0, 1). A period > 0 (in lattice cells) makes it repeat exactly. */
export function valueNoise2(x: number, z: number, seed: number, period = 0): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = fade(x - x0);
  const fz = fade(z - z0);
  const xa = wrap(x0, period);
  const xb = wrap(x0 + 1, period);
  const za = wrap(z0, period);
  const zb = wrap(z0 + 1, period);
  const a = hash2(xa, za, seed);
  const b = hash2(xb, za, seed);
  const c = hash2(xa, zb, seed);
  const d = hash2(xb, zb, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/**
 * Fractal noise in [0, 1). \`cellMeters\` is the first octave's cell; \`periodMeters\` > 0 makes the field tile exactly every
 * periodMeters (the cell is nudged so the period is a whole number of cells, and every octave doubles both).
 */
export function fieldNoise(x: number, z: number, seed: number, octaves: number, cellMeters: number, periodMeters = 0): number {
  const cells = periodMeters > 0 ? Math.max(1, Math.round(periodMeters / cellMeters)) : 0;
  const cell = periodMeters > 0 ? periodMeters / cells : cellMeters;
  let sum = 0;
  let norm = 0;
  let amp = 1;
  let freq = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise2((x / cell) * freq, (z / cell) * freq, seed + o * 1013, cells > 0 ? cells * freq : 0);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/** A small seeded random generator (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ⏱️ TIME-SLICED PLANNING (Q-3763). The town plan (roads, then colonies) is written ONCE, as a step generator: drainSteps runs it to its
// end in one go (what heightAt does when it needs the plan now), stepUntil runs it until a clock deadline (what a frame does while the
// game is still loading). Both walk the same code in the same order, so a plan made in slices is the plan made at once, to the bit.

/** Milliseconds from a monotonic clock (performance.now where there is one). */
export function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

/** A step generator: each yield is a point where the work may pause; its return value is the result. */
export type Steps<T> = Generator<void, T, void>;

/** Run a step generator to its end (the unsliced path) and return its result. */
export function drainSteps<T>(steps: Steps<T>): T {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** Run a step generator until it ends (true) or the clock passes the deadline (false: call again to go on). */
export function stepUntil(steps: Steps<unknown>, deadline: number): boolean {
  for (;;) {
    if (steps.next().done) return true;
    if (nowMs() >= deadline) return false;
  }
}
`;

const CONFIG = `// Athree map — profiles and quality tiers.
// Technique: a single table of numbers, so a budget can be computed instead of hoped for.

export type AthreeProfile = 'open-world' | 'racing' | 'battle-royale' | 'flight' | 'explore';
export type AthreeWorldMode = 'loop' | 'bounded';
export type AthreeQuality = 'phone' | 'mid' | 'desktop';

export interface ProfileDefaults {
  mode: AthreeWorldMode;
  /** Loop: the period in metres. Bounded: the island's diameter in metres. */
  sizeMeters: number;
}

export const PROFILE_DEFAULTS: Record<AthreeProfile, ProfileDefaults> = {
  'open-world': { mode: 'loop', sizeMeters: 100000 },
  racing: { mode: 'loop', sizeMeters: 100000 },
  'battle-royale': { mode: 'bounded', sizeMeters: 8000 },
  flight: { mode: 'loop', sizeMeters: 100000 },
  explore: { mode: 'loop', sizeMeters: 100000 },
};

/** The map this project chose (its kind and size), spread into every createAthreeWorld call by the index. Empty is the default world. */
export interface MapOptions {
  mode?: AthreeWorldMode;
  sizeMeters?: number;
  style?: { relief?: number; seaShift?: number; aridity?: number; warmth?: number; rivers?: number };
  roads?: boolean;
  /** How the roads are laid on a map up to 25 km (see roads.ts): grid (default), highway, organic, hill or straight. */
  roadStyle?: 'grid' | 'highway' | 'organic' | 'hill' | 'straight';
  /** false: plain ground colours and no bushes or stones (see AthreeWorldOptions.nature). Default on. */
  nature?: boolean;
  /** The natural edge of a bounded world (see AthreeWorldOptions.boundary). Default 'sea'. */
  boundary?: 'sea' | 'mountains' | 'canyon' | 'forest-river' | 'dunes' | 'wall';
  /** Ponds and the sea shelf (see AthreeWorldOptions.water). */
  water?: { ponds?: number; shelf?: boolean; seaMaxDepth?: number };
  /** How crowded the colonies between the roads are (see AthreeWorldOptions.density); given, the blocks are filled with plots. */
  density?: 'sparse' | 'normal' | 'dense';
  /** Colonies on (true) or off (false) whatever the density (see AthreeWorldOptions.colonies). */
  colonies?: boolean;
}

export interface QualityTier {
  chunkSize: number;
  /** Chunks drawn in each direction from the camera's chunk. */
  viewRadius: number;
  /** Grid cells per chunk side at the camera's own chunk; halves every second ring out. */
  nearRes: number;
  minRes: number;
  /** Chunks built per update() call, so streaming never freezes a frame. */
  maxBuildsPerUpdate: number;
  /** The most triangles the terrain may ever draw at this tier (asserted by a test against maxTriangles). */
  budgetTriangles: number;
}

export const QUALITY: Record<AthreeQuality, QualityTier> = {
  phone: { chunkSize: 256, viewRadius: 4, nearRes: 32, minRes: 8, maxBuildsPerUpdate: 1, budgetTriangles: 160000 },
  mid: { chunkSize: 256, viewRadius: 6, nearRes: 64, minRes: 8, maxBuildsPerUpdate: 2, budgetTriangles: 480000 },
  desktop: { chunkSize: 256, viewRadius: 10, nearRes: 96, minRes: 12, maxBuildsPerUpdate: 3, budgetTriangles: 1400000 },
};

/**
 * 🛣️ THE FLAT VERGE BESIDE A ROAD (Q-3756, failedbr #2558–#2561: "road ke upar ek ajeeb si parat" — the land poked up to 1.33 m
 * through the highway at its edges, in stair-steps). The ground was flat only out to the road's own edge and began to slope at
 * once, but the terrain is drawn on a grid: a phone's near chunk has an 8 m cell, 11.3 m across its diagonal, so a triangle
 * touching the road's edge had a corner up to 11.3 m out on the slope and drew itself, straight, OVER the asphalt. A road's land
 * is flat for one full cell diagonal of the coarsest near grid past its edge, and only then slopes: every near triangle that
 * touches the asphalt then has every corner on the flat. Read from QUALITY, so a coarser tier widens it by itself.
 */
export const ROAD_VERGE = Math.ceil(Math.max(...Object.values(QUALITY).map((t) => t.chunkSize / t.nearRes)) * Math.SQRT2);

/**
 * 🌊 HOW HIGH THE SEA REACHES (failedbr #2565/#2566: a pale, moving "water wave" over the road near the player; #2568: "the sea is
 * so high its water comes into the city"). The wave mesh rose and fell up to several metres above sea level everywhere it was
 * drawn — over the sea and over the land around it alike — so every road and pad laid a metre or two above the sea (a road is
 * never laid lower than 1.5 m) had translucent foam rolling over it. Two bounds, used by the ocean that draws the waves and by
 * the road that crosses the sea: in water d metres deep no wave stands higher than SEA_BREAK_RATIO × d above the sea (a wave
 * breaks once it is 0.78 × the depth tall, and its crest is half of that), so there is no wave at all over land; and nowhere is
 * a crest higher than SEA_CREST_MAX (every wave of the table at its strongest wind: a test holds this against water.ts).
 */
export const SEA_BREAK_RATIO = 0.39;
export const SEA_CREST_MAX = 7.7;

export interface OceanTier {
  /** Side of the square wave mesh that follows the camera, in metres. */
  extent: number;
  /** Cells per side of that mesh. */
  grid: number;
  /** Waves shorter than this are shaded but not displaced (the mesh cannot show them). */
  minWavelength: number;
  /** The shore-depth texture: resolution, the metres it covers, and rows baked per frame. */
  depthRes: number;
  depthSize: number;
  depthRowsPerUpdate: number;
}

export const OCEAN_TIERS: Record<AthreeQuality, OceanTier> = {
  phone: { extent: 1200, grid: 96, minWavelength: 70, depthRes: 48, depthSize: 1536, depthRowsPerUpdate: 2 },
  mid: { extent: 1800, grid: 160, minWavelength: 42, depthRes: 64, depthSize: 2048, depthRowsPerUpdate: 3 },
  desktop: { extent: 2400, grid: 256, minWavelength: 26, depthRes: 96, depthSize: 3072, depthRowsPerUpdate: 4 },
};

/** Triangles of the ocean mesh at a tier. */
export function oceanTriangles(tier: OceanTier): number {
  return tier.grid * tier.grid * 2;
}

/** Grid resolution of a chunk \`ring\` chunks away (Chebyshev distance) from the camera's chunk. */
export function lodResolution(tier: QualityTier, ring: number): number {
  return Math.max(tier.minRes, tier.nearRes >> Math.floor(ring / 2));
}

/** Triangles of one chunk grid: two per cell, plus the four skirts (two per skirt segment). */
export function chunkTriangles(res: number): number {
  return 2 * res * res + 4 * res * 2;
}

/** The most triangles the terrain can draw at a tier: every chunk in the view square at its ring's resolution. */
export function maxTriangles(tier: QualityTier): number {
  let total = 0;
  for (let ring = 0; ring <= tier.viewRadius; ring++) {
    const chunks = ring === 0 ? 1 : 8 * ring;
    total += chunks * chunkTriangles(lodResolution(tier, ring));
  }
  return total;
}
`;

const WORLD = `// Athree map — the world: height, normal, biome, wind and spawn points.
// Technique: continental fractal noise shapes land and sea; ridged noise (1 - |2n - 1|, squared) raises mountains where the land is high;
// a smooth island mask closes a bounded world into an island; a slowly drifting noise field is the shared wind. Own implementation.

import { fieldNoise, mulberry32, stepUntil, nowMs, type Steps } from './noise';
import { PROFILE_DEFAULTS, SEA_BREAK_RATIO, SEA_CREST_MAX, ROAD_VERGE, type AthreeProfile, type AthreeWorldMode } from './config';
import { riverNetworkFor, riverNetworkStepsFor, type River, type Lake, type WaterHit } from './rivers';
import { createDunes } from './dunes';
import { roadNetworkFor, type RoadNetwork, type RoadHit, type Region, type RoadStyle } from './roads';
import { createBoundary, shelfDepth, shoreRadii, shoreAt, placePonds, pondHeight, BOUNDARY_KINDS, POND_CLEAR, type Boundary, type BoundaryKind, type Pond } from './boundary';
import { planColonySteps, plotBoxes, boxesTouch, footpathPaths, type ColonyFootpath, COLONY_DENSITIES, COLONY_PAD_MARGIN, type ColonyPlan, type ColonyPlot, type ColonyDensity, type ColonyInput } from './colonies';

export type Biome = 'ocean' | 'beach' | 'desert' | 'grassland' | 'forest' | 'mountain' | 'snow';
/** The world rectangle a ground edit can change (with a few metres for the normals beside it). */
export interface GroundEdit { x0: number; z0: number; x1: number; z1: number }
/** A land a game can lay on part of the map (setLand). 'grassland' is an open field: thick grass with bushes, stones and a few lone trees. */
export type LandBiome = 'beach' | 'desert' | 'forest' | 'grassland' | 'mountain' | 'snow';
export type SpawnKind = 'player' | 'vehicle' | 'plane' | 'boat' | 'animal';

export interface AthreeWorldOptions {
  seed?: number;
  profile?: AthreeProfile;
  /** Override the profile's mode. */
  mode?: AthreeWorldMode;
  /** Override the profile's size (loop period, or bounded island diameter), in metres. */
  sizeMeters?: number;
  /** Set false for a world without rivers and lakes. Default true. */
  rivers?: boolean;
  /** Set false for a world without roads, a circuit, runways and village plazas. Default true on every size: a map under 20 km (an island
   * under 6 km) gets a planned town network instead of the regional one (see roadStyle). */
  roads?: boolean;
  /**
   * 🛣️ How the roads are laid (admin 2026-11-27), on any map up to 25 km: 'grid' (the default: a smart-city grid with a highway ring round
   * it and a highway through it), 'highway' (superblocks between highways), 'organic' (an old town of lanes), 'hill' (winding roads on
   * the slopes) or 'straight' (long straight roads across the land). A bigger map keeps its regional village network.
   */
  roadStyle?: RoadStyle;
  /** The character of the land. Every field is optional; the neutral style is the original world, exactly. */
  style?: Partial<AthreeStyle>;
  /**
   * 🌿 NATURE (admin 2026-11-23: "ghaas ke maidan simple green field ban rahe hai … real ghaas, bush, tree, patthar sab randomly
   * bikhre rahe"). On by default: the ground's green is patchy (lush, dry, dark, bare earth) instead of one flat colour, bushes and
   * stones are scattered in clumps, and an open grass field gets a few lone trees. Set false for the plain look (one colour per
   * land, no bushes or stones, an open field with no tree). Nothing is ever put on a road, levelled ground (a city, a venue) or water.
   */
  nature?: boolean;
  /**
   * 🧱 THE MAP'S NATURAL EDGE (bounded worlds only; a loop world wraps and has none). 'sea' (default) is today's island in open sea;
   * 'mountains' a ring too steep to climb; 'canyon' a sheer drop with a higher far wall; 'forest-river' a wide river with thick forest
   * on both banks; 'dunes' a high dune wall; 'wall' a fort / city wall. world.boundary holds the ring, the sky ceiling and the soft
   * cue; movers.ts createMoverGuard is the hard guarantee that nothing leaves (see the honest limits in boundary.ts).
   */
  boundary?: BoundaryKind;
  /**
   * 🌊 WATER. ponds: how many small ponds (talab) with ghat steps to carve on flat dry ground (default 0, at most 40). shelf: false keeps
   * the old noise sea floor; on (default) the sea floor follows the distance from the shore — a beach to 2 m, then a shelf down to
   * seaMaxDepth metres (5 .. 50, default 50).
   */
  water?: { ponds?: number; shelf?: boolean; seaMaxDepth?: number };
  /**
   * 🏘️ COLONIES (admin 2026-11-27, wave 2): how crowded the town between the roads is — 'sparse' (a village: big plots, low houses, open
   * land between), 'normal' or 'dense' (small plots, tall flats near the centre). Given (the map planner always gives it), every block of
   * the planned road network is filled with plots that face its roads: shops on main roads, homes inside, a park, school, temple, clinic
   * and playground per colony, each plot levelled into heightAt. world.colonies() lists them; colonies.ts draws them.
   */
  density?: ColonyDensity;
  /** true: colonies even without a density (normal); false: never, whatever the density. Default: on exactly when density is given. */
  colonies?: boolean;
}

/** The knobs that make one map a desert, another a jungle, another an archipelago. All neutral at 0 (relief and rivers at 1). */
export interface AthreeStyle {
  /** Height of the mountains and of the hills, as a multiple (0.2 flat plains .. 2 alpine). */
  relief: number;
  /** Added to the land/sea field: positive is more land, negative is more sea (an archipelago). Range -0.6 .. 0.6. */
  seaShift: number;
  /** Subtracted from moisture: positive dries the land (desert, steppe), negative wets it (jungle, wetland). Range -0.4 .. 0.5. */
  aridity: number;
  /** Added to temperature: positive warms (savanna, jungle), negative cools (tundra). Range -0.5 .. 0.4. */
  warmth: number;
  /** How many rivers rise, as a multiple (0 none .. 3 many). */
  rivers: number;
}

export const NEUTRAL_STYLE: AthreeStyle = { relief: 1, seaShift: 0, aridity: 0, warmth: 0, rivers: 1 };
/** The range each style number may take (the terrain is tested inside it; anything else is held to the nearest edge). */
export const STYLE_RANGE: Record<keyof AthreeStyle, [number, number]> = { relief: [0.2, 2], seaShift: [-0.6, 0.6], aridity: [-0.4, 0.5], warmth: [-0.5, 0.4], rivers: [0, 3] };
export const MIN_WORLD_SIZE = 1000;
export const MAX_WORLD_SIZE = 1000000;

/**
 * How much taller (or lower) the ground is on a map stretched by k = reference / size. Lengths stretch by 1 / k and heights by this, so the
 * SLOPE changes by k * heightStretch(k): at most 1.6 times steeper on the smallest map, and gentler on a bigger one. 1 at k = 1, exactly.
 */
export function heightStretch(k: number): number {
  return k === 1 ? 1 : Math.pow(k, k > 1 ? -0.9 : -0.75);
}

/** A finite number held inside [lo, hi]; anything else (undefined, NaN, a string, Infinity) is the fallback. */
function clampTo(v: unknown, lo: number, hi: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}

/** The size the terrain functions are written for (a loop of 100 km, an island 8 km across). Any other size is this world, stretched. */
export const REFERENCE_SIZE: Record<AthreeWorldMode, number> = { loop: 100000, bounded: 8000 };
// EVERY MAP SIZE HAS ROADS (admin 2026-11-27). Below 20 km (an island below 6 km) the 12.5 km regions do not fit, so roads.ts lays ONE
// planned network over the land instead (PLAN_BELOW there). MIN_ROAD_SIZE used to be the size under which a map had NO roads; it now
// means where the planned network takes over. The name stays: a kit file never drops an export a game's own code may import (the
// refresh that brings an older game up to date refuses a file that does, so dropping it would strand every older game without roads).
/** Below these sizes a map's roads are the planned town network of roads.ts (no longer "no roads"); from them up, the regional network. */
export const MIN_ROAD_SIZE: Record<AthreeWorldMode, number> = { loop: 20000, bounded: 6000 };
/**
 * 🏁 The smallest map side, in metres, on which a racing game gets its race circuit and a flight game its 900 m runway (measured on the
 * planned network: from these sizes every kind of land tried has both; below them some do not). Roads themselves exist at EVERY size,
 * so a game that only drives needs no floor. The map planner reads this (never MIN_ROAD_SIZE) to raise an unsized racing or flight game.
 */
export const CIRCUIT_RUNWAY_MIN_SIZE: Record<AthreeWorldMode, number> = { loop: 5000, bounded: 2000 };

export interface Spawn {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Planes only: the length of the flat strip found, in metres. */
  strip?: number;
}

export interface Wind {
  x: number;
  z: number;
  speed: number;
}

export interface AthreeWorld {
  readonly seed: number;
  readonly profile: AthreeProfile;
  readonly mode: AthreeWorldMode;
  readonly sizeMeters: number;
  readonly seaLevel: number;
  /**
   * How much taller (above 1) or flatter (below 1) this map's heights are than the reference world's (heightStretch). A height
   * written for the reference world (a beach, a dry spot) is that height times this on this map. 1 at the reference size.
   */
  readonly heightScale: number;
  /** The ground height, with the rivers, lakes and roads carved in (what is drawn, driven and floated on). */
  heightAt(x: number, z: number): number;
  /**
   * Level a rectangle of ground for something flat (a city, a base): one height inside, easing back into the land over the
   * margin. Call it BEFORE the first map.update(), so the terrain is drawn level. Returns the pad's height. A value that is
   * not a finite number is refused (said in the console, nothing laid): the ground there is returned, or NaN without a place.
   */
  levelGround(x: number, z: number, halfX: number, halfZ: number, margin?: number, height?: number): number;
  /** True on levelled ground: nothing grows there. */
  clearAt(x: number, z: number): boolean;
  /** True on a road the game laid with addRoad (its paved width). */
  gameRoadAt(x: number, z: number): boolean;
  /**
   * Make a round area of the map a different LAND (a desert, a forest, mountains, snow, a beach) — the colour, the plants and,
   * for mountains, the height follow. Call it BEFORE the first map.update(), like levelGround. Water stays water.
   */
  setLand(x: number, z: number, radius: number, land: LandBiome, options?: { joined?: boolean }): void;
  /** True inside an open field a game laid with setLand(..., 'grassland'): thick grass, bushes, stones and a few lone trees (a maidan, a meadow). */
  openFieldAt(x: number, z: number): boolean;
  /** False when the game passed nature: false (plain ground colours, no bushes or stones, no tree in an open field). */
  readonly nature?: boolean;
  /**
   * Lay a ROAD the game asks for (a highway between two of its places), through these points. The ground is cut and filled
   * to it (a smooth grade, a shoulder) so it can be driven, roadAt answers it, and the returned centre line (with heights)
   * is what to draw. Call it BEFORE the first map.update(), like levelGround.
   */
  addRoad(points: ReadonlyArray<{ x: number; z: number }>, width?: number): Array<{ x: number; y: number; z: number }>;
  /**
   * How many ground edits (levelGround, setLand, addRoad) this world has had, and the area each one can change, from the n-th
   * on. A map made with lateEdits: true reads them every update and redraws the chunks and plants they touch.
   */
  editCount?(): number;
  editsSince?(n: number): ReadonlyArray<GroundEdit>;
  /** Every road, plaza, the race circuit and the runways (regions are built on demand). */
  roadNetwork(): RoadNetwork;
  /** The road under a place (on the paved width), or null. */
  roadAt(x: number, z: number): RoadHit | null;
  /** What a vehicle drives on: the bridge deck on a bridge, the ground elsewhere. */
  drivableHeightAt(x: number, z: number): number;
  /**
   * What a wheel runs on at a place: asphalt on a road, water in a river, lake or the sea, else by biome (grass, sand, snow, rock).
   * ⚠️ NOT where grass may grow: a city's streets stand on levelled ground, which this reads by its biome ('grass'). Use plantableAt.
   */
  surfaceAt(x: number, z: number): 'asphalt' | 'grass' | 'sand' | 'snow' | 'rock' | 'water';
  /**
   * 🌱 May grass, a flower or a bush grow here? False on water, within \`margin\` metres (default 1) of any road (the network's
   * or one laid with addRoad), on levelled ground (a city, its streets, a ground, a pad) and on sand, snow or rock. Plant your
   * own grass ONLY where this is true (admin 2026-11-23: "road par ghas jam gayi hai").
   */
  plantableAt(x: number, z: number, margin?: number): boolean;
  /** The home region: the race circuit (racing profile), the runways (flight and open-world) and the villages around the world origin. */
  homeRoads(): Region;
  /** How much of a desert a place is, 0 (not at all) to 1 (the heart of one). A continuous version of the desert biome. */
  desertnessAt(x: number, z: number): number;
  /** The height the desert dunes add at a place (zero outside deserts, and within 20 m of water). heightAt already includes it. */
  dunesAt(x: number, z: number): number;
  /** The ground height WITHOUT rivers, lakes and dunes. */
  baseHeightAt(x: number, z: number): number;
  /** The water at a place (surface height, flow direction), or null on dry ground. The sea is not included: it is every place below seaLevel. */
  waterAt(x: number, z: number): WaterHit | null;
  /** Every river (paths, widths, water levels) and lake. Builds the network on first use. */
  waterBodies(): { rivers: River[]; lakes: Lake[] };
  normalAt(x: number, z: number): { x: number; y: number; z: number };
  biomeAt(x: number, z: number): Biome;
  windAt(x: number, z: number, t: number): Wind;
  spawnPoints(kind: SpawnKind, count?: number): Spawn[];
  /** The map's edge: the ring nobody crosses, the sky ceiling and the soft cue (kind 'none' on a loop world). */
  readonly boundary: Boundary;
  /** Every pond (talab) carved into the ground. Each is also a lake in waterBodies() and answers waterAt(). */
  ponds(): Pond[];
  /**
   * 🏘️ The colonies between the roads (pure data; empty unless density or colonies was given and the map has a planned road network):
   * every plot with its building kind, zone, corners, levelled height, the road it faces, its gate and entrance; the colonies (each with
   * a park, school, temple, clinic and playground); the trees along the footpaths and in the parks; and how many places were measured
   * and refused (water, road, steep, outside, no access, crowded). A plot the game later levels or lays a road over is taken away.
   */
  colonies(): ColonyPlan;
  /** The colony plot at a place (grown by \`grow\` metres), or null: a building stands there, so keep a mover or a prop out. */
  colonyAt(x: number, z: number, grow?: number): ColonyPlot | null;
  /**
   * 🧱 True when a circle of radius r at (x, z) touches a colony WALL (Q-3761): a building, a compound wall (never its open gate), a
   * temple, a swing frame — the solid boxes colonies.ts draws (plotBoxes, full detail). For a mover a game positions by hand and for a
   * bot's path (createNavGrid({ blocked: (x, z) => world.colonySolidAt(x, z, 0.4) })). Bodies the kit moves (the player, a driven car,
   * kit characters) are already stopped by the tile walls colonyMesh carries.
   */
  colonySolidAt?(x: number, z: number, radius?: number): boolean;
  /**
   * 🚶 The colony footpaths (Q-3762): a walking line along every footpath, closed round a block or open where a road, a junction, a plot
   * or water cuts it; never on a road, in a plot or in water. The kit's createPathPeople walks the people here. Empty without colonies.
   */
  colonyFootpaths?(): ColonyFootpath[];
  /** True when this world lays colonies (a density on a planned road network), answered WITHOUT planning them. */
  hasColonies?(): boolean;
  /**
   * ⏱️ PLAN THE TOWN A SLICE AT A TIME (Q-3763). The town plan — the river network, the planned roads (or a bounded island's roads), the
   * ponds and the colonies — used to be made all at once by the first heightAt (about half a second on the default 2.2 km map, over two
   * seconds on a dense 5 km one: a frozen first frame). planStep(ms) plans for about that many milliseconds and returns true once the
   * whole plan is made; createAthreeMap's update() calls it every frame until then (and draws the terrain only after). Reading heightAt,
   * colonies() or roadNetwork() before it ends finishes the plan at once, from where the slices left it. Either way the town is the same,
   * to the bit: one code path, run in pieces or in one go.
   */
  planStep?(budgetMs?: number): boolean;
  /** True once the town plan is complete (nothing left that heightAt would stop to plan). */
  planned?(): boolean;
}

/** How long one frame may spend planning the town while a map loads (planStep's default), in milliseconds. */
export const PLAN_SLICE_MS = 4;
// The colony plans made in this page, by everything that shapes them (a second world with the same options — a game that prepared its map
// before its first frame, the map preview — plans nothing again). The plan is never changed after it is made: a world keeps the plots its
// game took away in its own colonyGone.
const colonyPlanCache = new Map<string, ColonyPlan>();
// The ponds placed in this page, by everything that places them (the same reason: a prepared world hands them to the game's world).
const pondCache = new Map<string, Pond[]>();

const ISLAND_BASE = 0.45;
const ISLAND_SWING = 0.3;

function smoothstep(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function kindSalt(kind: SpawnKind): number {
  let h = 17;
  for (let i = 0; i < kind.length; i++) h = (Math.imul(h, 31) + kind.charCodeAt(i)) | 0;
  return h;
}

export function createAthreeWorld(options: AthreeWorldOptions = {}): AthreeWorld {
  const profile: AthreeProfile = options.profile ?? 'open-world';
  const defaults = PROFILE_DEFAULTS[profile];
  const mode: AthreeWorldMode = options.mode === 'loop' || options.mode === 'bounded' ? options.mode : defaults.mode;
  // NOTHING A GAME PASSES CAN BREAK THE WORLD: a size is a finite number of metres from 1 km to 1000 km, and every style number is held inside
  // the range the terrain was made and tested for (a relief of 50 would be a wall, a NaN would be a hole). At the defaults these are no-ops.
  const sizeMeters = clampTo(options.sizeMeters, MIN_WORLD_SIZE, MAX_WORLD_SIZE, defaults.sizeMeters);
  const seed = (options.seed ?? 1) | 0;
  // ANY SIZE (admin 2026-11-15, "1 km se 1000 km"): the terrain, the rivers and the dunes are written for ONE size (REFERENCE_SIZE) and the
  // world is that world stretched: a place at (x, z) metres is the reference world at (x * k, z * k). Heights stretch less than lengths
  // (a map 10 times wider is 5.6 times taller, not 10; a map 100 times narrower is 63 times lower, which makes its slopes only 1.6 times steeper, so a small map is walkable instead of a wall), and water widths stretch with the plan, so a river
  // on a continent is wide. At the reference size k = 1 and vs = 1, and every number below is exactly what it always was.
  const given: Partial<AthreeStyle> = options.style ?? {};
  const style: AthreeStyle = {
    relief: clampTo(given.relief, STYLE_RANGE.relief[0], STYLE_RANGE.relief[1], NEUTRAL_STYLE.relief),
    seaShift: clampTo(given.seaShift, STYLE_RANGE.seaShift[0], STYLE_RANGE.seaShift[1], NEUTRAL_STYLE.seaShift),
    aridity: clampTo(given.aridity, STYLE_RANGE.aridity[0], STYLE_RANGE.aridity[1], NEUTRAL_STYLE.aridity),
    warmth: clampTo(given.warmth, STYLE_RANGE.warmth[0], STYLE_RANGE.warmth[1], NEUTRAL_STYLE.warmth),
    rivers: clampTo(given.rivers, STYLE_RANGE.rivers[0], STYLE_RANGE.rivers[1], NEUTRAL_STYLE.rivers),
  };
  const refSize = REFERENCE_SIZE[mode];
  const k = refSize / sizeMeters;
  const vs = heightStretch(k);
  const stretched = k !== 1;
  const period = mode === 'loop' ? refSize : 0;
  const radius = refSize / 2;
  const gameRadius = sizeMeters / 2;
  // A bounded island is an arena to play on, so its hills are low and snow never settles; a loop world has real mountains.
  const peak = mode === 'bounded' ? 150 : 1100;
  const mountainLine = mode === 'bounded' ? 150 : 300;
  // Biomes change over a few kilometres on a loop world, and over a few hundred metres on an 8 km arena.
  const biomeScale = mode === 'bounded' ? 6 : 1;
  const snowLine = mode === 'bounded' ? 400 : 650;
  /** The sea's level: every place below it is sea (world.seaLevel). */
  const seaLevel = 0;
  const edgeKind: BoundaryKind = BOUNDARY_KINDS.includes(options.boundary as BoundaryKind) ? (options.boundary as BoundaryKind) : 'sea';
  if (options.boundary !== undefined && options.boundary !== edgeKind) console.warn('[map] boundary "' + String(options.boundary) + '" is not one of ' + BOUNDARY_KINDS.join(', ') + '; the sea is used.');
  const boundary: Boundary = createBoundary({ kind: edgeKind, seed, mode, gameRadius, vs });
  const waterOpt = options.water ?? {};
  const shelfOn = waterOpt.shelf !== false;
  const seaMaxDepth = Math.max(5, Math.min(50, typeof waterOpt.seaMaxDepth === 'number' && Number.isFinite(waterOpt.seaMaxDepth) ? waterOpt.seaMaxDepth : 50));

  /** The reference world's ground, in the reference world's own metres. */
  function baseInner(x: number, z: number): number {
    const c = fieldNoise(x, z, seed + 1, 5, 14000, period);
    let e = Math.max(-1.2, Math.min(1.2, (c - 0.5) * 3.4 + style.seaShift));
    if (mode === 'bounded') {
      // An island: land inside, a smooth shore, open sea outside the circle.
      const r = Math.hypot(x, z) / radius;
      // A natural edge other than the sea needs land under it: the shore is pushed out past the map's edge (the ring stands at 86%).
      const m = edgeKind === 'sea' ? smoothstep(1, 0.55, r) : smoothstep(1.5, 1.05, r);
      // The island's core must ALWAYS be land: the noise swing (at most 1.2 either way) times ISLAND_SWING stays under ISLAND_BASE, so
      // no seed can drown its own centre (seeds 4, 8, 11 and 14 used to be open sea with the old 0.5 swing over a 0.35 base).
      e = (e * ISLAND_SWING + ISLAND_BASE) * m - (1 - m) * 0.9;
    }
    if (e < 0) return e * 110;
    const ridge = 1 - Math.abs(2 * fieldNoise(x, z, seed + 2, 5, 5000, period) - 1);
    const mountain = ridge * ridge * smoothstep(0.25, 0.7, e) * peak * style.relief;
    const detail = (fieldNoise(x, z, seed + 3, 4, 260, period) - 0.5) * 14 * style.relief * Math.min(1, e * 4);
    return e * 55 * (style.relief >= 1 ? 1 : 0.4 + 0.6 * style.relief) + mountain + detail;
  }

  // 🌊 THE SEA SHELF: the sea floor follows the distance from the shore — a beach to 2 m, then a shelf down to seaMaxDepth. On a bounded
  // world the distance is measured outward along the ray from the centre to the OUTERMOST shore (so the depth only grows going out to
  // sea); a bay inside that shore keeps its own floor, never deeper than seaMaxDepth. On a loop world the continental field stands in.
  let shores: Float64Array | null = null;
  function seaFloor(x: number, z: number, hRef: number): number {
    if (mode === 'bounded') {
      if (!shores) shores = shoreRadii((rx, rz) => baseInner(rx, rz) >= 0, radius * (edgeKind === 'sea' ? 1 : 1.6));
      const r = Math.hypot(x, z), sr = shoreAt(shores, Math.atan2(z, x)) / k;
      if (r >= sr) return -shelfDepth(r - sr, { maxDepth: seaMaxDepth });
      return Math.max(hRef * vs, -seaMaxDepth);
    }
    return -shelfDepth((-hRef / 110) * 2000 / k, { maxDepth: seaMaxDepth });
  }

  /** The ground (without rivers, lakes and dunes) at a place in the game's metres. */
  function baseHeight(x: number, z: number): number {
    const hRef = stretched ? baseInner(x * k, z * k) : baseInner(x, z);
    if (hRef >= 0 || !shelfOn) return stretched ? hRef * vs : hRef;
    return seaFloor(x, z, hRef);
  }

  const withRivers = options.rivers !== false;
  let network: ReturnType<typeof riverNetworkFor> | null = null;
  // The island's mask (baseInner) follows the natural edge, and the rivers are traced on it: the edge is part of the key (2026-11-28,
  // tests/aRoadNetworkIsNotSharedAcrossEdges.test.ts — a second world of one seed with another edge took the first one's rivers).
  const riverKey = seed + '|' + mode + '|' + refSize + '|' + style.relief + '|' + style.seaShift + '|' + style.rivers + '|' + edgeKind;
  const riverOptions = () => ({ seed, period, radius: mode === 'bounded' ? radius : 0, baseHeight: baseInner, minSource: mode === 'bounded' ? 12 : 20, density: style.rivers });
  const net = (): ReturnType<typeof riverNetworkFor> => {
    if (!network) network = riverNetworkFor(riverKey, riverOptions());
    return network;
  };
  // The rivers are traced in the reference world; this is that network in the game's metres.
  const rivers = {
    carve: (x: number, z: number, h: number): number => (stretched ? net().carve(x * k, z * k, h / vs) * vs : net().carve(x, z, h)),
    waterAt: (x: number, z: number): WaterHit | null => {
      const w = net().waterAt(stretched ? x * k : x, stretched ? z * k : z);
      return w && stretched ? { ...w, surface: w.surface * vs, width: w.width / k } : w;
    },
    edgeDistance: (x: number, z: number): number => (stretched ? net().edgeDistance(x * k, z * k) / k : net().edgeDistance(x, z)),
    bodies: (): { rivers: River[]; lakes: Lake[] } => {
      const n = net();
      if (!stretched) return { rivers: n.rivers, lakes: n.lakes };
      if (!scaledBodies) {
        scaledBodies = {
          rivers: n.rivers.map((r) => ({ ...r, points: r.points.map((p) => ({ x: p.x / k, z: p.z / k, surface: p.surface * vs, width: p.width / k })) })),
          lakes: n.lakes.map((l) => ({ ...l, x: l.x / k, z: l.z / k, radius: l.radius / k, level: l.level * vs })),
        };
      }
      return scaledBodies;
    },
  };
  let scaledBodies: { rivers: River[]; lakes: Lake[] } | null = null;

  // Dunes sit on top of the carved ground, and fade out where a river or lake has cut the ground, so a bed is never buried in sand.
  const duneField = createDunes({ seed, period, biomeScale, mountainLine });
  const dunes = {
    desertness: (x: number, z: number, h: number): number => (stretched ? duneField.desertness(x * k, z * k, h / vs) : duneField.desertness(x, z, h)),
    heightAt: (x: number, z: number, h: number): number => (stretched ? duneField.heightAt(x * k, z * k, h / vs) * vs : duneField.heightAt(x, z, h)),
  };

  function desertnessAt(x: number, z: number): number {
    return dunes.desertness(x, z, baseHeight(x, z));
  }

  function dunesAt(x: number, z: number): number {
    const d = dunes.heightAt(x, z, baseHeight(x, z));
    if (d <= 0) return 0;
    // Dunes stop 20 m before any water edge (a mask on the DISTANCE, so a bed is never buried and the ground has no step).
    return withRivers ? d * smoothstep(0, 20, rivers.edgeDistance(x, z)) : d;
  }

  // Cache only immutable procedural samples, never the public mutable river/lake result.
  // One exact world-local coordinate: fixed memory, no rounding or cross-world state.
  let lastHeightX = NaN;
  let lastHeightZ = NaN;
  let lastBase = 0;
  let lastDune = 0;
  function sampleTerrain(x: number, z: number): void {
    if (Object.is(x, lastHeightX) && Object.is(z, lastHeightZ) && Number.isFinite(x) && Number.isFinite(z)) return;
    lastBase = baseHeight(x, z);
    lastDune = dunes.heightAt(x, z, lastBase);
    lastHeightX = x;
    lastHeightZ = z;
  }

  /** Ground with rivers, lakes and dunes before roads carve it. */
  function terrainNoRoads(x: number, z: number): number {
    sampleTerrain(x, z);
    const b = lastBase;
    const d = lastDune;
    const c = withRivers ? rivers.carve(x, z, b) : b;
    const t = d <= 0 ? c : c + (withRivers ? d * smoothstep(0, 20, rivers.edgeDistance(x, z)) : d);
    // The natural edge (bounded worlds) shapes the land last, so the roads, ponds and colliders all see it.
    return edgeKind === 'sea' ? t : boundary.shape(x, z, t);
  }

  const withRoads = options.roads ?? true;
  const noRoads: RoadNetwork = {
    regionAt: () => ({ roads: [], sites: [], circuit: null }),
    carve: (_x, _z, h) => h,
    roadAt: () => null,
    drivableHeightAt: (_x, _z, h) => h,
    home: () => ({ roads: [], sites: [], circuit: null }),
    regionsNear: () => [],
    style: () => null,
    blocks: () => [],
    graph: () => ({ nodes: [], edges: [] }),
    route: () => [],
  };
  let roadNet: RoadNetwork | null = null;
  const roadsOf = (): RoadNetwork => {
    if (!withRoads) return noRoads;
    if (!roadNet) {
      // A small map squeezes its heights (vs < 1), so its sea line is squeezed with them: 1.5 m at the reference size.
      const landLine = 1.5 * Math.min(1, vs);
      // The key names everything the roads are laid on: the natural edge and the sea floor shape the ground too (found 2026-11-28: two
      // worlds of one seed with different edges shared the first one's roads; tests/aRoadNetworkIsNotSharedAcrossEdges.test.ts).
      roadNet = roadNetworkFor(seed + '|' + mode + '|' + sizeMeters + '|' + profile + '|' + (withRivers ? 'r' : 'n') + '|' + style.relief + '|' + style.seaShift + '|' + style.rivers + '|' + (options.roadStyle ?? '') + '|' + landLine + '|' + edgeKind + '|' + (shelfOn ? seaMaxDepth : 'noshelf'), {
        seed, period: mode === 'loop' ? sizeMeters : 0, radius: mode === 'bounded' ? gameRadius : 0, profile, roadStyle: options.roadStyle, landLine,
        terrain: terrainNoRoads,
        // 🔁 ROADS FIRST, PONDS AFTER (found 2026-11-27 building the colonies: a planned-network map with ponds overflowed the stack on its
        // first heightAt). The ponds are placed AWAY from the roads (pondsOf reads roadAt and the road-carved ground), so the roads may
        // not read the ponds back: they see the rivers and lakes only. Reading waterAt / waterBodies here (both include the ponds) made
        // roads → ponds → road-carved ground → roads, a loop with no end. tests/pondsAndPlannedRoadsBuild.test.ts holds the order.
        water: (x, z) => { const w = withRivers ? rivers.waterAt(x, z) : null; return w ? { surface: w.surface, kind: w.kind } : null; },
        bodies: () => (withRivers ? rivers.bodies() : { rivers: [], lakes: [] }),
      });
    }
    return roadNet;
  };

  // LEVELLED GROUND: a game that puts something flat on the map (a city, a base, an arena) asks for a level pad BEFORE the
  // first frame. Inside the pad the ground is one height; over the margin it eases back into the land, so there is no
  // cliff and no floating slab. Everything that reads heightAt (the drawn terrain, the colliders, plants, vehicles) agrees.
  const pads: Array<{ x: number; z: number; hx: number; hz: number; y: number; margin: number }> = [];
  // ✏️ THE EDIT LOG (map expansion, item 2). Every ground edit notes the rectangle it can change, so a map that allows late
  // edits redraws exactly those chunks and plants. 8 m more on every side: the drawn normals read the height 2 m around.
  const groundEdits: GroundEdit[] = [];
  function noteEdit(x0: number, z0: number, x1: number, z1: number): void {
    groundEdits.push({ x0: x0 - 8, z0: z0 - 8, x1: x1 + 8, z1: z1 + 8 });
  }
  // 🗂️ THE PLACE INDEX (map expansion, item 1). heightAt runs for every terrain vertex, collider sample and plant, and it used
  // to visit EVERY pad and land on the map — a map of hundreds of places paid for all of them at every point. Each pad and land
  // is now listed in the 256 m cells it can reach, and a point visits only its own cell's list, in the SAME order as before
  // (ascending insertion). A pad or land that cannot reach a point added nothing to it, so every answer is exactly the old
  // one, to the last bit. Anything not finite (or wider than the index) is checked at every point, as before; a point that is
  // not finite takes the old full scan. PLACE_INDEX = false is the old scan everywhere (the reference the tests compare to).
  const PLACE_INDEX = true;
  const INDEX_CELL = 256, INDEX_MAX_REACH = 256 * 16;   // wider than 4 km a side: checked everywhere (bounds the index to ~1,100 cells a pad)
  const NO_IDS: number[] = [];
  const padCells = new Map<string, number[]>(); const padsEverywhere: number[] = [];
  const landCells = new Map<string, number[]>(); const landsEverywhere: number[] = [];
  function indexPlace(cells: Map<string, number[]>, everywhere: number[], id: number, x: number, z: number, reachX: number, reachZ: number): void {
    if (!(Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(reachX) && Number.isFinite(reachZ)) || reachX > INDEX_MAX_REACH || reachZ > INDEX_MAX_REACH) { everywhere.push(id); return; }
    const x0 = Math.floor((x - reachX) / INDEX_CELL), x1 = Math.floor((x + reachX) / INDEX_CELL);
    const z0 = Math.floor((z - reachZ) / INDEX_CELL), z1 = Math.floor((z + reachZ) / INDEX_CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const key = cx + ',' + cz; const list = cells.get(key);
      if (list) list.push(id); else cells.set(key, [id]);
    }
  }
  /** The ids (ascending) of the pads or lands that can reach a point; null: scan them all (index off, or the point not finite). */
  function placeIds(cells: Map<string, number[]>, everywhere: number[], x: number, z: number): number[] | null {
    if (!PLACE_INDEX || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    const own = cells.get(Math.floor(x / INDEX_CELL) + ',' + Math.floor(z / INDEX_CELL));
    if (!everywhere.length) return own || NO_IDS;
    if (!own) return everywhere;
    const out: number[] = [];
    let i = 0, j = 0;
    while (i < own.length || j < everywhere.length) {
      if (j >= everywhere.length || (i < own.length && own[i] < everywhere[j])) out.push(own[i++]); else out.push(everywhere[j++]);
    }
    return out;
  }
  function naturalHeightAt(x: number, z: number): number {
    const t = terrainNoRoads(x, z);
    return withRoads ? roadsOf().carve(x, z, t) : t;
  }
  // LAND PATCHES (admin 2026-11-21, failedbr #2488: "ek village, ek desert, ek jungle aur ek mountain" became three TOWNS named
  // so). A round area of the map is given another land: biomeAt answers it inside (with a ragged edge, so it is not a circle),
  // and mountains rise out of the ground there. Laid before the first frame, so the terrain, the plants and the colliders agree.
  const lands: Array<{ x: number; z: number; r: number; land: LandBiome; joined?: boolean }> = [];
  // 🧩 JOINED LANDS (map expansion, item 3). A land laid against another place or land overlaps it a little, so there is no strip
  // of plain country between them. Where two lands overlap the earlier one still colours the ground (first match, as always),
  // but a JOINED mountain's rise is its own: it eases down to its own edge even where the land beside it is the one drawn, so
  // two lands that meet never meet at a cliff. A map with no joined mountain takes exactly the old height.
  let joinedMountains = 0;
  function joinedMountainWeight(x: number, z: number): number {
    const ids = placeIds(landCells, landsEverywhere, x, z);
    const count = ids ? ids.length : lands.length;
    let w = 0;
    for (let k = 0; k < count; k++) {
      const l = lands[ids ? ids[k] : k];
      if (!l.joined || l.land !== 'mountain') continue;
      const d = Math.hypot(x - l.x, z - l.z);
      if (d >= l.r * 1.25) continue;
      const edge = l.r * (0.85 + 0.3 * fieldNoise(x, z, seed + 31, 2, Math.max(60, l.r / 2), 0));
      if (d <= edge) w = Math.max(w, 1 - smoothstep(edge * 0.55, edge, d));
    }
    return w;
  }
  function landAt(x: number, z: number): { land: LandBiome; w: number } | null {
    const ids = placeIds(landCells, landsEverywhere, x, z);
    const count = ids ? ids.length : lands.length;
    for (let k = 0; k < count; k++) {
      const l = lands[ids ? ids[k] : k];
      const d = Math.hypot(x - l.x, z - l.z);
      if (d >= l.r * 1.25) continue;
      const edge = l.r * (0.85 + 0.3 * fieldNoise(x, z, seed + 31, 2, Math.max(60, l.r / 2), 0));
      if (d <= edge) return { land: l.land, w: 1 - smoothstep(edge * 0.55, edge, d) };
    }
    return null;
  }
  function setLand(x: number, z: number, radius: number, land: LandBiome, options?: { joined?: boolean }): void {
    if (!finiteEdit('setLand', [x, z, radius]) || !(radius > 0)) return;
    const r = Math.min(4000, Math.max(60, radius));
    const joined = options?.joined === true;
    lands.push(joined ? { x, z, r, land, joined } : { x, z, r, land });
    if (joined && land === 'mountain') joinedMountains++;
    noteEdit(x - r * 1.25, z - r * 1.25, x + r * 1.25, z + r * 1.25);
    indexPlace(landCells, landsEverywhere, lands.length - 1, x, z, r * 1.25 + 1, r * 1.25 + 1);
  }
  function openFieldAt(x: number, z: number): boolean {
    if (!lands.length) return false;
    const l = landAt(x, z);
    return !!l && l.land === 'grassland' && l.w > 0.15;
  }
  // GAME ROADS (admin 2026-11-22: "abhi 30 sec me hi road khatam ho jati hai"). A highway the game lays between its own places:
  // resampled every 10 m, its height the ground averaged along it and limited to an 8 percent grade, and the land cut and filled
  // to it with a shoulder — the same heightAt feeds the drawn terrain, the collider and the road ribbon, so they always agree.
  // Kept in a 100 m grid of buckets so a hundred long roads cost a lookup, not a scan.
  const gameRoads: Array<{ pts: Array<{ x: number; y: number; z: number }>; half: number }> = [];
  const roadCells = new Map<string, Array<[number, number]>>();
  // The land is flat ROAD_VERGE past the asphalt (config: one near-grid cell diagonal), then slopes over ROAD_SHOULDER; ROAD_REACH
  // is how far a game road touches the land, and every 'is this beside a game road' test reads it.
  const ROAD_CELL = 100, ROAD_SHOULDER = 30, ROAD_REACH = ROAD_VERGE + ROAD_SHOULDER;
  function addRoad(points: ReadonlyArray<{ x: number; z: number }>, width = 9): Array<{ x: number; y: number; z: number }> {
    const src = (points || []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z));
    if (src.length < 2 || !finiteEdit('addRoad (width)', [width])) return [];
    const line: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < src.length - 1; i++) {
      const a = src[i], b = src[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(len / 10));
      for (let k = 0; k < n; k++) line.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
    }
    line.push({ x: src[src.length - 1].x, z: src[src.length - 1].z });
    // Ground along the line (with the places' level pads), averaged over ±50 m, then the grade limited both ways.
    const ground = line.map((p) => heightAt(p.x, p.z));
    // 🌊 A ROAD ACROSS THE SEA STANDS ABOVE THE SEA'S WAVES (failedbr #2565/#2566: 70% of an 11 km map's highways ran over the sea
    // at the 1.5 m floor, under crests of up to 4.8 m, and the foam rolled over the asphalt in front of the player). Where the
    // ground under the road is sea, the road's floor is the highest crest that water can carry (config SEA_BREAK_RATIO × its
    // depth, at most SEA_CREST_MAX) and half a metre more, and it climbs to that from the land on both sides at the grade a car
    // can take (0.8 m in 10 m). A road over land has the same 1.5 m floor it always had.
    // The sea is read under the road and beside it, past its asphalt and shoulder: a road on a strip of land along deep water
    // has that water's waves beside it.
    const beside = Math.max(2, width / 2) + ROAD_REACH + 10;
    const lowest = line.map((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      return Math.min(ground[i], heightAt(p.x + nx * beside, p.z + nz * beside), heightAt(p.x - nx * beside, p.z - nz * beside));
    });
    const floor = lowest.map((g) => (g < seaLevel ? Math.max(1.5, seaLevel + Math.min(SEA_CREST_MAX, SEA_BREAK_RATIO * (seaLevel - g)) + 0.5) : 1.5));
    for (let i = 1; i < floor.length; i++) floor[i] = Math.max(floor[i], floor[i - 1] - 0.8);
    for (let i = floor.length - 2; i >= 0; i--) floor[i] = Math.max(floor[i], floor[i + 1] - 0.8);
    const y = ground.map((_, i) => { let s = 0, c = 0; for (let j = Math.max(0, i - 5); j <= Math.min(ground.length - 1, i + 5); j++) { s += ground[j]; c++; } return Math.max(floor[i], s / c); });
    y[0] = Math.max(floor[0], ground[0]); y[y.length - 1] = Math.max(floor[floor.length - 1], ground[ground.length - 1]);
    // AN END ON LEVELLED GROUND KEEPS ITS LEVEL (failedbr #2499). The grade passes used to move an end too (the average next to
    // it lower or higher), and a road that ends metres off a place's levelled square cuts into it or leaves it floating, because
    // the road's height wins near the road. So an end on a pad is pinned: every point first stays within the grade a car can climb
    // from it (the band), then the grade passes run between the ends without moving them. An end in open land (a mountain, say)
    // is free and cut to the road, as before. Two pinned ends too far apart in height for the grade: an even climb between them.
    const onPad = (q: { x: number; z: number }): boolean => {
      const ids = placeIds(padCells, padsEverywhere, q.x, q.z), count = ids ? ids.length : pads.length;
      for (let k = 0; k < count; k++) { const d = pads[ids ? ids[k] : k]; if (Math.max(Math.abs(q.x - d.x) - d.hx, Math.abs(q.z - d.z) - d.hz) <= 1) return true; }
      return false;
    };
    const N = y.length - 1, pin0 = onPad(line[0]), pinN = onPad(line[N]), y0 = y[0], yN = y[N];
    if (pin0 && pinN && Math.abs(y0 - yN) > 0.8 * N) {
      for (let i = 0; i <= N; i++) y[i] = y0 + ((yN - y0) * i) / N;
    } else {
      for (let i = 0; i <= N; i++) {
        let lo = Number.NEGATIVE_INFINITY, hi = Number.POSITIVE_INFINITY;
        if (pin0) { lo = Math.max(lo, y0 - 0.8 * i); hi = Math.min(hi, y0 + 0.8 * i); }
        if (pinN) { lo = Math.max(lo, yN - 0.8 * (N - i)); hi = Math.min(hi, yN + 0.8 * (N - i)); }
        y[i] = Math.min(Math.max(y[i], lo), hi);
      }
      for (let i = 1; i <= (pinN ? N - 1 : N); i++) y[i] = Math.min(Math.max(y[i], y[i - 1] - 0.8), y[i - 1] + 0.8);
      for (let i = N - 1; i >= (pin0 ? 1 : 0); i--) y[i] = Math.min(Math.max(y[i], y[i + 1] - 0.8), y[i + 1] + 0.8);
    }
    const pts = line.map((p, i) => ({ x: p.x, y: y[i], z: p.z }));
    const reachOut = Math.max(2, width / 2) + ROAD_REACH;
    let ex0 = Infinity, ez0 = Infinity, ex1 = -Infinity, ez1 = -Infinity;
    for (const q of pts) { ex0 = Math.min(ex0, q.x); ez0 = Math.min(ez0, q.z); ex1 = Math.max(ex1, q.x); ez1 = Math.max(ez1, q.z); }
    noteEdit(ex0 - reachOut, ez0 - reachOut, ex1 + reachOut, ez1 + reachOut);
    const id = gameRoads.length;
    gameRoads.push({ pts, half: Math.max(2, width / 2) });
    for (let i = 0; i < pts.length - 1; i++) {
      const r = Math.max(2, width / 2) + ROAD_REACH;
      const x0 = Math.floor((Math.min(pts[i].x, pts[i + 1].x) - r) / ROAD_CELL), x1 = Math.floor((Math.max(pts[i].x, pts[i + 1].x) + r) / ROAD_CELL);
      const z0 = Math.floor((Math.min(pts[i].z, pts[i + 1].z) - r) / ROAD_CELL), z1 = Math.floor((Math.max(pts[i].z, pts[i + 1].z) + r) / ROAD_CELL);
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const key = cx + ',' + cz; const list = roadCells.get(key) || []; list.push([id, i]); roadCells.set(key, list); }
    }
    colonyYield(ex0 - reachOut - 2, ez0 - reachOut - 2, ex1 + reachOut + 2, ez1 + reachOut + 2);
    return pts;
  }
  /** The nearest game road at a place: its surface height there, how far from its centre line, and its half width. */
  function gameRoadNear(x: number, z: number): { y: number; d: number; half: number } | null {
    if (!gameRoads.length) return null;
    const list = roadCells.get(Math.floor(x / ROAD_CELL) + ',' + Math.floor(z / ROAD_CELL));
    if (!list) return null;
    let best: { y: number; d: number; half: number } | null = null;
    for (const [id, i] of list) {
      const r = gameRoads[id], a = r.pts[i], b = r.pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
      if (!best || d < best.d) best = { y: a.y + (b.y - a.y) * t, d, half: r.half };
    }
    return best;
  }
  // 🪷 PONDS (talab): placed once, on first use, on flat dry ground away from rivers, lakes and roads, inside the play area; each is
  // carved here (a flat bottom, a bank, ghat steps on one side), so the drawn ground, the collider and every mover agree.
  const pondCount = Math.max(0, Math.floor(typeof waterOpt.ponds === 'number' && Number.isFinite(waterOpt.ponds) ? waterOpt.ponds : 0));
  let pondList: Pond[] | null = null;
  let placingPonds = false;
  const pondKey = JSON.stringify([seed, mode, sizeMeters, profile, withRivers, style, options.roadStyle ?? '', withRoads, edgeKind, shelfOn, seaMaxDepth, pondCount]);
  function pondsOf(): Pond[] {
    if (pondList) return pondList;
    if (!pondCount) { pondList = []; return pondList; }
    const cached = pondCache.get(pondKey);
    if (cached) { pondList = cached; return pondList; }
    placingPonds = true;
    try {
      const reach = mode === 'bounded' ? gameRadius * 0.7 : Math.min(3000, sizeMeters * 0.2);
      pondList = placePonds(seed, pondCount, {
        ground: naturalHeightAt,
        busy: (x, z) => !!waterAt(x, z) || naturalHeightAt(x, z) < minLand || (withRoads && !!roadsOf().roadAt(x, z)),
        allowed: (x, z) => boundary.inside(x, z, 60),
        minLand, reach, rise: Math.min(1, vs), sites: pondTownSites(),
      });
    } finally { placingPonds = false; }
    if (pondList.length < pondCount) console.info('[map] ' + pondList.length + ' of ' + pondCount + ' ponds found flat, dry ground away from water and roads.');
    if (pondCache.size >= 8) pondCache.delete(pondCache.keys().next().value as string);
    pondCache.set(pondKey, pondList);
    return pondList;
  }
  /**
   * 🪷 A town's talab sites: the middle of every block of the planned road network, with the biggest pond radius that keeps POND_CLEAR
   * (and a metre) from every kerb round it. The roads never read the ponds (ROADS FIRST, PONDS AFTER above), so asking the network for
   * its blocks here cannot loop. A map with the regional network (no blocks) has none: its ponds are searched for at random, as before.
   */
  function pondTownSites(): Array<{ x: number; z: number; maxRadius: number }> {
    if (!withRoads) return [];
    const net = roadsOf();
    if (typeof net.blocks !== 'function' || net.style() === null) return [];
    const out: Array<{ x: number; z: number; maxRadius: number }> = [];
    for (const b of net.blocks()) {
      // The middle of the block, then half way from it toward each corner: a long block can hold a talab at each end.
      const spots = [b.centroid, ...b.polygon.map((v) => ({ x: (b.centroid.x + v.x) / 2, z: (b.centroid.z + v.z) / 2 }))];
      for (const c of spots) {
        let clear = Infinity;
        for (let i = 0; i < b.polygon.length; i++) {
          const a = b.polygon[i], e = b.polygon[(i + 1) % b.polygon.length];
          const vx = e.x - a.x, vz = e.z - a.z, len2 = vx * vx + vz * vz;
          const t = len2 > 0 ? Math.max(0, Math.min(1, ((c.x - a.x) * vx + (c.z - a.z) * vz) / len2)) : 0;
          clear = Math.min(clear, Math.hypot(c.x - (a.x + vx * t), c.z - (a.z + vz * t)) - (b.sides[i]?.half ?? 4));
        }
        out.push({ x: c.x, z: c.z, maxRadius: clear - POND_CLEAR - 1 });
      }
    }
    return out;
  }
  function pondAt(x: number, z: number): Pond | null {
    if (placingPonds || !pondCount) return null;
    for (const p of pondsOf()) if (Math.abs(x - p.x) < p.radius && Math.abs(z - p.z) < p.radius && Math.hypot(x - p.x, z - p.z) < p.radius) return p;
    return null;
  }

  // 🏘️ COLONIES (admin 2026-11-27, wave 2): plots facing the roads inside every block of the planned network (colonies.ts plans them,
  // PURE, from this world's own ground, water, roads and boundary). Each plot is one levelled pad that heightAt answers below, so the
  // drawn terrain, the colliders and every mover stand on the same ground under a house. Planned once, on first use, from the ground
  // WITHOUT the pads (naturalHeightAt): planning never reads heightAt, so it cannot read itself.
  const colonyDensity: ColonyDensity | null = COLONY_DENSITIES.includes(options.density as ColonyDensity) ? (options.density as ColonyDensity) : null;
  if (options.density !== undefined && colonyDensity === null) console.warn('[map] density "' + String(options.density) + '" is not one of ' + COLONY_DENSITIES.join(', ') + '; no colonies were laid for it.');
  const withColonies = withRoads && (options.colonies === true || (options.colonies !== false && colonyDensity !== null));
  let colonyPlan: ColonyPlan | null = null;
  let placingColonies = false;
  /** Plots the game took back (it levelled ground or laid a road over them after they were planned). */
  const colonyGone = new Set<number>();
  const COLONY_CELL = 64;
  const colonyCells = new Map<string, number[]>();
  function plotLocal(p: ColonyPlot, x: number, z: number): number {
    // How far outside the plot's rectangle a point is (negative inside), in the plot's own frame.
    const ux = -p.facing.z, uz = p.facing.x;
    const dx = x - p.x, dz = z - p.z;
    const du = Math.abs(dx * ux + dz * uz) - p.width / 2, dv = Math.abs(dx * p.facing.x + dz * p.facing.z) - p.depth / 2;
    // Outside, the TRUE distance (round at the corners): two plots kept 1.6 m apart never reach into each other's pad over 1.5 m,
    // whatever their angle. A square margin did, at the corner of a plot turned against its neighbour.
    return du <= 0 && dv <= 0 ? Math.max(du, dv) : Math.hypot(Math.max(du, 0), Math.max(dv, 0));
  }
  /** True when ground the game levelled, or a road it laid, reaches the plot (its pad or its margin). */
  function colonyHitByGame(p: ColonyPlot): boolean {
    const reach = Math.hypot(p.width, p.depth) / 2 + COLONY_PAD_MARGIN;
    const probe = p.corners.concat([{ x: p.x, z: p.z }]);
    for (const d of pads) {
      if (Math.abs(p.x - d.x) > d.hx + d.margin + reach || Math.abs(p.z - d.z) > d.hz + d.margin + reach) continue;
      // Separating axes: the pad's square grown by its margin (and the plot's) against the plot's rectangle.
      const ex = d.hx + d.margin + COLONY_PAD_MARGIN, ez = d.hz + d.margin + COLONY_PAD_MARGIN;
      const ux = -p.facing.z, uz = p.facing.x, nx = p.facing.x, nz = p.facing.z, hw = p.width / 2, hd = p.depth / 2;
      const dx = d.x - p.x, dz = d.z - p.z;
      const apart = Math.abs(dx) > ex + Math.abs(ux) * hw + Math.abs(nx) * hd
        || Math.abs(dz) > ez + Math.abs(uz) * hw + Math.abs(nz) * hd
        || Math.abs(dx * ux + dz * uz) > hw + Math.abs(ux) * ex + Math.abs(uz) * ez
        || Math.abs(dx * nx + dz * nz) > hd + Math.abs(nx) * ex + Math.abs(nz) * ez;
      if (!apart) return true;
    }
    if (gameRoads.length) {
      for (const c of probe) { const r = gameRoadNear(c.x, c.z); if (r && r.d < r.half + ROAD_REACH + COLONY_PAD_MARGIN) return true; }
    }
    return false;
  }
  function emptyColonies(): ColonyPlan {
    return { density: colonyDensity ?? 'normal', centre: { x: 0, z: 0 }, colonies: [], plots: [], trees: [], skipped: { water: 0, road: 0, steep: 0, outside: 0, access: 0, crowded: 0 } };
  }
  // Everything a colony plan is made from (the land, its edge and sea floor, the rivers, the roads, the ponds, the density): two worlds with
  // the same key plan the same town, so the second one takes the first one's plan (colonyPlanCache).
  const colonyKey = JSON.stringify([seed, mode, sizeMeters, profile, withRivers, style, options.roadStyle ?? '', edgeKind, shelfOn, seaMaxDepth, pondCount, colonyDensity ?? 'normal']);
  /** What planColonies reads from this world; null when the road network has no blocks. Never reads heightAt (no pads in it). */
  function colonyInput(): ColonyInput | null {
    const roads = roadsOf();
    const blocks = roads.blocks();
    if (!blocks.length) return null;
    const home = roads.home();
    const byId = new Map(home.roads.map((r) => [r.id, r]));
    const landLine = 1.5 * Math.min(1, vs);
    // River and lake geometry is moved to the copy of a loop world the town is in (a river can be listed one period away).
    let bx = 0, bz = 0;
    for (const b of blocks) { bx += b.centroid.x; bz += b.centroid.z; }
    bx /= blocks.length; bz /= blocks.length;
    const near = (v: number, c: number): number => (mode === 'loop' ? v + Math.round((c - v) / sizeMeters) * sizeMeters : v);
    const bodies = withRivers ? rivers.bodies() : { rivers: [], lakes: [] };
    const riverLines: Array<Array<{ x: number; z: number; width: number }>> = [];
    for (const r of bodies.rivers) for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i], b = r.points[i + 1];
      const sx = near((a.x + b.x) / 2, bx) - (a.x + b.x) / 2, sz = near((a.z + b.z) / 2, bz) - (a.z + b.z) / 2;
      riverLines.push([{ x: a.x + sx, z: a.z + sz, width: a.width }, { x: b.x + sx, z: b.z + sz, width: b.width }]);
    }
    const pools = bodies.lakes.map((l) => ({ x: near(l.x, bx), z: near(l.z, bz), radius: l.radius }))
      .concat(pondsOf().map((p) => ({ x: p.x, z: p.z, radius: p.radius * 1.35 })));
    return {
      seed, density: colonyDensity ?? 'normal', blocks,
      roadKind: (id) => byId.get(id)?.kind ?? 'street',
      roadLine: (id) => { const r = byId.get(id); return r ? r.points.map((p) => ({ x: p.x, z: p.z, width: p.width })) : null; },
      junctions: (home.junctions ?? []).map((j) => ({ x: j.x, z: j.z, radius: j.radius })),
      rivers: riverLines, pools,
      ground: naturalHeightAt,
      wet: (x, z) => (withRivers && !!rivers.waterAt(x, z)) || !!pondAt(x, z),
      onRoad: (x, z) => !!roads.roadAt(x, z),
      inside: (x, z) => boundary.inside(x, z, 12),
      landLine,
    };
  }
  /** The colony plan being made in slices (planStep), or null. heightAt that needs the plan first finishes THESE steps. */
  let colonySteps: Steps<ColonyPlan> | null = null;
  /** One step of the colony plan (placingColonies only while it runs, so heightAt read between two frames is never the plan-less ground). */
  function colonyStep(): IteratorResult<void, ColonyPlan> {
    placingColonies = true;
    try { return colonySteps!.next(); } finally { placingColonies = false; }
  }
  /** The plan is made: index its plots, and take back those the game already levelled or laid a road over. */
  function adoptColonies(plan: ColonyPlan): ColonyPlan {
    colonyPlan = plan;
    colonySteps = null;
    for (const p of colonyPlan.plots) {
      const reach = Math.hypot(p.width, p.depth) / 2 + COLONY_PAD_MARGIN + 1;
      for (let cx = Math.floor((p.x - reach) / COLONY_CELL); cx <= Math.floor((p.x + reach) / COLONY_CELL); cx++) {
        for (let cz = Math.floor((p.z - reach) / COLONY_CELL); cz <= Math.floor((p.z + reach) / COLONY_CELL); cz++) {
          const key = cx + ',' + cz; const l = colonyCells.get(key); if (l) l.push(p.id); else colonyCells.set(key, [p.id]);
        }
      }
      // Ground the game levelled, or a road it laid, before the colonies were first read takes those plots.
      if ((pads.length || gameRoads.length) && colonyHitByGame(p)) colonyGone.add(p.id);
    }
    return colonyPlan;
  }
  /** Start the colony plan: a cached one is taken at once (true), else its steps are set up (false). */
  function startColonies(): boolean {
    if (colonyPlan) return true;
    if (!withColonies) { adoptColonies(emptyColonies()); return true; }
    const cached = colonyPlanCache.get(colonyKey);
    if (cached) { adoptColonies(cached); return true; }
    if (!colonySteps) {
      placingColonies = true;
      let input: ColonyInput | null;
      try { input = colonyInput(); } finally { placingColonies = false; }
      if (!input) { adoptColonies(emptyColonies()); return true; }
      colonySteps = planColonySteps(input);
    }
    return false;
  }
  function finishColonies(plan: ColonyPlan): ColonyPlan {
    if (colonyPlanCache.size >= 8) colonyPlanCache.delete(colonyPlanCache.keys().next().value as string);
    colonyPlanCache.set(colonyKey, plan);
    return adoptColonies(plan);
  }
  function coloniesOf(): ColonyPlan {
    if (colonyPlan) return colonyPlan;
    if (startColonies()) return colonyPlan!;
    // Needed now: the rest of the plan in one go (from where planStep left it).
    for (;;) {
      const r = colonyStep();
      if (r.done) return finishColonies(r.value);
    }
  }
  /** After a game edit: the plots it reaches are taken away, and their ground (no longer levelled) is noted as changed. */
  function colonyYield(x0: number, z0: number, x1: number, z1: number): void {
    if (!colonyPlan || !colonyPlan.plots.length) return;
    const seen = new Set<number>();
    for (let cx = Math.floor(x0 / COLONY_CELL); cx <= Math.floor(x1 / COLONY_CELL); cx++) {
      for (let cz = Math.floor(z0 / COLONY_CELL); cz <= Math.floor(z1 / COLONY_CELL); cz++) {
        for (const id of colonyCells.get(cx + ',' + cz) ?? []) {
          if (seen.has(id) || colonyGone.has(id)) continue;
          seen.add(id);
          const p = colonyPlan.plots[id];
          if (!colonyHitByGame(p)) continue;
          colonyGone.add(id);
          const r = Math.hypot(p.width, p.depth) / 2 + COLONY_PAD_MARGIN;
          noteEdit(p.x - r, p.z - r, p.x + r, p.z + r);
        }
      }
    }
  }
  function colonyAt(x: number, z: number, grow = 0): ColonyPlot | null {
    if (!withColonies || placingColonies || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    const plan = coloniesOf();
    const g = Math.max(0, Number.isFinite(grow) ? grow : 0);
    for (const id of colonyCells.get(Math.floor(x / COLONY_CELL) + ',' + Math.floor(z / COLONY_CELL)) ?? []) {
      if (colonyGone.has(id)) continue;
      const p = plan.plots[id];
      if (plotLocal(p, x, z) <= g) return p;
    }
    return null;
  }
  function colonyHeight(x: number, z: number, t: number): number {
    const plan = coloniesOf();
    if (!plan.plots.length) return t;
    const ids = colonyCells.get(Math.floor(x / COLONY_CELL) + ',' + Math.floor(z / COLONY_CELL));
    if (!ids) return t;
    for (const id of ids) {
      if (colonyGone.has(id)) continue;
      const p = plan.plots[id];
      const d = plotLocal(p, x, z);
      if (d >= COLONY_PAD_MARGIN) continue;
      const w = d <= 0 ? 1 : 1 - smoothstep(0, COLONY_PAD_MARGIN, d);
      t += (p.y - t) * w;
    }
    return t;
  }
  // ⏱️ THE TOWN PLAN IN SLICES (Q-3763): the river network, the home roads, the ponds, then the colonies, each from where the last slice
  // stopped. Every step is the code a lookup would run at once (drained there), so slicing never changes a single plot or road.
  function* townPlanSteps(): Steps<void> {
    if (withRivers && !network) {
      const made = yield* riverNetworkStepsFor(riverKey, riverOptions());
      if (!network) network = made;
    }
    if (withRoads) {
      const rn = roadsOf();
      if (rn.prepare) yield* rn.prepare();
    }
    if (pondCount && !pondList) { pondsOf(); yield; }
    if (withColonies && !colonyPlan && !startColonies()) {
      yield;
      for (;;) {
        if (colonyPlan) return; // a lookup needed the plan and finished it
        const r = colonyStep();
        if (r.done) { finishColonies(r.value); return; }
        yield;
      }
    }
  }
  let townSteps: Steps<void> | null = null;
  let townDone = false;
  function planned(): boolean {
    if (townDone) return true;
    const roadsReady = !withRoads || !roadNet || (roadNet.ready ? roadNet.ready() : true);
    townDone = (!withRivers || network !== null) && (!withRoads || roadNet !== null) && roadsReady && (!pondCount || pondList !== null) && (!withColonies || colonyPlan !== null);
    if (townDone) townSteps = null;
    return townDone;
  }
  function planStep(budgetMs = PLAN_SLICE_MS): boolean {
    if (planned()) return true;
    const ms = typeof budgetMs === 'number' && Number.isFinite(budgetMs) ? Math.min(1000, Math.max(0.25, budgetMs)) : PLAN_SLICE_MS;
    if (!townSteps) townSteps = townPlanSteps();
    if (stepUntil(townSteps, nowMs() + ms)) townSteps = null;
    return planned();
  }
  function colonySolidAt(x: number, z: number, radius = 0): boolean {
    if (!withColonies || placingColonies || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    const r = Math.min(8, Math.max(0, Number.isFinite(radius) ? radius : 0));
    const plan = coloniesOf();
    const seen = new Set<number>();
    let hit = false;
    for (let cx = Math.floor((x - r) / COLONY_CELL); cx <= Math.floor((x + r) / COLONY_CELL) && !hit; cx++) {
      for (let cz = Math.floor((z - r) / COLONY_CELL); cz <= Math.floor((z + r) / COLONY_CELL) && !hit; cz++) {
        for (const id of colonyCells.get(cx + ',' + cz) ?? []) {
          if (hit || seen.has(id) || colonyGone.has(id)) continue;
          seen.add(id);
          const p = plan.plots[id];
          if (plotLocal(p, x, z) > r + 1) continue;
          plotBoxes(p, 2, (b, _c, solid) => { if (!hit && solid && boxesTouch([b], x, z, r)) hit = true; });
        }
      }
    }
    return hit;
  }
  let footpaths: { key: string; paths: ColonyFootpath[] } | null = null;
  function colonyFootpaths(): ColonyFootpath[] {
    if (!withColonies) return [];
    const plan = coloniesOf();
    if (!plan.plots.length) return [];
    const key = colonyGone.size + '|' + pads.length + '|' + gameRoads.length;
    if (footpaths && footpaths.key === key) return footpaths.paths;
    const landLine = 1.5 * Math.min(1, vs);
    const roads = roadsOf();
    const ok = (x: number, z: number): boolean => !roads.roadAt(x, z) && !colonyAt(x, z, 0.3) && !waterAt(x, z) && boundary.inside(x, z, 12) && heightAt(x, z) >= landLine + 0.2 && !gameRoadAt(x, z);
    footpaths = { key, paths: footpathPaths(roads.blocks(), ok) };
    return footpaths.paths;
  }
  function gameRoadAt(x: number, z: number): boolean { const r = gameRoads.length ? gameRoadNear(x, z) : null; return !!r && r.d <= r.half + ROAD_REACH; }
  function hasColonies(): boolean {
    if (!withColonies || roadsOf().style() === null) return false;
    return colonyPlan ? colonyPlan.plots.length > 0 : true;
  }
  let liveColonies: { key: string; plan: ColonyPlan } | null = null;
  /** The plan as it stands now: plots the game took away left out, heights read from heightAt (what is drawn). */
  function colonies(): ColonyPlan {
    const plan = coloniesOf();
    const key = colonyGone.size + '|' + pads.length + '|' + gameRoads.length;
    if (liveColonies && liveColonies.key === key) return liveColonies.plan;
    const plots = plan.plots.filter((p) => !colonyGone.has(p.id)).map((p) => ({ ...p, corners: p.corners.map((c) => ({ ...c })), facing: { ...p.facing }, gate: { ...p.gate }, entrance: { ...p.entrance, y: heightAt(p.entrance.x, p.entrance.z) } }));
    const kept = new Set(plots.map((p) => p.id));
    const gameAt = (x: number, z: number): boolean => {
      for (const d of pads) if (Math.abs(x - d.x) <= d.hx + d.margin && Math.abs(z - d.z) <= d.hz + d.margin) return true;
      const r = gameRoads.length ? gameRoadNear(x, z) : null;
      return !!r && r.d < r.half + ROAD_REACH;
    };
    const trees = plan.trees.filter((t) => !gameAt(t.x, t.z) && !(t.park && !colonyAt(t.x, t.z))).map((t) => ({ ...t, y: heightAt(t.x, t.z) }));
    const out: ColonyPlan = {
      density: plan.density, centre: { ...plan.centre }, skipped: { ...plan.skipped }, plots, trees,
      colonies: plan.colonies.map((c) => ({ ...c, centre: { ...c.centre }, blocks: c.blocks.slice(), plots: c.plots.filter((id) => kept.has(id)) })).filter((c) => c.plots.length > 0),
    };
    liveColonies = { key, plan: out };
    return out;
  }

  function heightAt(x: number, z: number): number {
    let t = naturalHeightAt(x, z);
    if (pondCount && !placingPonds) for (const p of pondsOf()) if (Math.abs(x - p.x) < p.radius * 1.35 && Math.abs(z - p.z) < p.radius * 1.35) t = pondHeight(p, x, z, t);
    if (lands.length) {
      const l = landAt(x, z);
      // Mountains rise from the land (higher towards the middle, ridged by noise), never out of the water.
      if (!joinedMountains) {
        if (l && l.land === 'mountain' && t > 2) t += l.w * (mountainLine * 1.6 * vs) * (0.65 + 0.35 * fieldNoise(x, z, seed + 37, 3, 220, 0));
      } else {
        // A joined mountain eases to its own edge (see JOINED LANDS); the drawn land's own rise counts as before.
        let mw = l && l.land === 'mountain' ? l.w : 0;
        const jw = joinedMountainWeight(x, z);
        if (jw > mw) mw = jw;
        if (mw > 0 && t > 2) t += mw * (mountainLine * 1.6 * vs) * (0.65 + 0.35 * fieldNoise(x, z, seed + 37, 3, 220, 0));
      }
    }
    // A colony plot's pad comes before the game's own levelled ground, so a place the game levels over a plot always wins.
    if (withColonies && !placingColonies) t = colonyHeight(x, z, t);
    const padIds = placeIds(padCells, padsEverywhere, x, z);
    const padCount = padIds ? padIds.length : pads.length;
    for (let k = 0; k < padCount; k++) {
      const p = pads[padIds ? padIds[k] : k];
      const d = Math.max(Math.abs(x - p.x) - p.hx, Math.abs(z - p.z) - p.hz);
      if (d >= p.margin) continue;
      const w = d <= 0 ? 1 : 1 - smoothstep(0, p.margin, d);
      t += (p.y - t) * w;
    }
    if (gameRoads.length) {
      const r = gameRoadNear(x, z);
      if (r && r.d < r.half + ROAD_REACH) { const w = r.d <= r.half + ROAD_VERGE ? 1 : 1 - smoothstep(r.half + ROAD_VERGE, r.half + ROAD_REACH, r.d); t += (r.y - t) * w; }
    }
    return t;
  }
  // 🧱 ONE GROUND, NEVER A HOLE (admin 2026-11-22, failedbr #2499: "maps me sabhi city/village ko ek plane me na bana kar
  // vertical layers me banaya ja raha hai"). heightAt adds every pad that can reach a point, and a pad whose place is not a
  // number is filed under "everywhere" — so ONE pad with a NaN in it made heightAt NaN at EVERY point of the map: no terrain
  // was drawn, the player fell into the sea, and every city already planned hung in the sky at its own height, a stack of
  // flat layers. A ground edit that is not finite is refused here, where it enters, and said; it never reaches heightAt.
  function finiteEdit(what: string, values: ReadonlyArray<unknown>): boolean {
    if (values.every((v) => typeof v === 'number' && Number.isFinite(v))) return true;
    console.error('[map] ' + what + ' was given a value that is not a number (' + values.map((v) => String(v)).join(', ') + '); it was not laid, so the ground stays whole.');
    return false;
  }
  function levelGround(x: number, z: number, halfX: number, halfZ: number, margin = 40, height?: number): number {
    if (!finiteEdit('levelGround', [x, z, halfX, halfZ, margin])) return Number.isFinite(x) && Number.isFinite(z) ? heightAt(x, z) : Number.NaN;
    let sum = 0, n = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { sum += naturalHeightAt(x + (i / 2) * halfX, z + (j / 2) * halfZ); n++; }
    // A given height joins this pad to a neighbour at the same level (a city that grows by another block of streets).
    const y = typeof height === 'number' && Number.isFinite(height) ? height : Math.max(1.5, sum / n);
    const pad = { x, z, hx: Math.max(1, halfX), hz: Math.max(1, halfZ), y, margin: Math.max(1, margin) };
    pads.push(pad);
    noteEdit(x - pad.hx - Math.max(pad.margin, 2), z - pad.hz - Math.max(pad.margin, 2), x + pad.hx + Math.max(pad.margin, 2), z + pad.hz + Math.max(pad.margin, 2));
    // Reaches as far as its margin eases (heightAt) or clearAt's 2 m, whichever is wider, and a metre more.
    const reach = Math.max(pad.margin, 2) + 1;
    indexPlace(padCells, padsEverywhere, pads.length - 1, x, z, pad.hx + reach, pad.hz + reach);
    colonyYield(x - pad.hx - pad.margin - 2, z - pad.hz - pad.margin - 2, x + pad.hx + pad.margin + 2, z + pad.hz + pad.margin + 2);
    return y;
  }
  function clearAt(x: number, z: number): boolean {
    const ids = placeIds(padCells, padsEverywhere, x, z);
    const count = ids ? ids.length : pads.length;
    for (let k = 0; k < count; k++) { const p = pads[ids ? ids[k] : k]; if (Math.abs(x - p.x) <= p.hx + 2 && Math.abs(z - p.z) <= p.hz + 2) return true; }
    if (gameRoads.length) { const r = gameRoadNear(x, z); if (r && r.d <= r.half + 4) return true; }
    // A colony plot is built on: nothing grows through a house.
    if (withColonies && colonyAt(x, z, 1)) return true;
    return false;
  }

  function surfaceAt(x: number, z: number): 'asphalt' | 'grass' | 'sand' | 'snow' | 'rock' | 'water' {
    if (waterAt(x, z) || heightAt(x, z) < 0) return 'water';
    if (withRoads && roadsOf().roadAt(x, z)) return 'asphalt';
    if (gameRoads.length) { const r = gameRoadNear(x, z); if (r && r.d <= r.half) return 'asphalt'; }
    switch (biomeAt(x, z)) {
      case 'ocean': return 'water';
      case 'beach': case 'desert': return 'sand';
      case 'snow': return 'snow';
      case 'mountain': return 'rock';
      default: return 'grass';
    }
  }

  function plantableAt(x: number, z: number, margin = 1): boolean {
    const m = Math.max(0, Math.min(20, Number.isFinite(margin) ? margin : 1));
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (waterAt(x, z) || heightAt(x, z) < 0 || clearAt(x, z)) return false;
    if (gameRoads.length) { const r = gameRoadNear(x, z); if (r && r.d <= r.half + m) return false; }
    if (withRoads) {
      const roads = roadsOf();
      if (roads.roadAt(x, z) || (m > 0 && (roads.roadAt(x + m, z) || roads.roadAt(x - m, z) || roads.roadAt(x, z + m) || roads.roadAt(x, z - m)))) return false;
    }
    const b = biomeAt(x, z);
    return b === 'grassland' || b === 'forest';
  }

  function drivableHeightAt(x: number, z: number): number {
    return roadsOf().drivableHeightAt(x, z, heightAt(x, z));
  }

  function waterAt(x: number, z: number): WaterHit | null {
    if (pondCount) {
      const p = pondAt(x, z);
      // A pond answers only where its water is over the ground (a pad laid over it later is dry land).
      if (p && heightAt(x, z) < p.level) return { kind: 'lake', surface: p.level, fx: 0, fz: 0, width: p.radius * 2 };
    }
    return withRivers ? rivers.waterAt(x, z) : null;
  }

  let bodiesWithPonds: { rivers: River[]; lakes: Lake[] } | null = null;
  function waterBodies(): { rivers: River[]; lakes: Lake[] } {
    const b = withRivers ? rivers.bodies() : { rivers: [], lakes: [] };
    if (!pondCount) return b;
    if (!bodiesWithPonds) bodiesWithPonds = { rivers: b.rivers, lakes: b.lakes.concat(pondsOf().map((p) => ({ id: 100000 + p.id, x: p.x, z: p.z, radius: p.radius, level: p.level }))) };
    return bodiesWithPonds;
  }

  function normalAt(x: number, z: number): { x: number; y: number; z: number } {
    const e = 2;
    const dx = heightAt(x + e, z) - heightAt(x - e, z);
    const dz = heightAt(x, z + e) - heightAt(x, z - e);
    const len = Math.hypot(dx, 2 * e, dz);
    return { x: -dx / len, y: (2 * e) / len, z: -dz / len };
  }

  function biomeAt(x: number, z: number): Biome {
    const h = heightAt(x, z) / vs;
    if (h < -1) return 'ocean';
    if (lands.length && h >= 0) {
      const l = landAt(x, z);
      if (l && l.w > 0.15) return l.land === 'mountain' && h > snowLine ? 'snow' : l.land;
    }
    if (edgeKind !== 'sea' && h >= 0) { const band = boundary.biomeAt(x, z); if (band) return band; }
    if (h < 3) return 'beach';
    const ix = stretched ? x * k : x; const iz = stretched ? z * k : z;
    const moisture = fieldNoise(ix, iz, seed + 4, 4, 9000 / biomeScale, period) - style.aridity;
    const temp = fieldNoise(ix, iz, seed + 5, 3, 16000 / biomeScale, period) - h / 2000 + style.warmth;
    if (h > snowLine || (temp < 0.22 && h > snowLine * 0.6)) return 'snow';
    // A COLD map (tundra) is white at sea level too: snow needs no mountain when the whole land is frozen. A neutral or warm map never gets here.
    if (style.warmth < 0 && temp < 0.2) return 'snow';
    if (h > mountainLine) return 'mountain';
    if (moisture < 0.4 && temp > 0.45) return 'desert';
    if (moisture > 0.55) return 'forest';
    return 'grassland';
  }

  function windAt(x: number, z: number, t: number): Wind {
    const a = fieldNoise(x / 6000 + t * 0.02, z / 6000 + t * 0.013, seed + 6, 2, 1, 0) * Math.PI * 4;
    const s = 2 + 7 * fieldNoise(x / 4000 - t * 0.017, z / 4000 + t * 0.011, seed + 7, 2, 1, 0);
    const gust = 1 + 0.35 * Math.sin(t * 1.7 + x * 0.01 + z * 0.007);
    const speed = s * gust;
    return { x: Math.cos(a) * speed, z: Math.sin(a) * speed, speed };
  }

  /** A 600 m strip, 60 m wide, flat along AND across (a plane neither climbs nor rolls), dry, and above 4 m everywhere. */
  function stripAt(x: number, z: number): boolean {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i <= 12; i++) {
      for (const dz of [-30, 0, 30]) {
        const hh = heightAt(x + i * 50, z + dz);
        if (waterAt(x + i * 50, z + dz)) return false;
        lo = Math.min(lo, hh);
        hi = Math.max(hi, hh);
      }
    }
    return lo > minLand && hi - lo < 4;
  }

  // "On land" means above the beach and below the peaks, in the game's metres: on a map stretched flat (vs < 1) the beach is lower, on a
  // map stretched tall (vs > 1) the peaks are higher. At the reference size these are exactly the 4 m and 140 m they always were.
  // How far from the origin a spawn may be sought on a loop map: 20 km at the reference size, in proportion on a bigger one (on a continent
  // 1000 km across the origin can be sea, and the nearest land is a long way off), and never beyond the map itself.
  const searchReach = Math.min(sizeMeters * 0.45, 20000 * Math.max(1, sizeMeters / 100000));
  const minLand = 4 * Math.min(1, vs);
  const maxLand = 140 * Math.max(1, vs);

  function spawnPoints(kind: SpawnKind, count = 1): Spawn[] {
    const rng = mulberry32(seed ^ kindSalt(kind));
    const searchR = mode === 'bounded' ? gameRadius * 0.9 : searchReach;
    const out: Spawn[] = [];
    if (withRoads && (kind === 'vehicle' || kind === 'plane')) {
      const home = roadsOf().home();
      if (kind === 'vehicle' && home.circuit) {
        // A racing game starts on the grid behind the start line, two abreast, facing the way the circuit runs.
        const road = home.roads[home.circuit.road];
        const n = road.points.length;
        for (let k = 0; k < count && k < 24; k++) {
          const i = (n - 3 - 3 * Math.floor(k / 2) + n * 4) % n;
          const a = road.points[i]; const b = road.points[(i + 1) % n];
          const heading = Math.atan2(b.z - a.z, b.x - a.x);
          const side = (k % 2 === 0 ? -1 : 1) * 3.2;
          const x = a.x - Math.sin(heading) * side; const z = a.z + Math.cos(heading) * side;
          out.push({ x, y: heightAt(x, z), z, heading });
        }
      }
      if (kind === 'plane') {
        // A runway is a strip of the ground cut flat for exactly this: planes start at its west end, facing east.
        for (const road of home.roads) {
          if (road.kind !== 'runway' || out.length >= count) continue;
          const a = road.points[4];
          out.push({ x: a.x, y: heightAt(a.x, a.z), z: a.z, heading: 0, strip: 800 });
        }
      }
      if (out.length >= count) return out;
    }
    for (let attempt = 0; attempt < 8000 && out.length < count; attempt++) {
      const ang = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * searchR;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      if (out.some((p) => Math.hypot(p.x - x, p.z - z) < 150)) continue;
      if (edgeKind !== 'sea' && !boundary.inside(x, z, 40)) continue; // never in the boundary's band
      const y = heightAt(x, z);
      const heading = rng() * Math.PI * 2;
      if (kind === 'boat') {
        if (y < -6 && heightAt(x + 30, z) < -4 && heightAt(x - 30, z) < -4) out.push({ x, y: 0, z, heading });
        continue;
      }
      if (y < minLand || y > maxLand) continue;
      if (waterAt(x, z)) continue; // never spawn in a river or a lake
      if (withColonies && colonyAt(x, z, 3)) continue; // never spawn inside a house's plot
      if (kind === 'plane') {
        if (stripAt(x, z)) out.push({ x, y, z, heading: 0, strip: 600 });
        continue;
      }
      // Ground spawns: the 12 m ring around the point must be within 2 m of it (which also bounds the slope under 10 degrees).
      let flat = true;
      for (let i = 0; i < 8 && flat; i++) {
        const px = x + Math.cos((i / 8) * Math.PI * 2) * 12;
        const pz = z + Math.sin((i / 8) * Math.PI * 2) * 12;
        if (Math.abs(heightAt(px, pz) - y) > 2) flat = false;
      }
      if (!flat) continue;
      if (kind === 'animal') {
        const b = biomeAt(x, z);
        if (b !== 'grassland' && b !== 'forest') continue;
      }
      out.push({ x, y, z, heading });
    }
    if (kind === 'plane' && out.length < count) {
      // The random search can miss a strip that exists, and a strip is rare on an island: look at every 100 m before giving up.
      const R = mode === 'bounded' ? gameRadius * 0.9 : Math.min(searchReach, 20000);
      for (let gx = -R; gx <= R && out.length < count; gx += 100) {
        for (let gz = -R; gz <= R && out.length < count; gz += 100) {
          if (out.some((p) => Math.hypot(p.x - gx, p.z - gz) < 150)) continue;
          if (edgeKind !== 'sea' && !boundary.inside(gx, gz, 40)) continue;
          const gy = heightAt(gx, gz);
          if (gy < minLand || gy > maxLand || !stripAt(gx, gz)) continue;
          out.push({ x: gx, y: gy, z: gz, heading: 0, strip: 600 });
        }
      }
    }
    return out;
  }

  return { seed, profile, mode, sizeMeters, seaLevel, heightScale: vs, nature: options.nature !== false, editCount: () => groundEdits.length, editsSince: (n: number) => groundEdits.slice(Math.max(0, Math.floor(Number(n) || 0))), heightAt, surfaceAt, plantableAt, roadNetwork: roadsOf, roadAt: (x, z) => roadsOf().roadAt(x, z), drivableHeightAt, levelGround, clearAt, setLand, openFieldAt, addRoad, gameRoadAt: (x: number, z: number) => { const r = gameRoadNear(x, z); return !!r && r.d <= r.half; }, homeRoads: () => roadsOf().home(), dunesAt, desertnessAt, baseHeightAt: baseHeight, waterAt, waterBodies, normalAt, biomeAt, windAt, spawnPoints, boundary, ponds: () => pondsOf().slice(), colonies, colonyAt, colonySolidAt, colonyFootpaths, hasColonies, planStep, planned };
}
`;

const COLLIDER = `// Athree map — heightfield data for a physics collider.
// Technique: sample the SAME height function the renderer draws, on a regular grid, so a vehicle drives on exactly what is on screen.

import type { AthreeWorld } from './world';

export interface HeightfieldData {
  /** Cells along each side (the grid has cells + 1 nodes per side). */
  cells: number;
  /** Heights of the (cells + 1) x (cells + 1) nodes, column-major: heights[col * (cells + 1) + row], col along x, row along z. */
  heights: Float32Array;
  /** Edge length in metres; node (col,row) sits at (x0 + col * size / cells, z0 + row * size / cells). */
  size: number;
  x0: number;
  z0: number;
  /** How many ground edits the world had when this was sampled (map.colliderStale compares). */
  edits?: number;
}

export function heightfieldFor(world: AthreeWorld, x0: number, z0: number, size: number, cells: number): HeightfieldData {
  const n = cells + 1;
  const heights = new Float32Array(n * n);
  for (let col = 0; col < n; col++) {
    for (let row = 0; row < n; row++) {
      heights[col * n + row] = world.heightAt(x0 + (col * size) / cells, z0 + (row * size) / cells);
    }
  }
  return { cells, heights, size, x0, z0, edits: world.editCount ? world.editCount() : 0 };
}
`;

const CHUNKS = `// Athree map — chunk streaming, levels of detail, skirts and a floating origin.
// Technique: the terrain is cut into square chunks around the camera; a chunk's grid resolution falls with its ring distance; each chunk has
// a downward skirt so neighbouring resolutions never show cracks; when the camera drifts far from the render origin the origin is re-based
// (floating origin), so 32-bit float vertex precision never degrades far from the start. Own implementation.

import { QUALITY, lodResolution, type AthreeQuality } from './config';
import { fieldNoise } from './noise';
import type { AthreeWorld, Biome } from './world';

// three.js is passed in by the caller (import * as THREE from 'three'); it is typed loosely here on purpose.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ThreeLike = any;

const SKIRT_DEPTH = 24;

const BIOME_COLOR: Record<Biome, [number, number, number]> = {
  ocean: [0.76, 0.7, 0.52],
  beach: [0.84, 0.78, 0.58],
  desert: [0.8, 0.66, 0.4],
  grassland: [0.36, 0.5, 0.2],
  forest: [0.17, 0.34, 0.14],
  mountain: [0.46, 0.43, 0.4],
  snow: [0.93, 0.95, 0.97],
};

/**
 * 🌿 THE GROUND IS NEVER ONE FLAT GREEN (admin 2026-11-23: "ghaas ke maidan simple green field ban rahe hai"). A land's colour is
 * varied by world-aligned noise: broad lush / dry patches, darker hollows, and on grass and forest a few patches of bare earth, so a
 * field reads as ground and not as a painted board even where the grass tufts have faded out. A pure function of the place, so two
 * chunks (and two levels of detail) agree along their shared edge. A world made with nature: false keeps the one colour per land.
 */
export function groundColor(world: AthreeWorld, x: number, z: number, biome: Biome): [number, number, number] {
  const c = BIOME_COLOR[biome];
  if ((world as { nature?: boolean }).nature === false || biome === 'ocean' || biome === 'snow') return c;
  const period = world.mode === 'loop' ? world.sizeMeters : 0;
  const broad = fieldNoise(x, z, world.seed + 21, 3, 90, period);
  const fine = fieldNoise(x, z, world.seed + 22, 2, 26, period);
  let r = c[0], g = c[1], b = c[2];
  if (biome === 'grassland' || biome === 'forest') {
    // Lush (deeper, greener) where broad is low; dry (yellow-olive) where it is high.
    const dry = Math.min(1, Math.max(0, (broad - 0.5) * 2.6));
    const lush = Math.min(1, Math.max(0, (0.5 - broad) * 2.6));
    const dryC = biome === 'grassland' ? [0.55, 0.53, 0.27] : [0.3, 0.36, 0.17];
    const lushC = biome === 'grassland' ? [0.27, 0.46, 0.15] : [0.12, 0.29, 0.11];
    r += (dryC[0] - r) * dry * 0.85 + (lushC[0] - r) * lush * 0.85;
    g += (dryC[1] - g) * dry * 0.85 + (lushC[1] - g) * lush * 0.85;
    b += (dryC[2] - b) * dry * 0.85 + (lushC[2] - b) * lush * 0.85;
    // Bare earth: a few soft patches where a third noise peaks.
    const soil = fieldNoise(x, z, world.seed + 23, 2, 34, period);
    const e = Math.min(1, Math.max(0, (soil - 0.68) * 5)) * (biome === 'grassland' ? 0.55 : 0.35);
    r += (0.43 - r) * e; g += (0.36 - g) * e; b += (0.24 - b) * e;
  }
  // Mottling at two scales: a few metres (clumps of darker and lighter grass under the tufts) and tens of metres.
  const mottle = fieldNoise(x, z, world.seed + 24, 2, 9, period);
  const shade = 0.82 + 0.2 * fine + 0.16 * mottle;
  return [Math.min(1, r * shade), Math.min(1, g * shade), Math.min(1, b * shade)];
}

/** One chunk's geometry in WORLD-ALIGNED local coordinates: x, z run 0..size from the chunk's corner; y is the true height. */
export function buildChunkGeometry(THREE: ThreeLike, world: AthreeWorld, cx: number, cz: number, size: number, res: number) {
  const x0 = cx * size;
  const z0 = cz * size;
  const n = res + 1;
  const total = n * n + 4 * n;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const put = (i: number, lx: number, lz: number, drop: number): void => {
    const wx = x0 + lx;
    const wz = z0 + lz;
    const y = world.heightAt(wx, wz);
    const nm = world.normalAt(wx, wz);
    const c = groundColor(world, wx, wz, world.biomeAt(wx, wz));
    pos[i * 3] = lx;
    pos[i * 3 + 1] = y - drop;
    pos[i * 3 + 2] = lz;
    nor[i * 3] = nm.x;
    nor[i * 3 + 1] = nm.y;
    nor[i * 3 + 2] = nm.z;
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];
  };
  for (let gx = 0; gx < n; gx++) for (let gz = 0; gz < n; gz++) put(gx * n + gz, (gx * size) / res, (gz * size) / res, 0);
  // Skirts: a lowered copy of each border node, in the order -z edge, +z edge, -x edge, +x edge.
  let s = n * n;
  const skirt: number[][] = [[], [], [], []];
  for (let k = 0; k < n; k++) { put(s, (k * size) / res, 0, SKIRT_DEPTH); skirt[0].push(s++); }
  for (let k = 0; k < n; k++) { put(s, (k * size) / res, size, SKIRT_DEPTH); skirt[1].push(s++); }
  for (let k = 0; k < n; k++) { put(s, 0, (k * size) / res, SKIRT_DEPTH); skirt[2].push(s++); }
  for (let k = 0; k < n; k++) { put(s, size, (k * size) / res, SKIRT_DEPTH); skirt[3].push(s++); }
  const idx: number[] = [];
  for (let gx = 0; gx < res; gx++) {
    for (let gz = 0; gz < res; gz++) {
      const a = gx * n + gz;
      const b = (gx + 1) * n + gz;
      const c = gx * n + gz + 1;
      const d = (gx + 1) * n + gz + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const edge = (border: number[], skirtRow: number[], flip: boolean): void => {
    for (let k = 0; k < res; k++) {
      const a = border[k];
      const b = border[k + 1];
      const c = skirtRow[k];
      const d = skirtRow[k + 1];
      if (flip) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  };
  const borderMinZ: number[] = [];
  const borderMaxZ: number[] = [];
  const borderMinX: number[] = [];
  const borderMaxX: number[] = [];
  for (let k = 0; k < n; k++) {
    borderMinZ.push(k * n);
    borderMaxZ.push(k * n + res);
    borderMinX.push(k);
    borderMaxX.push(res * n + k);
  }
  edge(borderMinZ, skirt[0], true);
  edge(borderMaxZ, skirt[1], false);
  edge(borderMinX, skirt[2], false);
  edge(borderMaxX, skirt[3], true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

export interface ChunkManager {
  /** Add this to the scene. Its position is the negative of the render origin. */
  readonly group: ThreeLike;
  /** The render origin in world metres: render position = world position - origin. */
  readonly origin: { x: number; z: number };
  /** Stream chunks around the camera (world metres). Returns the origin shift when it was re-based, else null. */
  update(cameraX: number, cameraZ: number): { dx: number; dz: number } | null;
  /**
   * The ground changed over this world rectangle (a late levelGround, setLand or addRoad): the loaded chunks it touches are
   * drawn again on the next updates, nearest first, within the tier's builds per update. A rectangle that is not finite
   * redraws every loaded chunk. Returns how many chunks were marked.
   */
  invalidate(x0: number, z0: number, x1: number, z1: number): number;
  loadedCount(): number;
  dispose(): void;
}

/** withSea draws the flat placeholder sea; the ocean (water.ts / ocean.ts) replaces it, so createAthreeMap turns it off. */
export function createChunkManager(THREE: ThreeLike, world: AthreeWorld, quality: AthreeQuality = 'mid', rebaseDistance = 3000, withSea = true): ChunkManager {
  const tier = QUALITY[quality];
  const size = tier.chunkSize;
  const group = new THREE.Group();
  // THE MAP IS THE GROUND, NEVER A THING STANDING ON IT (failedbr #2559-#2561): the game shell lifts every top-level scene
  // object whose origin is under the ground. This group sits at render (0, 0, 0) and holds the terrain, the sea, plants and
  // roads, so it was lifted to the height of the land at the render origin and every character, car and street below it
  // looked sunk under a green layer. ground = false: it is the ground, it is never grounded.
  group.userData.ground = false;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
  // Until the water phase, the sea is one flat plane that follows the camera.
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(size * (tier.viewRadius * 2 + 2), size * (tier.viewRadius * 2 + 2)),
    new THREE.MeshStandardMaterial({ color: 0x1d5f8a, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.88 }),
  );
  sea.rotation.x = -Math.PI / 2;
  if (withSea) group.add(sea);
  const origin = { x: 0, z: 0 };
  const loaded = new Map<string, { mesh: ThreeLike; ring: number }>();
  let lastCx = Infinity;
  let lastCz = Infinity;

  const place = (mesh: ThreeLike, cx: number, cz: number): void => {
    mesh.position.set(cx * size - origin.x, 0, cz * size - origin.z);
  };

  function update(cameraX: number, cameraZ: number): { dx: number; dz: number } | null {
    const ccx = Math.floor(cameraX / size);
    const ccz = Math.floor(cameraZ / size);
    let shift: { dx: number; dz: number } | null = null;
    if (Math.hypot(cameraX - origin.x, cameraZ - origin.z) > rebaseDistance) {
      const nx = ccx * size;
      const nz = ccz * size;
      shift = { dx: nx - origin.x, dz: nz - origin.z };
      origin.x = nx;
      origin.z = nz;
      for (const [key, entry] of loaded) {
        const [kx, kz] = key.split(',').map(Number);
        place(entry.mesh, kx, kz);
      }
    }
    sea.position.set(cameraX - origin.x, world.seaLevel, cameraZ - origin.z);
    if (ccx === lastCx && ccz === lastCz && loaded.size > 0 && !shift) return shift;
    lastCx = ccx;
    lastCz = ccz;
    // Drop what is out of range.
    for (const [key, entry] of loaded) {
      const [kx, kz] = key.split(',').map(Number);
      if (Math.max(Math.abs(kx - ccx), Math.abs(kz - ccz)) > tier.viewRadius) {
        group.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        loaded.delete(key);
      }
    }
    // Build what is missing, nearest first, a few per call.
    const wanted: Array<{ cx: number; cz: number; ring: number }> = [];
    for (let dx = -tier.viewRadius; dx <= tier.viewRadius; dx++) {
      for (let dz = -tier.viewRadius; dz <= tier.viewRadius; dz++) {
        wanted.push({ cx: ccx + dx, cz: ccz + dz, ring: Math.max(Math.abs(dx), Math.abs(dz)) });
      }
    }
    wanted.sort((a, b) => a.ring - b.ring);
    let built = 0;
    for (const w of wanted) {
      const key = w.cx + ',' + w.cz;
      const have = loaded.get(key);
      if (have && have.ring === w.ring) continue;
      if (built >= tier.maxBuildsPerUpdate) { lastCx = Infinity; break; } // finish on the next call
      if (have) { group.remove(have.mesh); have.mesh.geometry.dispose(); }
      const mesh = new THREE.Mesh(buildChunkGeometry(THREE, world, w.cx, w.cz, size, lodResolution(tier, w.ring)), material);
      place(mesh, w.cx, w.cz);
      group.add(mesh);
      loaded.set(key, { mesh, ring: w.ring });
      built++;
    }
    return shift;
  }

  function dispose(): void {
    for (const entry of loaded.values()) { group.remove(entry.mesh); entry.mesh.geometry.dispose(); }
    loaded.clear();
    material.dispose();
    sea.geometry.dispose();
    sea.material.dispose();
  }

  function invalidate(x0: number, z0: number, x1: number, z1: number): number {
    const all = !(Number.isFinite(x0) && Number.isFinite(z0) && Number.isFinite(x1) && Number.isFinite(z1));
    let marked = 0;
    for (const [key, entry] of loaded) {
      const [kx, kz] = key.split(',').map(Number);
      // A chunk covers [k * size, (k + 1) * size] on each axis (its skirts hang under its own border).
      if (!all && (kx * size > x1 || (kx + 1) * size < x0 || kz * size > z1 || (kz + 1) * size < z0)) continue;
      entry.ring = -1;                                                     // no wanted ring is -1: built again
      marked++;
    }
    if (marked > 0) lastCx = Infinity;                                     // the next update walks the list again
    return marked;
  }

  return { group, origin, update, invalidate, loadedCount: () => loaded.size, dispose };
}
`;

/**
 * What a game can choose, by the word a user would say. Each is drawn by its own file(s) and none needs another. The core always comes: terrain
 * (noise, config, world, collider, chunks), the rivers, dunes and roads DATA (so height, water, roads, surfaces and spawns work), and the index.
 */
export const ATHREE_OPTIONAL_MODULES: Record<string, { files: string[]; what: string }> = {
  sea: { files: ['water', 'ocean'], what: 'a real wave ocean with shore foam (without it the sea is one flat plane)' },
  plants: { files: ['vegetation', 'plants'], what: 'grass and trees that sway in the wind' },
  rivers: { files: ['riverwater'], what: 'rivers and lakes drawn with flowing water' },
  sky: { files: ['sky'], what: 'sun, moon, stars, clouds, day and night, weather, rain, fog and the scene lights' },
  roads: { files: ['roadmesh'], what: 'roads, the race circuit, runways, plazas and bridges drawn' },
  vehicles: { files: ['vehicles'], what: 'a sports car and a sports bike with their own driving physics' },
};

/** The modules every build gets. */
export const ATHREE_CORE_MODULES: readonly string[] = ['noise', 'config', 'world', 'collider', 'chunks', 'rivers', 'dunes', 'roads', 'boundary', 'movers', 'colonies', 'index'];

/** Every file this recipe can write. */
export const ATHREE_MAP_MODULES: readonly string[] = ['noise', 'config', 'world', 'collider', 'chunks', 'water', 'ocean', 'vegetation', 'plants', 'rivers', 'riverwater', 'dunes', 'sky', 'roads', 'roadmesh', 'vehicles', 'budget', 'boundary', 'movers', 'colonies', 'index'];

const SOURCES: Record<string, string> = {
  noise: NOISE, config: CONFIG, world: WORLD, collider: COLLIDER, chunks: CHUNKS, water: WATER, ocean: OCEAN, vegetation: VEGETATION, plants: PLANTS,
  rivers: RIVERS, riverwater: RIVERWATER, dunes: DUNES, sky: SKY, roads: ROADS, roadmesh: ROADMESH, vehicles: VEHICLES, budget: BUDGET, boundary: BOUNDARY, movers: MOVERS, colonies: COLONIES,
};

/** The optional modules named in a request: unknown names are reported back, never ignored silently. Undefined means all of them. */
export function chooseAthreeModules(include?: readonly string[]): { chosen: string[]; unknown: string[] } {
  const all = Object.keys(ATHREE_OPTIONAL_MODULES);
  if (include === undefined) return { chosen: all, unknown: [] };
  const wanted = new Set(include.map((m) => String(m).toLowerCase().trim()));
  return { chosen: all.filter((m) => wanted.has(m)), unknown: Array.from(wanted).filter((m) => !all.includes(m) && m !== 'all' && m !== '') };
}

/** The index of a build: the facade, written for exactly the modules chosen (a module that is not there has no member, no import and no option). */
export function athreeIndexSource(chosen: readonly string[], excludedModules: readonly string[] = []): string {
  const has = (m: string): boolean => chosen.includes(m);
  const everything = Object.keys(ATHREE_OPTIONAL_MODULES).every(has);
  const L: string[] = [];
  const add = (...lines: string[]): void => { L.push(...lines); };
  add(
    '// Athree map — the one API a game uses.',
    '// Technique: a thin facade over world + chunks + colliders and the modules the game chose, so racing, battle royale, flight and open-world code all talk to the same object.',
    '',
    "import { createAthreeWorld, type AthreeWorld, type AthreeWorldOptions } from './world';",
    "import { createChunkManager, type ChunkManager } from './chunks';",
    "import { heightfieldFor, type HeightfieldData } from './collider';",
    "import { MAP_OPTIONS, type AthreeQuality } from './config';",
    "import { createBoundaryWall, type BoundaryWall } from './boundary';",
    "import { createColonyMesh, type ColonyMesh } from './colonies';",
  );
  if (has('sea')) add("import { createOcean, type Ocean } from './ocean';");
  if (has('plants')) add("import { createVegetation, type Vegetation } from './plants';");
  if (has('rivers')) add("import { createRiverWater, type RiverWater } from './riverwater';");
  if (has('sky')) add("import { createSky, type Sky, type SkyOptions } from './sky';");
  if (has('roads')) add("import { createRoadMesh, type RoadMesh } from './roadmesh';");
  add(
    '',
    "export * from './world';",
    "export * from './config';",
    "export * from './noise';",
    "export { heightfieldFor, type HeightfieldData } from './collider';",
    "export { buildChunkGeometry, createChunkManager, type ChunkManager } from './chunks';",
    "export * from './rivers';",
    "export * from './dunes';",
    "export * from './roads';",
    "export * from './boundary';",
    "export * from './movers';",
    "export * from './colonies';",
  );
  if (has('sea')) add("export * from './water';", "export { createOcean, oceanVertexShader, oceanFragmentShader, crestReach, shoreCalm, type Ocean } from './ocean';");
  if (has('plants')) add("export * from './vegetation';", "export { createVegetation, plantVertexShader, plantFragmentShader, type Vegetation, type VegetationStats } from './plants';");
  if (has('rivers')) add("export { createRiverWater, riverVertexShader, riverFragmentShader, waterInRect, RIVER_TIERS, type RiverWater, type WaterArrays } from './riverwater';");
  if (has('sky')) add("export * from './sky';");
  if (has('roads')) add("export { createRoadMesh, roadsInRect, ROAD_TIERS, ROAD_KIND, roadVertexShader, roadFragmentShader, type RoadMesh, type RoadArrays } from './roadmesh';");
  if (has('vehicles')) add("export * from './vehicles';");
  if (everything) add("export * from './budget';");
  add('', 'export interface AthreeMap {', '  readonly world: AthreeWorld;', '  /** Terrain streaming; present when three.js was given. */', '  readonly chunks: ChunkManager | null;',
    "  /** The fort wall of a 'wall' boundary, drawn round the camera; null for any other edge or without three.js. */", '  readonly boundaryWall: BoundaryWall | null;',
    '  /** The colonies between the roads (houses, flats, shops, a school, temple, clinic, parks, trees), streamed round the camera; null without three.js or without colonies (MAP_OPTIONS density, or colonies: true). */',
    '  readonly colonyMesh: ColonyMesh | null;');
  if (has('sea')) add('  /** The sea: waves, shore foam, and what a boat floats on. Present when three.js was given. */', '  readonly ocean: Ocean | null;');
  if (has('plants')) add('  /** Grass and trees: wind-bent, streamed in tiles. Present when three.js was given (and vegetation was not switched off). */', '  readonly vegetation: Vegetation | null;');
  if (has('rivers')) add('  /** Rivers and lakes on screen, and what a boat on them floats on. Present when three.js was given. */', '  readonly riverWater: RiverWater | null;');
  if (has('sky')) add('  /** The sky: sun and moon, clouds, day and night, weather, rain, fog, lights. Present when three.js was given (and the sky was not switched off). */', '  readonly sky: Sky | null;');
  if (has('roads')) add('  /** Roads, the race circuit, runways, village plazas and bridges on screen. Present when three.js was given (and roads were not switched off). */', '  readonly roadMesh: RoadMesh | null;');
  add(
    '  /** Call every frame with the camera in WORLD metres and the time in seconds: streams terrain and moves what the game chose. Returns the origin shift when it re-based. */',
    '  update(cameraX: number, cameraZ: number, time: number, cameraY?: number): { dx: number; dz: number } | null;',
    '  /** Heightfield data for a physics collider over [x0, x0 + size] x [z0, z0 + size]. */',
    '  colliderFor(x0: number, z0: number, size: number, cells: number): HeightfieldData;',
    '  /**',
    '   * True when the ground under a heightfield made by colliderFor has changed since it was made (a levelGround, setLand or',
    '   * addRoad over it): make it again with colliderFor and swap the physics collider, so a car never drives on the old ground.',
    '   */',
    '  colliderStale(hf: HeightfieldData): boolean;',
    '  dispose(): void;',
    '}',
    '',
    'export interface AthreeMapOptions extends AthreeWorldOptions {',
    '  quality?: AthreeQuality;',
    '  /**',
    '   * LATE GROUND EDITS (default false: off). true: a levelGround, setLand or addRoad made AFTER the first update() redraws the',
    '   * terrain chunks and plants it touches on the next updates (a few per update, nearest first). false keeps the old contract:',
    '   * ground edits belong before the first update(), and what is drawn is never redrawn.',
    '   */',
    '  lateEdits?: boolean;',
    '  /**',
    '   * ⏱️ PLANNING IN SLICES (default true). While the town (roads, ponds, colonies) is not planned yet, update() spends about',
    '   * planSliceMs (default PLAN_SLICE_MS, 4 ms) planning it and draws nothing else that frame, so a big town never freezes the first frame.',
    '   * Read map.world.planned() to know when it is done (hold the player until then). false: the first ground lookup plans it all at once.',
    '   */',
    '  slicedPlanning?: boolean;',
    '  planSliceMs?: number;',
  );
  if (has('plants')) add('  /** Set false to leave grass and trees out (a flat racing circuit that wants every triangle for the road). Default true. */', '  vegetation?: boolean;');
  if (has('sky')) add('  /** Set false to leave the sky out (you bring your own sky and lights). Default true. */', '  sky?: boolean;', '  /** Time of day, weather, day length and lights for the sky. */', '  skyOptions?: SkyOptions;');
  add(
    "  // import * as THREE from 'three' — omit it to use the world (height, biome, wind, spawn) without drawing.",
    '  // eslint-disable-next-line @typescript-eslint/no-explicit-any',
    '  three?: any;',
    '}',
    '',
    'export function createAthreeMap(options: AthreeMapOptions = {}): AthreeMap {',
    excludedModules.some(m => m === 'roads' || m === 'rivers')
      ? '  const world = createAthreeWorld({ ...MAP_OPTIONS, ...options' + (excludedModules.includes('roads') ? ', roads: false' : '') + (excludedModules.includes('rivers') ? ', rivers: false' : '') + ' });'
      : '  const world = createAthreeWorld({ ...MAP_OPTIONS, ...options });',
    "  const quality = options.quality ?? 'mid';",
    // Ordinary sea-module omission retains the legacy flat plane; an explicit sea exclusion suppresses it.
    `  const chunks = options.three ? createChunkManager(options.three, world, quality, 3000, ${has('sea') || excludedModules.includes('sea') ? 'false' : 'true'}) : null;`,
    "  const boundaryWall = options.three && world.boundary.kind === 'wall' ? createBoundaryWall(options.three, world.boundary, (x, z) => world.heightAt(x, z)) : null;",
    '  if (chunks && boundaryWall) chunks.group.add(boundaryWall.group);',
    // Asked WITHOUT planning the colonies (the plan is made in slices by update(), or by the first ground lookup).
    "  const colonyMesh = options.three && world.hasColonies && world.hasColonies() ? createColonyMesh(options.three, world, quality) : null;",
    '  if (chunks && colonyMesh) chunks.group.add(colonyMesh.group);',
  );
  if (has('sea')) add('  const ocean = options.three ? createOcean(options.three, world, quality) : null;', '  if (chunks && ocean) chunks.group.add(ocean.mesh);');
  if (has('plants')) add('  const vegetation = options.three && options.vegetation !== false ? createVegetation(options.three, world, quality) : null;', '  if (chunks && vegetation) chunks.group.add(vegetation.group);');
  if (has('rivers')) add('  const riverWater = options.three ? createRiverWater(options.three, world, quality) : null;', '  if (chunks && riverWater) chunks.group.add(riverWater.group);');
  if (has('sky')) add('  const sky = options.three && options.sky !== false ? createSky(options.three, world, quality, options.skyOptions) : null;', '  if (chunks && sky) chunks.group.add(sky.group);');
  if (has('roads')) add('  const roadMesh = options.three && options.roads !== false ? createRoadMesh(options.three, world, quality) : null;', '  if (chunks && roadMesh) chunks.group.add(roadMesh.group);');
  const lit = ['sea', 'plants', 'rivers', 'roads'].some(has); // modules that take their light from the sky
  if (has('sky') && lit) add('  const hex = (c: [number, number, number]): number => (Math.round(c[0] * 255) << 16) | (Math.round(c[1] * 255) << 8) | Math.round(c[2] * 255);');
  add('  const lateEdits = options.lateEdits === true;', '  let editsSeen = 0;', '  const slicedPlanning = options.slicedPlanning !== false;');
  add('  return {', '    world,', '    chunks,', '    boundaryWall,', '    colonyMesh,');
  if (has('sea')) add('    ocean,');
  if (has('plants')) add('    vegetation,');
  if (has('rivers')) add('    riverWater,');
  if (has('sky')) add('    sky,');
  if (has('roads')) add('    roadMesh,');
  add(
    '    update: (cameraX, cameraZ, time, cameraY = 0) => {',
    '      // ⏱️ The town is planned a slice a frame while the map loads (Q-3763); nothing that reads the ground is drawn until it is made.',
    '      if (slicedPlanning && world.planned && world.planStep && !world.planned()) { world.planStep(options.planSliceMs); return null; }',
    '      // A late ground edit redraws what it touched when the game asked for lateEdits. Without it the terrain is not redrawn,',
    '      // but a plant never stays on a new road, pad or water: the ones standing there are taken away (admin 2026-11-23).',
    '      if (world.editCount && world.editsSince) {',
    '        const n = world.editCount();',
    '        if (n > editsSeen) {',
    '          for (const e of world.editsSince(editsSeen)) {',
    '            if (lateEdits) chunks?.invalidate(e.x0, e.z0, e.x1, e.z1);',
  );
  if (has('plants')) add('            if (lateEdits) vegetation?.invalidate(e.x0, e.z0, e.x1, e.z1);', '            else vegetation?.prune(e.x0, e.z0, e.x1, e.z1);');
  add(
    '          }',
    '          editsSeen = n;',
    '        }',
    '      }',
    '      const shift = chunks ? chunks.update(cameraX, cameraZ) : null;',
    '      if (boundaryWall && chunks) boundaryWall.update(cameraX, cameraZ, chunks.origin);',
    '      if (colonyMesh && chunks) colonyMesh.update(cameraX, cameraZ, chunks.origin);',
  );
  if (has('sky')) {
    add('      if (sky && chunks) {', '        sky.update(cameraX, cameraZ, time, chunks.origin, cameraY);');
    if (lit) add('        // One sun for everything the game chose: they take their light from the sky.', '        const r = sky.reading();');
    if (has('plants')) add('        vegetation?.setLight(r.sun, hex(r.colors.sun), hex(r.colors.ambient));');
    if (has('sea')) add('        ocean?.setLight(r.sun, hex(r.colors.horizon));');
    if (has('rivers')) add('        riverWater?.setLight(r.sun, hex(r.colors.horizon));');
    if (has('roads')) add('        roadMesh?.setLight(r.sun, hex(r.colors.sun), hex(r.colors.ambient));');
    add('      }');
  } else add('      void cameraY;');
  if (!['sea', 'plants', 'rivers', 'sky'].some(has)) add('      void time;');
  if (has('sea')) add('      if (ocean && chunks) ocean.update(cameraX, cameraZ, time, chunks.origin);');
  if (has('plants')) add('      if (vegetation && chunks) vegetation.update(cameraX, cameraZ, time, chunks.origin);');
  if (has('rivers')) add('      if (riverWater && chunks) riverWater.update(cameraX, cameraZ, time, chunks.origin);');
  if (has('roads')) add('      if (roadMesh && chunks) roadMesh.update(cameraX, cameraZ, chunks.origin);');
  const disposers = ['chunks?.dispose();', 'boundaryWall?.dispose();', 'colonyMesh?.dispose();'];
  if (has('sea')) disposers.push('ocean?.dispose();');
  if (has('plants')) disposers.push('vegetation?.dispose();');
  if (has('rivers')) disposers.push('riverWater?.dispose();');
  if (has('sky')) disposers.push('sky?.dispose();');
  if (has('roads')) disposers.push('roadMesh?.dispose();');
  add('      return shift;', '    },', '    colliderFor: (x0, z0, size, cells) => heightfieldFor(world, x0, z0, size, cells),',
    '    colliderStale: (hf) => {',
    '      if (!world.editCount || !world.editsSince || typeof hf.edits !== \'number\' || world.editCount() <= hf.edits) return false;',
    '      return world.editsSince(hf.edits).some((e) => e.x0 <= hf.x0 + hf.size && e.x1 >= hf.x0 && e.z0 <= hf.z0 + hf.size && e.z1 >= hf.z0);',
    '    },', `    dispose: () => { ${disposers.join(' ')} },`, '  };', '}', '');
  return L.join('\n');
}

/** Every file of a build for the modules chosen. */
export function mapOptionsSource(choice?: MapChoice | null): string {
  const o = choice ? mapOptionsFor(choice) : null;
  const body = o ? JSON.stringify({ mode: o.mode, sizeMeters: o.sizeMeters, style: o.style }, null, 2) : '{}';
  return '\n/** ' + (choice ? describeMap(choice).replace(/\*\//g, '') : 'The default world (a 100 km loop).') + ' */\nexport const MAP_OPTIONS: MapOptions = ' + body + ';\n';
}

export function athreeFiles(chosen: readonly string[], excludedModules: readonly string[] = [], choice?: MapChoice | null): Record<string, string> {
  const files: Record<string, string> = {};
  const names = new Set<string>(ATHREE_CORE_MODULES.filter((m) => m !== 'index'));
  for (const m of chosen) for (const f of ATHREE_OPTIONAL_MODULES[m].files) names.add(f);
  if (Object.keys(ATHREE_OPTIONAL_MODULES).every((m) => chosen.includes(m))) names.add('budget');
  for (const name of ATHREE_MAP_MODULES) if (names.has(name)) files[`${DIR}/${name}.ts`] = SOURCES[name];
  files[`${DIR}/config.ts`] = SOURCES.config + mapOptionsSource(choice);
  files[`${DIR}/index.ts`] = athreeIndexSource(chosen, excludedModules);
  return files;
}

const RULE_CORE = 'Rules: positions you give THREE are WORLD metres minus `map.chunks.origin` (the floating origin re-bases past 3 km; update() returns the shift when it does — move your own objects by it). The terrain is OFF in the build unless the Athree map is switched on. The world is always there: terrain, biomes, wind, spawns, heightfield colliders, desert dunes (heightAt includes them; map.world.dunesAt and desertnessAt say where; about a third of a desert is a flat hardpan; dunes stop 20 m before water), rivers and lakes as DATA (map.world.waterBodies() lists every river path with its width and water level and every lake; map.world.waterAt(x, z) tells whether a place is in a river or a lake; the terrain is carved so the bed is real; rivers always end in the sea, a lake or another river; the water level only goes down along a river; nothing grows or spawns in the water; pass rivers: false for a world without them), roads as DATA (map.world.homeRoads() gives the villages, highways and, for the racing profile, the closed banked race circuit with checkpoints, and runways; spawnPoints with kind vehicle grids the cars behind the circuit start line and with kind plane starts planes on a runway; highways never climb more than 7 percent, cross every river on a bridge deck 3.5 m above the water and never enter a lake or the sea; the ground is cut and filled to the road, so heightAt IS the road surface; a bridge deck is NOT in heightAt: use map.world.drivableHeightAt; on a map over 20 km roads are made region by region (12.5 km) as you travel; EVERY map under 20 km (an island under 6 km), and any map up to 25 km given roadStyle, has ONE connected planned town network instead: roadStyle grid (default: smart-city blocks, a highway ring and a highway through), highway, organic (old-town lanes), hill (winding) or straight; highways 4 to 6 lanes, main roads, colony streets and lanes, junction pads, roundabouts and zebra crossings; map.world.roadNetwork().blocks() gives the land enclosed by roads (polygons on the road centre lines, each side with its road half-width: build colonies inside, inset by it), .graph() the junctions and roads, and .route(from, to) a driving path in the LEFT lane (India) at road height; pass roads: false for a world without them) and map.world.surfaceAt (what a wheel runs on).';
const RULE_EDGE = "EDGE, WATER AND GROUND (boundary.ts, movers.ts): a BOUNDED world takes boundary 'sea' (default) | 'mountains' | 'canyon' | 'forest-river' | 'dunes' | 'wall' (in MAP_OPTIONS or createAthreeMap) — natural terrain at the edge, map.world.boundary (inside, clampInside, cueAt and cueText for a hint near the edge, ceiling), and a drawn fort wall for 'wall'; a loop world has no edge. water: { ponds: n } carves ponds (talab) with ghat steps on flat ground (map.world.ponds(); each is a lake in waterBodies and answers waterAt); the sea floor is a beach to 2 m then a shelf to water.seaMaxDepth (default 50 m). THE HARD GUARANTEE is createMoverGuard(map.world).hold(obj, worldPos, kind) every frame for every mover you move (person, bot, animal, car, bike, boat, aircraft): it holds it inside the edge and under the ceiling, out of water too deep for it (waterDepthAt / moverRule: a person wades, swims, and needs a boat in deep water; a car fords to 0.4 m and no deeper; a boat needs 0.6 m) and puts anything found under the ground back at its last safe point. The open-world kit already does this for the player, its car and every bounded character. Honest limits: the guard moves a body back, it does not path-find; the fort wall and the trees have no physics collider; dunes are climbable sand, only the guard stops a walker there; a river reaching the edge is buried under it.";
const RULE_BY_MODULE: Record<string, string> = {
  sea: 'SEA: a real wave ocean (Gerstner waves shaded and displaced on the GPU, shore foam, depth colour) and map.ocean.floatAt for boats. Do not add your own water plane: the ocean is already in map.chunks.group.',
  plants: 'PLANTS: grass, trees, bushes and stones (map.vegetation: broadleaf, conifer and palm trees with leaves that flutter, grass that sways with the shared wind, bushes and stones scattered in clumps, placed by biome and slope, streamed in tiles, three levels of budget per quality tier; the ground colour is patchy — lush, dry, bare earth — never one flat green; an open grass field holds a few lone trees). Never on a road, levelled ground (a city, a venue), water or where the player starts. Trees, bushes and stones are visual only: they have no collider yet, so a car drives through them (treesInRect / propsInRect(world, x0, z0, x1, z1, cell) give their positions if you need to keep clear of them); pass nature: false for the plain look (one colour per land, no bushes or stones, no tree in an open field) and vegetation: false to leave plants out; call map.vegetation.setLight(sunDirection, sunColor, ambientColor) to match your scene light. Do not scatter your own grass or trees over the map; a flower bed or bush you must add goes only where map.world.plantableAt(x, z) is true (never on a road, a city street or water).',
  rivers: 'RIVERS: map.riverWater draws the rivers and lakes with a flowing-water shader and gives boats floatAt; they are visible out to a few hundred metres to about a kilometre depending on the quality tier (beyond that the terrain mesh is too coarse to hold a river bed). Do not draw your own rivers or lakes.',
  sky: 'SKY: map.sky gives the sun and moon by time of day, stars, clouds carried by the shared wind, day and night, weather clear/cloudy/rain/storm/fog easing from one to the next, rain streaks, lightning, fog, and its own sun and sky lights; map.sky.applyTo(scene) puts the fog and background on your scene; pass skyOptions {hours, weather, dayLength, auto, lights}; sky: false if you bring your own. The sky takes over the scene lights: do not add your own sun or hemisphere light unless you pass skyOptions {lights: false}. Do not draw your own sky.',
  roads: 'ROADS DRAWN: map.roadMesh draws asphalt with lane markings, kerbs, a start line, runway markings, plazas, junction pads, roundabout islands, zebra crossings, bridge decks, rails and piers. Do not draw your own roads.',
  vehicles: 'VEHICLES: createVehicle(THREE, map.world, {kind: car or bike, color, quality}) gives a lofted sports car or bike with four or two wheels that spin and steer, brake lights, headlights (setLights) and its own driving physics: engine that fades with speed, braking limited by the surface, steering that narrows with speed, a grip limit, a handbrake slide, pitch and roll from the ground, flight off a crest, water measured by depth (it fords shallow water slowly, stalls deeper and SINKS past 1.2 m — vehicle.state.sunk — never driving on the sea bed; a bridge deck is dry); you call vehicle.update(dt, {throttle -1..1, steer -1..1, brake 0..1, handbrake}, map.chunks.origin) every frame and read vehicle.state (speed, slip, position). Vehicles do not collide with trees or other vehicles yet.',
};
const RULE_COLONIES = "COLONIES (colonies.ts): when MAP_OPTIONS has a density ('sparse' village, 'normal', 'dense' city — the map planner sets it) or colonies: true, every block of the planned road network is filled with plots that face its roads: shops, a market, offices and towers on main roads and highways (a bazaar near the centre), homes on colony streets and lanes (tall flats with black roof water tanks near the town centre, houses and havelis with compound walls and gates at the edge), and in EVERY colony a park, a school, a temple, a clinic and a playground (a hospital in the central one); trees line the footpaths and fill the parks. Each plot is levelled with cut and fill INTO heightAt (no flat city at y = 0); nothing is in water, on a road, on steep ground or outside the boundary. map.world.colonies() is the data (plots with kind, zone, corners, pad height y, the road faced, gate and entrance; colonies; trees; what was skipped and why); map.world.colonyAt(x, z) says whether a place is inside a plot; map.colonyMesh draws them (one merged mesh per 160 m tile, streamed nearest first inside the tier's triangle cap: COLONY_TIERS; colonyMesh.stats()). Do NOT also put a separate flat city on the planned network; level your own place with levelGround and the plots under it give way. WALLS: every drawn tile near the camera carries an invisible wall mesh marked solid for the game kit's collision (COLONY_COLLIDER_KEY), so the player, a driven car and kit characters are stopped by houses, compound walls (the gate stays open), temples and tree trunks; colonyMesh.colliders() lists them for your own physics, colonyColliderBoxes(tile, detail) gives the same walls as boxes (a Rapier cuboid each), and map.world.colonySolidAt(x, z, radius) answers for a mover you position by hand or a nav grid (createNavGrid({ blocked: (x, z) => map.world.colonySolidAt(x, z, 0.4) })). LIFE: map.world.colonyFootpaths() gives the walking lines of the footpaths (never on a road, in a plot or in water); the open-world starter (play/openWorld.ts) already puts the game kit's own traffic on the planned roads (createRoadTraffic: left lane, one vehicle per junction) and its own people on the footpaths (createPathPeople), near the player inside the device's actor share — never animate them by hand. LOADING: the town (rivers, roads, ponds, colonies) is planned a few ms per frame by map.update() (map.world.planned() says when it is done; nothing that reads the ground is drawn before); reading heightAt earlier plans the rest at once, with the same result.";
const NOT_BUILT = 'NOT built yet — do not draw them by hand: animals, birds and people (the colonies\' people and traffic come from the open-world starter, above), sand ripple textures and heat haze; buildings come only from the colonies (above) or the game kit\'s own city and houses. A plane to fly comes from the game kit (createAircraft / flyAircraft in three/flight.ts).';

function exampleSource(chosen: readonly string[]): string {
  const has = (m: string): boolean => chosen.includes(m);
  const L: string[] = [];
  L.push("import * as THREE from 'three';");
  L.push(`import { createAthreeMap${has('vehicles') ? ', createVehicle' : ''} } from './game/athree';`);
  L.push('', 'const scene = new THREE.Scene();', 'const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.5, 6000);');
  L.push(`const map = createAthreeMap({ seed: 7, profile: 'racing', quality: 'mid', three: THREE });`, 'scene.add(map.chunks!.group);');
  L.push("const spawn = map.world.spawnPoints('vehicle')[0]; // a flat, dry, safe place (on the circuit grid in a racing world)");
  if (has('vehicles')) L.push("const car = createVehicle(THREE, map.world, { kind: 'car', color: 0xc8102e, quality: 'mid' }); // or kind: 'bike'; starts at the spawn point", 'scene.add(car.group);');
  L.push('let time = 0;', '', 'export function frame(dt: number): void {', '  time += dt;');
  L.push('  const shift = map.update(spawn.x, spawn.z, time); // every frame: streams terrain and moves what you chose; builds a few chunks per call');
  L.push("  // When `shift` is not null the render origin moved: subtract it from your own objects' positions.");
  L.push('  const y = map.world.heightAt(spawn.x, spawn.z); // the same height the terrain is drawn at');
  L.push('  const wind = map.world.windAt(spawn.x, spawn.z, time); // one wind field for the sea state, the grass, the leaves and the clouds');
  const voids = ['shift', 'wind', 'hf'];
  if (has('sea')) { L.push('  const boat = map.ocean!.floatAt(spawn.x, spawn.z, time); // the sea surface a boat floats on: y and a unit normal'); voids.push('boat'); }
  if (has('plants')) { L.push('  const plants = map.vegetation!.stats(); // trees, tufts, triangles and draw calls drawn right now'); voids.push('plants'); }
  if (has('rivers')) { L.push('  const river = map.riverWater!.floatAt(spawn.x, spawn.z); // null on dry land; on a river or lake: the water level and flow direction'); voids.push('river'); }
  if (has('sky')) {
    L.push("  map.sky!.setTimeOfDay(17.5); map.sky!.setWeather('rain'); // sun, moon, stars, clouds, fog, rain and the scene lights, all driven by the sky");
    L.push('  const sound = map.sky!.ambience(spawn.x, spawn.z); // levels 0 to 1 (wind, rain, thunder, night, waves, birds) for YOUR audio'); voids.push('sound');
  }
  L.push('  const road = map.world.roadAt(spawn.x, spawn.z); // null off the road; on it: which road, how far along, the surface height, whether on a bridge');
  L.push('  const driveY = map.world.drivableHeightAt(spawn.x, spawn.z); // what a vehicle drives on: the bridge deck on a bridge, the ground elsewhere');
  voids.push('road', 'driveY');
  if (has('vehicles')) L.push('  car.update(dt, { throttle: 1, steer: 0, brake: 0, handbrake: false }, map.chunks!.origin); // YOUR input: a sports car with its own driving physics');
  L.push('  const hf = map.colliderFor(0, 0, 256, 64); // heights for a physics heightfield collider');
  L.push('  camera.position.set(spawn.x - map.chunks!.origin.x, y + 6, spawn.z - map.chunks!.origin.z);');
  L.push(`  ${voids.map((v) => 'void ' + v + ';').join(' ')}`, '}');
  return L.join('\n');
}

export function generateAthreeMap(include?: string[], choiceOrExclusions?: MapChoice | null | readonly string[], exclusions: readonly string[] = []): AthreeMapResult {
  const excludedModules: readonly string[] = Array.isArray(choiceOrExclusions) ? choiceOrExclusions : exclusions;
  const choice = Array.isArray(choiceOrExclusions) ? null : choiceOrExclusions as MapChoice | null | undefined;
  const { chosen: requested, unknown } = chooseAthreeModules(include);
  const chosen = requested.filter(m => !excludedModules.includes(m));
  const files = athreeFiles(chosen, excludedModules, choice);
  const left = Object.keys(ATHREE_OPTIONAL_MODULES).filter((m) => !chosen.includes(m));
  const what = chosen.map((m) => ATHREE_OPTIONAL_MODULES[m].what);
  return {
    files,
    dependencies: [{ name: 'three', version: '0.180.0' }],
    instructions:
      (choice ? `THE MAP CHOSEN FOR THIS GAME: ${describeMap(choice)}. Recorded in MAP_OPTIONS; retain it unless explicitly changing the map.\n` : '') +
      `Added the Athree map (${Object.keys(files).length} files under ${DIR}). It is the world to stand on: seeded terrain that streams in around the camera, a 100 km seamless loop or a bounded island, shared height/biome/wind/spawn functions, desert dunes, rivers, roads and heightfield data for physics` + (what.length ? `, and the modules you chose: ${what.join('; ')}` : '') + '.\n' +
      (left.length ? `Modules NOT in this build (ask for them, and add them, if the game needs them): ${left.map((m) => m + ' (' + ATHREE_OPTIONAL_MODULES[m].what + ')').join('; ')}.\n` : '') +
      (unknown.length ? `Unknown module names ignored: ${unknown.join(', ')}. The names are: ${Object.keys(ATHREE_OPTIONAL_MODULES).join(', ')}.\n` : '') +
      '```ts\n' + exampleSource(chosen) + '\n```\n' +
      (excludedModules.includes('sea') ? 'Sea visuals, including the fallback water plane, are disabled. Terrain still retains sea-level biome data; this is not a certified dry-land-only world. ' : '') +
      (excludedModules.some(m => m === 'roads' || m === 'rivers') ? 'Explicit request exclusions: ' + excludedModules.filter(m => m === 'roads' || m === 'rivers').join(', ') + ' are disabled in world data as well as rendering; do not re-enable them. ' : '') + RULE_CORE + ' ' + RULE_EDGE + ' ' + RULE_COLONIES + ' ' + chosen.map((m) => RULE_BY_MODULE[m]).join(' ') + (chosen.includes('sky') ? '' : ' No sky is in this build, so bring your own lights (a DirectionalLight for the sun and a HemisphereLight) and your own background colour.') + ' ' + NOT_BUILT,
  };
}
