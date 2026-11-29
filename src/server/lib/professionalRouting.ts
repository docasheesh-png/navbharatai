import { strictFreeRequired } from '../AI/inferencePolicy';
import { strictFreeText } from '../AI/LiveRegistry/runtime';
import type { AIProviderResponse } from '../AI/Router/ProviderTypes';
import { isGatewayRouteSelected, isGatewayTerminalError } from '../AI/InferenceGateway/runtime';
// Shared Professional-AI model routing (admin 2026-07-24: "Other AI ki API call = Professional AI").
//
// CheaperInference (CHEAPERINFERENCE=off|admin|all) is Free Chat only in this change.
// Doctor AI and App Builder stay on their own routes. Do not mix Chat / Professional / App Builder budgets.
//
// WHY THIS EXISTS: the 70+ config-driven professionals (Doctor AI, Lawyer AI, …) answer through one
// resilient model chain, while the "Other AI" tools (AI Debugger, Design pass, …) used the flat 'free'
// router. The admin wants the Other-AI tools to use the SAME AI as Professional AI. Rather than copy the
// chain into every tool (which would drift — rule 2/3), the professional chain lives HERE, and BOTH the
// professionals engine and the Other-AI tools call this one function. One implementation, no drift.
//
// The chain (identical to what the professionals used):
//   1. professional-free  → GLM-4.7-Flash (leader, both tiers).
//   2. on failure: free tier → professional-free-fallback (Vertex Gemini flash / flash-lite);
//                  paid tier → professional (Grok → Gemini → Vertex → Claude-Haiku, sequential fallback).
//
// WHITE-LABEL: this returns raw model content; callers keep their own white-label system prompts, so no
// provider identity ever leaks to the user.

import { AIRouterManager } from '../AI/AIRouterManager';
import { chatTurnCost, type ChatTurnUsage } from './chatSpend';
import { recordAiSpend } from './aiSpendZone';
import { assistantSpendStore } from './AssistantSpendStore';
import { usdInrRate } from './UsdInrRate';

export type ProfessionalTier = 'free' | 'paid';
export interface ProfessionalDispatchOptions {
  signal?: AbortSignal;
  beforeDispatch?: () => void;
  /**
   * ALL_PROVIDERS (owner 2026-11-29): opt-in, passed ONLY by the professionals engine for a non-health turn.
   * `paid` = existing Pass holder or free-listed account. Every other caller (Other-AI tools, developer API, Doctor
   * AI) leaves this unset and gets exactly the chain below, unchanged.
   */
  allProviders?: { paid: boolean; health: boolean; private?: boolean };
}
function assertProfessionalDispatch(opts?: ProfessionalDispatchOptions): void { opts?.signal?.throwIfAborted(); opts?.beforeDispatch?.(); }

/** One answered turn: the text the user gets, plus what it cost us to produce. */
export interface ProfessionalAnswer {
  content: string;
  /**
   * What the provider reported for this call — the input to chatSpend.chatTurnCost. `usage` is absent
   * when the provider reported nothing, which callers must treat as UNMEASURED rather than free.
   * ADMIN-ONLY: `provider`/`model` are vendor identities and must never reach a user-facing surface
   * (White-Label Law §2) — they exist here so the cost can be priced against the right rate card.
   */
  spend: ChatTurnUsage;
}

/**
 * Call the Professional-AI resilient chain and return the model's text AND what it cost.
 *
 * The text-only `callProfessionalAI` below stays the entry point for every existing caller; this is
 * the same chain with the cost kept instead of discarded. Until now the router's answer carried no
 * token usage at all, so every AI outside the v5 builder was unpriced — see chatSpend.ts.
 *
 * `tier` picks the fallback universe (default 'free' — the cheap, Claude-free path the Other-AI tools
 * should use). Throws only when every provider in the chain fails (the caller then reports an honest
 * error — never a fake result).
 */
export async function callProfessionalAIWithUsage(
  systemPrompt: string,
  prompt: string,
  tier: ProfessionalTier = 'free',
  opts?: ProfessionalDispatchOptions,
): Promise<ProfessionalAnswer> {
  assertProfessionalDispatch(opts);
  const gatewaySelected = isGatewayRouteSelected();
  const answer = (response: Pick<AIProviderResponse, 'content' | 'provider' | 'model' | 'usage' | 'pricingProof' | 'inferenceGateway' | 'gatewayPricingProof'>): ProfessionalAnswer => {
    const spend: ChatTurnUsage = {
      pricingProof: response.pricingProof,
      inferenceGateway: response.inferenceGateway,
      gatewayPricingProof: response.gatewayPricingProof,
      provider: response.provider,
      model: response.model,
      inputTokens: response.usage?.inputTokens,
      outputTokens: response.usage?.outputTokens,
    };
    // THE ONE LINE that gives every Other-AI tool correct billing without its own plumbing: any caller
    // running inside a spend zone accumulates this call automatically, including a tool that fans out
    // over batches and makes a dozen of them. See aiSpendZone.ts. A no-op outside a zone.
    recordAiSpend(spend);
    // WHICH RUNG ANSWERED — recorded in the same place, for the same reason. Our assistants are
    // effectively free only because the tier-1 leader is priced at zero, which is a VENDOR's decision.
    // If that changes, every turn quietly routes to a paid rung below and nothing breaks, nothing
    // complains, and the bill moves — so the free/paid split has to be measured while it is still
    // boring. Sitting beside recordAiSpend is what makes it cover every professional and every
    // Other-AI tool by construction, rather than by remembering to add it at each call site.
    // Deliberately NOT awaited: a telemetry write must never delay or fail a user's answer.
    void assistantSpendStore.record({
      provider: spend.provider,
      model: spend.model,
      cost: chatTurnCost(spend, usdInrRate()),
    });
    return { content: response.content, spend };
  };

  // Strict policy has one bounded dispatcher; never repeat its exhausted fallback chain.
  if (!gatewaySelected && strictFreeRequired()) return answer(await strictFreeText({ prompt, systemPrompt, ...(opts?.signal ? { signal: opts.signal } : {}) }));

  // ALL_PROVIDERS: paid → race/expensive BEFORE the existing chain; free → cheap, then expensive AFTER it.
  const extra = !gatewaySelected && opts?.allProviders && !opts.allProviders.health ? await professionalExtra(systemPrompt, prompt, opts) : null;
  if (extra) {
    assertProfessionalDispatch(opts);
    const front = await extra.mod.runFront(extra.plan, extra.turn);
    if (front?.ok) return answer(extraResponse(front));
    try {
      return await existingProfessionalChain(systemPrompt, prompt, tier, opts, gatewaySelected, answer);
    } catch (error) {
      if (isGatewayTerminalError(error) || opts?.signal?.aborted) throw error;
      const tail = await extra.mod.runRungsInOrder(extra.plan.after, extra.turn);
      if (tail?.ok) return answer(extraResponse(tail));
      throw error;
    }
  }
  return existingProfessionalChain(systemPrompt, prompt, tier, opts, gatewaySelected, answer);
}

