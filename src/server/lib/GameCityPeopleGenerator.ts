/**
 * PEOPLE IN THE CITY (admin 2026-11-21 plan: "people walking in the city"). The city had streets, buildings and traffic,
 * and its pavements were empty. This module walks people around the blocks on the pavements and across the streets —
 * only on the zebra crossings, only when the cars on that street have red now AND will still have red by the time the
 * walker is across, and only when no car is near the crossing. Cars give way to them too: pass people.bodies to
 * traffic.update as things to avoid.
 *
 * Drawn for budget phones: every walker is an instance of two shared meshes (body and head), so a crowd of a hundred is
 * two draw calls, not two thousand. They bob and sway as they walk.
 *
 * String.raw: no backticks and no dollar-brace sequences inside the module text.
 */
export const GAME_CITY_PEOPLE = String.raw`import * as THREE from 'three';
import { CITY_KERB, CITY_ROAD_Y, CITY_ZEBRA, type City, type CityPlan } from './city';
import { geometryTier, mergeGeometries, type GeometryTier } from './surfaces';

/** What the walkers need from city traffic (createCityTraffic returns it): the lights and where the cars are. */
export interface TrafficLike {
  lightAt(i: number, j: number, axis: 'x' | 'z', ahead?: number): string;
  /** Each vehicle, its length along its heading (a bus is 10 m; a crossing is judged by the whole body, not its centre). */
  cars: Array<{ object: THREE.Object3D; length?: number }>;
}

export interface CityPeopleOptions {
  /** People on the pavements (1 to 150, default 30). */
  count?: number;
  /** The city's traffic, so people cross on red and never in front of a car. */
  traffic?: TrafficLike | null;
  /** Walking speed, m/s (default 1.3). */
  speed?: number;
  /** Chance, at a corner, of crossing to the next block (default 0.35). */
  crossChance?: number;
  seed?: number;
  /**
   * 'light' (queue Q-2698: a device with no GPU or a weak phone): at most LIGHT_PEOPLE walkers, with plainer bodies and heads
   * (6-sided, not 8; a 6 x 4 head, not 10 x 8). 'full': up to 150. Left out: geometryTier().
   */
  tier?: GeometryTier;
  /**
   * The player cannot walk through people (pushOut keeps it a shoulder's width away). Default false: the crowd is scenery
   * unless the user asked for it to be solid ("log solid hon", "hero log ke aar paar na jaye").
   */
  solid?: boolean;
  /** A punch, a shot or a car knocks a person down (hitAt); they get up and walk on after DOWN_SECONDS. Default false. */
  hittable?: boolean;
}

/** How long a knocked-down person lies before getting up, seconds (a punch, a shot or a car — one number for every blow). */
export const DOWN_SECONDS = 6;
/** How far the player is kept from a person's centre when the crowd is solid, metres. */
export const PERSON_RADIUS = 0.45;

/** The most people a light-tier city walks, whatever count asked (a full-tier city keeps up to 150). */
export const LIGHT_PEOPLE = 12;

export type WalkerState = 'walk' | 'toCrossing' | 'wait' | 'cross' | 'leave' | 'down';

export interface Crossing {
  /** The near and far kerb on the zebra: a walker waits at a, crosses only the road, and steps off at b. */
  ax: number; az: number; bx: number; bz: number;
  node: [number, number];
  /** The axis the CARS on this street travel along — their light is the one that must be red. */
  axis: 'x' | 'z';
  to: [number, number];
}

export interface Walker {
  block: [number, number];
  /** Metres along the block's pavement loop. */
  s: number;
  dir: 1 | -1;
  speed: number;
  state: WalkerState;
  x: number; z: number; heading: number;
  crossing: Crossing | null;
  waited: number;
  /** Seconds left lying down after a hit (state 'down'); the state to go back to when up. */
  downFor?: number;
  upTo?: WalkerState;
  /** A stand-in body at the walker's feet — pass these to traffic.update so cars stop for people. */
  body: THREE.Object3D;
}

export interface CityPeople {
  root: THREE.Group;
  walkers: Walker[];
  bodies: THREE.Object3D[];
  /** Advance. avoid: what people must not walk into (the player). */
  update(dt: number, avoid?: THREE.Object3D[]): void;
  /**
   * Knock down every person within radius of a point in the SCENE's frame (a punch, a shot, a car). Returns how many fell.
   * Does nothing unless the crowd is hittable.
   */
  hitAt(point: { x: number; y: number; z: number }, radius?: number): number;
  /**
   * Keep a position, or the player object, out of every standing person. A Vector3 is moved in place (and does nothing unless
   * the crowd is solid). An Object3D is pushed out in its parent's frame (always — nobody walks through a person).
   */
  pushOut(target: THREE.Vector3 | THREE.Object3D, radius?: number): boolean;
  /**
   * The nearest standing person in front of origin (WORLD position, facing yaw) falls down. Returns where they fell, or null.
   */
  hit(origin: THREE.Vector3, yaw: number, range?: number, arc?: number): THREE.Vector3 | null;
  dispose(): void;
}

/** How fast people cross a road, at least (m/s). */
export const CROSS_SPEED = 1.4;

function rngOf(seed: number): () => number {
  let a = (Math.floor(seed) >>> 0) || 11;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The pavement loop around block (i, j): its four corners and length. PURE. */
export function pavementLoop(plan: CityPlan, i: number, j: number) {
  const inset = plan.sidewalk / 2;
  const x0 = plan.streetsX[i] + plan.road / 2 + inset, x1 = plan.streetsX[i + 1] - plan.road / 2 - inset;
  const z0 = plan.streetsZ[j] + plan.road / 2 + inset, z1 = plan.streetsZ[j + 1] - plan.road / 2 - inset;
  const w = x1 - x0, h = z1 - z0;
  return { x0, x1, z0, z1, w, h, length: 2 * (w + h) };
}

/** The point s metres along a block's pavement loop (corners at 0, w, w+h, 2w+h). PURE. */
export function pointOnLoop(plan: CityPlan, i: number, j: number, s: number): { x: number; z: number } {
  const L = pavementLoop(plan, i, j);
  let t = ((s % L.length) + L.length) % L.length;
  if (t < L.w) return { x: L.x0 + t, z: L.z0 };
  t -= L.w;
  if (t < L.h) return { x: L.x1, z: L.z0 + t };
  t -= L.h;
  if (t < L.w) return { x: L.x1 - t, z: L.z1 };
  t -= L.w;
  return { x: L.x0, z: L.z1 - t };
}

/** The loop position nearest a point on that block's pavement line. PURE. */
export function loopPosition(plan: CityPlan, i: number, j: number, x: number, z: number): number {
  const L = pavementLoop(plan, i, j);
  const cx = Math.min(L.x1, Math.max(L.x0, x)), cz = Math.min(L.z1, Math.max(L.z0, z));
  const d = [Math.abs(cz - L.z0), Math.abs(cx - L.x1), Math.abs(cz - L.z1), Math.abs(cx - L.x0)];
  const k = d.indexOf(Math.min(...d));
  if (k === 0) return cx - L.x0;
  if (k === 1) return L.w + (cz - L.z0);
  if (k === 2) return L.w + L.h + (L.x1 - cx);
  return 2 * L.w + L.h + (L.z1 - cz);
}

/**
 * The zebra crossings reachable from a block corner (sx, sz = ±1, the corner's side): over the street beside it, to the
 * next block. A walker walks along the pavement to the zebra, then straight across it. PURE.
 */
export function crossingsAt(plan: CityPlan, i: number, j: number, sx: 1 | -1, sz: 1 | -1): Crossing[] {
  const ni = i + (sx > 0 ? 1 : 0), nj = j + (sz > 0 ? 1 : 0);
  const X = plan.streetsX[ni], Z = plan.streetsZ[nj];
  const c = plan.road / 2 + CITY_ZEBRA.gap + CITY_ZEBRA.depth / 2;
  // Kerb to kerb: the crossing is only the road (plus a step either side), so it fits inside one red light.
  const edge = plan.road / 2 + 0.2;
  const out: Crossing[] = [];
  // Over the street running along z (cars travel along z) to the block beside.
  if (i + sx >= 0 && i + sx < plan.blocksX) {
    const zc = Z - sz * c;
    out.push({ ax: X - sx * edge, az: zc, bx: X + sx * edge, bz: zc, node: [ni, nj], axis: 'z', to: [i + sx, j] });
  }
  // Over the street running along x (cars travel along x) to the block above or below.
  if (j + sz >= 0 && j + sz < plan.blocksZ) {
    const xc = X - sx * c;
    out.push({ ax: xc, az: Z - sz * edge, bx: xc, bz: Z + sz * edge, node: [ni, nj], axis: 'x', to: [i, j + sz] });
  }
  return out;
}

/** Walk people around a city's pavements and across its zebra crossings. */
// ---- SHARED BY EVERY CROWD (the city's pavements below and the map's colony footpaths, createPathPeople): one body, one rule each ----------

/** The crowd's three instanced parts (one draw call each for every person) and how each person is coloured, drawn and freed. */
let _realisticCrowd = true;
/** Default-ON switch for sculpted walking human crowds (false restores legacy box crowd). */
export function setRealisticCrowd(on: boolean): void { _realisticCrowd = !!on; }
export function realisticCrowdEnabled(): boolean { return _realisticCrowd; }

export function crowdMeshes(count: number, light: boolean) {
  // 🧍 NB-12 PR 4: Sculpted anatomical human silhouettes with GPU instanced walk cycle (leg & arm swing),
  // still ONLY 3 InstancedMeshes (3 draw calls for 100+ walkers) for budget-phone 60fps.
  const part = (w: number, h: number, d: number, x: number, y: number, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
  const paint = (g: THREE.BufferGeometry, r: number, gr: number, b: number, limb = 0) => {
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const lmb = new Float32Array(n);
    for (let i = 0; i < n; i++) { col[i * 3] = r; col[i * 3 + 1] = gr; col[i * 3 + 2] = b; lmb[i] = limb; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aLimb', new THREE.BufferAttribute(lmb, 1));
    return g;
  };
  const lathePart = (pts: Array<[number, number]>, segs: number, sx: number, sz: number, tx: number, ty: number, tz: number, r: number, gr: number, b: number, limb = 0) => {
    const g = new THREE.LatheGeometry(pts.map(([rad, y]) => new THREE.Vector2(rad, y)), segs);
    g.scale(sx, 1, sz);
    g.translate(tx, ty, tz);
    return paint(g, r, gr, b, limb);
  };
  const merged = (list: THREE.BufferGeometry[]) => { const g = mergeGeometries(list); for (const x of list) x.dispose(); return g; };
  const seg = light ? 6 : 10;

  let bodyGeo: THREE.BufferGeometry;
  let legGeo: THREE.BufferGeometry;
  let headGeo: THREE.BufferGeometry;

  if (!_realisticCrowd) {
    bodyGeo = merged([
      part(0.4, 0.56, 0.22, 0, 1.12),
      part(0.1, 0.52, 0.11, -0.26, 1.12),
      part(0.1, 0.52, 0.11, 0.26, 1.12),
    ]);
    legGeo = merged([
      part(0.15, 0.8, 0.17, -0.1, 0.44),
      part(0.15, 0.8, 0.17, 0.1, 0.44),
      part(0.16, 0.06, 0.24, -0.1, 0.03, 0.03),
      part(0.16, 0.06, 0.24, 0.1, 0.03, 0.03),
    ]);
    const head = light ? new THREE.SphereGeometry(0.12, 6, 4) : new THREE.SphereGeometry(0.12, 10, 8);
    head.translate(0, 1.6, 0);
    headGeo = merged([head, part(0.09, 0.08, 0.09, 0, 1.44), part(0.08, 0.1, 0.09, -0.26, 0.81), part(0.08, 0.1, 0.09, 0.26, 0.81)]);
  } else {
    // Sculpted anatomical torso (waist -> ribcage -> rounded shoulders -> collar; y = 0.83 .. 1.40)
    const torso = lathePart(
      [[0.01, 0.83], [0.162, 0.84], [0.152, 0.96], [0.185, 1.14], [0.212, 1.31], [0.195, 1.375], [0.068, 1.40]],
      seg, 1.0, 0.62, 0, 0, 0, 1, 1, 1, 0,
    );
    // Tapered sleeves + arms tucked cleanly into rounded shoulders (outer x reaches ±0.295 so width ~0.59)
    const armPts: Array<[number, number]> = [[0.036, 0.86], [0.043, 1.02], [0.052, 1.15], [0.060, 1.29], [0.062, 1.345], [0.01, 1.365]];
    const armL = lathePart(armPts, Math.max(5, seg - 2), 1.0, 0.92, -0.232, 0, 0, 1, 1, 1, -1);
    const armR = lathePart(armPts, Math.max(5, seg - 2), 1.0, 0.92, 0.232, 0, 0, 1, 1, 1, 1);
    bodyGeo = merged([torso, armL, armR]);

    // Pelvis + sculpted tapered thighs/calves + sneakers (y = 0.00 .. 0.85)
    const pelvis = lathePart([[0.01, 0.77], [0.155, 0.79], [0.168, 0.845], [0.01, 0.85]], seg, 1.0, 0.64, 0, 0, 0, 1, 1, 1, 0);
    const legPts: Array<[number, number]> = [[0.046, 0.08], [0.055, 0.24], [0.065, 0.43], [0.070, 0.58], [0.082, 0.78], [0.074, 0.835]];
    const legL = lathePart(legPts, Math.max(5, seg - 2), 0.96, 1.04, -0.095, 0, 0, 1, 1, 1, -1);
    const legR = lathePart(legPts, Math.max(5, seg - 2), 0.96, 1.04, 0.095, 0, 0, 1, 1, 1, 1);
    const shoePts: Array<[number, number]> = [[0.01, 0.0], [0.056, 0.005], [0.060, 0.045], [0.048, 0.085], [0.01, 0.09]];
    const shoeL = lathePart(shoePts, Math.max(5, seg - 2), 0.92, 1.55, -0.095, 0, 0.032, 1, 1, 1, -1);
    const shoeR = lathePart(shoePts, Math.max(5, seg - 2), 0.92, 1.55, 0.095, 0, 0.032, 1, 1, 1, 1);
    legGeo = merged([pelvis, legL, legR, shoeL, shoeR]);

    // Sculpted anatomical head (chin/jaw -> cheeks -> forehead -> crown; max.y ≈ 1.735) + neck + hair cap + hands
    const headPts: Array<[number, number]> = [[0.01, 1.46], [0.055, 1.48], [0.088, 1.53], [0.104, 1.60], [0.100, 1.67], [0.075, 1.718], [0.01, 1.732]];
    const headMesh = lathePart(headPts, seg, 0.92, 1.05, 0, 0, 0.008, 1, 1, 1, 0);
    const hairCap = new THREE.SphereGeometry(0.112, seg, light ? 5 : 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
    hairCap.scale(0.95, 1.04, 1.08);
    hairCap.rotateX(-0.28);
    hairCap.translate(0, 1.625, -0.01);
    const neck = lathePart([[0.052, 1.39], [0.048, 1.45], [0.052, 1.48]], Math.max(5, seg - 2), 1, 1, 0, 0, 0, 1, 1, 1, 0);
    const handPts: Array<[number, number]> = [[0.01, 0.78], [0.033, 0.805], [0.037, 0.855], [0.01, 0.87]];
    const handL = lathePart(handPts, 5, 0.85, 1.05, -0.232, 0, 0.005, 1, 1, 1, -1);
    const handR = lathePart(handPts, 5, 0.85, 1.05, 0.232, 0, 0.005, 1, 1, 1, 1);
    headGeo = merged([headMesh, hairCap, neck, handL, handR]);
  }

  // Paint vertex colours & limb side tags AFTER mergeGeometries (which only preserves position/normal/uv)
  const paintAndTag = (
    g: THREE.BufferGeometry,
    limbFn: (x: number, y: number, z: number) => number,
    colFn: (x: number, y: number, z: number) => [number, number, number],
  ) => {
    const pos = g.attributes.position;
    const limbs = new Float32Array(pos.count);
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      limbs[i] = limbFn(x, y, z);
      const [r, gr, b] = colFn(x, y, z);
      cols[i * 3] = r; cols[i * 3 + 1] = gr; cols[i * 3 + 2] = b;
    }
    g.setAttribute('aLimb', new THREE.BufferAttribute(limbs, 1));
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  };
  paintAndTag(
    bodyGeo,
    (x, y) => (Math.abs(x) >= 0.175 && y <= 1.36 ? (x < 0 ? -1 : 1) : 0),
    (x, y) => {
      const ao = y < 0.88 ? 0.82 : (Math.abs(x) > 0.17 ? 0.92 : 1.0);
      return [ao, ao, ao];
    },
  );
  paintAndTag(
    legGeo,
    (x, y) => (Math.abs(x) >= 0.015 && y <= 0.77 ? (x < 0 ? -1 : 1) : 0),
    (_x, y) => (y < 0.09 ? [0.22, 0.22, 0.25] : (y > 0.77 ? [0.88, 0.88, 0.88] : [1, 1, 1])),
  );
  paintAndTag(
    headGeo,
    (x, y) => (Math.abs(x) >= 0.17 && y <= 0.92 ? (x < 0 ? -1 : 1) : 0),
    (_x, y, z) => {
      if (y > 1.635 || (y > 1.545 && z < -0.025)) return [0.16, 0.13, 0.11]; // dark hair crown
      if (y < 1.48 && y > 1.38) return [0.88, 0.86, 0.84];                  // neck shadow
      return [1, 1, 1];
    },
  );

  // Per-instance walk phase attribute (0 = standing/down, phase = walking stride)
  const walkPhases = new Float32Array(count);
  const phaseAttr = new THREE.InstancedBufferAttribute(walkPhases, 1);
  bodyGeo.setAttribute('aWalkPhase', phaseAttr);
  legGeo.setAttribute('aWalkPhase', phaseAttr);
  headGeo.setAttribute('aWalkPhase', phaseAttr);

  const wireWalkShader = (mat: THREE.MeshStandardMaterial, pivotY: number, rampTop: number, rampBot: number, amp: number, kneeBend: boolean) => {
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aLimb;\nattribute float aWalkPhase;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n' +
          'if (abs(aLimb) > 0.5 && aWalkPhase != 0.0) {\n' +
          '  float w = clamp((' + rampTop.toFixed(3) + ' - position.y) / ' + (rampTop - rampBot).toFixed(3) + ', 0.0, 1.0);\n' +
          '  w = w * w * (3.0 - 2.0 * w);\n' +
          '  float ang = sin(aWalkPhase) * aLimb * ' + amp.toFixed(3) + ' * w;\n' +
          '  float dy = transformed.y - ' + pivotY.toFixed(3) + ';\n' +
          '  float dz = transformed.z;\n' +
          '  float cs = cos(ang), sn = sin(ang);\n' +
          '  transformed.y = ' + pivotY.toFixed(3) + ' + dy * cs - dz * sn;\n' +
          '  transformed.z = dy * sn + dz * cs;\n' +
          (kneeBend ? '  if (position.y < 0.44) { float kb = max(0.0, -sin(aWalkPhase) * aLimb) * 0.14 * (0.44 - position.y) / 0.44; transformed.z -= kb; }\n' : '') +
          '}\n'
        );
    };
  };

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.88 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.68 });
  if (_realisticCrowd) {
    wireWalkShader(bodyMat, 1.33, 1.36, 1.28, -0.28, false);
    wireWalkShader(legMat, 0.80, 0.80, 0.75, 0.34, true);
    wireWalkShader(headMat, 1.33, 1.36, 1.28, -0.28, false);
  }

  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
  const legs = new THREE.InstancedMesh(legGeo, legMat, count);
  const heads = new THREE.InstancedMesh(headGeo, headMat, count);
  bodies.name = 'people'; legs.name = 'people legs'; heads.name = 'people heads';
  const shirts = [0xd62828, 0x1d4ed8, 0xf59e0b, 0x15803d, 0x7c3aed, 0xf3f4f6, 0x0f766e, 0xbe185d, 0x374151];
  const skins = [0x8d5524, 0xc68642, 0xe0ac69, 0x6b3e26, 0xf1c27d];
  const trousers = [0x1f2937, 0x334155, 0x1e3a8a, 0x78350f, 0x111827, 0x57534e, 0xf5f5f4];
  const colour = new THREE.Color();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
  const lying = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  return {
    bodies, legs, heads,
    /** Person k's shirt and skin from rand (two draws, in this order) and trousers from k (the look never changes the walks). */
    colour(k: number, rand: () => number): void {
      bodies.setColorAt(k, colour.setHex(shirts[Math.floor(rand() * shirts.length)]));
      heads.setColorAt(k, colour.setHex(skins[Math.floor(rand() * skins.length)]));
      // From the index, never from rand(): the look must not change the crowd's walks (the same seed, the same crossings).
      legs.setColorAt(k, colour.setHex(trousers[(k * 5 + 2) % trousers.length]));
    },
    /** Every person where they stand (feet at groundOf), walking with GPU leg/arm swing, flat on the ground when down. */
    draw<W extends { state: string; x: number; z: number; heading: number; body: THREE.Object3D }>(walkers: ReadonlyArray<W>, clock: number, groundOf: (w: W) => number): void {
      walkers.forEach((w, k) => {
        const moving = w.state === 'walk' || w.state === 'toCrossing' || w.state === 'cross' || w.state === 'leave';
        const phase = moving ? clock * 6.5 + k * 1.7 : 0;
        walkPhases[k] = phase;
        const bob = moving ? Math.abs(Math.sin(phase)) * 0.032 : 0;
        const y = groundOf(w) + bob;
        q.setFromAxisAngle(up, w.heading);
        if (w.state === 'down') q.multiply(lying);           // flat on the ground, along the way they faced
        m.compose(at.set(w.x, y, w.z), q, one);
        bodies.setMatrixAt(k, m); legs.setMatrixAt(k, m); heads.setMatrixAt(k, m);
        w.body.position.set(w.x, y, w.z);
      });
      phaseAttr.needsUpdate = true;
      bodies.instanceMatrix.needsUpdate = true; legs.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true;
      if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
      if (legs.instanceColor) legs.instanceColor.needsUpdate = true;
      if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
    },
    dispose(): void {
      bodyGeo.dispose(); legGeo.dispose(); headGeo.dispose(); bodyMat.dispose(); legMat.dispose(); headMat.dispose();
      bodies.dispose(); legs.dispose(); heads.dispose();
    },
  };
}

/**
 * Move a point (in the crowd's frame, in place) at least min from every standing person. edge: how close to min already counts as
 * clear; sideways: a point exactly on a person is pushed out to their side (else along +x). True when it moved. PURE but for the point.
 */
export function pushOutOfWalkers(at: { x: number; z: number }, walkers: ReadonlyArray<{ state: string; x: number; z: number; heading: number }>, min: number, edge: number, sideways: boolean): boolean {
  let moved = false;
  for (const w of walkers) {
    if (w.state === 'down') continue;
    const dx = at.x - w.x, dz = at.z - w.z, d = Math.hypot(dx, dz);
    if (d >= min - edge) continue;
    const ux = d > 1e-6 ? dx / d : sideways ? Math.sin(w.heading + Math.PI / 2) : 1, uz = d > 1e-6 ? dz / d : sideways ? Math.cos(w.heading + Math.PI / 2) : 0;
    at.x = w.x + ux * min; at.z = w.z + uz * min;
    moved = true;
  }
  return moved;
}

/** The nearest standing person within range of o and inside the arc round the direction f (crowd frame), or null. PURE. */
export function walkerInFront<W extends { state: string; x: number; z: number }>(walkers: ReadonlyArray<W>, o: { x: number; z: number }, f: { x: number; z: number }, range: number, arc: number): W | null {
  let best: W | null = null, bestD = Infinity;
  for (const w of walkers) {
    if (w.state === 'down') continue;
    const dx = w.x - o.x, dz = w.z - o.z, d = Math.hypot(dx, dz);
    if (d > range || d >= bestD) continue;
    if (d > 0.05 && Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dz * f.z) / d))) > arc / 2) continue;
    best = w; bestD = d;
  }
  return best;
}

export function createCityPeople(city: City, options: CityPeopleOptions = {}): CityPeople {
  const plan = city.plan;
  const rand = rngOf(options.seed ?? plan.seed + 303);
  const light = (options.tier === 'light' || options.tier === 'full' ? options.tier : geometryTier()) === 'light';
  const count = Math.max(1, Math.min(light ? LIGHT_PEOPLE : 150, Math.round(options.count ?? 30)));
  const baseSpeed = Math.max(0.3, options.speed ?? 1.3);
  const crossChance = Math.min(1, Math.max(0, options.crossChance ?? 0.35));
  const traffic = options.traffic ?? null;
  const pave = CITY_ROAD_Y + CITY_KERB;
  const root = new THREE.Group();
  root.name = 'City people';
  const crowd = crowdMeshes(count, light);
  const { bodies, legs, heads } = crowd;
  const walkers: Walker[] = [];
  for (let k = 0; k < count; k++) {
    const block: [number, number] = [Math.floor(rand() * plan.blocksX), Math.floor(rand() * plan.blocksZ)];
    const L = pavementLoop(plan, block[0], block[1]);
    const s = rand() * L.length;
    const p = pointOnLoop(plan, block[0], block[1], s);
    walkers.push({ block, s, dir: rand() < 0.5 ? 1 : -1, speed: baseSpeed * (0.8 + rand() * 0.4), state: 'walk', x: p.x, z: p.z, heading: 0, crossing: null, waited: 0, body: new THREE.Object3D() });
    crowd.colour(k, rand);
  }
  root.add(bodies, legs, heads);
  const solid = options.solid === true, hittable = options.hittable === true;
  const local = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let clock = 0;

  const draw = () => crowd.draw(walkers, clock, (w) => (w.state === 'cross' || (w.state === 'down' && (w.upTo === 'cross' || (!w.upTo && w.crossing))) ? CITY_ROAD_Y : pave));

  // Safe to cross: the cars on that street have red for the WHOLE time it takes to cross (every half second of it, not
  // only now and at the far kerb — a light can be red at both and green in between), and no car is near.
  const safe = (c: Crossing, crossTime: number): boolean => {
    if (traffic) {
      for (let t = 0; t <= crossTime + 1; t += 0.5) if (traffic.lightAt(c.node[0], c.node[1], c.axis, t) !== 'red') return false;
      const mx = (c.ax + c.bx) / 2, mz = (c.az + c.bz) / 2;
      const p = new THREE.Vector3();
      // 🚌 The whole BODY, not its centre (Q-3547: a 10 m bus pulled out of the junction and stopped across the zebra; judged
      // by its centre it was "far", and the person walked through it).
      for (const car of traffic.cars) {
        inCity(car.object, p);
        if (Math.hypot(p.x - mx, p.z - mz) - (car.length ?? 4.5) / 2 < plan.road / 2 + 4) return false;
      }
    }
    return true;
  };
  // In THIS crowd's frame (the city's), never raw world space — see citytraffic.ts inCity: on the open-world map a city stands
  // anywhere, and a world-space check never matched, so people walked through the player and stepped in front of cars.
  const toCity = new THREE.Matrix4();
  const inCity = (o: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 => { o.getWorldPosition(out); return out.applyMatrix4(toCity); };
  const blocked = (w: Walker, avoid: THREE.Object3D[], fx: number, fz: number): boolean => {
    const p = new THREE.Vector3();
    for (const a of avoid) {
      inCity(a, p);
      const ahead = (p.x - w.x) * fx + (p.z - w.z) * fz;
      const side = Math.abs((p.x - w.x) * fz - (p.z - w.z) * fx);
      if (ahead > 0 && ahead < 1.2 && side < 0.6) return true;
    }
    return false;
  };
  /** A vehicle's body (its length along its heading, 2.4 m wide with a margin) is where a crossing person must not step. */
  const inACar = (x: number, z: number): boolean => {
    if (!traffic) return false;
    const p = new THREE.Vector3();
    for (const car of traffic.cars) {
      inCity(car.object, p);
      const h = car.object.rotation.y, fx = Math.sin(h), fz = Math.cos(h);
      const along = (x - p.x) * fx + (z - p.z) * fz, side = (x - p.x) * fz - (z - p.z) * fx;
      if (Math.abs(along) < (car.length ?? 4.5) / 2 + 0.4 && Math.abs(side) < 1.2) return true;
    }
    return false;
  };
  const moveToward = (w: Walker, tx: number, tz: number, step: number): boolean => {
    const dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz);
    if (d > 1e-6) w.heading = Math.atan2(dx, dz);
    if (d <= step) { w.x = tx; w.z = tz; return true; }
    w.x += (dx / d) * step; w.z += (dz / d) * step;
    return false;
  };

  draw();
  return {
    root, walkers, bodies: walkers.map((w) => w.body),
    update: (dt, avoid = []) => {
      root.updateWorldMatrix(true, false); toCity.copy(root.matrixWorld).invert();   // the crowd's frame, once per step
      if (!(dt > 0)) return;
      clock += dt;
      for (const w of walkers) {
        const step = w.speed * dt;
        if (w.state === 'down') {
          w.downFor = (w.downFor ?? 0) - dt;
          if (w.downFor <= 0) {
            w.downFor = 0;
            const resumeCross = w.upTo ? w.upTo === 'cross' && !!w.crossing : !!w.crossing;
            const next: WalkerState = resumeCross ? 'cross' : 'leave';
            w.state = next; w.upTo = undefined;
            if (next === 'leave') w.s = loopPosition(plan, w.block[0], w.block[1], w.x, w.z);
          }
          continue;
        }
        if (w.state === 'walk') {
          const L = pavementLoop(plan, w.block[0], w.block[1]);
          const next = pointOnLoop(plan, w.block[0], w.block[1], w.s + w.dir * Math.min(step, 0.5));
          const fx = next.x - w.x, fz = next.z - w.z, fl = Math.hypot(fx, fz) || 1;
          if (blocked(w, avoid, fx / fl, fz / fl)) continue;
          const before = w.s;
          w.s += w.dir * step;
          // Reaching a corner: sometimes cross to the next block on its zebra.
          const corners = [0, L.w, L.w + L.h, 2 * L.w + L.h];
          const a = Math.min(before, w.s), b = Math.max(before, w.s);
          for (const cs of corners) {
            const hit = [cs, cs + L.length, cs - L.length].some((v) => v > a && v <= b);
            if (!hit || rand() >= crossChance) continue;
            const cp = pointOnLoop(plan, w.block[0], w.block[1], cs);
            const sx: 1 | -1 = cp.x > (L.x0 + L.x1) / 2 ? 1 : -1, sz: 1 | -1 = cp.z > (L.z0 + L.z1) / 2 ? 1 : -1;
            const options2 = crossingsAt(plan, w.block[0], w.block[1], sx, sz);
            if (!options2.length) continue;
            w.crossing = options2[Math.floor(rand() * options2.length)];
            w.s = cs; w.x = cp.x; w.z = cp.z; w.state = 'toCrossing'; w.waited = 0;
            break;
          }
          if (w.state === 'walk') { const p = pointOnLoop(plan, w.block[0], w.block[1], w.s); w.heading = Math.atan2(p.x - w.x, p.z - w.z) || w.heading; w.x = p.x; w.z = p.z; }
        } else if (w.state === 'toCrossing' && w.crossing) {
          if (moveToward(w, w.crossing.ax, w.crossing.az, step)) w.state = 'wait';
        } else if (w.state === 'wait' && w.crossing) {
          const c = w.crossing;
          w.waited += dt;
          w.heading = Math.atan2(c.bx - c.ax, c.bz - c.az);
          const crossTime = Math.hypot(c.bx - c.ax, c.bz - c.az) / Math.max(w.speed, CROSS_SPEED);
          if (safe(c, crossTime)) { w.state = 'cross'; continue; }
          if (w.waited > 30) {                       // a long wait: walk on round the block instead
            w.state = 'walk'; w.crossing = null; w.dir = (w.dir * -1) as 1 | -1;
            w.s = loopPosition(plan, w.block[0], w.block[1], w.x, w.z);
          }
        } else if (w.state === 'cross' && w.crossing) {
          const c = w.crossing;
          const fx = c.bx - c.ax, fz = c.bz - c.az, fl = Math.hypot(fx, fz) || 1;
          if (blocked(w, avoid, fx / fl, fz / fl)) continue;
          // Never into a vehicle on the zebra: wait at the edge of its body until it has gone (Q-3547).
          const stride = Math.max(w.speed, CROSS_SPEED) * dt + 0.3;
          if (inACar(w.x + (fx / fl) * stride, w.z + (fz / fl) * stride)) continue;
          // People cross briskly (at least CROSS_SPEED), as they do on a real zebra.
          if (moveToward(w, c.bx, c.bz, Math.max(w.speed, CROSS_SPEED) * dt)) {
            w.block = c.to; w.state = 'leave';
            w.s = loopPosition(plan, w.block[0], w.block[1], w.x, w.z);
          }
        } else if (w.state === 'leave') {
          // Off the kerb and back onto the pavement's walking line, then on round the new block.
          const p = pointOnLoop(plan, w.block[0], w.block[1], w.s);
          if (moveToward(w, p.x, p.z, step)) { w.state = 'walk'; w.crossing = null; w.dir = rand() < 0.5 ? 1 : -1; }
        }
      }
      draw();
    },
    hitAt: (point, radius = 0.9) => {
      if (!hittable) return 0;
      root.updateWorldMatrix(true, false); toCity.copy(root.matrixWorld).invert();
      local.set(point.x, point.y, point.z).applyMatrix4(toCity);
      let fell = 0;
      for (const w of walkers) {
        if (w.state === 'down' || Math.hypot(w.x - local.x, w.z - local.z) > radius + PERSON_RADIUS) continue;
        w.upTo = w.state; w.state = 'down'; w.downFor = DOWN_SECONDS; fell++;
      }
      if (fell) draw();
      return fell;
    },
    pushOut: (target, radius) => {
      root.updateWorldMatrix(true, false); toCity.copy(root.matrixWorld).invert();
      const object = (target as THREE.Object3D).isObject3D ? target as THREE.Object3D : null;
      if (object) {
        if (!object.parent) return false;
        const reach = radius ?? 0.4;
        inCity(object, tmp);
        const pushed = pushOutOfWalkers(tmp, walkers, reach + 0.25, 1e-4, true);
        if (pushed) { root.localToWorld(tmp); object.parent.worldToLocal(tmp); object.position.x = tmp.x; object.position.z = tmp.z; }
        return pushed;
      }
      if (!solid) return false;
      const position = target as THREE.Vector3;
      const reach = radius ?? PERSON_RADIUS;
      local.copy(position).applyMatrix4(toCity);
      const moved = pushOutOfWalkers(local, walkers, reach + PERSON_RADIUS, 0, false);
      if (moved) position.copy(local.applyMatrix4(root.matrixWorld));
      return moved;
    },
    hit: (origin, yaw, range = 1.6, arc = Math.PI * 0.6) => {
      root.updateWorldMatrix(true, false); toCity.copy(root.matrixWorld).invert();
      const o = tmp.copy(origin).applyMatrix4(toCity);
      const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(toCity);
      const best = walkerInFront(walkers, o, f, range, arc);
      if (!best) return null;
      if (best.state !== 'cross') best.crossing = null;
      best.upTo = best.state === 'cross' ? 'cross' : 'leave';
      best.state = 'down'; best.downFor = DOWN_SECONDS;
      best.heading = Math.atan2(best.x - o.x, best.z - o.z);
      draw();
      return root.localToWorld(new THREE.Vector3(best.x, pave, best.z));
    },
    dispose: () => {
      root.removeFromParent();
      crowd.dispose();
    },
  };
}

// ---- PEOPLE ON THE MAP'S COLONY FOOTPATHS (Q-3762) ------------------------------------------------------------------------------------
// The colonies of the big map (athree/colonies.ts) have a footpath along every road, between the kerb and the plots, and nobody walked
// on it. This walks the SAME people (crowdMeshes, pushOutOfWalkers, walkerInFront, the same knock-down) along those footpaths — each
// path is a line the map measured off every road, plot, pond and river (athree world.colonyFootpaths()). They live only near the camera:
// a walker left behind starts again on a footpath near the camera, so a town of any size costs only the people in view.

/** What createPathPeople needs: the footpaths (WORLD metres; closed round a block, or open where a road or a plot cut it) and the ground. */
export interface PathPeopleSource {
  paths: ReadonlyArray<{ points: ReadonlyArray<{ x: number; z: number }>; closed: boolean }>;
  heightAt(x: number, z: number): number;
}

export interface PathPeopleOptions {
  /** People at most, near the camera (1 to 150, default 24; the light tier keeps LIGHT_PEOPLE). */
  count?: number;
  /** Walking speed, m/s (default 1.3). */
  speed?: number;
  /** People walk within this many metres of the camera (default 160). */
  radius?: number;
  seed?: number;
  tier?: GeometryTier;
  solid?: boolean;
  hittable?: boolean;
}

export interface PathWalker {
  path: number;
  /** Metres along the path. */
  s: number;
  dir: 1 | -1;
  speed: number;
  state: 'walk' | 'down';
  x: number; y: number; z: number; heading: number;
  downFor?: number;
  body: THREE.Object3D;
}

export interface PathPeople {
  /** Put it in the scene and move it by the floating origin: root.position = -origin (its people are in WORLD metres). */
  root: THREE.Group;
  readonly walkers: PathWalker[];
  /** A stand-in body per walker at its feet: pass them to a traffic's update so cars stop for people. */
  readonly bodies: THREE.Object3D[];
  /** Advance. camera: where the player is, WORLD metres. avoid: what people must not walk into (the player, cars). */
  update(dt: number, camera: { x: number; z: number }, avoid?: THREE.Object3D[]): void;
  hitAt(point: { x: number; y: number; z: number }, radius?: number): number;
  pushOut(target: THREE.Vector3 | THREE.Object3D, radius?: number): boolean;
  hit(origin: THREE.Vector3, yaw: number, range?: number, arc?: number): THREE.Vector3 | null;
  dispose(): void;
}

/** Walk the kit's people along footpaths (the map's colonies), near the camera. */
export function createPathPeople(source: PathPeopleSource, options: PathPeopleOptions = {}): PathPeople {
  const rand = rngOf(options.seed ?? 5051);
  const light = (options.tier === 'light' || options.tier === 'full' ? options.tier : geometryTier()) === 'light';
  const max = Math.max(1, Math.min(light ? LIGHT_PEOPLE : 150, Math.round(options.count ?? 24)));
  const baseSpeed = Math.max(0.3, options.speed ?? 1.3);
  const R = Math.max(40, options.radius ?? 160);
  const solid = options.solid === true, hittable = options.hittable === true;
  const root = new THREE.Group();
  root.name = 'Footpath people';
  const crowd = crowdMeshes(max, light);
  for (let k = 0; k < max; k++) crowd.colour(k, rand);
  root.add(crowd.bodies, crowd.legs, crowd.heads);
  const paths = source.paths.filter((p) => p.points.length >= 2).map((p) => {
    const pts = p.points.map((q) => ({ x: q.x, z: q.z }));
    if (p.closed) pts.push({ ...pts[0] });
    const arcs = [0];
    for (let i = 1; i < pts.length; i++) arcs.push(arcs[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const q of pts) { x0 = Math.min(x0, q.x); z0 = Math.min(z0, q.z); x1 = Math.max(x1, q.x); z1 = Math.max(z1, q.z); }
    return { pts, arcs, length: arcs[arcs.length - 1], closed: p.closed, x0, z0, x1, z1 };
  }).filter((p) => p.length >= 8);
  const pointAt = (k: number, s: number): { x: number; z: number } => {
    const p = paths[k];
    const t = p.closed ? ((s % p.length) + p.length) % p.length : Math.max(0, Math.min(p.length, s));
    let i = 1;
    while (i < p.arcs.length - 1 && p.arcs[i] < t) i++;
    const a = p.pts[i - 1], b = p.pts[i], seg = p.arcs[i] - p.arcs[i - 1] || 1, u = Math.max(0, Math.min(1, (t - p.arcs[i - 1]) / seg));
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u };
  };
  const pathNear = (k: number, cam: { x: number; z: number }, r: number): boolean => {
    const p = paths[k];
    return Math.hypot(Math.max(p.x0 - cam.x, 0, cam.x - p.x1), Math.max(p.z0 - cam.z, 0, cam.z - p.z1)) <= r;
  };
  const walkers: PathWalker[] = [];
  const set = (w: PathWalker): void => {
    const q = pointAt(w.path, w.s);
    w.x = q.x; w.z = q.z; w.y = source.heightAt(q.x, q.z);
  };
  /** Start a walker on a footpath near the camera, a stride from everyone else. */
  const start = (cam: { x: number; z: number }): PathWalker | null => {
    const near: number[] = [];
    for (let k = 0; k < paths.length; k++) if (pathNear(k, cam, R)) near.push(k);
    if (!near.length) return null;
    const path = near[Math.floor(rand() * near.length)];
    const w: PathWalker = { path, s: rand() * paths[path].length, dir: rand() < 0.5 ? 1 : -1, speed: baseSpeed * (0.8 + rand() * 0.4), state: 'walk', x: 0, y: 0, z: 0, heading: 0, body: new THREE.Object3D() };
    set(w);
    if (Math.hypot(w.x - cam.x, w.z - cam.z) > R) return null;
    for (const o of walkers) if (Math.hypot(o.x - w.x, o.z - w.z) < 1) return null;
    return w;
  };
  const toRoot = new THREE.Matrix4();
  const local = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const frame = (): void => { root.updateWorldMatrix(true, false); toRoot.copy(root.matrixWorld).invert(); };
  const inRoot = (o: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 => { o.getWorldPosition(out); return out.applyMatrix4(toRoot); };
  let clock = 0;
  const draw = (): void => {
    crowd.draw(walkers, clock, (w) => w.y);
    crowd.bodies.count = walkers.length; crowd.legs.count = walkers.length; crowd.heads.count = walkers.length;
  };
  draw();
  const people: PathPeople = {
    root,
    get walkers() { return walkers; },
    get bodies() { return walkers.map((w) => w.body); },
    update: (dt, cam, avoid = []) => {
      frame();
      if (!(dt > 0) || !cam || !Number.isFinite(cam.x) || !Number.isFinite(cam.z)) return;
      clock += dt;
      // Near the camera only: one left behind starts again near the camera (a few a step).
      for (let k = walkers.length - 1; k >= 0; k--) if (Math.hypot(walkers[k].x - cam.x, walkers[k].z - cam.z) > R * 1.3) walkers.splice(k, 1);
      for (let n = 0; n < 4 && walkers.length < max; n++) { const w = start(cam); if (w) walkers.push(w); }
      const points = avoid.map((a) => { const v = inRoot(a, new THREE.Vector3()); return { x: v.x, z: v.z }; });
      for (const w of walkers) {
        if (w.state === 'down') {
          w.downFor = (w.downFor ?? 0) - dt;
          if (w.downFor <= 0) { w.downFor = 0; w.state = 'walk'; }
          continue;
        }
        const p = paths[w.path];
        const ahead = pointAt(w.path, w.s + w.dir * 0.5);
        const fx = ahead.x - w.x, fz = ahead.z - w.z, fl = Math.hypot(fx, fz) || 1;
        // Somebody (the player, a car) right in front: wait for them.
        let stop = false;
        for (const q of points) {
          const a = (q.x - w.x) * fx / fl + (q.z - w.z) * fz / fl, side = Math.abs((q.x - w.x) * fz / fl - (q.z - w.z) * fx / fl);
          if (a > 0 && a < 1.2 && side < 0.6) stop = true;
        }
        if (stop) continue;
        w.s += w.dir * w.speed * dt;
        // An open footpath ends where a road or a plot cut it: turn round there.
        if (!p.closed && (w.s <= 0 || w.s >= p.length)) { w.s = Math.max(0, Math.min(p.length, w.s)); w.dir = (w.dir * -1) as 1 | -1; }
        const bx = w.x, bz = w.z;
        set(w);
        if (Math.hypot(w.x - bx, w.z - bz) > 1e-6) w.heading = Math.atan2(w.x - bx, w.z - bz);
      }
      draw();
    },
    hitAt: (point, radius = 0.9) => {
      if (!hittable) return 0;
      frame();
      local.set(point.x, point.y, point.z).applyMatrix4(toRoot);
      let fell = 0;
      for (const w of walkers) {
        if (w.state === 'down' || Math.hypot(w.x - local.x, w.z - local.z) > radius + PERSON_RADIUS) continue;
        w.state = 'down'; w.downFor = DOWN_SECONDS; fell++;
      }
      if (fell) draw();
      return fell;
    },
    pushOut: (target, radius) => {
      frame();
      const object = (target as THREE.Object3D).isObject3D ? target as THREE.Object3D : null;
      if (object) {
        if (!object.parent) return false;
        inRoot(object, tmp);
        const pushed = pushOutOfWalkers(tmp, walkers, (radius ?? 0.4) + 0.25, 1e-4, true);
        if (pushed) { root.localToWorld(tmp); object.parent.worldToLocal(tmp); object.position.x = tmp.x; object.position.z = tmp.z; }
        return pushed;
      }
      if (!solid) return false;
      const position = target as THREE.Vector3;
      local.copy(position).applyMatrix4(toRoot);
      const moved = pushOutOfWalkers(local, walkers, (radius ?? PERSON_RADIUS) + PERSON_RADIUS, 0, false);
      if (moved) position.copy(local.applyMatrix4(root.matrixWorld));
      return moved;
    },
    hit: (origin, yaw, range = 1.6, arc = Math.PI * 0.6) => {
      frame();
      const o = tmp.copy(origin).applyMatrix4(toRoot);
      const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(toRoot);
      const best = walkerInFront(walkers, o, f, range, arc);
      if (!best) return null;
      best.state = 'down'; best.downFor = DOWN_SECONDS;
      best.heading = Math.atan2(best.x - o.x, best.z - o.z);
      draw();
      return root.localToWorld(new THREE.Vector3(best.x, best.y, best.z));
    },
    dispose: () => { root.removeFromParent(); crowd.dispose(); },
  };
  return people;
}
`;
