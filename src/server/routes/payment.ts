import { freeProgramPaused } from '../lib/freeProgram';
import { refuseWhileRechargeClosed, noStorePacksWhileRechargeClosed, rechargeClosedEnabled, RECHARGE_CLOSED_NOTE } from '../lib/rechargeClosed';
import crypto from 'crypto';
import axios from 'axios';
import type { Express, Request, Response } from 'express';
import type { RateLimitRequestHandler } from 'express-rate-limit';
// ADMIN-SDK binding (security-rules-bypassing) — see serverDb.ts. The server writes payment_transactions
// / user_token_wallets which navbharat-prod's rules mark `allow write: if false` (server-only); the old
// unauthenticated CLIENT SDK was rejected with PERMISSION_DENIED. Same modular API, admin-backed.
import { creditWalletId } from '../lib/walletCreditTarget';
import { listEqNewestFirst, epochMillis, INDEX_SAFE_FETCH_CAP } from '../lib/firestoreIndexSafe';
import { doc, getDoc, setDoc, updateDoc, runTransaction, collection, query, where, limit, getDocs, getServerDb as getDb } from '../lib/serverDb';
import { mirroredCreditPatch, rupeesToTokens } from '../lib/walletMirror';
import { ordersToReconcile, reconcileMessage, type PendingOrderRecord } from '../lib/pendingOrders';
import { cashfreePaymentsAvailability, platformCashfreeWebhookSecret } from '../lib/cashfreeCredentials';
import { sendSafeError } from '../lib/httpError';
import { verifyPaymentInternal, computeCreditedWallet, TOKENS_PER_RUPEE } from '../lib/payments';
import { DAY_ONE_STEPS } from '../lib/referralRewards';
import { settleWebReferralSteps } from './referral';
import { verifyFirebaseToken } from '../lib/authMiddleware';
import {
  storeBillingEnabled, storePlatformConfigured, storePacks, packForProduct, storeTransactionDocId,
  storeFeePct, netAfterStoreFee,
} from '../lib/storeBilling';
import { verifyStorePurchase } from '../lib/storeVerify';
import {
  isAcceptablePassPayment, professionalPassPriceInr, professionalPassDays,
} from '../professionals/professionalPaid';
import { splitPayment, platformFeePct } from '../lib/platformFee';
import { couponValueInr } from '../lib/promoCoupons';
import { normalizeAdminPromoCode, adminPromoRefusal } from '../lib/adminPromoCodes';
import { redeemAdminPromo } from '../lib/adminPromoStore';
import {
  decideGiftPurchase, decideGiftRedemption, isGiftCode as looksLikeGiftCode, normalizeGiftCode,
  MIN_GIFT_INR, MAX_GIFT_INR, GIFT_CODE_COLLECTION,
} from '../lib/giftCodes';
import { readGiftDaily, giftDay, redeemGiftCode } from '../lib/giftCodeStore';
import { appLockBlocks } from '../lib/appLockEnforce';
import { classifyCashfreeWebhook, cashfreeWebhookOrderId, cashfreePaymentEventIsFailure } from '../lib/paymentReversal';
import { emailForLog, nameForLog, phoneForLog, webhookShapeForLog } from '../lib/piiForLog';
import { settleCashfreeReversal } from '../lib/paymentReversalStore';

/**
 * Verify a Cashfree webhook signature. CRITICAL: the HMAC MUST be computed over the EXACT raw bytes
 * Cashfree signed — never over `JSON.stringify(req.body)`, because re-serializing the parsed body
 * (whitespace, key order, escaping) yields different bytes and a different HMAC, so every legitimate
 * webhook would be rejected and the server-side payment-fulfillment safety net would silently die
 * (a paid user who closes the tab before the client poll finishes is charged but never credited).
 *
 * Accepts Cashfree's v2 (base64 of `timestamp + rawBody`) and legacy v1 (base64/hex of `rawBody`)
 * formats. Pure + fully unit-testable. This does NOT weaken security — forging any of these still
 * requires the shared secret.
 */
export function isValidCashfreeSignature(opts: {
  rawBody: string;
  timestamp: string;
  signature: string;
  secret: string;
}): boolean {
  const { rawBody, timestamp, signature, secret } = opts;
  if (!signature || !secret) return false;
  const v2 = crypto.createHmac('sha256', secret).update(timestamp + rawBody).digest('base64');
  const v1Base64 = crypto.createHmac('sha256', secret).update(rawBody).digest('base64');
  const v1Hex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  // CONSTANT-TIME (forensic audit 2026-10-04): `===` returns as soon as a character differs, so the time a
  // rejection takes leaks how much of a guessed signature was right. Each candidate is compared in full.
  return [v2, v1Base64, v1Hex].some((expected) => timingSafeStringEqual(signature, expected));
}

/**
 * The signature and timestamp a Cashfree webhook arrived with. Cashfree's documented headers are
 * `x-webhook-signature` / `x-webhook-timestamp`; the older `x-cf-signature` / `x-cf-signature-timestamp`
 * (and `cf-signature`) are still read so nothing that works today stops working. The documented name
 * wins when both are present. This only LOCATES the values — `isValidCashfreeSignature` still decides,
 * against the server's secret, and an absent signature is still a rejection. PURE.
 */
export function cashfreeWebhookSignatureHeaders(headers: Record<string, unknown>): { signature: string; timestamp: string } {
  const one = (v: unknown): string => (Array.isArray(v) ? String(v[0] ?? '') : typeof v === 'string' ? v : '');
  const signature = one(headers['x-webhook-signature']) || one(headers['x-cf-signature']) || one(headers['cf-signature']);
  const timestamp = one(headers['x-webhook-timestamp']) || one(headers['x-cf-signature-timestamp']);
  return { signature, timestamp };
}

