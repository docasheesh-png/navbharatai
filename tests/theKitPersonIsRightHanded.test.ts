// 🫱 THE KIT PERSON IS RIGHT-HANDED (2026-12-03). The kit body faces +Z with +Y up, so its RIGHT is −X (right = forward ×
// up; a camera behind it sees −X on the screen's right). createHumanoid built its 'right' arm on +X — its anatomical LEFT —
// so a "right-handed" batsman, gunner or swordsman held everything in the left hand as the player saw it, while the move
// library and a model character's bones (both "-X its right") moved the other arm.
//
// The CLASS: a body or a pose that picks a hand side from a bare ±1 instead of the one source of truth, PERSON_RIGHT_X
// (humanoid.ts). These run the REAL generated kit with the real three.js, look at the held item through a real camera
// standing behind the person, for the player and for an enemy, and census every kit file for a side picked by hand.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { recipeFilePool } from '../src/server/lib/gameRecipeLayers';
import { GAME_PLAYER_BODY_PATH, GAME_PLAYER_FILE } from '../src/server/lib/GamePlayerBodyGenerator';

const DIR = join(__dirname, `.tmp-right-handed-${process.pid}`);
/* eslint-disable @typescript-eslint/no-explicit-any */
let HU: any; let OB: any; let PB: any;
const g = globalThis as any;
const hadWindow = 'window' in g;
beforeAll(async () => {
  for (const [p, f] of recipeFilePool()) if (/^src\/game\//.test(p) && !/\.test\.tsx?$/.test(p)) { mkdirSync(dirname(join(DIR, p)), { recursive: true }); writeFileSync(join(DIR, p), f.content); }
  writeFileSync(join(DIR, 'src/game/player.ts'), GAME_PLAYER_FILE);
  if (!hadWindow) g.window = { innerWidth: 800, innerHeight: 600, addEventListener() {}, removeEventListener() {} };
  HU = await import(join(DIR, 'src/game/three/humanoid.ts'));
  OB = await import(join(DIR, 'src/game/three/objects.ts'));
  PB = await import(join(DIR, GAME_PLAYER_BODY_PATH));
}, 120_000);
afterAll(() => { if (!hadWindow) delete g.window; rmSync(DIR, { recursive: true, force: true }); });

/**
 * Where a point shows on the screen of a camera standing behind a body (4 m back, 1.6 m up, looking where it looks):
 * + is right of the body's own centre line, in screen units. The body is turned to 'yaw' (rotation.y of a +Z model).
 */
function screenRightOf(body: THREE.Object3D, point: THREE.Vector3): number {
  body.updateWorldMatrix(true, true);
  const at = body.getWorldPosition(new THREE.Vector3());
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(body.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  cam.position.copy(at).addScaledVector(fwd, -4).setY(at.y + 1.6);
  cam.lookAt(at.clone().addScaledVector(fwd, 6).setY(at.y + 1.2));
  cam.updateMatrixWorld(true);
  const centre = at.clone().setY(point.y).project(cam);
  return point.clone().project(cam).x - centre.x;
}
const worldOf = (o: THREE.Object3D) => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()); };
const rifle = () => {
  const r = new THREE.Group();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.position.set(x, y, z); r.add(m); };
  box(0.06, 0.1, 0.9, 0, 0, 0); box(0.05, 0.03, 0.2, 0, 0, 0.5); box(0.04, 0.18, 0.06, 0, -0.12, -0.15); box(0.05, 0.22, 0.25, 0, -0.04, -0.42);
  return r;
};
const YAWS = [0, Math.PI, 1.1, -2.4];

