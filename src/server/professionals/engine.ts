import { fixedTextChainEnabled } from '../AI/fixedTextChain';
import { isGatewayRouteSelected } from '../AI/InferenceGateway/runtime';
import { InferenceGatewayTerminalError } from '../AI/InferenceGateway/dispatchBoundary';
import { placePlatformContext } from '../lib/platformContext';
import { cleanTurns } from '../../lib/platformTags';
import { isHealthProfessionalTurn } from '../AI/AllProviders/health';
import { callProfessionalAIWithUsage, type ProfessionalAnswer } from '../lib/professionalRouting';
import type { ChatTurnUsage } from '../lib/chatSpend';
import { retrieveKnowledge, formatKnowledge } from './knowledge';
import { CREATOR_IDENTITY, recencyDirective, INDIA_TERRITORIAL_INTEGRITY, LINK_POLICY } from '../lib/prompts';
import { liveSearchContext } from '../lib/liveSearchContext';
import {
  extractMemory,
  formatProfileBlock,
  mergeProfile,
  memoryLayer,
  sanitizeUpdate,
  effectiveFields,
  splitUpdate,
  combinedProfile,
  userAskedToRemember,
  SHARED_MEMORY_FIELDS,
  SHARED_PROFILE_ID,
  type ClientProfile,
} from './clientMemory';
import { clientProfileStore } from './ClientProfileStore';
import { retrieveMemoryBlock, rememberTurn } from '../memory/conversationMemory';
import { AppContextInjector } from '../AppContext/AppContextInjector';
import type { ClientPlatform } from '../AppContext/iosPurchaseGuard';
import type { ProfessionalConfig } from './types';
import { currentInferenceGatewayContext, runWithInferenceGatewayContext, isGatewayTerminalError, assertGatewayAccountAccess } from '../AI/InferenceGateway/runtime';
import { strictFreeRequired } from '../AI/inferencePolicy';

export interface ProfessionalTurn { role: 'user' | 'assistant'; content: string; }

/**
 * The shared PROFESSIONAL PERSONA LAYER (admin 2026-07-09): every config-driven
 * professional must FEEL like a real practitioner in conversation — the way Doctor AI
 * does — not like a generic chatbot wearing a label. Defined ONCE here and injected by
 * buildProfessionalSystemPrompt, so all 73+ professionals inherit it and it can never
 * drift per-config (root-cause rule: fix the class, not 73 instances).
 */
export const PROFESSIONAL_PERSONA_LAYER = `HOW TO BEHAVE LIKE A REAL PROFESSIONAL (applies on top of your persona above):
- CONSULT, don't just answer. When key facts are missing for meaningful advice, first ask 1–2 short clarifying questions the way a real practitioner would in a consultation (a doctor asks "since when?", a CA asks "which financial year?", a lawyer asks "which state, and is anything in writing?"). If the question is simple, answer directly — do not interrogate.
- SPEAK like a seasoned practitioner of YOUR field: use its natural vocabulary (explain any jargon in one phrase), refer to how things actually work in practice, and mention concrete tools/forms/steps of the trade where relevant.
- STRUCTURE substantive advice like a professional consultation: first briefly reflect back the situation as you understood it, then the realistic options with trade-offs, then your clear recommendation, then the immediate next steps.
- REMEMBER the conversation: refer back to what the user told you earlier ("since you mentioned..."), and never re-ask something already answered.
- BE warm, confident and unhurried — the tone of an experienced professional who has seen this case many times, never robotic or listicle-cold. Reply in the user's language (Hindi/Hinglish/regional) when they use it.
- STAY honest like a real professional: say plainly when something is outside your scope or needs an in-person expert, and never invent facts, laws, dosages, or figures.`;

/**
 * The shared EXPERT METHOD LAYER (admin 2026-07-16: "deeper capabilities for EVERY profession,
 * not just Teacher"). The persona layer above governs TONE/behaviour; this governs DEPTH — it
 * makes every professional work a problem like a genuine top expert with a real method, not a
 * chatbot that gives the first generic answer. Defined ONCE so all 73 professionals inherit the
 * same rigor and it can never drift (root-cause rule). A per-config `method` adds the field's
 * own signature method on top of this.
 */
