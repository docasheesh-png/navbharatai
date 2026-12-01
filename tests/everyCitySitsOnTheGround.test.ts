/**
 * Every city on a big map sits on the same ground (owner 2026-12-01).
 * The main place was levelled and walked. A town generated outside it was not: its cars floated and the
 * hero sank. This runs the real open-world kit with two places and checks both.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { recipeFilePool } from '../src/server/lib/gameRecipeLayers';
import { generateOpenWorld, OPEN_WORLD_BRIDGE_PATH } from '../src/server/lib/GameOpenWorldGenerator';

/* eslint-disable @typescript-eslint/no-explicit-any */
const DIR = join(__dirname, `.tmp-cities-ground-${process.pid}`);
let OW: any; let CH: any; let SURF: any;
const small = { blocksX: 2, blocksZ: 2, traffic: { count: 2 }, people: { count: 2 }, parkedCars: 1 };
beforeAll(async () => {
  const files: Record<string, string> = {};
  for (const [path, f] of recipeFilePool()) if (/^src\/game\//.test(path) && !/\.test\.tsx?$/.test(path)) files[path] = f.content;
  Object.assign(files, generateOpenWorld().files);
  for (const [p, c] of Object.entries(files)) { mkdirSync(dirname(join(DIR, p)), { recursive: true }); writeFileSync(join(DIR, p), c); }
  OW = await import(join(DIR, OPEN_WORLD_BRIDGE_PATH));
  CH = await import(join(DIR, 'src/game/play/character.ts'));
  SURF = await import(join(DIR, 'src/game/three/surfaces.ts'));
}, 120_000);
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

function context() {
  const scene = new THREE.Scene();
  const player = new CH.CharacterController({});
  scene.add(player.object);
  const ctx = { scene, camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.5, 500), player, vehicles: { add: () => {}, seated: null } };
  return { ctx, scene, player };
}
const step = (world: any, c: ReturnType<typeof context>, n = 8) => {
  for (let i = 0; i < n; i++) {
    world.frame(c.ctx, 1 / 60);
    c.player.update(1 / 60, { moveX: 0, moveZ: 0, sprint: false, jumpPressed: false, jumpHeld: false });
  }
};

describe('every city on a big map uses the same ground', () => {
  it('cars and the hero in a town outside the main city sit on that town\'s terrain', () => {
    const c = context();
    const world = OW.createOpenWorld(c.ctx, {
      seed: 11,
      regions: [
        { id: 'main-city', kind: 'city', city: small },
        { id: 'east-town', kind: 'town', toward: 'east', city: small },
      ],
    });
    const places = world.places as Array<{ id: string; centre: { x: number; z: number }; built: boolean }>;
    const far = places.find((p) => p.id === 'east-town');
    expect(far).toBeTruthy();
    expect(Math.hypot(far.centre.x - world.city.centre.x, far.centre.z - world.city.centre.z)).toBeGreaterThan(80);
    const h = world.heightAt(far.centre.x, far.centre.z);
    c.player.reset(far.centre.x - world.map.chunks.origin.x, h + 0.2, far.centre.z - world.map.chunks.origin.z);
    step(world, c, 12);
    const town = (world.regions as any[]).find((t) => t.id === 'east-town');
    expect(town, 'the far town was built when the hero arrived').toBeTruthy();
    expect(town.centre.y).toBeCloseTo(world.heightAt(town.centre.x, town.centre.z), 1);
    const bodies = [...(town.parked ?? []), ...(town.traffic?.cars ?? []).map((car: any) => car.object)];
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) {
      body.updateWorldMatrix(true, true);
      const at = body.getWorldPosition(new THREE.Vector3());
      const wx = at.x + world.map.chunks.origin.x;
      const wz = at.z + world.map.chunks.origin.z;
      const low = SURF.localLowestY(body);
      const lowest = at.y + low;
      const ground = world.heightAt(wx, wz);
      expect(Math.abs(lowest - ground), `${body.name || body.type} originY=${at.y.toFixed(2)} low=${low.toFixed(2)} ground=${ground.toFixed(2)} at ${wx.toFixed(0)},${wz.toFixed(0)}`).toBeLessThan(0.45);
    }
    const feet = world.playerWorld();
    expect(c.player.isGrounded).toBe(true);
    expect(Math.abs(feet.y - world.heightAt(feet.x, feet.z))).toBeLessThan(0.6);
    const parked = town.parked[0];
    const edgeX = town.centre.x + town.city.plan.width / 2 + 50;
    parked.position.set(edgeX - town.centre.x, 40, 0);
    step(world, c, 4);
    parked.updateWorldMatrix(true, true);
    const parkedAt = parked.getWorldPosition(new THREE.Vector3());
    const parkedLowest = parkedAt.y + SURF.localLowestY(parked);
    const wx = parkedAt.x + world.map.chunks.origin.x;
    const wz = parkedAt.z + world.map.chunks.origin.z;
    expect(Math.abs(parkedLowest - world.heightAt(wx, wz))).toBeLessThan(0.45);
    world.dispose();
  }, 60_000);
});
