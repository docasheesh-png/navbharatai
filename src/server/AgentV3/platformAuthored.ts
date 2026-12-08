// WHO WROTE THIS FILE — the OTHER half of the question, and the one that keeps being answered wrong.
//
// 🔴 ROOT CAUSE (autopsy 2b0a3ed5, 2026-09-17). A user asked for a calculator, waited 66 seconds and
// pressed stop. The model wrote ZERO files — its one and only turn read `src/App.tsx` and nothing
// else. The build report nevertheless carried, as an UNRESOLVED PROBLEM against the user's app:
//
//     Design consistency 68/100 (C) across 8 file(s)
//       ⚠ 20 distinct colours — consolidate into a small palette (≤ 12)
//       ⚠ 11 spacing values are off the 4px grid
//
// Those eight files are NAVBHARATAI'S OWN golden Calculator template. We graded our own scaffold and
// filed the C against a user who had not written a line.
//
// 🔴 AND THIS EXACT BUG WAS "FIXED" SIX HOURS EARLIER, IN THE PREVIOUS AUTOPSY (fdd59ef8). That fix
// was:
//
//     const hasUserApp = Object.keys(storeFiles).length > 0 || writtenFiles.size > 0;
//
// It held only because that build's durable store happened to be empty. It asks *"is there anything
// in this project?"* when the question is *"did anyone AUTHOR anything?"* — and the golden-scaffold
// pre-seed does `writtenFiles.set(gp, gc)` for all twelve of its files and then persists them, so it
// makes BOTH halves of that test true by itself. The instance was fixed; the class was not.
//
// 🔎 THE CLASS, named so it is recognised rather than re-discovered: **`writtenFiles` conflates "the
// model wrote this" with "the platform seeded this"**, and THREE subsystems now depend on telling
// them apart:
//   1. this quality lint ("is there a user app to grade at all?"),
//   2. `ToolDispatcher.setAuthoredFiles(() => writtenFiles.keys())` — the authorship set added by
//      the readiness-gate fix (#2997) THE SAME DAY, whose own module header states *"SCAFFOLD FILES
//      ARE NOT IN THE AUTHORED SET"*. That is true of the actuator's boilerplate, which never goes
//      through a write tool, and FALSE of the golden scaffold, which explicitly does. So that gate
//      would blame a build for a placeholder in our own template,
//   3. the stop message *"Your files so far are saved"*, said to a user whose files are all ours.
//
// 🔑 WHY THIS IS ANSWERED BY CONTENT AND NOT BY A FLAG. A flag set at seed time answers only for the
// request that did the seeding: the very next turn ("continue") loads the same twelve files out of
// the durable store with no flag anywhere, and grades the template all over again. Persisting a list
// would work and would then have to be kept correct for ever, per workspace, across restores.
// Content is stateless and self-evidently right: a file whose bytes are EXACTLY what we seed is our
// template, and the moment the model changes one byte of it, it is the user's.
//
// 🔒 THE SAFE DIRECTION IS "THE USER'S", ALWAYS. Anything we do not positively recognise as our own
// seeded content counts as user code — so an unknown file, a customised scaffold file, a renamed
// path and a future template we forget to register all keep today's behaviour (the gate runs, the
// lint reports). Only a byte-exact match is ever excused. Over-attributing to the user costs an
// advisory nobody acts on; under-attributing hides a real defect in a real app.
//
// Pure, cached, dependency-free beyond the two scaffold registries. Never throws.

