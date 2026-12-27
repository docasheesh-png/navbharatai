// AgentV3 (Vargen 3.0) — intent classification for cost routing + surgical edit detection.
//
// Every v5.0 message currently runs the full Claude native-tool-use agent loop,
// which is expensive even for a plain "hello". This pure classifier lets the
// route answer clearly social/conversational turns cheaply via the existing
// non-Claude free router and reserve the premium Claude build loop for real
// build/engineering requests — WITHOUT changing the user experience.
//
// SAFETY: every CLEAR signal (explicit build/edit verbs, a comparison/informational question, a
// "something isn't working" report, a continuation phrase, a long/code-bearing message, or any of the
// broader BUILD_SIGNALS tech-noun catch-all) is resolved deterministically and takes priority — a real
// build/edit request is never answered conversationally. Only the TRUE last-resort default (no signal
// matched at all — a narrow, rare corner case) now prefers 'chat' over 'new_build' (admin decision,
// 2026-07-01: "text reply > build app" — a real report showed a ~9-minute build start for what was
// only a question). The chat reply itself is prompted to offer to build/edit when that seems meant, so
// this never becomes "it refuses to build" — it just asks first instead of assuming. Pure and
// deterministic (no I/O), so it is trivially unit-testable.
//
// EDIT DETECTION: distinguishes 'new_build' (create something fresh) from
// 'edit_existing' (modify what is already there). When 'edit_existing' is
// detected the route injects the current file tree and the surgical-edit system
// prompt, preventing the agent from rebuilding everything from scratch.

/**
 * Three-way intent classification:
 *  'chat'          — plain social / conversational turn (greeting, thanks, …)
 *  'new_build'     — creating a fresh app / feature from scratch
 *  'edit_existing' — modifying / fixing / refactoring something that already exists
 */
// The ONE dependency this otherwise self-contained classifier takes: a pure, I/O-free constants
// module shared with the client, so the platform's own generated prompt has a single definition.
import { isSourcePathOnly } from '../lib/sourcePathPrompt';
import { isPlatformContinuePrompt } from '../../lib/continueBuildPrompts';
import { isPlatformFixRequest, looksLikeMachineError } from '../../lib/platformFixRequest';
import { platformSuggestedReply } from './platformSuggestedReplies';
// `wantsAttemptBack` is consulted rather than re-listed: GreenGuard owns that phrase list ON PURPOSE
// (exact-phrase, substring-matched, with the Hinglish forms real users type), and a second copy here is
// the drift `platformSuggestedReplies.ts` exists to end. GreenGuard.ts imports nothing, so no cycle.
import { wantsAttemptBack } from './GreenGuard';

export type BuildIntent = 'chat' | 'new_build' | 'edit_existing';

// ── Signal arrays ─────────────────────────────────────────────────────────────

/**
 * Signals that clearly indicate CREATING something new.
 * If any of these appear, the intent is 'new_build' regardless of EDIT_SIGNALS
 * (so "build a new page and fix the footer" stays 'new_build').
 */
const NEW_BUILD_SIGNALS: readonly string[] = [
  // English creation verbs
  'build', 'create', 'make', 'generate', 'develop', 'design', 'deploy',
  'implement', 'scaffold', 'launch', 'migrate', 'install', 'integrate',
  'connect', 'configure', 'setup', 'set up', 'wire', 'style', 'render',
  // Hindi/Hinglish creation
  'banao', 'bana do', 'banade', 'bana de', 'banade do',
  'banwao', 'likho', 'likh do', 'bana dena', 'bana doge', 'design karo',
];

/**
 * The `bana-` family of Hindi/Hinglish build ORDERS, as a shape rather than a word list.
 *
 * 🔴 THE DEFECT (autopsy `f152c1ab`, 2026-09-20). *"Mughe eak aisa app **bna kar do** jisme mai apna
 * pdf file ko audio overview me bnaba saku"* — an unmistakable order for an app — classified as
 * `new_build` at **LOW** confidence. `userAskedForAnAppToBeBuilt` requires HIGH, so it answered
 * FALSE; `anAppWasOrderedButNotRecognised` is the AND of that and "signals matched nothing", so it
 * answered FALSE too; and the request was filed as **`taskType: 'chat'`, `complexityScore: 5`** —
 * the score of the word "hi" — for a build that then ran for 3.7 minutes and was abandoned by the
 * user.
 *
 * ⚠️ **THE MISSPELLING IS NOT THE CAUSE, and chasing it would have fixed nothing.** Measured: the
 * same sentence spelled perfectly — *"Mujhe ek aisa app **bana kar do** …"* — is ALSO `low`. So is
 * *"ek app **bana ke do**"*, *"app **bana kar dijiye**"*, *"mujhe ek app **banaiye**"*.
 *
 * 🔑 THE CLASS: **`NEW_BUILD_SIGNALS` ENUMERATES SURFACE FORMS OF A VERB THAT HINDI SPLITS AND
 * INFLECTS.** It holds `bana do`, `bana de`, `bana dena`, `bana doge`, `banao`, `banade`, `banwao` —
 * every one a form with NOTHING between the stem and the auxiliary. Hindi routinely puts a light
 * verb there (`bana **kar** do`, `bana **ke** do`) and swaps the auxiliary for a polite one
 * (`dijiye`). A list cannot be complete against an inflecting language, in the same way this repo
 * already records that `theme-compat.css`'s allowlist could never be complete against an
 * open-ended set of class names. So this is a SHAPE: stem · optional light verb · giving auxiliary.
 *
 * 🔴 AND THE EVIDENCE WAS ALREADY IN THIS FILE. The comment at the `mat banana` rule below quotes a
 * real user, verbatim: *"Tum mujhe as a app **bana kar do** … koi quiz app mat banana"*. The exact
 * form that fails here is written into this module's own documentation as something a real person
 * typed.
 *
 * 🔒 PRECISION-FIRST, and the asymmetry decides every judgement call. A MISS costs a mis-sized
 * report and a cheap-engine start — recoverable. A FALSE POSITIVE turns a QUESTION into a
 * HIGH-confidence build order, which this repo prices at 29 minutes and real money (autopsy
 * 5abad374). So the stem list is explicit (`bana` / `bnaa` / `bna`, never bare `ban`) and the
 * ambiguous forms are deliberately LEFT OUT: `banaya` / `banayi` are PAST ("maine ek app banaya"),
 * `ban gaya` is a state, and `banaye` is a subjunctive that is as often a report as an order.
 * Measured against 12 real orders and 12 controls before a line of this was wired: 12 matched,
 * 12 rejected, zero false positives — `tests/anOrderInHindiIsStillAnOrder.test.ts`.
 *
 * ⚠️ It changes only the CONFIDENCE, never the intent: every sentence here already returned
 * `new_build` (via the `app` noun in `BUILD_SIGNALS`), just at `low`. And the question rule is
 * untouched — `doubt` is applied after this, so *"kya aap ek app bana kar doge?"* still loses HIGH.
 */
const BANA_STEM = '(?:banaa|bana|bnaa|bna)';
const GIVING_AUX = '(?:do|de|den|dena|denaa|dijiye|dijiyega|dijie|doge|denge)';
/** stem · optional `kar`/`ke` · giving auxiliary — "bana kar do", "bna ke de", "bana dijiye". */
const BANA_SPLIT_ORDER = new RegExp(`\\b${BANA_STEM}\\s*(?:kar|ke)?\\s*${GIVING_AUX}\\b`);
/** The one-word imperatives, including the causative ("banwao" — get it made). */
const BANA_DIRECT_ORDER = /\b(?:banao|bnao|banado|bnado|banaiye|banwao|banvao|banwa\s*do|banva\s*do)\b/;

/**
 * The ONE reader of "does this message carry an explicit new-build order?" — the string list AND the
 * `bana-` shape above, in that order.
 *
 * 🔒 Both call sites use this rather than `firstSignalWord(lower, NEW_BUILD_SIGNALS)` directly. Two
 * places asking the same question from different sources is the drift this repo has paid for
 * repeatedly (four stale comments about the GPT rung; `safeRelPath` in four copies). Returns the
 * matched signal so the classifier can keep reporting WHICH word decided it.
 */
/**
 * Things a person can ask NavBharatAI to BUILD — the noun vocabulary already carried by
 * `BUILD_SIGNALS`, named separately because one signal below needs to ask *"is there anything
 * buildable in this sentence at all?"* rather than *"did any build-ish word appear?"*.
 */
const BUILD_NOUNS: readonly string[] = [
  'app', 'apps', 'application', 'website', 'web site', 'site', 'webpage', 'web page', 'page',
  'screen', 'dashboard', 'portal', 'software', 'program', 'game', 'bot', 'tool', 'landing',
  'component', 'button', 'form', 'api', 'backend', 'frontend', 'database', 'db', 'login',
  'signup', 'sign up', 'auth', 'navbar', 'header', 'footer', 'sidebar', 'modal', 'table',
  'chart', 'layout', 'theme', 'blog', 'store', 'shop', 'crm', 'erp', 'calculator', 'tracker',
];

/** PURE. Does this message name anything buildable? */
export function mentionsBuildNoun(lower: string): boolean {
  return matchesSignal(lower, BUILD_NOUNS);
}

/**
 * The gerund `banana` completed by the auxiliary that makes it a STATEMENT OF INTENT — "banana
 * hai", "banana tha", "banana chahta hoon". The fruit is followed by a FOOD, never by `hai`.
 */
const BANANA_INTENT_AUX = /\bbanana\s+(?:hai|h|he|tha|thi|chahta|chahti|chahiye|padega|padegi)\b/;

/**
 * 🔴 THE HINDI GERUND `banana` ("to make") IS A PERFECT HOMOGRAPH OF THE ENGLISH FRUIT, and it sat
 * in `NEW_BUILD_SIGNALS` as a bare word. Measured on `main` before this change:
 *
 *   "banana bread recipe batao"        -> new_build · **HIGH** · signal 'banana'
 *   "banana milkshake kaise banta hai" -> new_build · **HIGH** · signal 'banana'
 *
 * **Somebody asking for a recipe got an app built.** It is the failure the 2026-09-13 "read the mood
 * first" rule exists to prevent, and worse than the case that rule was written for: HIGH confidence
 * means the LLM intention-reader is never consulted, so nothing downstream can correct it. Found by
 * the control corpus of autopsy `f152c1ab` — no user had to pay for it first.
 *
 * ⚠️ **DELETING THE WORD IS NOT THE FIX.** `"mujhe ek app banana hai"`, the object-less `"app
 * banana"` (named in this file's own comments as the case #3039 answers downstream) and a bare
 * `"banana hai"` are all real orders, all HIGH today, and all depend on this word. Removing it would
 * silently demote every one of them — the trade the fourth absolute rule forbids.
 *
 * 🔑 THE CLASS, and it is the `bana-` shape's twin seen from the other side: **a flat word list
 * cannot carry a word whose meaning depends on the sentence around it.** So the signal is
 * CONDITIONAL — it counts when the message names something buildable, or when the gerund is
 * completed into a statement of intent.
 *
 * 🔒 Precision-first, the same asymmetry as everywhere in this file: a miss costs ONE low-confidence
 * turn that the intention reader then resolves WITH project context — the designed path. A false
 * positive costs a build nobody asked for.
 */
export function bananaMeansBuild(lower: string): boolean {
  if (containsSignalWord(lower, 'banana')) return mentionsBuildNoun(lower) || BANANA_INTENT_AUX.test(lower);
  return otherGerundMeansBuild(lower);
}

/**
 * THE GERUND INFLECTS, AND ONLY ITS MASCULINE FORM WAS READ (failedbr #1352, 2026-11-20). "Muje ek game banani hai" —
 * `game` taken as feminine, as many speakers do — read as chat at low confidence, so in a workspace with an app it fell
 * through to an EDIT of that app (a Quran reader's "List / items" requirement) instead of a new game. `banani` / `banaani`
 * / `bnani` are never a fruit: they count when the sentence names something buildable or completes them into intent;
 * the plural/oblique `banane` ("app banane mein madad") counts only completed into intent ("banane hai"). PURE.
 */
const OTHER_GERUND = /\b(banani|banaani|bnani|banane)\b/;
const OTHER_GERUND_INTENT = /\b(?:banani|banaani|bnani|banane)\s+(?:hai|h|he|hain|thi|tha|chahta|chahti|chahte|chahiye|padega|padegi|padenge)\b/;
function otherGerundMeansBuild(lower: string): boolean {
  const m = OTHER_GERUND.exec(lower);
  if (!m) return false;
  if (OTHER_GERUND_INTENT.test(lower)) return true;
  return m[1] !== 'banane' && mentionsBuildNoun(lower);
}

/**
 * WRITTEN CONTENT: the things a chat reply writes itself (questions, an essay, notes, a poem, a summary).
 *
 * 🔴 AUTOPSY 6ae30b33 (2026-09-30). A student on the free tier asked, one message at a time, for a
 * 2,888-word Hindi essay on swimming, two hard SSC GK questions with answers, and history. All three
 * were answered as chat. The next message was **"Make question"**. `make` is a build verb, so it
 * hard-locked to `new_build` at HIGH, the intention reader was never asked, and a 7-minute build shipped
 * a "GK & Study Helper" app with four invented facts, one of them nonsense. They were charged ₹88.15.
 *
 * 🔑 THE CLASS: a build verb whose OBJECT is text the reply can write, read as an order for an app. It
 * was never one word. Measured before the fix, all HIGH `new_build`: "make notes on history", "create a
 * poem", "make a summary of chapter 3", "5 question bana do", "nibandh likho".
 *
 * 🔒 PRECISION-FIRST, because a false positive here turns an order into a chat reply. A content noun
 * counts only when the message names NOTHING buildable (`mentionsBuildNoun`: "make a quiz app" stays a
 * build), names no screen part ("make the question card bigger" is an edit), and does not point at
 * something that already exists ("the notes"). Wrong toward chat costs one message, and the chat reply
 * offers to build; wrong toward build cost this user seven minutes and ₹88.
 */
