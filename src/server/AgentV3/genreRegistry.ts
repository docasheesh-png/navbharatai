/**
 * 🗂️ ONE GENRE SPEC AND ONE GENRE REGISTRY (game-maker plan P1b, owner-approved 2026-12-04).
 *
 * WHY: the genre logic is spread over several readers — the scope contract (gameIntent.buildGameContract: genre, view,
 * camera), the map reader (athreeMapIntent.mapProfileFor), the kit's 3D reader (gameKitSeed.gameKitWants3D) and the on-foot
 * reader (gameKitSeed.openWorldOnFoot). Each answers its own question, and nothing put the answers side by side. Rhythm,
 * idle, horror, voxel, RTS, archery and hide-and-seek read as genre "unknown", and FPS / TPS and the sports had no name.
 *
 * WHAT: `buildGenreSpec(prompt)` asks every reader ONCE and merges the answers into ONE spec: the contract's genre, a
 * finer FAMILY (fps, tps, rhythm, idle, horror, voxel, rts, sports-football, sports-cricket, sports-basketball, archery,
 * hide-seek …), the view the KIT actually draws (its own 3D reader), the map profile, on foot or not, and the kit plan.
 * `GENRE_REGISTRY` is ONE table: family → what the platform has for it today (starter, rules kit, playtest adapter,
 * default touch controls, asset subjects) and what it still lacks.
 *
 * READ-ONLY BY DESIGN: nothing in the build path calls this yet, and it changes no reader's answer. It is the foundation
 * the genre starters (P3) and the genre playtest (P2) plug into. PURE — no I/O, no model call.
 */
import { HORROR_WORDS } from './horrorWords';
import { PHYSICS_SANDBOX_WORDS } from './physicsSandboxWords';
import {
  asksForBattleRoyale,
  buildGameContract,
  type GameCamera,
  type GameGenre,
  type GameScopeContract,
} from './gameIntent';
import { gameKitPlan, gameKitWants3D, openWorldOnFoot, turnIsGame, type GameKitRecipe } from './gameKitSeed';
import { mapProfileFor } from '../lib/athreeMap/athreeMapIntent';
import { namesGameTitleOfKind } from '../lib/wellKnownGameTitles';
import type { MapProfile } from '../lib/athreeMap/athreeMapLibrary';
import { withoutDeclinedSentences } from '../lib/RequirementGapAnalyzer';

/** A finer name than the contract's genre: the games the contract reads as "unknown", plus FPS/TPS and the sports. */
export type GenreFamily =
  | GameGenre
  | 'fps' | 'tps' | 'battle-royale'
  | 'rhythm' | 'idle' | 'horror' | 'voxel' | 'rts' | 'tower-defense'
  | 'sports-football' | 'sports-cricket' | 'sports-basketball'
  | 'physics-sandbox'
  | 'archery' | 'hide-seek';

export type StarterId = 'racing-road' | 'lane-runner' | 'open-world' | 'platformer-2d' | 'zombie-waves' | 'football-3d' | 'basketball-3d' | 'puzzle-pack' | 'rhythm' | 'idle' | 'physics-sandbox' | 'horror' | 'cricket-3d' | 'quiz' | 'fighting' | 'tower-defense' | 'board-table' | 'custom';
export type RulesKitId = 'india-games-pack' | 'fighting' | 'tower-defense';
/** The same names as gameDesignDocument's PlaytestAdapter (kept here so the registry imports no design-doc code). */
export type RegistryPlaytestAdapter = 'canvas-2d' | 'three-3d' | 'dom' | 'board' | 'puzzle' | 'racing' | 'shooter' | 'fighting';

export interface GenreRegistryRow {
  family: GenreFamily;
  /** The ready, playable starter the platform lays down for this family today, or null when it has none yet. */
  starter: StarterId | null;
  /** The rules kit the platform lays down for this family today, or null. */
  rulesKit: RulesKitId | null;
  playtestAdapter: RegistryPlaytestAdapter;
  defaultControls: readonly string[];
  assetSubjects: readonly string[];
  /** What a playable starter for this family still needs (for the P3 starter PRs). Empty when a starter exists. */
  missing: string;
}

const row = (r: GenreRegistryRow): GenreRegistryRow => r;

