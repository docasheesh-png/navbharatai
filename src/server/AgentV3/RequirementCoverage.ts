// AgentV3 — Product Understanding: requirement coverage (Phase 10 v1).
//
// The #1 rule is "real features only — nothing half-done". A build can pass every
// technical gate (compiles, no security issues) and STILL have silently skipped a
// feature the user explicitly asked for. This PURE, deterministic analyser compares
// the user's original request against what was actually built (the project graph's
// components, routes and file names — names only, never file bodies) and flags any
// clearly-named feature that was requested but has no matching surface.
//
// Advisory, high-precision and conservative: it only knows a curated set of common,
// high-signal app surfaces (login, dashboard, cart, …), only fires when such a
// surface is named in the request, and is silent before anything is built — so it
// never nags a solid build and never invents requirements.

import type { ProjectGraph } from './WorkspaceMemory';
import { isAffirmativelyRequested } from './featureRequest';
import { readsAsSpecification } from './enumeratedFeatures';

export interface RequirementFinding {
  level: 'medium';
  feature: string;
  message: string;
  /**
   * True when the file BODIES were searched and the feature's implementation was not found there
   * either — so "missing" is a checked fact, not merely "no file is named after it".
   *
   * This is the difference between a finding worth ACTING on and one worth only mentioning. Until
   * bodies were readable this module could never tell those apart, which is exactly why an
   * explicitly-requested feature could be reported missing, be right, and still be ignored.
   */
  confirmed: boolean;
}

export interface RequirementCoverageReport {
  /** Feature labels detected in the request. */
  requested: string[];
  /** Requested features with a matching component/route/file. */
  covered: string[];
  /** Requested features with no matching surface. */
  missing: string[];
  /**
   * The subset of `missing` whose absence was CONFIRMED against the file bodies. These are the ones
   * a repair pass may safely act on; the rest stay advisory, as this module always has been.
   */
  confirmedMissing: string[];
  findings: RequirementFinding[];
}

interface FeatureSpec {
  label: string;
  /** Fires when the user's request mentions this feature. */
  request: RegExp;
  /** Matches a built component/route/file name that satisfies it. */
  artifact: RegExp;
  /**
   * Matches the feature's implementation INSIDE a file body, for a feature built inline under no
   * name of its own. See `analyzeRequirementCoverage`'s `sources` argument for why this exists.
   * Deliberately absent for features that always own a file (a dashboard, an about page) — an
   * evidence pattern with nothing distinctive to match on would only add false negatives.
   */
  evidence?: RegExp;
  /**
   * Phrases that CONTAIN the request keyword without asking for the surface — the verb "map X to Y", a
   * "chat bubble" as a display style, "clear error messages". They are blanked out before `request` is
   * tested. See `featureAskedFor` for why this matters more than a false audit line.
   */
  notRequest?: RegExp;
  /**
   * Evidence that counts ONLY when the request itself describes the feature that way. "Alert
   * notifications for current stock levels (e.g. low stock warnings)" asks for in-app ALERTS, and a
   * dashboard panel of low-stock warnings is exactly that — but for "push notifications" it would not be.
   */
  evidenceWhen?: { request: RegExp; evidence: RegExp };
}

/** The other pages a website lists beside "about" and "contact" — "Home, About, Services, Contact". */
const SITE_PAGES = 'home|about|contact|services|gallery|blog|portfolio|pricing|faq|team|testimonials|menu|careers|products|shop';

/**
 * `word` as an item in a run of site-page names: next to another page name across a comma, "and", "&",
 * "|" or "/". PURE — returns regex source.
 */
function sitePageListed(word: string): string {
  const sep = '\\s*(?:,|&|\\||/|\\band\\b)\\s*';
  return `\\b(?:${SITE_PAGES})${sep}${word}\\b|\\b${word}${sep}(?:${SITE_PAGES})\\b`;
}

