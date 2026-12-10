// 🪫 SURPLUS STANDS DOWN WHEN EVERYTHING IS BENCHED BEFORE ITS FIRST ANSWER (Q-3790, failedbr #2622).
//
// The report: Surplus was admitted, its opening model returned an invalid completion at +16 s and again at +57 s and was
// benched, the model named next could not be dispatched, the bench was cleared, and the SAME model failed at +83 s and
// +120 s. Only then did the tier's own ladder start. Four waits for one failure, before a single file.
// A timeout is different: it may pass, and the un-bench that waits for it is kept (aRetriedAttemptIsReported.test.ts).
// Reversion: drop the `standsDownBeforeFirstAnswer` line from `authorize` and the first test dispatches four times.
import { describe, expect, it, vi } from 'vitest';
vi.mock('../../lib/aiMaintenance', () => ({ assertAiAvailable: vi.fn(async () => {}), aiMaintenanceStore: { onChange: () => () => {} }, AiMaintenanceError: class extends Error {} }));
import { createSurplusBuildSession, describeSurplusAttemptFailure, standsDownBeforeFirstAnswer, isUnusableAnswer, willNotPass, type SurplusAttemptFailure, type SurplusReviewedAdapter, type SurplusReviewedState } from './buildSession';

// The same reviewed-state fixture as surplusUnsettledAbsorb.test.ts.
const now = 1800000000000;
const offer = (model: string, rate: string) => ({ model, offerId: `offer-${model}`, providerId: 'provider-a', available: true, healthy: true, trusted: true, providerTrustConfirmed: true, trustObservedAt: now,
  discountPct: 95, rates: { input: rate, output: rate }, referenceRates: { input: '100', output: '100' }, unit: 'unverified' as const, observedAt: now, upstreamGeneratedAt: null, sourceDate: now, sourceAgeSeconds: 0, cacheMaxAgeSeconds: 30, sourceUrl: `https://www.surplusintelligence.ai/api/markets/${model}` });
