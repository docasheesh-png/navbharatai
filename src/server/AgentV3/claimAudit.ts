// AgentV3 — DOES THE MODEL'S OWN SUMMARY SURVIVE CONTACT WITH WHAT WE MEASURED?
//
// TWO REAL CONTRADICTIONS, from ONE build (admin transcript + report, 2026-08-12):
//
//   1. The model wrote "I verified this with a real browser screenshot and confirmed there are no
//      console errors." The platform, in the same report, recorded RUNTIME_UNCHECKED: "its console
//      could not be captured on this run." One report, two opposite claims, both shown to the admin.
//
//   2. The model described the screenshot as showing "Health 100/100, Level 1, XP 0/100 · Location:
//      Forest Path · Actions: Continue and Rest · Inventory · Game Log". The app was a home page with
//      four corner buttons. None of those words exist anywhere in its source. Earlier in the SAME build
//      the model had described the same screen correctly. It described an image it did not look at.
//
// The second one is the more dangerous. A wrong verdict is a bug; a fabricated observation is the
// platform telling the user something that never happened, in the confident voice of a verification.
//
// WHAT CAN HONESTLY BE CHECKED HERE, AND WHAT CANNOT. We cannot compare prose to a screenshot without
// a vision call, and inventing one would cost money on every build to catch a rare lie. But we do not
// need to: both classes are checkable against facts we ALREADY hold.
//   • A claim of verification is checked against whether that verification ran.
//   • A described UI is checked against the app's own source. A label the app does not contain cannot
//     have been on the screen.
//
// PRECISION FIRST, because a false accusation of lying is worse than a missed one: a fabrication is
// only reported when the summary lists SEVERAL specific UI labels and NOT ONE of them appears in the
// project. A summary that names three real things and one loose paraphrase is left alone.
//
// PURE. No I/O, no clock, no model call. Never throws.

import { uploadsClaim } from './browserFileStore';

export interface MeasuredFacts {
  /** Did the console capture actually run and return? */
  consoleCaptured: boolean;
  /**
   * How many actionable console errors the capture actually found — the OTHER half of the claim.
   *
   * 🔴 Until 2026-09-21 this auditor could only catch "you said clean and nobody looked". The worse
   * sentence — **we looked, we saw errors, and the summary said clean** — had no rule at all, because
   * it was unreachable: the console listener lived on the agent-driven CDP daemon alone, so an
   * ordinary build never captured anything and `consoleCaptured` was false almost every time. The
   * same-day fix that made `browseUrl` record its console is what opened that door, so the rule that
   * guards it ships with it rather than waiting for a report to prove it.
   *
   * `undefined` means the caller could not tell us, and silence is never an accusation — the same
   * discipline `typecheckRan` already states.
   */
  consoleErrorsFound?: number;
  /**
   * Did a typecheck actually run on this build?
   *
   * Added after build 7bc15e40, where the summary claimed *"TypeScript type-check passes cleanly"*
   * and the release gate recorded, in the same report, *"the typecheck did not run"*. There was no
   * pattern for this claim at all — the auditor could not have caught it however it was worded.
   *
   * `undefined` means the caller could not tell us, and silence is never an accusation.
   */
  typecheckRan?: boolean;
  /** The type check RAN on the final files and FAILED (build report #2619). `undefined`/false is never an accusation. */
  typecheckFailed?: boolean;
  /**
   * The production build (prodBuildGate.ts) ran and FAILED on this build. Build report #2526 (2026-11-25): the summary said
   * "4 purane TypeScript error bhi theek kar diye (game build clean hai)" while PROD_BUILD_FAILED, in the same report, quoted
   * two TypeScript errors that would fail Publish and the APK. `undefined` / false: no accusation.
   */
  prodBuildFailed?: boolean;
  /**
   * The fake features fakeFeatureScan.ts found in the delivered app (admin 2026-10-04, NO FAKE BUTTON):
   * 'login' | 'oauth-button' | 'payment' | 'otp' | 'email' | 'sms' | 'upload'. A summary that sells one of
   * them as working ("✅ Login with Google", "Payments are integrated") is contradicted by the app itself.
   * Omitted ⇒ nothing was measured, and silence is never an accusation.
   */
  fakeFeatures?: readonly string[];
  /** Optional precise evidence survives kind-only compatibility callers; local paths need wiring, not assumed keys. */
  fakeFeatureEvidence?: readonly { kind: string; evidence?: 'local-login-path' | 'local-upload-path' }[];
  /**
   * Screens that render nothing and hooks that return nothing (hollowFeature.ts, failedbr #745 / Q-3204), with the
   * words a summary would use for each. A summary line that names one as delivered is contradicted. Omitted ⇒ not judged.
   */
  hollowFeatures?: readonly { name: string; words: readonly string[] }[];
  /**
   * What the phone-size layout check found (mobileLayoutCheck.ts): 'passed' (fits, controls big enough to
   * tap), 'failed' (sideways scroll or too-small controls), 'not-run' (it did not measure the app). A size
   * claim — "44×44 buttons", "fits a phone" — is kept only on 'passed' (Q-248). Omitted ⇒ not judged.
   */
  phoneLayout?: 'passed' | 'failed' | 'not-run';
  /**
   * What the game playtest found, for a canvas game (the release gate's `game`). A "complete / working /
   * playable" claim about the game stands only on 'passed' (autopsy 61279465: "The 3D train simulator game is
   * complete and working properly" about a game the playtest timed out on). Omitted ⇒ not a canvas game, not judged.
   */
  /**
   * Whether this build relaunched the dev server or only found it running (BuildDiagnostics.devServerLaunchEvidence).
   * A "restarted the preview" claim is contradicted only on 'reused' (Q-2714). Omitted ⇒ not judged.
   */
  devServerLaunch?: 'relaunched' | 'reused';
  /** Explicit create/reload evidence only; a generic submit or paint cannot prove persistence. */
  persistence?: 'passed' | 'failed' | 'not-run';
  /** A functional journey outcome is distinct from rendering and static readiness. */
  journeyOutcome?: 'passed' | 'failed' | 'not-run';
  gamePlayed?: 'passed' | 'failed' | 'not-run';
  /** Did a screenshot tool call complete during this build? */
  screenshotTaken: boolean;
  /** Did a real browser open the preview and see it render? */
  previewVerified: boolean;
  /** The app's own source, for checking a described UI against what exists. */
  sourceText?: string;
  /**
   * Is `sourceText` actually THE APP — or only the handful of files this turn happened to write?
   *
   * ROOT CAUSE (admin report 2026-08-16, build 4b744bef). The user asked to IMPORT a repo and survey
   * it, explicitly saying "do not change any files yet". The engine obeyed, read the project, and wrote
   * a correct survey naming `src/main.tsx`, `AuthContext`, `ProductList`, `server/db.ts` — all real
   * files in the imported repo. But `sourceText` is built from the files this turn WROTE, and an
   * import/survey turn writes almost nothing (here: `.env` and `.gitignore`). So the fabrication check
   * compared a TRUE description of the app against two config files, found 17 of 19 labels "absent", and
   * told the user the platform had caught its own AI inventing things — which became the build's
   * headline rootCause.
   *
   * This module's own header says it: "a false accusation of lying is worse than a missed one." The
   * check needs the app; when what we hold is not the app, the honest verdict is that we cannot judge.
   * Defaults to true, so a normal build — where the written files ARE the app — is unchanged.
   */
  sourceIsWholeApp?: boolean;
  /**
   * How many files this turn actually created or changed.
   *
   * ROOT CAUSE (admin report 2026-08-16, build 5b4f9b63 — "ab to choti moti apps bhi nahi ban rahi").
   * The user asked for a to-do app. The engine globbed the workspace, saw a page whose NAME matched,
   * read three files, wrote NOTHING, and replied "Your to-do list app is **complete and ready**!" with
   * a table of ticks. Thirty minutes, thirty-one model calls, `ok: true`, zero files. The dev server
   * never came up either, so every runtime check skipped and nothing else was left to contradict it.
   *
   * A claim of delivery is checkable without a preview, without a browser and without a model call:
   * count what was written. This is the cheapest honest check in the engine and it is the one that
   * was missing.
   */
  filesWritten?: number;
  /**
   * Did a deploy really SUCCEED on this turn (a deploy tool call that returned, not one that threw)? false = none did,
   * undefined = the caller cannot tell (silence is never an accusation). Master audit 2026-11-25, Part N: "claiming a
   * deployment succeeded without checking deployment status" — the summary could say "your app is live" on a turn where
   * nothing was published.
   */
  deployedThisTurn?: boolean;
  /**
   * Did a GitHub push / PR really happen on this turn through a tool that returned? The build agent has no GitHub tool
   * (pushing is the user's own button, /api/agentv3/github/push-app), so this is false on every build turn today; if a
   * GitHub tool is ever added, the route's toolWasUsed('github') answers it truthfully with no change here.
   */
  githubPushedThisTurn?: boolean;
  /** Did the USER ask for an app to be built or changed on this turn? (Not: "explain this code".) */
  buildWasRequested?: boolean;
  /**
   * The real browser opened the app and it carried no styling — raw HTML (renderStyle.ts, 2026-09-28).
   * `true` only on a measured unstyled verdict; omitted or `false` means nothing is contradicted.
   */
  renderUnstyled?: boolean;
  /**
   * The user's own request, when the caller has it — read only by the `user-attributed` check. Omitted
   * ⇒ that check never runs (silence is never an accusation).
   */
  userRequest?: string;
  /**
   * How many source files (code + stylesheets) the app is made of — for the `one-file` check. Omitted ⇒
   * that check never runs. 🔴 Autopsy dfd24058 (2026-10-01): "Everything lives in one HTML file, no
   * routing" about a sixteen-file React project — and the summary then told the user to open
   * `dist/index.html` directly, which for a Vite build with absolute asset paths shows a blank page.
   */
  appSourceFiles?: number;
  /**
   * Did the user's request ask for LIVE data (`scriptRequest.ts` → `liveDataRequested`)? Read only by the
   * `live-data-claimed` check; omitted ⇒ that check never runs. 🔴 Autopsy 241215d1 (Q-274): a paper-trading
   * app asked for live `yfinance` prices, shipped a simulated feed, and was described as working end to end.
   */
  liveDataRequested?: boolean;
  /**
   * Does the app put uploaded files, as text, into a store that holds about 5 MB for the whole app
   * (`browserFileStore.ts` → `appKeepsUploadsInSmallStore`)? Read only by the `uploads-in-small-store` check;
   * omitted ⇒ that check never runs. 🔴 Autopsy 68f0a486 (Q-542): a school app kept videos and PDFs as data
   * URLs in localStorage and was described as having "drag-and-drop uploads" that work.
   */
  uploadsInSmallStore?: boolean;
  /**
   * THE MAP, measured (worldTurn.worldClaimFacts — Q-3305, failedbr #2494 / #2495). "World ko 50x bada kiya (707 km × 707 km),
   * 12 regions add kiye" over a turn whose map file was put back exactly as it began; "All conditions met" over a request for
   * a 40 km × 40 km map that was never set. Omitted ⇒ the game has no map file, nothing judged.
   */
  world?: WorldFacts;
}

