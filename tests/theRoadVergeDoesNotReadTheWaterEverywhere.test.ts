// ⚡ THE ROAD VERGE DOES NOT READ THE WATER EVERYWHERE (Q-3768, PR #4682's first CI run: the 8 km battle-royale island's build-time
// robot check ran out of its 8 s). The verge's first form sampled the water along both normals of every road point (up to 40 lookups a
// point) and asked the water again on every carve call, as a guard; the island's in-thread check went from 3.6 s to 5.0 s, past the
// budget on CI's runner. Now the rivers and lakes' own geometry (planWaterIndex) says whether any water is within a point's reach: a
// dry point is not sampled and its carve is not guarded. Without that geometry the old sampling stays (and the guard with it).
//
// These count the water lookups of one road network built twice, with and without its water geometry, on dry hills: the same roads and
// verges either way, a fraction of the lookups to build, and none at all while carving.
import { describe, it, expect } from 'vitest';
import { loadAthree } from './helpers/loadAthree';

/* eslint-disable @typescript-eslint/no-explicit-any */
const A = loadAthree();
const terrain = (x: number, z: number): number => 80 + 22 * Math.sin(x / 380) * Math.cos(z / 310);

function build(withBodies: boolean): { net: any; calls: () => number; reset: () => void } {
  let n = 0;
  const water = (): null => { n++; return null; };
  // One small lake far off the island: the geometry exists, and no road is near it.
  const bodies = withBodies ? () => ({ rivers: [], lakes: [{ x: 90000, z: 90000, radius: 50 }] }) : undefined;
  const net = A.createRoadNetwork({ seed: 4, period: 0, radius: 4000, profile: 'open-world', terrain, water, ...(bodies ? { bodies } : {}) });
  net.home();
  return { net, calls: () => n, reset: () => { n = 0; } };
}

describe('⚡ the road verge reads the water only where there is water', () => {
  const fast = build(true);
  const slow = build(false);

  it('the same roads and the same verges, with or without the water geometry', () => {
    const a = fast.net.home().roads, b = slow.net.home().roads;
    expect(a.length).toBeGreaterThan(5);
    expect(a.map((r: any) => r.points.map((p: any) => [p.y, p.verge ?? 0, p.waterGap ?? -1]))).toEqual(b.map((r: any) => r.points.map((p: any) => [p.y, p.verge ?? 0, p.waterGap ?? -1])));
  });

  it('🔴 building: the verge samples no dry point (a fraction of the lookups the sampling made)', () => {
    const points = fast.net.home().roads.reduce((s: number, r: any) => s + r.points.length, 0);
    expect(points).toBeGreaterThan(500);
    // The sampling made about 2 lookups per 3 m of reach per point; what is left is the routing and the bridges' own checks.
    expect(slow.calls() - fast.calls()).toBeGreaterThan(points * 10);
  });

  it('🔴 carving: no water lookup on dry ground beside the roads (the old guard asked on every call)', () => {
    const road = fast.net.home().roads.find((r: any) => r.kind === 'highway');
    const pts = road.points;
    fast.reset(); slow.reset();
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      for (const off of [3, 9, 15]) {                                   // in the verge and the shoulder, past the kerb
        const k = pts[i].width / 2 + off, x = pts[i].x + nx * k, z = pts[i].z + nz * k;
        fast.net.carve(x, z, terrain(x, z)); slow.net.carve(x, z, terrain(x, z));
      }
    }
    expect(slow.calls()).toBeGreaterThan(100);
    expect(fast.calls()).toBe(0);
  });
});
