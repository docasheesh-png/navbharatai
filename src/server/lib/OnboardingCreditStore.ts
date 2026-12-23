/**
 * AgentV3 — new-user free first build (Option C).
 *
 * Gives each mobile-OTP-verified NEW user their 1st small new app build free on the cheap engine
 * (default N = 1; override via AGENTV3_FREE_ONBOARDING_BUILDS; instant kill switch
 * NAVBHARAT_FREE_FIRST_BUILD=off).
 *
 * Guardrails (all pure & unit-tested):
 *   1. New builds ONLY — edits/modifications after a build always bill the wallet.
 *   2. Mobile-OTP verified account required (fails closed via phoneGate.hasVerifiedPhoneWith).
 *   3. Optional Android device dedup (x-device-id hash) so reinstalls on one device cannot farm.
 *   4. Cheap engine + per-build cost cap (AGENTV3_FREE_BUILD_MAX_COST_USD, default $0.25).
 *   5. Global daily free-build budget cap (AGENTV3_FREE_BUILD_DAILY_BUDGET_USD, default $5.00/day).
 *   6. Fail-safe: any Firestore/auth error → returns false (user is billed normally).
 *
 * Collections:
 *   - agentv3_onboarding_credits/{userId}     → { userId, freeBuildsUsed, updatedAt }
 *   - agentv3_onboarding_daily/{YYYY-MM-DD}   → { date, spentUsd, count, updatedAt }
 *   - agentv3_onboarding_devices/{sha256}     → { userId, claimedAt }
 */
import * as crypto from 'node:crypto';
import * as admin from 'firebase-admin';
import { getServerDb } from './serverDb';
import { parseEnvFlag } from './envFlag';
import { hasVerifiedPhoneWith } from './phoneGate';
import { decideBuildCreditScope } from './buildCreditScope';

export const DEFAULT_FREE_ONBOARDING_BUILDS = 1;
export const DEFAULT_FREE_BUILD_MAX_COST_USD = 0.25;
export const DEFAULT_FREE_BUILD_DAILY_BUDGET_USD = 5.0;

/** Cheap engine tiers allowed for a free first build (Opus / Powerful / Full Team are never free). */
export const FREE_BUILD_ALLOWED_TIERS = new Set(['weak', 'normal', 'standard', 'cheap', '']);

export interface OnboardingCreditDoc {
  userId: string;
  freeBuildsUsed: number;
  updatedAt: number;
}

export interface FreeBuildContext {
  isNewBuild?: boolean;
  powerLevel?: string | null;
  realCostUsd?: number;
  deviceId?: string | null;
}

export interface FreeBuildEligibilityInput {
  freeBuildsUsed: number;
  limit: number;
  isNewBuild: boolean;
  phoneVerified: boolean;
  deviceAlreadyClaimed: boolean;
  powerLevel?: string | null;
  realCostUsd: number;
  maxCostUsd: number;
  dailySpentUsd: number;
  dailyBudgetUsd: number;
}

export interface FreeBuildEligibilityResult {
  eligible: boolean;
  reason?: string;
}

/**
 * PURE eligibility policy: a build is free only when the feature is enabled (limit > 0) and
 * the user has used fewer than `limit` free builds. No I/O — unit-testable.
 */
export function onboardingEligible(freeBuildsUsed: number | undefined, limit: number): boolean {
  if (!Number.isFinite(limit) || limit <= 0) return false;
  return (freeBuildsUsed ?? 0) < limit;
}

/** Default ON; set NAVBHARAT_FREE_FIRST_BUILD=off to disable free first builds instantly. */
export function freeFirstBuildEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return parseEnvFlag(env.NAVBHARAT_FREE_FIRST_BUILD) !== false;
}

/**
 * Configured free-onboarding-build limit.
 * Default is 1 (first new build free). Set NAVBHARAT_FREE_FIRST_BUILD=off or
 * AGENTV3_FREE_ONBOARDING_BUILDS=0 to disable.
 */
