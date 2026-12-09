// AN ARMED HERO KEEPS ITS FACE ON THE TARGET (admin 2026-12-09, every game, verbatim: "jab aim enemy ki taraf hai, joystick
// ko opposite move karaye, to character ka face enemy ki taraf rahna chahiye, fire karte hoye, agar hath me gun nahi hai, to
// abhi ke jaise enemy ko peeth dikha ke bhaga sakte hai, hath me gun hai to character backword move hona chahiye joystick
// piche khichne se … sabhi games ke liye").
//
// The class: the hero faced WHERE IT WALKED unless Aim was held, so a hero holding a gun turned its back on the enemy the
// moment the joystick pulled away and ran off with the gun pointing behind it. Now, with a gun or a bow in the hand and the
// camera behind the hero, the body faces where the camera looks and the joystick moves it around that: back is a step
// backwards (the stride plays in reverse), sideways is a strafe. Empty-handed (or holding a bat, a ball) it turns and runs
// exactly as before. Measured on the REAL generated kit, written to a temp dir and imported.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { generateGame3D } from '../src/server/lib/Game3DGenerator';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { generateGameController } from '../src/server/lib/GameControllerGenerator';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';
import { generateGameVfxAudio } from '../src/server/lib/GameVfxAudioGenerator';

const DIR = join(__dirname, `.tmp-armed-facing-${process.pid}`);
class FakeEl {
  children: FakeEl[] = []; parentElement: FakeEl | null = null; className = ''; textContent = ''; type = ''; tabIndex = -1;
  width = 0; height = 0; style: Record<string, string> = {}; attrs: Record<string, string> = {};
  listeners = new Map<string, Array<(e: unknown) => void>>();
  classList = {
    add: (...c: string[]) => { const set = new Set(this.className.split(' ').filter(Boolean)); c.forEach((x) => set.add(x)); this.className = [...set].join(' '); },
    remove: (...c: string[]) => { this.className = this.className.split(' ').filter((x) => x && !c.includes(x)).join(' '); },
    contains: (c: string) => this.className.split(' ').includes(c),
  };
  constructor(public tag: string) {}
  appendChild(c: FakeEl) { c.parentElement = this; this.children.push(c); return c; }
  removeChild(c: FakeEl) { this.children = this.children.filter((x) => x !== c); return c; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  getAttribute(k: string) { return this.attrs[k] ?? null; }
  setPointerCapture() { /* captured */ }
  focus() { /* focused */ }
  getBoundingClientRect() { return { left: 0, top: 0, right: 844, bottom: 390, width: 844, height: 390 }; }
  getContext() { return { createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => undefined }; }
  addEventListener(t: string, fn: (e: unknown) => void) { this.listeners.set(t, [...(this.listeners.get(t) ?? []), fn]); }
  removeEventListener(t: string, fn: (e: unknown) => void) { this.listeners.set(t, (this.listeners.get(t) ?? []).filter((f) => f !== fn)); }
  dispatch(t: string, e: Record<string, unknown> = {}) { for (const fn of [...(this.listeners.get(t) ?? [])]) fn({ preventDefault() {}, pointerId: 1, button: 0, buttons: 0, ...e }); }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
// WebGL, audio and the frame clock are stand-ins; the input, the touch HUD, the camera, the body and the shell are real.
const STUBS: Record<string, string> = {
  'src/game/three/renderer.ts':
    'export function createRenderer(): any { return { render() {}, dispose() {}, shadowMap: {}, getPixelRatio: () => 1, setPixelRatio() {} }; }\n'
    + 'export function handleResize(): () => void { return () => {}; }\n',
  'src/game/three/lighting.ts':
    "import * as THREE from 'three';\nexport type LightingPresetName = string;\n"
    + 'export interface AppliedLighting { key: THREE.DirectionalLight }\n'
    + 'export function applyLighting(scene: THREE.Scene): AppliedLighting { const key = new THREE.DirectionalLight(); scene.add(key); return { key }; }\n'
    + 'export function followShadow(): void {}\n',
  'src/game/core/loop.ts':
    'export class GameLoop {\n  running = false; paused = false;\n'
    + '  constructor(private readonly update: (dt: number) => void, private readonly render: (alpha: number, frameDelta: number) => void) {}\n'
    + '  start(): void { this.running = true; }\n  stop(): void { this.running = false; }\n  setPaused(p: boolean): void { this.paused = p; }\n'
    + '  step(n = 1, dt = 1 / 60): void { for (let i = 0; i < n; i++) { if (!this.paused) this.update(dt); this.render(1, dt); } }\n}\n',
  'src/game/fx/particles.ts': 'export class ParticleSystem { addTo(): void {} update(): void {} dispose(): void {} burst(): void {} }\n',
  'src/game/fx/audio.ts': "export type SoundCategory = 'music' | 'sfx' | 'ui';\nexport const audio = { unlock(): void {}, setListener(): void {}, stopAll(): void {}, setVolume(): void {}, play(): () => void { return () => {}; }, playMusic(): void {}, stopMusic(): void {}, duckMusic(): void {} };\n",
};

let SHELL: any; let O: any; let H: any; let PB: any;

beforeAll(async () => {
  (globalThis as any).localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  (globalThis as any).document = {
    createElement: (t: string) => new FakeEl(t), addEventListener: () => {}, removeEventListener: () => {}, hidden: false,
    querySelector: () => null,
  };
  (globalThis as any).window = Object.assign(new FakeEl('window'), { innerWidth: 800, innerHeight: 600, devicePixelRatio: 1, matchMedia: () => ({ matches: false }) });
  (globalThis as any).getComputedStyle = (el: FakeEl) => ({ position: el.style.position || 'static' });
  for (const r of [generateGameRuntime(), generateGame3D(), generateGameController(), generateGameVfxAudio(), generateGameShell()]) {
    for (const [p, c] of Object.entries(r.files)) { const f = join(DIR, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, c); }
  }
  for (const [p, c] of Object.entries(STUBS)) writeFileSync(join(DIR, p), c);
  SHELL = await import(join(DIR, 'src/game/Game.ts'));
  O = await import(join(DIR, 'src/game/three/objects.ts'));
  H = await import(join(DIR, 'src/game/three/humanoid.ts'));
  PB = await import(join(DIR, 'src/game/play/playerBody.ts'));
}, 120_000);
afterAll(() => {
  rmSync(DIR, { recursive: true, force: true });
  for (const k of ['document', 'window', 'getComputedStyle', 'localStorage']) delete (globalThis as any)[k];
});

/** A game on flat ground; holds = what the hero carries from the start (PLAYER.holds.right). */
function play(holds: string | null, extra: Record<string, unknown> = {}): any {
  const container = new FakeEl('div');
  const ground = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(400, 1, 400), new THREE.MeshBasicMaterial()); m.position.y = -0.5; return m; };
  const game = new SHELL.Game({ container, ...(holds ? { player: { holds: { right: holds } } } : {}), startScreen: false, setup: (ctx: any) => { const g = ground(); ctx.scene.add(g); return [g]; }, ...extra });
  game.start();
  game.loop.step(30);
  return game;
}
/** Hold a movement key for n steps (the joystick pushed that way). */
function hold(game: any, code: string, n = 90): void {
  game.canvas.dispatch('keydown', { code, repeat: false });
  game.loop.step(n);
}
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** Where the camera looks, as a heading (every model faces +Z). */
const lookHeading = (game: any) => { const l = game.rig.camera.getWorldDirection(new THREE.Vector3()); return Math.atan2(l.x, l.z); };
const moveHeading = (game: any) => { const v = game.player.velocity; return Math.atan2(v.x, v.z); };

