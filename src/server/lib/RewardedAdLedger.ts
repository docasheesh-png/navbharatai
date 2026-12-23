/**
 * Rewarded Ads Ledger (Option B) — 20 SSV-verified rewarded ad views = 1 free small new app build.
 *
 * Rules (Owner Model B & D):
 *   - 20 verified views = 1 free small app build credit (cheap engine, per-build cost cap).
 *   - Credit expires in 30 days, is non-transferable, not cash, and CANNOT be used for edits,
 *     hosting plans, remixes, or purchases (enforced via decideBuildCreditScope).
 *   - Only SSV-verified callbacks from Google GAM / AdMob grant views — client claims are never trusted.
 *   - Mobile-OTP verified account required; daily view cap & max active credits prevent farming.
 *   - Hosting-plan users may still opt in to earn build credits (opt-in, never forced).
 *   - Default ON with instant kill switch NAVBHARAT_REWARDED_ADS=off; inert until GAM/AdMob IDs are set.
 */
import * as crypto from 'node:crypto';
import * as admin from 'firebase-admin';
import { getServerDb } from './serverDb';
import { parseEnvFlag } from './envFlag';
import { hasVerifiedPhoneWith } from './phoneGate';
import { decideBuildCreditScope } from './buildCreditScope';
import { FREE_BUILD_ALLOWED_TIERS, freeBuildMaxCostUsd, utcDayKey } from './OnboardingCreditStore';

export const REWARDED_VIEWS_PER_BUILD = 20;
export const REWARD_CREDIT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const DEFAULT_REWARDED_DAILY_VIEW_CAP = 20;
export const REWARDED_MAX_ACTIVE_CREDITS = 3;

export interface RewardBuildCredit {
  id: string;
  grantedAt: number;
  expiresAt: number;
  usedAt?: number | null;
}

export interface RewardedLedgerDoc {
  userId: string;
  viewsTowardNext: number;
  totalVerifiedViews: number;
  dayKey: string;
  viewsToday: number;
  credits: RewardBuildCredit[];
  recentTxIds: string[];
  updatedAt: number;
}

export interface RewardedStatusView {
  enabled: boolean;
  phoneVerified: boolean;
  viewsTowardNext: number;
  viewsRequired: number;
  availableCredits: number;
  nextExpiryMs: number | null;
  viewsToday: number;
  dailyViewCap: number;
}

/** Default ON; set NAVBHARAT_REWARDED_ADS=off to disable rewarded ads instantly. */
export function rewardedAdsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return parseEnvFlag(env.NAVBHARAT_REWARDED_ADS) !== false;
}

export function rewardedDailyViewCap(env: NodeJS.ProcessEnv = process.env): number {
  const n = parseInt(String(env.NAVBHARAT_REWARDED_DAILY_VIEW_CAP ?? '').trim(), 10);
  return Number.isSafeInteger(n) && n >= 1 && n <= 100 ? n : DEFAULT_REWARDED_DAILY_VIEW_CAP;
}

/** Pure: filter unexpired, unused build credits. */
export function activeRewardCredits(credits: readonly RewardBuildCredit[] | undefined, nowMs: number): RewardBuildCredit[] {
  return (credits ?? []).filter((c) => !c.usedAt && c.expiresAt > nowMs);
}

/** Pure: resolve the PEM public key for a Google SSV callback (supports multi-key rotation via JSON map or single PEM). */
export function resolveSsvPublicKeyPem(keyId: string | undefined | null, env: NodeJS.ProcessEnv = process.env): string | null {
  const cleanKeyId = String(keyId ?? '').trim();
  const rawMap = String(env.REWARDED_SSV_PUBLIC_KEYS_JSON ?? '').trim();
  if (rawMap && cleanKeyId) {
    try {
      const parsed = JSON.parse(rawMap) as Record<string, unknown>;
      const match = parsed && typeof parsed === 'object' ? parsed[cleanKeyId] : null;
      if (typeof match === 'string' && match.trim()) {
        return match.replace(/\\n/g, '\n').trim();
      }
    } catch {
      /* fall through to single PEM */
    }
  }
  const single = String(env.REWARDED_SSV_PUBLIC_KEY_PEM ?? '').replace(/\\n/g, '\n').trim();
  return single || null;
}

