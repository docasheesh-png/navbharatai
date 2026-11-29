// ALL_PROVIDERS (owner 2026-11-29, t407u/t408u): every allowed provider in Chat + Professional, expensive models
// LAST for free users (owner override of the free-tier ceiling) and FIRST + raced for paid users.
// All keys below are synthetic placeholders; the network is a fake. No real provider is ever called.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { planExtraRungs, raceRungs, runFront, runRungsInOrder, NoticeGate, type ExtraTurn } from '../src/server/AI/AllProviders/chain';
import { ALL_PROVIDERS_BLOCKED, paidRaceWidth } from '../src/server/AI/AllProviders/config';
import { BrandSafeStream, IDENTITY_GUARD, scrubSelfIdentification, withIdentity } from '../src/server/AI/AllProviders/identity';
import { __resetAllProvidersLedger } from '../src/server/AI/AllProviders/ledger';
import { rungsFor, EXPENSIVE_FREE_ORDER, EXPENSIVE_PAID_ORDER, CHEAP_ORDER } from '../src/server/AI/AllProviders/rungs';
import { __setRungFetchForTests } from '../src/server/AI/AllProviders/transport';
import { isHealthProfessionalTurn } from '../src/server/AI/AllProviders/health';
import { CREATOR_IDENTITY } from '../src/server/lib/prompts';
import { runWithInferenceScope } from '../src/server/AI/inferencePolicy';

const KEYS: Record<string, string> = {
  SURPLUS_API_KEY: 'test-surplus', ROUTER_ONE_API_KEY: 'test-r1', ROUTER_ONE_CHAT_MODEL: 'deepseek-v4.1-flash',
  NEMOTRON_API_KEY: 'test-nemo', MOYI_API_KEY: 'test-moyi', MOYI_CHAT_MODEL: 'deepseek-v4.1-flash', KIMI_API_KEY: 'test-kimi',
  BEDROCK_API_KEY: 'test-bedrock', XAI_API_KEY: 'test-xai', ANTHROPIC_API_KEY: 'test-anthropic',
  // Blocked providers configured on purpose: none of them may ever become a rung.
  FREE_CHAIN_NVIDIA_API_KEY: 'test-nv', FREE_CHAIN_MODELSCOPE_API_KEY: 'test-ms', FREE_CHAIN_LLM7_API_KEY: 'test-l7',
  FREE_CHAIN_REQUESTY_API_KEY: 'test-rq', FREE_CHAIN_BLUESMINDS_API_KEY: 'test-bm', MIRAPI_API_KEY: 'test-mir', DISCOUNTEDTOKENS_API_KEY: 'test-dt',
};
const env = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => ({ ...KEYS, ...extra });
const ids = (rungs: { id: string }[]) => rungs.map((r) => r.id);

// ── fake network ───────────────────────────────────────────────────────────────────────────────────
interface Script { chunks: string[]; delayMs?: number; status?: number; anthropic?: boolean; reasoningOnly?: boolean }
const calls: { url: string; body: any; signal: AbortSignal }[] = [];
function sse(script: Script, signal: AbortSignal): Response {
  if (script.status && script.status !== 200) return new Response('no', { status: script.status });
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const fail = () => { try { controller.error(new DOMException('aborted', 'AbortError')); } catch { /* closed */ } };
      if (signal.aborted) return fail();
      signal.addEventListener('abort', fail, { once: true });
      for (const chunk of script.chunks) {
        await new Promise((r) => setTimeout(r, script.delayMs ?? 0));
        if (signal.aborted) return;
        const event = script.anthropic
          ? { type: 'content_block_delta', delta: { type: 'text_delta', text: chunk } }
          : script.reasoningOnly ? { choices: [{ delta: { reasoning_content: chunk } }] } : { choices: [{ delta: { content: chunk } }] };
        controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`));
      }
      if (!script.anthropic) controller.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 5 } })}\n\ndata: [DONE]\n\n`));
      signal.removeEventListener('abort', fail);
      controller.close();
    },
  });
  return new Response(stream, { status: 200 });
}
function network(byHost: (url: string, body: any) => Script) {
  __setRungFetchForTests(async (url, init) => {
    const body = JSON.parse(String(init.body));
    const signal = init.signal as AbortSignal;
    calls.push({ url, body, signal });
    return sse(byHost(url, body), signal);
  });
}

