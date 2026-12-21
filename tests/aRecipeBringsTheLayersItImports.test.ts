// AUTOPSY 6a55d939 + 26b03113 (2026-09-30) — "Build a app like god of war", Weak tier.
//
// The builder ran the game recipes and skipped generate_game_3d. generate_game_shell wrote a Game.ts
// importing ./three/{renderer,lighting,materials,camera}; generate_game_systems wrote a spawner importing
// ../three/world. The model wrote those files by hand with other APIs, and the next build spent 11 minutes
// and ₹402.68 reconciling them. Meanwhile our missing-import healer "added" imports to three correct recipe
// files on every run, and the recipe re-runs undid it. Measured with real tsc on the recipes' output: all
// seven together had one error (a 'cloth' surface the 3D recipe does not define); without the 3D layer,
// five. These lock all three fixes.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  GAME_RECIPES, recipeFilePool, missingLayerFiles, missingLayersNote, relativeImports, resolveInPool,
} from '../src/server/lib/gameRecipeLayers';
import { addMissingProjectImports } from '../src/server/AgentV3/ImportExportReconcile';
import { ToolDispatcher, type ActuatorPort } from '../src/server/AgentV3/ToolDispatcher';
import { WorkspaceState } from '../src/server/AgentV3/WorkspaceState';
import { AgentEventStream } from '../src/server/AgentV3/AgentEventStream';

const all = (): Record<string, string> => Object.assign({}, ...Object.values(GAME_RECIPES).map((g) => g().files));
const filesOf = (...names: string[]): Record<string, string> => Object.assign({}, ...names.map((n) => GAME_RECIPES[n]().files));

describe('a recipe brings the layers it imports', () => {
  it('the report\'s exact run — every recipe but generate_game_3d — is missing precisely the 3D files, and gets them', () => {
    const ran = filesOf('generate_game_runtime', 'generate_game_controller', 'generate_game_systems', 'generate_game_vfx', 'generate_melody', 'generate_game_shell');
    const missing = missingLayerFiles(ran, new Set(Object.keys(ran)));
    expect([...missing.keys()].sort()).toEqual([
      // breakable.ts: the shell steps the debris of broken crates every frame (2026-11-20).
      'src/game/three/breakable.ts',
      'src/game/three/buildings.ts',
      'src/game/three/camera.ts',
      'src/game/three/collision.ts',
      // surfaces.ts places every body with standOnGround, which lives in groundContact.ts (2026-11-23).
      'src/game/three/groundContact.ts',
      // Game.ts keeps enemy health bars facing the camera (updateHealthBars) since 2026-11-19 (the shooter HUD) — so
      // the closure brings healthbar.ts too.
      'src/game/three/healthbar.ts',
      // Game.ts gives the player a body (createHumanoid) since 2026-10-05 — an empty controller left the
      // third-person hero invisible — so the closure brings humanoid.ts, and the mesh and atlas it imports.
      'src/game/three/humanAtlas.ts',
      'src/game/three/humanMesh.ts',
      'src/game/three/humanoid.ts',
      'src/game/three/lighting.ts',
      // Game.ts reads the minimap's markers (mapView → mapMarkers) since 2026-11-19 — so markers.ts too.
      'src/game/three/markers.ts',
      'src/game/three/materials.ts',
      // Game.ts and camera.ts import objects.ts since 2026-10-11 (admin, build 46e2d74b: the car showed its
      // headlights): the rig and the shell ask it whether what they frame is a VEHICLE, which is always
      // chased from behind — so the closure brings objects.ts too.
      'src/game/three/objects.ts',
      // RacingRoadGame races rivals with a countdown and a finish (createRace) since 2026-11-19 — so race.ts too.
      'src/game/three/race.ts',
      // Game.ts draws through three/realism.ts when GameOptions.graphics is 'real' (2026-11-26, Q-3514) — so realism.ts too.
      'src/game/three/realism.ts',
      // world.ts imports surfaces.ts since 2026-10-05 (the ground reads the detail tier and is textured
      // in the real tier) — so the closure must bring it too, or the added world.ts would not compile.
      'src/game/three/renderer.ts',
      // Game.ts draws a split screen for two players (renderSplit) since 2026-11-19 — so splitscreen.ts too.
      'src/game/three/splitscreen.ts',
      'src/game/three/surfaces.ts', 'src/game/three/world.ts',
    ]);
    expect([...missing.values()].every((f) => f.recipe === 'generate_game_3d')).toBe(true);
    expect(missing.get('src/game/three/renderer.ts')!.content).toBe(GAME_RECIPES.generate_game_3d().files['src/game/three/renderer.ts']);
  });

  it('a file the project already has is never replaced', () => {
    const shell = filesOf('generate_game_shell');
    const present = new Set(['src/game/three/renderer.ts']);
    expect(missingLayerFiles(shell, present).has('src/game/three/renderer.ts')).toBe(false);
  });

  it('the recipe set is closed: every relative import in every recipe resolves to a file some recipe writes', () => {
    const pool = recipeFilePool();
    const dangling: string[] = [];
    for (const [path, content] of Object.entries(all())) {
      for (const spec of relativeImports(content)) {
        if (/\.css$/.test(spec)) continue;
        if (!resolveInPool(path, spec, pool)) dangling.push(`${path} → ${spec}`);
      }
    }
    expect(dangling).toEqual([]);
  });

  it('with every recipe present, nothing is missing', () => {
    const everything = all();
    expect(missingLayerFiles(everything, new Set(Object.keys(everything))).size).toBe(0);
  });

  it('the note names the recipe, the files and the dependency, and tells the model not to write its own', () => {
    const shell = filesOf('generate_game_shell');
    const note = missingLayersNote(missingLayerFiles(shell, new Set(Object.keys(shell))));
    expect(note).toContain('generate_game_3d (not run yet)');
    expect(note).toContain('src/game/three/renderer.ts');
    expect(note).toMatch(/needs three@/); // installed by the dispatcher since 2026-10-04 (installRecipeDependencies)
    expect(note).toContain('do NOT write your own versions');
  });
});

