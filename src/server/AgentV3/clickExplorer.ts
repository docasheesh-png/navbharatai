// AgentV3 — PRESS EVERY SAFE BUTTON, the way a person trying the app would (competitive gap G1,
// admin 2026-09-28: "best solution jo gaps ko fill kar ke navbharatai ko competitors se aage la jaye").
//
// THE GAP. Everything we run after a build either watches the app PAINT (the preview verifier, the page
// checks, the console capture) or drives ONE derived form (the journey check). Nothing presses the rest
// of the app. So the commonest thing a person does in their first minute — tap the tabs, open the
// menu, press "Start", switch the filter — is the one thing no check of ours has ever done, and the
// commonest failure of a generated app lives exactly there: a button whose handler throws, a tab that
// white-screens the whole app, a link to a page that was never written. The app renders, the build
// says "ready", and the first tap breaks it.
//
// WHAT THIS DOES, and why it costs nothing: one browser (pre-baked into the sandbox image, the same one
// PageRouteCheck and the journey use), no model call, no npm install. It reads the RUNNING page for its
// visible clickable controls, and presses each one on a FRESH load of the page — so a failure is
// attributable to exactly one control, never to the ones pressed before it. After each press it asks
// four questions, each of which has only one honest answer:
//   • did the app crash into an error overlay?
//   • did the screen go blank (the root had content before and has none now)?
//   • did an in-app link land on a page that does not exist?
//   • did the press throw an uncaught error (or log a real one)?
//
// ONE LEVEL DEEPER (same day): a press that worked and changed the screen — a tab, a menu, an in-app
// link — may have opened an inner screen, and that is where "the first page works, the rest is broken"
// lives. The controls it revealed (never ones the first screen already had) are pressed too, bounded by
// MAX_SECOND_LEVEL_CLICKS and MAX_SECOND_LEVEL_PER_PARENT, each reached by pressing its parent UNARMED
// on a fresh load so nothing the parent does is blamed on the child.
//
// 🔒 IT MUST NEVER HARM THE APP OR ITS OWNER, so what it will NOT press is the design, not a detail:
//   • anything whose name says it deletes, clears, pays, buys, sends, shares, logs out, uploads or
//     downloads — a check that empties somebody's list to prove the button works is a check nobody
//     would switch on twice;
//   • a form's submit button — the journey check owns forms, and it types a marker it can clean up;
//   • links that leave the app (another origin, mailto:, tel:, a new tab, a download);
//   • a control with no readable name — an unnamed icon is as likely a trash can as anything else;
//   • and when the app talks to a database the USER owns, every creating or saving verb too, because a
//     row written into somebody's real Supabase is not ours to write (`writesToUserDatabase`, the same
//     rule the journey check obeys).
// Browser dialogs (confirm/alert/prompt) are DISMISSED, so a "Are you sure?" on something we missed
// answers "no".
//
// 🔒 A CHECK THAT COULD NOT LOOK IS NOT A PASS. Three outcomes, never two — the class this repo has paid
// for with `JOURNEY_PASSED` and `PAGE_RENDER_FAILED`: the runner loaded the app and pressed controls
// (`ran`, then passed or failed); it loaded the app and found nothing safe to press (`nothing`); or it
// never reached the app at all (`not run`). Each has its own code.
//
// EVIDENCE, NEVER A GATE. A red result here never fails a build and never spends a model call; it tells
// the user, in their build card, which control broke — and offers the fix as the next step.
//
// PURE. The runner is a STRING built here and executed by the caller in the sandbox. No I/O, no clock,
// no model call in this module.

import { SANDBOX_BROWSER_ARGS, browserScriptRunLine, parseScriptDiagnostic, browserScriptFailureNote, playwrightImport, noPointerLockInstall } from './sandboxBrowserScript';
import { BROWSER_PAGE_OPTIONS } from './signInExplore';
import { DESTRUCTIVE_LOCAL_WORDS, SPENDING_LOCAL_WORDS, DEVANAGARI_NEVER_WORDS } from './localActionWords';
import { MAIN_REGION_EMPTY_JS, BROWSE_MAIN_GRACE_MS } from './PreviewVerify';
import { BROWSER_LIMIT_CONSOLE_SRC } from './absentDeviceConsole';

/** Where the pre-baked Playwright and its browsers live inside the sandbox image. */
export const EXPLORE_TOOLS_DIR = '/home/user/.e-tools';

/** Every result line starts with this — named once, so the parser and the script cannot drift. */
export const EXPLORE_RESULT_MARKER = 'NBAI_EXPLORE ';

/** How many controls on the FIRST screen one build may press. */
export const MAX_EXPLORE_CLICKS = 12;

/**
 * How many SECOND-LEVEL controls may be pressed — the buttons that only appear after a tab, a menu or
 * an in-app link has been opened (2026-09-28). A generated app's inner screens are where "the first
 * page is fine and everything else is broken" lives, and the first-screen pass never saw them.
 */
export const MAX_SECOND_LEVEL_CLICKS = 8;

/** At most this many second-level presses under any one first-level control, so one busy tab cannot spend the budget. */
export const MAX_SECOND_LEVEL_PER_PARENT = 2;

/**
 * A press that changed nothing on a FRESH screen is tried once more after a control that DID change the
 * screen (autopsy d798ddd3, Q-306's sibling Q-305). A calculator's "AC", "+/−" and "%" on a display of 0
 * change nothing, correctly, so the explorer recorded "it responded (nothing visibly changed)" — and a dead
 * clear button would have read exactly the same. Pressing "7" first gives such a control something to act
 * on. This many retries at most, and only first-screen presses.
 *
 * 🔒 Still unchanged after that is reported in words, never as a failure: a "memory recall" with nothing
 * stored legitimately does nothing, and a failing verdict would spend a repair on it.
 */
export const MAX_PRIMED_RETRIES = 3;

/** How long one fresh page load may take before that control is given up on. */
/**
 * 🔴 HOW LONG THE PLAYTEST AND THE CLICK EXPLORER WAIT FOR A GAME TO SHOW ITSELF (failedbr #2588–#2597, 2026-12-08). After the page's `load`
 * the playtest looked ONCE, 1.5 s later, and once more 0.4 s after that — then filed "the game was never played — no game
 * surface (canvas) on the page, and no control that starts a game". A big open world (a 5 km map, a hundred houses) is
 * still building its scene at 2 s in the build sandbox's software renderer: five builds in a row were reported as having
 * no canvas, and nothing told a slow game from a broken one. The runner now polls for a canvas or a start control up to
 * this long, returning the moment either is there (a game that is ready costs nothing), and when nothing comes it says
 * how long it waited and what the screen showed.
 */
export const GAME_READY_WAIT_MS = 12_000;
export const EXPLORE_LOAD_TIMEOUT_MS = 12_000;

/** The runner's own wall clock. It stops starting new presses before this, and says so. */
export const EXPLORE_BUDGET_MS = 75_000;

/** The kill switch. Default ON; `off` restores the pre-change build exactly. */
export function clickExplorerEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_CLICK_EXPLORE ?? '').trim().toLowerCase() !== 'off';
}

/**
 * Names a control must never be pressed for, whatever the app. A word boundary on each side, so
 * "Order summary" is skipped (conservative) while "Borders" is not. Missing a harmless press costs
 * nothing; pressing a harmful one costs the user's data.
 */
export const NEVER_PRESS = new RegExp(
  '\\b(?:delete|remove|clear|reset|erase|wipe|empty|discard|archive|trash|destroy|log ?out|sign ?out|logoff|deactivate|unsubscribe|cancel (?:subscription|order|plan|booking)|pay|payment|buy|checkout|check out|purchase|subscribe|donate|order|place order|upgrade|share|send|email|mail|call|whatsapp|sms|print|download|install|upload|export|import|report|block|ban|kick|revoke'
  + `|${DESTRUCTIVE_LOCAL_WORDS}|${SPENDING_LOCAL_WORDS})\\b`
  + `|${DEVANAGARI_NEVER_WORDS}`,
  'i',
);

/** Names that create or save something — refused only when the app writes to the USER's own database. */
export const WRITE_VERBS = /\b(add|new|create|save|submit|post|publish|book|confirm|update|apply|join|register|sign ?up|enroll|enrol|invite|approve|reject|accept|decline|mark|complete|done|vote|like|follow|rate|comment|(?:jod|bana|jama)(?:o|e|en|ein|iye|na|dein|do)|jama\s*kar\w*|save\s*kar\w*)\b|जोड़|बनाए|सहेज|जमा कर/i;

/**
 * Console lines that are not a defect of the click: React's development warnings, the DevTools advert,
 * the dev server's own chatter, and a failed resource load (a missing favicon is not a broken button).
 * An UNCAUGHT exception is never filtered — that arrives as `pageerror`, not as a console line.
 */
// …and a line that only says OUR browser has no camera/microphone/location (absentDeviceConsole.ts, failedbr #2263).
export const CONSOLE_NOISE = new RegExp(String.raw`^(warning:|download the react devtools|\[vite\]|\[hmr\]|failed to load resource|%c)|favicon|react-refresh|each child in a list should have a unique` + '|' + BROWSER_LIMIT_CONSOLE_SRC, 'i');

