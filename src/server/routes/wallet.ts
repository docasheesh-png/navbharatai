import { maskWalletForView, freeProgramPaused } from '../lib/freeProgram';
import { refuseWhileRechargeClosed, refuseRenewOnWhileRechargeClosed } from '../lib/rechargeClosed';
import type { Express, Request, Response } from 'express';
// ADMIN-SDK binding (security-rules-bypassing) — see serverDb.ts. Reads/writes user_token_wallets,
// which navbharat-prod's rules restrict to the owner (server is unauthenticated → was denied).
import { doc, getDoc, runTransaction, getServerDb as getDb } from '../lib/serverDb';
import { buildEmptyWallet, missingWalletFields } from '../lib/newWallet';
import { listEqNewestFirst, INDEX_SAFE_FETCH_CAP, epochMillis } from '../lib/firestoreIndexSafe';
import { requireUserMatch } from '../lib/authMiddleware';
import { appLockBlocks } from '../lib/appLockEnforce';
import { TOKENS_PER_RUPEE } from '../lib/payments';
import { resolveCanonicalWalletIdStrict, walletMergeResolveEnabled } from '../lib/walletResolve';
import { readHostingPlanStatus, purchaseHostingPlan, setHostingPlanAutoRenew, planDays } from '../lib/hostingPlan';
import { hostingPeriodUsageStore } from '../AgentV3/HostingPeriodUsageStore';
import { periodStartFrom } from '../lib/hostingOverage';
import { edgeMeterEnabled } from '../AgentV3/edgeTrafficMeter';
import { readHostingAddons, purchaseHostingAddon, removeHostingAddon } from '../lib/hostingAddonLedger';
import { HOSTING_TIERS } from '../../lib/hostingTiers';
import { listReceipts } from '../lib/receiptStore';
import { meteringEnabled } from '../lib/billOfSupply';
import { publishedAppCapForTier, liveAppCount } from '../lib/HostingQuota';
import { deploymentStore } from '../AgentV3/DeploymentStore';
import { firebaseDomainLinksForUser } from '../lib/firebaseDomainLink';
import { registerHostingPlanSweep, reattachSuspendedDomains } from '../lib/hostingPlanSweep';
import { sendSafeError } from '../lib/httpError';
import { userSafeUsageLog } from '../lib/usageLogPublic';
import { buildWalletStatement, ledgerPatch } from '../lib/walletStatement';
import { routeParam, routeParams } from '../lib/expressCompat';

/** Resolve a login uid to its canonical wallet id (follows `mergedInto`). No-op unless
 *  WALLET_MERGE_RESOLVE=on, so a merged/retired account transparently reads its unified wallet. */
async function canonicalWalletId(db: any, uid: string): Promise<string> {
  if (!walletMergeResolveEnabled()) return uid;
  return resolveCanonicalWalletIdStrict(async (u) => {
    const s = await getDoc(doc(db, 'user_token_wallets', u));
    return s.exists() ? ((s.data() as any)?.mergedInto ?? null) : null;
  }, uid);
}

/**
 * Wallet / token-balance read routes extracted from the server.ts monolith
 * (Phase 1). Behavior is unchanged — the shared Firestore handle is read via
 * getDb() instead of the server-scope `db` closure.
 *
 * - GET /api/wallet/:userId               — fetch or lazily create a wallet
 * - GET /api/wallet/:userId/logs          — recent AI usage logs
 * - GET /api/wallet/:userId/transactions  — recent payment transactions
 */
