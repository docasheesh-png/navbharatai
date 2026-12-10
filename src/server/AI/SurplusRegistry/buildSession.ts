import { addFallbackMs } from '../../AgentV3/fallbackTime';
import { PublicBuildEngineError, publicBuildEngineError, publicBuildEngineSafeReason } from '../../lib/buildEngineError';
import { strongOffersOnly } from './strongOffers';
import { surplusCodingQuality } from './config';
import { AiMaintenanceError } from '../../lib/aiMaintenance';
import { BUDGET_EXHAUSTED_MESSAGE, BUDGET_REACHED_MESSAGE } from '../../AgentV3/turnDeadline';
import { randomUUID } from 'node:crypto';
import { surplusBuilderLive } from './liveAdmission';
import { SURPLUS_CLAUDE_MIN_DISCOUNT_PCT, isSurplusClaudeFamily, surplusBuildEndpointValid, surplusFloorOfBuildBaseUrl, surplusModelPermitted } from './config';
import { BuildStoppedError, raceStop, throwIfStopped } from '../../AgentV3/stopSignal';
import type { RunTurnParams, TurnResult, TurnUsage } from '../../AgentV3/ClaudeClient';
import { makeSurplusTurnRunner, type SurplusTurnPermit, type SurplusTurnFailure } from '../../AgentV3/providers/SurplusTurnRunner';
import type { OpenAiCompletionLike } from '../../AgentV3/providers/OpenAiToolAdapter';
import { planSurplusDispatchCandidate, type SurplusRequestFloorContract } from './selector';
import { SURPLUS_BUILD_POLICY_ID, isSurplusReceiptDecision } from './receiptPolicy';
import { createProductionSurplusAdapter } from './productionAdapter';
import type { Reviews, Snapshot, Workload } from './types';
import { isSurplusMarketRefusal, recordSurplusPairRefusal, recordSurplusPairServed, surplusPairRefused } from './surplusPairRefusals';
import { surplusDispatchCause } from './dispatchCause';

export const SURPLUS_BUILD_POLICY = SURPLUS_BUILD_POLICY_ID;
/**
 * Default ON (owner 2026-11-17). True when the switch is not explicitly off AND a usable SURPLUS_API_KEY is set.
 * Without a key this is false, so a keyless server takes the same no-I/O path the old default-OFF took.
 */
export function surplusBuilderEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return surplusBuilderLive(env);
}
const SAFE_ADMISSION_REASONS = new Set([
  'reviewed_capability_or_exact_route_contract_missing', 'invalid_build_scope', 'weak_model_not_authorized',
  'previous_call_accounting_unavailable', 'price_objective_not_enforced', 'returned_route_identity_mismatch',
  'expired_or_replayed_dispatch', 'response_accounting_unavailable', 'invalid_workload',
  'stale_or_missing_snapshot', 'pricing_units_not_independently_verified', 'account_or_privacy_not_reviewed',
  'no_reviewed_coding_models', 'incomparable_quality_cohorts', 'no_eligible_discount_offer',
  'invalid_metadata_or_review', 'request_time_floor_contract_not_reviewed',
]);
export class SurplusBuildUnavailableError extends PublicBuildEngineError {
  declare readonly code: 'DISCOUNT_BUILD_UNAVAILABLE';
  declare readonly reason: string;
  readonly status = 503;
  constructor(reason: string) {
    super();
    Object.defineProperties(this, {
      code: { value: 'DISCOUNT_BUILD_UNAVAILABLE', enumerable: false },
      reason: { value: SAFE_ADMISSION_REASONS.has(reason) ? reason : 'review_unavailable', enumerable: false },
    });
  }
}
/** Approval is independent of polling. No environment variable can create this evidence. */
export interface SurplusCapabilityReview {
  reviewId: string; model: string; modelVersion: string; providerId: string;
  reviewedAt: number; expiresAt: number;
  contextTokens: number; maxOutputTokens: number;
  tools: true; parallelTools: true; transcriptRoundTrip: true;
  providerPinVerified: true; returnedIdentityVerified: true; reportedChargeContractVerified: true;
  /** The reviewed builder route: `…/min{N}/v1` with N at least the model's floor (`surplusBuildEndpointValid`). */
  endpoint: string;
}
export interface SurplusReviewedState {
  snapshot: Snapshot | null; reviews: Reviews; capabilities: SurplusCapabilityReview[]; floorContract: SurplusRequestFloorContract;
}
/** A reviewed wire contract, not guessed provider-pin JSON. Production has no approved contract yet. */
export interface SurplusReviewedAdapter {
  readState(): Promise<SurplusReviewedState>;
  routing(review: SurplusCapabilityReview): Readonly<Record<string, unknown>>;
  bind?(permit: SurplusTurnPermit, state: SurplusReviewedState, review: SurplusCapabilityReview): void;
  dispatch(request: Record<string, unknown>, signal: AbortSignal, permit: SurplusTurnPermit): Promise<unknown>;
  identify(raw: unknown, expectedModel?: string): { model: string; providerId: string; completion: OpenAiCompletionLike };
  receipt(raw: unknown, permit: SurplusTurnPermit, result: TurnResult): Promise<TurnUsage['surplusReceipt']>;
  failure?(raw: unknown, permit: SurplusTurnPermit, result: TurnResult, failure: SurplusTurnFailure): Promise<{ receipt?: TurnUsage['surplusReceipt']; canRetry: boolean }>;
}
export interface SurplusBuildSession {
  readonly buildId: string;
  readonly model: string;
  readonly estimatedMicroUsd: string;
  runner(callbacks?: { onTurnComplete?: (result: TurnResult, used: 'SURPLUS') => void; onProviderUsed?: (permit: SurplusTurnPermit) => void; onAttemptFailed?: (failure: SurplusAttemptFailure) => void }): ReturnType<typeof makeSurplusTurnRunner>;
}
const fail = (reason: string): never => { throw new SurplusBuildUnavailableError(reason); };
function estimate(params: RunTurnParams): Workload {
  // Deliberately conservative token bound; this is an ESTIMATE, never invoice evidence.
  const input = Buffer.byteLength(JSON.stringify([params.system, params.messages, params.tools]), 'utf8');
  return { input, output: params.maxTokens ?? 8192, cacheRead: 0, cacheWrite: 0, reasoning: 0 };
}
function capability(state: SurplusReviewedState, selection: { model: string; providerId: string; offerId: string }, now: number, workload: Workload): SurplusCapabilityReview {
  const r = state.capabilities.find(c => c.model === selection.model && c.providerId === selection.providerId);
  if (!r || !r.reviewId || !r.modelVersion || !surplusBuildEndpointValid(r.endpoint, r.model) || r.tools !== true || r.parallelTools !== true
      || r.transcriptRoundTrip !== true || r.providerPinVerified !== true || r.returnedIdentityVerified !== true || r.reportedChargeContractVerified !== true
      || !Number.isFinite(r.reviewedAt) || r.reviewedAt > now || !Number.isFinite(r.expiresAt) || r.expiresAt <= now
      || !Number.isSafeInteger(r.contextTokens) || !Number.isSafeInteger(r.maxOutputTokens)
      || workload.input + workload.output > r.contextTokens || workload.output > r.maxOutputTokens) return fail('reviewed_capability_or_exact_route_contract_missing');
  return r;
}
/** OpenAI-style reasoning ids (gpt-5.x, o-series, *-sol/-terra, *thinking/*reason*). Flash/mini/instruct stay plain. */
export function isSurplusReasoningModel(model: string): boolean {
  const m = model.toLowerCase();
  if (/flash|instruct|chat|non-?reason|turbo/.test(m)) return false;
  return /(^|\/)(gpt-5|o[1-9])|-(sol|terra)\b|think|reason|\br1\b/.test(m);
}
/**
 * 🔝 THE NEXT MODEL WHEN THE STICKY ONE IS BENCHED — the strongest left, never the first in the list (admin 2026-11-27: "jo
 * sabse strong ho woh build kare"). It used to take the first un-benched model in the snapshot's order, which follows the
 * static registry list, so a build that lost its strong model dropped to whatever came first (often a flash model) while
 * stronger ones were still eligible. Same rules as the opening choice: never Claude on Weak, a plain (non-reasoning) model
 * before a reasoning one, and the reviewed coding-quality order (surplusCodingQuality) inside each group. PURE.
 */
