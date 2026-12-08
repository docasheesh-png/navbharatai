// 💸 EVERY MODEL A VISION CHAIN CAN ANSWER WITH HAS ITS OWN PRICE — and the build tier reaches the vision call (2026-12-05).
//
// #4621 put the game photo judge's vision call on the user's build bill (PHASE_GAME_PHOTO_JUDGE). A bill is the real
// provider cost × markup, and the real cost is `realRateFor(provider, model)`. `glm-4.6v` and `glm-4.5v` had no row:
// they fell through to the generic GLM-4.x coder line ($0.60 / $2.20), so a paid-tier GLM vision call was priced at
// 2× its input and 2.4× its output (glm-4.6v) — over-billing the user. The class: a model the chain can return that is
// priced by a family fallback instead of its own published price.
//
// THE CENSUS below enumerates the model ids the vision chain can return, FROM THE CHAIN'S OWN HELPERS (visionModels.ts,
// both tiers), so a new default rung with no expected price fails here until someone writes its real price down.
// Expected prices are the ones quoted, with their sources, in providerRates.ts (Z.ai page copied 2026-09-16, Google
// invoice 2026-09-15, Anthropic verified prices). Not covered by design: the opt-in chat suppliers (Qubax,
// CheaperInference), whose model ids come from a live catalogue and which report no usage (recorded as unmeasured),
// and inference-gateway calls, which are settled in the gateway's own ledger.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { realRateFor, realProviderCostUsd } from '../src/server/AgentV3/providerRates';
import {
  claudeVisionAnswerModel, claudeVisionModel, FREE_VISION_PAID_MODELS, geminiVisionModels, glmVisionModels, grokVisionModels, vertexVisionModels,
} from '../src/server/lib/visionModels';
import { visionProviderOrder, visionTier } from '../src/server/lib/visionChain';
import { photoJudgeTier, runGamePhotoJudge } from '../src/server/AgentV3/gamePhotoJudge';
import type { PowerLevel } from '../src/server/AgentV3/powerLevel';

/** USD per 1M tokens, as published by each provider (sources: providerRates.ts comments). */
const EXPECTED: Record<string, { provider: string; in: number; out: number; cache?: number }> = {
  'glm-4.6v-flash': { provider: 'GLM', in: 0, out: 0 },
  'glm-4.6v': { provider: 'GLM', in: 0.3, out: 0.9, cache: 0.05 },
  'glm-4.5v': { provider: 'GLM', in: 0.6, out: 1.8, cache: 0.11 },
  'gemini-2.5-flash-lite': { provider: 'VERTEX', in: 0.1, out: 0.4 },
  'gemini-2.5-flash': { provider: 'VERTEX', in: 0.3, out: 2.5 },
  'gemini-2.5-pro': { provider: 'VERTEX', in: 1.25, out: 10 },
  'grok-4': { provider: 'GROK', in: 3, out: 15 },
  'claude-haiku-4-5-20251001': { provider: 'CLAUDE', in: 1, out: 5 },
  'claude-sonnet-4-6': { provider: 'CLAUDE', in: 3, out: 15 },
};

const VISION_ENV = ['VISION_GLM_MODELS', 'VISION_GROK_MODELS', 'VISION_GEMINI_MODELS', 'VISION_VERTEX_MODELS', 'VISION_CLAUDE_MODEL', 'VISION_CLAUDE_ANSWER_MODEL'];
function clearVisionEnv() { for (const k of VISION_ENV) vi.stubEnv(k, ''); }

/** Every model id the chain's own helpers can hand a provider runner, on both tiers. */
function chainModels(): Set<string> {
  const ids = new Set<string>();
  for (const tier of ['free', 'paid'] as const) {
    for (const m of [...glmVisionModels(tier), ...grokVisionModels(tier), ...geminiVisionModels(tier), ...vertexVisionModels(tier)]) ids.add(m);
  }
  for (const m of FREE_VISION_PAID_MODELS) ids.add(m);
  ids.add(claudeVisionModel());
  ids.add(claudeVisionAnswerModel());
  return ids;
}

afterEach(() => { vi.unstubAllEnvs(); });

