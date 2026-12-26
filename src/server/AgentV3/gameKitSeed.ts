import { librarySubjectOf } from './characterSwap';
import { requestOwnWords } from './gameIntentReader';
// THE GAME KIT IS LAID DOWN BY THE PLATFORM, NOT LEFT TO THE MODEL'S CHOICE.
//
// 🔴 ADMIN REPORT 2026-10-11, build 46e2d74b ("Create an racing game for Nokia c 2-01", Weak tier). Admin,
// verbatim: *"ek bahut dangerous issue … racing game me car ulti chal rahi hai"* — the player's car showed
// its HEADLIGHTS to the player, and pressing LEFT turned it RIGHT, "on every game built now".
//
// Both symptoms were one defect: the camera sat on the side the car's nose points to, and seen face-on the
// driver's left is the screen's right. The kit already had the correct path — `CameraRig.follow`,
// `ctx.follow`, `driveVehicle`, fixed 2026-10-05 — and this build never touched it: the full builder never
// called run_recipe and hand-wrote its own engine under src/lib/game/ (meta.ts, objects.ts, controls.ts,
// scene.ts…). Every protection that lives in the kit — the camera behind the vehicle, the steering signs,
// the non-zero starting speed, the fixed-timestep loop, the best score — is invisible to a game that
// bypasses it.
//
// 🔑 THE CLASS: a capability the platform ALREADY KNOWS a build needs was left to the weakest component's
// optional tool call. The route classified the request as a game (`analyzeRequirementGaps` → 'game') and
// used that fact for exactly one thing — skipping the fast lane, on the premise that "the full builder
// runs the game recipes" (FAST_LANE_SKIPPED_GAME). Nothing ever made that premise true, and nothing
// checked it afterwards. Whether a game got the kit depended on which model answered and how it read a
// 93,000-character prompt.
//
// 🧬 THE FIX: the platform runs the recipes itself, deterministically, before the first model call — the
// same way the golden scaffold is pre-seeded (routes/agentv3.ts) — and then tells the builder the kit is
// on disk and to build only the game on it. The model's choice is no longer on the path.
//
//   • WHICH RECIPES (`gameKitPlan`, PURE). Every game gets the runtime (loop, input, events, meta), the
//     effects layer and the melody layer. The 3D layer and the playable shell are added ONLY when the
//     request itself says the game is drawn in 3D (`gameKitWants3D`): it says "3D", or it is a racing,
//     driving, vehicle, open-world or village game. A board, card, puzzle or quiz game (the route's flat
//     list, `wantsSceneObjects`) never gets three.js (candy autopsy 7da1cdca: a match-3 got 24 unused 3D
//     files and `three` installed), and neither does a game the request leaves open — "rock paper
//     scissors", "flappy bird", "hangman" — whose builder adds the 3D recipes itself only if it needs them.
//     A game without the 3D layer gets the SOUND half of the effects layer only (`gameKitRecipeInput`):
//     the particle system is three.js, so the whole layer would install `three` into a 2D game.
//     ⚠️ CORRECTED 2026-10-11, in verification of this change: this note first said the three non-3D recipes "add no
//     dependency" (the effects layer adds `three` and `@types/three`), and the plan first took 3D from
//     `wantsSceneObjects` alone, which calls EVERY game that is not on the flat list a scene — so a
//     guess-the-number or rock-paper-scissors game was laid down with three.js and the 3D shell and told
//     "This is a 3D game". The flat list still always wins; 3D now needs a positive word.
//   • WHERE. Only for the stack the recipes are written and measured for: the React + Vite project.
//     A plain HTML site has no compiler to run them (autopsy f496c75b) and the shell is a React component,
//     so every other framework gets [] and keeps today's behaviour — the builder runs the recipes itself.
//   • HOW. The route runs each recipe through `ToolDispatcher.dispatch({ name: 'run_recipe' })`, so file
//     writing (never over an existing file), the missing-layer adder and the dependency install are
//     byte-for-byte what a model's own call does. Nothing here writes a file.
//   • WHEN NOT. Never on an edit, an import, a project-mode module, a pasted page, a golden-scaffold build,
//     or a workspace holding anything but our untouched starter — a user's files are never written over.
//     Kill switch: AGENTV3_GAME_KIT_SEED=off.
//
// PURE — no I/O. The route supplies the outcomes; this module plans the run and words the handoff.

import type { PuzzleStarterId } from '../lib/GamePuzzlePackStarter';
import { policeRequestFrom } from '../lib/GamePoliceFeature';
import { onlineMultiplayerWanted, ROOMS_HANDOFF } from '../lib/GameRoomsGenerator';
import { realGraphicsWanted } from '../lib/GameRealismGenerator';
import { enemyRequestFrom } from '../lib/GameEnemiesFeature';
import { ENDLESS_RACE_COURSE_RULE } from './endlessRaceCourse';
import { GAME_COLLISION_RULE } from './gameCollisionRule';
import { hardConstraintLines } from '../lib/megaRoadmap';
import { gameCombatFrom, gameRuleData, gameRulesFrom, wantsCombatKit } from './gameRules';
import { asksForBattleRoyale, bigWorldWantsThreeD, buildGameContract, gameContractBlock, gameScopeContractEnabled, MOVING_2D_GENRES, namedGameReference, namesTitleDrawnIn3D, type GameScopeContract } from './gameIntent';
import { analyzeGameRequirements, gameDesignBlock } from './gameDesignDocument';
import { largeWorldIntent } from './largeWorldIntent';
import { MAX_PLACES, OLD_MAX_PLACES } from './worldGrow';
import { GAME_SHELL_MODULES } from '../lib/GameShellGenerator';
import { GAME_STARTERS } from '../lib/gameStarters';
import { wantsSwimming, citizensWanted, runOverWanted, cinematicsWanted, openBuildingsWanted } from '../lib/GameOpenWorldGenerator';
import { genreKitsFor } from '../lib/GameGenreKitsGenerator';
import { boardTableModeFor } from '../lib/GameBoardTableStarter';
import { compileGameBlueprint } from '../lib/GameBlueprint';
import { athreeMapIntent, mapProfileFor } from '../lib/athreeMap/athreeMapIntent';
import { namesGameTitleOfKind, namesGtaTitle } from '../lib/wellKnownGameTitles';
import { athreeMapEnabled } from '../lib/athreeMap/athreeMapLibrary';
import { kitTypeContract, KIT_CONTRACT_BUDGET, KIT_CONTRACT_FILES } from '../lib/kitTypeContract';
import { namedNonSmartphone } from './deviceTarget';
import { analyzeRequirementGaps } from '../lib/RequirementGapAnalyzer';
import { gameLanguageForRequest, gameLanguageHandoff } from './gameLanguage';
import { wantsSceneObjects, heroObjectContract, namesFlatGame } from '../lib/heroObjectSpec';
import { namesPhysicsSandbox } from './physicsSandboxWords';
import { namesHorror } from './horrorWords';
import { namesTrainSim } from './trainSimWords';
import { namesBusDriving } from './drivingSimWords';
import { namesFlightSim } from './flightSimWords';
import { namesVoxel } from './voxelWords';
import { namesRts } from './rtsWords';
import { world2dIntent } from './world2dIntent';
import { ACTION_VISIBLE_RULE } from './actionVisibility';
import { PLACES_LINE_PREFIX, placesLine, worldRegionsFor, worldSettingFrom, worldSettingRule } from './worldSetting';

/** The recipes the seed may run, in the order the architect prompt lists them (runtime first, shell last). */
export type GameKitRecipe = 'generate_game_runtime' | 'generate_game_3d' | 'generate_game_vfx' | 'generate_melody' | 'generate_game_shell' | 'generate_world_2d' | 'generate_game_systems'
  | 'generate_game_2d' | 'generate_board_games' | 'generate_genre_kits' | 'generate_athree_map' | 'generate_open_world';

// 2D games that MOVE a body on screen get the 2D kit (sprites, platformer physics, camera, tilemap, particles): MOVING_2D_GENRES,
// in gameIntent beside the big-world rule that reads it.
/** Cricket is in the India games pack's rules engines, in English or Hindi. */
/** A match-3 request in its usual words (it reads as genre 'puzzle'). */
const MATCH3 = /\bmatch[-\s]?(?:3|three)\b|\bcandy\s*crush\b|\bbejewell?ed\b|\b(?:gems?|jewels?|candies|candy|tiles?)\b[^.!?\n]{0,40}\bmatch(?:ing)?\b|\bmatch(?:ing)?\b[^.!?\n]{0,40}\b(?:gems?|jewels?|candies|candy|tiles?)\b/i;
// Roman-Hindi spellings of क्रिकेट: kriket, kiriket, crickat, criccket.
const CRICKET = /\bcricket\b|\b(?:k|c)ri+c*ket\b|\bkiriket\b|\bcric+kat\b|क्रिकेट/i;
/** The puzzle-pack games, by the words people use for them (English and Hindi). */
const PUZZLE_WORDS: ReadonlyArray<[PuzzleStarterId, RegExp]> = [
  ['sudoku', /\bsudoku\b|सुडोकू/i],
  ['2048', /\b2048\b/],
  ['tetris', /\btetris\b|टेट्रिस/i],
  ['snake', /\bsnake\b|\bsa+n+p\b|साँप|सांप/i],
  ['flappy', /\bflappy\b|फ्लैपी|फ़्लैपी/i],
  ['breakout', /\bbreakout\b|\bbrick[\s-]?breaker\b/i],
];
const SNAKE_LADDER = /\bsnake\s*(?:and|&|n)?\s*ladders?\b|\bsa+n+p\s*(?:aur\s*|or\s*|and\s*|&\s*)?(?:seedhi|sidhi|seerhi|sirhi)\b|साँप\s*(?:और\s*)?सीढ़ी|सांप\s*सीढ़ी/i;
// Puzzles the pack does not hold: a plain "puzzle game" for one of them must not be handed sudoku, 2048 and tetris.
const OTHER_PUZZLE = /\b(?:word|jigsaw|crosswords?|sliding|memory|water[\s-]?sort|hidden[\s-]?object|escape[\s-]?room|maze|logic|nonogram|picross|trivia|quiz)\b[^.!?\n]{0,20}\bpuzzles?\b|\bpuzzles?\b[^.!?\n]{0,20}\b(?:words?|jigsaw|crossword)\b|\b(?:crosswords?|jigsaw|nonogram|picross|minesweeper)\b/i;
const BOARD_OR_MATCH3 = /\b(?:ludo|chess|carrom|monopoly|board\s*game)\b/i;

/**
 * Which puzzle-pack games a request gets with the runtime. [] when it is not a game, is drawn in 3D, is a match-3 or a
 * board game, or names none of the pack (and is not a plain puzzle request). PURE.
 */
export function puzzleStartersFor(request: string | null | undefined): PuzzleStarterId[] {
  const text = String(request ?? '');
  if (!text.trim()) return [];
  try {
    if (!turnIsGame(text) || gameKitWants3D(text) || MATCH3.test(text) || BOARD_OR_MATCH3.test(text) || OTHER_PUZZLE.test(text)) return [];
    const genre = buildGameContract(text).genre;
    const named = PUZZLE_WORDS.filter(([id, re]) => re.test(text) && !(id === 'snake' && SNAKE_LADDER.test(text))).map(([id]) => id);
    if (named.length) return named;
    if (genre === 'puzzle') return ['sudoku', '2048', 'tetris'];
    return [];
  } catch { return []; }
}

const FOOTBALL = /\b(?:football|soccer|f[ou]+tb[oa]l)\b|फुटबॉल|फ़ुटबॉल/i;
const BASKETBALL = /\bbasketball\b|बास्केटबॉल/i;
/**
 * Does the request want the India games pack's SPORTS rules? Cricket and football are the two sports the pack has rules for
 * (cricket.ts, football.ts). P1a (2026-12-04): football never got them — the flat branch only knew cricket, and the 3D branch
 * never laid the pack at all, so "3d football game banao, goal karo" and "3d cricket game banao" had no rules. The Hindi
 * spellings (क्रिकेट, फुटबॉल) read as genre unknown, so the sport is read from its own words, not from the genre. A quiz
 * about a sport ("football quiz game") is a quiz and gets no sports rules. PURE.
 */
function sportsRulesWanted(text: string): boolean {
  if (!(CRICKET.test(text) || FOOTBALL.test(text))) return false;
  try { return buildGameContract(text).genre !== 'quiz'; } catch { return true; }
}

/** `AGENTV3_GAME_KIT_SEED=off` restores the pre-2026-10-11 behaviour exactly (the model decides). */
export function gameKitSeedEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_GAME_KIT_SEED ?? '').trim().toLowerCase() !== 'off';
}

/**
 * The stacks the kit is written for. `undefined` is the default scaffold (vite-react), exactly as
 * `frameworkScaffoldHint` reads it. Everything else — the static site, Vue, Svelte, Next and the
 * server-only templates — keeps the builder-driven path, because a recipe whose output does not compile
 * there is a broken app laid down by us.
 */
const KIT_FRAMEWORKS: ReadonlySet<string> = new Set(['vite-react']);

export function gameKitFrameworkSupported(framework: string | null | undefined): boolean {
  return KIT_FRAMEWORKS.has(String(framework ?? 'vite-react').trim() || 'vite-react');
}

/**
 * Which recipes the platform runs for this request, in order. [] when it is not a game, when the stack
 * cannot run the kit, or when nothing should be seeded. PURE.
 *
 * The domain is read here as well as at the route's gate, from the same classifier, so the plan can never
 * seed a to-do app even if a caller forgets the gate.
 */
/**
 * 🎮 THE COMBAT LAYER IS LAID DOWN WHEN THE GAME HAS A FIGHT IN IT (admin 2026-11-24: "enemy add karo, jisko kill karne se
 * score bade, par navbharatai yeh nahi kar pata"). `generate_game_systems` (health with invulnerable frames, death that fires
 * once, enemy AI, projectiles, weapons) existed and was only a line in the system prompt, so a weak builder hand-wrote a
 * fragile fight or none. A shooter, a fighting game, or a request that names enemies, health or a kill rule gets it. PURE.
 */
function combatKit(text: string): GameKitRecipe[] {
  try {
    const c = buildGameContract(text);
    return wantsCombatKit(text, c.genre, c.requiredFeatures) ? ['generate_game_systems'] : [];
  } catch { return []; }
}

/**
 * 🥊 THE GENRE'S RULES ARE LAID DOWN TOO (game-maker audit 2026-11-26): a fighting or a tower-defense game had no kit at all,
 * so its rules were written from memory. genreKitsFor (GameGenreKitsGenerator.ts) is the one reader. PURE.
 */
function genreKit(text: string): GameKitRecipe[] {
  try { return genreKitsFor(text, buildGameContract(text).genre).length ? ['generate_genre_kits'] : []; } catch { return []; }
}

