// ALL_PROVIDERS wiring into Chat (UniversalAIRouter) and Professional (professionalRouting). Synthetic keys, fake
// network, mocked existing chains: proves the order around the existing chain and that health turns are untouched.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ chain: vi.fn(), getRouter: vi.fn(), leader: vi.fn(), fallback: vi.fn() }));
vi.mock('../src/server/AI/FreeChain/runtime', () => ({ maybeFreeChain: mocks.chain }));
vi.mock('../src/server/AI/AIRouterManager', () => ({ AIRouterManager: { getRouter: mocks.getRouter } }));

import { UniversalAIRouter } from '../src/server/AI/UniversalAIRouter';
import { callProfessionalAIWithUsage } from '../src/server/lib/professionalRouting';
import type { FreeChainContext } from '../src/server/AI/FreeChain/rollout';
import { __setRungFetchForTests } from '../src/server/AI/AllProviders/transport';
import { __resetAllProvidersLedger } from '../src/server/AI/AllProviders/ledger';

const KEYS: Record<string, string> = { SURPLUS_API_KEY: 'test-surplus', XAI_API_KEY: 'test-xai', ANTHROPIC_API_KEY: 'test-anthropic', KIMI_API_KEY: 'test-kimi' };
const base: FreeChainContext = { uid: 'synthetic-user', conversationKey: 'synthetic-key', privateTurn: false, healthTurn: false, cacheEligible: false };
const hosts: string[] = [];