import { GOLDEN_SCAFFOLDS, goldenScaffoldFiles } from './goldenScaffolds/registry';
import { SCAFFOLD_BOILERPLATE } from './scaffoldBoilerplate';
import { normalizeAuthoredPath } from './buildAuthorship';
import { couldBeAppCode } from './userProjectFiles';
import { TemplateRegistry } from './sandbox/AppMakerLab/generator/templates/TemplateRegistry';
import { seededForms } from './strictTrial';
import { recipeFilePool, isKnownKitVersion } from '../lib/gameRecipeLayers';
import { isKnownSeedVersion } from './seedVersions';
import { GAME_PLAYER_FILE, GAME_PLAYER_FILE_PATH, GAME_PLAYER_FILE_VARIANTS } from '../lib/GamePlayerBodyGenerator';
import { GAME_FEATURES_INDEX, GAME_FEATURES_INDEX_PATH } from '../lib/GameOpenWorldGenerator';
import { TOUCH_LAYOUT_CHOICE_PATH, platformTouchLayoutChoices } from '../lib/touchLayoutChoiceWriter';
import { isUneditedGeneratedGameAssetFile } from './gameAssets/generatedAssetFiles';
import { CAR_FILE_PATH, raceCarFile } from './carSwap';
import { GAME_SEED_FILE_PATH, isUneditedGameSeedFile, STARTER_CAR_PAINTS } from '../lib/projectVariety';
import { KIT_VERSION_STAMP_PATH } from '../lib/gameKitVersion';

/**
 * path → every byte-exact content NavBharatAI itself seeds at that path.
 *
 * A SET per path, not one string: `index.html` carries the template's own `<title>`, and
 * `src/App.tsx` differs per template, so one path legitimately has as many seeded forms as there are
 * scaffolds. Built once on first use — forty scaffolds × ~12 files of module-constant strings, which
 * are already resident, so this adds references rather than copies.
 */
let seededIndex: Map<string, Set<string>> | null = null;

function buildSeededIndex(): Map<string, Set<string>> {
  const index = new Map<string, Set<string>>();
  const add = (path: string, content: string) => {
    if (typeof path !== 'string' || typeof content !== 'string') return;
    const key = normalizeAuthoredPath(path);
    if (!key) return;
    let set = index.get(key);
    if (!set) { set = new Set<string>(); index.set(key, set); }
    // Both forms of a seeded tsconfig: loose, and strict for a workspace in the strict trial (Q-008).
    for (const form of seededForms(path, content)) set.add(form);
  };
  try {
    for (const scaffold of GOLDEN_SCAFFOLDS) {
      for (const [p, c] of Object.entries(goldenScaffoldFiles(scaffold))) add(p, c);
    }
  } catch { /* a broken registry must never break a gate — it just means fewer known-ours files */ }
  try {
    for (const [p, c] of Object.entries(SCAFFOLD_BOILERPLATE)) add(p, c);
  } catch { /* same */ }
  // 🔴 THE STARTER EVERY SANDBOX IS SEEDED WITH (autopsy 6db0ff31, 2026-09-30). `E2BActuator` scaffolds
  // a fresh sandbox from `TemplateRegistry.getProvider(framework).getFiles([])` — a plain `<title>App`
  // index.html and a placeholder `src/App.tsx` that no golden scaffold shares. They were missing from
  // this index, so an untouched fresh sandbox read as "the user has an app" to every reader here, and
  // the report graded NavBharatAI's own starter as the user's code. Same source the sandbox uses, so the
  // two cannot drift.
  try {
    const registry = new TemplateRegistry();
    for (const fw of registry.listFrameworks()) {
      for (const [p, c] of Object.entries(registry.getProvider(fw).getFiles([]))) add(p, c);
    }
  } catch { /* same */ }
  // 🎮 THE GAME KIT (admin 2026-10-11, build 46e2d74b). Since that report the route lays the game recipes'
  // files down itself before the first model call (gameKitSeed.ts), so every game build now opens with up
  // to ~30 files of NavBharatAI's own engine in src/game. They are our code exactly as the golden scaffold
  // is: without this, the readiness gate would blame the build for a line in our kit, the quality lint
  // would grade our engine as the user's app, and "your files so far are saved" would be said to a user
  // who had not written a line. Content, not a flag, for the reason this file's header gives — the next
  // turn loads the same kit from the store with no flag anywhere.
  // ⚠️ This also covers a recipe the MODEL runs itself, on purpose: byte-exact recipe output is the
  // platform's code whoever pressed the button, and the model is answerable for what it writes on top.
  // The moment one byte of a kit file changes, it is the user's again — the safe direction, unchanged.
  try {
    for (const [p, f] of recipeFilePool()) add(p, f.content);
  } catch { /* same */ }
  // 🧍 THE STARTER FILES A RECIPE WRITES BESIDE ITS KIT (2026-11-22, character in every game): the shell recipe now
  // creates src/game/player.ts (the default person) and the open world its features list. They are not recipe OUTPUT
  // (written once, never refreshed — they are the user's from then on), so the pool above never held them, and an
  // untouched player.ts read as the user's code. Byte-exact only: the moment the user changes their character it is theirs.
  try {
    add(GAME_PLAYER_FILE_PATH, GAME_PLAYER_FILE);
    for (const source of GAME_PLAYER_FILE_VARIANTS) add(GAME_PLAYER_FILE_PATH, source);
    add(GAME_FEATURES_INDEX_PATH, GAME_FEATURES_INDEX);
  } catch { /* same */ }
  // 🎲 A new race's car file (src/game/car.ts), written once by the shell recipe in one of the starter paints (projectVariety.ts).
  try {
    for (const paint of STARTER_CAR_PAINTS) add(CAR_FILE_PATH, raceCarFile(null, paint));
  } catch { /* same */ }
  return index;
}

