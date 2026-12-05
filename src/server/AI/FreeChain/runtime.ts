import { runApprovedQubaxChat, QubaxError, QUBAX_FIRST_BYTE_MS } from '../../lib/qubax';
import { familyOfFreeChainRung, legacyPathAllows } from '../TrafficRegistry/legacyControl';
import { withoutUnplugged } from '../ProviderHealth/providerPlug';
import { chatAttemptLimits, watchChatAttempt } from './attemptBudget';
import { CHAT_SERVER_DEADLINE_MS, CHAT_PROVIDER_ATTEMPT_MS } from '../../../lib/chatDeadline';
import { prioritizeChatSuppliers, FIXED_TEXT_CHAIN, fixedTextChainRank, fixedTextChainSurface, fixedTextChainSelected, SINGLE_USE_SUPPLIER_HTTP_ATTEMPTS } from '../fixedTextChain';
import { mitrifyConfig, MitrifyError, runApprovedMitrifyChain } from '../../lib/mitrify';
import { capacityRevision, notifyCapacityReleased, waitForCapacity } from './capacityWait';
import { switchedOffProviderFor } from '../../lib/providerSwitches';
import { chatAvailabilityMessage } from '../../lib/chatAvailabilityMessage';
import { freeChainAdmissionFailure } from './admissionFailure';
import { resolveChatReplyLanguage, chatReplyLanguageCategory } from '../../../lib/chatReplyLanguage';
import { chatReplyLanguageInstruction } from '../../lib/freeChatReplyLanguage';
import { publishDeploymentPaidLimit } from './deploymentBudget';
import { cheaperInferenceAdminStatus, cheaperInferenceMode, cheapinfFirstTokenMs } from '../../lib/cheaperInferencePolicy';
import { ALWAYS_ON_MAX_COOLDOWN_MS } from '../../lib/alwaysOnSuppliers';
import { adminBusyDetail, withAdminBusyDetail } from './adminBusyDetail';
import { persistFreeChainSample } from './eventSample';
export { shouldPersistFreeChainEvent } from './eventSample';
import { sanitizeText } from '../../../lib/observability/sanitize';
import { isEntryAdmission } from './entryAdmission';
import { LENGTH_LIMIT_CODES, LENGTH_LIMIT_NOTICE, runtimePickedSupplierMaxTokens } from './lengthLimit';
import { admissionPayloadBytes, freeChainAdmissionQueue } from './admissionQueue';
import { randomUUID } from 'node:crypto';
import { freeChainConfig, isPaidRung, type FreeChainConfig, type ProviderId, type RungConfig } from './config';
import { selectedForFreeChain, rolloutBucket, type FreeChainContext } from './rollout';
import { readControls, readControlsForSelection, writeControls, controlRef } from './control';
import { FreeChainStore } from './store';
import { FreeChainCache, safeCacheKey } from './cache';
import { CHAT_PAID_FALLBACK_PER_USER_LIMIT, maximumCostNanoUsd, usdToNanoUsd, type PaidReservation } from './spendCap';
import { trimForRung } from './trim';
import { tryAcquireRungSlot, releaseRungSlot, routeTurn, orderForRoute, effectiveMaxOutput, trimHistory, preparedSystemPrompt, faqCacheable, reserveMonthly, settleMonthly, type TurnRoute } from './masterPlan';
import { logFreeChain, type FreeChainTelemetry } from './telemetry';
import { OpenAiCompatProvider, FreeChainProviderError, type FreeChainProviderResponse } from './providers/openAiCompatProvider';
import { FreeRoutingError } from '../LiveRegistry/dispatcher';
import { runRegistryRung } from './providers/openRouterRegistryRung';
import { getServerDb, type Firestore } from '../../lib/serverDb';
import { assertAiAvailable } from '../../lib/aiMaintenance';
import { detectReplyLanguage } from '../../lib/freeChatReplies';
import { strictFreeRequired } from '../inferencePolicy';
import { CHAT_INPUT_WEIGHT } from '../freeTierCostCeiling';
import { realRateFor } from '../../AgentV3/providerRates';
import { getBreaker } from '../Router/CircuitBreaker';
import { acquireSlot, releaseSlot, recordProviderLatency } from '../Router/AIRouter';
import { chatTrafficEnabled, orderChatByHealth } from '../ProviderHealth/chatTrafficOrder';
import { watchdogLimits } from '../Router/streamWatchdog';
import type { RoutedCall } from '../UniversalAIRouter';
import type { AIProviderResponse } from '../Router/ProviderTypes';
import { FreeChainConfigurationError, readFreeChainBudgetAction, type FreeChainBudgetAction, type FreeChainBudgetResponse, FREE_CHAIN_METRICS_SCAN_LIMIT, FREE_CHAIN_PROVIDER_IDS, type FreeChainAdminMetrics, type FreeChainAdminView, type FreeChainControlAction } from '../../../lib/freeChatChainView';
export interface FreeChainInput { message: string; history: unknown[]; systemPrompt?: string; signal?: AbortSignal; onChunk?: (text: string, source?: 'notice') => void; context: FreeChainContext }
/** `truncated`: the answer stopped at its length limit, not because a provider went quiet (lengthLimit.ts). */
export type FreeChainResult = RoutedCall & { reason?: 'aborted' | 'no-provider' | 'all-failed' | 'stalled'; truncated?: boolean; freeChain?: FreeChainTelemetry };
/** A provider that went quiet mid-answer. Asking again can help, unlike a length-limit stop. */
const INTERRUPTED_NOTICE = 'The response was interrupted. Please try again.';
/** Compatibility export: exhausted fallbacks are neutral, not evidence of traffic overload. */
export function busyMessage(message?: string, history?: unknown, replyLanguage?: unknown): string {
  return chatAvailabilityMessage('temporary', { message, history, replyLanguage });
}
const names: Record<ProviderId, AIProviderResponse['provider']> = { glm47: 'GLM', glm45: 'GLM', gemini: 'GEMINI', groq: 'GROQ', cloudflare: 'CLOUDFLARE', openrouter: 'OPENROUTER', deepseek: 'DEEPSEEK',
  nvidia: 'NVIDIA', modelscope: 'MODELSCOPE', llm7: 'LLM7', bluesminds: 'BLUESMINDS', requesty: 'REQUESTY', glmflashx: 'GLM', gpt5nano: 'OPENAI', llama8b: 'DEEPINFRA', dsv4flash: 'DEEPINFRA', geminipaid: 'GEMINI', cheapinf: 'CHEAPERINFERENCE' };
function empty(reason: FreeChainResult['reason'] = 'all-failed', input?: FreeChainInput, adminDetail?: string, notice?: string): FreeChainResult {
  return { content: withAdminBusyDetail(notice ?? busyMessage(input?.message, input?.history, input?.context.replyLanguage), adminDetail), provider: 'NONE', model: 'none', latencyMs: 0, ok: false, reason };
}
function adminDetailFor(
  input: FreeChainInput,
  earlyReason?: string,
  attempts?: { provider: string; reason: string; entered?: boolean }[],
  extras?: { waitMs?: number; ttftCapMs?: number },
): string | undefined {
  return adminBusyDetail({ context: input.context, earlyReason, attempts, waitMs: extras?.waitMs, ttftCapMs: extras?.ttftCapMs });
}
/** Does a non-DeepSeek paid rung's reservation profile stay under the unchanged kimi-k2.7 free ceiling? */
function verifiedPaidReservationRate(rung: RungConfig): boolean {
  if (!(rung.priceIn > 0) || !(rung.priceOut > 0)) return false;
  try {
    const ceiling = realRateFor('KIMI', 'kimi-k2.7');
    return maximumCostNanoUsd(CHAT_INPUT_WEIGHT * 1_000_000, 1_000_000, usdToNanoUsd(rung.priceIn), usdToNanoUsd(rung.priceOut))
      <= maximumCostNanoUsd(CHAT_INPUT_WEIGHT * 1_000_000, 1_000_000, usdToNanoUsd(ceiling.inputPerMTok), usdToNanoUsd(ceiling.outputPerMTok));
  } catch { return false; }
}
/**
 * Owner spec "user_id grouping": with one key per provider, continuity means a user keeps landing on
 * the same equal-cost free rung. Only the leading run of zero-cost Tier-1 rungs is rotated, so a paid
 * rung can never move up and the cheapest-first invariant holds.
 */