function sseAnswer(text: string, signal: AbortSignal, anthropic: boolean, delayMs = 0): Response {
  const enc = new TextEncoder();
  return new Response(new ReadableStream<Uint8Array>({
    async start(c) {
      signal.addEventListener('abort', () => { try { c.error(new DOMException('aborted', 'AbortError')); } catch { /* closed */ } }, { once: true });
      await new Promise((r) => setTimeout(r, delayMs));
      if (signal.aborted) return;
      const ev = anthropic ? { type: 'content_block_delta', delta: { type: 'text_delta', text } } : { choices: [{ delta: { content: text } }] };
      c.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`));
      c.close();
    },
  }), { status: 200 });
}

beforeEach(() => {
  vi.resetAllMocks();
  __resetAllProvidersLedger();
  hosts.length = 0;
  for (const [k, v] of Object.entries(KEYS)) vi.stubEnv(k, v);
  vi.stubEnv('STRICT_FREE_MODULES_ENABLED', 'off');
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  __setRungFetchForTests(async (url, init) => {
    const host = new URL(url).hostname; hosts.push(host);
    return sseAnswer(`answer from ${host}`, init.signal as AbortSignal, host === 'api.anthropic.com', host === 'api.anthropic.com' ? 40 : 1);
  });
  mocks.getRouter.mockImplementation((ns: string) => ns === 'professional-free'
    ? { routeRaced: mocks.leader }
    : { route: mocks.fallback });
  mocks.leader.mockResolvedValue({ response: { content: 'glm answer', provider: 'GLM', model: 'glm-flash', latencyMs: 1 }, telemetry: { success: true } });
  mocks.fallback.mockResolvedValue({ response: { content: 'vertex answer', provider: 'VERTEX', model: 'flash', latencyMs: 1 }, telemetry: { success: true } });
});
afterEach(() => { __setRungFetchForTests(null); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('Chat', () => {
  it('FREE: the existing chain answers first; no added rung is called', async () => {
    mocks.chain.mockResolvedValue({ ok: true, content: 'chain', provider: 'GROQ', model: 'm', latencyMs: 1 });
    const out = await new UniversalAIRouter().routeDetailed('hello', [], 'navbharat', undefined, 'sys', false, undefined, base);
    expect(out).toMatchObject({ ok: true, content: 'chain' });
    expect(hosts).toEqual([]);
  });

  it('FREE: when the chain is exhausted, cheap rungs answer and the busy notice is never shown', async () => {
    mocks.chain.mockImplementation(async ({ onChunk }: any) => { onChunk?.('busy', 'notice'); return { ok: false, content: 'busy', provider: 'NONE', model: '', latencyMs: 1, reason: 'all-failed' }; });
    const shown: Array<[string, string | undefined]> = [];
    const out = await new UniversalAIRouter().routeStream('hello', [], 'navbharat', 'sys', (t: string, s?: 'notice') => shown.push([t, s]), undefined, false, base);
    expect(out).toMatchObject({ ok: true, provider: 'ENGINE_SC' });
    expect(hosts[0]).toBe('api.surplusintelligence.ai');
    expect(shown.map(([, s]) => s)).not.toContain('notice');
    expect(shown.map(([t]) => t).join('')).toBe('answer from api.surplusintelligence.ai');
  });

  it('FREE: expensive models come only AFTER every cheap rung failed', async () => {
    mocks.chain.mockResolvedValue({ ok: false, content: 'busy', provider: 'NONE', model: '', latencyMs: 1, reason: 'all-failed' });
    __setRungFetchForTests(async (url, init) => {
      const host = new URL(url).hostname; hosts.push(host);
      if (host === 'api.surplusintelligence.ai' || host === 'api.moonshot.ai' && JSON.parse(String(init.body)).model === 'kimi-k2.7') return new Response('down', { status: 503 });
      return sseAnswer(`answer from ${host}`, init.signal as AbortSignal, host === 'api.anthropic.com');
    });
    const out = await new UniversalAIRouter().routeDetailed('hello', [], 'navbharat', undefined, 'sys', false, undefined, base);
    expect(hosts).toEqual(['api.surplusintelligence.ai', 'api.moonshot.ai', 'api.moonshot.ai']);
    expect(out).toMatchObject({ ok: true, provider: 'KIMI', model: 'kimi-k3' });
  });

  it('PAID: the race answers BEFORE the existing chain; the slower lane is aborted', async () => {
    mocks.chain.mockResolvedValue({ ok: true, content: 'chain', provider: 'GROQ', model: 'm', latencyMs: 1 });
    const out = await new UniversalAIRouter().routeStream('hello', [], 'navbharat', 'sys', () => undefined, undefined, false, { ...base, paidUser: true });
    expect(out).toMatchObject({ ok: true, provider: 'GROK', raced: true });
    expect(mocks.chain).not.toHaveBeenCalled();
    expect(hosts.sort()).toEqual(['api.anthropic.com', 'api.x.ai']);
  });

  it('PAID_RACE=off: expensive models one by one, still before the chain', async () => {
    vi.stubEnv('PAID_RACE', 'off');
    const out = await new UniversalAIRouter().routeDetailed('hello', [], 'navbharat', undefined, 'sys', false, undefined, { ...base, paidUser: true });
    expect(out).toMatchObject({ ok: true, provider: 'CLAUDE' });
    expect(hosts).toEqual(['api.anthropic.com']);
    expect(mocks.chain).not.toHaveBeenCalled();
  });

  it('HEALTH turn: exactly today\'s path — FreeChain\'s notice goes straight through, no added rung, even for a paid user', async () => {
    mocks.chain.mockImplementation(async ({ onChunk }: any) => { onChunk?.('busy', 'notice'); return { ok: false, content: 'busy', provider: 'NONE', model: '', latencyMs: 1, reason: 'all-failed' }; });
    const onChunk = vi.fn();
    const out = await new UniversalAIRouter().routeStream('symptom question', [], 'navbharat', 'sys', onChunk, undefined, false, { ...base, healthTurn: true, paidUser: true });
    expect(out).toMatchObject({ ok: false, reason: 'all-failed' });
    expect(onChunk).toHaveBeenCalledWith('busy', 'notice');
    expect(hosts).toEqual([]);
  });

  it('PRIVATE turn (profile/memory): FreeChain\'s paid-rung exclusion holds — no added rung, no race, even for a paid user', async () => {
    mocks.chain.mockImplementation(async ({ onChunk }: any) => { onChunk?.('busy', 'notice'); return { ok: false, content: 'busy', provider: 'NONE', model: '', latencyMs: 1, reason: 'all-failed' }; });
    const onChunk = vi.fn();
    const out = await new UniversalAIRouter().routeStream('remember my name?', [], 'navbharat', 'sys', onChunk, undefined, false, { ...base, privateTurn: true, paidUser: true });
    expect(out).toMatchObject({ ok: false, reason: 'all-failed' });
    expect(onChunk).toHaveBeenCalledWith('busy', 'notice');
    const routed = await new UniversalAIRouter().routeDetailed('remember my name?', [], 'navbharat', undefined, 'sys', false, undefined, { ...base, privateTurn: true });
    expect(routed.ok).toBe(false);
    expect(hosts).toEqual([]);
  });

  it('ALL_PROVIDERS_CHAT=off: exactly today\'s path', async () => {
    vi.stubEnv('ALL_PROVIDERS_CHAT', 'off');
    mocks.chain.mockImplementation(async ({ onChunk }: any) => { onChunk?.('busy', 'notice'); return { ok: false, content: 'busy', provider: 'NONE', model: '', latencyMs: 1, reason: 'all-failed' }; });
    const onChunk = vi.fn();
    await new UniversalAIRouter().routeStream('hello', [], 'navbharat', 'sys', onChunk, undefined, false, { ...base, paidUser: true });
    expect(onChunk).toHaveBeenCalledWith('busy', 'notice');
    expect(hosts).toEqual([]);
  });
});

describe('Professional', () => {
  it('callers that do not opt in (Other-AI tools, developer API, Doctor AI) keep the existing chain only', async () => {
    const out = await callProfessionalAIWithUsage('sys', 'q', 'paid');
    expect(out.content).toBe('glm answer');
    expect(hosts).toEqual([]);
  });

  it('PAID: the race answers before the GLM leader', async () => {
    const out = await callProfessionalAIWithUsage('sys', 'q', 'paid', { allProviders: { paid: true, health: false } });
    expect(out.spend.provider).toBe('GROK');
    expect(mocks.leader).not.toHaveBeenCalled();
  });

  it('FREE: GLM then Vertex first; added rungs only when both fail, expensive last', async () => {
    mocks.leader.mockResolvedValue({ response: { content: '', provider: 'GLM', model: 'x', latencyMs: 1 }, telemetry: { success: false } });
    mocks.fallback.mockResolvedValue({ response: { content: '', provider: 'VERTEX', model: 'x', latencyMs: 1 }, telemetry: { success: false } });
    const out = await callProfessionalAIWithUsage('sys', 'q', 'free', { allProviders: { paid: false, health: false } });
    expect(mocks.leader).toHaveBeenCalled();
    expect(mocks.fallback).toHaveBeenCalled();
    expect(out.spend.provider).toBe('ENGINE_SC');
    expect(out.content).toBe('answer from api.surplusintelligence.ai');
  });

  it('PRIVATE turn (memory/profile in the prompt): no reseller or expensive rung, even for a paid user', async () => {
    mocks.leader.mockResolvedValue({ response: { content: '', provider: 'GLM', model: 'x', latencyMs: 1 }, telemetry: { success: false } });
    mocks.fallback.mockResolvedValue({ response: { content: '', provider: 'VERTEX', model: 'x', latencyMs: 1 }, telemetry: { success: false } });
    await expect(callProfessionalAIWithUsage('sys', 'q', 'paid', { allProviders: { paid: true, health: false, private: true } })).rejects.toThrow('All AI providers failed.');
    expect(mocks.leader).toHaveBeenCalled();
    expect(hosts).toEqual([]);
  });

  it('HEALTH turn: existing chain only, even for a paid user', async () => {
    mocks.leader.mockResolvedValue({ response: { content: '', provider: 'GLM', model: 'x', latencyMs: 1 }, telemetry: { success: false } });
    mocks.fallback.mockResolvedValue({ response: { content: '', provider: 'VERTEX', model: 'x', latencyMs: 1 }, telemetry: { success: false } });
    await expect(callProfessionalAIWithUsage('sys', 'q', 'paid', { allProviders: { paid: true, health: true } })).rejects.toThrow('All AI providers failed.');
    expect(hosts).toEqual([]);
  });
});
