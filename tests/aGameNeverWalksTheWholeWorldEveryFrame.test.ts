// A GAME NEVER WALKS THE WHOLE WORLD EVERY FRAME (admin 2026-12-13, verbatim: "navbharatai me jab koi game banaya jata hai,
// to woh hang hota hai … aise fix karo, ki bade se bada game bhi hang na kare").
//
// Measured on a generated open-world game (city + town + village, 100 houses, 60 characters) at phone CPU speed: every
// character, the camera, every vehicle and the physics each walked the WHOLE scene graph on every step to collect the
// colliders, and the doors, the house roofs and the actions walked it again. The class: a per-frame cost that grows with
// the size of the world times the number of things moving in it — so a bigger game was a slower game. Now the scene graph
// carries a version, the lists are kept until it changes, and collider matrices are refreshed once per step. These tests
// run the REAL generated kit and count the walks.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { generateGame3D } from '../src/server/lib/Game3DGenerator';
import { recipeFilePool } from '../src/server/lib/gameRecipeLayers';

const DIR = join(__dirname, `.tmp-no-world-walk-${process.pid}`);
/* eslint-disable @typescript-eslint/no-explicit-any */
let C: any;
beforeAll(async () => {
  for (const [p, c] of Object.entries(generateGame3D().files)) { const f = join(DIR, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, c); }
  C = await import(join(DIR, 'src/game/three/collision.ts'));
}, 120_000);
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

const box = () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
/** A world of n solid things in groups, plus a ground. */
function world(n = 200) {
  const scene = new THREE.Scene();
  const ground = C.markWorldCollider(box(), 'ground');
  scene.add(ground);
  const solids: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) { const g = new THREE.Group(); const m = C.markWorldCollider(box()); m.position.x = i * 3; g.add(m); scene.add(g); solids.push(m); }
  return { scene, ground, solids };
}
/** How many times the scene's top level was walked: every full collection reads scene.children once. */
function countWalks(scene: THREE.Scene, run: () => void): number {
  const children = scene.children;
  let reads = 0;
  Object.defineProperty(scene, 'children', { configurable: true, get() { reads++; return children; } });
  try { run(); } finally { Object.defineProperty(scene, 'children', { configurable: true, writable: true, value: children }); }
  return reads;
}

describe('🧱 the colliders are collected once, not once per mover per step', () => {
  it('🔴 100 reads by 20 movers with nothing changed walk the world at most once', () => {
    const { scene, solids } = world();
    const movers = Array.from({ length: 20 }, () => { const o = new THREE.Group(); scene.add(o); return o; });
    C.worldColliders(scene);                              // the first read builds the list
    const walks = countWalks(scene, () => {
      for (let stepNo = 0; stepNo < 5; stepNo++) { C.collisionStep(); for (const m of movers) expect(C.worldColliders(scene, [], m).length).toBe(solids.length + 1); }
    });
    expect(walks, 'the scene was walked again although nothing in it changed').toBeLessThanOrEqual(1);
  });

  it('a thing added, removed or marked is seen on the very next read', () => {
    const { scene, solids } = world(10);
    expect(C.worldColliders(scene).length).toBe(11);
    const wall = C.markWorldCollider(box());
    scene.add(wall);
    expect(C.worldColliders(scene)).toContain(wall);
    scene.remove(wall);
    expect(C.worldColliders(scene)).not.toContain(wall);
    const late = box();
    solids[0].parent!.add(late);                          // nested, not marked yet
    expect(C.worldColliders(scene)).not.toContain(late);
    C.markWorldCollider(late);                            // marked while already in the scene
    expect(C.worldColliders(scene)).toContain(late);
    C.markWorldCollider(late, 'none');
    expect(C.worldColliders(scene)).not.toContain(late);
    solids[1].removeFromParent();
    expect(C.worldColliders(scene)).not.toContain(solids[1]);
    scene.clear();
    expect(C.worldColliders(scene).length).toBe(0);
  });

  it('a mover never collides with its own body, and the ground is left out when asked', () => {
    const { scene, ground, solids } = world(5);
    const car = new THREE.Group();
    const shell = C.markWorldCollider(box());
    car.add(shell); scene.add(car);
    const all = C.worldColliders(scene);
    expect(all).toContain(shell);
    const mine = C.worldColliders(scene, [], car);
    expect(mine).not.toContain(shell);
    expect(mine.length).toBe(all.length - 1);
    expect(C.worldColliders(scene, [], undefined, false)).not.toContain(ground);
    const extra = box();                                  // a collider the mover was handed, not in the scene
    expect(C.worldColliders(scene, [extra], car)).toContain(extra);
    expect(C.worldColliders(scene, [extra], car)).not.toContain(shell);
    expect(C.worldColliders(scene)).toContain(solids[0]);
  });

  it('a collider that moved is read at its new place after the next step', () => {
    const { scene, solids } = world(3);
    C.collisionStep(); C.worldColliders(scene);
    solids[0].position.set(50, 0, 7);
    C.collisionStep();
    C.worldColliders(scene);
    expect(new THREE.Vector3().setFromMatrixPosition(solids[0].matrixWorld).x).toBeCloseTo(50);
  });

  it('a flag set by hand on a placed object (no add, no mark call) is still found within a quarter second', () => {
    vi.useFakeTimers({ toFake: ['performance', 'Date'] });
    try {
      const { scene } = world(3);
      const byHand = box();
      scene.add(byHand);
      expect(C.worldColliders(scene)).not.toContain(byHand);
      byHand.userData.navbharatWorldCollider = 'solid';
      vi.advanceTimersByTime(300);
      expect(C.worldColliders(scene)).toContain(byHand);
    } finally { vi.useRealTimers(); }
  });
});