function index(): Map<string, Set<string>> {
  if (!seededIndex) seededIndex = buildSeededIndex();
  return seededIndex;
}

/** Test seam — rebuilds the cache. Never call from production code. */
export function _resetPlatformSeededIndex(): void {
  seededIndex = null;
}

/**
 * Is this exact file — path AND bytes — something NavBharatAI seeded rather than something anybody
 * authored? PURE.
 *
 * ⚠️ Byte-exact on purpose, with no trimming or whitespace tolerance. A "nearly ours" file is one the
 * model touched, and a match rule loose enough to forgive an edit is loose enough to excuse the
 * user's real code from a correctness gate. Cheap, too: the path lookup fails for almost every file
 * in a real app, so the content comparison rarely runs at all.
 */
export function isPlatformSeededFile(path: string | null | undefined, content: string | null | undefined): boolean {
  if (typeof path !== 'string' || typeof content !== 'string') return false;
  const key = normalizeAuthoredPath(path);
  if (!key) return false;
  const forms = index().get(key);
  if (forms && forms.has(content)) return true;
  // 🧬 AN OLDER KIT VERSION IS STILL OUR KIT (Q-863). The index above holds only the CURRENT recipe output, so a
  // game built before the kit last changed held, byte for byte, the engine we wrote back then — and every reader
  // here graded it as the user's code. `gameKitHistory.ts` holds the hash of every version a recipe ever wrote;
  // still byte-exact, so one changed byte makes it the user's again.
  try { if (isKnownKitVersion(key, content)) return true; } catch { /* fall through */ }
  // 🧬 THE MODEL LIBRARY'S GENERATED FILES ARE OUR ENGINE TOO (failedbr #2496). Their bytes embed the game's own
  // model manifest, so no fixed index can hold them; the generator is re-run on the file's own parameters and only a
  // byte-exact match counts (gameAssets/generatedAssetFiles.ts). Without it, add_library_models' loader was given
  // a starter test as if the builder had written it.
  if (isUneditedGeneratedGameAssetFile(key, content)) return true;
  // 🎲 This game's own seed file (src/game/gameSeed.ts, Q-3373): its numbers are the project's own, so no fixed index holds it;
  // only the platform's own header and its own `key: number,` lines, byte for byte, count.
  if (key === GAME_SEED_FILE_PATH && isUneditedGameSeedFile(content)) return true;
  // 🧬 AN OLDER STARTER IS STILL OUR STARTER (autopsy db07e0af) — the same class for the framework starter and the
  // starter-chip templates: before the design kit last changed, every workspace was seeded with the kit of the day,
  // and that untouched `src/index.css` was graded as the user's code. Line endings and the ends of the file are
  // ignored (seedVersions.ts says why that forgives no edit); every other byte must match a version we wrote.
  if (isKnownSeedVersion(key, content, 'any')) return true;
  // 🧬 THE KIT VERSION STAMP (game-maker plan P6, E7): src/game/nb-kit-version.json is bookkeeping the platform writes about
  // the kit, never the user's app — its content changes with the project's kit files, so no fixed index can hold it.
  if (key === KIT_VERSION_STAMP_PATH && isKitVersionStampContent(content)) return true;
  // 📱 THE PER-GENRE TOUCH LAYOUT CHOICE (game-maker plan P6, E10): a NEW build may get { movement: 'pads' } in
  // src/game/ui/touchLayoutChoice.ts. Only that exact platform content counts; one changed byte makes it the user's.
  return key === TOUCH_LAYOUT_CHOICE_PATH && platformTouchLayoutChoices().includes(content);
}