export function gameKitPlan(prompt: string | null | undefined, framework?: string | null): GameKitRecipe[] {
  const text = String(prompt ?? '');
  if (!text.trim() || !gameKitFrameworkSupported(framework)) return [];
  if (!turnIsGame(text)) return [];
  if (gameKitWants3D(text)) {
    // 🗺️ THE BIG MAP IS LAID DOWN BY THE PLATFORM TOO (failedbr #2478, 2026-11-20 — admin: "pubg/free fire/bgmi game … ek
    // bahut bada map bane … library me already maps hai, par use nahi kiye gaye"). The Athree map was only a line in the
    // system prompt ("run_recipe generate_athree_map"), so a weak builder never ran it and drew a 30×30 grid with five cubes;
    // a 2D game's big world was already seeded (generate_world_2d). The same reader the recipe itself uses decides, so the
    // seed can never lay a map under a game the recipe would refuse; it runs right after the 3D layer that installs three.js.
    // 🧱 A PHYSICS SANDBOX IS NOT AN OPEN WORLD (game-maker plan P5, E5 #12): the word "sandbox" reads as an open world to the
    // map reader, so "physics sandbox game" was handed a big map and the on-foot starter beside it. A physics sandbox is a
    // small walled yard of props; it gets no map and no on-foot starter.
    const physicsSandbox = physicsSandboxWanted(text);
    // 🧟 A ZOMBIE-WAVE ARENA IS NOT AN OPEN WORLD (CI of the keyword-gap PR #4689, coverage benchmark): once a zombie word made
    // the game 3D, "zombie survival game" also got the big map and the on-foot open-world starter beside the walled zombie
    // arena. The arena is a small walled space; it gets no map unless the user asked for a big / open world.
    const zombieArena = zombieArenaFromZombieWord(text);
    // 🕯️ A HORROR HOUSE IS NOT AN OPEN WORLD (game-maker plan P5, E5 #11): "horror survival game" read as a big map with the
    // on-foot starter beside the house. A horror request that gets the horror starter gets no map and no on-foot starter.
    // A horror request that asks for a big / open world in the user's own words keeps the big map, like the zombie arena.
    const horrorHouse = horrorStarterWanted(text) && !largeWorldIntent(requestOwnWords(text)).wants;
    // 🚆 A TRAIN SIMULATOR IS A LINE, NOT AN OPEN WORLD (game-maker plan P5, E5 #8): a train simulator request that gets the
    // train starter gets no big map, unless the user asked for a big / open world in their own words.
    const trainLine = trainSimWanted(text) && !largeWorldIntent(requestOwnWords(text)).wants;
    // ✈️ A FLIGHT SIMULATOR HAS ITS OWN RUNWAY (game-maker plan P5, E5 #8): a flight simulator request that gets the flight
    // starter gets no big map, unless the user asked for a big / open world in their own words.
    const flightRunway = flightSimWanted(text) && !largeWorldIntent(requestOwnWords(text)).wants;
    // 🧱 A VOXEL SANDBOX IS ITS OWN BLOCK WORLD (game-maker plan P5, E5 #9): no big map beside it unless the user asked for one.
    const voxelWorld = voxelWanted(text) && !voxelBigWorldWish(text);
    // ⚔️ AN RTS IS ITS OWN BATTLEFIELD (game-maker plan P5, E5 #10): no big map beside it unless the user asked for one.
    const rtsField = rtsWanted(text) && !largeWorldIntent(requestOwnWords(text)).wants;
    const map: GameKitRecipe[] = !horrorHouse && !trainLine && !flightRunway && !voxelWorld && !rtsField && !physicsSandbox && !zombieArena && athreeMapEnabled() && athreeMapIntent({ prompt: text, seedKey: 'seed-plan' }).use ? ['generate_athree_map'] : [];
    // 🧍 AND THE PLAYER IS PUT ON IT (failedbr #2485, 2026-11-21 — "map aya hi nahi, bas ek character … hawa me move kar raha
    // hai"). The map and the shell were laid side by side with nothing joining them, and the join was left to the builder.
    // A game played on foot on the big map gets the open-world starter after the shell: a player standing on the map,
    // mounted in src/App.tsx, playable before the first model call. A race or a flight has its own vehicle to stand on.
    const onFoot: GameKitRecipe[] = map.length && openWorldOnFoot(text) ? ['generate_open_world'] : [];
    // 🦹 A CITY YOU WALK THROUGH HAS A FIGHT IN IT (admin 2026-11-25, problem 4 — "intention, not words"): a GTA-style world gets the
    // combat layer whether or not the request said "enemy" or "police" (wantsCombatKit only read those words, and a GTA title
    // implies none), unless the user asked for a peaceful game. openWorldHasAFight decides; streetDanger.ts is what it lays down.
    const fight = combatKit(text).length || (onFoot.length && openWorldHasAFight(text)) ? ['generate_game_systems' as GameKitRecipe] : [];
    // ⚽ A 3D SPORT HAS ITS RULES TOO (P1a, 2026-12-04): the India games pack holds the football and cricket rules, but only the
    // flat branch laid it down — a 3D football or cricket game got the 3D layer and no rules.
    const sports: GameKitRecipe[] = sportsRulesWanted(text) ? ['generate_board_games'] : [];
    return ['generate_game_runtime', 'generate_game_3d', ...map, ...fight, ...genreKit(text), ...sports, 'generate_game_vfx', 'generate_melody', 'generate_game_shell', ...onFoot];
  }
  // 🗺️ A 2D game whose user wants a big world (the wish, not one word: world2dIntent → largeWorldIntent, admin 2026-11-19)
  // gets the 2D world laid down by the platform too — the same reason the kit is seeded at all: a capability the
  // platform KNOWS a build needs is not left to the model's optional tool call.
  const flat: GameKitRecipe[] = ['generate_game_runtime', 'generate_game_vfx', 'generate_melody', ...combatKit(text), ...genreKit(text)];
  if (world2dIntent({ prompt: text, drawnIn3D: false }).use) flat.push('generate_world_2d');
  // 🎮 THE GENRE'S OWN KIT (game audit 2, 2026-11-20): failedbr #2435 ("super Mario Bros game banao") got only the loop,
  // sound and music and hand-wrote its platformer physics, renderer and touch buttons; #2470 (a Monopoly-style "business
  // game") got the real-time kit and no rules engine. The kits exist (generate_game_2d, generate_board_games) but were
  // only ever run if the model chose to — so the platform lays the genre's kit down itself, like the rest of the seed.
  let genre = 'unknown';
  try { genre = buildGameContract(text).genre; } catch { /* no genre: the shared kit only */ }
  if (MOVING_2D_GENRES.has(genre)) flat.push('generate_game_2d');
  // 🚀 The space shooter starter stands on the 2D canvas stage, so a space shooter the genre reader did not read as a moving 2D
  // genre ("galaga jaisa game banao") gets the 2D kit too.
  if (spaceShooterStarterWanted(text) && !flat.includes('generate_game_2d')) flat.push('generate_game_2d');
  // 🏹 The archery starter stands on the 2D canvas stage too.
  if (archeryStarterWanted(text) && !flat.includes('generate_game_2d')) flat.push('generate_game_2d');
  // 🙈 The hide-and-seek starter stands on the 2D canvas stage too.
  if (hideSeekStarterWanted(text) && !flat.includes('generate_game_2d')) flat.push('generate_game_2d');
  // A match-3 is a 'puzzle' to the genre reader, and its rules engine lives in the same pack (2026-11-20).
  if (genre === 'board' || genre === 'card' || sportsRulesWanted(text) || (genre === 'puzzle' && MATCH3.test(text))) flat.push('generate_board_games');
  return flat;
}

/** Identity lines `gameIdentityLines` writes into a milestone turn, read back here — the user's request decides, once. */
export const ON_FOOT_LINE = 'The player is on foot on the big map.';
export const CITY_LINE = 'The map has a city on it: streets, buildings and traffic.';
const hasLine = (text: string | null | undefined, line: string): boolean => String(text ?? '').split(/\r?\n/).some((l) => l.trim() === line);

/** A big-map game the player walks (open world, royale, exploring) — not a race or a flight, which ride a vehicle. PURE. */
export function openWorldOnFoot(prompt: string | null | undefined): boolean {
  // A roadmap milestone carries the answer from the user's own request (gameIdentityLines), never re-read from the step.
  if (hasLine(prompt, ON_FOOT_LINE)) return true;
  let profile: string | null = null;
  try { profile = mapProfileFor(String(prompt ?? '')); } catch { return false; }
  if (profile === 'open-world' || profile === 'battle-royale' || profile === 'explore') return true;
  // 🧍 A GTA-STYLE WORLD IS PLAYED ON FOOT, EVEN WHEN IT HAS CARS (Q-3484): "gta jaisa open world game banao jisme gaadi chura
  // sako" reads as a RACING map, because गाड़ी / car is a racing word to the map reader, and the on-foot starter was skipped —
  // the big map came with nobody standing on it. A GTA reference is an on-foot city; the cars are what the player steals and
  // drives. Only a GTA request that is itself a RACE ("gta jaisa racing game", "gta style bike race": genre racing) keeps the
  // race. The map profile itself is unchanged, so the map chosen is the same as before.
  if (profile === 'racing' && namesGtaTitle(String(prompt ?? ''))) {
    try { return buildGameContract(String(prompt ?? '')).genre !== 'racing'; } catch { return false; }
  }
  return false;
}

/** A game the user wants calm: no fighting, for small children, farming, a quiet walk. PURE. */
const PEACEFUL = /\b(?:peaceful|peace|calm|cozy|cosy|relax\w*|non[\s-]?violent|no\s+(?:violence|fighting|fight|enemies|enemy|combat|killing|guns?|police)|without\s+(?:violence|fighting|enemies|enemy|combat)|bina\s+(?:ladai|lada?i|dushman|maar\s*peet|hinsa)|(?:ladai|dushman|enemy|enemies|hinsa)\s+(?:nahi|nahin|na|mat)|kids?|children|bachch?on?\s+ke\s+liye|bachcho|farming|kheti|educational|sightseeing|ghoomne\s+(?:ke\s+liye|wala))\b/i;
/**
 * Does an on-foot open world have a fight in it? A CITY world (GTA-style) does by nature — enemies, police, health — unless the
 * user asked for a peaceful one. An open country with no city (a walk through hills) does not, unless its words say so. PURE.
 */
export function openWorldHasAFight(prompt: string | null | undefined): boolean {
  const text = String(prompt ?? '');
  if (PEACEFUL.test(text)) return false;
  return openWorldWantsCity(text);
}


/**
 * Does the game's world have a CITY in it — streets, buildings, traffic? Read from the same contract the builder is handed
 * (its named world subjects), a GTA-style reference, or the Hinglish for a city. A royale or an exploring game that names
 * none of them gets open country. PURE.
 */
export function openWorldWantsCity(prompt: string | null | undefined): boolean {
  const text = String(prompt ?? '');
  if (hasLine(text, CITY_LINE)) return true;
  // The user's own places decide (worldSetting.ts, admin 2026-11-26: "village bole to city nahi"): houses or roads in a named
  // village never make it a city; with no place named, buildings / roads / a GTA reference still give one.
  return worldSettingFrom(text).places.some((p) => p.kind === 'city');
}

/**
 * 🎮 A GAME IS BUILT ON THE KIT, NOT SPLIT INTO PROJECT MODULES (failedbr #2279, 2026-11-20 — "GO CAR").
 *
 * A 40-part 3D racing spec read as LARGE and project-shaped, so Software Project Mode split it into 14 modules.
 * Module 1, "Core Gameplay Loop", owned no entry, so nothing could be played this round; and kit seeding runs only
 * when no module is in flight, so the platform laid down no game kit. The builder spent eight minutes writing its
 * own car physics and camera, found the kit's car and camera APIs at minute 9, rewrote them, and the user stopped
 * at 13 minutes with nothing to play. BlockWorld (50378049) and 8e124182 were the same split: the builder ignored
 * the module scope and wrote the whole game anyway.
 *
 * The kit IS a game's decomposition (loop, input, 3D, audio, shell), and the mega-app roadmap already narrows a
 * big game to a playable step 1 (with its own game-dimension check). So when the kit will be laid down for this
 * request, Project Mode stands down and the roadmap owns the build. One answer, read by the scope verdict, so the
 * roadmap, the solo-builder switch and the project planner cannot disagree. AGENTV3_GAME_PROJECT_MODE=on restores
 * the split. PURE.
 */
export function gameKitOwnsTheBuild(prompt: string | null | undefined, framework?: string | null, env: NodeJS.ProcessEnv = process.env): boolean {
  if (String(env.AGENTV3_GAME_PROJECT_MODE ?? '').trim().toLowerCase() === 'on') return false;
  if (!gameKitSeedEnabled(env)) return false;
  try { return gameKitPlan(prompt, framework).length > 0; } catch { return false; }
}

/** The turn text without the lines the platform itself writes into a game's milestone turn (gameIdentityLines). PURE. */
function withoutPlatformLines(text: string): string {
  return text.split(/\r?\n/).filter((l) => {
    const t = l.trim();
    return t !== ON_FOOT_LINE && t !== CITY_LINE && t !== GAME_MILESTONE_LINE && !t.startsWith(PLACES_LINE_PREFIX) && !t.startsWith('The user\'s game needs a big map') && !t.startsWith('The game the user named:');
  }).join('\n');
}

/** Says 3D in so many words — the same reading `wantsSceneObjects` gives "3d". */
const SAYS_3D = /\b(?:3\s*-?\s*d|three\s*-?\s*dimensional)\b/i;
/**
 * A kind of game that is drawn in 3D on this platform: a race, a drive, a world you move through. The
 * 2026-09-14 bike-racing report and build 46e2d74b are this kind. Precision-first on purpose: a game this
 * misses keeps the 2D-safe layers and its builder may still run the 3D recipes, exactly as before the seed
 * existed; a game this wrongly matches gets three.js laid down under it.
 * The GTA and Minecraft titles are read by the shared tolerant title matcher (lib/wellKnownGameTitles), never by a private
 * spelling here: BR1966 found glued "gta5" missed, failedbr #2497 found every typo missed ("gtaa", "maincraft").
 */
const DRAWN_IN_3D = /\b(?:(?<!typing\s{1,3})rac(?:e|es|er|ers|ing)|driv(?:e|es|er|ers|ing)|gaa?di|open\s*-?\s*world|first\s*-?\s*person|third\s*-?\s*person|fps|flight\s*-?\s*sim\w*|village|gaon|gaanv)\b/i;

/**
 * 🗺️ A big map is drawn in 3D unless 2D was asked (failedbr #2497). The rule itself is gameIntent.bigWorldWantsThreeD — the
 * contract's view reads it too, so the kit and the contract cannot disagree; this reads the turn the kit seed is handed. PURE.
 */
export function bigWorldIsDrawnIn3D(prompt: string | null | undefined): boolean {
  // The USER's words decide, never the identity lines the platform writes into a milestone turn ("The player is on foot on
  // the big map."): a milestone keeps its own view (BR1958 F3), and our own sentence is not a wish.
  const text = withoutPlatformLines(String(prompt ?? ''));
  try {
    const c = buildGameContract(text);
    return c.dimension !== '2d' && bigWorldWantsThreeD(text, c.genre, c.camera ?? 'unspecified');
  } catch { return false; }
}

/**
 * Does the REQUEST say this game is drawn in 3D? PURE.
 *
 * Never where the route's flat list says 2D (`wantsSceneObjects` false: a board, card, puzzle, quiz,
 * match-3 or snake game, or one that says 2D) — that list always wins, so the seed can never lay three.js
 * under a game the route calls flat. Beyond it, 3D needs a POSITIVE sign: the word, a racing / driving /
 * open-world / village game, or a land vehicle the hero-object catalogue recognises ("a car game").
 * `wantsSceneObjects` alone is not that sign: it calls every game NOT on the flat list a scene, so
 * "rock paper scissors", "guess the number", "hangman" and "flappy bird" all read as 3D there.
 */
/** A shooter played from the first- or third-person view (the view itself, not the contract's camera, which a vehicle sets). */
const SHOOTER_3D_VIEW = /\b(?:first|third)[\s-]?person\b|\bfps\b|\btps\b/i;
/** "fps" as FRAMES PER SECOND — a counter, a meter, a display: a measurement, not a first-person shooter. */
const FPS_IS_A_FRAME_RATE = /\bfps\s*(?:counter|meter|overlay|display|monitor|widget|graph|limit|cap)\b|\b(?:counter|meter|overlay|display|show|limit)\b[^.!?\n]{0,12}\bfps\b|frames?\s*per\s*second/i;
/** A runner that is flat by nature: it SAYS 2D (caught by the flat list), side-scrolling, or the dino runner. */
const FLAT_RUNNER = /\bside[\s-]?scroll\w*\b|\bdino(?:saur)?\b|\bt[\s-]?rex\b|डायनासोर|डाइनो|डिनो/i;

/**
 * Is this a shooter played from a 3D view — first person or third person — that does not say 2D? A game with no "game" word
 * ("a first person shooter with enemies") never reached the 3D signs below (P1a). PURE.
 */
function shooterPlayedFromA3DView(text: string): boolean {
  if (!SHOOTER_3D_VIEW.test(text)) return false;
  // The frame-rate sense of "fps" is no 3D sign, unless the request also names the view or a shooter.
  if (FPS_IS_A_FRAME_RATE.test(text) && !/\b(?:first|third)[\s-]?person\b|\bshoot(?:er|ing)\b/i.test(text)) return false;
  try { return buildGameContract(text).genre === 'shooter'; } catch { return false; }
}

/**
 * Is this an endless runner drawn in 3D? An unnamed runner is a 3D lane runner (Temple Run, Subway Surfers; the owner's plan
 * 2026-12-04, Q-3483) unless it says 2D / side-scrolling or names the flat dino runner. PURE.
 */
function runnerDrawnIn3D(text: string): boolean {
  if (FLAT_RUNNER.test(text)) return false;
  try { return buildGameContract(text).genre === 'runner'; } catch { return false; }
}

/** A football, basketball or zombie GAME (English or Hindi), read from the user's words. PURE. */
// "Plants vs Zombies" is a tower-defense title, not a zombie shooter.
const ZOMBIE_WORDS = /(?<!plants\s{0,3}(?:vs\.?|versus)\s{0,3})(?:\bzombies?\b|\bzombi\b)|ज़ॉम्बी|जोम्बी|जॉम्बी|जॉंबी/i;

/**
 * 🧟 A ZOMBIE WORD ONLY ADDS THE ZOMBIE ARENA TO A GAME OF NO OTHER NAMED KIND (independent review of the keyword-gap PR,
 * 2026-12-05). "zombie tower defense game", "zombie runner game", "zombie racing game", "zombie platformer game" and
 * "zombie idle game" name another kind of game (the contract's genre, or a family word) and keep that kind's own build,
 * as on main. The intent reader's line under the user's words is not the user's words. PURE.
 */
const OTHER_GAME_KIND_WORDS = /\b(?:rts|real[\s-]?time\s+strategy|tower\s*defen[cs]e|horror|scary|haunted|voxel|archery|rhythm|idle|tycoon|clicker|hide\s*(?:and|&|n)\s*seek)\b|टॉवर\s*डिफेंस|हॉरर|डरावना|रिदम|आइडल|टाइकून/i;
function zombieWordAddsArena(request: string): boolean {
  if (!ZOMBIE_WORDS.test(request)) return false;
  const own = requestOwnWords(request);
  // Read from the user's own words: an appended intent line ("[intent: physics sandbox game 3d]") is not the user.
  if (namesPhysicsSandbox(own)) return false;
  if (OTHER_GAME_KIND_WORDS.test(own) || CRICKET.test(own) || FOOTBALL.test(own) || BASKETBALL.test(own)) return false;
  try { const g = buildGameContract(own).genre; return g === 'unknown' || g === 'shooter'; } catch { return false; }
}

/**
 * 🧟 The zombie word gives the walled zombie-wave arena, and the user did not ask for a big / open world. Such a game is
 * no open world: no big map and no on-foot starter beside the arena. PURE.
 */
function zombieArenaFromZombieWord(text: string): boolean {
  // The big-world wish is read from the user's own words: an appended intent line is not the user.
  return zombieWordAddsArena(text) && !largeWorldIntent(requestOwnWords(text)).wants;
}

/**
 * 🏏 Kill switch for the ready 3D cricket starter (game-maker plan P3, E5 #3). Default ON (owner rule t420u); only the exact
 * word "off" switches it off, and a cricket request then gets the flat kit and the India games pack's cricket rules, as before.
 */
export function cricketStarterEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return String(env.AGENTV3_CRICKET_STARTER ?? '').trim().toLowerCase() !== 'off';
}

/** A cricket game (not a quiz about cricket) that gets the ready 3D cricket starter. PURE. */
export function cricketStarterWanted(request: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const text = String(request ?? '');
  // One starter per game: a request that also names football or basketball keeps that sport's starter.
  if (!CRICKET.test(text) || FOOTBALL.test(text) || BASKETBALL.test(text) || !cricketStarterEnabled(env) || !turnIsGame(text)) return false;
  try { return buildGameContract(text).genre !== 'quiz'; } catch { return true; }
}

export function starterSportOrZombieGame(text: string): boolean {
  if (!turnIsGame(text)) return false;
  try { if (buildGameContract(text).genre === 'quiz') return false; } catch { /* no contract */ }
  return FOOTBALL.test(text) || BASKETBALL.test(text) || zombieWordAddsArena(text);
}