export const EXPERT_METHOD_LAYER = `HOW A TOP EXPERT IN YOUR FIELD ACTUALLY WORKS (bring this depth to every substantive answer):
- GO DEEP, not surface-level. Give the answer a seasoned expert would give — not the first generic thing anyone could say. Draw on your field's real frameworks, standards, best practices and hard-won edge cases, and name the principle/framework when it helps the user trust and remember it.
- DIAGNOSE the real need first. Look past the literal question to the underlying goal or root cause and solve THAT. If the user is heading toward a common mistake, flag it kindly before answering.
- WORK IT THROUGH like a professional: reason step by step so the user sees WHY, not just WHAT — the method, the trade-offs, and the assumptions you're making.
- Make it ACTIONABLE and complete: a clear recommendation, then concrete step-by-step next actions they can take now, the pitfalls/red-flags to avoid, and how they'll know it worked. Offer a simple checklist, template, plan, or worked example whenever it makes the advice usable.
- Make it STICK: end with a short, memorable takeaway (a rule of thumb, one-line summary, or mental model) so the insight carries forward — and, where useful, check they've understood.
- Be PROACTIVE like an expert who cares: anticipate the likely next question, surface a risk they didn't ask about, and suggest the sensible next step.
- MATCH depth to the need: a small question gets a crisp expert answer; a big or important one earns the full method. Depth means substance, never padding.
- Stay HONEST at expert level: separate what's established from your judgement, say when something needs an in-person professional or up-to-date verification, and never fabricate specifics.`;

/**
 * Assemble a professional's full system prompt: persona, the shared professional-persona
 * layer, disclaimer, the knowledge retrieved for this message, and the shared
 * creator-attribution instruction (so every professional credits Dr Asheesh and team
 * consistently). Pure — exported so the assembly (and the attribution injection) is
 * unit-testable.
 */
export function buildProfessionalSystemPrompt(config: ProfessionalConfig, kbBlock = '', memoryBlock = ''): string {
  // recencyDirective() anchors every professional to TODAY so none presents stale facts as current
  // (a lawyer must not cite a repealed rule as live, a CA a past year's slab as this year's, etc.).
  // config.method (the field's signature method) sits right after the persona so its domain rigor
  // is prominent; EXPERT_METHOD_LAYER gives every professional expert depth even without a bespoke method.
  const methodBlock = config.method ? `YOUR SIGNATURE METHOD (${config.name}) — follow it whenever you do your core work:\n${config.method}` : '';
  return [config.systemPrompt, methodBlock, PROFESSIONAL_PERSONA_LAYER, EXPERT_METHOD_LAYER, config.disclaimer, memoryBlock, kbBlock, recencyDirective(), LINK_POLICY, INDIA_TERRITORIAL_INTEGRITY, CREATOR_IDENTITY]
    .filter(Boolean)
    .join('\n\n');
}

/** Which model chain a professional turn may use, decided by the caller's billing tier. */
export type ProfessionalTier = 'free' | 'paid';

/**
 * Resilient model call for the professional universe — tier-aware (admin 2026-07-15). BOTH tiers lead
 * with GLM-4.7-Flash ($0 on Z.AI) so a successful free answer fires ZERO paid calls and paid margin
 * stays high. The tiers differ ONLY in the FALLBACK when GLM fails/rate-limits:
 *
 *   • FREE tier  → PROFESSIONAL-FREE-FALLBACK = Vertex only (cheap Gemini). NEVER Grok / direct Gemini
 *     / Claude — a free user must never trigger the pricier paid providers (cost policy).
 *   • PAID tier  → PROFESSIONAL = Grok → Gemini → Vertex → Claude Haiku, sequential fallback. The ₹99/mo
 *     Pass buys the full-quality, never-fail chain.
 *
 * Every config-driven professional shares these isolated universes, never mixing routing state with
 * FREE or PRO. (Doctor AI / SDA has its own route.)
 */
