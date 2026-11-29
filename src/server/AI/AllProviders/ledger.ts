// Spend guard for the rungs ALL_PROVIDERS adds. Per server instance, per Asia/Kolkata calendar day, in memory.
//
// A call HOLDS its worst case before dispatch (input estimate × input price + max output × output price) and
// SETTLES to the reported usage afterwards (or keeps the hold when the provider reported nothing — never
// under-counted). Past a cap the rung is skipped and the turn simply continues down the chain.
//
// ⚠️ Per instance: N Cloud Run instances can together spend up to N × the cap. This is a brake on a runaway day,
// not the invoice; the admin cost log (ai_usage_logs) is the record.

import { allProvidersDailyCapUsd, expensiveForFreeDailyCapUsd, type Env } from './config';
import type { ExtraRung } from './rungs';

let day = '';
let total = 0;
let expensiveFree = 0;

function istDay(now: number): string {
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10);
}
function roll(now: number): void {
  const d = istDay(now);
  if (d !== day) { day = d; total = 0; expensiveFree = 0; }
}

/** Rough token count for a prompt: ~4 characters per token, rounded up, never below 1. */
export function estimateTokens(text: string): number { return Math.max(1, Math.ceil(text.length / 4)); }

export function costUsd(rung: Pick<ExtraRung, 'priceIn' | 'priceOut'>, inputTokens: number, outputTokens: number): number {
  return (Math.max(0, inputTokens) * rung.priceIn + Math.max(0, outputTokens) * rung.priceOut) / 1_000_000;
}

export interface Hold { amount: number; freeExpensive: boolean; settled: boolean }

/** Reserve the worst case for one call. Null ⇒ over a cap: skip this rung. */
export function holdSpend(rung: ExtraRung, freeUser: boolean, inputTokens: number, maxOutput: number, env: Env = process.env, now = Date.now()): Hold | null {
  roll(now);
  const amount = costUsd(rung, inputTokens, maxOutput);
  if (total + amount > allProvidersDailyCapUsd(env)) return null;
  const freeExpensive = freeUser && rung.cost === 'expensive';
  if (freeExpensive && expensiveFree + amount > expensiveForFreeDailyCapUsd(env)) return null;
  total += amount;
  if (freeExpensive) expensiveFree += amount;
  return { amount, freeExpensive, settled: false };
}

/** Replace the hold with what was actually used. Unknown usage keeps the hold (the conservative side). */
export function settleSpend(hold: Hold, rung: ExtraRung, usage: { inputTokens: number; outputTokens: number } | null, now = Date.now()): void {
  if (hold.settled) return;
  hold.settled = true;
  if (!usage) return;
  roll(now);
  const actual = costUsd(rung, usage.inputTokens, usage.outputTokens);
  const delta = actual - hold.amount;
  total = Math.max(0, total + delta);
  if (hold.freeExpensive) expensiveFree = Math.max(0, expensiveFree + delta);
}

/** Admin/diagnostic view. */
export function spendToday(now = Date.now()): { day: string; totalUsd: number; expensiveForFreeUsd: number } {
  roll(now);
  return { day, totalUsd: total, expensiveForFreeUsd: expensiveFree };
}

/** TEST ONLY. */
export function __resetAllProvidersLedger(): void { day = ''; total = 0; expensiveFree = 0; }