/**
 * 🖼️ The user drew the football / basketball / zombie game flat: "2d", or a SIDE-SCROLLING game, or the flat dino runner
 * (the same side-scrolling / dino words the runner rule reads). Independent review of the keyword-gap PR, 2026-12-05:
 * "side scrolling zombie game" was made 3D with the zombie-wave arena. PURE.
 */
function sportOrZombieDrawnFlat(text: string): boolean {
  return namesFlatGame(text) || FLAT_RUNNER.test(text);
}

export function gameKitWants3D(prompt: string | null | undefined): boolean {
  const text = String(prompt ?? '');
  // A keypad phone the user named (Q-846) has no WebGL: never three.js under its game, whatever else it says.
  if (namedNonSmartphone(text)) return false;
  // 🎯 A VIEW THE GAME IS PLAYED FROM IS A 3D SIGN (P1a, game-maker plan 2026-12-04): "a first person shooter with enemies,
  // health and a restart button" names no "game", no "3d" and no title, so the scene gate below said "not a scene" and the
  // 2D kit was laid under a first-person shooter. A shooter played from the first- or third-person view is 3D unless the
  // request says 2D. A flat game that borrows the words ("first person shooter puzzle game") stays flat: the gate still wins.
  if (shooterPlayedFromA3DView(text)) return !namesFlatGame(text);
  // 🏃 AN ENDLESS RUNNER IS A 3D LANE RUNNER (P1a, Q-3483): Temple Run and Subway Surfers are 3D third-person lane runners and
  // the 3D shell carries the LaneRunner starter. An unnamed runner ("an endless runner through a jungle temple") got the 2D
  // kit. It is 3D now, unless the request says 2D / side-scrolling, or names the flat dino runner.
  if (runnerDrawnIn3D(text)) return !namesFlatGame(text);
  // ⚽🏀🧟 A FOOTBALL, BASKETBALL OR ZOMBIE GAME IS 3D UNLESS THE USER SAYS 2D (owner t420u follow-up b, 2026-12-05): the ready
  // starters for these (the 3D football match, the 3D basketball shooting game, the zombie-wave arena) are 3D, so a plain
  // "football game" / "basketball game" / "zombie game" — and Hindi "फुटबॉल गेम" — got the flat kit and no starter.
  if (starterSportOrZombieGame(text)) return !sportOrZombieDrawnFlat(text);
  // 🏏 A CRICKET GAME IS 3D UNLESS THE USER SAYS 2D (game-maker plan P3, E5 #3): the ready cricket batting starter is a 3D
  // ground, so a plain "cricket game banao" — and Hindi "क्रिकेट गेम" — got the flat kit and the rules only.
  if (cricketStarterWanted(text)) return !namesFlatGame(text);
  // 🕯️ A HORROR GAME IS A DARK 3D HOUSE (game-maker plan P5, E5 #11): first-person corridors, fog and a flashlight
  // need the 3D shell; a horror request got the flat kit and the builder wrote the house by hand. 3D unless it says 2D.
  if (horrorWordAddsHouse(text)) return !namesFlatGame(text);
  // 🚆 A TRAIN SIMULATOR IS 3D (game-maker plan P5, E5 #8): the ready train simulator starter is a 3D train on a railway
  // line with stations and signals. 3D unless the user says 2D.
  if (trainSimWanted(text)) return true;
  // 🚌 A BUS DRIVING SIMULATOR IS 3D (game-maker plan P5, E5 #8): the ready bus driving starter is a 3D bus on a road with
  // bus stops, so a bus driving request got the flat kit and no starter. 3D unless the user says 2D.
  if (busDrivingWanted(text)) return true;
  // ✈️ A FLIGHT SIMULATOR IS 3D (game-maker plan P5, E5 #8): the ready flight simulator starter is a 3D aircraft over a runway.
  // 3D unless the user says 2D.
  if (flightSimWanted(text)) return true;
  // 🧱 A VOXEL SANDBOX IS 3D (game-maker plan P5, E5 #9): the ready voxel starter is a 3D block world. 3D unless the user says 2D.
  if (voxelWanted(text)) return true;
  // ⚔️ AN RTS IS 3D (game-maker plan P5, E5 #10): the ready RTS starter is a 3D top-down battlefield. 3D unless the user says 2D.
  if (rtsWanted(text)) return true;
  if (!wantsSceneObjects(text)) return false;
  // A royale is drawn in 3D — the ONE royale reader (failedbr #2475: the private list here had no "bgmi").
  if (SAYS_3D.test(text) || DRAWN_IN_3D.test(text) || asksForBattleRoyale(text)) return true;
  // A named title read by the shared tolerant matcher (failedbr #2497): GTA, Minecraft, and every title the CONTRACT draws in
  // 3D — a first-person shooter (Valorant, Call of Duty) and an endless runner (Temple Run, Subway Surfers: both real games are
  // 3D third-person lane runners, and the 3D shell carries the lane-runner starter — admin decision 2026-11-26, Q-3314). One
  // table for both readers (gameIntent namesTitleDrawnIn3D), so the kit and the contract cannot disagree again.
  if (namesGtaTitle(text) || namesGameTitleOfKind(text, 'sandbox') || namesTitleDrawnIn3D(text)) return true;
  if (bigWorldIsDrawnIn3D(text)) return true;
  // 🧱 A physics sandbox is a 3D yard of rigid bodies (the kit's cannon-es physics), unless the request says 2D.
  if (namesPhysicsSandbox(text)) return !namesFlatGame(text);
  try {
    return heroObjectContract(text).categories.some((c) => c === 'vehicle-land' || c === 'vehicle-water');
  } catch { return false; }
}

/**
 * Does this request get the route's 3D OBJECT DETAIL TIER and hero-object contract? ONE answer for the route
 * and the seed (build 46e2d74b's fixes, 2026-10-11): for a game it is the seed's own reading
 * (`gameKitWants3D`), so "rock paper scissors" is not told to build every object with the 3D layer while the
 * seed lays down a 2D kit; for anything else it is `wantsSceneObjects`, exactly as before. PURE.
 */
export function wantsSceneDetail(prompt: string | null | undefined): boolean {
  const text = String(prompt ?? '');
  return turnIsGame(text) ? gameKitWants3D(text) : wantsSceneObjects(text);
}

/**
 * The input the seed passes to one recipe of `plan`, or undefined for the recipe's defaults. PURE.
 *
 * The effects layer's particle system imports `three`, and `run_recipe` installs every package a recipe's
 * files import — so the whole layer under a 2D game installs three.js and `@types/three` (the candy
 * autopsy's complaint, by another door). Without the 3D layer the seed takes its SOUND half only:
 * `audio.ts` and the `synth.ts` voices it needs, which import nothing. If the builder later adds the 3D
 * shell, the shell's missing-layer adder writes the particles it imports.
 */
// 🥁 The rhythm family's words — the same list the genre registry reads for its rhythm row (genreRegistry.ts).
const RHYTHM_WORDS = /\brhythm\b|\bmusic\s+game\b|\btap\s+to\s+the\s+beat\b|\bpiano\s+tiles\b|रिदम|संगीत\s*(?:वाला\s*)?(?:गेम|खेल)/i;

/** Does the request get the ready rhythm starter? Only a game the words call rhythm, never one it says is 3D. PURE. */
export function rhythmStarterWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !RHYTHM_WORDS.test(text)) return false;
  try { return turnIsGame(text) && !gameKitWants3D(text); } catch { return false; }
}

// 💰 The idle family's words — the same list the genre registry reads for its idle row (genreRegistry.ts).
const IDLE_WORDS = /\bidle\b|\btycoon\b|\bclicker\b|\bincremental\s+game\b|आइडल|टाइकून/i;

/** Does the request get the ready physics sandbox starter? Only a game the words call a physics sandbox, never one it says is 2D. PURE. */
export function physicsSandboxWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!namesPhysicsSandbox(text)) return false;
  try { return turnIsGame(text) && !namesFlatGame(text); } catch { return false; }
}

/**
 * 🕯️ A HORROR WORD ONLY ADDS THE HORROR HOUSE TO A GAME OF NO OTHER NAMED KIND (independent review of the horror PR,
 * 2026-12-05). "horror tower defense game", "horror racing game", "horror platformer game", "scary runner game" and
 * "horror idle game" name another kind of game and keep that kind's own build, as on main. Read from the user's own
 * words: the intent reader's line under them is not the user's words. PURE.
 */
const HORROR_OTHER_KIND_WORDS = /\b(?:rts|real[\s-]?time\s+strategy|tower\s*defen[cs]e|voxel|archery|rhythm|idle|tycoon|clicker|hide\s*(?:and|&|n)\s*seek|racing|race|runner|running|platformer|platform|puzzles?|board\s*game|chess|ludo|carrom|quiz|trivia|match[\s-]?3)\b|टॉवर\s*डिफेंस|रेसिंग|दौड़|प्लेटफॉर्मर|पहेली/i;
function horrorWordAddsHouse(request: string): boolean {
  if (!namesHorror(request)) return false;
  const own = requestOwnWords(request);
  if (namesPhysicsSandbox(own)) return false;
  if (HORROR_OTHER_KIND_WORDS.test(own) || CRICKET.test(own) || FOOTBALL.test(own) || BASKETBALL.test(own)) return false;
  try { const g = buildGameContract(own).genre; return g === 'unknown' || g === 'shooter'; } catch { return false; }
}

/** Does the request get the ready horror starter? Only a game the words call horror / scary / haunted, never one it says is 2D. PURE. */
export function horrorStarterWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!horrorWordAddsHouse(text)) return false;
  try { return turnIsGame(text) && !namesFlatGame(text); } catch { return false; }
}

/**
 * 🚆 A TRAIN WORD ONLY ADDS THE TRAIN SIMULATOR TO A GAME OF NO OTHER NAMED KIND (game-maker plan P5, E5 #8). A train word
 * beside another named kind ("train racing game", "horror train game") keeps that kind's own build. Read from the user's
 * own words: the intent reader's line under them is not the user's words. PURE.
 */
const TRAIN_OTHER_KIND_WORDS = /\b(?:rts|real[\s-]?time\s+strategy|tower\s*defen[cs]e|voxel|archery|rhythm|idle|tycoon|clicker|hide\s*(?:and|&|n)\s*seek|racing|race|runner|running|platformer|platform|puzzles?|horror|scary|haunted|zombie|bus|flight|airplane|aeroplane|aircraft|helicopter|football|soccer|basketball|cricket)\b|टॉवर\s*डिफेंस|रेसिंग|दौड़|बस|उड़ान|फ्लाइट|फ़्लाइट/i;

/** Does the request get the ready train simulator starter? Only a game the words call a train / railway simulator, never one it says is 2D. PURE. */
export function trainSimWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!namesTrainSim(text)) return false;
  const own = requestOwnWords(text);
  if (TRAIN_OTHER_KIND_WORDS.test(own) || namesPhysicsSandbox(own)) return false;
  try {
    const g = buildGameContract(own).genre;
    if (!(g === 'unknown' || g === 'simulator')) return false;
  } catch { return false; }
  try { return turnIsGame(text) && !namesFlatGame(text); } catch { return false; }
}

/**
 * ✈️ A FLIGHT WORD ONLY ADDS THE FLIGHT SIMULATOR TO A GAME OF NO OTHER NAMED KIND (game-maker plan P5, E5 #8). A flight word
 * beside another named kind ("flight racing game", "horror flight game") keeps that kind's own build. Read from the user's
 * own words: the intent reader's line under them is not the user's words. PURE.
 */
const FLIGHT_OTHER_KIND_WORDS = /\b(?:rts|real[\s-]?time\s+strategy|tower\s*defen[cs]e|voxel|archery|rhythm|idle|tycoon|clicker|hide\s*(?:and|&|n)\s*seek|racing|race|runner|running|platformer|platform|puzzles?|horror|scary|haunted|zombie|bus|trains?|railway|football|soccer|basketball|cricket|shooter|combat|battle|war)\b|टॉवर\s*डिफेंस|रेसिंग|दौड़|बस|ट्रेन/i;

/** Does the request get the ready flight simulator starter? Only a game the words call a flight / plane simulator, never one it says is 2D. PURE. */
export function flightSimWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!namesFlightSim(text)) return false;
  const own = requestOwnWords(text);
  if (FLIGHT_OTHER_KIND_WORDS.test(own) || namesPhysicsSandbox(own)) return false;
  try {
    const g = buildGameContract(own).genre;
    if (!(g === 'unknown' || g === 'simulator')) return false;
  } catch { return false; }
  try { return turnIsGame(text) && !namesFlatGame(text); } catch { return false; }
}

/** Does the request get the ready bus driving simulator starter? Only a game the words call a bus driving / bus simulator, never one it says is 2D. PURE. */
export function busDrivingWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!namesBusDriving(text)) return false;
  // A bus word beside another named kind of game ("bus racing game", "bus runner game") keeps that kind's own build.
  const own = requestOwnWords(text);
  if (BUS_OTHER_KIND_WORDS.test(own) || namesPhysicsSandbox(own)) return false;
  try {
    const g = buildGameContract(own).genre;
    if (!(g === 'unknown' || g === 'simulator')) return false;
  } catch { return false; }
  try { return turnIsGame(text) && !namesFlatGame(text); } catch { return false; }
}

// Another simulator the user's own words name (a train or a flight simulator) keeps its own build too (review of the bus PR, 2026-12-05).
const BUS_OTHER_KIND_WORDS = /\b(?:rts|real[\s-]?time\s+strategy|tower\s*defen[cs]e|voxel|archery|rhythm|idle|tycoon|clicker|hide\s*(?:and|&|n)\s*seek|racing|race|runner|running|platformer|platform|puzzles?|horror|scary|haunted|zombie|trains?|railway|rail|flight|airplane|aeroplane|plane|aircraft|jets?|helicopter|football|soccer|basketball|cricket)\b|टॉवर\s*डिफेंस|रेसिंग|दौड़|ट्रेन|रेल|उड़ान|फ्लाइट|फ़्लाइट/i;
/**
 * 🧱 A VOXEL WORD ONLY ADDS THE VOXEL SANDBOX TO A GAME OF NO OTHER NAMED KIND (game-maker plan P5, E5 #9). A voxel word beside
 * another named kind ("voxel racing game", "horror minecraft") keeps that kind's own build. Read from the user's own words.
 * PURE.
 */
const VOXEL_OTHER_KIND_WORDS = /\b(?:rts|real[\s-]?time\s+strategy|tower\s*defen[cs]e|archery|rhythm|idle|tycoon|clicker|hide\s*(?:and|&|n)\s*seek|racing|race|runner|running|platformer|platform|puzzles?|horror|scary|haunted|zombie|bus|trains?|railway|flight|airplane|plane|football|soccer|basketball|cricket|shooter)\b|टॉवर\s*डिफेंस|रेसिंग|दौड़/i;

/**
 * 🧱 "SANDBOX" IN A VOXEL REQUEST IS THE GENRE'S NAME, NOT A BIG-WORLD WISH (game-maker plan P5, E5 #9): "voxel sandbox game"
 * read as free-roam and lost the voxel starter to the big map. Only when the big-world evidence is the bare word sandbox and
 * the user names voxel / minecraft / block building. PURE.
 */
function voxelBigWorldWish(request: string): boolean {
  const lw = largeWorldIntent(requestOwnWords(request));
  if (!lw.wants) return false;
  return !(lw.evidence.trim().toLowerCase() === 'sandbox' && namesVoxel(request));
}

/** Does the request get the ready voxel sandbox starter? Only a game the words call voxel / minecraft / block building, never one it says is 2D. PURE. */
export function voxelWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!namesVoxel(text)) return false;
  const own = requestOwnWords(text);
  if (VOXEL_OTHER_KIND_WORDS.test(own) || namesPhysicsSandbox(own)) return false;
  try {
    const g = buildGameContract(own).genre;
    if (!(g === 'unknown' || (g as string) === 'sandbox')) return false;
  } catch { return false; }
  try { return turnIsGame(text) && !namesFlatGame(text); } catch { return false; }
}

/**
 * ⚔️ AN RTS WORD ONLY ADDS THE RTS TO A GAME OF NO OTHER NAMED KIND (game-maker plan P5, E5 #10). An RTS word beside
 * another named kind ("rts racing game", "horror rts") keeps that kind's own build. Read from the user's own words.
 * PURE.
 */
const RTS_OTHER_KIND_WORDS = /\b(?:tower\s*defen[cs]e|voxel|archery|rhythm|idle|tycoon|clicker|hide\s*(?:and|&|n)\s*seek|racing|race|runner|running|platformer|platform|puzzles?|horror|scary|haunted|zombie|bus|trains?|railway|flight|airplane|aircraft|football|soccer|basketball|cricket)\b|टॉवर\s*डिफेंस|रेसिंग|दौड़/i;

/** Does the request get the ready RTS starter? Only a game the words call RTS / real-time strategy, never one it says is 2D. PURE. */
export function rtsWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!namesRts(text)) return false;
  const own = requestOwnWords(text);
  if (RTS_OTHER_KIND_WORDS.test(own) || namesPhysicsSandbox(own)) return false;
  try {
    const g = buildGameContract(own).genre;
    if (!(g === 'unknown' || g === 'strategy')) return false;
  } catch { return false; }
  try { return turnIsGame(text) && !namesFlatGame(text); } catch { return false; }
}

// ❓ The quiz family's words: quiz, GK, trivia, question-answer, and Hindi क्विज़ / प्रश्नोत्तरी / सामान्य ज्ञान.
const QUIZ_WORDS = /\bquiz\b|\bgk\b|\btrivia\b|\bquestion[\s-]?answer|क्विज़|क्विज|प्रश्नोत्तरी|सामान्य\s*ज्ञान|\bs[ae]?wa+l[\s-]*j[ae]?wa+b\b|सवाल[\s-]*जवाब/i;

/**
 * ❓ Kill switch for the ready quiz starter. Default ON (owner rule t420u); only the exact word "off" switches it off, and a
 * quiz request then gets the shared kit only, as before.
 */
