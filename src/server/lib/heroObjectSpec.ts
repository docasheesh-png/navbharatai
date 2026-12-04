// THE HERO OBJECTS — what this game is about, how big they really are, and how to put them in a scene.
//
// ── THE REPORT (admin screenshot, 2026-09-14) ─────────────────────────────────────────────────────
// A bike racing game. The bike was a red capsule lying across two grey cylinders. *"Object ek dam
// nakli se bante hai, farzi object lagte hai."*
//
// The cause was not the realism switch and not the lighting. `realismIntent.ts` (the admin\'s own
// 2026-08-27 instruction) already read real/asli/realistic from INTENTION; `objects.ts` already built
// genuinely good things at that tier; the build prompt already ordered, in capitals, *"build every
// object with objects.ts rather than hand-modelling shapes."* 🔴 **And none of it could help, because
// the library had no BIKE** — so that order was one the model could not obey. It hand-modelled with
// no spec, and three primitives is what free-form hand-modelling produces. `setDetailLevel` could not
// rescue it either: the tier only ever reaches objects.ts builders.
//
// ── SO THIS FILE ANSWERS THREE QUESTIONS, AND THE THIRD IS THE ONE THAT MAKES IT PERMANENT ────────
//   1. WHAT does this game need?      → `objectCatalog.ts`, 100 objects with real measurements.
//   2. HOW is that kind of thing put into a scene? → `PLACEMENT`, per CATEGORY, because a perfectly
//      modelled car floating 20 cm above the road with no contact shadow looks FAKER than a crude car
//      that is planted, shadowed and rolling. Placement is most of what the eye reads as "real", and
//      it is the part an improvising builder skips first because nothing errors when it is missing.
//   3. WHAT IF IT IS NOT IN THE LIST?  → `objectSpecProvider.ts`. A hundred-object list meets its
//      hundred-and-first request the same week; without an answer for that case this is the reported
//      bug again, one object later.
//
// PURE: prompt in, contract out. No clock, no I/O, no env.

import { realismIntent, type RealismTier } from './realismIntent';
import { namesWellKnownGame } from './wellKnownGameTitles';
import { OBJECT_CATALOG } from './objectCatalog';
import { PLACEMENT, compileMatch, type CatalogEntry, type ObjectCategory } from './objectCatalogTypes';
import { genericObjectProtocol } from './objectSpecProvider';

export interface HeroObjectSpec extends CatalogEntry {
  /** Compiled once at module load — see objectCatalogTypes for why it is built rather than written. */
  match: RegExp;
}

/** The catalogue, with matchers compiled. */
export const HERO_OBJECTS: readonly HeroObjectSpec[] = Object.freeze(
  OBJECT_CATALOG.map((e) => ({ ...e, match: compileMatch(e) })),
);

/** Look one up by name — the first step of the spec ladder, and free. */
export function findInCatalog(name: string): HeroObjectSpec | undefined {
  const text = String(name ?? '').trim();
  if (!text) return undefined;
  return HERO_OBJECTS.find((s) => s.id === text.toLowerCase() || s.match.test(text));
}

export interface HeroObjectContract {
  specs: HeroObjectSpec[];
  /** The distinct categories present — the placement teaching is keyed by these. */
  categories: ObjectCategory[];
  tier: RealismTier;
  /** The prompt block to hand the builder. Empty when there is nothing to say. */
  block: string;
}

/**
 * How many objects and how many placement blocks may reach one prompt.
 *
 * ⚠️ A WALL OF TEXT IS IGNORED, so "more" is not automatically better here even though the catalogue
 * is. Six objects covers every prompt anyone actually types ("a 3d village with houses, trees, a river
 * and cows" is four); four placement blocks covers the kinds those six fall into.
 */
const MAX_SPECS = 6;
const MAX_PLACEMENT = 4;

