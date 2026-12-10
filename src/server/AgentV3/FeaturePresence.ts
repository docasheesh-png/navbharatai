// AgentV3 — "App Health Culture", slice 1: feature-presence check.
//
// The existing PreviewVerify answers "is the app ALIVE?" (did it render / blank / crash). This answers
// the next question — "does the living app DO the job the user asked for?" — the software equivalent of
// culturing an organism instead of only staining it (admin's biology analogy, 2026-07-12).
//
// It is DETERMINISTIC and CONSERVATIVE: from the user's prompt it derives which common interactive
// features were REQUESTED (add / delete / edit / filter / search / list / auth / theme), then checks the
// RENDERED preview HTML for a matching affordance. A feature is reported "missing" ONLY when its keyword
// is clearly in the prompt AND no matching affordance is found — so it highlights "user asked for Delete
// but there is no delete control" without false-flagging apps that simply used different wording.
//
// Pure + dependency-free (fully unit-testable). Advisory only — it records an honest finding; it never
// blocks or fails a build (a heuristic must never false-fail a working app — the one absolute rule).

import { isAffirmativelyRequested } from './featureRequest';
import { inFlagRollout } from './escalationRollout';
import { envFlag } from '../lib/envFlag';
import { NO_FAKE_FEATURE_RULE } from './noEvalRule';

/**
 * WHAT a "present" verdict actually rests on — and the distinction is load-bearing, not bookkeeping.
 *
 * `control` — a structural or attribute signal that can only come from a real affordance being in the
 *   captured DOM: an `<input>`, a `<button>`, `type="checkbox"`, `type="password"`, a `<ul>`/`<li>`,
 *   a `<form>`, or a `placeholder`/`aria-label` on a field.
 * `text`  — visible PROSE only. The page says the word somewhere. That is a hint about the app and it
 *   is NOT evidence that any control was captured, because `hasControlMatching` tests the page's whole
 *   visible-text blob and cannot tell a button's label from a sentence in a paragraph.
 */
export type PresenceEvidence = 'control' | 'text';

export interface FeatureProbeResult {
  /** The requested feature (stable slug, e.g. 'add', 'delete', 'filter'). */
  feature: string;
  /** A short human label for the report. */
  label: string;
  /** True when a matching affordance was found in the rendered HTML. */
  present: boolean;
  /** For a PRESENT probe, what the verdict rests on. Absent for a missing one. See PresenceEvidence. */
  via?: PresenceEvidence;
}

export interface FeaturePresenceResult {
  /** Every REQUESTED feature that we know how to probe, with its present/missing verdict. */
  probes: FeatureProbeResult[];
  /** Labels of requested features whose affordance was NOT found (the highlight list). */
  missing: string[];
  /** Labels of requested features whose affordance WAS found. */
  present: string[];
  /**
   * Labels of REQUESTED features this check could probe but did not judge — today, the ones a sign-in
   * page hid (see `judgeProbes`). Absent or empty when every requested probe was judged. Additive: the
   * heal, the ledger and the repair prompt read only `probes`/`missing`/`present`; the summary line reads
   * this so it never calls a subset "all" (autopsy 9c612cdb).
   */
  notJudged?: string[];
}

interface FeatureDef {
  feature: string;
  label: string;
  /** Any of these substrings in the (lowercased) prompt marks the feature as REQUESTED. */
  requested: RegExp;
  /**
   * The matching affordance in the rendered HTML, or `false`. Given (rawHtmlLower, visibleTextLower).
   * Returning the EVIDENCE KIND rather than a bare boolean is what lets the corroboration guard below
   * refuse a witness that only ever saw prose.
   */
  present: (htmlLower: string, textLower: string) => PresenceEvidence | false;
}