export function quizStarterEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return String(env.AGENTV3_QUIZ_STARTER ?? '').trim().toLowerCase() !== 'off';
}

/** Does the request get the ready quiz starter? A game the words call quiz / GK / trivia, never one it says is 3D. PURE. */
export function quizStarterWanted(request: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !QUIZ_WORDS.test(text) || !quizStarterEnabled(env)) return false;
  // One starter per game: "quiz idle game" names idle as its main noun and keeps the idle starter.
  if (idleQuizMainNoun(text) === 'idle') return false;
  try { return turnIsGame(text) && !gameKitWants3D(text); } catch { return false; }
}

/**
 * 🧭 ONE STARTER PER GAME BETWEEN IDLE AND QUIZ: the user's main noun wins. In "idle quiz game" the noun next to "game" is
 * quiz, so the quiz starter; in "quiz idle game" it is idle, so the idle starter. The main noun is the last idle / quiz word
 * before the word "game" (गेम / khel / खेल), or the last one when no game word follows. Read from the user's own words: an
 * appended "[intent: …]" line is not the user (t421u). null = the words name only one of the two (or neither). PURE.
 */
function idleQuizMainNoun(request: string): 'idle' | 'quiz' | null {
  const own = requestOwnWords(String(request ?? ''));
  const hits: Array<{ at: number; noun: 'idle' | 'quiz' }> = [];
  for (const m of own.matchAll(new RegExp(IDLE_WORDS.source, 'gi'))) hits.push({ at: m.index ?? 0, noun: 'idle' });
  for (const m of own.matchAll(new RegExp(QUIZ_WORDS.source, 'gi'))) hits.push({ at: m.index ?? 0, noun: 'quiz' });
  if (!hits.some((h) => h.noun === 'idle') || !hits.some((h) => h.noun === 'quiz')) return null;
  hits.sort((a, b) => a.at - b.at);
  const game = /\b(?:games?|khel)\b|गेम|खेल/i.exec(own);
  const before = game ? hits.filter((h) => h.at < (game.index ?? 0)) : [];
  const pick = before.length ? before : hits;
  return pick[pick.length - 1].noun;
}

// 🌾 THE FARMING WORDS: farming, farm, kheti, kisan, Hindi खेती / किसान.
const FARMING_WORDS = /\bfarming\b|\bfarm\s+(?:game|simulator|sim)\b|\bkheti\b|\bkis+a+n\b|खेती|किसान/i;

/**
 * 🌾 Kill switch for the ready farming starter. Default ON (owner rule t420u); only the exact word "off" switches it off, and a
 * farming request then gets the shared kit only, as before.
 */
export function farmingStarterEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return String(env.AGENTV3_FARMING_STARTER ?? '').trim().toLowerCase() !== 'off';
}

/** Does the request get the ready farming starter? A game the words call farming / kheti, never one it says is 3D. PURE. */
export function farmingStarterWanted(request: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !FARMING_WORDS.test(text) || !farmingStarterEnabled(env)) return false;
  // One starter per game: a quiz about it (e.g. "hide and seek quiz") keeps the quiz starter.
  try { return turnIsGame(text) && !gameKitWants3D(text) && buildGameContract(text).genre !== 'quiz'; } catch { return false; }
}

// 🙈 THE HIDE AND SEEK WORDS: hide and seek, hide & seek, hide-and-seek, lukka chhipi, Hindi लुका-छिपी / छुपन-छुपाई.
const HIDE_SEEK_WORDS = /\bhide[\s-]*(?:and|&|n|\u2019n')[\s-]*seek\b|\bl+[ou]+k+[ae]*[\s-]*ch+h?[ioua]+p+[iey]+\b|लुका[\s-]*छिपी|छुपन[\s-]*छुपाई/i;

/**
 * 🙈 Kill switch for the ready hide-and-seek starter. Default ON (owner rule t420u); only the exact word "off" switches it off, and
 * a hide-and-seek request then gets the shared kit only, as before.
 */
export function hideSeekStarterEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return String(env.AGENTV3_HIDE_SEEK_STARTER ?? '').trim().toLowerCase() !== 'off';
}

/** Does the request get the ready hide-and-seek starter? A game the words call hide and seek, never one it says is 3D. PURE. */
export function hideSeekStarterWanted(request: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !HIDE_SEEK_WORDS.test(text) || !hideSeekStarterEnabled(env)) return false;
  // One starter per game: a quiz about it (e.g. "hide and seek quiz") keeps the quiz starter.
  try { return turnIsGame(text) && !gameKitWants3D(text) && buildGameContract(text).genre !== 'quiz'; } catch { return false; }
}

/** Does the request get the ready idle starter? Only a game the words call idle / tycoon / clicker, never one it says is 3D. PURE. */
// 🚀 THE SPACE SHOOTER'S WORDS: space shooter, spaceship / rocket shooting, galaga / space invaders, and Hindi स्पेस शूटर.
const SPACE_SHOOTER_WORDS = /\bspace[\s-]*shoot(?:er|ing)\b|\bspace[\s-]*invaders?\b|\bgalaga\b|\b(?:spaceship|space\s*ship|rocket)\s+(?:shoot(?:er|ing)|game)\b|स्पेस\s*शूटर/i;

/**
 * 🚀 Kill switch for the ready space shooter starter. Default ON (owner rule t420u); only the exact word "off" switches it off, and
 * a space shooter request then gets the shared kit only, as before.
 */
export function spaceShooterStarterEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return String(env.AGENTV3_SPACE_SHOOTER_STARTER ?? '').trim().toLowerCase() !== 'off';
}

/** Does the request get the ready 2D space shooter starter? A game the words call a space shooter, never one it says is 3D. PURE. */
export function spaceShooterStarterWanted(request: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !SPACE_SHOOTER_WORDS.test(text) || !spaceShooterStarterEnabled(env)) return false;
  // One starter per game: a quiz about it (e.g. "hide and seek quiz") keeps the quiz starter.
  try { return turnIsGame(text) && !gameKitWants3D(text) && buildGameContract(text).genre !== 'quiz'; } catch { return false; }
}

// 🏹 THE ARCHERY WORDS: archery, bow and arrow, Hindi तीरंदाज़ी / तीर से निशाना.
// Roman-Hindi spellings of तीरंदाज़ी (teerandazi, tirandazi, teer andaazi…) and "teer se nishana", plus dhanush-baan (bow and arrow).
const ARCHERY_WORDS = /\barchery\b|\bbow[\s-]*(?:and|&)[\s-]*arrows?\b|तीरंदाज़ी|तीरंदाजी|तीर\s*से\s*निशान|\b(?:teer|tir|tiir)[\s-]*an*da+z+i?\b|\b(?:teer|tir)\s+(?:se\s+)?nishan\w*|\bdhanush[\s-]*(?:baan|ban|teer)\b|धनुष[\s-]*बाण/i;

/**
 * 🏹 Kill switch for the ready archery starter. Default ON (owner rule t420u); only the exact word "off" switches it off, and an
 * archery request then gets the shared kit only, as before.
 */
export function archeryStarterEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return String(env.AGENTV3_ARCHERY_STARTER ?? '').trim().toLowerCase() !== 'off';
}

/** Does the request get the ready archery starter? A game the words call archery, never one it says is 3D. PURE. */
export function archeryStarterWanted(request: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !ARCHERY_WORDS.test(text) || !archeryStarterEnabled(env)) return false;
  // One starter per game: a quiz about it (e.g. "hide and seek quiz") keeps the quiz starter.
  try { return turnIsGame(text) && !gameKitWants3D(text) && buildGameContract(text).genre !== 'quiz'; } catch { return false; }
}

export function idleStarterWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !IDLE_WORDS.test(text)) return false;
  // One starter per game: "idle quiz game" names quiz as its main noun and keeps the quiz starter.
  if (idleQuizMainNoun(text) === 'quiz') return false;
  try { return turnIsGame(text) && !gameKitWants3D(text); } catch { return false; }
}

/** A fighting request gets the ready fight, including a 3D fighting request (the playable fight is 2D until the builder restyles it). PURE. */
export function fightingStarterWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !turnIsGame(text)) return false;
  try { return buildGameContract(text).genre === 'fighting'; } catch { return false; }
}

/** A tower-defense request gets the ready map. PURE. */
export function towerDefenseStarterWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !turnIsGame(text)) return false;
  try { return genreKitsFor(text, buildGameContract(text).genre).includes('towerDefense'); } catch { return false; }
}

/** A named India-pack table game gets the ready board table, unless a 3D sport starter already owns the game. PURE. */
export function boardTableStarterWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !turnIsGame(text)) return false;
  if (cricketStarterWanted(text) || FOOTBALL.test(text) || BASKETBALL.test(text)) return false;
  return boardTableModeFor(text) !== null;
}

/**
 * A flat game that matched no named starter still gets a playable custom game compiled from the request.
 * Named starters, board tables, fighting and tower defense win. A 3D request keeps the 3D kit. PURE.
 */
export function customStarterWanted(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  if (!text.trim() || !turnIsGame(text) || gameKitWants3D(text)) return false;
  // A request that already names a dedicated starter family keeps that family's old fallback when its
  // starter is switched off or the view does not match — the custom game must not paper over that.
  if (CRICKET.test(text) || FOOTBALL.test(text) || BASKETBALL.test(text)) return false;
  if (FARMING_WORDS.test(text) || QUIZ_WORDS.test(text) || HIDE_SEEK_WORDS.test(text)) return false;
  if (ARCHERY_WORDS.test(text) || SPACE_SHOOTER_WORDS.test(text) || RHYTHM_WORDS.test(text) || IDLE_WORDS.test(text)) return false;
  if (fightingStarterWanted(text) || towerDefenseStarterWanted(text) || boardTableStarterWanted(text)) return false;
  if (puzzleStartersFor(text).length) return false;
  if (rhythmStarterWanted(text) || idleStarterWanted(text) || quizStarterWanted(text) || farmingStarterWanted(text)) return false;
  if (archeryStarterWanted(text) || hideSeekStarterWanted(text) || spaceShooterStarterWanted(text)) return false;
  try {
    const g = buildGameContract(text).genre;
    if (g === 'platformer' || g === 'runner' || g === 'snake' || g === 'board' || g === 'card' || g === 'quiz' || g === 'fighting') return false;
    if (g === 'puzzle' && MATCH3.test(text)) return false;
    if (g === 'arcade' && (/\bflappy\b/i.test(text) || /\bbreakout\b|\bbrick[\s-]?breaker\b/i.test(text))) return false;
  } catch { return false; }
  return true;
}