/**
 * Does this prompt want a SCENE built from 3D objects — the objects.ts detail tier and the hero-object
 * contract? PURE.
 *
 * 🔴 WHY IT IS NOT JUST "SAYS GAME" (build 15151196, 2026-09-27). The gate was `3d | game | khel`, so a
 * 2D memory card game was told to "build every object with objects.ts (createCar / createTree …)" and
 * handed a JEEP spec — real-world dimensions and a part list — because "a 4x4 grid" matched the
 * off-roader. The golden scaffold saved that build; a build without one would have been steered into
 * three.js for a grid of cards. A game that is plainly FLAT — cards, a board, a grid, a word or quiz
 * game, or one that says 2D — gets neither, unless the prompt also says 3D.
 *
 * Precision-first in the direction that matters: a bike-racing or a village game (the reports this
 * block exists for) name no flat marker, so they keep it exactly as before.
 */
const SCENE_WORDS = /\b(?:3\s*-?\s*d|three\s*-?\s*dimensional|game|khel)\b/i;
const SAYS_3D = /\b(?:3\s*-?\s*d|three\s*-?\s*dimensional)\b/i;
// 🔴 ONE LIST OF 2D GAMES, NOT TWO (admin 2026-10-11, build 46e2d74b). The architect prompt says a 2D game
// on a board or the page — "puzzle, match-3, memory cards, quiz, snake, tic-tac-toe, sudoku, word game" —
// takes neither the 3D layer nor the 3D shell. This gate is how the platform reads the same question, and
// it did not know match-3 or snake: "snake game banao" and "a candy crush game" read as 3D scenes. Since
// that report the gate also decides whether the game-kit seed lays down three.js and the 3D shell
// (gameKitSeed.ts), so a disagreement here is no longer a stray paragraph — it is `three` installed and
// sixteen 3D files written for a grid of candies (the candy autopsy 7da1cdca, by another door). A bare
// "snake" stays a scene word ("a jungle game with snakes"); only the game is flat.
const FLAT_GAME = /\b(?:2\s*-?\s*d|two\s*-?\s*dimensional|match\s*-?\s*(?:3|three)|candy\s*crush|snake\s*(?:game|khel)|memory\s*(?:card|match|game)|card\s*(?:game|matching)|matching\s*(?:cards?|pairs?|game)|board\s*game|puzzle|jigsaw|sudoku|crossword|word\s*(?:game|search|puzzle)|wordle|quiz|trivia|tic\s*-?\s*tac\s*-?\s*toe|chess|ludo|carrom|snakes?\s*(?:and|&|n)\s*ladders?|2048|tetris|solitaire|minesweeper|flash\s*cards?|\d+\s*[x×]\s*\d+\s*(?:grid|board))\b/i;

/**
 * Does the request name a FLAT game (2D, a puzzle, a board, a quiz, a card game…)? The ONE flat list (FLAT_GAME above), read
 * on its own: unlike `wantsSceneObjects` it does not also need the word "game" or a known title, so a 3D sign that skips
 * that word ("a first person shooter") can still be stopped by "puzzle" or "2d" (P1a, 2026-12-04). PURE.
 */
export function namesFlatGame(prompt: string | null | undefined): boolean {
  return FLAT_GAME.test(String(prompt ?? ''));
}

export function wantsSceneObjects(prompt: string | null | undefined): boolean {
  const text = String(prompt ?? '');
  // A named game ("make a bgmi for me") is a game even without the word — the same reader the domain classifier uses.
  if (!SCENE_WORDS.test(text) && !namesWellKnownGame(text)) return false;
  if (SAYS_3D.test(text)) return true;
  return !FLAT_GAME.test(text);
}

