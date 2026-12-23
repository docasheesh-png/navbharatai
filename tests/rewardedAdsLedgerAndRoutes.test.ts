import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as crypto from 'node:crypto';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  REWARDED_VIEWS_PER_BUILD,
  REWARD_CREDIT_TTL_MS,
  REWARDED_MAX_ACTIVE_CREDITS,
  rewardedAdsEnabled,
  rewardedDailyViewCap,
  applyVerifiedRewardView,
  activeRewardCredits,
  consumeRewardCreditFromDoc,
  resolveSsvPublicKeyPem,
  verifyGoogleSsvSignature,
} from '../src/server/lib/RewardedAdLedger';
import { registerRewardedAdRoutes } from '../src/server/routes/rewardedAds';

describe('RewardedAdLedger — Option B (20 views = 1 build, 30-day expiry, idempotent SSV)', () => {
  it('grants 1 build credit on the 20th verified view with 30-day expiry, and dedupes duplicate txIds', () => {
    const t0 = Date.UTC(2026, 11, 24, 10, 0, 0);
    let doc = null;
    for (let i = 1; i <= 19; i++) {
      const r = applyVerifiedRewardView(doc, { userId: 'u1', transactionId: `tx_${i}` }, t0);
      expect(r.creditedView).toBe(true);
      expect(r.grantedBuildCredit).toBe(false);
      doc = r.next;
    }
    expect(doc!.viewsTowardNext).toBe(19);
    // Duplicate replay must not double-count
    const dup = applyVerifiedRewardView(doc, { userId: 'u1', transactionId: 'tx_19' }, t0);
    expect(dup.creditedView).toBe(false);
    expect(dup.reason).toBe('duplicate_tx');

    // 20th unique view grants 1 credit expiring in 30 days
    const r20 = applyVerifiedRewardView(doc, { userId: 'u1', transactionId: 'tx_20' }, t0);
    expect(r20.creditedView).toBe(true);
    expect(r20.grantedBuildCredit).toBe(true);
    expect(r20.next.viewsTowardNext).toBe(0);
    expect(r20.next.credits).toHaveLength(1);
    expect(r20.next.credits[0].expiresAt).toBe(t0 + REWARD_CREDIT_TTL_MS);

    // Active before expiry, gone after 30 days
    expect(activeRewardCredits(r20.next.credits, t0 + REWARD_CREDIT_TTL_MS - 1)).toHaveLength(1);
    expect(activeRewardCredits(r20.next.credits, t0 + REWARD_CREDIT_TTL_MS + 1)).toHaveLength(0);
  });

  it('enforces daily view cap, UTC day rollover, max active credits, and NAVBHARAT_REWARDED_ADS=off kill switch', () => {
    const t0 = Date.UTC(2026, 11, 24, 10, 0, 0);
    const r1 = applyVerifiedRewardView(null, { userId: 'u1', transactionId: 'a', dailyCap: 1 }, t0);
    expect(r1.creditedView).toBe(true);
    const r2 = applyVerifiedRewardView(r1.next, { userId: 'u1', transactionId: 'b', dailyCap: 1 }, t0);
    expect(r2.creditedView).toBe(false);
    expect(r2.reason).toBe('daily_cap_reached');

    // Next UTC day resets daily view counter
    const nextDay = t0 + 24 * 60 * 60 * 1000;
    const r3 = applyVerifiedRewardView(r1.next, { userId: 'u1', transactionId: 'c', dailyCap: 1 }, nextDay);
    expect(r3.creditedView).toBe(true);
    expect(r3.next.viewsToday).toBe(1);

    // Max active credits cap prevents hoarding beyond REWARDED_MAX_ACTIVE_CREDITS
    let doc = null;
    for (let i = 1; i <= REWARDED_VIEWS_PER_BUILD * (REWARDED_MAX_ACTIVE_CREDITS + 1); i++) {
      const r = applyVerifiedRewardView(doc, { userId: 'u2', transactionId: `bulk_${i}`, dailyCap: 100 }, t0);
      doc = r.next;
    }
    expect(activeRewardCredits(doc!.credits, t0)).toHaveLength(REWARDED_MAX_ACTIVE_CREDITS);

    expect(rewardedAdsEnabled({})).toBe(true);
    expect(rewardedAdsEnabled({ NAVBHARAT_REWARDED_ADS: 'off' })).toBe(false);
    expect(rewardedDailyViewCap({})).toBe(20);
    expect(rewardedDailyViewCap({ NAVBHARAT_REWARDED_DAILY_VIEW_CAP: '15' })).toBe(15);
    expect(REWARDED_VIEWS_PER_BUILD).toBe(20);
  });

  it('consumes earliest-expiring credit ONLY for successful small NEW builds on cheap engine (Option D)', () => {
    const t0 = Date.UTC(2026, 11, 24, 10, 0, 0);
    const doc = {
      userId: 'u1',
      viewsTowardNext: 0,
      totalVerifiedViews: 40,
      dayKey: '2026-12-24',
      viewsToday: 0,
      credits: [
        { id: 'later', grantedAt: t0, expiresAt: t0 + 20_000, usedAt: null },
        { id: 'earlier', grantedAt: t0, expiresAt: t0 + 10_000, usedAt: null },
      ],
      recentTxIds: [],
      updatedAt: t0,
    };

    // Edits NEVER consume rewarded credit
    const editRes = consumeRewardCreditFromDoc(doc, { isNewBuild: false, powerLevel: 'weak', realCostUsd: 0.05 }, t0);
    expect(editRes.consumed).toBe(false);

    // Failed builds NEVER consume rewarded credit
    const failRes = consumeRewardCreditFromDoc(doc, { isNewBuild: true, resultOk: false, powerLevel: 'weak', realCostUsd: 0.05 }, t0);
    expect(failRes.consumed).toBe(false);

    // Expensive tiers and over-cap builds NEVER consume rewarded credit
    const tierRes = consumeRewardCreditFromDoc(doc, { isNewBuild: true, powerLevel: 'power', realCostUsd: 0.05 }, t0);
    expect(tierRes.consumed).toBe(false);
    const capRes = consumeRewardCreditFromDoc(doc, { isNewBuild: true, powerLevel: 'weak', realCostUsd: 0.50, maxCostUsd: 0.25 }, t0);
    expect(capRes.consumed).toBe(false);

    // Valid small new build consumes the earliest-expiring credit
    const okRes = consumeRewardCreditFromDoc(doc, { isNewBuild: true, powerLevel: 'weak', realCostUsd: 0.05, maxCostUsd: 0.25 }, t0);
    expect(okRes.consumed).toBe(true);
    expect(okRes.next!.credits.find((c) => c.id === 'earlier')!.usedAt).toBe(t0);
    expect(okRes.next!.credits.find((c) => c.id === 'later')!.usedAt).toBeNull();
  });

  it('verifies ECDSA-SHA256 Google SSV signatures, supports key_id rotation, and rejects tampered queries', () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const msg = 'ad_network=5450213213286189855&reward_amount=1&transaction_id=tx123&user_id=u1';
    const sign = crypto.createSign('SHA256');
    sign.update(msg);
    sign.end();
    const sig = sign.sign(privateKey).toString('base64url');

    expect(verifyGoogleSsvSignature(`${msg}&signature=${sig}&key_id=123`, pubPem)).toBe(true);
    expect(verifyGoogleSsvSignature(`${msg}9&signature=${sig}&key_id=123`, pubPem)).toBe(false);
    expect(verifyGoogleSsvSignature(msg, pubPem)).toBe(false);

    // Key rotation map lookup
    const resolved = resolveSsvPublicKeyPem('123', {
      REWARDED_SSV_PUBLIC_KEYS_JSON: JSON.stringify({ '123': pubPem }),
    });
    expect(resolved).toBe(pubPem.trim());
    expect(resolveSsvPublicKeyPem('999', { REWARDED_SSV_PUBLIC_KEY_PEM: pubPem })).toBe(pubPem.trim());
    expect(resolveSsvPublicKeyPem('999', {})).toBeNull();
  });
});

