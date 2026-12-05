/**
 * 🕯️ THE HORROR STARTER (game-maker plan P5, E5 #11).
 *
 * A ready, playable first-person horror game, written by the game shell ONLY for a horror request drawn in 3D: a dark,
 * fog-filled house (the kit's 'horror' lighting), a flashlight with a battery (F / click / Light), three fuses to find
 * and an exit door that unlocks when they are in, and a stalker that hunts by sight (walls block it), hears running,
 * and sends you back to the start when it catches you. Scripted scare: a thunder clap and a light flicker the first
 * time it crosses your view. Built ON the 3D shell (GameCanvas: start screen, HUD, touch controls) and the kit's
 * synthesised sounds and tense music — no asset files, procedural shapes only.
 *
 * The starter reports its fuses to the genre playtest through window.__nbGame.report({ score, level }).
 *
 * Plain TypeScript/TSX inside a template string (no backticks, no dollar-brace).
 */

export const HORROR_STARTER_PATH = 'src/game/HorrorGame.tsx';

export const HORROR_STARTER = String.raw`import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { state, setStatus } from './core/state';
import { audio } from './fx/audio';
import { createHumanoid } from './three/humanoid';

/** How the horror starter plays. Every field is optional. */
export interface HorrorGameProps {
  title?: string;
  subtitle?: string;
  /** Fuses to find before the exit door unlocks. Default 3. */
  fuses?: number;
  /** How fast the stalker walks when it has lost you, m/s. Default 1.6. */
  stalkerSpeed?: number;
}

type Phase = 'play' | 'caught' | 'escaped';

interface Hud { phase: Phase; fuses: number; need: number; battery: number; light: boolean; danger: number; prompt: string; escaped: boolean }

const CELL = 3;
// # wall, . floor, P start, 1 2 3 fuses, X exit door, S stalker start
const MAP = [
  '#####################',
  '#P....#.......#.....#',
  '#.###.#.#####.#.###.#',
  '#.#1..#.....#.#...#.#',
  '#.#.#######.#.###.#.#',
  '#.#.......#.#.....#.#',
  '#.#######.#.#####.#.#',
  '#.......#.#.....#...#',
  '#######.#.#####.#.###',
  '#.....#.#.....#.#..2#',
  '#.###.#.#####.#.###.#',
  '#.#...#.....#.#.....#',
  '#.#.#######.#.#####.#',
  '#.#.....#...#.....#.#',
  '#.#####.#.#######.#.#',
  '#.....#.#...S...#.#.#',
  '#.###.#.#######.#.#.#',
  '#.#3..#.........#..X#',
  '#####################',
];
const ROWS = MAP.length;
const COLS = MAP[0].length;
const isWall = (c: number, r: number) => r < 0 || c < 0 || r >= ROWS || c >= COLS || MAP[r][c] === '#';
const wx = (c: number) => (c - (COLS - 1) / 2) * CELL;
const wz = (r: number) => (r - (ROWS - 1) / 2) * CELL;
const cellOf = (x: number, z: number) => ({ c: Math.round(x / CELL + (COLS - 1) / 2), r: Math.round(z / CELL + (ROWS - 1) / 2) });

/** A seeded random, so every run of the house is the same (the playtest and the builder see one game). */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Grid line of sight between two points on the floor (walls block). */
function lineClear(ax: number, az: number, bx: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(d / (CELL * 0.25)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const { c, r } = cellOf(ax + (bx - ax) * t, az + (bz - az) * t);
    if (isWall(c, r)) return false;
  }
  return true;
}

/** Breadth-first path on the floor grid from one cell to another. */
function gridPath(from: { c: number; r: number }, to: { c: number; r: number }): Array<{ c: number; r: number }> {
  if (from.c === to.c && from.r === to.r) return [];
  const key = (c: number, r: number) => r * COLS + c;
  const prev = new Map<number, number>();
  const queue = [from];
  prev.set(key(from.c, from.r), -1);
  while (queue.length) {
    const cur = queue.shift() as { c: number; r: number };
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = cur.c + dc, r = cur.r + dr;
      if (isWall(c, r) || prev.has(key(c, r))) continue;
      prev.set(key(c, r), key(cur.c, cur.r));
      if (c === to.c && r === to.r) {
        const path: Array<{ c: number; r: number }> = [];
        let k = key(c, r);
        while (k !== -1 && k !== key(from.c, from.r)) { path.unshift({ c: k % COLS, r: Math.floor(k / COLS) }); k = prev.get(k) as number; }
        return path;
      }
      queue.push({ c, r });
    }
  }
  return [];
}

function findAll(ch: string): Array<{ c: number; r: number }> {
  const out: Array<{ c: number; r: number }> = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (MAP[r][c] === ch) out.push({ c, r });
  return out;
}

function createHorror(props: HorrorGameProps) {
  const need = Math.max(1, Math.min(3, Math.floor(props.fuses ?? 3)));
  const stalkerSpeed = props.stalkerSpeed ?? 1.6;
  let ctx: GameContext | null = null;
  let phase: Phase = 'play';
  let fuses = 0;
  let battery = 100;
  let lightOn = true;
  let danger = 0;
  let prompt = '';
  let clock = 0;
  let stepClock = 0;
  let heartClock = 0;
  let flicker = 0;
  let heard: THREE.Vector3 | null = null;
  let heardFor = 0;
  let scareDone = false;
  let ambientOn = false;
  const colliders: THREE.Object3D[] = [];
  const fuseMeshes: Array<{ mesh: THREE.Group; taken: boolean }> = [];
  let exitDoor: THREE.Mesh | null = null;
  /** Metres to the nearest wall surface along a horizontal direction from (x, z) (walls are CELL-sized blocks). */
  const wallDistance = (x: number, z: number, dx: number, dz: number, max = CELL * 2): number => {
    for (let d = 0.05; d <= max; d += 0.05) {
      const { c, r } = cellOf(x + dx * d, z + dz * d);
      if (isWall(c, r)) return d;
    }
    return max;
  };
  /** Torch brightness factor from the distance to the wall it shines on: a wall right in front is lit softly, not as a bright blob. */
  const nearWallDim = (d: number): number => 0.25 + 0.75 * Math.min(1, Math.max(0, d - 1.2) / 1.8);
  let flashlight: THREE.SpotLight | null = null;
  let flashTarget: THREE.Object3D | null = null;
  let stalker: { root: THREE.Group; joints: ReturnType<typeof createHumanoid>['joints'] } | null = null;
  let stalkerPath: Array<{ c: number; r: number }> = [];
  let repathIn = 0;
  let caughtIn = 0;
  let walkPhase = 0;
  let startFacing = 0;
  let facedCamera = false;
  const listeners = new Set<() => void>();
  const offs: Array<() => void> = [];
  const rnd = seeded(7);

  const notify = () => { for (const l of listeners) { try { l(); } catch { /* a listener's own error */ } } };

  const play = (name: string, volume = 1) => { try { audio.play(name, 'sfx', { volume }); } catch { /* no audio */ } };

  const wallBox = (scene: THREE.Scene, x: number, z: number, w: number, d: number, h: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, h / 2, z);
    m.castShadow = false; m.receiveShadow = true;
    m.name = 'horror-wall';
    scene.add(m);
    colliders.push(m);
    return m;
  };

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    const scene = c.scene;
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 1 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x3b3228, roughness: 0.95 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: 1 });
    const W = COLS * CELL, D = ROWS * CELL;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, D), floorMat);
    floor.position.y = -0.2; floor.receiveShadow = true; floor.name = 'horror-floor';
    scene.add(floor);
    colliders.push(floor);   // the floor is solid: the player stands on it
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, D), ceilMat);
    ceil.position.y = 3.4; ceil.name = 'horror-ceiling';
    scene.add(ceil);
    // Merge walls per row into runs, so there are few boxes.
    for (let r = 0; r < ROWS; r++) {
      let c = 0;
      while (c < COLS) {
        if (!isWall(c, r)) { c++; continue; }
        let e = c;
        while (e + 1 < COLS && isWall(e + 1, r)) e++;
        wallBox(scene, (wx(c) + wx(e)) / 2, wz(r), (e - c + 1) * CELL, CELL, 3.3, wallMat);
        c = e + 1;
      }
    }
    // A few dim, failing ceiling lamps far apart (procedural emissive boxes).
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x554433, emissive: 0x3a2a18, emissiveIntensity: 0.6 });
    for (const [lc, lr] of [[5, 1], [15, 7], [3, 13], [11, 17]] as const) {
      if (isWall(lc, lr)) continue;
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.6), lampMat);
      lamp.position.set(wx(lc), 3.2, wz(lr));
      scene.add(lamp);
      // (The lamp is emissive only: a real point light this close to the ceiling blew the ceiling out to white.)
    }
    // Broken furniture: boxes along some walls.
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a3422, roughness: 0.9 });
    for (let i = 0; i < 14; i++) {
      const cell = { c: Math.floor(rnd() * COLS), r: Math.floor(rnd() * ROWS) };
      if (isWall(cell.c, cell.r) || MAP[cell.r][cell.c] !== '.') continue;
      const along = rnd() > 0.5;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dc, dr]) => isWall(cell.c + dc, cell.r + dr));
      if (!near) continue;
      const box = new THREE.Mesh(new THREE.BoxGeometry(along ? 1.4 : 0.7, 0.9, along ? 0.7 : 1.4), woodMat);
      box.position.set(wx(cell.c) + near[0] * (CELL / 2 - 0.45), 0.45, wz(cell.r) + near[1] * (CELL / 2 - 0.45));
      box.name = 'horror-furniture';
      scene.add(box);
      colliders.push(box);
    }

    // Fuses: glowing little boxes on a stand.
    const fuseMat = new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffb020, emissiveIntensity: 1.4 });
    for (const cell of findAll('1').concat(findAll('2'), findAll('3')).slice(0, need)) {
      const g = new THREE.Group();
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.8, 10), woodMat);
      stand.position.y = 0.4;
      const fuse = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.45, 0.18), fuseMat);
      fuse.position.y = 1.05;
      g.add(stand, fuse);
      g.position.set(wx(cell.c), 0, wz(cell.r));
      g.name = 'horror-fuse';
      scene.add(g);
      fuseMeshes.push({ mesh: g, taken: false });
    }

    // Exit door: a red-lit door set in the wall, locked until every fuse is in.
    const exit = findAll('X')[0];
    if (exit) {
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x5a1a1a, emissive: 0x5a0000, emissiveIntensity: 0.6, roughness: 0.8 });
      exitDoor = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.6, 0.2), doorMat);
      const wallSide = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dc, dr]) => isWall(exit.c + dc, exit.r + dr)) ?? [1, 0];
      exitDoor.position.set(wx(exit.c) + wallSide[0] * (CELL / 2 - 0.12), 1.3, wz(exit.r) + wallSide[1] * (CELL / 2 - 0.12));
      if (wallSide[0] !== 0) exitDoor.rotation.y = Math.PI / 2;
      exitDoor.name = 'horror-exit';
      scene.add(exitDoor);
    }

    // The stalker: the kit person in dark colours, arms raised.
    const person = createHumanoid({ skin: 0x8c8f86, shirt: 0x15161a, trousers: 0x0d0d10, build: 0.85, height: 2.05 });
    const sc = findAll('S')[0] ?? { c: 10, r: 10 };
    person.root.position.set(wx(sc.c), 0, wz(sc.r));
    person.root.name = 'horror-stalker';
    try { person.joints.leftShoulder.rotation.x = -1.3; person.joints.rightShoulder.rotation.x = -1.3; } catch { /* older rig */ }
    scene.add(person.root);
    stalker = person;

    // Flashlight: a spot light from the camera, aimed a little ahead.
    flashlight = new THREE.SpotLight(0xfff1d0, 45, 26, Math.PI / 5, 0.6, 1.3);
    flashTarget = new THREE.Object3D();
    scene.add(flashlight, flashTarget);
    flashlight.target = flashTarget;

    const start = findAll('P')[0] ?? { c: 1, r: 1 };
    try { c.player.teleport(wx(start.c), 0, wz(start.r)); } catch { /* older shell */ }
    // Face down the corridor that leaves the start, not into the outer wall.
    const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dc, dr]) => !isWall(start.c + dc, start.r + dr)) ?? [0, 1];
    startFacing = Math.atan2(-open[0], -open[1]);
    // Dim lamps: only in corridors that are floor.
    return colliders;
  };

  const stalkerSees = (): boolean => {
    if (!ctx || !stalker) return false;
    const p = ctx.player.object.position;
    const s = stalker.root.position;
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (d > 16) return false;
    if (!lineClear(s.x, s.z, p.x, p.z)) return false;
    if (d < 2.5) return true;
    // In the flashlight beam, or close: seen. In the dark, only within 6 m.
    const f = new THREE.Vector3();
    ctx.camera.getWorldDirection(f);
    const to = new THREE.Vector3(p.x - s.x, 0, p.z - s.z).normalize();
    const inBeam = lightOn && battery > 0 && f.x * to.x + f.z * to.z > 0.75;
    return d < 6 || inBeam;
  };

  const moveStalker = (dt: number, playing: boolean) => {
    if (!ctx || !stalker) return;
    const p = ctx.player.object.position;
    const s = stalker.root.position;
    const dist = Math.hypot(p.x - s.x, p.z - s.z);
    const sees = playing && stalkerSees();
    danger += ((sees ? 1 : Math.max(0, 1 - dist / 14)) - danger) * Math.min(1, dt * 2);
    if (!playing) return;
    repathIn -= dt;
    if (repathIn <= 0) {
      repathIn = 0.5;
      let goal: { c: number; r: number } | null = null;
      if (sees) goal = cellOf(p.x, p.z);
      else if (heard) goal = cellOf(heard.x, heard.z);
      if (goal) stalkerPath = gridPath(cellOf(s.x, s.z), goal);
      else if (stalkerPath.length === 0) {
        // Wander to a random floor cell.
        for (let k = 0; k < 20; k++) {
          const cand = { c: Math.floor(rnd() * COLS), r: Math.floor(rnd() * ROWS) };
          if (!isWall(cand.c, cand.r)) { stalkerPath = gridPath(cellOf(s.x, s.z), cand); break; }
        }
      }
    }
    if (stalkerPath.length) {
      const next = stalkerPath[0];
      const tx = wx(next.c), tz = wz(next.r);
      const dx = tx - s.x, dz = tz - s.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.25) stalkerPath.shift();
      else {
        const speed = sees ? stalkerSpeed * 1.9 : stalkerSpeed;
        const step = Math.min(d, speed * dt);
        s.x += (dx / d) * step; s.z += (dz / d) * step;
        stalker.root.rotation.y = Math.atan2(dx, dz);
        walkPhase += dt * speed * 4;
        try {
          stalker.joints.leftHip.rotation.x = Math.sin(walkPhase) * 0.5;
          stalker.joints.rightHip.rotation.x = -Math.sin(walkPhase) * 0.5;
        } catch { /* older rig */ }
      }
    }
    if (dist < 1.25) {
      phase = 'caught';
      caughtIn = 2.2;
      play('death', 1);
      try { audio.playMusic('defeat', { fade: 0.5 }); } catch { /* no music */ }
      notify();
    }
    // Scripted scare: the first time the stalker crosses your view within 10 m from a side corridor — a bang and a flicker.
    if (!scareDone && dist < 10 && dist > 3 && lineClear(s.x, s.z, p.x, p.z)) {
      scareDone = true;
      flicker = 0.8;
      play('thunder', 0.9);
    }
  };

  const interact = () => {
    if (!ctx || phase !== 'play') return;
    const p = ctx.player.object.position;
    for (const f of fuseMeshes) {
      if (f.taken) continue;
      if (Math.hypot(f.mesh.position.x - p.x, f.mesh.position.z - p.z) < 1.8) {
        f.taken = true;
        f.mesh.visible = false;
        fuses++;
        play('pickup', 1);
        if (fuses >= need && exitDoor) {
          (exitDoor.material as THREE.MeshStandardMaterial).color.setHex(0x1a5a2a);
          (exitDoor.material as THREE.MeshStandardMaterial).emissive.setHex(0x0a5a1a);
        }
        notify();
        return;
      }
    }
    if (exitDoor && Math.hypot(exitDoor.position.x - p.x, exitDoor.position.z - p.z) < 2.4) {
      if (fuses >= need) {
        phase = 'escaped';
        play('levelup', 1);
        try { audio.playMusic('victory', { fade: 1 }); } catch { /* no music */ }
        try { setStatus('won'); } catch { /* older state */ }
      } else {
        play('error', 0.8);
      }
      notify();
    }
  };

  const updatePrompt = () => {
    let next = '';
    if (ctx && phase === 'play') {
      const p = ctx.player.object.position;
      if (fuseMeshes.some((f) => !f.taken && Math.hypot(f.mesh.position.x - p.x, f.mesh.position.z - p.z) < 1.8)) next = 'Press Use (E) to take the fuse';
      else if (exitDoor && Math.hypot(exitDoor.position.x - p.x, exitDoor.position.z - p.z) < 2.4) next = fuses >= need ? 'Press Use (E) to open the exit' : 'The exit is locked: find ' + (need - fuses) + ' more fuse' + (need - fuses === 1 ? '' : 's');
    }
    if (next !== prompt) { prompt = next; notify(); }
  };

  const update = (c: GameContext, dt: number) => {
    if (!ctx) ctx = c;
    clock += dt;
    const playing = state.status === 'playing' && phase === 'play';
    if (playing && !ambientOn) {
      ambientOn = true;
      try { audio.playMusic('tense', { fade: 2, volume: 0.5 }); } catch { /* no music */ }
    }
    if (playing && c.input.wasPressed('attack')) { lightOn = !lightOn; play('click', 0.6); notify(); }
    if (playing && c.input.wasPressed('interact')) interact();

    if (flashlight && flashTarget) {
      const cam = c.camera;
      { const d = new THREE.Vector3(); cam.getWorldDirection(d);
        // Keep the torch inside the corridor: beside a wall the camera sits within 0.3 m of, do not push the light further toward it.
        const h = Math.hypot(d.x, d.z);
        const ahead = h > 0.01 ? wallDistance(cam.position.x, cam.position.z, d.x / h, d.z / h) : CELL;
        const push = Math.max(0, Math.min(0.6, ahead - 0.3));
        flashlight.position.copy(cam.position).addScaledVector(d, push); }
      const f = new THREE.Vector3();
      cam.getWorldDirection(f);
      flashTarget.position.copy(cam.position).add(f.multiplyScalar(8));
      if (lightOn && battery > 0 && playing) battery = Math.max(0, battery - dt * 0.6);
      flicker = Math.max(0, flicker - dt);
      const on = lightOn && battery > 0 && phase === 'play';
      const fl = flicker > 0 ? (Math.sin(clock * 60) > 0 ? 1 : 0.15) : 1;
      const fv = new THREE.Vector3();
      cam.getWorldDirection(fv);
      const fh = Math.hypot(fv.x, fv.z);
      const wallAhead = fh > 0.01 ? wallDistance(cam.position.x, cam.position.z, fv.x / fh, fv.z / fh) : CELL * 2;
      flashlight.intensity = on ? 45 * fl * nearWallDim(wallAhead) * (battery < 15 ? 0.6 + 0.4 * Math.sin(clock * 25) ** 2 : 1) : 0;
    }

    // Footsteps, and the stalker hears running.
    if (playing) {
      const moving = Math.abs(c.input.axis().x) + Math.abs(c.input.axis().y) > 0.2;
      stepClock -= dt;
      if (moving && stepClock <= 0) { stepClock = 0.5; play('step', 0.35); }
      heartClock -= dt;
      if (danger > 0.45 && heartClock <= 0) { heartClock = 0.9 - danger * 0.4; play('impact', 0.25 + danger * 0.4); }
      if (moving && c.input.isDown('sprint')) { heard = c.player.object.position.clone(); heardFor = 4; }
      heardFor -= dt;
      if (heardFor <= 0) heard = null;
    }
    moveStalker(dt, playing);

    if (phase === 'caught') {
      caughtIn -= dt;
      if (caughtIn <= 0) restart();
    }
    updatePrompt();
    for (const f of fuseMeshes) if (!f.taken) f.mesh.rotation.y += dt * 1.2;
    try { (window as unknown as { __nbGame?: { report?: (r: { score: number; level: number }) => void } }).__nbGame?.report?.({ score: fuses, level: phase === 'escaped' ? 1 : 0 }); } catch { /* no hook */ }
  };

  const restart = () => {
    if (!ctx) return;
    phase = 'play';
    fuses = 0;
    battery = 100;
    lightOn = true;
    danger = 0;
    scareDone = false;
    for (const f of fuseMeshes) { f.taken = false; f.mesh.visible = true; }
    if (exitDoor) {
      (exitDoor.material as THREE.MeshStandardMaterial).color.setHex(0x5a1a1a);
      (exitDoor.material as THREE.MeshStandardMaterial).emissive.setHex(0x5a0000);
    }
    const start = findAll('P')[0] ?? { c: 1, r: 1 };
    try { ctx.player.teleport(wx(start.c), 0, wz(start.r)); } catch { /* older shell */ }
    const sc = findAll('S')[0] ?? { c: 10, r: 10 };
    if (stalker) stalker.root.position.set(wx(sc.c), 0, wz(sc.r));
    stalkerPath = [];
    try { setStatus('playing'); } catch { /* older state */ }
    notify();
  };

  /** Turn the first-person view down the start corridor (the rig starts looking -Z, into the outer wall). */
  const faceStart = (shell: { rig: { look: (dx: number, dy: number, s?: number) => void } }) => {
    if (facedCamera) return;
    facedCamera = true;
    try { shell.rig.look(-startFacing / 0.0025, 0); } catch { /* older rig */ }
  };

  const dispose = () => { for (const off of offs.splice(0)) off(); listeners.clear(); };

  return {
    setup, update, dispose, restart, faceStart,
    hud: (): Hud => ({ phase, fuses, need, battery: Math.round(battery), light: lightOn, danger, prompt, escaped: phase === 'escaped' }),
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

export function HorrorGame(props: HorrorGameProps = {}) {
  const game = useRef<ReturnType<typeof createHorror> | null>(null);
  if (!game.current) game.current = createHorror(props);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [hud, setHud] = useState<Hud>(() => g.hud());
  useEffect(() => { const id = setInterval(() => setHud(g.hud()), 100); return () => clearInterval(id); }, [g]);
  const options = {
    camera: 'first-person' as const,
    lighting: 'horror' as const,
    gameId: 'horror-starter',
    touchControls: { buttons: [{ action: 'interact', label: 'Use' }, { action: 'attack', label: 'Light' }] },
    startScreen: {
      title: props.title ?? 'The Dark House',
      subtitle: props.subtitle ?? 'Find the fuses, unlock the exit, and keep out of its sight.',
      controls: { touch: 'Left thumb to move · drag right to look · Use · Light', keyboard: 'WASD to move · mouse to look · E to use · F or click to switch the flashlight' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const chip = { background: '#0b0b0dcc', color: '#f5e6c8', borderRadius: 8, padding: '4px 10px', fontSize: 15, fontWeight: 600 } as const;
  return <>
    <GameCanvas options={options} onReady={(shell) => {
      try { shell.rig.look(0, -0.2 / 0.0025); } catch { /* older rig */ }
      g.faceStart(shell);
    }} />
    <div style={{ position: 'fixed', right: 12, bottom: 150, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end', pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>🔋 Fuse {hud.fuses} / {hud.need}</span>
      <span style={chip}>{hud.light && hud.battery > 0 ? '🔦 ' + hud.battery + '%' : '🔦 off'}</span>
    </div>
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 4, background: 'radial-gradient(circle, rgba(120,0,0,0) 45%, rgba(120,0,0,' + (0.55 * hud.danger).toFixed(2) + ') 100%)' }} />
    {hud.prompt && hud.phase === 'play' && <div style={{ position: 'fixed', bottom: '24%', left: 0, right: 0, textAlign: 'center', pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>{hud.prompt}</span>
    </div>}
    {hud.phase === 'caught' && <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000c', color: '#ef4444', fontSize: 44, fontWeight: 800, pointerEvents: 'none', zIndex: 7 }}>
      It caught you…
    </div>}
    {hud.phase === 'escaped' && <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000a', color: '#f5e6c8', fontSize: 40, fontWeight: 800, pointerEvents: 'none', zIndex: 7 }}>
      You escaped!
    </div>}
  </>;
}
`;

/** The starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateHorrorStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [HORROR_STARTER_PATH]: HORROR_STARTER }, dependencies: [], instructions: '' };
}