describe('🔫 a gun in the hand: the face stays on the target, the joystick moves the body around it', () => {
  it('🔴 joystick pulled back (S) → it walks backwards, still facing where the camera aims, the stride in reverse', () => {
    const game = play('assault rifle');
    hold(game, 'KeyS');
    expect(Math.hypot(game.player.velocity.x, game.player.velocity.z), 'it is moving').toBeGreaterThan(1);
    expect(angle(moveHeading(game), lookHeading(game)), 'it moves AWAY from where the camera looks').toBeGreaterThan(2.8);
    expect(angle(game.hero.root.rotation.y, lookHeading(game)), 'and its face stays on the target').toBeLessThan(0.1);
    expect(game.hero.backwards(), 'the stride plays backwards').toBe(true);
    game.dispose();
  });

  it('sideways (D) → a strafe: it faces the target and walks forwards-legged, not backwards', () => {
    const game = play('pistol');
    hold(game, 'KeyD');
    expect(angle(moveHeading(game), lookHeading(game))).toBeGreaterThan(1.3);
    expect(angle(game.hero.root.rotation.y, lookHeading(game))).toBeLessThan(0.1);
    expect(game.hero.backwards()).toBe(false);
    game.dispose();
  });

  it('forwards (W) → it walks toward the target the ordinary way', () => {
    const game = play('assault rifle');
    hold(game, 'KeyW');
    expect(angle(game.hero.root.rotation.y, lookHeading(game))).toBeLessThan(0.1);
    expect(game.hero.backwards()).toBe(false);
    game.dispose();
  });

  it('a gun handed to the hero DURING play (a pickup) arms it the same way — not only PLAYER.holds', () => {
    const game = play(null);
    const rifle = O.createWeapon({ kind: 'rifle' });
    rifle.root.userData.nbSubject = 'rifle';
    game.hero.hold(rifle.root, 'rifle');
    expect(game.hero.armed()).toBe(true);
    hold(game, 'KeyS');
    expect(angle(game.hero.root.rotation.y, lookHeading(game))).toBeLessThan(0.1);
    expect(game.hero.backwards()).toBe(true);
    game.hero.hold(null);
    expect(game.hero.armed(), 'empty hand again: not armed').toBe(false);
    game.dispose();
  });
});