describe('🚪 things a game looks up every frame are found once and kept', () => {
  it('sceneObjects walks once for many asks, and again only when the scene changes', () => {
    const { scene } = world(50);
    const tagged = new THREE.Group(); tagged.userData.tag = true; scene.add(tagged);
    const test = (o: THREE.Object3D) => o.userData.tag === true;
    expect(C.sceneObjects(scene, 'tagged', test)).toEqual([tagged]);
    const walks = countWalks(scene, () => { for (let i = 0; i < 100; i++) expect(C.sceneObjects(scene, 'tagged', test).length).toBe(1); });
    expect(walks).toBe(0);
    const second = new THREE.Group(); second.userData.tag = true; scene.add(second);
    expect(C.sceneObjects(scene, 'tagged', test).length).toBe(2);
  });
});

describe('🔒 census: no kit file walks the whole scene in a per-frame path', () => {
  // A NEW scene.traverse( in the kit fails here until it uses sceneObjects() / worldColliders(), or is listed with why it
  // is not a per-frame path.
  const ALLOWED: Record<string, string> = {
    'src/game/Game.ts': 'dispose(): frees every geometry once, when the game is torn down',
    'src/game/play/actions.ts': 'nearestObject(): on a button press (pick up, sit, open), never per frame',
    'src/game/three/realism.ts': 'applyRealism(): once, when the real graphics are switched on',
  };
  it('every scene.traverse( left in the kit is a one-time or on-press walk, named here', () => {
    const offenders: string[] = [];
    for (const [path, entry] of recipeFilePool()) {
      if (!/^src\/game\//.test(path) || /\.test\.tsx?$/.test(path)) continue;
      const hits = (entry.content.match(/\bscene\.traverse\(/g) ?? []).length;
      if (hits > (ALLOWED[path] ? 1 : 0)) offenders.push(`${path} (${hits})`);
    }
    expect(offenders, 'use sceneObjects(scene, key, test) from three/collision.ts instead of walking the scene').toEqual([]);
  });
  it('the readers use the shared lists, and the shell opens each step', () => {
    const pool = recipeFilePool();
    const src = (p: string) => pool.get(p)!.content;
    expect(src('src/game/three/buildings.ts')).toMatch(/sceneObjects\(scene, 'nb-enterable-houses'/);
    expect(src('src/game/play/actions.ts')).toMatch(/sceneObjects\(ctx\.scene, 'nb-actors'/);
    expect(src('src/game/Game.ts')).toMatch(/private fixedUpdate\(delta: number\): void \{\s*collisionStep\(\);/);
  });
});
