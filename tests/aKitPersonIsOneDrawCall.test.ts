// A KIT PERSON IS ONE DRAW CALL (Q-3814, admin 2026-12-13: "navbharatai me jab koi game banaya jata hai, to woh hang
// hota hai … bade se bada game bhi hang na kare").
//
// Measured on a generated open-world game at phone CPU speed: a kit person was 16 meshes with 16 geometries of its own,
// so 20 people were 320 draw calls — over the platform's own budget-phone limit (BUDGET_PHONE.calls = 300) before any
// world was drawn — and three walked, projected and sorted each one every frame.
//
// THE CLASS: the cost of a person grows with the number of parts it is drawn from. These tests run the humanoid module
// the generated game runs (written to disk, imported with real three) and hold that a person is one mesh on its joints,
// that the mesh follows the joints, that a ray still hits the part where the pose has put it, and that a crowd stays
// inside the phone budget and shares its vertex data.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { generateGame3D } from '../src/server/lib/Game3DGenerator';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { BUDGET_PHONE } from '../src/server/AgentV3/gamePlaytest';

const DIR = join(__dirname, `.tmp-one-draw-call-${process.pid}`);
/* eslint-disable @typescript-eslint/no-explicit-any */
let H: any;

beforeAll(async () => {
  (globalThis as any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => undefined }) }) };
  for (const r of [generateGame3D(), generateGameRuntime()]) {
    for (const [p, c] of Object.entries(r.files)) { const f = join(DIR, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, c); }
  }
  H = await import(join(DIR, 'src/game/three/humanoid.ts'));
});
afterAll(() => { rmSync(DIR, { recursive: true, force: true }); delete (globalThis as any).document; });

const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
};
/** The highest point of the vertices that follow one joint, where the pose has them now (world space). */
function reachOf(person: any, joint: THREE.Object3D): THREE.Box3 {
  const body = meshesOf(person.root)[0] as THREE.SkinnedMesh;
  person.root.updateMatrixWorld(true);
  body.skeleton.update();
  const bone = body.skeleton.bones.indexOf(joint as THREE.Bone);
  const index = body.geometry.getAttribute('skinIndex'), box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < index.count; i++) {
    if (index.getX(i) !== bone) continue;
    body.getVertexPosition(i, v);
    box.expandByPoint(v.applyMatrix4(body.matrixWorld));
  }
  return box;
}