/** The open-world map at the start and the end of the turn (src/game/world.ts). */
export interface WorldFacts {
  regionsBefore: number;
  regionsAfter: number;
  /** Places, lands and tiles whose id is new this turn. */
  added: number;
  sizeKmBefore: number | null;
  sizeKmAfter: number | null;
  spreadKmBefore: number | null;
  spreadKmAfter: number | null;
  /** The map size the user's request named, if any. */
  askedKm: number | null;
}

/** "Everything lives in one HTML file", "a single HTML file" — never "single-page app", which is true. */
const ONE_FILE_CLAIMED = /\b(?:in|lives\s+in|is|as|inside)\s+(?:just\s+|only\s+)?(?:one|a\s+single|single)\s+(?:html\s+|index\.html\s+)?file\b|\bsingle[\s-](?:html\s+)?file\s+app\b/i;

export type ClaimKind = 'functionality-unverified' | 'persistence-unverified' | 'sandbox-preview-link' | 'feature-claimed-but-demo' | 'live-data-claimed' | 'one-file' | 'console-clean' | 'console-clean-but-errors' | 'typecheck-clean' | 'screenshot-seen' | 'preview-renders' | 'ui-described' | 'app-delivered' | 'design-claimed' | 'user-attributed' | 'uploads-in-small-store' | 'size-unmeasured' | 'size-contradicted' | 'kit-feature-claimed' | 'game-claimed-playable' | 'restart-claimed' | 'feature-claimed-but-empty' | 'ai-working-but-simulated' | 'world-size-claimed' | 'region-count-claimed' | 'world-size-ignored' | 'visual-fix-unseen' | 'deploy-claimed' | 'github-claimed' | 'build-clean-but-failed';

/**
 * "the exact versions you specified" — a PLATFORM requirement credited to the user (autopsy 33812996).
 * The phone-plugin brief pins versions and already says, in words, *"never tell the user they asked for
 * versions"* (autopsy e7baf61d); the model said it anyway: *"uses the exact Capacitor plugin versions you
 * specified"*. A prompt instruction the model can ignore is not a fix, so the claim is checked.
 */
const VERSIONS_ATTRIBUTED_TO_USER = /\bversions?\s+(?:that\s+)?you\s+(?:specified|asked\s+for|requested|gave|mentioned|wanted|provided)\b|\byour\s+(?:specified|requested)\s+versions?\b/i;
/** A version number the user could have written: 7.6.9, v5, 18.3.1, @7.5.0. */
const A_VERSION_NUMBER = /(?:^|[\s@v^~=])\d+\.\d+(?:\.\d+)?\b|\bv\d+\b/i;

/**
 * A capability of the DESIGN KIT, sold as a feature of the app (autopsy db07e0af). The summary of a todo app read
 * "the design kit from the scaffold (buttons, fields, empty states, skeleton loading)" — the kit has a skeleton
 * recipe; the app used none, and had nothing to load. Each entry: the words a summary uses, and the trace any real
 * use leaves in the app's own source (the kit's class, or the word itself). Narrow on purpose: only kit recipes a
 * summary can name without the app having them.
 */
const KIT_FEATURE_CLAIMS: ReadonlyArray<{ claim: RegExp; used: RegExp; label: string }> = [
  { claim: /\bskeleton(?:s|\s+(?:loading|loaders?|screens?|states?))?\b/i, used: /skeleton/i, label: 'skeleton loading' },
  { claim: /\btoasts?(?:\s+(?:notifications?|messages?))?\b/i, used: /toast/i, label: 'toast notifications' },
];

/** The feature word a summary uses for each fake kind, and what the app really has. */
const FAKE_FEATURE_CLAIMS: Record<string, { feature: RegExp; label: string; measured: string }> = {
  login: { feature: /\b(?:log[\s-]?in|sign[\s-]?in|sign[\s-]?up|authentication|auth)\b/i, label: 'login / sign-in', measured: 'the login checks a password written into the app itself' },
  'oauth-button': { feature: /\b(?:google|apple|facebook|github)\s+(?:log[\s-]?in|sign[\s-]?in|sign[\s-]?up)\b|\b(?:log[\s-]?in|sign[\s-]?in|sign[\s-]?up|continue)\s+with\s+(?:google|apple|facebook|github)\b|\bo-?auth\b|\bsocial\s+(?:log[\s-]?in|sign[\s-]?in)\b/i, label: 'Google / Apple sign-in', measured: 'the "Continue with Google / Apple" control has no sign-in provider behind it' },
  payment: { feature: /\b(?:payments?|checkout|razorpay|cashfree|stripe|upi)\b/i, label: 'payment', measured: 'the payment marks itself paid without any gateway or UPI link in the app' },
  otp: { feature: /\botp\b|\bone[\s-]time\s+(?:password|code)\b|\bphone\s+verification\b/i, label: 'OTP verification', measured: 'the OTP is generated or checked by the page itself, with nothing that sends one' },
  email: { feature: /\be-?mails?\b|\bnewsletter\b|\bcontact\s+form\b/i, label: 'email sending', measured: 'the app says "email sent" but has no way to send one' },
  sms: { feature: /\bsms\b|\btext\s+messages?\b/i, label: 'SMS sending', measured: 'the app says "SMS sent" but has no way to send one' },
  upload: { feature: /\b(?:cloud\s+)?uploads?\b|\bcloud\s+(?:storage|sync|backup)\b/i, label: 'cloud upload', measured: 'the app says a file reached the cloud or server, but has no storage to send it to' },
};
/** A line that calls the feature done: "works", "implemented", "integrated", "✅ …", "ready", "complete". */
const FEATURE_DONE = /✅|\b(?:works?|working|implemented|integrated|added|ready|complete[d]?|done|functional|enabled|live|secure|real)\b/i;
/** The same line already says it is not real — no contradiction to correct. */
/** Q-3205: AI replies named as working on a line that also says they are simulated. */
const AI_REPLIES = /\b(?:AI|assistant|chat\s*bot|chatbot|bot)\b[^\n]{0,40}\b(?:repl(?:y|ies)|responses?|answers?|chat)\b|\b(?:AI|smart)[\s-]+(?:powered\s+)?(?:repl(?:y|ies)|responses?|answers?|assistant|chat)\b/i;
const AI_WORKING = /✅|\b(?:working|works|real|live|intelligent|fully\s+functional)\b/i;
const AI_SIMULATED = /\b(?:simulat\w*|scripted|canned|pre[\s-]?written|mock(?:ed)?|fake)\b/i;
/** The same line already says the part is empty or left for later. */
const ADMITS_EMPTY = /\b(?:stub(?:bed)?|empty|todo|later|not\s+(?:built|implemented|done)|pending|removed)\b/i;
const ADMITS_DEMO = /\b(?:demo|sample|mock|placeholder|simulated|not\s+real|not\s+yet|coming\s+soon|needs?\s+(?:a\s+)?key|add\s+(?:your|a)\s+key|until\s+you)\b/i;

/**
 * Sentences that state a SIZE for the app on a phone (Q-248). Each one is narrow on purpose: a dimension
 * beside a tap word, a tap target with a pixel size, or "fits" a phone/mobile screen.
 */
const SIZE_CLAIMED: readonly RegExp[] = [
  /\b\d{2}\s*(?:×|x|by)\s*\d{2}\s*(?:px|dp|pt)?\b[^\n]{0,40}\b(?:tap|touch|thumb|button|target|hit area)/i,
  /\b(?:tap|touch|thumb|button|hit)[^\n]{0,40}\b\d{2}\s*(?:×|x|by)\s*\d{2}\b/i,
  /\b(?:tap|touch)[ -]targets?\b[^\n]{0,30}\b\d{2}\s*(?:px|dp|pt)\b/i,
  /\b\d{2}\s*(?:px|dp|pt)\b[^\n]{0,30}\b(?:tap|touch)[ -]targets?\b/i,
  /\bfits?\b[^\n]{0,20}\b(?:on\s+)?(?:a|any|every|all)?\s*(?:phone|mobile)(?:\s+screens?)?\b/i,
];

