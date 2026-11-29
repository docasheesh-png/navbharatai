// The rungs ALL_PROVIDERS adds to Chat and Professional. Each is read from the SAME env keys and helpers the
// rest of the server already uses for that provider; nothing here invents a key, a host or a price.
//
// ADMIN-ONLY: `label`, `model` and `family` are vendor identities. They go to the admin cost log only, never to
// a user-facing surface (White-Label Law).

import { surplusBuildEndpoint } from '../SurplusRegistry/config';
import { routerOneApiKey, routerOneBaseUrl, routerOneModels, ROUTER_ONE_DEFAULT_BASE_URL } from '../RouterOne/routerOne';
import { nemotronBaseUrl, nemotronHardOff, nemotronKey, nemotronSuperModel } from '../../AgentV3/nemotron';
import { resellerGatewayState } from '../../lib/resellerGateways';
import { moyiBuilderModels, moyiBuilderRate, MOYI_BUILDER_LABEL } from '../../AgentV3/moyiBuilder';
import { opusRate, sonnetRate } from '../../AgentV3/pricing';
import { isProviderSwitchedOff } from '../../lib/providerSwitches';
import { freeChainConfig, isPaidRung } from '../FreeChain/config';
import { parseEnvNumber } from '../../lib/envNumber';
import { ALL_PROVIDERS_BLOCKED, type Env } from './config';

export type RungWire = 'openai' | 'anthropic';
export type RungCost = 'cheap' | 'expensive';

export interface ExtraRung {
  /** Stable id used by the order and the tests. */
  id: string;
  /** Provider family (providerSwitches.ts id): an admin switch on the family removes the rung. */
  family: string;
  /** The admin ledger label (`ai_usage_logs.providerName`). Never shown to a user. */
  label: string;
  model: string;
  wire: RungWire;
  /** Full request URL. Always the provider's own official host. */
  url: string;
  apiKey: string;
  cost: RungCost;
  /** USD per 1M tokens, for the spend guard and the cost log. Conservative where the bill is not exact. */
  priceIn: number;
  priceOut: number;
  /** Ask for token usage in the stream (`stream_options`). Only where the provider is known to accept it. */
  streamUsage?: boolean;
  /**
   * May serve a PRIVATE turn (the user's profile or memory is in the prompt). Only the Free Chat rungs that
   * FreeChain itself lets serve private turns carry this (its free-plan rungs and CheaperInference); every
   * metered/reseller rung here is kept away from private turns, exactly as FreeChain keeps its paid rungs away.
   */
  privateOk?: boolean;
}

const clean = (v: string | undefined): string => String(v ?? '').trim();
const firstKey = (env: Env, names: string[]): string => { for (const n of names) { const v = clean(env[n]); if (v && !/[\s,]/.test(v)) return v; } return ''; };
const modelId = (raw: string | undefined, fallback: string): string => { const v = clean(raw); return /^[\w.:/@+-]{1,128}$/.test(v) ? v : fallback; };
const rate = (env: Env, name: string, fallback: number): number => { const n = parseEnvNumber(env[name]); return n !== null && n >= 0 ? n : fallback; };

function httpsOn(raw: string, host: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.port || u.username || u.password || u.search || u.hash) return null;
    if (u.hostname.toLowerCase() !== host) return null;
    return `https://${u.hostname.toLowerCase()}${u.pathname.replace(/\/+$/, '').replace(/\/chat\/completions$/, '')}`;
  } catch { return null; }
}

// DeepSeek V4.1 Flash as resold by Surplus / Router One / Moyi: the spend guard holds DeepSeek's own PEAK list
// price (the dearer side), because the resold price is not readable at send time.
const DEEPSEEK_FLASH_IN = 0.3, DEEPSEEK_FLASH_OUT = 1.2;

function surplus(env: Env): ExtraRung | null {
  const apiKey = firstKey(env, ['SURPLUS_API_KEY']);
  if (!apiKey) return null;
  const model = modelId(env.SURPLUS_CHAT_MODEL, modelId(env.SURPLUS_MODEL, 'deepseek-v4.1-flash'));
  return { id: 'surplus', family: 'surplus', label: 'ENGINE_SC', model, wire: 'openai', url: `${surplusBuildEndpoint(model)}/chat/completions`, apiKey,
    streamUsage: true, cost: 'cheap', priceIn: rate(env, 'SURPLUS_CHAT_RATE_IN', DEEPSEEK_FLASH_IN), priceOut: rate(env, 'SURPLUS_CHAT_RATE_OUT', DEEPSEEK_FLASH_OUT) };
}

