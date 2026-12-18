// THE CHARACTER THE USER PLAYS AS CAN BE REPLACED AT ANY TIME (failedbr #2485, Q-3229; admin 2026-11-21: "yeh jo character
// isme banta hai, isko user jab chahe replace karwa de, text se ya game library se chun ke").
//
// 🧬 THE CLASS: the player's body was built inside the shell with one fixed look, and nothing in a game named it — so
// "change my character" meant rewriting the game around it. The body is ONE user-owned file now (src/game/player.ts):
// a look for the kit person, or a library model that takes its place. Runs the REAL generated kit headless.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { recipeFilePool } from '../src/server/lib/gameRecipeLayers';
import { openWorldAppSource, GAME_PLAYER_FILE, GAME_PLAYER_FILE_PATH, GAME_PLAYER_BODY_PATH, OPEN_WORLD_STARTER_PATH } from '../src/server/lib/GameOpenWorldGenerator';
import { GAME_PLAYER_FILE_VARIANTS, gamePlayerFileSource } from '../src/server/lib/GamePlayerBodyGenerator';
import { projectGrowthRules, GAME_PLAYER_RULE, GAME_PLAYER_FILE_PATH_IN_GAME } from '../src/server/AgentV3/gameKitSeed';
import { useAsCharacterPrompt, addToGamePrompt, mapPlaceRows, libraryBrowseRows } from '../src/server/AgentV3/gameAssets/libraryThumbnails';
import { parseLibraryResponse } from '../src/components/agentv3/GameLibraryPicker';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
const DIR = join(__dirname, `.tmp-player-${process.pid}`);
const pool = recipeFilePool();
/* eslint-disable @typescript-eslint/no-explicit-any */
let PB: any; let CH: any; let HU: any;
beforeAll(async () => {
  for (const [p, f] of pool) if (/^src\/game\//.test(p) && !/\.test\.tsx?$/.test(p)) { mkdirSync(dirname(join(DIR, p)), { recursive: true }); writeFileSync(join(DIR, p), f.content); }
  PB = await import(join(DIR, GAME_PLAYER_BODY_PATH));
  CH = await import(join(DIR, 'src/game/play/character.ts'));
  HU = await import(join(DIR, 'src/game/three/humanoid.ts'));
}, 120_000);
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

const game = () => {
  const player = new CH.CharacterController({});
  const hero = HU.createHumanoid({ height: 1.75 });
  player.object.add(hero.root);
  return { player, hero, ctx: { player, hero } };
};
/** A library model as the asset runtime hands it over: 3.5 m tall, its feet 0.5 m below its origin. */
const knight = () => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 3.5, 1));
  mesh.position.y = 1.25;
  root.add(mesh);
  const played: string[] = [];
  return { played, handle: { root, source: 'model', update: vi.fn(), dispose: vi.fn(), play: (role: string) => { played.push(role); return role !== 'run'; } } };
};
const settle = () => new Promise((r) => setTimeout(r, 0));
/** The model stands inside the player (a sizing pivot and a facing wrapper sit between them). */
const under = (o: any, ancestor: any): boolean => { for (let p = o?.parent; p; p = p.parent) if (p === ancestor) return true; return false; };
const wrapperOf = (g: ReturnType<typeof game>) => g.player.object.children.find((c: any) => c !== g.hero.root);

