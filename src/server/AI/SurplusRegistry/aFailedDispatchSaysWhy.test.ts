/**
 * 🔎 A FAILED SURPLUS DISPATCH SAYS WHY, AND A BENCHED MODEL HANDS OVER TO ONE THE MARKET CAN FILL (Q-3754, failedbr
 * #2558–#2561, PUBG game 2026-11-27).
 *
 * The report: qwen3-coder's sellers refused (`minimum_discount_not_met`, remembered 20 min), glm-5.3 failed twice at
 * "dispatch: dispatch_failed" and was benched — and the notice named qwen3-coder as the next model, whose every seller had
 * just refused. The next turn had nothing to dispatch to and the build fell mid-turn to the Weak chain. And the report could
 * not say WHY glm-5.3's dispatch failed: a timeout, an unreachable engine, an expired route review and a request that outgrew
 * the reviewed context all read the same.
 * These tests run the real session (createSurplusBuildSession + the real turn runner) against a fake market.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
vi.mock('../../lib/aiMaintenance', () => ({ assertAiAvailable: vi.fn(async () => {}), aiMaintenanceStore: { onChange: () => () => {} }, AiMaintenanceError: class extends Error {} }));
import { evaluateSurplusReceipt } from './receiptPolicy';
import type { SurplusTurnPermit } from '../../AgentV3/providers/SurplusTurnRunner';
import { describeSurplusAttemptFailure, type SurplusAttemptFailure, createSurplusBuildSession, SurplusBuildUnavailableError, type SurplusReviewedAdapter, type SurplusReviewedState } from './buildSession';
import { recordSurplusPairRefusal, resetSurplusPairRefusalsForTests } from './surplusPairRefusals';
import { surplusDispatchCause, SURPLUS_DISPATCH_GUARD_CAUSES } from './dispatchCause';
import { SurplusBuildTransportError } from './transport';
import { tagScopeFailure } from '../../AgentV3/scopeFailureDiagnostic';

const now = 1800000000000;
const W = 'https://api.surplusintelligence.ai/min90/v1';
function offer(model: string, providerId: string, input: string) {
  return { model, offerId: `offer-${model}-${providerId}`, providerId, available: true, healthy: true, trusted: true, providerTrustConfirmed: true, trustObservedAt: now,
    discountPct: 99, rates: { input, output: input }, referenceRates: { input: '100', output: '100' }, unit: 'unverified' as const, observedAt: now, upstreamGeneratedAt: null,
    sourceDate: now, sourceAgeSeconds: 0, cacheMaxAgeSeconds: 30, sourceUrl: `https://www.surplusintelligence.ai/api/markets/${model}` };
}
function state(pairs: Array<[string, string, string]>): SurplusReviewedState {
  return {
    snapshot: { version: 'generation', startedAt: now, observedAt: now, expiresAt: now + 300000, models: [...new Set(pairs.map(p => p[0]))], offers: pairs.map(([m, p, r]) => offer(m, p, r)) },
    reviews: { quality: pairs.map(([model, providerId]) => ({ binding: 'model-provider' as const, model, providerId, benchmarkId: 'bench', cohort: 'coding', approved: true, artifactSha256: 'a'.repeat(64), reviewedAt: now - 1, expiresAt: now + 300000 })),
      pricingContract: { unit: 'micro-usd-per-million', sourceUrl: 'https://www.surplusintelligence.ai/docs/pricing', reviewedAt: now - 1, expiresAt: now + 300000 }, accountAndPrivacyReviewedUntil: now + 300000 },
    capabilities: pairs.map(([model, providerId]) => ({ reviewId: `cap-${model}-${providerId}`, model, modelVersion: 'reviewed-v1', providerId, reviewedAt: now - 1, expiresAt: now + 300000, contextTokens: 200000, maxOutputTokens: 8192,
      tools: true, parallelTools: true, transcriptRoundTrip: true, providerPinVerified: true, returnedIdentityVerified: true, reportedChargeContractVerified: true, endpoint: W })),
    floorContract: { kind: 'observation-only-provider-request-time-floor', endpoint: W, reviewId: 'floor', reviewedAt: now - 1, expiresAt: now + 300000, providerPin: 'top-level-provider', objective: 'price', marketplaceOnly: true, allowFallbacks: false },
  } as SurplusReviewedState;
}
const params = { model: 'ignored', system: 'build', messages: [{ role: 'user' as const, content: 'Make app' }], tools: [], maxTokens: 100 };
function receipt(permit: SurplusTurnPermit) {
  const binding = { buildId: permit.buildId, callId: permit.callId, accountId: 'account', modelId: permit.model, modelVersion: 'reviewed-v1', providerId: permit.providerId, endpoint: permit.endpoint, offerId: null, startedAt: now - 1 };
  return evaluateSurplusReceipt({ provider: 'surplus', product: 'app-builder', binding, disposition: 'accepted', now,
    receipt: { ...binding, kind: 'validated-surplus-response', identitySource: 'server-dispatch-id', receiptId: permit.callId, requestId: permit.callId, currency: 'USD', buyerCostMicro: '1', costSource: 'usage.buyer_cost_micro', responseComplete: true, receivedAt: now, evidenceSha256: 'b'.repeat(64), additionalCharges: 'none', usage: { semantics: 'disjoint-token-counts-v1', mappingReviewId: 'mapping', tokens: { input: '10', output: '2', cacheRead: '0', cacheWrite: '0', reasoning: '0' } } },
    tariff: { kind: 'reviewed-official-provider-tariff', snapshotId: 'tariff', sourceUrl: 'https://official.example/pricing', artifactSha256: 'c'.repeat(64), reviewId: 'tariff-review', reviewedAt: now - 2, reviewExpiresAt: now + 300000, effectiveFrom: now - 10, effectiveUntil: null, observedAt: now - 3, surplusModelId: permit.model, surplusModelVersion: 'reviewed-v1', officialModelId: permit.model, officialModelVersion: 'v1', modelMappingReviewId: 'model-mapping', usageMappingReviewId: 'mapping', currency: 'USD', billingBasis: 'tokens-only', usdPerMillionTokens: { input: '1', output: '2', cacheRead: '0.1', cacheWrite: 'not-supported', reasoning: '2' } },
  });
}
/** A market where `dead` pairs answer Surplus's documented 404 and every other pair serves. */
function market(pairs: Array<[string, string, string]>, dead: Set<string>, code = 'no_sellers_for_model', throws: Record<string, () => Error> = {}) {
  const s = state(pairs);
  const calls: string[] = [];
  const adapter: SurplusReviewedAdapter = {
    readState: vi.fn(async () => s),
    routing: review => ({ provider: review.providerId, si_route: { objective: 'price' } }),
    dispatch: vi.fn(async (request: Record<string, unknown>) => {
      const pair = `${request.model}/${request.provider}`;
      calls.push(pair);
      if (throws[pair]) throw throws[pair]();
      if (dead.has(pair)) return { status: 404, body: { error: { type: 'invalid_request_error', code }, request_id: 'r1' }, _pair: pair };
      return { model: request.model, _pair: pair, choices: [{ message: { role: 'assistant', content: 'done' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 2 } };
    }),
    identify: (raw: any) => {
      if (raw?.status === 404) throw new Error('refused');
      const [model, providerId] = String(raw._pair).split('/');
      return { model, providerId, completion: raw };
    },
    receipt: vi.fn(async (_raw, permit) => receipt(permit)),
    failure: vi.fn(async () => ({ canRetry: false })),   // an uncertain dispatch is never replayed inside the call
  };
  const make = () => createSurplusBuildSession({ buildId: `build-${Math.random()}`, tier: 'weak', enabled: true, adapter, now: () => now });
  return { make, calls };
}

beforeEach(() => resetSurplusPairRefusalsForTests());

describe('🔴 the #2558 sequence: a benched model hands over to a model the market can still fill', () => {
  const pairs: Array<[string, string, string]> = [['qwen3-coder', 'bedrock', '1'], ['glm-5.3', 'zai', '1'], ['glm-5.3-flash', 'mistral', '1']];
  it('qwen3-coder\'s seller refused; glm-5.3 fails twice and is benched; the next model is glm-5.3-flash, never qwen3-coder', async () => {
    process.env.SURPLUS_TURN_RETRIES = '3';
    try {
      recordSurplusPairRefusal('qwen3-coder', 'bedrock', now);                 // refused a moment ago, out for 20 minutes
      const { make, calls } = market(pairs, new Set(), 'minimum_discount_not_met', { 'glm-5.3/zai': () => new SurplusBuildTransportError('network') });
      const seen: SurplusAttemptFailure[] = [];
      const r = await (await make()).runner({ onAttemptFailed: f => seen.push(f) }).runTurn(params as any);
      expect(r.text).toBe('done');
      const benched = seen.find(f => f.benched);
      expect(benched).toMatchObject({ model: 'glm-5.3', nextModel: 'glm-5.3-flash' });
      expect(calls).not.toContain('qwen3-coder/bedrock');
      expect(calls[calls.length - 1]).toBe('glm-5.3-flash/mistral');
    } finally { delete process.env.SURPLUS_TURN_RETRIES; }
  }, 30000);
});

describe('🔎 a failed dispatch names its cause — this codebase\'s own codes, never upstream text', () => {
  it('the notice of the #2558 failure says it was the network, not just "dispatch_failed"', async () => {
    process.env.SURPLUS_TURN_RETRIES = '3';
    try {
      const { make } = market([['glm-5.3', 'zai', '1'], ['glm-5.3-flash', 'mistral', '1']], new Set(), 'x', { 'glm-5.3/zai': () => new SurplusBuildTransportError('network') });
      const seen: SurplusAttemptFailure[] = [];
      await (await make()).runner({ onAttemptFailed: f => seen.push(f) }).runTurn(params as any);
      expect(seen[0]).toMatchObject({ model: 'glm-5.3', stage: 'dispatch', reason: 'dispatch_failed', cause: 'transport_network' });
      expect(describeSurplusAttemptFailure(seen[0])).toMatch(/^Surplus attempt 1 on glm-5\.3 failed \(dispatch: dispatch_failed, cause transport_network\)/);
    } finally { delete process.env.SURPLUS_TURN_RETRIES; }
  }, 30000);
  it('each kind of failure has its own cause', () => {
    expect(surplusDispatchCause(new SurplusBuildTransportError('response'))).toBe('transport_response');
    expect(surplusDispatchCause(new SurplusBuildUnavailableError('expired_or_replayed_dispatch'))).toMatch(/^unavailable_/);
    expect(surplusDispatchCause(tagScopeFailure(new Error('x'), { stage: 'reservation', reason: 'reservation_failed' }))).toBe('reservation_failed');
    expect(surplusDispatchCause(new Error('Surplus converted request exceeds reviewed capability'))).toBe('request_exceeds_reviewed_context');
    expect(surplusDispatchCause(new Error('Surplus route review expired before dispatch'))).toBe('route_review_expired');
    const abort = new Error('The operation was aborted'); abort.name = 'AbortError';
    expect(surplusDispatchCause(abort)).toBe('aborted');
  });
  // Q-3804 (failedbr #2623): three compound guards shared the cause `route_review_expired`, so a report could not tell an
  // expired review from a changed price observation, a plan that moved to another route, a permit mismatch or a stop.
  it('no two dispatch guards share a cause: each guard is one condition with its own name', () => {
    const causes = Object.values(SURPLUS_DISPATCH_GUARD_CAUSES);
    expect(new Set(causes).size).toBe(causes.length);
    expect(Object.keys(SURPLUS_DISPATCH_GUARD_CAUSES).filter(m => / or /.test(m)).sort()).toEqual(['Surplus API key missing or invalid for live builder', 'Unissued or replayed Surplus dispatch']);
    expect(surplusDispatchCause(new Error('Surplus price observation changed since the permit'))).toBe('price_observation_changed');
    expect(surplusDispatchCause(new Error('Surplus dispatch plan now selects another route'))).toBe('plan_selects_another_route');
    expect(surplusDispatchCause(new Error('Surplus dispatch plan no longer has a candidate'))).toBe('plan_has_no_candidate');
    expect(surplusDispatchCause(new Error('Surplus dispatch does not match its permit'))).toBe('permit_mismatch');
    expect(surplusDispatchCause(new Error('Surplus dispatch stopped before it was sent'))).toBe('stopped_before_send');
    expect(surplusDispatchCause(new Error('Surplus route review expired during reservation'))).toBe('route_review_expired_during_reservation');
  });

  it('upstream text never becomes a cause: anything not ours is "unknown", and "unknown" is left out of the notice', async () => {
    expect(surplusDispatchCause(new Error('socket hang up at 10.0.0.7 key=sk-secret'))).toBe('unknown');
    const line = describeSurplusAttemptFailure({ model: 'm', stage: 'dispatch', reason: 'dispatch_failed', attempt: 1 });
    expect(line).toBe('Surplus attempt 1 on m failed (dispatch: dispatch_failed)');
  });
  it('🔒 every guard the production adapter throws while dispatching has a cause (a new guard fails here until it is named)', () => {
    const adapter = readFileSync('src/server/AI/SurplusRegistry/productionAdapter.ts', 'utf8');
    const start = adapter.indexOf('    async dispatch(request, signal, permit) {');
    const end = adapter.indexOf('    identify(raw, expectedModel?: string) {', start);
    expect(start).toBeGreaterThan(0); expect(end).toBeGreaterThan(start);
    const live = adapter.slice(adapter.indexOf('function assertLive('), adapter.indexOf('function reviewedEvidence('));
    const messages = [...(adapter.slice(start, end) + live).matchAll(/new Error\('([^']+)'\)/g)].map(m => m[1]);
    expect(messages.length).toBeGreaterThanOrEqual(6);
    expect(messages.filter(m => !SURPLUS_DISPATCH_GUARD_CAUSES[m])).toEqual([]);
  });
});
