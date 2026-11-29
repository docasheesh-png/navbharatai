// ALL_PROVIDERS: a Professional turn that carries the user's saved profile or memory is PRIVATE, and keeps the
// same exclusion FreeChain applies to its paid rungs (no reseller / expensive added rung). Engine wiring only;
// the model call is mocked, no network.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const call = vi.hoisted(() => vi.fn());
vi.mock('../src/server/lib/professionalRouting', () => ({ callProfessionalAIWithUsage: call }));
vi.mock('../src/server/professionals/ClientProfileStore', () => ({
  clientProfileStore: { load: vi.fn().mockResolvedValue(null), save: vi.fn().mockResolvedValue(undefined) },
}));

import { runProfessionalChatWithUsage } from '../src/server/professionals/engine';
import type { ProfessionalConfig } from '../src/server/professionals/types';

const TEACHER: ProfessionalConfig = {
  id: 'teacher_ai', name: 'Teacher AI', systemPrompt: 'You are Teacher AI.',
  memory: { subject: 'student', intake: 'Learn their name.', fields: [{ key: 'name', label: 'Name' }] },
};
const PLAIN: ProfessionalConfig = { id: 'plain_ai', name: 'Plain AI', systemPrompt: 'You are Plain AI.' };

const optsOf = () => call.mock.calls[0][3] as { allProviders?: { paid: boolean; health: boolean; private?: boolean } };

describe('professional engine — private turns for ALL_PROVIDERS', () => {
  beforeEach(() => { call.mockReset().mockResolvedValue({ content: 'ok', spend: {} }); });

  it('a memory-on professional for a signed-in user is a private turn', async () => {
    await runProfessionalChatWithUsage(TEACHER, 'explain fractions', [], 'uid-1', 'paid', { allProvidersPaid: true });
    expect(optsOf().allProviders).toMatchObject({ paid: true, health: false, private: true });
  });

  it('an anonymous user on a memory-on professional, or a memory-off professional, is not private', async () => {
    await runProfessionalChatWithUsage(TEACHER, 'explain fractions', [], undefined, 'paid', { allProvidersPaid: true });
    expect(optsOf().allProviders).toMatchObject({ private: false });
    call.mockClear();
    await runProfessionalChatWithUsage(PLAIN, 'explain fractions', [], 'uid-1', 'paid', { allProvidersPaid: true });
    expect(optsOf().allProviders).toMatchObject({ private: false });
  });
});