/**
 * 🔎 A SEARCH BOX AND A SORT MENU ARE TRIED TOO (admin 2026-09-30, after autopsy ee0e6de5: *"haan,
 * search/sort wala check bana do"*). Pressing buttons proves nothing about a control you TYPE into or
 * PICK from, so a lookup app — a table of every country with a search box and an A–Z / Z–A sort — had
 * both of its controls go untested ("nothing safe to press"), and a search box that filters nothing
 * would have passed every check we own. After the first-screen presses, each qualifying control is tried
 * on a fresh load: a word from the list's own items is typed, or another option is chosen, and the
 * screen's text is compared before and after.
 *
 * 🔒 PRECISION FIRST, because a failure here offers — and on a paid tier runs — a repair:
 *   • only a control that NAMES itself a search (type="search", role="searchbox", or its label, name,
 *     placeholder or id says search / filter / find, in English or Hindi) or a sort/filter menu (its
 *     name or its options say sort, order, filter, category, A–Z, newest, price …);
 *   • never one inside a form (the journey owns forms), a dialog, or a row of the list itself (a row's
 *     own "status" menu is that row's setting, and changing it may save something);
 *   • no menu at all when the app writes to the user's own database;
 *   • only with a list of at least three items (search) or two different items (sort) on the screen,
 *     and a search word taken from those items that not every item contains;
 *   • "did nothing" is decided only after the typing, a wait, Enter and another wait — and a search box
 *     with a button beside it is reported as untested, never as broken, because it may search only
 *     when that button is pressed.
 * A control that did nothing is `unresponsive`: a failure, reported and repaired like a crash.
 */
export const MAX_NARROWING_PROBES = 3;

/** Names that make an input a search box. Hindi forms included: the lookup app in that autopsy said "खोजें". */
export const SEARCH_CONTROL = /search|filter|find|look ?up|query|खोज|ढूं?ढ|ढूँढ|khoj|dhoon?dh|dhund/i;

/**
 * 🌓 A LIGHT/DARK SWITCH IS PRESSED UNTIL THE COLOURS CHANGE (autopsy 8257ca59, 2026-10-01). A
 * calculator's polish step replaced the template's working theme switch with a 🌓 button that toggled a
 * `dark` class on <html>, and no stylesheet had a rule for `.dark`. The explorer pressed it, saw no error,
 * and recorded *"it responded (nothing visibly changed)"* as a pass — its only test is the page's text,
 * and a theme switch changes colours, not words. The reviewer happened to catch it.
 *
 * So a control that names itself a theme switch (its text, aria-label or title) is pressed up to three
 * times on its fresh load — a switch may cycle Auto → Light → Dark, and in a light browser the first step
 * changes nothing — and the computed colours of the page are compared with the mouse moved away and focus
 * dropped, so a hover or focus style on the button itself is never mistaken for the theme changing. No
 * colour change on any press ⇒ `unresponsive`: reported, and repaired like any broken button.
 *
 * 🔒 Precision first: a bare "Light" or "Day" is not enough (a lamp in a smart-home app, a date picker);
 * a later press that could not be made leaves the first verdict standing; a read that failed is "could
 * not tell", never a failure.
 */
export const THEME_CONTROL = /\btheme\b|\bdark\b|\bappearance\b|\b(?:light|night|day) ?mode\b|🌓|🌗|🌘|🌒|🌑|🌙|🌛|🌜|☀|🌞|🔆|थीम|डार्क/iu;

/**
 * 👁 A CONTROL WHOSE NAME PROMISES SOMETHING TO LOOK AT MUST SHOW SOMETHING (Q-518, autopsy 39e982bd,
 * 2026-10-04). The explorer recorded *"OK \"View Details\" — it responded (nothing visibly changed)"* and
 * counted it as a pass. A "Copy" or "Save" legitimately changes nothing on the screen, which is why a quiet
 * press is never judged on its own; but a control that says View, Details, Open, Read more or Learn more
 * promises a screen, a panel, a dialog or a page, and when pressing it leaves the whole page byte-identical
 * — the DOM, the text, the address, the scroll position — and opens no new tab and no file picker, the
 * promise was not kept. That is the `UI_ONLY_CONTROL` class, reached by observation.
 *
 * 🔒 Precision first, because an `unresponsive` press is reported and repaired:
 *   • "nothing changed" is the whole-page hash (`measure`), so a modal, an expanded row, a route change or a
 *     toggled class all count as changed;
 *   • a press that scrolled the page or any scrolling box (a "View menu" that scrolls to its section), opened
 *     a popup (a "View on map" in a new tab) or a file picker ("Open file") did something, and passes;
 *   • "Show more" / "Load more" are deliberately absent — at the end of a list they correctly do nothing;
 *   • a bare "More" or "See" is absent too ("See" is a verb in a sentence-like label).
 */
export const PROMISES_VIEW = /\b(?:view|details?|open|read more|learn more|know more|more info|see details|see all|view all)\b|विवरण|देखें/iu;

/** Presses a theme switch is given before "it changed nothing" may be said (Auto → Light → Dark). */
export const MAX_THEME_PRESSES = 3;

/** Names or options that make a menu a sort or filter menu. Deliberately not "type", "status" or "show". */
export const SORT_CONTROL = /sort|order by|arrange|filter|categor|\ba\s*[-–]\s*z\b|\bz\s*[-–]\s*a\b|ascending|descending|\basc\b|\bdesc\b|newest|oldest|latest|price|low to high|high to low|क्रम|छा[ँं]ट|श्रेणी/i;

/**
 * The word to type into a search box: a word of three or more letters from one of the list's own items
 * that NOT every item contains — so a working search must change what is shown. Unicode-aware, marks
 * included, because a Hindi word split at its vowel signs is not a word. '' when no such word exists.
 * PURE; the runner carries a copy of this body (it cannot import), and a test holds the two equal.
 */
export function pickSearchWord(items: readonly string[]): string {
  const list = (items ?? []).map((t) => String(t ?? ''));
  const lower = list.map((t) => t.toLowerCase());
  const order = [Math.floor(list.length / 2), list.length - 1, 1, 0];
  for (const i of order) {
    const words = (list[i] || '').match(/[\p{L}\p{M}\p{N}]{3,}/gu) || [];
    for (const w of words) {
      const n = lower.filter((t) => t.includes(w.toLowerCase())).length;
      if (n >= 1 && n < list.length) return w;
    }
  }
  return '';
}

/** Whether a control should be pressed, and if not, why — the one rule the in-page collector mirrors. */
export function pressDecision(input: {
  label: string;
  tag: string;
  href?: string | null;
  opensNewTab?: boolean;
  download?: boolean;
  sameOrigin?: boolean;
  submitsForm?: boolean;
  blockWrites?: boolean;
}): { press: true } | { press: false; why: string } {
  const label = String(input.label ?? '').replace(/\s+/g, ' ').trim();
  if (input.tag === 'a') {
    const href = String(input.href ?? '');
    if (input.opensNewTab || input.download) return { press: false, why: 'opens outside the app' };
    if (/^(mailto|tel|sms|javascript):/i.test(href)) return { press: false, why: 'leaves the app' };
    if (input.sameOrigin === false) return { press: false, why: 'goes to another website' };
  }
  if (input.submitsForm) return { press: false, why: 'submits a form (the form check covers it)' };
  if (!label) return { press: false, why: 'has no readable name' };
  if (NEVER_PRESS.test(label)) return { press: false, why: 'could change, send or delete something' };
  if (input.blockWrites && WRITE_VERBS.test(label)) return { press: false, why: 'would write to your own database' };
  return { press: true };
}

/**
 * 🔴 `covered` EXISTS BECAUSE "our instrument could not press it" WAS HIDING AN UNPLAYABLE APP
 * (autopsy 8b8743a3, 2026-10-04). A 3D driving game's three controls — "City Road", "Forest Road" and
 * "Start Race" — each failed with `locator.click: Timeout 4000ms exceeded`, every one was recorded as
 * `skipped`, `summarizeExplore` drops every skipped press, so the verdict was
 * `EXPLORE_NOTHING_TO_PRESS` ("nothing was proven about them") — an info line with no offer and no
 * repair. The app shipped GREEN and the reply told the user to *press Start Race*. The suspect is the
 * full-viewport `<canvas>` the game mounts over its own menu, which is the app's defect, not ours.
 *
 * ⚠️ IT IS DECIDED POSITIVELY, NEVER FROM THE TIMEOUT. A press can fail to complete for reasons that
 * really are ours (a detached node, a slow machine, our own clock). So `covered` is recorded only when
 * the PAGE ITSELF says something else is on top of the control (`document.elementFromPoint` at its
 * centre), or Playwright names an interceptor in as many words. Everything else stays `skipped`.
 */
export type PressVerdict = 'ok' | 'crashed' | 'blank' | 'broken-link' | 'error' | 'unresponsive' | 'covered' | 'skipped';

/** How a control was tried: pressed, typed into (a search box) or picked from (a sort/filter menu). */
export type PressKind = 'press' | 'type' | 'pick';

