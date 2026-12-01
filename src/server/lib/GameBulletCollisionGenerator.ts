/**
 * BULLETS STOP AT THE FIRST SOLID (owner 2026-12-01). Hitscan and projectiles share this module.
 * A shot is a ray from where it was to where it is now, against every world collider. The nearest
 * hit wins. Damage is applied only when that hit is a character. A fast step cannot tunnel: the
 * ray covers the whole segment, not the endpoint. Piercing is off unless the shot says so.
 */
export const GAME_BULLET_BIND_PATH = 'src/game/play/bulletBind.ts';

/** No three.js. The projectile system and the collision module share it without importing each other. */
export const GAME_BULLET_BIND = String.raw`// The world query the shell installs. ProjectileSystem.update uses it when a caller forgets the argument.
export interface BulletPoint { x: number; y: number; z: number }
export type BulletWorldQuery = (from: BulletPoint, to: BulletPoint) => number | null;
let bound: BulletWorldQuery | null = null;
export function bindBulletWorld(query: BulletWorldQuery | null): void { bound = query; }
export function boundBulletWorld(): BulletWorldQuery | null { return bound; }
`;

export const GAME_BULLET_PATH = 'src/game/play/bulletCollision.ts';

export const GAME_BULLET = String.raw`// BULLETS STOP AT THE FIRST SOLID THING. Hitscan and projectiles both call this.
// Walls, houses, doors (as they are now), cars, trees, furniture, rocks, terrain and ground are
// world colliders. A character is damaged only when nothing solid is closer. Pass pierce only when
// the user asked for wallbang, piercing or x-ray bullets.
import * as THREE from 'three';
import { events } from '../core/events';
import { worldColliders } from '../three/collision';
import { vehicleBulletMeshes } from '../three/objects';
import { bindBulletWorld } from './bulletBind';

export interface BulletPoint { x: number; y: number; z: number }
export interface BulletCharacter { position: BulletPoint; radius: number; ref?: unknown }
export interface BulletImpact {
  kind: 'world' | 'character' | 'miss';
  point: BulletPoint;
  /** 0..1 along the segment. 1 when nothing was hit. */
  t: number;
  target?: BulletCharacter;
  /** True only when the first thing hit is a character. */
  damage: boolean;
}

const ray = new THREE.Raycaster();
const origin = new THREE.Vector3();
const end = new THREE.Vector3();
const direction = new THREE.Vector3();

function approach(p: BulletPoint, a: BulletPoint, b: BulletPoint): { distSq: number; t: number } {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const apx = p.x - a.x, apy = p.y - a.y, apz = p.z - a.z;
  const lenSq = abx * abx + aby * aby + abz * abz;
  let t = lenSq > 1e-12 ? (apx * abx + apy * aby + apz * abz) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
  return { distSq: dx * dx + dy * dy + dz * dz, t };
}

/** The first world collider on the segment, as a fraction 0..1, or null when the segment is clear. */
// The collider list is gathered by walking the whole scene. Every shot and every enemy look used to walk it again; now
// the list is kept per scene and gathered again after LIST_REFRESH_MS or when the scene's top level changes. Matrices are
// still read fresh each shot, so a door that just swung is where it is now.
const LIST_REFRESH_MS = 250;
const lists = new WeakMap<THREE.Object3D, { at: number; size: number; meshes: THREE.Mesh[] }>();
function topOf(object: THREE.Object3D): THREE.Object3D {
  let node = object;
  while (node.parent) node = node.parent;
  return node;
}
function collidersOf(scene: THREE.Object3D): THREE.Mesh[] {
  const now = Date.now();
  const kept = lists.get(scene);
  if (kept && now - kept.at < LIST_REFRESH_MS && kept.size === scene.children.length && kept.meshes.every((mesh) => topOf(mesh) === scene)) {
    for (const mesh of kept.meshes) mesh.updateWorldMatrix(true, false);
    return kept.meshes;
  }
  const meshes = worldColliders(scene).concat(vehicleBulletMeshes(scene));
  for (const mesh of meshes) mesh.updateWorldMatrix(true, false);
  lists.set(scene, { at: now, size: scene.children.length, meshes });
  return meshes;
}

export function firstSolid(scene: THREE.Object3D, from: BulletPoint, to: BulletPoint): { t: number; point: BulletPoint; object: THREE.Object3D } | null {
  const list = collidersOf(scene);
  origin.set(from.x, from.y, from.z);
  end.set(to.x, to.y, to.z);
  const span = origin.distanceTo(end);
  if (!(span > 1e-6) || !list.length) return null;
  direction.copy(end).sub(origin).divideScalar(span);
  ray.set(origin, direction);
  ray.near = 0;
  ray.far = span;
  const hit = ray.intersectObjects(list, false)[0];
  if (!hit) return null;
  const t = Math.max(0, Math.min(1, hit.distance / span));
  return { t, point: { x: hit.point.x, y: hit.point.y, z: hit.point.z }, object: hit.object };
}

/**
 * The world, for ProjectileSystem.update. Make it once with armBulletCollision; the shell does that
 * for every game. refreshSeconds 0 reads the colliders as they are now (a door that just moved).
 */
export function worldBlocker(scene: THREE.Object3D, _refreshSeconds = 0): (from: BulletPoint, to: BulletPoint) => number | null {
  return (from, to) => {
    const hit = firstSolid(scene, from, to);
    return hit ? hit.t : null;
  };
}

/** Arm every projectile in this game. A later update() that forgets the world argument still stops. */
export function armBulletCollision(scene: THREE.Object3D): (from: BulletPoint, to: BulletPoint) => number | null {
  const query = worldBlocker(scene, 0);
  bindBulletWorld(query);
  return query;
}

/** True when no solid collider stands between the two points. Enemies call this before they shoot. */
export function lineOfSight(scene: THREE.Object3D, from: BulletPoint, to: BulletPoint): boolean {
  return firstSolid(scene, from, to) === null;
}

/**
 * One shot along a ray. The nearest solid wins. pierce skips solids (only when the user asked).
 * A character behind a closer solid takes no damage, and the impact is on that solid.
 */
export function hitscan(
  scene: THREE.Object3D,
  from: BulletPoint,
  directionIn: BulletPoint,
  range: number,
  characters: readonly BulletCharacter[] = [],
  options: { pierce?: boolean } = {},
): BulletImpact {
  const len = Math.hypot(directionIn.x, directionIn.y, directionIn.z);
  const reach = Math.max(0, range);
  if (!(len > 1e-8) || !(reach > 0)) return { kind: 'miss', point: { ...from }, t: 1, damage: false };
  const to = {
    x: from.x + (directionIn.x / len) * reach,
    y: from.y + (directionIn.y / len) * reach,
    z: from.z + (directionIn.z / len) * reach,
  };
  const solid = options.pierce ? null : firstSolid(scene, from, to);
  let best: BulletCharacter | null = null;
  let bestT = Infinity;
  for (const character of characters) {
    const reachR = Math.max(0, character.radius);
    const found = approach(character.position, from, to);
    if (found.distSq > reachR * reachR || found.t >= bestT) continue;
    bestT = found.t;
    best = character;
  }
  if (solid && (!best || solid.t <= bestT)) {
    events.emit('PROJECTILE_HIT_WORLD', { position: solid.point });
    return { kind: 'world', point: solid.point, t: solid.t, damage: false };
  }
  if (best) {
    events.emit('PROJECTILE_HIT', { position: { ...best.position }, damage: 0 });
    return { kind: 'character', point: { ...best.position }, t: bestT, target: best, damage: true };
  }
  return { kind: 'miss', point: to, t: 1, damage: false };
}
`;
