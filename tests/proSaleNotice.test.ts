/**
 * NAVBHARATAI PRO IS CLOSED FOR SALE (owner 2026-11-29). Every Pro build request answers with one fixed
 * notice and builds nothing; Chat and Professional are untouched; PRO_SALE_NOTICE=off restores Pro.
 *
 * The Pro route is exercised through a REAL express app with the REAL middleware chain, because the gate
 * is a middleware and the route test harness (captureRoutes) keeps only the last handler. Every way to
 * spend is replaced by a spy that fails loudly: the model router, the build actuator (sandbox), the
 * agent loop, the model client and the wallet debit.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { captureRoutes, mockReq, mockRes } from './helpers/routeTestUtils';

const spend = vi.hoisted(() => ({ router: 0, actuator: 0, runner: 0, claude: 0, debit: 0 }));

vi.mock('../src/server/AI/AIRouterManager', () => ({
  AIRouterManager: { getRouter: vi.fn(() => { spend.router++; throw new Error('model router reached'); }) },
}));
vi.mock('../src/server/routes/actuatorFactory', () => ({
  buildActuator: vi.fn(() => { spend.actuator++; throw new Error('sandbox reached'); }),
}));
vi.mock('../src/server/lib/walletDebit', async (orig) => ({
  ...(await orig<typeof import('../src/server/lib/walletDebit')>()),
  debitWalletForBuild: vi.fn(async () => { spend.debit++; throw new Error('wallet debited'); }),
}));
vi.mock('../src/server/AgentV3', async (orig) => {
  const real = await orig<typeof import('../src/server/AgentV3')>();
  class NoRunner { constructor() { spend.runner++; throw new Error('agent loop reached'); } }
  class NoClaude { constructor() { spend.claude++; throw new Error('model client reached'); } }
  return { ...real, AgentRunner: NoRunner, ClaudeClient: NoClaude };
});

import {
  PRO_SALE_NOTICE_TEXT, PRO_SALE_NOTICE_CODE, proSaleNoticeEnabled, proSaleNoticeEvents, applySaleNoticeStatus,
  proSaleNoticeChatGate, proSaleNoticeFeaturePlanGate, proSaleNoticeAutoRepairGate, proSaleNoticeScreenshotGate,
  proSaleNoticeStatusOverlay,
} from '../src/server/AgentV3/proSaleNotice';

const OWNER_TEXT = "NavBharatAI is temporarily out of service.\n\nNavBharatAI is currently for sale. If you're interested in acquiring the platform, please contact us at info@navbharatai.com";
const saved = process.env.PRO_SALE_NOTICE;
afterEach(() => { if (saved === undefined) delete process.env.PRO_SALE_NOTICE; else process.env.PRO_SALE_NOTICE = saved; });
const noSpend = () => expect(spend).toEqual({ router: 0, actuator: 0, runner: 0, claude: 0, debit: 0 });

describe('the notice and the switch', () => {
  it('is the exact text the owner asked for', () => {
    expect(PRO_SALE_NOTICE_TEXT).toBe(OWNER_TEXT);
  });
  it('defaults ON with no configuration; only an explicit off word turns it off', () => {
    expect(proSaleNoticeEnabled({})).toBe(true);
    for (const on of ['', 'on', '1', 'true', 'yes', 'ON', ' anything ']) expect(proSaleNoticeEnabled({ PRO_SALE_NOTICE: on }), on).toBe(true);
    for (const off of ['off', 'OFF', ' off ', '0', 'false', 'no']) expect(proSaleNoticeEnabled({ PRO_SALE_NOTICE: off }), off).toBe(false);
  });
  it('is sent as a finished plain reply: narration, done, then the one terminal result with nothing run or billed', () => {
    const [narration, done, result] = proSaleNoticeEvents(5);
    expect(narration).toEqual({ type: 'narration', agent: 'architect', text: OWNER_TEXT, ts: 5 });
    expect(done).toMatchObject({ type: 'done', ok: true, summary: OWNER_TEXT });
    expect(result).toEqual({ type: 'result', ok: true, summary: OWNER_TEXT, steps: 0, billedUsd: 0, billedInr: 0, code: PRO_SALE_NOTICE_CODE });
  });
  it('shows the NavBharatAI brand only — no vendor or model name', () => {
    expect(OWNER_TEXT).not.toMatch(/claude|anthropic|openai|gpt|gemini|grok|glm|kimi|surplus|router one/i);
  });
});

describe('the status answer opens Pro for every plan with nothing locked or billed', () => {
  const body = { enabled: false, billed: true, powerUnlocked: false, buildRunning: false };
  it('ON: enabled, not billed, unlocked, and says so', () => {
    expect(applySaleNoticeStatus(body, {})).toEqual({ enabled: true, billed: false, powerUnlocked: true, buildRunning: false, saleNotice: true });
  });
  it('OFF: the route\'s own answer, untouched', () => {
    expect(applySaleNoticeStatus(body, { PRO_SALE_NOTICE: 'off' })).toBe(body);
  });
  it('the overlay rewrites the route\'s JSON only while ON', () => {
    for (const [flag, want] of [[undefined, true], ['off', false]] as const) {
      if (flag === undefined) delete process.env.PRO_SALE_NOTICE; else process.env.PRO_SALE_NOTICE = flag;
      const res = mockRes();
      let nexted = false;
      proSaleNoticeStatusOverlay(mockReq({}) as never, res as never, () => { nexted = true; });
      res.json({ enabled: false, billed: true, powerUnlocked: false });
      expect(nexted).toBe(true);
      expect(res.body.saleNotice === true).toBe(want);
      expect(res.body.billed).toBe(!want);
    }
  });
});

describe('each gate answers while ON and passes through while OFF', () => {
  const gates = [
    ['feature-plan', proSaleNoticeFeaturePlanGate, (b: any) => expect(b).toEqual({ show: false, named: [], suggested: [], domain: 'general' })],
    ['auto-repair', proSaleNoticeAutoRepairGate, (b: any) => expect(b).toMatchObject({ ok: true, run: false, code: PRO_SALE_NOTICE_CODE })],
    ['screenshot', proSaleNoticeScreenshotGate, (b: any) => { expect(b).toMatchObject({ code: PRO_SALE_NOTICE_CODE, notice: OWNER_TEXT }); expect(b.prompt).toBeUndefined(); }],
  ] as const;
  it.each(gates)('%s', (_name, gate, check) => {
    delete process.env.PRO_SALE_NOTICE;
    const on = mockRes();
    let nexted = false;
    gate(mockReq({ body: {} }) as never, on as never, () => { nexted = true; });
    expect(nexted).toBe(false);
    check(on.body);
    process.env.PRO_SALE_NOTICE = 'off';
    const off = mockRes();
    gate(mockReq({ body: {} }) as never, off as never, () => { nexted = true; });
    expect(nexted).toBe(true);
    expect(off.body).toBeUndefined();
  });
  it('chat gate: OFF calls next and writes nothing', () => {
    process.env.PRO_SALE_NOTICE = 'off';
    const res = mockRes();
    let nexted = false;
    proSaleNoticeChatGate(mockReq({ body: {} }) as never, res as never, () => { nexted = true; });
    expect(nexted).toBe(true);
    expect(res.ended).toBe(false);
  });
});

describe('the real Pro routes, real middleware chain', () => {
  let server: Server;
  let base = '';
  const envKeys = ['AGENTV3_ENABLED', 'AGENTV3_ALLOWLIST', 'ANTHROPIC_API_KEY'] as const;
  const envSaved: Record<string, string | undefined> = {};
  beforeAll(async () => {
    for (const k of envKeys) envSaved[k] = process.env[k];
    const { registerAgentV3Routes } = await import('../src/server/routes/agentv3');
    const app = express();
    app.use(express.json({ limit: '1mb' }));
    registerAgentV3Routes(app);
    server = await new Promise<Server>((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }, 60_000);
  afterAll(async () => {
    for (const k of envKeys) { if (envSaved[k] === undefined) delete process.env[k]; else process.env[k] = envSaved[k]; }
    await new Promise<void>((resolve) => server?.close(() => resolve()));
  });
  const post = (path: string, body: unknown) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const lines = async (res: Response) => (await res.text()).split('\n').filter(Boolean).map((l) => JSON.parse(l));

  // Every kind of Pro turn reaches the builder through this one route: a new app, a follow-up, a retry or
  // resume, a template or starter chip, a Plan/Advise role chat, a queued step, an attachment, an import.
  const turns: Array<[string, Record<string, unknown>]> = [
    ['new app (signed in, free plan)', { prompt: 'make a todo app', userId: 'free-user', sessionId: 'sess-new-0001' }],
    ['follow-up on an existing project', { prompt: 'add a dark mode', userId: 'paid-user', sessionId: 'sess-old-0002', framework: 'react', frameworkExplicit: true }],
    ['retry / resume with a request id', { prompt: 'continue', userId: 'paid-user', sessionId: 'sess-old-0002', requestId: 'req-retry-0003' }],
    ['template / starter chip', { prompt: 'Build a cricket game', userId: 'free-user', sessionId: 'sess-tpl-0004', confirmedFeatures: { include: ['score'], exclude: [] } }],
    ['Plan role chat', { prompt: 'plan my app', userId: 'free-user', sessionId: 'sess-plan-0005', chatRole: 'planner' }],
    ['queued step', { prompt: 'step 2', userId: 'free-user', sessionId: 'sess-q-0006', queueItemId: 'item-1', queueClaimToken: 'claim-1', queueContinuationProtocol: 1, queueContinuationNonce: 'nonce-1' }],
    ['highest power tier', { prompt: 'make a shop', userId: 'free-user', onlyOpus: true, powerLevel: 'max' }],
    ['attachment + import', { prompt: 'use this', userId: 'free-user', attachments: [{ name: 'a.txt', type: 'text/plain', base64: 'aGk=' }], importUrl: 'https://example.com/repo' }],
    ['signed out', { prompt: 'make a todo app' }],
  ];

  it.each(turns)('ON (default): %s → the notice as a finished reply; nothing built, called or charged', async (_name, body) => {
    delete process.env.PRO_SALE_NOTICE;
    process.env.AGENTV3_ENABLED = 'false'; // even with the engine OFF for this account, the notice — not a 404
    const res = await post('/api/agentv3/chat', body);
    expect(res.status).toBe(200);
    const events = await lines(res);
    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({ type: 'narration', text: OWNER_TEXT });
    expect(events.at(-1)).toMatchObject({ type: 'result', ok: true, steps: 0, billedUsd: 0, billedInr: 0, code: PRO_SALE_NOTICE_CODE });
    expect(events.some((e) => e.type === 'error')).toBe(false);
    noSpend();
  });

  it('ON: the feature card, the automatic repair and the queue hand out nothing', async () => {
    delete process.env.PRO_SALE_NOTICE;
    expect(await (await post('/api/agentv3/feature-plan', { prompt: 'make a todo app with login' })).json()).toMatchObject({ show: false });
    expect(await (await post('/api/agentv3/preview-error/auto-repair', { workspaceId: 'agentv3-anon-x', message: 'boom' })).json()).toMatchObject({ run: false, code: PRO_SALE_NOTICE_CODE });
    // An anon caller is not the owner of a named account's workspace → refused before any read.
    expect((await post('/api/agentv3/queue/next', { workspaceId: 'agentv3-someone-else' })).status).toBe(403);
    noSpend();
  });

  it('OFF: the request goes past the gate to the normal route again (engine off here → its own honest 404)', async () => {
    process.env.PRO_SALE_NOTICE = 'off';
    process.env.AGENTV3_ENABLED = 'false';
    const res = await post('/api/agentv3/chat', { prompt: 'make a todo app', userId: 'free-user' });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain('for sale');
    const plan = await (await post('/api/agentv3/feature-plan', { prompt: 'make a todo app with login and payments' })).json();
    expect(plan.code).toBeUndefined();
    noSpend();
  });
});

// ── Chat and Professional stay exactly as they are ───────────────────────────────────────────────────
const ROOT = join(__dirname, '..');
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

describe('Chat and Professional are not touched', () => {
  it('only the Pro builder route and the screenshot-to-build tool use the gate', () => {
    const users = [join(ROOT, 'server.ts'), ...walk(join(ROOT, 'src/server'))]
      .filter((f) => !f.endsWith('proSaleNotice.ts') && /proSaleNotice/.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(ROOT.length + 1).split('\\').join('/')).sort();
    expect(users).toEqual(['src/server/routes/agentv3.ts', 'src/server/routes/screenshotToPrompt.ts']);
  });

  it('the gated routes are exactly the Pro build entries', () => {
    const src = readFileSync(join(ROOT, 'src/server/routes/agentv3.ts'), 'utf8');
    const gated = [...src.matchAll(/app\.(get|post)\('([^']+)',\s*(proSaleNotice\w+|queueNextUnderSaleNotice)\b/g)].map((m) => `${m[1].toUpperCase()} ${m[2]}`).sort();
    expect(gated).toEqual([
      'GET /api/agentv3/status',
      'POST /api/agentv3/chat',
      'POST /api/agentv3/feature-plan',
      'POST /api/agentv3/preview-error/auto-repair',
      'POST /api/agentv3/queue/next',
    ]);
  });

  it('no Chat or Professional route carries a sale-notice gate in its middleware chain', async () => {
    const gates = new Set<unknown>([proSaleNoticeChatGate, proSaleNoticeFeaturePlanGate, proSaleNoticeAutoRepairGate, proSaleNoticeScreenshotGate, proSaleNoticeStatusOverlay]);
    const chains = new Map<string, unknown[]>();
    const rec = (m: string) => (path: string, ...h: unknown[]) => { chains.set(`${m} ${path}`, h); };
    const app = { get: rec('GET'), post: rec('POST'), put: rec('PUT'), delete: rec('DELETE'), patch: rec('PATCH'), all: rec('ALL'), options: rec('OPTIONS'), use: () => {} };
    const { registerChatRoutes } = await import('../src/server/routes/chat');
    const { registerProfessionalsRoutes } = await import('../src/server/routes/professionals');
    (registerChatRoutes as (a: unknown, b: unknown) => void)(app, () => {});
    (registerProfessionalsRoutes as (a: unknown) => void)(app);
    for (const route of ['POST /api/chat/navbharat', 'POST /api/chat/navbharatai', 'POST /api/professional/:id/chat', 'POST /api/professional/:id/exam']) {
      expect(chains.has(route), route).toBe(true);
    }
    for (const [route, handlers] of chains) {
      expect(handlers.some((h) => gates.has(h)), route).toBe(false);
    }
  }, 60_000);

  it('Chat and Professional sources never read the switch', () => {
    for (const f of ['src/server/routes/chat.ts', 'src/server/routes/professionals.ts']) {
      expect(readFileSync(join(ROOT, f), 'utf8'), f).not.toMatch(/PRO_SALE_NOTICE|proSaleNotice/);
    }
  });
});