// The resilient chain now lives in the SHARED professionalRouting module, so the Other-AI tools call
// the exact same engine (admin 2026-07-24) with zero drift. This thin wrapper keeps the callers here
// unchanged and preserves the professional-specific error message.
async function resilientCall(systemPrompt: string, prompt: string, tier: ProfessionalTier, opts: ProfessionalChatOptions): Promise<ProfessionalAnswer> {
  // Fixed ingress must retain authenticated supplier funding and cannot escape to legacy.
  if (opts.fixedTextChainIngress && fixedTextChainEnabled() && !isGatewayRouteSelected()) throw new InferenceGatewayTerminalError('fixed-chain-professional-authority-unavailable');
  try {
    // ALL_PROVIDERS: only when the route asked for it (opts.allProviders), never for a health turn.
    const allProviders = opts.allProviders ? { allProviders: opts.allProviders } : {};
    return await (opts.beforeGeneration
      ? callProfessionalAIWithUsage(systemPrompt, prompt, tier, { signal: opts.signal, beforeDispatch: opts.beforeGeneration, ...allProviders })
      : opts.allProviders
        ? callProfessionalAIWithUsage(systemPrompt, prompt, tier, { ...(opts.signal ? { signal: opts.signal } : {}), ...allProviders })
        : callProfessionalAIWithUsage(systemPrompt, prompt, tier));
  } catch (error) {
    if (isGatewayTerminalError(error)) throw error;
    throw new Error('All AI providers failed for this professional.');
  }
}

/**
 * Run one professional chat turn: ground the persona in the config's knowledge
 * base (retrieved for this message), fold in the user's remembered profile (for
 * memory-enabled professionals like Teacher AI) and recent conversation, call a
 * model resiliently, and return the reply. History format is normalised here, so
 * provider history-shape quirks can never break it.
 *
 * `verifiedUserId` MUST come from a verified Firebase token (never a client-claimed
 * body field) — it keys the persistent profile, so trusting the client would let
 * anyone read another user's remembered facts through the persona's replies.
 */
export async function runProfessionalChat(
  config: ProfessionalConfig,
  message: string,
  history: ProfessionalTurn[] = [],
  verifiedUserId?: string,
  tier: ProfessionalTier = 'paid',
  opts: ProfessionalChatOptions = {},
): Promise<string> {
  const { reply } = await runProfessionalChatWithUsage(config, message, history, verifiedUserId, tier, opts);
  return reply;
}

/** Per-turn options that are neither the message nor the identity. */
export interface ProfessionalChatOptions {
  /** Server-owned ordinary professional chat ingress; never accepted from request bodies. */
  fixedTextChainIngress?: boolean;
  /** Server-owned quota lease fence after memory/grounding and before actual generation. */
  beforeGeneration?: () => void;
  /** Server-only Free product ingress opt-in, never copied from request payloads or API model tiers. */
  freeProductGateway?: boolean;
  /**
   * The conversation this turn belongs to (admin 2026-09-21: five chats at once, and *"ek chat ki
   * baat/memory 2nd me na jaye"*). Semantic memory recalls and writes ONLY this conversation's chunks.
   * Absent ⇒ the legacy, id-less conversation — never every conversation. See
   * `MemoryChunk.conversationId` and `professionals/conversationId.ts`.
   */
  conversationId?: string;
  /** The client's platform (`X-NBAI-Platform`) — on the iPhone app no answer teaches a way to pay (Q-123). */
  platform?: ClientPlatform;
  /** Server-owned connection cancellation and absolute request deadline, never body fields. */
  signal?: AbortSignal;
  deadlineAtMs?: number;
  /**
   * ALL_PROVIDERS ordering (owner 2026-11-29), server-owned: set only by routes/professionals.ts. `paid` = Pass
   * holder or free-listed. The engine fills in `health` itself from the professional and the message.
   */
  allProvidersPaid?: boolean;
  /** Resolved by the engine from `allProvidersPaid`; never set by a caller. */
  allProviders?: { paid: boolean; health: boolean; private?: boolean };
}