describe('🔴 the held item is in the person\'s REAL right hand, as the player sees it', () => {
  it('PERSON_RIGHT_X is right = forward × up for a +Z body', () => {
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
    expect(HU.PERSON_RIGHT_X).toBe(Math.sign(right.x));
  });

  for (const kind of ['pistol', 'rifle', 'sword'] as const) {
    it(`the player holding the kit's own ${kind}: on the screen's right of a camera behind him, walking, at every heading`, () => {
      for (const yaw of YAWS) {
        const hero = HU.createHumanoid({ height: 1.8 });
        const scene = new THREE.Scene(); scene.add(hero.root);
        hero.root.position.set(3, 0, -7); hero.root.rotation.y = yaw;
        const weapon = OB.createWeapon({ kind });
        hero.hold(weapon.root);
        for (let i = 0; i < 30; i++) {
          hero.update(1 / 30, 2.5, true);
          const held = weapon.root.parent as THREE.Object3D;           // its grip frame: where the fist closes
          expect(screenRightOf(hero.root, worldOf(held)), `${kind}, yaw ${yaw}, frame ${i}`).toBeGreaterThan(0.02);
          expect(screenRightOf(hero.root, worldOf(hero.joints.rightHand)), 'the right hand itself').toBeGreaterThan(0.02);
          expect(screenRightOf(hero.root, worldOf(hero.joints.leftHand)), 'the left hand on the left').toBeLessThan(0);
        }
      }
    });
  }

  it('a rifle at the low ready and aimed: the gun hand on the right, the support hand on the left of it', () => {
    for (const aiming of [false, true]) {
      const hero = HU.createHumanoid({ height: 1.75 });
      hero.hold(rifle(), 'AK-47'); hero.aim(aiming);
      for (let i = 0; i < 20; i++) hero.update(1 / 30, 1.5, true);
      const gun = worldOf(hero.joints.rightHand), support = worldOf(hero.joints.leftHand);
      expect(screenRightOf(hero.root, gun), `aiming ${aiming}`).toBeGreaterThan(0.02);
      expect(screenRightOf(hero.root, support), `aiming ${aiming}`).toBeLessThan(screenRightOf(hero.root, gun));
    }
  });

  it('a kit-person ENEMY given a gun (holdInHand) holds it on its own right; its left hand holds on its left', () => {
    for (const yaw of YAWS) {
      const enemy = HU.createHumanoid({ height: 1.75, shirt: 0x7a1d1d });
      enemy.root.rotation.y = yaw;
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.22));
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.05));
      expect(PB.holdInHand(enemy, gun, 'right', 'pistol')).toBe(true);
      expect(PB.holdInHand(enemy, shield, 'left', 'shield')).toBe(true);
      enemy.update(1 / 30, 0, true);
      expect(screenRightOf(enemy.root, worldOf(gun.parent as THREE.Object3D)), `yaw ${yaw}`).toBeGreaterThan(0.02);
      expect(screenRightOf(enemy.root, worldOf(shield.parent as THREE.Object3D)), `yaw ${yaw}`).toBeLessThan(-0.02);
    }
  });

  it('a model character with no hand bone holds a right-hand item at its right side', () => {
    const statue = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.3)); m.position.y = 0.9; statue.add(m);
    statue.rotation.y = 0.7;
    const item = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.3));
    expect(PB.holdInHand(statue, item, 'right', 'pistol')).toBe(false);
    expect(screenRightOf(statue, worldOf(item.parent as THREE.Object3D))).toBeGreaterThan(0.02);
  });

  it('the kit person\'s joints and a model\'s shape-read bones agree on which arm is the right one', () => {
    const hero = HU.createHumanoid({ height: 1.8 });
    hero.root.updateWorldMatrix(true, true);
    const local = (o: THREE.Object3D) => hero.root.worldToLocal(worldOf(o));
    expect(Math.sign(local(hero.joints.rightShoulder).x)).toBe(HU.PERSON_RIGHT_X);
    expect(Math.sign(local(hero.joints.rightHip).x)).toBe(HU.PERSON_RIGHT_X);
    expect(Math.sign(local(hero.joints.leftShoulder).x)).toBe(-HU.PERSON_RIGHT_X);
    // An unnamed rig, its arm chains reaching out to −X and +X: the one on the person's right is read as the right arm.
    const rig = new THREE.Group();
    const bone = (x: number, y: number, z: number, parent: THREE.Object3D) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); return b; };
    const hips = bone(0, 1, 0, rig), chest = bone(0, 0.5, 0, hips);
    bone(0, 0.2, 0, chest);
    let r = bone(-0.15, 0, 0, chest); const rightEnd: THREE.Object3D[] = [r]; for (let i = 0; i < 3; i++) { r = bone(-0.25, 0, 0, r); rightEnd.push(r); }
    let l = bone(0.15, 0, 0, chest); for (let i = 0; i < 3; i++) l = bone(0.25, 0, 0, l);
    for (const s of [-1, 1]) { let k = bone(s * 0.1, 0, 0, hips); for (let i = 0; i < 2; i++) k = bone(0, -0.45, 0, k); }
    const found = PB.findBonesByShape(rig);
    expect(rightEnd).toContain(found.rightHand);
  });
});