export function nextStrongestSurplusModel(models: readonly string[], benched: ReadonlySet<string>, tier: string): string | undefined {
  // Same permission as every other Surplus choice (surplusModelPermitted: Claude only on Weak at the ≥90% floor).
  const left = [...new Set(models)].filter((m) => !benched.has(m) && surplusModelPermitted(m, tier));
  const byQuality = (a: string, b: string) => surplusCodingQuality(b) - surplusCodingQuality(a);
  const plain = left.filter((m) => !isSurplusReasoningModel(m)).sort(byQuality);
  return plain[0] ?? left.sort(byQuality)[0];
}
/** Switched off or keyless is a strict no-I/O path. A key with the switch not off uses live admission (no Firestore review seed). */
export async function createSurplusBuildSession(options: {
  buildId: string; tier: string; initialWorkload?: Workload; enabled?: boolean; adapter?: SurplusReviewedAdapter; now?: () => number;
}): Promise<SurplusBuildSession | undefined> {
  if (!(options.enabled ?? surplusBuilderEnabled())) return undefined;
  const adapter = options.adapter ?? createProductionSurplusAdapter();
  if (!options.buildId || options.tier !== 'weak') return fail('invalid_build_scope'); // Owner 2026-10-25: Surplus = Weak only; Normal/Strong stay direct.
  const now = options.now ?? Date.now;
  const initialWorkload: Workload = options.initialWorkload ?? { input: 8192, output: 8192, cacheRead: 0, cacheWrite: 0, reasoning: 0 };
  const initialState = await adapter.readState();
  function eligibleSnapshot(state: SurplusReviewedState, workload: Workload, at: number, selectedModel?: string, excluded = new Set<string>()) {
    if (!state.snapshot) return null;
    const offers = state.snapshot.offers.filter(offer => {
      if ((selectedModel && offer.model !== selectedModel) || excluded.has(offer.model)
          // Admin 2026-11-27: a Claude-family model is chosen only on Weak AND only on its guaranteed ≥90% floor.
          || !surplusModelPermitted(offer.model, options.tier)) return false;
      // A pair the router could not fill a moment ago is skipped for every build (surplusPairRefusals.ts).
      if (surplusPairRefused(offer.model, offer.providerId, at)) return false;
      try { capability(state, offer, at, workload); return true; } catch { return false; }
    });
    // THE SHARED RULE'S FILTER (modelChoice.ts, admin 2026-11-18): Surplus keeps its own reviewed, price-objective
    // choice and its accounting; it only stops choosing outside the strong coding families — and never empties.
    return { ...state.snapshot, offers: strongOffersOnly(offers) };
  }
  // Scope/first call: prefer a flash / non-reasoning Surplus model (reasoning models burned the budget
  // thinking → empty/invalid scope answers). Reasoning models stay eligible as the Surplus-internal B/C.
  const reasoningModels = new Set((initialState.snapshot?.offers ?? []).map(o => o.model).filter(isSurplusReasoningModel));
  const plainFirst = planSurplusDispatchCandidate(eligibleSnapshot(initialState, initialWorkload, now(), undefined, reasoningModels), initialState.reviews, initialWorkload, now(), initialState.floorContract);
  const initial = plainFirst.status === 'estimated_candidate' && plainFirst.selection ? plainFirst
    : planSurplusDispatchCandidate(eligibleSnapshot(initialState, initialWorkload, now()), initialState.reviews, initialWorkload, now(), initialState.floorContract);
  if (initial.status !== 'estimated_candidate' || !initial.selection) return fail(initial.reason);
  let model = initial.selection.model;
  // DNA (failedbr 627/630, 2026-10-30): a mid-build turn that failed (budget/deadline abort, transport,
  // empty) or whose failure receipt could not be settled used to poison the session, so EVERY later turn died
  // with previous_call_accounting_unavailable (503 DISCOUNT_BUILD_UNAVAILABLE → "engine unavailable").
  // Billing never blocks inference: the failed turn's cost is absorbed, its model is benched for this
  // session, and the next turn moves to another Surplus-internal model (AI2/AI3) — never Weak.
  const benchedModels = new Set<string>();
  // Q-3019 (failedbr #2478): benching on the FIRST failure moved the next turn to another model with a cold cache —
  // same-model calls took a median 4.6 s, the first call after a switch 36.7 s, ~7.5 of a 25-minute build. A single
  // failure is most often transient (a timeout, a dropped socket), so a model is benched only at its SECOND failure in
  // this session; the retry in between stays on the same model and keeps its warm cache. A policy refusal stays terminal.
  const failuresByModel = new Map<string, number>();
  let terminalPolicyFailure: PublicBuildEngineError | undefined;
  // Q-3464 (failedbr #2525; admin decision 2026-11-27, option A): distinct models that answered the route refusal, and
  // the trip once a second one did. Lives on THIS session only, so it ends with the build — never global, never stored.
  const routeRefusalModels: string[] = [];
  let routeTrip: SurplusRouteTrip | undefined;
  // Q-3790 (failedbr #2622): has any Surplus model answered a turn of THIS build yet, and did Surplus stand down because
  // every model it could dispatch was benched before one did. See `standsDownBeforeFirstAnswer`.
  let answeredOnce = false;
  let stoodDownBeforeFirstAnswer = false;
  /** Per model: failures that will not pass on a retry — an answer that could not be used, or an outright refusal. */
  const unusableAnswersByModel = new Map<string, number>();
  // Owner 2026-11-16 ("ek bar me ek call wali limit hatao, 100+ call ek saath"): model calls of one build
  // used to be fully serialized here, so a build's agents waited on each other. They now run in parallel up
  // to `SURPLUS_PARALLEL_CALLS_PER_BUILD` (default 128; `1` restores the old one-at-a-time order). A queued
  // call may still be cancelled before spending; only durably resolved safe failures get a new attempt.
  const parallel = surplusParallelCallsPerBuild();
  const callSlots = createSurplusSlots(parallel);
  const turnSlots = createSurplusSlots(parallel);
  const activePermits = new Map<string, SurplusTurnPermit>();
  const releases = new WeakMap<object, () => void>();
  async function acquire(permit: SurplusTurnPermit, signal: AbortSignal) {
    const release = await callSlots.acquire(signal);
    releases.set(permit, release); activePermits.set(permit.callId, permit);
  }
  function release(permit: SurplusTurnPermit) { releases.get(permit)?.(); releases.delete(permit); activePermits.delete(permit.callId); }
  const issued = new WeakMap<object, { review: SurplusCapabilityReview; used: boolean; state: SurplusReviewedState; workload: Workload }>();
  return Object.freeze({ buildId: options.buildId, get model() { return model; }, estimatedMicroUsd: initial.selection.estimatedMicroUsd,
    runner(callbacks: Parameters<SurplusBuildSession['runner']>[0] = {}) {
      const failedModels = new WeakMap<object, Set<string>>();
      /** Failed attempts already reported by the per-attempt handler, so the stay-alive loop never counts one twice. */
      let attemptNotices = 0;
      const authorizedFallbacks = new WeakSet<object>();
      const marketRefusedPermits = new WeakSet<object>();
      /** Would the dispatch plan accept this model now? The same checks `authorize` makes, so a model is named next only if a turn can go to it (Q-3796). */
      function canDispatch(state: SurplusReviewedState, candidate: string, workload: Workload, at: number): boolean {
        try {
          const plan = planSurplusDispatchCandidate(eligibleSnapshot(state, workload, at, candidate, benchedModels), state.reviews, workload, at, state.floorContract);
          if (plan.status !== 'estimated_candidate' || !plan.selection) return false;
          const review = capability(state, plan.selection, at, workload);
          return !(isSurplusClaudeFamily(candidate) && (surplusFloorOfBuildBaseUrl(review.endpoint) ?? -1) < SURPLUS_CLAUDE_MIN_DISCOUNT_PCT);
        } catch { return false; }
      }
      async function authorize(params: RunTurnParams, previous?: SurplusTurnPermit) {
          if (terminalPolicyFailure) throw terminalPolicyFailure;
          // Q-3464: the route refused two different models — no further Surplus call in this build (the trip is per build).
          if (routeTrip) throw publicBuildEngineError('terminal_fold');
          if (stoodDownBeforeFirstAnswer) throw publicBuildEngineError('terminal_fold');
          const workload = estimate(params), state = await adapter.readState(), at = now();
          // A winning model stays sticky. Only a durably resolved safe failed turn may change it.
          // After a market refusal only the PAIR is out (surplusPairRefusals): the same model on another seller stays eligible.
          const excluded = previous ? new Set([...(failedModels.get(previous) ?? []), ...(marketRefusedPermits.has(previous) ? [] : [previous.model])]) : new Set<string>();
          for (const m of benchedModels) excluded.add(m);
          let snapshot = eligibleSnapshot(state, workload, at, previous ? undefined : model, excluded);
          let plan = planSurplusDispatchCandidate(snapshot, state.reviews, workload, at, state.floorContract);
          if ((plan.status !== 'estimated_candidate' || !plan.selection) && benchedModels.size > 0 && !previous) {
            // Q-3790: nothing has answered yet, so there is no half-written work to protect and no warm cache to keep —
            // reviving the model that just failed twice is a third and fourth wait for the same failure. Stand down.
            const everyBenchWasAnUnusableAnswer = [...benchedModels].every(m => (unusableAnswersByModel.get(m) ?? 0) > 0 && unusableAnswersByModel.get(m) === failuresByModel.get(m));
            if (standsDownBeforeFirstAnswer(answeredOnce, everyBenchWasAnUnusableAnswer)) { stoodDownBeforeFirstAnswer = true; throw publicBuildEngineError('terminal_fold'); }
            // Every alternative is benched: un-bench and retry on Surplus rather than refusing a build it has been serving.
            for (const m of benchedModels) excluded.delete(m);
            benchedModels.clear();
            snapshot = eligibleSnapshot(state, workload, at, undefined, excluded);
            plan = planSurplusDispatchCandidate(snapshot, state.reviews, workload, at, state.floorContract);
          }
          // DNA (z@ live 2026-10-29): the sticky model is the small flash scope model; a full build turn
          // (system+tools) can exceed its reviewed context/output, which filtered the ONLY allowed offer
          // and threw DISCOUNT_BUILD_UNAVAILABLE. Stickiness is a preference: move to another eligible
          // Surplus model (Surplus AI2/AI3) instead of refusing the build.
          if (!previous && (plan.status !== 'estimated_candidate' || !plan.selection)) {
            snapshot = eligibleSnapshot(state, workload, at, undefined, excluded);
            plan = planSurplusDispatchCandidate(snapshot, state.reviews, workload, at, state.floorContract);
          }
          if (plan.status !== 'estimated_candidate' || !plan.selection) return fail(plan.reason);
          const selectedModel = plan.selection.model;
          const review = capability(state, plan.selection, at, workload);
          // The request goes to the reviewed route; a Claude-family model is never sent on a floor below 90 (admin 2026-11-27).
          if (isSurplusClaudeFamily(selectedModel) && (surplusFloorOfBuildBaseUrl(review.endpoint) ?? -1) < SURPLUS_CLAUDE_MIN_DISCOUNT_PCT) return fail('weak_model_not_authorized');
          const requestRouting = adapter.routing(review);
          if (!requestRouting || requestRouting.provider !== review.providerId || (requestRouting.si_route as { objective?: unknown })?.objective !== 'price') return fail('price_objective_not_enforced');
          const frozenState = structuredClone({ ...state, snapshot });
          const permit: SurplusTurnPermit = Object.freeze({ buildId: options.buildId, callId: randomUUID(), model: selectedModel,
            providerId: plan.selection.providerId, offerId: plan.selection.offerId, endpoint: review.endpoint,
            priceGeneration: plan.snapshotVersion!, estimatedMicroUsd: plan.selection.estimatedMicroUsd, policyVersion: SURPLUS_BUILD_POLICY, maxTokens: params.maxTokens ?? 8192,
            requestRouting: Object.freeze({ ...requestRouting }),
            assertCurrent() {
              if (terminalPolicyFailure) throw terminalPolicyFailure;
              const checked = planSurplusDispatchCandidate(frozenState.snapshot, frozenState.reviews, workload, now(), frozenState.floorContract);
              if (checked.status !== 'estimated_candidate' || !checked.selection) return fail(checked.reason);
              capability(frozenState, { model: selectedModel, providerId: review.providerId, offerId: plan.selection!.offerId }, now(), workload);
            },
            validateResponse(raw: unknown) {
              const identity = adapter.identify(raw, selectedModel);
              if (identity.model !== selectedModel || identity.providerId !== review.providerId) return fail('returned_route_identity_mismatch');
              return identity.completion;
            },
          });
          adapter.bind?.(permit, state, review);
          issued.set(permit, { review, used: false, state: frozenState, workload });
          failedModels.set(permit, excluded);
          return permit;
      }
      const stayAlive = surplusStayAlivePolicy();
      const native = makeSurplusTurnRunner({
        authorize,
        timeoutMs: stayAlive.turnMs,
        async authorizeFallback(params, previous) {
          if (!authorizedFallbacks.delete(previous)) return undefined;
          return authorize(params, previous);
        },
        async dispatch(request, signal, permit) {
          await acquire(permit, signal);
          const grant = issued.get(permit);
          if (!grant || grant.used || grant.review.expiresAt <= now()) { release(permit); return fail('expired_or_replayed_dispatch'); }
          const rechecked = planSurplusDispatchCandidate(grant.state.snapshot, grant.state.reviews, grant.workload, now(), grant.state.floorContract);
          if (rechecked.status !== 'estimated_candidate' || !rechecked.selection) { release(permit); return fail(rechecked.reason); }
          try {
            capability(grant.state, { model: permit.model, providerId: permit.providerId, offerId: permit.offerId }, now(), grant.workload);
            grant.used = true; // An uncertain request is never automatically replayed.
            return await adapter.dispatch(request as unknown as Record<string, unknown>, signal, permit);
          }
          catch (error) { release(permit); throw error; }
        },
        async onResponse(raw, permit, result) {
          // DNA (z@ live 2026-10-30): a validated, identity-checked Surplus reply whose receipt could not be
          // settled (blocked/duplicate/conflict, or the audit store threw) used to poison the whole session:
          // that turn died with response_accounting_unavailable and every later turn with
          // previous_call_accounting_unavailable — killing a build that Surplus was answering fine.
          // Accounting is now non-fatal: the reply is kept, the cost is absorbed (user charge 0), and the
          // reason is logged for reconciliation. Billing never blocks inference.
          let receipt: TurnUsage['surplusReceipt'];
          try { receipt = await adapter.receipt(raw, permit, result); }
          catch (error) {
            console.warn(`[SURPLUS] receipt unavailable (non-fatal, absorbed): ${error instanceof Error ? error.message.slice(0, 120) : 'unknown'}`);
            release(permit);
            return undefined;
          }
          if (!isSurplusReceiptDecision(receipt) || !['chargeable', 'absorbed'].includes(receipt.status)) {
            const why = isSurplusReceiptDecision(receipt) ? `${receipt.status}:${receipt.reason}` : 'invalid_decision';
            console.warn(`[SURPLUS] receipt not settled (non-fatal, absorbed): ${why}`);
            release(permit);
            return isSurplusReceiptDecision(receipt) ? receipt : undefined;
          }
          return receipt;
        },
        async onFailure(raw, permit, error, failure) {
          // Q-3754: a failed dispatch names its cause (our own codes only), so the report can tell a timeout from an expired route.
          const cause = failure?.stage === 'dispatch' ? surplusDispatchCause(error) : undefined;
          // Refusal cannot be downgraded into generic poisoned-session availability on a later turn.
          if (failure?.reason === 'content_filter') terminalPolicyFailure = publicBuildEngineError('policy_refusal');
          // Recorded first: a retried attempt returns from inside the try below, and its retry must already skip the pair.
          const marketRefusal = isSurplusMarketRefusal(failure?.engineCode);
          if (marketRefusal) { recordSurplusPairRefusal(permit.model, permit.providerId, now()); marketRefusedPermits.add(permit); }
          // Q-3464: counted before the retry decision below, so the attempt that trips Surplus is never retried on a third model.
          let trippedNow: SurplusRouteTrip | undefined;
          if (!routeTrip && !marketRefusal && isSurplusRouteRefusal(failure)) {
            if (!routeRefusalModels.includes(permit.model)) routeRefusalModels.push(permit.model);
            if (routeRefusalModels.length >= SURPLUS_ROUTE_REFUSAL_DISTINCT_MODELS) {
              routeTrip = trippedNow = Object.freeze({ models: Object.freeze([...routeRefusalModels]), httpStatus: SURPLUS_ROUTE_REFUSAL_STATUS, stage: SURPLUS_ROUTE_REFUSAL_STAGE });
            }
          }
          const result: TurnResult = { text: '', toolUses: [], rawContent: [], stopReason: null, model: permit.model,
            // A FAILED attempt (Q-2920): it did not answer, so it is not "a provider that returned no usage".
            usage: { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, measured: false, failedAttempt: true } };
          let retry = false;
          try {
            if (failure && adapter.failure) {
              const resolution = await adapter.failure(raw, permit, result, failure);
              if (resolution.receipt) {
                result.usage.surplusReceipt = resolution.receipt;
                callbacks.onTurnComplete?.(result, 'SURPLUS');
              }
              // A retried attempt used to RETURN here, skipping the bench decision and the notice below — so a retried
              // refusal never reached the report (the Q-3019 class, on the adapter path production uses). It now falls
              // through and returns the retry at the end.
              if (resolution.canRetry === true && failure.attempt < 3 && !routeTrip) { authorizedFallbacks.add(permit); retry = true; }
            } else {
              result.usage.surplusReceipt = await adapter.receipt(raw, permit, result);
              callbacks.onTurnComplete?.(result, 'SURPLUS');
            }
          } catch (error) {
            // Unsettled failure accounting is absorbed (user charge 0) and logged; it never poisons the session.
            console.warn(`[SURPLUS] failure receipt unavailable (non-fatal, absorbed): ${error instanceof Error ? error.message.slice(0, 120) : 'unknown'}`);
          }
          finally { release(permit); }
          // A market refusal is about this (model, provider) PAIR, not the model: remember the pair and let the
          // selector pick the next one. Benching the model on it put a model that had just served 12 turns out of
          // the build (BR2525) and, pair by pair, killed sessions the market could still fill.
          const failures = (failuresByModel.get(permit.model) ?? 0) + (marketRefusal ? 0 : 1);
          failuresByModel.set(permit.model, failures);
          if (willNotPass(failure)) unusableAnswersByModel.set(permit.model, (unusableAnswersByModel.get(permit.model) ?? 0) + 1);
          const bench = !terminalPolicyFailure && !marketRefusal && (failures >= SURPLUS_FAILURES_BEFORE_BENCH || refusedOutright(failure?.httpStatus));
          let noOtherModel = false;
          if (bench) {
            benchedModels.add(permit.model);
            if (model === permit.model) {
              // Q-3754: only a model with a pair the market can still fill. qwen3-coder was named next while every one of its
              // sellers had just refused (remembered 20 min), so the next turn had nothing to dispatch to and fell to Weak.
              const at = now();
              // The state as it is NOW, the one `authorize` will read for the next turn (review of #4738): an offer or a
              // review can change after the session was created. The opening state stands in only if the read fails.
              const current = await adapter.readState().catch(() => initialState);
              const fillable = (current.snapshot?.offers ?? []).filter(o => !surplusPairRefused(o.model, o.providerId, at)).map(o => o.model);
              // Q-3796: and only a model the dispatch plan accepts. "The next turn moves to X" was written three times in
              // one build about a model the plan then refused, so the bench was cleared and the same model ran again.
              const workloadNow = issued.get(permit)?.workload ?? initialWorkload;
              const alt = nextStrongestSurplusModel(fillable.filter(m => canDispatch(current, m, workloadNow, at)), benchedModels, options.tier);
              if (alt) model = alt; else noOtherModel = true;
            }
          }
          // Q-3019 (failedbr #2478): a failed attempt was retried inside this session and reached the report only as a
          // slower "ok" call — the report said no engine wasted any time. It is now said, with codes only.
          attemptNotices++;
          notifyAttemptFailed(callbacks, { model: permit.model, stage: failure?.stage ?? 'dispatch', reason: failure?.reason ?? 'dispatch_failed',
            attempt: failure?.attempt ?? 1, ...(typeof failure?.httpStatus === 'number' ? { httpStatus: failure.httpStatus } : {}), ...(failure?.engineCode ? { engineCode: failure.engineCode } : {}), ...(cause && cause !== 'unknown' ? { cause } : {}), benched: bench, ...(bench && !routeTrip && model !== permit.model ? { nextModel: model } : {}), ...(bench && !routeTrip && noOtherModel ? { noOtherModel: true } : {}), ...(!bench && !terminalPolicyFailure && !routeTrip ? { sameModelRetry: true } : {}), ...(trippedNow ? { routeTripped: trippedNow } : {}) });
          if (retry) return { retry: true as const, receiptDurablyRecorded: true as const };
        },
        onProviderUsed: permit => { model = permit.model; answeredOnce = true; recordSurplusPairServed(permit.model, permit.providerId, now()); try { callbacks.onProviderUsed?.(permit); } catch { /* observation cannot hold the inference queue */ } },
        onTurnComplete(result, used) {
          try { callbacks.onTurnComplete?.(result, used); }
          finally { if (result.usage.surplusReceipt?.callId) {
            const permit = activePermits.get(result.usage.surplusReceipt.callId); if (permit) release(permit);
          } }
        },
      });
      return {
        // BR1992: what this Surplus session will call next, for RECORDS only (TurnRunner.plannedModel). Without it a
        // Surplus call stopped by the build's clock was filed under the request's Claude default
        // (`claude-sonnet-4-6`) on a Weak build that can never call Claude. Never sent to any provider.
        get plannedModel() { return model; },
        async runTurn(params: RunTurnParams) {
        // Queue the complete failed-turn boundary, not individual HTTP attempts. A normal
        // concurrent turn must authorize AFTER the prior fallback winner becomes sticky.
        // Waiting for a free slot behind other turns of the SAME build is not a Surplus failure: never time
        // it out into "engine unavailable" — each running turn is itself bounded by its own deadline.
        const releaseTurn = await turnSlots.acquire(params.signal);
        try {
          // DNA (failedbr A–C 2026-10-31, owner: "Surplus marna nahi chahiye"): a single transient
          // turn failure (timeout / transport / empty / unsettled) used to end the whole game build with
          // ENGINE_UNAVAILABLE after files were half-written. Keep the SAME Surplus session alive:
          // retry the turn with backoff and a fresh per-turn deadline (other Surplus models after a
          // benched one), so one Surplus run finishes the whole game. Only Stop, maintenance, policy
          // refusal, the build's own budget/deadline, or exhausting the retry budget end it.
          const policy = stayAlive;
          let lastError: unknown;
          const turnStartedAt = Date.now();
          for (let attempt = 0; attempt <= policy.retries; attempt++) {
            throwIfStopped(params.signal);
            const now0 = Date.now();
            const outer = params.deadlineAt ?? Infinity;
            if (attempt > 0 && outer - now0 < policy.minTurnMs) break;
            const deadlineAt = Math.min(outer, now0 + policy.turnMs);
            const noticesBefore = attemptNotices;
            try {
              // Q-3465: failed attempts and the waits between them come before this answer — fallback time of the turn.
              return addFallbackMs(await native.runTurn({ ...params, deadlineAt }), now0 - turnStartedAt);
            } catch (error) {
              lastError = error;
              if (!isSurplusTurnRetryable(error) || params.signal?.aborted || terminalPolicyFailure || routeTrip || stoodDownBeforeFirstAnswer) throw error;
              if (attempt >= policy.retries) break;
              const wait = policy.backoffMs[Math.min(attempt, policy.backoffMs.length - 1)];
              try { console.warn(`[SURPLUS] stay-alive: turn retry ${attempt + 1}/${policy.retries} in ${wait}ms`); } catch { /* best-effort */ }
              // Q-3019: a failed turn no per-attempt notice covered (a timeout, a transport death before dispatch) — once,
              // with its time and the wait before the next try. One failure is one notice, so the tally stays true.
              if (attemptNotices === noticesBefore) {
                notifyAttemptFailed(callbacks, { model, stage: 'turn', reason: publicBuildEngineSafeReason(error) ?? 'turn_failed',
                  attempt: attempt + 1, elapsedMs: Date.now() - now0, retryInMs: wait });
              }
              await raceStop(new Promise<void>(resolve => setTimeout(resolve, wait)), params.signal);
            }
          }
          throw lastError;
        } finally {
          releaseTurn();
        }
      } };
    },
  });
}

