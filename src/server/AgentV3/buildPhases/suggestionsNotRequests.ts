// BUILD PHASE — A PLATFORM SUGGESTION IS NEVER CALLED THE USER'S REQUEST (build report #2619, Q-3808).
//
// 🔴 THE REAL CASE. "Build a focus session and todo app for me" — nothing else. The requirement-aware build added the
// features a productivity app usually has (categories and tags, filter/sort/search, due dates and reminders, drag-and-drop)
// to the build prompt as "include by default". The build ran out of balance, and the reply the user paid for said:
//   "What was requested but is not in the app yet — the following features from your original request are still missing:
//    Categories, tags, or lists … Filter, sort, and search … Due dates, reminders … Drag-and-drop or priority ordering"
// None of those words were in the request. The person was told their own request was unfinished, and invited to top up
// to finish it.
//
// The build prompt already tells the builder "never describe them as something the user asked for" (autopsy 12c642ed).
// A sentence in a prompt is a request, not a guarantee — it was broken here. This is the guarantee: the reply is read
// against the suggestions the platform itself added, and when a suggestion is listed as requested the reply carries a
// correction in plain words and the report records it.
//
// PURE apart from one best-effort diagnostic record. Never throws, never changes `ok`, the bill or any field but
// `summary`. Kept out of the build handler, which only shrinks (Q-3237).
import { analyzeRequirementGaps, domainSuggestionsSupplied, userAskedForSmallScope } from '../../lib/RequirementGapAnalyzer';

export const SUGGESTION_CALLED_REQUEST_CODE = 'SUGGESTION_CALLED_REQUEST';

const NOTE_MARK = 'One correction:';

/** A line that claims what follows came from the user. */
const REQUEST_CLAIM_RE = /\b(?:was|were|you)\s+(?:requested|asked)\b|\brequested\s+but\b|\byour\s+(?:original\s+|first\s+)?(?:request|prompt|brief)\b|\byou\s+(?:asked|requested|wanted)\b|\bas\s+requested\b.*\bmissing\b/i;

const BULLET_RE = /^\s*(?:[-*•]|\d+[.)])\s+/;

const STOP_WORDS = new Set(['with', 'from', 'that', 'this', 'your', 'their', 'items', 'item', 'across', 'other', 'into', 'such', 'each', 'more']);

function words(s: string): string[] {
  return (String(s ?? '').toLowerCase().match(/[a-z]{4,}/g) ?? [])
    .map((w) => w.replace(/(?:ies)$/, 'y').replace(/s$/, ''))
    .filter((w) => !STOP_WORDS.has(w));
}

/** True when a reply line names the same feature as a suggestion label: two shared content words, or every word of a short label. PURE. */
export function lineNamesSuggestion(line: string, label: string): boolean {
  const labelWords = [...new Set(words(label))];
  if (labelWords.length === 0) return false;
  const lineWords = new Set(words(line));
  const shared = labelWords.filter((w) => lineWords.has(w)).length;
  return shared >= Math.min(2, labelWords.length);
}

/**
 * The bullet lines of a reply that sit under a sentence claiming "you asked for this". A bullet belongs to the nearest
 * non-bullet line above it; a blank line does not end the list, a new non-bullet line does. PURE.
 */
export function bulletsClaimedAsRequested(summary: string): string[] {
  const out: string[] = [];
  let claimed = false;
  for (const raw of String(summary ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (BULLET_RE.test(raw)) { if (claimed) out.push(line.replace(BULLET_RE, '')); continue; }
    // A heading directly above an intro sentence keeps its claim ("**What was requested …**" then "Because I had to stop …").
    const isClaim = REQUEST_CLAIM_RE.test(line);
    const isHeading = /^(?:#{1,6}\s|\*\*[^*]+\*\*:?$)/.test(line);
    claimed = isClaim || (claimed && !isHeading);
  }
  return out;
}

/**
 * The platform's own suggestions that the reply lists as something the user requested. Empty when the user confirmed
 * the feature card (then they ARE the user's choices), or when the reply makes no such claim. PURE.
 */
export function suggestionsCalledRequests(summary: string, prompt: string, userConfirmedTheFeatures: boolean, guidance: { supplied: boolean; userAskedForAnApp: boolean } = { supplied: true, userAskedForAnApp: true }): string[] {
  if (userConfirmedTheFeatures || !guidance.supplied) return [];
  let suggested: string[] = [];
  // Exactly the list the build prompt was given — never a suggestion this build did not receive.
  try { suggested = domainSuggestionsSupplied(analyzeRequirementGaps(prompt), { userAskedForAnApp: guidance.userAskedForAnApp, userAskedForSmallScope: userAskedForSmallScope(prompt) }); } catch { return []; }
  if (suggested.length === 0) return [];
  const bullets = bulletsClaimedAsRequested(summary);
  if (bullets.length === 0) return [];
  return suggested.filter((label) => bullets.some((b) => lineNamesSuggestion(b, label)));
}

export function suggestionCorrectionNote(labels: string[]): string {
  return `\n\n${NOTE_MARK} ${labels.join('; ')} — these were my own suggestions for this kind of app. `
    + 'They were not in your request, so nothing you asked for is missing because of them. Add them only if you want them.';
}

export interface SuggestionDiag {
  record(r: { phase: 'readiness'; severity: 'warning'; code: string; message: string; autoResolved: boolean }): unknown;
}

/** Append the correction to the reply the user is about to read. Idempotent; returns the same object when there is nothing to correct. */
export function withSuggestionsNamedAsSuggestions<T extends { summary: string }>(
  result: T,
  opts: { prompt: string; userConfirmedTheFeatures: boolean; freshBuild: boolean; requirementAware: boolean; userAskedForAnApp: boolean },
  diag?: SuggestionDiag,
): T {
  try {
    if (!opts.freshBuild || typeof result?.summary !== 'string' || result.summary.includes(NOTE_MARK)) return result;
    const labels = suggestionsCalledRequests(result.summary, opts.prompt, opts.userConfirmedTheFeatures, { supplied: opts.requirementAware === true, userAskedForAnApp: opts.userAskedForAnApp === true });
    if (labels.length === 0) return result;
    try {
      diag?.record({
        phase: 'readiness', severity: 'warning', code: SUGGESTION_CALLED_REQUEST_CODE, autoResolved: true,
        message: `The reply listed ${labels.length} feature(s) as requested by the user that the request never named — they were the platform's own `
          + `suggestions for this kind of app (${labels.join('; ')}). A correction was added to the reply.`,
      });
    } catch { /* the report is best-effort */ }
    return { ...result, summary: `${result.summary}${suggestionCorrectionNote(labels)}` };
  } catch {
    return result;
  }
}