describe('🔒 census: no kit body picks a hand side from a bare ±1', () => {
  const kit = [...recipeFilePool()].filter(([p]) => /^src\/game\//.test(p) && !/\.test\.tsx?$/.test(p)).map(([p, f]) => [p, f.content] as const);
  const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|[^:'"`])\/\/.*$/, '$1')).join('\n');

  it('every limb of every kit body is built on PERSON_RIGHT_X, never arm(1) / leg(-1)', () => {
    const offenders: string[] = [];
    for (const [p, src] of kit) {
      const code = stripComments(src);
      for (const m of code.matchAll(/\b(?:arm|leg|limb|hand)\(\s*[+-]?1(?:\.0)?\s*\)/g)) offenders.push(`${p}: ${m[0]}`);
      for (const m of code.matchAll(/\b(?:side|hand)\s*===\s*'(?:left|right)'\s*\?\s*[+-]?1(?:\.0)?\s*:\s*[+-]?1(?:\.0)?/g)) offenders.push(`${p}: ${m[0]}`);
    }
    expect(offenders, 'a side picked by a bare ±1 — read it from humanoid.ts PERSON_RIGHT_X').toEqual([]);
    const human = kit.find(([p]) => p === 'src/game/three/humanoid.ts')?.[1] ?? '';
    expect(human).toMatch(/const left = arm\(-RIGHT\), right = arm\(RIGHT\);/);
    expect(human).toMatch(/const leftLeg = leg\(-RIGHT\), rightLeg = leg\(RIGHT\);/);
    expect(human).toMatch(/const RIGHT = PERSON_RIGHT_X;/);
  });

  it('every sideways number in createHumanoid\'s poses goes through RIGHT (a twist, a sideways arm, a reach target)', () => {
    const human = kit.find(([p]) => p === 'src/game/three/humanoid.ts')?.[1] ?? '';
    const start = human.indexOf('export function createHumanoid(');
    expect(start).toBeGreaterThan(0);
    const body = stripComments(human.slice(start));
    const offenders: string[] = [];
    const lit = String.raw`-?\d*\.?\d+`;
    // Statements, and each branch of a ternary on its own: one branch through RIGHT does not excuse the other.
    for (const stmt of body.split(/;|\n| \? | : /)) {
      const s = stmt.trim();
      if (!s || /RIGHT/.test(s)) continue;
      // mix(arm, 'y' | 'z', <number>, …): an arm swung sideways or twisted.
      if (new RegExp(String.raw`mix\(\s*(?:RS|LS|RE|LE)\s*,\s*'[yz]'\s*,\s*${lit}`).test(s) && !new RegExp(String.raw`'[yz]'\s*,\s*-?0\s*,`).test(s)) offenders.push(s);
      // chest / hips / shoulder twisted or tipped by a number (zeroing it is fine, scaling it is fine).
      if (new RegExp(String.raw`\b(?:chest|hips|spine|shoulder|elbow)\.rotation\.[yz]\s*(?:\+|-)?=\s*(?!\s|0\s*$)(?=.*\d)`).test(s) && !/\*=/.test(s)) offenders.push(s);
      // shoulder.rotation.set(x, y, z) with a sideways y or z.
      const set = s.match(/\.rotation\.set\(([^,]+),([^,]+),([^)]+)\)/);
      if (set && (Number(set[2]) !== 0 || Number(set[3]) !== 0)) offenders.push(s);
      // a reach target or a direction in the body's own frame with a sideways x.
      const v = s.match(new RegExp(String.raw`new THREE\.Vector3\(\s*(${lit})\s*(?:\*[^,]*)?,`));
      if (v && Number(v[1]) !== 0) offenders.push(s);
    }
    expect(offenders, 'a sideways pose number authored for one side — multiply it by RIGHT').toEqual([]);
  });
});