/** ONE table: every family has its own row (a test locks it); the lookup's last-resort fallback is the `unknown` row. */
export const GENRE_REGISTRY: readonly GenreRegistryRow[] = [
  row({ family: 'racing', starter: 'racing-road', rulesKit: null, playtestAdapter: 'racing', defaultControls: ['steering', 'accelerator', 'brake'], assetSubjects: ['car', 'road'], missing: '' }),
  row({ family: 'runner', starter: 'lane-runner', rulesKit: null, playtestAdapter: 'three-3d', defaultControls: ['lane-change', 'jump', 'slide'], assetSubjects: ['runner', 'obstacle', 'coin'], missing: 'the lane runner is laid only when the kit draws the runner in 3D; a 2D runner starter for the flat dino runner' }),
  row({ family: 'rpg', starter: 'open-world', rulesKit: null, playtestAdapter: 'three-3d', defaultControls: ['joystick', 'action'], assetSubjects: ['character', 'house', 'tree'], missing: 'the open-world starter is laid only on a big map played on foot (spec.plan says)' }),
  row({ family: 'battle-royale', starter: 'open-world', rulesKit: null, playtestAdapter: 'shooter', defaultControls: ['joystick', 'aim', 'fire'], assetSubjects: ['soldier', 'parachute'], missing: 'the royale loop (drop plane, bots, shrinking zone) is behind a flag that is off' }),
  row({ family: 'shooter', starter: 'zombie-waves', rulesKit: null, playtestAdapter: 'shooter', defaultControls: ['joystick', 'aim', 'fire', 'reload'], assetSubjects: ['soldier', 'gun'], missing: 'a 2D shooter starter (the zombie-wave arena is 3D, laid with the shell only for a request drawn in 3D)' }),
  row({ family: 'fps', starter: 'zombie-waves', rulesKit: null, playtestAdapter: 'shooter', defaultControls: ['joystick', 'look', 'fire', 'aim'], assetSubjects: ['gun', 'enemy'], missing: 'a 2D shooter starter (the zombie-wave arena is 3D, laid with the shell only for a request drawn in 3D)' }),
  row({ family: 'tps', starter: 'zombie-waves', rulesKit: null, playtestAdapter: 'shooter', defaultControls: ['joystick', 'look', 'fire', 'aim'], assetSubjects: ['soldier', 'gun', 'cover'], missing: 'a 2D shooter starter (the zombie-wave arena is 3D, laid with the shell only for a request drawn in 3D)' }),
  row({ family: 'fighting', starter: 'fighting', rulesKit: 'fighting', playtestAdapter: 'fighting', defaultControls: ['direction', 'attack', 'block'], assetSubjects: ['fighter', 'stage'], missing: '' }),
  row({ family: 'tower-defense', starter: 'tower-defense', rulesKit: 'tower-defense', playtestAdapter: 'canvas-2d', defaultControls: ['tap-place', 'start-wave'], assetSubjects: ['tower', 'enemy', 'path'], missing: '' }),
  row({ family: 'rts', starter: null, rulesKit: null, playtestAdapter: 'canvas-2d', defaultControls: ['select', 'move-order', 'build'], assetSubjects: ['base', 'unit'], missing: 'unit selection, orders, build menu, production, simple AI' }),
  row({ family: 'strategy', starter: null, rulesKit: null, playtestAdapter: 'canvas-2d', defaultControls: ['tap'], assetSubjects: [], missing: 'a strategy starter' }),
  row({ family: 'board', starter: 'board-table', rulesKit: 'india-games-pack', playtestAdapter: 'board', defaultControls: ['tap'], assetSubjects: ['board'], missing: '' }),
  row({ family: 'card', starter: 'board-table', rulesKit: 'india-games-pack', playtestAdapter: 'board', defaultControls: ['tap'], assetSubjects: ['cards'], missing: '' }),
  row({ family: 'sports', starter: null, rulesKit: null, playtestAdapter: 'canvas-2d', defaultControls: ['direction', 'action'], assetSubjects: ['ball'], missing: 'a sports starter' }),
  row({ family: 'sports-cricket', starter: 'cricket-3d', rulesKit: 'india-games-pack', playtestAdapter: 'canvas-2d', defaultControls: ['direction', 'shot-timing'], assetSubjects: ['bat', 'ball', 'stumps'], missing: '' }),
  row({ family: 'sports-football', starter: 'football-3d', rulesKit: 'india-games-pack', playtestAdapter: 'canvas-2d', defaultControls: ['joystick', 'pass', 'shoot'], assetSubjects: ['football', 'goal', 'player'], missing: '' }),
  row({ family: 'sports-basketball', starter: 'basketball-3d', rulesKit: null, playtestAdapter: 'canvas-2d', defaultControls: ['direction', 'shoot'], assetSubjects: ['basketball', 'hoop'], missing: '' }),
  row({ family: 'puzzle', starter: 'puzzle-pack', rulesKit: null, playtestAdapter: 'puzzle', defaultControls: ['tap', 'swipe'], assetSubjects: [], missing: 'other puzzles (word, jigsaw, crossword) have no starter; match-3 already gets the India games pack' }),
  row({ family: 'quiz', starter: 'quiz', rulesKit: null, playtestAdapter: 'dom', defaultControls: ['tap'], assetSubjects: [], missing: '' }),
  row({ family: 'snake', starter: 'puzzle-pack', rulesKit: null, playtestAdapter: 'canvas-2d', defaultControls: ['direction'], assetSubjects: ['snake'], missing: '' }),
  row({ family: 'arcade', starter: 'puzzle-pack', rulesKit: null, playtestAdapter: 'canvas-2d', defaultControls: ['action'], assetSubjects: [], missing: 'other arcade games (not flappy / breakout) have no starter' }),
  row({ family: 'platformer', starter: 'platformer-2d', rulesKit: null, playtestAdapter: 'canvas-2d', defaultControls: ['direction', 'jump'], assetSubjects: ['hero', 'platform'], missing: '' }),
  row({ family: 'simulator', starter: null, rulesKit: null, playtestAdapter: 'three-3d', defaultControls: ['accelerator', 'brake'], assetSubjects: ['bus', 'train', 'plane'], missing: 'driving / train / flight simulators; models (Q-3488)' }),
  row({ family: 'rhythm', starter: 'rhythm', rulesKit: null, playtestAdapter: 'canvas-2d', defaultControls: ['lanes'], assetSubjects: ['note'], missing: '' }),
  row({ family: 'idle', starter: 'idle', rulesKit: null, playtestAdapter: 'dom', defaultControls: ['tap', 'upgrade'], assetSubjects: ['shop'], missing: '' }),
  row({ family: 'horror', starter: 'horror', rulesKit: null, playtestAdapter: 'three-3d', defaultControls: ['joystick', 'look', 'interact'], assetSubjects: ['dark-house', 'ghost'], missing: 'lighting / fog, stealth detection, scripted scares' }),
  row({ family: 'voxel', starter: null, rulesKit: null, playtestAdapter: 'three-3d', defaultControls: ['joystick', 'look', 'place', 'break'], assetSubjects: ['block'], missing: 'a chunked block world with place / break (Q-3485)' }),
  row({ family: 'archery', starter: null, rulesKit: null, playtestAdapter: 'canvas-2d', defaultControls: ['aim', 'draw', 'release'], assetSubjects: ['bow', 'arrow', 'target'], missing: 'aim, draw and arrow flight' }),
  row({ family: 'hide-seek', starter: null, rulesKit: null, playtestAdapter: 'three-3d', defaultControls: ['joystick', 'action'], assetSubjects: ['child', 'hiding-spot'], missing: 'seeker AI and hiding spots' }),
  row({ family: 'physics-sandbox', starter: 'physics-sandbox', rulesKit: null, playtestAdapter: 'three-3d', defaultControls: ['tap', 'tool-pick'], assetSubjects: ['crate', 'ball'], missing: '' }),
  row({ family: 'unknown', starter: 'custom', rulesKit: null, playtestAdapter: 'canvas-2d', defaultControls: ['action'], assetSubjects: [], missing: '' }),
];