describe('Rewarded Ads routes', () => {
  let server: Server;
  let base = '';
  beforeAll(async () => {
    const app = express();
    registerRewardedAdRoutes(app);
    await new Promise<void>((res) => { server = app.listen(0, '127.0.0.1', () => res()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise<void>((res) => server.close(() => res()));
  });

  it('GET /api/ads/rewarded/status requires auth and GET /api/ads/rewarded/ssv rejects unsigned calls', async () => {
    const r1 = await fetch(`${base}/api/ads/rewarded/status`);
    expect(r1.status).toBe(401);
    const r2 = await fetch(`${base}/api/ads/rewarded/ssv?user_id=u1&transaction_id=t1`);
    expect(r2.status).toBe(403);
  });

  it('GET /api/ads/rewarded/ssv respects NAVBHARAT_REWARDED_ADS=off and validates params after signature', async () => {
    const prevFlag = process.env.NAVBHARAT_REWARDED_ADS;
    const prevKey = process.env.REWARDED_SSV_PUBLIC_KEY_PEM;
    try {
      process.env.NAVBHARAT_REWARDED_ADS = 'off';
      const rOff = await fetch(`${base}/api/ads/rewarded/ssv?user_id=u1&transaction_id=t1`);
      expect(rOff.status).toBe(200);
      expect(await rOff.json()).toEqual({ ok: false, disabled: true });

      delete process.env.NAVBHARAT_REWARDED_ADS;
      const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      process.env.REWARDED_SSV_PUBLIC_KEY_PEM = publicKey.export({ type: 'spki', format: 'pem' }).toString();
      const msg = 'reward_amount=1&user_id=u1';
      const sign = crypto.createSign('SHA256');
      sign.update(msg);
      sign.end();
      const sig = sign.sign(privateKey).toString('base64url');
      const rMissingTx = await fetch(`${base}/api/ads/rewarded/ssv?${msg}&signature=${sig}&key_id=1`);
      expect(rMissingTx.status).toBe(400);
    } finally {
      if (prevFlag === undefined) delete process.env.NAVBHARAT_REWARDED_ADS;
      else process.env.NAVBHARAT_REWARDED_ADS = prevFlag;
      if (prevKey === undefined) delete process.env.REWARDED_SSV_PUBLIC_KEY_PEM;
      else process.env.REWARDED_SSV_PUBLIC_KEY_PEM = prevKey;
    }
  });
});