/**
 * One failed Surplus attempt, as the build report may show it (Q-3019). Codes only — never the raw provider text,
 * which stays behind the public wording (rawErrorDetail.ts).
 */
export interface SurplusAttemptFailure {
  model: string;
  /** 'dispatch' / 'response_validation' (one HTTP attempt) or 'turn' (the whole turn, retried by the stay-alive loop). */
  stage: string;
  reason: string;
  attempt: number;
  elapsedMs?: number;
  retryInMs?: number;
  /** The model was taken out of this build's rotation — the next turn starts on another model, with a cold cache. */
  benched?: boolean;
  nextModel?: string;
  /** The sticky model was benched and the dispatch plan accepts no other model (Q-3796): the report must not name a next one. */
  noOtherModel?: boolean;
  /** The attempt's HTTP status when the engine answered with one (Q-3234). A refused request (not 2xx) is said as such. */
  httpStatus?: number;
  /** The engine's own code for a refusal (`no_sellers_for_model`, `minimum_discount_not_met`) — code-shaped only. */
  engineCode?: string;
  /** Why a dispatch failed, from this codebase's own error codes (dispatchCause.ts, Q-3754) — never upstream text. */
  cause?: string;
  /** First failure of this model in the session: the retry stays on it, cache warm (Q-3019). */
  sameModelRetry?: boolean;
  /** Set on the ONE attempt that tripped Surplus for this build (Q-3464): the route refused a second distinct model. */
  routeTripped?: SurplusRouteTrip;
}