describe('🧍 a library character takes the place of the kit person', () => {
  it('stands where the player stands, at a person\'s height, feet on the ground — and the kit person steps aside', async () => {
    const g = game(); const k = knight();
    const asked: string[] = [];
    const body = PB.applyPlayerChoice(g.ctx, { model: ' knight ' }, async () => ({ loadRequestedAsset: async (subject: string) => { asked.push(subject); return k.handle; } }));
    expect(body.showing).toBe('person');                       // never a missing player while the model loads
    await settle();
    expect(asked).toEqual(['knight']);
    expect(body.showing).toBe('model');
    expect(under(k.handle.root, g.player.object)).toBe(true);
    g.player.object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(k.handle.root);
    expect(box.max.y - box.min.y).toBeCloseTo(1.75, 2);
    expect(box.min.y).toBeCloseTo(g.player.object.position.y, 2);
    expect(g.hero.root.scale.x).toBeLessThan(0.001);
  });

  it('faces the way the player faces, plays the clip the movement calls for, and falls back when a clip is missing', async () => {
    const g = game(); const k = knight();
    const body = PB.applyPlayerChoice(g.ctx, { model: 'knight' }, async () => ({ loadRequestedAsset: async () => k.handle }));
    await settle();
    g.hero.root.rotation.y = 1.2;
    body.update(0.016);
    expect(wrapperOf(g).rotation.y).toBeCloseTo(1.2);
    expect(k.handle.update).toHaveBeenCalledWith(0.016);
    expect(k.played.at(-1)).toBe(PB.locomotionRole(g.player.speed, g.player.isGrounded));
    expect(PB.locomotionRole(0, true)).toBe('idle');
    expect(PB.locomotionRole(2, true)).toBe('walk');
    expect(PB.locomotionRole(7, true)).toBe('run');
    expect(PB.locomotionRole(7, false)).toBe('jump');
  });

  it('fits the collision capsule to the character and blocks a taller body under a low beam', async () => {
    const collision = await import(join(DIR, 'src/game/three/collision.ts'));
    const scene = new THREE.Scene();
    const ground = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10));
    ground.position.y = -0.1;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 0.3));
    beam.position.y = 2;
    scene.add(collision.markWorldCollider(ground, 'ground'), collision.markWorldCollider(beam));
    const walk = (height: number, build: number) => {
      const size = PB.humanoidCollider({height, build});
      const player = new CH.CharacterController(size);
      scene.add(player.object);
      player.setColliders([ground, beam]);
      player.reset(0, 0, 2);
      for (let i = 0; i < 90; i++) player.update(1/60, { moveX: 0, moveZ: -1, sprint: false, jumpPressed: false, jumpHeld: false });
      expect(player.capsuleSize).toEqual(size);
      return player.object.position.z;
    };
    expect(PB.humanoidCollider()).toEqual({height: 1.8, radius: 0.4});
    expect(walk(1.6, 0.9)).toBeLessThan(-1);
    expect(walk(2, 1.1)).toBeGreaterThan(0);
  });

  it('uses controller water state to play swim and dive, then returns to dry locomotion', async () => {
    const g = game(); const k = knight();
    const body = PB.applyPlayerChoice(g.ctx, { model: 'knight' }, async () => ({ loadRequestedAsset: async () => k.handle }));
    await settle();
    const input = { moveX: 0, moveZ: 0, sprint: false, jumpPressed: false, jumpHeld: false };
    const check = (surface: number | null, role: string) => {
      g.player.setWater(surface);
      g.player.reset(0,0,0);
      g.player.update(1/60, input);
      body.update(1/60);
      expect(k.played.at(-1)).toBe(role);
    };
    check(1.2, 'swim');
    check(3, 'dive');
    check(null, 'idle');
    expect(PB.clipForMove(['SwimForward', 'Underwater'], 'swim')).toBe('SwimForward');
    expect(PB.clipForMove(['SwimForward', 'Underwater'], 'dive')).toBe('Underwater');
  });

  it('a character the game does not have: the kit person stays, and the game says why', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const load of [
      async () => null,                                                                                  // the game has no saved models at all
      async () => ({ loadRequestedAsset: async (_s: string, fallback: () => unknown) => fallback() }),    // not one of them
      async () => { throw new Error('offline'); },
    ]) {
      const g = game();
      const body = PB.applyPlayerChoice(g.ctx, { model: 'dragon' }, load);
      await settle();
      expect(body.showing).toBe('person');
      expect(g.hero.root.scale.x).toBe(1);
      expect(g.player.object.children).toEqual([g.hero.root]);
    }
    expect(said.mock.calls.flat().join(' ')).toMatch(/dragon/);
    said.mockRestore();
  });

  it('no model asked: nothing is loaded; and taking the model away brings the person back', async () => {
    const g = game(); const load = vi.fn(async () => null);
    expect(PB.applyPlayerChoice(g.ctx, { look: { shirt: 0xff0000 }, model: null }, load).showing).toBe('person');
    expect(PB.applyPlayerChoice(g.ctx, undefined, load).showing).toBe('person');
    expect(load).not.toHaveBeenCalled();
    const k = knight();
    const body = PB.applyPlayerChoice(g.ctx, { model: 'knight' }, async () => ({ loadRequestedAsset: async () => k.handle }));
    await settle();
    body.dispose();
    expect(k.handle.root.parent).toBeNull();
    expect(g.hero.root.scale.x).toBe(1);
  });
});

