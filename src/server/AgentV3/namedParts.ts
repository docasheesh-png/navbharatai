// AgentV3 — THE PARTS THE USER NAMED, IN THEIR OWN WORDS (admin 2026-12-09: "user ke har prompt ko samjh kar,
// analysis kar ke, user ne jo manga hai, woh bana de").
//
// 🔴 THE GAP. "Ek dukaan app banao jisme billing, stock, barcode scanner, udhaar khata, gst invoice aur whatsapp
// share ho" names six parts. Before this module the build was told about, and graded on, exactly ONE of them
// ("payment", read out of "billing"): `RequirementCoverage` knows a curated table of 24 common surfaces (login,
// cart, search, …) and nothing else. `enumeratedFeatures` already read all six out of the sentence, but only to
// COUNT them for the project-size gates. So a barcode scanner, a leaderboard, a dark mode, a PDF export — anything
// outside the table — had no contract before the build and no check after it. The builder could drop one and
// nothing in the engine would ever know.
//
// THE CLASS: "what the user asked for" was a list of OUR categories, not THEIR words. A table can never be
// complete, so the fix is not a 25th row: every part the user names is carried by its own name.
//
// TWO HALVES (the 50/50 law):
//   1. UP FRONT — `renderNamedPartsContract`: the builder is handed the user's own list, numbered, before the
//      first file is written, and told to check each one off before it finishes.
//   2. AT THE END — `auditNamedParts`: when the builder asks for its evaluation, each part is looked for in the
//      built file paths and bodies. A part NO word of which appears anywhere is named back to the builder.
//
// ⚠️ WHY THE END CHECK SPEAKS ONLY TO THE BUILDER, NEVER TO THE USER. "No file mentions it" is a fact; "it was
// not built" is not. The user writes "kuan" and the code says `well`; they write "udhaar khata" and the code says
// `creditLedger`. A word search cannot know that, and telling a user their app lacks something it has is worse
// than silence (see missingFeatureNotice.ts). The builder reads every language, so it is the one asked: build it,
// or say which file already holds it. A false alarm costs one sentence, shown at most MAX_NUDGES times a build.
// The curated table keeps its CONFIRMED findings, which do reach the user; a part that table is already grading
// is left out here so nothing is listed twice.
//
// PURE — no I/O, no clock, no env, no model call.

import { enumeratedFeatureItems } from './enumeratedFeatures';
import { isAffirmativelyRequested } from './featureRequest';
import { curatedLabelFor, requestedFeatureLabels } from './RequirementCoverage';

/** Bound on how many parts are restated and audited: a runaway prompt must not crowd out the request itself. */
export const MAX_NAMED_PARTS = 24;
/** How many unaccounted parts one evaluation names back. */
export const MAX_REPORTED_UNTRACED = 8;
/** How many evaluations in one build may carry the nudge: enough to act on, never a loop. */
export const MAX_NUDGES = 2;

/** Words that are in every app's code or every request: finding one proves nothing about a part. */
const GENERIC = new Set((
  'app application apps page pages screen screens feature features system option options button buttons list lists '
  + 'data user users management manage module modules section sections simple basic good nice best new all any '
  + 'and the for with from into view views item items detail details info information support based mode type types '
  + 'add edit update create show display make build banao bana chahiye wala wali wale hona sab sabhi aur'
).split(/\s+/));

/** An imperative that takes parts AWAY. A list under it names what to delete, never what to build. */
const REMOVAL = /\b(?:remove|removing|delete|deleting|drop|get\s+rid\s+of|take\s+out|hatao|hata\s+d[oe]|hata\s+dena|nikal\s+d[oe]|nikalo|mita\s+d[oe])\b/i;

/** A part that IS its own refusal: "no ads", "without login", "bina signup". The comma split keeps the cue inside the part. */
const LEADING_NEGATION = /^(?:no|not|non|without|never|except|excluding|skip|avoid|bina|na)\b|\b(?:nahi|nahin|nhi|mat)(?:\s+(?:chahiye|ho|hona|rakhna|dalna))?$/i;

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The words of a part that can be looked for: three letters or more, and not generic. PURE. */
export function significantWords(part: string): string[] {
  const out: string[] = [];
  for (const raw of String(part ?? '').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []) {
    if (raw.length < 3 || GENERIC.has(raw)) continue;
    if (!out.includes(raw)) out.push(raw);
  }
  return out;
}

/** The sentence or line of `request` that holds `part` (lower-cased), or '' when it is not found verbatim. */
function sentenceHolding(request: string, part: string): string {
  for (const s of request.toLowerCase().split(/[\n.!?।]+/)) {
    if (s.includes(part)) return s;
  }
  return '';
}

/**
 * The parts the user named, in their own words and first-seen order. PURE.
 *
 * Left out, each for a reason:
 *   • a part the user declined or deferred ("no ads", "bina login", "payments come later") — the same negation reading the
 *     curated table uses (`isAffirmativelyRequested`), which also stands down for a platform-composed fix request;
 *   • a part listed under a removal ("remove the banner, footer and sidebar") — the whole sentence is a delete list;
 *   • a part the curated table is already grading for this request, so nothing is asked for or reported twice;
 *   • a part with no word that could be looked for ("good design").
 */