/** Strip to visible text (labels, button text) — same approach as PreviewVerify.visibleText. */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** How many <input>/<textarea>/contenteditable fields the page shows. */
function inputCount(htmlLower: string): number {
  const inputs = (htmlLower.match(/<input\b/g) || []).length;
  const textareas = (htmlLower.match(/<textarea\b/g) || []).length;
  const editable = (htmlLower.match(/contenteditable=["']?true/g) || []).length;
  return inputs + textareas + editable;
}

/** How many clickable controls (button / role=button / <a>) the page shows. */
function buttonCount(htmlLower: string): number {
  const buttons = (htmlLower.match(/<button\b/g) || []).length;
  const roleBtn = (htmlLower.match(/role=["']button["']/g) || []).length;
  const links = (htmlLower.match(/<a\b/g) || []).length;
  return buttons + roleBtn + links;
}

/**
 * A clickable control (button/link/aria-label) whose text/label matches `re`.
 *
 * ⚠️ IT REPORTS *HOW* IT MATCHED, AND THAT IS THE WHOLE POINT. The `text` branch tests the page's
 * ENTIRE visible-text blob, so a word sitting in an ordinary paragraph satisfies it just as readily as
 * a button's own label — this function cannot tell the two apart, and pretending otherwise is what let
 * a sentence vouch for a control nobody captured (autopsy 56f0c645). An ATTRIBUTE match is different in
 * kind: `aria-label`/`placeholder`/`title`/`value`/`alt` only exist on real elements.
 */
function hasControlMatching(htmlLower: string, textLower: string, re: RegExp): PresenceEvidence | false {
  // Attributes first: strictly stronger evidence, and checking it first means a page that has BOTH is
  // credited with the control rather than the prose.
  const attrs = htmlLower.match(/(?:aria-label|title|value|placeholder|alt)=["']([^"']*)["']/g) || [];
  if (attrs.some((a) => re.test(a))) return 'control';
  if (re.test(textLower)) return 'text';                     // visible button/link text OR mere prose
  return false;
}

/** `true` only when the match came from a real element, never from prose. */
function matchedAControl(m: PresenceEvidence | false): boolean {
  return m === 'control';
}

/**
 * THE PRODUCT ITSELF IS THE ORDER TO BUILD, NEVER AN ADD CONTROL (failedbr #1341, 2026-11-20). ". Create game" became
 * REQ-001 "Add / create", the requirement was carried into #1343, and that turn built a file-creation feature instead of the
 * game. "create a block game", "create an app for notes" name what to build. At most two words may sit before the noun, so
 * "add a task to the game" is still an Add. Defined before FEATURES reads it.
 */
const THE_PRODUCT_ITSELF =
  '(?:(?:a|an|the|my|our|one|ek|new)\\s+)?(?:[\\w-]+\\s+){0,2}(?:games?|apps?|application|website|web\\s*site|webpage|landing\\s+page|clone|software)\\b';

/**
 * What follows "add" when it is an INSTRUCTION TO THE BUILDER rather than a request for an Add control.
 *
 * 🔴 WHY (autopsy `ad1596fc`, 2026-09-21). The prompt was *"**Add** pagination or infinite scroll to the
 * main list so long lists stay fast and easy to browse."* The very first word tripped the `add` probe,
 * no Add button was found in a memory game, and **"Add / create has no visible control" became the
 * build's reported root cause** — for a build that did exactly what was asked.
 *
 * This is the third occurrence of one class, and `featureRequest.ts` already names the other two: a
 * NEGATED mention ("no settings") and a DEFERRED one ("login in stage 3"). This is the present tense:
 * the word is there, affirmative and undeferred, and means something else. `add` is the worst offender
 * because it is also the commonest word an English sentence starts an instruction with.
 *
 * 🔑 The object decides. `add a task` names a thing the USER will add, so an Add control must exist.
 * `add pagination`, `add dark mode`, `add tests` name a CAPABILITY the builder is being told to build —
 * and the second half of report `1682cd03` is the Hinglish form of the same thing, *"…bhi **add karo**"*,
 * where `add karo` is simply "please make this change".
 *
 * ⚠️ A BLOCKLIST, DELIBERATELY, and only after a determiner. The opposite shape — an allowlist of data
 * nouns — has no end (`add a recipe`, `add a song`, `add a patient`), and being wrong there SILENCES a
 * real missing-control finding. Being wrong here only leaves today's false positive in place, which is
 * the safe direction. The known residual: `add a contact page` is not suppressed, because allowing
 * arbitrary words before the noun would swallow `add task and filter`.
 */
const BUILDER_INSTRUCTION_OBJECT =
  '(?:a\\s+|an\\s+|the\\s+|some\\s+|more\\s+|proper\\s+|basic\\s+)*' +
  '(?:pagination|infinite\\s+scroll(?:ing)?|lazy\\s+load(?:ing)?|search(?:ing)?|filter(?:s|ing)?|' +
  'sort(?:s|ing)?|dark\\s+mode|light\\s+mode|theme|login|log\\s*in|sign\\s*up|auth(?:entication)?|' +
  'tests?|validation|animations?|transitions?|charts?|graphs?|responsive(?:ness)?|offline|footer|header|' +
  'nav\\s*bar|navigation|sidebar|menu|pages?|screens?|routes?|tabs?|buttons?|icons?|loading|spinner|' +
  'empty\\s+state|error\\s+handling|modal|dialog|toast|notifications?|shortcuts?|accessibility|seo|' +
  'meta|service\\s+worker|analytics|cach(?:e|ing)|database|api|endpoints?|backend|styling|css|polish|' +
  'features?|functionality|support|ability|option)s?\\b' +
  // The instruction with no object at all: "add it", "add this", and the Hinglish "add karo".
  '|(?:it|this|that|them|these|those)\\b|(?:karo|kar\\s*do|kar\\s*dijiye|kijiye|kare)\\b';

/**
 * A control pattern: WORDS matched as whole words, ICONS matched as themselves.
 *
 * 🔴 WHY IT IS TWO HALVES (autopsy 972acde5, 2026-09-30). Every probe used to write its icons inside
 * the word boundaries — `/\b(delete|remove|✕|🗑)\b/` — and `\b` needs a WORD character on one side,
 * which a symbol never is. So `✕`, `×`, `🗑`, `✏`, `✓`, `🌙` could only ever match wedged between two
 * letters, i.e. never: an icon-only delete, edit or done button — the commonest shape a generated app
 * uses — has been invisible to this check since each probe was written, and the report said the
 * feature had "no visible control". Icons are matched on their own now; words keep their boundaries.
 */
function controlPattern(words: readonly string[], icons: readonly string[] = []): RegExp {
  // 🔴 A DEVANAGARI WORD IS AN ICON TO `\b` (autopsy 2d076ce8, 2026-09-30). Without the `u` flag `\b`
  // is an ASCII boundary, and every Devanagari letter is a non-word character to it — so `\bखोजें\b`
  // could only match wedged between two Latin letters, i.e. never. The fix above for icons was the same
  // fact; a word outside ASCII now takes the literal half by construction, wherever it is listed.
  const isAscii = (x: string): boolean => [...x].every((c) => c.charCodeAt(0) < 128);
  const ascii = words.filter(isAscii);
  const literal = [...words.filter((x) => !isAscii(x)), ...icons];
  const w = ascii.length ? `\\b(?:${ascii.join('|')})\\b` : '';
  const i = literal.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return new RegExp([w, i ? `(?:${i})` : ''].filter(Boolean).join('|') || '(?!)');
}

/**
 * THE CONTROL WORDS, IN THE LANGUAGES OUR OWN APPS ARE WRITTEN IN (autopsy 2d076ce8, 2026-09-30).
 *
 * 🔴 WHY. Every probe spoke English only. NavBharatAI's own tested Bhagavad Gita template labels its
 * search box `<label htmlFor="q">खोजें (हिन्दी अर्थ या अध्याय)</label>` with a Devanagari placeholder —
 * exactly what a Hindi app should do — and the Search probe, which wanted the letters s-e-a-r-c-h,
 * reported *"Search has NO visible control"*. That false finding started a PAID repair pass on the
 * second rung, the repair moved a working search box (still labelled in Hindi, so still "absent"), and
 * the finding became the build's reported root cause. An India-first builder cannot judge a control by
 * whether it is labelled in English.
 *
 * Stems, not inflections: `खोज` covers खोजें / खोजे / खोजिए, `हटा` covers हटाएँ / हटाओ. Matched
 * literally (see `controlPattern`), on attributes first and then on visible text, exactly like the
 * English words beside them. ⚠️ Only the PRESENCE side gained these — what counts as REQUESTED is
 * unchanged, so no new probe can fire from this; an existing one can only stop being wrong.
 */
const HI = {
  search: ['खोज', 'ढूंढ', 'ढूँढ', 'तलाश', 'सर्च'],
  // जोड़ twice on purpose: once with the nukta as a combining mark (ड + ़), once precomposed (ड़) —
  // both are how real text arrives, and they are different code points.
  add: ['जोड़', 'जोड़', 'नया', 'नई', 'सहेज'],
  del: ['हटा', 'मिटा', 'डिलीट'],
  edit: ['संपादित', 'संपादन', 'बदलें', 'एडिट', 'सहेज'],
  done: ['पूरा', 'पूर्ण'],
  filter: ['सभी', 'सक्रिय', 'बाकी'],
  auth: ['लॉगिन', 'लॉग इन', 'साइन इन', 'साइन अप', 'लॉगआउट', 'पंजीकरण'],
  theme: ['डार्क', 'लाइट', 'थीम'],
} as const;

/**
 * A search FIELD: an input the page itself calls a search box. PURE.
 *
 * Three ways a real page says so, each resting on an element: `type="search"`; a `placeholder`,
 * `aria-label` or `title` naming it; or a `<label>` naming it while the page has a field to type in.
 * The third is how an accessible form labels an input — and it is the shape the probe used to miss,
 * because it read only attributes.
 */
function hasSearchField(htmlLower: string): PresenceEvidence | false {
  if (/type=["']search["']/.test(htmlLower)) return 'control';
  const words = controlPattern(['search', 'find', 'lookup'], HI.search);
  const attrs = htmlLower.match(/(?:placeholder|aria-label|title)=["']([^"']*)["']/g) || [];
  if (attrs.some((a) => words.test(a))) return 'control';
  if (inputCount(htmlLower) === 0) return false;
  const labels = htmlLower.match(/<label\b[^>]*>[\s\S]*?<\/label>/g) || [];
  return labels.some((l) => words.test(l.replace(/<[^>]+>/g, ' '))) ? 'control' : false;
}

const FEATURES: FeatureDef[] = [
  {
    feature: 'add', label: 'Add / create',
    // See BUILDER_INSTRUCTION_OBJECT above: `add a task` is a control, `add pagination` is an order.
    requested: new RegExp(
      `\\b(?:add|create|insert)\\b(?!\\s+(?:${BUILDER_INSTRUCTION_OBJECT}))(?!\\s+${THE_PRODUCT_ITSELF})` +
      '|\\bnew\\s+(?:task|item|note|todo|entry|record)\\b',
    ),
    // Needs an input to type into AND a control to submit it (button text or a form).
    present: (h, t) => (inputCount(h) >= 1 && (hasControlMatching(h, t, controlPattern(['add', 'create', 'save', 'submit', 'new', ...HI.add], ['+'])) !== false || /<form\b/.test(h)))
      ? 'control' // an <input> was captured — that is a real affordance, whatever matched the verb
      : false,
  },
  {
    feature: 'delete', label: 'Delete / remove',
    requested: /\b(delete|remove|trash|clear (?:task|item|completed|all))\b/,
    present: (h, t) => hasControlMatching(h, t, controlPattern(
      // `del` and `backspace` are the delete KEY of a keypad (a calculator's DEL, a PIN pad's ⌫) — the
      // same request in a different app, and the one this probe missed in autopsy 972acde5.
      ['delete', 'del', 'remove', 'trash', 'clear', 'backspace', ...HI.del], ['✕', '×', '✖', '🗑', '⌫'],
    )),
  },
  {
    feature: 'edit', label: 'Edit / update',
    requested: /\b(edit|update|rename|modify)\b/,
    present: (h, t) => hasControlMatching(h, t, controlPattern(['edit', 'update', 'rename', 'save', ...HI.edit], ['✎', '✏'])),
  },
  {
    feature: 'complete', label: 'Mark complete / toggle',
    // 🔴 SENSE, NOT JUST PRESENCE (autopsy 8a92e5ed, 2026-09-20). The old pattern accepted a BARE
    // `toggle`, `complete` or `done`. A password generator asked to *"toggle uppercase, numbers and
    // symbols"* was therefore recorded as requesting a task-completion control, found none, and that
    // false finding became the whole build's reported root cause. `toggle` there is a verb taking a
    // SETTING as its object; the feature this probe means always concerns an ITEM being finished. So
    // the keyword must arrive with the company that fixes its sense — which is the same lesson
    // `featureRequest.ts` already encodes for negation ("no settings") and deferral ("login in stage
    // 3"), in a third tense.
    requested: /\bmark\b[^.]{0,20}\b(?:complete|completed|done)\b|\b(?:complete|completed|done)\s+(?:task|item|todo|to-?do|entry|entries|chore)s?\b|\b(?:task|item|todo|to-?do|entry|entries|chore)s?\s+(?:as\s+)?(?:complete|completed|done)\b|\bcheckbox(?:es)?\b|\bchecklist\b|\btick\b[^.]{0,15}\boff\b|\btoggle\b[^.]{0,15}\b(?:complete|completed|done|task|item|todo)s?\b/,
    present: (h, t) => (/type=["']checkbox["']/.test(h) || /role=["']checkbox["']/.test(h))
      ? 'control'
      : hasControlMatching(h, t, controlPattern(['complete', 'done', ...HI.done], ['✓', '✔'])),
  },
  {
    feature: 'filter', label: 'Filter',
    requested: /\b(filter|all\b.*\bactive|active\b.*\bcompleted|tabs?)\b/,
    // A filter UI is usually 2+ sibling toggle controls (All / Active / Completed).
    present: (h, t) => (hasControlMatching(h, t, controlPattern(['all', 'active', 'completed', 'pending', 'show all', ...HI.filter])) !== false && buttonCount(h) >= 2)
      ? 'control' // two or more buttons were captured
      : false,
  },
  {
    feature: 'search', label: 'Search',
    requested: /\b(search|find|lookup)\b/,
    present: (h) => hasSearchField(h),
  },
  {
    feature: 'list', label: 'List / items',
    requested: /\b(list|tasks?|items?|notes?|todos?|entries|records|feed)\b/,
    // A real list OR an honest empty-state ("no tasks yet") both count as "the list surface exists".
    present: (h, t) => {
      if (rendersAListSurface(h)) return 'control';
      // AN EMPTY-STATE SENTENCE IS NOT A CAPTURED LIST. It still counts as "the list surface exists",
      // but only as PROSE — this is the exact branch that vouched for a partial capture in 56f0c645.
      // "No posts yet" is the same sentence about a different noun (Q-3802): the noun list named six and a feed has none of them.
      // The noun must be a PLURAL, the word for a collection (review of #4739): "No account yet? Sign up" is a login page's
      // sentence, and it must not stand in for a feed that is not there.
      return /\bno (?:tasks?|items?|notes?|todos?|results?|entries)\b|\bno (?:[a-z]+ )?[a-z]{2,}s yet\b|\bnothing (?:here|to show)\b|\bempty\b|\badd (?:a|your first)\b/.test(t)
        ? 'text'
        : false;
    },
  },
  {
    feature: 'auth', label: 'Login / authentication',
    // `password` is GONE from this list, for the same reason (autopsy 8a92e5ed). It is the SUBJECT of
    // a password generator, a password manager and a strength meter, none of which is a login — and
    // in that report it probed PRESENT (the app has a `type="password"` field), which is worse than
    // a harmless extra line: the guard below only lets a "missing" finding through once some OTHER
    // probe is present, so this false POSITIVE is what certified the false NEGATIVE above as real.
    // (Since 56f0c645 that witness must rest on a real ELEMENT, so a `type="password"` field would
    // still have certified it — dropping the keyword is what closes this one, not the stricter guard.)
    // Nothing is lost by dropping it. An app that genuinely asks for a password field almost always
    // says login / sign in / sign up / register / account somewhere, and one that says only
    // "password" has the field, so it would have probed present and reported nothing either way.
    requested: /\b(login|log in|log-in|sign in|sign-in|signin|sign up|sign-up|signup|auth|authentication|authenticate|register|registration|user account)\b/,
    present: (h, t) => /type=["']password["']/.test(h)
      ? 'control'
      : hasControlMatching(h, t, controlPattern(['login', 'log in', 'sign in', 'sign up', 'register', 'logout', ...HI.auth])),
  },
  {
    feature: 'theme', label: 'Dark mode / theme toggle',
    requested: /\b(dark mode|light mode|theme (?:toggle|switch)|toggle theme)\b/,
    present: (h, t) => hasControlMatching(h, t, controlPattern(['dark', 'light', 'theme', 'mode', ...HI.theme], ['🌙', '☀'])),
  },
];

/**
 * Is this HTML an UN-rendered SPA shell — an empty root mount, no controls, negligible visible text?
 *
 * ROOT CAUSE (deep-test build #2, 2026-07-17): a Vite/React app is CLIENT-rendered — its served HTML is
 * `<div id="root"></div>` + a script; the inputs/buttons/lists only exist AFTER JS runs in a browser. When
 * the preview capture returns that shell (the browser DOM wasn't captured — a curl fallback, or a snapshot
 * that beat React's first paint), EVERY feature probes as absent → a FALSE "Present: none" that even became
 * the build's rootCause on a fully-working app. Detecting the shell lets the caller stay HONEST ("couldn't
 * verify the DOM") instead of lying that a working app has no features. Pure.
 */
/**
 * Does the page show a LIST of things, whatever tags it is built from? (Q-3802, failedbr #2623.)
 *
 * The probe knew one shape: `<ul>` / `<ol>` / `<li>` / `role="list"`. An "instagram like app" shows its posts as a
 * feed of cards, a ledger shows rows of a table, and neither uses a list tag, so "List / items has NO visible control"
 * was reported about a home screen that was a list from top to bottom. A list is repetition, so each shape here is
 * something REPEATED: list tags, `role="feed"` / `listitem`, two or more `<article>`s, two or more table rows, or three
 * or more elements carrying the very same card-like class. One article or one card is a page, not a list. PURE.
 */
export function rendersAListSurface(htmlLower: string): boolean {
  const h = htmlLower;
  if (/<(?:ul|ol)\b/.test(h) || /role=["'](?:list|feed|listitem)["']/.test(h) || (h.match(/<li\b/g) || []).length >= 1) return true;
  if ((h.match(/<article\b/g) || []).length >= 2) return true;
  if ((h.match(/<tr\b/g) || []).length >= 2 || (h.match(/role=["']row["']/g) || []).length >= 2) return true;
  const seen = new Map<string, number>();
  for (const m of h.matchAll(/\bclass=["']([^"']{3,200})["']/g)) {
    if (!/(?:^|[\s_-])(?:card|item|post|tile|entry|row)(?:$|[\s_-])/.test(m[1])) continue;
    const n = (seen.get(m[1]) ?? 0) + 1;
    if (n >= 3) return true;
    seen.set(m[1], n);
  }
  return false;
}

/**
 * Is this page a SIGN-IN SCREEN — a password field and hardly anything else to press or read? Then the
 * app's features are behind it, and nothing else can be judged from it. Deliberately narrow: a page with
 * a table, or more than a handful of fields, is an app screen that happens to contain a password box
 * (a settings page, a sign-up wizard). PURE.
 */
export function isSignInWall(htmlLower: string): boolean {
  const h = String(htmlLower ?? '').toLowerCase();
  if (!/<input\b[^>]*\btype=["']?password\b/.test(h)) return false;
  if (/<table\b/.test(h)) return false;
  const inputs = (h.match(/<input\b/g) ?? []).length;
  // 🔴 A SIGN-IN PAGE'S OWN BUTTONS ARE NOT APP BUTTONS (autopsy 2f723acb, 2026-10-01). A mock-test app's
  // sign-in page carried "Log in", "Create new account" and three one-tap "Demo Student / Teacher / Admin"
  // buttons — five, one over the old limit — so it was read as an app screen with a password box, nothing
  // signed in, and the page check counted only /login while five routes redirected to it. Buttons that
  // belong to signing in (log in, sign up, demo, guest, forgot, show password, a provider) are not counted.
  const buttons = (h.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [])
    .filter((b) => !SIGN_IN_COMPANION.test(b.replace(/<[^>]*>/g, ' '))).length;
  return inputs <= 4 && buttons <= 4;
}

/** The text of a button that belongs to the sign-in page itself. */
const SIGN_IN_COMPANION = /\b(?:log\s?-?in|sign\s?-?(?:in|up)|register|create\s+(?:an?\s+|new\s+|your\s+)?account|demo|guest|try\s+it|forgot|reset\s+password|show|hide|continue\s+with|google|github|apple|facebook|microsoft|otp|already\s+have|new\s+here)\b/i;

export function isUnrenderedSpaShell(html: string): boolean {
  if (typeof html !== 'string') return true;
  const lower = html.toLowerCase();
  // A known SPA mount point that the framework renders INTO (React root, Next, Gatsby, Vue #app).
  const hasRootMount = /<(?:div|main|section)\b[^>]*\bid=["'](?:root|app|__next|___gatsby)["']/.test(lower);
  if (!hasRootMount) return false; // not a recognisable SPA shell → judge the HTML normally
  const controls = inputCount(lower) + buttonCount(lower)
    + (lower.match(/<(?:ul|ol|li|select|table|form|h[1-6])\b/g) || []).length;
  // A rendered app has real controls and/or meaningful visible text; a bare shell has ~neither.
  return controls === 0 && visibleText(html).length < 40;
}

/**
 * Check which REQUESTED interactive features are visibly present in the rendered preview HTML.
 * Only features whose keywords appear in the prompt are probed. Pure; never throws.
 */
/**
 * `declined` — feature ids the user unticked on the feature card (featurePlan.ts). Not probed, so a
 * declined feature is never reported missing and never "added" by the heal pass behind the user's back.
 */
export function checkFeaturePresence(prompt: string, html: string, declined?: ReadonlySet<string>): FeaturePresenceResult {
  const empty: FeaturePresenceResult = { probes: [], missing: [], present: [] };
  if (typeof prompt !== 'string' || typeof html !== 'string' || !html.trim()) return empty;
  // HONESTY GUARD (build #2): never judge features off an un-rendered SPA shell — we literally cannot see
  // the controls, so claiming they're missing is a false negative. Report nothing (probes:[]) instead.
  if (isUnrenderedSpaShell(html)) return empty;
  const htmlLower = html.toLowerCase();
  const textLower = visibleText(html).toLowerCase();

  const probes: FeatureProbeResult[] = [];
  // Negation-aware (deep-test App #1): a feature the user DECLINED ("no delete", "without search")
  // must not be probed, or we'd false-flag it missing. ONE selection, shared with the requirement
  // ledger (`requestedProbeFeatures`), so what is recorded and what is graded cannot drift apart.
  const asked = new Set(requestedProbeFeatures(prompt, declined).map((f) => f.feature));
  for (const def of FEATURES) {
    if (!asked.has(def.feature)) continue; // not requested (or declined) → don't probe
    let via: PresenceEvidence | false = false;
    try { via = def.present(htmlLower, textLower); } catch { via = false; }
    probes.push(via === false
      ? { feature: def.feature, label: def.label, present: false }
      : { feature: def.feature, label: def.label, present: true, via });
  }
  return judgeProbes(probes, htmlLower);
}

/**
 * Probe a GIVEN set of features by id, whatever the current prompt says (Change Engine, 2026-10-04).
 *
 * `checkFeaturePresence` probes only what THIS prompt asked for — correct for "did the change land?",
 * and blind to "did the change break something the app already had?". The requirement ledger
 * (changeEngine/appSpec.ts) remembers which features a real browser has SEEN working; this re-probes
 * exactly those on a later build, so an edit that silently removes the Delete button is caught.
 *
 * 🔒 Same evidence rules, by construction: the same feature table, and the same guards
 * (`judgeProbes` — unrendered shell, corroboration by a control-backed witness, sign-in wall). A
 * regression may only be claimed where a missing-feature verdict could be. Unknown ids are ignored.
 */
export function probeFeatures(featureIds: ReadonlyArray<string>, html: string): FeaturePresenceResult {
  const empty: FeaturePresenceResult = { probes: [], missing: [], present: [] };
  if (!Array.isArray(featureIds) || featureIds.length === 0 || typeof html !== 'string' || !html.trim()) return empty;
  if (isUnrenderedSpaShell(html)) return empty;
  const wanted = new Set(featureIds);
  const htmlLower = html.toLowerCase();
  const textLower = visibleText(html).toLowerCase();
  const probes: FeatureProbeResult[] = [];
  for (const def of FEATURES) {
    if (!wanted.has(def.feature)) continue;
    let via: PresenceEvidence | false = false;
    try { via = def.present(htmlLower, textLower); } catch { via = false; }
    probes.push(via === false
      ? { feature: def.feature, label: def.label, present: false }
      : { feature: def.feature, label: def.label, present: true, via });
  }
  return judgeProbes(probes, htmlLower);
}

/**
 * The probeable features THIS prompt asks for — the exact selection `checkFeaturePresence` probes,
 * returned on its own so the requirement ledger records the same list the build is graded on.
 */
export function requestedProbeFeatures(prompt: string, declined?: ReadonlySet<string>): Array<{ feature: string; label: string }> {
  if (typeof prompt !== 'string' || !prompt.trim()) return [];
  const promptLower = prompt.toLowerCase();
  return FEATURES
    .filter((def) => !declined?.has(def.feature) && isAffirmativelyRequested(promptLower, def.requested))
    .map((def) => ({ feature: def.feature, label: def.label }));
}

/** The feature ids and labels this module can probe — the vocabulary of the requirement ledger. */
export function probeableFeatures(): Array<{ feature: string; label: string }> {
  return FEATURES.map((f) => ({ feature: f.feature, label: f.label }));
}

/** The shared verdict rules behind both probes. Pure. */
function judgeProbes(probes: FeatureProbeResult[], htmlLower: string): FeaturePresenceResult {
  const empty: FeaturePresenceResult = { probes: [], missing: [], present: [] };
  const presentProbes = probes.filter((p) => p.present);
  // CAPTURE-CORROBORATION GUARD (deep-test build #4, 2026-07-17; widened by real report 1682cd03,
  // 2026-07-17): only report a REQUESTED feature "missing" once the capture is CORROBORATED — i.e. at
  // least one OTHER requested feature probed PRESENT, proving the rendered DOM was really captured. When
  // ZERO probed features are present ("Present: none"), the far likelier cause is a pre-render/partial
  // capture or an over-broad keyword match than a build (which rendered and passed its preview self-check)
  // genuinely shipping none of its UI. A REAL missing-feature result is PARTIAL (some present, some
  // missing); an all-absent result is the capture-miss / false-trigger signature.
  //   • build #4: "renders correctly" at 468s yet FEATURE_COVERAGE claimed Present: none for all 6.
  //   • report 1682cd03: the Hinglish EDIT instruction "rest timer me 30s ka option bhi add karo" — where
  //     "add karo" means "please make this change", NOT "build an Add feature" — tripped the lone `add`
  //     probe, found no Add/create control, and falsely reported "Present: none" (it became the rootCause
  //     of a 95/100 PASSING build). A single unproven signal must not indict a working app.
  // So: any all-absent result (regardless of probe count) stays silent. Advisory-only — a genuinely blank
  // app is caught by the preview/readiness checks, not by this heuristic. Report nothing.
  if (probes.length >= 1 && presentProbes.length === 0) return empty;
  // 🔴 AND THE WITNESS MUST HAVE SEEN A CONTROL (autopsy 56f0c645, 2026-09-21). The guard above rests
  // on one premise — "another feature probed PRESENT, so the DOM really was captured" — and that premise
  // is FALSE for a probe satisfied by prose. The `list` rule counts an empty-state sentence ("No notes
  // yet"), `hasControlMatching` tests the whole visible-text blob, and neither proves one affordance was
  // captured.
  //
  // What that cost, reproduced exactly from the report: a quick-notes app whose search box is present,
  // labelled `aria-label="Search notes"` and wired to a real filter was reported as having NO search
  // control. The capture had painted the heading and the empty-state line and nothing else; `list`
  // matched the sentence, vouched for the capture, and released a false verdict against a working app.
  // 44 characters of text also carried it past `isUnrenderedSpaShell`'s 40-character floor.
  //
  // So corroboration now needs evidence of the right KIND, not merely of the right count — at least one
  // present probe must rest on a real element before any feature may be called missing.
  //
  // 🔒 IT GATES THE ACCUSATION, NOT THE WHOLE RESULT, and this repo's own suite is what established the
  // difference. The first version returned `empty` whenever no control-backed witness existed, which
  // also silenced results where NOTHING was missing — and an all-present result accuses nobody, so
  // there is nothing in it to be wrong about. ("an honest empty-state counts the list surface as
  // present" failed, correctly.) The false-verdict risk lives entirely in the missing list.
  //
  // ⚠️ THE TRADE, STATED: an app that really lacks a control, whose only present feature is
  // prose-matched, now stays SILENT instead of reporting that gap. That is the deliberate direction —
  // this check is advisory, a missed advisory costs one line in a report, and a false "your feature is
  // missing" tells a user their working app is broken (and, inside the AGENTV3_FEATURE_HEAL cohort,
  // spends a model pass adding a control that is already there).
  const missingProbes = probes.filter((p) => !p.present);
  if (missingProbes.length > 0 && !presentProbes.some((p) => p.via === 'control')) return empty;
  // 🔴 A SIGN-IN SCREEN HIDES THE APP, IT DOES NOT LACK IT (autopsy 8e124182, 2026-09-30). The stock
  // app's every route redirected to /login, so the only page a probe could see held an email box, a
  // password box and two buttons. "Login" probed present — which made the capture look corroborated —
  // and "List / items" was reported MISSING from an app whose Stock Items page lists them. That false
  // verdict spent a feature-heal pass (~2 minutes of model time proving the page existed) and still
  // held the release gate at YELLOW. Only the sign-in feature can be judged from behind the door.
  if (missingProbes.some((p) => p.feature !== 'auth') && isSignInWall(htmlLower)) {
    const judgeable = probes.filter((p) => p.feature === 'auth');
    // What the door hid is said, not dropped (autopsy 9c612cdb): without this the summary read
    // "all 1 requested feature(s) are visibly present (Login / authentication)" for a notes app whose
    // Search and Delete were requested and never looked at.
    const notJudged = probes.filter((p) => p.feature !== 'auth').map((p) => p.label);
    return { probes: judgeable, missing: judgeable.filter((p) => !p.present).map((p) => p.label), present: judgeable.filter((p) => p.present).map((p) => p.label), notJudged };
  }
  return {
    probes,
    missing: probes.filter((p) => !p.present).map((p) => p.label),
    present: presentProbes.map((p) => p.label),
  };
}

/**
 * A short, human/agent-facing summary line for the build report. Empty when nothing was probed.
 *
 * 🔴 THE ALL-PRESENT LINE SAYS WHAT WAS JUDGED, NOT "ALL" (autopsy 9c612cdb, 2026-10-12). A video-library
 * request — paste a link to add a video, stream the videos, no ads — was reported as
 * *"all 1 requested feature(s) are visibly present (Add / create)"*. This check has a fixed table of
 * probes (`probeableFeatures()`); "Add" was the only one the request triggered, and playback, streaming
 * and "no ads" are not in the table at all. "All" described the table's reach as if it were the request.
 * So the line names the controls judged, what a sign-in page hid, and the whole probe vocabulary —
 * generated from the table, so a new probe joins the sentence by itself.
 *
 * ⚠️ The MISSING branch below is unchanged on purpose: its text is copied word for word into the user's
 * repair prompt ("What was measured: …"), and it already names only what it measured.
 */
export function featurePresenceSummary(r: FeaturePresenceResult): string {
  if (r.probes.length === 0) return '';
  if (r.missing.length === 0) {
    const hidden = r.notJudged ?? [];
    return `Feature coverage: the ${r.present.length} requested control(s) judged here are visibly present in the running app (${r.present.join(', ')})`
      + (hidden.length > 0 ? `; not judged (behind a sign-in page): ${hidden.join(', ')}` : '')
      + `. This check probes only ${probeableFeatures().map((f) => f.label).join(', ')}; the rest of the request was not judged.`;
  }
  return `Feature coverage: ${r.missing.length} requested feature(s) have NO visible control in the running app — ${r.missing.join(', ')}. Present: ${r.present.join(', ') || 'none'}.`;
}

/**
 * What each verdict RESTED ON, for the admin report. PURE.
 *
 * 🔎 WHY THIS EXISTS AT ALL — it is the other half of the 56f0c645 fix, and the half that took the
 * longest to establish. The report recorded the VERDICT ("Search has no visible control") and none of
 * the evidence, so the finding could not be audited: settling whether a working app had really lost
 * its search box meant hashing the scaffold's `App.tsx`, re-running the probe against a reconstructed
 * DOM, and finally guessing the capture — an hour to answer a question one line could have answered.
 *
 * A finding nobody can check is re-litigated every time it appears. So a present probe now says which
 * KIND of evidence carried it, and the caller records the capture beside it.
 */
export function featurePresenceEvidence(r: FeaturePresenceResult): string {
  if (r.probes.length === 0) return '';
  return r.probes
    .map((p) => `${p.label}=${p.present ? (p.via ?? 'control') : 'absent'}`)
    .join(' · ');
}

/**
 * App Health Culture slice 2 (Phase 1b) — the missing-feature AUTO-FIX pass.
 *
 * Slice 1 only RECORDS a FEATURE_COVERAGE finding (advisory). This flag turns on the closed loop:
 * when the running app rendered but a requested control is missing, run ONE bounded heal pass that
 * adds the missing UI, then re-check. OFF by default (`AGENTV3_FEATURE_HEAL=on` to enable) because
 * it spends an extra repair pass — same opt-in discipline as the runtime auto-fix loop. It NEVER
 * blocks or fails a build: if the heal doesn't add the control, the honest finding still stands.
 */
export function featureHealEnabled(rolloutKey?: string): boolean {
  // Optional percentage canary: AGENTV3_FEATURE_HEAL_PCT=N enables it for N% of builds (keyed by
  // workspaceId) so the admin can measure before a global ramp. Unset PCT = 100% (a plain global "on").
  return inFlagRollout(envFlag('AGENTV3_FEATURE_HEAL'), process.env.AGENTV3_FEATURE_HEAL_PCT, rolloutKey, 'AGENTV3_FEATURE_HEAL_PCT');
}

/** An agent-facing repair instruction for the missing features (used only when a heal pass runs). */
export function featurePresenceRepairPrompt(r: FeaturePresenceResult, regressed: ReadonlyArray<string> = []): string {
  const lost = regressed.filter((l) => !r.missing.includes(l));
  if (r.missing.length === 0 && lost.length === 0) return '';
  return [
    ...(r.missing.length > 0 ? ['The app rendered, but these REQUESTED features have no visible control in the running UI:', ...r.missing.map((m) => `  - ${m}`), ''] : []),
    // Change Engine slice 2: a feature the app HAD on an earlier build and lost in this change. Restore,
    // never redesign — the user did not ask for it to change at all.
    ...(lost.length > 0 ? ['These features WORKED in this app before the current change and are now missing — restore them exactly as they were (same place, same behaviour); do not redesign them:', ...lost.map((m) => `  - ${m}`), ''] : []),
    'Add the missing UI + wiring so each of these features is actually usable in the app. Read the',
    'relevant components first, make the minimum targeted edits, and keep the existing working features',
    'intact. Do not add anything the user did not ask for.',
    // A heal told to "add the missing login" is the likeliest place a fake one gets written (admin
    // 2026-10-04, NO FAKE BUTTON): the rule rides the instruction, not only the system prompt.
    NO_FAKE_FEATURE_RULE,
  ].join('\n');
}