/**
 * 👁️ A COMPLAINT ABOUT WHAT THE USER SEES, ANSWERED WITHOUT LOOKING (failedbr #2495, 2026-11-22). The user wrote "aapne asmaan
 * kala kar diya hai, isko natural karo" — the sky had turned black. The builder read lighting.ts and atmosphere.ts (files the
 * open world does not even draw its sky with), declared "no fix required — it's already correct", took no screenshot, and the
 * summary said "✅ Sky ko natural banaya". The cause was real and in the kit (the Athree sky was written to the screen raw).
 * Code says what SHOULD be on screen; only a picture says what IS. So: the request names a thing on screen together with how
 * it looks wrong, no screenshot was taken this turn, and a summary line names that same thing as done or as already right.
 * Narrow on purpose — both halves (a visible SUBJECT and a LOOK) must be in the request, and the same subject in the line.
 */
const VISUAL_SUBJECTS: ReadonlyArray<{ re: RegExp; label: string }> = [
  { re: /\b(?:sky|aa?sm[aā]a?n|asman|aakash|akash)\b|आसमान|आकाश/i, label: 'the sky' },
  { re: /\bbackground\b|\bbg\b/i, label: 'the background' },
  { re: /\b(?:colou?rs?|rang)\b|रंग/i, label: 'the colours' },
  { re: /\b(?:lighting|lights?|roshni|shadows?)\b|रोशनी/i, label: 'the lighting' },
  { re: /\b(?:text|font|letters?)\b/i, label: 'the text' },
  { re: /\b(?:screen|display|picture|image|images|logo|icons?)\b/i, label: 'the screen' },
  { re: /\b(?:water|paani|pani|grass|ghas|ghaas|ground|zameen|road|sadak)\b/i, label: 'the ground and scenery' },
];
/** A LOOK that is a complaint, not a wish: a colour request ("make it blue") is not here, and neither is "realistic". */
const VISUAL_LOOK = /\b(?:black|kaa?la|kaali|white|safed|dark|andhera|dim|faded|blurr?y|blur|invisible|transparent|grey|gray|ugly|weird|ajeeb|wrong|broken|ghalat|galat|missing|gayab|blank|empty|khali)\b|dikh(?:ta|ti|te)?\s+nahi|not\s+(?:showing|visible)|काला|अंधेरा/i;
/** The line calls it fixed, done — or already correct, which is the same claim made without a change. */
const VISUAL_DONE = /✅|\b(?:fixed|fix\s+kiya|theek|thik|sahi|natural|banaya|bana\s+diya|changed|updated|corrected|resolved|verified|already\s+(?:correct|fine|right|ok|good|natural)|no\s+(?:fix|change)s?\s+(?:required|needed))\b/i;
const VISUAL_NOT_CHANGED = /\balready\b|\bpehle\s+se\b|\bno\s+(?:fix|change)s?\s+(?:required|needed)\b|\bverify\s+kiya\b|\bverified\b/i;

export interface ClaimContradiction {
  kind: ClaimKind;
  /** What the summary asserted, in its own words where possible. */
  claimed: string;
  /** What we actually measured. */
  measured: string;
}

/**
 * Phrases that assert a clean console. Deliberately narrow — a mention of errors is not a claim.
 *
 * Hinglish included for the same reason as APP_DELIVERED and PREVIEW_RENDERS: the engine mirrors the
 * user's language, so a guard that only reads English is off for whoever typed Hindi. Note the shape
 * is INVERTED here — this claim IS a negation ("koi error nahi"), so unlike the preview patterns the
 * "nahi" is the thing being matched rather than the thing being excluded.
 */
/**
 * 🔴 ONE ADJECTIVE DEFEATED THIS ENTIRE CHECK (build 7bc15e40, 2026-09-13, a real user).
 *
 * The summary said **"No runtime errors in the browser console"** while the platform's own record
 * said `RUNTIME_UNCHECKED` — the console was never captured. The claim sailed through, because every
 * pattern below spelled out an exact word sequence: `no errors in the console` matched,
 * `no RUNTIME errors in the console` did not. One inserted word.
 *
 * That is a bug in the CLASS, not in a missing phrase — a model writes naturally, so "no runtime
 * errors", "zero JavaScript errors", "no uncaught errors in the console" are all the same claim. So
 * the negation and the noun are now allowed a short run of filler words between them, in BOTH
 * orders (errors-then-console and console-then-errors), instead of adding one more literal spelling
 * each time a summary phrases it a new way.
 *
 * The filler run is bounded (≤ 3 words, and the two halves must sit in the same sentence) so it
 * cannot reach across into an unrelated clause and invent a claim nobody made.
 */
const CONSOLE_CLEAN = new RegExp([
  // "no console errors", "no browser console errors", "zero remaining console errors"
  /\b(?:no|zero|without any|free of)\s+(?:[\w-]+\s+){0,3}?console\s+errors?\b/,
  // "No runtime errors in the browser console", "zero JavaScript errors in the console"
  /\b(?:no|zero|without any|free of)\s+(?:[\w-]+\s+){0,3}?errors?\b[^.!\n]{0,40}?\bconsole\b/,
  // "console is clean" moved to CONSOLE_CLEAN_STATED (Q-3760): unguarded, it read "once the console is clean" as a boast.
  /\bno errors? in the (browser )?console\b/,
  // Hinglish: "console me koi error nahi", "koi console error nahi hai", "console bilkul saaf hai"
  /(?<![\w\u0900-\u097F])(?:console|कंसोल)(?![\w\u0900-\u097F])[^.!\n]{0,30}?(?<![\w\u0900-\u097F])(?:koi\s+)?(?:error|errors|गलती)(?![\w\u0900-\u097F])[^.!\n]{0,15}?(?<![\w\u0900-\u097F])(?:nahi|nahin|नहीं)(?![\w\u0900-\u097F])/,
  /\bkoi\s+(?:console\s+)?error\s+nahi\b/,
  /(?<![\w\u0900-\u097F])(?:console|कंसोल)(?![\w\u0900-\u097F])[^.!\n]{0,20}?(?<![\w\u0900-\u097F])(?:saaf|साफ)(?![\w\u0900-\u097F])/,
].map((r) => r.source).join('|'), 'i');

/**
 * 🔴 THE SAME STATE, SAID THE OTHER WAY ROUND, WAS NOT A CLAIM (Q-3760, found fixing build report #2566).
 *
 * #2566's reply ended **"The clean console confirms it."** Every console pattern above is NOUN-FIRST — "console is
 * clean", "no errors in the console" — so the ADJECTIVE-FIRST form of the very same assertion passed unread. It is
 * a CLASS, not a missing phrase: each "this is in a good state" claim below (console, typecheck, build, preview)
 * can be said as a predicate ("the build is green") or as an attribute ("a green build"), and each pattern listed
 * only one order. `tests/aStateClaimIsReadInBothWordOrders.test.ts` holds a census of both orders per claim, and
 * fails the day a new `*_CLEAN` claim pattern lands without one.
 *
 * WHY THESE ARE GUARDED AND THE OLDER FORMS ARE NOT. The older forms are themselves negations ("no errors"), so a
 * negation cannot hide inside them. "A clean console" and "the console was clean" can be negated, conditioned or
 * asked about — "I could not confirm a clean console", "once the console is clean", "is the console clean?" — and
 * correcting an honest sentence as if it were a boast is the one thing this auditor must never do. So these forms
 * count only when the clause that holds them asserts them (`statedPlainly`).
 */
const STATE_GOOD_ADVERB = String.raw`(?:(?:completely|totally|fully|perfectly|entirely|still|now|also|100%)\s+)?`;
const CONSOLE_CLEAN_STATED: readonly RegExp[] = [
  // "the clean console", "a clean browser console", "an error-free console", "an empty JS console"
  /\b(?:clean|empty|error[\s-]?free|spotless|silent)\s+(?:[\w-]+\s+){0,2}?console\b(?!\s+errors?\b)/i,
  // "the console was clean", "the console stayed empty", "console output came back clean", "console is clear"
  new RegExp(String.raw`\bconsole\s+(?:output\s+|logs?\s+)?(?:is|was|stayed|stays|remained|remains|came\s+back|comes\s+back|looks?|looked|showed\s+up)\s+${STATE_GOOD_ADVERB}(?:clean|empty|clear|error[\s-]?free|spotless|silent)\b`, 'i'),
  // "the console showed no errors", "console reported zero errors", "the console had no runtime errors"
  /\bconsole\s+(?:shows?|showed|reports?|reported|logs?|logged|has|had|contains?|contained|returned|threw)\s+(?:no|zero)\s+(?:[\w-]+\s+){0,2}?errors?\b/i,
];
const TYPECHECK_CLEAN_STATED: readonly RegExp[] = [
  // "a clean typecheck", "a passing tsc run", "a successful TypeScript check", "an error-free type-check"
  /\b(?:clean|passing|successful|green|error[\s-]?free)\s+(?:[\w-]+\s+){0,1}?(?:type[\s-]?checks?|tsc|typescript\s+(?:checks?|compiles?|compilation|builds?))\b/i,
];
const BUILD_CLEAN_STATED: readonly RegExp[] = [
  // "a clean build", "a green production build", "a successful prod build", "an error-free build"
  /\b(?:clean|green|successful|passing|error[\s-]?free)\s+(?:production\s+|prod\s+|game\s+|app\s+)?builds?\b/i,
];
const PREVIEW_RENDERS_STATED: readonly RegExp[] = [
  // "a working preview", "the rendering live preview" — never "live preview" alone: that is the product's own name.
  /\b(?:working|rendering|functioning)\s+(?:live\s+)?preview\b/i,
];