export interface PressResult {
  /** The control's visible name, as a person would read it. */
  label: string;
  tag: string;
  verdict: PressVerdict;
  /** A plain-language sentence about what happened. */
  note: string;
  /** Up to three error messages that appeared AFTER this press — never the page's own load errors. */
  errors: string[];
  /** Whether anything on the page visibly changed — recorded, never judged (a Copy button changes nothing). */
  changed: boolean;
  /** How it was tried. Absent means pressed — every record written before 2026-09-30. */
  kind?: PressKind;
  /**
   * The first-screen control pressed to REACH this one, when it is a second-level control. Absent on
   * a first-screen press. It is a name a person can follow ("open Settings, then press Save").
   */
  via?: string;
  /**
   * The control pressed FIRST on a retry, because this one changed nothing on a fresh screen
   * (`MAX_PRIMED_RETRIES`). The retry's result replaces the first one.
   */
  primedBy?: string;
  /**
   * What the control's NAME promised, when the explorer judged it by that promise: `theme` (the colours must
   * change — THEME_CONTROL) or `view` (something must appear — PROMISES_VIEW). Absent on every other press.
   */
  expects?: 'theme' | 'view';
  /** On a `covered` press: the covering element's fingerprint (Q-2915) — found in the source by coveringElementSource.ts. */
  coverer?: { name: string; classes: string[]; text: string; ariaLabel: string; tag: string };
}

/** How a press is named to a person: the control, and the screen it was found on when that is not the first. */
export function pressName(p: Pick<PressResult, 'label' | 'via'>): string {
  return p.via ? `"${p.label}" (on the "${p.via}" screen)` : `"${p.label}"`;
}

export interface ExploreSummaryLine {
  /** Whether the app loaded at all. False means the check never reached it. */
  loaded: boolean;
  /** Why it did not load, when it did not. */
  note: string;
  /** How many clickable controls were on the page, and how many were chosen to press. */
  found: number;
  chosen: number;
  /** Up to eight controls that were deliberately not pressed, with the reason. */
  skipped: Array<{ label: string; why: string }>;
  /**
   * Controls that were counted in `found` but never considered, by reason (BR1960). Before this, a control
   * that was hidden, disabled, inside the error overlay, our own badge, or a repeat of one already seen was
   * dropped without a word — and a page whose only two controls were dropped that way was reported as
   * "all deliberately skipped" with an empty list. Absent on older runner output.
   */
  dropped?: ExploreDropped;
}

export interface ExploreDropped { hidden: number; disabled: number; overlay: number; ours: number; repeat: number }
const DROP_KEYS: ReadonlyArray<keyof ExploreDropped> = ['hidden', 'disabled', 'overlay', 'ours', 'repeat'];
const DROP_WORDS: Record<keyof ExploreDropped, string> = {
  hidden: 'hidden or too small to press',
  disabled: 'disabled (often until something is typed or chosen first)',
  overlay: 'inside the error overlay',
  ours: 'our own NavBharatAI badge',
  repeat: 'a repeat of a control already counted',
};

/** The dropped counts as readable phrases, in a fixed order. PURE. */
export function droppedPhrases(d: ExploreDropped | undefined): string[] {
  if (!d) return [];
  return DROP_KEYS.filter((k) => d[k] > 0).map((k) => `${d[k]} ${DROP_WORDS[k]}`);
}

export interface ExploreRun {
  summary: ExploreSummaryLine | null;
  presses: PressResult[];
  /** True when the runner stopped starting new presses because its own clock ran out. */
  outOfTime: boolean;
  /** The runner's own last words, when it produced nothing useful. */
  diagnostic: string | null;
}

const VERDICTS: ReadonlySet<string> = new Set(['ok', 'crashed', 'blank', 'broken-link', 'error', 'unresponsive', 'covered', 'skipped']);

/** Parse the runner's output. Malformed lines are dropped, never guessed at. PURE; never throws. */
export function parseExploreOutput(stdout: string | null | undefined): ExploreRun {
  const run: ExploreRun = { summary: null, presses: [], outOfTime: false, diagnostic: parseScriptDiagnostic(stdout) };
  for (const line of String(stdout ?? '').split('\n')) {
    const at = line.indexOf(EXPLORE_RESULT_MARKER);
    if (at < 0) continue;
    let o: any;
    try { o = JSON.parse(line.slice(at + EXPLORE_RESULT_MARKER.length)); } catch { continue; }
    if (!o || typeof o !== 'object') continue;
    if (o.type === 'summary') {
      run.summary = {
        loaded: o.loaded === true,
        note: String(o.note ?? '').slice(0, 200),
        found: Number.isFinite(o.found) ? Number(o.found) : 0,
        chosen: Number.isFinite(o.chosen) ? Number(o.chosen) : 0,
        skipped: Array.isArray(o.skipped)
          ? o.skipped.slice(0, 8).map((s: any) => ({ label: String(s?.label ?? '').slice(0, 60), why: String(s?.why ?? '').slice(0, 80) }))
          : [],
        ...(o.dropped && typeof o.dropped === 'object'
          ? { dropped: Object.fromEntries(DROP_KEYS.map((k) => [k, Number.isFinite(o.dropped[k]) && o.dropped[k] > 0 ? Math.floor(Number(o.dropped[k])) : 0])) as unknown as ExploreDropped }
          : {}),
      };
    } else if (o.type === 'press' && VERDICTS.has(o.verdict)) {
      run.presses.push({
        label: String(o.label ?? '').slice(0, 60),
        tag: String(o.tag ?? ''),
        verdict: o.verdict as PressVerdict,
        note: String(o.note ?? '').slice(0, 200),
        errors: Array.isArray(o.errors) ? o.errors.slice(0, 3).map((e: unknown) => String(e).slice(0, 200)) : [],
        changed: o.changed === true,
        ...(o.kind === 'type' || o.kind === 'pick' ? { kind: o.kind as PressKind } : {}),
        ...(typeof o.via === 'string' && o.via.trim() ? { via: o.via.slice(0, 60) } : {}),
        ...(typeof o.primedBy === 'string' && o.primedBy.trim() ? { primedBy: o.primedBy.slice(0, 60) } : {}),
        ...(o.expects === 'theme' || o.expects === 'view' ? { expects: o.expects as 'theme' | 'view' } : {}),
        ...(o.verdict === 'covered' && o.coverer && typeof o.coverer === 'object' ? { coverer: {
          name: String(o.coverer.name ?? '').slice(0, 60),
          classes: Array.isArray(o.coverer.classes) ? o.coverer.classes.slice(0, 12).map((c: unknown) => String(c).slice(0, 40)) : [],
          text: String(o.coverer.text ?? '').slice(0, 60),
          ariaLabel: String(o.coverer.ariaLabel ?? '').slice(0, 60),
          tag: String(o.coverer.tag ?? '').slice(0, 20),
        } } : {}),
      });
      // A retry after a primer REPLACES the first try of the same first-screen control (MAX_PRIMED_RETRIES).
      const last = run.presses[run.presses.length - 1];
      /**
       * A retry that could not be pressed adds nothing: the first try stands.
       *
       * ⚠️ `covered` BELONGS HERE WITH `skipped`, and leaving it out would have made autopsy 8b8743a3's
       * fix state something false. A retry is only ever run for a first try that was `ok` and changed
       * nothing, so the control was demonstrably pressable on a fresh screen; if the PRIMER then put
       * something on top of it, replacing that result would report *"cannot be pressed at all"* about a
       * control a user can press. Nothing is lost by standing down: a control genuinely covered on the
       * fresh screen is reported by its own first try, which is never primed and never popped.
       */
      if (last.primedBy && (last.verdict === 'skipped' || last.verdict === 'covered')) run.presses.pop();
      else if (last.primedBy) {
        const first = run.presses.findIndex((p, i) => i < run.presses.length - 1 && p.label === last.label && !p.via && !p.kind && !p.primedBy);
        if (first >= 0) run.presses.splice(first, 1);
      }
    } else if (o.type === 'out-of-time') {
      run.outOfTime = true;
    }
  }
  return run;
}

/**
 * The verdicts that mean the app is broken. ONE set, read by the summary here AND by the repair
 * (`explorerRepair.ts`), which used to keep its own copy — a new failure kind added to one would have
 * been reported and never repaired, or repaired and never reported.
 */
export const FAILING_VERDICTS: ReadonlySet<PressVerdict> = new Set<PressVerdict>(['crashed', 'blank', 'broken-link', 'error', 'unresponsive', 'covered']);
const FAILING = FAILING_VERDICTS;

/** "Pressed 3 control(s)", "Tried 2 search or sort control(s)", or both. PURE. */
export function describeTries(presses: readonly PressResult[]): string {
  const pressed = presses.filter((p) => !p.kind || p.kind === 'press').length;
  const tried = presses.length - pressed;
  const parts = [
    pressed > 0 ? `pressed ${pressed} control(s)` : '',
    tried > 0 ? `tried ${tried} search or sort control(s)` : '',
  ].filter(Boolean).join(' and ');
  return parts ? parts.charAt(0).toUpperCase() + parts.slice(1) : 'Tried nothing';
}

export type ExploreOutcome = 'passed' | 'failed' | 'nothing' | 'not-run';

export interface ExploreVerdict {
  outcome: ExploreOutcome;
  /** The admin report's code — one per outcome, so a check that could not look never borrows a pass. */
  code: 'EXPLORE_PASSED' | 'EXPLORE_FAILED' | 'EXPLORE_NOTHING_TO_PRESS' | 'EXPLORE_NOT_RUN';
  /** One line for the admin report. */
  message: string;
  /** One line per press, for the report's detail. */
  detail: string;
  pressed: number;
  failures: PressResult[];
  /** Every control actually tried (pressed, typed into or picked from), for the user's card. */
  attempts?: PressResult[];
}

