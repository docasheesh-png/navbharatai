import { observeChatOutcome } from './chatOutcomeObservation';
import { fixedTextChainSelected } from './fixedTextChain';
import { InferenceGatewayTerminalError } from './InferenceGateway/dispatchBoundary';
import { currentFreeAnswerSignal } from '../lib/freeAnswerQuotaContext';
import type { FreeChainContext } from './FreeChain/rollout';
import type { FreeChainTelemetry } from './FreeChain/telemetry';
import { strictFreeChat } from './LiveRegistry/runtime';
import { strictFreeRequired } from './inferencePolicy';
import { AIRouterManager } from './AIRouterManager';
import type { TraceContext } from '../../../server';
import type { FreeTextResult } from './LiveRegistry/dispatcher';
import type { ProviderUsage } from './Router/ProviderTypes';
import type { StreamOutcome } from './Router/AIRouter';
import { isGatewayRouteSelected, isGatewayTerminalError } from './InferenceGateway/runtime';
import { compactConversationForModel } from '../../lib/chatContextWindow';

/**
 * What one routed call really was.
 *
 * 🔴 WHY THIS TYPE EXISTS (2026-09-12). `route()` returned ONLY the text, so every fact the router
 * already knew — which engine answered, which model, how long it took, and the tokens the provider
 * itself reported — was thrown away one line after it arrived. The chat route then had to write
 * SOMETHING into `ai_usage_logs`, and what it wrote was invented: `provider: 'auto'`, `model: 'auto'`,
 * `latencyMs: 0`, `estimated_provider_cost: 0`, and an output-token count derived from
 * `response.length / 4`.
 *
 * Those five fabrications are what the admin dashboard was built on, so it showed: engine cost ₹0.0000
 * however much was spent, "cost per request ₹0.00000", a PLATFORM MARGIN that was arithmetically just
 * revenue (revenue − 0), an API ranking where one imaginary provider called AUTO held 100% of traffic
 * at 0 ms, and a token total that was a character count divided by four.
 *
 * The truth was never missing — `AIProviderResponse` has carried `provider`, `model`, `latencyMs` and
 * an optional real `usage` all along. This returns it instead of discarding it.
 *
 * 🔒 `usage` STAYS OPTIONAL, and callers must keep it that way. A provider that reports no tokens
 * leaves it undefined, and the honest record is "not measured" — never a length-based guess, which is
 * exactly the failure this replaced. See ProviderTypes.ts and chatSpend.ts, which already say so.
 */
export interface RoutedCall {
  content: string;
  /** The engine that actually answered. `'NONE'` when every provider failed — never a guess. */
  provider: string;
  model: string;
  latencyMs: number;
  /** Tokens the provider reported. Absent = it reported none. */
  usage?: ProviderUsage;
  pricingProof?: FreeTextResult['pricingProof'];
  /** False when nothing answered and `content` is the apology, not an answer. */
  ok: boolean;
  freeChain?: FreeChainTelemetry;
  inferenceGateway?: import('./Router/ProviderTypes').AIProviderResponse['inferenceGateway'];
  gatewayPricingProof?: import('./Router/ProviderTypes').AIProviderResponse['gatewayPricingProof'];
}

/** Which path answered, for the P4 decision record (read at the end of the call, inside its own context). */
const decisionPath = (): 'gateway' | 'legacy' => (isGatewayRouteSelected() ? 'gateway' : 'legacy');

type ExtraAnswer = import('./AllProviders/chain').ExtraOutcome;
/** An added rung's answer in the router's own shape. `provider`/`model` are ADMIN-ONLY (cost log). */
function routedFromExtra(answer: ExtraAnswer): RoutedCall {
  return { ok: true, content: answer.content, provider: answer.provider, model: answer.model, latencyMs: answer.latencyMs, ...(answer.usage ? { usage: answer.usage } : {}) };
}
function streamFromExtra(answer: ExtraAnswer): StreamOutcome {
  // `stalled` keeps ok:true, the router's own contract: what was delivered stands (AIRouter.ts StreamOutcome).
  return { ok: true, provider: answer.provider, model: answer.model, latencyMs: answer.latencyMs, raced: answer.raced,
    ...(answer.usage ? { usage: answer.usage } : {}), ...(answer.reason === 'stalled' ? { reason: 'stalled' as const } : {}) };
}

