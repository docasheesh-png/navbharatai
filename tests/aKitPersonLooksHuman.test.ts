// NB-12 PR-1: Realistic sculpted kit person — 1 draw call, PBR atlas (albedo + normal + roughness),
// blended joint skinning, anatomical silhouettes (male/female/child), outfits, hair, and =off kill switch.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { generateGame3D } from '../src/server/lib/Game3DGenerator';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';

const DIR = join(__dirname, `.tmp-looks-human-${process.pid}`);
/* eslint-disable @typescript-eslint/no-explicit-any */
let H: any;

beforeAll(async () => {
  for (const r of [generateGame3D(), generateGameRuntime()]) {
    for (const [p, c] of Object.entries(r.files)) {
      const f = join(DIR, p);
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, c);
    }
  }
  H = await import(join(DIR, 'src/game/three/humanoid.ts'));
});

afterAll(() => {
  rmSync(DIR, { recursive: true, force: true });
});

const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
};

describe('NB-12 PR-1: realistic sculpted kit person', () => {
  it('emits synchronized sRGB albedo + linear normal + linear roughness maps with crisp face details', () => {
    const p = H.createHumanoid({ height: 1.8, skin: 0xc68e66, hair: 0x1b1410, eyeColor: 0x2b5a8a, shirt: 0x2e5a87, outfit: 'jacket' });
    const mesh = meshesOf(p.root)[0] as THREE.SkinnedMesh;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    expect(mat.map).toBeTruthy();
    expect(mat.normalMap).toBeTruthy();
    expect(mat.roughnessMap).toBeTruthy();
    expect(mat.map!.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(mat.normalMap!.colorSpace).toBe(THREE.NoColorSpace);
    expect(mat.roughnessMap!.colorSpace).toBe(THREE.NoColorSpace);

    // Inspect face atlas pixels: eye center should differ clearly from cheek skin (iris/pupil/sclera)
    const img = (mat.map as THREE.DataTexture).image as { data: Uint8Array; width: number; height: number };
    const px = (u: number, v: number) => {
      const x = Math.min(img.width - 1, Math.max(0, Math.floor(u * img.width)));
      const y = Math.min(img.height - 1, Math.max(0, Math.floor(v * img.height)));
      const o = (y * img.width + x) * 4;
      return [img.data[o], img.data[o + 1], img.data[o + 2]];
    };
    const cheek = px(0.25 + 0.045, 0.5 + 0.43 * 0.5);
    const eyePupil = px((0.5 + 0.058) * 0.5, 0.5 + 0.505 * 0.5);
    const lips = px(0.25, 0.5 + 0.285 * 0.5);
    // Pupil is significantly darker than cheek skin
    expect(cheek[0] - eyePupil[0]).toBeGreaterThan(60);
    // Lips have a distinct hue/luminance from neutral cheek skin
    const lipDiff = Math.abs(lips[0] - cheek[0]) + Math.abs(lips[1] - cheek[1]) + Math.abs(lips[2] - cheek[2]);
    expect(lipDiff).toBeGreaterThan(20);
    p.dispose();
  });

  it('supports male, female, child, hairstyles, outfits, and headwear in 1 draw call within triangle budget', () => {
    const looks = [
      { height: 1.8, gender: 'male', outfit: 'jacket', hairStyle: 'short', facialHair: 'stubble' },
      { height: 1.68, gender: 'female', outfit: 'kurta', hairStyle: 'long' },
      { height: 1.86, gender: 'male', build: 1.18, outfit: 'hoodie', hairStyle: 'curly', headwear: 'cap', facialHair: 'beard' },
      { height: 1.25, age: 'child', outfit: 'tshirt', hairStyle: 'spiky' },
      { height: 1.78, gender: 'female', outfit: 'suit', hairStyle: 'ponytail' },
      { height: 1.82, gender: 'male', outfit: 'athletic', hairStyle: 'bald', headwear: 'helmet' },
    ];
    for (const look of looks) {
      const p = H.createHumanoid(look);
      const meshes = meshesOf(p.root);
      expect(meshes).toHaveLength(1);
      const tris = meshes[0].geometry.getIndex()!.count / 3;
      expect(tris).toBeGreaterThan(1500);
      expect(tris).toBeLessThan(6500);
      p.dispose();
    }
  });

  it('honours the realistic=false and setRealisticHuman(false) kill switch cleanly', () => {
    expect(H.realisticHumanEnabled()).toBe(true);
    const legacy = H.createHumanoid({ height: 1.8, realistic: false });
    const legacyMat = meshesOf(legacy.root)[0].material as THREE.MeshStandardMaterial;
    expect(legacyMat.map).toBeNull();
    const w = meshesOf(legacy.root)[0].geometry.getAttribute('skinWeight');
    expect([w.getX(0), w.getY(0), w.getZ(0), w.getW(0)]).toEqual([1, 0, 0, 0]);
    legacy.dispose();

    H.setRealisticHuman(false);
    try {
      expect(H.realisticHumanEnabled()).toBe(false);
      const off = H.createHumanoid({ height: 1.8 });
      expect((meshesOf(off.root)[0].material as THREE.MeshStandardMaterial).map).toBeNull();
      off.dispose();
    } finally {
      H.setRealisticHuman(true);
    }
    expect(H.realisticHumanEnabled()).toBe(true);
  });
});