/** Pure: apply one SSV-verified view to a user's ledger state (idempotent by transactionId). */
export function applyVerifiedRewardView(
  prev: RewardedLedgerDoc | null,
  input: { userId: string; transactionId: string; dailyCap?: number },
  nowMs: number = Date.now(),
): { next: RewardedLedgerDoc; creditedView: boolean; grantedBuildCredit: boolean; reason?: string } {
  const day = utcDayKey(nowMs);
  const dailyCap = input.dailyCap ?? DEFAULT_REWARDED_DAILY_VIEW_CAP;
  const base: RewardedLedgerDoc = prev
    ? {
        ...prev,
        viewsToday: prev.dayKey === day ? prev.viewsToday : 0,
        dayKey: day,
        credits: [...(prev.credits ?? [])],
        recentTxIds: [...(prev.recentTxIds ?? [])],
      }
    : {
        userId: input.userId,
        viewsTowardNext: 0,
        totalVerifiedViews: 0,
        dayKey: day,
        viewsToday: 0,
        credits: [],
        recentTxIds: [],
        updatedAt: nowMs,
      };

  const txId = String(input.transactionId || '').trim();
  if (!txId || txId.length > 160) {
    return { next: base, creditedView: false, grantedBuildCredit: false, reason: 'invalid_tx' };
  }
  if (base.recentTxIds.includes(txId)) {
    return { next: base, creditedView: false, grantedBuildCredit: false, reason: 'duplicate_tx' };
  }
  if (base.viewsToday >= dailyCap) {
    return { next: base, creditedView: false, grantedBuildCredit: false, reason: 'daily_cap_reached' };
  }

  let viewsTowardNext = base.viewsTowardNext + 1;
  let grantedBuildCredit = false;
  const live = activeRewardCredits(base.credits, nowMs);
  const credits = [...live];

  if (viewsTowardNext >= REWARDED_VIEWS_PER_BUILD) {
    if (live.length < REWARDED_MAX_ACTIVE_CREDITS) {
      viewsTowardNext -= REWARDED_VIEWS_PER_BUILD;
      credits.push({
        id: `rw_${nowMs}_${txId.slice(0, 12)}`,
        grantedAt: nowMs,
        expiresAt: nowMs + REWARD_CREDIT_TTL_MS,
        usedAt: null,
      });
      grantedBuildCredit = true;
    } else {
      viewsTowardNext = REWARDED_VIEWS_PER_BUILD - 1;
    }
  }

  const next: RewardedLedgerDoc = {
    userId: input.userId,
    viewsTowardNext,
    totalVerifiedViews: base.totalVerifiedViews + 1,
    dayKey: day,
    viewsToday: base.viewsToday + 1,
    credits,
    recentTxIds: [...base.recentTxIds.slice(-99), txId],
    updatedAt: nowMs,
  };
  return { next, creditedView: true, grantedBuildCredit };
}

/**
 * Pure: evaluate and consume 1 earliest-expiring rewarded build credit for a successful small NEW build.
 * Option D: NEVER applies to edits, failed builds, expensive tiers, or builds above the cost cap.
 */
export function consumeRewardCreditFromDoc(
  doc: RewardedLedgerDoc | null,
  ctx: { isNewBuild: boolean; resultOk?: boolean; powerLevel?: string | null; realCostUsd: number; maxCostUsd?: number },
  nowMs: number = Date.now(),
): { consumed: boolean; next: RewardedLedgerDoc | null; reason?: string } {
  const scope = decideBuildCreditScope({
    resultOk: ctx.resultOk !== false,
    isEditMode: !ctx.isNewBuild,
    effectiveBilledUsd: 1,
  });
  if (!scope.mayUseFreeCredit) return { consumed: false, next: doc, reason: scope.action };
  const tier = String(ctx.powerLevel ?? '').trim().toLowerCase();
  if (!FREE_BUILD_ALLOWED_TIERS.has(tier)) return { consumed: false, next: doc, reason: 'disallowed_tier' };
  const cap = ctx.maxCostUsd ?? freeBuildMaxCostUsd();
  if (!(ctx.realCostUsd >= 0 && ctx.realCostUsd <= cap)) return { consumed: false, next: doc, reason: 'over_cost_cap' };
  if (!doc) return { consumed: false, next: null, reason: 'no_credit' };

  const active = activeRewardCredits(doc.credits, nowMs).sort((a, b) => a.expiresAt - b.expiresAt);
  if (active.length === 0) return { consumed: false, next: doc, reason: 'no_credit' };

  const consumeId = active[0].id;
  const updated = (doc.credits ?? []).map((c) => (c.id === consumeId ? { ...c, usedAt: nowMs } : c));
  return { consumed: true, next: { ...doc, credits: updated, updatedAt: nowMs } };
}