// `prompts?` / `promts?` (the common misspelling): autopsy cf09c03c, "ekta valo prompt likhe dao" and
// "Create a image generated promt" — a prompt is text the reply writes, exactly like a caption.
const CONTENT_NOUN =
  /\b(?:prompts?|promts?|question paper|questions?|mcqs?|answers?|essays?|poems?|poetry|story|stories|notes|summary|summaries|paragraphs?|speech|speeches|articles?|captions?|jokes?|cover letter|letters?|emails?|resume|cv|bio|outline|translation|worksheets?|shayari|shayri|kavita|nibandh|kahani|kahaniyan|patra|lekh|bhashan|sawal|sawaal|savaal|prashn|prashna|uttar|jawab)\b/;
/**
 * Screen parts: "make the question CARD bigger" is an edit of an app, not a request for questions.
 * The UI words from `dialog` on were added with `prompts?` (autopsy cf09c03c): "add a confirmation prompt
 * before delete" and "show the install prompt" name a piece of an app, not text to write.
 */
const SCREEN_PART =
  /\b(?:card|cards|section|tab|tabs|field|box|font|colou?r|size|bigger|smaller|larger|style|view|panel|item|items|row|rows|column|image|icon|heading|title|label|list|dialog|popup|pop-up|modal|confirm|confirmation|alert|toast|button|form|screen|page|login|signup|install|pwa|permission)\b/;
/** A content noun pointed at ("the notes", "my resume") names something that may already exist. */
const POINTED_CONTENT = new RegExp(`\\b(?:the|this|that|these|those|my|our|its|yeh|ye|iska|isko)\\s+${CONTENT_NOUN.source.slice(2, -2)}\\b`);

/** Does this ORDER ask for written content rather than an app? PURE. See `CONTENT_NOUN`. */
export function ordersWrittenContent(lower: string): boolean {
  if (!CONTENT_NOUN.test(lower)) return false;
  if (mentionsBuildNoun(lower)) return false;
  // "image prompt" / "prompt for a picture" name the PROMPT's subject, not a piece of a screen (autopsy
  // cf09c03c: "Create a image generated promt" failed here on "image"). Only that phrase is set aside.
  if (SCREEN_PART.test(lower.replace(PROMPT_SUBJECT_PHRASE, ' prompt '))) return false;
  return !POINTED_CONTENT.test(lower);
}

/** The words that say what a prompt is FOR: "image (generated|generation) prompt", "prompt for an image". */
const PROMPT_SUBJECT_PHRASE =
  /\b(?:images?|pictures?|photos?|logo|art|video|icon)\s+(?:generat\w*\s+)?(?:prompts?|promts?)\b|\b(?:prompts?|promts?)\s+(?:for|of)\s+(?:an?\s+|the\s+)?(?:images?|pictures?|photos?|logo|art|video|icon)\b/g;

/**
 * A verb that asks US to write something out: "likhe dao", "write", "draft", "give me". Read only beside an
 * EDIT verb (`asksForWrittenText`), where it is what tells "improve … write a better prompt" (text) from
 * "improve the caption" (perhaps an app's label). English, Hinglish, romanised Bengali.
 */
const WRITE_FOR_ME = /\b(?:write|rewrite|draft|compose|suggest|give me|likh|likho|likhna|likh do|likh de|likhe|likhiye|lekho|lekh|likhe dao|likhe din|de do|dedo|dao)\b/;

/**
 * 🔴 AUTOPSY cf09c03c (2026-10-04). "Etake aro improve korar jonno ekta valo prompt likhe dao" (romanised
 * Bengali: "write a good prompt to improve this further") was read as `edit_existing` at HIGH, because
 * "improve" is an edit verb. The workspace held only our starter, so the build replaced `src/App.tsx`
 * with a page showing a prompt and charged ₹6.34. The user wanted a few lines of text.
 *
 * 🔑 THE CLASS IS 6ae30b33's, AND THAT FIX WAS INCOMPLETE: a verb whose OBJECT is text the reply can
 * write, read as an order for an app. 6ae30b33 checked only the NEW-build verbs, and its noun list had no
 * "prompt". The edit verbs (improve, rewrite, correct, change …) were never asked.
 *
 * An edit verb + unpointed text + a write verb ⇒ text (chat, LOW so the reader still decides). PURE.
 */
export function asksForWrittenText(lower: string): boolean {
  return ordersWrittenContent(lower) && WRITE_FOR_ME.test(lower);
}

/**
 * An edit verb whose object is a text noun and no part of a screen ("improve this essay", "change the
 * caption"). It may be the user's text or an app's label, so the verdict keeps its intent and loses its
 * lock: the reader decides with the conversation and the project in view. PURE.
 */
export function namesTextNotScreen(lower: string): boolean {
  return (CONTENT_NOUN.test(lower) || FILE_NOUN.test(lower)) && !mentionsBuildNoun(lower) && !SCREEN_PART.test(lower);
}

/**
 * 🔴 AUTOPSY 981ce4cc (2026-10-04). "Edit pdf", with a scanned letter attached, was read as `edit_existing`
 * at HIGH because "edit" is an edit verb. HIGH counts as the message confirming a build, so the chat (which
 * held only our starter) ran 98 model calls building a PDF annotation app the user never asked for, and
 * published it broken. The user's object was their FILE, not an app.
 *
 * The same class as `CONTENT_NOUN` above (an edit verb whose object is not a screen), one noun family
 * further: a document, a picture or a sheet the user has. It only costs the lock: the intention reader
 * still decides with the project in view, and in a chat with no app of the user's the build is offered,
 * not started (`buildConfirmation.ts`). "image" is deliberately absent: it is a SCREEN_PART ("change the
 * hero image"). PURE.
 */
const FILE_NOUN =
  /\b(?:pdfs?|docx?|word (?:file|doc|document)|documents?|xlsx|xls|csv|excel(?: file| sheet)?|spreadsheets?|photos?|pics?|pictures?|scans?|scanned (?:copy|file|page|letter)|certificates?|marksheets?|attachments?|attached file|file i (?:sent|attached|uploaded))\b/;

/**
 * Does this message ask to carry on with a build already started — the platform's own continue sentences
 * (`continueBuildPrompts.ts`), or "continue / resume / finish the build" typed by hand? A message that
 * names a NEW thing ("continue the build of a new todo app", "another") is not. PURE.
 */
export function continuesTheBuild(text: string, lower: string = String(text ?? '').toLowerCase()): boolean {
  if (isPlatformContinuePrompt(text)) return true;
  if (/\b(?:new|another|second|naya|nayi|dusra|dusri)\b/.test(lower)) return false;
  return /^(?:please\s+|ok(?:ay)?[,\s]+|haan?[,\s]+)*(?:continue|resume|finish|complete|carry on with|keep going with|go on with)\s+(?:the|my|this|your)\s+build\b/.test(lower.trim());
}

export function firstNewBuildOrder(lower: string): string | undefined {
  const listed = firstSignalWord(lower, NEW_BUILD_SIGNALS);
  if (listed) return listed;
  /**
   * 🔴 THE NEW SHAPE RECOGNISES AN ORDER **WITH AN OBJECT**, AND MUST STOP AT A BARE VERB.
   *
   * A message that is nothing but the verb — "Bnao", "banado" — is the object-less ask that #3039
   * owns (`assessBuildInput` / `isBareActionWord`), whose correct answer is *"tell me what to
   * make"*, NOT a build. The first draft of this function claimed those too and broke it: three
   * suites went red (`objectlessBuildAsks`, `intentReaderCanSayUnclear` ×2), because raising "Bnao"
   * to HIGH also stops the intention reader ever being consulted — so its fourth answer, "unclear",
   * became unreachable.
   *
   * Recorded rather than quietly patched: it is exactly the trade the fourth absolute rule forbids,
   * caught by the gate it exists for. Two words is the whole condition — every real order in the
   * autopsy corpus carries an object, and a lone verb never does.
   */
  if (lower.trim().split(/\s+/).filter(Boolean).length < 2) return undefined;
  const split = BANA_SPLIT_ORDER.exec(lower);
  if (split) return split[0];
  const direct = BANA_DIRECT_ORDER.exec(lower);
  if (direct) return direct[0];
  // The CONDITIONAL signal, consulted last: `banana` only where the sentence is about building.
  return bananaMeansBuild(lower) ? 'banana' : undefined;
}

/**
 * Signals that clearly indicate MODIFYING something that already exists.
 * Triggers 'edit_existing' ONLY when no NEW_BUILD_SIGNAL is also present.
 */
const EDIT_SIGNALS: readonly string[] = [
  // English modification verbs
  'fix', 'debug', 'update', 'change', 'edit', 'modify', 'refactor',
  'remove', 'delete', 'rename', 'correct', 'tweak', 'adjust', 'repair',
  'improve', 'replace', 'patch', 'revert', 'undo', 'rewrite',
  // Hindi/Hinglish modification
  'theek karo', 'thik karo', 'badlo', 'badal do', 'sudharo', 'sahi karo',
  'hatao', 'hata do', 'fix karo', 'update karo',
  // "<thing> daalo" puts something INTO what exists (Q-3518, 2026-11-26: "game me enemy daalo" and "game me coins daalo" were
  // answered as chat by this pass). The first-person "daalu / dalun" (a question) is not here — see the question rule below.
  'daalo', 'dalo', 'daal do', 'dal do', 'daal dijiye', 'daaliye',
];

/**
 * Catch-all build signals — tech nouns and ambiguous verbs (e.g. 'add',
 * 'code', 'script') that mean "a real engineering task" without clearly
 * indicating new creation vs modification. Anything matched here (and not
 * matched by the two arrays above) is conservatively treated as 'new_build'.
 */
const BUILD_SIGNALS: readonly string[] = [
  // English verbs / nouns
  'build', 'create', 'make', 'add', 'fix', 'change', 'edit', 'update',
  'implement', 'code', 'develop', 'design', 'refactor', 'deploy', 'debug',
  'generate', 'remove', 'delete', 'rename', 'install', 'integrate', 'connect',
  'configure', 'setup', 'set up', 'wire', 'render', 'style', 'migrate',
  'website', 'site', 'webpage', 'app', 'application', 'page', 'screen',
  'component', 'button', 'form', 'api', 'backend', 'frontend', 'database',
  'db', 'login', 'signup', 'sign up', 'auth', 'authentication', 'feature',
  'function', 'script', 'endpoint', 'route', 'navbar', 'header', 'footer',
  'dashboard', 'table', 'chart', 'modal', 'sidebar', 'layout', 'theme',
  'todo app', 'landing', 'css', 'html', 'react', 'next.js', 'nextjs',
  // Hindi / Hinglish forms
  'banao', 'bana do', 'banade', 'bana de', 'banade do',
  'jodo', 'jod do', 'add karo', 'theek karo', 'thik karo', 'badlo', 'badal do',
  'hatao', 'hata do', 'banwao', 'sudharo', 'sahi karo', 'likho', 'likh do',
  'bana dena', 'bana doge', 'design karo', 'fix karo', 'update karo',
];

/**
 * Continuation phrases: the user is asking to CONTINUE / FINISH an in-progress or interrupted build
 * (e.g. after a timeout). These are short and carry no build/edit verb, so without an explicit check
 * they fall through to the "short message → 'chat'" default — which routes them to the cheap chat
 * path that has NO project context/memory, producing the "please continue" → "remind me what we were
 * doing?" AMNESIA. Treat them as continuing the existing project (the build/edit path injects the
 * file tree + conversation recall + memory). Erring toward 'edit_existing' is safe: the worst case
 * is running the memory-aware build path on a fresh workspace, never answering a build as chit-chat.
 */
const CONTINUATION_SIGNALS: readonly string[] = [
  'continue', 'go on', 'keep going', 'keep building', 'carry on', 'resume',
  'proceed', 'go ahead', 'finish it', 'finish the', 'complete it', 'complete the',
  'do the rest', 'rest of it', 'next step', 'carry it on',
  // Retry / redo after a timeout or failure — the "retry" button sends one of these, and they
  // must resume the SAME project (with memory), not fall to the amnesiac chat path that replies
  // "what would you like me to try again?".
  'retry', 'try again', 'try it again', 'do it again', 'do over', 'redo', 'redo it',
  'rebuild', 'build it again', 'another go', 'give it another go', 'one more time',
  'once more', 'once again', 'again please',
  // Hindi / Hinglish
  'aage badho', 'aage badhao', 'aage karo', 'aage chalo', 'jaari rakho',
  'continue karo', 'continue kardo', 'poora karo', 'pura karo', 'puura karo',
  'baaki karo', 'baki karo', 'finish karo', 'khatam karo', 'complete karo',
  // Hinglish retry / redo
  'dobara', 'dubara', 'phir se', 'fir se', 'dobara karo', 'dubara karo',
  'phir se karo', 'fir se karo', 'retry karo', 'wapas karo', 'wapas try',
];

