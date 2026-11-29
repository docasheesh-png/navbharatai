// THE ATHREE MAP IS WIRED, AND WIRED HONESTLY (admin plan 2026-11-14): the recipe tool decides from the REQUEST through the same
// pure intent the tests in src/server/lib/athreeMap check, so the builder cannot put a world under an app that has none, cannot
// override a refusal, and the library lists the map only while it is switched on. These tests drive the REAL ToolDispatcher.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ToolDispatcher, type ActuatorPort } from '../src/server/AgentV3/ToolDispatcher';
import { WorkspaceState } from '../src/server/AgentV3/WorkspaceState';
import { AgentEventStream } from '../src/server/AgentV3/AgentEventStream';
import { clearPreviewGaveUp } from '../src/server/AgentV3/previewGiveUp';
import { defaultToolCatalog, CATALOG_TOOL_NAMES } from '../src/server/AgentV3/ToolCatalog';
import { GAME_RECIPES } from '../src/server/lib/gameRecipeLayers';
import { searchGameLibrary } from '../src/server/AgentV3/gameAssets/gameLibrary';
import { ATHREE_MAP } from '../src/server/lib/athreeMap/athreeMapLibrary';

// These tests write the real Athree map files through the dispatcher; on a loaded CI runner one passed the
// default 20 s cap and flaked. A 45 s limit for this file only; no production code changes.
vi.setConfig({ testTimeout: 45_000 });

class Fake implements ActuatorPort {
  files = new Map<string, string>();
  async readFile(_w: string, p: string): Promise<string> { const f = this.files.get(p); if (f === undefined) throw new Error('ENOENT: ' + p); return f; }
  async writeFile(_w: string, p: string, c: string): Promise<void> { this.files.set(p, c); }
  async listFiles(): Promise<string[]> { return [...this.files.keys()]; }
  async runCommand() { return { exitCode: 0, stdout: '', stderr: '' }; }
}

let act: Fake;
let d: ToolDispatcher;
const run = (request: string, input: Record<string, unknown> = {}) => { d.setCoverageRequest(request); return d.dispatch({ id: 't', name: 'generate_athree_map', input }, 'architect'); };

beforeEach(() => {
  act = new Fake();
  const stream = new AgentEventStream();
  clearPreviewGaveUp('ws-athree');
  d = new ToolDispatcher(act, 'ws-athree', new WorkspaceState(stream), stream);
});
afterEach(() => { delete process.env.AGENTV3_ATHREE_MAP; });

describe('the tool is registered everywhere a recipe must be', () => {
  it('is in the catalogue, both name lists and the recipe pool', () => {
    expect(defaultToolCatalog().some((t) => t.name === 'generate_athree_map')).toBe(true);
    expect(CATALOG_TOOL_NAMES).toContain('generate_athree_map');
    expect(Object.keys(GAME_RECIPES)).toContain('generate_athree_map');
  });
  it('lets the builder choose modules: an include list of strings, described with the six names', () => {
    const tool = defaultToolCatalog().find((x) => x.name === 'generate_athree_map')!;
    const include = (tool.input_schema as any).properties.include;
    expect(include.type).toBe('array'); expect(include.items).toEqual({ type: 'string' });
    for (const m of ['sea', 'plants', 'rivers', 'sky', 'roads', 'vehicles']) expect(include.description).toContain(m);
  });
});

// 2026-11-19 (admin: "AGENTV3_ATHREE_MAP ko default on karo"): ON with no setting; AGENTV3_ATHREE_MAP=off is the kill switch.
describe('ON by default; the kill switch turns it off', () => {
  it('with no setting at all, a named + needed map is written', async () => {
    delete process.env.AGENTV3_ATHREE_MAP;
    const res = await run('athree map par ek 3D racing game banao');
    expect(res.is_error).toBeFalsy();
    expect(act.files.has('src/game/athree/index.ts')).toBe(true);
  });
  it.each(['off', 'OFF', '0', 'false', 'no'])('AGENTV3_ATHREE_MAP=%s refuses honestly and writes nothing', async (value) => {
    process.env.AGENTV3_ATHREE_MAP = value;
    const res = await run('athree map par racing game banao');
    expect(res.is_error).toBe(true);
    expect(res.content).toMatch(/not switched on/i);
    expect([...act.files.keys()].some((p) => p.includes('athree'))).toBe(false);
  });
});

