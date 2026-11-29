// RECHARGES ARE CLOSED (owner decision 2026-11-29) — `src/server/lib/rechargeClosed.ts`.
//
// What this file proves, through the REAL routes on a REAL express app (so every middleware in the chain
// runs; `captureRoutes` keeps only the final handler and would skip the gate):
//   1. every route that STARTS a purchase refuses with RECHARGE_CLOSED before anything is created or charged;
//   2. a payment that was already made still finishes: a signed gateway webhook still credits the wallet,
//      and verify-payment, reconcile, verify-redirect and store/verify still reach their handlers;
//   3. `RECHARGE_CLOSED=off` puts every route back exactly as it was;
//   4. a census: the gates sit on exactly the purchase routes, and on none of the finishing routes.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'crypto';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Doc = Record<string, any>;
const store = new Map<string, Doc>();

vi.mock('../src/server/lib/serverDb', () => {
  const key = (ref: { col: string; id: string }) => `${ref.col}/${ref.id}`;
  const snap = (ref: { col: string; id: string }) => {
    const d = store.get(key(ref));
    return { exists: () => d !== undefined, data: () => (d ? structuredClone(d) : undefined) };
  };
  return {
    getServerDb: () => ({}),
    doc: (_db: unknown, col: string, id: string) => ({ col, id }),
    getDoc: async (ref: { col: string; id: string }) => snap(ref),
    setDoc: async (ref: { col: string; id: string }, data: Doc) => { store.set(key(ref), structuredClone(data)); },
    updateDoc: async (ref: { col: string; id: string }, patch: Doc) => { store.set(key(ref), { ...(store.get(key(ref)) ?? {}), ...patch }); },
    collection: () => ({}), query: () => ({}), where: () => ({}), limit: () => ({}),
    getDocs: async () => ({ docs: [] }),
    runTransaction: async (_db: unknown, body: (tx: any) => Promise<unknown>) => {
      const writes: Array<() => void> = [];
      const tx = {
        get: async (ref: { col: string; id: string }) => snap(ref),
        update: (ref: { col: string; id: string }, patch: Doc) => writes.push(() => store.set(key(ref), { ...(store.get(key(ref)) ?? {}), ...structuredClone(patch) })),
        set: (ref: { col: string; id: string }, data: Doc) => writes.push(() => store.set(key(ref), structuredClone(data))),
      };
      const out = await body(tx);
      for (const w of writes) w();
      return out;
    },
  };
});

const gateway = { order: { order_status: 'PAID', order_amount: 102, cf_order_id: 'cf_1' } as Doc };
const axiosPost = vi.fn();
vi.mock('axios', () => ({
  default: {
    get: vi.fn(async () => ({ data: structuredClone(gateway.order) })),
    post: (...a: unknown[]) => axiosPost(...a),
  },
}));

const SECRET = 'whsec_for_tests';
process.env.CASHFREE_CLIENT_ID = 'live_client_id_for_tests';
process.env.CASHFREE_CLIENT_SECRET = 'live_client_secret_for_tests';
process.env.CASHFREE_ENV = 'production';
process.env.CASHFREE_WEBHOOK_SECRET = SECRET;
process.env.VITEST = 'true';

import { registerPaymentRoutes } from '../src/server/routes/payment';
import { registerWalletRoutes } from '../src/server/routes/wallet';
import { registerResellHostingRoutes } from '../src/server/routes/resellHosting';
import { rechargeClosedEnabled, RECHARGE_CLOSED_NOTE } from '../src/server/lib/rechargeClosed';

const passthrough = ((_req: unknown, _res: unknown, next: () => void) => next()) as any;