/** Why Surplus was skipped for the rest of one build (Q-3464). Model ids are admin-report data, never user-facing text. */
export interface SurplusRouteTrip {
  readonly models: readonly string[];
  readonly httpStatus: number;
  readonly stage: string;
}

/**
 * 🧯 THE ROUTE, NOT THE MODEL (failedbr #2525, Q-3464; admin decision 2026-11-27, option A). Six models answered the same
 * HTTP 404 at response_validation and were benched ONE BY ONE — 87 s and no work — because the per-model bench (Q-3234,
 * kept as it is for every other failure) only ever sees one model. One 404 can be a retired model id; the SAME 404 from a
 * second, different model is the route refusing, so Surplus is tripped for THIS build at that second model and the turn
 * falls open to the Weak chain. Owner's standing words, "Surplus marna nahi chahiye": the trip is per build only (it lives
 * on the build session), never global, never persisted — the next build tries Surplus afresh. A market refusal
 * (`no_sellers_for_model`, …) is one (model, seller) pair and is excluded; so is every other status and stage.
 */
export const SURPLUS_ROUTE_REFUSAL_DISTINCT_MODELS = 2;
export const SURPLUS_ROUTE_REFUSAL_STATUS = 404;
export const SURPLUS_ROUTE_REFUSAL_STAGE = 'response_validation';