function routerOne(env: Env): ExtraRung | null {
  const apiKey = routerOneApiKey(env);
  // Official endpoint only (same rule as the admin Test Chat Bot page).
  if (!apiKey || routerOneBaseUrl(env).replace(/\/+$/, '') !== ROUTER_ONE_DEFAULT_BASE_URL) return null;
  const model = clean(env.ROUTER_ONE_CHAT_MODEL) ? modelId(env.ROUTER_ONE_CHAT_MODEL, 'deepseek-v4.1-flash') : (routerOneModels(env).find((m) => m !== 'auto') ?? 'deepseek-v4.1-flash');
  return { id: 'routerone', family: 'router-one', label: 'ENGINE_RC', model, wire: 'openai', url: `${ROUTER_ONE_DEFAULT_BASE_URL}/chat/completions`, apiKey,
    streamUsage: true, cost: 'cheap', priceIn: rate(env, 'ROUTER_ONE_CHAT_RATE_IN', DEEPSEEK_FLASH_IN), priceOut: rate(env, 'ROUTER_ONE_CHAT_RATE_OUT', DEEPSEEK_FLASH_OUT) };
}

function nemotron(env: Env): ExtraRung | null {
  const apiKey = nemotronKey(env);
  if (!apiKey || nemotronHardOff(env)) return null;
  const base = httpsOn(nemotronBaseUrl(env), 'openrouter.ai');
  if (!base) return null;
  return { id: 'nemotron', family: 'openrouter', label: 'NEMOTRON', model: nemotronSuperModel(env), wire: 'openai', url: `${base}/chat/completions`, apiKey,
    streamUsage: true, cost: 'cheap', priceIn: rate(env, 'RATE_NEMOTRON_SUPER_IN', 0.15), priceOut: rate(env, 'RATE_NEMOTRON_SUPER_OUT', 0.65) };
}

function moyi(env: Env): ExtraRung | null {
  const gateway = resellerGatewayState('moyi', env);
  if (!gateway.ready) return null;
  // MOYI_CHAT_MODEL wins; otherwise Moyi's own priced list (cached; refreshed in the background by moyiBuilder).
  const listed = clean(env.MOYI_CHAT_MODEL) ? [] : moyiBuilderModels(env);
  const model = clean(env.MOYI_CHAT_MODEL) ? modelId(env.MOYI_CHAT_MODEL, '') : (listed.find((m) => /deepseek/i.test(m)) ?? listed[0] ?? '');
  const price = model ? moyiBuilderRate(env, model) : null;
  if (!model || !price || /claude|anthropic|sonnet|opus|haiku/i.test(model)) return null; // a rung runs only with a known price
  return { id: 'moyi', family: 'moyi', label: MOYI_BUILDER_LABEL, model, wire: 'openai', url: `${gateway.baseUrl}/chat/completions`, apiKey: gateway.apiKey,
    cost: 'cheap', priceIn: price.inputPerMTok, priceOut: price.outputPerMTok };
}

function kimiBase(env: Env): string | null {
  const raw = clean(env.KIMI_BASE_URL) || 'https://api.moonshot.ai/v1';
  return httpsOn(raw, 'api.moonshot.ai') ?? httpsOn(raw, 'api.moonshot.cn');
}

function kimi(env: Env): ExtraRung | null {
  const apiKey = firstKey(env, ['KIMI_API_KEY']); const base = kimiBase(env);
  if (!apiKey || !base) return null;
  return { id: 'kimi', family: 'kimi', label: 'KIMI', model: modelId(env.KIMI_CHAT_MODEL, 'kimi-k2.7'), wire: 'openai', url: `${base}/chat/completions`, apiKey,
    cost: 'cheap', priceIn: rate(env, 'RATE_KIMI_K27_IN', 0.95), priceOut: rate(env, 'RATE_KIMI_K27_OUT', 4) };
}

function bedrock(env: Env): ExtraRung | null {
  const apiKey = firstKey(env, ['BEDROCK_API_KEY']);
  const region = clean(env.BEDROCK_REGION) || 'us-west-2';
  if (!apiKey || !/^[a-z]{2}(-[a-z]+)+-\d$/.test(region)) return null;
  return { id: 'bedrockglm', family: 'bedrock', label: 'BEDROCK', model: modelId(env.BEDROCK_GLM_MODEL, 'zai.glm-5'), wire: 'openai',
    url: `https://bedrock-runtime.${region}.amazonaws.com/openai/v1/chat/completions`, apiKey, cost: 'cheap',
    priceIn: rate(env, 'RATE_GLM5_IN', 1.4), priceOut: rate(env, 'RATE_GLM5_OUT', 4.4) };
}

function kimiK3(env: Env): ExtraRung | null {
  const apiKey = firstKey(env, ['KIMI_API_KEY']); const base = kimiBase(env);
  if (!apiKey || !base) return null;
  return { id: 'kimik3', family: 'kimi', label: 'KIMI', model: modelId(env.KIMI_K3_CHAT_MODEL, 'kimi-k3'), wire: 'openai', url: `${base}/chat/completions`, apiKey,
    cost: 'expensive', priceIn: rate(env, 'RATE_KIMI_K3_IN', 3), priceOut: rate(env, 'RATE_KIMI_K3_OUT', 15) };
}