export function orderForUser(cfg: FreeChainConfig, uid: string): ProviderId[] {
  if (!cfg.stickySpread) return cfg.order;
  const lead: ProviderId[] = [];
  for (const id of cfg.order) { if (isPaidRung(id) || id === 'openrouter') break; lead.push(id); }
  if (lead.length < 2) return cfg.order;
  const k = rolloutBucket(uid) % lead.length;
  return [...lead.slice(k), ...lead.slice(0, k), ...cfg.order.slice(lead.length)];
}
const warned = new Set<string>();
function warnOnce(code: string) { if (!warned.has(code)) { warned.add(code); console.warn('[FREE_CHAT_CHAIN]', code); } }
function verifiedDeepseekReservationRate(rung: RungConfig, cfg: FreeChainConfig): boolean {
  if (rung.model !== 'deepseek-flash') return false;
  try {
    const rate = realRateFor('DEEPSEEK', rung.model);
    const input = usdToNanoUsd(cfg.deepseekPrices.input);
    const output = usdToNanoUsd(cfg.deepseekPrices.output);
    // Never reserve below the verified peak tariff, even when a caller supplies a config directly.
    if (input < usdToNanoUsd(rate.inputPerMTok) || output < usdToNanoUsd(rate.outputPerMTok)) return false;
    // Compare the ACTUAL reservation profile, not only the published default. Both sides use the
    // existing Kimi ceiling and chat weight, evaluated as integer nano-USD rather than float money.
    const ceiling = realRateFor('KIMI', 'kimi-k2.7');
    return maximumCostNanoUsd(CHAT_INPUT_WEIGHT * 1_000_000, 1_000_000, input, output)
      <= maximumCostNanoUsd(CHAT_INPUT_WEIGHT * 1_000_000, 1_000_000,
        usdToNanoUsd(ceiling.inputPerMTok), usdToNanoUsd(ceiling.outputPerMTok));
  } catch { return false; }
}
function rungReason(rung: RungConfig, cfg: FreeChainConfig, input?: FreeChainInput): string | undefined {
  if (rung.reason) return rung.reason;
  if (cfg.fixedOrder && fixedTextChainRank({ providerId: names[rung.id], modelId: rung.model, charging: isPaidRung(rung.id) ? 'metered' : 'verified-free-no-overage' }) === undefined) return 'fixed-chain-model-excluded';
  if (['glm47', 'glm45', 'gemini', 'groq', 'cloudflare'].includes(rung.id) && rung.verifiedUntil <= Date.now()) return 'free-plan-review-required';
  if (rung.id === 'deepseek' && !verifiedDeepseekReservationRate(rung, cfg)) return 'rate-card-unverified';
  // cheapinf skips the Kimi ceiling / rate-card gate under the simple CHEAPERINFERENCE mode.
  if (isPaidRung(rung.id) && rung.id !== 'deepseek' && rung.id !== 'cheapinf' && !verifiedPaidReservationRate(rung)) return 'rate-card-unverified';
  if (rung.id === 'cheapinf') {
    if (cfg.fixedOrder && (!(Date.parse(process.env.FREE_CHAIN_CHEAPINF_RATE_VERIFIED_UNTIL ?? '') > Date.now()) || !verifiedPaidReservationRate(rung))) return 'rate-card-unverified';
    // Owner t357u: on for every user; only an explicit CHEAPERINFERENCE=off is the kill switch.
    if (cheaperInferenceMode() === 'off') return 'disabled';
  }
  if (rung.id === 'openrouter' && !cfg.openRouterModels.length) return 'quality-allowlist-required';
  if (input && rung.id === 'gemini' && (!input.context.cacheEligible || !safeCacheKey({ message: input.message, history: input.history, eligible: true, language: 'public', systemPrompt: '', modelFamily: '' }))) return 'privacy-public-corpus-only';
  if (input && !rung.languages.includes(replyLanguageFor(input))) return 'language';
  // CheaperInference serves every turn, like Mitrify and Qubax (owner t357u: "kisi bhi condition me ban
  // nahi"). Gemini and the other paid rungs keep their private/health exclusion unchanged.
  if (input && rung.id !== 'cheapinf' && (rung.id === 'gemini' || isPaidRung(rung.id)) && (input.context.privateTurn || input.context.healthTurn)) return 'privacy';
  const target = new URL(rung.baseURL);
  if (switchedOffProviderFor(target.hostname, target.pathname)) return 'disabled';
  return undefined;
}
function replyLanguageFor(input: FreeChainInput) {
  const explicit = input.context.replyLanguage ?? resolveChatReplyLanguage(input.message, input.history);
  return explicit ? chatReplyLanguageCategory(explicit) : detectReplyLanguage(input.message);
}
function accountId(id: ProviderId): string { return id === 'glm47' || id === 'glm45' ? 'glm' : id; }
function quotaInput(rung: RungConfig, cfg: FreeChainConfig, inputTokens: number) {
  return { provider: accountId(rung.id), model: rung.id === 'openrouter' || accountId(rung.id) === 'glm' ? 'account-free-models' : rung.model, inputTokens, outputTokens: rung.maxOutputTokens, timeZone: rung.timeZone,
    ...(rung.id === 'openrouter' || accountId(rung.id) === 'glm' ? { quotaScope: 'account' } : {}), safetyMargin: cfg.safetyMargin,
    limits: { rpm: rung.rpm, rpd: rung.rpd, tpm: rung.tpm, tpd: rung.tpd,
      ...(rung.id === 'cloudflare' ? { neuronsPerDay: 10000, neuronsPerRequest: Math.ceil((24000 * 26668 + rung.maxOutputTokens * 204805) / 1000000) } : {}) } };
}
function quote(cfg: FreeChainConfig, input: number, output: number, rung?: RungConfig): number {
  if (rung && rung.id !== 'deepseek') return maximumCostNanoUsd(input, output, usdToNanoUsd(rung.priceIn), usdToNanoUsd(rung.priceOut));
  return maximumCostNanoUsd(input, output, usdToNanoUsd(cfg.deepseekPrices.input), usdToNanoUsd(cfg.deepseekPrices.output));
}
/** Missing supplier receipts must not be replaced with a token-price estimate. */
function reportedChargeNanoUsd(response: unknown): number | null {
  const amount = (response as { supplierChargeUsd?: unknown } | null)?.supplierChargeUsd;
  if (typeof amount !== 'string') return null;
  try { return usdToNanoUsd(amount); } catch { return null; }
}
/** This namespace is not installed in AIRouterManager: other consumers of 'free' stay untouched. */
function historyForChain(cfg: FreeChainConfig, history: unknown[]): unknown[] {
  if (!Array.isArray(history)) return history;
  // ONE window, one budget. This used to pick between three behaviours by turn count — pass a
  // history that already carried a recap through untouched, send one over 40 turns to the shared
  // window, and trim everything else to six turns — so the shape of the memory depended on how many
  // messages had been exchanged, and the most common case (an ordinary chat of 7 to 40 turns) got
  // the harshest cut of the three. `trimHistory` is now itself the shared window, and the window is
  // stable over its own output, so a payload that already carries a recap needs no special case.
  return trimHistory(cfg, history);
}
export function buildFreeChainRouter(db: Firestore, cfg: FreeChainConfig = freeChainConfig(), refreshConfig?: () => FreeChainConfig) {
  const store = new FreeChainStore(db);
  async function routeAdmitted(input: FreeChainInput, queueWaitMs: number, deadlineAt: number): Promise<FreeChainResult> {
    await assertAiAvailable();
    const started = Date.now() - queueWaitMs; const requestId = randomUUID();
    const trace: FreeChainTelemetry = { requestId, queueWaitMs, rung: null, provider: 'NONE', model: 'none', attempts: [], fallbacks: 0, cacheHit: false, costUsdEstimate: null, ttftMs: null, latencyMs: 0, rolloutBucket: rolloutBucket(input.context.uid) };
    const done = async (result: FreeChainResult): Promise<FreeChainResult> => {
      trace.latencyMs = Date.now() - started; trace.provider = result.provider; trace.model = result.model;
      trace.fallbacks = Math.max(0, trace.attempts.filter(a => a.entered).length - 1);
      logFreeChain(trace);
      await persistFreeChainSample(db, trace, result.ok);
      return { ...result, latencyMs: trace.latencyMs, freeChain: trace };
    };
    let paidBudgetReady = true;
    try { await publishDeploymentPaidLimit(db, cfg.paidCapNanoUsd, () => store.observePaidBudgetPolicy(cfg.paidCapNanoUsd, Date.now(), false, true)); }
    catch { paidBudgetReady = false; warnOnce('paid-budget-publish-failed'); }
    // Failure of paid authority cannot authorize paid work or disable independently
    // reviewed free providers. Their ordinary quota/safety gates remain.

    const explicitLanguage = input.context.replyLanguage ?? resolveChatReplyLanguage(input.message, input.history);
    const language = replyLanguageFor(input);
    const languageInstruction = explicitLanguage ? chatReplyLanguageInstruction(explicitLanguage)
      : `DEFAULT ONLY when this conversation has no explicit reply-language or script request: ${{ hi: 'Reply in Hindi using Devanagari script.', hinglish: 'Reply in Hinglish using Roman script.', en: 'Reply in English.', other: 'Reply in the same language and script as the user.' }[language]}`;
    // Master plan: stable cacheable prefix (dynamic parts last) and the compact core, both kill-switchable.
    const system = `${preparedSystemPrompt(cfg, input.systemPrompt ?? '')}\n\n${languageInstruction}`;
    const cacheKey = !cfg.fixedOrder && cfg.cacheEnabled ? safeCacheKey({ message: input.message, history: input.history, eligible: input.context.cacheEligible, language, systemPrompt: system, modelFamily: JSON.stringify(cfg.rungs.map(r => [r.id, r.model])), faq: cfg.features.faqCache && faqCacheable(input.message) }) : null;
    const history = historyForChain(cfg, input.history);
    if (cacheKey) {
      const hit = await new FreeChainCache(db).get(cacheKey).catch(() => null);
      const cacheControls = hit ? await readControls(db, cfg).catch(() => null) : null;
      const hitRung = hit ? cfg.rungs.find(r => names[r.id] === hit.provider && r.model === hit.model && cfg.order.includes(r.id)) : undefined;
      if (hit && hit.provider !== 'OPENROUTER' && cacheControls?.enabled && hitRung && !cacheControls.disabledProviders.includes(hitRung.id) && !rungReason(hitRung, cfg, input) && !input.signal?.aborted) { trace.cacheHit = true; trace.costUsdEstimate = 0; input.onChunk?.(hit.content); return done({ ...hit, latencyMs: 0, ok: true }); }
    }
    // Rule-based router. Throttle (>= N% of the daily paid cap) keeps DeepSeek for teaching/medical only.
    let routed = routeTurn(cfg, { message: input.message, history: input.history, teachingMode: input.context.teachingTurn });
    if (routed.route === 'quality' && !['teaching', 'medical'].includes(routed.reason) && cfg.features.throttle) {
      const spend = await store.spendSnapshot(Date.now()).catch(() => null);
      const cap = spend?.capNanoUsd ?? cfg.paidCapNanoUsd;
      if (spend && spend.budgetMode !== 'uncapped' && cap > 0 && spend.committedNanoUsd * 100 >= cap * cfg.features.throttlePercent) routed = routeTurn(cfg, { message: input.message, history: input.history, teachingMode: input.context.teachingTurn, throttled: true });
    }
    // CHEAPERINFERENCE=admin: free-chain ladder OFF for verified admins — only cheapinf answers.
    const exclusiveAdmin = !cfg.fixedOrder && input.context.isAdmin === true && cheaperInferenceMode() === 'admin';
    const baseOrder = exclusiveAdmin ? (['cheapinf'] as ProviderId[]) : orderForUser(cfg, input.context.uid);
    let route: TurnRoute = exclusiveAdmin ? 'normal' : routed.route;
    let order: Array<ProviderId | 'mitrify' | 'qubax'> = cfg.fixedOrder ? [...FIXED_TEXT_CHAIN] : exclusiveAdmin ? baseOrder : orderForRoute(baseOrder, route, cfg.features.routeReorder);
    // A routed order with no usable rung (keys not configured yet, privacy) falls back to the plain order.
    if (!cfg.fixedOrder && !exclusiveAdmin && order !== baseOrder && !order.some(oid => { const r = cfg.rungs.find(x => x.id === oid); return !!r && !rungReason(r, cfg, input); })) { order = baseOrder; route = 'normal'; }
    if (!exclusiveAdmin && order.includes('openrouter') && !order.includes('qubax')) {
      const at = order.indexOf('openrouter') + 1;
      order = [...order.slice(0, at), 'mitrify', 'qubax', ...order.slice(at)];
    }
    // Health, speed and load inside the ladder that was already chosen. A kill switch restores that
    // ladder exactly. Every later rung in this turn still receives `history` from historyForChain.
    if (!cfg.fixedOrder && !exclusiveAdmin && chatTrafficEnabled()) {
      const facts = order.map((id) => {
        if (id === 'mitrify') return { id, provider: 'MITRIFY', priceIn: null as number | null };
        if (id === 'qubax') return { id, provider: 'ENGINE_QX', priceIn: null as number | null };
        const rung = cfg.rungs.find((item) => item.id === id);
        return { id, provider: names[id], priceIn: rung ? rung.priceIn : null };
      });
      order = orderChatByHealth(facts).map((fact) => fact.id);
    }
    // Owner preference applies only after existing enrollment and route selection.
    // Keep exclusive tests, provider switches, admission and supplier adapters unchanged.
    if (!exclusiveAdmin && !(cfg.fixedOrder && fixedTextChainSurface() && !fixedTextChainSelected())) {
      order = prioritizeChatSuppliers(order, fixedTextChainSurface());
    }
    order = withoutUnplugged(order, (id) => familyOfFreeChainRung(id));
    trace.route = route; trace.routeReason = routed.reason;
    // Re-scan only pre-reservation capacity refusals. The original queue-wait budget bounds
    // this wait too; no extra provider attempt, quota charge or unbounded timer is introduced.
    const capacityDeadline = Date.now() + Math.max(0, cfg.queue.maxWaitMs - queueWaitMs);
    let capacityRounds = 0, triedQuota = false;
    for (;;) {
    const observedCapacity = capacityRevision(); let capacityBusy = false;
    for (const [position, id] of order.entries()) {
      if (input.signal?.aborted || Date.now() >= deadlineAt) return done({ ...empty('aborted'), content: '' });
      // Traffic Manager V2 (P3): an account the admin drained or disabled gets no new attempt, before anything is
      // reserved or dispatched — only when the control store covers the Free Chat chain (off by default).
      if (!legacyPathAllows('free-chain', familyOfFreeChainRung(id))) {
        trace.attempts.push({ provider: id, model: 'traffic-control', reason: 'traffic-control', entered: false });
        continue;
      }
      if (id === 'mitrify') {
        const fixedChat = fixedTextChainSelected() && fixedTextChainSurface() === 'chat';
        // A malformed optional supplier must not take down the later healthy rungs.
        let model: string;
        try { model = mitrifyConfig().model; } catch {
          trace.attempts.push({ provider: id, model: 'unconfigured', reason: 'mitrify-configuration', entered: false });
          continue;
        }
        const attempt = { provider: id, model, reason: 'pending', entered: false }; trace.attempts.push(attempt);
        if (!paidBudgetReady) { attempt.reason = 'paid-budget-unavailable'; continue; }
        if (trace.attempts.filter(a => a.entered).length >= cfg.maxAttempts) { attempt.reason = 'max-attempts'; break; }
        // Preserve classification; server review must cover the exact payload and all required data classes.
        const prepared = trimForRung(input.message, history, system, Number.MAX_SAFE_INTEGER)!;
        const controller = new AbortController();
        const mitrifyLimits = chatAttemptLimits({ firstTokenMs: cfg.ttftMs, idleMs: 30000, hardCapMs: CHAT_PROVIDER_ATTEMPT_MS }, deadlineAt, order.length - position);
        let timer = setTimeout(() => controller.abort(), mitrifyLimits.firstTokenMs);
        const signal = input.signal ? AbortSignal.any([input.signal, controller.signal]) : controller.signal;
        let content = '';
        try {
          const result = await runApprovedMitrifyChain({ db, uid: input.context.uid, requestId: `${requestId}:mitrify`,
            privateTurn: input.context.privateTurn, healthTurn: input.context.healthTurn, signal, maxHttpAttempts: SINGLE_USE_SUPPLIER_HTTP_ATTEMPTS, defaultOn: true,
            body: { messages: [{ role: 'system', content: prepared.systemPrompt }, { role: 'user', content: prepared.prompt }], max_tokens: runtimePickedSupplierMaxTokens(cfg), stream: true },
            beforeHttpDispatch: () => { signal.throwIfAborted(); if (fixedChat) attempt.entered = true; },
            onChunk: value => {
              if (signal.aborted) return;
              if (value) { clearTimeout(timer); timer = setTimeout(() => controller.abort(), Math.min(30000, Math.max(1, deadlineAt - Date.now()))); }
              content += value; input.onChunk?.(value);
            },
            revalidate: async () => {
              const control = await readControls(db, cfg);
              if (!control || control.enabled === false || !cfg.enabled) throw new MitrifyError('MITRIFY_APPROVAL_REVOKED');
            },
            reserve: async maximumNanoUsd => {
              triedQuota = true;
              const control = await readControls(db, cfg).catch(() => null);
              if (!control || control.enabled === false || !cfg.enabled) return null;
              const month = cfg.features.monthlyCap ? await reserveMonthly(db, cfg.features.monthlyCapNanoUsd, maximumNanoUsd) : null;
              if (cfg.features.monthlyCap && !month) return null;
              let hold;
              try { hold = await store.reservePaid({ uncappedRollout: true, requestId: `${requestId}:mitrify`, uid: input.context.uid, maxCostNanoUsd: maximumNanoUsd, capNanoUsd: cfg.paidCapNanoUsd, perUserLimit: CHAT_PAID_FALLBACK_PER_USER_LIMIT }); }
              catch (error) { if (fixedChat && month) await settleMonthly(db, month, maximumNanoUsd, 0); throw error; }
              // Only this fresh month hold is known unused. A duplicate or uncertain
              // daily receipt may cover an earlier call and must never be refunded.
              if (hold && !hold.mayDispatch) { if (fixedChat && month) await settleMonthly(db, month, maximumNanoUsd, 0); throw new MitrifyError('MITRIFY_ADMISSION_UNCERTAIN'); }
              if (!hold) { if (month) await settleMonthly(db, month, maximumNanoUsd, 0); return null; }
              // A reservation is not a physical call. Preserve non-Chat accounting
              // while fixed Chat records the conservative HTTP dispatch boundary.
              if (!fixedChat) attempt.entered = true;
              return { releaseUndispatched: async () => { await store.settlePaid(hold, 0); if (month) await settleMonthly(db, month, maximumNanoUsd, 0); } };
            },
          });
          if (result.kind === 'skipped') { attempt.reason = result.reason; continue; }
          attempt.reason = 'served'; trace.rung = 'mitrify';
          return done({ content: result.content, provider: 'MITRIFY', model: result.model, ...(result.usage ? { usage: result.usage } : {}), ok: true, latencyMs: 0 });
        } catch (error) {
          attempt.reason = error instanceof MitrifyError ? error.code.toLowerCase() : 'mitrify-admission-unavailable';
          // Caller cancellation and committed output never open a fallback (no mixed replies).
          if (input.signal?.aborted) return done({ ...empty('aborted'), content: '' });
          if (content) { const truncated = error instanceof MitrifyError && LENGTH_LIMIT_CODES.has(error.code); trace.rung = 'mitrify'; return done({ content: input.onChunk ? content : `${content}\n\n${truncated ? LENGTH_LIMIT_NOTICE : INTERRUPTED_NOTICE}`, provider: 'MITRIFY', model: attempt.model, ok: true, reason: 'stalled', ...(truncated ? { truncated } : {}), latencyMs: 0 }); }
          // Owner t357u: nothing was shown, so the next provider answers. A dispatched call keeps its
          // conservative hold (never released), so this fallthrough cannot understate spend.
          continue;
        } finally { clearTimeout(timer); controller.abort(); }
      }
      if (id === 'qubax') {
        // A malformed optional supplier must not take down the later healthy rungs.
        const model = 'reviewed-selection';
        const attempt = { provider: id, model, reason: 'pending', entered: false }; trace.attempts.push(attempt);
        if (!paidBudgetReady) { attempt.reason = 'paid-budget-unavailable'; continue; }
        if (!fixedTextChainSelected() && fixedTextChainSurface()) { attempt.reason = 'qubax-chat-only'; continue; }
        if (fixedTextChainSurface() && fixedTextChainSurface() !== 'chat') { attempt.reason = 'qubax-chat-only'; continue; }
        if (trace.attempts.filter(a => a.entered).length >= cfg.maxAttempts) { attempt.reason = 'max-attempts'; break; }
        // Preserve classification; server review must cover the exact payload and all required data classes.
        const prepared = trimForRung(input.message, history, system, Number.MAX_SAFE_INTEGER)!;
        const controller = new AbortController();
        const qubaxLimits = chatAttemptLimits({ firstTokenMs: Math.min(cfg.ttftMs, QUBAX_FIRST_BYTE_MS), idleMs: 30000, hardCapMs: CHAT_PROVIDER_ATTEMPT_MS }, deadlineAt, order.length - position);
        let timer = setTimeout(() => controller.abort(), qubaxLimits.firstTokenMs);
        const signal = input.signal ? AbortSignal.any([input.signal, controller.signal]) : controller.signal;
        let content = '';
        try {
          const result = await runApprovedQubaxChat({ db, uid: input.context.uid, requestId: `${requestId}:qubax`,
            privateTurn: input.context.privateTurn, healthTurn: input.context.healthTurn, signal,
            body: { messages: [{ role: 'system', content: prepared.systemPrompt }, { role: 'user', content: prepared.prompt }], max_tokens: runtimePickedSupplierMaxTokens(cfg), stream: true },
            beforeHttpDispatch: () => { signal.throwIfAborted(); attempt.entered = true; },
            onChunk: value => {
              if (signal.aborted) return;
              if (value) { clearTimeout(timer); timer = setTimeout(() => controller.abort(), Math.min(30000, Math.max(1, deadlineAt - Date.now()))); }
              content += value; input.onChunk?.(value);
            },
            revalidate: async () => {
              const control = await readControls(db, cfg);
              if (!control || control.enabled === false || !cfg.enabled) throw new QubaxError('QUBAX_APPROVAL_REVOKED');
            },
            reserve: async (maximumNanoUsd, attemptKey) => {
              triedQuota = true;
              const control = await readControls(db, cfg).catch(() => null);
              if (!control || control.enabled === false || !cfg.enabled) return null;
              const month = cfg.features.monthlyCap ? await reserveMonthly(db, cfg.features.monthlyCapNanoUsd, maximumNanoUsd) : null;
              if (cfg.features.monthlyCap && !month) return null;
              let hold;
              try { hold = await store.reservePaid({ uncappedRollout: true, requestId: attemptKey ?? `${requestId}:qubax`, uid: input.context.uid, maxCostNanoUsd: maximumNanoUsd, capNanoUsd: cfg.paidCapNanoUsd, perUserLimit: CHAT_PAID_FALLBACK_PER_USER_LIMIT }); }
              catch (error) { if (month) await settleMonthly(db, month, maximumNanoUsd, 0); throw error; }
              if (hold && !hold.mayDispatch) { if (month) await settleMonthly(db, month, maximumNanoUsd, 0); throw new QubaxError('QUBAX_ADMISSION_UNCERTAIN'); }
              if (!hold) { if (month) await settleMonthly(db, month, maximumNanoUsd, 0); return null; }
              return { releaseUndispatched: async () => { await store.settlePaid(hold, 0); if (month) await settleMonthly(db, month, maximumNanoUsd, 0); } };
            },
          });
          if (result.kind === 'skipped') { attempt.reason = result.reason; continue; }
          attempt.reason = 'served'; trace.rung = 'qubax';
          return done({ content: result.content, provider: 'QUBAX', model: result.model, ...(result.usage ? { usage: result.usage } : {}), ok: true, latencyMs: 0 });
        } catch (error) {
          attempt.reason = error instanceof QubaxError ? error.code.toLowerCase() : 'qubax-admission-unavailable';
          // Unknown liability, caller cancellation, or committed output never opens a direct fallback.
          if (input.signal?.aborted) return done({ ...empty('aborted'), content: '' });
          if (content) { const truncated = error instanceof QubaxError && LENGTH_LIMIT_CODES.has(error.code); trace.rung = 'qubax'; return done({ content: input.onChunk ? content : `${content}\n\n${truncated ? LENGTH_LIMIT_NOTICE : INTERRUPTED_NOTICE}`, provider: 'QUBAX', model: attempt.model, ok: true, reason: 'stalled', ...(truncated ? { truncated } : {}), latencyMs: 0 }); }
          // Nothing was shown. A timeout, a bad reply, or a missing model must not end the turn.
          continue;
        } finally { clearTimeout(timer); controller.abort(); }
      }
      const baseRung = cfg.rungs.find(r => r.id === id);
      if (!baseRung) continue;
      const rung: RungConfig = { ...baseRung, maxOutputTokens: effectiveMaxOutput(cfg, id, baseRung.maxOutputTokens, route) };
      const attempt = { provider: id, model: rung.model, reason: 'pending', entered: false }; trace.attempts.push(attempt);
      // Bounded latency: at most cfg.maxAttempts PHYSICAL calls per turn; skipped rungs are free.
      if (trace.attempts.filter(a => a.entered).length >= cfg.maxAttempts) { attempt.reason = 'max-attempts'; break; }
      if (!paidBudgetReady && isPaidRung(id)) { attempt.reason = 'paid-budget-unavailable'; continue; }
      const reason = rungReason(rung, cfg, input); if (reason) { attempt.reason = reason; continue; }
      const prepared = trimForRung(input.message, history, system, rung.maxInputTokens);
      if (!prepared) { attempt.reason = 'context-capacity'; continue; }
      const attemptStarted = Date.now();
      const breakerName = `free-chat-chain:${id}`; const capacityName = `free-chat-chain:${accountId(id)}`; const breaker = getBreaker(breakerName);
      // Stale OPEN windows (AUTH=1h / QUOTA=1d) hide the real upstream status behind "circuit".
      // Exclusive cheapinf probes those long windows. It also probes a SHORT window when the last
      // reason is retryable (empty_response / timeout / network / server / rate_limit): Beam used
      // to burn the 250-token reply cap on reasoning, open empty_response, and then every later
      // send skipped the only rung because remain was under 30s. Auth and quota still wait.
      if (breaker.isBlocking()) {
        const snap = breaker.snapshot();
        const remainMs = Math.max(0, snap.openedUntil - Date.now());
        const last = snap.lastOpenReason || 'unknown';
        const retryableExclusiveOpen = /^(empty_response|timeout|network|server|rate_limit)(:|$)/.test(last);
        // Always-on (owner t357u): a cheapinf window longer than the short always-on cooldown is never
        // honoured — the next request probes it. The exclusive admin path also probes retryable windows.
        if (id === 'cheapinf' && (remainMs > ALWAYS_ON_MAX_COOLDOWN_MS || (exclusiveAdmin && retryableExclusiveOpen))) {
          breaker.allowProbe();
          attempt.reason = `circuit-probe:last=${last}`;
        } else {
          attempt.reason = `circuit:last=${last}:remain=${Math.ceil(remainMs / 1000)}s`;
          continue;
        }
      }
      // Real per-rung concurrency (GLM-4.5 Flash 2, GLM-4.7 Flash 1): busy → next rung, no wait.
      if (!tryAcquireRungSlot(cfg, id)) { capacityBusy = true; attempt.reason = 'concurrency'; continue; }
      if (!acquireSlot(capacityName)) { capacityBusy = true; releaseRungSlot(cfg, id); attempt.reason = 'capacity'; continue; }
      let reservation: PaidReservation | null = null;
      let monthHold: { month: string; amount: number } | null = null; let monthSettled = false;
      const controller = new AbortController(); const abort = () => controller.abort(); input.signal?.addEventListener('abort', abort, { once: true });
      if (input.signal?.aborted) abort();
      let content = ''; let response: (AIProviderResponse & Pick<FreeChainProviderResponse, 'finishReason'>) | undefined; let completeUsage = false; let partial = false;
      // The watchdog bounds observation, not provider lifetime. Transfer BOTH acquired slots to
      // the original attempt promise, so an uncooperative SDK cannot free capacity by timing out.
      let physical: Promise<void> | undefined;
      let slotsReleased = false;
      const releaseAcquiredSlots = () => {
        if (slotsReleased) return;
        slotsReleased = true;
        releaseSlot(capacityName); releaseRungSlot(cfg, id); notifyCapacityReleased();
      };
      // Trusted watchdog metadata belongs to this attempt, not to the frozen provider error.
      let watchdogDetail: string | undefined;
      try {
      // A new runtime OFF stops new physical attempts; never silently returns to paid legacy mid-turn.
      // Exclusive CHEAPERINFERENCE=admin path ignores the FreeChain stop switch so the owner can
      // test CI without the free ladder (and without needing FREE_CHAIN_ENABLED).
      const control = await readControls(db, cfg).catch(() => null);
      if (!exclusiveAdmin) {
        if (!control || control.enabled === false) { attempt.reason = 'disabled'; break; }
        if (control.disabledProviders.includes(id)) { attempt.reason = 'disabled'; continue; }
      }
        const target = new URL(rung.baseURL);
        if (switchedOffProviderFor(target.hostname, target.pathname)) { attempt.reason = 'disabled'; continue; }
        triedQuota = true;
        let admission = await store.reserveQuota(quotaInput(rung, cfg, prepared.inputTokens));
        // Owner exclusive: a prior AUTH/402 wrote a 1h/1d Firestore cooldown; clear once so the
        // probe can reach CheaperInference and surface the real HTTP status.
        // Always-on cheapinf (owner t357u) clears any stored cooldown longer than the short always-on window.
        if (!admission.allowed && id === 'cheapinf' && admission.reason === 'cooldown') {
          const remainMs = typeof admission.resetAt === 'number' ? admission.resetAt - Date.now() : 0;
          if (remainMs > ALWAYS_ON_MAX_COOLDOWN_MS) {
            await store.clearCooldown(accountId(id)).catch(() => {});
            admission = await store.reserveQuota(quotaInput(rung, cfg, prepared.inputTokens));
          }
        }
        if (!admission.allowed) {
          attempt.reason = admission.reason === 'cooldown' && breaker.snapshot().lastOpenReason
            ? `cooldown:last=${breaker.snapshot().lastOpenReason}`
            : admission.reason;
          if (admission.reason !== 'local_capacity' && typeof admission.resetAt === 'number' && admission.resetAt > Date.now()) {
            breaker.honorRemoteOpenUntil(admission.resetAt, admission.reason === 'cooldown' ? 'store-cooldown' : admission.reason);
          }
          continue;
        }
        if (isPaidRung(id)) {
          // The complete model context is reserved, not an unverified character/token approximation.
          // One requestId may hold at most one paid reservation, so a second paid rung in the same
          // turn gets a derived id rather than being rejected as a duplicate.
          if (cfg.features.monthlyCap) {
            const amount = quote(cfg, 1048576, rung.maxOutputTokens, rung);
            const month = await reserveMonthly(db, cfg.features.monthlyCapNanoUsd, amount);
            if (!month) { attempt.reason = 'monthly-budget'; continue; }
            monthHold = { month, amount };
          }
          reservation = await store.reservePaid({ uncappedRollout: true, requestId: id === 'deepseek' ? requestId : `${requestId}:${id}`, uid: input.context.uid, maxCostNanoUsd: quote(cfg, 1048576, rung.maxOutputTokens, rung), capNanoUsd: cfg.paidCapNanoUsd, perUserLimit: CHAT_PAID_FALLBACK_PER_USER_LIMIT });
          if (!reservation?.mayDispatch) { attempt.reason = 'budget'; continue; }
        }
        if (controller.signal.aborted || Date.now() >= deadlineAt) { attempt.reason = 'aborted'; break; }
        const execute = (chunk: (value: string) => void): Promise<void> => {
          physical = Promise.resolve().then(async () => {
            if (controller.signal.aborted || Date.now() >= deadlineAt) throw new FreeChainProviderError('ABORTED');
            attempt.entered = true;
            if (id === 'openrouter') {
              const stickyRef = controlRef(db).collection('sticky').doc(input.context.conversationKey);
              const sticky = (await stickyRef.get()).data();
              response = await runRegistryRung({ ...prepared, maxOutputTokens: rung.maxOutputTokens, signal: controller.signal, onChunk: chunk }, cfg.openRouterModels, sticky && typeof sticky.expiresAt === 'number' && sticky.expiresAt > Date.now() && typeof sticky.model === 'string' ? sticky.model : undefined);
              completeUsage = !!response.usage;
              await stickyRef.set({ model: response.model, expiresAt: Date.now() + 86400000, expireAt: new Date(Date.now() + 86400000) });
            } else {
              const provider = new OpenAiCompatProvider({ provider: names[id] as ConstructorParameters<typeof OpenAiCompatProvider>[0]['provider'], key: rung.key, envName: rung.keyEnv, model: rung.model, baseURL: rung.baseURL, priority: cfg.order.indexOf(id), maxOutputTokens: rung.maxOutputTokens, timeoutMs: Math.max(1, Math.min(CHAT_PROVIDER_ATTEMPT_MS, deadlineAt - Date.now())), streamUsage: rung.streamUsage,
                ...(id === 'gemini' || id === 'geminipaid' ? { extraBody: { reasoning_effort: 'none' } } : id === 'gpt5nano' ? { extraBody: { reasoning_effort: 'minimal' } }
                  // Beam's chat card allows effort low|medium|high|xhigh|max. `low` is the fastest.
                  // none/minimal are not on that card. 2048 tokens leaves room after thinking.
                  : id === 'cheapinf' ? { extraBody: { reasoning_effort: 'low' } }
                  // With the reply cap on, GLM thinking would spend the whole budget on hidden tokens.
                  : cfg.features.outputCap && (id === 'glm45' || id === 'glm47' || id === 'glmflashx') ? { extraBody: { thinking: { type: 'disabled' } } } : {}) });
              const result = await provider.executeTurn({ ...prepared, signal: controller.signal, onChunk: chunk }); response = result; completeUsage = result.completeUsage;
              if (typeof result.cachedInputTokens === 'number') trace.cachedInputTokens = result.cachedInputTokens;
              const remaining = Number(result.rateLimitHeaders['x-ratelimit-remaining-requests']);
              if (id === 'groq' && remaining === 0) await store.cooldown(accountId(id), Date.now() + durationMs(result.rateLimitHeaders['x-ratelimit-reset-requests'], 86400000));
            }
          });
          // Observe late rejection as well as success; never detach a rejecting finally promise.
          void physical.then(releaseAcquiredSlots, releaseAcquiredSlots);
          return physical;
        };
        // Beam (and other cheapinf models) may stream reasoning before delta.content.
          // The ordinary first-content budget must still preserve the longer exclusive-admin grace.
          const firstTokenMs = id === 'cheapinf'
            ? cheapinfFirstTokenMs(exclusiveAdmin, cfg.ttftMs)
            : cfg.ttftMs;
          const configuredLimits = { ...(watchdogLimits(undefined, 'free') ?? { firstTokenMs, idleMs: 30000, hardCapMs: CHAT_PROVIDER_ATTEMPT_MS }), firstTokenMs };
          const boundedLimits = { ...configuredLimits, hardCapMs: Math.max(1, Math.min(configuredLimits.hardCapMs, CHAT_PROVIDER_ATTEMPT_MS, deadlineAt - Date.now())) };
          const limits = cfg.fixedOrder ? chatAttemptLimits(boundedLimits, deadlineAt, order.length - position) : boundedLimits;
          const watch = await watchChatAttempt(execute, chunk => { if (!chunk) return; if (trace.ttftMs === null) trace.ttftMs = Date.now() - started; content += chunk; input.onChunk?.(chunk); }, limits, controller.signal);
          if (watch.verdict !== 'completed') {
            controller.abort();
            partial = watch.delivered;
            if (watch.error) throw watch.error;
            // Encode verdict + cap so admin diagnostic shows why (not a bare "timeout").
            const kind = watch.verdict === 'first-token-timeout' ? 'first-token'
              : watch.verdict === 'idle-timeout' ? 'idle'
              : watch.verdict === 'hard-cap' ? 'hard-cap'
              : 'stream';
            watchdogDetail = `${kind}:${firstTokenMs}ms`;
            throw new FreeChainProviderError(watch.verdict === 'first-token-timeout' || watch.verdict === 'idle-timeout' || watch.verdict === 'hard-cap' ? 'TIMEOUT' : 'NETWORK');
          }
        if (!response || !content.trim()) throw new FreeChainProviderError('EMPTY_RESPONSE');
        const actual = id === 'cheapinf' ? reportedChargeNanoUsd(response)
          : completeUsage && response.usage ? quote(cfg, response.usage.inputTokens, response.usage.outputTokens, rung) : null;
        if (reservation && actual !== null) await store.settlePaid(reservation, actual);
        if (monthHold) { monthSettled = true; await settleMonthly(db, monthHold.month, monthHold.amount, actual); }
        breaker.recordSuccess(); recordProviderLatency(breakerName, Date.now() - attemptStarted, false, { surface: 'chat', firstByteMs: trace.ttftMs ?? undefined });
        trace.rung = id; trace.costUsdEstimate = isPaidRung(id) ? (completeUsage && response.usage ? quote(cfg, response.usage.inputTokens, response.usage.outputTokens, rung) / 1e9 : null) : 0;
        // Token exhaustion is a completed transport, not a complete answer. Preserve reported
        // charges above, never cache it or mix another provider into already committed text.
        if (response.finishReason === 'length') {
          attempt.reason = 'truncated';
          // Asking again under the same cap stops at the same place: say what happened (lengthLimit.ts).
          if (!input.onChunk) content += `\n\n${LENGTH_LIMIT_NOTICE}`;
          return done({ ...response, content, ok: true, reason: 'stalled', truncated: true });
        }
        attempt.reason = 'served';
        if (cacheKey && id !== 'openrouter') await new FreeChainCache(db).put(cacheKey, { content, provider: response.provider, model: response.model }, cfg.cacheTtlS).catch(() => {});
        return done({ ...response, content, ok: true });
      } catch (error) {
        controller.abort(); const safe = error instanceof FreeChainProviderError ? error : error instanceof FreeRoutingError ? new FreeChainProviderError(error.code === 'SAFETY_REFUSAL' ? 'SAFETY_REFUSAL' : error.code === 'REQUEST_ABORTED' ? 'ABORTED' : /^(INVALID_|UNVERIFIED_|TOOL_ENVELOPE_|HTTP_400$|HTTP_413$|HTTP_422$)/.test(error.code) ? 'INVALID_REQUEST' : error.code === 'FREE_BILLING_ANOMALY' ? 'POLICY_BLOCKED' : 'SERVER') : null;
        attempt.reason = safe
          ? `${safe.code.toLowerCase()}${typeof safe.status === 'number' ? `:http=${safe.status}` : ''}${watchdogDetail ? `:${watchdogDetail}` : ''}`
          : 'unavailable';
        if (safe?.code === 'AUTH') warnOnce(`${rung.keyEnv}: authentication failed`);
        if (!input.signal?.aborted && !['INVALID_REQUEST', 'SAFETY_REFUSAL', 'ABORTED'].includes(safe?.code ?? '')) {
          // Ordinary rungs keep AUTH=1h / QUOTA=1d. Owner exclusive cheapinf caps at 30s so a bad
          // key or empty wallet can be fixed and retried.
          const openReason = attempt.reason; // already auth:http=401 / quota_exhausted:http=402 …
          // Always-on cheapinf (owner t357u) is never benched longer than ALWAYS_ON_MAX_COOLDOWN_MS.
          const requestedCooldown = id === 'cheapinf'
            ? Math.min(ALWAYS_ON_MAX_COOLDOWN_MS, safe?.retryAfterMs && safe.retryAfterMs > 0 ? safe.retryAfterMs : ALWAYS_ON_MAX_COOLDOWN_MS)
            : safe?.code === 'AUTH' ? 3600000 : safe?.retryAfterMs ?? (safe?.code === 'QUOTA_EXHAUSTED' ? 86400000 : 10000);
          const escalated = Math.max(Date.now() + requestedCooldown, breaker.recordFailure(requestedCooldown, Date.now(), openReason));
          const until = id === 'cheapinf' ? Math.min(escalated, Date.now() + ALWAYS_ON_MAX_COOLDOWN_MS) : escalated;
          breaker.honorRemoteOpenUntil(until, openReason);
          if (accountId(id) !== 'glm' || ['AUTH', 'RATE_LIMIT', 'QUOTA_EXHAUSTED'].includes(safe?.code ?? '')) await store.cooldown(accountId(id), until).catch(() => {}); recordProviderLatency(breakerName, 0, true, { error: safe ?? error, surface: 'chat' });
        }
        // A failed response can still carry a settled supplier receipt. Unknown failures retain holds.
        const failedCharge = id === 'cheapinf' ? reportedChargeNanoUsd(safe) : null;
        if (reservation?.mayDispatch && attempt.entered && failedCharge !== null) {
          await store.settlePaid(reservation, failedCharge);
          if (monthHold && !monthSettled) { monthSettled = true; await settleMonthly(db, monthHold.month, monthHold.amount, failedCharge); }
        }
        // Cancellation is final, not an outage notice, breaker failure or a fallback.
        if (input.signal?.aborted) return done({ ...empty('aborted'), content: '' });
        // Never release an uncertain paid hold, and never mix replies after text commitment.
        if (partial || content) { trace.rung = id; if (!input.onChunk) content += `\n\n${INTERRUPTED_NOTICE}`; return done({ content, provider: names[id], model: response?.model ?? rung.model, latencyMs: 0, ok: true, reason: 'stalled' }); }
        if (cfg.fixedOrder && reservation?.mayDispatch && attempt.entered && failedCharge === null) break;
        if (safe?.code === 'SAFETY_REFUSAL' || safe?.code === 'INVALID_REQUEST' || safe?.code === 'POLICY_BLOCKED' || safe?.code === 'ABORTED' || input.signal?.aborted) break;
      } finally {
        controller.abort(); input.signal?.removeEventListener('abort', abort);
        if (!physical) releaseAcquiredSlots(); // a refusal before dispatch still owns both slots
        // Only a newly granted, never-entered daily hold proves zero cost. A duplicate receipt may
        // belong to an already-running call; an ambiguous/entered call remains fully booked.
        if (reservation?.mayDispatch === true && !attempt.entered) await store.settlePaid(reservation, 0).catch(() => false);
        // Never-dispatched holds are released; a dispatched call with unknown cost stays fully booked.
        if (monthHold && !monthSettled) await settleMonthly(db, monthHold.month, monthHold.amount, attempt.entered ? null : 0);
      }
    }
    if (!triedQuota && capacityBusy && ++capacityRounds <= 32) {
      const released = await waitForCapacity(observedCapacity, capacityDeadline, input.signal);
      if (input.signal?.aborted || Date.now() >= deadlineAt) return done({ ...empty('aborted'), content: '' });
      if (released) continue;
    }
    break;
    }
    if (input.signal?.aborted) return done({ ...empty('aborted'), content: '' });
    const lastTtft = [...trace.attempts].reverse().find(a => a.provider === 'cheapinf' && /timeout:/.test(a.reason));
    const ttftCapMs = lastTtft ? Number((/timeout:(?:first-token|idle|hard-cap|stream):(\d+)ms/.exec(lastTtft.reason) ?? [])[1]) : undefined;
    const result = empty('all-failed', input, adminDetailFor(input, 'all-failed', trace.attempts, {
      waitMs: Date.now() - started,
      ttftCapMs: Number.isFinite(ttftCapMs) ? ttftCapMs : undefined,
    })); input.onChunk?.(result.content, 'notice'); return done(result);
  }
  async function routeWithinDeadline(input: FreeChainInput, deadlineAt: number): Promise<FreeChainResult> {
    const entry = input.context.entryAdmission;
    if (isEntryAdmission(entry, input.context.uid)) input = { ...input, signal: input.signal ? AbortSignal.any([input.signal, entry.signal]) : entry.signal };
    if (input.signal?.aborted) return { ...empty('aborted'), content: '' };
    const admission = isEntryAdmission(entry, input.context.uid)
      ? { admitted: true as const, waitedMs: entry!.waitedMs, release: () => {} }
      : await freeChainAdmissionQueue.acquire({ uid: input.context.uid, signal: input.signal, payloadBytes: admissionPayloadBytes({ message: input.message, history: input.history, systemPrompt: input.systemPrompt }), ...cfg.queue });
    if (!admission.admitted) {
      const admReason = admission.reason === 'aborted' ? 'aborted' : 'no-provider';
      const notice = freeChainAdmissionFailure(admission.reason, { message: input.message, history: input.history, replyLanguage: input.context.replyLanguage }).body.reply;
      const detail = admReason === 'aborted' ? undefined : adminDetailFor(input, `admission:${admission.reason}`);
      const result = { ...empty(admReason, input, detail, notice), ...(admReason === 'aborted' ? { content: '' } : {}) };
      const trace: FreeChainTelemetry = { requestId: randomUUID(), queueWaitMs: admission.waitedMs, admissionReason: admission.reason, rung: null, provider: 'NONE', model: 'none', attempts: [], fallbacks: 0, cacheHit: false, costUsdEstimate: null, ttftMs: null, latencyMs: admission.waitedMs, rolloutBucket: rolloutBucket(input.context.uid) };
      logFreeChain(trace);
      await persistFreeChainSample(db, trace, false);
      if (result.content) input.onChunk?.(result.content, 'notice');
      return { ...result, freeChain: trace };
    }
    try {
      const current = refreshConfig?.() ?? cfg;
      // #3933 bug: maybeFreeChain admits CHEAPERINFERENCE=admin when FREE_CHAIN_ENABLED is off,
      // but this gate still returned the busy notice before cheapinf could run.
      const exclusiveAdmin = !cfg.fixedOrder && input.context.isAdmin === true && cheaperInferenceMode() === 'admin';
      if (strictFreeRequired() || (!exclusiveAdmin && (!current.enabled || current.errors.length))) {
        const early = strictFreeRequired() ? 'strict-free-required'
          : !current.enabled ? 'free-chain-disabled'
          : `config-errors:${current.errors.slice(0, 3).join(',')}`;
        const result = empty('all-failed', input, adminDetailFor(input, early));
        input.onChunk?.(result.content, 'notice'); return result;
      }
      return await routeAdmitted(input, admission.waitedMs, deadlineAt);
    } finally { admission.release(); }
  }
  return { async route(input: FreeChainInput): Promise<FreeChainResult> {
    const deadlineAt = Date.now() + CHAT_SERVER_DEADLINE_MS;
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), CHAT_SERVER_DEADLINE_MS);
    const signal = input.signal ? AbortSignal.any([input.signal, deadline.signal]) : deadline.signal;
    try { return await routeWithinDeadline({ ...input, signal }, deadlineAt); }
    finally { clearTimeout(timer); }
  } };
}

