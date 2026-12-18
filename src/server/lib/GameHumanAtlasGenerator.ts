// PROCEDURAL PBR HUMAN ATLAS (NB-12, 2026-12-18).
// Pure Uint8Array -> THREE.DataTexture generator (zero Canvas2D/DOM dependency, works identically in Node/vitest and WebGL).
// Produces synchronized sRGB albedo map + linear tangent-space normalMap + linear roughnessMap for ONE draw call per person.
// Cached per look palette + resolution tier so a crowd of 50 people shares texture memory.

export const GAME_HUMAN_ATLAS_PATH = 'src/game/three/humanAtlas.ts';

export const GAME_HUMAN_ATLAS = String.raw`import * as THREE from 'three';

export type HumanGender = 'male' | 'female' | 'neutral';
export type HumanAge = 'adult' | 'child';
export type HumanHairStyle = 'short' | 'medium' | 'long' | 'ponytail' | 'bun' | 'curly' | 'spiky' | 'bald';
export type HumanFacialHair = 'none' | 'stubble' | 'beard' | 'mustache' | 'goatee';
export type HumanOutfit = 'tshirt' | 'shirt' | 'jacket' | 'hoodie' | 'kurta' | 'suit' | 'athletic';
export type HumanHeadwear = 'none' | 'cap' | 'beanie' | 'helmet' | 'turban';

export interface HumanAtlasSpec {
  skin: number;
  hair: number;
  shirt: number;
  trousers: number;
  shoes: number;
  eyeColor: number;
  gender: HumanGender;
  age: HumanAge;
  hairStyle: HumanHairStyle;
  facialHair: HumanFacialHair;
  outfit: HumanOutfit;
  headwear: HumanHeadwear;
  /** Texture resolution (512 on full tier, 256 on light tier). */
  size: number;
}

export interface HumanAtlasSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  size: number;
  key: string;
}

const ATLAS_CACHE = new Map<string, HumanAtlasSet>();

function hexRgb(hex: number): [number, number, number] {
  const c = Math.max(0, Math.min(0xffffff, Math.round(hex)));
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
}

function clamp255(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1e-6));
  return t * t * (3 - 2 * t);
}

function hash2(x: number, y: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function noise2(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number): number {
  return noise2(x, y) * 0.55 + noise2(x * 2.13 + 7.1, y * 2.13 - 3.7) * 0.3 + noise2(x * 4.31 - 11.3, y * 4.31 + 5.9) * 0.15;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function shadeRgb(c: [number, number, number], mul: number, add = 0): [number, number, number] {
  return [c[0] * mul + add, c[1] * mul + add, c[2] * mul + add];
}

function atlasKey(s: HumanAtlasSpec): string {
  return [
    s.skin.toString(16), s.hair.toString(16), s.shirt.toString(16),
    s.trousers.toString(16), s.shoes.toString(16), s.eyeColor.toString(16),
    s.gender, s.age, s.hairStyle, s.facialHair, s.outfit, s.headwear, s.size,
  ].join('|');
}

export function getHumanAtlas(spec: HumanAtlasSpec): HumanAtlasSet {
  const key = atlasKey(spec);
  const cached = ATLAS_CACHE.get(key);
  if (cached) return cached;

  const S = spec.size >= 384 ? 512 : 256;
  const albedo = new Uint8Array(S * S * 4);
  const rough = new Uint8Array(S * S * 4);
  const height = new Float32Array(S * S);

  const skin = hexRgb(spec.skin);
  const hair = hexRgb(spec.hair);
  const shirt = hexRgb(spec.shirt);
  const trousers = hexRgb(spec.trousers);
  const shoes = hexRgb(spec.shoes);
  const irisBase = hexRgb(spec.eyeColor);

  const skinWarm: [number, number, number] = [
    Math.min(255, skin[0] * 1.08 + 14),
    skin[1] * 0.92 + 2,
    skin[2] * 0.86,
  ];
  const skinShadow: [number, number, number] = [skin[0] * 0.68, skin[1] * 0.60, skin[2] * 0.58];
  const lipColor: [number, number, number] = spec.gender === 'female'
    ? [Math.min(255, skin[0] * 0.86 + 48), skin[1] * 0.52 + 8, skin[2] * 0.54 + 12]
    : [Math.min(255, skin[0] * 0.84 + 26), skin[1] * 0.62 + 6, skin[2] * 0.60 + 6];
  const lipDark = shadeRgb(lipColor, 0.52);
  const innerTee: [number, number, number] =
    (shirt[0] + shirt[1] + shirt[2]) > 390 ? [38, 42, 50] : [234, 236, 240];
  const beltLeather: [number, number, number] = [34, 25, 20];
  const buckleMetal: [number, number, number] = [196, 186, 158];
  const soleColor: [number, number, number] = [234, 234, 238];

  const put = (px: number, py: number, rgb: [number, number, number], r01: number, h: number) => {
    const idx = py * S + px;
    const o = idx * 4;
    albedo[o] = clamp255(rgb[0]);
    albedo[o + 1] = clamp255(rgb[1]);
    albedo[o + 2] = clamp255(rgb[2]);
    albedo[o + 3] = 255;
    const rv = clamp255(clamp01(r01) * 255);
    rough[o] = rv; rough[o + 1] = rv; rough[o + 2] = rv; rough[o + 3] = 255;
    height[idx] = h;
  };

  const half = S >> 1;
  const qtr = S >> 2;

  // =========================================================================
  // 1. FACE & HEAD REGION: u in [0, 0.5), v in [0.5, 1.0)
  //    Anatomical landmarks (matching sculpted head mesh):
  //    fv = 0.00..0.12 neck, 0.18 chin, 0.305 lips, 0.415 nose tip, 0.540 eyes, 0.605 brows, 0.735 hairline
  // =========================================================================
  const eyeCx = 0.058, eyeCy = 0.505;
  for (let py = half; py < S; py++) {
    const fv = (py - half + 0.5) / half;
    for (let px = 0; px < half; px++) {
      const fu = (px + 0.5) / half;
      const dx = fu - 0.5;
      const ax = Math.abs(dx);

      // Base skin with subtle pores & natural tonal warmth
      const pore = (noise2(px * 0.65, py * 0.65) - 0.5) * 0.04;
      const mottle = (fbm(fu * 13, fv * 13) - 0.5) * 0.05;
      let col: [number, number, number] = shadeRgb(skin, 1 + mottle + pore);
      let r01 = 0.56 + pore * 0.35;
      let h = 0.5 + pore * 0.22;

      // Cheek warmth & subtle cheekbone highlight
      const cheekD = Math.hypot((ax - 0.088) / 0.058, (fv - 0.435) / 0.068);
      if (cheekD < 1.3) {
        const w = (1 - smoothstep(0.15, 1.25, cheekD)) * (spec.gender === 'female' ? 0.36 : 0.20);
        col = mixRgb(col, skinWarm, w);
      }

      // Soft jawline / under-chin & neck shading
      const neckShade = 1 - smoothstep(0.02, 0.16, fv);
      if (neckShade > 0) col = mixRgb(col, skinShadow, neckShade * 0.38);

      // Nose bridge highlight, subtle side shadows, underside & nostrils (fv = 0.405..0.545)
      const noseBridge = Math.exp(-((ax / 0.015) ** 2)) * smoothstep(0.38, 0.44, fv) * (1 - smoothstep(0.50, 0.55, fv));
      col = shadeRgb(col, 1 + noseBridge * 0.09);
      h += noseBridge * 0.14;
      const noseSide = Math.exp(-(((ax - 0.024) / 0.012) ** 2)) * smoothstep(0.38, 0.44, fv) * (1 - smoothstep(0.49, 0.54, fv));
      col = mixRgb(col, skinShadow, noseSide * 0.24);
      const noseUnder = Math.exp(-((ax / 0.025) ** 2) - (((fv - 0.375) / 0.013) ** 2));
      col = mixRgb(col, skinShadow, noseUnder * 0.48);
      const nostril = Math.exp(-(((ax - 0.0125) / 0.007) ** 2) - (((fv - 0.382) / 0.0055) ** 2));
      if (nostril > 0.08) {
        col = mixRgb(col, shadeRgb(skinShadow, 0.42), nostril * 0.58);
        h -= nostril * 0.18;
      }

      // Philtrum
      const philtrum = Math.exp(-((ax / 0.008) ** 2) - (((fv - 0.335) / 0.025) ** 2));
      col = mixRgb(col, skinShadow, philtrum * 0.15);

      // ---- EYES (almond shape, sclera, radial iris, limbal ring, pupil, catchlight, lashes & lid crease) ----
      const ex = (ax - eyeCx) / 0.029;
      const ey = (fv - eyeCy) / 0.0175;
      const socketD = Math.hypot((ax - eyeCx) / 0.052, (fv - (eyeCy + 0.005)) / 0.040);
      if (socketD < 1.2) {
        const sw = (1 - smoothstep(0.32, 1.15, socketD)) * 0.26;
        col = mixRgb(col, skinShadow, sw);
        h -= sw * 0.14;
      }
      const almond = Math.hypot(ex, ey * (1 + 0.24 * ex * ex));
      if (almond < 1.32) {
        // Upper eyelid crease
        const crease = Math.exp(-(((fv - (eyeCy + 0.021 - 0.005 * ex * ex)) / 0.0042) ** 2)) * smoothstep(1.22, 0.55, Math.abs(ex));
        if (crease > 0.05) {
          col = mixRgb(col, skinShadow, crease * 0.68);
          h -= crease * 0.12;
        }
        if (almond < 1.0) {
          const edgeAO = smoothstep(0.62, 1.0, almond) * 0.32 + smoothstep(0.18, 0.95, ey) * 0.28;
          const sclera: [number, number, number] = [240 - edgeAO * 50, 236 - edgeAO * 52, 232 - edgeAO * 46];
          col = mixRgb(col, sclera, smoothstep(1.0, 0.82, almond));
          r01 = 0.10;
          h += 0.06;

          const irisD = Math.hypot((ax - eyeCx) / 0.0155, (fv - (eyeCy - 0.001)) / 0.0155);
          if (irisD < 1.05) {
            const ang = Math.atan2(fv - eyeCy, ax - eyeCx);
            const fiber = 0.84 + 0.30 * noise2(ang * 5.0 + 3.0, irisD * 8.0);
            const limbal = smoothstep(0.74, 1.0, irisD);
            let irisCol = shadeRgb(irisBase, fiber);
            irisCol = mixRgb(irisCol, [16, 14, 16], limbal * 0.78);
            col = mixRgb(col, irisCol, smoothstep(1.04, 0.86, irisD));

            const pupilD = irisD / 0.44;
            if (pupilD < 1.1) col = mixRgb(col, [10, 10, 12], smoothstep(1.08, 0.80, pupilD));

            // Crisp corneal specular catchlight
            const glX = (dx - (dx >= 0 ? eyeCx : -eyeCx) + 0.004) / 0.0038;
            const glY = (fv - (eyeCy + 0.0048)) / 0.0038;
            const glint = Math.exp(-(glX * glX + glY * glY) * 1.45);
            if (glint > 0.12) col = mixRgb(col, [255, 255, 255], clamp01(glint * 0.96));
          }
        }
        // Upper lash line & subtle lower rim
        const upperLash = Math.exp(-(((ey - (0.94 - 0.22 * ex * ex)) / 0.25) ** 2)) * smoothstep(1.18, 0.72, Math.abs(ex));
        if (upperLash > 0.08) {
          col = mixRgb(col, shadeRgb(hair, 0.30), upperLash * (spec.gender === 'female' ? 0.94 : 0.76));
          r01 = Math.max(r01, 0.48);
          h += upperLash * 0.06;
        }
      }

      // ---- EYEBROWS (arched & tapered right above eyes at fv = 0.598..0.612) ----
      const browArch = 0.010 * Math.sin(clamp01((ax - 0.022) / 0.068) * Math.PI);
      const browY = 0.564 + browArch;
      const browHalfW = spec.gender === 'female' ? 0.0062 : 0.0085;
      const browXMask = smoothstep(0.020, 0.032, ax) * (1 - smoothstep(0.082, 0.104, ax));
      const browYMask = Math.exp(-(((fv - browY) / browHalfW) ** 2));
      const browHair = 0.65 + 0.35 * noise2(fu * 145, fv * 55);
      const browMask = browXMask * browYMask * browHair;
      if (browMask > 0.08) {
        col = mixRgb(col, shadeRgb(hair, 0.72), clamp01(browMask * 0.92));
        r01 = 0.74;
        h += browMask * 0.09;
      }

      // ---- MOUTH & LIPS (centered at fv = 0.305) ----
      const mouthW = spec.gender === 'female' ? 0.040 : 0.044;
      const mx = ax / mouthW;
      if (mx < 1.15 && Math.abs(fv - 0.285) < 0.038) {
        const cupid = 0.0042 * Math.cos(Math.min(1, mx) * Math.PI * 2.1);
        const upperTop = 0.298 + cupid * (1 - mx * 0.6);
        const lowerBot = 0.268 + 0.011 * mx * mx;
        const mouthLine = 0.285 + 0.0025 * mx * mx;
        const inLipX = smoothstep(1.06, 0.76, mx);
        const inUpper = smoothstep(mouthLine - 0.003, mouthLine + 0.004, fv) * (1 - smoothstep(upperTop - 0.005, upperTop + 0.003, fv));
        const inLower = smoothstep(lowerBot - 0.004, lowerBot + 0.005, fv) * (1 - smoothstep(mouthLine - 0.003, mouthLine + 0.004, fv));
        const lipMask = clamp01((inUpper + inLower) * inLipX);
        if (lipMask > 0.04) {
          const lowerHi = inLower * Math.exp(-((mx / 0.55) ** 2)) * 0.14;
          col = mixRgb(col, shadeRgb(lipColor, 1 + lowerHi), lipMask * 0.90);
          r01 = 0.32;
          h += lipMask * 0.10;
        }
        const part = Math.exp(-(((fv - mouthLine) / 0.0026) ** 2)) * smoothstep(1.02, 0.70, mx);
        if (part > 0.05) {
          col = mixRgb(col, lipDark, part * 0.88);
          h -= part * 0.12;
        }
      }

      // ---- FACIAL HAIR (adult male) ----
      if (spec.age === 'adult' && spec.facialHair !== 'none') {
        const fhNoise = 0.55 + 0.45 * noise2(fu * 160, fv * 160);
        let fhMask = 0;
        if (spec.facialHair === 'stubble' || spec.facialHair === 'beard') {
          const jawArea = smoothstep(0.14, 0.22, fv) * (1 - smoothstep(0.34, 0.40, fv)) * (1 - smoothstep(0.12, 0.20, ax));
          const chinArea = smoothstep(0.12, 0.18, fv) * (1 - smoothstep(0.27, 0.31, fv)) * (1 - smoothstep(0.05, 0.12, ax));
          const stache = smoothstep(0.318, 0.332, fv) * (1 - smoothstep(0.362, 0.378, fv)) * (1 - smoothstep(0.042, 0.064, ax));
          fhMask = Math.max(jawArea, chinArea, stache);
          fhMask *= spec.facialHair === 'beard' ? 0.86 : 0.34;
        } else if (spec.facialHair === 'mustache') {
          fhMask = smoothstep(0.318, 0.332, fv) * (1 - smoothstep(0.362, 0.378, fv)) * (1 - smoothstep(0.045, 0.068, ax)) * 0.86;
        } else if (spec.facialHair === 'goatee') {
          const chin = smoothstep(0.14, 0.19, fv) * (1 - smoothstep(0.28, 0.30, fv)) * (1 - smoothstep(0.042, 0.066, ax));
          const stache = smoothstep(0.318, 0.332, fv) * (1 - smoothstep(0.362, 0.378, fv)) * (1 - smoothstep(0.042, 0.062, ax));
          fhMask = Math.max(chin, stache) * 0.84;
        }
        const lipClear = Math.hypot(ax / 0.048, (fv - 0.285) / 0.020);
        if (lipClear < 1.0) fhMask *= smoothstep(0.75, 1.0, lipClear);
        if (fhMask > 0.02) {
          col = mixRgb(col, shadeRgb(hair, 0.84), clamp01(fhMask * fhNoise));
          r01 = Math.max(r01, 0.78);
          h += fhMask * fhNoise * 0.08;
        }
      }

      // ---- NATURAL FEATHERED HAIRLINE ----
      if (spec.hairStyle !== 'bald') {
        const frontHairline = 0.700 - 0.025 * Math.cos(ax * Math.PI * 5);
        const sideDrop = smoothstep(0.11, 0.24, ax) * 0.38;
        const lineY = frontHairline - sideDrop;
        const hairEdge = smoothstep(lineY - 0.028, lineY + 0.022, fv + (noise2(fu * 85, fv * 45) - 0.5) * 0.028);
        if (hairEdge > 0.02) {
          const strand = 0.74 + 0.36 * noise2(fu * 180, fv * 30);
          col = mixRgb(col, shadeRgb(hair, strand), hairEdge);
          r01 = 0.65;
          h += hairEdge * 0.08 * strand;
        }
      }

      // Ear inner crease shading
      const earD = Math.hypot((ax - 0.25) / 0.045, (fv - 0.48) / 0.072);
      if (earD < 1.0) col = mixRgb(col, skinShadow, smoothstep(0.75, 0.15, earD) * 0.30);

      put(px, py, col, r01, h);
    }
  }

  // =========================================================================
  // 2. UPPER OUTFIT / TORSO REGION: u in [0.5, 1.0), v in [0.5, 1.0)
  //    Smoothstep anti-aliased lapels, collars, zippers, buttons, pockets & belt!
  // =========================================================================
  for (let py = half; py < S; py++) {
    const tv = (py - half + 0.5) / half;
    for (let px = half; px < S; px++) {
      const tu = (px - half + 0.5) / half;
      const dx = tu - 0.5;
      const ax = Math.abs(dx);

      const weave = ((Math.sin((px + py) * 1.55) * 0.5 + Math.sin((px - py) * 1.55) * 0.5) * 0.032)
        + (noise2(px * 0.45, py * 0.45) - 0.5) * 0.038;
      const fold = (fbm(tu * 8.5, tv * 5.0) - 0.5) * 0.11;
      let col: [number, number, number] = shadeRgb(shirt, 1 + weave + fold);
      let r01 = spec.outfit === 'jacket' ? 0.66 : 0.86;
      let h = 0.5 + weave * 0.75 + fold * 0.55;

      if (spec.outfit === 'jacket' || spec.outfit === 'suit') {
        const vMin = spec.outfit === 'suit' ? 0.44 : 0.08;
        const vHalfW = spec.outfit === 'suit'
          ? 0.014 + smoothstep(0.45, 0.92, tv) * 0.078
          : 0.022 + smoothstep(0.18, 0.92, tv) * 0.056;
        const inV = (1 - smoothstep(vHalfW - 0.008, vHalfW + 0.008, ax)) * smoothstep(vMin - 0.01, vMin + 0.01, tv);
        if (inV > 0.01) {
          let inner = shadeRgb(innerTee, 0.95 + weave * 0.5);
          let ir = 0.85, ih = 0.44;
          if (spec.outfit === 'suit') {
            const tieM = (1 - smoothstep(0.016, 0.023, ax)) * (1 - smoothstep(0.84, 0.87, tv));
            if (tieM > 0.01) {
              inner = mixRgb(inner, shadeRgb([155, 32, 42], 0.9 + fold * 0.4), tieM);
              ir = 0.55; ih = 0.52;
            }
          }
          col = mixRgb(col, inner, inV);
          r01 = r01 + (ir - r01) * inV;
          h = h + (ih - h) * inV;
        }
        // Smooth lapel / zipper edge
        const edgeD = Math.abs(ax - vHalfW);
        const lapelM = (1 - smoothstep(0.006, 0.018, edgeD)) * smoothstep(vMin, vMin + 0.02, tv);
        if (lapelM > 0.01) {
          const zip = spec.outfit === 'jacket' ? 1 - smoothstep(0.003, 0.007, edgeD) : 0;
          const trimCol = mixRgb(shadeRgb(shirt, 0.76), shadeRgb(buckleMetal, 0.85 + 0.15 * Math.sin(py * 1.8)), zip);
          col = mixRgb(col, trimCol, lapelM);
          r01 = r01 + ((zip > 0.5 ? 0.28 : 0.74) - r01) * lapelM;
          h += lapelM * 0.12;
        }
        // Subtle chest pocket seam
        const pocketM = smoothstep(0.085, 0.095, ax) * (1 - smoothstep(0.165, 0.175, ax)) * Math.exp(-(((tv - 0.66) / 0.008) ** 2));
        if (pocketM > 0.02) { col = mixRgb(col, shadeRgb(shirt, 0.72), pocketM * 0.8); h += pocketM * 0.08; }
      } else if (spec.outfit === 'shirt' || spec.outfit === 'kurta') {
        const plakM = (1 - smoothstep(0.018, 0.025, ax)) * smoothstep(spec.outfit === 'kurta' ? 0.44 : 0.08, spec.outfit === 'kurta' ? 0.46 : 0.10, tv);
        if (plakM > 0.01) {
          col = mixRgb(col, shadeRgb(shirt, spec.outfit === 'kurta' ? 1.14 : 0.91), plakM);
          h += plakM * 0.08;
          const btn = (1 - smoothstep(0.004, 0.009, ax)) * (1 - smoothstep(0.10, 0.18, Math.abs(((tv * 9) % 1) - 0.5)));
          if (btn > 0.05) { col = mixRgb(col, innerTee, btn * 0.9); r01 = 0.35; h += btn * 0.14; }
        }
        const collarM = smoothstep(0.86, 0.89, tv);
        if (collarM > 0.01) { col = mixRgb(col, shadeRgb(shirt, 0.83), collarM); h += collarM * 0.08; }
      } else if (spec.outfit === 'hoodie') {
        const strM = (1 - smoothstep(0.003, 0.008, Math.abs(ax - 0.038))) * smoothstep(0.56, 0.58, tv) * (1 - smoothstep(0.88, 0.91, tv));
        if (strM > 0.02) { col = mixRgb(col, innerTee, strM * 0.92); h += strM * 0.12; }
        const pkIn = (1 - smoothstep(0.145, 0.158, ax)) * smoothstep(0.12, 0.14, tv) * (1 - smoothstep(0.32, 0.34, tv));
        if (pkIn > 0.02) {
          const border = Math.exp(-(((tv - 0.325) / 0.008) ** 2)) + Math.exp(-(((ax - 0.15) / 0.008) ** 2));
          col = mixRgb(col, shadeRgb(shirt, border > 0.25 ? 0.72 : 0.93 + weave), pkIn * 0.85);
          h += pkIn * 0.06;
        }
      } else if (spec.outfit === 'athletic') {
        const stripe = 1 - smoothstep(0.016, 0.024, Math.abs(ax - 0.24));
        if (stripe > 0.01) { col = mixRgb(col, shadeRgb(innerTee, 0.94), stripe); r01 = 0.72; }
      }

      // Smooth crew/collar neck skin opening
      const neckOpen = Math.hypot(dx / 0.095, (tv - 0.965) / 0.088);
      if (neckOpen < 1.15 && tv > 0.84) {
        const rim = Math.exp(-(((neckOpen - 0.94) / 0.09) ** 2));
        col = mixRgb(col, shadeRgb(shirt, 0.76), rim * 0.85);
        h += rim * 0.08;
        const skinIn = 1 - smoothstep(0.78, 0.90, neckOpen);
        if (skinIn > 0.01) {
          col = mixRgb(col, shadeRgb(skin, 0.94 + (noise2(px * 0.5, py * 0.5) - 0.5) * 0.04), skinIn);
          r01 = r01 + (0.56 - r01) * skinIn;
          h = h + (0.42 - h) * skinIn;
        }
      }

      // Sleek leather belt & buckle at bottom waist hem
      if (spec.outfit !== 'kurta') {
        const beltM = 1 - smoothstep(0.055, 0.072, tv);
        if (beltM > 0.01) {
          let bCol = shadeRgb(beltLeather, 0.92 + (noise2(px * 0.5, py * 0.5) - 0.5) * 0.10);
          let br = 0.42, bh = 0.64;
          if (ax < 0.032 && tv > 0.010 && tv < 0.056) {
            const frame = ax > 0.022 || tv < 0.019 || tv > 0.048 || ax < 0.004;
            if (frame) { bCol = buckleMetal; br = 0.22; bh = 0.74; }
          }
          col = mixRgb(col, bCol, beltM);
          r01 = r01 + (br - r01) * beltM;
          h = h + (bh - h) * beltM;
        }
      }

      put(px, py, col, r01, h);
    }
  }

  // =========================================================================
  // 3. TROUSERS / LOWER BODY REGION: u in [0, 0.5), v in [0, 0.5)
  // =========================================================================
  for (let py = 0; py < half; py++) {
    const lv = (py + 0.5) / half;
    for (let px = 0; px < half; px++) {
      const lu = (px + 0.5) / half;
      const ax = Math.abs(lu - 0.5);
      const twill = Math.sin((px * 1.4 + py * 0.7)) * 0.032 + (noise2(px * 0.5, py * 0.5) - 0.5) * 0.045;
      const crease = (fbm(lu * 7, lv * 6) - 0.5) * 0.095;
      const thighWear = Math.exp(-(((lv - 0.58) / 0.22) ** 2)) * (1 - smoothstep(0.05, 0.26, ax)) * 0.085;
      let col = shadeRgb(trousers, 1 + twill + crease + thighWear);
      let r01 = 0.88;
      let h = 0.5 + twill * 0.7 + crease * 0.5;

      const seam = 1 - smoothstep(0.005, 0.011, Math.abs(ax - 0.25));
      if (seam > 0.02) { col = mixRgb(col, shadeRgb(trousers, 0.78), seam * 0.8); h += seam * 0.08; }
      if (lv > 0.78 && lv < 0.92 && Math.abs(ax - 0.12) < 0.008) {
        col = shadeRgb(trousers, 0.76); h = 0.56;
      }
      const waist = smoothstep(0.92, 0.945, lv);
      if (waist > 0.01) { col = mixRgb(col, shadeRgb(beltLeather, 0.95), waist); r01 = 0.46; h = 0.62; }
      if (lv < 0.04) { col = shadeRgb(trousers, 0.82); h = 0.58; }

      put(px, py, col, r01, h);
    }
  }

  // =========================================================================
  // 4A. LIMB SKIN & HANDS: u in [0.5, 0.75), v in [0.25, 0.5)
  // =========================================================================
  for (let py = qtr; py < half; py++) {
    const kv = (py - qtr + 0.5) / qtr;
    for (let px = half; px < half + qtr; px++) {
      const pore = (noise2(px * 0.6, py * 0.6) - 0.5) * 0.04;
      const mottle = (fbm(px * 0.08, py * 0.08) - 0.5) * 0.045;
      let col = shadeRgb(skin, 0.98 + pore + mottle);
      let r01 = 0.57;
      let h = 0.5 + pore * 0.2;
      if (kv > 0.92) {
        col = mixRgb(col, [Math.min(255, skin[0] * 1.15 + 24), Math.min(255, skin[1] * 1.1 + 18), Math.min(255, skin[2] * 1.08 + 18)], 0.52);
        r01 = 0.32;
      }
      put(px, py, col, r01, h);
    }
  }

  // =========================================================================
  // 4B. HAIR STRANDS: u in [0.75, 1.0), v in [0.25, 0.5)
  // =========================================================================
  for (let py = qtr; py < half; py++) {
    const hv = (py - qtr + 0.5) / qtr;
    for (let px = half + qtr; px < S; px++) {
      const hu = (px - half - qtr + 0.5) / qtr;
      const strand = noise2(hu * 78, hv * 9) * 0.6 + noise2(hu * 156 + 3.1, hv * 18) * 0.4;
      const sheen = Math.exp(-(((hv - 0.62) / 0.16) ** 2)) * 0.24 * strand;
      const rootDark = 0.78 + 0.22 * smoothstep(0.0, 0.35, hv);
      const col = shadeRgb(hair, (0.72 + strand * 0.52) * rootDark, sheen * 55);
      put(px, py, col, 0.58 - sheen * 0.35, 0.4 + strand * 0.45);
    }
  }

  // =========================================================================
  // 4C. SHOES / FOOTWEAR: u in [0.5, 0.75), v in [0.0, 0.25)
  // =========================================================================
  for (let py = 0; py < qtr; py++) {
    const sv = (py + 0.5) / qtr;
    for (let px = half; px < half + qtr; px++) {
      const su = (px - half + 0.5) / qtr;
      const grain = (noise2(px * 0.7, py * 0.7) - 0.5) * 0.055;
      let col = shadeRgb(shoes, 1 + grain);
      let r01 = 0.46;
      let h = 0.5 + grain * 0.4;
      if (sv < 0.22) {
        col = sv < 0.08 ? shadeRgb(shoes, 0.45) : shadeRgb(soleColor, 0.94 + grain);
        r01 = 0.72;
        h = 0.62;
      } else if (sv > 0.42 && sv < 0.76 && Math.abs(su - 0.5) < 0.16) {
        const lace = Math.sin(sv * 68) > 0.55;
        if (lace) { col = shadeRgb(soleColor, 0.92); r01 = 0.78; h = 0.72; }
      } else if (sv > 0.85) {
        col = shadeRgb(shoes, 0.75); r01 = 0.82;
      }
      put(px, py, col, r01, h);
    }
  }

  // =========================================================================
  // 4D. HEADWEAR / ACCESSORIES: u in [0.75, 1.0), v in [0.0, 0.25)
  // =========================================================================
  const hatBase: [number, number, number] =
    spec.headwear === 'helmet' ? [52, 58, 68]
      : spec.headwear === 'turban' ? shadeRgb(shirt, 1.15)
        : shadeRgb(shirt, 0.72);
  for (let py = 0; py < qtr; py++) {
    const hv = (py + 0.5) / qtr;
    for (let px = half + qtr; px < S; px++) {
      const grain = (noise2(px * 0.55, py * 0.55) - 0.5) * 0.06;
      const rib = spec.headwear === 'beanie' ? Math.sin(px * 0.9) * 0.06 : 0;
      const col = hv < 0.16 ? shadeRgb(hatBase, 0.75) : shadeRgb(hatBase, 1 + grain + rib);
      const r01 = spec.headwear === 'helmet' ? 0.25 : 0.82;
      put(px, py, col, r01, 0.5 + grain + rib);
    }
  }

  // =========================================================================
  // 5. SOBEL NORMAL MAP FROM HEIGHT BUFFER (linear NoColorSpace)
  // =========================================================================
  const normals = new Uint8Array(S * S * 4);
  const strength = 2.2;
  for (let y = 0; y < S; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < S - 1 ? y + 1 : S - 1;
    for (let x = 0; x < S; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < S - 1 ? x + 1 : S - 1;
      const dx = (height[y * S + xp] - height[y * S + xm]) * strength;
      const dy = (height[yp * S + x] - height[ym * S + x]) * strength;
      const inv = 1 / Math.hypot(-dx, -dy, 1);
      const o = (y * S + x) * 4;
      normals[o] = clamp255((-dx * inv * 0.5 + 0.5) * 255);
      normals[o + 1] = clamp255((-dy * inv * 0.5 + 0.5) * 255);
      normals[o + 2] = clamp255((inv * 0.5 + 0.5) * 255);
      normals[o + 3] = 255;
    }
  }

  const makeTex = (buf: Uint8Array, srgb: boolean): THREE.DataTexture => {
    const t = new THREE.DataTexture(buf, S, S, THREE.RGBAFormat);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  };

  const set: HumanAtlasSet = {
    map: makeTex(albedo, true),
    normalMap: makeTex(normals, false),
    roughnessMap: makeTex(rough, false),
    size: S,
    key,
  };
  if (ATLAS_CACHE.size >= 48) {
    const first = ATLAS_CACHE.keys().next().value;
    if (first !== undefined) {
      const old = ATLAS_CACHE.get(first);
      if (old) { old.map.dispose(); old.normalMap.dispose(); old.roughnessMap.dispose(); }
      ATLAS_CACHE.delete(first);
    }
  }
  ATLAS_CACHE.set(key, set);
  return set;
}
`;