function grok(env: Env): ExtraRung | null {
  const apiKey = firstKey(env, ['XAI_API_KEY', 'GROK_API_KEY']);
  if (!apiKey) return null;
  return { id: 'grok', family: 'xai', label: 'GROK', model: modelId(env.GROK_CHAT_MODEL, 'grok-3'), wire: 'openai', url: 'https://api.x.ai/v1/chat/completions', apiKey,
    streamUsage: true, cost: 'expensive', priceIn: rate(env, 'RATE_GROK_IN', 3), priceOut: rate(env, 'RATE_GROK_OUT', 15) };
}

function claude(env: Env, which: 'sonnet' | 'opus'): ExtraRung | null {
  const apiKey = firstKey(env, ['ANTHROPIC_API_KEY', 'CLAUDE_API_KEY']);
  if (!apiKey) return null;
  const r = which === 'sonnet' ? sonnetRate() : opusRate();
  const model = which === 'sonnet' ? modelId(env.SONNET_CHAT_MODEL, 'claude-sonnet-4-6') : modelId(env.OPUS_CHAT_MODEL, 'claude-opus-4-8');
  return { id: which, family: 'anthropic', label: 'CLAUDE', model, wire: 'anthropic', url: 'https://api.anthropic.com/v1/messages', apiKey,
    cost: 'expensive', priceIn: r.inputPerMTok, priceOut: r.outputPerMTok };
}

/** Cheap rungs, cheapest first (Option A's order). */
export const CHEAP_ORDER = Object.freeze(['surplus', 'routerone', 'moyi', 'nemotron', 'bedrockglm', 'kimi'] as const);
/** FREE users: expensive models at the very END, cheapest of them first. */
export const EXPENSIVE_FREE_ORDER = Object.freeze(['kimik3', 'grok', 'sonnet', 'opus'] as const);
/** PAID users: expensive models FIRST, fastest/strongest first; the first PAID_RACE_WIDTH of these race. */
export const EXPENSIVE_PAID_ORDER = Object.freeze(['sonnet', 'grok', 'kimik3', 'opus'] as const);
/** Option B: prepaid balances a FREE turn may be spread onto first (CHAT_SUPPLIER_SPREAD). */
export const SPREAD_ORDER = Object.freeze(['surplus', 'routerone', 'kimi'] as const);

const BUILDERS: Record<string, (env: Env) => ExtraRung | null> = {
  surplus, routerone: routerOne, nemotron, moyi, kimi, bedrockglm: bedrock, kimik3: kimiK3, grok,
  sonnet: (env) => claude(env, 'sonnet'), opus: (env) => claude(env, 'opus'),
};

function usable(rung: ExtraRung | null): rung is ExtraRung {
  if (!rung) return false;
  if ((ALL_PROVIDERS_BLOCKED as readonly string[]).includes(rung.family)) return false;
  return !isProviderSwitchedOff(rung.family);
}

/** The configured, not-switched-off rungs for these ids, in that order. */
export function rungsFor(ids: readonly string[], env: Env = process.env): ExtraRung[] {
  return ids.map((id) => BUILDERS[id]?.(env) ?? null).filter(usable);
}

/**
 * Professional only: the Free Chat chain's own OpenAI-compatible rungs (Groq, Cloudflare, OpenRouter free models,
 * CheaperInference, DeepInfra, …) so Professional gets every allowed provider too. Read from freeChainConfig, so
 * a rung that config holds back (unverified free plan, unapproved terms, blocked provider) stays out here as well.
 * GLM is Professional's own leader already and Gemini is its own Vertex fallback, so neither is repeated.
 */
const FREE_CHAIN_FOR_PROFESSIONAL: Readonly<Record<string, string>> = Object.freeze({
  groq: 'groq', cloudflare: 'cloudflare', openrouter: 'openrouter', cheapinf: 'cheaperinference', llama8b: 'deepinfra', dsv4flash: 'deepinfra',
});
export function freeChainRungsForProfessional(env: Env = process.env): ExtraRung[] {
  let cfg: ReturnType<typeof freeChainConfig>;
  try { cfg = freeChainConfig(env); } catch { return []; }
  const out: ExtraRung[] = [];
  for (const r of cfg.rungs) {
    const family = FREE_CHAIN_FOR_PROFESSIONAL[r.id];
    if (!family || !r.configured || r.reason || !r.key || !r.baseURL || !r.model) continue;
    let url: string;
    try { const u = new URL(r.baseURL); if (u.protocol !== 'https:') continue; url = `${r.baseURL.replace(/\/+$/, '')}/chat/completions`; } catch { continue; }
    out.push({ id: `fc-${r.id}`, family, label: r.id === 'openrouter' ? 'OPENROUTER' : `FREECHAIN_${r.id.toUpperCase()}`, model: r.model, wire: 'openai', url, apiKey: r.key,
      streamUsage: r.streamUsage, cost: 'cheap', priceIn: r.priceIn, priceOut: r.priceOut,
      // FreeChain's own private/health rule (runtime.ts rungReason): paid rungs are excluded, CheaperInference is not.
      ...(!isPaidRung(r.id) || r.id === 'cheapinf' ? { privateOk: true } : {}) });
  }
  return out.filter(usable);
}