describe('🎨 the look of the kit person', () => {
  it('the shell builds its hero from the game\'s own look, and the starter passes it through', () => {
    const shell = pool.get('src/game/Game.ts')!.content;
    expect(shell).toMatch(/playerLook\?: HumanoidOptions/);
    expect(shell).toContain('...(options.playerLook || { ...(this.playerChoice?.look || {}), ...(options.playerColor !== undefined ? { shirt: options.playerColor } : {}) })');
    // The shell applies the choice itself (every game on it), and the open-world starter hands its player to the shell.
    expect(shell).toMatch(/this\.playerChoice = resolvePlayerChoice\(options\.player\)/);
    expect(shell).toMatch(/this\.playerModel = applyPlayerChoice\(this\.context, this\.playerChoice\)/);
    expect(shell).toMatch(/this\.playerModel\?\.update\(delta\)/);
    const starter = pool.get(OPEN_WORLD_STARTER_PATH)!.content;
    expect(starter).toMatch(/\.\.\.\(player \? \{ player \} : \{\}\)/);
    expect(starter).not.toMatch(/applyPlayerChoice\(/);
    const red = HU.createHumanoid({ height: 1.75, shirt: 0x2e5a87, ...{ shirt: 0xff0000, height: 2 } });
    // The person is one SkinnedMesh; the shirt colour lives in its procedural PBR atlas texture (torso band).
    let torsoRedCount = 0;
    let torsoBlueCount = 0;
    red.root.traverse((o: any) => {
      const tex = o.material?.map;
      if (!tex?.image?.data) return;
      const { data, width, height } = tex.image as { data: Uint8Array; width: number; height: number };
      const y0 = Math.floor(height * 0.12), y1 = Math.floor(height * 0.36);
      const x0 = Math.floor(width * 0.56), x1 = Math.floor(width * 0.90);
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const i = (y * width + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (r > 150 && g < 80 && b < 80) torsoRedCount++;
          if (b > 110 && r < 70) torsoBlueCount++;
        }
      }
    });
    expect(torsoRedCount).toBeGreaterThan(50);
    expect(torsoBlueCount).toBe(0);
  });
});

