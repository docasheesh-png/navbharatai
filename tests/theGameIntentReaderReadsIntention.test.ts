import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { kitIntentFor, INTENT_FAMILIES, gameIntentReaderEnabled, intentBuilderLine, intentEffectiveRequest, intentReaderPrompt, parseIntentReading, readGameIntent } from '../src/server/AgentV3/gameIntentReader';
import { GENRE_REGISTRY } from '../src/server/AgentV3/genreRegistry';

// Owner t421u (2026-12-05): the game is built from the user's INTENTION, not only their words.
const saved = process.env.AGENTV3_GAME_INTENT_READER;
afterEach(() => { if (saved === undefined) delete process.env.AGENTV3_GAME_INTENT_READER; else process.env.AGENTV3_GAME_INTENT_READER = saved; });

describe('the game intent reader', () => {
  it('is ON by default; off only with =off', () => {
    delete process.env.AGENTV3_GAME_INTENT_READER;
    expect(gameIntentReaderEnabled()).toBe(true);
    process.env.AGENTV3_GAME_INTENT_READER = 'off';
    expect(gameIntentReaderEnabled()).toBe(false);
  });

  it('accepts a valid reading in any language (mocked AI)', async () => {
    const cases: Array<[string, string]> = [
      ['gaadi wala game jisme police peeche aaye', '{"isGame": true, "family": "racing", "dimension": "3d", "features": ["police chase"]}'],
      ['zombie game', '```json\n{"isGame": true, "family": "fps", "dimension": "3d", "features": ["zombies", "waves"]}\n```'],
      ['फुटबॉल गेम', '{"isGame": true, "family": "sports-football", "dimension": "unspecified", "features": []}'],
    ];
    for (const [req, answer] of cases) {
      const r = await readGameIntent(req, async () => answer);
      expect(r.outcome, req).toBe('answered');
      expect(r.reading?.isGame, req).toBe(true);
      expect(r.reading?.family, req).toBeTruthy();
    }
  });

  it('a non-game app request is not forced into a game', async () => {
    const r = await readGameIntent('ek notes app banao', async () => '{"isGame": false, "family": "racing", "dimension": "3d", "features": ["x"]}');
    expect(r.outcome).toBe('answered');
    expect(r.reading).toEqual({ isGame: false, family: null, dimension: '3d', features: [] });
  });

  it('an unknown family or broken JSON is invalid (keyword reading stands)', () => {
    expect(parseIntentReading('{"isGame": true, "family": "souls-like"}')).toBeNull();
    expect(parseIntentReading('not json')).toBeNull();
    expect(parseIntentReading('{"family": "racing"}')).toBeNull();
  });

  it('a failure or a timeout falls back', async () => {
    expect((await readGameIntent('racing game', async () => { throw new Error('down'); })).outcome).toBe('failed');
    expect((await readGameIntent('racing game', () => new Promise(() => {}), { timeoutMs: 20 })).outcome).toBe('failed');
    process.env.AGENTV3_GAME_INTENT_READER = 'off';
    let called = false;
    expect((await readGameIntent('racing game', async () => { called = true; return '{}'; })).outcome).toBe('off');
    expect(called).toBe(false);
  });

  it('the prompt lists the registry families', () => {
    expect(intentReaderPrompt('x')).toMatch(/sports-football/);
  });

  it('the reader family list is exactly the registry families', () => {
    expect([...INTENT_FAMILIES].sort()).toEqual([...new Set(GENRE_REGISTRY.map((r) => r.family))].sort());
  });

  it('a game reading adds canonical words; an app reading or no reading changes nothing', () => {
    const racing = { isGame: true, family: 'racing' as const, dimension: '3d' as const, features: ['police chase'] };
    expect(intentEffectiveRequest('gaadi wala game jisme police peeche aaye', racing)).toBe('gaadi wala game jisme police peeche aaye\n[intent: racing game 3d]');
    const app = { isGame: false, family: null, dimension: 'unspecified' as const, features: [] };
    expect(intentEffectiveRequest('notes app', app)).toBe('notes app');
    expect(intentEffectiveRequest('notes app', null)).toBe('notes app');
    expect(intentEffectiveRequest('snake game', racing, { isGame: true, family: 'snake' })).toBe('snake game');
    expect(intentEffectiveRequest('zombie game', { ...racing, family: 'fps' }, { isGame: true, family: 'unknown' })).toBe('zombie game\n[intent: first person shooter game 3d]');
  });

  it('the builder line names genre, view and features', () => {
    expect(intentBuilderLine({ isGame: true, family: 'racing', dimension: '3d', features: ['police chase'] })).toMatch(/genre: racing; view: 3d; features: police chase/);
    expect(intentBuilderLine({ isGame: false, family: null, dimension: '3d', features: [] })).toBe('');
  });

  it('an app request is never asked and never made a game', async () => {
    let calls = 0;
    const ai = async () => { calls++; return '{"isGame": true, "family": "quiz", "dimension": "2d", "features": []}'; };
    const k = await kitIntentFor('quiz app for students', { isGame: false, family: 'quiz' }, ai);
    expect(calls).toBe(0);
    expect(k.outcome).toBe('not-a-game-turn');
    expect(k.request).toBe('quiz app for students');
    expect(k.builderLine).toBe('');
  });

  it('a game whose words named no family is read and the gap filled; a clear game is not asked', async () => {
    let calls = 0;
    const ai = async () => { calls++; return '{"isGame": true, "family": "fps", "dimension": "3d", "features": ["zombies"]}'; };
    const k = await kitIntentFor('zombie game', { isGame: true, family: 'unknown' }, ai);
    expect(calls).toBe(1);
    expect(k.request).toBe('zombie game\n[intent: first person shooter game 3d]');
    const clear = await kitIntentFor('racing game', { isGame: true, family: 'racing' }, ai);
    expect(calls).toBe(1);
    expect(clear.request).toBe('racing game');
  });
});