/**
 * Phrases where a catalogue word is NOT the object — an adjective on a process, a web-page part, or a
 * device. PURE. Removed before matching, so the object words themselves stay exactly as precise as they
 * were everywhere else.
 *
 * 🔴 AUTOPSY a5b661c8 (2026-09-30): "Build a 3d automatic and human approval app for plan, design and
 * posting a collection" was handed a HUMAN CHARACTER spec — 1.75 m, a part list, a humanoid builder —
 * because "human" matched, in a workflow app whose "human" is the person who approves. The builder
 * ignored it; a weaker one would have modelled a person on the product stage (the prompt read
 * "approvalapp", one word — so the process nouns match as prefixes). The same class catches a
 * landing page's "hero section" and a "3D music player".
 */
const NOT_THE_OBJECT = [
  /\b(?:human|person|manual)\s*-?\s*(?:approv\w*|review\w*|in\s*-?\s*the\s*-?\s*loop|resources?|verification|oversight|moderation|checks?|sign\s*-?\s*offs?|touch|errors?|rights|intervention|judg(?:e)?ments?|input|agents?|support|readable)\b/gi,
  /\bhero\s*(?:sections?|banners?|images?|areas?|text|titles?|headers?|blocks?|slides?|videos?|shots?|cards?)\b/gi,
  /\bcharacters?\s*(?:counts?|limits?|encoding|sets?|lengths?)\b/gi,
  /\b(?:video|music|media|audio|mp3|youtube|podcast|radio)\s+players?\b/gi,
  // 🔴 failedbr #2478 (2026-11-20): a roadmap step said "a 3D scene … with a ground plane", and the game contract made the
  // player DRIVE AN AIRCRAFT ("The player drives: a aircraft") while the hero contract asked for an air vehicle. A plane
  // of geometry — ground, floor, base, grid, water, clipping, image — or three.js's PlaneGeometry is not an aeroplane.
  /\b(?:ground|floor|base|flat|grid|water|xz|horizontal|clipping|image|focal|near|far)\s*-?\s*planes?\b|\bplane\s*-?\s*(?:geometry|mesh)\b|\bPlaneGeometry\b/gi,
  // 🔴 failedbr #2523 (Q-3468, 2026-11-26): "a gun, enemies, … crosshair, score counter, health system" was handed a TABLE
  // spec ("counter" is a worktop) and a HUMAN spec ("first-person" is a camera). The class is a HUD or screen sense of a
  // catalogue word: a counter that counts, a score table, a fire BUTTON, a splash SCREEN, a text/dialog/hit BOX, a
  // first- or third-person VIEW. A shop counter, a dining table, a campfire, a wooden box and a person stay objects.
  /\b(?:score|kills?|ammo|coins?|laps?|steps?|hits?|points?|lives|life|health|deaths?|bullets?|shots?|combo|frames?|fps|clicks?|words?|characters?|moves?|turns?|rounds?|waves?|levels?|enemies|enemy|items?|stars?|gems?|visitors?|views?|likes?|downloads?|calorie|calories|rep|reps|time|timer)\s*-?\s*counters?\b|\bcounters?\s*(?:app|widget|display|ui|hud|component|text|label|value)\b/gi,
  /\b(?:high\s*-?\s*)?scores?\s*-?\s*tables?\b|\b(?:leader(?:\s*-?\s*boards?)?|ranking|rankings|points?|results?|league|standings?|score)\s*-?\s*tables?\b/gi,
  /\b(?:fire|shoot|jump|attack|action)\s*-?\s*(?:buttons?|keys?|rate|mode)\b/gi,
  /\bsplash\s*-?\s*(?:screens?|pages?|art)\b/gi,
  /\b(?:chat|text|dialog(?:ue)?|check|bounding|hit|input|search|message|combo|list|select|info|tool)\s*-?\s*box(?:es)?\b/gi,
  /\b(?:first|third|1st|3rd)\s*-?\s*person\b/gi,
];

export function withoutNonObjectSenses(text: string): string {
  let out = String(text ?? '');
  for (const re of NOT_THE_OBJECT) out = out.replace(re, ' ');
  return out;
}