/**
 * Pure: verify Google AdMob / GAM Server-Side Verification ECDSA-SHA256 signature.
 * Google signs the raw query string up to (not including) '&signature=...'.
 */
export function verifyGoogleSsvSignature(rawQuery: string, publicKeyPem: string): boolean {
  try {
    const idx = rawQuery.indexOf('&signature=');
    if (idx <= 0 || !publicKeyPem.trim()) return false;
    const message = rawQuery.slice(0, idx);
    const params = new URLSearchParams(rawQuery.slice(idx + 1));
    const sigRaw = params.get('signature');
    if (!sigRaw) return false;
    const sigBuf = Buffer.from(sigRaw.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    const verify = crypto.createVerify('SHA256');
    verify.update(message);
    verify.end();
    return verify.verify(publicKeyPem, sigBuf);
  } catch {
    return false;
  }
}

class RewardedAdLedger {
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

  async getStatus(userId: string, nowMs: number = Date.now()): Promise<RewardedStatusView> {
    const enabled = rewardedAdsEnabled();
    const dailyViewCap = rewardedDailyViewCap();
    const empty: RewardedStatusView = {
      enabled,
      phoneVerified: false,
      viewsTowardNext: 0,
      viewsRequired: REWARDED_VIEWS_PER_BUILD,
      availableCredits: 0,
      nextExpiryMs: null,
      viewsToday: 0,
      dailyViewCap,
    };
    const db = this.getDb();
    if (!db || !userId) return empty;
    try {
      const [phoneVerified, snap] = await Promise.all([
        hasVerifiedPhoneWith(userId, async () => {
          if (!admin.apps || admin.apps.length === 0) admin.initializeApp({});
          return admin.auth();
        }).catch(() => false),
        db.collection('agentv3_rewarded_ad_ledger').doc(userId).get(),
      ]);
      if (!snap.exists) return { ...empty, phoneVerified };
      const doc = snap.data() as RewardedLedgerDoc;
      const active = activeRewardCredits(doc.credits, nowMs).sort((a, b) => a.expiresAt - b.expiresAt);
      const day = utcDayKey(nowMs);
      return {
        enabled,
        phoneVerified,
        viewsTowardNext: doc.viewsTowardNext ?? 0,
        viewsRequired: REWARDED_VIEWS_PER_BUILD,
        availableCredits: active.length,
        nextExpiryMs: active[0]?.expiresAt ?? null,
        viewsToday: doc.dayKey === day ? doc.viewsToday ?? 0 : 0,
        dailyViewCap,
      };
    } catch {
      return empty;
    }
  }

  async recordVerifiedView(userId: string, transactionId: string, nowMs: number = Date.now()): Promise<boolean> {
    if (!rewardedAdsEnabled() || !userId || !transactionId) return false;
    const db = this.getDb();
    if (!db) return false;
    try {
      const phoneOk = await hasVerifiedPhoneWith(userId, async () => {
        if (!admin.apps || admin.apps.length === 0) admin.initializeApp({});
        return admin.auth();
      });
      if (!phoneOk) return false;
      const ref = db.collection('agentv3_rewarded_ad_ledger').doc(userId);
      return await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const prev = snap.exists ? (snap.data() as RewardedLedgerDoc) : null;
        const { next, creditedView } = applyVerifiedRewardView(
          prev,
          { userId, transactionId, dailyCap: rewardedDailyViewCap() },
          nowMs,
        );
        if (!creditedView) return false;
        tx.set(ref, next);
        return true;
      });
    } catch {
      return false;
    }
  }

  /**
   * Consume 1 unexpired rewarded build credit for a successful small NEW build on the cheap engine.
   * Option D: NEVER applies to edits or failed builds. Fail-safe: any error → false.
   */
  async consumeRewardBuildCredit(
    userId: string,
    ctx: { isNewBuild: boolean; powerLevel?: string | null; realCostUsd: number },
    nowMs: number = Date.now(),
  ): Promise<boolean> {
    if (!rewardedAdsEnabled() || !userId || userId === 'anon') return false;
    const db = this.getDb();
    if (!db) return false;
    try {
      const ref = db.collection('agentv3_rewarded_ad_ledger').doc(userId);
      return await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return false;
        const doc = snap.data() as RewardedLedgerDoc;
        const res = consumeRewardCreditFromDoc(doc, { ...ctx, resultOk: true }, nowMs);
        if (!res.consumed || !res.next) return false;
        tx.set(ref, res.next);
        return true;
      });
    } catch {
      return false;
    }
  }
}

export const rewardedAdLedger = new RewardedAdLedger();