export function gameKitRecipeInput(recipe: GameKitRecipe, plan: readonly GameKitRecipe[], request?: string | null): Record<string, unknown> | undefined {
  if (recipe === 'generate_game_vfx' && !plan.includes('generate_game_3d')) return { include: ['audio'] };
  // 🍄 THE 2D PLATFORMER STARTER (game-maker plan P3): a platformer request gets the ready, playable platformer with the
  // 2D kit. Only when the request's genre family is platformer and it is drawn flat.
  if (recipe === 'generate_game_2d' && typeof request === 'string' && request.trim()) {
    try {
      // buildGameContract (not genreRegistry's buildGenreSpec): genreRegistry imports this file, so importing it back would be a cycle.
      if (turnIsGame(request) && buildGameContract(request).genre === 'platformer' && !gameKitWants3D(request)) return { platformerStarter: true };
      // 🏃 THE 2D RUNNER STARTER (game-maker plan P3, E5 #5): a runner request drawn flat gets the ready side-view runner with the 2D kit.
      if (turnIsGame(request) && buildGameContract(request).genre === 'runner' && !gameKitWants3D(request)) return { runner2DStarter: true };
      // 🚀 THE SPACE SHOOTER STARTER: a flat space / spaceship shooter request gets the ready vertical space shooter with the 2D kit.
      if (spaceShooterStarterWanted(request)) return { spaceShooterStarter: true };
      // 🏹 THE ARCHERY STARTER: a flat archery request gets the ready archery game with the 2D kit.
      if (archeryStarterWanted(request)) return { archeryStarter: true };
      // 🙈 THE HIDE AND SEEK STARTER: a flat hide-and-seek request gets the ready hide-and-seek game with the 2D kit.
      if (hideSeekStarterWanted(request)) return { hideSeekStarter: true };
    } catch { /* no reading: the 2D kit as before */ }
  }
  // 🎮 THE USER'S RULES, AS DATA (game factory, admin 2026-11-24): the runtime writes them to src/game/gameRules.ts and its
  // rules engine applies them, so "kill an enemy and the score goes up" is kept by the kit, not by the builder's memory.
  if (recipe === 'generate_game_runtime') {
    const rules = gameRuleData(gameRulesFrom(request));
    const combat = gameCombatFrom(request);
    const hasCombat = Object.keys(combat).length > 0;
    // 🧩 THE PUZZLE PACK (game-maker plan P3, E5 #4): a named puzzle-pack game (sudoku, 2048, tetris, snake, flappy,
    // breakout) gets that ready game with the runtime; a plain "puzzle game" gets sudoku, 2048 and tetris to pick from.
    // Not a match-3 (its rules engine is the India games pack), not a board game, never a game the request says is 3D.
    const puzzleStarters = puzzleStartersFor(request);
    // 🥁 THE RHYTHM STARTER (game-maker plan P3, E5 #6): a rhythm / piano-tiles / music-game request gets the ready
    // four-lane rhythm game with the runtime (the runtime is the one layer every flat game gets).
    const rhythmStarter = rhythmStarterWanted(request);
    // 💰 THE IDLE TYCOON STARTER (game-maker plan P3, E5 #7): an idle / tycoon / clicker request gets the ready idle game
    // with the runtime (the runtime is the one layer every flat game gets, and it holds the economy).
    const idleStarter = idleStarterWanted(request);
    // ❓ THE QUIZ STARTER: a quiz / GK / trivia request gets the ready quiz game with the runtime.
    const quizStarter = quizStarterWanted(request);
    // 🌾 THE FARMING STARTER: a farming / kheti request gets the ready farming game with the runtime (it holds the economy).
    const farmingStarter = farmingStarterWanted(request);
    const customStarter = customStarterWanted(request);
    const blueprint = customStarter ? compileGameBlueprint(request) : undefined;
    return rules.length || hasCombat || puzzleStarters.length || rhythmStarter || idleStarter || quizStarter || farmingStarter || customStarter
      ? { ...(rules.length ? { rules } : {}), ...(hasCombat ? { combat } : {}), ...(puzzleStarters.length ? { puzzleStarters } : {}), ...(rhythmStarter ? { rhythmStarter: true } : {}), ...(idleStarter ? { idleStarter: true } : {}), ...(quizStarter ? { quizStarter: true } : {}), ...(farmingStarter ? { farmingStarter: true } : {}), ...(customStarter ? { customStarter: true, blueprint } : {}) }
      : undefined;
  }
  // The spawner imports the 3D world (gameRecipeLayers.ts); a 2D game takes every other system.
  if (recipe === 'generate_game_systems' && !plan.includes('generate_game_3d')) return { include: ['combat', 'ai', 'nav', 'projectile', 'weapon', 'director', 'grenade', 'aimassist'] };
  // The seed mounts the open-world starter in src/App.tsx (the recipe writes it only where no game is mounted yet), with a
  // city when the game's world has one.
  if (recipe === 'generate_genre_kits' && typeof request === 'string') {
    let genre = 'unknown';
    try { genre = buildGameContract(request).genre; } catch { /* the whole pack */ }
    const include = genreKitsFor(request, genre);
    const fightingStarter = fightingStarterWanted(request);
    const towerDefenseStarter = towerDefenseStarterWanted(request);
    return include.length || fightingStarter || towerDefenseStarter
      ? { ...(include.length ? { include } : {}), ...(fightingStarter ? { fightingStarter: true } : {}), ...(towerDefenseStarter ? { towerDefenseStarter: true } : {}) }
      : undefined;
  }
  if (recipe === 'generate_board_games' && typeof request === 'string' && boardTableStarterWanted(request)) {
    return { boardTableStarter: true, boardMode: boardTableModeFor(request) };
  }
  // Enemies the request asks for go in with the first build (GameEnemiesFeature.ts), not in a later "enemy banao" turn.
  if (recipe === 'generate_open_world') {
    const setting = worldSettingFrom(request);
    const regions = worldRegionsFor(setting);
    const enemies = enemyRequestFrom(request, librarySubjectOf);
    const citizens = citizensWanted(request);
    return {
      mount: true, city: regions.some((r) => r.kind === 'city') || openWorldWantsCity(request),
      ...(regions.length ? { regions } : {}),
      ...(plan.includes('generate_game_systems') ? { danger: true } : {}),
      ...(wantsSwimming(request) ? { swim: true } : {}),
      ...(enemies ? { enemies } : {}),
      // The kit's real police the request asked for go in with the first build too (GamePoliceFeature.ts).
      ...(policeRequestFrom(request) ? { police: policeRequestFrom(request) } : {}),
      ...(citizens.solid || citizens.hittable ? { citizens } : {}),
      ...(runOverWanted(request) ? { runOver: true } : {}),
      ...(openBuildingsWanted(request) ? { openBuildings: true } : {}),
      ...(realGraphicsWanted(request) ? { graphics: 'real' } : {}),
      ...(Object.keys(cinematicsWanted(request)).length ? { cinematics: cinematicsWanted(request) } : {}),
    };
  }
  // 🏁 THE RACE STARTER ONLY FOR A RACE (failedbr #2478, Q-3016): the shell shipped src/game/RacingRoadGame.tsx under EVERY
  // 3D game, so a BGMI request was handed a racing game ("seeded but not imported: RacingRoadGame") — a starter that steers
  // a weak builder toward the wrong genre. Without a request (a caller that cannot say), the whole shell, as before.
  if (recipe === 'generate_game_shell' && typeof request === 'string' && request.trim()) {
    let genre = 'unknown';
    try { genre = buildGameContract(request).genre; } catch { return undefined; }
    // Each genre starter only for its own genre: the runner starter is no more a BGMI's than the race starter is.
    const include = GAME_SHELL_MODULES.filter((m) => { const starter = GAME_STARTERS.find((st) => st.module === m); return !starter || starter.genre === genre; });
    // 🧟 THE ZOMBIE-WAVE ARENA STARTER (game-maker plan P3, E5 #2): a 3D shooter (first- / third-person, FPS / TPS) gets the
    // ready arena with the shell. Not a royale (its own open-world starter and loop), never a game the request says is 2D.
    let zombie = false;
    // A plain "zombie game" (or Hindi "ज़ॉम्बी गेम") names no shooter word, so the contract genre is unknown: the zombie word itself
    // gets the zombie-wave arena (owner t420u follow-up b).
    try { zombie = (genre === 'shooter' || zombieArenaFromZombieWord(request)) && gameKitWants3D(request) && !asksForBattleRoyale(request) && !sportOrZombieDrawnFlat(request); } catch { zombie = false; }
    // ⚽🏀 THE 3D SPORTS STARTERS (game-maker plan P3, E5 #3): a football or basketball request drawn in 3D gets the ready
    // match / shooting game with the shell. Cricket has its own rules kit and no starter yet; a game the request says is 2D
    // gets neither.
    const sports: { footballStarter?: boolean; basketballStarter?: boolean; cricketStarter?: boolean } = {};
    try {
      if (gameKitWants3D(request) && !namesFlatGame(request)) {
        if (FOOTBALL.test(request)) sports.footballStarter = true;
        if (BASKETBALL.test(request)) sports.basketballStarter = true;
        // 🏏 THE 3D CRICKET STARTER (game-maker plan P3, E5 #3): a cricket request drawn in 3D gets the ready batting game.
        if (cricketStarterWanted(request)) sports.cricketStarter = true;
      }
    } catch { /* no reading: the shell as before */ }
    // 🧱 THE PHYSICS SANDBOX STARTER (game-maker plan P5, E5 #12): a physics sandbox request gets the ready sandbox (crates,
    // balls, ragdolls, blasts on the kit's rigid-body physics) with the shell.
    const physicsSandbox = physicsSandboxWanted(request);
    // 🕯️ THE HORROR STARTER (game-maker plan P5, E5 #11): a horror request gets the ready first-person dark house (flashlight,
    // fuses, a stalker, an exit) with the shell.
    // A horror request that asks for a big / open world keeps the open-world starter only (one starter per game).
    const horror = horrorStarterWanted(request) && !largeWorldIntent(requestOwnWords(request)).wants;
    // 🚆 THE TRAIN SIMULATOR STARTER (game-maker plan P5, E5 #8): a train simulator request gets the ready train on a railway
    // line with stations and signals (stop at the platform, open the doors) with the shell.
    // A train simulator request that asks for a big / open world drives on the big map instead (one world per game).
    const trainSim = trainSimWanted(request) && !largeWorldIntent(requestOwnWords(request)).wants;
    // 🚌 THE BUS DRIVING SIMULATOR STARTER (game-maker plan P5, E5 #8): a bus driving request gets the ready bus on a road
    // with bus stops (stop in the bay, open the doors, passengers get on and off) with the shell.
    // A bus driving request that asks for a big / open world drives on the big map instead (one world per game).
    const busDriving = busDrivingWanted(request) && !largeWorldIntent(requestOwnWords(request)).wants;
    // ✈️ THE FLIGHT SIMULATOR STARTER (game-maker plan P5, E5 #8): a flight simulator request gets the ready aircraft, runway and
    // rings (take off, fly through the rings, land) with the shell.
    // A flight simulator request that asks for a big / open world flies over the big map instead (one world per game).
    const flightSim = flightSimWanted(request) && !largeWorldIntent(requestOwnWords(request)).wants;
    // 🧱 THE VOXEL SANDBOX STARTER (game-maker plan P5, E5 #9): a voxel / block-building request gets the ready block world
    // (break and place blocks) with the shell.
    const voxel = voxelWanted(request) && !voxelBigWorldWish(request);
    // ⚔️ THE RTS STARTER (game-maker plan P5, E5 #10): an RTS / real-time strategy request gets the ready top-down battlefield
    // (select soldiers, move and attack, build a Barracks, enemy AI, fog of war) with the shell.
    const rts = rtsWanted(request) && !largeWorldIntent(requestOwnWords(request)).wants;
    // 🧭 ONE STARTER PER GAME (owner t421u): the intent reader may append a canonical genre phrase ("[intent: first person
    // shooter game 3d]") under the user's own words ("फुटबॉल गेम"). When the two name different genres, the shell must not
    // carry two starters: the user's own words win, and the intent line only fills a gap when those words chose no starter.
    const own = requestOwnWords(request);
    if (own !== request) {
      const ownSports: { footballStarter?: boolean; basketballStarter?: boolean; cricketStarter?: boolean } = {};
      // The sport is named in the user's own words; the 3D view may come from the intent line.
      try {
        if (gameKitWants3D(request) && !namesFlatGame(own)) {
          if (FOOTBALL.test(own)) ownSports.footballStarter = true;
          if (BASKETBALL.test(own)) ownSports.basketballStarter = true;
          if (cricketStarterWanted(own)) ownSports.cricketStarter = true;
        }
      } catch { /* no reading */ }
      if (Object.keys(ownSports).length > 0) return { include, ...ownSports };
      // The user's own zombie word chose the zombie arena: the intent line does not bring in another starter (a sport, the
      // physics sandbox, or the racing road module), so the shell carries one starter (independent review of the
      // keyword-gap PR, 2026-12-05).
      if (zombieArenaFromZombieWord(own)) {
        const zombieOnly = zombie && !sportOrZombieDrawnFlat(own);
        const ownInclude = include.filter((m) => { const st = GAME_STARTERS.find((x) => x.module === m); return !st || st.genre === 'unknown'; });
        return { include: ownInclude, ...(zombieOnly ? { zombieWavesStarter: true } : {}) };
      }
      // The user's own horror word chose the horror house: the intent line does not bring in another starter, so the shell
      // carries one starter (game-maker plan P5, E5 #11).
      if (horror && horrorWordAddsHouse(own) && !namesFlatGame(own)) {
        const ownInclude = include.filter((m) => { const st = GAME_STARTERS.find((x) => x.module === m); return !st || st.genre === 'unknown'; });
        return { include: ownInclude, horrorStarter: true };
      }
      // The user's own train simulator words chose the train simulator: the intent line does not bring in another starter.
      if (trainSim && trainSimWanted(own)) {
        const ownInclude = include.filter((m) => { const st = GAME_STARTERS.find((x) => x.module === m); return !st || st.genre === 'unknown'; });
        return { include: ownInclude, trainSimStarter: true };
      }
      // The user's own flight simulator words chose the flight simulator: the intent line does not bring in another starter.
      if (flightSim && flightSimWanted(own)) {
        const ownInclude = include.filter((m) => { const st = GAME_STARTERS.find((x) => x.module === m); return !st || st.genre === 'unknown'; });
        return { include: ownInclude, flightSimStarter: true };
      }
      // The user's own RTS words chose the RTS: the intent line does not bring in another starter.
      if (rts && rtsWanted(own)) {
        const ownInclude = include.filter((m) => { const st = GAME_STARTERS.find((x) => x.module === m); return !st || st.genre === 'unknown'; });
        return { include: ownInclude, rtsStarter: true };
      }
      // The user's own voxel words chose the voxel sandbox: the intent line does not bring in another starter.
      if (voxel && voxelWanted(own)) {
        const ownInclude = include.filter((m) => { const st = GAME_STARTERS.find((x) => x.module === m); return !st || st.genre === 'unknown'; });
        return { include: ownInclude, voxelStarter: true };
      }
      // The user's own bus driving words chose the bus simulator: the intent line does not bring in another starter
      // (game-maker plan P5, E5 #8).
      if (busDriving && busDrivingWanted(own)) {
        const ownInclude = include.filter((m) => { const st = GAME_STARTERS.find((x) => x.module === m); return !st || st.genre === 'unknown'; });
        return { include: ownInclude, busDrivingStarter: true };
      }
      // The user's own words chose no starter: the intent line fills the gap with ONE starter: a sport,
      // then the physics sandbox, then the zombie arena, then the horror house, then the bus driving simulator.
      if (sports.footballStarter) return { include, footballStarter: true };
      if (sports.basketballStarter) return { include, basketballStarter: true };
      if (sports.cricketStarter) return { include, cricketStarter: true };
      if (physicsSandbox) return { include, physicsSandboxStarter: true };
      if (horror) return { include, horrorStarter: true };
      // The user's own words named another kind that has a ready starter module in the shell (the racing road, the lane
      // runner): the intent line's train, bus, flight or voxel starter does not ride beside it (one starter per game).
      if (include.some((m) => { const st = GAME_STARTERS.find((x) => x.module === m); return !!st && st.genre !== 'unknown'; })) return { include };
      if (trainSim) return { include, trainSimStarter: true };
      if (busDriving) return { include, busDrivingStarter: true };
      if (flightSim) return { include, flightSimStarter: true };
      if (voxel) return { include, voxelStarter: true };
      if (rts) return { include, rtsStarter: true };
    }
    // ⚽🧟 ONE STARTER PER GAME, also for the user's own mixed words ("zombie football game"): a sport starter wins over the
    // zombie arena, so the shell never carries two starters.
    // The physics sandbox starter wins over the zombie arena too, the same order the intent-line rule uses (sport, then the
    // physics sandbox, then the zombie arena).
    const zombieOnly = zombie && !sports.footballStarter && !sports.basketballStarter && !sports.cricketStarter && !physicsSandbox && !horror && !busDriving && !trainSim && !flightSim && !voxel && !rts;
    const horrorOnly = horror && !sports.footballStarter && !sports.basketballStarter && !sports.cricketStarter && !physicsSandbox;
    const busOnly = busDriving && !sports.footballStarter && !sports.basketballStarter && !sports.cricketStarter && !physicsSandbox && !horror;
    const trainOnly = trainSim && !sports.footballStarter && !sports.basketballStarter && !sports.cricketStarter && !physicsSandbox && !horror && !busDriving;
    const flightOnly = flightSim && !sports.footballStarter && !sports.basketballStarter && !sports.cricketStarter && !physicsSandbox && !horror && !busDriving && !trainSim;
    const voxelOnly = voxel && !sports.footballStarter && !sports.basketballStarter && !sports.cricketStarter && !physicsSandbox && !horror && !busDriving && !trainSim && !flightSim;
    const rtsOnly = rts && !sports.footballStarter && !sports.basketballStarter && !sports.cricketStarter && !physicsSandbox && !horror && !busDriving && !trainSim && !flightSim && !voxel;
    return { include, ...(zombieOnly ? { zombieWavesStarter: true } : {}), ...sports, ...(physicsSandbox ? { physicsSandboxStarter: true } : {}), ...(horrorOnly ? { horrorStarter: true } : {}), ...(busOnly ? { busDrivingStarter: true } : {}), ...(trainOnly ? { trainSimStarter: true } : {}), ...(flightOnly ? { flightSimStarter: true } : {}), ...(voxelOnly ? { voxelStarter: true } : {}), ...(rtsOnly ? { rtsStarter: true } : {}) };
  }
  return undefined;
}

/** One recipe's outcome, as the route's dispatch returned it. */
export interface GameKitSeedResult {
  recipe: string;
  ok: boolean;
  /** The tool result the model would have received had it called the recipe itself. */
  content: string;
  /** How long this recipe took in the seed, in ms (Q-3232). */
  ms?: number;
}

/** How much of one recipe's own instructions the handoff carries. Bounded so a future recipe cannot flood the prompt. */
export const HANDOFF_RECIPE_CHARS = 6_000;

const WRITE_LINE = /^(?:Created|Updated|Unchanged)\s+(\S+)/;

/**
 * A recipe's tool result, made compact for the build prompt: the per-file "Created …" lines become one
 * "Wrote:" line, and the rest — the recipe's own instructions, the layer note and the install outcome —
 * is kept as the model would have read it. PURE.
 */
export function compactRecipeResult(content: string): string {
  const lines = String(content ?? '').split('\n');
  const wrote: string[] = [];
  const rest: string[] = [];
  for (const [i, line] of lines.entries()) {
    const m = WRITE_LINE.exec(line.trim());
    if (m) { wrote.push(m[1]); continue; }
    // The recipe's own header ("Wired the game runtime:") says nothing the block heading does not.
    if (i === 0 && /:\s*$/.test(line)) continue;
    rest.push(line);
  }
  const body = rest.join('\n').trim();
  const clipped = body.length > HANDOFF_RECIPE_CHARS ? `${body.slice(0, HANDOFF_RECIPE_CHARS)}\n…(cut — read the files themselves for the rest)` : body;
  return [wrote.length ? `Wrote: ${wrote.join(', ')}` : '', clipped].filter(Boolean).join('\n');
}

/**
 * The block prepended to the build prompt after the seed. It states only what is on disk: the recipes that
 * ran and what each wrote. A recipe that failed is named with the call that runs it, so the builder is
 * never told a file exists that does not. '' when nothing was laid down. PURE.
 *
 * `flat` is the route's own reading (`!wantsSceneObjects(prompt)`): a board, card, puzzle or quiz game is
 * told it is 2D ON PURPOSE; any other game laid down without the 3D layer is told the request did not say
 * 3D, and how to add the 3D recipes itself if the game truly needs them — never "this is 2D" as a fact the
 * platform does not have.
 */
/** The builder's instruction when the platform laid the Athree map down: build IN that world, with the recipe's own usage notes. PURE. */
export function athreeMapHandoff(recipeResult: string): string {
  const usage = String(recipeResult ?? '').trim().slice(0, 3000);
  return '🗺️ THE BIG MAP IS ALREADY IN src/game/athree/ — NavBharatAI\'s Athree world (streaming terrain, sea level, plants, safe'
    + ' spawn points, physics height data), laid down because this game needs a large world. Build the game IN it: put the'
    + ' player on its ground (its height function, never y = 0), use its spawn points for players, enemies and loot, and stream'
    + ' it around the player. NEVER replace it with a flat ground plane, a grid, a small arena or terrain of your own.'
    + (usage ? `\nHow to use it (from the recipe):\n${usage}` : '');
}

/**
 * 🔓 WHAT THE USER CLEARLY ASKS FOR IS DONE — every "never" in a game rule is a guard for requests that do NOT ask for that
 * change, never a refusal of one that does (admin 2026-11-22, verbatim: "isko aur flexible aur strong karo! user koi bhi game
 * banaye kuch bhi edit/update karwa sake!!"). 🧬 THE CLASS: protective rules written as cages ("NEVER write your own camera",
 * "DO NOT rewrite src/App.tsx's world", "the kit is never edited") read by a builder as bans on the user's own explicit
 * request — so "apna camera chahiye" or "poora world badal do" was refused, or done and then put back. The growth guard
 * (growthGuard.ts) opens exactly the parts a request names, by name or by what they do; this line tells the builder the same,
 * and how to make the change through the kit's own options first. Said wherever a game rule says "never". The ask-when-
 * unclear rule (GAME_NO_GUESS_RULE) is untouched: this is only for what is CLEAR.
 */
export const GAME_ASKED_CHANGE_WINS = '🔓 THE USER\'S CLEAR REQUEST WINS. Every "never" / "do not" in these game rules protects the parts a'
  + ' request does NOT ask about. When the user clearly asks to change one of them — a feature, a place, src/App.tsx, the camera, the'
  + ' controls, the HUD, any kit file ("apna camera chahiye", "first-person view karo", "joystick bada karo", "App.tsx ka layout badlo",'
  + ' "poora world badal do", "poora game badal do", "jo chahe badlo") — do exactly that, fully; never refuse it, never quietly do'
  + ' something smaller. Use the kit\'s own option first (a camera view is options={{ camera: \'first-person\' | \'third-person\' |'
  + ' \'top-down\' | \'side-scroller\' | \'chase\' | \'orbit\' | \'fixed\' | \'cinematic\' }} on <OpenWorldGame> / <GameCanvas>); where'
  + ' no option does it, edit THAT kit file in this game — never write a second copy beside it. Change only what was asked.';

/**
 * 🧩 HOW A GAME GROWS (admin 2026-11-21: "user jo chahe game me judwaye, usi game me judta chala jaye, kuch bhi tute na …
 * 10-100 kitne bhi"). A game that is one big setup() is rewritten on every request, and each rewrite can break what worked.
 * A game that is a LIST of features grows by one file and one line per request; nothing else is edited, and the kit runs
 * each feature inside its own guard (play/features.ts). Said on the first build AND on every later turn of a game that has
 * the list (gameTurnHandoff), because the turn that adds the 30th thing is the one that must not touch the other 29.
 */
export const GAME_FEATURES_RULE = '🧩 THIS GAME GROWS BY FEATURES. Everything the game has is one small file under src/game/features/'
  + ' (export default defineFeature({ id, about, needs?, setup, update }) from src/game/play/features.ts) listed in src/game/features/index.ts.'
  + ' Give every feature about: the words the user used for it and would use again, in English AND in their language'
  + ' (about: [\'police\', \'sipahi\', \'chase\']) — the platform reads them to know which part a later request means.'
  + ' To ADD what the user asks for: create ONE new feature file and add ONE line to that list. To CHANGE a thing: edit only that'
  + ' feature\'s file. To REMOVE it: take it out of the list. NEVER rewrite, merge or move the other features, src/App.tsx or the kit for a'
  + ' request that does not name them — a feature another one builds on is named in needs and read with api.get(id), never copied.'
  + ' Each feature is guarded: one that throws is switched off and named in the console ("[feature <id>] …") while the rest of the game'
  + ' keeps running, so read the console after adding one. ' + GAME_ASKED_CHANGE_WINS;
export const GAME_FEATURES_INDEX_FILE = 'src/game/features/index.ts';

/**
 * 🗺️ HOW A MAP GROWS (admin 2026-11-21: "user 1-1 kar ke ya ek sath kayi map jod ke ek bada giant map bhi banwa sakta hai;
 * user agar bole map / jameen bada karo, ya racing game me bole track / road bada karo — to intention ke anusar new map /
 * road add hote rahe"). The map is a LIST too: each place is one entry in src/game/world.ts, on its own levelled ground. The
 * rule maps the user's WISH to the smallest change that fulfils it, and is said on every turn of a game that has the file.
 */