/** Equal-length strings compared in constant time; different lengths are simply unequal. */
export function timingSafeStringEqual(a: string, b: string): boolean {
  const x = Buffer.from(String(a), 'utf8');
  const y = Buffer.from(String(b), 'utf8');
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

/**
 * Payment routes (Cashfree order creation, verification, webhook, coupon redeem)
 * extracted from the server.ts monolith (Phase 1). The payment rate limiter is injected so its config
 * stays owned by the bootstrap.
 *
 * 🔒 THE APP LOCK TOUCHES EXACTLY ONE ROUTE IN THIS FILE — `create-order`, which STARTS a purchase and
 * fails before any money moves. The verification, webhook, store-receipt and reconcile paths are
 * deliberately untouched: they CREDIT money somebody has already paid, and a PIN prompt there would mean
 * real money taken and not delivered. See appLockEnforce.ts.
 */
export function registerPaymentRoutes(app: Express, paymentLimiter: RateLimitRequestHandler): void {
  // RECHARGES CLOSED (owner 2026-11-29, rechargeClosed.ts): the one fact every screen asks before it
  // shows a buy, recharge or upgrade control.
  app.get('/api/payment/recharge-status', (_req: Request, res: Response) => {
    res.json({ closed: rechargeClosedEnabled(), note: RECHARGE_CLOSED_NOTE });
  });

  app.post('/api/payment/create-order', refuseWhileRechargeClosed, paymentLimiter, async (req: Request, res: Response) => {
    const db = getDb() as any;
    const { amount, userEmail, userName, userPhone, productType, passPlan, passDays, giftFaceInr } = req.body;

    // SECURITY (money, 2026-07-27 — going to real production): the order's owner is the VERIFIED token
    // identity, never the body's `userId`. This route used to take the uid straight from the request, so
    // anyone could mint payment_transactions rows against any account, and every entitlement downstream
    // was keyed on a value the caller chose. Both real callers (wallet recharge, Professional Pass)
    // are signed-in flows, so requiring the token costs a legitimate user nothing.
    // (VITEST accepts a body userId so the route stays unit-testable without a live token — the same
    // convention /api/payment/redeem-coupon already uses for its H1 identity fix.)
    const userId = process.env.VITEST
      ? (typeof req.body?.userId === 'string' ? req.body.userId : null)
      : await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Please sign in to make a payment.' });
    // Product routed on fulfilment: 'professional_pass' grants a time-based Professional Pass (no wallet
    // tokens); anything else is the existing wallet recharge. Untrusted, but harmless — the fulfilment
    // path re-derives days/plan from the server config, and the amount is reconciled against Cashfree.
    const isProfessionalPass = String(productType || '') === 'professional_pass';
    /**
     * A GIFT CODE — bought with real money, redeemed by somebody else (`giftCodes.ts`).
     *
     * 🔴 THE PRICE IS THE SERVER'S, NEVER THE BODY'S. The buyer sends the FACE VALUE they want the
     * friend to receive; `orderAmount` is recomputed here as face + fee. A client-supplied `amount`
     * is ignored for this product entirely, because on this path the amount and the entitlement are
     * two different numbers and trusting the caller for either would let them choose the other.
     */
    const isGiftCode = String(productType || '') === 'gift_code';

    // 🔒 APP LOCK (admin 2026-09-13), mapped PER PRODUCT rather than per route.
    //
    // This one endpoint sells two different things. Putting the whole route behind "Wallet recharge"
    // would stop a user who ticked that box from buying a Professional Pass as well, which is not what
    // that tick says — so the Pass answers to "Subscription & plans" instead. `areaForMoneyAction` holds
    // the mapping, and locking the whole Wallet & Billing screen covers both without this line knowing.
    //
    // Checked here, before the order exists: a refusal creates nothing and charges nothing.
    // A gift purchase answers to the SAME lock as a recharge: it is money leaving this user from the
    // Wallet & Billing screen, which is exactly what that tick is about.
    const lockBlocked = await appLockBlocks(req, userId, isProfessionalPass ? 'professional-pass' : 'wallet-recharge');
    if (lockBlocked) return res.status(lockBlocked.status).json(lockBlocked.body);

    // For a GIFT the buyer names the FACE value; the price is derived below and the body's `amount`
    // is ignored entirely. For everything else the body's amount is the payment, exactly as before.
    const clientAmount = parseFloat(amount);
    if (!isGiftCode && (isNaN(clientAmount) || clientAmount <= 0)) {
      return res.status(400).json({ error: 'Invalid order amount' });
    }

    // THE PASS IS NO LONGER SOLD (admin 2026-08-10: "pass system hata do"). This is the last door it
    // could have come through: the screens that offered it are gone, but a crafted request could still
    // have created a real Cashfree order for it — and money arriving for a withdrawn product is the
    // worst outcome there is, because the customer has paid and we owe them either an entitlement we
    // no longer offer or a refund. Refused BEFORE the gateway is involved, so no money moves.
    //
    // Deliberately NOT quietly converted into wallet credit: turning someone's ₹99 into something they
    // did not ask for is its own dishonesty. They are told plainly, and adding credit is one tap away.
    //
    // The FULFILMENT path below still honours a pass order — see the note there. Refusing new orders
    // while still settling any that already exist is the honest order to remove this in.
    if (isProfessionalPass) {
      return res.status(410).json({
        error: 'The Professional Pass is no longer available. Everything it covered now runs on your normal balance — add credit instead, and you only pay for what you actually use.',
        code: 'pass_withdrawn',
      });
    }

    // THE PLATFORM FEE (platformFee.ts). The wallet is credited the NET of what the user pays; the fee
    // is our revenue and covers the payment gateway's own charge, which used to come silently out of
    // NavBharatAI's side of every card payment and appeared nowhere in the books.
    //
    // ⚠️ Deliberately NOT applied to the Play/Apple store route below — those packs are already priced
    // with their fee inside (₹119 buys ₹99 of credit) and the billing panel promises they credit the
    // full amount shown. Charging here as well would bill one thing twice.
    /**
     * THE GIFT BRANCH — priced here, capped here, and the buyer's WALLET IS NEVER TOUCHED.
     *
     * 🔒 THE FEE GOES ON TOP, not out of the payment (`giftPriceAtPct`). The FACE VALUE is the
     * product: a ₹500 code has to be worth ₹500 when the friend redeems it. `splitPayment`'s
     * deduction is right for a recharge — where the user names what they are willing to pay — and
     * would be wrong here, because it would sell a "₹500 code" worth ₹490.
     *
     * 🔒 AND THE CAP IS CHECKED BEFORE THE GATEWAY, never after. A refusal here creates nothing and
     * charges nothing; refusing once money has arrived would mean holding a payment for something we
     * then decline to deliver.
     *
     * 🔴 The admin's condition — *"yaha jo purchage honge promocode woh real ₹ se honge navbharatai
     * dwara gift kiye gaye welcome bonus se nahi"* — needs no check anywhere: this path reads no
     * balance and writes no debit, so paying with the welcome gift is not a case that can arise.
     */
    let giftFace = 0;
    let giftFee = 0;
    if (isGiftCode) {
      const tally = await readGiftDaily(db, userId, giftDay(Date.now()));
      const decision = decideGiftPurchase({
        faceInr: giftFaceInr,
        feePct: platformFeePct(),
        todayCount: tally.count,
        todayInr: tally.inr,
      });
      if (!decision.ok || !decision.price) {
        return res.status(400).json({ error: decision.message || 'That gift amount is not available.', code: decision.reason });
      }
      giftFace = decision.price.faceInr;
      giftFee = decision.price.feeInr;
    }

    const orderAmount = isGiftCode ? Math.round((giftFace + giftFee) * 100) / 100 : clientAmount;
    // A gift order credits the BUYER nothing — the code is the whole delivery — so the recharge
    // split is computed only where it applies.
    const feeSplit = isGiftCode
      ? { paidInr: orderAmount, feeInr: giftFee, creditInr: 0 }
      : splitPayment(orderAmount);

    // No simulator: without real keys (or with test keys in production) the order is refused honestly,
    // BEFORE anything is written, and nothing can be "paid" (Q-615, cashfreeCredentials.ts).
    const availability = cashfreePaymentsAvailability();
    if (!availability.ok) {
      console.error(`[CASHFREE] Refusing an order: ${availability.code}`);
      return res.status(503).json({ error: availability.message, code: availability.code });
    }
    // Cryptographically-random suffix avoids the collision/predictability of Math.random()*1000.
    const orderId = `ord_nb_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    try {
      // Save pending transaction to payment_transactions collection
      const txRef = doc(db, 'payment_transactions', orderId);
      await setDoc(txRef, {
        transactionId: orderId,
        userId,
        amountPaid: orderAmount,
        // NET of the platform fee — this is the number that actually reaches the wallet, and the same
        // number the user was shown before they paid. The fee rides along so the admin's revenue
        // reporting can total it without re-deriving a rate that may since have changed.
        balanceAdded: feeSplit.creditInr,
        platformFeeInr: feeSplit.feeInr,
        platformFeePct: platformFeePct(),
        // Professional Pass product (fulfilment grants a pass instead of crediting wallet tokens).
        productType: isProfessionalPass ? 'professional_pass' : (isGiftCode ? 'gift_code' : 'wallet'),
        ...(isProfessionalPass ? { passPlan: String(passPlan || 'monthly'), passDays: Number(passDays) || 0 } : {}),
        // The face value the RECIPIENT will receive. Server-derived, so fulfilment mints a code worth
        // exactly what the buyer was shown and paid for — never a number the client sent.
        ...(isGiftCode ? { giftFaceInr: giftFace } : {}),
        paymentProvider: 'CASHFREE',
        paymentStatus: 'PENDING',
        paymentReference: '',
        createdAt: new Date().toISOString()
      });

      // The merchant credentials are NavBharatAI's own and come only from the server environment —
      // never from the caller's secret vault (cashfreeCredentials.ts, forensic audit 2026-10-04).
      const { clientId, clientSecret, mode: env } = availability;

      console.log(`[CASHFREE] Creating order ${orderId} | Env: ${env}`);

      // Real Cashfree API order creation
      const cfUrl = env === 'production'
        ? 'https://api.cashfree.com/pg/orders'
        : 'https://sandbox.cashfree.com/pg/orders';

      // Round amount to maximum 2 decimal places which Cashfree expects
      const finalAmount = Math.round(orderAmount * 100) / 100;

      // Class-A sanitization of Customer Email
      let customerEmailClean = String(userEmail || 'client@navbharat.ai').trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(customerEmailClean) || customerEmailClean.length > 100) {
        customerEmailClean = 'client@navbharat.ai';
      }

      // Class-A sanitization of Customer ID: strictly alphanumeric, hyphens, and underscores only (NO '@' or '.' dot which can trigger invalid_request_errors)
      let customerIdClean = String(userId || 'nb_cust_dummy').replace(/[^a-zA-Z0-9\-_]/g, '');
      if (customerIdClean.length < 3) {
        customerIdClean = 'nb_cust_' + customerIdClean;
      }
      if (customerIdClean.length > 50) {
        customerIdClean = customerIdClean.substring(0, 50);
      }

      // Class-A sanitization of Customer Phone: must be exactly 10 digits without any prefix codes (starts with 6,7,8,9)
      let customerPhoneClean = String(userPhone || '9876543210').replace(/\D/g, ''); // keep only numbers
      if (customerPhoneClean.startsWith('91') && customerPhoneClean.length > 10) {
        customerPhoneClean = customerPhoneClean.substring(2);
      } else if (customerPhoneClean.startsWith('0') && customerPhoneClean.length > 10) {
        customerPhoneClean = customerPhoneClean.substring(1);
      }
      if (customerPhoneClean.length !== 10 || !/^[6-9]/.test(customerPhoneClean)) {
        customerPhoneClean = '9876543210'; // Secure dummy Indian mobile number
      }

      // Class-A sanitization of Customer Name: ONLY alphabets, spaces, dots, and hyphens (Numbers are NOT allowed by Cashfree name validation)
      let customerNameClean = String(userName || 'NavBharat Client')
        .replace(/[^a-zA-Z\s.-]/g, '') // strictly exclude numbers and odd special characters
        .replace(/\s+/g, ' ') // collapse multi spaces
        .trim();
      if (customerNameClean.length < 3) {
        customerNameClean = 'NavBharat Client';
      }
      if (customerNameClean.length > 40) {
        customerNameClean = customerNameClean.substring(0, 40);
      }

      /**
       * Q-889 (b) — THE HOST HEADER IS CHECKED FOR SHAPE, NOT TRUSTED.
       *
       * `return_url` is where the payment provider sends the person after they pay, and it was built
       * straight from `req.get('host')` — a value the CLIENT sends. A request carrying a crafted Host
       * would have the provider return the payer to that host instead of to this app.
       *
       * ⚠️ WHY A SHAPE CHECK AND NOT A CONFIGURED ORIGIN, which is the stronger fix. There is no
       * canonical-origin constant in this repo today (searched: `PUBLIC_ORIGIN`, `APP_ORIGIN`,
       * `APP_URL`, `SITE_URL` — the only hits belong to GENERATED apps' database provisioning, not to
       * the platform). Introducing one means a new Cloud Run key, and a key that is unset or wrong
       * does not degrade this flow — it BREAKS it, because the payer is never returned. With CI down
       * (Q-1131) that is the trade the first absolute rule forbids, so the configured-origin version
       * is Q-1134 and waits for the admin.
       *
       * This check costs nothing and cannot refuse a real deployment: a legitimate Host is a bare
       * `host[:port]` of letters, digits, dots and hyphens. The vectors a crafted Host uses — `@` to
       * smuggle a different authority, a second value after a comma, whitespace, a slash, a scheme —
       * are exactly what the shape rejects. A request whose Host is not a host is a malformed
       * request, so it is refused rather than answered with a guess.
       */
      const rawHost = req.get('host') || 'localhost:3000';
      if (!/^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(rawHost)) {
        return sendSafeError(res, 400, 'That request could not be verified. Please reload the page and try again.', `rejected Host: ${rawHost.slice(0, 80)}`, 'payment create-order host');
      }
      const host = rawHost;
      const protocol = (host.includes('localhost') || host.includes('127.0.0.1')) ? 'http' : 'https';
      const secureReturnUrl = `${protocol}://${host}/api/payment/verify-redirect?order_id={order_id}`;

      // Q-886: an order that fails is diagnosed from this line, so it keeps the ORDER's identifiers and
      // the amount. It used to keep the PAYER's identity too — name, email and phone in full, on every
      // order, on the normal path. The user id is the handle for "who"; the rest is masked.
      console.log(`[CASHFREE] Payload inputs - order ${orderId}, user ${customerIdClean}, name ${nameForLog(customerNameClean)}, email ${emailForLog(customerEmailClean)}, phone ${phoneForLog(customerPhoneClean)}, Amount: ${finalAmount}, ReturnURL: ${secureReturnUrl}`);

      const cfResponse = await axios.post(cfUrl, {
        order_id: orderId,
        order_amount: finalAmount,
        order_currency: 'INR',
        customer_details: {
          customer_id: customerIdClean,
          customer_name: customerNameClean,
          customer_email: customerEmailClean,
          customer_phone: customerPhoneClean
        },
        order_meta: {
          return_url: secureReturnUrl
        }
      }, {
        headers: {
          'x-client-id': clientId,
          'x-client-secret': clientSecret,
          'x-api-version': '2023-08-01',
          'Content-Type': 'application/json'
        }
      });

      const data = cfResponse.data;
      if (data.payment_session_id) {
        return res.json({
          orderId,
          paymentSessionId: data.payment_session_id,
          orderAmount: finalAmount,
          environment: env,
          platformFeeInr: feeSplit.feeInr,
          creditInr: feeSplit.creditInr,
        });
      } else {
        throw new Error(data.message || 'Payment Session ID not generated');
      }
    } catch (error: any) {
      /**
       * 🔴 Q-887 — THIS WAS THE ONE SITE IN THIS FILE THAT ANSWERED THE BROWSER BY HAND.
       *
       * It returned `details: detailedError` — the payment provider's own response body, whole — plus an
       * `error` string that interpolated the provider's message and named the provider. The real error
       * belongs in the server log, and it still goes there; what the browser gets is a sentence written
       * for the person reading it.
       *
       * ⚠️ WHY IT SURVIVED THE SWEEP THAT FIXED THE REST, because that is the class and not the line.
       * The 2026-07-19 sweep behind `lib/httpError.ts` was shaped around one expression —
       * `res.status(500).json({ error: err.message })` — and this site had already assembled its own
       * variable out of `error.response?.data`, so the shape it was hunting was not here. This very file
       * calls `sendSafeError` at four OTHER sites; only the fifth kept its hand-rolled answer. A door
       * four of five callers use is not a door, and nothing failed when the fifth walked past it.
       *
       * `sendSafeError` logs the full raw detail, strips URLs, secrets and vendor names from what the
       * client sees, and echoes a redacted detail only outside production.
       */
      const detailedError = error.response?.data || {};
      return sendSafeError(
        res,
        500,
        'The payment could not be started. Nothing has been charged — please try again in a moment.',
        detailedError.message ? detailedError : error,
        'payment create-order',
      );
    }
  });

  app.post('/api/payment/verify-payment', paymentLimiter, async (req: Request, res: Response) => {
    const { orderId } = req.body;
    // Validate TYPE, not just truthiness — a non-string orderId must never reach the Firestore
    // doc path / verify routine. Also bound the length to a sane order-id size.
    if (!orderId || typeof orderId !== 'string' || orderId.length > 128) {
      return res.status(400).json({ error: 'A valid Order ID is required' });
    }

    const result = await verifyPaymentInternal(orderId);
    if (result.success) {
      // This route needs no sign-in (an order id is enough to ask), so it never returns the order OWNER's
      // balances (forensic audit 2026-10-04): anyone holding an order id used to read them. No client
      // reads them from here; the wallet is fetched through the owner-checked wallet route.
      const { currentBalance: _balance, tokenBalance: _tokens, buyerUid, ...publicResult } = (result.data ?? {}) as Record<string, unknown>;
      // A GIFT CODE is money in the hand of whoever reads it (Q-630, forensic audit 2026-10-04). The order id
      // travels in the redirect URL, so knowing it proves nothing: the code goes only to the BUYER's own
      // verified token. Anyone else still learns the order succeeded; the buyer also gets the code from the
      // owner-checked `/api/payment/gift-codes`.
      if ('giftCode' in publicResult) {
        const callerUid = await verifyFirebaseToken(req).catch(() => null);
        if (!callerUid || callerUid !== buyerUid) {
          delete publicResult.giftCode;
          delete publicResult.giftFaceInr;
          publicResult.giftCodeDelivered = 'to-buyer-only';
        }
      }
      return res.json(publicResult);
    } else {
      return res.status(400).json({ error: result.error });
    }
  });

  /**
   * THE THIRD PATH TO A USER'S MONEY (admin 2026-08-01).
   *
   * A Cashfree payment reached the wallet by exactly two routes before this, and both can miss. The
   * webhook is REJECTED outright unless CASHFREE_WEBHOOK_SECRET is configured — without it the
   * signature cannot be verified, and accepting an unverified webhook would let anyone credit their
   * own wallet — so with the secret unset that route delivers nothing at all. The other route is the
   * client redirect, which only fires if the user returns to the app carrying `?payment=success`.
   *
   * So a user who pays by UPI and closes the app — the normal thing to do on a phone, because the UPI
   * app is a DIFFERENT app — had genuinely paid and was never credited. Their order sat at PENDING
   * forever; nothing in the codebase ever revisited one.
   *
   * This asks Cashfree about that user's OWN unfinished orders and credits the ones really paid. It
   * needs no webhook secret, so the money no longer depends on a piece of configuration. Safe by
   * construction: the order list is filtered by the VERIFIED uid (a caller cannot sweep someone
   * else's orders), each order is settled by the same verifyPaymentInternal the redirect uses — which
   * asks Cashfree for the true status and refuses to credit anything Cashfree does not call paid —
   * and it is idempotent, short-circuiting an order already marked SUCCESS.
   *
   * Setting CASHFREE_WEBHOOK_SECRET is still worth doing: it credits the user in seconds rather than
   * on their next visit. This makes it an optimisation instead of the difference between a user
   * getting their money and losing it.
   */
  app.post('/api/payment/reconcile', paymentLimiter, async (req: Request, res: Response) => {
    const db = getDb() as any;
    if (!db) return res.status(503).json({ error: 'Payments are temporarily unavailable. Please try again shortly.' });

    // Identity from the VERIFIED token — never a client-claimed field, or one user could sweep (and
    // read the amounts of) another's orders. Same VITEST convention as create-order.
    const userId = process.env.VITEST
      ? (typeof req.body?.userId === 'string' ? req.body.userId : null)
      : await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Please sign in first.' });

    try {
      // DB-5: newest PENDING orders first. The old unordered limit(50) returned the 50 OLDEST ids, so a
      // user with 50 abandoned checkouts never had a new paid order swept. Index-free helper, bounded scan.
      const records = await listEqNewestFirst<PendingOrderRecord & { _at: number }>(
        db.collection('payment_transactions'), [['userId', userId], ['paymentStatus', 'PENDING']], '_at', 50, INDEX_SAFE_FETCH_CAP,
        (_id, data) => ({ ...(data as PendingOrderRecord), _at: epochMillis(data.createdAt) }),
      );
      const orderIds = ordersToReconcile(records, Date.now());

      let creditedInr = 0;
      let creditedOrders = 0;
      for (const orderId of orderIds) {
        // One slow or failing order must not cost the user the others.
        const result = await verifyPaymentInternal(orderId).catch(() => ({ success: false } as any));
        if (result?.success && !result.data?.alreadyProcessed) {
          const added = Number(result.data?.balanceAdded);
          if (Number.isFinite(added) && added > 0) creditedInr += added;
          creditedOrders += 1;
        }
      }

      // 🎁 THE SAME SIGN-IN SETTLES THE DAY-ONE FREE CREDIT (admin 2026-09-27): ₹50 for having an
      // account and ₹50 for signing in with a verified email, on every surface. It rides here because
      // every client already calls this route on sign-in — including app builds whose device check
      // cannot run — so these two steps never depend on recognising the phone. Its own failure never
      // costs the user the payment answer above.
      const referral = await settleWebReferralSteps(db, userId, { only: DAY_ONE_STEPS })
        .catch(() => ({ granted: 0, phoneVerified: false }));
      const referralRupees = referral.granted / TOKENS_PER_RUPEE;
      const paymentMessage = reconcileMessage(creditedInr, creditedOrders);
      const freeCreditMessage = referralRupees > 0
        ? `₹${referralRupees.toLocaleString('en-IN')} of free credit has been added to your wallet.`
        : null;

      // `checked` is honest telemetry for the admin; the user only ever sees a message when money
      // actually arrived (both messages are null otherwise), so simply opening the app never
      // produces a notice.
      return res.json({
        checked: orderIds.length,
        creditedOrders,
        creditedInr: Math.round(creditedInr * 100) / 100,
        freeCreditRupees: referralRupees,
        message: [paymentMessage, freeCreditMessage].filter(Boolean).join(' ') || null,
      });
    } catch (err: any) {
      return sendSafeError(res, 500, 'Unable to check your recent payments right now. Please try again.', err, 'payment reconcile');
    }
  });

  app.post('/api/payment/webhook', async (req: Request, res: Response) => {
    const db = getDb() as any;
    try {
      // Verify the HMAC over the EXACT bytes received (kept as req.rawBody for this route only —
      // RAW_BODY_ROUTES in src/server/lib/requestBodyLimits.ts), NOT a re-serialized JSON.stringify(req.body) — the latter
      // changes the bytes and makes every legitimate webhook fail signature validation. Fall back
      // to re-serialization only if the raw bytes are somehow unavailable (no worse than before).
      const rawBody: string = (req as any).rawBody
        ? (req as any).rawBody.toString('utf8')
        : JSON.stringify(req.body);

      // Cashfree Webhook Data structure. The order id sits in a different place per event family
      // (payment: data.order, refund: data.refund, dispute: data.order_details) — read once, in
      // `cashfreeWebhookOrderId`. A refund event used to fail right here with "Order ID missing".
      const orderId = cashfreeWebhookOrderId(req.body);
      if (!orderId) {
        // Q-886: this printed the WHOLE body — the payer's name, email and phone included — and it fired
        // exactly when something was already wrong, so the worst payloads were the likeliest to be
        // printed. The diagnosis needs the SHAPE (which keys arrived, which event), never the values.
        console.warn(`[CASHFREE WEBHOOK] Missing order_id in webhook body: ${webhookShapeForLog(req.body)}`);
        return res.status(400).json({ error: 'Order ID missing in webhook payload' });
      }

      console.log(`[CASHFREE WEBHOOK] Received webhook event for order: ${orderId}`);

      // Resolve the secret dynamically
      // The signing secret is the platform's, from the server environment only — a value in the order
      // owner's vault must never decide whether a webhook is genuine (cashfreeCredentials.ts).
      const secret = platformCashfreeWebhookSecret();

      if (!secret) {
        console.error('[CASHFREE WEBHOOK] Webhook signature verification rejected: CASHFREE_WEBHOOK_SECRET is not configured on the server.');
        return res.status(400).json({ error: 'Webhook secret not configured.' });
      }

      const { signature, timestamp: ts } = cashfreeWebhookSignatureHeaders(req.headers);

      // Accepts Cashfree's v2 (timestamp+rawBody) and legacy v1 (rawBody) formats — all over raw bytes.
      const isSignatureValid = isValidCashfreeSignature({ rawBody, timestamp: ts, signature, secret });

      if (!isSignatureValid) {
        // Never log the expected HMACs — they are secret-derived and would let a reader forge signatures.
        console.error(`[CASHFREE WEBHOOK] Webhook signature mismatch for order ${orderId} — rejecting.`);
        return res.status(401).json({ error: 'Invalid webhook signature' });
      }

      // 🔴 A REFUND OR A DISPUTE IS NOT A PAYMENT (Q-614, admin 2026-10-05). Every signed event used to
      // go to `verifyPaymentInternal` — "fulfil this order" — so a refund was handled as if money had
      // arrived, and the tokens it should have taken back stayed in the wallet. A reversal now takes
      // its own path: the AMOUNTS are re-read from Cashfree's own API (the body only names the order),
      // and the wallet gives back what that payment bought, down to zero and never below.
      const kind = classifyCashfreeWebhook(req.body);
      if (kind !== 'payment') {
        const settled = await settleCashfreeReversal(db, orderId, kind);
        if (!settled.ok) {
          // Non-2xx so Cashfree delivers it again: acknowledging an event we could not read loses it.
          console.error(`[CASHFREE WEBHOOK] ${kind} for order ${orderId} not settled: ${settled.error}`);
          return res.status(502).json({ error: 'Reversal could not be read from the gateway; please retry.' });
        }
        const r = settled.result;
        if (r.status === 'unknown-order') {
          // Not an order this server created. Acknowledged so it is not re-sent forever; logged loudly.
          console.error(`[CASHFREE WEBHOOK] ${kind} for unknown order ${orderId} — ignored.`);
          return res.status(200).json({ status: 'IGNORED' });
        }
        console.log(`[CASHFREE WEBHOOK] ${kind} for order ${orderId}: ${r.status}` +
          (r.appliedTokens !== undefined ? ` (removed ${r.appliedTokens} tokens, shortfall ${r.shortfallTokens ?? 0})` : ''));
        return res.status(200).json({ status: 'OK', reversal: r.status });
      }

      console.log(`[CASHFREE WEBHOOK] Signature verified successfully. Initiating payment fulfillment...`);
      const result = await verifyPaymentInternal(orderId);
      if (result.success) {
        console.log(`[CASHFREE WEBHOOK] Fulfilled order ${orderId} successfully!`);
        return res.status(200).json({ status: 'OK' });
      }
      /**
       * 🔴 Q-888 — A SETTLED EVENT USED TO BE REJECTED, SO IT CAME BACK FOR EVER.
       *
       * Every `success: false` answered **400**, and Cashfree re-delivers a non-2xx. The retry was not a
       * symptom of anything wrong: it was us refusing to acknowledge an answer we had already given.
       *
       * ⚠️ AND THE ROW'S OWN ACCOUNT OF WHY WAS WRONG — corrected here because the next reader would
       * otherwise re-derive it. Q-888 said a PAYMENT_FAILED / USER_DROPPED order is "settled as EXPIRED"
       * by `cashfreeOrderClosedUnpaid`. Measured: that predicate recognises only `EXPIRED` and
       * `TERMINATED`, which are ORDER statuses, while `USER_DROPPED` and `FAILED` are PAYMENT statuses
       * that never reach it. Those events fell through to "Order not paid or invalid status" instead —
       * re-sent for ever just as reported, by a different path than the report described. So there are
       * TWO things to tell apart here, not one.
       *
       * The route could not tell a DECISION from an OUTAGE because the function did not say, so it is
       * the function that now says (`settled`). This branch only reads it:
       *   · settled  ⇒ 200. We have decided; a redelivery would reach the same conclusion.
       *   · anything else ⇒ non-2xx, so it IS redelivered. Acknowledging an event we could not complete
       *     loses it, and losing a payment event costs a customer their credit.
       *
       * 502, not 400: a retryable failure is ours (no database, missing gateway keys, a payload we could
       * not read), never a malformed request from the sender, and the status a gateway's own dashboard
       * shows the admin should not blame Cashfree for our outage. The reversal path above already
       * answers 502 for its own unreadable case, in its own words — this is the same rule, said once more.
       */
      if (result.settled) {
        console.log(`[CASHFREE WEBHOOK] Order ${orderId} is settled and will not be fulfilled: ${result.error} — acknowledged, so it is not re-sent.`);
        return res.status(200).json({ status: 'SETTLED' });
      }
      /**
       * A FAILED ATTEMPT IS NEWS, NOT WORK. The order is usually still `ACTIVE` — the payer may try
       * again — so the verifier rightly fulfils nothing and we rightly credit nothing. Re-delivering this
       * event would report the same failed attempt for ever; a later successful attempt arrives as its
       * own `PAYMENT_SUCCESS_WEBHOOK`. The gateway was still ASKED first (above), so an order that is in
       * fact PAID is credited even when a stale failure event is what woke us.
       */
      if (cashfreePaymentEventIsFailure(req.body)) {
        console.log(`[CASHFREE WEBHOOK] Order ${orderId}: the gateway reports a failed or dropped attempt (${result.error}) — acknowledged; the order stays open for a later attempt.`);
        return res.status(200).json({ status: 'ATTEMPT_FAILED' });
      }
      console.error(`[CASHFREE WEBHOOK] Fulfillment could not be completed for order ${orderId}: ${result.error} — NOT acknowledged, so the gateway delivers it again.`);
      return res.status(502).json({ error: 'This payment event could not be completed; please retry.' });
    } catch (error: any) {
      console.error('[CASHFREE WEBHOOK] Error handling webhook exception:', error);
      return sendSafeError(res, 500, 'Payment webhook processing failed.', error, 'cashfree webhook');
    }
  });

  app.get('/api/payment/verify-redirect', (req: Request, res: Response) => {
    /**
     * Q-889 (a) — the value is ENCODED, and it is ONE value.
     *
     * It was interpolated raw: `/?payment=check&order_id=${order_id}`. The row's own assessment is
     * right that this is not an open redirect — the target is a fixed same-origin path and the value
     * only ever lands in a query string — but an unencoded value can still carry `&`, `#` or `=` and
     * so add or overwrite other parameters on the page it lands on.
     *
     * ⚠️ AND IT WAS NOT ALWAYS A STRING. `req.query.order_id` is typed `as string` here, which is a
     * claim and not a check: `?order_id=a&order_id=b` makes Express hand back an ARRAY, and
     * `encodeURIComponent(['a','b'])` would quietly encode "a,b". The first value is taken, so the
     * cast is now true rather than asserted.
     */
    const raw = req.query.order_id;
    const orderId = Array.isArray(raw) ? raw[0] : raw;
    const safe = typeof orderId === 'string' ? encodeURIComponent(orderId) : '';
    res.redirect(`/?payment=check&order_id=${safe}`);
  });

  app.post('/api/payment/redeem-coupon', paymentLimiter, async (req: Request, res: Response) => {
    const db = getDb() as any;
    const { couponCode, userEmail, userName } = req.body;
    // SECURITY (H1): identity from the VERIFIED token, never the body userId — otherwise anyone could
    // redeem real spendable balance onto (or for) any account. VITEST skips (route not token-authed in
    // tests); a genuine missing/invalid token → 401.
    const verifiedUid = process.env.VITEST
      ? (typeof req.body?.userId === 'string' ? req.body.userId : null)
      : await verifyFirebaseToken(req);
    if (!verifiedUid) return res.status(401).json({ error: 'Please sign in again to redeem a coupon.' });
    const userId = verifiedUid;
    if (!couponCode || typeof couponCode !== 'string') {
      return res.status(400).json({ error: 'Promo coupon code is required' });
    }

    const code = couponCode.trim().toUpperCase();

    /**
     * A PURCHASED GIFT CODE takes a different path from a marketing coupon, and every difference is
     * deliberate (`giftCodes.ts`).
     *
     * 🔴 THE CLAIM IS ON THE **CODE**, NOT ON `(code, user)`. The marketing claim id below is
     * `coupon_<CODE>_<uid>` — one redemption per USER, which is right for a code on a poster and
     * catastrophic for a gift: ten friends could each redeem the same ₹500. A purchased code is a
     * bearer instrument, so `redeemGiftCode` flips the code's own document and the second redeemer
     * finds it spent.
     *
     * 🔴 AND THE CREDIT IS 'paid', NOT 'gift'. `walletMirror` makes every credit declare whose money
     * it is. A marketing coupon is money NavBharatAI handed over, so it is 'gift' and `giftSpend`
     * keeps it away from plan purchases. A PURCHASED code is not: somebody paid us real rupees for
     * it. Marking it 'gift' would tell the recipient their friend's money cannot buy a hosting plan
     * — false, and it would mean keeping the cash while withholding the product.
     *
     * ⚠️ It still does NOT move `totalMoneySpent` or `lastRechargeAt` on the recipient, because THEY
     * did not pay us. Those two fields answer "has this person ever paid?" and the answer is still no.
     *
     * Tried FIRST, so a gift code can never fall through to the coupon table's "invalid or expired"
     * message — which would be a true sentence about the wrong question.
     */
    if (looksLikeGiftCode(code)) {
      const giftCode = normalizeGiftCode(code);
      try {
        // Claim + credit + history row in ONE transaction (audit 2026-10-11, F8): a failure between the claim
        // and the credit used to leave the code spent and the money never delivered.
        const outcome = await redeemGiftCode(db, giftCode, { uid: userId, email: userEmail || '', name: userName || '' }, Date.now());
        if (!outcome.claimed) {
          const verdict = decideGiftRedemption(outcome.record, userId);
          const message = verdict.ok
            // Unreachable in practice: the claim is refused only when this same decision says no. Stated
            // rather than assumed, so a future branch cannot make a refusal silently succeed.
            ? 'That gift code could not be redeemed. Please try again.'
            : verdict.message;
          return res.status(400).json({ error: message });
        }
        return res.json({ success: true, balanceAdded: outcome.faceInr, currentBalance: outcome.newBalanceInr, gift: true });
      } catch (err: any) {
        console.error('[GIFT] Redemption failed:', err?.message);
        return sendSafeError(res, 500, 'That gift code could not be redeemed right now. Please try again.', err, 'gift redeem');
      }
    }

    // FREE PROGRAM PAUSED (admin 2026-10-22): marketing coupons and admin promo codes hand out free tokens, so they are
    // paused with the rest. A PURCHASED gift code (above) is somebody's real money and still redeems.
    if (await freeProgramPaused()) {
      return res.status(400).json({ error: 'Invalid or expired promoter voucher card.' });
    }

    // THE PRICE LIST MOVED OUT OF THE SOURCE (revenue audit 2026-09-10). Five codes used to be written
    // here — FREE100, WELCOME100, NAVBHARAT50, FESTIVE2026, SAKUNI25 — each minting ₹25 to ₹200 of real
    // credit, with no expiry and no total cap. The first two are the first two things anyone would type
    // into a promo box, so they were not distributed so much as left to be found, and only a deploy
    // could ever have stopped one. The table now lives in PROMO_COUPONS, and an UNSET value means no
    // coupon is redeemable at all — see promoCoupons.ts for why that default is the safe one.
    const value = couponValueInr(code);
    if (value === null) {
      // A CODE THE ADMIN MADE in Admin → Settings → Promo Code Generator (2026-09-26). Until this date
      // nothing read those codes, so every one was answered with the line below. The env table is
      // asked first, so a code defined in both places keeps the env value it always had; both share
      // the `coupon_<CODE>_<uid>` claim id, so one person still redeems it once.
      const adminCode = normalizeAdminPromoCode(code);
      if (adminCode) {
        try {
          const r = await redeemAdminPromo(db, adminCode, { userId, userEmail, userName }, new Date());
          if (r.kind === 'credited') {
            return res.json({ success: true, balanceAdded: r.balanceAddedInr, currentBalance: r.currentBalance });
          }
          if (r.kind === 'already') {
            return res.status(400).json({ error: 'You have already redeemed this promo coupon code!' });
          }
          if (r.kind === 'refused') {
            return res.status(400).json({ error: adminPromoRefusal(r.reason) });
          }
        } catch (err: any) {
          return sendSafeError(res, 500, 'Coupon redemption failed. Please try again.', err, 'admin promo redeem');
        }
      }
      return res.status(400).json({ error: 'Invalid or expired promoter voucher card.' });
    }
    const redemptionId = `coupon_${code}_${userId}`;

    try {
      // SECURITY (H1): ATOMICALLY claim this one-time redemption. The old getDoc→setDoc check was a
      // TOCTOU — concurrent requests for the same code could both pass the "already redeemed?" check
      // and each credit `value`. The transaction creates the redemption doc only if it doesn't exist;
      // if it already exists, exactly one caller loses and we reject.
      //
      // 🔴 MONEY AUDIT 2026-09-12 fixed the credit (transactional, both wallet views via walletMirror).
      // 🔴 AUDIT 2026-10-11 (F8's sibling): the claim and the credit were still TWO transactions, so a
      // failure between them burned the one redemption this person gets with nothing credited. Claim and
      // credit are now ONE transaction — both happen or neither does.
      const txRef = doc(db, 'payment_transactions', redemptionId);
      const walletRef = doc(db, 'user_token_wallets', await creditWalletId(db, userId));
      const newBalance = await runTransaction(db, async (tx: any): Promise<number | null> => {
        // Every read before any write — a Firestore transaction requires it.
        const snap = await tx.get(txRef);
        const fresh = await tx.get(walletRef);
        if (snap.exists()) return null;
        const nowIso = new Date().toISOString();
        tx.set(txRef, {
          transactionId: redemptionId,
          userId,
          amountPaid: 0,
          balanceAdded: value,
          paymentProvider: 'COUPON_REDEEM',
          paymentStatus: 'SUCCESS',
          paymentReference: `REDEMPTION_${code}`,
          createdAt: nowIso,
        });
        const w = fresh.exists() ? fresh.data() : null;
        const patch = mirroredCreditPatch(w, rupeesToTokens(value), 'gift');
        if (w) {
          tx.update(walletRef, { ...patch, updatedAt: nowIso });
        } else {
          tx.set(walletRef, {
            userId,
            userEmail: userEmail || '',
            userName: userName || '',
            ...patch,
            total_output_tokens_used: 0,
            total_money_spent: 0,
            updatedAt: nowIso,
          });
        }
        return patch.remaining_balance;
      });
      if (newBalance === null) {
        return res.status(400).json({ error: 'You have already redeemed this promo coupon code!' });
      }

      return res.json({ success: true, balanceAdded: value, currentBalance: newBalance });
    } catch (err: any) {
      console.error('[COUPON] Redemption failed:', err.message);
      return sendSafeError(res, 500, 'Coupon redemption failed. Please try again.', err, 'coupon redeem');
    }
  });

  /**
   * STORE BILLING — Apple / Google in-app purchases (admin 2026-08-09: "app direct apple ya google
   * se payment le sake"). The NATIVE funding rail for the same one wallet Cashfree funds on web.
   *
   * The device sends only an opaque handle. This route asks the STORE whether that purchase is real
   * (verifyStorePurchase), takes the product id from the STORE'S answer, prices it from OUR
   * catalogue, and credits through the SAME `computeCreditedWallet` every other purchase uses. A
   * client cannot choose its own price, cannot replay a purchase (the store transaction id IS the
   * `payment_transactions` doc id), and cannot credit a refunded or pending purchase — the verifier
   * refuses those before this route ever sees money.
   */
  app.get('/api/payment/store/packs', noStorePacksWhileRechargeClosed, async (_req: Request, res: Response) => {
    // The app asks what to show; honest about whether buying can work at all on this server.
    res.json({
      enabled: storeBillingEnabled(),
      apple: storePlatformConfigured('apple'),
      google: storePlatformConfigured('google'),
      packs: storePacks(),
    });
  });

  /**
   * THE CODES THIS USER HAS BOUGHT — so a gift is not lost the moment the tab is closed.
   *
   * 🔒 IT LISTS ONLY THE CALLER'S OWN, from the VERIFIED token. A gift code is a bearer instrument:
   * anybody holding the string can spend it, so a route that could list somebody else's codes would
   * be a route that empties their friend's present. `buyerUid` is never taken from the query.
   *
   * ⚠️ IT DOES NOT PAGE, and the bound is stated rather than hidden: at 5 codes a day the newest 50
   * covers ten days of the heaviest permitted use. A buyer past that sees their most recent ones;
   * the ledger below is the complete record either way.
   */
  app.get('/api/payment/gift-codes', async (req: Request, res: Response) => {
    const db = getDb() as any;
    if (!db) return res.status(503).json({ error: 'Gift codes are temporarily unavailable. Please try again shortly.' });
    const userId = process.env.VITEST
      ? (typeof req.query?.userId === 'string' ? req.query.userId : null)
      : await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Please sign in to see your gift codes.' });
    try {
      const snap = await getDocs(query(
        collection(db, GIFT_CODE_COLLECTION),
        where('buyerUid', '==', userId),
        limit(50),
      ));
      const rows = (snap.docs || [])
        .map((d: any) => d.data())
        // The order-pointer documents share this collection (`order_<id>`); they carry no face value,
        // so this filter is a property of the row rather than a naming convention that could drift.
        .filter((r: any) => r && typeof r.code === 'string' && Number.isFinite(Number(r.faceInr)))
        .sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 20)
        .map((r: any) => ({
          code: String(r.code),
          faceInr: Number(r.faceInr) || 0,
          paidInr: Number(r.paidInr) || 0,
          // A refunded code says so — listing it as 'unused' would invite the buyer to share a code
          // that no longer works (Q-614).
          status: r.status === 'redeemed' ? 'redeemed' : r.status === 'voided' ? 'voided' : 'unused',
          createdAt: String(r.createdAt || ''),
          redeemedAt: r.redeemedAt ? String(r.redeemedAt) : null,
        }));
      return res.json({ codes: rows, minInr: MIN_GIFT_INR, maxInr: MAX_GIFT_INR, feePct: platformFeePct() });
    } catch (err: any) {
      console.error('[GIFT] could not list codes:', err?.message);
      return sendSafeError(res, 500, 'Your gift codes could not be loaded. Please try again.', err, 'gift list');
    }
  });

  app.post('/api/payment/store/verify', paymentLimiter, async (req: Request, res: Response) => {
    const db = getDb() as any;
    if (!db) return res.status(503).json({ error: 'Payments are temporarily unavailable. Please try again.' });
    if (!storeBillingEnabled()) return res.status(503).json({ error: 'In-app purchases are not enabled yet.' });

    // A purchase belongs to a REAL account — the wallet it credits is identified by the verified
    // token, never by anything in the body (the same rule create-order follows).
    const userId = await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Please sign in before buying.' });

    const platform = req.body?.platform === 'apple' ? 'apple' : req.body?.platform === 'google' ? 'google' : null;
    if (!platform) return res.status(400).json({ error: 'A valid platform is required.' });
    const str = (v: unknown, max = 4096) => (typeof v === 'string' && v.length <= max ? v.trim() : '');
    const input = {
      transactionId: str(req.body?.transactionId, 256),
      productId: str(req.body?.productId, 256),
      purchaseToken: str(req.body?.purchaseToken),
    };

    try {
      const verified = await verifyStorePurchase(platform, input);
      if (!verified.ok) {
        // The store's reason is for OUR log; the user gets a plain sentence. A failed verification
        // is never a credit, and never an ambiguous "maybe" the client could retry into money.
        console.error(`[STORE ${platform}] verification refused: ${verified.reason}`);
        return res.status(402).json({ error: 'That purchase could not be verified with the store. If money was taken, it will be refunded automatically by the store.' });
      }

      const pack = packForProduct(verified.productId);
      if (!pack) {
        console.error(`[STORE ${platform}] verified purchase of UNKNOWN product ${verified.productId}`);
        return res.status(400).json({ error: 'That product is no longer available. Please contact support.' });
      }

      const docId = storeTransactionDocId(platform, verified.transactionId);
      const txRef = doc(db, 'payment_transactions', docId);
      const existing = await getDoc(txRef);
      if (existing.exists() && existing.data()?.paymentStatus === 'SUCCESS') {
        // Idempotent: the store re-delivers purchases on relaunch, and the app retries on flaky
        // networks. Both must be safe.
        return res.json({ alreadyProcessed: true, balanceAdded: existing.data()?.balanceAdded ?? pack.creditInr });
      }

      const nowIso = new Date().toISOString();
      // TWO AMOUNTS, both recorded honestly (admin 2026-08-09: "hamare ₹ kam nahi hone chahiye").
      // The store charged `priceInr` (marked up to absorb its commission); the wallet is credited
      // `creditInr` — the SAME value this pack gives on the web, so a user is never short-changed
      // for buying on a phone. `storePriceInr`/`storeFeePct` ride along on the transaction so the
      // admin's own reporting can reconcile a payout without re-deriving the markup.
      const txData = {
        transactionId: docId,
        userId,
        amountPaid: pack.creditInr,
        balanceAdded: pack.creditInr,
        storePriceInr: pack.priceInr,
        storeFeePct: storeFeePct(),
        storeNetInr: netAfterStoreFee(pack.priceInr),
        paymentProvider: platform === 'apple' ? 'APPLE_IAP' : 'GOOGLE_PLAY',
        paymentStatus: 'SUCCESS',
        paymentReference: verified.transactionId,
        productId: verified.productId,
        createdAt: nowIso,
      };

      const creditOwner = await creditWalletId(db, userId);
      const wallet = await runTransaction(db, async (tx: any) => {
        // 🔴 MONEY AUDIT 2026-09-12 — THE IDEMPOTENCY CHECK MUST BE INSIDE THE TRANSACTION.
        // The `existing` read above is a cheap fast path, but it is OUTSIDE, and the transaction used
        // to read only the WALLET. So two concurrent deliveries of the SAME purchase token — precisely
        // what the comment above describes as normal (the store re-delivers on relaunch, the app
        // retries on flaky networks) — could both pass the outside check; Firestore would detect the
        // clash on the wallet alone, retry the loser, and the retry would re-read the already-credited
        // balance and credit the same purchase A SECOND TIME. Reading `txRef` in-transaction makes the
        // receipt part of the conflict set, so the second one sees SUCCESS and credits nothing.
        const already = await tx.get(txRef);
        if (already.exists() && already.data()?.paymentStatus === 'SUCCESS') return null;
        const walletRef = doc(db, 'user_token_wallets', creditOwner);
        const walletSnap = await tx.get(walletRef);
        const walletData = walletSnap.exists() ? walletSnap.data() : { userId, tokenBalance: 0, totalTokensPurchased: 0, totalTokensUsed: 0, totalMoneySpent: 0, walletLedger: [], remaining_balance: 0, total_balance: 0 };
        const { wallet: credited } = computeCreditedWallet(walletData, txData as any, nowIso);
        tx.set(walletRef, credited);
        tx.set(txRef, txData);
        return credited;
      });
      if (wallet === null) {
        return res.json({ alreadyProcessed: true, balanceAdded: pack.creditInr });
      }

      return res.json({
        ok: true,
        balanceAdded: pack.creditInr,
        tokenBalance: wallet.tokenBalance,
        currentBalance: wallet.remaining_balance,
      });
    } catch (err: any) {
      return sendSafeError(res, 500, 'We could not finish that purchase. If money was taken, the store will refund it automatically.', err, 'store purchase verify');
    }
  });
}