const BY_FAMILY = new Map<GenreFamily, GenreRegistryRow>(GENRE_REGISTRY.map((r) => [r.family, r]));

/** The registry row for a family; a family with no row of its own uses `unknown`. PURE. */
export function genreRegistryRow(family: GenreFamily): GenreRegistryRow {
  return BY_FAMILY.get(family) ?? BY_FAMILY.get('unknown')!;
}

// Families the contract's genre list does not have. Read only when the contract says "unknown", so a request that the
// contract already names (a shooter, a puzzle) can never be renamed here.
const UNKNOWN_FAMILIES: ReadonlyArray<[GenreFamily, RegExp]> = [
  ['rhythm', /\brhythm\b|\bmusic\s+game\b|\btap\s+to\s+the\s+beat\b|\bpiano\s+tiles\b|रिदम|संगीत\s*(?:वाला\s*)?(?:गेम|खेल)/i],
  ['idle', /\bidle\b|\btycoon\b|\bclicker\b|\bincremental\s+game\b|आइडल|टाइकून/i],
  ['horror', HORROR_WORDS],
  // A Minecraft-style request is read by the ONE title catalogue (namesGameTitleOfKind 'sandbox'), never a private spelling.
  ['voxel', /\bvoxel\b|\bblock\s*(?:building|placing|world)\b/i],
  ['archery', /\barchery\b|\bbow\s*(?:and|&)\s*arrow\b|तीरंदाजी|तीरंदाज़ी/i],
  ['physics-sandbox', PHYSICS_SANDBOX_WORDS],
  ['hide-seek', /\bhide\s*(?:and|&|n)\s*seek\b|लुका[\s-]*छिपी|छुपन[\s-]*छुपाई/i],
];
const RTS = /\brts\b|\breal[\s-]?time\s+strategy\b/i;
const TOWER_DEFENSE = /\btower\s*defen[cs]e\b/i;
const FOOTBALL = /\b(?:football|soccer)\b|फुटबॉल|फ़ुटबॉल/i;
const CRICKET = /\bcricket\b|क्रिकेट/i;
const BASKETBALL = /\bbasketball\b|बास्केटबॉल/i;
const FIRST_PERSON = /\bfirst[\s-]?person\b|\bfps\b/i;
const THIRD_PERSON = /\bthird[\s-]?person\b|\btps\b/i;