// Curated, high-signal app surfaces only. Each `artifact` is deliberately broad
// (synonyms) so a feature built under a reasonable alternate name still counts.
const FEATURES: FeatureSpec[] = [
  { label: 'login / authentication', request: /\b(login|log ?in|sign ?in|authentication|auth)\b/i, artifact: /(login|signin|sign-in|auth)/i },
  // ROOT-CAUSE FIX (2026-07-04, from a real blocked build): artifact was /register/, which does
  // NOT match "Registration.tsx"/"useRegistrations" ("registr-a-tion" has no "register" substring)
  // — a Hospital app whose OPD Registration page was fully built was reported "Requested feature
  // not found: sign-up / registration". /regist/ covers register/registration/registrations.
  { label: 'sign-up / registration', request: /\b(sign ?up|register|registration|create account)\b/i, artifact: /(signup|sign-up|regist)/i },
  { label: 'dashboard', request: /\bdashboard\b/i, artifact: /dashboard/i },
  { label: 'user profile', request: /\bprofile\b/i, artifact: /profile/i },
  { label: 'settings', request: /\bsettings\b/i, artifact: /settings/i },
  // Search & notifications are frequently built INLINE (a search input inside a list page; a
  // toast system instead of a "Notification" component). Name-only matching must accept the
  // common real-world artifact names, or it reports built features as missing (real case:
  // ToastContext + inline patient search were both flagged "not found").
  { label: 'search', request: /\bsearch\b/i, artifact: /(search|filter)/i, evidence: /\b(?:searchTerm|searchQuery|searchText|setSearch|handleSearch|onSearch)\b|placeholder\s*=\s*["'{][^"'}]*\b(?:search|khoj|dhoond)/i },
  { label: 'shopping cart', request: /\b(cart|basket)\b/i, artifact: /(cart|basket)/i, evidence: /\b(?:addToCart|removeFromCart|cartItems|useCart|CartContext)\b/i },
  { label: 'checkout', request: /\bcheckout\b/i, artifact: /checkout/i },
  { label: 'payment', request: /\b(payment|payments|billing)\b/i, artifact: /(payment|pay|billing|checkout)/i },
  { label: 'admin panel', request: /\badmin\b/i, artifact: /admin/i },
  // "messages" alone is NOT a messaging feature: "clear status messages", "error messages" and "display
  // messages as chat bubbles" (SignBridge, 2026-09-26) all describe text on a screen, not people talking
  // to each other. Only words that name the SURFACE count.
  {
    label: 'chat / messaging',
    request: /\b(chat|messaging|messenger|inbox|direct messages?|send (?:a |them )?messages?|post (?:a )?messages?|messages? (?:between|to each other))\b/i,
    notRequest: /\bchat[- ]bubbles?\b/gi,
    artifact: /(chat|message|messaging|conversation)/i,
  },
  { label: 'notifications', request: /\bnotification/i, artifact: /(notification|toast|snackbar)/i, evidence: /\b(?:toast\.(?:success|error|info)|useToast|notify\(|showNotification|enqueueSnackbar)\b/i,
    // Autopsy 8e124182: "alert notifications … (low stock warnings)" was reported NOT BUILT, and the user
    // told so, while the dashboard carried low-stock alerts. When the request frames the notification as an
    // alert or a warning, an alert the app really renders is that feature.
    evidenceWhen: { request: /\b(?:alert|warning)s?\b[^.\n]{0,40}\bnotification|\bnotification[^.\n]{0,60}\b(?:alert|warning)s?\b/i, evidence: /role=["']alert["']|\blow[- ]?stock\b|\blowStock\w*|\b(?:stock|expiry|due)Alerts?\b|<Alert\b|className=["'][^"']*\balert\b/i } },
  // 🔴 A PREPOSITION IS NOT A PAGE (autopsy 39955124, 2026-10-01). "about" is one of the commonest words in
  // English, and a bare `\babout\b` turned "learn about the stories of Dwarka" into an ordered about page;
  // "contact" did the same for "contact the seller on WhatsApp". Each now needs the page-naming company
  // the word keeps when it IS a page: "about page / about us / about section", or a place in a list of
  // other site pages ("home, about, contact").
  { label: 'contact page', request: new RegExp(`\\bcontact(?:[- ]us\\b|\\s+(?:page|form|section|screen|tab|info|details)\\b)|${sitePageListed('contact')}`, 'i'), artifact: /contact/i },
  { label: 'about page', request: new RegExp(`\\babout(?:[- ](?:us|me)\\b|\\s+(?:page|section|screen|tab)\\b)|${sitePageListed('about')}`, 'i'), artifact: /about/i },
  // High-signal surfaces users frequently ask for and builders frequently skip silently. Each
  // `artifact` is broad (synonyms + common real component names) so a feature built under a
  // reasonable alternate name still counts — the module stays high-precision, not nagging.
  { label: 'file / image upload', request: /\b(upload|file upload|image upload|attach(ment)?)\b/i, artifact: /(upload|dropzone|filepicker|attach)/i, evidence: /type\s*=\s*["'{]\s*file\b|\bnew FormData\(|\bmulter\(|\.files\[0\]/i },
  {
    label: 'calendar / booking / appointment',
    request: /\b(calendar|booking|appointment|schedul(e|ing)|reservation)\b/i,
    // A SCHEDULED report, post or campaign is a timing setting, not something a customer books
    // (autopsy 6461025c: an ads platform's "Scheduled Reports" and a campaign's delivery "Schedule"
    // became a calendar-booking page). "book an appointment", "booking calendar", "class schedule" keep
    // their meaning.
    notRequest: /\bschedul(?:e|ed|ing)\s+(?:reports?|exports?|posts?|emails?|jobs?|tasks?|campaigns?|ads?|deliver(?:y|ies)|publish(?:ing)?|backups?)\b|\b(?:reports?|exports?|posts?|emails?|campaigns?|ads?|backups?|cron)\s+schedul(?:e|es|ed|ing)\b|\b(?:campaign|ad|delivery|publishing|posting|report|backup|cron)\s+schedul(?:e|es|ing)\b|\bschedul(?:e|ed)\s*,\s*(?:completed|archived|draft|active)\b/gi,
    artifact: /(calendar|booking|appointment|schedul|reservation|datepicker)/i,
  },
  {
    label: 'reviews / ratings',
    request: /\b(review|reviews|rating|ratings)\b/i,
    // A review of one's OWN work over a period is a report, not a star rating (autopsy e7baf61d,
    // 2026-09-29): a JEE planner's "Weekly Review — every Sunday, hours studied, weak areas" was handed to
    // the builder as "reviews / ratings — build every one of these", and it built a star-rating page
    // nobody asked for. "product reviews", "ratings and reviews", "customer reviews" keep their meaning.
    // …and neither is a MODERATION review — an ad, campaign or content item waiting for an admin's
    // approval (autopsy 6461025c: "Ad Review", "Pending Review", "Review Checks" became a star-rating page).
    notRequest: /\b(?:ad|ads|campaign|content|policy|compliance|moderation|manual|admin|kyc|account|application|appeal|security|risk|fraud)\s+reviews?\b|\b(?:pending|under|awaiting|in|for|escalate\s+for)\s+review\b|\breview\s+(?:checks?|queue|history|status|process|flow|workflow|pending|required|period)\b|\b(?:daily|nightly|weekly|monthly|quarterly|yearly|annual|sunday|weekend|periodic|self|progress|performance|code|pull[- ]request|pr|peer|design|mid[- ]?term|end[- ]of[- ](?:day|week|month|year))\s*-?\s*reviews?\b|\breviews?\s+(?:of\s+(?:the\s+|my\s+|your\s+)?(?:day|week|month|year|progress|mistakes|goals)|(?:every|each)\s+(?:day|night|week|sunday|month))\b/gi,
    artifact: /(review|rating|star)/i,
  },
  { label: 'comments', request: /\bcomments?\b/i, artifact: /(comment|discuss|reply|replies)/i },
  { label: 'wishlist / favorites', request: /\b(wishlist|favou?rites?|saved items?|bookmarks?)\b/i, artifact: /(wishlist|favou?rite|saved|bookmark)/i, evidence: /\b(?:toggleFavou?rite|isFavou?rite|addToWishlist|toggleBookmark)\b/i },
  // "Map recognized labels to the sign dictionary" is the VERB (SignBridge, 2026-09-26). Read as a request
  // for a map, it was handed to the builder as a feature it MUST build — and it built a Leaflet map of
  // invented "nearby ISL schools" in an app whose user wrote "do not fake". An imperative "map … to/onto/
  // into …" is the verb; "a map", "the map", "map view", "Google Maps" stay the noun.
  {
    label: 'map / location',
    request: /\b(maps?|location|geolocation)\b/i,
    notRequest: /(?:^|[.!?:;\n]\s*|\b(?:to|and|then|also|must|should|will|can)\s+)maps?\b(?=[^.\n]{1,80}?\b(?:to|onto|into)\b)/gim,
    artifact: /(map|leaflet|mapbox|googlemap|location|geo)/i,
  },
  { label: 'blog / articles', request: /\b(blog|articles?)\b/i, artifact: /(blog|article|post|feed)/i },
  { label: 'analytics / reports / charts', request: /\b(analytics|reports?|charts?|graphs?|statistics)\b/i, artifact: /(analytic|report|chart|graph|stat|metric|dashboard)/i },
  // An INVESTMENT portfolio is holdings, not a gallery of work (autopsy 241215d1: a paper-trading app's
  // "portfolio balance", "PORTFOLIO TRACKING" and its `Portfolio` class were read as a request for a gallery).
  {
    label: 'gallery / portfolio',
    request: /\b(gallery|portfolio)\b/i,
    notRequest: /\b(?:stock|share|equity|investment|trading|crypto|mutual[\s-]+fund|financial|demat|paper)\s+portfolios?\b|\bportfolios?\s+(?:tracking|tracker|balance|value|holdings?|p\s?&\s?l|pnl|summary|management|metrics|risk|returns?|allocation|equity|cash)\b|\bportfolios?\s+(?:of\s+)?(?:stocks|shares|assets|holdings|investments|funds)\b|`portfolio`/gi,
    artifact: /(gallery|portfolio|lightbox)/i,
  },
  { label: 'password reset', request: /\b(forgot password|reset password|password reset)\b/i, artifact: /(forgot|reset|password)/i },
];

/**
 * The single request to audit coverage against, given every `request` episode in workspace memory.
 *
 * ROOT-CAUSE FIX (real report 1682cd03, 2026-07-17): coverage used to run against the CUMULATIVE
 * join of every request episode the workspace ever saw. On a long-lived app a tiny follow-up edit
 * ("rest timer me 30s ka option bhi add karo") then re-audited the ENTIRE original build spec against
 * the app's CURRENT graph — so features from the first build (login, blog) that were dropped, declined,
 * or built under a non-matching name got falsely re-flagged "Requested feature not found" on an
 * unrelated micro-edit, and one such advisory even became the build's reported rootCause on a 95/100
 * PASSING build. The readiness question on an edit turn is "did THIS change land cleanly", not "does the
 * app re-satisfy its whole original spec". So on a follow-up turn (more than one request episode) we
 * audit only the MOST RECENT request. A first build has exactly one request episode → this returns that
 * full spec unchanged, so multi-feature first-build coverage is completely intact. PURE.
 */
export function currentRequestForCoverage(requests: ReadonlyArray<string>): string {
  const reqs = (Array.isArray(requests) ? requests : [])
    .map((r) => (r || '').toString())
    .filter((r) => r.trim());
  if (reqs.length === 0) return '';
  return reqs[reqs.length - 1];
}

/**
 * Compare the user's request against what was built. PURE & deterministic.
 * Silent (empty report) when there is no request or nothing has been built yet.
 *
 * `sources` — the built file BODIES (path + content), optional.
 *
 * ROOT CAUSE this closes (admin report 2026-08-12, the dukaan stock app). The user wrote, in their own
 * words: *"Saari cheezon ki list dikhe, upar search box ho"* — a search box above the list. No search
 * was built. This module noticed, and said so:
 *
 *     [warning] READINESS_WARNING: Requested feature not found: search   autoResolved: true
 *
 * …and the build shipped, and the user was told their app was ready. The finding was RIGHT and was
 * ignored — which is worse than not having it, because it cost tokens to produce and bought nothing.
 *
 * WHY it was ignored is the honest part, and it is this module's own fault: matching NAMES ONLY, it
 * could never distinguish "nobody built it" from "somebody built it inside another file". Its own
 * history records two false positives of exactly that kind (Registration.tsx, ShopSphere's admin/
 * folder), so it was correctly labelled advisory — and an advisory nobody may act on is where a true
 * finding goes to die.
 *
 * Reading bodies is what makes the finding trustworthy: a search box built inline inside ProductList
 * has no file named for it, but it does have `searchTerm` / `placeholder="Search…"`. A feature whose
 * implementation is found in a body is COVERED (fewer false positives than before). A feature found in
 * neither the names nor the bodies is `confirmed` missing — a checked fact, which a repair pass may
 * safely act on. Omitting `sources` keeps the previous name-only behaviour exactly, with every finding
 * `confirmed: false`.
 */
/**
 * The features the user's OWN WORDS asked for — the request half of the audit below, on its own.
 *
 * WHY IT IS SPLIT OUT (2026-08-10). The dukaan report is the clearest broken promise this engine has
 * produced: the user wrote *"Saari cheezon ki list dikhe, upar search box ho"*, no search was built,
 * this module said so, and the app shipped with the user told it was ready. Everything since has gone
 * into making that finding TRUSTWORTHY — reading bodies, the `confirmed` flag — which is the honest
 * half. It is still the half that runs AFTER the app is built.
 *
 * The 50/50 law asks the other question: why was a feature the user typed in plain words not built in
 * the FIRST pass? The list of what they asked for is computed here, deterministically, from their own
 * text — so there is no reason it cannot be handed to the builder UP FRONT instead of only being
 * graded at the end. Same table, same regexes, same negation handling: what the build is asked for and
 * what it is judged on are then, by construction, the same list and cannot drift apart.
 *
 * PURE. Returns [] for an empty/irrelevant request, which is what keeps the prompt unchanged for a
 * request that names no known surface.
 */
export function requestedFeatureLabels(request: string): string[] {
  const req = (request || '').toString();
  if (!req.trim()) return [];
  // A written specification already names what to build, in its own terms; our table would only
  // restate it as ten generic categories, some of them misread (see `readsAsSpecification`).
  if (readsAsSpecification(req)) return [];
  // Negation-aware, exactly like the audit — "no login" must not become a requirement to build one.
  return FEATURES.filter((f) => featureAskedFor(req, f)).map((f) => f.label);
}

/**
 * Did the user ask for THIS feature? The ONE test both the up-front contract and the end-of-build audit
 * use, so what the build is told to make and what it is graded on cannot drift apart.
 *
 * 🔴 A FALSE POSITIVE HERE IS NOT A NOISY REPORT LINE — IT IS AN ORDER. `renderRequestedFeatureContract`
 * hands these labels to the builder as "not suggestions … build every one of these". So a keyword read in
 * the wrong sense makes the engine build something nobody asked for, and then grade the build on it.
 * That is why a feature may carry `notRequest`: the phrases that use the word in another sense are
 * blanked out first, and only what remains can ask for the feature. PURE.
 */
export function featureAskedFor(request: string, feature: { request: RegExp; notRequest?: RegExp }): boolean {
  let text = (request || '').toString();
  if (feature.notRequest) {
    const flags = feature.notRequest.flags.includes('g') ? feature.notRequest.flags : feature.notRequest.flags + 'g';
    text = text.replace(new RegExp(feature.notRequest.source, flags), (m) => ' '.repeat(m.length));
  }
  return isAffirmativelyRequested(text, feature.request);
}

/**
 * The prompt block that names those features to the builder. '' when the request named none, so a
 * prompt that matches nothing is left byte-identical.
 *
 * Deliberately NOT a licence to invent: it lists only what the user themselves asked for, and only
 * labels the end-of-build audit will grade. It is a restatement, not an addition — which is why it
 * needs no flag, unlike the requirement-GAP guidance that proposes features the user never mentioned.
 */
export function renderRequestedFeatureContract(labels: readonly string[], request?: string): string {
  const list = (Array.isArray(labels) ? labels : []).filter((l) => typeof l === 'string' && l.trim());
  if (!list.length) return '';
  // Capped so a kitchen-sink request cannot crowd out the user's actual prompt. The audit still checks
  // every one of them; this only bounds how many are restated.
  const shown = list.slice(0, MAX_CONTRACT_FEATURES);
  const more = list.length - shown.length;
  return [
    'WHAT THE USER EXPLICITLY ASKED FOR — build every one of these, in this app:',
    ...shown.map((l) => {
      const word = request ? usersWordFor(l, request) : null;
      return word ? `  • ${l} — they called it "${word}": use THEIR word in the app and in your reply` : `  • ${l}`;
    }),
    ...(more > 0 ? [`  • …and ${more} more named in the request above.`] : []),
    '',
    'These are not suggestions and not extras: each one was named in the user\'s own words, and the',
    'build is checked against this exact list when it finishes. A feature may live inside an existing',
    'page (a search box at the top of a list is fine — it does not need its own file), but it must',
    'really work. Shipping without one of these is shipping an app that does not do what was asked.',
  ].join('\n');
}

/**
 * The word the USER used for a feature, when our label names it differently (autopsy 4541f1cf).
 *
 * A Gita reader was asked for "bookmarks". The contract said "wishlist / favorites" — our CATEGORY — and
 * the builder then told the user it would "add the missing search and wishlist features" and that the
 * app has "bookmarks / favorites / wishlist". A shopping word, in a scripture app, from a list of ours.
 * The category stays the key the audit grades by; the builder is simply told what the user said.
 * null when the label already contains the user's word. PURE.
 */
export function usersWordFor(label: string, request: string): string | null {
  const feat = FEATURES.find((f) => f.label === label);
  if (!feat) return null;
  const re = new RegExp(feat.request.source, feat.request.flags.replace('g', ''));
  const m = re.exec(String(request ?? ''));
  const word = m?.[0]?.trim().toLowerCase();
  if (!word) return null;
  return label.toLowerCase().includes(word) ? null : word;
}

/**
 * The curated label a short piece of text names, or null. Lets a reader of the user's own named parts
 * (namedParts.ts) leave out the ones this table is already grading. PURE.
 */
export function curatedLabelFor(text: string): string | null {
  const t = String(text ?? '');
  if (!t.trim()) return null;
  return FEATURES.find((f) => featureAskedFor(t, f))?.label ?? null;
}

/** Bound on how many features the contract restates. The audit is unbounded; only the prompt is. */
export const MAX_CONTRACT_FEATURES = 12;

export function analyzeRequirementCoverage(
  request: string,
  graph: ProjectGraph,
  sources?: ReadonlyArray<{ path: string; content: string }>,
  /**
   * Features the user UNTICKED on the feature card (featurePlan.ts). They are not requested any more,
   * so they are neither graded nor reported missing — telling the builder to add one would undo the
   * user's own answer.
   */
  declined?: ReadonlySet<string>,
): RequirementCoverageReport {
  const empty: RequirementCoverageReport = { requested: [], covered: [], missing: [], confirmedMissing: [], findings: [] };
  const req = (request || '').toString();
  const files = Array.isArray(graph?.files) ? graph.files : [];
  const components = Array.isArray(graph?.components) ? graph.components : [];
  const routes = Array.isArray(graph?.routes) ? graph.routes : [];

  // Nothing requested, or nothing built yet → nothing to check; stay silent.
  if (!req.trim() || (files.length === 0 && components.length === 0 && routes.length === 0)) {
    return empty;
  }

  // Searchable surface of what was built — PATHS + names, never file contents. Full relative paths are
  // included (not just basenames) because folder-routing frameworks encode the feature in the DIRECTORY,
  // not the filename: Nuxt/Next put the admin panel at `pages/admin/…` and admin widgets at
  // `components/admin/…`, so a basename-only surface dropped the `admin/` segment and reported
  // "admin panel not found" on a build that clearly had one (ShopSphere autopsy 2026-07-19:
  // components/admin/VendorApprovalModal.vue + RBACGuard.vue + server/middleware/rbac.ts all present).
  // The basename is a substring of the full path, so nothing that matched before stops matching.
  const surface = [...components, ...routes, ...files, ...files.map((f) => f.split('/').pop() || f)].join('\n');

  // The file BODIES, joined once. Bounded: a coverage scan must never become the reason a large
  // project's readiness pass slows down, and a feature implemented past 600k characters of source is
  // not something a regex was going to settle anyway.
  const bodies = (Array.isArray(sources) ? sources : [])
    .map((s) => (s && typeof s.content === 'string' ? s.content : ''))
    .join('\n')
    .slice(0, 600_000);
  const canReadBodies = bodies.trim().length > 0;

  const requested: string[] = [];
  const covered: string[] = [];
  const missing: string[] = [];
  const confirmedMissing: string[] = [];
  const graded = declined && declined.size ? FEATURES.filter((f) => !declined.has(f.label)) : FEATURES;

  // Graded on the same list the builder was given: none, for a written specification.
  const specification = readsAsSpecification(req);
  for (const feat of specification ? [] : graded) {
    // Negation-aware (deep-test App #1): "No settings, no other features" must NOT count settings as
    // requested — a plain keyword test flagged a false "Requested feature not found: settings".
    if (!featureAskedFor(req, feat)) continue;
    requested.push(feat.label);
    if (feat.artifact.test(surface)) { covered.push(feat.label); continue; }
    // Named nowhere — but it may be built INLINE. Check the bodies before calling it missing.
    if (canReadBodies && feat.evidence && feat.evidence.test(bodies)) { covered.push(feat.label); continue; }
    if (canReadBodies && feat.evidenceWhen && feat.evidenceWhen.request.test(req) && feat.evidenceWhen.evidence.test(bodies)) { covered.push(feat.label); continue; }
    /**
     * 🔴 A ONE-FILE APP KEEPS ITS FEATURES INLINE, SO ITS NAMES NEVER REACH `surface` (build
     * b6f88a72, 2026-09-18). The Gita reader implemented bookmarks completely — a `saved` array, a
     * `toggleSave` handler, a "सहेजे गए" tab, persisted under `geeta-saved-v1` — all inside one
     * `App.tsx`. `surface` holds file and component NAMES, and a single-file app contributes none,
     * so the broad `artifact` pattern above could not match; `evidence` is a list of four literal
     * function names and `toggleSave` is not one of them. The feature was reported **CONFIRMED NOT
     * BUILT**, the agent spent five edits renaming a UI label to satisfy a detector that reads
     * function names, and the user's own summary said, in one message, both *"Has Favorites /
     * Wishlist"* and *"One thing you asked for isn't in the app yet: wishlist / favorites"*.
     *
     * 🔒 THE SAME QUESTION, ASKED WHERE THIS APP ANSWERS IT. `artifact` is deliberately broad —
     * this list's own comment says it exists "so a feature built under a reasonable alternate name
     * still counts". That intent simply never reached a one-file app. Nothing new is invented here.
     *
     * ⚠️ THE ERROR DIRECTION IS THE WHOLE JUSTIFICATION. Broader coverage can only cost a nag we do
     * not print; the reverse tells a user their working feature is missing, and buys a heal pass to
     * "add" it. This module's stated posture is high-precision, not nagging.
     */
    if (canReadBodies && feat.artifact.test(bodies)) { covered.push(feat.label); continue; }
    missing.push(feat.label);
    // CONFIRMED only when we genuinely looked and genuinely did not find it. Without bodies, or
    // without an evidence pattern for this feature, "missing" stays the advisory it always was —
    // acting on a guess is how a duplicate search box gets bolted onto an app that already had one.
    if (canReadBodies && feat.evidence) confirmedMissing.push(feat.label);
  }

  const findings: RequirementFinding[] = missing.slice(0, 5).map((feature) => ({
    level: 'medium' as const,
    feature,
    confirmed: confirmedMissing.includes(feature),
    message: confirmedMissing.includes(feature)
      ? `Requested "${feature}" but it is not in the app — no page, component, or code implementing it was found anywhere.`
      : `Requested "${feature}" but no matching page/component was found — confirm it was actually built (or built under another name).`,
  }));

  return { requested, covered, missing, confirmedMissing, findings };
}

/** A short, honest requirement-coverage block for the `evaluate` output. */
export function requirementCoverageSummary(report: RequirementCoverageReport): string {
  const { requested, missing, findings } = report;
  if (requested.length === 0) {
    return 'Requirement coverage: — (no specific named features detected in the request).';
  }
  if (findings.length === 0) {
    return `Requirement coverage: ✓ all ${requested.length} detected feature(s) have a matching page/component.`;
  }
  const head = `Requirement coverage — ${missing.length} requested feature(s) not found in the build:`;
  const body = findings.map((f) => `  ⚠ ${f.message}`);
  return [head, ...body].join('\n');
}
