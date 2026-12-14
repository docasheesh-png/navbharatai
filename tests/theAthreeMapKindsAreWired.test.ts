// THE MAP KINDS ARE WIRED (admin 2026-11-15, "100+ type ke maps, 1 km se 1000 km"): through the REAL ToolDispatcher, a request's words or the
// builder's own archetype and size_km choose the map; a bad choice is refused with the real list; the choice lands in the project's config.ts.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ToolDispatcher, type ActuatorPort } from '../src/server/AgentV3/ToolDispatcher';
import { WorkspaceState } from '../src/server/AgentV3/WorkspaceState';
import { AgentEventStream } from '../src/server/AgentV3/AgentEventStream';
import { clearPreviewGaveUp } from '../src/server/AgentV3/previewGiveUp';
import { defaultToolCatalog } from '../src/server/AgentV3/ToolCatalog';
import { architectSystemPrompt } from '../src/server/AgentV3/systemPrompt';
import { ARCHETYPE_IDS } from '../src/server/lib/athreeMap/athreeMapKinds';

// The robot checks and the map-from-above picture each run the generated world in a worker on every dispatch; nothing in
// this file reads them (they have their own tests: mapRobotChecks, mapPreview, theMapPlannerChoosesTheMap). Measured on
// CI's coverage run (NB-11), they made a test here take up to 18.2 s of the 20 s limit, so they are stubbed: the robot run as
// "not run" and the card as "unavailable", the same shapes the real ones return when they cannot run.
vi.mock('../src/server/lib/athreeMap/mapRobotRun', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/server/lib/athreeMap/mapRobotRun')>()),
  runRobotChecksInWorker: async (_files: unknown, _profile: unknown, options: { seeds?: readonly number[] } = {}) =>
    ({ ran: false, seeds: [...(options.seeds ?? [1])], ok: false, results: [], error: 'not run in this test' }),
}));
vi.mock('../src/server/lib/athreeMap/mapPreviewCard', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/server/lib/athreeMap/mapPreviewCard')>();
  return { ...actual, mapPreviewCardFor: async (_files: unknown, data: Parameters<typeof actual.mapCardFor>[1], seed: number, opts: { title: string; changed?: string }) =>
    actual.mapCardFor({ ok: false, error: 'not drawn in this test' }, data, seed, opts) };
});

class Fake implements ActuatorPort {
  files = new Map<string, string>();
  async readFile(_w: string, p: string): Promise<string> { const f = this.files.get(p); if (f === undefined) throw new Error('ENOENT: ' + p); return f; }
  async writeFile(_w: string, p: string, c: string): Promise<void> { this.files.set(p, c); }
  async listFiles(): Promise<string[]> { return [...this.files.keys()]; }
  async runCommand() { return { exitCode: 0, stdout: '', stderr: '' }; }
}

let act: Fake; let d: ToolDispatcher;
const CONFIG = 'src/game/athree/config.ts';
const run = (request: string, input: Record<string, unknown> = {}) => { d.setCoverageRequest(request); return d.dispatch({ id: 't', name: 'generate_athree_map', input }, 'architect'); };
const optionsIn = (): any => { const m = /export const MAP_OPTIONS: MapOptions = (\{[\s\S]*?\});/.exec(act.files.get(CONFIG)!); return m ? JSON.parse(m[1]) : null; };

beforeEach(() => {
  process.env.AGENTV3_ATHREE_MAP = 'on';
  act = new Fake();
  const stream = new AgentEventStream();
  clearPreviewGaveUp('ws-kinds');
  d = new ToolDispatcher(act, 'ws-kinds', new WorkspaceState(stream), stream);
});
afterEach(() => { delete process.env.AGENTV3_ATHREE_MAP; });

describe('the tool and the prompt offer the choice', () => {
  it('takes archetype and size_km, and names the kinds', () => {
    const props = (defaultToolCatalog().find((t) => t.name === 'generate_athree_map')!.input_schema as any).properties;
    expect(props.archetype.type).toBe('string'); expect(props.size_km.type).toBe('number');
    for (const k of ARCHETYPE_IDS) expect(props.archetype.description).toContain(k);
    expect(props.size_km.description).toMatch(/1 to 1000/);
  });
  it('keeps map options on the map tool and gameplay options on the systems tool', () => {
    const catalog = defaultToolCatalog();
    const map = catalog.find((tool) => tool.name === 'generate_athree_map')!.input_schema.properties as any;
    const systems = catalog.find((tool) => tool.name === 'generate_game_systems')!.input_schema.properties as any;
    expect(map.include.items.type).toBe('string');
    expect(map.composition.properties.widthKm).toMatchObject({ type: 'number', minimum: 1, maximum: 100 });
    expect(systems.include).toMatchObject({ type: 'array', items: { type: 'string' } });
    expect(systems.include.description).toContain('combat, ai, projectile, spawner, weapon, director');
    expect(systems).not.toHaveProperty('archetype');
    expect(systems).not.toHaveProperty('size_km');
    expect(systems).not.toHaveProperty('composition');
  });
  it('the architect prompt names the 12 kinds, the 1 to 1000 km range, and that every size has roads (a small map a planned town)', () => {
    const p = architectSystemPrompt();
    expect(p).toMatch(/12 kinds/); expect(p).toMatch(/1 to 1000 km/); expect(p).toMatch(/under 20 km gets one planned town road network/);
    expect(p).not.toMatch(/has no roads/);
  });
});