describe('the census: every vision model is priced at its own published rate', () => {
  it('every default model id the chain can return has an expected price, and realRateFor returns exactly it', () => {
    clearVisionEnv();
    const ids = chainModels();
    expect(ids.size).toBeGreaterThan(0);
    for (const id of ids) {
      const want = EXPECTED[id];
      expect(want, `${id} is a vision-chain model with no expected price — add its real published price to providerRates.ts and here`).toBeDefined();
      const rate = realRateFor(want.provider, id);
      expect({ id, in: rate.inputPerMTok, out: rate.outputPerMTok }).toEqual({ id, in: want.in, out: want.out });
    }
  });

  it('the gateway vision models (visionTransport.ts) are on the card too', () => {
    const src = readFileSync(join(__dirname, '..', 'src/server/AI/InferenceGateway/visionTransport.ts'), 'utf8');
    const union = /readonly model: ([^;]+);/.exec(src.slice(src.indexOf('interface GatewayVisionTransportConfig')))?.[1] ?? '';
    const ids = [...union.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(EXPECTED[id], `${id} (gateway vision model) has no expected price`).toBeDefined();
  });

  it('the paid GLM vision ids an override may name are priced at their own rows, not the 4.x coder line', () => {
    vi.stubEnv('VISION_GLM_MODELS', 'glm-4.6v,glm-4.5v');
    expect(glmVisionModels('paid')).toEqual(['glm-4.6v', 'glm-4.5v']);
    expect(glmVisionModels('free')).toEqual(['glm-4.6v-flash']); // a Free call never reaches a paid GLM vision id
    for (const id of ['glm-4.6v', 'glm-4.5v']) {
      const r = realRateFor('GLM', id);
      expect({ in: r.inputPerMTok, out: r.outputPerMTok, cache: r.cacheReadPerMTok }).toEqual({ in: EXPECTED[id].in, out: EXPECTED[id].out, cache: EXPECTED[id].cache });
    }
    // The coder line is a different price — the bug was resolving to it.
    expect(realRateFor('GLM', 'glm-4.6').inputPerMTok).toBe(0.6);
    // The free leader stays free; the "v" rule must not catch it.
    expect(realRateFor('GLM', 'glm-4.6v-flash')).toMatchObject({ inputPerMTok: 0, outputPerMTok: 0 });
  });

  it('a real photo-judge call on glm-4.6v costs what Z.ai charges, not the coder price', () => {
    const usd = realProviderCostUsd([{ provider: 'GLM', model: 'glm-4.6v', usage: { inputTokens: 1_000_000, outputTokens: 1_000_000 } }]);
    expect(usd).toBeCloseTo(0.3 + 0.9, 9);
  });
});

describe('the build tier reaches the vision call, and each tier gets its own chain', () => {
  /** The options the judge actually hands the vision chain for a build tier. */
  const seen = async (power: PowerLevel) => {
    const see = vi.fn(async () => ({ text: '1: YES', provider: 'GLM' as const }));
    const readPicture = async () => { const b = Buffer.alloc(1500, 1); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; return b; };
    const shot = { view: 'start', id: 'x', w: 1, h: 1, bytes: 1500, path: '/tmp/x.jpg' };
    const o = await runGamePhotoJudge({ shots: [shot], request: 'hero kr hath me ek badi gun banao', contract: null }, { readPicture, see, recordUsage: () => {}, power, env: {} });
    expect(o.state).toBe('judged');
    return (see.mock.calls[0] as unknown as [unknown, { allowClaude: boolean; tier: 'free' | 'paid' }])[1];
  };

  it('Weak and Normal get the free chain (GLM flash → flash-lite → flash): no gemini-pro, no Grok, no Claude — even with paid overrides set', async () => {
    vi.stubEnv('VISION_GEMINI_MODELS', 'gemini-2.5-pro');
    vi.stubEnv('VISION_VERTEX_MODELS', 'gemini-2.5-pro');
    vi.stubEnv('VISION_GLM_MODELS', 'glm-4.6v');
    for (const power of ['weak', 'off'] as const) {
      const opt = await seen(power);
      expect(opt).toMatchObject({ allowClaude: false, tier: 'free' });
      const tier = visionTier(opt);
      expect(tier).toBe('free');
      expect(visionProviderOrder(opt.allowClaude, tier)).toEqual(['GLM', 'VERTEX', 'GEMINI']);
      expect(glmVisionModels(tier)).toEqual(['glm-4.6v-flash']);
      expect(vertexVisionModels(tier)).toEqual(['gemini-2.5-flash-lite', 'gemini-2.5-flash']);
      expect(geminiVisionModels(tier)).toEqual(['gemini-2.5-flash-lite', 'gemini-2.5-flash']);
      expect(grokVisionModels(tier)).toEqual([]);
    }
  });

  it('Strong gets the paid chain with Claude last', async () => {
    clearVisionEnv();
    const opt = await seen('mini');
    expect(opt).toMatchObject({ allowClaude: true, tier: 'paid' });
    expect(visionProviderOrder(opt.allowClaude, visionTier(opt))).toEqual(['GLM', 'VERTEX', 'GEMINI', 'GROK', 'CLAUDE']);
  });

  it('an unknown tier is the cheap one, never Strong', () => {
    expect(photoJudgeTier(undefined)).toEqual({ allowClaude: false, tier: 'free' });
  });

  it('the route hands the judge the EFFECTIVE (clamped) tier, the same one every build rung uses', () => {
    const route = readFileSync(join(__dirname, '..', 'src/server/routes/agentv3.ts'), 'utf8');
    expect(route).toMatch(/judgePhotos: gamePhotoJudgePort\(\{[^\n]*power: powerLevelReqEffective[,\s]/);
    expect(route).toMatch(/powerLevelReqEffective = clampPowerForUser\(powerLevelReq, isPaidForPower\)/);
  });
});
