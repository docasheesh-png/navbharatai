// ALL PROVIDERS IN CHAT + PROFESSIONAL (owner 2026-11-29, t407u/t408u).
//
// Owner, verbatim: "jitne bhi provider hai … 100% navbharatai chat+professional me laga do! pro band kar do!!" and
// "mahgee wale sabhi user ke liye last me. paid user ke liye starting me. paid user ke liye api call race ki
// vyavastha karo, fast response aye!!"
//
// What this module adds, around the chains that already exist (they are not edited):
//   • FREE user   → [optional spread pick] → today's chain → cheap suppliers → expensive models LAST.
//   • PAID user   → race the top 2–3 expensive models → the rest of them → today's chain → cheap suppliers.
//   • HEALTH turn → nothing added. The turn runs exactly as before (Doctor AI is not wired here at all).
//
// 🔴 OWNER OVERRIDE, RECORDED: expensive models (Grok, Claude Sonnet, Claude Opus, Kimi K3) may now answer a FREE
// Chat or FREE Professional turn as the very last resort. This overrides the free-tier price ceiling (the kimi-k2.7
// line in freeTierCostCeiling.ts) and the "GLM + Vertex only" free-Professional rule FOR THESE LAST-RESORT RUNGS
// ONLY. The ceiling still governs the legacy free ladder in AIRouterManager. Kill switch: EXPENSIVE_FOR_FREE=off.
//
// 🔒 KEPT OFF (owner): NVIDIA, ModelScope, LLM7, Requesty, BluesMinds, MirAPI, DiscountedTokens. Nothing here can
// reach them; `allProvidersBlocked` is the written list and a test pins it.
//
// Every switch below is ON when unset except CHAT_SUPPLIER_SPREAD. Only `off` / `false` / `0` / `no` turns one off.

import { parseEnvFlag } from '../../lib/envFlag';

export type Env = NodeJS.ProcessEnv;

/** Providers the owner keeps OFF for users. Never a rung here, whatever keys are set. */
export const ALL_PROVIDERS_BLOCKED = Object.freeze(['nvidia', 'modelscope', 'llm7', 'requesty', 'bluesminds', 'mirapi', 'discountedtokens'] as const);

function on(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = parseEnvFlag(value);
  return parsed === null ? fallback : parsed;
}

/** Master kill switch for everything in this module. `ALL_PROVIDERS_CHAT=off` restores today's chains exactly. */
export function allProvidersEnabled(env: Env = process.env): boolean { return on(env.ALL_PROVIDERS_CHAT, true); }

/** Expensive models as the last resort for FREE users (owner override). Off ⇒ free users never reach them. */
export function expensiveForFreeEnabled(env: Env = process.env): boolean { return on(env.EXPENSIVE_FOR_FREE, true); }

/** Paid-user API race. Off ⇒ the expensive models are tried one after another instead. */
export function paidRaceEnabled(env: Env = process.env): boolean { return on(env.PAID_RACE, true); }

/** How many providers one paid turn races at once. Default 2, bounded to 2…3 (each extra lane is extra spend). */
export function paidRaceWidth(env: Env = process.env): number {
  const n = Number(env.PAID_RACE_WIDTH);
  if (!env.PAID_RACE_WIDTH?.trim() || !Number.isFinite(n)) return 2;
  return Math.min(3, Math.max(2, Math.floor(n)));
}

/**
 * Option B: spread FREE Chat turns onto the prepaid Surplus / Router One / Kimi balances. DEFAULT OFF.
 * When on, CHAT_SUPPLIER_SPREAD_PERCENT of free turns (default 30) try one of them FIRST, rotated by turn.
 */
export function supplierSpreadEnabled(env: Env = process.env): boolean { return on(env.CHAT_SUPPLIER_SPREAD, false); }
export function supplierSpreadPercent(env: Env = process.env): number {
  const n = Number(env.CHAT_SUPPLIER_SPREAD_PERCENT);
  if (!env.CHAT_SUPPLIER_SPREAD_PERCENT?.trim() || !Number.isFinite(n)) return 30;
  return Math.min(100, Math.max(0, Math.floor(n)));
}

/**
 * Output room for every added rung. Reasoning models (DeepSeek V4.1 Flash, Kimi, Nemotron) spend tokens thinking
 * first; at Free Chat's 250-token reply cap they returned EMPTY answers. 2048 leaves room to think and answer, and a
 * rung that still returns nothing visible is skipped, never shown as an answer.
 */
export function allProvidersMaxTokens(env: Env = process.env): number {
  const n = Number(env.ALL_PROVIDERS_MAX_TOKENS);
  if (!env.ALL_PROVIDERS_MAX_TOKENS?.trim() || !Number.isFinite(n)) return 2048;
  return Math.min(8192, Math.max(512, Math.floor(n)));
}

function usd(env: Env, name: string, fallback: number, max: number): number {
  const n = Number(env[name]);
  if (!env[name]?.trim() || !Number.isFinite(n) || n < 0) return fallback;
  return Math.min(max, n);
}

/**
 * Spend guard for the added rungs (per server instance, per Asia/Kolkata day). Every call holds its worst case
 * (input estimate × input rate + max tokens × output rate) BEFORE dispatch and settles to the reported usage after.
 *   ALL_PROVIDERS_DAILY_CAP_USD     total for every added rung, paid and free users (default 25)
 *   EXPENSIVE_FOR_FREE_DAILY_CAP_USD the part free users may spend on expensive models (default 5)
 * Past a cap the rung is skipped and the turn continues down the chain. 0 disables that spend.
 */
export function allProvidersDailyCapUsd(env: Env = process.env): number { return usd(env, 'ALL_PROVIDERS_DAILY_CAP_USD', 25, 10_000); }
export function expensiveForFreeDailyCapUsd(env: Env = process.env): number { return usd(env, 'EXPENSIVE_FOR_FREE_DAILY_CAP_USD', 5, 10_000); }