export class UniversalAIRouter {
  private readonly TIMEOUT_MS = 90000;

  async route(
    message: string,
    history: any[] = [],
    tier: 'navbharat' | 'free' | 'sda' | 'doctor' | 'professional' = 'navbharat',
    traceContext?: TraceContext,
    systemPrompt?: string,
  ): Promise<string> {
    return (await this.routeDetailed(message, history, tier, traceContext, systemPrompt)).content;
  }

  /**
   * The same call, with everything the router knew about it.
   *
   * `route()` delegates here rather than duplicating the logic, so the text path and the telemetry
   * path can never drift — the bug this fixes was born from exactly that kind of split.
   */
  async routeDetailed(
    message: string,
    history: any[] = [],
    tier: 'navbharat' | 'free' | 'sda' | 'doctor' | 'professional' = 'navbharat',
    _traceContext?: TraceContext,
    systemPrompt?: string,
    allowFreeChatHedge = false,
    signal?: AbortSignal,
    freeChainContext?: FreeChainContext,
  ): Promise<RoutedCall> {
    const quotaSignal = currentFreeAnswerSignal();
    const observedSignal = signal && quotaSignal ? AbortSignal.any([signal, quotaSignal]) : signal ?? quotaSignal;
    return observeChatOutcome(tier, observedSignal, () =>
      this.routeDetailedInner(message, history, tier, _traceContext, systemPrompt, allowFreeChatHedge, signal, freeChainContext),
      undefined, decisionPath);
  }

  private async routeDetailedInner(
    message: string,
    history: any[] = [],
    tier: 'navbharat' | 'free' | 'sda' | 'doctor' | 'professional' = 'navbharat',
    _traceContext?: TraceContext,
    systemPrompt?: string,
    allowFreeChatHedge = false,
    signal?: AbortSignal,
    freeChainContext?: FreeChainContext,
  ): Promise<RoutedCall> {
    const quotaSignal = currentFreeAnswerSignal();
    signal = signal && quotaSignal ? AbortSignal.any([signal, quotaSignal]) : signal ?? quotaSignal;
    if (!isGatewayRouteSelected() && (tier === 'navbharat' || (fixedTextChainSelected() && tier === 'free')) && freeChainContext) {
      const { maybeFreeChain } = await import('./FreeChain/runtime');
      // ALL_PROVIDERS (owner 2026-11-29): extra rungs around FreeChain for ordinary Chat turns. Null plan (switch
      // off, health turn, strict-free, fixed chain) ⇒ exactly today's path.
      const extra = tier === 'navbharat' ? await this.allProvidersPlan(message, history, systemPrompt, signal, freeChainContext) : null;
      if (extra) {
        const front = await extra.runFront(extra.plan, extra.turn);
        if (front?.ok) return routedFromExtra(front);
      }
      const chain = await maybeFreeChain({ message, history, systemPrompt, signal, context: freeChainContext });
      if (chain && extra && !chain.ok && !signal?.aborted) {
        const tail = await extra.runRungsInOrder(extra.plan.after, extra.turn);
        if (tail?.ok) return routedFromExtra(tail);
      }
      if (chain) return chain;
    }
    if (fixedTextChainSelected() && !isGatewayRouteSelected()) {
      signal?.throwIfAborted();
      throw new InferenceGatewayTerminalError('fixed-chain-ingress-authority-unavailable');
    }
    const ns = this.namespaceFor(tier);
    const fullPrompt = this.buildPrompt(message, history);
    console.log(`[UNIVERSAL_ROUTER] tier=${tier} ns=${ns} promptLen=${fullPrompt.length}`);
    if (!isGatewayRouteSelected() && strictFreeRequired() && allowFreeChatHedge) {
      const result = await strictFreeChat({ prompt: fullPrompt, systemPrompt, signal });
      return { ...result, ok: true };
    }
    const router = AIRouterManager.getRouter(ns);
    let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new AbortController();
    const bounded = !strictFreeRequired() && !isGatewayRouteSelected();
    const requestSignal = bounded ? (signal ? AbortSignal.any([signal, deadline.signal]) : deadline.signal) : signal;
    try {
      requestSignal?.throwIfAborted();
      // Abort the physical request as well as bounding the observer. A provider that ignores
      // cancellation still owns its AIRouter slot until its promise actually settles.
      const timeout = bounded ? new Promise<never>((_, reject) => {
        deadlineTimer = setTimeout(() => {
          const error = new Error('timeout');
          deadline.abort(error);
          reject(error);
        }, this.TIMEOUT_MS);
      }) : undefined;
      const call = router.route(fullPrompt, systemPrompt, undefined, undefined, requestSignal);
      const { response, telemetry } = await (timeout ? Promise.race([call, timeout]) : call);
      requestSignal?.throwIfAborted();
      // 🔒 THE PROVIDER NAME COMES FROM TELEMETRY, NOT FROM THE RESPONSE. When every provider fails,
      // AIRouter still returns a response object stamped `provider: 'GEMINI', model: 'fallback'` so the
      // caller has a shape to read — but nothing from Gemini ran. Its telemetry says `provider: 'NONE'`
      // and `success: false`, which is the honest record, so that is the one recorded.
      const ok = telemetry?.success !== false;
      return {
        content: response.content,
        provider: ok ? (telemetry?.provider || response.provider) : 'NONE',
        model: ok ? response.model : 'none',
        latencyMs: Number.isFinite(telemetry?.latency) ? Number(telemetry.latency) : Number(response.latencyMs) || 0,
        usage: ok ? response.usage : undefined,
        pricingProof: ok ? response.pricingProof : undefined,
        inferenceGateway: response.inferenceGateway,
        gatewayPricingProof: response.gatewayPricingProof,
        ok,
      };
    } catch (e: any) {
      if (strictFreeRequired() || isGatewayTerminalError(e)) throw e;
      console.error('[UNIVERSAL_ROUTER] exhausted:', e.message);
      // Nothing answered, so nothing is claimed: no provider, no model, no tokens.
      return {
        content: 'The AI service is temporarily busy. Please try again in 1-2 minutes. 🙏',
        provider: 'NONE', model: 'none', latencyMs: 0, ok: false,
      };
    } finally {
      if (deadlineTimer) clearTimeout(deadlineTimer);
    }
  }

