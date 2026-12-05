// A CHAT ANSWER CUT BY ITS OWN LENGTH LIMIT IS NOT AN INTERRUPTED ANSWER (user report 2026-12-05, "False or
// misleading": a Hindi answer about differentiation formulas stopped after its heading and the first symbols of a
// formula, then said "The response was interrupted. Please try again.").
//
// 🔎 THE CLASS. Free Chat caps a reply at FREE_CHAIN_REPLY_MAX_TOKENS (250 by default). When a provider stops
// because it reached that cap (finish_reason "length"), the chain reported the turn exactly like a provider that
// went silent mid-stream: "interrupted, please try again" (non-streaming) or "the engine went quiet" (streaming).
// Both are false, and the advice is worse than the wording: asking again sends the same question under the same
// cap, so it stops at the same place. A deterministic stop was presented as a transient one.
//
// Two conditions made it common:
//   1. Mitrify and Qubax pick their model at run time, and such a model may spend hidden reasoning tokens from the
//      same max_tokens before it writes a word. The fixed reasoning rungs were exempted from the 250 cap long ago
//      (masterPlan.ts REASONING_RUNGS: "a 250-token cap would empty them"); these two suppliers never were.
//   2. Devanagari costs several times more tokens per word than English, so the same cap gives a Hindi answer a
//      fraction of the length.
//
// PURE.
import type { FreeChainConfig } from './config';

/** What the user is told when an answer stopped at its length limit. Branded, names no provider (White-Label Law). */
export const LENGTH_LIMIT_NOTICE = 'This answer reached its length limit, so it stops here. Type “continue” to get the rest.';

/** The streaming note for the same stop, in the chat's italic note style. */
export const LENGTH_LIMIT_STREAM_NOTE = `\n\n_(${LENGTH_LIMIT_NOTICE})_`;

/** Output budget for a supplier whose model is chosen at run time and may reason first (Mitrify, Qubax). */
export const RUNTIME_PICKED_SUPPLIER_MAX_TOKENS = 1024;

/** The max_tokens a run-time-picked supplier is sent: never below the ordinary reply cap, never the bare 250. */
export function runtimePickedSupplierMaxTokens(cfg: { features: Pick<FreeChainConfig['features'], 'replyMaxTokens'> }): number {
  return Math.max(cfg.features.replyMaxTokens, RUNTIME_PICKED_SUPPLIER_MAX_TOKENS);
}

/** Error codes a supplier raises when the answer stopped at max_tokens (not a dropped stream). */
export const LENGTH_LIMIT_CODES: ReadonlySet<string> = new Set(['MITRIFY_LENGTH_LIMIT', 'QUBAX_LENGTH_LIMIT']);