/** Words that make the rest of a clause NOT an assertion: a negation, a condition, a question, an intention. */
const NOT_ASSERTED_BEFORE = /\b(?:not|never|no|cannot|can't|couldn't|didn't|wasn't|isn't|weren't|won't|unable|without|unverified|unconfirmed|if|unless|whether|once|until|before|ensure|make\s+sure|check|verify|confirm\s+that|should|would|will|could|might|may|need|needs|want|nahi|nahin)\b|n't\b/i;

/** …and a negation later in the same clause ("a clean typecheck is NOT confirmed yet") unsays it too. */
const NEGATED_AFTER = /\b(?:not|never|cannot|unable|unverified|unconfirmed|nahi|nahin)\b|n't\b/i;

/**
 * Does `text` ASSERT one of `forms`? Each clause is read on its own (a sentence, then split at a comma, semicolon,
 * colon, dash, or "and / but / while / so"), a clause that is a question is skipped, and a match only counts when nothing before it in the same
 * clause negates, conditions or postpones it, and nothing after it in the clause negates it.
 */
export function statedPlainly(text: string, forms: readonly RegExp[]): boolean {
  for (const sentence of String(text ?? '').split(/(?<=[.!?])\s+|\n+/)) {
    if (/\?\s*["')\]*_]*\s*$/.test(sentence)) continue;
    for (const clause of sentence.split(/[,;:]|\s[—–-]\s|\s(?:and|but|while|so)\s/i)) {
      for (const re of forms) {
        const m = re.exec(clause);
        if (m && !NOT_ASSERTED_BEFORE.test(clause.slice(0, m.index)) && !NEGATED_AFTER.test(clause.slice(m.index + m[0].length))) return true;
      }
    }
  }
  return false;
}

/** The whole "the console is clean" claim, in both word orders. */
export function consoleCleanClaimed(text: string): boolean {
  return CONSOLE_CLEAN.test(text) || statedPlainly(text, CONSOLE_CLEAN_STATED);
}
export function typecheckCleanClaimed(text: string): boolean {
  return TYPECHECK_CLEAN.test(text) || statedPlainly(text, TYPECHECK_CLEAN_STATED);
}
export function buildCleanClaimed(text: string): boolean {
  return BUILD_CLEAN.test(text) || statedPlainly(text, BUILD_CLEAN_STATED);
}
export function previewRendersClaimed(text: string): boolean {
  return PREVIEW_RENDERS.test(text) || statedPlainly(text, PREVIEW_RENDERS_STATED);
}

/**
 * A claim that the project COMPILES — the same shape of promise as a clean console, and just as
 * checkable against whether the check was ever run. Deliberately requires a PASS word beside the
 * typecheck word, so "the typecheck is still failing" and "run a typecheck" are not claims.
 */
const TYPECHECK_CLEAN = new RegExp([
  /\b(?:type[\s-]?check(?:s|ing|ed)?|tsc|typescript)\b[^.!\n]{0,40}?\b(?:passes?|passed|passing|clean|cleanly|succeeds?|succeeded|no errors?)\b/,
  // "no type errors", and (build report #2619) "compiles with no TypeScript errors" / "zero compile errors"
  /\b(?:no|zero)\s+(?:[\w-]+\s+){0,3}?(?:type|typescript|tsc|compile|compiler|compilation)\s+errors?\b/,
  /\b(?:compiles?|compiled)\s+(?:cleanly|successfully|without\s+(?:[\w-]+\s+){0,2}?errors?)\b/,
].map((r) => r.source).join('|'), 'i');

/**
 * "The build is clean" in the words a builder uses — English and Hinglish (build report #2526: "game build clean hai").
 * Read beside TYPECHECK_CLEAN: either one stated over a FAILED production build is a contradiction.
 */
const BUILD_CLEAN = new RegExp([
  /\b(?:production\s+|prod\s+|game\s+|app\s+|the\s+)?build\s+(?:is\s+|ab\s+|bhi\s+)?(?:clean|saaf|green|passes|passed|passing|succeeds?|succeeded|successful|ok|theek|thik|sahi)\b/,
  /\b(?:builds?|built)\s+(?:cleanly|successfully|without\s+(?:any\s+)?errors?)\b/,
  /\b(?:no|zero|koi)\s+(?:typescript\s+|ts\s+|build\s+|type\s+)?errors?\s+(?:left|nahi|nahin|bacha|baaki|remain\w*)\b/,
  /\b(?:typescript|ts|type)\s+errors?\s+(?:bhi\s+)?(?:theek|thik|fix)\s+(?:kar|kiye|kiya|ho)\w*/,
].map((r) => r.source).join('|'), 'i');

/**
 * Phrases that assert we looked at a screenshot.
 *
 * The Devanagari spelling was already here; the LATIN Hinglish forms were not, which is the way most
 * Hindi-speaking users actually type. "screenshot dekha", "screenshot me dikh raha hai" are the same
 * claim as "the screenshot confirms" and were passing straight through.
 */
const SCREENSHOT_SEEN = new RegExp([
  /\b(screenshot|screen shot)\b[^.]{0,40}\b(shows?|confirms?|verif|proves?)\b/,
  /\bverified[^.]{0,30}\bscreenshot\b/,
  /(?<![\w\u0900-\u097F])स्क्रीनशॉट(?![\w\u0900-\u097F])/,
  // Hinglish: "screenshot dekha", "screenshot me dikh raha hai", "screenshot se confirm hua"
  /\bscreenshot\b[^.!\n]{0,30}?\b(?:dekh[aiy]|dikh\s*rah[aiy]|dikha|confirm)\b/,
].map((r) => r.source).join('|'), 'i');
/**
 * Phrases that assert the live preview renders.
 *
 * ⚠️ THIS GUARD WAS SILENTLY OFF FOR HALF OUR USERS (found 2026-08-24). It was English-only, while
 * APP_DELIVERED two patterns below already carries Hindi/Hinglish with the reason written beside it:
 * "the engine mirrors the user's language, so the same lie arrives in whichever one they typed." The
 * same argument applies here and had simply not been made twice.
 *
 * It matters because of what the admin actually received (transcript 2026-08-12): "App tayyar hai! 🎉
 * App live hai: <link>" — and the link showed a Closed Port Error. That one happened to slip through
 * on `app live`, which the English pattern matches by accident; "app chal rahi hai", "preview chal
 * raha hai" and "sab kaam kar raha hai" did not match at all. An honesty guard that depends on which
 * language the user happened to type in is not a guard.
 *
 * Still deliberately narrow. It matches an ASSERTION that the thing is up, never a mention of it —
 * "preview khul jayega", "preview dekho", and a next step are all untouched.
 *
 * ONE KNOWN IMPRECISION, stated rather than hidden: the ORIGINAL English alternative still fires on
 * "preview live" inside a Hinglish sentence like "Kya preview live hai?" or "preview live karne ki
 * koshish kar raha hoon". Left alone deliberately — the consequence is benign (the note appended says
 * "no browser check confirmed the preview rendering", which is TRUE on any run that reaches here), and
 * tightening a pattern 33 passing tests depend on would risk a real regression to remove a redundancy.
 * The case that actually mattered — a NEGATION being "corrected" as though it were a boast — is closed.
 */
const PREVIEW_RENDERS = new RegExp([
  /\b(preview|app)\s+(is\s+)?(now\s+)?(live|working|renders?|rendering)\b/,
  /\blive preview (is )?(working|up)\b/,
  // Hinglish: "app chal rahi hai", "preview chal raha hai", "app sahi chal raha hai"
  /(?<![\w\u0900-\u097F])(?:preview|app|ऐप)(?![\w\u0900-\u097F])[^.!\n]{0,30}?(?<![\w\u0900-\u097F])(?:chal rah[aiy]|chal gay[ai]|chalu ho gay[ai]|चल रह[ाी] है)(?![\w\u0900-\u097F])/,
  // Hinglish: "preview kaam kar raha hai", "sab kaam kar raha hai"
  /(?<![\w\u0900-\u097F])(?:kaam kar rah[aiy]|काम कर रह[ाी] है)(?![\w\u0900-\u097F])/,
  // Hinglish: "app live ho gaya", "preview live hai" — the shape the admin's own report carried.
  //
  // ADJACENT ON PURPOSE, not a 20-character window. The loose version matched three sentences that
  // are the OPPOSITE of a claim, and each would have had the platform "correct" an honest summary:
  //   "Preview abhi live NAHI hai"          — a negation, i.e. exactly what honesty sounds like
  //   "Main preview live KARNE ki koshish"  — an intention, not an assertion
  //   "Kya preview live hai?"               — a question
  // Requiring `live` to sit directly on its verb kills the first two (a negation or a verb always
  // comes between), and the lookahead kills the third. Same discipline as APP_DELIVERED's note that
  // an intention is never a claim.
  /(?<![\w\u0900-\u097F])(?:live|लाइव)\s+(?:ho\s+gay[ai]|hai|है)(?![\w\u0900-\u097F])(?!\s*[?？])/,
].map((r) => r.source).join('|'), 'i');

/**
 * Phrases that assert the REQUESTED APP HAS BEEN DELIVERED.
 *
 * Two shapes, both taken from the real summary. "Your to-do list app is **complete and ready**" is the
 * confident delivery claim; "The app is already built with all the requested features" is the more
 * dangerous one, because it also explains away the absence of work. Hindi/Hinglish is included because
 * the engine mirrors the user's language, so the same lie arrives in whichever one they typed.
 *
 * Deliberately NOT matched: "I'll build", "let me build", "building" — an intention is not a claim.
 * Nor is a plan, a next-step list, or a question. The zero-file condition does most of the work here;
 * these patterns only decide whether the reply CLAIMED anything at all.
 */
const APP_DELIVERED = new RegExp([
  // "your … app is complete and ready" / "the app is done" / "the app is fully built"
  /\b(?:app|application|website|site|dashboard|game)\b[^.!\n]{0,60}?\b(?:is|are)\b[^.!\n]{0,30}?\b(?:complete|completed|ready|done|finished|fully built|built and ready)\b/,
  // "already built" / "already implemented" / "already has all the features"
  /\balready\b[^.!\n]{0,30}?\b(?:built|implemented|complete|created|in place|has all)\b/,
  // "all the requested features are implemented" / "everything you asked for is working"
  /\b(?:all (?:the )?(?:requested )?features?|everything (?:you )?(?:asked|requested)[^.!\n]{0,20})\b[^.!\n]{0,40}?\b(?:implemented|delivered|built|working|present|done)\b/,
  /\bfeatures?\s+delivered\b/,
  // Hindi/Hinglish: "app ban gaya", "taiyar hai", "पूरा हो गया"
  /(?<![\w\u0900-\u097F])(?:app|ऐप)(?![\w\u0900-\u097F])[^.!\n]{0,30}?(?<![\w\u0900-\u097F])(?:ban gaya|ban gayi|taiyar|तैयार|बन गया|पूरा हो गया)(?![\w\u0900-\u097F])/,
].map((r) => r.source).join('|'), 'i');

/**
 * UI labels the summary presents as things on the screen.
 *
 * Taken from markdown BOLD and from `- **Label**: value` bullets, because that is the shape a model
 * uses when it walks through a screenshot. Free prose is deliberately not mined: an ordinary sentence
 * mentioning a word is not a claim that the word was on screen.
 */
const DEPLOY_DONE = /\b(?:(?:is|are|it's|now)\s+(?:now\s+)?live|(?:has\s+been|was|got|successfully|just)\s+(?:deployed|published)|deployed\s+(?:to|at|on)\s+|published\s+(?:to|at|on)\s+|live\s+(?:at|on)\s+https?:\/\/|(?:deploy|publish|live)\s+(?:ho\s+gaya|ho\s+gayi|kar\s+diya|kar\s+di))/i;
const DEPLOY_NOT_DONE = /\b(?:not|n't|never|yet|nahi|nahin|nhi|press|tap|click|you\s+can|ready\s+to|when\s+you|once\s+you|if\s+you|to\s+make\s+it|want\s+to|would\s+you|shall\s+i|kya\s+main)\b/i;
/** Does a sentence claim the app WAS deployed / is live (not "press Publish to make it live")? PURE. */
export function deployClaimed(summary: string): boolean {
  return String(summary ?? '').split(/(?<=[.!?\n।])\s*/).some((s) => DEPLOY_DONE.test(s) && !DEPLOY_NOT_DONE.test(s));
}

const GITHUB_DONE = /\b(?:(?:pushed|committed|uploaded)\s+(?:it\s+|the\s+code\s+|your\s+code\s+|everything\s+)?(?:to|on|into)\s+(?:your\s+)?(?:github|the\s+repo|your\s+repo(?:sitory)?)|(?:opened|created|raised)\s+(?:a\s+|the\s+)?(?:pull\s+request|pr)\b|github\s+(?:par|pe)\s+(?:push|upload)\s+(?:ho\s+gaya|kar\s+diya))/i;
/** Does a sentence claim code WAS pushed to GitHub / a PR WAS opened (not "press Push to GitHub")? PURE. */
export function githubClaimed(summary: string): boolean {
  return String(summary ?? '').split(/(?<=[.!?\n।])\s*/).some((s) => GITHUB_DONE.test(s) && !DEPLOY_NOT_DONE.test(s));
}

export function describedUiLabels(summary: string): string[] {
  const out: string[] = [];
  const re = /\*\*([^*\n]{2,40})\*\*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(String(summary ?? '')))) {
    const label = m[1].replace(/[:：]\s*$/, '').trim();
    // Skip headings the model uses about ITSELF rather than about the screen.
    if (/^(what|kya|completed|fixed|done|root cause|live preview|next|verification|targeted edits)/i.test(label)) continue;
    if (!label || out.includes(label)) continue;
    out.push(label);
  }
  return out;
}

/**
 * Is this label present in the app's own source?
 *
 * THREE answers, not two. A label like "XP" is two characters — it would match half the codebase by
 * accident, so it cannot be judged either way, and counting it as PRESENT is what let the real
 * fabrication through: the un-judgeable labels padded the denominator until the invented ones looked
 * like a minority. Unjudgeable labels are excluded from both sides of the count, the same rule this
 * codebase already applies to an ungraded page and an unrun check.
 */
function labelInSource(label: string, source: string): 'present' | 'absent' | 'unknown' {
  const cleaned = label.replace(/[^A-Za-z0-9\u0900-\u097F ]+/g, ' ').trim();
  if (!cleaned) return 'unknown'; // pure punctuation/emoji — nothing to check, never accuse
  const words = cleaned.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length === 0) return 'unknown'; // too short to mean anything either way
  const lower = source.toLowerCase();
  if (words.some((w) => lower.includes(w.toLowerCase()))) return 'present';
  // 🔴 A TRANSLITERATION IS NOT A FABRICATION (autopsy "Lekhan Sahyak", 2026-09-27). The app's screens
  // were written in Hindi script and the summary named them in Latin letters — "Lekhan Shaili",
  // "Kirdaar", "Adhyay" — as Hinglish readers do. A substring test cannot see that "Kirdaar" is
  // किरदार, so the user was told eight real screens "were not on the screen". A Latin label is
  // therefore unjudgeable, never absent, in an app whose source carries an Indic script: the check
  // must be certain before it accuses.
  if (!INDIC_SCRIPT.test(cleaned) && INDIC_SCRIPT.test(source)) return 'unknown';
  return 'absent';
}

/** Any character of the Indic scripts (Devanagari through Malayalam). */
const INDIC_SCRIPT = /[\u0900-\u0DFF]/;

/**
 * How many labels must be listed before "none of them exist" is evidence rather than noise.
 *
 * Two could be a paraphrase. Four cannot: a model walking through a screen it did not look at produces
 * a whole coherent list, which is exactly the transcript's "Health / Level / XP / Location / Inventory
 * / Game Log".
 *
 * Paired with a SHARE threshold, because "not one of them exists" turned out to be unreachable: in the
 * real case the model got the app's title right and invented every line under it, so a rule demanding
 * a clean sweep would have let the actual fabrication through.
 */
export const MIN_LABELS_FOR_FABRICATION = 4;

/** A sentence claiming live data. "live prices (simulated)" is honest, so a sentence that says so is not a claim. */
const LIVE_DATA_CLAIMED = /\b(?:live|real[\s-]?time)\s+(?:nse\s+|bse\s+|stock\s+|market\s+)*(?:data|prices?|quotes?|feeds?|ticks?|market\s+data|updates?)\b/i;
const SAYS_SIMULATED = /\b(?:simulat\w*|sample|mock\w*|demo|dummy|fake|synthetic|random(?:ly)?)\b/i;
function liveDataClaim(summary: string): string | null {
  for (const sentence of summary.split(/(?<=[.!?])\s+|\n+/)) {
    if (LIVE_DATA_CLAIMED.test(sentence) && !SAYS_SIMULATED.test(sentence)) return sentence.trim();
  }
  return null;
}
/** Code that generates a price/data feed itself. */
const SIMULATED_FEED = /\bsimulat\w*|\bmock_?(?:price|feed|data|tick|quote)\w*|random[_\s-]?walk|random\.gauss\(|np\.random\.normal\(|random\.uniform\(/i;
/** Code that reaches a real market-data source. */
const REAL_FEED = /\byfinance\b|\bjugaad\b|\bnsepy\b|alphavantage|alpha_vantage|finnhub|polygon\.io|twelvedata|query[12]\.finance\.yahoo|nseindia\.com|kiteconnect|upstox/i;

/** Check the model's summary against what the platform actually measured. Pure. */
/**
 * Phrases that assert the app LOOKS designed. Narrow on purpose: "responsive" or "clean code" is not a
 * claim about looks; "beautiful", "polished", "professionally designed", "modern UI", and the Hinglish
 * "sundar"/"khubsurat" are. Checked only when the browser measured the page as unstyled.
 */
const DESIGN_CLAIMED = new RegExp([
  /\b(beautiful(ly)?|polished|sleek|elegant|stunning|gorgeous)\b[^.!\n]{0,40}\b(design|designed|ui|interface|look|looking|styled?|styling|theme|layout)\b/,
  /\b(professional(ly)?|modern|premium)[- ](designed|design|ui|interface|look|styling)\b/,
  /\b(fully|nicely|carefully|well)[- ]styled\b/,
  /(?<![\w\u0900-\u097F])(sundar|khubsurat|खूबसूरत|सुंदर)(?![\w\u0900-\u097F])/,
].map((r) => r.source).join('|'), 'i');

const GAME_NAMED = /\b(game|simulator|simulation|playable|gameplay)\b/i;
const GAME_WORKS_CLAIMED = /\b(complete and working|working (properly|perfectly|well|great|correctly)|works (properly|perfectly|well|great|correctly)|is (fully )?playable|fully playable|ready to play|fully functional|is working)\b/i;
// BR1955's exact summary said all requested features / Milestone 1 Complete, not 'fully playable'.
// Only an affirmative delivery claim on a line naming the game; plans/negations are not verdicts.
const GAME_DELIVERED_CLAIM = /(?:\b(?:built|created|implemented|delivered)\b[^.!?\n]{0,160}\ball (?:the )?requested features\b|\bmilestone\s+\d+\s+complete\b)/i;
// AUTOPSY 57604006 (2026-11-17): two builds in a row told the user a game was working while the playtest had
// played it and found every control ignored (release gate RED). Build 1712adfa: "Everything is verified working.
// Your battle royale game is fully healthy", "you can play it right now", "100/100, fully shippable", "There was
// nothing left broken". Build 969740df: "Battle royale game ab end-to-end kaam kar raha hai". Not one of those was
// in the vocabulary above, so CLAIM_UNSUPPORTED never fired. The class is the vocabulary, so it is widened here —
// English and the Hinglish the builder writes — and a WHOLE-APP verdict counts when the game was played and FAILED,
// because then the app is the game. Precision is kept: the game line must still name the game, and a negated line
// is never a verdict.
const GAME_WORKS_CLAIMED_MORE = /\b(verified working|fully healthy|healthy and working|renders correctly|you can play it|play it right now|kaam kar raha hai|kaam karta hai|chal raha hai|khel sakte ho)\b/i;
const APP_VERDICT_CLAIMED = /\b(fully shippable|ready to ship|no bugs left|nothing left (?:broken|to fix)|everything is verified(?: working)?|everything is working)\b/i;
// "It's now restarted", "I restarted the dev server", "the server had gone stale" — a restart, or the outage it fixed.
const RESTART_CLAIMED = /\b(?:(?:it'?s|it is|is) now restarted|(?:i )?(?:restarted|relaunched|rebooted) (?:the |your )?(?:dev |development |preview )?(?:server|preview)|(?:server|preview) had gone stale)\b/i;
const GAME_DELIVERY_NOT_ASSERTED = /\b(?:not|never|cannot|can't|isn't|is not|wasn't|doesn't|does not|will|would|could|should|plan(?:ning)?|when|if|until|before|once)\b/i;


export function auditSummaryClaims(summary: string, facts: MeasuredFacts): ClaimContradiction[] {
  const text = String(summary ?? '');
  if (!text.trim()) return [];
  const out: ClaimContradiction[] = [];

  // BR1951: localhost inside the sandbox is not a preview address on the user's computer.
  // Only announcements of a LIVE preview, never ordinary local-development instructions.
  if (/\blive\s+preview[^\n]{0,120}https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?=[:/\s]|$)/i.test(text)) {
    out.push({ kind: 'sandbox-preview-link', claimed: 'a live preview at a localhost address',
      measured: 'that address belongs to the build sandbox, not your computer — open the Preview tab to use the published app' });
  }

  // A FEATURE SOLD AS WORKING THAT ONLY PRETENDS (admin 2026-10-04, NO FAKE BUTTON). The app's own code
  // was read by shape: a login whose password is written into it, a "Continue with Google" with nothing
  // behind it, a payment that marks itself paid… A sentence in the summary that calls that feature done,
  // working or integrated — without itself saying demo / sample / not real — is contradicted by the app.
  for (const fake of facts.fakeFeatures ?? []) {
    const spec = FAKE_FEATURE_CLAIMS[fake];
    if (!spec) continue;
    const line = text.split(/\n+/).find((l) => spec.feature.test(l) && FEATURE_DONE.test(l) && !ADMITS_DEMO.test(l));
    if (!line) continue;
    out.push({
      kind: 'feature-claimed-but-demo',
      claimed: `that ${spec.label} works`,
      measured: fake === 'login' && facts.fakeFeatureEvidence?.some((f) => f.kind === fake && f.evidence === 'local-login-path')
        ? `${spec.measured} — this local sign-in handler creates demo state and needs real authentication wiring; adding keys alone does not connect it`
        : fake === 'upload' && facts.fakeFeatureEvidence?.some((f) => f.kind === fake && f.evidence === 'local-upload-path')
          ? 'this upload handler only displays local demo success and needs real upload wiring with a confirmed result; adding keys alone does not connect it'
        : `${spec.measured} — it is a demo until the real provider's key is added (the red line on the app's screen says which)`,
    });
  }

  // "WORKING AI replies — simulated responses that feel helpful" (failedbr #728, Q-3205): the line admits the replies are
  // simulated and still sells them as working AI. A reader keeps the headline, so the platform says it plainly.
  {
    const line = text.split(/\n+/).find((l) => AI_REPLIES.test(l) && AI_WORKING.test(l) && AI_SIMULATED.test(l));
    if (line) out.push({
      kind: 'ai-working-but-simulated',
      claimed: 'that the app has working AI replies',
      measured: 'the same sentence says the replies are simulated — no AI is connected, so every reply is text written into the app',
    });
  }

  // A FEATURE NAMED AS DELIVERED THAT IS AN EMPTY STUB (failedbr #745, Q-3204): "profile pages with follow/unfollow"
  // about `function ProfilePage() { return null; }`. One correction per stub, from the first line that names it.
  for (const hollow of facts.hollowFeatures ?? []) {
    const words = hollow.words.filter((w) => w.length >= 4);
    if (!words.length) continue;
    const named = new RegExp(`\\b(?:${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'i');
    const line = text.split(/\n+/).find((l) => named.test(l) && !ADMITS_DEMO.test(l) && !ADMITS_EMPTY.test(l));
    if (!line) continue;
    out.push({
      kind: 'feature-claimed-but-empty',
      claimed: `that ${words.join(' ')} is part of the app`,
      measured: `${hollow.name} is an empty stub in the code — it renders nothing (or returns nothing), so that feature is not built yet`,
    });
  }

  // "A beautiful, polished UI" about a page the browser painted with the UA stylesheet alone (admin
  // 2026-09-28, the unstyled "secret calculator" that was "verified ✓").
  if (facts.renderUnstyled === true && DESIGN_CLAIMED.test(text)) {
    out.push({
      kind: 'design-claimed',
      claimed: 'that the app is styled and looks designed',
      measured: 'when the app was opened in a real browser, none of its own styling had reached the page — it rendered as plain HTML',
    });
  }

  if (!facts.consoleCaptured && consoleCleanClaimed(text)) {
    out.push({
      kind: 'console-clean',
      claimed: 'that there are no console errors',
      measured: 'the browser console could not be captured on this run, so it was never checked',
    });
  } else if (facts.consoleCaptured && (facts.consoleErrorsFound ?? 0) > 0 && consoleCleanClaimed(text)) {
    // ⚠️ `else if`, NOT a second `if`: the two are mutually exclusive by construction (the first needs
    // the console unread, this one needs it read), and chaining them says so rather than relying on a
    // reader to notice. One claim must never produce two contradictions in the user's correction.
    const n = facts.consoleErrorsFound ?? 0;
    out.push({
      kind: 'console-clean-but-errors',
      claimed: 'that there are no console errors',
      measured: `the browser console WAS read on this run and ${n} error${n === 1 ? '' : 's'} remained in it`,
    });
  }
  // Only when the caller actually told us — an omitted fact must never become an accusation.
  if (facts.typecheckRan === false && typecheckCleanClaimed(text)) {
    out.push({
      kind: 'typecheck-clean',
      claimed: 'that the project type-checks cleanly',
      measured: 'no typecheck ran on this build, so nothing was compiled to find out',
    });
  }
  // "Compiles with no TypeScript errors" over a type check that RAN and still found errors (build report #2619). The
  // production-build fact below says the same only when that build was reached; this one is the type check's own verdict.
  if (facts.typecheckFailed === true && facts.prodBuildFailed !== true && typecheckCleanClaimed(text)) {
    out.push({
      kind: 'typecheck-clean',
      claimed: 'that the project type-checks cleanly',
      measured: 'the type check ran on this build and still found errors, which are in the report',
    });
  }
  // "Build clean" over a production build that failed (build report #2526). Only when it really ran and failed.
  if (facts.prodBuildFailed === true && (buildCleanClaimed(text) || typecheckCleanClaimed(text))) {
    out.push({
      kind: 'build-clean-but-failed',
      claimed: 'that the build is clean',
      measured: 'the production build failed on this build (Publish and the APK use it), with the errors in the report',
    });
  }
  // A SIZE NOBODY MEASURED (Q-248, admin 2026-10-11: "(c) only"). "44×44 buttons" and "fits any phone" were
  // stated about apps no check had opened at phone size. The phone-size check measures exactly this — tap
  // targets and sideways scroll — so a size claim stands only when it ran and passed. Deliberately narrow:
  // "responsive" and "mobile-friendly" are not size claims and are left alone.
  if (facts.phoneLayout && facts.phoneLayout !== 'passed') {
    const line = text.split(/\n+/).find((l) => SIZE_CLAIMED.some((re) => re.test(l)));
    if (line) {
      out.push(facts.phoneLayout === 'failed'
        ? {
          kind: 'size-contradicted',
          claimed: 'a size for the app on a phone (tap targets, or that it fits the screen)',
          measured: 'the phone-size check opened the app at 390×844 and found controls too small to tap or a page wider than the screen',
        }
        : {
          kind: 'size-unmeasured',
          claimed: 'a size for the app on a phone (tap targets, or that it fits the screen)',
          measured: 'the phone-size check did not measure the app on this build, so no size was measured',
        });
    }
  }
  // A GAME CALLED WORKING THAT NOBODY PLAYED (autopsy 61279465). Narrow: the same line must name the game and
  // claim it works or is playable — "the game has a start screen" is a description, not a verdict.
  if (facts.gamePlayed && facts.gamePlayed !== 'passed') {
    const line = text.split(/\n+/).find((l) => (GAME_NAMED.test(l) && (GAME_WORKS_CLAIMED.test(l)
      || (GAME_WORKS_CLAIMED_MORE.test(l.replace(/[*_`]/g, '')) && !GAME_DELIVERY_NOT_ASSERTED.test(l))
      || (GAME_DELIVERED_CLAIM.test(l.replace(/[*_`]/g, '')) && !GAME_DELIVERY_NOT_ASSERTED.test(l))))
      // Played and failed: a verdict on the whole app is a verdict on the game.
      || (facts.gamePlayed === 'failed' && APP_VERDICT_CLAIMED.test(l.replace(/[*_`]/g, '')) && !GAME_DELIVERY_NOT_ASSERTED.test(l)));
    if (line) {
      out.push({
        kind: 'game-claimed-playable',
        claimed: 'that the game is complete, working or playable',
        measured: facts.gamePlayed === 'failed'
          ? 'NavBharatAI played it in a real browser and found problems with it'
          : 'NavBharatAI could not finish playing it in a real browser, so whether it is playable is NOT VERIFIED',
      });
    }
  }
  // A RESTART NOBODY PERFORMED (Q-2714): the launch was answered "reused it (no relaunch)" and the summary says the
  // preview was restarted — and with it an outage that the build's own record never contained.
  if (facts.devServerLaunch === 'reused') {
    // By SENTENCE: the reported line carried the claim and an offer ("ask me to restart") side by side.
    const line = text.split(/(?<=[.!?])\s+|\n+/).find((l) => RESTART_CLAIMED.test(l.replace(/[*_`]/g, '')) && !/\b(?:if|when|ask me to|can restart|will restart|would restart|could restart)\b/i.test(l));
    if (line) out.push({
      kind: 'restart-claimed',
      claimed: 'that the preview or its server was restarted',
      measured: 'the dev server was already running and was reused as it was — nothing was restarted on this run',
    });
  }
  if (facts.journeyOutcome && facts.journeyOutcome !== 'passed' && facts.gamePlayed !== 'passed') {
    const line = text.split(/\n+/).find(l => /\b(?:app|features?|functionality)\b/i.test(l)
      && /\b(?:fully functional|(?:successfully )?implemented and (?:thoroughly )?tested|tested end.to.end)\b/i.test(l.replace(/[*_`]/g, ''))
      && !/\b(?:not|never|cannot|can't|isn't|is not|wasn't|doesn't|does not|will|would|could|should|plan(?:ning)?|when|if|until|before|once|unverified|untested|later)\b/i.test(l));
    if (line) out.push({kind: 'functionality-unverified', claimed: 'that the app is fully functional or its requested features were tested end to end',
      measured: facts.journeyOutcome === 'failed' ? 'a functional journey found problems; a rendered preview and a clean compiler do not override that result'
        : 'no functional user journey completed on this run; static readiness and preview paint do not establish end-to-end behavior'});
  }
  if (facts.persistence && facts.persistence !== 'passed') {
    const line = text.split(/\n+/).find(l => /\b(?:persist(?:s|ed|ence|ent)?|surviv(?:e|es|ed) (?:a )?(?:reload|refresh)|between sessions|after (?:a )?(?:reload|refresh)|saved (?:locally|permanently))\b/i.test(l)
      && !/\b(?:not|never|cannot|can't|isn't|is not|wasn't|doesn't|does not|will|would|could|should|plan(?:ning)?|when|if|until|before|once|unverified|untested|later|todo|planned|supports?|no|can|may|might)\b/i.test(l));
    if (line) out.push({
      kind: 'persistence-unverified',
      claimed: 'that entered data persists across reloads or sessions',
      measured: facts.persistence === 'failed'
        ? 'the create-and-reload journey found a problem; persistence was not verified'
        : 'no create-and-reload journey completed on this run; rendering or clicking a control does not verify persistence',
    });
  }
  if (!facts.screenshotTaken && SCREENSHOT_SEEN.test(text)) {
    out.push({
      kind: 'screenshot-seen',
      claimed: 'that a screenshot was looked at',
      measured: 'no screenshot was captured during this build',
    });
  }
  if (!facts.previewVerified && previewRendersClaimed(text)) {
    out.push({
      kind: 'preview-renders',
      claimed: 'that the live preview is working',
      measured: 'no browser check confirmed the preview rendering',
    });
  }

  // THE APP THAT WAS NEVER BUILT (build 5b4f9b63). Requires all three, so it cannot fire on an honest
  // turn: the user asked for a build, the summary claims one was delivered, and NOTHING was written.
  // `filesWritten === undefined` means the caller could not tell us — silence is never an accusation.
  if (facts.buildWasRequested === true && facts.filesWritten === 0 && APP_DELIVERED.test(text)) {
    out.push({
      kind: 'app-delivered',
      claimed: 'that the app you asked for is built and ready',
      measured: 'not one file was created or changed on this turn, so nothing was actually built',
    });
  }

  // DEPLOYED / LIVE, SAID ON A TURN THAT PUBLISHED NOTHING (audit Part N). Only a sentence that claims it HAPPENED; an
  // instruction or an offer ("press Publish to make it live", "ready to deploy") is never one.
  if (facts.deployedThisTurn === false && deployClaimed(text)) {
    out.push({
      kind: 'deploy-claimed',
      claimed: 'that your app is deployed and live',
      measured: 'no deploy succeeded on this turn, so nothing was published — press Publish to put it online',
    });
  }

  if (facts.githubPushedThisTurn === false && githubClaimed(text)) {
    out.push({
      kind: 'github-claimed',
      claimed: 'that the code was pushed to GitHub (or a pull request was opened)',
      measured: 'nothing was pushed to GitHub on this turn — use Push to GitHub to send your code to your repository',
    });
  }

  if (typeof facts.appSourceFiles === 'number' && facts.appSourceFiles > 1 && ONE_FILE_CLAIMED.test(text)) {
    out.push({
      kind: 'one-file',
      claimed: 'that the whole app is one HTML file',
      measured: `it is a project of ${facts.appSourceFiles} source files that builds into one page — open it through Preview or publish it, not by opening a file`,
    });
  }

  // "Live NSE prices" from an app whose source only simulates them (Q-274, autopsy 241215d1). Needs all
  // four: live data was asked for, the summary claims live data in a sentence that does not itself say
  // the data is simulated, the app's source simulates a feed, and the source names no real data source.
  if (facts.liveDataRequested === true && facts.sourceIsWholeApp !== false && facts.sourceText) {
    const claim = liveDataClaim(text);
    if (claim && SIMULATED_FEED.test(facts.sourceText) && !REAL_FEED.test(facts.sourceText)) {
      out.push({
        kind: 'live-data-claimed',
        claimed: 'that the app shows live data',
        measured: 'its code generates simulated prices and connects to no live data source, so the numbers on screen are sample data',
      });
    }
  }

  // "Drag-and-drop uploads" from an app that keeps uploaded files as text in localStorage (Q-542, autopsy
  // 68f0a486). A sentence that already says where the files stay ("on this device", "5 MB") is honest.
  if (facts.uploadsInSmallStore === true && uploadsClaim(text)) {
    out.push({
      kind: 'uploads-in-small-store',
      claimed: 'that file uploads work',
      measured: 'the app keeps each uploaded file as text in the browser\'s local storage, which holds about 5 MB for the whole app — one video or a few PDFs fill it, after which nothing more is saved, and the files stay on this one device',
    });
  }

  // A visible complaint answered as fixed without anyone looking at the screen (failedbr #2495). Only on a measured "no
  // screenshot this turn"; the platform's own render check is not a look at the thing the user named.
  if (typeof facts.userRequest === 'string' && facts.screenshotTaken === false && VISUAL_LOOK.test(facts.userRequest)) {
    const lines = text.split(/\n+/);
    for (const subject of VISUAL_SUBJECTS) {
      if (!subject.re.test(facts.userRequest)) continue;
      const line = lines.find((l) => subject.re.test(l) && VISUAL_DONE.test(l));
      if (!line) continue;
      const unchanged = VISUAL_NOT_CHANGED.test(line);
      out.push({
        kind: 'visual-fix-unseen',
        claimed: `that ${subject.label} you said looks wrong is ${unchanged ? 'already right' : 'fixed'}`,
        measured: `you described what you SEE, and nobody looked: no screenshot was taken this turn, so ${subject.label} was judged from code, not from the screen`
          + (unchanged ? ' — and nothing was changed for it' : ''),
      });
      break;
    }
  }

  // "the exact versions you specified" when the user wrote no version at all (autopsy 33812996).
  if (typeof facts.userRequest === 'string' && VERSIONS_ATTRIBUTED_TO_USER.test(text) && !A_VERSION_NUMBER.test(facts.userRequest)) {
    out.push({
      kind: 'user-attributed',
      claimed: 'that you specified the package versions it used',
      measured: 'your request named no versions — NavBharatAI pinned them so the phone build matches',
    });
  }

  // THE MAP (Q-3305): a size or a number of places the turn did not produce, or a size the user named that it never set.
  if (facts.world) out.push(...worldClaims(text, facts.world));

  // A kit capability named as the app's (autopsy db07e0af) — judged only against the whole app's own source.
  if (facts.sourceIsWholeApp !== false && typeof facts.sourceText === 'string' && facts.sourceText.trim()) {
    for (const k of KIT_FEATURE_CLAIMS) {
      if (!k.claim.test(text) || k.used.test(facts.sourceText)) continue;
      out.push({
        kind: 'kit-feature-claimed',
        claimed: `that the app has ${k.label}`,
        measured: `nothing in this app's source uses ${k.label} — the design kit offers it, but this app does not show it`,
      });
    }
  }

  // A described UI that exists nowhere in the app — judged ONLY against the app itself. When what we
  // hold is not the project (an import/survey turn writes nothing, so `sourceText` is a couple of
  // config files), every label reads as "absent" and the check becomes an accusation generator (build
  // 4b744bef). Defaults to judging: an omitted flag must not silently disable a real check.
  const source = facts.sourceIsWholeApp === false ? undefined : facts.sourceText;
  if (source && source.trim()) {
    const labels = describedUiLabels(text);
    if (labels.length >= MIN_LABELS_FOR_FABRICATION) {
      const judgeable = labels.filter((l) => labelInSource(l, source) !== 'unknown');
      const missing = judgeable.filter((l) => labelInSource(l, source) === 'absent');
      // NOT "none of them exist" — that bar is unreachable in practice and would have missed the real
      // case, where the model got the app's TITLE right and invented every other line under it. A
      // fabricated walk-through is a dominant majority of invented labels, so require both a real count
      // of them and a clear share, which no honest summary with one loose paraphrase can reach.
      const fabricated = missing.length >= MIN_LABELS_FOR_FABRICATION
        && judgeable.length > 0 && missing.length / judgeable.length >= 0.8;
      if (fabricated) {
        out.push({
          kind: 'ui-described',
          claimed: `the screen shows ${missing.slice(0, 6).join(', ')}`,
          measured: `${missing.length} of the ${judgeable.length} things it described appear nowhere in this app's source, so they were not on the screen`,
        });
      }
    }
  }

  return out;
}

const KM_BY_KM = /(\d+(?:[.,]\d+)?)\s*(?:km|kms|kilomet\w*)?\s*[×x*]\s*(\d+(?:[.,]\d+)?)\s*(?:km|kms|kilomet\w*)/i;
const TIMES_BIGGER = /\b(\d+)\s*(?:x|×|guna|gunaa|times)\s*(?:bada|badi|bade|bigger|larger|zyada\s+bada)/i;
const PLACE_COUNT = /\b(\d+)\s+(?:new\s+|naye\s+|nayi\s+|aur\s+)?(?:regions?|places?|jagah\w*|cities|citys|city|shehar|towns?|villages?|gaon|lands?)\b/i;
const ADDED_WORD = /✅|\b(?:add|added|adds|adding|jod\w*|joda|jode|banaye|banaya|banayi|bana\s+di\w*|kiye|kiya|new|naye|nayi|created)\b/i;
const ADMITS_NOT = /\b(?:not|nahi|nahin|cannot|can't|couldn't|could\s+not|unable|baaki|pending|abhi\s+nahi|isn't|wasn't)\b/i;
const ALL_DONE = /✅|\ball\s+(?:conditions|requirements|requests?)\s+(?:are\s+)?(?:met|done|fulfilled|complete)|\bsab\s+(?:kuch\s+)?(?:ho\s+gaya|done|poora|pura|complete)|\beverything\s+(?:is\s+)?(?:done|complete)|\b(?:kaam\s+)?poora\s+(?:ho\s+gaya|kiya)/i;
const near = (a: number | null, km: number): boolean => a !== null && km > 0 && Math.abs(a - km) / km < 0.1;

/** The summary's map claims, weighed against the map file at the start and the end of the turn. PURE. */
export function worldClaims(text: string, w: WorldFacts): ClaimContradiction[] {
  const out: ClaimContradiction[] = [];
  const lines = String(text ?? '').split(/\n+/);
  const sizeChanged = w.sizeKmAfter !== w.sizeKmBefore || w.spreadKmAfter !== w.spreadKmBefore;
  const sizeNow = w.spreadKmAfter !== null ? `its places spread across ${w.spreadKmAfter} km` : w.sizeKmAfter !== null ? `it is ${w.sizeKmAfter} km across` : 'it is the default size';
  const unchanged = w.added === 0 && !sizeChanged;
  for (const line of lines) {
    if (ADMITS_NOT.test(line)) continue;
    const m = [...line.matchAll(new RegExp(KM_BY_KM.source, 'gi'))].pop();
    if (m) {
      const km = Math.max(Number(m[1].replace(',', '.')), Number(m[2].replace(',', '.')));
      if (!(sizeChanged && (near(w.sizeKmAfter, km) || near(w.spreadKmAfter, km)))) {
        out.push({ kind: 'world-size-claimed', claimed: `that the map was made ${m[1]} km × ${m[2]} km`,
          measured: sizeChanged ? `this turn set the map so that ${sizeNow}, not ${km} km` : `this turn did not change the map's size (${sizeNow})` });
        break;
      }
    }
    const t = TIMES_BIGGER.exec(line);
    if (t && unchanged) {
      out.push({ kind: 'world-size-claimed', claimed: `that the map was made ${t[1]}× bigger`, measured: 'this turn added no place to the map and did not change its size' });
      break;
    }
  }
  for (const line of lines) {
    if (ADMITS_NOT.test(line)) continue;
    const c = PLACE_COUNT.exec(line);
    if (c && ADDED_WORD.test(line) && w.added === 0) {
      out.push({ kind: 'region-count-claimed', claimed: `that ${c[1]} ${c[0].replace(/^\d+\s+/, '')} were added to the map`,
        measured: `this turn added no place to the map — it has the same ${w.regionsAfter} it began with` });
      break;
    }
  }
  if (w.askedKm !== null && !near(w.spreadKmAfter, w.askedKm) && !near(w.sizeKmAfter, w.askedKm) && ALL_DONE.test(text)
    && !lines.some((l) => l.includes(String(w.askedKm)) && ADMITS_NOT.test(l))) {
    out.push({ kind: 'world-size-ignored', claimed: 'that everything asked was done',
      measured: `a ${w.askedKm} km × ${w.askedKm} km map was asked for, and this turn did not set that size (${sizeNow})` });
  }
  return out;
}

/**
 * The correction appended to the user-facing summary.
 *
 * It corrects rather than deletes, and it never calls the model a liar: the user needs to know which
 * sentence not to trust, not a lecture about how it got there.
 */
export function claimCorrection(contradictions: readonly ClaimContradiction[]): string {
  if (!contradictions || contradictions.length === 0) return '';
  const lines = contradictions.map((c) => `- The line above claiming ${c.claimed} is not supported — ${c.measured}.`);
  return ['', '⚠️ Correction from NavBharatAI itself:', ...lines].join('\n');
}

/**
 * ⚠️ THE CORRECTION IS READ BEFORE THE CLAIM, NOT AFTER IT (failedbr #2487, Q-3244). The summary opened "🎉 GTA Style Open
 * World 3D Game Tayyar Hai! … Yeh game poore taur par functional hai", ran for forty lines, and only its last line said the
 * game had never been played. A person reads the headline and stops. So the same measured facts now ALSO open the reply,
 * in one short line, and the full correction stays at the end where each claim is named. PURE.
 */
export function claimHeadline(contradictions: readonly ClaimContradiction[]): string {
  if (!contradictions || contradictions.length === 0) return '';
  const facts = [...new Set(contradictions.map((c) => c.measured.trim()).filter(Boolean))];
  return `⚠️ Not verified yet: ${facts.join('; ')}. The summary below says more than NavBharatAI could check — see the correction at the end.\n\n`;
}

/** The admin-facing one-liner. Pure. */
export function claimAuditSummary(contradictions: readonly ClaimContradiction[]): string {
  return `The build summary made ${contradictions.length} claim(s) the platform's own measurements contradict: `
    + contradictions.map((c) => `${c.kind} (${c.measured})`).join('; ');
}

/**
 * A CONTROL THE MODEL ITSELF SAYS DOES NOTHING (autopsy `51ef24ad`, 2026-10-04). That build's summary
 * read "Cloud Sync on the Settings page is a UI-only toggle for now" — and shipped a "Sync All Data Now"
 * button beside it. Honest wording, dishonest app: the user taps a button that does nothing. This is not
 * a contradiction (the audit above finds none), it is an ADMISSION, and it is the most precise signal
 * the engine will ever get that a dead control shipped. Narrow on purpose: each phrase states that a
 * control is inert, never that a feature is merely simple. PURE; returns the admitted sentences.
 */
const INERT_CONTROL_ADMISSION = new RegExp([
  /\bui[- ]only\b/,
  /\b(?:visual|cosmetic|display)[- ]only\b[^.!\n]{0,40}\b(?:toggle|button|switch|control|option|setting)s?\b/,
  /\b(?:toggle|button|switch|control)s?\b[^.!\n]{0,60}\b(?:does(?:n't| not) (?:do anything|work yet|actually)|has no effect|is not (?:yet )?wired|isn't (?:yet )?wired|not (?:yet )?connected to (?:a|any) (?:real )?(?:backend|server|api))\b/,
  /\bplaceholder (?:toggle|button|switch|control)s?\b/,
].map((r) => r.source).join('|'), 'i');

export function admittedInertControls(summary: string): string[] {
  const text = String(summary ?? '');
  if (!text.trim()) return [];
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[\s*•-]+/, '').trim())
    .filter((s) => s && INERT_CONTROL_ADMISSION.test(s))
    .slice(0, 5);
}
