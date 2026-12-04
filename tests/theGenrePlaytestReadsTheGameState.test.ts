// 🎮 A READ-ONLY GAME STATE FOR THE GENRE PLAYTEST (game-maker plan P2, E3 item 4; owner-approved 2026-12-04).
//
// The playtest reads pixels and the round (window.__nbKit: status, score). A genre bot needs more to judge a genre:
// did the player move, did the enemy lose health, was a lap counted, which wave is it. window.__nbGame.state() is that
// snapshot — copies of numbers only, so reading it can never change the game — and window.__nbGame.report() lets a
// starter hand over what only it knows (lap, wave, ball).
//
// These tests run the REAL generated Game.ts and systems/entities.ts on a small fake DOM.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { generateGame3D } from '../src/server/lib/Game3DGenerator';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { generateGameController } from '../src/server/lib/GameControllerGenerator';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';
import { generateGameVfxAudio } from '../src/server/lib/GameVfxAudioGenerator';
import { generateGameSystems } from '../src/server/lib/GameSystemsGenerator';

const DIR = join(__dirname, `.tmp-game-state-hook-${process.pid}`);

// ── A DOM just big enough for the real shell and its real touch controls ─────────────────────────────
type Listener = (e: unknown) => void;
class FakeEl {
  children: FakeEl[] = [];
  parentElement: FakeEl | null = null;
  className = '';
  textContent = '';
  type = '';
  tabIndex = -1;
  width = 0;
  height = 0;
  style: Record<string, string> = {};
  attrs: Record<string, string> = {};
  private listeners = new Map<string, Listener[]>();
  classList = {
    add: (...c: string[]) => { const set = new Set(this.className.split(' ').filter(Boolean)); c.forEach((x) => set.add(x)); this.className = [...set].join(' '); },
    remove: (...c: string[]) => { this.className = this.className.split(' ').filter((x) => x && !c.includes(x)).join(' '); },
    contains: (c: string) => this.className.split(' ').includes(c),
  };
  constructor(public tag: string) {}
  appendChild(c: FakeEl) { c.parentElement = this; this.children.push(c); return c; }
  removeChild(c: FakeEl) { this.children = this.children.filter((x) => x !== c); c.parentElement = null; return c; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  setPointerCapture() { /* captured */ }
  focus() { /* focused */ }
  getBoundingClientRect() { return { left: 0, top: 0, right: 844, bottom: 390, width: 844, height: 390 }; }
  getContext() { return { createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => undefined }; }
  addEventListener(t: string, fn: Listener) { this.listeners.set(t, [...(this.listeners.get(t) ?? []), fn]); }
  removeEventListener(t: string, fn: Listener) { this.listeners.set(t, (this.listeners.get(t) ?? []).filter((f) => f !== fn)); }
  fire(t: string, e: unknown) { for (const f of this.listeners.get(t) ?? []) f(e); }
  all(cls: string): FakeEl[] { return [...(this.classList.contains(cls) ? [this] : []), ...this.children.flatMap((c) => c.all(cls))]; }
}

// The shell's WebGL- and audio-facing layers are replaced by stand-ins; EVERYTHING that decides where the
// camera goes and which way the car turns is the real generated code: Game.ts, camera.ts, objects.ts,
// input.ts, touchControls.ts, character.ts, motor.ts, humanoid.ts.
const STUBS: Record<string, string> = {
  'src/game/three/renderer.ts':
    'export function createRenderer(): any { return { render() { (globalThis as any).__frames = ((globalThis as any).__frames ?? 0) + 1; }, dispose() {}, shadowMap: {}, getPixelRatio: () => 1, setPixelRatio() {} }; }\n'
    + 'export function handleResize(): () => void { return () => {}; }\n',
  'src/game/three/lighting.ts':
    "import * as THREE from 'three';\nexport type LightingPresetName = string;\n"
    + 'export interface AppliedLighting { key: THREE.DirectionalLight }\n'
    + 'export function applyLighting(scene: THREE.Scene): AppliedLighting { const key = new THREE.DirectionalLight(); scene.add(key); return { key }; }\n'
    + 'export function followShadow(): void {}\n',
  'src/game/core/loop.ts':
    'export class GameLoop {\n'
    + '  constructor(private readonly update: (dt: number) => void, private readonly render: (alpha: number, frameDelta: number) => void) {}\n'
    + '  running = false;\n  start(): void { this.running = true; }\n  stop(): void { this.running = false; }\n  setPaused(): void {}\n'
    + '  step(n = 1, dt = 1 / 60): void { for (let i = 0; i < n; i++) { this.update(dt); this.render(1, dt); } }\n}\n',
  'src/game/core/meta.ts':
    'export function startMeta(): void {}\nexport function mountMetaToasts(): () => void { return () => {}; }\n'
    + 'export const combo = { update(): void {}, break(): void {} };\n',
  'src/game/fx/particles.ts': 'export class ParticleSystem { addTo(): void {} update(): void {} dispose(): void {} }\n',
  'src/game/fx/audio.ts': 'export const audio = { unlock(): void {}, setListener(): void {}, stopAll(): void {}, setVolume(): void {} };\n',
  'src/game/fx/feedback.ts': 'export function bindGameFeedback(): () => void { return () => {}; }\n',
};

/* eslint-disable @typescript-eslint/no-explicit-any */
let SHELL: any; let STATE: any; let ENT: any;

beforeAll(async () => {
  (globalThis as any).document = { createElement: (t: string) => new FakeEl(t), addEventListener: () => {}, removeEventListener: () => {}, hidden: false };
  (globalThis as any).window = Object.assign(new FakeEl('window'), { innerWidth: 800, innerHeight: 600, devicePixelRatio: 1, matchMedia: () => ({ matches: true }) });
  (globalThis as any).getComputedStyle = (el: FakeEl) => ({ position: el.style.position || 'static' });
  for (const r of [generateGameRuntime(), generateGame3D(), generateGameController(), generateGameVfxAudio(), generateGameShell(), generateGameSystems()]) {
    for (const [p, c] of Object.entries(r.files)) { const f = join(DIR, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, c); }
  }
  for (const [p, c] of Object.entries(STUBS)) writeFileSync(join(DIR, p), c);
  STATE = await import(join(DIR, 'src/game/core/state.ts'));
  SHELL = await import(join(DIR, 'src/game/Game.ts'));
  ENT = await import(join(DIR, 'src/game/systems/entities.ts'));
});
afterAll(() => {
  rmSync(DIR, { recursive: true, force: true });
  for (const k of ['document', 'window', 'getComputedStyle', '__frames']) delete (globalThis as any)[k];
});
beforeEach(() => { STATE.setStatus('menu'); });

const make = (setup?: (ctx: any) => void) => new SHELL.Game({ container: new FakeEl('div'), setup: (ctx: any) => { setup?.(ctx); return []; } });
const hook = () => (globalThis as any).window.__nbGame;

describe('🎮 window.__nbGame.state(): a read-only snapshot for the genre playtest', () => {
  it('the shell publishes the hook; dispose removes it', () => {
    const game = make();
    expect(typeof hook()?.state).toBe('function');
    game.dispose();
    expect(hook()).toBeUndefined();
  });

  it('reports status, score, level, health, lives and the player position (copies, not the live objects)', () => {
    const game = make();
    game.player.object.position.set(3, 0, -7);
    const s = hook().state();
    expect(s).toMatchObject({ status: STATE.state.status, score: STATE.state.score, level: STATE.state.level, health: STATE.state.health, lives: STATE.state.lives });
    expect(s.player).toEqual({ x: 3, y: 0, z: -7 });
    s.player.x = 999;                       // changing the snapshot does not move the player
    expect(game.player.object.position.x).toBe(3);
    expect(s.lap).toBeNull(); expect(s.wave).toBeNull(); expect(s.ball).toBeNull();
    game.dispose();
  });

  it('characters from systems/entities.ts: kind, hostile, alive, position and health; enemies = live hostiles', () => {
    let npcs: any;
    const game = make((ctx) => { npcs = new ENT.Entities(ctx); npcs.spawn({ x: 5, z: 5, kind: 'enemy', hostile: true, health: 40 }); npcs.spawn({ x: -5, z: 2, kind: 'villager', hostile: false }); });
    let s = hook().state();
    const enemy = s.actors.find((a: any) => a.kind === 'enemy');
    const villager = s.actors.find((a: any) => a.kind === 'villager');
    expect(enemy).toMatchObject({ hostile: true, alive: true, maxHealth: 40 });
    expect(enemy.health).toBe(40);
    expect(villager).toMatchObject({ hostile: false });
    expect(s.enemies).toBe(1);
    npcs.damage(npcs.all.find((e: any) => e.kind === 'enemy'), 15);
    s = hook().state();
    expect(s.actors.find((a: any) => a.kind === 'enemy').health).toBe(25);
    game.dispose();
  });

  it('a starter reports lap, wave and ball; bad values are ignored (null), copies are returned', () => {
    const game = make();
    hook().report({ lap: 2, wave: 5, ball: { x: 1, y: 2, z: 3 } });
    let s = hook().state();
    expect([s.lap, s.wave, s.ball]).toEqual([2, 5, { x: 1, y: 2, z: 3 }]);
    s.ball.x = 50;
    expect(hook().state().ball.x).toBe(1);
    hook().report({ lap: 'three', ball: { x: NaN, y: 0, z: 0 } });
    s = hook().state();
    expect(s.lap).toBeNull(); expect(s.ball).toBeNull();
    hook().report(null);
    game.dispose();
  });

  it('an entities list that throws, or an old one without health, never breaks the snapshot', () => {
    const game = make();
    (globalThis as any).window.__nbEntities = () => { throw new Error('boom'); };
    expect(hook().state().actors).toEqual([]);
    (globalThis as any).window.__nbEntities = () => ({ list: [['enemy', 1, 1, 1, 0, 1, 1], 'junk'] });
    const s = hook().state();
    expect(s.actors).toEqual([{ kind: 'enemy', hostile: true, alive: true, position: { x: 1, y: 0, z: 1 }, health: null, maxHealth: null }]);
    delete (globalThis as any).window.__nbEntities;
    game.dispose();
  });
});