/** Does this failed attempt count toward the route trip? PURE. */
export function isSurplusRouteRefusal(failure: Pick<SurplusAttemptFailure, 'stage' | 'httpStatus' | 'engineCode'> | undefined): boolean {
  return !!failure && failure.stage === SURPLUS_ROUTE_REFUSAL_STAGE && failure.httpStatus === SURPLUS_ROUTE_REFUSAL_STATUS
    && !isSurplusMarketRefusal(failure.engineCode);
}

/** The admin-report line that says why Surplus was skipped for the rest of the build. PURE. */
export function describeSurplusRouteTrip(trip: SurplusRouteTrip): string {
  return `Surplus skipped for the rest of THIS build: ${trip.models.length} different models (${trip.models.join(', ')}) each answered HTTP ${trip.httpStatus} at ${trip.stage} — the refusal is the route's, not one model's, so no further Surplus model is tried in this build (the next build tries Surplus again)`;
}

/**
 * A REFUSED request leaves the rotation at once (failedbr #2485, Q-3234; admin decision 2026-11-21, option A). The engine
 * answered HTTP 404 six times across three models — 85.5 s that returned nothing — because a refusal was treated like a blip
 * and retried on the same model first. A 4xx is the engine saying it will not serve this request, not a passing fault;
 * only "too many requests" (429) and "request timeout" (408) are passing, and keep the warm-cache retry. PURE.
 */