import { gameKitRecipeInput, gameKitPlan } from '../src/server/AgentV3/gameKitSeed';
import { buildGenreSpec } from '../src/server/AgentV3/genreRegistry';
import { requestOwnWords } from '../src/server/AgentV3/gameIntentReader';

describe('the intent reading picks the starter the user means', () => {
  const starters = (x: string) => {
    const plan = gameKitPlan(x);
    const shell = gameKitRecipeInput('generate_game_shell', plan, x) as Record<string, unknown> | undefined;
    return shell ? Object.keys(shell).filter((k) => k !== 'include').sort() : [];
  };
  const read = (family: string | null, dimension: '2d' | '3d' | 'unspecified' = 'unspecified') =>
    ({ isGame: true, family: family as never, dimension, features: [] });
  const kw = (t: string) => { const k = buildGenreSpec(t); return { isGame: k.isGame, family: k.family }; };

  it('"zombie game" read as fps gets the 3D zombie-wave starter', () => {
    const t = 'zombie game';
    // Since the keyword-gap fix (t420u b) a plain "zombie game" already gets the zombie-wave starter from its own words.
    expect(starters(t)).toEqual(['zombieWavesStarter']);
    expect(starters(intentEffectiveRequest(t, read('fps'), kw(t)))).toEqual(['zombieWavesStarter']);
  });

  it('the vague Hinglish police-chase request read as racing gets the 3D kit', () => {
    const t = 'gaadi wala game jisme police peeche aaye';
    const e = intentEffectiveRequest(t, read('racing'), kw(t));
    expect(buildGenreSpec(e).family).toBe('racing');
    expect(gameKitPlan(e)).toContain('generate_game_3d');
  });

  it('Hindi "फुटबॉल गेम" read as football gets the football starter — and keeps it even if the reading names another genre', () => {
    const t = 'फुटबॉल गेम';
    expect(starters(intentEffectiveRequest(t, read('sports-football'), kw(t)))).toEqual(['footballStarter']);
    expect(starters(intentEffectiveRequest(t, read('fps'), kw(t)))).toEqual(['footballStarter']);
  });

  it('a user who said 2D is not moved to 3D', () => {
    const t = '2d zombie game';
    const e = intentEffectiveRequest(t, read('fps'), kw(t));
    expect(e).not.toMatch(/3d/);
    expect(starters(e)).toEqual([]);
  });

  it('the own-words helper strips the intent line', () => {
    expect(requestOwnWords('zombie game\n[intent: first person shooter game 3d]')).toBe('zombie game');
    expect(requestOwnWords('zombie game')).toBe('zombie game');
  });
});

describe('the route asks the intent reader before the kit seed (source guard)', () => {
  const route = readFileSync(new URL('../src/server/routes/agentv3.ts', import.meta.url), 'utf8');
  it('uses the free router, records the call in the build ledger, and feeds kitRequest to the seed', () => {
    const at = route.indexOf('const kitRequestRaw = gameTurnRequest(prompt, milestoneRequest);');
    expect(at).toBeGreaterThan(-1);
    const block = route.slice(at, route.indexOf('const kitPlan: GameKitRecipe[]', at));
    expect(block).toContain("AIRouterManager.getRouter('free').route(p,");
    expect(block).toContain('buildDiag.recordLlmCall(');
    // Only a new build of a fresh workspace: the enclosing condition sits just above.
    expect(route.slice(Math.max(0, at - 1500), at)).toContain("if (intent === 'new_build' && !projectModuleRef && !isImportTurn) {");
    expect(route).toContain('gameKitRecipeInput(recipe, kitPlan, kitRequest)');
  });
});