beforeEach(() => { calls.length = 0; __resetAllProvidersLedger(); });
afterEach(() => { __setRungFetchForTests(null); vi.unstubAllEnvs(); });

describe('chain order', () => {
  it('FREE user: no race, cheap rungs first, expensive models at the very END (owner override)', () => {
    const plan = planExtraRungs({ surface: 'chat', paid: false, health: false }, env())!;
    expect(plan.race).toEqual([]);
    expect(plan.before).toEqual([]);
    expect(ids(plan.after)).toEqual([...CHEAP_ORDER, ...EXPENSIVE_FREE_ORDER]);
    const firstExpensive = plan.after.findIndex((r) => r.cost === 'expensive');
    expect(plan.after.slice(firstExpensive).every((r) => r.cost === 'expensive')).toBe(true);
  });

  it('PAID user: expensive models FIRST — the top two race, the rest follow, cheap rungs after the existing chain', () => {
    const plan = planExtraRungs({ surface: 'chat', paid: true, health: false }, env())!;
    expect(ids(plan.race)).toEqual(['sonnet', 'grok']);
    expect(ids(plan.before)).toEqual(['kimik3', 'opus']);
    expect(ids(plan.after)).toEqual([...CHEAP_ORDER]);
    expect(EXPENSIVE_PAID_ORDER.slice(0, 2)).toEqual(['sonnet', 'grok']);
  });

  it('race width is configurable and bounded to 2…3', () => {
    expect(ids(planExtraRungs({ surface: 'chat', paid: true, health: false }, env({ PAID_RACE_WIDTH: '3' }))!.race)).toEqual(['sonnet', 'grok', 'kimik3']);
    expect(paidRaceWidth({ PAID_RACE_WIDTH: '9' })).toBe(3);
    expect(paidRaceWidth({ PAID_RACE_WIDTH: '1' })).toBe(2);
    expect(paidRaceWidth({})).toBe(2);
  });

  it('a provider without a key is simply absent', () => {
    const plan = planExtraRungs({ surface: 'chat', paid: true, health: false }, env({ ANTHROPIC_API_KEY: '' }))!;
    expect(ids(plan.race)).toEqual(['grok', 'kimik3']);
    expect(ids(plan.before)).toEqual([]);
  });

  it('the owner-blocked providers never become a rung, whatever keys are set', () => {
    const all = rungsFor([...CHEAP_ORDER, ...EXPENSIVE_FREE_ORDER, 'nvidia', 'modelscope', 'llm7', 'requesty', 'bluesminds', 'mirapi', 'discountedtokens'], env());
    for (const rung of all) {
      expect(ALL_PROVIDERS_BLOCKED as readonly string[]).not.toContain(rung.family);
      expect(rung.url).not.toMatch(/nvidia\.com|modelscope|llm7|requesty|bluesminds|mirapi|discountedtokens/);
      expect(new URL(rung.url).protocol).toBe('https:');
    }
    expect([...ALL_PROVIDERS_BLOCKED].sort()).toEqual(['bluesminds', 'discountedtokens', 'llm7', 'mirapi', 'modelscope', 'nvidia', 'requesty']);
  });

  it('Surplus and Router One use labels the cost card can price (never the throwing builder labels)', () => {
    const [surplus, routerOne] = rungsFor(['surplus', 'routerone'], env());
    expect(surplus.label).toBe('ENGINE_SC');
    expect(routerOne.label).toBe('ENGINE_RC');
    expect(routerOne.url).toBe('https://api.router.one/v1/chat/completions');
    expect(rungsFor(['routerone'], env({ ROUTER_ONE_BASE_URL: 'https://evil.example/v1' }))).toEqual([]);
  });
});