/**
 * "ALL DELIBERATELY SKIPPED" MUST BE TRUE (BR1960). The runner's old output had no `dropped`, and the
 * sentence is kept byte-for-byte for it. With `dropped`, the sentence names what actually happened: how
 * many were skipped for a safety reason and how many were never pressable at all. PURE.
 */
function nothingToPressMessage(s: ExploreSummaryLine): string {
  const phrases = droppedPhrases(s.dropped);
  if (phrases.length === 0) return `No control on the home screen was safe to press (${s.found} found, all deliberately skipped).`;
  const parts = [...(s.skipped.length ? [`${s.skipped.length} skipped for safety`] : []), ...phrases];
  return `No control on the home screen could be pressed (${s.found} found: ${parts.join(', ')}).`;
}

/** Decide what the run proved. PURE; never throws. */
export function summarizeExplore(run: ExploreRun): ExploreVerdict {
  const presses = run.presses.filter((p) => p.verdict !== 'skipped');
  const failures = presses.filter((p) => FAILING.has(p.verdict));
  const detail = [
    ...run.presses.map((p) => `${p.verdict.toUpperCase()} ${pressName(p)} — ${p.note}${p.errors.length ? ` [${p.errors[0]}]` : ''}${p.verdict === 'ok' && !p.changed ? ' (nothing visibly changed)' : ''}`),
    ...(run.summary?.skipped ?? []).map((s) => `NOT PRESSED "${s.label}" — ${s.why}`),
    ...droppedPhrases(run.summary?.dropped).map((d) => `NOT CONSIDERED — ${d}`),
    ...(run.outOfTime ? ['Stopped starting new presses: the check reached its own time limit.'] : []),
  ].join('\n');

  if (!run.summary || !run.summary.loaded) {
    const why = run.summary?.note || 'the browser produced no result';
    return {
      outcome: 'not-run', code: 'EXPLORE_NOT_RUN', pressed: 0, failures: [], detail,
      message: `The buttons of the app were not pressed — ${why}.${browserScriptFailureNote(run.diagnostic)}`,
    };
  }
  if (presses.length === 0) {
    return {
      outcome: 'nothing', code: 'EXPLORE_NOTHING_TO_PRESS', pressed: 0, failures: [], detail,
      message: run.summary.chosen > 0
        ? 'Controls were found but none could be pressed on a fresh load, so nothing was proven about them.'
        : nothingToPressMessage(run.summary),
    };
  }
  if (failures.length > 0) {
    const names = failures.slice(0, 3).map(pressName).join(', ');
    return {
      outcome: 'failed', code: 'EXPLORE_FAILED', pressed: presses.length, failures, attempts: presses, detail,
      message: `${describeTries(presses)} in a real browser; ${failures.length} did not work: ${names}.`,
    };
  }
  return {
    outcome: 'passed', code: 'EXPLORE_PASSED', pressed: presses.length, failures: [], attempts: presses, detail,
    message: `${describeTries(presses)} in a real browser; every one responded without breaking the app.`,
  };
}

export interface UserProof {
  ok: boolean;
  headline: string;
  steps: string[];
}

function failureSentence(p: PressResult): string {
  const doing = p.kind === 'type' ? 'Typing into' : p.kind === 'pick' ? 'Changing' : 'Pressing';
  switch (p.verdict) {
    case 'crashed': return `${doing} ${pressName(p)} crashed the app into an error screen.`;
    case 'blank': return `${doing} ${pressName(p)} left the screen blank.`;
    case 'broken-link': return `${pressName(p)} leads to a page that does not exist.`;
    case 'covered': return `${pressName(p)} cannot be ${p.kind === 'type' || p.kind === 'pick' ? 'used' : 'pressed'} at all — something else on the screen is on top of it.`;
    case 'unresponsive': return p.kind === 'pick'
      ? `Choosing a different option in ${pressName(p)} changed nothing on the screen.`
      : p.kind === 'type'
        ? `Typing into ${pressName(p)} changed nothing on the screen — it does not search the list.`
        // A PRESS is judged unresponsive only by what its name promised: a view (PROMISES_VIEW) or a
        // light/dark switch (THEME_CONTROL). A record written before `expects` existed was a theme switch.
        : p.expects === 'view'
          ? `Pressing ${pressName(p)} showed nothing — the screen stayed exactly the same, so whatever it should open is not there.`
          : `Pressing ${pressName(p)} never changed the app's colours — the light/dark switch does not switch the theme.`;
    default: return `${doing} ${pressName(p)} caused an error in the app.`;
  }
}

/** The pass sentences for the user's card, one per kind of control that was tried. PURE. */
function passSentences(attempts: readonly PressResult[], fallbackCount: number): string[] {
  const all = attempts.length ? attempts : [];
  const pressed = all.length ? all.filter((p) => !p.kind || p.kind === 'press').length : fallbackCount;
  const typed = all.filter((p) => p.kind === 'type').length;
  const picked = all.filter((p) => p.kind === 'pick').length;
  const out: string[] = [];
  if (pressed > 0) out.push(`Pressed ${pressed} button${pressed === 1 ? '' : 's'} and link${pressed === 1 ? '' : 's'} one by one — every one worked.`);
  if (typed > 0) out.push(`Typed into the search box — the list changed to match.`);
  if (picked > 0) out.push(`Changed the sort or filter menu — the list changed with it.`);
  return out;
}

/**
 * What the user sees in their build card. Branded, no codes, no tool names, no provider names.
 * Returns an empty headline when nothing was proven, so the card says nothing rather than an
 * encouraging sentence about work that did not happen. PURE.
 */
export function exploreUserSummary(verdict: ExploreVerdict): UserProof {
  if (verdict.outcome === 'passed') {
    return {
      ok: true,
      headline: 'NavBharatAI tested your app in a real browser',
      steps: passSentences(verdict.attempts ?? [], verdict.pressed),
    };
  }
  if (verdict.outcome === 'failed') {
    return {
      ok: false,
      headline: 'NavBharatAI tested your app and found a problem',
      steps: [
        ...verdict.failures.slice(0, 3).map(failureSentence),
        ...(verdict.pressed > verdict.failures.length
          ? [`The other ${verdict.pressed - verdict.failures.length} control(s) tried worked.`]
          : []),
      ],
    };
  }
  return { ok: false, headline: '', steps: [] };
}

/**
 * One card, several checks. The build card has one slot, so the journey's proof and this one are
 * merged rather than one replacing the other: every step is kept, the card is green only when every
 * proof that said something is green, and a problem's headline wins over a pass's. PURE.
 */
export function mergeUserProofs(...proofs: ReadonlyArray<UserProof | null | undefined>): UserProof {
  const spoken = proofs.filter((p): p is UserProof => !!p && !!p.headline && Array.isArray(p.steps) && p.steps.length > 0);
  if (spoken.length === 0) return { ok: false, headline: '', steps: [] };
  if (spoken.length === 1) return spoken[0];
  const ok = spoken.every((p) => p.ok);
  const firstProblem = spoken.find((p) => !p.ok);
  return {
    ok,
    headline: ok ? 'NavBharatAI tested your app in a real browser' : (firstProblem?.headline || 'NavBharatAI tested your app and found a problem'),
    steps: spoken.flatMap((p) => p.steps),
  };
}

/** Build the in-sandbox runner. PURE — returns a shell command string. */
/**
 * The line of Playwright's call log that says WHY a press could not complete.
 *
 * 🔴 WHY (autopsy 5759ad8b, 2026-10-01). A mandi-price app's third tab, "🌤️ Mausam", was reported as
 * *"could not be pressed: locator.click: Timeout 4000ms exceeded."* — the first line of the error, which
 * says that it failed and never why. Playwright's own call log, a few lines below, names the cause
 * ("<nav …> intercepts pointer events", "element is outside of the viewport", "element is not visible"),
 * and whether that is the app's defect (a bar covering a button) or our instrument's is exactly the
 * question the report could not answer. The note now carries that line.
 */
export const PRESS_FAILURE_CAUSE = /intercepts pointer events|not visible|outside of the viewport|not enabled|is disabled|not stable|detached|not attached|not editable|not a <select>/i;

/**
 * `prefix` + the error's first line + the last call-log line naming a cause. Self-contained on purpose: the
 * runner embeds this function's own source, so the browser lane and this file cannot drift. PURE.
 */
