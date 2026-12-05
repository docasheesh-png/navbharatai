// A PHONE AIMS LIKE THE MOUSE, AND THE BODY AIMS WITH THE CAMERA (PUBG-style game autopsy, 2026-12-05).
//
// Two linked defects, one class — "the ONE aim state reached only one of its readers":
//   (a) a touch player could fire but never aim: the right mouse button (and the left trigger) pressed the 'aim' action, and
//       the touch HUD had no control on it at all, so on a phone the shoulder camera never moved in;
//   (b) aiming zoomed the camera in and the hero's arms stayed down: Game.ts handed the aim to the camera rig
//       (rig.setAiming) and never to the body — humanoid.ts had a working aim pose that nothing in the shell ever called.
// Now the phone's Aim button presses the SAME 'aim' action the mouse does, and the body takes its aim from the camera's
// own answer (rig.aiming), so the view, the zoom and the pose cannot disagree. Every reader is measured here on the REAL
// generated kit (written to a temp dir and imported), not on a copy of it.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { generateGame3D } from '../src/server/lib/Game3DGenerator';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { generateGameController } from '../src/server/lib/GameControllerGenerator';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';
import { generateGameVfxAudio } from '../src/server/lib/GameVfxAudioGenerator';
import { recipeFilePool } from '../src/server/lib/gameRecipeLayers';

const DIR = join(__dirname, `.tmp-phone-aim-${process.pid}`);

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

let SHELL: any; let STATE: any; let O: any; let H: any;
let touchScreen = true;

beforeAll(async () => {
  (globalThis as any).localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  (globalThis as any).document = {
    createElement: (t: string) => new FakeEl(t), addEventListener: () => {}, removeEventListener: () => {}, hidden: false,
    querySelector: () => null,
  };
  (globalThis as any).window = Object.assign(new FakeEl('window'), { innerWidth: 800, innerHeight: 600, devicePixelRatio: 1, matchMedia: () => ({ matches: touchScreen }) });
  (globalThis as any).getComputedStyle = (el: FakeEl) => ({ position: el.style.position || 'static' });
  for (const r of [generateGameRuntime(), generateGame3D(), generateGameController(), generateGameVfxAudio(), generateGameShell()]) {
    for (const [p, c] of Object.entries(r.files)) { const f = join(DIR, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, c); }
  }
  for (const [p, c] of Object.entries(STUBS)) writeFileSync(join(DIR, p), c);
  SHELL = await import(join(DIR, 'src/game/Game.ts'));
  STATE = await import(join(DIR, 'src/game/core/state.ts'));
  O = await import(join(DIR, 'src/game/three/objects.ts'));
  H = await import(join(DIR, 'src/game/three/humanoid.ts'));
}, 120_000);
afterAll(() => {
  rmSync(DIR, { recursive: true, force: true });
  for (const k of ['document', 'window', 'getComputedStyle', 'localStorage']) delete (globalThis as any)[k];
});

const all = (el: FakeEl): FakeEl[] => [el, ...el.children.flatMap(all)];
const buttonFor = (container: FakeEl, action: string): FakeEl | undefined => all(container).find((e) => e.tag === 'button' && e.attrs['data-action'] === action);
/** The right hand's height above the player's feet, in metres. */
const handHeight = (game: any): number => {
  game.hero.root.updateWorldMatrix(true, true);
  return game.hero.joints.rightHand.getWorldPosition(new THREE.Vector3()).y - game.player.object.getWorldPosition(new THREE.Vector3()).y;
};
function armed(extra: Record<string, unknown> = {}): { game: any; container: FakeEl } {
  const container = new FakeEl('div');
  const ground = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(200, 1, 200), new THREE.MeshBasicMaterial()); m.position.y = -0.5; return m; };
  const game = new SHELL.Game({ container, player: { holds: { right: 'assault rifle' } }, startScreen: false, setup: (ctx: any) => { const g = ground(); ctx.scene.add(g); return [g]; }, ...extra });
  game.start();
  game.loop.step(30);
  return { game, container };
}

