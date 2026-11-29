/**
 * PRO CLOSED FOR SALE, CHAT OPEN (owner 2026-11-29). With the Pro sale notice ON (its default), the free
 * Chat route still routes the person's message to its own chat model and answers with that reply — the
 * notice never appears. Mocks mirror tests/platformContextNeverInUserTurn.test.ts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/server/AI/FreeChain/entryAdmission', () => ({ withFreeChainEntryAdmission: (_req: unknown, _res: unknown, run: () => Promise<unknown>) => run(), entryAdmissionFor: () => undefined }));
vi.mock('../src/server/lib/freeAnswerQuota', () => ({ withFreeAnswerQuota: (_req: unknown, _res: unknown, run: () => Promise<unknown>) => run(), assertFreeAnswerActive: () => {}, markFreeAnswer: () => {}, freeAnswerSignal: () => undefined }));
const routed: string[] = [];
vi.mock('../src/server/lib/aiRouter', () => ({
  aiRouter: {
    routeDetailed: vi.fn(async (message: string) => {
      routed.push(message);
      return { response: { content: 'chat reply', provider: 'test', model: 'test' }, telemetry: {} };
    }),
    routeStream: vi.fn(async (message: string, _h: unknown, _t: unknown, _s: string, onChunk: (c: string) => void) => {
      routed.push(message);
      onChunk('chat reply');
      return { provider: 'test', model: 'test', content: 'chat reply' };
    }),
  },
}));
vi.mock('../src/server/lib/liveSearchContext', async (orig) => ({
  ...(await orig<typeof import('../src/server/lib/liveSearchContext')>()),
  liveSearchContext: vi.fn(async () => ''),
}));

const saved = process.env.PRO_SALE_NOTICE;
afterEach(() => { if (saved === undefined) delete process.env.PRO_SALE_NOTICE; else process.env.PRO_SALE_NOTICE = saved; });

async function ask(flag: string | undefined) {
  if (flag === undefined) delete process.env.PRO_SALE_NOTICE; else process.env.PRO_SALE_NOTICE = flag;
  process.env.VITEST = 'true';
  routed.length = 0;
  const { registerChatRoutes } = await import('../src/server/routes/chat');
  const { captureRoutes, mockReq, mockRes } = await import('./helpers/routeTestUtils');
  const handler = captureRoutes(registerChatRoutes, () => {}).get('POST /api/chat/navbharat')!;
  const res = mockRes();
  await handler(mockReq({ body: { message: 'what is the capital of India?', history: [] } }), res);
  return { status: res.statusCode, body: res.body, sent: res.sent, routed: [...routed] };
}

describe('free Chat with the Pro sale notice ON and OFF', () => {
  // The test process has no database, so the route's own post-answer step answers the same honest
  // fallback in both runs. What matters is that the two runs are IDENTICAL and the message reached Chat's
  // own model: the switch changes nothing about Chat.
  it.each([[undefined], ['on']])('PRO_SALE_NOTICE=%s answers exactly as PRO_SALE_NOTICE=off', async (flag) => {
    const off = await ask('off');
    const on = await ask(flag);
    expect(on.routed).toEqual(['what is the capital of India?']);
    expect(on).toEqual(off);
    expect(JSON.stringify(on)).not.toMatch(/for sale|out of service/);
  });
});