function state(models: string[]): SurplusReviewedState {
  return {
    snapshot: { version: 'generation', startedAt: now, observedAt: now, expiresAt: now + 300000, models, offers: models.map((m, i) => offer(m, String(i + 1))) } as never,
    reviews: { quality: models.map(model => ({ binding: 'model-provider', model, providerId: 'provider-a', benchmarkId: 'bench', cohort: 'coding', approved: true, artifactSha256: 'a'.repeat(64), reviewedAt: now - 1, expiresAt: now + 300000 })), pricingContract: { unit: 'micro-usd-per-million', sourceUrl: 'https://www.surplusintelligence.ai/docs/pricing', reviewedAt: now - 1, expiresAt: now + 300000 }, accountAndPrivacyReviewedUntil: now + 300000 } as never,
    capabilities: models.map(model => ({ reviewId: 'capability', model, modelVersion: 'reviewed-v1', providerId: 'provider-a', reviewedAt: now - 1, expiresAt: now + 300000, contextTokens: 200000, maxOutputTokens: 8192, tools: true, parallelTools: true, transcriptRoundTrip: true, providerPinVerified: true, returnedIdentityVerified: true, reportedChargeContractVerified: true, endpoint: 'https://api.surplusintelligence.ai/min90/v1' as const })),
    floorContract: { kind: 'observation-only-provider-request-time-floor', endpoint: 'https://api.surplusintelligence.ai/min90/v1', reviewId: 'floor', reviewedAt: now - 1, expiresAt: now + 300000, providerPin: 'top-level-provider', objective: 'price', marketplaceOnly: true, allowFallbacks: false },
  };
}
const params = { model: 'x', system: 'build', messages: [{ role: 'user' as const, content: 'Make app' }], tools: [], maxTokens: 100 };
function setup(models: string[], failFirst: boolean | number, receiptThrows = false) {
  const failures = failFirst === true ? 1 : failFirst === false ? 0 : failFirst;
  const s = state(models); let calls = 0;
  const adapter: SurplusReviewedAdapter = {
    readState: vi.fn(async () => s),
    routing: review => ({ provider: review.providerId, si_route: { objective: 'price' } }),
    dispatch: vi.fn(async (req: Record<string, unknown>) => {
      if (calls++ < failures) throw new Error('build budget hit mid-flight');
      return { model: req.model, choices: [{ message: { role: 'assistant', content: 'done' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 2 } };
    }),
    identify: (raw: unknown) => { const r = raw as { model: string }; return { model: r.model, providerId: 'provider-a', completion: raw as never }; },
    receipt: vi.fn(async () => { if (receiptThrows) throw new Error('receipt store unavailable'); return undefined; }),
  };
  return { adapter, make: () => createSurplusBuildSession({ buildId: 'b', tier: 'weak', enabled: true, adapter, now: () => now }) };
}

const dispatches = (adapter: SurplusReviewedAdapter) => (adapter.dispatch as ReturnType<typeof vi.fn>).mock.calls.length;
const answer = (req: Record<string, unknown>) => ({ model: req.model, choices: [{ message: { role: 'assistant', content: 'done' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 2 } });
/** #2622's failure: the engine answers, HTTP 200, and the completion cannot be used. */
const unusable = (req: Record<string, unknown>) => ({ model: req.model, choices: [{ message: { role: 'assistant', content: 'x', tool_calls: [{ id: 't1', type: 'function', function: { name: 'not_a_tool', arguments: '{' } }] }, finish_reason: 'tool_calls' }], usage: { prompt_tokens: 10, completion_tokens: 2 } });
/** A session whose dispatch follows a script: 'bad' = unusable answer, 'timeout' = it threw, 'ok' = a good answer. The last entry repeats. */
function scripted(models: string[], script: Array<'bad' | 'timeout' | 'ok'>) {
  const s = setup(models, 0);
  let n = 0;
  (s.adapter.dispatch as ReturnType<typeof vi.fn>).mockImplementation(async (req: Record<string, unknown>) => {
    const step = script[Math.min(n++, script.length - 1)];
    if (step === 'timeout') throw new Error('timeout');
    return step === 'bad' ? unusable(req) : answer(req);
  });
  return s;
}

describe('before its first good answer, Surplus does not ask a model that answered unusably a third time', () => {
  it("#2622's shape: one dispatchable model, an unusable answer every time: two tries, then it stands down (it was four)", async () => {
    const { adapter, make } = scripted(['model-a'], ['bad']);
    const session = await make();
    const seen: SurplusAttemptFailure[] = [];
    const r = session!.runner({ onAttemptFailed: f => seen.push(f) });
    for (let turn = 0; turn < 4; turn++) await expect(r.runTurn(params)).rejects.toThrow();
    expect(seen.map(f => [f.stage, f.reason])).toEqual([['response_validation', 'invalid_completion'], ['response_validation', 'invalid_completion']]);
    expect(dispatches(adapter)).toBe(2);
  });

  it('standing down is final for the build: a later turn does not dispatch either', async () => {
    const { adapter, make } = scripted(['model-a'], ['bad', 'bad', 'ok']); // it would have answered on a third try
    const session = await make(); const runner = session!.runner();
    for (let turn = 0; turn < 5; turn++) await expect(runner.runTurn(params)).rejects.toThrow();
    expect(dispatches(adapter)).toBe(2);
  });

  it('a second model is still tried first: the bench moves on, it does not stand down', async () => {
    const { make } = scripted(['model-a', 'model-b'], ['bad', 'bad', 'ok']);
    const session = await make(); const runner = session!.runner();
    await expect(runner.runTurn(params)).rejects.toThrow();
    await expect(runner.runTurn(params)).rejects.toThrow();
    await expect(runner.runTurn(params)).resolves.toMatchObject({ text: 'done', model: 'model-b' });
  });

  it('a timeout is not an answer: two timeouts are still un-benched and the third try serves the build', async () => {
    const { adapter, make } = scripted(['model-a'], ['timeout', 'timeout', 'ok']);
    const session = await make(); const runner = session!.runner();
    await expect(runner.runTurn(params)).rejects.toThrow();
    await expect(runner.runTurn(params)).rejects.toThrow();
    await expect(runner.runTurn(params)).resolves.toMatchObject({ text: 'done', model: 'model-a' });
    expect(dispatches(adapter)).toBe(3);
  });

  it('one timeout and one unusable answer is not "only unusable answers": still un-benched', async () => {
    const { make } = scripted(['model-a'], ['timeout', 'bad', 'ok']);
    const session = await make(); const runner = session!.runner();
    await expect(runner.runTurn(params)).rejects.toThrow();
    await expect(runner.runTurn(params)).rejects.toThrow();
    await expect(runner.runTurn(params)).resolves.toMatchObject({ text: 'done' });
  });

  it('after a first good answer nothing changes: a build Surplus has been serving keeps its engine', async () => {
    const { make } = scripted(['model-a'], ['ok', 'bad', 'bad', 'ok']);
    const session = await make(); const runner = session!.runner();
    await expect(runner.runTurn(params)).resolves.toMatchObject({ text: 'done' });
    await expect(runner.runTurn(params)).rejects.toThrow();
    await expect(runner.runTurn(params)).rejects.toThrow(); // benched here
    await expect(runner.runTurn(params)).resolves.toMatchObject({ text: 'done', model: 'model-a' });
  });

  it('an outright refusal is the same class: one model refusing HTTP 404 is asked once, not once per turn', async () => {
    const s = setup(['model-a'], 0);
    (s.adapter.dispatch as ReturnType<typeof vi.fn>).mockImplementation(async () => ({ status: 404 }));
    s.adapter.identify = (raw: unknown) => { if ((raw as { status?: number })?.status === 404) throw new Error('Surplus response route or capabilities did not match (http_404)'); return { model: 'model-a', providerId: 'provider-a', completion: raw as never }; };
    const session = await s.make(); const runner = session!.runner();
    for (let turn = 0; turn < 4; turn++) await expect(runner.runTurn(params)).rejects.toThrow();
    expect(dispatches(s.adapter)).toBe(1);
  });

  it('what will not pass on a retry: an unusable answer or an outright refusal; never a timeout, a 5xx or a rate limit', () => {
    expect(willNotPass({ stage: 'response_validation', hasResponse: true, httpStatus: 200 })).toBe(true);
    expect(willNotPass({ stage: 'response_validation', hasResponse: true, httpStatus: 404 })).toBe(true);
    expect(willNotPass({ stage: 'response_validation', hasResponse: true, httpStatus: 429 })).toBe(false);
    expect(willNotPass({ stage: 'response_validation', hasResponse: true, httpStatus: 503 })).toBe(false);
    expect(willNotPass({ stage: 'dispatch', hasResponse: false })).toBe(false);
  });

  it('what counts as an unusable answer: the engine answered 2xx and validation refused it', () => {
    expect(isUnusableAnswer({ stage: 'response_validation', hasResponse: true, httpStatus: 200 })).toBe(true);
    expect(isUnusableAnswer({ stage: 'response_validation', hasResponse: true })).toBe(true);
    expect(isUnusableAnswer({ stage: 'response_validation', hasResponse: true, httpStatus: 404 })).toBe(false); // a refusal: Q-3234's rule
    expect(isUnusableAnswer({ stage: 'dispatch', hasResponse: false })).toBe(false);
    expect(isUnusableAnswer(undefined)).toBe(false);
  });

  it('the kill switch restores the old loop', async () => {
    expect(standsDownBeforeFirstAnswer(false, true, {})).toBe(true);
    expect(standsDownBeforeFirstAnswer(true, true, {})).toBe(false);
    expect(standsDownBeforeFirstAnswer(false, false, {})).toBe(false);
    expect(standsDownBeforeFirstAnswer(false, true, { SURPLUS_STAND_DOWN_BEFORE_FIRST_ANSWER: 'off' })).toBe(false);
    vi.stubEnv('SURPLUS_STAND_DOWN_BEFORE_FIRST_ANSWER', 'off');
    try {
      const { adapter, make } = scripted(['model-a'], ['bad']);
      const session = await make(); const runner = session!.runner();
      for (let turn = 0; turn < 4; turn++) await expect(runner.runTurn(params)).rejects.toThrow();
      expect(dispatches(adapter)).toBe(4);
    } finally { vi.unstubAllEnvs(); }
  });
});

// 🗣 Q-3796 (failedbr #2621 and #2622). The report said "the next turn moves to <model>" three times in one build; the
// dispatch plan refused that model each time, the bench was cleared and the same model ran again. A next model is named
// only when the plan accepts it. Reversion: drop the `canDispatch` filter and the first test names model-b.
describe('a next model is named only when a turn can go to it (Q-3796)', () => {
  it('the model listed next has no usable review: no next model is named, and the notice says so', async () => {
    const s = scripted(['model-a', 'model-b'], ['timeout', 'timeout', 'ok']);
    const st = await s.adapter.readState();
    // model-b is offered, but its capability review has run out: the plan will not dispatch to it.
    for (const c of st.capabilities) if (c.model === 'model-b') (c as { expiresAt: number }).expiresAt = now - 1;
    const session = await s.make();
    const seen: SurplusAttemptFailure[] = [];
    const runner = session!.runner({ onAttemptFailed: f => seen.push(f) });
    await runner.runTurn(params).catch(() => undefined);
    await runner.runTurn(params).catch(() => undefined);
    const benched = seen.find(f => f.benched);
    expect(benched).toBeDefined();
    expect(benched!.nextModel).toBeUndefined();
    expect(benched!.noOtherModel).toBe(true);
    expect(describeSurplusAttemptFailure(benched!)).not.toMatch(/the next turn moves to/);
    expect(describeSurplusAttemptFailure(benched!)).toMatch(/no other model can be dispatched/);
  });
  it('the review runs out AFTER the session was created: the state read now decides, not the opening one', async () => {
    const s = scripted(['model-a', 'model-b'], ['timeout', 'timeout', 'ok']);
    const session = await s.make();
    // model-b was dispatchable when the session opened; its review has since run out.
    // A separate object, so the session's opening state is untouched and only a fresh read can see the change.
    const later = structuredClone(await s.adapter.readState());
    for (const c of later.capabilities) if (c.model === 'model-b') (c as { expiresAt: number }).expiresAt = now - 1;
    (s.adapter.readState as ReturnType<typeof vi.fn>).mockImplementation(async () => later);
    const seen: SurplusAttemptFailure[] = [];
    const runner = session!.runner({ onAttemptFailed: f => seen.push(f) });
    await runner.runTurn(params).catch(() => undefined);
    await runner.runTurn(params).catch(() => undefined);
    const benched = seen.find(f => f.benched);
    expect(benched).toBeDefined();
    expect(benched!.nextModel).toBeUndefined();
    expect(benched!.noOtherModel).toBe(true);
  });
  it('a model the plan accepts is still named, and the next turn really runs on it', async () => {
    const s = scripted(['model-a', 'model-b'], ['timeout', 'timeout', 'ok']);
    const session = await s.make();
    const seen: SurplusAttemptFailure[] = [];
    const runner = session!.runner({ onAttemptFailed: f => seen.push(f) });
    let last: { model?: string } | undefined;
    for (let turn = 0; turn < 3 && !last; turn++) last = await runner.runTurn(params).catch(() => undefined) as { model?: string } | undefined;
    const benched = seen.find(f => f.benched);
    expect(benched?.nextModel).toBe('model-b');
    expect(last?.model).toBe('model-b');
  });
});
