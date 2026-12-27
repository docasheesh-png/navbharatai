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
//   1. UP FRONT — `renderNamedPartsContract`, as the `named-parts` entry of the ONE request-notes list
//      (requestNotes.ts), so the architect, the fast lane, the one-shot lane and the planners all read the user's
//      own list, numbered, before the first file is written.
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
import { looksLikeMachineError } from '../../lib/platformFixRequest';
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

/**
 * What turns a run of names into a list of parts TO HAVE: "an app WITH a, b and c", "jisme a, b aur c ho",
 * "add a, b and c", "Features:". Without one, a comma run is a complaint ("button kaam nahi kar raha, screen
 * blank hai"), a restyle ("make the header blue, the buttons round") or prose, and none of those names a part.
 */
const PARTS_OPENER = /\b(?:with|including|includes?|such as|having|has|have|contains?|add|adding|plus|jisme|jismein|jisme[iy]n|jinme|jinmein|usme|usmein|isme|ismein|ke saath|daalo|dalo|jodo|jod do)\b|:/i;
/** The same openers in Devanagari, where `\b` does not see a word edge. */
const PARTS_OPENER_INDIC = /जिसमें|जिसमे|जिनमें|इसमें|उसमें|के साथ|जोड़ो|डालो/;
/** A bullet or numbered line: one part per line, the list form a written spec uses. */
const BULLET = /^\s*(?:[-*•]|\d{1,3}[.)])\s+\S/;
/** A fault being described, not a part being asked for. */
const COMPLAINT = /\b(?:undefined|null|nan|exception|typeerror|referenceerror|not working|doesn'?t work|kaam nahi|nahi kar|nahi ho|nahi chal|nahi dikh|nahi aa|crash(?:es|ed|ing)?|blank|broken|slow|toot)\b/i;

/**
 * Where a part sits in the request: the text of its own sentence BEFORE it, and whether its line is a bullet.
 * null when the part is not found verbatim, in which case nothing can be said about how it was asked for.
 */
function placeOf(request: string, part: string): { before: string; sentence: string; bullet: boolean } | null {
  const lines = request.toLowerCase().split('\n');
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    const lineAt = line.indexOf(part);
    if (lineAt < 0) continue;
    const sentences = line.split(/[.!?।]+/);
    const sentence = sentences.find((x) => x.includes(part)) ?? line;
    const bullet = BULLET.test(line);
    // A bullet under a heading that ends in a colon inherits nothing it needs: the bullet itself is the signal.
    return { before: sentence.slice(0, sentence.indexOf(part)), sentence, bullet };
  }
  return null;
}

/**
 * The parts the user named, in their own words and first-seen order. PURE.
 *
 * Left out, each for a reason:
 *   • a part the user declined or deferred ("no ads", "bina login", "payments come later") — the same negation reading the
 *     curated table uses (`isAffirmativelyRequested`), which also stands down for a platform-composed fix request;
 *   • a part listed under a removal ("remove the banner, footer and sidebar") — the whole sentence is a delete list;
 *   • a part the curated table is already grading for this request, so nothing is asked for or reported twice;
 *   • a part with no word that could be looked for ("good design");
 *   • a run that is not a list of parts to HAVE: it needs an opener before it ("with", "jisme", "add", a colon) or
 *     a bullet of its own. 🔴 A FALSE POSITIVE HERE IS AN ORDER to the builder, so a complaint, a restyle or an
 *     error message must never read as one.
 */
export function namedPartsOf(request: string): string[] {
  const req = String(request ?? '');
  if (!req.trim()) return [];
  // A pasted error is evidence of a fault, never a list of parts, whatever punctuation it carries.
  if (looksLikeMachineError(req)) return [];
  const graded = new Set(requestedFeatureLabels(req));
  const out: string[] = [];
  for (const part of enumeratedFeatureItems(req)) {
    if (out.length >= MAX_NAMED_PARTS) break;
    if (significantWords(part).length === 0) continue;
    if (LEADING_NEGATION.test(part.trim())) continue;
    if (COMPLAINT.test(part)) continue;
    const place = placeOf(req, part);
    if (!place) continue;
    if (!place.bullet && !PARTS_OPENER.test(place.before) && !PARTS_OPENER_INDIC.test(place.before)) continue;
    if (COMPLAINT.test(place.before)) continue;
    if (REMOVAL.test(place.sentence)) continue;
    if (!isAffirmativelyRequested(req, new RegExp(escapeRe(part), 'i'))) continue;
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
 * Hindi / Hinglish names for parts the code will spell in English. A part written only in Devanagari
 * used to be contracted and then never audited (`unchecked`). A known synonym lets the same word
 * search run; an unknown Hindi word stays unchecked rather than guessed.
 */
const INDIC_PART_SYNONYMS: Record<string, readonly string[]> = {
  बारकोड: ['barcode'], स्कैनर: ['scanner', 'scan'], उधार: ['credit', 'udhaar', 'loan'],
  खाता: ['ledger', 'khata', 'account'], स्टॉक: ['stock', 'inventory'], बिल: ['bill', 'invoice'],
  चालान: ['invoice'], लीडरबोर्ड: ['leaderboard'], डार्क: ['dark'], मोड: ['mode'],
  लॉगिन: ['login'], लॉग: ['login'], भुगतान: ['payment', 'pay'], खोज: ['search'],
  फ़िल्टर: ['filter'], फिल्टर: ['filter'], सूचना: ['notification'], रिपोर्ट: ['report'],
  डैशबोर्ड: ['dashboard'], प्रोफाइल: ['profile'], प्रोफ़ाइल: ['profile'], सेटिंग: ['setting'],
};

function auditWords(part: string): { words: string[]; unchecked: boolean } {
  const words = significantWords(part);
  const latin = words.filter((w) => !/[^\x00-\x7f]/.test(w));
  const indic = words.filter((w) => /[^\x00-\x7f]/.test(w));
  if (indic.length === 0) return { words: latin, unchecked: false };
  const extra: string[] = [];
  let unknown = false;
  for (const w of indic) {
    const syn = INDIC_PART_SYNONYMS[w];
    if (!syn) { unknown = true; continue; }
    extra.push(...syn);
  }
  const all = [...latin, ...extra];
  if (all.length === 0) return { words: [], unchecked: true };
  // A mixed part with one unknown Hindi word is still looked for by the words we CAN translate.
  return { words: all, unchecked: unknown && extra.length === 0 && latin.length === 0 };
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
    const looked = auditWords(part);
    if (looked.unchecked) { audit.unchecked.push(part); continue; }
    if (looked.words.some((w) => haystack.includes(stem(w)) || haystack.includes(w))) audit.traced.push(part);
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