let server: Server;
let base = '';
beforeEach(async () => {
  store.clear();
  axiosPost.mockReset();
  gateway.order = { order_status: 'PAID', order_amount: 102, cf_order_id: 'cf_1' };
  delete process.env.RECHARGE_CLOSED;
  const app = express();
  app.use(express.json({ verify: (req: any, _res, buf) => { req.rawBody = buf; } }));
  registerPaymentRoutes(app, passthrough);
  registerWalletRoutes(app);
  registerResellHostingRoutes(app, {} as any);
  await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  delete process.env.RECHARGE_CLOSED;
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function call(method: 'GET' | 'POST', path: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  const text = await r.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, json, text };
}

const PURCHASES: Array<[string, unknown]> = [
  ['/api/payment/create-order', { productType: 'wallet', amount: 100 }],
  ['/api/payment/create-order', { productType: 'professional_pass' }],
  ['/api/payment/create-order', { productType: 'gift_code', giftFaceInr: 500 }],
  ['/api/wallet/u1/hosting-plan/purchase', { tierId: 'starter', agreedToTerms: true }],
  ['/api/wallet/u1/hosting-addons/purchase', { addonId: 'server', agreedToTerms: true }],
  ['/api/agentv3/resell/server', { workspaceId: 'ws_12345678', agreedToTerms: true }],
  ['/api/agentv3/resell/database', { workspaceId: 'ws_12345678', agreedToTerms: true }],
  ['/api/agentv3/resell/database/dedicated', { workspaceId: 'ws_12345678', agreedToTerms: true }],
  ['/api/wallet/u1/hosting-plan/auto-renew', { autoRenew: true }],
  ['/api/agentv3/resell/auto-renew', { workspaceId: 'ws_12345678', ref: 'r1', autoRenew: true }],
];

describe('the switch', () => {
  it('is ON by default and only an explicit off word reopens purchases', () => {
    expect(rechargeClosedEnabled({})).toBe(true);
    expect(rechargeClosedEnabled({ RECHARGE_CLOSED: '' })).toBe(true);
    expect(rechargeClosedEnabled({ RECHARGE_CLOSED: 'on' })).toBe(true);
    expect(rechargeClosedEnabled({ RECHARGE_CLOSED: 'typo' })).toBe(true);
    for (const w of ['off', 'OFF', ' 0 ', 'false', 'no']) expect(rechargeClosedEnabled({ RECHARGE_CLOSED: w })).toBe(false);
  });

  it('GET /api/payment/recharge-status tells every screen the answer', async () => {
    expect((await call('GET', '/api/payment/recharge-status')).json).toEqual({ closed: true, note: RECHARGE_CLOSED_NOTE });
    process.env.RECHARGE_CLOSED = 'off';
    expect((await call('GET', '/api/payment/recharge-status')).json).toEqual({ closed: false, note: RECHARGE_CLOSED_NOTE });
  });
});

describe('while closed, nothing can be bought', () => {
  it.each(PURCHASES)('POST %s is refused with RECHARGE_CLOSED and nothing is charged', async (path, body) => {
    const r = await call('POST', path, body);
    expect(r.status).toBe(403);
    expect(r.json).toEqual({ ok: false, charged: false, code: 'RECHARGE_CLOSED', error: 'Recharge is currently closed.', rechargeClosed: true });
    // No gateway order was opened and nothing was written anywhere.
    expect(axiosPost).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
  });

  it('the phone app is offered no Play / App Store pack', async () => {
    const r = await call('GET', '/api/payment/store/packs');
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ enabled: false, packs: [], rechargeClosed: true });
  });

  it('switching auto-renew OFF is always allowed (it only stops a future charge)', async () => {
    for (const path of ['/api/wallet/u1/hosting-plan/auto-renew', '/api/agentv3/resell/auto-renew']) {
      const r = await call('POST', path, { workspaceId: 'ws_12345678', ref: 'r1', autoRenew: false });
      expect(r.json?.code, path).not.toBe('RECHARGE_CLOSED');
    }
  });
});