/** Is this the platform's own kit version stamp (format 1, a kitId and a files map)? PURE. */
function isKitVersionStampContent(content: string): boolean {
  try {
    const v = JSON.parse(content) as { format?: unknown; kitId?: unknown; files?: unknown };
    return !!v && typeof v === 'object' && v.format === 1 && typeof v.kitId === 'string' && !!v.files && typeof v.files === 'object';
  } catch { return false; }
}

/**
 * The paths in `files` that somebody actually AUTHORED — everything we do not recognise, byte for
 * byte, as our own seeded content. PURE. Order follows the input.
 */
export function userAuthoredPaths(files: Record<string, string> | null | undefined): string[] {
  if (!files || typeof files !== 'object') return [];
  const out: string[] = [];
  for (const [p, c] of Object.entries(files)) {
    if (!isPlatformSeededFile(p, c)) out.push(p);
  }
  return out;
}

/**
 * Is there a user app here AT ALL — one file that is not our untouched template? PURE.
 *
 * This is what the quality lint must ask before it reports a grade. An empty project is no, a
 * pre-seeded but untouched template is no, and a template with one line changed is YES — from that
 * moment the app is theirs and its design is fair to grade.
 */
export function projectHasUserCode(files: Record<string, string> | null | undefined): boolean {
  if (!files || typeof files !== 'object') return false;
  for (const [p, c] of Object.entries(files)) {
    // 🔴 AN EMPTY FILE OR A STRAY NAME IS NOT AN APP (autopsy 6db0ff31, 2026-09-30). The workspace held
    // our starter plus a zero-byte `java` the user had created in Code Studio; that file is not ours
    // byte for byte, so this said "the user has an app" and the report graded our starter under
    // *"observation about your existing code"*. Nothing written in it can be graded, and nothing that
    // can never be code (`couldBeAppCode`) is a user's app.
    if (typeof c === 'string' && c.trim() === '') continue;
    if (typeof p === 'string' && !couldBeAppCode(p)) continue;
    if (!isPlatformSeededFile(p, c)) return true;
  }
  return false;
}

/**
 * The subset of a build's written files that the MODEL is answerable for.
 *
 * This is what belongs in the readiness gate's authorship set. Handed the map the route keeps, it
 * removes the entries the golden-scaffold pre-seed put there — so a placeholder in our own template
 * is our template's defect, exactly as `buildAuthorship.ts` already says it should be.
 */
export function modelAuthoredPaths(written: ReadonlyMap<string, string> | null | undefined): string[] {
  const out: string[] = [];
  if (!written || typeof (written as ReadonlyMap<string, string>).forEach !== 'function') return out;
  try {
    written.forEach((content, path) => {
      if (!isPlatformSeededFile(path, content)) out.push(path);
    });
  } catch { /* a hostile map must never break a gate */ }
  return out;
}