export function refusedOutright(httpStatus: number | undefined): boolean {
  return typeof httpStatus === 'number' && httpStatus >= 400 && httpStatus < 500 && httpStatus !== 408 && httpStatus !== 429;
}

/**
 * 🪫 SURPLUS STANDS DOWN WHEN ITS ONLY MODELS ANSWERED UNUSABLY BEFORE ITS FIRST GOOD ANSWER (Q-3790, failedbr #2622).
 *
 * The un-bench ("every alternative is benched: clear the bench and retry") exists so two blips do not cost a build its
 * Surplus engine. In #2622 it ran on something that was not a blip: the opening model ANSWERED (HTTP 200) with a
 * completion that could not be used, twice, and was benched; the model named next could not be dispatched; the bench
 * was cleared and the same model was asked the same thing a third and a fourth time — 120 s, 7% of the build's clock —
 * before the tier's own ladder did the whole build. A timeout may pass; the same model given the same request and
 * answering unusably is the same answer again, and so is an outright refusal (`willNotPass`). So: before any Surplus
 * model has answered usably in this build, and when every benched model was benched ONLY by such failures, Surplus stands down for the build and the ladder
 * starts at the second failure. A timeout, a dropped socket, or any failure after a first good answer keeps the
 * un-bench exactly as it was. `SURPLUS_STAND_DOWN_BEFORE_FIRST_ANSWER=off` restores the old loop. PURE.
 */