/** Groq duration headers are not HTTP dates; invalid/missing values conservatively retain the full window. */
export function durationMs(value: string | undefined, fallback: number): number {
  if (!value || !/^(?:\d+(?:\.\d+)?(?:ms|s|m|h|d))+$/.test(value)) return fallback;
  let total = 0; for (const match of value.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h|d)/g)) total += Number(match[1]) * ({ ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 }[match[2]] ?? 0);
  return Math.max(1000, Math.min(total, 7 * 86400000));
}
export async function maybeFreeChain(input: FreeChainInput): Promise<FreeChainResult | null> {
  const cfg = freeChainConfig();
  const entry = input.context.entryAdmission;
  const held = isEntryAdmission(entry, input.context.uid);
  if (held && entry.signal.aborted) return { ...empty('aborted'), content: '' };
  // The existing strict router remains authoritative, including a policy change during assembly.
  if (strictFreeRequired()) return null;
  const unavailable = (earlyReason: string) => {
    const result = empty('all-failed', input, adminDetailFor(input, earlyReason));
    input.onChunk?.(result.content, 'notice');
    return result;
  };
  if (cfg.errors.length && (cfg.enabled || held)) { warnOnce(`Invalid configuration: ${cfg.errors.join(', ')}`); return unavailable(`config-errors:${cfg.errors.slice(0, 3).join(',')}`); }
  // CHEAPERINFERENCE=admin + verified admin: exclusive cheapinf path (free ladder off for this reply).
  // Works even when FREE_CHAIN_ENABLED is off, so the owner can test with only CHEAPERINFERENCE=admin.
  const exclusiveAdmin = !cfg.fixedOrder && input.context.isAdmin === true && cheaperInferenceMode() === 'admin';
  // OFF restores legacy for new requests (no db touch), never for a turn already admitted — unless exclusive admin.
  if (!cfg.enabled && !exclusiveAdmin) return held || cfg.fixedOrder ? unavailable('free-chain-disabled') : null;
  const db = getServerDb(); if (!db) return unavailable('firestore-unavailable');
  if (exclusiveAdmin) {
    const cheap = cfg.rungs.find(r => r.id === 'cheapinf');
    const status = cheaperInferenceAdminStatus();
    if (!cheap || cheap.reason === 'disabled' || !cheap.configured || !status.apiKeyConfigured) {
      warnOnce('CHEAPERINFERENCE=admin but cheapinf is unconfigured (set CHEAPERINFERENCE_API_KEY)');
      const why = !status.apiKeyConfigured ? 'cheapinf-key-missing-or-invalid'
        : !cheap ? 'cheapinf-rung-missing'
        : `cheapinf-${cheap.reason || 'unconfigured'}`;
      return unavailable(why);
    }
    return buildFreeChainRouter(db, cfg, freeChainConfig).route(input);
  }
  const control = await readControlsForSelection(db, cfg).catch(() => null); if (!control) return unavailable('controls-unavailable');
  if (!selectedForFreeChain(cfg, control, input.context.uid)) return held || cfg.fixedOrder ? unavailable('not-selected-for-rollout') : null;
  return buildFreeChainRouter(db, cfg, freeChainConfig).route(input);
}
export async function controlFreeChain(action: FreeChainControlAction, actor: string): Promise<void> {
  const db = getServerDb(); if (!db) throw new Error('FREE_CHAIN_STORE_UNAVAILABLE');
  await writeControls(db, freeChainConfig(), action, actor);
}
/** Explicit audited admin CAS only; observation/status never changes this authority. */
export async function controlFreeChainBudget(value: FreeChainBudgetAction, actor: string): Promise<FreeChainBudgetResponse> {
  const action = readFreeChainBudgetAction(value);
  const cfg = freeChainConfig();
  if (!action || (action.budgetMode !== 'uncapped' && Math.round(action.capUsd * 100) * 10_000_000 > cfg.paidCapNanoUsd)) throw new Error('FREE_CHAIN_BUDGET_INVALID_INPUT');
  if (cfg.errors.includes('FREE_CHAIN_PAID_DAILY_CAP_USD')) throw new Error('FREE_CHAIN_BUDGET_UNAVAILABLE');
  const db = getServerDb(); if (!db) throw new Error('FREE_CHAIN_STORE_UNAVAILABLE');
  const result = await new FreeChainStore(db).setPaidBudgetPolicy({ ...(action.budgetMode ? { budgetMode: action.budgetMode } : {}), capNanoUsd: Math.round(action.capUsd * 100) * 10_000_000,
    expectedRevision: action.expectedRevision, actorUid: actor, reason: sanitizeText(action.reason, 500).slice(0, 500) });
  if (!result.ok) throw new Error(result.reason === 'conflict' ? 'FREE_CHAIN_BUDGET_CONFLICT' : result.reason === 'invalid_input' ? 'FREE_CHAIN_BUDGET_INVALID_INPUT' : 'FREE_CHAIN_BUDGET_UNAVAILABLE');
  return { ok: true, ...(result.policy.budgetMode ? { budgetMode: result.policy.budgetMode } : {}), capUsd: result.policy.capNanoUsd / 1e9, policyRevision: result.policy.revision };
}
export async function freeChainAdminView(): Promise<FreeChainAdminView> {
  const cfg = freeChainConfig();
  if (cfg.errors.includes('FREE_CHAIN_ORDER')) throw new FreeChainConfigurationError();
  const db = getServerDb(); if (!db) throw new Error('FREE_CHAIN_STORE_UNAVAILABLE');
  const control = await readControls(db, cfg); const store = new FreeChainStore(db);
  const spend = await store.spendSnapshot(Date.now());
  // Request-local reuse only: both Flash models share one account/reset scope.
  const quotas = new Map<string, ReturnType<FreeChainStore['quotaSnapshot']>>();
  const providers = await Promise.all(cfg.rungs.map(async rung => {
    const scope: Parameters<FreeChainStore['quotaSnapshot']>[0] = { provider: accountId(rung.id), model: rung.id === 'openrouter' || accountId(rung.id) === 'glm' ? 'account-free-models' : rung.model, timeZone: rung.timeZone, ...(rung.id === 'openrouter' || accountId(rung.id) === 'glm' ? { quotaScope: 'account' } : {}) };
    const scopeKey = JSON.stringify(scope);
    let snapshot = quotas.get(scopeKey);
    if (!snapshot) { snapshot = store.quotaSnapshot(scope); quotas.set(scopeKey, snapshot); }
    const usage = await snapshot;
    return { id: rung.id, model: sanitizeText(rung.id === 'openrouter' ? cfg.openRouterModels.join(', ') : rung.model, 1000), configured: rung.configured, disabled: control.disabledProviders.includes(rung.id), reason: rungReason(rung, cfg),
      usage: usage.available ? { ...usage.usage } : undefined, nextResetAt: usage.dailyResetAt, limits: { rpm: rung.rpm, rpd: rung.rpd, tpm: rung.tpm, tpd: rung.tpd, ...(rung.id === 'cloudflare' ? { neuronsPerDay: 10000 } : {}) }, circuit: getBreaker(`free-chat-chain:${rung.id}`).snapshot() };
  }));
  return { order: cfg.order, enabled: cfg.enabled, runtimeEnabled: control.enabled, rolloutPercent: control.rolloutPercent, allowListConfigured: cfg.allowUids.length > 0, providers,
    paid: { budgetMode: spend.budgetMode ?? 'capped', policyState: spend.available ? 'initialized' : 'uninitialized', configuredCapUsd: cfg.errors.includes('FREE_CHAIN_PAID_DAILY_CAP_USD') ? null : cfg.paidCapNanoUsd / 1e9, capUsd: spend.capNanoUsd === null ? null : spend.capNanoUsd / 1e9, policyRevision: spend.policyRevision, reservedUsd: spend.available ? spend.heldNanoUsd / 1e9 : null, reportedUsd: spend.available ? spend.spentNanoUsd / 1e9 : null },

    limitations: [
      (() => { const s = cheaperInferenceAdminStatus(); return `CheaperInference (${s.defaultModel} @ ${s.baseUrl}): mode=${s.mode}, key=${s.apiKeyConfigured ? 'configured' : 'missing'} (off|admin|all). Default off; admin = exclusive for verified admins; all = first paid rung for everyone.`.slice(0, 500); })(),
      `Configured quota limits use a ${cfg.safetyMargin * 100}% admission margin.`, 'Preview only until owner verifies account tiers, quotas, privacy and model quality. No live account verification was performed.', 'Metrics are a uniform 1-in-64 request sample in a bounded 4096-slot ring of the last 24 hours, not exhaustive totals; shares and quantiles describe the sample only, not exact traffic rates or production p95. Circuit state is local; durable cooldowns protect other instances.', 'Only the verified direct DeepSeek Flash profile can pass the peak-rate reservation and unchanged free-tier price ceiling gates; privacy, quota and shared-budget checks still apply. No live paid request was verified.', 'Environment OFF restores the legacy ladder unless strict-free policy applies. It is not a global spending kill switch.', 'Context and token quota admission use an estimate, not a model-matched tokenizer. Cloudflare neuron admission reserves the entire documented 24000-token input context plus capped output.', 'Free-plan attestations expire; local quotas cannot see unrelated account traffic. Tokens, latency and availability are not guaranteed.', ...cfg.errors.map(e => `Invalid environment variable: ${e}`)] };
}