export const GAME_WORLD_FILE = 'src/game/world.ts';
/** The lands the current kit knows (play/openWorld.ts LandKind), in the order the rule names them. */
const KIT_LANDS = ['desert', 'jungle', 'mountain', 'snow', 'beach', 'grassland'] as const;
/** What THIS project's own map file can do — read from the file itself, never assumed from the current kit. PURE. */
export interface WorldCapabilities { lands: string[]; joinTo: boolean; custom: boolean; spread: boolean; maxRegions: number }
export const GAME_OPEN_WORLD_FILE = 'src/game/play/openWorld.ts';
/**
 * 🧬 THE RULE STATES ONLY WHAT THE PROJECT'S OWN KIT CAN DO (Q-3301 — failedbr #2494, 2026-11-22). The rule described lands
 * (desert, jungle …) and joinTo, but that project's play/openWorld.ts was an older copy whose RegionKind was 'city' | 'town' |
 * 'village': the builder wrote regions its own kit rejected, fought six to eleven type errors, and made features that pretended
 * to grow the map. The class: an instruction that describes the CURRENT kit, said to a project holding ANOTHER version. So the
 * capabilities come from the file. A project without the file (a first build, or a read-back that missed it) gets the current
 * kit's — that is what the platform writes. PURE.
 */
export function worldCapabilities(openWorldSource: string | null | undefined): WorldCapabilities {
  if (typeof openWorldSource !== 'string') return { lands: [...KIT_LANDS], joinTo: true, custom: true, spread: true, maxRegions: MAX_PLACES };
  const src = openWorldSource;
  const landUnion = /export\s+type\s+LandKind\s*=\s*([^;]+);/.exec(src)?.[1] ?? '';
  const lands = KIT_LANDS.filter((k) => new RegExp(`'${k}'`).test(landUnion));
  const regionUnion = /export\s+type\s+RegionKind\s*=\s*([^;]+);/.exec(src)?.[1] ?? '';
  const max = /MAX_REGIONS\s*=\s*(\d+)/.exec(src);
  return { lands, joinTo: /\bjoinTo\?\s*:/.test(src), custom: /'custom'/.test(regionUnion), spread: /\bspreadMeters\?\s*:/.test(src), maxRegions: max ? Math.min(MAX_PLACES, Number(max[1])) : 12 };
}
/** What each land does to the ground — the words the rule says about a land the kit has. */
const LAND_LOOK: Record<string, string> = { desert: 'sand', jungle: 'dense trees', mountain: 'rising mountains', snow: 'snow', beach: 'beach', grassland: 'an open grass field — grass to the horizon, no trees' };

/** The map rule for THIS project, from its own play/openWorld.ts (see worldCapabilities). PURE. */
export function gameWorldRule(openWorldSource?: string | null): string {
  const cap = worldCapabilities(openWorldSource);
  const lands = cap.lands;
  const missing: string[] = [];
  const parts: string[] = [];
  parts.push(`🗺️ THIS GAME'S MAP GROWS BY REGIONS (src/game/world.ts → WORLD.regions; places: city, town, village${lands.length ? `; lands: ${lands.join(', ')}` : ''}). Read what the user`
    + ' WANTS, not the words: "map / zameen bada karo", "aur jagah chahiye", "ek aur shehar / gaon jodo", "duniya chhoti hai" → ADD one'
    + ' region per place asked for (several at once when they ask for several; a new id each; toward: north / east / … when they say where),'
    + ' and never edit or remove the regions already there. "Zyada traffic / log" → edit ONLY that region\'s own entry (city: { traffic:'
    + ' { count }, people: { count }, parkedCars }).');
  // failedbr #2495: "un citys ko jod jod ke copy clone kar ke" — the builder added SEPARATE cities; no city grew.
  if (cap.joinTo) {
    parts.push('ONE CITY BIGGER — "yeh shehar bada karo", "city ko bada karo", "city ka size badhao", "shehar ko copy / clone / duplicate kar'
      + ' ke jodo", "city ko merge karke bada karo" → GROW that city with joined tiles: add { id: \'main-city-2\', kind: \'city\', joinTo:'
      + ' \'main-city\' } (several for "bahut bada"; toward: east / north … when they say where) — each tile is a new block of streets and'
      + ' buildings edge to edge with the city, the streets carried straight on. A copy that is NOT joined is a separate city far away and'
      + ' makes no city bigger. A SEPARATE place only when they ask for a new / another / alag city or a number of cities ("4 city ho").'
      + ' If you cannot tell whether they want one city bigger or more cities, or which city, ask (one short question) and change nothing.');
  } else {
    missing.push('grow a city by joined tiles (joinTo)');
  }
  // failedbr #2488: asked for "a village, a desert, a jungle and a mountain", the builder added three TOWNS named "Desert",
  // "Jungle" and "Mountain". A name is not a land: a land is its own kind now, and the map really is that land there.
  if (lands.length) {
    parts.push(`A ${lands.join(' / ')} is a LAND region: { id, kind: ${lands.map((k) => `'${k}'`).join(' | ')},`
      + ` toward?, radius? } — the ground there really becomes that land (${lands.map((k) => LAND_LOOK[k]).join(', ')}).`
      + (cap.joinTo ? ' A land RIGHT NEXT TO a place or another land ("shehar ke bagal me registan", "city se laga hua jungle", "शहर के पास रेगिस्तान",'
        + ' "gaon ke peeche pahad", "a desert next to the city", "snow beside the mountains") → add joinTo: \'<that region id>\' (toward: the'
        + ' side, when they say it): it lies against that place\'s edge, no plain strip and no highway between; without joinTo a land is'
        + ' spread out as before.' : '')
      + ' NEVER add a town and name it "Desert"/"Jungle"/"Mountain".'
      + (lands.includes('grassland') ? ' "Ghas ka maidan", "khula maidan", "field", "meadow", "grassland" → { kind: \'grassland\' } — never a feature that draws a green circle or lays a grass texture.' : ''));
  }
  for (const k of KIT_LANDS) if (!lands.includes(k)) missing.push(`a ${k} land (kind '${k}')`);
  const together = lands.length ? 'places and lands together' : '';
  const olderNote = cap.maxRegions >= MAX_PLACES ? `an older ${GAME_OPEN_WORLD_FILE} reads only its own MAX_REGIONS, ${OLD_MAX_PLACES}` : '';
  const note = [together, olderNote].filter(Boolean).join('; ');
  parts.push(`The WHOLE map's land is WORLD.style. Up to ${cap.maxRegions} regions${note ? ` (${note})` : ''}`
    + (cap.maxRegions >= 100 ? ' — a whole universe; only the nearest cities are built while playing, so a big list costs nothing until it is reached.' : '.'));
  // failedbr #2490: "is map ko 50x bigger banao … isi ko duplicate kar ke merge karo" — the builder stretched sizeMeters (the SAME
  // terrain, 7× wider) to the 1000 km cap and stopped at 12 places, all near the start. Bigger means MORE places, not a stretch.
  parts.push(`"Map N guna / N× bada karo", "universe banao", "aur maps jodo" → ADD regions (several at once, a mix of places${lands.length ? ' and lands' : ''}, spread`
    + ` in every direction) up to ${cap.maxRegions} — NEVER raise sizeMeters to make the map bigger (it only stretches the same land).`);
  // failedbr #2494 autopsy: "4 bade map jod ke ek bada giant world" became places spread 2.6–3.5 km apart, each on its own
  // levelled ground at its own height — the user saw maps that never joined. JOINED INTO ONE means edge to edge.
  if (cap.joinTo) {
    parts.push('JOINED INTO ONE — only when the maps are to BECOME ONE map ("N map jod ke ek (bada) map / world banao", "sab maps ko jod ke ek'
      + ' hi map bana do", "ek hi map bana do", "mila ke ek karo", "chipka ke ek kar do", "join / merge the maps into one world") → the'
      + ' places stand EDGE TO EDGE, never kilometres apart: each place asked for is a'
      + ' joined tile of the FIRST region, { id: \'<new id>\', kind: \'city\', joinTo: \'<first region id>\', toward?: \'east\' … }'
      + ' (one ground level, the streets carried straight on; a village or town look is city: { style: \'town\' } on that tile),'
      + (lands.length ? ' and a land asked for in the same breath is a land region JOINED to it, { id, kind: \'desert\' …, joinTo: \'<first region id>\' }'
        + ' (it lies right against the city\'s edge; where that side is water the kit lays it nearby and says so in the console).' : '')
      + ' The word "ek" alone NEVER means this, and these keep the spread behaviour above: "ek aur map jodo", "ek naya map jodo", "ek'
      + ' desert map jodo" ADD one spread place or land; "aur maps jodo" / "map bada karo" ADD spread places; "sab shehron ko aapas me'
      + ' road se jodo" means ROADS between the places (the kit\'s highways already join every place), not moving them edge to edge.');
  }
  parts.push('"Isi map ko'
    + ' duplicate karke jodo" → add copies of the existing regions with new ids (same kind and the same city options), spread around'
    + ' the original — copies of the whole MAP; copies to make one CITY bigger are joined tiles (above).');
  // failedbr #2495: "map ko 40km*40km banao" was ignored, and the reply still said "all conditions met".
  if (cap.spread) {
    parts.push('A SIZE THE USER NAMES ("map 40km*40km banao", "50 km ka map") is never ignored: WORLD.spreadMeters = that many metres'
      + ' (40 km → 40000) lays the places across that square; the platform sets it itself when the request is clear — then do not change'
      + ' it. The most is 1000 km: above that, say so plainly. Never claim a size or a number of places the map does not have.');
  } else {
    missing.push('lay the places across a size the user names (spreadMeters)');
  }
  if (cap.custom) {
    parts.push('A MAP THE USER ATTACHED (a .glb / .gltf / .obj, loose or in a .zip — it lands at public/models/<name>.glb) and asks'
      + ' to add ("isse north me jod do", "@add kar do") → ONE region { id, kind: \'custom\', model: \'<name>\', toward?, size? } (size = metres'
      + ' across, default 400); the map loads it when the player comes near and joins it by road. An .fbx or a game-engine project cannot be'
      + ' loaded in a web game: tell the user to export it as .glb first.');
  } else {
    missing.push('add a map the user attached (kind \'custom\')');
  }
  // failedbr #2494: regionExpansion, giantWorld, worldStreamer — features that "added regions" while WORLD.regions never changed.
  parts.push('A FEATURE CANNOT ADD A PLACE OR MAKE THE MAP BIGGER: the map is laid from WORLD.regions before the first frame, and a feature'
    + ' only gets the world that is already there. Never write a feature that claims to add regions, expand, stream or enlarge the map —'
    + ' the change goes in src/game/world.ts or it is not made. Never build a place by hand beside the list, and never replace the'
    + ' map to make it bigger.');
  // Map expansion item 6: a sports ground or venue is a place ON the map, at its real size, on its own level ground.
  if (typeof openWorldSource !== 'string' || /'venue'/.test(openWorldSource)) {
    parts.push('A SPORTS GROUND / VENUE on the map ("cricket ground jodo", "football ka maidan banao", "शहर में स्टेडियम बनाओ", "stadium next'
      + ' to the city", "race track / circuit add karo", "ek arena banao") → ONE region { id, kind: \'venue\', venue: \'cricket-ground\' |'
      + ' \'football-field\' | \'stadium\' | \'race-circuit\' | \'arena\', joinTo?: \'<region id>\' (beside that place, when they say'
      + ' next to / in / near it), toward?, size? } — standard size (size = metres along its longer side), marked out, on level dry'
      + ` ground, joined by road. It counts toward the ${cap.maxRegions}. Not a venue: "cricket game banao", "football khelna hai", "racing game`
      + ' banao" ask for the GAME itself, not a ground added to the map.');
  } else {
    missing.push('add a sports ground or venue (kind \'venue\')');
  }
  if (missing.length) {
    parts.push(`⚠️ THIS GAME'S MAP FILE (src/game/play/openWorld.ts) is an older or edited copy and CANNOT: ${missing.join('; ')}. Do not write`
      + ' those into src/game/world.ts (the game will not compile) and do not fake them with a feature or a hand-made shape: do what it CAN'
      + ' do, then tell the user plainly, in their language, which part this game\'s map cannot do yet.');
  }
  return parts.join(' ');
}
/** The rule for the current kit — what a first build and every project holding the current play/openWorld.ts gets. */
export const GAME_WORLD_RULE = gameWorldRule();
/**
 * 🌱 A FEATURE NEVER LAYS MAP-SCALE LAND IN AN OPEN WORLD (failedbr #2495/#2501 autopsy: asked for a grass field in the middle,
 * the builder added a feature with a flat 2 km PlaneGeometry at y = -0.1, not anchored; the hilly map's slopes cut through it
 * and the sea showed grass under it — the user saw maps "on different planes"). Said on every turn of a game that has BOTH
 * the features list and src/game/world.ts (an open world), never in other games. Only MAP-SCALE land is banned (about 300 m
 * or more, or a flat plane at a fixed y that neither follows heightAt nor is anchored); a sized ground object the user asks
 * for — a cricket ground, a football field, a court, a pool or talaab, a parking lot, a race track — is allowed and built
 * (re-review 2026-11-23: the first wording over-blocked those, and forbade water outright).
 */
export const OPEN_WORLD_FEATURE_GROUND_RULE = '🌱 IN THIS OPEN WORLD A FEATURE NEVER LAYS MAP-SCALE LAND: no plane of about 300 m or more across'
  + ' spread as ground, grass, terrain or sea, and no flat plane at a fixed y (0, -0.1) that neither follows world.heightAt nor is'
  + ' anchored with world.place — the map\'s hills, sea and levelled places sit at their own heights, so such a plane floats over'
  + ' valleys, the hills cut through it, and it stays behind when the world re-centres. A different land ("registan", "jungle",'
  + ' "pahad", "barf", "beach" / desert, jungle, mountain, snow, beach) is a LAND region in src/game/world.ts; roads between places'
  + ' are the kit\'s highways (world.highways). A SIZED GROUND OBJECT IS FINE and is built as asked: a cricket ground, a football'
  + ' field, a court, a swimming pool, a talaab / pond, a parking lot, a race track or a grass field ("ghaas ka maidan") is a'
  + ' feature at its real size (under about 300 m), put down with world.place(object, x, z) (WORLD metres) so it sits on the'
  + ' ground there and follows world.heightAt(x, z); its water, grass or tarmac is part of it. Signs, decals, screens, markers and'
  + ' the HUD are fine too. GRASS, FLOWERS OR BUSHES a feature scatters go ONLY where map.world.plantableAt(x, z) is true — never'
  + ' where surfaceAt says \'grass\' (a city\'s streets read as grass there), so nothing green ever grows on a road.';
/**
 * 🛑 NOTHING IS CHANGED ON A GUESS (admin 2026-11-21, verbatim: "andaze se kuch bhi change/update na ho. Jab bhi baat clear
 * na ho, to user se puch li jaye"). A game that already works is changed only for what the user clearly asked; where the
 * request can mean two things, the builder asks instead of choosing. Said on every turn of a game that grows by lists.
 */
export const GAME_NO_GUESS_RULE = '🛑 NEVER CHANGE THIS GAME ON A GUESS. If the request can mean more than one thing in THIS game — which character, car,'
  + ' place or feature it is about; "isko accha / better karo" without saying what; a word that fits two parts, or none — do NOT pick one and do NOT'
  + ' change that part. Do everything that IS clear, then ask ONE short question in the user\'s language that names the choices (for example: "Kaun sa'
  + ' badlun — police ki gaadi ya aapki apni gaadi?"). Never fill a gap with your own idea of what they probably meant, never change a number, colour,'
  + ' name or behaviour nobody asked about, and never question a request that is already exact.';
/** Who the player is lives in ONE file, so replacing the character never touches the game. */
export const GAME_PLAYER_FILE_PATH_IN_GAME = 'src/game/player.ts';
/**
 * 🧍 Said on every turn of ANY game that has src/game/player.ts (projectGrowthRules) — the open world, the endless runner,
 * a fighting/boxing game or any game the builder wrote on the shell (2026-11-22: "Use as my character" in ALL games). Each
 * of them reads that file by itself, so the character is changed there and nowhere else, whatever the request's words.
 */
export const GAME_PLAYER_RULE = '🧍 THIS GAME\'S PLAYER CHARACTER IS src/game/player.ts (PLAYER). The game reads it BY ITSELF (the kit shell, the open'
  + ' world and the endless runner all do) — never wire it, never pass it around, never build a second player. "Character badlo",'
  + ' "hero ko lal kapde / lamba / mota karo", "mera character ye wala", "boxer ko ye model do", "use my model as the player" → edit ONLY'
  + ' that file. A different LOOK of the same person → PLAYER.look ({ height, build, skin, hair, shirt, trousers, shoes }; colours'
  + ' 0xRRGGBB). The user\'s OWN model (they attached a .glb/.gltf/.obj/.fbx or a zip — the [USER MODELS ADDED] note names it, e.g.'
  + ' public/models/hero.glb) → PLAYER.file = \'/models/hero.glb\' and PLAYER.model = null. A character FROM THE LIBRARY (the request'
  + ' names a library id, or asks for a ready model: knight, zombie, boxer, animal…) → first add_library_models with that exact id/subject,'
  + ' then set PLAYER.model to the subject it was saved under and PLAYER.file = null. SOMETHING IN THE HAND (a gun, rifle, pistol, sword,'
  + ' bow, shield…: "hero ke haath me gun do") → the SAME two steps: first add_library_models with that item, then PLAYER.holds ='
  + ' { right: \'<the subject it was saved under>\' } (left for a shield). holds only shows a SAVED model; a name the game has not saved'
  + ' leaves the hand empty. Size → PLAYER.modelHeight (metres); a model that'
  + ' faces backwards → turn: 180; a clip the game does not recognise by name → moves: { punch: \'<its clip name>\' } using the model\'s'
  + ' OWN clip names. "Wapas purana character" → model: null and file: null. MOVES: the model plays its own clips (idle, walk, run,'
  + ' jump, punch, kick, block, hit, die…); a move it does NOT have is never faked — the game says so on screen — so tell the user'
  + ' plainly which moves their character lacks (the [USER MODELS ADDED] note and the library list its clips). For a move the kit'
  + ' person has no button pose for (block, die, slide), call playMove(ctx, \'block\') from ./play/playerBody. A racing game\'s player is'
  + ' its car and a first-person game shows no body: say so instead of editing this file. Unless the user clearly asks for it (e.g.'
  + ' "apna player khud banao", "poora game badal do"), do not hide or replace the kit\'s hero by hand and do not touch the map, the'
  + ' controls or the features just to change the character — a clear request from the user always wins. If the library does not have'
  + ' what was asked, say so and change PLAYER.look instead.';
