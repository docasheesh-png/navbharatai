// Rewarded Ads routes (Option B):
//   GET /api/ads/rewarded/status — authed user's progress (X/20 views, active credits, expiry, OTP status)
//   GET /api/ads/rewarded/ssv    — Google AdMob / GAM Server-Side Verification webhook callback

import type { Express, Request, Response } from 'express';
import { rateLimiter, verifyFirebaseToken } from '../lib/authMiddleware';
import {
  resolveSsvPublicKeyPem,
  rewardedAdLedger,
  rewardedAdsEnabled,
  verifyGoogleSsvSignature,
} from '../lib/RewardedAdLedger';

export function registerRewardedAdRoutes(app: Express): void {
  const statusLimiter = rateLimiter({ name: 'rewarded-status', authed: 120, anon: 30, noun: 'requests' });
  const ssvLimiter = rateLimiter({ name: 'rewarded-ssv', authed: 600, anon: 600, noun: 'callbacks' });

  app.get('/api/ads/rewarded/status', statusLimiter, async (req: Request, res: Response) => {
    const uid = await verifyFirebaseToken(req);
    if (!uid) return res.status(401).json({ error: 'Sign in to check reward progress.' });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json(await rewardedAdLedger.getStatus(uid));
  });

  // Google SSV callback (called by Google's servers, never trusted from browsers).
  app.get('/api/ads/rewarded/ssv', ssvLimiter, async (req: Request, res: Response) => {
    if (!rewardedAdsEnabled()) return res.status(200).json({ ok: false, disabled: true });
    const rawQuery = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?') + 1) : '';
    const keyId = String(req.query.key_id ?? '').trim();
    const pubKey = resolveSsvPublicKeyPem(keyId);
    if (!pubKey || !verifyGoogleSsvSignature(rawQuery, pubKey)) {
      return res.status(403).json({ ok: false, error: 'Invalid SSV signature' });
    }
    const userId = String(req.query.user_id ?? req.query.custom_data ?? '').trim();
    const txId = String(req.query.transaction_id ?? '').trim();
    if (!userId || !txId) return res.status(400).json({ ok: false, error: 'Missing user_id or transaction_id' });
    const credited = await rewardedAdLedger.recordVerifiedView(userId, txId);
    return res.status(200).json({ ok: true, credited });
  });
}