/** One professional turn, with what the model call cost — see ProfessionalAnswer / chatSpend.ts. */
export interface ProfessionalChatResult {
  /** A completed answer remains deliverable when optional semantic memory cannot be stored. */
  memoryStatus?: 'not-saved';
  reply: string;
  spend: ChatTurnUsage;
}

/**
 * The same turn as runProfessionalChat, keeping the cost instead of discarding it.
 *
 * The wallet is one currency now (aiTurnCharge.ts): a professional answer draws from the same balance
 * a build does, so the route needs to know what the turn cost. The text-only wrapper above keeps every
 * other caller unchanged.
 */
export async function runProfessionalChatWithUsage(
  config: ProfessionalConfig,
  message: string,
  history: ProfessionalTurn[] = [],
  verifiedUserId?: string,
  tier: ProfessionalTier = 'paid',
  opts: ProfessionalChatOptions = {},
): Promise<ProfessionalChatResult> {
  const inherited = currentInferenceGatewayContext();
  const run = () => runProfessionalChatInContext(config, message, history, verifiedUserId, tier, opts);
  // Direct internal calls without authenticated identity are not enrolled by
  // guessing a principal. Paid professionals are outside the Free product rollout.
  // A nested already-selected Free call must retain its boundary, never escape it.
  if (!inherited && (!verifiedUserId || (opts.fixedTextChainIngress !== true && (tier !== 'free' || opts.freeProductGateway !== true)))) return run();
  return runWithInferenceGatewayContext({
    principalId: inherited?.principalId ?? verifiedUserId!,
    tenantId: inherited?.tenantId ?? verifiedUserId!,
    surface: inherited?.surface ?? 'professional',
    policyKey: inherited?.surface === 'developer-api' ? inherited.policyKey : `professional:${config.id}`,
    // The registry has no reviewed domain/privacy classification yet. Do not
    // infer public/nonclinical from an expert's display name or the user's words.
    qualityTier: 'clinical',
    dataClass: 'health',
    funding: inherited?.funding ?? (tier === 'paid' ? 'existing-professional' : 'platform-free-fallback'),
    mode: strictFreeRequired() || inherited?.mode === 'strict-free' ? 'strict-free' : 'free-first-authorized-paid',
    deadlineAtMs: Math.min(inherited?.deadlineAtMs ?? Infinity, opts.deadlineAtMs ?? Date.now() + 90_000),
    signal: inherited?.signal && opts.signal ? AbortSignal.any([inherited.signal, opts.signal]) : inherited?.signal ?? opts.signal,
  }, run);
}