describe('🏃 empty-handed (or a bat, a ball): it turns and runs where it is pushed, exactly as before', () => {
  it('no gun, S → it turns its back to the camera and runs, the stride forwards', () => {
    const game = play(null);
    hold(game, 'KeyS');
    expect(angle(game.hero.root.rotation.y, moveHeading(game)), 'it faces where it runs').toBeLessThan(0.1);
    expect(angle(game.hero.root.rotation.y, lookHeading(game)), 'which is away from the camera').toBeGreaterThan(2.8);
    expect(game.hero.backwards()).toBe(false);
    game.dispose();
  });

  it('a cricket bat is not a gun: S still turns and runs', () => {
    const game = play('cricket bat');
    expect(game.hero.armed()).toBe(false);
    hold(game, 'KeyS');
    expect(angle(game.hero.root.rotation.y, moveHeading(game))).toBeLessThan(0.1);
    game.dispose();
  });

  it('a top-down camera has no "behind the hero" to aim along: even with a gun it faces where it walks', () => {
    const game = play('pistol', { camera: 'top-down' });
    hold(game, 'KeyS');
    expect(angle(game.hero.root.rotation.y, moveHeading(game))).toBeLessThan(0.1);
    game.dispose();
  });
});

describe('🦵 the humanoid plays a negative speed as the same stride, reversed', () => {
  it('update(dt, -v) moves the legs the opposite way to update(dt, +v), at the same size', () => {
    const fwd = H.createHumanoid({});
    const back = H.createHumanoid({});
    fwd.update(0.12, 3, true);
    back.update(0.12, -3, true);
    const a = fwd.joints.leftHip.rotation.x, b = back.joints.leftHip.rotation.x;
    expect(Math.abs(a)).toBeGreaterThan(0.05);
    expect(b).toBeCloseTo(-a, 5);
    expect(back.backwards()).toBe(true);
    expect(fwd.backwards()).toBe(false);
  });
});

describe('🧍 a model in the hero\'s place (the user\'s own .glb) steps back the same way', () => {
  it('backwards(true) plays its walk clip in reverse; a one-shot punch still plays forwards; backwards(false) restores it', async () => {
    const scene = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.4));
    mesh.name = 'Body';
    scene.add(mesh);
    const clip = (name: string) => new THREE.AnimationClip(name, 0.5, [new THREE.NumberKeyframeTrack('Body.position[y]', [0, 0.5], [0, 0.1])]);
    const gltf = { scene, animations: [clip('Walk'), clip('Punch')] };
    const c = PB.createPlayerCharacter(new THREE.Group(), { file: '/models/me.glb' }, () => {}, { file: async () => gltf });
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    expect(c.showing).toBe('model');
    const actions: Record<string, THREE.AnimationAction> = {};
    const original = THREE.AnimationMixer.prototype.clipAction;
    const spy = (THREE.AnimationMixer.prototype as any).clipAction = function (this: THREE.AnimationMixer, cl: any, ...rest: any[]) { const a = (original as any).call(this, cl, ...rest); actions[cl.name] = a; return a; };
    try {
      expect(c.move('walk')).toBe(true);
      expect(actions.Walk.timeScale).toBe(1);
      c.backwards(true);
      expect(actions.Walk.timeScale, 'the walk plays backwards').toBe(-1);
      c.act('punch');
      expect(actions.Punch.timeScale, 'a punch while stepping back is still a punch').toBe(1);
      for (let i = 0; i < 20; i++) c.update(0.1);        // the punch ends
      expect(c.move('walk')).toBe(true);
      expect(actions.Walk.timeScale, 'back to the walk, still stepping back').toBe(-1);
      c.backwards(false);
      expect(actions.Walk.timeScale, 'forwards again').toBe(1);
    } finally {
      THREE.AnimationMixer.prototype.clipAction = original;
      void spy;
    }
    c.dispose();
  });
});