  async routeStream(
    message: string,
    history: any[],
    tier: string,
    systemPrompt: string | undefined,
    onChunk: (text: string, source?: 'notice') => void,
    signal?: AbortSignal,
    allowFreeChatHedge = false,
    freeChainContext?: FreeChainContext,
  ): Promise<StreamOutcome> {
    let visible = false;
    const quotaSignal = currentFreeAnswerSignal();
    const observedSignal = signal && quotaSignal ? AbortSignal.any([signal, quotaSignal]) : signal ?? quotaSignal;
    return observeChatOutcome(tier, observedSignal, () =>
      this.routeStreamInner(message, history, tier, systemPrompt, (text, ...source) => {
        if (source[0] !== 'notice' && text.trim()) visible = true;
        onChunk(text, ...source);
      }, signal, allowFreeChatHedge, freeChainContext), () => visible, decisionPath);
  }

  private async routeStreamInner(
    message: string,
    history: any[],
    tier: string,
    systemPrompt: string | undefined,
    onChunk: (text: string, source?: 'notice') => void,
    signal?: AbortSignal,
    allowFreeChatHedge = false,
    freeChainContext?: FreeChainContext,
  ): Promise<StreamOutcome> {
    if (!isGatewayRouteSelected() && (tier === 'navbharat' || (fixedTextChainSelected() && tier === 'free')) && freeChainContext) {
      const { maybeFreeChain } = await import('./FreeChain/runtime');
      // ALL_PROVIDERS (owner 2026-11-29). Null plan ⇒ exactly today's path.
      const extra = tier === 'navbharat' ? await this.allProvidersPlan(message, history, systemPrompt, signal, freeChainContext, (text) => onChunk(text)) : null;
      if (!extra) {
        const chain = await maybeFreeChain({ message, history, systemPrompt, signal, onChunk, context: freeChainContext });
        if (chain) return chain;
      } else {
        const front = await extra.runFront(extra.plan, extra.turn);
        if (front) return streamFromExtra(front);
        // FreeChain's "busy" notice is held while the cheap/expensive tail can still answer.
        const gate = new extra.NoticeGate(onChunk);
        const chain = await maybeFreeChain({ message, history, systemPrompt, signal, onChunk: gate.wrap, context: freeChainContext });
        if (chain && !chain.ok && !gate.sentAnswer && !signal?.aborted && chain.reason !== 'aborted') {
          const tail = await extra.runRungsInOrder(extra.plan.after, extra.turn);
          if (tail) return streamFromExtra(tail);
        }
        gate.flush();
        if (chain) return chain;
      }
    }
    if (fixedTextChainSelected() && !isGatewayRouteSelected()) {
      signal?.throwIfAborted();
      throw new InferenceGatewayTerminalError('fixed-chain-ingress-authority-unavailable');
    }
    if (!isGatewayRouteSelected() && strictFreeRequired() && allowFreeChatHedge) {
      const result = await strictFreeChat({ prompt: this.buildPrompt(message, history), systemPrompt, onChunk, signal });
      return { ...result, ok: true }; // Actual hedge attempts are audited by the dispatcher, not guessed here.
    }
    const ns = this.namespaceFor(tier);
    const router = AIRouterManager.getRouter(ns);
    const fullPrompt = this.buildPrompt(message, history);
    return await router.routeStream(fullPrompt, systemPrompt, onChunk, signal);
  }