describe('📄 one file is the character — the user\'s, written once', () => {
  it('the mounted game reads its player from src/game/player.ts', () => {
    const app = openWorldAppSource({ city: true });
    expect(app).toContain("import { PLAYER } from './game/player';");
    expect(app).toContain('player={PLAYER}');
    expect(GAME_PLAYER_FILE_PATH).toBe('src/game/player.ts');
    expect(GAME_PLAYER_FILE_PATH_IN_GAME).toBe(GAME_PLAYER_FILE_PATH);
    expect(GAME_PLAYER_FILE).toMatch(/export const PLAYER: PlayerChoice = \{[\s\S]*look:[\s\S]*model: null/);
    expect(pool.has(GAME_PLAYER_FILE_PATH)).toBe(false);          // never a kit file: a refresh must not reset the user's character
  });
  it('the mount creates it only when it is not there', () => {
    const src = read('src/server/AgentV3/ToolDispatcher.ts');
    const at = src.indexOf('private async ensurePlayerFile(');
    expect(at).toBeGreaterThan(0);
    expect(src.slice(at, at + 500)).toMatch(/readFile\(this\.workspaceId, GAME_PLAYER_FILE_PATH\); return false; \}\s*catch \(error\) \{ if \(!isNotFoundError\(error\)\) throw error; \}\s*const playerFile = await this\.guardedWrite\(GAME_PLAYER_FILE_PATH, gamePlayerFileSource\(this\.workspaceId\),/);
    expect(src).toMatch(/await this\.ensurePlayerFile\(agent, 'generate_open_world'\)/);
  });
  it('spreads starter projects across seven stable playable looks', () => {
    expect(new Set(GAME_PLAYER_FILE_VARIANTS).size).toBe(7);
    const projects = Array.from({length: 48}, (_, i) => 'project-' + i);
    const sources = projects.map(gamePlayerFileSource);
    expect(new Set(sources).size).toBe(7);
    expect(new Set(sources.slice(0, 6)).size).toBeGreaterThan(1);
    expect(projects.map(gamePlayerFileSource)).toEqual(sources);
    expect(sources.every(source => source.includes('model: null') && source.includes('file: null'))).toBe(true);
  });
  it('the builder is told where the character lives on every turn of a game that has the file — and never otherwise', () => {
    expect(projectGrowthRules({ [GAME_PLAYER_FILE_PATH]: GAME_PLAYER_FILE })).toContain(GAME_PLAYER_RULE);
    expect(projectGrowthRules({ 'src/App.tsx': 'x' })).not.toContain('player.ts');
    expect(GAME_PLAYER_RULE).toMatch(/PLAYER\.look/);
    expect(GAME_PLAYER_RULE).toMatch(/add_library_models/);
    expect(GAME_PLAYER_RULE).toMatch(/PLAYER\.model/);
  });
});

describe('📚 picking the character from the library', () => {
  it('every model can be asked for as the player, by its exact library id; a map place cannot', () => {
    const rows = libraryBrowseRows(undefined, () => false);
    expect(rows.length).toBeGreaterThan(10);
    for (const r of rows.slice(0, 40)) {
      const text = useAsCharacterPrompt(r)!;
      expect(text).toContain(`library id: "${r.id}"`);
      expect(text).toMatch(/player character/);
      expect(text).not.toBe(addToGamePrompt(r));
    }
    for (const place of mapPlaceRows()) expect(useAsCharacterPrompt(place)).toBeNull();
  });
  it('the route sends the instruction and the screen offers the choice', () => {
    expect(read('src/server/routes/agentv3.ts')).toMatch(/characterPrompts: Object\.fromEntries\(result\.rows\.flatMap\(\(r\) => \{ const text = useAsCharacterPrompt\(r\)/);
    const body = { enabled: true, rows: [], total: 0, categories: [], prompts: { a: 'add' }, characterPrompts: { a: 'be', b: 7 } };
    expect(parseLibraryResponse(body)?.characterPrompts).toEqual({ a: 'be' });
    expect(parseLibraryResponse({ ...body, characterPrompts: undefined })?.characterPrompts).toEqual({});   // an older server is not an error
    const picker = read('src/components/agentv3/GameLibraryPicker.tsx');
    expect(picker).toContain('Use as my character');
    expect(picker).toMatch(/use === 'character' \? data\.characterPrompts\[row\.id\] : data\.prompts\[row\.id\]/);
  });
});

describe('🔒 the character file is changed freely and never lost', () => {
  it('an edit is allowed on any turn; a deletion is put back; the mount keeps reading it', async () => {
    const { growthVerdict, growthProtectedPaths, lostMount } = await import('../src/server/AgentV3/growthGuard');
    const files = { 'src/App.tsx': openWorldAppSource({ city: true }), 'src/game/features/index.ts': 'export const FEATURES = [];', [GAME_PLAYER_FILE_PATH]: GAME_PLAYER_FILE };
    expect(growthProtectedPaths(files)).toContain(GAME_PLAYER_FILE_PATH);
    const ask = { path: GAME_PLAYER_FILE_PATH, before: GAME_PLAYER_FILE, request: 'add coins', platformWrote: null };
    expect(growthVerdict({ ...ask, after: GAME_PLAYER_FILE.replace('0x2e5a87', '0xff0000') }).allow).toBe(true);
    const gone = growthVerdict({ ...ask, after: null });
    expect(gone.allow).toBe(false);
    expect(gone.restore).toBe(GAME_PLAYER_FILE);
    expect(lostMount(files['src/App.tsx'], files['src/App.tsx'].replace(' player={PLAYER}', ''))).toEqual(['player={PLAYER}']);
    // A game mounted before the character file existed has nothing to lose.
    expect(lostMount(files['src/App.tsx'].replace(' player={PLAYER}', ''), files['src/App.tsx'].replace(' player={PLAYER}', ''))).toEqual([]);
  });
});