describe('ON: the request decides', () => {
  beforeEach(() => { process.env.AGENTV3_ATHREE_MAP = 'on'; });

  it('named + needed → the six files are written', async () => {
    const res = await run('athree map par ek 3D racing game banao');
    expect(res.is_error).toBeFalsy();
    for (const m of ['noise', 'config', 'world', 'collider', 'chunks', 'index']) expect(act.files.has(`src/game/athree/${m}.ts`), m).toBe(true);
    expect(res.content).toMatch(/Athree map/);
  });
  it('needed without the name (an open-world game) → written too (Athree is the only map the library has)', async () => {
    const res = await run('ek 3D open world game banao');
    expect(res.is_error).toBeFalsy();
    expect(act.files.has('src/game/athree/index.ts')).toBe(true);
  });
  it('the wish, not the word: "bada map", "kahin bhi ghoom sakun" and a too-small complaint each get the world', async () => {
    for (const p of ['ek 3D game banao jiska map bahut bada ho', 'aisa 3D game jisme kahin bhi ghoom sakun', 'mere 3D game ka map bahut chhota hai, bada karo']) {
      act.files.clear();
      const res = await run(p);
      expect(res.is_error, p).toBeFalsy();
      expect(act.files.has('src/game/athree/index.ts'), p).toBe(true);
    }
  });
  it('a plain race is NOT given the Athree world: it runs on the endless road library', async () => {
    const res = await run('ek 3D racing game banao');
    expect(res.is_error).toBe(true);
    expect(res.content).toMatch(/endless road library/);
    expect(act.files.has('src/game/athree/index.ts')).toBe(false);
  });
  it('named but NOT needed → refused with the reason, nothing written', async () => {
    const res = await run('athree map use karke ek calculator banao');
    expect(res.is_error).toBe(true);
    expect(res.content).toMatch(/no world to put it on/);
    expect(act.files.has('src/game/athree/index.ts')).toBe(false);
  });
  it('an app that needs no map and never named it → refused', async () => {
    const res = await run('ek billing app banao');
    expect(res.is_error).toBe(true);
    expect(act.files.has('src/game/athree/index.ts')).toBe(false);
  });
  it('a refusal by the user is obeyed even if the builder calls the tool', async () => {
    const res = await run('racing game banao, athree map nahi chahiye');
    expect(res.is_error).toBe(true);
    expect(res.content).toMatch(/not to use the Athree/i);
  });
  it('once a project has the map, later edits keep it (the stored choice), even when the edit never mentions a world', async () => {
    await run('athree map par racing game banao');
    const res = await run('make the car faster');
    expect(res.is_error).toBeFalsy();
    expect(res.content).toMatch(/already uses the athree map/i);
  });
});

describe('ON: the request also decides WHICH modules (admin 2026-11-15: modules made at run time, by the user\'s need)', () => {
  beforeEach(() => { process.env.AGENTV3_ATHREE_MAP = 'on'; });
  const has = (m: string): boolean => act.files.has(`src/game/athree/${m}.ts`);

  // 2026-11-25 (admin, problem 5: "2 city ke beech me bas green ghas" — "intention, not words"): naming cars no longer strips the
  // world of its nature. An open-world racing game with cars gets roads and vehicles AND the trees, rivers, sea and sky.
  it('an open-world racing game with cars gets roads and vehicles, and the rest of the world too', async () => {
    const res = await run('ek 3D open world racing game banao jisme gaadi chale');
    expect(res.is_error).toBeFalsy();
    expect(has('roadmesh')).toBe(true); expect(has('vehicles')).toBe(true);
    for (const m of ['ocean', 'plants', 'vegetation', 'riverwater', 'sky']) expect(has(m), m).toBe(true);
    expect(has('world')).toBe(true); expect(has('roads')).toBe(true);
  });
  it('a request for a river and trees gets those', async () => {
    await run('3D open world game, sirf nadi aur ped chahiye');
    expect(has('riverwater')).toBe(true); expect(has('plants')).toBe(true); expect(has('vegetation')).toBe(true);
    for (const m of ['ocean', 'sky', 'vehicles', 'roadmesh']) expect(has(m), m).toBe(false);
  });
  it('a request that names no feature gets the whole map', async () => {
    await run('ek bada 3D open world game banao');
    for (const m of ['ocean', 'plants', 'riverwater', 'sky', 'roadmesh', 'vehicles', 'budget']) expect(has(m), m).toBe(true);
  });
  it('the builder may pass include, and it wins over the words of the request', async () => {
    const res = await run('ek bada 3D open world game banao', { include: ['sea'] });
    expect(res.is_error).toBeFalsy();
    expect(has('ocean')).toBe(true); expect(has('water')).toBe(true);
    for (const m of ['plants', 'riverwater', 'sky', 'roadmesh', 'vehicles', 'budget']) expect(has(m), m).toBe(false);
  });
  it('an include of nothing is the core only, and an unknown name is reported, not ignored', async () => {
    const res = await run('ek bada 3D open world game banao', { include: ['volcano'] });
    expect(res.content).toMatch(/Unknown module names ignored: volcano/);
    expect(has('index')).toBe(true); expect(has('ocean')).toBe(false);
  });
});

describe('the library lists the map only while it is switched on', () => {
  it('OFF: no maps category entry; ON (the default): the map is there with its owner licence and recipe', () => {
    process.env.AGENTV3_ATHREE_MAP = 'off';
    expect(searchGameLibrary({ category: 'maps' }).entries).toEqual([]);
    delete process.env.AGENTV3_ATHREE_MAP;
    const on = searchGameLibrary({ category: 'maps' });
    expect(on.entries.map((e) => e.id)).toEqual(['map:athree']);
    expect(on.entries[0]).toMatchObject({ category: 'maps', kind: 'recipe', builder: 'generate_athree_map', availability: 'code-recipe' });
    expect(on.entries[0].license?.spdx).toBe(ATHREE_MAP.license.spdx);
    expect(on.categories.find((c) => c.category === 'maps')?.count).toBe(1);
    expect(searchGameLibrary({ query: 'athree' }).entries[0]?.id).toBe('map:athree');
  });
});