describe('a kit person is one draw call', () => {
  it('is one skinned mesh whose bones are the joints the pose code turns', () => {
    const p = H.createHumanoid({ height: 1.8 });
    const meshes = meshesOf(p.root);
    expect(meshes, 'one mesh, so one draw call').toHaveLength(1);
    const body = meshes[0] as THREE.SkinnedMesh;
    expect(body.isSkinnedMesh).toBe(true);
    expect(Array.isArray(body.material)).toBe(false);
    for (const name of ['hips', 'chest', 'head', 'leftShoulder', 'rightElbow', 'leftHip', 'rightKnee']) {
      expect(body.skeleton.bones, name + ' is a bone').toContain(p.joints[name]);
    }
    // Skin weights are normalized across every vertex, with smooth multi-bone blending near joints.
    const w = body.geometry.getAttribute('skinWeight');
    let blended = 0;
    for (let i = 0; i < w.count; i++) {
      const sum = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i);
      expect(sum).toBeCloseTo(1, 4);
      if (w.getY(i) > 0.05) blended++;
    }
    expect(blended, 'joint vertices blend across adjacent bones').toBeGreaterThan(50);
    const tris = body.geometry.getIndex()!.count / 3;
    expect(tris, 'sculpted body has rich shape within phone budget').toBeGreaterThan(1800);
    expect(tris, 'stays well inside phone triangle budget').toBeLessThan(6500);
  });

  it('the mesh follows the joints: a raised arm is raised, a walk moves the legs', () => {
    const p = H.createHumanoid({ height: 1.8 });
    const before = reachOf(p, p.joints.rightElbow);
    p.joints.rightShoulder.rotation.x = -Math.PI;                 // the arm straight up
    const after = reachOf(p, p.joints.rightElbow);
    expect(after.max.y - before.max.y, 'the forearm went up with the shoulder').toBeGreaterThan(0.5);
    const q = H.createHumanoid({ height: 1.8 });
    const still = reachOf(q, q.joints.leftKnee).getCenter(new THREE.Vector3());
    let moved = 0;
    for (let i = 0; i < 20; i++) { q.update(1 / 30, 3, true); moved = Math.max(moved, reachOf(q, q.joints.leftKnee).getCenter(new THREE.Vector3()).distanceTo(still)); }
    expect(moved, 'the shin swings in a walk').toBeGreaterThan(0.05);
  });

  it('a ray hits the part where the pose has put it, and misses where it was', () => {
    const p = H.createHumanoid({ height: 1.8 });
    p.root.position.set(10, 0, 5);
    p.root.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    // Through the chest, from the front.
    ray.set(new THREE.Vector3(10, 1.2, 15), new THREE.Vector3(0, 0, -1));
    const chest = ray.intersectObject(p.root, true)[0];
    expect(chest, 'a bullet through the chest hits').toBeTruthy();
    expect(chest.distance).toBeGreaterThan(9.5); expect(chest.distance).toBeLessThan(10);
    expect(chest.face!.normal.z, 'the hit faces the shooter').toBeGreaterThan(0.9);
    // Over the head: nothing.
    ray.set(new THREE.Vector3(10, 2.2, 15), new THREE.Vector3(0, 0, -1));
    expect(ray.intersectObject(p.root, true)).toHaveLength(0);
    // The arm straight up now reaches that height, and the ray that missed now hits.
    const side = p.joints.rightShoulder.getWorldPosition(new THREE.Vector3()).x;
    ray.set(new THREE.Vector3(side, 2.2, 15), new THREE.Vector3(0, 0, -1));
    expect(ray.intersectObject(p.root, true)).toHaveLength(0);
    p.joints.rightShoulder.rotation.x = -Math.PI;
    p.root.updateMatrixWorld(true);
    expect(ray.intersectObject(p.root, true).length, 'the raised arm is hit').toBeGreaterThan(0);
    // A ray that stops short of the body does not report it.
    ray.set(new THREE.Vector3(10, 1.2, 15), new THREE.Vector3(0, 0, -1)); ray.far = 5;
    expect(ray.intersectObject(p.root, true)).toHaveLength(0);
  });

  it('keeps the look it was asked for, and a crowd of one build shares its vertex data', () => {
    const red = H.createHumanoid({ height: 1.7, shirt: 0xff0000 }), blue = H.createHumanoid({ height: 1.7, shirt: 0x0000ff });
    const a = meshesOf(red.root)[0].geometry, b = meshesOf(blue.root)[0].geometry;
    expect(a.getAttribute('position'), 'one copy of the shape for both').toBe(b.getAttribute('position'));
    expect(a.getIndex()).toBe(b.getIndex());
    const mA = meshesOf(red.root)[0].material as THREE.MeshStandardMaterial;
    const mB = meshesOf(blue.root)[0].material as THREE.MeshStandardMaterial;
    expect(mA.map, 'realistic look uses a PBR atlas texture').toBeTruthy();
    expect(mA.map).not.toBe(mB.map);
    const sampleShirt = (mat: THREE.MeshStandardMaterial) => {
      const img = (mat.map as THREE.DataTexture).image as { data: Uint8Array; width: number; height: number };
      const px = Math.floor(img.width * 0.85), py = Math.floor(img.height * 0.72);
      const o = (py * img.width + px) * 4;
      return [img.data[o], img.data[o + 1], img.data[o + 2]];
    };
    const [rr, , rb] = sampleShirt(mA);
    const [br, , bb] = sampleShirt(mB);
    expect(rr, 'red shirt atlas carries red').toBeGreaterThan(rb + 100);
    expect(bb, 'blue shirt atlas carries blue').toBeGreaterThan(br + 100);
    // A taller person is its own shape.
    expect(meshesOf(H.createHumanoid({ height: 1.2 }).root)[0].geometry.getAttribute('position')).not.toBe(a.getAttribute('position'));
  });

  it('a hundred people cost a third of the budget phone\'s draw calls, and holding a thing adds only the thing', () => {
    let calls = 0;
    for (let i = 0; i < 100; i++) calls += meshesOf(H.createHumanoid({ height: 1.75 }).root).length;
    expect(calls).toBe(100);
    expect(calls).toBeLessThan(BUDGET_PHONE.calls / 2);
    const p = H.createHumanoid();
    const bat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.8, 0.05), new THREE.MeshStandardMaterial());
    p.hold(bat, 'bat');
    expect(meshesOf(p.root)).toHaveLength(2);
    expect(meshesOf(p.joints.rightHand), 'it is in the hand, not welded into the body').toContain(bat);
  });

  it('is never culled while any pose is on the screen, and frees what it made', () => {
    const p = H.createHumanoid({ height: 1.8 });
    const body = meshesOf(p.root)[0] as THREE.SkinnedMesh;
    p.die(true);
    for (let i = 0; i < 60; i++) p.update(1 / 30, 0, true);
    const lying = new THREE.Box3();
    for (const bone of body.skeleton.bones) lying.union(reachOf(p, bone));
    const sphere = body.boundingSphere!.clone().applyMatrix4(body.matrixWorld);
    for (const corner of [lying.min, lying.max]) expect(sphere.containsPoint(corner), 'a body lying down is inside the culling sphere').toBe(true);
    let freed = 0;
    body.geometry.addEventListener('dispose', () => { freed++; });
    p.dispose();
    expect(freed).toBe(1);
  });
});