  /**
   * The ALL_PROVIDERS plan for one Chat turn, or null when nothing is added: master switch off, a health turn
   * (unchanged by owner decision), strict-free mode, or the fixed text chain. Loaded lazily, like FreeChain.
   */
  private async allProvidersPlan(
    message: string, history: any[], systemPrompt: string | undefined, signal: AbortSignal | undefined,
    context: FreeChainContext, onText?: (text: string) => void,
  ) {
    if (context.healthTurn || strictFreeRequired() || fixedTextChainSelected()) return null;
    const mod = await import('./AllProviders/chain');
    const paid = context.paidUser === true;
    // A private turn (profile/memory) keeps FreeChain's own exclusion of paid rungs: nothing is added.
    const plan = mod.planExtraRungs({ surface: 'chat', paid, health: false, private: context.privateTurn === true, seed: `${context.uid}:${context.conversationKey}:${Date.now()}` });
    if (!plan || (!plan.race.length && !plan.before.length && !plan.after.length)) return null;
    const turn = { surface: 'chat' as const, paid, health: false, private: context.privateTurn === true, system: systemPrompt, prompt: this.buildPrompt(message, history), signal, ...(onText ? { onText } : {}) };
    return { plan, turn, runFront: mod.runFront, runRungsInOrder: mod.runRungsInOrder, NoticeGate: mod.NoticeGate };
  }

  // Map a request tier to its ISOLATED router universe. Every professional AI —
  // Doctor AI (SDA), Teacher, Lawyer, CA, Astrologer, Kisan, … — shares the
  // 'professional' namespace (Grok→Gemini→Vertex→Claude-last) so the whole
  // professional universe is isolated from FREE and PRO and never shares routing
  // state with them. FREE must never reach Claude.
  private namespaceFor(tier: string): 'free' | 'pro' | 'professional' {
    if (tier === 'sda' || tier === 'doctor' || tier === 'professional') return 'professional';
    // The 'pro' namespace is no longer reachable from a chat tier: the two tiers that mapped to it
    // (vishwakarma-pro, vip) were deleted with Vishwakarma on 2026-09-12. The namespace itself is kept
    // because it is generic machinery a future PRO chat surface would map straight onto.
    return 'free';
  }

  /**
   * The model-facing prompt for one conversation.
   *
   * 🔴 WHY THIS DELEGATES NOW (admin 2026-11-25: the chat forgets the opening after 10–15 messages).
   * This method kept its own private rule — the last 15 turns at 1,500 characters, everything older
   * squeezed into one 150-characters-per-turn summary line. That is the third of the three
   * independent cuts described at the top of `lib/chatContextWindow.ts`, and because each one ran on
   * the output of the last, their losses multiplied: by the time a conversation reached fifteen
   * messages the opening had been shortened twice before this line ever saw it. There is now ONE
   * window, so changing how much a chat remembers is one edit in one file.
   */
  private buildPrompt(message: string, history: any[]): string {
    if (!history || history.length === 0) return message;
    const turns = compactConversationForModel(history).turns;
    if (!turns.length) return message;
    const rendered = turns
      .map(turn => `${turn.role === 'user' ? 'User' : 'Assistant'}: ${turn.content}`)
      .join('\n');
    return `${rendered}\nUser: ${message}`;
  }
}
