// 🛣️ THE LAND NEVER RISES THROUGH THE ROAD (Q-3756, failedbr #2558–#2561, PUBG game 2026-11-27: "road ke upar ek ajeeb si parat
// dikh rahi thi" — at the highway's edges the drawn land poked up to 1.33 m through the asphalt, in stair-steps).
//
// The cause, measured: the ground was flat only out to the asphalt's edge and began to slope at once, but the terrain is DRAWN on
// a grid. A phone's near chunk has an 8 m cell (11.3 m across its diagonal), so a triangle touching the road's edge had a corner
// out on the slope and drew itself, straight, over the asphalt. The fix: config ROAD_VERGE — the land stays flat one full near
// cell diagonal past the asphalt, for the game's highways (world.addRoad). The map's own road network (roads.ts carve) had the
// same shape (Q-3768: 1,142 of 5,212 asphalt points of a phone's hill town, worst 1.90 m; 3.74 m at a grid town's junction); every
// road, plaza and junction pad there now keeps a verge too, a LENGTH that fades along the road before a bridge and ends, with its
// shoulder, before water (a switch was a 4 m wall at a river's edge).
//
// These tests draw the REAL chunk geometry (buildChunkGeometry, the mesh the game draws) at every tier's near resolution and
// measure, at points on the asphalt, how far the drawn land stands above the asphalt's own height.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { loadAthree } from './helpers/loadAthree';
import { mapOptionsFor } from '../src/server/lib/athreeMap/athreeMapKinds';

/* eslint-disable @typescript-eslint/no-explicit-any */
const A = loadAthree();
const SIZE = 256;
/**
 * The road's own profile is a polyline graded at most 0.8 m in 10 m; where it bends up through a sag, a drawn cell spanning the
 * bend is a straight chord a few centimetres above the polyline (measured: at most 0.14 m on the phone grid, 0.06 m on mid). The
 * ribbon is drawn 2 cm up with a depth offset, so that is never seen; the defect this file locks was 0.3–1.9 m (before the verge).
 */
const SAG = 0.15;
const RES = Object.values(A.QUALITY as Record<string, { nearRes: number }>).map((t) => t.nearRes);

/** The drawn terrain's height at (x, z): a ray down onto the chunk mesh the game draws at that resolution. */
function drawnAt(w: any, res: number, cache: Map<string, THREE.Mesh>): (x: number, z: number) => number | null {
  const rc = new THREE.Raycaster();
  return (x, z) => {
    const cx = Math.floor(x / SIZE), cz = Math.floor(z / SIZE), key = cx + ',' + cz + ',' + res;
    let mesh = cache.get(key);
    if (!mesh) {
      mesh = new THREE.Mesh(A.buildChunkGeometry(THREE, w, cx, cz, SIZE, res), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      mesh.position.set(cx * SIZE, 0, cz * SIZE); mesh.updateMatrixWorld(true); cache.set(key, mesh);
    }
    rc.set(new THREE.Vector3(x, 5000, z), new THREE.Vector3(0, -1, 0));
    const hit = rc.intersectObject(mesh, false)[0];
    return hit ? hit.point.y : null;
  };
}

describe('🛣️ the drawn land never stands above a game highway', () => {
  it('🔴 a 9 m highway across rolling hills: at every tier, no point of the asphalt has land drawn over it', () => {
    const w = A.createAthreeWorld({ seed: 7, ...mapOptionsFor({ archetype: 'hills', sizeKm: 5 }) });
    const line = w.addRoad([{ x: -1500, z: -400 }, { x: -300, z: 250 }, { x: 900, z: -150 }, { x: 1700, z: 600 }], 9);
    expect(line.length).toBeGreaterThan(100);
    // The hills are real: the land beside the road climbs or falls away from it.
    let relief = 0;
    for (let i = 1; i < line.length - 1; i += 5) {
      const a = line[i - 1], b = line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      relief = Math.max(relief, Math.abs(w.heightAt(line[i].x + nx * 60, line[i].z + nz * 60) - line[i].y));
    }
    expect(relief).toBeGreaterThan(3);
    for (const res of RES) {
      const drawn = drawnAt(w, res, new Map());
      let n = 0, under = 0, worst = 0;
      for (let i = 1; i < line.length - 2; i++) {                                    // past its two ends the land is the land's own
        const a = line[i], b = line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
        for (const t of [0, 0.25, 0.5, 0.75]) for (const off of [-4.5, -3, 0, 3, 4.5]) {
          const x = a.x + (b.x - a.x) * t + nx * off, z = a.z + (b.z - a.z) * t + nz * off;
          const road = a.y + (b.y - a.y) * t;
          const g = drawn(x, z); if (g === null) continue;
          n++; const d = g - road; if (d > SAG) under++; worst = Math.max(worst, d);
        }
      }
      expect(n).toBeGreaterThan(1000);
      expect(under, `res ${res}: ${under} of ${n} asphalt points have land drawn over them (worst ${worst.toFixed(2)} m)`).toBe(0);
    }
  }, 400_000);

  it('the verge is one full near-cell diagonal of the coarsest tier, read from QUALITY', () => {
    const coarsest = Math.max(...Object.values(A.QUALITY as Record<string, { chunkSize: number; nearRes: number }>).map((t) => t.chunkSize / t.nearRes));
    expect(A.ROAD_VERGE).toBeGreaterThanOrEqual(coarsest * Math.SQRT2);
  });
});

/**
 * The map's own roads (Q-3768: the verge; Q-3769: the planned profile's grade breaks rounded into vertical curves, so a straight drawn
 * cell no longer chords over a V-shaped sag). What is left is mostly two legs of a hill road closer than one drawn cell at different
 * heights. Measured after both: at most 2.6 per cent of asphalt points, worst 0.49 m; with the verge reverted 11 to 16 per cent, and
 * with only the vertical curves reverted the hill town is past these bounds again.
 */
describe('🛣️ the drawn land stands over almost none of the map\'s own roads', () => {
  for (const [seed, style] of [[5, 'hill'], [3, 'grid'], [8, 'organic']] as const) {
    it(`🔴 the ${style} town (seed ${seed}): at every tier, land over under 3.5% of the asphalt, never 0.6 m`, () => {
      const w = A.createAthreeWorld({ seed, ...mapOptionsFor({ archetype: 'hills', sizeKm: 2.2 }), roadStyle: style });
      const pts: Array<[number, number, number]> = [];
      for (let x = -1100; x <= 1100; x += 4) for (let z = -1100; z <= 1100; z += 4) {
        const hit = w.roadAt(x, z);
        if (hit && !hit.bridge) pts.push([x, z, w.heightAt(x, z)]);
      }
      expect(pts.length).toBeGreaterThan(2500);
      for (const res of RES) {
        const drawn = drawnAt(w, res, new Map());
        let n = 0, under = 0, worst = 0;
        for (const [x, z, road] of pts) { const g = drawn(x, z); if (g === null) continue; n++; const d = g - road; if (d > SAG) under++; worst = Math.max(worst, d); }
        expect(under / n, `res ${res}: ${under} of ${n} asphalt points have land drawn over them`).toBeLessThan(0.035);
        expect(worst, `res ${res}: worst ${worst.toFixed(2)} m`).toBeLessThan(0.6);
      }
    }, 300_000);
  }
});
