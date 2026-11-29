import type { NextFunction, Request, Response } from 'express';

// RECHARGES ARE CLOSED (owner decision 2026-11-29, with NavBharatAI Pro closed for sale).
//
// No user may buy credits, recharge, top up or subscribe. Every route that STARTS a purchase refuses
// before any money can move, with one clear answer. Routes that FINISH a payment somebody already made
// are deliberately untouched, so no user's money is ever lost:
//   • /api/payment/verify-payment, /api/payment/verify-redirect, /api/payment/reconcile and the gateway
//     webhook still credit an order that was paid before (or during) the switch;
//   • /api/payment/store/verify still credits a Google Play / App Store purchase, because the STORE has
//     already charged the user when that call arrives. New store purchases are stopped one step
//     earlier: /api/payment/store/packs offers no packs, so the app has nothing to buy.
// Existing balances keep working everywhere they worked before (Chat, Professional, hosting renewals).
//
// Kill switch: RECHARGE_CLOSED. Unset means ON. `off` (also `0`, `false`, `no`) reopens purchases
// exactly as before. Registered in docs/claude/ENV_REGISTRY.md.

/** The short note every surface shows. */
export const RECHARGE_CLOSED_NOTE = 'Recharge is currently closed.';
export const RECHARGE_CLOSED_CODE = 'RECHARGE_CLOSED';

const OFF_WORDS = new Set(['off', '0', 'false', 'no']);

/** Are recharges closed? Default ON; only an explicit off word reopens them. */
export function rechargeClosedEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return !OFF_WORDS.has(String(env.RECHARGE_CLOSED ?? '').trim().toLowerCase());
}

/** The refusal body: says nothing was charged, in every field older clients read. */
export function rechargeClosedBody(): { ok: false; charged: false; code: string; error: string; rechargeClosed: true } {
  return { ok: false, charged: false, code: RECHARGE_CLOSED_CODE, error: RECHARGE_CLOSED_NOTE, rechargeClosed: true };
}

/** A route that starts a purchase: refused with 403 before its own handler runs. */
export function refuseWhileRechargeClosed(_req: Request, res: Response, next: NextFunction): void {
  if (!rechargeClosedEnabled()) { next(); return; }
  res.status(403).json(rechargeClosedBody());
}

/**
 * An auto-renew switch: turning renewal ON commits the account to a new paid period, so it is refused;
 * turning it OFF only stops a future charge and is always allowed.
 */
export function refuseRenewOnWhileRechargeClosed(req: Request, res: Response, next: NextFunction): void {
  if (!rechargeClosedEnabled() || req.body?.autoRenew !== true) { next(); return; }
  res.status(403).json(rechargeClosedBody());
}

/** GET /api/payment/store/packs: nothing to buy in the phone app while closed. */
export function noStorePacksWhileRechargeClosed(_req: Request, res: Response, next: NextFunction): void {
  if (!rechargeClosedEnabled()) { next(); return; }
  res.json({ enabled: false, apple: false, google: false, packs: [], rechargeClosed: true });
}