export function registerWalletRoutes(app: Express): void {
  // Hosting-plan lifecycle sweep (reminders / auto-renew / lapse enforcement) — periodic, idempotent,
  // no-op under VITEST. Registered here because the wallet IS the plan's home.
  registerHostingPlanSweep();

  // SECURITY (audit): require the verified token uid to match :userId — these expose balance, PII
  // (email/name), usage logs and payment history; without the check any uid could be read. Client
  // sends the Bearer token via authedHeaders(); VITEST skips the check.
  app.get('/api/wallet/:userId', requireUserMatch('userId'), async (req: Request, res: Response) => {
    const db = getDb() as any;
    const { userId: rawUserId } = routeParams(req.params);
    const email = req.query.email as string || '';
    const name = req.query.name as string || '';

    try {
      // One-wallet: if this login's account was merged into another, read the CANONICAL wallet so the
      // user sees their ONE unified balance however they signed in. No-op unless WALLET_MERGE_RESOLVE=on.
      const userId = await canonicalWalletId(db, rawUserId);
      const walletRef = doc(db, 'user_token_wallets', userId);
      const snap = await getDoc(walletRef);
      if (snap.exists()) {
        let data = snap.data();
        // An older wallet lacking a field gets ONLY that field, in a transaction against a fresh read. This
        // used to write the whole stale snapshot back (balance and ledger) outside a transaction, which undid
        // any debit or payment that committed in between (audit 2026-10-11, F4).
        if (Object.keys(missingWalletFields(data)).length > 0) {
          data = await runTransaction(db, async (tx) => {
            const fresh = await tx.get(walletRef);
            const current = (fresh.exists() ? fresh.data() : {}) as Record<string, unknown>;
            const patch = missingWalletFields(current);
            if (Object.keys(patch).length > 0) tx.set(walletRef, patch, { merge: true });
            return { ...current, ...patch };
          });
        }

        // Billing Phase 2 — the ₹↔token rate travels WITH the wallet (single source of truth:
        // payments.ts TOKENS_PER_RUPEE), so no client ever hardcodes its own conversion again.
        // FREE PROGRAM PAUSED (admin 2026-10-22): a never-paid wallet is SHOWN as 0 with "free trial ended"; the stored
        // document is untouched, so the gifted tokens come back when the program resumes. See lib/freeProgram.ts.
        return res.json({ ...maskWalletForView(data as Record<string, unknown>, await freeProgramPaused()), tokensPerRupee: TOKENS_PER_RUPEE });
      } else {
        // The wallet doc is missing → create it, EMPTY. Nothing is granted for opening a wallet
        // (admin 2026-09-26: "100*4 ko chor ke sab hata do") — the referral ladder is the only way
        // new money is given, and it pays through its own route. A transaction so that two
        // concurrent first reads return the SAME wallet instead of one overwriting the other.
        const nowIso = new Date().toISOString();
        const createdWallet = await runTransaction(db, async (tx) => {
          const wSnap = await tx.get(walletRef);
          if (wSnap.exists()) return wSnap.data(); // created concurrently — never overwrite
          const initialWallet = buildEmptyWallet({ userId, email, name, nowIso });
          tx.set(walletRef, initialWallet);
          return initialWallet;
        });
        return res.json({ ...maskWalletForView(createdWallet as Record<string, unknown>, await freeProgramPaused()), tokensPerRupee: TOKENS_PER_RUPEE });
      }
    } catch (err: any) {
      console.error('[API WALLET GET ERROR]:', err);
      return sendSafeError(res, 500, 'Unable to load your wallet right now. Please try again.', err, 'wallet get');
    }
  });

  // ---------- Hosting plans (two tiers — admin 2026-09-10: "do tier banao") ----------
  // The plan lives ON the wallet doc; purchase debits the SAME wallet in the SAME transaction.
  // Lazy auto-renewal happens inside the status read (readHostingPlanStatus), so no cron exists.
  // The catalogue (prices, limits, agreement text) is src/lib/hostingTiers.ts — shared with the UI.

  // Go-live PR 15: the user's Bills of Supply (METERING_V1, default OFF ⇒ 404, as if absent).
  app.get('/api/wallet/:userId/receipts', requireUserMatch('userId'), async (req: Request, res: Response) => {
    if (!meteringEnabled()) return res.status(404).json({ error: 'Not found' });
    const receipts = await listReceipts(getDb() as any, routeParam(req.params.userId));
    return res.json({ receipts });
  });

  app.get('/api/wallet/:userId/hosting-plan', requireUserMatch('userId'), async (req: Request, res: Response) => {
    try {
      const status: any = await readHostingPlanStatus(getDb() as any, routeParam(req.params.userId));
      // FRONTEND_TRAFFIC_METER: this period's visitor traffic, for the Billing card. Absent when off.
      if (edgeMeterEnabled() && status?.active && status?.plan?.expiresAt) {
        const ps = periodStartFrom(status.plan.expiresAt, planDays(status.plan.id));
        const rec = await hostingPeriodUsageStore.read(routeParam(req.params.userId), ps).catch(() => null);
        status.trafficUsage = {
          periodStart: ps,
          frontendGb: Math.round((Number(rec?.frontendGb) || 0) * 1000) / 1000,
          frontendGbBilled: Math.round((Number(rec?.frontendGbBilled) || 0) * 1000) / 1000,
          frontendInrBilled: Math.round((Number(rec?.frontendInrBilled) || 0) * 100) / 100,
          includedFrontendGb: status.tier?.includedFrontendGb ?? null,
        };
      }
      return res.json(status);
    } catch (err: any) {
      return sendSafeError(res, 500, 'Unable to load your plan right now. Please try again.', err, 'hosting plan status');
    }
  });

  app.post('/api/wallet/:userId/hosting-plan/purchase', refuseWhileRechargeClosed, requireUserMatch('userId'), async (req: Request, res: Response) => {
    try {
      // 🔒 APP LOCK (admin 2026-09-13). Checked BEFORE anything is charged, so a refusal costs the user
      // nothing but a PIN entry. Invisible to everyone who has not set a PIN or locked this area.
      const blocked = await appLockBlocks(req, routeParam(req.params.userId), 'hosting-plan-purchase');
      if (blocked) return res.status(blocked.status).json(blocked.body);
      // The tier and the agreement tick come from the body. `agreedToTerms` is checked SERVER-side
      // (computePlanPurchase refuses without it) rather than trusted to a disabled button: a purchase
      // whose terms were never accepted must be impossible, not merely awkward to reach.
      //
      // An ABSENT tier defaults to Starter so an older client that has not learned about tiers still
      // buys something real. It cannot silently buy the expensive one.
      const tierId = typeof req.body?.tierId === 'string' ? req.body.tierId : undefined;
      const agreedToTerms = req.body?.agreedToTerms === true;
      // The renewal choice is now made ON the purchase screen. ABSENT means "not sent" — an older
      // client keeps today's behaviour (renew on) rather than being silently switched to one-off.
      const autoRenew = typeof req.body?.autoRenew === 'boolean' ? req.body.autoRenew : undefined;
      const result = await purchaseHostingPlan(
        getDb() as any, routeParam(req.params.userId), undefined, tierId ?? HOSTING_TIERS[0].id,
        {
          agreedToTerms, ...(autoRenew === undefined ? {} : { autoRenew }),
          // DB-14: optional client request id — the same id twice is one purchase.
          ...(typeof req.body?.requestId === 'string' ? { requestId: req.body.requestId } : {}),
        },
      );
      if (!result.ok) {
        // insufficient → 402 (recharge first); a missing tick or an unbuyable tier is the caller's
        // request being wrong → 400; disabled/unavailable → 503. Nothing was charged on any path.
        // `gift_only` is 402 alongside `insufficient`: in both the answer is "add money", and the
        // body carries the honest reason so the screen can say which of the two it was.
        const status = (result.reason === 'insufficient' || result.reason === 'gift_only') ? 402
          : (result.reason === 'agreement_required' || result.reason === 'unknown_tier') ? 400
          : 503;
        return res.status(status).json(result);
      }
      // Renewal undoes a lapse: any domain paused for the lapsed plan reconnects automatically.
      // Best-effort and non-blocking — the purchase result never waits on hosting calls.
      void reattachSuspendedDomains(routeParam(req.params.userId));
      return res.json(result);
    } catch (err: any) {
      return sendSafeError(res, 500, 'Could not complete the purchase — nothing was charged. Please try again.', err, 'hosting plan purchase');
    }
  });

  app.post('/api/wallet/:userId/hosting-plan/auto-renew', refuseRenewOnWhileRechargeClosed, requireUserMatch('userId'), async (req: Request, res: Response) => {
    // 🔒 APP LOCK. Auto-renew decides whether this account is charged AGAIN, so it is guarded alongside
    // the purchase itself — switching it on is a commitment, and switching it off is one a thief would
    // never make but an argument over a shared phone might.
    const blockedRenew = await appLockBlocks(req, routeParam(req.params.userId), 'hosting-plan-auto-renew');
    if (blockedRenew) return res.status(blockedRenew.status).json(blockedRenew.body);
    const autoRenew = req.body?.autoRenew;
    if (typeof autoRenew !== 'boolean') {
      return res.status(400).json({ error: 'autoRenew must be true or false.' });
    }
    const ok = await setHostingPlanAutoRenew(getDb() as any, routeParam(req.params.userId), autoRenew);
    if (!ok) return res.status(404).json({ error: 'No hosting plan found on this account yet.' });
    return res.json({ ok: true, autoRenew });
  });

  // ---------- Hosting add-ons (one thing at a time, 2026-10-09) ----------
  // A sellable add-on is delivered in the same transaction as the debit. Anything we cannot
  // actually hand over is refused here and never charged. Removal refunds unused days only
  // after the slot is no longer in use.

  app.get('/api/wallet/:userId/hosting-addons', requireUserMatch('userId'), async (req: Request, res: Response) => {
    try {
      const menu = await readHostingAddons(getDb() as any, routeParam(req.params.userId));
      return res.json(menu);
    } catch (err: any) {
      return sendSafeError(res, 500, 'Unable to load add-ons right now.', err, 'hosting addons');
    }
  });

  app.post('/api/wallet/:userId/hosting-addons/purchase', refuseWhileRechargeClosed, requireUserMatch('userId'), async (req: Request, res: Response) => {
    try {
      const blocked = await appLockBlocks(req, routeParam(req.params.userId), 'hosting-addon-purchase');
      if (blocked) return res.status(blocked.status).json(blocked.body);
      const result = await purchaseHostingAddon(
        getDb() as any,
        routeParam(req.params.userId),
        typeof req.body?.addonId === 'string' ? req.body.addonId : '',
        { agreedToTerms: req.body?.agreedToTerms === true, clientRef: req.body?.clientRef },
      );
      if (!result.ok) {
        const status = (result.reason === 'insufficient' || result.reason === 'gift_only') ? 402
          : (result.reason === 'not_available' || result.reason === 'disabled') ? 503
          : 400;
        return res.status(status).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return sendSafeError(res, 500, 'Could not add that — nothing was charged. Please try again.', err, 'hosting addon purchase');
    }
  });

  app.post('/api/wallet/:userId/hosting-addons/remove', requireUserMatch('userId'), async (req: Request, res: Response) => {
    try {
      const blocked = await appLockBlocks(req, routeParam(req.params.userId), 'hosting-addon-remove');
      if (blocked) return res.status(blocked.status).json(blocked.body);
      const userId = routeParam(req.params.userId);
      const ref = typeof req.body?.ref === 'string' ? req.body.ref : '';
      const menu = await readHostingAddons(getDb() as any, userId);
      const row = menu.active.find((a) => a.ref === ref);
      if (!row) return res.status(404).json({ ok: false, error: 'That add-on was not found. Nothing was changed.' });
      // A server or a database is not a slot. Refunding here would return the money while the
      // Cloud Run service, the Supabase project, or the shared database kept running. Stop it
      // from Publish, which deletes it first and only then returns unused days.
      if (row.addonId === 'server' || row.addonId === 'dedicated_db' || row.addonId === 'shared_db') {
        return res.status(409).json({
          ok: false,
          reason: 'still_in_use',
          error: row.addonId === 'server'
            ? 'A server is stopped from Publish, not from this list. It is taken down first; only then are unused days returned. Nothing was refunded.'
            : 'A database is removed from Publish, not from this list. It is deleted first; only then are unused days returned. Nothing was refunded.',
        });
      }
      const status = await readHostingPlanStatus(getDb() as any, userId);
      let base = 0;
      let inUse = 0;
      if (row.addonId === 'extra_site') {
        const records = await deploymentStore.listByUser(userId, 500).catch(() => null);
        if (!records) {
          return res.status(503).json({ ok: false, error: 'Could not check your live websites, so this was left in place. Nothing was refunded.' });
        }
        base = publishedAppCapForTier(status.tier);
        inUse = liveAppCount(records);
      } else if (row.addonId === 'extra_domain') {
        const links = await firebaseDomainLinksForUser(userId).catch(() => null);
        if (!links) {
          return res.status(503).json({ ok: false, error: 'Could not check your domains, so this was left in place. Nothing was refunded.' });
        }
        base = status.tier?.domains ?? 0;
        inUse = links.filter((l) => !l.suspended).length;
      }
      const result = await removeHostingAddon(getDb() as any, userId, ref, base, inUse);
      if (!result.ok) {
        const http = result.reason === 'still_in_use' ? 409 : result.reason === 'not_found' ? 404 : 503;
        return res.status(http).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return sendSafeError(res, 500, 'Could not remove that. It is still active and nothing was refunded.', err, 'hosting addon remove');
    }
  });

  /**
   * THE STATEMENT — every credit and every debit, with a running balance, reconciled against the
   * wallet's own figure (admin 2026-09-15: *"ek ek paise ka sahi sahi hisab"*).
   *
   * 🔒 IT REPORTS, IT NEVER CORRECTS. If the entries do not add up to the balance it says so, in
   * rupees, rather than quietly adjusting either number — a reconciler that made its own arithmetic
   * work would be the most dangerous route in this file. And an account whose oldest rows rolled off
   * before opening balances were recorded is reported as UNKNOWN, never as a mismatch: that is
   * missing history, not a discrepancy, and crying wolf on every old account is how a real one gets
   * ignored.
   */
  app.get('/api/wallet/:userId/statement', requireUserMatch('userId'), async (req: Request, res: Response) => {
    const db = getDb() as any;
    try {
      const userId = await canonicalWalletId(db, routeParam(req.params.userId));
      const snap = await getDoc(doc(db, 'user_token_wallets', userId));
      if (!snap.exists()) {
        // An account with no wallet has never been credited or charged. Saying so beats an empty
        // statement that looks like a wallet whose history was lost.
        return res.json({ ok: true, exists: false, rows: [], verdict: 'balanced', notes: [] });
      }
      // A never-paid wallet's gifted history is hidden while the free program is paused (lib/freeProgram.ts).
      const rawWallet = snap.data() as Record<string, unknown>;
      const maskedWallet = maskWalletForView(rawWallet, await freeProgramPaused());
      // Only a never-paid wallet's history is hidden. A paying account's statement stays the whole truth (its rows and its
      // real balance agree); the gift is not SPENDABLE while paused, which the debit side enforces.
      const statement = buildWalletStatement((maskedWallet as { freeTrialEnded?: boolean }).freeTrialEnded === true
        || (rawWallet.adminBuildTokensRemaining !== undefined && maskedWallet.walletLedger !== rawWallet.walletLedger) ? maskedWallet : rawWallet);
      return res.json({ ok: true, exists: true, ...statement });
    } catch (e) {
      return sendSafeError(res, 500, 'Could not build your statement.', e, 'wallet:statement');
    }
  });

  // 🔴 AUDIT 2026-10-11 (D2): both routes below ran `where userId == … orderBy createdAt desc` first. That needs a
  // composite index this project has never deployed (see firestoreIndexSafe.ts), so it threw on every call and
  // fell back to an UNORDERED `limit(100)`: two round trips per wallet load, and past 100 rows the "latest"
  // payments were simply the first 100 by document id. Both now use the one index-free helper, which stays
  // correct past its page size.
  app.get('/api/wallet/:userId/logs', requireUserMatch('userId'), async (req: Request, res: Response) => {
    const db = getDb() as any;
    const { userId } = routeParams(req.params);
    try {
      // WHITE-LABEL LAW, AT THE ROUTE (2026-09-14). These documents carry `providerName` and
      // `modelName`, and this handler used to spread the WHOLE document into the response — so a
      // user's own browser received the vendor and model id of every call, whatever the UI chose to
      // render. "No admin-only diagnostic may ever be surfaced to an end user" is about what LEAVES
      // the server, not about what a component happens to paint.
      const rows = await listEqNewestFirst(
        db.collection('ai_usage_logs'), [['userId', userId]], '_at', 50, INDEX_SAFE_FETCH_CAP,
        (id, data) => ({ log: userSafeUsageLog(id, data), _at: epochMillis(data.createdAt) }),
      );
      return res.json(rows.map((r) => r.log));
    } catch (err: any) {
      return sendSafeError(res, 500, 'Unable to load your usage logs right now. Please try again.', err, 'wallet logs');
    }
  });

  app.get('/api/wallet/:userId/transactions', requireUserMatch('userId'), async (req: Request, res: Response) => {
    const db = getDb() as any;
    const { userId } = routeParams(req.params);
    try {
      // PAUSED FREE PROGRAM: a never-paid account's only "transactions" are its gifts, which are hidden with the
      // balance (lib/freeProgram.ts). A paying account's history is shown whole.
      if (await freeProgramPaused()) {
        const walletSnap = await getDoc(doc(db, 'user_token_wallets', await canonicalWalletId(db, userId)));
        const w = (walletSnap.exists() ? walletSnap.data() : {}) as Record<string, unknown>;
        if ((maskWalletForView(w, true) as { freeTrialEnded?: boolean }).freeTrialEnded === true) return res.json([]);
      }
      const rows = await listEqNewestFirst(
        db.collection('payment_transactions'), [['userId', userId]], '_at', 50, 100,
        (id, data) => ({ tx: { id, ...data }, _at: epochMillis(data.createdAt) }),
      );
      return res.json(rows.map((r) => r.tx));
    } catch (err: any) {
      return sendSafeError(res, 500, 'Unable to load your transactions right now. Please try again.', err, 'wallet transactions');
    }
  });
}