/** Deliberate admin refresh only. No controls/quota cache and no provider requests. */
export async function freeChainAdminMetrics(): Promise<FreeChainAdminMetrics> {
  const db = getServerDb(); if (!db) throw new Error('FREE_CHAIN_STORE_UNAVAILABLE');
  const observedAt = Date.now();
  const records = await controlRef(db).collection('events')
    .where('at', '>', observedAt - 86400000).where('at', '<=', observedAt)
    .select('at', 'rung', 'latencyMs', 'fallbacks', 'cacheHit').limit(FREE_CHAIN_METRICS_SCAN_LIMIT).get();
  const events = records.docs.map(d => d.data()).filter(d => typeof d.at === 'number' && d.at > observedAt - 86400000 && d.at <= observedAt);
  const latencies = events.map(d => d.latencyMs).filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0).sort((a, b) => a - b);
  const ratio = (n: number) => events.length ? n / events.length : null;
  return { observedAt, scanLimit: FREE_CHAIN_METRICS_SCAN_LIMIT, windowHours: 24, sampleCount: events.length, complete: false,
    shareByProvider: Object.fromEntries(FREE_CHAIN_PROVIDER_IDS.map(id => [id, ratio(events.filter(e => e.rung === id).length)])),
    fallbackRate: ratio(events.filter(e => e.fallbacks > 0).length), p50Ms: latencies.length ? latencies[Math.floor((latencies.length - 1) * .5)] : null,
    p95Ms: latencies.length ? latencies[Math.floor((latencies.length - 1) * .95)] : null, cacheHitRate: ratio(events.filter(e => e.cacheHit).length) };
}