export function pressFailureNote(prefix: string, message: string, causeSrc: string, causeFlags: string): string {
  // Playwright colours its call log; the codes are not part of the reason (queue Q-247).
  const lines = String(message || '').split('\n').map((l) => l.replace(/\u001b\[[0-9;]*m/g, '').trim()).filter(Boolean);
  const head = (lines[0] || '').slice(0, 120);
  const cause = new RegExp(causeSrc, causeFlags);
  let why = '';
  for (let i = lines.length - 1; i > 0; i--) {
    if (cause.test(lines[i])) { why = lines[i].replace(/^-\s*/, ''); break; }
  }
  return prefix + head + (why ? ' — ' + why.slice(0, 160) : '');
}

export function clickExplorerScript(previewUrl: string, opts: { blockWrites: boolean; maxClicks?: number; budgetMs?: number; storageState?: string | null }): string {
  const base = String(previewUrl ?? '').trim();
  const cfg = {
    base,
    marker: EXPLORE_RESULT_MARKER,
    maxClicks: Math.max(1, Math.min(MAX_EXPLORE_CLICKS, opts.maxClicks ?? MAX_EXPLORE_CLICKS)),
    maxSecond: MAX_SECOND_LEVEL_CLICKS,
    perParent: MAX_SECOND_LEVEL_PER_PARENT,
    maxPrimed: MAX_PRIMED_RETRIES,
    budgetMs: Math.max(10_000, opts.budgetMs ?? EXPLORE_BUDGET_MS),
    loadMs: EXPLORE_LOAD_TIMEOUT_MS,
    readyMs: GAME_READY_WAIT_MS,
    blockWrites: opts.blockWrites === true,
    // Behind the sign-in page when the app has one — see signInExplore.ts. Null opens it signed out.
    storageState: opts.storageState ?? null,
    neverSrc: NEVER_PRESS.source, neverFlags: NEVER_PRESS.flags,
    writeSrc: WRITE_VERBS.source, writeFlags: WRITE_VERBS.flags,
    noiseSrc: CONSOLE_NOISE.source, noiseFlags: CONSOLE_NOISE.flags,
    maxNarrow: MAX_NARROWING_PROBES,
    searchSrc: SEARCH_CONTROL.source, searchFlags: SEARCH_CONTROL.flags,
    sortSrc: SORT_CONTROL.source, sortFlags: SORT_CONTROL.flags,
    themeSrc: THEME_CONTROL.source, themeFlags: THEME_CONTROL.flags,
    maxThemePresses: MAX_THEME_PRESSES,
    viewSrc: PROMISES_VIEW.source, viewFlags: PROMISES_VIEW.flags,
    causeSrc: PRESS_FAILURE_CAUSE.source, causeFlags: PRESS_FAILURE_CAUSE.flags,
  };
  return `cat > /tmp/nbai-explore.mjs <<'NBAI_EOF'
${clickExplorerModule(cfg)}
NBAI_EOF
${browserScriptRunLine({ toolsDir: EXPLORE_TOOLS_DIR, scriptPath: '/tmp/nbai-explore.mjs', marker: EXPLORE_RESULT_MARKER })}`;
}

/**
 * The ES module the runner executes. Split from the shell wrapper so a test can run it as-is in a real
 * browser. `importLine` defaults to the sandbox's pre-baked Playwright.
 */
export function clickExplorerModule(cfg: Record<string, unknown>, importLine: string = playwrightImport(EXPLORE_TOOLS_DIR)): string {
  return `${importLine}
const cfg = ${JSON.stringify(cfg)};
const say = (o) => console.log(cfg.marker + JSON.stringify(o));
const started = Date.now();
const noise = new RegExp(cfg.noiseSrc, cfg.noiseFlags);
// This file's own pressFailureNote, embedded by value — bound to a const so a bundler that renames the
// declaration cannot break the calls below.
const pressFailureNote = ${pressFailureNote.toString()};

// Runs INSIDE the page. It must mirror pressDecision() exactly — the same regexes are passed in.
function collect(a) {
  // A previous collect on this page left its marks; a stale mark would point a press at the wrong control.
  for (const old of Array.from(document.querySelectorAll('[data-nbai-x]'))) old.removeAttribute('data-nbai-x');
  const never = new RegExp(a.neverSrc, a.neverFlags);
  const writes = new RegExp(a.writeSrc, a.writeFlags);
  const semantic = Array.from(document.querySelectorAll('button, a[href], [role=button], [role=tab], [role=menuitem], [role=link], summary'));
  // A CONTROL WITHOUT A CONTROL'S TAG (autopsy f496c75b): a game's "Tap to Start" was a div with a click
  // listener, and the explorer, reading only buttons and links, found nothing to press. An element is a
  // control here when a click-type listener was added to it (recorded by the init script in freshPage),
  // it carries an inline onclick, or React holds a press handler in its props. Never the page's own
  // roots (a framework listens there for every click), never inside or around a real control (that
  // control is pressed itself, and a press at the centre of a wrapper could land on a Delete inside it).
  const tagged = window.__nbaiClickTargets;
  const roots = new Set([document.documentElement, document.body, document.querySelector('#root, #app, #__next')]);
  const CONTROL = 'button, a[href], input, select, textarea, label, summary, [role=button], [role=tab], [role=menuitem], [role=link], [contenteditable=""], [contenteditable=true]';
  const reactPress = (el) => {
    for (const k of Object.keys(el)) {
      if (k.indexOf('__reactProps$') !== 0) continue;
      const p = el[k];
      return !!(p && (p.onClick || p.onPointerDown || p.onPointerUp || p.onMouseDown || p.onMouseUp || p.onTouchStart || p.onTouchEnd));
    }
    return false;
  };
  const extra = [];
  const all = document.body ? document.body.getElementsByTagName('*') : [];
  for (let n = 0; n < all.length && n < 4000; n++) {
    const el = all[n];
    if (roots.has(el) || el.closest(CONTROL) || el.querySelector(CONTROL)) continue;
    if (el.hasAttribute('onclick') || (tagged && tagged.has(el)) || reactPress(el)) extra.push(el);
  }
  const nodes = semantic.concat(extra.filter((el) => !extra.some((o) => o !== el && el.contains(o))));
  const seen = new Set();
  const chosen = [];
  const skipped = [];
  // Counted, never considered (BR1960): reported so "all deliberately skipped" is never said of these.
  const dropped = { hidden: 0, disabled: 0, overlay: 0, ours: 0, repeat: 0 };
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    if (r.width < 2 || r.height < 2 || st.visibility === 'hidden' || st.display === 'none') { dropped.hidden++; continue; }
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') { dropped.disabled++; continue; }
    if (el.closest('vite-error-overlay, #nextjs-portal')) { dropped.overlay++; continue; }
    // Our own "made by NavBharatAI" badge is not the app's control (its × hides it; nothing to test).
    if (el.closest('[data-nbai-signature]')) { dropped.ours++; continue; }
    const tag = el.tagName.toLowerCase();
    const label = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
    const href = tag === 'a' ? (el.getAttribute('href') || '') : '';
    const key = tag + '|' + label + '|' + href;
    if (seen.has(key)) { dropped.repeat++; continue; }
    seen.add(key);
    let why = '';
    if (tag === 'a') {
      if (el.target === '_blank' || el.hasAttribute('download')) why = 'opens outside the app';
      else if (/^(mailto|tel|sms|javascript):/i.test(href)) why = 'leaves the app';
      else { try { if (new URL(href, location.href).origin !== location.origin) why = 'goes to another website'; } catch { why = 'goes to another website'; } }
    }
    const inForm = !!el.closest('form');
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (!why && tag === 'button' && inForm && (type === 'submit' || type === '')) why = 'submits a form (the form check covers it)';
    if (!why && !label) why = 'has no readable name';
    if (!why && never.test(label)) why = 'could change, send or delete something';
    if (!why && a.blockWrites && writes.test(label)) why = 'would write to your own database';
    if (why) { if (skipped.length < 8) skipped.push({ label: label || '(unnamed)', why }); continue; }
    if (chosen.length < a.maxClicks) {
      el.setAttribute('data-nbai-x', String(chosen.length));
      // A light/dark switch is judged by the page's colours, not its words (THEME_CONTROL). The text alone
      // may say only "Auto" or "🌓", so its aria-label and title are read too.
      const named = [label, el.getAttribute('aria-label') || '', el.getAttribute('title') || ''].join(' ');
      const theme = !!(a.themeSrc && new RegExp(a.themeSrc, a.themeFlags).test(named));
      const view = !theme && !!(a.viewSrc && new RegExp(a.viewSrc, a.viewFlags).test(named));
      chosen.push({ i: chosen.length, tag, label, key, theme, view });
    }
  }
  return { found: nodes.length, chosen, skipped, dropped, keys: Array.from(seen) };
}

// The page's CONTENT, not its size: a calculator's 0 becoming 7 changes no length (autopsy 972acde5).
function measure() {
  const root = document.querySelector('#root, #app, #__next') || document.body;
  const text = (root && root.innerText || '').trim();
  const rich = !!(root && root.querySelector('img, svg, canvas, video, iframe, input, button, textarea, select'));
  const hash = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return x; };
  // Where every scrolling box stands (PROMISES_VIEW): a "View menu" that scrolls to its section changes no
  // DOM at all, and it did something.
  // A scroll that cannot be read is '' on both sides — it never costs the measurement itself.
  let scroll = '';
  try {
    scroll = Math.round(window.scrollX) + ',' + Math.round(window.scrollY);
    const boxes = document.body.getElementsByTagName('*');
    for (let n = 0; n < boxes.length && n < 3000; n++) {
      const b = boxes[n];
      if (b.scrollTop || b.scrollLeft) scroll += '|' + n + ':' + Math.round(b.scrollTop) + ',' + Math.round(b.scrollLeft);
    }
  } catch (e) { scroll = ''; }
  // The app's own MAIN region left literally empty under a painted frame (Q-136 / Q-147's class): the ONE shared
  // in-browser question, so this lane cannot drift from the preview verdict and the per-route check.
  let mainEmpty = false;
  try { mainEmpty = (${MAIN_REGION_EMPTY_JS})(); } catch (e) { mainEmpty = false; }
  return { len: text.length, head: text.slice(0, 160), rich, scroll, mainEmpty, sig: document.body ? hash(document.body.innerHTML) + ':' + hash(document.body.innerText || '') : '' };
}

// The page's COLOURS: html, body and the first 60 visible elements of the app, leaving out the pressed
// control itself (its own hover or focus style is not the theme changing). Runs INSIDE the page.
function look(skip) {
  const out = [];
  const add = (el) => { const st = getComputedStyle(el); out.push(st.backgroundColor + '|' + st.color + '|' + st.borderTopColor); };
  add(document.documentElement);
  if (document.body) add(document.body);
  const own = document.querySelector('[data-nbai-x="' + skip + '"]');
  const root = document.querySelector('#root, #app, #__next') || document.body;
  let n = 0;
  for (const el of Array.from(root ? root.querySelectorAll('*') : [])) {
    if (n >= 60) break;
    if (own && (own === el || own.contains(el))) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    add(el);
    n++;
  }
  return out.join(';');
}

// WHAT IS ON TOP OF A CONTROL WE COULD NOT PRESS. Runs INSIDE the page, so it is self-contained.
// Returns null for every case that is NOT coverage — no such element, nothing to cover (zero area),
// scrolled out of view, or the control itself answering the point. A name is returned only when a
// DIFFERENT element owns the control's own centre, which is the page stating the defect itself.
function coveredBy(a) {
  const el = document.querySelector('[' + a.attr + '="' + a.i + '"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = document.documentElement.clientHeight || window.innerHeight;
  // Off-screen is a different problem (and elementFromPoint would answer null anyway).
  if (r.bottom <= 0 || r.right <= 0 || r.top >= vh || r.left >= vw) return null;
  const x = Math.min(Math.max(r.left + r.width / 2, 1), vw - 1);
  const y = Math.min(Math.max(r.top + r.height / 2, 1), vh - 1);
  const top = document.elementFromPoint(x, y);
  if (!top || top === el || el.contains(top) || top.contains(el)) return null;
  const t = top.getBoundingClientRect();
  const cls = typeof top.className === 'string' ? top.className.trim().split(/\\s+/)[0] : '';
  const name = top.tagName.toLowerCase()
    + (top.id ? '#' + String(top.id).slice(0, 24) : cls ? '.' + cls.slice(0, 24) : '');
  // Q-2915: the element's own fingerprint, so the platform can find it in the source (coveringElementSource.ts).
  const classes = typeof top.className === 'string' ? top.className.trim().split(/\\s+/).filter(Boolean).slice(0, 12).map((c) => c.slice(0, 40)) : [];
  const text = String(top.innerText || top.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
  const aria = String(top.getAttribute('aria-label') || '').trim().slice(0, 60);
  return { name: name, full: t.width >= vw * 0.9 && t.height >= vh * 0.9, classes: classes, text: text, aria: aria, tag: top.tagName.toLowerCase() };
}

// Moves the mouse off the app and drops focus, so a hover or focus style is not read as a change.
async function restLook(page, skip) {
  await page.mouse.move(0, 0).catch(() => {});
  await page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }).catch(() => {});
  await page.waitForTimeout(400);
  return page.evaluate(look, skip).catch(() => null);
}

// Runs INSIDE the page, so it must be self-contained (page.evaluate sends only this function's
// source). One function, three answers, chosen by a.mode:
//   'list'   — the text of the main list's items: the element with the most visible same-tag
//              children that carry text. Its items are what a search narrows and a sort reorders.
//   'text'   — the screen's words with every form control taken out, so a typed query or a chosen
//              option is never mistaken for the app responding to it.
//   'narrow' — the search boxes and sort/filter menus worth trying (see SEARCH_CONTROL), marked.
function narrowingPage(a) {
  const root = document.querySelector('#root, #app, #__next') || document.body;
  const listItems = () => {
    let best = [];
    for (const el of Array.from(root.querySelectorAll('*'))) {
      if (el.closest('select, nav, header, footer, form, vite-error-overlay')) continue;
      const kids = Array.from(el.children);
      if (kids.length < 2) continue;
      const tag = kids[0].tagName;
      const same = kids.filter((k) => k.tagName === tag);
      if (same.length < kids.length * 0.8) continue;
      const vis = same.filter((k) => { const r = k.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (k.innerText || '').trim().length > 0; });
      if (vis.length > best.length) best = vis;
    }
    return best;
  };
  const textOf = (node) => {
    if (!node) return '';
    const c = node.cloneNode(true);
    for (const x of Array.from(c.querySelectorAll('input, select, textarea, option, script, style'))) x.remove();
    return (c.textContent || '').replace(/\\s+/g, ' ').trim();
  };
  if (a.mode === 'list') return listItems().map((k) => (k.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 200));
  if (a.mode === 'text') return textOf(root);

  for (const old of Array.from(document.querySelectorAll('[data-nbai-n]'))) old.removeAttribute('data-nbai-n');
  const search = new RegExp(a.searchSrc, a.searchFlags);
  const sort = new RegExp(a.sortSrc, a.sortFlags);
  const rows = listItems();
  const out = [];
  for (const el of Array.from(document.querySelectorAll('input, select'))) {
    if (out.length >= a.maxNarrow) break;
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    if (r.width < 2 || r.height < 2 || st.visibility === 'hidden' || st.display === 'none') continue;
    if (el.disabled || el.readOnly) continue;
    if (el.closest('form, dialog, [role=dialog], vite-error-overlay')) continue;
    // A control inside a row of the list is that row's own setting, not the list's filter.
    if (rows.some((row) => row.contains(el))) continue;
    const tag = el.tagName.toLowerCase();
    const byFor = el.id ? document.querySelector('label[for="' + CSS.escape(el.id) + '"]') : null;
    const labelText = textOf(byFor) || textOf(el.closest('label'));
    const name = [el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.getAttribute('name'), el.id, el.getAttribute('title'), labelText].filter(Boolean).join(' ');
    if (tag === 'input') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      if (type !== 'search' && type !== 'text') continue;
      if (type !== 'search' && el.getAttribute('role') !== 'searchbox' && !search.test(name)) continue;
    } else {
      if (a.blockWrites) continue;
      const opts = Array.from(el.options).filter((o) => !o.disabled);
      if (opts.length < 2) continue;
      if (!sort.test(name) && !sort.test(opts.map((o) => o.text).join(' '))) continue;
    }
    const shown = (el.getAttribute('aria-label') || labelText || el.getAttribute('placeholder') || '').replace(/\\s+/g, ' ').trim().slice(0, 60)
      || (tag === 'input' ? 'the search box' : 'the sort menu');
    el.setAttribute('data-nbai-n', String(out.length));
    out.push({ i: out.length, tag, label: shown, key: tag + '|' + shown + '|' + out.length });
  }
  return out;
}

// The word to type — the same body as pickSearchWord() in clickExplorer.ts, held equal by a test.
function pickSearchWord(items) {
  const list = (items || []).map((t) => String(t || ''));
  const lower = list.map((t) => t.toLowerCase());
  const order = [Math.floor(list.length / 2), list.length - 1, 1, 0];
  for (const i of order) {
    const words = (list[i] || '').match(/[\\p{L}\\p{M}\\p{N}]{3,}/gu) || [];
    for (const w of words) {
      const n = lower.filter((t) => t.includes(w.toLowerCase())).length;
      if (n >= 1 && n < list.length) return w;
    }
  }
  return '';
}

async function freshPage(browser) {
  // Reduced motion (the one definition every lane uses — signInExplore.ts), plus the saved session.
  const page = await browser.newPage(Object.assign(${JSON.stringify(BROWSER_PAGE_OPTIONS)}, cfg.storageState ? { storageState: cfg.storageState } : {}));
  // No pointer lock under automation (Q-3380): a click on a game canvas would lock the pointer and flood this
  // headless page with synthetic input, starving the game's frames. The game keeps the mouse free instead (the shared stub).
  ${noPointerLockInstall('page')}
  // Remember every element the app gives a click-type listener, before any of its code runs, so collect()
  // can find a div that acts as a button. A WeakSet, not an attribute: the app's DOM is not touched.
  await page.addInitScript(() => {
    try {
      const kinds = new Set(['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']);
      const marked = new WeakSet();
      Object.defineProperty(window, '__nbaiClickTargets', { value: marked });
      const add = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (type, listener, options) {
        try { if (kinds.has(type) && this instanceof Element) marked.add(this); } catch (e) {}
        return add.call(this, type, listener, options);
      };
    } catch (e) {}
  });
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  page.on('popup', (p) => p.close().catch(() => {}));
  return page;
}

async function load(page) {
  const resp = await page.goto(cfg.base, { waitUntil: 'domcontentloaded', timeout: cfg.loadMs });
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
  return resp;
}

// Wide enough to find controls a first-level press revealed, which may sit beyond the first-screen cap.
const wide = Object.assign({}, cfg, { maxClicks: 40 });

// Press a control. An element that never stops moving (an app's own infinite animation that does not
// honour reduced motion) fails Playwright's stability wait however long it waits; for THAT failure
// alone the click is dispatched on the element itself — the same element, no coordinates, so nothing
// covering it can receive the press instead. Every other failure still means "could not be pressed".
// A press that did not complete: OURS, unless the app is covering its own control. Writes the verdict.
// "marked" is -1 whenever the failure happened before the control itself was tried, so the probe is not
// even attempted there — a load that failed or a parent that could not be opened stays ours.
async function judgeFailedPress(page, res, attr, marked, message, prefix) {
  res.verdict = 'skipped';
  res.note = pressFailureNote(prefix, message, cfg.causeSrc, cfg.causeFlags);
  const intercepts = /intercepts pointer events/i.test(String(message || ''));
  const over = marked >= 0 ? await page.evaluate(coveredBy, { attr: attr, i: marked }).catch(() => null) : null;
  if (!over && !intercepts) return;
  res.verdict = 'covered';
  if (over) res.coverer = { name: over.name, classes: over.classes || [], text: over.text || '', ariaLabel: over.aria || '', tag: over.tag || '' };
  const what = over ? (over.full ? 'something covering the whole screen (' + over.name + ')' : over.name) : 'something else on the screen';
  res.note = 'it cannot be ' + (prefix.indexOf('used') >= 0 ? 'used' : 'pressed') + ': ' + what + ' is on top of it';
}

// 🖱️ A CAPTURED MOUSE IS OUR STATE, NOT THE APP'S DEFECT (failedbr #2485, Q-3231). A game captures the mouse when Play is
// pressed (pointer lock: every pointer event goes to the canvas until Esc). A person presses Esc and clicks the button; our
// instrument clicked straight on, the browser said the canvas "intercepts pointer events", and "Full screen" and "Mute"
// were reported as covered — then a 115-second repair was run on a healthy HUD and undone. The lock is released the way
// Esc releases it and the press is made once more; only a control that still cannot be pressed is the app's.
async function releaseCapturedMouse(page) {
  return page.evaluate(() => {
    if (!document.pointerLockElement) return false;
    try { document.exitPointerLock(); } catch (e) { return false; }
    return true;
  }).catch(() => false);
}

async function press(page, i) {
  const loc = page.locator('[data-nbai-x="' + i + '"]').first();
  try {
    await loc.click({ timeout: 4000 });
  } catch (e) {
    const message = String(e && e.message || e);
    if (/intercepts pointer events/i.test(message) && await releaseCapturedMouse(page)) {
      await page.waitForTimeout(150);
      await loc.click({ timeout: 4000 });
      return;
    }
    if (!/not stable/i.test(message)) throw e;
    await loc.dispatchEvent('click');
  }
}

async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
  await page.waitForTimeout(500);
}

// Presses one control on a fresh load. A second-level control is reached by first pressing its
// parent, UNARMED: the parent's own behaviour was judged on its own press, so nothing it does here is
// attributed to the child. Returns the new controls this press revealed when asked to.
async function pressOne(browser, target, discoverAgainst) {
  const res = { type: 'press', label: target.label, tag: target.tag, verdict: 'skipped', note: '', errors: [], changed: false };
  if (target.via) res.via = target.via;
  const page = await freshPage(browser);
  let armed = false;
  let navStatus = 0;
  let revealed = [];
  let marked = -1;
  page.on('pageerror', (e) => { if (armed && res.errors.length < 3) res.errors.push(String(e && e.message || e).slice(0, 200)); });
  page.on('console', (m) => { if (armed && m.type() === 'error') { const t = String(m.text()); if (!noise.test(t) && res.errors.length < 3) res.errors.push(t.slice(0, 200)); } });
  page.on('response', (r) => { try { if (armed && r.request().isNavigationRequest() && r.frame() === page.mainFrame()) navStatus = r.status(); } catch {} });
  // A new tab, a file picker or a download is something the press DID, though the page itself is unchanged.
  let openedElsewhere = false;
  page.on('popup', () => { if (armed) openedElsewhere = true; });
  page.on('filechooser', () => { if (armed) openedElsewhere = true; });
  page.on('download', () => { if (armed) openedElsewhere = true; });
  try {
    await load(page);
    if (target.parentKey) {
      const first = await page.evaluate(collect, wide);
      const parent = first.chosen.find((c) => c.key === target.parentKey);
      if (!parent) { res.note = 'the screen it lives on could not be reopened'; await page.close().catch(() => {}); return { res, revealed }; }
      await press(page, parent.i);
      await settle(page);
    }
    let again = await page.evaluate(collect, target.parentKey ? wide : cfg);
    // A retry: press the control that DID change the screen first, unarmed (it was judged on its own press).
    if (target.primerKey) {
      const primer = again.chosen.find((c) => c.key === target.primerKey);
      if (!primer) { res.note = 'the control it was to be tried after was not there on a fresh load'; await page.close().catch(() => {}); return { res, revealed }; }
      await press(page, primer.i);
      await settle(page);
      again = await page.evaluate(collect, cfg);
      res.primedBy = target.primerLabel;
    }
    const hit = again.chosen.find((c) => c.key === target.key);
    if (!hit) { res.note = 'the control was not there on a fresh load'; await page.close().catch(() => {}); return { res, revealed }; }
    const before = await page.evaluate(measure);
    const beforeUrl = page.url();
    const lookBefore = hit.theme ? await restLook(page, hit.i) : null;
    armed = true;
    marked = hit.i;
    await press(page, hit.i);
    await settle(page);
    const overlay = await page.locator('vite-error-overlay, #nextjs-portal, .react-error-overlay').count().catch(() => 0);
    let after = await page.evaluate(measure).catch(() => null);
    // A main region that empties may be a screen fetching its data: give it the same short grace the paint
    // wait gives, inside this press's own budget, before calling it the frame alone.
    if (after && after.mainEmpty && !before.mainEmpty) {
      const until = Date.now() + ${BROWSE_MAIN_GRACE_MS};
      while (Date.now() < until && after && after.mainEmpty) {
        await page.waitForTimeout(250);
        after = await page.evaluate(measure).catch(() => after);
      }
    }
    const moved = page.url() !== beforeUrl;
    res.changed = moved || !after || after.sig !== before.sig;
    const missingPage = moved && (navStatus >= 400 || (after && after.len < 300 && /^(cannot get|404\\b|page not found|not found)/i.test(after.head)));
    if (overlay > 0) { res.verdict = 'crashed'; res.note = 'the app crashed into an error overlay'; }
    else if (before.len > 0 && after && after.len === 0 && !after.rich) { res.verdict = 'blank'; res.note = 'the screen went blank'; }
    else if (!before.mainEmpty && after && after.mainEmpty) { res.verdict = 'blank'; res.note = "only the app's frame was left — its main area went empty"; }
    else if (missingPage) { res.verdict = 'broken-link'; res.note = 'it opened a page that does not exist'; }
    else if (res.errors.length > 0) { res.verdict = 'error'; res.note = 'the app threw an error when it was pressed'; }
    else { res.verdict = 'ok'; res.note = moved ? 'it opened another page, which loaded' : 'it responded'; }
    res.moved = moved;
    if (res.verdict === 'ok' && res.primedBy) {
      res.note = res.changed
        ? 'it responded once "' + res.primedBy + '" had been pressed first'
        : 'it changed nothing, even after "' + res.primedBy + '" was pressed first';
    }
    // A light/dark switch must change the page's colours within a full cycle of presses (THEME_CONTROL).
    if (res.verdict === 'ok' && !moved && lookBefore !== null) {
      let presses = 1;
      let verdictLook = 'unknown';
      for (;;) {
        const now = await restLook(page, hit.i);
        if (now === null) break;
        if (now !== lookBefore) { verdictLook = 'changed'; break; }
        if (presses >= cfg.maxThemePresses) { verdictLook = 'same'; break; }
        try { await press(page, hit.i); await settle(page); presses++; } catch { break; }
      }
      if (res.errors.length > 0) { res.verdict = 'error'; res.note = 'the app threw an error when it was pressed again'; }
      else if (verdictLook === 'changed') { res.changed = true; res.note = presses > 1 ? "it changed the app's colours on press " + presses : "it changed the app's colours"; }
      else if (verdictLook === 'same') { res.verdict = 'unresponsive'; res.note = 'pressing it ' + presses + " times never changed the app's colours — a light/dark switch that does not switch"; }
    }
    if (hit.theme) res.expects = 'theme';
    // A control whose name promises something to look at must show something (PROMISES_VIEW): the page,
    // its address and every scroll position byte-identical, and no tab, picker or download, is a promise
    // not kept. Anything at all that moved is a pass, exactly as before.
    if (hit.view) {
      res.expects = 'view';
      if (res.verdict === 'ok' && !res.changed && !moved && !openedElsewhere && after && after.scroll === before.scroll) {
        res.verdict = 'unresponsive';
        res.note = 'its name promises something to look at, and pressing it changed nothing — not the screen, the address or the scroll position';
      }
    }
    armed = false;
    // Only a press that WORKED and CHANGED the screen can open a new screen worth exploring; a broken
    // one has already been reported, and exploring past it would report its damage a second time.
    if (discoverAgainst && res.verdict === 'ok' && res.changed) {
      const next = await page.evaluate(collect, wide).catch(() => null);
      if (next) revealed = next.chosen.filter((c) => !discoverAgainst.has(c.key));
    }
  } catch (e) {
    // The press itself could not complete. That is our instrument (detached, our own clock) and stays
    // skipped — UNLESS the page says something is on top of the control, which is the app's own defect.
    await judgeFailedPress(page, res, 'data-nbai-x', marked, String(e && e.message || e), 'could not be pressed: ');
  }
  armed = false;
  await page.close().catch(() => {});
  return { res, revealed };
}

// Tries one search box or sort menu on a fresh load: type a word from the list, or choose another
// option, and see whether the screen's words change. Nothing typed is ever submitted.
async function narrowOne(browser, target) {
  const kind = target.tag === 'select' ? 'pick' : 'type';
  const res = { type: 'press', kind, label: target.label, tag: target.tag, verdict: 'skipped', note: '', errors: [], changed: false };
  const page = await freshPage(browser);
  let armed = false;
  let marked = -1;
  page.on('pageerror', (e) => { if (armed && res.errors.length < 3) res.errors.push(String(e && e.message || e).slice(0, 200)); });
  page.on('console', (m) => { if (armed && m.type() === 'error') { const t = String(m.text()); if (!noise.test(t) && res.errors.length < 3) res.errors.push(t.slice(0, 200)); } });
  try {
    await load(page);
    const found = await page.evaluate(narrowingPage, Object.assign({}, cfg, { mode: 'narrow' }));
    const hit = found.find((c) => c.key === target.key);
    if (!hit) { res.note = 'the control was not there on a fresh load'; await page.close().catch(() => {}); return res; }
    const loc = page.locator('[data-nbai-n="' + hit.i + '"]').first();
    const items = await page.evaluate(narrowingPage, { mode: 'list' });
    const enough = kind === 'type' ? items.length >= 3 : new Set(items).size >= 2;
    if (!enough) { res.note = 'there was no list on the screen for it to change'; await page.close().catch(() => {}); return res; }
    const before = await page.evaluate(narrowingPage, { mode: 'text' });
    const beforeMeasure = await page.evaluate(measure);
    const waitChange = async (ms) => {
      const until = Date.now() + ms;
      for (;;) {
        const now = await page.evaluate(narrowingPage, { mode: 'text' }).catch(() => null);
        if (now !== before) return true;
        if (Date.now() >= until) return false;
        await page.waitForTimeout(250);
      }
    };
    let tried = '';
    let changed = false;
    if (kind === 'type') {
      tried = pickSearchWord(items);
      if (!tried) { res.note = 'every item on the list shares the same words, so no search could narrow it'; await page.close().catch(() => {}); return res; }
      armed = true;
      marked = hit.i;
      await loc.fill(tried, { timeout: 4000 });
      changed = await waitChange(2500);
      if (!changed) { await loc.press('Enter', { timeout: 2000 }).catch(() => {}); changed = await waitChange(1500); }
    } else {
      const choices = await loc.evaluate((s) => Array.from(s.options).filter((o) => !o.disabled && o.value !== s.value).map((o) => ({ v: o.value, t: (o.text || '').trim() })));
      if (!choices.length) { res.note = 'it has no other option to choose'; await page.close().catch(() => {}); return res; }
      armed = true;
      marked = hit.i;
      for (const c of choices.slice(0, 2)) {
        tried = c.t || c.v;
        await loc.selectOption(c.v, { timeout: 4000 });
        changed = await waitChange(2000);
        if (changed) break;
      }
    }
    await settle(page);
    const overlay = await page.locator('vite-error-overlay, #nextjs-portal, .react-error-overlay').count().catch(() => 0);
    const after = await page.evaluate(measure).catch(() => null);
    res.changed = changed;
    if (overlay > 0) { res.verdict = 'crashed'; res.note = 'the app crashed into an error overlay'; }
    else if (beforeMeasure.len > 0 && after && after.len === 0 && !after.rich) { res.verdict = 'blank'; res.note = 'the screen went blank'; }
    else if (res.errors.length > 0) { res.verdict = 'error'; res.note = 'the app threw an error when it was used'; }
    else if (changed) { res.verdict = 'ok'; res.note = (kind === 'type' ? 'typing "' : 'choosing "') + tried + '" changed what the screen shows'; }
    else {
      const buttonBeside = kind === 'type' && await loc.evaluate((el) => {
        const box = el.parentElement && (el.parentElement.parentElement || el.parentElement);
        return !!(box && box.querySelector('button, [role=button], input[type=submit], input[type=button]'));
      }).catch(() => true);
      if (buttonBeside) { res.verdict = 'skipped'; res.note = 'nothing changed while typing; it may search only when the button beside it is pressed'; }
      else { res.verdict = 'unresponsive'; res.note = (kind === 'type' ? 'typing "' : 'choosing "') + tried + '" changed nothing on the screen'; }
    }
  } catch (e) {
    await judgeFailedPress(page, res, 'data-nbai-n', marked, String(e && e.message || e), 'could not be used: ');
  }
  armed = false;
  await page.close().catch(() => {});
  return res;
}

const browser = await chromium.launch({ args: ${JSON.stringify(SANDBOX_BROWSER_ARGS)} });
try {
  let plan;
  {
    const page = await freshPage(browser);
    try {
      const resp = await load(page);
      if (resp && resp.status() >= 400) { say({ type: 'summary', loaded: false, note: 'the app answered HTTP ' + resp.status(), found: 0, chosen: 0, skipped: [] }); plan = null; }
      else {
        plan = await page.evaluate(collect, cfg);
        // 🔴 A SCREEN STILL BUILDING ITSELF IS NOT A SCREEN WITH NOTHING ON IT (failedbr #2588–#2597, 2026-12-08): an open
        // world mounts its title screen seconds after the network goes quiet, and the first look filed "No control on the
        // home screen could be pressed". Look again until a control is there, for at most cfg.readyMs (the playtest's wait).
        for (const t0 = Date.now(); !plan.chosen.length && Date.now() - t0 < (Number(cfg.readyMs) || 0);) {
          await page.waitForTimeout(400);
          plan = await page.evaluate(collect, cfg);
        }
        plan.narrow = await page.evaluate(narrowingPage, Object.assign({}, cfg, { mode: 'narrow' })).catch(() => []);
      }
    } catch (e) {
      say({ type: 'summary', loaded: false, note: 'the app could not be opened: ' + String(e && e.message || e).slice(0, 120), found: 0, chosen: 0, skipped: [] });
      plan = null;
    }
    await page.close().catch(() => {});
  }
  if (plan) {
    say({ type: 'summary', loaded: true, note: '', found: plan.found, chosen: plan.chosen.length, skipped: plan.skipped, dropped: plan.dropped });
    // Every control the first screen carries, pressed or not: a second-level control is one that was
    // NOT already there, so a header button present on every screen is never pressed twice.
    const firstScreen = new Set(plan.keys);
    const second = [];
    const queued = new Set();
    let outOfTime = false;
    const firstPressed = [];
    for (const target of plan.chosen) {
      if (Date.now() - started > cfg.budgetMs - 8000) { outOfTime = true; break; }
      const { res, revealed } = await pressOne(browser, target, firstScreen);
      say(res);
      firstPressed.push({ target, res });
      let taken = 0;
      for (const c of revealed) {
        if (taken >= cfg.perParent || queued.has(c.key)) continue;
        queued.add(c.key);
        second.push({ key: c.key, label: c.label, tag: c.tag, parentKey: target.key, via: target.label });
        taken++;
      }
    }
    // A press that changed nothing on a fresh screen is tried again after one that changed it (MAX_PRIMED_RETRIES).
    const primer = firstPressed.find((p) => p.res.verdict === 'ok' && p.res.changed && !p.res.moved && !p.target.theme);
    // A "View details" that showed nothing on a fresh screen gets the same second chance (PROMISES_VIEW): it may
    // need something chosen first, and the retry's verdict replaces the first one.
    const quiet = primer ? firstPressed.filter((p) => p !== primer && (p.res.verdict === 'ok' || (p.res.verdict === 'unresponsive' && p.res.expects === 'view')) && !p.res.changed && !p.target.theme) : [];
    for (const p of quiet.slice(0, Number.isFinite(cfg.maxPrimed) ? cfg.maxPrimed : 0)) {
      if (outOfTime || Date.now() - started > cfg.budgetMs - 8000) { outOfTime = true; break; }
      const { res } = await pressOne(browser, Object.assign({}, p.target, { primerKey: primer.target.key, primerLabel: primer.target.label }), null);
      say(res);
    }
    // The search boxes and sort menus of the first screen, before any inner screen.
    for (const target of (plan.narrow || [])) {
      if (outOfTime || Date.now() - started > cfg.budgetMs - 8000) { outOfTime = true; break; }
      say(await narrowOne(browser, target));
    }
    for (const target of second.slice(0, cfg.maxSecond)) {
      if (outOfTime || Date.now() - started > cfg.budgetMs - 8000) { outOfTime = true; break; }
      const { res } = await pressOne(browser, target, null);
      say(res);
    }
    if (outOfTime) say({ type: 'out-of-time' });
  }
} finally {
  await browser.close().catch(() => {});
}
`;
}