/**
 * "Something isn't working" problem reports — the user is describing a BROKEN existing project
 * (preview/build/feature), not making small talk. These are almost always SHORT (≤3 words, e.g.
 * "preview nahi chala") and contain a bare negation word ("nahi", "not", "no") that the
 * SOCIAL_PATTERNS check below would otherwise misread as a standalone chit-chat acknowledgement
 * ("nahi" as a lone reply to a yes/no question) — routing a genuine bug report to a sympathetic
 * chat reply instead of an actual fix, and losing the project/file context an edit gets. Checked
 * BEFORE SOCIAL_PATTERNS so a real complaint always wins. Erring toward edit_existing is safe here
 * for the same reason as CONTINUATION_SIGNALS above: worst case is running the memory-aware edit
 * path on a fresh workspace, never dismissing a bug report as chit-chat.
 */
const PROBLEM_SIGNALS: readonly string[] = [
  // English — "it isn't working" family
  "doesn't work", 'does not work', "isn't working", 'is not working', 'not working',
  "won't load", 'will not load', 'not loading', "isn't loading", 'is not loading',
  'not showing', "isn't showing", 'stopped working', 'is broken', "isn't opening",
  'is not opening', 'not opening', 'blank screen', 'blank page', 'not rendering',
  // Hindi / Hinglish — "kaam/chal/ho/khul nahi raha" family
  'nahi chala', 'nhi chala', 'chal nahi raha', 'chalu nahi', 'kaam nahi kar raha',
  'kaam nahi kar rha', 'kaam nahi kiya', 'nahi ho raha', 'nhi ho raha', 'nahi hua',
  'nahi aa raha', 'nhi aa raha', 'nahi aaya', 'nahi dikh raha', 'nhi dikh raha',
  'nahi dikha', 'nahi khul raha', 'nhi khul raha', 'nahi khula', 'band ho gaya',
  'kharab ho gaya', 'chal nhi raha',
  // ⚠️ THE OTHER WORD ORDER, WHICH IS AT LEAST AS COMMON (2026-09-22). Hindi puts the negation
  // either side of the verb — `chal nahi raha` was here and `nahi chal raha` was not, so *"preview
  // nahi chal raha"* (the exact phrase this file's own comment at `userAskedForAnAppToBeBuilt`
  // quotes as a problem report) matched nothing. Only the mirrored spellings of an entry that is
  // already here — not a widening of what counts as a problem.
  'nahi chal raha', 'nhi chal raha', 'nahi chal rha', 'nahi ho raha tha',
];

/**
 * Comparison / explanation questions — the user wants an ANSWER, not a build. These often mention a
 * build-flavored noun in passing — e.g. "compare v5.0 and Claude Code" contains "code", a BUILD_SIGNALS
 * keyword — which previously fell through to the low-confidence 'new_build' default and spent a real
 * ~9-minute build cycle answering what should have been an instant chat reply (confirmed from a real
 * report: the message classified as `{ intent: 'new_build', confidence: 'low', signal: 'build-signal' }`
 * purely because of the word "code" inside "Claude Code"). Checked BEFORE the generic BUILD_SIGNALS
 * catch-all (exactly what "code" matched) but AFTER the explicit new-build/edit verbs above, so
 * "build X and compare it to Y" still correctly builds. High confidence so the LLM upgrade can't be
 * talked into a build by an ambiguous reply.
 */
const INFORMATIONAL_SIGNALS: readonly string[] = [
  'compare', 'comparison', 'campair', // "campair" — a common Hinglish misspelling of "compare"
  'vs', 'versus',
  'difference between', "what's the difference", 'what is the difference',
  'pros and cons', 'which is better', 'which one is better',
  // Hindi / Hinglish
  'compare karo', 'tulna karo', 'kya farak hai', 'farak kya hai', 'antar kya hai',
];

/**
 * Explicit "throw the current project away and start fresh" phrases. These are the ONLY case in
 * which a build-intent turn should rebuild from scratch even though the workspace already has an
 * app (one project per session). Everything else on a non-empty workspace is an EDIT — this is
 * what stops "add a dashboard" from wiping and rebuilding the existing project. Kept to STRONG,
 * unambiguous signals so a normal feature request is never mistaken for a reset.
 */
const FRESH_START_SIGNALS: readonly string[] = [
  'start over', 'start fresh', 'start again from scratch', 'from scratch', 'from the scratch',
  'new project', 'brand new app', 'brand new project', 'scrap this', 'scrap it', 'scrap everything',
  'delete everything', 'clear everything', 'reset everything', 'wipe everything', 'wipe it',
  'rebuild from scratch', 'rebuild it from scratch', 'throw this away', 'throw it away',
  'fresh start', 'blank slate', 'start from zero',
  // Hindi / Hinglish
  'naya project', 'naye sire se', 'naye sire', 'sab kuch hata', 'sab kuch delete',
  'sab delete kar', 'fir se shuru karo', 'phir se shuru karo', 'scratch se shuru',
  'bilkul naya banao', 'sab mita',
];

/**
 * True only when the user EXPLICITLY asked to discard the current project and start fresh.
 * Used to override the "non-empty workspace ⇒ treat as edit" rule so a genuine reset still
 * rebuilds. Conservative by design — ambiguous phrasing is NOT a fresh start.
 */
export function wantsFreshStart(message: string): boolean {
  if (typeof message !== 'string' || !message.trim()) return false;
  const haystack = normalizeApostrophes(message.toLowerCase());
  return FRESH_START_SIGNALS.some((signal) => containsUnnegatedSignal(haystack, signal));
}

/**
 * 🔴 "DO NOT REBUILD IT FROM SCRATCH" IS NOT A REQUEST TO START FRESH (autopsy 0d297b25, 2026-09-23).
 *
 * `wantsFreshStart` matched its signals as bare words, so the WORKNEX prompt — *"The app is already
 * developed … DO NOT rebuild it from scratch and DO NOT delete or break any existing feature"* — read
 * as an explicit order to wipe the project. It feeds the two guards that PROTECT an existing app (the
 * build→edit downgrade and `rebuildGuardFlipsToEdit`), so a user who wrote the most emphatic
 * "keep my app" sentence possible had it read as its opposite, and the rebuild-confirmation gate then
 * asked them whether to replace their app. A negated occurrence is skipped; one un-negated occurrence
 * elsewhere in the message still counts ("don't keep this — start over from scratch").
 *
 * English negation comes BEFORE the phrase ("do not … from scratch"), Hindi negation AFTER it
 * ("scratch se shuru mat karo"), so both windows are read. Precision-first in the SAFE direction:
 * missing a genuine fresh start costs one confirmation-free edit the user can repeat; reading a
 * "keep it" as "wipe it" is the harm.
 */