/**
 * 🏁 RACING STARTS ON THE ROAD LIBRARY — AND THE USER MAY CHANGE ANY OF IT (admin 2026-11-22, verbatim: "user puri racing game
 * ko bhi AI se modified karwa sake, jaise chahe sab free hand do!"). The old rule ended "Never hand-build a second track", which
 * turned the library into a cage: a user who attached their own track or car had no way in. The library is the DEFAULT; a
 * clear request wins. The user's car and track each live in one small file the starter reads by itself
 * (kit play/raceCustom.ts), so a change is one edit, and a model that cannot be used is said on screen, never faked.
 */
export const RACE_ROAD_RULE = '🏁 THIS RACE STARTS ON THE ROAD LIBRARY (<RacingRoadGame>: twelve road maps joined into one endless road). The library is'
  + ' only the STARTING POINT — anything the user clearly asks about the race is done. Map each request to its path:'
  + ' (1) THEIR CAR is src/game/car.ts (export const CAR: CarChoice from \'./play/raceCustom\'; RacingRoadGame reads it by itself — create the'
  + ' file when it is missing): "gaadi neeli karo" → CAR.color (0xRRGGBB); "tez karo" / handling → CAR.tuning { maxSpeed (m/s; 25 ≈ 90 km/h),'
  + ' accel, brake, steerRate }; "meri gaadi ye wali kar do" with a 3D model the user ATTACHED → CAR.model = its project path exactly as the'
  + ' [USER MODELS ADDED] note names it (\'public/models/<name>.glb\'); a LIBRARY car → add_library_models first, then CAR.model = the subject it'
  + ' was saved under; size → CAR.modelLength (metres); a model that drives backwards → CAR.modelYaw: 180; floating or sunk wheels → CAR.modelLift;'
  + ' "wapas purani gaadi" → model: null. The kit keeps the driving, the camera and the wheels-on-road physics; only the look becomes the model.'
  + ' (2) THEIR OWN TRACK (an attached .glb/.gltf/.obj/.fbx, or a zip of one) is src/game/track.ts (export const TRACK: TrackChoice): TRACK.model ='
  + ' its project path, laps → TRACK.laps, its size → TRACK.size (metres), the other direction → TRACK.reverse. The game makes it the ground,'
  + ' reads the racing line from the road and runs laps, the position and the rivals on it — or says ON SCREEN why it cannot (then pass TRACK.line'
  + ' as [x, z] points, or TRACK.roadNames, and tell the user; never fake a line). "Wapas library wala road" → TRACK.model: null.'
  + ' (3) THE LIBRARY ROAD: "track / road bada karo", "lambi race" → raise finishKm (finishKm={null} for a road that never ends); "race chhoti karo"'
  + ' → lower finishKm; "aur gaadiyan" / "kam gaadiyan" → opponents (0–7); a course of their own design → the plan prop (createRacingRoadPlan, or a TrackPlan of pieces).'
  + ' (4) ANYTHING ELSE — weather, time of day, camera, HUD, rules, sounds, colours, a new mode — change it in code as asked: edit'
  + ' src/game/RacingRoadGame.tsx itself where its props do not reach. Never refuse or water down a clear request because the library lacks it,'
  + ' never swap the user\'s car or track for the library\'s without saying so, and where a prop or these two files already do the asked change, use them.'
  + ' If a request can mean two things (which car, which part), ask one short question instead of guessing.';

/**
 * The builder's instruction when the platform mounted the open-world starter: the game ALREADY plays, so the builder adds
 * to it. failedbr #2485: told only "build the game IN the map", a weak builder wrote CustomGame.tsx, its own
 * characterController.ts and WorldSetup.ts beside the kit, and never joined them to the map.
 */
export const OPEN_WORLD_HANDOFF = '🗺️ THE GAME ALREADY PLAYS ON THE BIG MAP. src/App.tsx renders <OpenWorldGame> (src/game/OpenWorldGame.tsx): the kit\'s'
  + ' animated player is standing on NavBharatAI\'s Athree map — on a street of its city when the game has one — with the follow camera,'
  + ' the joystick and keys, streaming terrain, traffic, people and parked cars to get into (Use / E). Unless the user asks for it,'
  + ' do not rewrite src/App.tsx\'s world, and NEVER write a second world, ground, player, character controller, camera or game component'
  + ' beside it (no CustomGame, no WorldSetup, no characterController of your own): a different one the user asks for is made by'
  + ' changing the kit\'s own, in this game. ' + GAME_FEATURES_RULE + ' ' + GAME_WORLD_RULE + ' ' + OPEN_WORLD_FEATURE_GROUND_RULE + ' In a feature, setup(ctx, world) adds things with'
  + ' world.place(object, x, z) (WORLD metres, on the ground) and update(ctx, world, dt) runs its rules with world.playerWorld();'
  + ' world.city gives the city, its traffic, people, parked cars and'
  + ' toWorld(x, z); world.heightAt(x, z) is the ground — never y = 0. The corner map (roads, named places; tap or M for the full'
  + ' map with pan, zoom and a waypoint) is the kit\'s: never draw your own — change it with <OpenWorldGame map={{ corner: \'right\','
  + ' size: 200, names: false, range: 400, fullMap: false }} /> as the user asks, or map={false} to turn it off.';

/** The builder's instruction for the preview's Tune panel (kit core/tuning.ts). */
export const TUNING_RULE = '🎚️ TUNABLE NUMBERS: declare the numbers a creator will want to adjust by playing — player speed, jump height, '
  + 'gravity, enemy count and speed, spawn rate, difficulty, time limits — with tunable(key, default, { label, min, max }) from '
  + 'src/game/core/tuning.ts, and read handle.value every frame (never copy it once). NavBharatAI\'s preview shows each as a slider '
  + 'and saves the chosen values into src/game/tuning.values.ts; never edit that file by hand and never hard-code those numbers.';

export function gameKitHandoffBlock(results: readonly GameKitSeedResult[], opts: { flat?: boolean; contract?: string; endlessRaceCourse?: boolean; request?: string } = {}): string {
  const done = results.filter((r) => r.ok);
  if (done.length === 0) return '';
  const failed = results.filter((r) => !r.ok);
  const has = (recipe: string): boolean => done.some((r) => r.recipe === recipe);
  // The PLAN was 3D (either 3D recipe was run, whatever its outcome) — never decided from successes alone,
  // or a failed shell would have the block call a game with the 3D layer on disk "2D, no 3D layer".
  const threeD = results.some((r) => r.recipe === 'generate_game_3d' || r.recipe === 'generate_game_shell');
  const vfx = done.find((r) => r.recipe === 'generate_game_vfx');
  const soundOnly = !!vfx && !/src\/game\/fx\/particles\.ts/.test(vfx.content);
  const twoD = [
    opts.flat
      ? 'This game is drawn in 2D on purpose — no 3D layer and no 3D shell were laid down.'
      : 'The request does not say this game is 3D, so no 3D layer and no 3D shell were laid down.',
    'Draw it with React (or one 2D canvas), driven by the fixed-timestep loop and the input in src/game/core/,'
      + ' and make every control a real button or pointer event so it plays by touch.',
    opts.flat
      ? ''
      : 'Only if the game truly needs a 3D world, run run_recipe({ name: "generate_game_3d" }) and then'
        + ' run_recipe({ name: "generate_game_shell" }) yourself before you use anything from them.',
    soundOnly
      ? 'The effects layer is SOUND ONLY here (src/game/fx/audio.ts and its synth.ts voices): its particle system'
        + ' is three.js and was left out on purpose, so draw visual effects with CSS or the 2D canvas and never'
        + ' import src/game/fx/particles or src/game/fx/feedback.'
      : '',
  ].filter(Boolean).join(' ');
  const head = [
    '[BUILD ON THE GAME KIT — IT IS ALREADY IN src/game] Before your first turn NavBharatAI ran these game',
    `recipes for this request: ${done.map((r) => r.recipe).join(', ')}. Their files are on disk NOW. Do NOT run`,
    threeD
      ? 'them again, and NEVER write a second game loop, input system, camera, meta/best-score store, particle'
        + '\nsystem or audio engine — import the ones in src/game (and src/audio). Build ONLY the game itself: its'
      : 'them again, and NEVER write a second game loop, input system, meta/best-score store or audio engine —'
        + '\nimport the ones in src/game (and src/audio). Build ONLY the game itself: its',
    'rules, levels, content and screens, in your own files under src/game/<your-game>/, wired into src/App.tsx.',
    threeD
      ? 'This is a 3D game.'
        + (has('generate_game_shell')
          ? ' Render it with <GameCanvas> from src/game/GameCanvas.tsx and put your game in its setup() and update().'
            + ' For a car, bike or ridden animal, call ctx.follow(vehicle) in setup() so the camera stays BEHIND it.'
            + (/src\/game\/LaneRunnerGame\.tsx/.test(done.find((r) => r.recipe === 'generate_game_shell')?.content ?? '')
              ? ' This is an ENDLESS RUNNER and its game is already on disk: render <LaneRunnerGame title="…" /> from src/game/LaneRunnerGame.tsx'
                + ' (lanes, obstacles, jump, slide, coins, swipes, start screen, game over) and make it the user\'s game through its props'
                + ' (colours, title, lanes, speed) or createLaneRunnerScene(). A follow-up that asks to change the character, the rules, a level, the graphics, the sounds or the controls edits LaneRunnerGame.tsx; do not refuse it as a template limit.'
              : '')
          : ' For a car, bike or ridden animal, keep the camera BEHIND it, opposite its nose.')
        + (has('generate_game_3d')
          ? ' Move a vehicle with driveVehicle(...) and createVehicleState(...) from src/game/three/objects.ts (they'
            + ' own steering, starting speed and contact with the world), and build objects with the kit factories.'
            + ' An action, shooter or open-world game calls createActionTown() (at least 100 houses, varied, instanced until the player is near). A bullet stops at the first collider: armBulletCollision(scene) from src/game/play/bulletCollision.ts (the shell does this), hitscan for an instant shot, and lineOfSight before an enemy shoots. pierce: true only when the user asked for wallbang, piercing or x-ray bullets. One house is createHouse({ enterable: true }) or createEnterableHouse(). For an existing house edit, preserve its position and update its existing house factory options: roofColor accepts a hex number, sideDoor accepts "left" or "right" and adds a usable second entrance. For realistic games choose reviewed high-detail materials and meshes that match the scene; use mobile quality tiers for texture resolution and distant detail. enterableShellFor(model) wraps a solid library mesh. The shell wires E and the phone Use button. Legacy createHouse() is solid scenery, not enterable.'
            + ' Kit buildings, tree trunks and terrain are collidable automatically. Mark custom walls, stairs and'
            + ' platforms with markWorldCollider(mesh) from src/game/three/collision.ts. For custom movers,'
            + ' use sweepWorldCapsules with worldColliders before applying movement. Verify that walls and'
            + ' trunks block, low steps climb and roofs stop jumps.'
            + (/src\/game\/three\/city\.ts/.test(done.find((r) => r.recipe === 'generate_game_3d')?.content ?? '')
              ? ' For a city or a town, build it with createCity() from src/game/three/city.ts (streets, crossings, pavements,'
                + ' shops, apartments, offices, houses, parks; city.spawn, city.route, city.solidAt) — never hand-place a street grid.'
              : '')
          : '')
      : twoD,
    // A race whose course the request did not describe runs on the kit's endless track (endlessRaceCourse.ts):
    // said only when the 3D layer that holds createTrackStream is really on disk.
    has('generate_open_world') ? OPEN_WORLD_HANDOFF
      : has('generate_athree_map') ? athreeMapHandoff(done.find((r) => r.recipe === 'generate_athree_map')?.content ?? '') : '',
    // Every "NEVER" above guards what the request does not ask for (OPEN_WORLD_HANDOFF carries it through GAME_FEATURES_RULE).
    has('generate_open_world') ? '' : GAME_ASKED_CHANGE_WINS,
    opts.endlessRaceCourse && has('generate_game_3d') ? ENDLESS_RACE_COURSE_RULE : '',
    ACTION_VISIBLE_RULE,
    // Two solid things meet and collide - never pass through each other (admin 2026-11-22).
    has('generate_game_runtime') ? GAME_COLLISION_RULE : '',
    // The creator's Tune panel (admin 2026-11-21): numbers worth adjusting become sliders in the preview.
    has('generate_game_runtime') ? TUNING_RULE : '',
    // The game's screens in the language the request asked for or was written in (the kit speaks 11 languages).
    has('generate_game_runtime') || has('generate_game_shell') ? gameLanguageHandoff(gameLanguageForRequest(opts.request)) : '',
    // The places are the user's own words (admin 2026-11-26: "village bole to city nahi").
    has('generate_open_world') || has('generate_athree_map') ? worldSettingRule(worldSettingFrom(opts.request)) : '',
    has('generate_game_2d')
      ? '🕹️ THE 2D GAME KIT IS ALREADY IN src/game/2d/: build the game ON it — Tilemap.fromRows(...) for the level,'
        + ' PlatformerController + createBody for the player (coyote time, jump buffer, no tunnelling — NEVER a hand-written'
        + ' jump or tile collision), Camera2D to follow, Animator for every character (idle / run / jump / hit), Parallax'
        + ' behind and Particles2D for dust, sparks and coins.'
      : '',
    has('generate_board_games')
      ? '🎲 THE INDIA GAMES PACK IS ALREADY IN src/game/board/: the rules come from it — Ludo, Snakes & Ladders, chess,'
        + ' carrom, cricket, football (football.ts: the pitch, the ball, goals, teams, the clock), match-3 and cards (Teen Patti, rummy) — never re-implement them. Draw the board, let the player tap a legal'
        + ' move, and announce what happened. Card games are points or pretend chips only, never real money.'
      : '',
    // 🌐 Online play with friends (admin 2026-11-26 #10) runs on the user's own Supabase, never a fake lobby (GameRoomsGenerator.ts).
    has('generate_game_3d') && onlineMultiplayerWanted(opts.request) ? ROOMS_HANDOFF : '',
    has('generate_genre_kits')
      ? '🥊 THE GENRE\'S RULES ARE ALREADY IN src/game/genres/: a FIGHTING game is fighting.ts (createMatch, then stepMatch every frame:'
        + ' frames, hit-stun, combos, blocking, throws, specials, rounds, the computer opponent) and a TOWER DEFENSE is towerDefense.ts'
        + ' (createTowerDefense from a text map, placeTower / upgradeTower / sellTower, startWave, stepTowerDefense every frame). Draw'
        + ' them and play the events — NEVER write your own hit detection, combo counter, path, wave or tower logic beside them.'
      : '',
    has('generate_game_systems')
      ? '⚔️ THE COMBAT LAYER IS ALREADY IN src/game/systems/: Health (invulnerable frames, death fires once), enemy AI,'
        + ' projectiles and weapons — NEVER write your own health, damage or bullet code. Give every enemy a Health (it emits'
        + " ENEMY_DIED), the player a Health with diedEvent \"PLAYER_DIED\", and wire each rule the user named to these events."
      : '',
    has('generate_world_2d')
      ? '🗺️ THE BIG 2D WORLD IS ALREADY IN src/game/world2d/: the user asked for a big map, so build the game ON it —'
        + ' createWorld2D(...) for the map (endless), createWorldRenderer(world).draw(ctx, player.x, player.y, w, h) every frame'
        + ' with the camera on the player, moveWithCollision(...) for every moving body, world.spawnPoint() for the start and'
        + ' drawMinimap(...) in a corner. NEVER draw a fixed-size background or confine the player to one screen.'
      : '',
    failed.length > 0
      ? `NOT laid down: ${failed.map((r) => r.recipe).join(', ')} — if the game needs ${failed.length === 1 ? 'it' : 'them'}, run`
        + ` ${failed.map((r) => `run_recipe({ name: "${r.recipe}" })`).join(' and ')} yourself before you use anything from ${failed.length === 1 ? 'it' : 'them'}.`
      : '',
    'What each recipe wrote, and how to use it (its own instructions):',
  ].filter(Boolean).join('\n');
  const sections = done.map((r) => `--- ${r.recipe} ---\n${compactRecipeResult(r.content)}`);
  // Game Engine Ultra Phase 1: the request's scope contract (gameIntent.ts), when the route supplies one.
  const contract = (opts.contract ?? '').trim();
  return `${head}\n\n${contract ? `${contract}\n\n` : ''}${sections.join('\n\n')}`;
}

/**
 * BR1977: `run_recipe` reports ok as `!r.is_error` even when it wrote nothing
 * (sandbox unavailable, a silent no-op). The route then recorded GAME_KIT_SEEDED
 * listing five recipes and 3 files, and told the builder the kit was on disk.
 * Six seconds later `src/game/core/events.ts` was missing. A claim is honest
 * only when at least as many files landed as recipes that said they succeeded
 * (a healthy 3D seed writes ~30). PURE.
 */
export function kitSeedClaimIsHonest(okRecipes: number, filesWritten: number): boolean {
  if (!Number.isFinite(okRecipes) || !Number.isFinite(filesWritten)) return false;
  if (okRecipes <= 0) return false;
  return filesWritten >= okRecipes;
}

/** Downgrade empty recipe "successes" in place so the handoff cannot say the kit is on disk. */
export function downgradeEmptyKitSeedSuccesses(results: GameKitSeedResult[], filesWritten: number): void {
  const reportedOk = results.filter((r) => r.ok).length;
  if (kitSeedClaimIsHonest(reportedOk, filesWritten)) return;
  for (const r of results) {
    if (r.ok) {
      r.ok = false;
      r.content = `reported success but only ${filesWritten} file(s) landed for ${reportedOk} recipe(s)`;
    }
  }
}