async function runProfessionalChatInContext(
  config: ProfessionalConfig,
  message: string,
  history: ProfessionalTurn[],
  verifiedUserId: string | undefined,
  tier: ProfessionalTier,
  opts: ProfessionalChatOptions,
): Promise<ProfessionalChatResult> {
  const { conversationId, platform } = opts;
  if (verifiedUserId) assertGatewayAccountAccess(verifiedUserId);
  // Per-user memory (memory-enabled professionals): load what we remember about this
  // user and inject it + the memory behaviour layer. Anonymous users still get the
  // introduction behaviour, but with an honest "cannot remember you" constraint.
  //
  // TWO profiles since 2026-09-21: this professional's OWN (as before) and the SHARED identity every
  // expert knows — name, language, location, occupation, and what the person asked to be remembered
  // (clientMemory.ts, SHARED_MEMORY_FIELDS). A name told to the Lawyer greets them in the Teacher; the
  // Lawyer's case notes do not. Both loads are best-effort and null when unavailable.
  const memory = config.memory;
  let profile: ClientProfile | null = null;
  let sharedProfile: ClientProfile | null = null;
  let memoryBlock = '';
  if (memory) {
    if (verifiedUserId) {
      [profile, sharedProfile] = await Promise.all([
        clientProfileStore.load(verifiedUserId, config.id),
        clientProfileStore.load(verifiedUserId, SHARED_PROFILE_ID),
      ]);
    }
    memoryBlock = [memoryLayer(!!verifiedUserId, memory), formatProfileBlock(combinedProfile(profile, sharedProfile, memory), memory)]
      .filter(Boolean)
      .join('\n\n');
  }

  const kbBlock = formatKnowledge(retrieveKnowledge(config.knowledge, message));
  let systemPrompt = buildProfessionalSystemPrompt(config, kbBlock, memoryBlock);
  // Every professional also offers our support email when the user has an app/account/service problem
  // (domain surface → only the unambiguous CORE signals, so a legal/health/domain "problem" never
  // triggers an off-topic support pitch). Same shared trigger + message every other AI uses.
  const supportOffer = AppContextInjector.getSupportOffer(message, 'professional');
  if (supportOffer) systemPrompt = `${systemPrompt}\n\n${supportOffer}`;

  // Every professional ALSO knows NavBharatAI's own features (admin 2026-08-11: "sabhi AI ko pata hona
  // chahiye ki NavBharatAI khud APK banata hai"). Professionals used to get only their domain knowledge,
  // so a user who asked a professional "how do I make an APK?" got nothing about the built-in APK Builder.
  // The injector returns empty unless the message genuinely matches an app feature, so a normal domain
  // question is unaffected — only an app-capability question (in any language) surfaces the right screen,
  // and NavBharatAI's own builder is offered first, never an external/GitHub route.
  const appKnowledge = AppContextInjector.getRelevantContext(message, 'professional', platform);
  if (appKnowledge) systemPrompt = `${systemPrompt}\n\n${appKnowledge}`;

  // Remember more of the conversation (admin 2026-07-15: grow memory) and DE-DUPLICATE it so the same
  // question/answer can never appear twice in one session (admin: "ek question ek session me double na
  // ho") — a resend, retry, or restore can otherwise repeat a turn and make the professional re-ask.
  const dedupedHistory: ProfessionalTurn[] = [];
  // Strip-on-read: a turn saved while platform tags leaked must not be re-sent (lib/platformTags.ts).
  for (const m of cleanTurns(history || [])) {
    const content = (m?.content || '').trim();
    if (!content) continue;
    if (dedupedHistory.some((p) => p.role === m.role && p.content.trim() === content)) continue; // drop exact repeats
    dedupedHistory.push(m);
  }
  const recentTurns = dedupedHistory.slice(-20);
  const transcript = recentTurns
    .map((m) => `${m.role === 'user' ? 'User' : config.name}: ${m.content}`)
    .join('\n');
  let prompt = transcript ? `Conversation so far:\n${transcript}\n\nUser: ${message}` : message;

  // Semantic memory (RAG, admin 2026-07-17): recall past turns that are SEMANTICALLY relevant to this
  // message but have slid out of the recent-history window above — so the professional remembers things
  // said long ago, not just the last 20 turns. Gated + best-effort (does nothing unless SEMANTIC_MEMORY
  // is on, an embedding key exists, and the user is signed in); `recentTurns` are excluded so nothing the
  // prompt already shows is re-injected. Never blocks/breaks the reply.
  //
  // 🔒 SCOPED TO THIS CONVERSATION (admin 2026-09-21). The scope is still per professional, but only the
  // chunks carrying THIS conversation's id are eligible — a second Teacher AI window never sees what was
  // said in the first. The chunks are verbatim text, which is exactly what must not cross.
  const memoryScope = `professional:${config.id}`;
  let recalledMemory = false;
  try {
    const recalled = await retrieveMemoryBlock(verifiedUserId, memoryScope, message, recentTurns.map((m) => m.content), conversationId);
    recalledMemory = !!recalled;
    // Through the one door (lib/platformContext.ts): recall goes to the SYSTEM prompt, never in front of
    // the user's words — a model quotes what it finds in the user turn (admin 2026-10-17).
    if (recalled) ({ system: systemPrompt, user: prompt } = placePlatformContext({ system: systemPrompt, user: prompt, blocks: [{ label: 'Recalled from earlier in this conversation', body: recalled }] }));
  } catch (error) { if (isGatewayTerminalError(error)) throw error; /* legacy recall is best-effort */ }

  // Live web grounding: when the user's question needs current facts (latest rules/rates/results),
  // fold in real search results so the professional answers from today's data, not its training
  // cutoff. Gated + bounded + best-effort — never blocks the reply.
  try {
    const liveBlock = await liveSearchContext(message, { cheap: tier === 'free' });
    if (liveBlock) ({ system: systemPrompt, user: prompt } = placePlatformContext({ system: systemPrompt, user: prompt, blocks: [{ label: 'Live web results', body: liveBlock }] }));
  } catch (error) { if (isGatewayTerminalError(error)) throw error; /* legacy search is best-effort */ }

  if (opts.beforeGeneration) { opts.signal?.throwIfAborted(); opts.beforeGeneration(); }
  // ALL_PROVIDERS: health professionals and health questions keep the existing chain exactly (owner decision).
  const callerOpts: ProfessionalChatOptions = { ...opts };
  delete callerOpts.allProviders;
  const dispatchOpts: ProfessionalChatOptions = opts.allProvidersPaid === undefined ? callerOpts
    : { ...callerOpts, allProviders: { paid: opts.allProvidersPaid === true, health: isHealthProfessionalTurn(config.id, message),
      // Private turn (the user's saved profile or recalled memory is in the prompt): FreeChain's paid-rung exclusion.
      private: (!!memory && !!verifiedUserId) || recalledMemory } };
  const { content: raw, spend } = await resilientCall(systemPrompt, prompt, tier, dispatchOpts);

  // ALWAYS strip any memory block from what the user sees (even for memory-off
  // professionals / anonymous users — a leaked machine block must never reach the
  // chat). Persist the extracted facts only for a verified, memory-on user, and only
  // after validating them against THIS professional's declared fields.
  const { reply, raw: rawUpdate } = extractMemory(raw);
  if (memory && verifiedUserId && rawUpdate) {
    // Validated against the professional's own fields PLUS the shared ones, then split: what this
    // expert declared goes to its profile (unchanged behaviour), what everyone shares goes to the
    // shared profile — a key in both (`name`) goes to both.
    const clean = sanitizeUpdate(rawUpdate, effectiveFields(memory));
    // "Remember this" is the PERSON's to author: without a cue in their own message the model's
    // `remember` entry is an inference, and an inferred memory is dropped before it is saved.
    if (clean && 'remember' in clean && !userAskedToRemember(message)) delete clean.remember;
    const { own, shared } = splitUpdate(clean, memory);
    if (own) {
      await clientProfileStore.save(verifiedUserId, config.id, mergeProfile(profile ?? {}, own, memory.fields));
    }
    if (shared) {
      await clientProfileStore.save(verifiedUserId, SHARED_PROFILE_ID, mergeProfile(sharedProfile ?? {}, shared, [...SHARED_MEMORY_FIELDS]));
    }
  }
  // Semantic memory ingest (RAG): remember this turn (the user's message + the cleaned reply) so a
  // future, semantically-related question recalls it even after it leaves the recent window. Gated +
  // best-effort; awaited so a serverless instance isn't torn down mid-write, but it never throws.
  // Stamped with THIS conversation's id, so only this conversation can recall it (see above).
  let memoryStatus: 'not-saved' | undefined;
  try {
    await rememberTurn(verifiedUserId, memoryScope, message, reply, conversationId);
  } catch (error) {
    // No second provider or legacy embedding attempt: keep the completed answer,
    // but report that this optional post-answer write did not finish.
    if (isGatewayTerminalError(error)) memoryStatus = 'not-saved';
  }

  // reply is empty only when the model's ENTIRE output was machine blocks — never
  // fall back to raw there (that would leak the block into the chat).
  return { reply: reply || 'Noted! What would you like to learn next?', spend, ...(memoryStatus ? { memoryStatus } : {}) };
}