describe('kill switches', () => {
  it('ALL_PROVIDERS_CHAT=off adds nothing (today\'s chains exactly)', () => {
    expect(planExtraRungs({ surface: 'chat', paid: true, health: false }, env({ ALL_PROVIDERS_CHAT: 'off' }))).toBeNull();
    expect(planExtraRungs({ surface: 'professional', paid: false, health: false }, env({ ALL_PROVIDERS_CHAT: 'OFF' }))).toBeNull();
  });
  it('EXPENSIVE_FOR_FREE=off keeps every expensive model away from free users (paid unaffected)', () => {
    const free = planExtraRungs({ surface: 'chat', paid: false, health: false }, env({ EXPENSIVE_FOR_FREE: 'off' }))!;
    expect(free.after.some((r) => r.cost === 'expensive')).toBe(false);
    expect(planExtraRungs({ surface: 'chat', paid: true, health: false }, env({ EXPENSIVE_FOR_FREE: 'off' }))!.race.length).toBe(2);
  });
  it('PAID_RACE=off tries the expensive models one by one instead of racing', () => {
    const plan = planExtraRungs({ surface: 'chat', paid: true, health: false }, env({ PAID_RACE: 'false' }))!;
    expect(plan.race).toEqual([]);
    expect(ids(plan.before)).toEqual([...EXPENSIVE_PAID_ORDER]);
  });
  it('CHAT_SUPPLIER_SPREAD is off by default; on at 100% a free turn tries one prepaid supplier first', () => {
    expect(planExtraRungs({ surface: 'chat', paid: false, health: false, seed: 's' }, env())!.before).toEqual([]);
    const plan = planExtraRungs({ surface: 'chat', paid: false, health: false, seed: 'turn-1' }, env({ CHAT_SUPPLIER_SPREAD: 'on', CHAT_SUPPLIER_SPREAD_PERCENT: '100' }))!;
    expect(plan.before).toHaveLength(1);
    expect(['surplus', 'routerone', 'kimi']).toContain(plan.before[0].id);
    expect(ids(plan.after)).not.toContain(plan.before[0].id);
  });
  it('a health turn gets no plan at all', () => {
    expect(planExtraRungs({ surface: 'chat', paid: true, health: true }, env())).toBeNull();
    expect(planExtraRungs({ surface: 'professional', paid: false, health: true }, env())).toBeNull();
  });
  it('the daily spend brake skips an expensive rung for free users once its cap is used', async () => {
    network(() => ({ chunks: ['ok answer'] }));
    const [grok] = rungsFor(['grok'], env());
    const out = await runRungsInOrder([grok], { surface: 'chat', paid: false, health: false, prompt: 'hi' }, env({ EXPENSIVE_FOR_FREE_DAILY_CAP_USD: '0' }));
    expect(out).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe('private turns keep FreeChain\'s paid-rung exclusion', () => {
  const FREE_RUNGS = { FREE_CHAIN_GROQ_API_KEY: 'test-groq', FREE_CHAIN_GROQ_MODEL: 'openai/gpt-oss-120b', FREE_CHAIN_GROQ_FREE_VERIFIED_UNTIL: '2999-01-01' };
  it('Chat, paid or free: nothing is added (no race, no reseller, no expensive model)', () => {
    for (const paid of [true, false]) {
      const plan = planExtraRungs({ surface: 'chat', paid, health: false, private: true }, env({ CHAT_SUPPLIER_SPREAD: 'on', CHAT_SUPPLIER_SPREAD_PERCENT: '100' }))!;
      expect(plan).toEqual({ race: [], before: [], after: [] });
    }
  });
  it('Professional: only the Free Chat rungs FreeChain lets serve a private turn, after the existing chain', () => {
    const open = planExtraRungs({ surface: 'professional', paid: true, health: false }, env(FREE_RUNGS))!;
    expect(ids(open.after)).toContain('fc-groq');
    const plan = planExtraRungs({ surface: 'professional', paid: true, health: false, private: true }, env(FREE_RUNGS))!;
    expect(plan.race).toEqual([]);
    expect(plan.before).toEqual([]);
    expect(ids(plan.after)).toEqual(['fc-groq']);
    expect(plan.after.every((r) => r.privateOk === true)).toBe(true);
  });
  it('no native added rung (metered or reseller) may serve a private turn', () => {
    const all = rungsFor([...CHEAP_ORDER, ...EXPENSIVE_PAID_ORDER], env());
    expect(all.length).toBeGreaterThan(5);
    expect(all.some((r) => r.privateOk)).toBe(false);
  });
});

describe('pre-dispatch policy', () => {
  it('an added rung obeys the same legacy-dispatch policy as every other provider: refused ⇒ nothing is sent', async () => {
    network(() => ({ chunks: ['should never be sent'] }));
    const prev = process.env.STRICT_FREE_MODULES_ENABLED;
    process.env.STRICT_FREE_MODULES_ENABLED = 'true';
    try {
      const turn: ExtraTurn = { surface: 'chat', paid: true, health: false, prompt: 'hi' };
      const seq = await runWithInferenceScope('free-modules', () => runRungsInOrder(rungsFor(['surplus', 'grok'], env()), turn, env()));
      const raced = await runWithInferenceScope('free-modules', () => raceRungs(rungsFor(['sonnet', 'grok'], env()), turn, env()));
      expect(seq).toBeNull();
      expect(raced).toBeNull();
      expect(calls).toHaveLength(0);
    } finally {
      if (prev === undefined) delete process.env.STRICT_FREE_MODULES_ENABLED; else process.env.STRICT_FREE_MODULES_ENABLED = prev;
    }
  });
});

describe('paid race', () => {
  it('the first rung with visible text wins, only it streams, and the loser is aborted', async () => {
    network((url) => url.includes('anthropic.com') ? { chunks: ['slow ', 'answer'], delayMs: 80, anthropic: true } : { chunks: ['fast ', 'answer'], delayMs: 5 });
    const shown: string[] = [];
    const plan = planExtraRungs({ surface: 'chat', paid: true, health: false }, env())!;
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const out = await raceRungs(plan.race, { surface: 'chat', paid: true, health: false, prompt: 'hi', onText: (t) => shown.push(t) }, env());
    expect(out).toMatchObject({ ok: true, provider: 'GROK', raced: true, content: 'fast answer' });
    expect(shown.join('')).toBe('fast answer');
    const anthropic = calls.find((c) => c.url.includes('anthropic.com'))!;
    expect(anthropic.signal.aborted).toBe(true);
    expect(calls.find((c) => c.url.includes('api.x.ai'))!.signal.aborted).toBe(false);
    expect(log.mock.calls.some(([line]) => String(line).startsWith('[PAID_RACE]') && String(line).includes('winner=GROK'))).toBe(true);
    log.mockRestore();
  });

  it('every lane failing returns null, and runFront falls back to the sequential rungs', async () => {
    network((url) => url.includes('moonshot') ? { chunks: ['k3 answer'] } : { chunks: [], status: 503 });
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const plan = planExtraRungs({ surface: 'chat', paid: true, health: false }, env())!;
    const turn: ExtraTurn = { surface: 'chat', paid: true, health: false, prompt: 'hi' };
    expect(await raceRungs(plan.race, turn, env())).toBeNull();
    const out = await runFront(plan, turn, env());
    expect(out).toMatchObject({ ok: true, provider: 'KIMI', content: 'k3 answer', raced: false });
  });

  it('an empty answer (reasoning only) is skipped, never returned; the output budget is above the 250-token cap', async () => {
    network((url) => url.includes('surplusintelligence') ? { chunks: ['thinking…'], reasoningOnly: true } : { chunks: ['real answer'] });
    const out = await runRungsInOrder(rungsFor(['surplus', 'routerone'], env()), { surface: 'chat', paid: false, health: false, prompt: 'hi' }, env());
    expect(out).toMatchObject({ ok: true, provider: 'ENGINE_RC', content: 'real answer' });
    expect(calls.every((c) => c.body.max_tokens >= 2048)).toBe(true);
  });
});

describe('NavBharatAI identity', () => {
  it('every added rung is sent the NavBharatAI identity first', async () => {
    network((url) => ({ chunks: ['answer'], anthropic: url.includes('anthropic.com') }));
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await runRungsInOrder(rungsFor(['sonnet'], env()), { surface: 'chat', paid: true, health: false, system: 'Persona', prompt: 'hi' }, env());
    await runRungsInOrder(rungsFor(['grok'], env()), { surface: 'chat', paid: true, health: false, system: 'Persona', prompt: 'hi' }, env());
    const [anthropic, openai] = calls;
    expect(anthropic.body.system.startsWith(CREATOR_IDENTITY)).toBe(true);
    expect(anthropic.body.system).toContain(IDENTITY_GUARD);
    expect(anthropic.body.system.endsWith('Persona')).toBe(true);
    expect(openai.body.messages[0]).toMatchObject({ role: 'system' });
    expect(openai.body.messages[0].content.startsWith(CREATOR_IDENTITY)).toBe(true);
    expect(withIdentity(undefined)).toContain('NavBharatAI');
  });

  it('a reply that claims another brand reaches the user as NavBharatAI, even split across chunks', async () => {
    network(() => ({ chunks: ['Hello! I a', 'm Cla', 'ude, and I was created by Anth', 'ropic. How can I help?'] }));
    const shown: string[] = [];
    const out = await runRungsInOrder(rungsFor(['grok'], env()), { surface: 'chat', paid: true, health: false, prompt: 'who are you', onText: (t) => shown.push(t) }, env());
    const seen = shown.join('');
    expect(seen).not.toMatch(/Claude|Anthropic/);
    expect(seen).toContain('I am NavBharatAI');
    expect(seen).toContain('created by Dr Asheesh and his team at NavBharatAI');
    expect(out!.content).toBe(seen);
  });

  it('scrubs first-person claims in English, Hinglish and Hindi, and leaves answers ABOUT other products alone', () => {
    const cases: Array<[string, RegExp]> = [
      ["I'm Grok, built by xAI.", /Grok|xAI/], ['As an AI language model developed by OpenAI, I can help.', /OpenAI/],
      ['My name is Kimi.', /Kimi/], ['main DeepSeek hoon', /DeepSeek/], ['मैं Claude हूँ', /Claude/], ['mujhe Google ne banaya hai', /Google/],
      ['I am a large language model trained by Google.', /Google/],
    ];
    for (const [input, banned] of cases) expect(scrubSelfIdentification(input)).not.toMatch(banned);
    const neutral = 'Gemini is a model made by Google. Main Gemini ke baare mein batata hoon.';
    expect(scrubSelfIdentification(neutral)).toBe(neutral);
    const out: string[] = [];
    const s = new BrandSafeStream((t) => out.push(t));
    for (const ch of 'Sure. I am Gemini!') s.push(ch);
    s.end();
    expect(out.join('')).toBe('Sure. I am NavBharatAI!');
  });
});

describe('health turns stay unchanged', () => {
  it('health professionals and health questions are classified as health', () => {
    expect(isHealthProfessionalTurn('pharmacist_ai', 'hello')).toBe(true);
    expect(isHealthProfessionalTurn('lawyer_ai', 'what medicine dose should I take')).toBe(true);
    expect(isHealthProfessionalTurn('lawyer_ai', 'draft a rent agreement')).toBe(false);
  });
});

describe('NoticeGate', () => {
  it('holds the existing chain\'s busy notice until the tail had its chance', () => {
    const seen: Array<[string, string | undefined]> = [];
    const gate = new NoticeGate((t, s) => seen.push([t, s]));
    gate.wrap('busy', 'notice');
    expect(seen).toEqual([]);
    expect(gate.sentAnswer).toBe(false);
    gate.flush();
    expect(seen).toEqual([['busy', 'notice']]);
  });
});