/** Which hero objects does this prompt need, what must be true of each, and how are they placed? */
export function heroObjectContract(prompt: string | null | undefined): HeroObjectContract {
  const text = String(prompt ?? '');
  const tier = realismIntent(text).tier;
  const empty: HeroObjectContract = { specs: [], categories: [], tier, block: '' };
  if (!text.trim()) return empty;

  const objectText = withoutNonObjectSenses(text);
  const specs = HERO_OBJECTS.filter((s) => s.match.test(objectText)).slice(0, MAX_SPECS);
  if (specs.length === 0) return empty;

  const categories: ObjectCategory[] = [];
  for (const s of specs) if (!categories.includes(s.category)) categories.push(s.category);

  const lines: string[] = [];
  lines.push('HERO OBJECTS — what this game is actually about, and what each one must be:');
  for (const s of specs) {
    lines.push('');
    lines.push('• ' + s.name.toUpperCase());
    lines.push(s.builder
      // A builder that exists and is not used is the reported failure, inverted.
      // Named by its real path and the recipe that writes it (admin 2026-10-11, build 46e2d74b): "from
      // objects.ts" read as a file already in the project, and that build wrote its own objects.ts.
      ? '  BUILD IT WITH ' + s.builder + ' from src/game/three/objects.ts (written by run_recipe({ name: '
        + '"generate_game_3d" })). Do NOT hand-model it — the library version '
        + 'already has the real proportions and every part below.'
      : '  There is no library builder for this one, so HAND-MODEL it to this spec — never as two or '
        + 'three primitives stuck together.');
    lines.push('  Real size: ' + s.dims + '. Use these numbers; do not round them to look tidy.');
    lines.push('  Must have: ' + s.parts.join('; ') + '.');
    lines.push('  The tell: ' + s.tell);
  }

  // ── HOW TO PUT IT IN THE SCENE ──────────────────────────────────────────────────────────────────
  lines.push('');
  lines.push('HOW TO PLACE THEM — this is half of whether the scene reads as real. A perfectly');
  lines.push('modelled car hovering above the road with no contact shadow looks FAKER than a crude car');
  lines.push('that is planted, shadowed and rolling.');
  for (const c of categories.slice(0, MAX_PLACEMENT)) {
    const p = PLACEMENT[c];
    lines.push('');
    lines.push('▸ ' + c.toUpperCase() + ' — ' + p.headline);
    for (const r of p.rules) lines.push('  - ' + r);
  }

  lines.push('');
  lines.push(tier === 'real'
    ? 'The user asked for REAL, so build EVERY part listed above, give each its own material '
      + '(surfaceMaterial for anything the player gets close to), call applyEnvironment so there is '
      + 'something to reflect, and make any light EMIT. Say "real-looking" in your summary — never '
      + '"photorealistic", which this cannot deliver.'
    : 'The user did not ask for realism, so the parts above may be simplified — but the SIZES, the '
      + 'tell and every placement rule still apply. A wrong-proportioned or floating object looks '
      + 'broken at every detail level, and getting those right costs no frames on a phone.');

  // ── AND FOR ANYTHING NOT IN THE LIST ────────────────────────────────────────────────────────────
  lines.push('');
  // Autopsy 61279465 (Q-2335): the model asked object_spec for TRAIN three times and for every other object one
  // turn at a time, though the train's spec was already in this block — ~55 k input tokens a turn.
  lines.push('ANY OTHER OBJECT THIS GAME NEEDS: call the object_spec tool FIRST — ONCE, with ALL their names '
    + '(object_spec({ objects: ["…", "…"] })), and NOT for the objects above, whose specs are already here. It '
    + 'returns real dimensions, the required parts and the tell — the same contract as above, for '
    + 'anything the list does not carry. If that is unavailable, do this instead:');
  lines.push(genericObjectProtocol());

  return { specs, categories, tier, block: lines.join('\n') };
}

/** The matched object ids, for the build report. PURE. */
export function heroObjectIds(prompt: string | null | undefined): string[] {
  return heroObjectContract(prompt).specs.map((s) => s.id);
}
