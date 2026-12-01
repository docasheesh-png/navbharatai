/**
 * A bullet stops at the first solid thing it meets (owner 2026-12-01).
 * Hitscan and a fast projectile (one 10 FPS step) are fired at a thin wall, a car, a tree and a
 * closed door, each with a character behind it. The character takes no damage and the impact is on
 * the obstacle. An open door lets the shot through. pierce is off unless the user asked.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import { generateGame3D } from '../src/server/lib/Game3DGenerator';
import { generateGameSystems } from '../src/server/lib/GameSystemsGenerator';
import { generateGameShell } from '../src/server/lib/GameShellGenerator';
import { generateAssetModelLoader } from '../src/server/lib/GameAssetRuntimeGenerator';
import { standInSource } from '../src/server/AgentV3/gameAssets/standInObject';
import { BULLET_COLLISION_RULE, missingBulletCollision } from '../src/server/AgentV3/bulletCollisionRule';
import { GAME_ENTITIES } from '../src/server/lib/GameEntitiesGenerator';

/* eslint-disable @typescript-eslint/no-explicit-any */
const DIR = join(__dirname, `.tmp-bullets-${process.pid}`);
let B: any; let P: any; let COL: any; let EV: any; let OBJ: any; let HOUSE: any; let CRATE: any;
beforeAll(async () => {
  const crate = standInSource('crate', {
    version: 1, label: 'Crate',
    parts: [{ id: 'body', geometry: { kind: 'box', size: [1, 1, 1] }, position: [0, 0.5, 0], rotation: [0, 0, 0], color: '#888888', roughness: 0.6, metalness: 0.1 }],
  });
  const files: Record<string, string> = {
    ...generateGameRuntime().files, ...generateGame3D().files, ...generateGameSystems().files, ...generateGameShell().files,
    'src/game/generatedObjects/crate.ts': crate,
  };
  for (const [p, c] of Object.entries(files)) { mkdirSync(dirname(join(DIR, p)), { recursive: true }); writeFileSync(join(DIR, p), c); }
  B = await import(join(DIR, 'src/game/play/bulletCollision.ts'));
  P = await import(join(DIR, 'src/game/systems/projectile.ts'));
  COL = await import(join(DIR, 'src/game/three/collision.ts'));
  EV = await import(join(DIR, 'src/game/core/events.ts'));
  OBJ = await import(join(DIR, 'src/game/three/objects.ts'));
  HOUSE = await import(join(DIR, 'src/game/three/buildings.ts'));
  CRATE = await import(join(DIR, 'src/game/generatedObjects/crate.ts'));
}, 120_000);
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

function characterAt(z: number, x = 0) {
  return { hp: 100, body: { position: { x, y: 1, z }, radius: 0.4, ref: null as { hp: number } | null } };
}
function apply(impact: { damage: boolean }, hp: { hp: number }) {
  if (impact.damage) hp.hp -= 25;
}

function hitscanAt(scene: THREE.Scene, from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, target: { position: any; radius: number }, pierce = false) {
  const impacts: any[] = [];
  const off = EV.events.on('PROJECTILE_HIT_WORLD', (p: any) => impacts.push(p.position));
  const shot = B.hitscan(scene, from, dir, 30, [target], { pierce });
  off();
  return { shot, impacts };
}

function projectileAt(scene: THREE.Scene, from: any, dir: any, target: any, pierce = false) {
  const impacts: any[] = [];
  const off = EV.events.on('PROJECTILE_HIT_WORLD', (p: any) => impacts.push(p.position));
  const ps = new P.ProjectileSystem(4);
  ps.fire({ position: from, direction: dir, speed: 170, damage: 25, silent: true, pierce });
  const world = B.worldBlocker(scene);
  const hits = ps.update(0.1, [target], world);
  off();
  P.bindBulletWorld(null);
  return { hits, impacts, active: ps.activeCount };
}