export function freeOnboardingLimit(env: NodeJS.ProcessEnv = process.env): number {
  if (!freeFirstBuildEnabled(env)) return 0;
  const rawStr = env.AGENTV3_FREE_ONBOARDING_BUILDS;
  if (rawStr === undefined || String(rawStr).trim() === '') return DEFAULT_FREE_ONBOARDING_BUILDS;
  const raw = parseInt(String(rawStr).trim(), 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

export function freeBuildMaxCostUsd(env: NodeJS.ProcessEnv = process.env): number {
  const n = parseFloat(String(env.AGENTV3_FREE_BUILD_MAX_COST_USD ?? '').trim());
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_FREE_BUILD_MAX_COST_USD;
}

export function freeBuildDailyBudgetUsd(env: NodeJS.ProcessEnv = process.env): number {
  const n = parseFloat(String(env.AGENTV3_FREE_BUILD_DAILY_BUDGET_USD ?? '').trim());
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_FREE_BUILD_DAILY_BUDGET_USD;
}

export function hashDeviceId(raw: string | null | undefined): string | null {
  const s = String(raw ?? '').trim();
  if (s.length < 8 || s.length > 256) return null;
  return crypto.createHash('sha256').update(s).digest('hex');
}

export function utcDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/** PURE full guardrail evaluator for Option C (free first build). */
export function evaluateFreeFirstBuild(input: FreeBuildEligibilityInput): FreeBuildEligibilityResult {
  if (!onboardingEligible(input.freeBuildsUsed, input.limit)) {
    return { eligible: false, reason: 'limit_reached_or_disabled' };
  }
  if (!input.isNewBuild) {
    return { eligible: false, reason: 'edits_are_paid' };
  }
  if (!input.phoneVerified) {
    return { eligible: false, reason: 'phone_not_verified' };
  }
  if (input.deviceAlreadyClaimed) {
    return { eligible: false, reason: 'device_already_claimed' };
  }
  const tier = String(input.powerLevel ?? '').trim().toLowerCase();
  if (!FREE_BUILD_ALLOWED_TIERS.has(tier)) {
    return { eligible: false, reason: 'tier_not_eligible' };
  }
  const cost = Number.isFinite(input.realCostUsd) && input.realCostUsd >= 0 ? input.realCostUsd : Infinity;
  if (cost > input.maxCostUsd) {
    return { eligible: false, reason: 'cost_exceeds_cap' };
  }
  if (input.dailySpentUsd + cost > input.dailyBudgetUsd) {
    return { eligible: false, reason: 'daily_budget_exhausted' };
  }
  return { eligible: true };
}

class OnboardingCreditStore {
  private db: admin.firestore.Firestore | null = null;

  private getDb(): admin.firestore.Firestore | null {
    if (process.env.VITEST || process.env.NODE_ENV === 'test') return null;
    try {
      if (!this.db) {
        if (!admin.apps || admin.apps.length === 0) admin.initializeApp({});
        this.db = getServerDb();
      }
      return this.db;
    } catch {
      return null;
    }
  }

  /**
   * Atomically consume one free build IF the user passes all Option C guardrails.
   * Fail-safe: any error or missing DB → false (bill normally). Never throws.
   */
  async consumeFreeBuild(userId: string, limit: number, ctx: FreeBuildContext = {}): Promise<boolean> {
    if (!userId || userId === 'anon' || limit <= 0) return false;
    const scope = decideBuildCreditScope({ resultOk: true, isEditMode: ctx.isNewBuild === false, effectiveBilledUsd: 1 });
    if (!scope.mayUseFreeCredit) return false;
    const db = this.getDb();
    if (!db) return false;
    try {
      const phoneVerified = await hasVerifiedPhoneWith(userId, async () => {
        if (!admin.apps || admin.apps.length === 0) admin.initializeApp({});
        return admin.auth();
      });
      if (!phoneVerified) return false;

      const maxCost = freeBuildMaxCostUsd();
      const dailyBudget = freeBuildDailyBudgetUsd();
      const realCost = Number.isFinite(ctx.realCostUsd ?? 0) ? Math.max(0, ctx.realCostUsd ?? 0) : 0;
      const devHash = hashDeviceId(ctx.deviceId);
      const day = utcDayKey();

      const userRef = db.collection('agentv3_onboarding_credits').doc(userId);
      const dayRef = db.collection('agentv3_onboarding_daily').doc(day);
      const devRef = devHash ? db.collection('agentv3_onboarding_devices').doc(devHash) : null;

      return await db.runTransaction(async (tx) => {
        const [userSnap, daySnap, devSnap] = await Promise.all([
          tx.get(userRef),
          tx.get(dayRef),
          devRef ? tx.get(devRef) : Promise.resolve(null),
        ]);
        const used = userSnap.exists ? (userSnap.data() as OnboardingCreditDoc).freeBuildsUsed ?? 0 : 0;
        const dailySpent = daySnap.exists ? Number((daySnap.data() as { spentUsd?: number }).spentUsd ?? 0) : 0;
        const deviceClaimed = Boolean(devSnap && devSnap.exists && (devSnap.data() as { userId?: string }).userId !== userId);

        const verdict = evaluateFreeFirstBuild({
          freeBuildsUsed: used,
          limit,
          isNewBuild: ctx.isNewBuild !== false,
          phoneVerified,
          deviceAlreadyClaimed: deviceClaimed,
          powerLevel: ctx.powerLevel,
          realCostUsd: realCost,
          maxCostUsd: maxCost,
          dailySpentUsd: dailySpent,
          dailyBudgetUsd: dailyBudget,
        });
        if (!verdict.eligible) return false;

        const now = Date.now();
        tx.set(userRef, { userId, freeBuildsUsed: used + 1, updatedAt: now }, { merge: true });
        tx.set(dayRef, {
          date: day,
          spentUsd: Number((dailySpent + realCost).toFixed(6)),
          count: (daySnap.exists ? Number((daySnap.data() as { count?: number }).count ?? 0) : 0) + 1,
          updatedAt: now,
        }, { merge: true });
        if (devRef && (!devSnap || !devSnap.exists)) {
          tx.set(devRef, { userId, claimedAt: now });
        }
        return true;
      });
    } catch {
      return false; // fail-safe: never make a build free on an error
    }
  }

  /** Read a user's free-build usage (display/debug). Best-effort. */
  async get(userId: string): Promise<OnboardingCreditDoc | null> {
    const db = this.getDb();
    if (!db || !userId) return null;
    try {
      const snap = await db.collection('agentv3_onboarding_credits').doc(userId).get();
      return snap.exists ? (snap.data() as OnboardingCreditDoc) : null;
    } catch {
      return null;
    }
  }
}

export const onboardingCreditStore = new OnboardingCreditStore();