const NEGATION_BEFORE = /\b(?:do\s+not|don't|dont|never|must\s+not|should\s+not|shouldn't|without|no\s+need\s+to|avoid|mat|na|nahi|nahin)\b(?:[\s,]+[a-z'-]+){0,4}[\s,]*$/;
const NEGATION_AFTER = /^[\s,]*(?:[a-z'-]+[\s,]+){0,1}(?:mat|na|nahi|nahin|not)\b/;

function containsUnnegatedSignal(haystack: string, signal: string): boolean {
  for (let idx = haystack.indexOf(signal); idx !== -1; idx = haystack.indexOf(signal, idx + 1)) {
    const before = idx === 0 ? '' : haystack[idx - 1];
    const after = idx + signal.length >= haystack.length ? '' : haystack[idx + signal.length];
    if (before !== '' && /[a-z0-9]/.test(before)) continue;
    if (after !== '' && /[a-z0-9]/.test(after)) continue;
    if (NEGATION_BEFORE.test(haystack.slice(Math.max(0, idx - 48), idx))) continue;
    if (NEGATION_AFTER.test(haystack.slice(idx + signal.length, idx + signal.length + 24))) continue;
    return true;
  }
  return false;
}

/**
 * True when the message is an EXPLICIT request to build a COMPLETE, whole application — not a
 * targeted edit. This must WIN over the "non-empty workspace ⇒ treat as edit" heuristic.
 *
 * Real report (2026-07-07): "Create a complete Hospital OPD Management System" with a full feature
 * spec was downgraded to a surgical edit because a handful of scaffold/test files had been restored
 * from history (projectExists=true) — so the engine "edited" the app page-by-page over 3 junk files
 * (26 min, 146 steps, incomplete app, wrong "Editing your existing app" message). An explicit
 * "create a complete <app/system>" request is unambiguously a fresh build regardless of stray files.
 *
 * Strict by design so it can NEVER reclassify a genuine edit ("add a logout button", "fix the
 * header") as a rebuild: it requires a build VERB, a whole-application NOUN, AND either the
 * "complete/full/production-ready <app>" construction or a sizeable structured brief (a real spec —
 * feature list + length — never a one-line edit instruction). Pure.
 */

/**
 * True when a `completeApp` match is only "the whole app" / "the entire website"
 * and similar: a definite, bare product noun. "a whole app for inventory" and
 * "the complete Hospital OPD Management System" are not this shape.
 */
function isDefiniteBareAppCompleteness(haystack: string, index: number, matched: string): boolean {
  if (!/\bthe\s+$/i.test(haystack.slice(0, index))) return false;
  return /^(?:complete|full|entire|whole|production[-\s]?ready|end[-\s]?to[-\s]?end|comprehensive)\s+(?:app|application|web\s?app|website|site|system|platform|dashboard|portal|saas|software|tool|clone|management\s+system)\s*$/i.test(matched.trim());
}

export function isExplicitCompleteBuild(message: string): boolean {
  if (typeof message !== 'string' || !message.trim()) return false;
  const m = message.toLowerCase();
  const BUILD_VERB = /\b(create|build|generate|develop|design|make|banao|bana\s?do|bana\s?de)\b/;
  if (!BUILD_VERB.test(m)) return false;
  const APP_NOUN =
    '(app|application|web\\s?app|website|site|system|platform|dashboard|portal|saas|software|tool|clone|management\\s+system)';
  // "a complete / full / production-ready <app/system>" — the build-a-whole-app construction, where
  // the completeness word sits just before the application noun ("a complete Hospital OPD Management
  // System"). Reverse phrasings ("make the dashboard complete") deliberately do NOT match.
  const completeApp = new RegExp(
    '\\b(complete|full|entire|whole|production[-\\s]?ready|end[-\\s]?to[-\\s]?end|comprehensive)\\b[\\s\\S]{0,40}\\b' +
      APP_NOUN +
      '\\b',
    'gi',
  );
  // "the whole app" / "the entire application" names an existing product as the
  // scope of a change. It is not the "a complete <product> app" construction
  // this function exists to detect. A definite article plus a bare app noun,
  // with no product name between the completeness word and the noun, must not
  // override the edit downgrade (precision-first in the safe direction).
  let completeMatch: RegExpExecArray | null;
  while ((completeMatch = completeApp.exec(m))) {
    if (!isDefiniteBareAppCompleteness(m, completeMatch.index, completeMatch[0])) return true;
  }
  // Or a build-verb + app-noun request carrying a sizeable structured brief (a genuine spec), which
  // a short edit instruction never has.
  const hasAppNoun = new RegExp('\\b' + APP_NOUN + '\\b').test(m);
  const hasSpec =
    message.length > 220 &&
    /\b(features?|requirements?|modules?|pages?|screens?|technolog(?:y|ies)|tech\s+stack)\b/i.test(message);
  return hasAppNoun && hasSpec;
}

/**
 * Clear social/conversational patterns. A message matches 'chat' only if it has
 * NO build signal AND hits one of these (or is a very short, signal-free message).
 */
const SOCIAL_PATTERNS: readonly RegExp[] = [
  // Greetings (English + Hinglish)
  /\b(hi+|he+y|hello+|helo+|hii+|yo|sup|namaste|namaskar|namaskaram|salaam|hola)\b/,
  // "how are you" family
  /\bhow\s+are\s+you\b/,
  /\bhow'?s\s+it\s+going\b/,
  /\bwhat'?s\s+up\b/,
  /\bkaise\s+ho\b/,
  /\bkaise\s+hain?\b/,
  /\bkaisa\s+hai\b/,
  /\bkya\s+haal\b/,
  /\bkya\s+chal\s+raha\b/,
  // Thanks
  /\bthanks?\b/,
  /\bthank\s+you\b/,
  /\bthank\s*u\b/,
  /\bthx\b/,
  /\bty\b/,
  /\bdhanyavaad\b/,
  /\bdhanyawad\b/,
  /\bshukriya\b/,
  // Identity / capability small-questions
  /\bwho\s+are\s+you\b/,
  /\bwhat\s+are\s+you\b/,
  /\bwhat\s+can\s+you\s+do\b/,
  /\bwhat\s+do\s+you\s+do\b/,
  /\bwhat\s+is\s+your\s+name\b/,
  /\btum\s+kaun\s+ho\b/,
  /\baap\s+kaun\s+ho\b/,
  /\btum\s+kya\s+kar\s+sakte\s+ho\b/,
  /\baap\s+kya\s+kar\s+sakte\s+ho\b/,
  /\bkya\s+kya\s+kar\s+sakte\s+ho\b/,
  /\btumhara\s+naam\b/,
  // Short acknowledgements
  /\b(ok|okay|okey|k|nice|great|cool|wow|good|awesome|amazing|perfect|fine|alright|nope|yep|yes|no|haan|haa|nahi|theek|thik|achha|acha|accha|badhiya|bye|byee|goodbye|see\s+ya|ttyl|good\s+night|good\s+morning|gn|gm|lol|haha|hehe)\b/,
];

/**
 * True if `lower` contains `signal` as a whole word at ANY position (word-boundary-ish, kept loose
 * for Hinglish). ROOT-CAUSE of a real mis-route: the old logic (duplicated in THREE places) looked
 * up only the FIRST occurrence via `indexOf` — so when the first hit was embedded in a longer word
 * (e.g. `add` inside "l**add**er", `change` inside "ex**change**"), the boundary check failed and the
 * signal was abandoned, even though a valid STANDALONE occurrence appeared later. A genuine
 * build/edit request then fell through to the chat default. This scans every occurrence, so a later
 * whole-word hit still counts. Centralized so the fix lives in ONE place, not three. Pure.
 */
function containsSignalWord(lower: string, signal: string): boolean {
  for (let idx = lower.indexOf(signal); idx !== -1; idx = lower.indexOf(signal, idx + 1)) {
    const before = idx === 0 ? '' : lower[idx - 1];
    const after = idx + signal.length >= lower.length ? '' : lower[idx + signal.length];
    const beforeOk = before === '' || !/[a-z0-9]/.test(before);
    const afterOk = after === '' || !/[a-z0-9]/.test(after);
    if (beforeOk && afterOk) return true;
  }
  return false;
}

/** The FIRST signal in `signals` that appears as a whole word in `lower`, or undefined. Pure. */
/**
 * EVERY SIGNAL IN THIS FILE IS WRITTEN WITH A STRAIGHT APOSTROPHE, AND EVERY PHONE TYPES A CURLY ONE.
 *
 * 🔴 Found while locking autopsy `21b431e1` (2026-09-22). Measured on `main`:
 *
 *     "it isn't working"  ->  problem report, recognised
 *     "it isn’t working"  ->  **nothing matched**
 *
 * iOS smart punctuation and Gboard both produce U+2019 by default, and NavBharatAI's primary surface
 * is a phone. So `doesn’t work`, `won’t load`, `isn’t showing`, `don’t build` — the whole negated-
 * contraction family, including the ANSWER-ONLY override that exists to stop an unwanted build —
 * were invisible to exactly the users who type them. Same shape as the trailing space that made
 * `BRAVE_API_KEY` look configured while every call was rejected: a value that is right in substance
 * and one character wrong in form, failing silently.
 *
 * Fixed at the ONE reader both `matchesSignal` and the classifier go through, rather than by
 * doubling every entry in six arrays — a second spelling per signal is the drift this repo has paid
 * for four times. U+02BC (the modifier letter apostrophe, produced by some Indic keyboards) is
 * folded too. Pure.
 */
export function normalizeApostrophes(text: string): string {
  return String(text ?? '').replace(/[‘’ʼ´`]/g, "'");
}

function firstSignalWord(lower: string, signals: readonly string[]): string | undefined {
  const haystack = normalizeApostrophes(lower);
  for (const signal of signals) {
    if (containsSignalWord(haystack, signal)) return signal;
  }
  return undefined;
}

/** Returns true if the lowercased message contains any signal using word-boundary-ish matching. */
function matchesSignal(lower: string, signals: readonly string[]): boolean {
  return firstSignalWord(lower, signals) !== undefined;
}

/**
 * The text with every continuation phrase that NAMES A CONTROL removed (autopsy 303e8a6f, 2026-10-12).
 *
 * The first starter chip asks for *"friendly error messages with a Try again button"*. "try again" is a
 * continuation signal — the retry button sends it — so a request for a NEW app was read as "work already
 * started", and the analyser refused the floor every unsized app order gets. A continuation phrase followed
 * by a control noun ("a Try again button", "a Retry link", "a Continue option") is the name of something the
 * new app should have, not the user asking us to resume. A bare "try again" / "retry please" is untouched.
 * PURE.
 */
// ⚠️ BUTTONS ONLY, AND READ ONLY BY `describesWorkAlreadyStarted` (adversarial review of 303e8a6f): with link /
// option / tab / action in the list, and applied at the intent gate too, short continuation turns — "continue
// option 2", "retry link", "resume tab", "redo action" — lost their continuation reading and fell to chat, the
// amnesia path CONTINUATION_SIGNALS exists to prevent. The one shape measured in a real order is a button.
const CONTROL_LABEL = /["'“”‘’]?\b(?:try again|try it again|retry|redo|continue|resume|once more|start again|start over)\b["'“”‘’]?\s+(?:buttons?|btns?)\b/gi;
/**
 * …and "resume" is also a CV. "Build a resume builder app" read as work already started (the review's sibling of
 * this class): the CV noun before a product word, or after an article, is not the user asking us to resume.
 */
const CV_RESUME = /\b(?:resume|cv)s?\s+(?:builder|maker|creator|generator|writer|template|app|website|site|page|parser|checker|scanner|review|analy[sz]er|portfolio)s?\b|\b(?:a|an)\s+resume\b/gi;
export function withoutControlLabels(lower: string): string {
  return String(lower ?? '').replace(CONTROL_LABEL, ' ').replace(CV_RESUME, ' ');
}

/** Strip a trailing fenced code block check / file path / URL detection helper. */
function hasCodeOrPathOrUrl(message: string): boolean {
  if (message.includes('```')) return true; // fenced code block
  if (/https?:\/\//i.test(message)) return true; // URL
  if (/[\w-]+\/[\w./-]+\.[a-z0-9]{1,8}\b/i.test(message)) return true; // file path with extension
  return false;
}

const LONG_MESSAGE_THRESHOLD = 120;
const SHORT_WORD_COUNT = 3;

// ── Level 1: confidence-annotated classification ─────────────────────────────

/**
 * Classification result including a confidence level.
 *  'high' — a clear signal drove the decision (strong keyword match).
 *  'low'  — the classifier defaulted (short message, no signals, or social pattern
 *            only) and an LLM call could produce a better result.
 */
export interface IntentWithConfidence {
  intent: BuildIntent;
  confidence: 'high' | 'low';
  /** The first signal that triggered the decision, if any. */
  signal?: string;
}

/**
 * Same as classifyIntent but also returns a confidence level so callers can
 * optionally upgrade borderline results with an LLM call.
 */
/**
 * ANSWER-ONLY OVERRIDE — the user EXPLICITLY said "don't build / just tell me". Checked FIRST,
 * above every build signal, because a negated build verb previously did the OPPOSITE: the word
 * "build" inside "build mat karna, bas yeh batao!" hit NEW_BUILD_SIGNALS as high-confidence
 * new_build and started a rebuild while the user was asking where their files went (admin,
 * 2026-07-07: "query/question ka answer hi dena hai! har bat par build karna theek nahi"). An
 * explicit negation is an INSTRUCTION, not a keyword to weigh. Pure + tested.
 */
const ANSWER_ONLY_PATTERNS: readonly RegExp[] = [
  /\b(?:build|bana\w*|banao|create|change|edit|code)\s+(?:mat|na)\b/,          // "build mat karna", "banao mat"
  /\bmat\s+(?:banao|bana\w*|build|badlo)\b/,                                   // "mat banao", "mat bana" (bare "mat karo" stays ambiguous — not matched)
  /\b(?:don'?t|do\s+not|never)\s+(?:build|create|change|modify|rebuild|touch|edit)\b/,
  /\bno\s+(?:code\s+)?changes?\b/,
  /\b(?:bas|sirf|keval)\s+(?:yeh?\s+|ye\s+)?(?:batao|bata|jawab|answer|explain)\b/, // "bas yeh batao", "sirf batao"
  /\bjust\s+(?:tell|answer|explain|say)\b/,
  /\banswer\s+only\b|\bonly\s+(?:tell|answer|explain)\b/,
];

/**
 * PROJECT-STATE QUESTIONS — "where did my files go?", "kitni files bani?", "what happened?" — the
 * user wants an ANSWER about the project's state/history, never a build. Narrow by design: broad
 * "why is X broken" stays a PROBLEM_SIGNALS edit (a fix request), but state/whereabouts/count
 * questions are pure queries.
 */
const STATE_QUESTION_SIGNALS: readonly string[] = [
  // Hindi / Hinglish
  'kaha gayi', 'kaha gaya', 'kahan gayi', 'kahan gaya', 'kaha gayin', 'kidhar gayi', 'kidhar gaya',
  'kya hua', 'kyu hua', 'kaise hua', 'kitni file', 'kitne file', 'kitni files', 'kitne files',
  'file kaha', 'files kaha', 'file kahan', 'files kahan',
  // English
  'where did', 'where are my', 'where is my', 'what happened', 'how many files', 'how many pages',
];

/**
 * Words that ALWAYS open a question, in either language. A wh-word is interrogative whether or not the
 * user bothered with a question mark, and plenty of real users do not.
 */
const WH_OPENERS =
  /^(?:what|whats|what's|how|why|which|who|whom|whose|when|where|kya|kaise|kaisa|kaisi|kyun|kyu|kyon|kaun|kab|kahan|kahaan|kitna|kitne|kitni|konsa|konsi)\b/;

/**
 * An auxiliary followed by a SECOND-PERSON subject — "can you …", "could you …", "do you …",
 * "kya aap …". The one shape that is never an order.
 *
 * 🔴 THE SUBJECT IS NOT PEDANTRY — it was a real regression, caught by the existing suite before the
 * per-clause rewrite shipped. **"do it again"** is a retry, and treating `do` as interrogative turned
 * a continuation into small talk, re-opening the "please continue" amnesia this repo has already
 * fixed once. So a bare auxiliary decides nothing; only the auxiliary WITH a second-person subject
 * does. That half is unchanged.
 *
 * 🔴 UNANCHORED — THE THIRD TIME THIS EXACT ANCHOR HAS COST A BUILD (autopsy e628efd4, 2026-09-25).
 * A free-tier user typed, in one comma-joined run-on sentence with no question mark:
 *
 *   > *"As in if we do have done a chat now, and if we don't have a chat in next 2 hours can you
 *   > send a message to initiate the chat again"*
 *
 * The question is in the middle. `CLAUSE_BOUNDARY` is `[.!?;।\n]+` — a comma is not a boundary,
 * because splitting on commas would cut ordinary build orders in half — so the whole message was ONE
 * clause, this pattern was `^`-anchored to it, and `readsAsQuestion` returned **false**. The message
 * then hard-locked to `new_build` at HIGH on nothing but its character count, the intention reader
 * was never consulted, and the engine built a six-feature chat app nobody ordered.
 *
 * 🔑 THE CLASS, and this file has now paid for it three times: `MIDSENTENCE_KYA_QUESTION` was
 * unanchored on 2026-09-16 because *"Hindi places its question particle anywhere in the sentence"*;
 * the English WH-openers were made per-CLAUSE on 2026-09-17 after the same failure in production the
 * next day. **English places a polite question anywhere too, and a comma is not a full stop.** Each
 * fix hunted one sibling and stopped; this is the one that was left.
 *
 * 🔒 WHY IT CANNOT SWALLOW AN ORDER, which is the whole safety argument. A question NEVER flips the
 * verdict — it only costs the HARD LOCK (see `doubt` below), so "can you build me a todo app" stays
 * `new_build` and is merely READ before being obeyed. The worst case of a false positive is therefore
 * one intention-reader call; the worst case of the false negative is the nine minutes and ₹196.28
 * this autopsy measured.
 */
const AUX_ASKS_US = /\b(?:can|could|would|will|do|does|did|are)\s+(?:you|u|aap|tum)\b/;

/**
 * "kya main/mai/aap/tum/hum/hume …" — the Hindi/Hinglish "should I…?" / "may I…?" construction.
 *
 * 🔴 UNANCHORED ON PURPOSE (autopsy 2026-09-16). Every other line in `readsAsQuestion` requires the
 * message to OPEN with a question word — but Hindi places "kya" right before the verb it questions as
 * often as at the sentence's start, so a long lead-in statement followed by a short trailing question
 * ("मैं एक अलार्म ऐप बनाना चाहता हूं … क्या मैं prompt डालूं?" — "I want to build an alarm app… should I
 * paste the prompt?") asks its real question at the END. The old `^`-anchored version could not see
 * past the declarative opening clause, so the message hard-locked to a build order at HIGH confidence,
 * skipped the LLM upgrade entirely (see `classifyIntentSmart`), and ran a real, billed weak-tier build
 * for a question that wanted a one-line "haan, bhej dijiye" in reply.
 *
 * Devanagari included deliberately, and — for now — ONLY this one pattern: the reported message was
 * typed in native script, where every OTHER signal in this file (WH_OPENERS, NEW_BUILD_SIGNALS, …) is
 * Romanized-only and therefore blind to it (recorded as a separate, larger open item in PROGRESS.md —
 * this is not a general Devanagari pass). This one phrase is safe to add on its own: Devanagari has no
 * other reading of "kya main/aap/tum/hum", so the risk of a false positive is the same as the Romanized
 * form already carried. `\b` is not used around the Devanagari half — under a non-`u` JS regex it does
 * not fire correctly across non-ASCII script boundaries, so whitespace/string edges do the job instead.
 */
/**
 * THE HINDI QUESTION THAT ENDS WITH ITS QUESTION WORD — "yeh main kaise karu?", typed without the "?".
 *
 * 🔴 THE REPORT (cc8c9075, 2026-09-17). A user typed **"Tumnay jo app banana use main open kase karu"**
 * — *"the app you were to build, how do I open it?"* — a pure question about an app they already had.
 * `banana` is a NEW_BUILD_SIGNAL, so it returned **new_build at HIGH confidence**, which by design
 * skips the LLM intention reader. `userAskedForAnAppToBeBuilt` then said TRUE, which cancelled the
 * edit-mode exemption in `shouldRetryEmptyBuild` — so the engine, having already ANSWERED the question
 * correctly at minute 2.5 with a live clickable preview URL, called that answer an empty build and
 * **re-ran the entire build one rung higher**. The second answer was WORSE: it told the user to run
 * `npm run dev` and open `localhost:5173`, a URL on a machine they do not have.
 *
 * WHY EVERY EXISTING RULE MISSED IT. Hindi is verb-final, so its question word sits before the verb —
 * near the END. `WH_OPENERS` is `^`-anchored per clause; `MIDSENTENCE_KYA_QUESTION` was unanchored for
 * exactly this reason (autopsy 2026-09-16) but covers only `kya` + a pronoun. "kase karu" is neither.
 * This is that autopsy's own finding — *"Hindi places its question particle anywhere in the sentence"*
 * — applied to the rest of the question words instead of just one.
 *
 * 🔒 WHY IT CANNOT SWALLOW AN ORDER, and this is the whole safety argument: it requires a FIRST-PERSON
 * verb. A Hindi order is second person (`karo`, `banao`, `do`, `dena`); "what shall **I** do" is
 * `karu`/`karun`. The two are different grammatical persons, so no imperative can match — the same
 * structural distinction `AUX_ASKS_US` already uses for "can **you**" versus "can I". The verb list is
 * explicit rather than a `-u$` suffix rule on purpose: "you", "run", "sun" and "gun" all end that way.
 */
const HI_FIRST_PERSON_VERB =
  /\b(?:karu|karun|karoon|karunga|karungi|banau|banaun|banaoon|kholu|kholun|dalu|dalun|likhu|likhun|dekhu|dekhun|lagau|lagaun|bheju|bhejun|rakhu|rakhun|jau|jaun|lu|lun|du|dun|paun|samjhu|samjhun|chalau|chalaun|laun|puchu|puchun|kharidu|kharidun|milega|milegi|hoga|hogi)\b/;

/** The Hindi/Hinglish question words, unanchored — they are as likely to end a clause as open one. */
const HI_WH_ANYWHERE =
  /\b(?:kya|kaise|kase|kaisay|kaisi|kaisa|kahan|kaha|kahaan|kidhar|kab|kaun|kon|konsa|konsi|kitna|kitne|kitni|kyun|kyu|kyon)\b/;

/**
 * THE OTHER INDIAN LANGUAGES PEOPLE TYPE IN ROMAN LETTERS (autopsy 6e646503, 2026-09-30).
 *
 * 🔴 *"Ibahart app ni jaherat karvi chhe kai rite bolvu a janavo"* — Gujarati: *"I want to advertise the
 * Ibahart app; tell me how to word it."* Every rule above is English or Hindi, so this read as a
 * statement naming an app. The intention reader did not answer, the keyword verdict (build) stood, the
 * workspace turned it into an EDIT of the user's Gita reader, and two minutes of preview, button
 * presses and a production build ran before an English answer about a diary app nobody mentioned.
 *
 * Each phrase is either a question word (`kai rite` / `kevi rite` = how, `shu` = what, `kyare` = when,
 * Marathi `kasa`/`kashi` = how, `kay`/`kaay` = what, `kuthe` = where, `kadhi` = when) or a request to be
 * TOLD something (`janavo`, `batavo`, `samjavo`, Marathi `sanga`) — a request to be told is a request
 * for an answer, never an order to build. Unanchored for the reason `HI_WH_ANYWHERE` is: these
 * languages are verb-final, so the question sits at the end. A false positive costs only the hard lock
 * (see `doubt`), exactly like every other line here.
 */
const REGIONAL_QUESTION_ANYWHERE =
  /\b(?:kai rite|kevi rite|kem karvu|kem karu|shu chhe|shu che|shu karvu|shu karu|kyare|janavo|janavjo|batavo|samjavo|kasa|kashi|kase karaych\w*|kay aahe|kaay|kuthe|kadhi|sanga|sangaa|sangal ka|eppadi|enna(?:\s+da)?|eppo|enga|ela(?:\s+cheyali)?|emiti|eppudu|ekkada|hege|enu|yaavaga|elli|kivabe|ki kore|kothay)\b/;

const MIDSENTENCE_KYA_QUESTION =
  /(?:^|[\s,.!])kya\s+(?:aap|tum|main|mai|hum|hume)\b|(?:^|[\s,।!])क्या\s+(?:मैं|मई|आप|तुम|हम|हमें)(?:\s|$|[।,.!?])/;

/** Devanagari question words. `\b` cannot see these letters, so the edges are spaces or punctuation. */
const DEVANAGARI_WH =
  /(?:^|[\s,।!?])(?:क्या|कैसे|कैसा|कैसी|क्यों|कब|कहाँ|कहां|किधर|कौन|कितना|कितने|कितनी)(?:$|[\s,।!?])/;
const DEVANAGARI_WH_OPENER = /^(?:क्या|कैसे|कैसा|कैसी|क्यों|कब|कहाँ|कहां|किधर|कौन|कितना|कितने|कितनी)/;
/** First-person Hindi verbs in native script — an order is second person (करो / बनाओ), never these. */
const DEVANAGARI_FIRST_PERSON =
  /(?:करूँ|करूं|करुँ|करुंगा|करूँगा|बनाऊँ|बनाऊं|बनाउँ|देखूँ|देखूं|खोलूँ|खोलूं|डालूँ|डालूं|लिखूँ|लिखूं|भेजूँ|भेजूं|समझूँ|समझूं|जाऊँ|जाऊं|लूँ|लूं|दूँ|दूं)/;

/**
 * Connectives that JOIN a clause to the one before it without changing its mood.
 *
 * Stripped before a clause is judged, because "or how to create apk" is the same question as "how to
 * create apk" — and every opener test in this file is `^`-anchored, so a two-letter conjunction in
 * front of the question word hides it completely.
 */
const LEADING_CONNECTIVE = /^(?:or|and|but|so|then|also|plus|aur|ya|phir|lekin|aur phir)\s+/;

/** Sentence boundaries. `।` is the Devanagari full stop; newlines end a clause as surely as a period. */
const CLAUSE_BOUNDARY = /[.!?;।\n]+/;

/** Does ONE clause read as a question? The opener rules, applied to a clause instead of the message. */
function clauseReadsAsQuestion(raw: string): boolean {
  const text = raw.trim().replace(LEADING_CONNECTIVE, '').trim();
  if (!text) return false;
  if (WH_OPENERS.test(text)) return true;
  if (DEVANAGARI_WH_OPENER.test(text)) return true;
  // 🔴 NO EARLY `return`, AND NO ANCHOR. This line has been wrong twice. It first read
  //     `if (AUX_OPENERS.test(text)) return AUX_ASKS_US.test(text);`
  // so a clause opening with ANY auxiliary that was not followed by a second-person subject returned
  // FALSE **without ever reaching `MIDSENTENCE_KYA_QUESTION` below** — the Hindi mid-sentence rule was
  // unreachable for every message beginning "can i …", "should i …", "do i …". It then read
  // `AUX_OPENERS.test(text) && AUX_ASKS_US.test(text)`, which fixed that and kept the `^` anchor —
  // so a "can you …" sitting after a comma, mid-sentence, was still invisible (autopsy e628efd4).
  // `AUX_ASKS_US` is now unanchored and subsumes the opener test entirely; the auxiliary distinction
  // itself is unchanged, so "do it again" is still an order, not a question.
  if (AUX_ASKS_US.test(text)) return true;
  if (MIDSENTENCE_KYA_QUESTION.test(text)) return true;
  if (REGIONAL_QUESTION_ANYWHERE.test(text)) return true;
  // The verb-final Hindi question: a question word anywhere, and a FIRST-PERSON verb to go with it.
  // Both are required — the wh-word alone appears in plenty of statements ("kya baat hai"), and the
  // verb alone appears in plenty of plans ("main banau"). Together they are only ever a question.
  if (HI_WH_ANYWHERE.test(text) && HI_FIRST_PERSON_VERB.test(text)) return true;
  return DEVANAGARI_WH.test(text) && DEVANAGARI_FIRST_PERSON.test(text);
}

/**
 * Does this message READ as a question — a request for an answer rather than an order to act? Pure.
 *
 * 🔴 IT READS EVERY CLAUSE, NOT JUST THE OPENING (autopsy 2026-09-17, build 2c61f648). A real user
 * typed **"Can I use it. Or how to create apk"** about a project they already had. Both halves
 * classify as `chat` on their own. Joined, the message became a **HIGH-confidence `new_build`**, which
 * by design skips the LLM intention reader entirely — and the engine ran a 7.3-minute agentic build
 * on their existing 51-file app, changed three of their files, and left it failing `tsc`.
 *
 * The mechanism, exactly: `WH_OPENERS` is `^`-anchored, so "how" in the SECOND sentence was invisible;
 * `AUX_OPENERS` matched the leading "can", and the old early `return` handed back `AUX_ASKS_US`
 * ("can i" ≠ "can you") — **false** — without any later test running. One sentence decided the whole
 * message.
 *
 * 🔴 AND THIS FILE HAD ALREADY DIAGNOSED IT, ONE DAY EARLIER. `MIDSENTENCE_KYA_QUESTION`'s own comment
 * (autopsy 2026-09-16) states it in as many words: *"Every other line in `readsAsQuestion` requires the
 * message to OPEN with a question word."* That autopsy unanchored the **Hindi** pattern and stopped —
 * the identical defect in the English openers was never hunted. This is that sibling, failing in
 * production the next day. The lesson is the repo's own rule 3, and it is now structural: openers are
 * applied per CLAUSE, so no single pattern has to remember to be unanchored.
 *
 * ⚠️ WHAT DELIBERATELY DOES NOT CHANGE. An ORDER is still an order: "build a notes app" and
 * "create apk" contain no question clause and stay HIGH-confidence builds, so the common path pays
 * nothing. "do it again" is still a retry (the auxiliary rule above). And a question that DOES name a
 * deliverable still keeps its build intent — it only loses the hard lock, which is the whole point.
 */
export function readsAsQuestion(lower: string): boolean {
  const text = lower.trim();
  if (!text) return false;
  if (text.endsWith('?')) return true;
  for (const clause of text.split(CLAUSE_BOUNDARY)) {
    if (clauseReadsAsQuestion(clause)) return true;
  }
  return false;
}

/**
 * Does the message name a SPECIFIC thing to produce — an article + noun ("a todo app"), something of
 * the user's ("my site"), something pointed at ("this page"), or something asked for on their behalf
 * ("build me …", "mere liye")?
 *
 * This is the line between *asking about* app-building and *asking for* an app. "Can you build me a
 * todo app?" is a question in form and an order in substance; "Can you generate images?" is neither.
 * Pure.
 */
export function namesSpecificDeliverable(lower: string): boolean {
  const text = lower.trim();
  if (!text) return false;
  if (/\b(?:a|an|the|my|our|your|this|that|these|those|ek|mera|meri|mere|hamara|hamari|apna|apni|yeh|ye|is|iska|isko)\b/.test(text)) return true;
  if (/\b(?:me|us|humein|hume|mujhe)\b/.test(text)) return true;
  if (/\bfor (?:me|us)\b|\bmere liye\b|\bhamare liye\b/.test(text)) return true;
  return false;
}

/**
 * Does this text contain native Devanagari script (Hindi, Marathi, …)?
 *
 * 🔴 THE GUARD THIS FUNCTION EXISTS FOR (autopsy 2026-09-16, alarm-app build). Every keyword array in
 * this file — `NEW_BUILD_SIGNALS`, `EDIT_SIGNALS`, `BUILD_SIGNALS`, `WH_OPENERS`, `ANSWER_ONLY_PATTERNS`,
 * `STATE_QUESTION_SIGNALS` — is Romanized-only (confirmed by scanning the whole file for this Unicode
 * block: zero hits before this change). So a message typed in NATIVE Hindi script cannot earn a
 * confident classification from ANY of them; the only thing that can make one look confident is an
 * ACCIDENT — a stray Romanized/English word inside it tripping a keyword array (`BUILD_SIGNALS` matches
 * "css", "api", "login", …), or the char-count `LONG_MESSAGE_THRESHOLD` (which Devanagari's matras and
 * conjuncts inflate well past the same sentence's length in Roman script, for no reason connected to
 * the message's actual complexity).
 *
 * The fix is NOT translating every array into Hindi — that is a much larger, riskier project (recorded
 * separately in PROGRESS.md as an open item) and this file's own keyword approach does not scale to a
 * language whose question particle can land anywhere in the sentence (see `MIDSENTENCE_KYA_QUESTION`).
 * Instead: a classifier that cannot read a script must never CLAIM confidence about text in it. Any
 * message containing Devanagari is capped at LOW confidence below, however it was otherwise classified
 * — which is what sends it to the LLM upgrade (`classifyIntentSmart`) instead of hard-locking on a
 * coincidence. A message that mixes scripts (Hindi with an English technical word, the common case) is
 * still read for whatever Romanized signal it carries — this only ever REMOVES an unearned HIGH, never
 * invents an intent.
 */
export function containsDevanagari(text: string): boolean {
  return /[ऀ-ॿ]/.test(text);
}

/**
 * Does the message carry a NEGATION — the one word that can turn a build order into its opposite, or
 * into a constraint on it ("make a movie app, NOT a quiz app")? Either way a keyword ladder that only
 * counts verbs cannot tell, so the message goes to the reader. Pure.
 */
export function hasNegation(lower: string): boolean {
  return /\b(?:mat|nahi|nahin|na|don'?t|do\s+not|never|not|no)\b/.test(lower);
}

export function classifyIntentWithConfidence(message: string): IntentWithConfidence {
  const result = classifyIntentWithConfidenceCore(message);
  /**
   * 🔴 THE DEVANAGARI CAP DOES NOT APPLY TO OUR OWN WORDS (Q-1037, measured 2026-10-17).
   *
   * The cap exists because *"a classifier that cannot read a script must never CLAIM confidence about
   * text in it"* — which is about a GUESS. A registered suggested reply is not a guess: it is an exact
   * match against a phrase this platform itself wrote and then told the user to type, and `fakeFeatureScan`
   * writes that phrase in twelve languages, Hindi among them (`असली बनाओ`).
   *
   * ⚠️ Measured, the cap turned that one back into a coin toss. LOW is what sends a turn to the LLM
   * intention reader (`routes/agentv3.ts`: `intent = smart.intent`), so a Hindi user who typed exactly
   * what we asked them to had their request re-decided by a model, while an English user's was certain.
   * Capping our own sentence protects nothing and costs the one user the cap was written to protect.
   *
   * Nothing else changes: a message that merely CONTAINS Devanagari, or a Hindi build order, is still
   * capped exactly as before.
   */
  if (result.signal === 'platform-suggested-reply') return result;
  if (result.confidence === 'high' && containsDevanagari(message)) {
    return { ...result, confidence: 'low' };
  }
  return result;
}

function classifyIntentWithConfidenceCore(message: string): IntentWithConfidence {
  const text = typeof message === 'string' ? message.trim() : '';
  if (!text) return { intent: 'new_build', confidence: 'low' };

  // A bare source path identifies a file, not an instruction to create a new application.
  // Keep it in chat so the assistant can ask what the user wants done with that file.
  if (isSourcePathOnly(text)) return { intent: 'chat', confidence: 'high', signal: 'source-path-only' };

  const lower = text.toLowerCase();

  /**
   * Step 0a — THE PLATFORM'S OWN SUGGESTED REPLY, read rather than guessed (Q-1037).
   *
   * These are the phrases NavBharatAI tells the user to type — `Reply "add it"`, `reply "make it
   * real"`, `reply "add it to this app"`, `reply "keep my changes"`. We wrote them, so there is
   * nothing to infer: see `platformSuggestedReplies.ts` for what each was measured to do before this
   * check existed (the worst was "add it", which ended as a chat answer instead of adding the
   * feature, and "keep my changes", whose restore was reachable only if the LLM reader happened to
   * agree).
   *
   * FIRST in the ladder, ahead of the answer-only and mood rules, because none of them can be about
   * one of these: our phrases carry no question, no negation and no deliverable to name. HIGH is safe
   * for the same reason — every registered phrase is an EDIT of the app that is here, and there is no
   * reading of "add it" that creates a fresh app, so the hard lock decides nothing a reader could
   * decide better.
   */
  const suggested = platformSuggestedReply(text);
  if (suggested) return { intent: suggested.intent, confidence: 'high', signal: 'platform-suggested-reply' };
  // GreenGuard's restore phrase, matched by its own module so the two lists cannot drift. Substring by
  // design there — "keep my changes and add a login" is one turn that does both — and an edit either way.
  if (wantsAttemptBack(text)) return { intent: 'edit_existing', confidence: 'high', signal: 'platform-suggested-reply' };

  // Step 0 — the user explicitly said DON'T build / just answer, or asked a pure state question.
  // Absolute priority: an instruction/question must never be out-voted by a keyword inside it.
  for (const pattern of ANSWER_ONLY_PATTERNS) {
    if (!pattern.test(lower)) continue;
    // 🔴 A NEGATION CAN BE A CONSTRAINT INSIDE AN ORDER, NOT A REFUSAL OF IT (report cc8c9075).
    // The real message was *"Tum mujhe as a app bana kar do … koi quiz app **mat banana**"* — "build
    // me an app … just don't make a quiz app". `mat banana` is the SHAPE this rule was written for,
    // and here it narrows an order rather than cancelling one. Firing at HIGH would hard-lock the
    // whole build request to chat on the strength of its own caveat.
    //
    // 🔒 The verdict does NOT flip — only the lock goes, which is the 2026-09-13 asymmetry applied
    // here: chat costs one message, a wrongly-started build costs a whole build. LOW is what sends
    // the sentence to the intention reader, which can see both halves at once.
    // The original case is untouched: strip "build mat karna" out of "build mat karna, bas yeh
    // batao" and nothing buildable is left, so it keeps its HIGH.
    const withoutNegation = lower.replace(pattern, ' ');
    const orderSurvives = !!firstNewBuildOrder(withoutNegation)
      || matchesSignal(withoutNegation, BUILD_SIGNALS);
    return { intent: 'chat', confidence: orderSurvives ? 'low' : 'high', signal: 'answer-only' };
  }
  if (matchesSignal(lower, STATE_QUESTION_SIGNALS)) {
    return { intent: 'chat', confidence: 'high', signal: 'state-question' };
  }

  // ─────────────────────────────────────────────────────────────────────────────────────────────
  // Step 0b — READ THE MOOD BEFORE OBEYING A KEYWORD (admin-mandated 2026-09-13, after autopsy
  // 5abad374). Admin, verbatim: *"simple question ka just simple answer dena chahiye — app banane ki
  // yahan jarurat hi kahan hai. Direct app mat bana do! Yeh system control karo — pehle dekhu user ka
  // mood kya hai, kya woh sirf answer chahta hai, ya app banwana chahta hai."*
  //
  // WHAT WENT WRONG. A user typed **"Can you generate images?"**. `generate` is a build verb, so the
  // scanner below returned new_build at HIGH confidence — and HIGH confidence SKIPS the LLM upgrade
  // entirely (`classifyIntentSmart` returns before asking it). The engine built an "AI Image Studio"
  // for 29 minutes, hit the wall-clock cap, and told the user their app was not ready. At minute 8 it
  // had already ANSWERED the question in plain text, and kept building anyway.
  //
  // It was never one sentence. Measured across ordinary phrasings, ALL of these hard-locked to
  // "build an app" without the intention reader ever being consulted:
  //     "can I make money from this?"      "what can you generate?"
  //     "how do I make a login page?"      "should I create a react app or next js?"
  // A pricing question built an app. That is the class, and the keyword is not the bug — the HARD LOCK
  // is: one matched word ending a decision that the sentence's own grammar contradicts.
  //
  // THE RULE, IN TWO PARTS, AND THE ASYMMETRY THAT JUSTIFIES IT.
  // Being wrong toward CHAT costs one extra message — and the chat reply is already prompted to offer
  // to build, so the user answers "yes" and the build starts. Being wrong toward BUILD costs what this
  // autopsy measured: 29 minutes, a failed app, real money, and a user who never asked for any of it.
  const question = readsAsQuestion(lower);
  //   (a) A question that names NOTHING to produce is a question. Answer it.
  if (question && !namesSpecificDeliverable(lower)) {
    return { intent: 'chat', confidence: 'low', signal: 'question-no-deliverable' };
  }

  // Steps 1–4 → high confidence (strong, explicit signals). Uses the shared whole-word scanner so an
  // embedded first occurrence can't hide a valid standalone one later (the mis-route root cause).
  //   (b) A question that DOES name something to produce ("can you build me a todo app?") keeps its
  //       intent — but never its HARD LOCK. Dropping to LOW is what finally sends the sentence to the
  //       intention reader, which sees the project and the conversation that a keyword cannot.
  //       ⚠️ The INTENT is unchanged, so nothing regresses when the reader is slow or down: the
  //       keyword answer still stands. All this buys is that the question gets READ. And an ORDER
  //       ("build a notes app", "ek billing app banao") is not a question, so it stays HIGH and
  //       instant — the common path pays nothing for this.
  // 🔴 THE READER IS THE DEFAULT; A KEYWORD MAY HARD-LOCK ONLY AN UNMISTAKABLE ORDER (admin
  // 2026-09-17, after five autopsies in one week — 5abad374, 2c61f648, the alarm app, f5351721,
  // cc8c9075 — every one of them a message the keyword ladder locked at HIGH so the intention reader
  // never ran). The admin's ask, verbatim: *"user ka har woh message jo … unclear hai, hamesha llm call
  // karo"*. This is where "unclear" is decided: a question (see `readsAsQuestion`), or a NEGATION in
  // the same sentence as the build verb ("don't make it a quiz", "quiz app mat banana"). Either one
  // costs the verdict its lock, never its intent — so a build order stays a build order if the reader
  // is slow, and only the hard lock is gone. A plain order ("build a notes app", "ek billing app
  // banao") has neither, keeps HIGH, and still pays nothing.
  //
  // ⚠️ Message LENGTH is deliberately NOT a doubt signal. "build me a todo app" is five words and
  // unmistakable; the cc8c9075 question was nine words. Length says nothing about clarity, and an
  // object-less order ("app banana") is already answered downstream by a clarifying question (#3039).
  const doubt = question || hasNegation(lower);
  // 🔴 "CONTINUE THE BUILD" NAMES THE BUILD, IT DOES NOT ORDER ONE (autopsy Sur Taal, 2026-10-04). Our own
  // "Continue building" card sends "Continue the build from where it left off and finish the remaining
  // steps.", and the NOUN "build" matched the order ladder below at HIGH — so a paused project plan was
  // read as a new app and handed to one 25-minute edit. The same noun as "fix the build" (697b38ee), one
  // stage earlier: there it cost a retry, here it cost the plan. Checked before the ladder.
  if (continuesTheBuild(text, lower)) return { intent: 'edit_existing', confidence: 'high', signal: 'continuation' };
  const nbSignal = firstNewBuildOrder(lower);
  // An order for WRITTEN CONTENT ("make questions", "nibandh likho") is answered in the reply (autopsy
  // 6ae30b33). LOW, so the intention reader still decides with the project in view: "make 10 more
  // questions" on an existing quiz app can still come back as an edit.
  if (nbSignal && ordersWrittenContent(lower)) return { intent: 'chat', confidence: 'low', signal: 'content-request' };
  if (nbSignal) return { intent: 'new_build', confidence: doubt ? 'low' : 'high', signal: nbSignal };
  const editSignal = firstSignalWord(lower, EDIT_SIGNALS);
  // The EDIT verbs carry the same class (autopsy cf09c03c): "Etake aro improve korar jonno ekta valo prompt
  // likhe dao" asks for a better PROMPT, and "improve" locked it to an edit at HIGH. With a write verb and
  // unpointed text it is an order for text; any other text noun only costs the lock, so "change the caption
  // to Welcome" still reaches the reader as an edit. See `asksForWrittenText`.
  if (editSignal && asksForWrittenText(lower)) return { intent: 'chat', confidence: 'low', signal: 'content-request' };
  if (editSignal && namesTextNotScreen(lower)) return { intent: 'edit_existing', confidence: 'low', signal: editSignal };
  if (editSignal) return { intent: 'edit_existing', confidence: doubt ? 'low' : 'high', signal: editSignal };
  // A comparison/explanation ask ("compare X and Y") → chat, even if it mentions a build-flavored
  // noun in passing. High confidence so length/code-heuristics below can't override it either.
  if (matchesSignal(lower, INFORMATIONAL_SIGNALS)) {
    return { intent: 'chat', confidence: 'high', signal: 'informational' };
  }
  // 🔴 THE TWO STRUCTURAL BRANCHES HONOUR `doubt` TOO (autopsy e628efd4, 2026-09-25) — and this is
  // NOT a reversal of the line above that says length is deliberately not a doubt signal. Length
  // still CREATES no doubt; it simply may no longer CANCEL doubt that the sentence's own grammar
  // already raised. These two sit BELOW the keyword ladder, so they are reached only when no build
  // verb matched at all — the weakest evidence in the whole function — and they were the only
  // branches left that could hand back a HARD LOCK on evidence weaker than a keyword.
  //
  // What that cost: the e628efd4 message contained no build verb, so `nbSignal` was null and the
  // `doubt` computed three lines above was discarded. A question about whether NavBharatAI can send
  // a message became a HIGH-confidence order to build an app, on nothing but 128 characters, and the
  // intention reader — the thing the 2026-09-17 rule exists to reach — was never called.
  //
  // ⚠️ The INTENT is unchanged on both branches, exactly as on the keyword branches: a long prompt is
  // still a build, a pasted URL is still a build. Only the lock goes, so nothing regresses when the
  // reader is slow or down, and an ordinary long build prompt with no question and no negation keeps
  // its HIGH and pays nothing.
  if (text.length > LONG_MESSAGE_THRESHOLD) {
    return { intent: 'new_build', confidence: doubt ? 'low' : 'high', signal: 'long-message' };
  }
  if (hasCodeOrPathOrUrl(text)) {
    return { intent: 'new_build', confidence: doubt ? 'low' : 'high', signal: 'code-or-url' };
  }
  if (matchesSignal(lower, BUILD_SIGNALS)) {
    // AMBIGUOUS tech-noun / weak-verb signals ('app', 'react', 'button', 'add', 'install', …):
    // keep new_build as the safe FALLBACK, but mark it LOW confidence so the smart classifier
    // consults the LLM (with project + conversation context) instead of HARD-LOCKING on the
    // wording. This is the "understand the user's intention, don't keyword-lock" fix — e.g.
    // "why does my notes app crash?" is a question, not a request to build a new app.
    return { intent: 'new_build', confidence: 'low', signal: 'build-signal' };
  }
  // Continuation of an interrupted/in-progress build → resume the existing project (with memory),
  // NOT the amnesiac chat path. High confidence so the LLM upgrade can't downgrade it to chat.
  if (matchesSignal(lower, CONTINUATION_SIGNALS)) {
    return { intent: 'edit_existing', confidence: 'high', signal: 'continuation' };
  }
  // A "something isn't working" bug report → edit_existing, not chat. Checked BEFORE
  // SOCIAL_PATTERNS: a short complaint like "preview nahi chala" contains the bare word "nahi",
  // which SOCIAL_PATTERNS alone would misread as a standalone chit-chat acknowledgement.
  if (matchesSignal(lower, PROBLEM_SIGNALS)) {
    return { intent: 'edit_existing', confidence: 'high', signal: 'problem-report' };
  }

  // Steps 5–7 → low confidence (social pattern, short message, or default)
  for (const pattern of SOCIAL_PATTERNS) {
    if (pattern.test(lower)) return { intent: 'chat', confidence: 'low', signal: 'social' };
  }
  const wordCount = lower.split(/\s+/).filter(Boolean).length;
  if (wordCount <= SHORT_WORD_COUNT) return { intent: 'chat', confidence: 'low', signal: 'short' };
  // TRUE last-resort default (admin decision, 2026-07-01: "preference text reply > build app" — a
  // real report showed a build starting a ~9-minute cycle for what was actually just a question).
  // Nothing above matched: no build/edit verb, no informational/problem/continuation phrase, not
  // short, not social — a genuinely ambiguous message with no build-flavored word at all (BUILD_SIGNALS
  // would already have caught anything mentioning an app/page/component/etc., so this default is a
  // narrow, rare corner). Was 'new_build'; now 'chat' — LOW confidence, so the LLM upgrade (which sees
  // full project/conversation context) still gets the final say when it's available and fast. This is
  // ONLY the safety net for when that LLM call itself fails/times out — the actual disambiguation
  // happens in the chat reply itself (it is prompted to offer to build/edit if that's what's meant),
  // so a real build request phrased unusually is never permanently stuck as "just chat" — the user's
  // very next message (or their reply to the clarifying question) resolves it via the normal signals.
  return { intent: 'chat', confidence: 'low', signal: 'default' };
}

/** Context that lets the smart classifier judge INTENTION instead of isolated wording. */
export interface IntentContext {
  /** True when the workspace already holds a built project → a request is far more likely an EDIT. */
  projectExists?: boolean;
  /** The user's most recent prior requests (oldest→newest) — conversational context. */
  recentRequests?: string[];
}

/**
 * The gatekeeper: upgrade a NON-high-confidence keyword result by asking a lightweight LLM what the
 * user actually WANTS — reading intention, not matching wording — with the conversation/project
 * context the keyword pass can't see. Only ambiguous cases reach the LLM (clear greetings, explicit
 * "build me X" / "fix the Y", continuations, code/URLs stay high-confidence and instant). If the LLM
 * returns an unrecognised value or throws, the keyword result stands — so it never blocks or breaks.
 */
export interface SmartIntent {
  /** Which lane runs this turn. Never a new value — every existing caller keeps its three answers. */
  intent: BuildIntent;
  /**
   * The reader concluded the user wants something MADE but has not said WHAT to make.
   *
   * 🔴 THE MISSING FOURTH ANSWER (admin build report d6d664e6, 2026-09-17). The prompt was one word,
   * `"Bnao"` — *"make it"*. The keyword pass got it right and said LOW confidence, which is exactly
   * what sends a message here. **The reader was then offered three choices — chat / build / edit —
   * and answered `build`. It was not wrong either: "make it" IS an order to build.** The true answer,
   * *"they have not told me WHAT"*, was not on the menu. The engine built for 29 minutes, delivered
   * nothing, and named the app it invented after the instruction word itself.
   *
   * `buildableInput.ts` answers this deterministically for the shapes a word list can enumerate
   * ("banao", "app banao"). This is the half a word list can never reach: a typo, a mixed-language
   * sentence, an unusual phrasing. Admin's instruction, on being shown the first fix: *"user ka har
   * woh message jo ek limit se chota hai ya unclear hai, hamesha LLM call karo — woh bata dega."*
   * The call was already being made; what it lacked was somewhere to put this answer.
   *
   * 🔒 `intent` IS DELIBERATELY LEFT AT THE KEYWORD RESULT when this is true, so a caller that ignores
   * this flag behaves EXACTLY as it does today. The flag adds an option; it removes none.
   */
  unclear: boolean;
  /**
   * TRUE only when the LLM reader itself answered this turn — never for a high-confidence keyword
   * verdict, and never when the call failed, timed out or said "unclear".
   *
   * 🔴 WHY IT EXISTS (autopsy e9b25b08, 2026-09-18). The build route carries a DETERMINISTIC SAFETY
   * NET: `new_build` on a non-empty workspace is forced to `edit_existing`. Its own comment states
   * the case it was written for — *"even if the LLM is down/slow and the keyword fallback returned
   * new_build"*. It fired unconditionally, so it also overrode THIS reader, which had been handed
   * `projectExists` in its own prompt (*"the user ALREADY has a working project … only a fresh BUILD
   * if they clearly ask to start over"*) and had still answered **build**.
   *
   * A fallback that becomes an override breaks the thing it was helping — this repo's own words for
   * `withSandboxBrowsers` (autopsy 697b38ee), the same shape one layer up. `"Build a search engines
   * like google"` was therefore built as an EDIT of a four-file scaffold, the user was told *"✏️
   * Editing your existing app"* about an app they had never written, Software Project Mode reported
   * *"this turn is not a fresh build, so no plan was created"*, and the user stopped the build at 69
   * seconds having seen nothing produced.
   *
   * 🔒 A caller that ignores this flag is byte-identical to before it existed — the same discipline
   * `unclear` above already follows.
   */
  readerAnswered: boolean;
  /**
   * What happened to the reader, stated as ONE fact the report can print (autopsy 6e646503). That
   * report said "intention reader did not run" — it had been ASKED, and either failed, timed out or
   * said "unclear", and the three need different fixes. `readerAnswered` stays the boolean the net
   * reads; this is only its explanation. Optional so a caller building its own SmartIntent compiles.
   */
  readerOutcome?: ReaderOutcome;
  /**
   * The reader concluded the user wants a PICTURE drawn — a scene, a person, a place — not software.
   *
   * 🔴 THE MISSING SIXTH ANSWER (autopsy 15e69839, 2026-10-12). A Tamil user wrote "like a 17-year-old boy
   * leaning on a tree, to be made", then "like a man making a GST bill in a shop". Neither names a picture noun,
   * and no word list reads Tamil, so the reader decided — and its menu had no picture on it: it could only say
   * chat, build or unclear. The second message became a 25-minute GST billing app build. A scene described in
   * words is a picture request in every language; only the reader can see that, so it needs the answer.
   *
   * 🔒 Like `unclear`, `intent` stays at the keyword result, so a caller that ignores this flag is unchanged.
   */
  picture?: boolean;
}

/** Why the reader's verdict was or was not used — see `SmartIntent.readerOutcome`. */
export type ReaderOutcome = 'answered' | 'unclear' | 'unusable-answer' | 'failed' | 'not-asked';

/** The admin report's words for a reader outcome. PURE. */
export function describeReaderOutcome(o: ReaderOutcome | undefined): string {
  switch (o) {
    case 'answered': return 'intention reader answered';
    case 'unclear': return 'intention reader was asked and said "unclear"';
    case 'unusable-answer': return 'intention reader was asked and gave an unusable answer';
    case 'failed': return 'intention reader was asked and failed or timed out';
    case 'not-asked': return 'intention reader not asked (the wording was certain)';
    default: return 'intention reader outcome unknown';
  }
}

/**
 * The gatekeeper, with its fourth answer. See `SmartIntent.unclear` for why that answer exists.
 *
 * `classifyIntentSmart` below is this function with the flag discarded — one ladder, not two, the
 * same way `classifyIntent` delegates to `classifyIntentWithConfidence`.
 */
export async function classifyIntentSmartDetailed(
  message: string,
  llmCall: (prompt: string) => Promise<string>,
  context?: IntentContext,
): Promise<SmartIntent> {
  const { intent, confidence } = classifyIntentWithConfidence(message);
  // The reader is not consulted at all here, so the route's deterministic net still governs.
  if (confidence === 'high') return { intent, unclear: false, readerAnswered: false, readerOutcome: 'not-asked' };

  const ctxLines: string[] = [];
  if (context?.projectExists !== undefined) {
    ctxLines.push(
      context.projectExists
        ? 'Context: the user ALREADY has a working project in this session. A request to add, change, '
          + 'or finish something is almost always an EDIT of that project — only a fresh BUILD if they '
          + 'clearly ask to start over. A question about the app is "chat".'
        : 'Context: there is NO project yet in this session, so creating something is a fresh BUILD.',
    );
  }
  if (context?.recentRequests?.length) {
    ctxLines.push('Recent user messages (oldest first):');
    for (const r of context.recentRequests.slice(-3)) ctxLines.push(`  - "${r.slice(0, 160)}"`);
  }

  const prompt = [
    'Decide what the user actually WANTS — read their intention, do NOT just match keywords.',
    // The admin's rule, stated to the reader in the reader's own terms: a question deserves an answer.
    // Building an app for someone who asked a question wastes their time and ours, and the reply is
    // already free to OFFER to build — so "chat" is never a refusal, only a faster first response.
    'If they are ASKING something, the answer is "chat" — even when their sentence contains a word like',
    'build, make, create or generate. Choose "build" only when they want an app produced NOW.',
    // Autopsy 6ae30b33: "Make question" after three chat questions was built as an app.
    'Asking for WRITTEN CONTENT (questions, answers, an essay, notes, a poem, a summary, a letter) is',
    '"chat": the reply writes it. Choose "build" only when they ask for an app or tool that does it.',
    'Choose exactly one of six categories:',
    '  chat    — plain conversation, a greeting, a question, thanks, or asking how something works',
    '  help    — asking how to use NAVBHARATAI ITSELF: where a button is, how to open or see their',
    '            app, how to publish, download, restore or stop (answered, never built)',
    '  build   — create a NEW app / feature / component from scratch',
    '  edit    — fix, modify, add to, or finish something that ALREADY exists',
    '  unclear — they DO want something made, but have not said WHAT to make',
    '  picture — they want a PICTURE made: an image, drawing or photo of a scene, a person, an animal or a',
    '            place, described in words — in ANY language — and no app, website or tool is named',
    // The fourth answer, spelled out. Without this the reader must pick one of the other three, and
    // for "make it" / "build an app" it reasonably picks "build" — which is how one word became a
    // 29-minute build for an app nobody described (report d6d664e6).
    'Answer "unclear" when they are asking for something to be made but their message does not say',
    'what: "make it", "build an app", "banao", "kuch bana do". Never guess a product for them —',
    'answering "unclear" lets us ask one short question instead of building the wrong thing.',
    // Autopsy 15e69839: two Tamil scene descriptions ("like a boy leaning on a tree", "like a man making a
    // bill in a shop") were read as an app order, because "picture" was not one of the answers.
    'A DESCRIPTION OF A SCENE — someone doing something, somewhere ("a boy leaning on a tree", "like a man',
    'making a bill in a shop") — with no app, website or tool named is "picture", not "build" or "unclear".',
    'Read Hindi, Hinglish and other Indian languages as intention, not as English keywords. Examples:',
    '  "yeh app kaise kholu?" → chat',
    '  "यह ऐप कैसे खोलूँ" → chat',
    '  "usme login add karo" when a project already exists → edit',
    '  "ek todo app banao" → build',
    '  "बनाओ" with nothing named → unclear',
    '  "eppadi advertise panrathu sollu" → chat',
    ...(ctxLines.length ? ['', ...ctxLines] : []),
    '',
    `User message: "${message.slice(0, 300)}"`,
    '',
    'Reply with ONLY one word: chat, help, build, edit, unclear, or picture.',
  ].join('\n');

  let outcome: ReaderOutcome = 'failed';
  try {
    const raw = (await llmCall(prompt)).trim().toLowerCase().split(/\s/)[0] ?? '';
    outcome = 'unusable-answer';
    // "help" is a question about NavBharatAI itself — it takes the chat lane, which now carries
    // NAVBHARATAI_UI_MAP and can say "press the Preview tab" instead of `npm run dev`. Two sessions
    // added a fourth answer on the same day (#3045's `unclear`, #3046's `help`); they are different
    // answers to different situations, so the reader now has five, not a merged four.
    if (raw === 'chat' || raw === 'help') return { intent: 'chat', unclear: false, readerAnswered: true, readerOutcome: 'answered' };
    if (raw === 'build') return { intent: 'new_build', unclear: false, readerAnswered: true, readerOutcome: 'answered' };
    if (raw === 'edit') return { intent: 'edit_existing', unclear: false, readerAnswered: true, readerOutcome: 'answered' };
    // ⚠️ The INTENT stays at the keyword result here, on purpose — see `SmartIntent.unclear`. A
    // caller that does not read the flag must be byte-identical to before this answer existed.
    // `intent` is the KEYWORD verdict here, not the reader's — so the net must still govern it.
    if (raw === 'unclear') return { intent, unclear: true, readerAnswered: false, readerOutcome: 'unclear' };
    // The sixth answer: keyword intent kept (see `SmartIntent.picture`); the route answers it as a picture.
    if (raw === 'picture') return { intent, unclear: false, picture: true, readerAnswered: false, readerOutcome: 'answered' };
  } catch {
    /* LLM call failed — fall through to the honest fallback below */
  }
  // 🔴 WHEN THE READER CANNOT ANSWER, A QUESTION IS ANSWERED, NOT BUILT (admin 2026-09-17). This used
  // to return the keyword verdict unconditionally — deliberately, so "nothing regresses when the
  // reader is down". But for a message that READS AS A QUESTION the keyword verdict is exactly the
  // guess this function exists to check, and the two mistakes are not the same size: wrong-toward-chat
  // is one message (the chat reply already offers to build; "haan" starts it), wrong-toward-build is a
  // whole build nobody asked for. So a question falls to CHAT; a statement or order keeps the keyword
  // verdict exactly as before, which is what keeps "add a payment button" an edit when GLM is slow.
  // The reader could not answer (failed, timed out, or an unusable word). Whatever this returns is
  // a FALLBACK, so the route's deterministic net keeps governing it, exactly as it did before.
  return { intent: readerlessIntent(message), unclear: false, readerAnswered: false, readerOutcome: outcome };
}

/**
 * The verdict when the intention reader could not answer — ONE function, because it has two callers
 * (autopsy 6e646503). `classifyIntentSmartDetailed` uses it when the reader throws or answers
 * nonsense; the ROUTE uses it when the reader is simply too slow and its 6-second race gives up. Before
 * this, that second path fell back to the bare keyword verdict, so on a slow free router a question
 * was built after all — the exact case the comments below exist to prevent. PURE.
 */
export function readerlessIntent(message: string): BuildIntent {
  const { intent, signal } = classifyIntentWithConfidence(message);
  const lowerMsg = message.toLowerCase();
  if (readsAsQuestion(lowerMsg)) return 'chat';
  // 🔴 LENGTH ALONE IS NOT AN ORDER EITHER (admin report f2ff962f, 2026-09-12). The prompt was a set of
  // chat instructions in Hindi — *"be an expert assistant, call me Boss, answer in Hindi, never guess"*
  // — with no build verb and nothing to build in it. Its ONLY evidence for `new_build` was
  // `long-message`, the weakest branch in the ladder, and when the reader could not answer, that
  // guess stood: an app nobody asked for was built and a free user was billed ₹79. The same
  // asymmetry the question rule above rests on applies: wrong toward chat is one message (and the
  // reply offers to build), wrong toward build is a whole build. So a long message that NAMES NOTHING
  // BUILDABLE — no build noun, no Devanagari build verb — falls to chat. A long message that does name
  // something ("an expense tracker where…") keeps the build verdict exactly as before.
  if (signal === 'long-message' && !namesSomethingToBuild(message)) {
    return 'chat';
  }
  return intent;
}

/** The `बना-` family ("बनाओ", "बनाना", "बना दो", "बनवाना") — the Devanagari order no Roman list can see. */
const DEVANAGARI_BUILD_VERB = /बन(?:ा|वा)/;

/**
 * Does the message name anything to build — a build noun, or a Devanagari build verb? PURE. Used only
 * where the keyword ladder had nothing but the message's LENGTH to go on.
 */
export function namesSomethingToBuild(message: string): boolean {
  const lower = String(message ?? '').toLowerCase();
  return mentionsBuildNoun(lower) || DEVANAGARI_BUILD_VERB.test(lower) || firstNewBuildOrder(lower) !== undefined;
}

/**
 * The three-way gatekeeper every existing caller uses: `classifyIntentSmartDetailed` with the
 * fourth answer discarded. Delegating rather than duplicating — this file has already paid once for
 * two hand-maintained copies of one ladder (see `classifyIntent`).
 */
export async function classifyIntentSmart(
  message: string,
  llmCall: (prompt: string) => Promise<string>,
  context?: IntentContext,
): Promise<BuildIntent> {
  return (await classifyIntentSmartDetailed(message, llmCall, context)).intent;
}

/**
 * Classify a message as plain conversation ('chat'), a fresh build ('new_build'),
 * or a modification of an existing app ('edit_existing').
 *
 * Pure and deterministic. Conservative: defaults to 'new_build' on any doubt,
 * so a real build request is never answered conversationally, and a creation
 * request is never misidentified as an edit.
 */
export function classifyIntent(message: string): BuildIntent {
  // ONE LADDER, NOT TWO. This used to be a second, hand-maintained copy of the rules below, and the
  // copies had already drifted: the confidence version uses the whole-word scanner that fixed a real
  // mis-route, while this one still used the substring matcher. On 2026-09-13 the capability-question
  // fix would have had to be written twice — exactly the duplication that let the July zombie-write fix
  // reach one of its two lanes and not the other. Delegating removes the class: there is now a single
  // place where intent is decided, and the confidence tier is simply discarded here.
  return classifyIntentWithConfidence(message).intent;
}

/**
 * Did the user ask for an APP TO BE PRODUCED — as opposed to asking us to CONTINUE, FINISH or REPAIR
 * one that already exists?
 *
 * 🔴 THE REPORT THIS EXISTS FOR (697b38ee, 2026-09-14), and the reason it is infuriating: the prompt
 * was *"Continue from where you left off and finish/fix the build so the app works end-to-end."* —
 * **the byte-identical sentence already quoted in `shouldRetryEmptyBuild`'s own doc comment** as the
 * Shiv Medical Store case that must never be retried. The guard written on 2026-08-10 to protect that
 * exact sentence did not fire, and the whole 6-minute build re-ran on a second model. 13.1 minutes for
 * work that was finished at 6.2.
 *
 * WHY IT DID NOT FIRE. The route asked `intent === 'new_build'`, and the keyword ladder answers that
 * question with `firstSignalWord(lower, NEW_BUILD_SIGNALS)`. The word it matched was **the noun
 * "build"** in *"fix the build"* — the thing being repaired, not a verb ordering one. HIGH confidence,
 * Step 1, returned long before Step 4.5 would have seen `continue`.
 *
 * 🔒 THE CLASS, NOT THE INSTANCE: `intent` answers "which lane runs this turn?", which is a routing
 * question. `userAskedToBuildAnApp` answers "may a zero-file outcome be called a failure?", which is a
 * judgement about what the user WANTED. Reusing one verdict for both is what let a six-day-old
 * widening (build 5b4f9b63, 2026-08-16) silently cancel a six-day-old narrowing (2026-08-10) without a
 * single test failing — because both were tested against each other's FLAG and neither against the
 * SENTENCE. This predicate is the second question, asked separately.
 *
 * ⚠️ ASYMMETRY, and it runs the same way as every other guard here: a continuation misread as a build
 * request costs a wasted second build (this report). A build request misread as a continuation costs a
 * missed retry on a turn that produced nothing — which the honest empty-build summary still reports.
 * So a continuation or problem phrase wins; everything else keeps exactly today's answer.
 *
 * Pure.
 */
/**
 * The four families that describe work ALREADY STARTED — a continuation, a problem report, our own
 * "Fix error" template, or pasted toolchain output.
 *
 * 🔒 EXTRACTED, NOT COPIED (autopsy `21b431e1`, 2026-09-22). `userAskedForAnAppToBeBuilt` is TWO
 * questions welded together: *"is this about work already started?"* (precision, and every caller
 * wants it) and *"is the classifier HIGH-confident that a NEW app was ordered?"* (a guard against
 * spending a second build on a guess, which only the retry decision wants). `RequestAnalyser` needs
 * the first and is actively harmed by the second — a question-shaped order like *"kya aap ek app
 * bana sakte ho?"* is capped below HIGH on purpose, so it files a real 18-minute build under
 * "chat". A second copy of these four refusals is exactly the drift this repo has paid for four
 * times; one definition, two readers. Pure.
 */
export function describesWorkAlreadyStarted(message: string): boolean {
  if (typeof message !== 'string' || !message.trim()) return false;
  const lower = message.toLowerCase();
  // "continue", "finish it", "retry", "dobara karo" — and "preview nahi chala", "it isn't working".
  // Both families describe work ALREADY STARTED. Neither is a request for a new app, whatever nouns
  // they happen to contain.
  if (matchesSignal(withoutControlLabels(lower), CONTINUATION_SIGNALS)) return true;
  if (matchesSignal(lower, PROBLEM_SIGNALS)) return true;
  // 🔴 NavBharatAI composed this message ITSELF — the preview "Fix error" button. A request we wrote
  // is never a request for a new app, and it must not be guessed at: the template and this test share
  // one string (lib/platformFixRequest.ts), so they cannot drift. Autopsy f5351721 — our own wording
  // ("failed to BUILD … so the app BUILDS and runs") matched no PROBLEM_SIGNAL and read as new_build
  // at HIGH confidence, so a correct zero-file answer was called a failure and the whole build re-ran:
  // 23 wasted minutes on top of the 12 it had already finished in.
  if (isPlatformFixRequest(message)) return true;
  // The same class typed by hand — pasted toolchain output. PROBLEM_SIGNALS is human prose only.
  if (looksLikeMachineError(message)) return true;
  return false;
}

export function userAskedForAnAppToBeBuilt(message: string): boolean {
  if (typeof message !== 'string' || !message.trim()) return false;
  if (describesWorkAlreadyStarted(message)) return false;
  // A build ORDER written in Devanagari (Q-005, autopsy 6461025c). Every Devanagari message is capped at
  // LOW below — rightly, for routing — so without this an order like "एक todo app बनाओ" could never
  // answer yes here: no feature card, and no domain guidance, for anyone who writes in Hindi script.
  if (devanagariBuildOrder(message)) return true;
  // "हाँ." before an English order: the only Devanagari is the yes, so the order is judged on its own.
  const afterYes = message.replace(LEADING_DEVANAGARI_YES, '');
  if (afterYes !== message && afterYes.trim() && !containsDevanagari(afterYes)) return userAskedForAnAppToBeBuilt(afterYes);
  // 🔴 HIGH IS REQUIRED, NOT JUST THE INTENT (report cc8c9075, 2026-09-17). This used to read
  // `.intent === 'new_build'` and discard the confidence — so a LOW-confidence GUESS that a message
  // might be a build request was enough to cancel `shouldRetryEmptyBuild`'s edit-mode exemption and
  // re-run a whole build on a stronger model.
  //
  // That is the wrong thing to spend a guess on, and this function's own doc says why: `intent`
  // answers "which lane runs this turn?", where a LOW guess is cheap and self-correcting; THIS
  // question is "may a correct zero-file answer be called a failure?", where a LOW guess buys a
  // duplicate build. LOW confidence is precisely the classifier reporting that it could not tell —
  // and "I could not tell" must never authorise the expensive branch.
  //
  // ⚠️ It also makes the 2026-09-13 question rule finally BITE here. That rule demotes a question to
  // LOW rather than flipping its intent, deliberately, so nothing regresses when the LLM reader is
  // down — but a reader that is down then left this predicate reading the undemoted intent and
  // answering TRUE anyway. Reading the confidence is what connects the two.
  //
  // The asymmetry is unchanged and still runs the safe way: a missed retry is reported honestly by
  // `emptyBuildFailureSummary`; a wrongly-taken one is a whole second build nobody asked for.
  const verdict = classifyIntentWithConfidence(withoutNounisedBuildWords(message));
  return verdict.intent === 'new_build' && verdict.confidence === 'high';
}

/** A leading Devanagari yes/okay: "हाँ.", "हां,", "जी हाँ", "ठीक है —". */
const LEADING_DEVANAGARI_YES = /^\s*(?:जी\s*)?(?:हाँ|हां|हा|ठीक\s*है|अच्छा)(?:\s*जी)?\s*[.,!।:—-]*\s*/;
/** A Devanagari imperative of making: "बनाओ", "बना दो", "बना दीजिए", "बनाइए", "तैयार करो" … */
const DEVANAGARI_BUILD_IMPERATIVE = /(?:बनाओ|बनाइए|बनाइये|बनाएं|बनाएँ|बना\s*(?:दो|दीजिए|दीजिये|दें|दे\s*दो)|तैयार\s*(?:करो|कीजिए|कीजिये|कर\s*दो|कर\s*दीजिए))(?![ऀ-ॿ])/;
/** Something an app builder makes, named in either script. */
const BUILDABLE_THING = /(?:ऐप|एप|वेबसाइट|साइट|पोर्टल|डैशबोर्ड|सिस्टम|सॉफ्टवेयर|गेम|प्लेटफ़ॉर्म|प्लेटफार्म|\b(?:app|application|website|site|portal|dashboard|system|software|game|platform|tool|tracker|store|shop)\b)/i;
/** A question in Devanagari: a question word, or a question mark. */
const DEVANAGARI_QUESTION = /[?？]|(?:^|[\s,।])(?:क्या|कैसे|कब|क्यों|कौन|किस|कहाँ|कहां)(?![ऀ-ॿ])/;

/**
 * Is this a build ORDER written in Devanagari? Precision-first: a Devanagari imperative of making, a
 * buildable thing named in the same message, and no question anywhere in it. "क्या आप एक ऐप बना
 * सकते हैं?" is a question and stays out; "एक todo app बनाओ" and "हाँ, ऐप बना दो" are orders. PURE.
 */
export function devanagariBuildOrder(message: string): boolean {
  const text = String(message ?? '');
  if (!containsDevanagari(text)) return false;
  return DEVANAGARI_BUILD_IMPERATIVE.test(text) && BUILDABLE_THING.test(text) && !DEVANAGARI_QUESTION.test(text);
}

/**
 * Determiners that turn a creation VERB into the NAME OF A THING: "fix **the build**", "**the
 * install** failed", "**this design** is off". NEW_BUILD_SIGNALS is a list of verbs, and every one of
 * these readings is a report about something that already exists.
 */
const NOUNISED_BUILD_WORD =
  /\b(the|this|that|these|those|my|our|your|its|last|previous|current|first|whole|entire)\s+(build|create|make|design|render|install|setup|deploy|migrate)\b/g;

/**
 * The message with determiner+verb pairs removed, so the ladder judges what is left.
 *
 * Used ONLY by `userAskedForAnAppToBeBuilt`, never by `intent` itself — routing a repair turn through
 * the edit lane is already what happens and is correct; the narrower question here is whether a
 * zero-file outcome may be called a failure. Keeping the blast radius to that one question is
 * deliberate: this is a heuristic, and a heuristic belongs where a wrong answer costs one retry rather
 * than a whole lane.
 */
function withoutNounisedBuildWords(message: string): string {
  return message.replace(NOUNISED_BUILD_WORD, ' ');
}