describe('the 3D recipe only asks for surfaces it defines', () => {
  it('every literal passed to shared()/surfaceMaterial() is a SurfaceKind', () => {
    const src = read('src/server/lib/Game3DGenerator.ts');
    const union = src.match(/export type SurfaceKind =([\s\S]*?);/)![1];
    const kinds = new Set([...union.matchAll(/'([a-z]+)'/g)].map((m) => m[1]));
    const used = [...src.matchAll(/(?:shared|surfaceMaterial)\('([a-z]+)'/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(5);
    expect(used.filter((k) => !kinds.has(k))).toEqual([]);
  });
});

describe('the missing-import healer does not touch correct recipe code', () => {
  it('adds nothing to the whole recipe set (it added state/load imports to motor, ai and audio on every run)', async () => {
    const r = await addMissingProjectImports(all());
    expect(r.added).toEqual([]);
    // Its own timeout (2026-11-27, PR #4619's red CI): this parses EVERY recipe file at once — 147 files, 2.3 MB — so its
    // cost grows with each kit added. ~4 s locally, over 20 s under CI coverage. Census: aKitCompileTestHasItsOwnTimeout.
  }, 120_000);

  it('walks each file ONCE, not once per exported name (17 s → under 2 s on the recipe set, 2026-10-05)', () => {
    // The candidate loop used to call getDescendantsOfKind for every name the project exports, so its
    // cost was files × names × identifiers — and this healer runs on real builds with a missing import.
    const src = read('src/server/AgentV3/ImportExportReconcile.ts');
    const fn = src.slice(src.indexOf('export async function addMissingProjectImports'), src.indexOf('export interface TypeOnlyValueFix'));
    const loop = fn.slice(fn.indexOf('for (const [name, cand] of candidates)'), fn.indexOf('const spec = cand.isPackage'));
    expect(loop.length).toBeGreaterThan(200);
    expect(loop).not.toContain('getDescendantsOfKind');
    expect(loop).toContain('idsByName.get(name)');
  });

  it('a member\'s own name is not a use — but a real bare use still is', async () => {
    const files = {
      'src/core/state.ts': 'export const state = { score: 0 };\n',
      'src/a.ts': 'interface M { state: number }\nclass A { load(): void {} state = 1 }\nexport const x = { state: 1 };\n',
      'src/b.ts': 'export function f() { return state.score; }\n',
    };
    const r = await addMissingProjectImports(files);
    expect(r.added.map((a) => a.file)).toEqual(['src/b.ts']);
  });
});

describe('the dispatcher', () => {
  class Act implements ActuatorPort {
    files = new Map<string, string>();
    async readFile(_w: string, p: string) { const f = this.files.get(p); if (f === undefined) throw new Error(`ENOENT: ${p}`); return f; }
    async writeFile(_w: string, p: string, c: string) { this.files.set(p, c); }
    async listFiles() { return [...this.files.keys()]; }
    async runCommand() { return { exitCode: 0, stdout: '', stderr: '' }; }
    async getPortUrl(_w: string, port: number) { return `https://s-${port}.example.dev`; }
  }
  const make = () => { const act = new Act(); const stream = new AgentEventStream(); return { act, d: new ToolDispatcher(act, 'ws-recipe', new WorkspaceState(stream), stream) }; };

  it('generate_game_shell on a project without the 3D layer writes it and says so', async () => {
    const { act, d } = make();
    const res = await d.dispatch({ id: 't1', name: 'generate_game_shell', input: {} }, 'architect');
    expect(act.files.has('src/game/three/renderer.ts')).toBe(true);
    expect(String(res.content)).toContain('LAYERS ADDED');
  });

  it('running a recipe again reports its files unchanged instead of "Updated"', async () => {
    const { d } = make();
    await d.dispatch({ id: 't1', name: 'generate_game_runtime', input: {} }, 'architect');
    const again = String((await d.dispatch({ id: 't2', name: 'generate_game_runtime', input: {} }, 'architect')).content);
    expect(again).toContain('Unchanged src/game/core/loop.ts');
    expect(again).not.toMatch(/Updated src\/game\/core/);
  });
});

function read(p: string): string { return readFileSync(p, 'utf8'); }
