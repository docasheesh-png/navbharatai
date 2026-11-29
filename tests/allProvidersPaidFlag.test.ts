// Paid ordering for ALL_PROVIDERS is read the passGate way: free-listed or an active Pass. Synthetic ids only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ identity: vi.fn(), freeListed: vi.fn(), pass: vi.fn(), strict: vi.fn() }));
vi.mock('../src/server/lib/authMiddleware', () => ({ verifyFirebaseIdentity: m.identity }));
vi.mock('../src/server/professionals/professionalPaid', () => ({ isProfessionalFreeUser: m.freeListed }));
vi.mock('../src/server/professionals/ProfessionalPassStore', () => ({ professionalPassStore: { getStatus: m.pass } }));
vi.mock('../src/server/AI/inferencePolicy', () => ({ strictFreeRequired: m.strict }));
import { isPaidChatUser } from '../src/server/AI/AllProviders/paid';

const req = {} as any;
beforeEach(() => {
  vi.resetAllMocks();
  m.identity.mockResolvedValue({ uid: 'u1', email: null, emailVerified: false });
  m.freeListed.mockReturnValue(false);
  m.pass.mockResolvedValue({ active: false });
  m.strict.mockReturnValue(false);
});

describe('isPaidChatUser', () => {
  it('an active Pass holder is paid', async () => { m.pass.mockResolvedValue({ active: true }); expect(await isPaidChatUser(req, 'u1')).toBe(true); });
  it('a free-listed account is paid without reading the pass', async () => { m.freeListed.mockReturnValue(true); expect(await isPaidChatUser(req, 'u1')).toBe(true); expect(m.pass).not.toHaveBeenCalled(); });
  it('an ordinary signed-in user is free', async () => { expect(await isPaidChatUser(req, 'u1')).toBe(false); });
  it('a mismatched or missing identity is free', async () => {
    m.pass.mockResolvedValue({ active: true });
    m.identity.mockResolvedValue({ uid: 'someone-else', email: null, emailVerified: false });
    expect(await isPaidChatUser(req, 'u1')).toBe(false);
    m.identity.mockResolvedValue(null);
    expect(await isPaidChatUser(req, 'u1')).toBe(false);
  });
  it('a pass read failure is free (fail closed to the cheaper order)', async () => { m.pass.mockRejectedValue(new Error('down')); expect(await isPaidChatUser(req, 'u1')).toBe(false); });
  it('Strict-Free mode makes everyone free', async () => { m.strict.mockReturnValue(true); m.pass.mockResolvedValue({ active: true }); expect(await isPaidChatUser(req, 'u1')).toBe(false); });
});