describe('a bullet stops at the first solid', () => {
  it('hitscan and a 10 FPS projectile stop at a thin wall and the target takes no damage', () => {
    const scene = new THREE.Scene();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.04));
    wall.position.set(0, 1, 4);
    scene.add(COL.markWorldCollider(wall));
    const hp = characterAt(10);
    const target = hp.body;
    const scan = hitscanAt(scene, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, target);
    apply(scan.shot, hp);
    expect(scan.shot.kind).toBe('world');
    expect(scan.shot.damage).toBe(false);
    expect(scan.shot.point.z).toBeGreaterThan(3.9);
    expect(scan.shot.point.z).toBeLessThan(4.1);
    expect(scan.impacts).toHaveLength(1);
    expect(hp.hp).toBe(100);
    const fast = projectileAt(scene, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, target);
    expect(fast.hits).toHaveLength(0);
    expect(fast.active).toBe(0);
    expect(fast.impacts[0].z).toBeGreaterThan(3.9);
    expect(fast.impacts[0].z).toBeLessThan(4.1);
    expect(hp.hp).toBe(100);
  });

  it('a car, a tree and a generated stand-in each stop the shot in front of the target', () => {
    for (const place of [
      () => { const car = OBJ.createCar(); car.position.set(0, 0, 6); return car; },
      () => { const tree = OBJ.createTree({ seed: 3, height: 6 }); tree.position.set(0, 0, 6); return tree; },
      () => { const crate = CRATE.createCrate(); crate.position.set(0, 0, 6); return crate; },
    ]) {
      const scene = new THREE.Scene();
      scene.add(place());
      const hp = characterAt(14);
      const scan = hitscanAt(scene, { x: 0, y: 0.8, z: 0 }, { x: 0, y: 0, z: 1 }, hp.body);
      apply(scan.shot, hp);
      expect(scan.shot.kind).toBe('world');
      expect(scan.shot.point.z).toBeLessThan(10);
      expect(hp.hp).toBe(100);
      const fast = projectileAt(scene, { x: 0, y: 0.8, z: 0 }, { x: 0, y: 0, z: 1 }, hp.body);
      expect(fast.hits).toHaveLength(0);
      expect(fast.impacts[0].z).toBeLessThan(10);
      expect(hp.hp).toBe(100);
    }
  });

  it('a closed door stops the shot, and an open door lets it through the doorway', () => {
    const scene = new THREE.Scene();
    const house = HOUSE.createEnterableHouse({ width: 8, depth: 10, storeys: 1 });
    scene.add(house);
    const door = HOUSE.houseDoor(house);
    const from = { x: 0, y: 1.2, z: 8 };
    const dir = { x: 0, y: 0, z: -1 };
    const hp = characterAt(2);
    const closed = hitscanAt(scene, from, dir, hp.body);
    apply(closed.shot, hp);
    expect(closed.shot.kind).toBe('world');
    expect(closed.shot.point.z).toBeGreaterThan(4.5);
    expect(hp.hp).toBe(100);
    const closedFast = projectileAt(scene, from, dir, hp.body);
    expect(closedFast.hits).toHaveLength(0);
    expect(hp.hp).toBe(100);
    door.setOpen(true);
    for (let i = 0; i < 90; i++) door.update(1 / 60);
    expect(door.isOpen).toBe(true);
    const open = hitscanAt(scene, from, dir, hp.body);
    apply(open.shot, hp);
    expect(open.shot.kind).toBe('character');
    expect(open.shot.damage).toBe(true);
    expect(hp.hp).toBe(75);
  });

  it('a distant action-town house and indoor furniture are colliders', () => {
    const scene = new THREE.Scene();
    const town = HOUSE.createActionTown(100, 7);
    scene.add(town.root);
    const hp = characterAt(-100, -118);
    const scan = hitscanAt(scene, { x: -118, y: 1.2, z: -132 }, { x: 0, y: 0, z: 1 }, hp.body);
    apply(scan.shot, hp);
    expect(scan.shot.kind).toBe('world');
    expect(scan.shot.point.z).toBeLessThan(-110);
    expect(hp.hp).toBe(100);
    const inside = new THREE.Scene();
    inside.add(HOUSE.createEnterableHouse({ width: 8, depth: 10 }));
    const furniture = COL.worldColliders(inside).filter((mesh: THREE.Object3D) => mesh.userData.furniture);
    expect(furniture.length).toBeGreaterThan(0);
  });

  it('an enemy cannot see the player through a wall', () => {
    const scene = new THREE.Scene();
    expect(B.lineOfSight(scene, { x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.2, z: 8 })).toBe(true);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.2));
    wall.position.set(0, 1.5, 4);
    scene.add(COL.markWorldCollider(wall));
    expect(B.lineOfSight(scene, { x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.2, z: 8 })).toBe(false);
    expect(GAME_ENTITIES).toContain('lineOfSight(this.host.scene, eyes, chest)');
  });

  it('wallbang works only when the shot opts in', () => {
    const scene = new THREE.Scene();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.2));
    wall.position.set(0, 1, 4);
    scene.add(COL.markWorldCollider(wall));
    const hp = characterAt(8);
    const blocked = hitscanAt(scene, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, hp.body, false);
    apply(blocked.shot, hp);
    expect(hp.hp).toBe(100);
    const through = hitscanAt(scene, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, hp.body, true);
    apply(through.shot, hp);
    expect(through.shot.kind).toBe('character');
    expect(hp.hp).toBe(75);
    const fast = projectileAt(scene, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, hp.body, true);
    expect(fast.hits).toHaveLength(1);
    expect(fast.hits[0].damage).toBe(25);
  });

  it('forgetting the world argument still stops, once the shell has armed the scene', () => {
    const scene = new THREE.Scene();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.2));
    wall.position.set(0, 1, 4);
    scene.add(COL.markWorldCollider(wall));
    B.armBulletCollision(scene);
    const ps = new P.ProjectileSystem(2);
    ps.fire({ position: { x: 0, y: 1, z: 0 }, direction: { x: 0, y: 0, z: 1 }, speed: 170, silent: true });
    const hits = ps.update(0.1, [characterAt(10).body]);
    expect(hits).toHaveLength(0);
    expect(ps.activeCount).toBe(0);
    P.bindBulletWorld(null);
    expect(generateGameShell().files['src/game/Game.ts']).toContain('armBulletCollision(this.scene)');
    expect(generateAssetModelLoader({})).toContain("'car'");
  });

  it('the prompt, the validator and CLAUDE.md keep the rule', () => {
    expect(BULLET_COLLISION_RULE).toContain('hitscan');
    expect(BULLET_COLLISION_RULE).toContain('lineOfSight');
    expect(readFileSync('CLAUDE.md', 'utf8')).toContain('This rule must never be removed');
    expect(readFileSync('CLAUDE.md', 'utf8')).toContain('src/game/play/bulletCollision.ts');
    const gun = { 'src/game/Shooter.ts': 'const gun = new Weapon("rifle");' };
    expect(missingBulletCollision('a shooting game', gun)).toContain('BULLETS PASS THROUGH WALLS');
    expect(missingBulletCollision('a shooting game', { ...gun, 'src/game/Game.ts': 'armBulletCollision(scene);' })).toBe('');
    expect(missingBulletCollision('a puzzle', { 'src/game/Board.ts': 'export const tiles = 8;' })).toBe('');
    const piercing = { 'src/game/Shooter.ts': 'gun.fire({ pierce: true });\nhitscan(scene, a, b, 10);' };
    expect(missingBulletCollision('add a rifle', piercing)).toContain('BULLETS PIERCE WITHOUT BEING ASKED');
    expect(missingBulletCollision('give the rifle wallbang', piercing)).not.toContain('PIERCE');
  });
});