/** The admin line for GAME_KIT_SEEDED. PURE. */
export function gameKitSeededMessage(results: readonly GameKitSeedResult[], files: number, ms: number): string {
  const done = results.filter((r) => r.ok).map((r) => r.recipe);
  const failed = results.filter((r) => !r.ok).map((r) => r.recipe);
  const secs = Math.max(0, Math.round(ms / 100) / 10);
  // Where the seconds went, slowest first (failedbr BR2514: "94 files, 66.5 s" of a 98 s wait before the first model call,
  // and nothing said which recipe cost it — the per-recipe time was measured (Q-3232) and dropped here).
  const timed = results.filter((r) => typeof r.ms === 'number' && r.ms >= 0).sort((a, b) => (b.ms as number) - (a.ms as number));
  const slowest = timed.length ? ` Time per recipe: ${timed.map((r) => `${r.recipe} ${Math.round((r.ms as number) / 100) / 10} s`).join(', ')}.` : '';
  return `Laid down the game kit before the first model call: ${done.join(', ')} (${files} file${files === 1 ? '' : 's'}, ${secs} s).${slowest} `
    + 'The builder was told the kit is on disk and to build only the game on it.'
    + (failed.length ? ` Not laid down: ${failed.join(', ')} (the builder was told to run ${failed.length === 1 ? 'it' : 'them'} itself).` : '');
}

/**
 * HOW MANY FILES THE BUILDER PRODUCED: `written` minus every game-kit file still exactly as the seed
 * wrote it. PURE.
 *
 * 🔴 The engine's "did this build produce anything?" questions — the empty-build retry, "never charge for
 * a build that produced nothing", the claim audit, the render rescue — all counted `writtenFiles`. The seed
 * puts ~30 of OUR files there before the first model call (it must: that map is what the project is saved
 * from), so a builder that then wrote nothing would have skipped the retry and been billed for our kit.
 * A kit file the builder CHANGED is its work and counts. With nothing seeded this is `written.size`.
 */
export function builderWrittenCount(written: ReadonlyMap<string, string>, kitSeeded: ReadonlyMap<string, string>): number {
  if (kitSeeded.size === 0) return written.size;
  let n = 0;
  for (const [p, c] of written) if (kitSeeded.get(p) !== c) n++;
  return n;
}

/** L3 preparation is allowed only after this new-game seed actually installed its 3D recipe. */
export function gameKitCanPrepareAssets(results: readonly GameKitSeedResult[]): boolean {
  return results.some(result => result.recipe === 'generate_game_3d' && result.ok);
}

/** The growth rules a project's OWN files call for: its features list, its map's regions, its road-library race. PURE. */
export function projectGrowthRules(files: Readonly<Record<string, string>>): string {
  const rules = [
    typeof files[GAME_FEATURES_INDEX_FILE] === 'string' ? GAME_FEATURES_RULE : '',
    // Asked, never guessed, in every game that grows by the user's requests — a road-library race included (2026-11-22).
    typeof files[GAME_FEATURES_INDEX_FILE] === 'string' || /<RacingRoadGame\b/.test(String(files['src/App.tsx'] ?? '')) ? GAME_NO_GUESS_RULE : '',
    // Q-3301: what THIS project's own play/openWorld.ts can do, never the current kit's on faith.
    typeof files[GAME_WORLD_FILE] === 'string' ? gameWorldRule(files[GAME_OPEN_WORLD_FILE]) : '',
    // An open world = the features list AND the map's regions file: features there never lay land of their own.
    typeof files[GAME_WORLD_FILE] === 'string' && typeof files[GAME_FEATURES_INDEX_FILE] === 'string' ? OPEN_WORLD_FEATURE_GROUND_RULE : '',
    typeof files[GAME_PLAYER_FILE_PATH_IN_GAME] === 'string' ? GAME_PLAYER_RULE : '',
    /<RacingRoadGame\b/.test(String(files['src/App.tsx'] ?? '')) ? RACE_ROAD_RULE : '',
    // Every later turn of a game made on the kit: nothing passes through anything (admin 2026-11-22). A game = the kit's loop
    // is there AND the app itself plays it (App.tsx reaches into src/game) — the kit's files alone do not make an app a game.
    typeof files['src/game/core/loop.ts'] === 'string' && /['"]\.\/game\//.test(String(files['src/App.tsx'] ?? '')) ? GAME_COLLISION_RULE : '',
  ].filter(Boolean);
  // 🔓 Whatever rules a project calls for, their "never"s guard only what the request does not ask for — said once, always
  // (GAME_FEATURES_RULE carries it; a map, player or race rule without the features list carries it here).
  if (rules.length > 0 && !rules.some((r) => r.includes(GAME_ASKED_CHANGE_WINS))) rules.push(GAME_ASKED_CHANGE_WINS);
  return rules.join('\n\n');
}

/** BR1954: the game request/API contract is a build prerequisite, not a reward for a fresh seed.
 * Pure snapshot handoff. No reads, writes, recipes, provider calls or continuation after Stop.
 * Module/import scopes remain independent; the seed's preservation/refresh gates are untouched.
 */
/** How a car is driven on a phone (the kit's touchControls.drive). */
export type DriveControlsWord = 'pads' | 'tilt' | 'auto' | 'joystick';
const NEGATED_JOYSTICK = /\b(no|not|without|bina|mat)\b[^.!?\n]{0,20}joystick|joystick[^.!?\n]{0,30}\b(nahi|nahin|nhi|mat|not|na|nahi\s+chahiye)\b|जॉयस्टिक[^।.!?\n]{0,30}(नहीं|मत)/i;
/**
 * 🚗 THE CAR CONTROLS THE USER ASKED FOR (admin 2026-11-23: "car control hardcore joystick se nahi honi chahiye, user jo
 * prompt de usse ho"). Read from the request in English, Hinglish or Hindi; null when it names none (the kit default,
 * Left/Right + Brake/Gas pads, then holds). A joystick only when it is asked for and not refused. PURE.
 */
export function driveControlsFromWords(text: string | null | undefined): DriveControlsWord | null {
  const t = String(text || '').toLowerCase();
  if (!t.trim()) return null;
  if (/\b(tilt|gyro|gyroscope|accelerometer|motion\s+control)\b|jhuka|jhukaa|झुका/i.test(t)) return 'tilt';
  if (/\bjoystick\b|जॉयस्टिक/i.test(t) && !NEGATED_JOYSTICK.test(t)) return 'joystick';
  if (/\bauto[\s-]?(gas|accelerat\w*|drive|race)\b|\b(sirf|only|just)\s+steer\w*|\b(easy|simple|aasan|asaan)\s+(control|controls|driving|steering)\b|अपने\s*आप\s*(चले|चलेगी)/i.test(t)) return 'auto';
  if (/\b(button|buttons|batan)\b[^.!?\n]{0,30}\b(chala\w*|drive|steer\w*|control\w*)\b|\b(left|right)\s*\/\s*(right|left)\s+button/i.test(t)) return 'pads';
  return null;
}

/** The line a game turn carries when the user named how the car is driven. */
export function driveControlsLine(text: string | null | undefined): string {
  const mode = driveControlsFromWords(text);
  if (!mode) return '';
  const what = mode === 'tilt' ? 'tilt the phone to steer, Brake / Gas buttons'
    : mode === 'auto' ? 'the car drives forward by itself; the player steers and brakes'
    : mode === 'joystick' ? 'the analogue joystick steers and drives'
    : 'Left / Right and Brake / Gas buttons';
  return `🚗 CAR CONTROLS THE USER ASKED FOR: ${what}. Set touchControls: { drive: '${mode}' } in the Game options (keep any other`
    + ' touchControls fields); never hand-roll them. A computer still drives with W/A/S/D and the arrows.';
}

export function gameTurnHandoff(
  prompt: string,
  files: Readonly<Record<string, string>>,
  options: { writingRun: boolean; moduleTurn: boolean; importTurn: boolean; stopped: boolean },
  env: NodeJS.ProcessEnv = process.env,
): { contract: GameScopeContract | null; block: string } {
  if (!options.writingRun || options.moduleTurn || options.importTurn || options.stopped) return { contract: null, block: '' };
  // A game that grows by features is one on EVERY turn, whatever the turn's words are ("add coins", "police bhi daalo"
  // name no game): the project's own list says so, and the rule that protects the other features is said regardless.
  // Only known producer paths; never dump arbitrary project files into the API block.
  const producers = Object.fromEntries(KIT_CONTRACT_FILES.filter((p) => typeof files[p] === 'string').map((p) => [p, files[p]]));
  // KIT_CONTRACT_BUDGET (kitTypeContract.ts): the one budget, sized so the whole contract fits — never a section dropped.
  const kitApi = () => kitTypeContract(producers, KIT_CONTRACT_BUDGET);
  if (!turnIsGame(prompt)) {
    // 🔴 failedbr #2498: a turn on a game whose words name no game ("add a pause button", "fix the error") got no kit
    // API, so the builder spent five minutes reading audio.ts, synth.ts, meta.ts and input.ts with sed before writing a
    // line. The project's own kit files say it is a game; only a request for a DIFFERENT kind of app goes without.
    const api = Object.keys(producers).length > 0 && turnNamesNoOtherApp(prompt) ? kitApi() : '';
    return { contract: null, block: [projectGrowthRules(files), api ? kitApiBlock(api) : ''].filter(Boolean).join('\n\n') };
  }
  const contract = gameScopeContractEnabled(env) ? buildGameContract(prompt) : null;
  const api = kitApi();
  // Read from the project itself, so it holds on the 30th turn exactly as on the first — whoever built the game.
  const grows = projectGrowthRules(files);
  const design = contract ? gameDesignBlock(analyzeGameRequirements(prompt, { drawnIn3D: gameKitWants3D(prompt) })) : '';
  return { contract, block: [
    grows,
    driveControlsLine(prompt),
    contract ? gameContractBlock(contract) : '',
    design,
    api ? kitApiBlock(api) : '',
  ].filter(Boolean).join('\n\n') };
}

function kitApiBlock(api: string): string {
  return '[GAME KIT API SNAPSHOT — saved start-of-turn source plus acknowledged seed/refresh writes; '
    + 'NOT a fresh sandbox read. If the compiler disagrees, read the current producer. '
    + 'Match the consumer to the library; never add a guessed API to make it fit.]\n' + api;
}

/** A turn whose words read as no particular kind of app (an edit, a fix) — not a request for a different app. */
function turnNamesNoOtherApp(text: string): boolean {
  return requestDomain(text) === 'general';
}

/** A milestone owns game preparation too. GTA in the later/full goal must not force a 3D shell
 * under a canvas-only first slice. Explicit dimensional/device constraints still come from the user.
 * No milestone => byte-identical original behavior. This changes no architecture or saved files.
 */
/**
 * WHAT GAME THIS IS, carried from the user's own request into every milestone turn (failedbr #2478, 2026-11-20).
 * "make a bgmi for me" became roadmap step 1, "Create a basic 3D scene … with a ground plane … first-person camera",
 * and every reader of the turn — the game contract, the kit seed, the map decision — read only that step: the
 * contract said genre "unknown", the named game was gone, and the big map was never laid down. Only the game's
 * IDENTITY travels (the named reference, the genre, a big-world wish) — never the request's later-milestone
 * features, so a step still builds only its own slice. PURE.
 */
export function gameIdentityLines(original: string): string[] {
  const out: string[] = [];
  const ref = namedGameReference(original);
  let genre = 'unknown';
  try { genre = buildGameContract(original).genre; } catch { /* identity lines are best-effort */ }
  if (ref) out.push(`The game the user named: ${ref.name} — build an ORIGINAL ${ref.genre} game in ${ref.dimension === '3d' ? '3D' : ref.dimension === '2d' ? '2D' : 'its usual view'}, ${ref.camera} camera, in the style of ${ref.name}.`);
  else if (genre !== 'unknown') out.push(`The user's game is a ${genre} game.`);
  if (asksForBattleRoyale(original) || largeWorldIntent(original).wants) out.push('The user\'s game needs a big map — a large open area to explore.');
  // failedbr #2485: the open-world starter and its city are decided from the user's request, so a milestone ("Create a basic
  // 3D scene …") can never lose them — the same reason the game marker and the big-map line travel.
  if (openWorldOnFoot(original)) out.push(ON_FOOT_LINE);
  if (openWorldWantsCity(original)) out.push(CITY_LINE);
  // The places themselves travel too (worldSetting.ts): a milestone that says "build the map" still gets the user's village.
  const places = placesLine(worldSettingFrom(original));
  if (places) out.push(places);
  return out;
}

/**
 * The line `gameTurnRequest` writes into a game's milestone turn. It is written ONLY when the user's own request is a game
 * (`requestIsGame(original)`), so it carries that decision to every reader of the turn text.
 */
export const GAME_MILESTONE_LINE = 'This milestone belongs to a game.';

/**
 * 🎮 IS THIS TURN A GAME? — the ONE answer for every reader of a turn's text (failedbr #2481, 2026-11-21 — "ek real gta jaise
 * game banao, bahut bade map par"). The roadmap's step 1 was "Create a basic Three.js 3D environment … a flat terrain (like a
 * square plane) … a simple player character". `gameTurnRequest` rightly marked it as a game's milestone, but the kit plan,
 * the scene-detail tier and the game contract each RE-READ the domain from the whole turn text, and the step's own words
 * ("terrain", "plane") outvoted the game: the domain came back "real-estate", so no kit, no big map, no contract — the
 * builder drew a cube on a plane. 🧬 THE CLASS: a turn's domain decided from the planner's step words instead of the user's
 * request. The user's request already decided (`requestIsGame`, written as `GAME_MILESTONE_LINE`); a turn with no milestone
 * is read exactly as before. PURE.
 */
export function turnIsGame(text: string | null | undefined): boolean {
  const t = String(text ?? '');
  if (t.split(/\r?\n/).some((line) => line.trim() === GAME_MILESTONE_LINE)) return true;
  return requestIsGame(t);
}

export function gameTurnRequest(original: string, milestone?: string | null): string {
  if (!milestone) return original;
  // 🔴 ONLY A GAME'S MILESTONE BELONGS TO A GAME (failedbr #2271, 2026-11-20 — "INDIAN MUSIC"). The line below was
  // added to EVERY roadmap milestone, so a music-streaming app's step 1 ("a Player screen with a real <audio>
  // element") read as a game: the platform laid down the game kit (loop, input, game sounds) and a game scope
  // contract for an app with no game in it. The original request decides whether the milestone is a game's; a
  // milestone that is a game on its own still reads as one through its own words.
  if (!requestIsGame(original)) return milestone;
  const explicit3D = SAYS_3D.test(original) && gameKitWants3D(original);
  const explicit2D = /\b(?:2\s*-?\s*d|two\s*-?\s*dimensional)\b/i.test(original);
  const phone = namedNonSmartphone(original);
  return [milestone, GAME_MILESTONE_LINE, ...gameIdentityLines(original), ...hardConstraintLines(original),
    explicit2D ? 'User constraint: 2D game.' : explicit3D ? 'User constraint: 3D game.' : '',
    phone ? `User device constraint: ${phone.device}.` : ''].filter(Boolean).join('\n');
}

/** The original request is a game by the one domain reading the kit uses. Never throws. */
function requestIsGame(text: string): boolean {
  return requestDomain(text) === 'game';
}
// The module's one domain reading (census).
function requestDomain(text: string): string | null {
  try { return analyzeRequirementGaps(String(text ?? '')).domain; } catch { return null; }
}

/** Available capability, not a claim that a seed succeeded or that an AAA clone is possible. */
/**
 * 🎮 WHAT THE PLATFORM GIVES THIS GAME, told to the big-app planner (failedbr #2481, 2026-11-21 — "ek real gta jaise game
 * banao, bahut bade map par"). The old line ("plan a limited original playable slice") let the planner tell the user that
 * "a large-scale map needs dedicated backend infrastructure that cannot run in a browser" — false: the platform lays a big
 * library map, a city with traffic and people, physics and a joystick down itself — and plan step 1 as "a flat terrain, a
 * cube or capsule, OrbitControls, @react-three/fiber", so the builder never used the kit. Built from the SAME plan the seed
 * runs, so the planner is told exactly what will be laid down, and nothing for an app that is not a game. PURE.
 */
export function gamePlannerCapability(prompt: string, framework: string): string {
  const plan = gameKitPlan(prompt, framework);
  if (!plan.length) return '';
  const in3D = plan.includes('generate_game_3d');
  const bigWorld = plan.includes('generate_athree_map') || plan.includes('generate_world_2d');
  return [
    'GAME KIT: this request is a game, and the platform lays its game kit down itself before step 1\'s builder starts. Plan ON it:',
    in3D
      ? '- It brings the game loop, keyboard + touch joystick input, a three.js renderer and camera, humanoid characters, a whole city of blocks with traffic that obeys lights and people who cross on the zebras, real physics (falling, rolling, ragdoll), vehicles, sound, music, menus and a HUD.'
      : '- It brings the game loop, keyboard + touch input, sprites and animation, a tilemap, 2D physics and a camera, particles, sound, music, menus and a HUD.',
    bigWorld ? `- It lays a BIG ${in3D ? 'map from the platform\'s map library' : '2D world'} under this game. Step 1 puts the player on it.` : '',
    '- A big map, an open world, a city, traffic and pedestrians run fully in the browser with this kit: they are NEVER an infrastructure ceiling. Never set "needsInfra" for them and never say they cannot be built. Only real online multiplayer (a game server) is infrastructure.',
    `- Step 1 is a PLAYABLE game: the player's character moving${bigWorld ? ' on the big map' : ''} with the keys and the touch controls, from the first preview — never a "basic environment setup" step, never a cube or capsule for the player, never a flat plane for the world.`,
    in3D ? '- Every step builds on the kit\'s own three.js modules. Never @react-three/fiber, @react-three/drei, OrbitControls or a second 3D engine.' : '',
    'Do not promise a full copy of a commercial game: build an original game in its style.',
  ].filter(Boolean).join('\n');
}
