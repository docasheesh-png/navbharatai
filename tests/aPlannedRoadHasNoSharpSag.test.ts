// 🛣️ A PLANNED ROAD HAS NO SHARP SAG (Q-3773, found fixing Q-3768). The planned profile was the ground averaged along the road, then
// clamped to the 7 per cent grade limit — and a clamp leaves corners: a road could fall at 7 per cent into a point and climb out of it
// at 7 per cent (a V of 0.5 m between points 10 m apart), or run at full grade straight into a flat pad. A drawn terrain cell is
// straight, so it chords over such a corner and the land stands over the asphalt (and a car feels the bump). The profile is now rounded
// into vertical curves before the grade limit holds again (athreeRoadPlanSource.ts, PLAN_VCURVE_PASSES).
//
// The census: on every non-bridge point of every planned road in three kinds of town, the grade changes by no more than one full grade
// limit from one point to the next. Before the fix it changed by up to twice that (a full descent straight into a full climb).
import { describe, it, expect } from 'vitest';
import { loadAthree } from './helpers/loadAthree';
import { mapOptionsFor } from '../src/server/lib/athreeMap/athreeMapKinds';

/* eslint-disable @typescript-eslint/no-explicit-any */
const A = loadAthree();

describe('🛣️ a planned road bends over a crest or a sag, never folds', () => {
  for (const [seed, style] of [[5, 'hill'], [3, 'grid'], [8, 'organic']] as const) {
    it(`🔴 the ${style} town (seed ${seed}): no point changes grade by more than the grade limit`, () => {
      const w = A.createAthreeWorld({ seed, ...mapOptionsFor({ archetype: 'hills', sizeKm: 2.2 }), roadStyle: style });
      let n = 0, worst = 0, where = '';
      for (const r of w.homeRoads().roads as any[]) {
        const p = r.points;
        for (let i = 1; i < p.length - 1; i++) {
          if (p[i - 1].bridge || p[i].bridge || p[i + 1].bridge) continue;
          const g1 = (p[i].y - p[i - 1].y) / Math.max(1, p[i].s - p[i - 1].s);
          const g2 = (p[i + 1].y - p[i].y) / Math.max(1, p[i + 1].s - p[i].s);
          n++;
          const d = Math.abs(g2 - g1);
          if (d > worst) { worst = d; where = `road ${r.id} point ${i}`; }
        }
      }
      expect(n).toBeGreaterThan(300);
      expect(worst, `${where}: the grade changes by ${(worst * 100).toFixed(1)} per cent in one point`).toBeLessThanOrEqual(A.PLAN_MAX_GRADE + 1e-3);
    }, 120_000);
  }
});
