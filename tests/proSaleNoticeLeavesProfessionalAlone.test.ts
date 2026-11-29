/**
 * PRO CLOSED FOR SALE, CHAT AND PROFESSIONAL OPEN (owner 2026-11-29). With the sale notice ON (its
 * default), a Professional answer is still the Professional's own answer — the notice never appears and
 * the turn is handled exactly as before. Mocks mirror tests/professionalsRoute.test.ts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureRoutes, mockReq, mockRes } from './helpers/routeTestUtils';

const runChatMock = vi.fn();
vi.mock('../src/server/professionals/engine', () => ({
  runProfessionalChatWithUsage: (...args: unknown[]) => runChatMock(...args),
}));
vi.mock('../src/server/lib/aiTurnCharge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/server/lib/aiTurnCharge')>()),
  chargeForAiTurn: vi.fn().mockResolvedValue({ charge: false, reason: 'disabled', billedInr: 0, debited: false, tokensDebited: 0 }),
}));
const verifyIdentityMock = vi.fn();
vi.mock('../src/server/lib/authMiddleware', () => ({
  buildRateLimiter: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  enforceNotBanned: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  verifyFirebaseIdentity: (...args: unknown[]) => verifyIdentityMock(...args),
  verifyFirebaseToken: async (...args: unknown[]) => (await verifyIdentityMock(...args))?.uid ?? null,
}));
vi.mock('../src/server/lib/attachmentText', () => ({ buildDocumentContext: vi.fn().mockResolvedValue(''), isVisionAttachment: () => false }));
vi.mock('../src/server/lib/visionDescribe', () => ({ describeVisionAttachments: vi.fn().mockResolvedValue('') }));

vi.mock('../src/server/lib/freeAnswerQuota', () => ({
  withFreeAnswerQuota: async (_req: unknown, _res: unknown, run: () => Promise<unknown>) => run(),
  markFreeAnswer: () => {}, markFreeAnswerProviderFailure: () => {}, assertFreeAnswerActive: () => {}, freeAnswerSignal: () => undefined,
}));

import { registerProfessionalsRoutes } from '../src/server/routes/professionals';
import { PRO_SALE_NOTICE_TEXT } from '../src/server/AgentV3/proSaleNotice';

const saved = process.env.PRO_SALE_NOTICE;
afterEach(() => { if (saved === undefined) delete process.env.PRO_SALE_NOTICE; else process.env.PRO_SALE_NOTICE = saved; });

describe('Professional chat with the Pro sale notice ON and OFF', () => {
  it.each([[undefined], ['on'], ['off']])('PRO_SALE_NOTICE=%s → the Professional answers, never the notice', async (flag) => {
    if (flag === undefined) delete process.env.PRO_SALE_NOTICE; else process.env.PRO_SALE_NOTICE = flag;
    runChatMock.mockReset().mockResolvedValue({ reply: 'teacher reply', spend: {} });
    verifyIdentityMock.mockReset().mockResolvedValue({ uid: 'uid-verified', email: null });
    const handler = captureRoutes(registerProfessionalsRoutes as never).get('POST /api/professional/:id/chat')!;
    const res = mockRes();
    await handler(mockReq({ params: { id: 'teacher_ai' }, body: { message: 'hello' } }), res);
    expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
    expect(runChatMock).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(res.body ?? res.sent ?? '')).toContain('teacher reply');
    expect(JSON.stringify(res.body ?? res.sent ?? '')).not.toContain(PRO_SALE_NOTICE_TEXT.slice(0, 30));
  });
});