describe('📱 (a) the phone has an Aim button, on the SAME aim the right mouse button presses', () => {
  it('holding a gun: Fire, Zoom and Aim are drawn; Aim is a toggle (aria-pressed), labelled in English', () => {
    const { game, container } = armed();
    const aim = buttonFor(container, 'aim');
    expect(aim, 'a touch player with a gun gets an Aim button').toBeTruthy();
    expect(aim!.textContent).toBe('Aim');
    expect(aim!.attrs['aria-pressed']).toBe('false');
    expect(buttonFor(container, 'attack')!.textContent).toBe('Fire');
    expect(buttonFor(container, 'zoom')).toBeTruthy();
    game.dispose();
  });

  it('🔴 tap Aim → the aim action is down, the camera aims and narrows, the arms come up; tap again → all back', () => {
    const { game, container } = armed();
    const aim = buttonFor(container, 'aim')!;
    const restHand = handHeight(game);
    const baseFov = game.rig.camera.fov;
    expect(game.rig.aiming).toBe(false);
    expect(game.hero.aiming()).toBe(false);

    aim.dispatch('pointerdown');
    aim.dispatch('pointerup');                        // a tap, not a hold: it stays latched after the finger leaves
    game.loop.step(60);
    expect(game.input.isDown('aim'), 'the Aim button presses the same action as the right mouse button').toBe(true);
    expect(aim.attrs['aria-pressed']).toBe('true');
    expect(aim.classList.contains('down')).toBe(true);
    expect(game.rig.aiming, 'the shoulder camera aims').toBe(true);
    expect(game.rig.camera.fov, 'the view narrows').toBeLessThan(baseFov * 0.9);
    expect(game.hero.aiming(), 'the body takes the camera\'s aim').toBe(true);
    const aimHand = handHeight(game);
    expect(aimHand, `the gun hand rises above the hip carry (${restHand.toFixed(2)} m → ${aimHand.toFixed(2)} m)`).toBeGreaterThan(restHand + 0.25);

    aim.dispatch('pointerdown');
    aim.dispatch('pointerup');
    game.loop.step(60);
    expect(game.input.isDown('aim')).toBe(false);
    expect(aim.attrs['aria-pressed']).toBe('false');
    expect(game.rig.aiming).toBe(false);
    expect(game.rig.camera.fov).toBeCloseTo(baseFov, 3);
    expect(game.hero.aiming()).toBe(false);
    expect(Math.abs(handHeight(game) - restHand), "the arms are back down (only the idle sway differs)").toBeLessThan(0.05);
    game.dispose();
  });

  it('with a REAL rifle in the hand, aiming puts it at the shoulder and points it where the crosshair looks', () => {
    const { game, container } = armed();
    const rifle = O.createWeapon({ kind: 'rifle' });
    game.hero.hold(rifle.root);
    game.loop.step(5);
    const carry = handHeight(game);
    buttonFor(container, 'aim')!.dispatch('pointerdown');
    game.loop.step(90);
    const aimed = handHeight(game);
    expect(aimed, `rifle hand: low ready ${carry.toFixed(2)} m → shouldered ${aimed.toFixed(2)} m`).toBeGreaterThan(carry + 0.25);
    game.hero.root.updateWorldMatrix(true, true);
    const grip = rifle.root.getWorldPosition(new THREE.Vector3());
    const tip = rifle.muzzle.getWorldPosition(new THREE.Vector3());
    const gun = tip.sub(grip).setY(0).normalize();
    const look = game.rig.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    expect(gun.dot(look), 'the rifle points the way the camera aims').toBeGreaterThan(0.95);
    game.dispose();
  });

  it('turning the camera while aiming turns the body with it (a strafe keeps the gun on the target)', () => {
    const { game, container } = armed();
    buttonFor(container, 'aim')!.dispatch('pointerdown');
    game.rig.look(-1.2 / 0.0025, 0);                  // the view swings 1.2 rad
    game.loop.step(90);
    const look = game.rig.camera.getWorldDirection(new THREE.Vector3());
    const facing = game.hero.root.rotation.y;
    const want = Math.atan2(look.x, look.z);
    expect(Math.abs(Math.atan2(Math.sin(facing - want), Math.cos(facing - want)))).toBeLessThan(0.05);
    game.dispose();
  });

  it('a latched Aim is let go when play stops, so the next round does not open zoomed in', () => {
    const { game, container } = armed();
    const aim = buttonFor(container, 'aim')!;
    aim.dispatch('pointerdown');
    game.loop.step(2);
    expect(game.input.isDown('aim')).toBe(true);
    STATE.state.status = 'gameover';
    game.loop.step(2);
    expect(game.input.isDown('aim')).toBe(false);
    expect(aim.attrs['aria-pressed']).toBe('false');
    STATE.state.status = 'playing';
    game.dispose();
  });

  it('no gun and no shoulder camera: no Aim button (there is nothing to aim); shoulderCamera alone gets one', () => {
    const bare = new FakeEl('div');
    const g1 = new SHELL.Game({ container: bare, setup: () => [] });
    expect(buttonFor(bare, 'aim')).toBeUndefined();
    g1.dispose();
    const shoulder = new FakeEl('div');
    const g2 = new SHELL.Game({ container: shoulder, shoulderCamera: true, setup: () => [] });
    expect(buttonFor(shoulder, 'aim')).toBeTruthy();
    expect(buttonFor(shoulder, 'attack')!.textContent, 'no gun: the Attack button stays Attack').not.toBe('Fire');
    g2.dispose();
  });
});