async function professionalExtra(systemPrompt: string, prompt: string, opts: ProfessionalDispatchOptions) {
  const mod = await import('../AI/AllProviders/chain');
  const paid = opts.allProviders?.paid === true;
  const privateTurn = opts.allProviders?.private === true;
  const plan = mod.planExtraRungs({ surface: 'professional', paid, health: false, private: privateTurn });
  if (!plan || (!plan.race.length && !plan.before.length && !plan.after.length)) return null;
  return { mod, plan, turn: { surface: 'professional' as const, paid, health: false, private: privateTurn, system: systemPrompt, prompt, ...(opts.signal ? { signal: opts.signal } : {}) } };
}

/** An added rung's answer in the shape `answer()` prices. `provider`/`model` stay ADMIN-ONLY (spend record). */
function extraResponse(out: import('../AI/AllProviders/chain').ExtraOutcome): Pick<AIProviderResponse, 'content' | 'provider' | 'model' | 'usage'> {
  return { content: out.content, provider: out.provider as AIProviderResponse['provider'], model: out.model, ...(out.usage ? { usage: out.usage } : {}) };
}

/** The chain as it was before ALL_PROVIDERS: GLM leader, then the tier's fallback namespace. Unchanged. */
async function existingProfessionalChain(
  systemPrompt: string,
  prompt: string,
  tier: ProfessionalTier,
  opts: ProfessionalDispatchOptions | undefined,
  gatewaySelected: boolean,
  answer: (response: Pick<AIProviderResponse, 'content' | 'provider' | 'model' | 'usage' | 'pricingProof' | 'inferenceGateway' | 'gatewayPricingProof'>) => ProfessionalAnswer,
): Promise<ProfessionalAnswer> {

  // Tier-1 leader (both tiers) — GLM-flash. Any failure/rate-limit/empty reply falls through silently.
  try {
    assertProfessionalDispatch(opts);
    const leader = AIRouterManager.getRouter('professional-free');
    const { response, telemetry } = await (opts?.signal ? leader.routeRaced(prompt, systemPrompt, undefined, opts.signal) : leader.routeRaced(prompt, systemPrompt));
    if (telemetry.success && response.content?.trim()) return answer(response);
  } catch (error) {
    // A selected gateway already owns its entire candidate chain. A refusal,
    // cancellation, partial answer or missing authority is final, not a reason to
    // start a second logical request through the legacy professional fallback.
    if (gatewaySelected || isGatewayTerminalError(error)) throw error;
    assertProfessionalDispatch(opts);
    /* Unselected turns retain the tier's existing fallback universe. */
  }

  // Defensive contract guard: a selected runtime must throw rather than return
  // an unsuccessful/empty result. Even a malformed result cannot reopen legacy.
  if (gatewaySelected) throw new Error('The selected AI route did not return an answer.');

  assertProfessionalDispatch(opts);
  const fallbackNs = tier === 'free' ? 'professional-free-fallback' : 'professional';
  const router = AIRouterManager.getRouter(fallbackNs);
  // Both tiers walk their fallback ladder sequentially: only the provider that answers is billed.
  const { response, telemetry } = await (opts?.signal
    ? router.route(prompt, systemPrompt, undefined, undefined, opts.signal)
    : router.route(prompt, systemPrompt));
  if (telemetry.success && response.content?.trim()) return answer(response);
  throw new Error('All AI providers failed.');
}

/**
 * Call the Professional-AI resilient chain and return the model's text. Unchanged for every caller —
 * it now simply drops the cost half of the answer above.
 */
export async function callProfessionalAI(
  systemPrompt: string,
  prompt: string,
  tier: ProfessionalTier = 'free',
  opts?: ProfessionalDispatchOptions,
): Promise<string> {
  const { content } = await (opts ? callProfessionalAIWithUsage(systemPrompt, prompt, tier, opts) : callProfessionalAIWithUsage(systemPrompt, prompt, tier));
  return content;
}