export function standsDownBeforeFirstAnswer(answeredOnce: boolean, everyBenchWasAnUnusableAnswer: boolean, env: NodeJS.ProcessEnv = process.env): boolean {
  if ((env['SURPLUS_STAND_DOWN_BEFORE_FIRST_ANSWER'] ?? '').trim().toLowerCase() === 'off') return false;
  return !answeredOnce && everyBenchWasAnUnusableAnswer;
}

/**
 * A failure asking again will not change: the engine answered and the answer could not be used, or it refused the
 * request outright (`refusedOutright`: a 4xx other than 408 / 429). A timeout, a dropped socket, a 5xx and a rate
 * limit may pass, and are not this. PURE.
 */
export function willNotPass(failure: { stage?: string; hasResponse?: boolean; httpStatus?: number } | undefined): boolean {
  return isUnusableAnswer(failure) || (failure?.hasResponse === true && refusedOutright(failure.httpStatus));
}

/** The engine answered (not a refusal, not a timeout) and the answer could not be used. PURE. */
export function isUnusableAnswer(failure: { stage?: string; hasResponse?: boolean; httpStatus?: number } | undefined): boolean {
  if (!failure || failure.stage !== 'response_validation' || failure.hasResponse !== true) return false;
  return failure.httpStatus === undefined || (failure.httpStatus >= 200 && failure.httpStatus < 300);
}

