// SCULPTED ANATOMICAL HUMAN MESH BUILDER (NB-12, 2026-12-18).
// Builds ONE continuous skinned mesh (1 draw call) with sculpted anatomical proportions (head/jaw/nose/sockets/ears,
// continuous torso/ribcage/waist/hips/glutes/neck, smooth deltoid-to-wrist arms with 5-finger hands, sculpted thighs/
// calves/ankles/shoes, hair styles & headwear), blended multi-bone skin weights across joints, and baked crevice AO.

export const GAME_HUMAN_MESH_PATH = 'src/game/three/humanMesh.ts';

export const GAME_HUMAN_MESH = String.raw`import * as THREE from 'three';
import type { HumanAge, HumanGender, HumanHairStyle, HumanHeadwear, HumanOutfit } from './humanAtlas';

export interface HumanBodyMetrics {
  H: number;
  build: number;
  gender: HumanGender;
  age: HumanAge;
  hairStyle: HumanHairStyle;
  headwear: HumanHeadwear;
  outfit: HumanOutfit;
  rightX: number;
  light: boolean;
  headH: number;
  legH: number;
  thighH: number;
  shinH: number;
  torsoH: number;
  neckLen: number;
  upperArmH: number;
  foreArmH: number;
  shoulderW: number;
  hipW: number;
  limbT: number;
}

export interface HumanBodyShape {
  position: THREE.BufferAttribute;
  normal: THREE.BufferAttribute;
  uv: THREE.BufferAttribute;
  color: THREE.BufferAttribute;
  skinIndex: THREE.BufferAttribute;
  skinWeight: THREE.BufferAttribute;
  index: THREE.BufferAttribute;
  boxes: Array<{ bone: number; box: THREE.Box3 }>;
  bounds: THREE.Box3;
}

const SHAPE_CACHE = new Map<string, HumanBodyShape>();

const B_HIPS = 0, B_SPINE = 1, B_CHEST = 2, B_NECK = 3, B_HEAD = 4;
const B_L_SH = 5, B_L_EL = 6, B_R_SH = 7, B_R_EL = 8;
const B_L_HIP = 9, B_L_KNEE = 10, B_R_HIP = 11, B_R_KNEE = 12;

interface MeshBuilder {
  pos: number[];
  uv: number[];
  col: number[];
  si: number[];
  sw: number[];
  idx: number[];
  addVert(x: number, y: number, z: number, u: number, v: number, ao: number, b0: number, w0: number, b1?: number, w1?: number): number;
  addTri(a: number, b: number, c: number): void;
}

function createBuilder(): MeshBuilder {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
  return {
    pos, uv, col, si, sw, idx,
    addVert(x, y, z, u, v, ao, b0, w0, b1 = 0, w1 = 0) {
      const i = pos.length / 3;
      pos.push(x, y, z);
      uv.push(u, v);
      col.push(ao, ao, ao);
      const sum = w0 + w1 || 1;
      const n0 = w0 / sum, n1 = w1 / sum;
      if (n0 >= n1) { si.push(b0, b1, 0, 0); sw.push(n0, n1, 0, 0); }
      else { si.push(b1, b0, 0, 0); sw.push(n1, n0, 0, 0); }
      return i;
    },
    addTri(a, b, c) { idx.push(a, b, c); },
  };
}

interface RingPoint {
  x: number; y: number; z: number;
  u: number; v: number; ao: number;
  b0: number; w0: number; b1: number; w1: number;
}

function loftRings(B: MeshBuilder, rings: RingPoint[][], capBottom = false, capTop = false): void {
  if (rings.length < 2) return;
  const stride = rings[0].length;
  const base = B.pos.length / 3;
  for (const ring of rings) {
    for (const p of ring) B.addVert(p.x, p.y, p.z, p.u, p.v, p.ao, p.b0, p.w0, p.b1, p.w1);
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let j = 0; j < stride - 1; j++) {
      const a = base + r * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      B.addTri(a, b, d);
      B.addTri(a, d, c);
    }
  }
  if (capBottom) {
    const first = rings[0];
    let cx = 0, cy = 0, cz = 0, cu = 0, cv = 0;
    for (let j = 0; j < stride - 1; j++) { cx += first[j].x; cy += first[j].y; cz += first[j].z; cu += first[j].u; cv += first[j].v; }
    const n = stride - 1;
    const mid = B.addVert(cx / n, cy / n, cz / n, cu / n, cv / n, first[0].ao, first[0].b0, first[0].w0, first[0].b1, first[0].w1);
    for (let j = 0; j < n; j++) B.addTri(mid, base + j + 1, base + j);
  }
  if (capTop) {
    const lastIdx = rings.length - 1;
    const last = rings[lastIdx];
    const rowBase = base + lastIdx * stride;
    let cx = 0, cy = 0, cz = 0, cu = 0, cv = 0;
    for (let j = 0; j < stride - 1; j++) { cx += last[j].x; cy += last[j].y; cz += last[j].z; cu += last[j].u; cv += last[j].v; }
    const n = stride - 1;
    const mid = B.addVert(cx / n, cy / n, cz / n, cu / n, cv / n, last[0].ao, last[0].b0, last[0].w0, last[0].b1, last[0].w1);
    for (let j = 0; j < n; j++) B.addTri(mid, rowBase + j, rowBase + j + 1);
  }
}

function clamp01(v: number): number { return v <= 0 ? 0 : v >= 1 ? 1 : v; }

function shapeKey(m: HumanBodyMetrics): string {
  const longSleeve = m.outfit === 'jacket' || m.outfit === 'hoodie' || m.outfit === 'shirt' || m.outfit === 'suit' ? 1 : 0;
  return [
    m.H.toFixed(3), m.build.toFixed(3), m.gender, m.age, m.hairStyle, m.headwear, longSleeve, m.light ? 'L' : 'F',
  ].join('|');
}

export function getHumanBodyShape(m: HumanBodyMetrics): HumanBodyShape {
  const key = shapeKey(m);
  const cached = SHAPE_CACHE.get(key);
  if (cached) return cached;

  const B = createBuilder();
  const H = m.H;
  const isF = m.gender === 'female';
  const isChild = m.age === 'child';
  const seg = m.light ? 14 : 24;
  const limbSeg = m.light ? 10 : 16;
  const longSleeve = m.outfit === 'jacket' || m.outfit === 'hoodie' || m.outfit === 'shirt' || m.outfit === 'suit';

  const legH = m.legH;
  const torsoH = m.torsoH;
  const headH = m.headH;
  const neckBaseY = legH + torsoH * 1.05;
  const headBaseY = neckBaseY + m.neckLen;

  // =========================================================================
  // 1. CONTINUOUS SCULPTED TORSO — true human V-taper (male) / hourglass (female)
  //    Smooth natural hip -> waist -> ribcage -> chest -> trapezius transition!
  // =========================================================================
  const shW = m.shoulderW * (isF ? 0.88 : isChild ? 0.84 : 1.04);
  const hipRx = m.hipW * (isF ? 1.32 : isChild ? 1.12 : 1.18);
  const waistRx = hipRx * (isF ? 0.78 : isChild ? 0.94 : 0.88);
  const depthScale = (isF ? 0.94 : isChild ? 0.88 : 1.0) * m.build;

  // [t along torso, rx, rz, zOff, glute, chestSculpt, ao, b0, w0, b1, w1]
  const torsoSlices: Array<[number, number, number, number, number, number, number, number, number, number, number]> = [
    [-0.10, hipRx * 0.88, 0.056 * H * depthScale, -0.004 * H, 0.08, 0, 0.86, B_HIPS, 1, B_HIPS, 0],
    [-0.02, hipRx * 1.00, 0.064 * H * depthScale, -0.008 * H, 0.14, 0, 0.93, B_HIPS, 0.9, B_SPINE, 0.1],
    [0.08,  hipRx * 0.98, 0.063 * H * depthScale, -0.006 * H, 0.10, 0, 0.97, B_HIPS, 0.7, B_SPINE, 0.3],
    // Smooth waist curve
    [0.22,  waistRx * 0.96, 0.058 * H * depthScale, 0.002 * H, 0, 0, 0.99, B_HIPS, 0.3, B_SPINE, 0.7],
    [0.36,  waistRx * 0.98, 0.059 * H * depthScale, 0.006 * H, 0, 0, 1.00, B_SPINE, 0.75, B_CHEST, 0.25],
    // Ribcage -> lower chest
    [0.54,  shW * 0.84, 0.066 * H * depthScale, 0.004 * H, 0, isF ? 0.12 : 0.05, 1.00, B_SPINE, 0.28, B_CHEST, 0.72],
    // Full chest / pectorals / bust
    [0.70,  shW * 0.94, 0.070 * H * depthScale, 0.002 * H, 0, isF ? 0.22 : 0.10, 1.00, B_CHEST, 1, B_CHEST, 0],
    // Upper chest / clavicle / rounded shoulder line
    [0.85,  shW * 0.98, 0.060 * H * depthScale, -0.003 * H, 0, 0.04, 0.98, B_CHEST, 0.95, B_NECK, 0.05],
    // Natural sloping trapezius into neck base
    [0.95,  shW * 0.62, 0.046 * H * depthScale, -0.006 * H, 0, 0, 0.95, B_CHEST, 0.65, B_NECK, 0.35],
    [1.04,  headH * 0.27, headH * 0.25, -0.004 * H, 0, 0, 0.91, B_CHEST, 0.25, B_NECK, 0.75],
  ];

  const makeTorsoRing = (s: typeof torsoSlices[number], u0: number, u1: number, v: number): RingPoint[] => {
    const [t, rx, rz, zOff, glute, chestS, ao, b0, w0, b1, w1] = s;
    const y = legH + t * torsoH;
    const ring: RingPoint[] = [];
    for (let j = 0; j <= seg; j++) {
      const frac = j / seg;
      const th = frac * Math.PI * 2;
      const sn = -Math.sin(th), cs = -Math.cos(th);
      let lx = sn * rx;
      let lz = cs * rz + zOff;
      const backMask = Math.max(0, -cs);
      const frontMask = Math.max(0, cs);
      // Subtle spinal indentation on back
      lz += backMask * backMask * Math.exp(-((sn * 3.5) ** 2)) * 0.006 * H;
      // Natural glute contour
      if (glute > 0 && backMask > 0) {
        lz -= glute * backMask * Math.exp(-(((Math.abs(sn) - 0.42) / 0.36) ** 2)) * rz;
      }
      // Natural chest / bust contour
      if (chestS > 0 && frontMask > 0) {
        lz += chestS * frontMask * Math.exp(-(((Math.abs(sn) - 0.40) / 0.38) ** 2)) * rz;
      }
      ring.push({ x: lx, y, z: lz, u: u0 + frac * (u1 - u0), v, ao, b0, w0, b1, w1 });
    }
    return ring;
  };

  // Pelvis lower section (trouser UV)
  loftRings(B, [
    makeTorsoRing(torsoSlices[0], 0.01, 0.49, 0.42),
    makeTorsoRing(torsoSlices[1], 0.01, 0.49, 0.455),
    makeTorsoRing(torsoSlices[2], 0.01, 0.49, 0.488),
  ], true, false);

  // Upper outfit torso (u in [0.5, 1.0], v in [0.505, 0.99])
  const shirtRings: RingPoint[][] = [];
  for (let i = 2; i < torsoSlices.length; i++) {
    const s = torsoSlices[i];
    const tv = clamp01((s[0] - 0.08) / (1.04 - 0.08));
    shirtRings.push(makeTorsoRing(s, 0.505, 0.995, 0.505 + tv * 0.485));
  }
  loftRings(B, shirtRings, false, true);

  // =========================================================================
  // 2. CONTINUOUS NECK + SCULPTED ANATOMICAL HEAD (landmarks aligned to atlas!)
  // =========================================================================
  const hw = headH * (isF ? 0.375 : 0.395);
  const hh = headH * 0.50;
  const hd = headH * (isF ? 0.435 : 0.455);
  const headCenterY = headBaseY + headH * 0.47;
  const headSeg = m.light ? 16 : 28;
  const headRows = m.light ? 14 : 22;

  // Neck loft
  const neckR = headH * (isF ? 0.21 : 0.245);
  const neckRings: RingPoint[][] = [];
  for (const ns of [
    { y: neckBaseY - headH * 0.09, rx: neckR * 1.18, rz: neckR * 1.12, fv: 0.02, ao: 0.87, b0: B_CHEST, w0: 0.3, b1: B_NECK, w1: 0.7 },
    { y: neckBaseY + m.neckLen * 0.50, rx: neckR * 0.98, rz: neckR * 0.96, fv: 0.07, ao: 0.92, b0: B_NECK, w0: 0.75, b1: B_HEAD, w1: 0.25 },
    { y: headBaseY + headH * 0.14, rx: neckR * 1.04, rz: neckR * 1.02, fv: 0.12, ao: 0.89, b0: B_NECK, w0: 0.25, b1: B_HEAD, w1: 0.75 },
  ]) {
    const ring: RingPoint[] = [];
    for (let j = 0; j <= headSeg; j++) {
      const frac = j / headSeg;
      const th = frac * Math.PI * 2;
      ring.push({
        x: -Math.sin(th) * ns.rx, y: ns.y, z: -Math.cos(th) * ns.rz - headH * 0.03,
        u: 0.005 + frac * 0.49, v: 0.5 + ns.fv * 0.495,
        ao: ns.ao, b0: ns.b0, w0: ns.w0, b1: ns.b1, w1: ns.w1,
      });
    }
    neckRings.push(ring);
  }
  loftRings(B, neckRings, false, false);

  // Sculpted head mesh — eyes sit at vertical midpoint (t=0.50, fv=0.540)!
  const headRings: RingPoint[][] = [];
  for (let r = 0; r <= headRows; r++) {
    const t = r / headRows;
    const phi = (t - 0.5) * Math.PI;
    const cPhi = Math.cos(phi);
    const sPhi = Math.sin(phi);
    // Non-linear fv mapping so eye level (t=0.50) lands cleanly at fv=0.540!
    const fv = 0.09 + t * 0.90;
    const ring: RingPoint[] = [];
    for (let j = 0; j <= headSeg; j++) {
      const frac = j / headSeg;
      const th = frac * Math.PI * 2;
      const sn = -Math.sin(th), cs = -Math.cos(th);
      const ax = Math.abs(frac - 0.5);

      const jawTaper = t < 0.46 ? 0.76 + 0.24 * Math.pow(t / 0.46, 0.65) : 1.0;
      const craniumBack = t > 0.42 && cs < 0 ? 1 + 0.12 * (-cs) * Math.sin(((t - 0.42) / 0.58) * Math.PI) : 1.0;
      let lx = sn * cPhi * hw * jawTaper;
      let ly = headCenterY + sPhi * hh;
      let lz = cs * cPhi * hd * craniumBack * (t < 0.34 ? 0.88 + 0.12 * (t / 0.34) : 1.0);
      let ao = 1.0;

      if (cs > 0) {
        // Defined chin (fv ~ 0.18)
        const chin = Math.exp(-(((fv - 0.18) / 0.065) ** 2)) * Math.exp(-((ax / 0.075) ** 2));
        lz += chin * hd * (isF ? 0.065 : 0.10);
        ly -= chin * hh * 0.03;

        // Cheekbones (fv ~ 0.45, ax ~ 0.10)
        const cheek = Math.exp(-(((fv - 0.45) / 0.085) ** 2)) * Math.exp(-(((ax - 0.10) / 0.05) ** 2));
        lz += cheek * hd * 0.06;
        lx += Math.sign(lx) * cheek * hw * 0.05;

        // Eye socket recess aligned with atlas eyeCy = 0.540, eyeCx = 0.056!
        const socket = Math.exp(-(((fv - 0.505) / 0.042) ** 2)) * Math.exp(-(((ax - 0.058) / 0.040) ** 2));
        lz -= socket * hd * 0.075;
        ao -= socket * 0.06;

        // Brow ridge above eyes (fv ~ 0.605)
        const brow = Math.exp(-(((fv - 0.568) / 0.032) ** 2)) * Math.exp(-((ax / 0.10) ** 2));
        lz += brow * hd * (isF ? 0.03 : 0.055);

        // Sculpted nose aligned with atlas nose tip fv = 0.415..0.535!
        const noseV = Math.exp(-(((fv - 0.405) / 0.056) ** 2)) * (fv > 0.35 && fv < 0.53 ? 1 : 0);
        const noseProfile = Math.exp(-((ax / 0.025) ** 2)) * (0.42 + 0.58 * clamp01((0.52 - fv) / 0.13));
        lz += noseV * noseProfile * hd * 0.20;

        // Subtle lip volume aligned with atlas fv = 0.305!
        const lip = Math.exp(-(((fv - 0.285) / 0.024) ** 2)) * Math.exp(-((ax / 0.042) ** 2));
        lz += lip * hd * 0.055;
      }

      if (t < 0.15) ao -= (1 - t / 0.15) * 0.13;

      ring.push({
        x: lx, y: ly, z: lz,
        u: 0.005 + frac * 0.49, v: 0.5 + fv * 0.495,
        ao, b0: B_HEAD, w0: 1, b1: B_HEAD, w1: 0,
      });
    }
    headRings.push(ring);
  }
  loftRings(B, headRings, false, false);

  // Sculpted Ears
  for (const side of [-m.rightX, m.rightX]) {
    const earRings: RingPoint[][] = [];
    const eSeg = m.light ? 6 : 8;
    const earY = headCenterY - headH * 0.02;
    const earX = side * hw * 0.96;
    for (const [et, dx, ry, rz] of [
      [0.0, 0.008, headH * 0.088, headH * 0.052],
      [0.45, headH * 0.035, headH * 0.102, headH * 0.062],
      [1.0, headH * 0.016, headH * 0.052, headH * 0.032],
    ] as Array<[number, number, number, number]>) {
      const ring: RingPoint[] = [];
      for (let j = 0; j <= eSeg; j++) {
        const a = (j / eSeg) * Math.PI * 2;
        ring.push({
          x: earX + side * dx, y: earY + Math.sin(a) * ry, z: -headH * 0.03 + Math.cos(a) * rz - et * headH * 0.025,
          u: 0.12, v: 0.74, ao: 0.90 + et * 0.08, b0: B_HEAD, w0: 1, b1: B_HEAD, w1: 0,
        });
      }
      earRings.push(ring);
    }
    loftRings(B, earRings, false, true);
  }

  // =========================================================================
  // 3. NATURAL LAYERED HAIR VOLUME & OPTIONAL HEADWEAR
  // =========================================================================
  if (m.hairStyle !== 'bald') {
    const hRows = m.light ? 8 : 12;
    const hSeg = m.light ? 14 : 24;
    const vol = m.hairStyle === 'curly' ? 1.22 : m.hairStyle === 'spiky' ? 1.19 : m.hairStyle === 'long' || m.hairStyle === 'medium' ? 1.14 : 1.11;
    const hairRings: RingPoint[][] = [];
    for (let r = 0; r <= hRows; r++) {
      const rt = r / hRows;
      const ring: RingPoint[] = [];
      for (let j = 0; j <= hSeg; j++) {
        const frac = j / hSeg;
        const th = frac * Math.PI * 2;
        const sn = -Math.sin(th), cs = -Math.cos(th);
        const ax = Math.abs(frac - 0.5);
        // Fuller modern hairline: sweeps cleanly over forehead without receding, covers temples & nape!
        const baseLat = cs > 0
          ? 0.34 + 0.15 * cs - 0.05 * Math.cos(ax * Math.PI * 5)
          : m.hairStyle === 'long' ? -0.52 : m.hairStyle === 'medium' ? -0.26 : -0.14;
        const phi = baseLat + rt * (Math.PI * 0.5 - baseLat);
        const cPhi = Math.cos(phi), sPhi = Math.sin(phi);
        const spike = m.hairStyle === 'spiky' && rt > 0.30 && rt < 0.92 ? 1 + 0.11 * Math.abs(Math.sin(th * 6 + rt * 5)) : 1;
        const curl = m.hairStyle === 'curly' ? 1 + 0.07 * Math.sin(th * 8 + rt * 7) : 1;
        // Slightly fuller on top/crown like real styled hair
        const topLift = 1 + (vol - 1) * (0.55 + 0.45 * Math.sin(rt * Math.PI * 0.85));
        const thick = topLift * spike * curl;
        const lx = sn * cPhi * hw * thick;
        const ly = headCenterY + sPhi * hh * (1 + (vol - 1) * 0.95 * rt);
        const lz = cs * cPhi * hd * thick * (cs < 0 ? 1.09 : 1.02);
        const b1 = m.hairStyle === 'long' && rt < 0.25 && cs < 0 ? B_CHEST : B_HEAD;
        const w1 = b1 === B_CHEST ? 0.35 * (1 - rt / 0.25) : 0;
        ring.push({
          x: lx, y: ly, z: lz,
          u: 0.755 + frac * 0.24, v: 0.255 + rt * 0.24,
          ao: 0.86 + rt * 0.14,
          b0: B_HEAD, w0: 1 - w1, b1, w1,
        });
      }
      hairRings.push(ring);
    }
    loftRings(B, hairRings, false, false);

    // Flowing shoulder drape for 'long' hair
    if (m.hairStyle === 'long') {
      const dSeg = m.light ? 10 : 14;
      const drapeRings: RingPoint[][] = [];
      for (let i = 0; i <= 5; i++) {
        const dt = i / 5;
        const dy = headCenterY - headH * (0.18 + dt * 0.92);
        const rx = hw * (1.16 + dt * 0.24);
        const rz = hd * (0.98 + dt * 0.10);
        const ring: RingPoint[] = [];
        for (let j = 0; j <= dSeg; j++) {
          const frac = j / dSeg;
          // Back & side arc only (keeps face completely open!)
          const th = (frac - 0.5) * Math.PI * 1.28; // -0.64pi .. +0.64pi centered at -Z (back)
          const lx = -Math.sin(th) * rx;
          const lz = -Math.cos(th) * rz - headH * 0.08;
          const wChest = clamp01(dt * 0.85);
          ring.push({
            x: lx, y: dy, z: lz,
            u: 0.76 + frac * 0.23, v: 0.26 + (1 - dt) * 0.22, ao: 0.86 + (1 - dt) * 0.12,
            b0: B_HEAD, w0: 1 - wChest, b1: B_CHEST, w1: wChest,
          });
        }
        drapeRings.push(ring);
      }
      loftRings(B, drapeRings, false, false);
    }

    if (m.hairStyle === 'ponytail' || m.hairStyle === 'bun') {
      const pSeg = m.light ? 8 : 12;
      const pRings: RingPoint[][] = [];
      const isBun = m.hairStyle === 'bun';
      const steps = isBun ? 6 : 8;
      for (let i = 0; i <= steps; i++) {
        const pt = i / steps;
        const rad = isBun
          ? headH * 0.19 * Math.sin(pt * Math.PI * 0.92 + 0.1)
          : headH * (0.09 + 0.08 * Math.sin(pt * Math.PI)) * (1 - 0.55 * pt);
        const py = isBun ? headCenterY + headH * (0.28 + 0.20 * pt) : headCenterY + headH * (0.14 - 0.52 * pt);
        const pz = isBun ? -hd * (0.85 + 0.28 * Math.sin(pt * Math.PI)) : -hd * (1.02 + 0.34 * Math.sin(pt * Math.PI * 0.65));
        const ring: RingPoint[] = [];
        for (let j = 0; j <= pSeg; j++) {
          const frac = j / pSeg;
          const a = frac * Math.PI * 2;
          ring.push({
            x: -Math.sin(a) * rad, y: py + (isBun ? 0 : Math.cos(a) * rad * 0.2), z: pz - Math.cos(a) * rad,
            u: 0.76 + frac * 0.23, v: 0.26 + pt * 0.23, ao: 0.9 + 0.1 * pt,
            b0: B_HEAD, w0: 1, b1: B_HEAD, w1: 0,
          });
        }
        pRings.push(ring);
      }
      loftRings(B, pRings, false, true);
    }
  }

  // Optional Headwear
  if (m.headwear !== 'none') {
    const cSeg = m.light ? 12 : 18;
    const cRows = 6;
    const cScale = m.headwear === 'turban' ? 1.25 : m.headwear === 'helmet' ? 1.22 : 1.15;
    const hatRings: RingPoint[][] = [];
    for (let r = 0; r <= cRows; r++) {
      const rt = r / cRows;
      const phi = (m.headwear === 'helmet' ? 0.04 : 0.20) + rt * (Math.PI * 0.5 - (m.headwear === 'helmet' ? 0.04 : 0.20));
      const cPhi = Math.cos(phi), sPhi = Math.sin(phi);
      const ring: RingPoint[] = [];
      for (let j = 0; j <= cSeg; j++) {
        const frac = j / cSeg;
        const th = frac * Math.PI * 2;
        const sn = -Math.sin(th), cs = -Math.cos(th);
        const brim = m.headwear === 'cap' && r === 0 && cs > 0.30 ? 1 + (cs - 0.30) * 0.95 : 1;
        ring.push({
          x: sn * cPhi * hw * cScale,
          y: headCenterY + sPhi * hh * cScale * (m.headwear === 'turban' ? 1.08 : 1.02),
          z: cs * cPhi * hd * cScale * brim,
          u: 0.755 + frac * 0.24, v: 0.005 + rt * 0.24, ao: 0.92 + rt * 0.08,
          b0: B_HEAD, w0: 1, b1: B_HEAD, w1: 0,
        });
      }
      hatRings.push(ring);
    }
    loftRings(B, hatRings, false, false);
  }

  // =========================================================================
  // 4. CONTINUOUS ATHLETIC ARMS + 5-FINGER HANDS (both sides via rightX)
  // =========================================================================
  const buildArm = (side: number, shBone: number, elBone: number) => {
    const shX = side * m.shoulderW;
    const shY = legH + torsoH * 0.55 + torsoH * 0.38;
    const armLen = m.upperArmH + m.foreArmH;
    const armR = m.limbT * (isF ? 0.94 : 1.12);

    const stations: Array<[number, number, number, number, number, number, number, number]> = [
      [-0.02, armR * 0.36, armR * 0.36, -side * armR * 0.65, B_CHEST, 0.85, shBone, 0.15],
      [0.02,  armR * 0.56, armR * 0.54, -side * armR * 0.28, B_CHEST, 0.45, shBone, 0.55],
      [0.09,  armR * 0.61, armR * 0.60, -side * armR * 0.04, shBone, 0.85, B_CHEST, 0.15],
      [0.20,  armR * 0.57, armR * 0.57, side * 0.004 * H,    shBone, 1.0, shBone, 0],
      [0.34,  armR * 0.52, armR * 0.53, side * 0.008 * H,    shBone, 1.0, shBone, 0],
      [0.44,  armR * 0.49, armR * 0.50, 0,                   shBone, 0.82, elBone, 0.18],
      // Smoothly blended elbow joint
      [0.49,  armR * 0.47, armR * 0.48, 0,                   shBone, 0.50, elBone, 0.50],
      [0.55,  armR * 0.48, armR * 0.49, 0,                   shBone, 0.18, elBone, 0.82],
      [0.74,  armR * 0.43, armR * 0.43, 0,                   elBone, 1.0, elBone, 0],
      [0.95,  armR * 0.34, armR * 0.32, 0,                   elBone, 1.0, elBone, 0],
      [1.00,  armR * 0.32, armR * 0.28, 0,                   elBone, 1.0, elBone, 0],
    ];

    const makeArmRing = (st: typeof stations[number], useSleeve: boolean): RingPoint[] => {
      const [t, rx, rz, xOff, b0, w0, b1, w1] = st;
      const y = shY - t * armLen;
      const ring: RingPoint[] = [];
      for (let j = 0; j <= limbSeg; j++) {
        const frac = j / limbSeg;
        const th = frac * Math.PI * 2;
        const lx = shX + xOff - Math.sin(th) * rx;
        const lz = -Math.cos(th) * rz;
        const inner = Math.max(0, -side * (-Math.sin(th)));
        const ao = 1 - (t < 0.25 ? inner * (1 - t / 0.25) * 0.15 : 0);
        const u = useSleeve ? 0.51 + frac * 0.48 : 0.51 + frac * 0.23;
        const v = useSleeve ? 0.52 + (1 - clamp01(t)) * 0.44 : 0.26 + (1 - clamp01(t)) * 0.22;
        ring.push({ x: lx, y, z: lz, u, v, ao, b0, w0, b1, w1 });
      }
      return ring;
    };

    const splitIdx = longSleeve ? 9 : 4;
    const sleeveRings: RingPoint[][] = [];
    for (let i = 0; i <= splitIdx; i++) sleeveRings.push(makeArmRing(stations[i], true));
    loftRings(B, sleeveRings, true, false);

    const skinRings: RingPoint[][] = [];
    for (let i = splitIdx; i < stations.length; i++) skinRings.push(makeArmRing(stations[i], false));
    loftRings(B, skinRings, false, false);

    // Sculpted Palm + 5 distinct fingers
    const wristY = shY - armLen;
    const palmL = m.limbT * 0.74;
    const palmW = armR * 0.36;
    const palmD = armR * 0.58;
    const pSeg = m.light ? 6 : 10;
    const palmRings: RingPoint[][] = [];
    for (const [pt, px, pz, zOff] of [
      [0.0,  armR * 0.28, armR * 0.30, 0],
      [0.35, palmW * 0.78, palmD * 0.88, 0.004 * H],
      [0.85, palmW * 0.72, palmD * 0.96, 0.006 * H],
      [1.0,  palmW * 0.55, palmD * 0.85, 0.005 * H],
    ] as Array<[number, number, number, number]>) {
      const ring: RingPoint[] = [];
      for (let j = 0; j <= pSeg; j++) {
        const frac = j / pSeg;
        const th = frac * Math.PI * 2;
        ring.push({
          x: shX - Math.sin(th) * px, y: wristY - pt * palmL, z: zOff - Math.cos(th) * pz,
          u: 0.52 + frac * 0.21, v: 0.28 + pt * 0.16, ao: 0.96, b0: elBone, w0: 1, b1: elBone, w1: 0,
        });
      }
      palmRings.push(ring);
    }
    loftRings(B, palmRings, false, true);

    const addFinger = (ox: number, oy: number, oz: number, len: number, rad: number, curlIn: number, tiltZ: number) => {
      const fSeg = m.light ? 5 : 6;
      const fRings: RingPoint[][] = [];
      for (const [ft, rs] of [[0, 1.0], [0.48, 0.88], [0.85, 0.74], [1.0, 0.42]] as Array<[number, number]>) {
        const bend = ft * ft * curlIn;
        const fx = ox - side * bend * len * 0.35;
        const fy = oy - ft * len;
        const fz = oz + ft * tiltZ * len;
        const ring: RingPoint[] = [];
        for (let j = 0; j <= fSeg; j++) {
          const frac = j / fSeg;
          const th = frac * Math.PI * 2;
          ring.push({
            x: fx - Math.sin(th) * rad * rs, y: fy, z: fz - Math.cos(th) * rad * rs,
            u: 0.56 + frac * 0.14, v: 0.30 + ft * 0.19, ao: 0.94 + ft * 0.05, b0: elBone, w0: 1, b1: elBone, w1: 0,
          });
        }
        fRings.push(ring);
      }
      loftRings(B, fRings, false, true);
    };

    const knuckY = wristY - palmL * 0.95;
    if (m.light) {
      addFinger(shX - side * palmW * 0.25, wristY - palmL * 0.45, palmD * 0.82, palmL * 0.55, armR * 0.12, 0.35, 0.35);
      addFinger(shX, knuckY, 0.004 * H, palmL * 0.72, armR * 0.26, 0.45, 0.05);
    } else {
      addFinger(shX - side * palmW * 0.35, wristY - palmL * 0.42, palmD * 0.82, palmL * 0.58, armR * 0.115, 0.38, 0.38);
      for (const [zf, lf, rf] of [[0.58, 0.76, 0.098], [0.18, 0.84, 0.100], [-0.22, 0.76, 0.095], [-0.58, 0.60, 0.084]] as Array<[number, number, number]>) {
        addFinger(shX, knuckY, zf * palmD * 0.88 + 0.004 * H, palmL * lf, armR * rf, 0.48, 0.04);
      }
    }
  };

  buildArm(-m.rightX, B_L_SH, B_L_EL);
  buildArm(m.rightX, B_R_SH, B_R_EL);

  // =========================================================================
  // 5. CONTINUOUS ATHLETIC LEGS + SCULPTED SNEAKERS/SHOES
  // =========================================================================
  const buildLeg = (side: number, hipBone: number, kneeBone: number) => {
    const hx = side * m.hipW;
    const legR = m.limbT * (isF ? 1.04 : 1.10);
    const thighFrac = m.thighH / legH;
    const shoeH = Math.max(0.068 * H, m.limbT * 0.78);

    const stations: Array<[number, number, number, number, number, number, number, number]> = [
      [-0.03, legR * 0.94, legR * 0.92, 0,           B_HIPS, 0.65, hipBone, 0.35],
      [0.06,  legR * 0.90, legR * 0.90, 0.003 * H,   B_HIPS, 0.25, hipBone, 0.75],
      [0.24,  legR * 0.78, legR * 0.80, 0.006 * H,   hipBone, 1.0, hipBone, 0],
      [thighFrac - 0.08, legR * 0.65, legR * 0.67, 0.004 * H, hipBone, 0.82, kneeBone, 0.18],
      // Smoothly blended knee joint
      [thighFrac,        legR * 0.58, legR * 0.60, 0.005 * H, hipBone, 0.50, kneeBone, 0.50],
      [thighFrac + 0.08, legR * 0.57, legR * 0.59, -0.003 * H, hipBone, 0.18, kneeBone, 0.82],
      // Sculpted calf fullness
      [thighFrac + 0.18, legR * 0.59, legR * 0.64, -0.010 * H, kneeBone, 1.0, kneeBone, 0],
      [0.84,             legR * 0.46, legR * 0.48, -0.004 * H, kneeBone, 1.0, kneeBone, 0],
      [0.95,             legR * 0.40, legR * 0.42, 0,          kneeBone, 1.0, kneeBone, 0],
    ];

    const legRings: RingPoint[][] = [];
    for (const [tf, rx, rz, zOff, b0, w0, b1, w1] of stations) {
      const y = legH - tf * (legH - shoeH * 0.85);
      const ring: RingPoint[] = [];
      for (let j = 0; j <= limbSeg; j++) {
        const frac = j / limbSeg;
        const th = frac * Math.PI * 2;
        const lx = hx - Math.sin(th) * rx;
        const lz = zOff - Math.cos(th) * rz;
        const inner = Math.max(0, -side * (-Math.sin(th)));
        const ao = 1 - (tf < 0.22 ? inner * (1 - tf / 0.22) * 0.15 : 0);
        ring.push({
          x: lx, y, z: lz,
          u: 0.01 + frac * 0.48, v: 0.02 + (1 - clamp01(tf)) * 0.44,
          ao, b0, w0, b1, w1,
        });
      }
      legRings.push(ring);
    }
    loftRings(B, legRings, true, false);

    // Sculpted Sneaker / Shoe
    const footLen = m.limbT * 2.45;
    const footW = m.limbT * 0.54;
    const sSeg = m.light ? 8 : 12;
    const shoeRings: RingPoint[][] = [];
    for (const [sy, wx, zBack, zFront, sv] of [
      [-0.004,         footW * 0.96, footLen * 0.30, footLen * 0.68, 0.02],
      [shoeH * 0.22,   footW * 1.02, footLen * 0.31, footLen * 0.71, 0.18],
      [shoeH * 0.52,   footW * 0.98, footLen * 0.29, footLen * 0.64, 0.45],
      [shoeH * 0.80,   footW * 0.82, footLen * 0.26, footLen * 0.38, 0.72],
      [shoeH * 1.05,   legR * 0.45,  legR * 0.47,    legR * 0.47,    0.94],
    ] as Array<[number, number, number, number, number]>) {
      const ring: RingPoint[] = [];
      for (let j = 0; j <= sSeg; j++) {
        const frac = j / sSeg;
        const th = frac * Math.PI * 2;
        const sn = -Math.sin(th), cs = -Math.cos(th);
        const zR = cs >= 0 ? zFront : zBack;
        ring.push({
          x: hx + sn * wx * (cs > 0.3 ? 0.92 : 1.0), y: sy, z: cs * zR,
          u: 0.505 + frac * 0.24, v: 0.005 + sv * 0.24, ao: 0.88 + sv * 0.12,
          b0: kneeBone, w0: 1, b1: kneeBone, w1: 0,
        });
      }
      shoeRings.push(ring);
    }
    loftRings(B, shoeRings, true, false);
  };

  buildLeg(-m.rightX, B_L_HIP, B_L_KNEE);
  buildLeg(m.rightX, B_R_HIP, B_R_KNEE);

  // =========================================================================
  // 6. FINALIZE BUFFER GEOMETRY, SMOOTH NORMALS & PER-BONE HIT BOXES
  // =========================================================================
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.Float32BufferAttribute(B.pos, 3);
  const uvAttr = new THREE.Float32BufferAttribute(B.uv, 2);
  const colAttr = new THREE.Float32BufferAttribute(B.col, 3);
  const siAttr = new THREE.Uint16BufferAttribute(B.si, 4);
  const swAttr = new THREE.Float32BufferAttribute(B.sw, 4);
  const idxAttr = B.pos.length / 3 > 65535
    ? new THREE.Uint32BufferAttribute(B.idx, 1)
    : new THREE.Uint16BufferAttribute(B.idx, 1);

  geo.setAttribute('position', posAttr);
  geo.setIndex(idxAttr);
  geo.computeVertexNormals();
  const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;

  const boneOriginY: number[] = [
    legH,
    legH,
    legH + torsoH * 0.55,
    legH + torsoH * 1.05,
    legH + torsoH * 1.05 + m.neckLen,
    legH + torsoH * 0.55 + torsoH * 0.38,
    legH + torsoH * 0.55 + torsoH * 0.38 - m.upperArmH,
    legH + torsoH * 0.55 + torsoH * 0.38,
    legH + torsoH * 0.55 + torsoH * 0.38 - m.upperArmH,
    legH,
    legH - m.thighH,
    legH,
    legH - m.thighH,
  ];
  const boneOriginX: number[] = [
    0, 0, 0, 0, 0,
    -m.rightX * m.shoulderW, -m.rightX * m.shoulderW,
    m.rightX * m.shoulderW,  m.rightX * m.shoulderW,
    -m.rightX * m.hipW,      -m.rightX * m.hipW,
    m.rightX * m.hipW,       m.rightX * m.hipW,
  ];
  const boneBoxes = new Map<number, THREE.Box3>();
  const vCount = posAttr.count;
  const tmpV = new THREE.Vector3();
  const bounds = new THREE.Box3();
  for (let i = 0; i < vCount; i++) {
    const vx = posAttr.getX(i), vy = posAttr.getY(i), vz = posAttr.getZ(i);
    tmpV.set(vx, vy, vz);
    bounds.expandByPoint(tmpV);
    const bi = siAttr.getX(i);
    let box = boneBoxes.get(bi);
    if (!box) { box = new THREE.Box3(); boneBoxes.set(bi, box); }
    tmpV.set(vx - (boneOriginX[bi] || 0), vy - (boneOriginY[bi] || 0), vz);
    box.expandByPoint(tmpV);
  }
  const boxes: Array<{ bone: number; box: THREE.Box3 }> = [];
  for (const [bone, box] of boneBoxes) boxes.push({ bone, box });

  const shape: HumanBodyShape = {
    position: posAttr, normal: normAttr, uv: uvAttr, color: colAttr,
    skinIndex: siAttr, skinWeight: swAttr, index: idxAttr, boxes, bounds,
  };
  if (SHAPE_CACHE.size >= 32) SHAPE_CACHE.clear();
  SHAPE_CACHE.set(key, shape);
  return shape;
}
`;
