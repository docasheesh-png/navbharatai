// WHO IS SHOWN ADS (house ads AND Google ads) — decided on the server, never in a client.
//
// Updated 2026-12-24 (owner model A): "only hosting plan purchase karne par add nahi dikhenge!
// waki sab ko add dikhao!"
//
//   • An ACTIVE hosting plan (Starter / Growth / Pro, expiresAt > now) → 'ad-free'.
//   • Everyone else — anonymous visitors, free signed-in accounts, wallet-paying users without an
//     active hosting plan, and users whose hosting plan has expired → 'ads'.
//
// Kill switch: NAVBHARAT_ADS_HOSTING_PLAN_ONLY_ADFREE=off restores the legacy rule
// (hasEverPaid OR active hosting plan = ad-free) without a deploy. Unset / anything else = ON.
//
// 🔒 FAIL IN THE SAFE DIRECTION. If a signed-in person's wallet cannot be read, they get NO ad.
// Showing an ad to somebody who holds an active hosting plan breaks the plan's ad-free promise;
// withholding one for a minute costs nothing. (An anonymous visitor has no wallet to fail to read.)
//
// The wallet follows `mergedInto` to the canonical wallet (`creditWalletId`), the same as every other
// reader, so a merged account is judged by the wallet that actually holds the plan.

import { getServerDb, doc, getDoc } from './serverDb';
import { hasEverPaid } from '../AgentV3/FreeTierBuildRouting';
import { hostingPlanActive } from './hostingPlan';
import { creditWalletId } from './walletCreditTarget';
import { BoundedCache } from './boundedCache';
import { parseEnvFlag } from './envFlag';

export type AdAudience = 'ads' | 'ad-free' | 'unknown';

/** Default ON; set NAVBHARAT_ADS_HOSTING_PLAN_ONLY_ADFREE=off to restore the legacy wallet-paid exemption. */
export function hostingPlanOnlyAdFree(env: NodeJS.ProcessEnv = process.env): boolean {
  return parseEnvFlag(env.NAVBHARAT_ADS_HOSTING_PLAN_ONLY_ADFREE) !== false;
}

/** PURE: the whole ad-audience decision for one wallet document (shared by house ads and Google ads). */
export function audienceFromWallet(
  wallet: Record<string, any> | null | undefined,
  nowMs: number = Date.now(),
  env: NodeJS.ProcessEnv = process.env,
): 'ads' | 'ad-free' {
  if (hostingPlanActive(wallet, nowMs)) return 'ad-free';
  if (!hostingPlanOnlyAdFree(env) && hasEverPaid(wallet as any)) return 'ad-free';
  return 'ads';
}

const AUDIENCE_TTL_MS = 2 * 60_000;
const READ_TIMEOUT_MS = 2_500;
const cache = new BoundedCache<string, 'ads' | 'ad-free'>({ maxEntries: 5000, ttlMs: AUDIENCE_TTL_MS });

export function _clearAudienceCacheForTests(): void {
  cache.clear();
}

/**
 * The audience for one request. `uid === null` is an anonymous visitor: ads. A signed-in uid is judged by
 * the wallet; any failure is `unknown`, which the caller treats as "show nothing".
 */
export async function houseAdAudience(uid: string | null, now: () => number = Date.now): Promise<AdAudience> {
  if (!uid) return 'ads';
  const hit = cache.get(uid, now());
  if (hit) return hit;
  try {
    const db = getServerDb() as any;
    if (!db) return 'unknown';
    const read = (async () => {
      const walletId = await creditWalletId(db, uid);
      const snap = await getDoc(doc(db, 'user_token_wallets', walletId));
      // No wallet document at all = an account that has never bought anything: it is a free account.
      return audienceFromWallet(snap.exists() ? (snap.data() as Record<string, any>) : null, now());
    })();
    const verdict = await Promise.race([
      read,
      new Promise<null>((r) => setTimeout(() => r(null), READ_TIMEOUT_MS)),
    ]);
    if (!verdict) return 'unknown';
    cache.set(uid, verdict, now());
    return verdict;
  } catch {
    return 'unknown';
  }
}

/** Shared alias used by both house ads and Google ads. */
export const adAudience = houseAdAudience;