/** A model leaves this build's rotation only at this many failures (Q-3019: once was a cold-cache switch per blip). */
export const SURPLUS_FAILURES_BEFORE_BENCH = 2;

/** Plain words for the report: what failed, what it cost, what happens next. PURE. */
export function describeSurplusAttemptFailure(f: SurplusAttemptFailure): string {
  // An answer that was never a completion is not an "invalid completion": a refused request is named by its status.
  const refused = typeof f.httpStatus === 'number' && (f.httpStatus < 200 || f.httpStatus >= 300);
  const parts = [`Surplus attempt ${f.attempt} on ${f.model} failed (${f.stage}: ${refused ? `the engine refused the request, HTTP ${f.httpStatus}${f.engineCode ? ` (code ${f.engineCode})` : ''}` : f.reason}${f.cause ? `, cause ${f.cause}` : ''})`];
  if (typeof f.elapsedMs === 'number') parts.push(`after ${Math.round(f.elapsedMs / 100) / 10}s`);
  if (f.benched) parts.push(f.nextModel ? `— ${f.model} is benched for this build; the next turn moves to ${f.nextModel}, whose cache is cold`
    : f.noOtherModel ? `— ${f.model} has failed enough to be benched, and no other model can be dispatched: the next turn either asks it again or leaves Surplus`
    : `— ${f.model} is benched for this build`);
  if (f.sameModelRetry) parts.push(`— retried on the same model (its cache stays warm); a second failure benches it`);
  if (typeof f.retryInMs === 'number') parts.push(`— retrying in ${Math.round(f.retryInMs / 1000)}s`);
  if (f.routeTripped) parts.push(`· ${describeSurplusRouteTrip(f.routeTripped)}`);
  return parts.join(' ');
}

function notifyAttemptFailed(callbacks: { onAttemptFailed?: (f: SurplusAttemptFailure) => void } | undefined, f: SurplusAttemptFailure): void {
  try { callbacks?.onAttemptFailed?.(f); } catch { /* an observation never holds the inference queue */ }
}

export const SURPLUS_PARALLEL_CALLS_DEFAULT = 128;
export const SURPLUS_PARALLEL_CALLS_MAX = 1024;
/** How many model calls of ONE build may be in flight at once. `1` = the old strict one-at-a-time order. */
export function surplusParallelCallsPerBuild(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.SURPLUS_PARALLEL_CALLS_PER_BUILD?.trim();
  const n = Number(raw);
  return raw && Number.isInteger(n) && n >= 1 ? Math.min(n, SURPLUS_PARALLEL_CALLS_MAX) : SURPLUS_PARALLEL_CALLS_DEFAULT;
}

/** A counting semaphore: at most `limit` holders, FIFO, Stop-aware. A waiter that is stopped leaves the line
 * without taking a slot; every release is idempotent so a double release can never admit an extra caller. */
export function createSurplusSlots(limit: number) {
  let active = 0;
  const waiting: Array<() => void> = [];
  const next = () => {
    while (active < limit && waiting.length) { active++; waiting.shift()!(); }
  };
  const releaser = () => { let done = false; return () => { if (done) return; done = true; active--; next(); }; };
  return {
    get active() { return active; },
    get waiting() { return waiting.length; },
    async acquire(signal?: AbortSignal): Promise<() => void> {
      throwIfStopped(signal);
      if (active < limit && waiting.length === 0) { active++; return releaser(); }
      let admit!: () => void;
      const admitted = new Promise<void>(resolve => { admit = resolve; });
      let granted = false;
      const entry = () => { granted = true; admit(); };
      waiting.push(entry);
      try { await raceStop(admitted, signal); throwIfStopped(signal); }
      catch (error) {
        const at = waiting.indexOf(entry);
        if (at >= 0) waiting.splice(at, 1);
        else if (granted) { active--; next(); }
        throw error;
      }
      return releaser();
    },
  };
}

/** Owner 2026-10-31: one Surplus run finishes the whole build. Env-tunable, safe defaults. */
export function surplusStayAlivePolicy(env: NodeJS.ProcessEnv = process.env) {
  const num = (v: string | undefined, d: number, lo: number, hi: number) => {
    const n = Number(v); return Number.isFinite(n) && v?.trim() ? Math.min(hi, Math.max(lo, Math.floor(n))) : d;
  };
  // Unit suites pin single-turn failure semantics; they opt in via SURPLUS_TURN_RETRIES explicitly.
  const off = /^(0|off|false|no)$/i.test(env.SURPLUS_STAY_ALIVE?.trim() ?? '') ||
    (Boolean(env.VITEST) && !env.SURPLUS_TURN_RETRIES?.trim());
  return Object.freeze({
    retries: off ? 0 : num(env.SURPLUS_TURN_RETRIES, 5, 0, 10),
    turnMs: num(env.SURPLUS_TURN_TIMEOUT_MS, env.VITEST && !env.SURPLUS_TURN_RETRIES?.trim() ? 120_000 : 240_000, 30_000, 600_000),
    minTurnMs: 20_000,
    backoffMs: [2_000, 5_000, 10_000, 20_000, 30_000],
  });
}

/** Transient Surplus deaths only. Stop / maintenance / policy / build budget are terminal. */
export function isSurplusTurnRetryable(error: unknown): boolean {
  try {
    if (!error || typeof error !== 'object') return false;
    if (error instanceof BuildStoppedError || error instanceof AiMaintenanceError) return false;
    const msg = String((error as Error).message ?? '');
    if (msg === BUDGET_REACHED_MESSAGE || msg === BUDGET_EXHAUSTED_MESSAGE) return false;
    if (error instanceof PublicBuildEngineError) return publicBuildEngineSafeReason(error) !== 'policy_refusal';
    return error instanceof SurplusBuildUnavailableError;
  } catch { return false; }
}