describe('🖱️ the desktop right mouse button drives the very same aim', () => {
  it('right button down → aim action, camera and body aim; up → back', () => {
    const { game } = armed();
    const canvas = (game as any).canvas;
    const restHand = handHeight(game);
    canvas.dispatch('mousedown', { button: 2, buttons: 2 });
    game.loop.step(60);
    expect(game.input.isDown('aim')).toBe(true);
    expect(game.rig.aiming).toBe(true);
    expect(game.hero.aiming()).toBe(true);
    expect(handHeight(game)).toBeGreaterThan(restHand + 0.25);
    canvas.dispatch('mouseup', { button: 2 });
    game.loop.step(60);
    expect(game.input.isDown('aim')).toBe(false);
    expect(game.rig.aiming).toBe(false);
    expect(game.hero.aiming()).toBe(false);
    game.dispose();
  });
});

describe('🧍 the body\'s aim is a pose, not a jolt', () => {
  it('aiming in mid-air does not play the landing squash (aim() used to tell the body it stood on the ground)', () => {
    const hero = H.createHumanoid();
    for (let i = 0; i < 30; i++) hero.update(1 / 60, 0, false);    // half a second in the air
    hero.aim(true);
    expect(hero.acting(), 'no landing pose from an aim press').toBeNull();
    expect(hero.aiming()).toBe(true);
  });

  it('calling aim(true) every step does not re-pose (only a change does)', () => {
    const hero = H.createHumanoid();
    hero.aim(true);
    const before = hero.joints.rightShoulder.rotation.x;
    hero.joints.rightShoulder.rotation.x = 0.123;
    hero.aim(true);
    expect(hero.joints.rightShoulder.rotation.x).toBe(0.123);
    hero.update(0, 0, true);
    expect(hero.joints.rightShoulder.rotation.x).toBeCloseTo(before, 6);
  });
});

describe('🔎 every kit humanoid that shoots also aims (the class, not the instance)', () => {
  it('a kit file that builds a humanoid and fires from it calls its aim pose too', () => {
    const shooters: string[] = [];
    for (const [path, file] of recipeFilePool()) {
      if (!/^src\/game\//.test(path) || /\.test\.tsx?$/.test(path)) continue;
      const src = file.content;
      const hasBody = /createHumanoid\(|\bhumanoid\b|\bthis\.hero\b/.test(src);
      const shoots = /act\([^)]*'fire'|\bhitPlayer\(|fireHandGun|WEAPON_FIRED/.test(src);
      if (hasBody && shoots && /createHumanoid|humanoid\?\.act|this\.hero/.test(src)) {
        shooters.push(path);
        expect(src, `${path} fires from a humanoid but never raises it into the aim pose (.aim(…))`).toMatch(/\.aim\(/);
      }
    }
    // The census must see the three known shooters, or it is checking nothing.
    expect(shooters).toEqual(expect.arrayContaining(['src/game/Game.ts', 'src/game/systems/entities.ts']));
    expect(shooters.some((p) => /royale/i.test(p))).toBe(true);
  });
});