/**
 * The finer family of a request. The contract's genre is kept unless a finer name applies:
 *   • a royale → battle-royale; a shooter from the first- / third-person view → fps / tps;
 *   • sports → sports-football / sports-cricket / sports-basketball; strategy → tower-defense / rts;
 *   • unknown → rhythm / idle / horror / voxel / archery / hide-seek when the words say so.
 * PURE.
 */
export function genreFamilyFor(prompt: string, contract: Pick<GameScopeContract, 'genre' | 'camera'>): GenreFamily {
  const text = withoutDeclinedSentences(String(prompt ?? ''));
  const g = contract.genre;
  if (asksForBattleRoyale(text)) return 'battle-royale';
  if (g === 'shooter') {
    if (FIRST_PERSON.test(text) || contract.camera === 'first-person') return 'fps';
    if (THIRD_PERSON.test(text)) return 'tps';
    return 'shooter';
  }
  if (g === 'sports') {
    if (CRICKET.test(text)) return 'sports-cricket';
    if (FOOTBALL.test(text)) return 'sports-football';
    if (BASKETBALL.test(text)) return 'sports-basketball';
    return 'sports';
  }
  if (g === 'strategy') {
    if (TOWER_DEFENSE.test(text)) return 'tower-defense';
    if (RTS.test(text)) return 'rts';
    return 'strategy';
  }
  // Only a GAME gets a new family from these words: "scary movie streaming website" or "idle animation for my website" is not
  // a horror or idle GAME (review finding, P1b).
  // Hindi / Devanagari sport names the contract's English sports list does not know ("फुटबॉल गेम") — owner t420u follow-up b.
  if (g === 'unknown' && turnIsGame(text)) {
    if (CRICKET.test(text)) return 'sports-cricket';
    if (FOOTBALL.test(text)) return 'sports-football';
    if (BASKETBALL.test(text)) return 'sports-basketball';
  }
  if (g === 'unknown' && turnIsGame(text)) {
    for (const [family, re] of UNKNOWN_FAMILIES) if (re.test(text)) return family;
    if (namesGameTitleOfKind(text, 'sandbox')) return 'voxel';
  }
  return g;
}

export interface GenreSpec {
  /** The request is a game (the kit's own reading). */
  isGame: boolean;
  /** The scope contract's genre, unchanged. */
  genre: GameGenre;
  /** The finer family (see genreFamilyFor). */
  family: GenreFamily;
  /** The view the CONTRACT names. */
  contractDimension: '2d' | '3d' | 'unspecified';
  /** The view the KIT draws: its own 3D reader (gameKitWants3D), which decides what is laid down. */
  drawnIn3D: boolean;
  camera: GameCamera;
  mapProfile: MapProfile | null;
  onFoot: boolean;
  /** Exactly what the kit seed lays down (gameKitPlan) — the spec reports it, it never decides it. */
  plan: GameKitRecipe[];
  registry: GenreRegistryRow;
}

/** ONE spec per request, merging the contract, the map reader, the kit's 3D reader and the on-foot reader. PURE. */
export function buildGenreSpec(prompt: string | null | undefined, framework: string | null = 'vite-react'): GenreSpec {
  const text = String(prompt ?? '');
  const contract = buildGameContract(text);
  const family = genreFamilyFor(text, contract);
  let mapProfile: MapProfile | null = null;
  try { mapProfile = mapProfileFor(text); } catch { mapProfile = null; }
  return {
    isGame: turnIsGame(text),
    genre: contract.genre,
    family,
    contractDimension: contract.dimension,
    drawnIn3D: gameKitWants3D(text),
    camera: contract.camera ?? 'unspecified',
    mapProfile,
    onFoot: openWorldOnFoot(text),
    plan: gameKitPlan(text, framework),
    registry: genreRegistryRow(family),
  };
}