describe('a payment already made still finishes — no user loses money', () => {
  const pending = (id: string) => store.set(`payment_transactions/${id}`, {
    userId: 'buyer', amountPaid: 102, balanceAdded: 100, platformFeeInr: 2, paymentStatus: 'PENDING', productType: 'wallet',
  });

  it('a signed gateway webhook for a paid order still credits the wallet', async () => {
    pending('ord_paid');
    const body = { type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: 'ord_paid' } } };
    const raw = JSON.stringify(body);
    const r = await fetch(`${base}/api/payment/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-cf-signature': crypto.createHmac('sha256', SECRET).update(raw).digest('base64') },
      body: raw,
    });
    expect(r.status).toBe(200);
    expect(store.get('payment_transactions/ord_paid')!.paymentStatus).toBe('SUCCESS');
    expect(store.get('user_token_wallets/buyer')).toBeDefined();
  });

  it.each([
    ['POST', '/api/payment/verify-payment', { orderId: 'ord_x' }],
    ['POST', '/api/payment/reconcile', {}],
    ['POST', '/api/payment/store/verify', { platform: 'google', productId: 'p', purchaseToken: 't' }],
    ['POST', '/api/payment/redeem-coupon', { code: 'GIFT-ABCD' }],
    ['GET', '/api/payment/verify-redirect?order_id=ord_x', undefined],
    ['POST', '/api/wallet/u1/hosting-addons/remove', { ref: 'r1' }],
    ['POST', '/api/agentv3/resell/server/stop', { workspaceId: 'ws_12345678', ref: 'r1' }],
    ['POST', '/api/agentv3/resell/database/stop', { workspaceId: 'ws_12345678', ref: 'r1' }],
    ['GET', '/api/wallet/u1', undefined],
  ] as const)('%s %s still reaches its own handler', async (method, path, body) => {
    const r = await call(method, path, body);
    expect(r.json?.code ?? null).not.toBe('RECHARGE_CLOSED');
    expect(r.text, 'the route exists and answered from its own handler').not.toMatch(/Cannot (GET|POST)/);
    expect(r.text).not.toContain(RECHARGE_CLOSED_NOTE);
  });
});

describe('RECHARGE_CLOSED=off restores every purchase route', () => {
  it.each(PURCHASES)('POST %s reaches its own handler again', async (path, body) => {
    process.env.RECHARGE_CLOSED = 'off';
    const r = await call('POST', path, body);
    expect(r.json?.code ?? null).not.toBe('RECHARGE_CLOSED');
    expect(r.text, 'the route exists and answered from its own handler').not.toMatch(/Cannot (GET|POST)/);
  });

  it('store/packs answers from its own handler again', async () => {
    process.env.RECHARGE_CLOSED = 'off';
    const r = await call('GET', '/api/payment/store/packs');
    expect(r.json?.rechargeClosed).toBeUndefined();
  });
});

describe('census: the gates are on the purchase routes, and only there', () => {
  const src = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
  const routes = (f: string) => [...src(f).matchAll(/app\.(get|post)\(\s*'([^']+)',\s*([^\n]*)/g)].map((m) => ({ path: m[2], rest: m[3] }));
  const GATED: Record<string, string[]> = {
    'src/server/routes/payment.ts': ['/api/payment/create-order', '/api/payment/store/packs'],
    'src/server/routes/wallet.ts': ['/api/wallet/:userId/hosting-plan/purchase', '/api/wallet/:userId/hosting-addons/purchase', '/api/wallet/:userId/hosting-plan/auto-renew'],
    'src/server/routes/resellHosting.ts': ['/api/agentv3/resell/server', '/api/agentv3/resell/database', '/api/agentv3/resell/database/dedicated', '/api/agentv3/resell/auto-renew'],
  };
  for (const [file, gated] of Object.entries(GATED)) {
    it(`${file}: the gate is the FIRST middleware on each purchase route, and absent from every other route`, () => {
      for (const r of routes(file)) {
        const first = r.rest.split(',')[0].trim();
        const isGate = /WhileRechargeClosed$/.test(first);
        expect(isGate, `${r.path}: ${first}`).toBe(gated.includes(r.path));
      }
      for (const p of gated) expect(routes(file).some((r) => r.path === p), p).toBe(true);
    });
  }

  it('the finishing routes (webhook, verify, reconcile, store/verify) carry no gate', () => {
    const pay = routes('src/server/routes/payment.ts');
    for (const p of ['/api/payment/webhook', '/api/payment/verify-payment', '/api/payment/reconcile', '/api/payment/verify-redirect', '/api/payment/store/verify']) {
      const r = pay.find((x) => x.path === p);
      expect(r, p).toBeDefined();
      expect(r!.rest, p).not.toMatch(/RechargeClosed/);
    }
  });
});

describe('the client reads the answer conservatively', () => {
  it('anything but an explicit closed:false counts as closed, so a failed check never shows a buy button', async () => {
    const { rechargeClosedFrom, isRechargeClosedRefusal, RECHARGE_CLOSED_NOTE: CLIENT_NOTE } = await import('../src/lib/rechargeClosed');
    expect(CLIENT_NOTE).toBe(RECHARGE_CLOSED_NOTE);
    expect(rechargeClosedFrom({ closed: false })).toBe(false);
    for (const b of [{ closed: true }, null, undefined, {}, 'x', { closed: 'false' }]) expect(rechargeClosedFrom(b)).toBe(true);
    expect(isRechargeClosedRefusal({ code: 'RECHARGE_CLOSED' })).toBe(true);
    expect(isRechargeClosedRefusal({ code: 'OTHER' })).toBe(false);
  });
});