describe('what the user said chooses the map', () => {
  it('"5 km ka registan racing game" is a desert map, 5 km, recorded in the project', async () => {
    const r = await run('athree map par 5 km ka registan racing game banao');
    expect(r.is_error).toBeFalsy();
    expect(optionsIn()).toMatchObject({ mode: 'loop', sizeMeters: 5000, style: { aridity: 0.45 } });
    expect(String(r.content)).toMatch(/THE MAP CHOSEN FOR THIS GAME: desert map, 5 km/);
    expect(String(r.content)).toMatch(/planned town network/);
    expect(String(r.content)).not.toMatch(/no roads/);
  });
  it('"a huge island" is a bounded island, hundreds of km across', async () => {
    await run('athree map par ek huge island battle royale');
    expect(optionsIn().mode).toBe('bounded'); expect(optionsIn().sizeMeters).toBeGreaterThanOrEqual(250000);
  });
  // SUPERSEDED 2026-11-27 (admin-approved map planner defaults): a request that names no size gets the default AREA for its game type
  // (racing 25 km²), not the 100 km world. Roads exist at every size (#4626) and a race circuit fits a 5 km map, so the 25 km² default
  // stands (until #4626 it was raised to 20 km = 400 km², the old "no roads below 20 km"). The old expectation (empty MAP_OPTIONS for
  // every unsized game) was the scattered default this replaced.
  it('a request that names no size gets its game type\'s default (a race: 25 km², 5 km across, which holds its circuit), not raised', async () => {
    const r = await run('athree map par 3D racing game banao');
    expect(optionsIn()).toMatchObject({ mode: 'loop', sizeMeters: 5000 });
    expect(String(r.content)).toMatch(/default for a racing game is 25 km²/);
    expect(String(r.content)).not.toMatch(/raised to/);
  });
  it('an on-foot world with no size named gets 5 km² (a frame about 2.24 km across), with no road floor', async () => {
    const r = await run('athree map use karo, ek 3D open world jisme paidal ghoom sakun');
    expect(optionsIn()).toMatchObject({ sizeMeters: 2240 });
    expect(String(r.content)).toMatch(/5 km²/);
    expect(String(r.content)).not.toMatch(/raised to/);
  });
});

describe('what the builder chose wins over the words', () => {
  it('archetype and size_km are used as given', async () => {
    await run('athree map par racing game banao', { archetype: 'tundra', size_km: 40 });
    expect(optionsIn()).toMatchObject({ mode: 'loop', sizeMeters: 40000, style: { warmth: -0.45 } });
  });
  // The size half of this changed 2026-11-27 with the admin-approved defaults: a kind alone gets its GAME's default area (racing →
  // 25 km²), not the old flat 100 km.
  it('a size alone gets the default kind; a kind alone gets the game type\'s default size', async () => {
    await run('athree map par racing game banao', { size_km: 12 });
    expect(optionsIn()).toMatchObject({ sizeMeters: 12000, style: {} });
    const b = new Fake(); act = b;
    const stream = new AgentEventStream(); d = new ToolDispatcher(b, 'ws-kinds2', new WorkspaceState(stream), stream);
    await run('athree map par racing game banao', { archetype: 'jungle' });
    expect(optionsIn()).toMatchObject({ sizeMeters: 5000, style: { rivers: 2 } });
  });
  it('a size out of range is held to 1..1000 km, never refused and never passed through', async () => {
    await run('athree map par racing game banao', { archetype: 'desert', size_km: 99999 });
    expect(optionsIn().sizeMeters).toBe(1_000_000);
  });
  it('a size that is not a number is ignored (the words decide)', async () => {
    await run('athree map par 7 km racing game banao', { size_km: 'huge' });
    expect(optionsIn().sizeMeters).toBe(7000);
  });
  it('an unknown kind of land is refused with the real list and writes nothing', async () => {
    const r = await run('athree map par racing game banao', { archetype: 'volcano' });
    expect(String(r.content)).toMatch(/Unknown map kind "volcano"/);
    for (const k of ARCHETYPE_IDS) expect(String(r.content)).toContain(k);
    expect(act.files.size).toBe(0);
  });
  it('the kind is read in any case', async () => {
    await run('athree map par racing game banao', { archetype: '  DESERT ', size_km: 10 });
    expect(optionsIn().style.aridity).toBe(0.45);
  });
});