export function namedPartsOf(request: string): string[] {
  const req = String(request ?? '');
  if (!req.trim()) return [];
  const graded = new Set(requestedFeatureLabels(req));
  const out: string[] = [];
  for (const part of enumeratedFeatureItems(req)) {
    if (out.length >= MAX_NAMED_PARTS) break;
    if (significantWords(part).length === 0) continue;
    if (LEADING_NEGATION.test(part.trim())) continue;
    const sentence = sentenceHolding(req, part);
    if (sentence) {
      if (REMOVAL.test(sentence)) continue;
      if (!isAffirmativelyRequested(req, new RegExp(escapeRe(part), 'i'))) continue;
    }
    const label = curatedLabelFor(part);
    if (label && graded.has(label)) continue;
    out.push(part);
  }
  return out;
}

/**
 * The prompt block that hands the builder the user's own list. '' when the request names no parts, so such a
 * prompt is left byte-identical. It restates; it never adds: every line is text the user typed.
 */
export function renderNamedPartsContract(request: string): string {
  const parts = namedPartsOf(request);
  if (!parts.length) return '';
  return [
    'THE PARTS THE USER NAMED, IN THEIR OWN WORDS — every one of these must be in the finished app:',
    ...parts.map((p, i) => `  ${i + 1}. ${p}`),
    '',
    'Each line is the user\'s own wording, in whatever language they wrote: read what it MEANS, then build that,',
    'working for real, and label it in the app with the user\'s word. Do not swap a part for an easier one and do',
    'not leave one out quietly. Before you finish, go down this list and find each part in the code you wrote.',
    'If one truly cannot be built in this app, say so plainly in your reply, by its name.',
  ].join('\n');
}

/**
 * Both up-front contracts as one block: the curated one (already rendered by the caller's own table) and the
 * user's named parts. One call for the build route, so the handler gains no step of its own.
 */
export function withNamedPartsContract(curatedContract: string, request: string): string {
  let named = '';
  try { named = renderNamedPartsContract(request); } catch { named = ''; }
  return [curatedContract, named].filter((s) => typeof s === 'string' && s.trim()).join('\n\n');
}

export interface NamedPartsAudit {
  /** Every part the user named (after the exclusions above). */
  named: string[];
  /** Parts at least one significant word of which appears in a file path or body. */
  traced: string[];
  /** Parts NO significant word of which appears anywhere in the build. A fact about the text, not a verdict. */
  untraced: string[];
  /** Parts that cannot be looked for by word (written in a non-Latin script): contracted, never audited. */
  unchecked: string[];
}

/** A plural or a verb form is the same word: "timers" is found in `Timer`, "sharing" in `share`. */
function stem(word: string): string {
  if (word.length >= 6 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length >= 5 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length >= 4 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

/**
 * Look for each named part in what was built. PURE.
 *
 * Deliberately generous toward "traced": ONE significant word found anywhere (a path, an identifier, a label, a
 * comment) is enough, matched as a substring of its stem so `barcodeScanner`, `BarcodeScanner.tsx` and "Scan
 * barcode" all count. Only total absence is reported. Empty when nothing is built yet.
 */
export function auditNamedParts(
  request: string,
  paths: readonly string[] | undefined,
  sources: ReadonlyArray<{ path: string; content: string }> | undefined,
): NamedPartsAudit {
  const audit: NamedPartsAudit = { named: [], traced: [], untraced: [], unchecked: [] };
  const files = Array.isArray(paths) ? paths : [];
  const bodies = Array.isArray(sources) ? sources : [];
  if (files.length === 0 && bodies.length === 0) return audit;
  audit.named = namedPartsOf(request);
  if (!audit.named.length) return audit;
  // One word of a part is enough, so `calorieCounter`, `calorie_counter` and "Calorie counter" all count.
  const haystack = [
    ...files.map((p) => String(p ?? '')),
    ...bodies.map((s) => `${String(s?.path ?? '')}\n${String(s?.content ?? '')}`),
  ].join('\n').toLowerCase();
  for (const part of audit.named) {
    const words = significantWords(part);
    if (words.some((w) => /[^\x00-\x7f]/.test(w))) { audit.unchecked.push(part); continue; }
    if (words.some((w) => haystack.includes(stem(w)))) audit.traced.push(part);
    else audit.untraced.push(part);
  }
  return audit;
}

/**
 * The lines the BUILDER reads in its evaluation. '' when every part has a trace, so a complete build's
 * evaluation is byte-identical. Worded as a question on purpose: see the header for why this is never a verdict.
 */
export function namedPartsNudge(audit: NamedPartsAudit): string {
  const untraced = audit?.untraced ?? [];
  if (!untraced.length) return '';
  const shown = untraced.slice(0, MAX_REPORTED_UNTRACED);
  const more = untraced.length - shown.length;
  return [
    `Named by the user, and no file in this build mentions ${untraced.length === 1 ? 'it' : 'them'}:`,
    ...shown.map((p) => `  ? "${p}"`),
    ...(more > 0 ? [`  ? …and ${more} more.`] : []),
    'For each one: if it is built under another name (a translation, a synonym), name the file in your reply and',
    'move on. If it is not built, build it now, working for real, before you finish.',
  ].join('\n');
}
