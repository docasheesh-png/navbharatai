/**
 * 🔎 A FAILED DISPATCH SAYS WHY (Q-3754, failedbr #2558–#2561). glm-5.3 failed twice at "dispatch: dispatch_failed", was
 * benched, and the build fell mid-turn to the Weak chain — and the report could not say whether the engine was unreachable,
 * the request timed out, the reviewed route had expired, the request had outgrown the reviewed context, or the reservation
 * store failed. Every one of those needs a different fix, so the class "a failure the report cannot name" is closed here.
 *
 * Reads ONLY this codebase's own error classes and its own guard messages (never upstream text, never a key, never an
 * address): the transport's enumerated code, the session's admission reason, the reservation tag, and the exact messages the
 * production adapter throws. `tests/aFailedDispatchSaysWhy.test.ts` fails when the adapter gains a guard this map does not name.
 */
import { readScopeFailure } from '../../AgentV3/scopeFailureDiagnostic';
import { BuildStoppedError } from '../../AgentV3/stopSignal';
import { PublicBuildEngineError, publicBuildEngineSafeReason } from '../../lib/buildEngineError';
import { surplusTransportErrorCode } from './transport';

/** The production adapter's own dispatch guards (productionAdapter.ts), by their exact message. */
export const SURPLUS_DISPATCH_GUARD_CAUSES: Readonly<Record<string, string>> = Object.freeze({
  'Unissued or replayed Surplus dispatch': 'replayed_dispatch',
  'Surplus route review expired before dispatch': 'route_review_expired',
  'Surplus dispatch does not match its permit': 'permit_mismatch',
  'Surplus model no longer configured': 'model_unconfigured',
  'Surplus converted request exceeds reviewed capability': 'request_exceeds_reviewed_context',
  'Surplus dispatch plan no longer has a candidate': 'plan_has_no_candidate',
  'Surplus price observation changed since the permit': 'price_observation_changed',
  'Surplus dispatch plan now selects another route': 'plan_selects_another_route',
  'Surplus dispatch stopped before it was sent': 'stopped_before_send',
  'Surplus route review expired during reservation': 'route_review_expired_during_reservation',
  'Surplus builder is disabled': 'switched_off',
  'Surplus API key missing or invalid for live builder': 'key_missing',
  'Surplus durable reservation unavailable': 'reservation_failed',
});

/** A short, code-shaped cause for an error a Surplus dispatch threw; 'unknown' when it is none of ours. PURE. */
export function surplusDispatchCause(error: unknown): string {
  try {
    if (error instanceof BuildStoppedError) return 'stopped';
    if (readScopeFailure(error)?.stage === 'reservation') return 'reservation_failed';
    const transport = surplusTransportErrorCode(error);
    if (transport) return `transport_${transport}`;
    if (error instanceof PublicBuildEngineError) {
      const e = error as PublicBuildEngineError & { code?: unknown; reason?: unknown };
      if (e.code === 'DISCOUNT_BUILD_UNAVAILABLE' && typeof e.reason === 'string') return `unavailable_${e.reason}`;
      return publicBuildEngineSafeReason(error) ?? 'engine_unavailable';
    }
    if (error instanceof Error) {
      const own = SURPLUS_DISPATCH_GUARD_CAUSES[error.message];
      if (own) return own;
      if (error.name === 'AbortError' || error.name === 'TimeoutError') return 'aborted';
    }
  } catch { /* a cause is a label; it never throws */ }
  return 'unknown';
}
