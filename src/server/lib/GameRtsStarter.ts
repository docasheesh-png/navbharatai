/**
 * ⚔️ THE RTS STARTER (game-maker plan P5, E5 #10).
 *
 * A ready, playable real-time strategy game, written by the game shell ONLY for an RTS / real-time strategy request:
 * a top-down battlefield with your base in one corner and the enemy base in the other, rocks in between. Tap (or drag a box
 * around) your soldiers to select them, then tap the ground to move them there (they walk around the rocks on a path found
 * with A*) or tap an enemy soldier or the enemy base to attack it. Gold comes in over time; build a Barracks beside your
 * base and train more soldiers from it (a production queue). The enemy AI trains soldiers and sends them at your base.
 * The parts of the map your soldiers cannot see are dark (fog of war). Destroy the enemy base to win. Built ON the 3D shell
 * (GameCanvas) — no asset files, procedural shapes and the kit's humanoid only, no GPL code.
 *
 * The starter reports enemy soldiers and buildings destroyed to the genre playtest through window.__nbGame.report({ score }).
 *
 * Plain TypeScript/TSX inside a template string (no backticks, no dollar-brace).
 */

export const RTS_STARTER_PATH = 'src/game/RtsGame.tsx';

export const RTS_STARTER = String.raw`import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { state } from './core/state';
import { createHumanoid } from './three/humanoid';

/** How the RTS starter plays. Every field is optional. */
export interface RtsGameProps {
  title?: string;
  subtitle?: string;
}

interface Hud { gold: number; army: number; enemyArmy: number; selected: number; queue: number; barracks: boolean; prompt: string; over: '' | 'won' | 'lost' }

const HALF = 30;                 // the battlefield is 60 x 60 m
const CELL = 2;
const GRID = (HALF * 2) / CELL;  // 30 x 30 cells
const GOLD_PER_SECOND = 3;
const SOLDIER_COST = 25;
const BARRACKS_COST = 60;
const TRAIN_SECONDS = 4;

type Team = 0 | 1;

interface Unit {
  team: Team;
  root: THREE.Group;
  ring: THREE.Mesh;
  hp: number;
  x: number;
  z: number;
  path: Array<{ x: number; z: number }>;
  target: Unit | Building | null;
  cooldown: number;
  selected: boolean;
  swing: number;
}

interface Building {
  team: Team;
  kind: 'base' | 'barracks';
  root: THREE.Group;
  hp: number;
  maxHp: number;
  x: number;
  z: number;
  r: number;
  bar: THREE.Mesh;
}

interface Rock { x: number; z: number; r: number }

function createRts(props: RtsGameProps) {
  void props;
  let ctx: GameContext | null = null;
  const listeners = new Set<() => void>();
  const notify = () => { for (const l of listeners) { try { l(); } catch { /* a listener's own error */ } } };

  const units: Unit[] = [];
  const buildings: Building[] = [];
  const rocks: Rock[] = [];
  const blocked = new Uint8Array(GRID * GRID);
  const fogSeen = new Uint8Array(GRID * GRID);
  const SHADE_SEEN = new THREE.Color(0.55, 0.55, 0.55), SHADE_UNSEEN = new THREE.Color(0.12, 0.12, 0.12);
  let fogMesh: THREE.InstancedMesh | null = null;
  const anchor = new THREE.Object3D();
  let gold = 100;
  let enemyGold = 60;
  let queue: number[] = [];
  let enemyQueue: number[] = [];
  let score = 0;
  let over: '' | 'won' | 'lost' = '';
  let prompt = 'Tap your soldiers to select them, then tap the ground to move or an enemy to attack.';
  let box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  let boxEl: HTMLDivElement | null = null;
  const offs: Array<() => void> = [];
  let aiClock = 0;

  const cellOf = (x: number, z: number): [number, number] => [
    Math.max(0, Math.min(GRID - 1, Math.floor((x + HALF) / CELL))),
    Math.max(0, Math.min(GRID - 1, Math.floor((z + HALF) / CELL))),
  ];
  const centreOf = (c: number, r: number) => ({ x: -HALF + (c + 0.5) * CELL, z: -HALF + (r + 0.5) * CELL });
  const isBlocked = (c: number, r: number) => c < 0 || r < 0 || c >= GRID || r >= GRID || blocked[r * GRID + c] === 1;

  // A* on the cell grid, eight directions, never cutting a blocked corner. Returns world points.
  const findPath = (fx: number, fz: number, tx: number, tz: number): Array<{ x: number; z: number }> => {
    const [sc, sr] = cellOf(fx, fz);
    let [tc, tr] = cellOf(tx, tz);
    if (isBlocked(tc, tr)) {
      // The goal is inside a rock or a building: go to the nearest free cell.
      let best: [number, number] | null = null, bd = Infinity;
      for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
        if (isBlocked(c, r)) continue;
        const d = (c - tc) * (c - tc) + (r - tr) * (r - tr);
        if (d < bd) { bd = d; best = [c, r]; }
      }
      if (!best) return [];
      [tc, tr] = best;
    }
    const N = GRID * GRID, key = (c: number, r: number) => r * GRID + c;
    const g = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const h = (c: number, r: number) => { const dx = Math.abs(c - tc), dz = Math.abs(r - tr); return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz); };
    const open: number[] = [key(sc, sr)];
    g[key(sc, sr)] = 0;
    const goal = key(tc, tr);
    let found = false, guard = 0;
    while (open.length && guard++ < 4000) {
      let bi = 0, bf = Infinity;
      for (let i = 0; i < open.length; i++) { const k = open[i]; const f = g[k] + h(k % GRID, Math.floor(k / GRID)); if (f < bf) { bf = f; bi = i; } }
      const k = open.splice(bi, 1)[0];
      if (closed[k]) continue;
      closed[k] = 1;
      if (k === goal) { found = true; break; }
      const c = k % GRID, r = Math.floor(k / GRID);
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const nc = c + dc, nr = r + dr;
        if (isBlocked(nc, nr)) continue;
        if (dc && dr && (isBlocked(c + dc, r) || isBlocked(c, r + dr))) continue;
        const nk = key(nc, nr);
        const ng = g[k] + (dc && dr ? 1.4142 : 1);
        if (ng < g[nk]) { g[nk] = ng; came[nk] = k; open.push(nk); }
      }
    }
    if (!found) return [];
    const cells: number[] = [];
    for (let k = goal; k !== -1; k = came[k]) { cells.push(k); if (k === key(sc, sr)) break; }
    cells.reverse();
    const pts = cells.slice(1).map((k) => centreOf(k % GRID, Math.floor(k / GRID)));
    pts.push({ x: tx, z: tz });
    return pts;
  };

  const markBlocked = (x: number, z: number, r: number) => {
    for (let rr = 0; rr < GRID; rr++) for (let cc = 0; cc < GRID; cc++) {
      const p = centreOf(cc, rr);
      if (Math.hypot(p.x - x, p.z - z) < r + 0.6) blocked[rr * GRID + cc] = 1;
    }
  };

  const teamColour = (t: Team) => (t === 0 ? 0x2563eb : 0xdc2626);

  const makeUnit = (team: Team, x: number, z: number): Unit => {
    const root = new THREE.Group();
    try {
      const h = createHumanoid({ shirt: teamColour(team), trousers: team === 0 ? 0x1e3a8a : 0x7f1d1d });
      root.add(h.root);
    } catch {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1, 4, 8), new THREE.MeshStandardMaterial({ color: teamColour(team) }));
      body.position.y = 0.9;
      root.add(body);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 20), new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    ring.visible = false;
    root.add(ring);
    root.position.set(x, 0, z);
    ctx?.scene.add(root);
    const u: Unit = { team, root, ring, hp: 40, x, z, path: [], target: null, cooldown: 0, selected: false, swing: 0 };
    units.push(u);
    return u;
  };

  const makeBuilding = (team: Team, kind: 'base' | 'barracks', x: number, z: number): Building => {
    const root = new THREE.Group();
    const size = kind === 'base' ? 6 : 4;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(size, kind === 'base' ? 3.2 : 2.4, size), new THREE.MeshStandardMaterial({ color: team === 0 ? 0x93c5fd : 0xfca5a5, roughness: 0.8 }));
    wall.position.y = (kind === 'base' ? 3.2 : 2.4) / 2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(size * 0.78, 2.2, 4), new THREE.MeshStandardMaterial({ color: teamColour(team), roughness: 0.6 }));
    roof.position.y = (kind === 'base' ? 3.2 : 2.4) + 1.1;
    roof.rotation.y = Math.PI / 4;
    root.add(wall, roof);
    if (kind === 'base') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3, 6), new THREE.MeshStandardMaterial({ color: 0xeeeeee }));
      pole.position.set(0, 6.6, 0);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.05), new THREE.MeshStandardMaterial({ color: teamColour(team) }));
      flag.position.set(0.75, 7.5, 0);
      root.add(pole, flag);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(size, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    bar.position.y = (kind === 'base' ? 3.2 : 2.4) + 3.2;
    root.add(bar);
    root.position.set(x, 0, z);
    ctx?.scene.add(root);
    const maxHp = kind === 'base' ? 600 : 250;
    const b: Building = { team, kind, root, hp: maxHp, maxHp, x, z, r: size * 0.72, bar };
    buildings.push(b);
    markBlocked(x, z, b.r);
    return b;
  };

  const isUnit = (t: Unit | Building): t is Unit => (t as Unit).ring !== undefined;

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    const scene = c.scene;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 8, HALF * 2 + 8), new THREE.MeshStandardMaterial({ color: 0x5b8a3c, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Rocks in the middle, mirrored so both sides have the same cover.
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.95 });
    for (const [x, z, r] of [[-6, 4, 3], [6, -4, 3], [2, 12, 2.2], [-2, -12, 2.2], [-14, 10, 2.5], [14, -10, 2.5]] as Array<[number, number, number]>) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
      rock.position.set(x, r * 0.55, z);
      rock.rotation.set(0.3, x, 0.2);
      scene.add(rock);
      rocks.push({ x, z, r });
      markBlocked(x, z, r);
    }

    makeBuilding(0, 'base', -22, 22);
    makeBuilding(1, 'base', 22, -22);
    for (let i = 0; i < 3; i++) {
      makeUnit(0, -17 + i * 2, 17);
      makeUnit(1, 17 - i * 2, -17);
    }

    // Fog of war: one dark tile per cell, hidden where your soldiers can see.
    fogMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(CELL, CELL), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }), GRID * GRID);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
      const p = centreOf(c, r);
      m.compose(new THREE.Vector3(p.x, 0.08, p.z), q, new THREE.Vector3(1, 1, 1));
      fogMesh.setMatrixAt(r * GRID + c, m);
    }
    scene.add(fogMesh);

    // The camera looks down from above a point the player pans (WASD / arrows).
    anchor.position.set(-16, 0, 16);
    scene.add(anchor);
    try { c.follow(anchor); } catch { /* older shell */ }
    try { c.player.object.visible = false; } catch { /* older shell */ }

    const canvas = c.renderer.domElement;
    let down: { x: number; y: number; button: number; id: number } | null = null;
    const onDown = (e: PointerEvent) => { if (e.button === 0 || e.button === 2) down = { x: e.clientX, y: e.clientY, button: e.button, id: e.pointerId }; };
    const onMove = (e: PointerEvent) => {
      if (!down || down.button !== 0 || e.pointerId !== down.id) return;
      if (!box && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12) return;
      box = { x0: down.x, y0: down.y, x1: e.clientX, y1: e.clientY };
      drawBox();
    };
    const onUp = (e: PointerEvent) => {
      const d = down; down = null;
      if (!d || state.status !== 'playing' || over) { box = null; drawBox(); return; }
      if (box) { boxSelect(box); box = null; drawBox(); return; }
      tap(e.clientX, e.clientY, d.button === 2);
    };
    const onMenu = (e: Event) => e.preventDefault();
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('contextmenu', onMenu);
    // A finger or mouse button released OUTSIDE the canvas (over the HUD, a button or off the page) must not leave the
    // press stuck, or the next hover would draw a selection box.
    const onCancel = (e: PointerEvent) => { if (down && e.pointerId === down.id) { down = null; box = null; drawBox(); } };
    window.addEventListener('pointerup', onCancel);
    window.addEventListener('pointercancel', onCancel);
    offs.push(() => { canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('contextmenu', onMenu); window.removeEventListener('pointerup', onCancel); window.removeEventListener('pointercancel', onCancel); });
    return [];
  };

  const drawBox = () => {
    if (!box) { if (boxEl) boxEl.style.display = 'none'; return; }
    if (!boxEl) {
      boxEl = document.createElement('div');
      boxEl.style.cssText = 'position:fixed;border:2px solid #4ade80;background:#4ade8033;pointer-events:none;z-index:7';
      document.body.appendChild(boxEl);
    }
    boxEl.style.display = 'block';
    boxEl.style.left = Math.min(box.x0, box.x1) + 'px';
    boxEl.style.top = Math.min(box.y0, box.y1) + 'px';
    boxEl.style.width = Math.abs(box.x1 - box.x0) + 'px';
    boxEl.style.height = Math.abs(box.y1 - box.y0) + 'px';
  };

  const ndc = (cx: number, cy: number): THREE.Vector2 | null => {
    if (!ctx) return null;
    const rect = ctx.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
  };

  const groundAt = (cx: number, cy: number): { x: number; z: number } | null => {
    const p = ndc(cx, cy);
    if (!p || !ctx) return null;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(p, ctx.camera);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) return null;
    return { x: Math.max(-HALF + 1, Math.min(HALF - 1, hit.x)), z: Math.max(-HALF + 1, Math.min(HALF - 1, hit.z)) };
  };

  const selectedUnits = () => units.filter((u) => u.team === 0 && u.selected);

  const clearSelection = () => { for (const u of units) { u.selected = false; u.ring.visible = false; } };

  const boxSelect = (b: { x0: number; y0: number; x1: number; y1: number }) => {
    if (!ctx) return;
    const rect = ctx.renderer.domElement.getBoundingClientRect();
    const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
    clearSelection();
    const v = new THREE.Vector3();
    for (const u of units) {
      if (u.team !== 0) continue;
      v.set(u.x, 1, u.z).project(ctx.camera);
      const sx = rect.left + ((v.x + 1) / 2) * rect.width, sy = rect.top + ((1 - v.y) / 2) * rect.height;
      if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) { u.selected = true; u.ring.visible = true; }
    }
    notify();
  };

  const tap = (cx: number, cy: number, rightButton: boolean) => {
    const g = groundAt(cx, cy);
    if (!g) return;
    const sel = selectedUnits();
    if (!rightButton) {
      // Tap one of your own soldiers: select just it.
      let own: Unit | null = null, od = 1.6;
      for (const u of units) { if (u.team !== 0) continue; const d = Math.hypot(u.x - g.x, u.z - g.z); if (d < od) { od = d; own = u; } }
      if (own) { clearSelection(); own.selected = true; own.ring.visible = true; prompt = 'Selected. Tap the ground to move, or an enemy to attack.'; notify(); return; }
    }
    if (!sel.length) { prompt = 'Select your soldiers first (tap one, or drag a box around them).'; notify(); return; }
    // An enemy soldier or building under the tap: attack it.
    let foe: Unit | Building | null = null, fd = 2;
    for (const u of units) { if (u.team !== 1 || !u.root.visible) continue; const d = Math.hypot(u.x - g.x, u.z - g.z); if (d < fd) { fd = d; foe = u; } }
    for (const b of buildings) { if (b.team !== 1 || !b.root.visible) continue; const d = Math.hypot(b.x - g.x, b.z - g.z); if (d < b.r + 1.2 && d < fd + b.r) { fd = d; foe = b; } }
    if (foe) {
      for (const u of sel) orderAttack(u, foe);
      prompt = 'Attacking!';
    } else {
      // Spread the group a little around the point.
      sel.forEach((u, i) => {
        const a = (i / Math.max(1, sel.length)) * Math.PI * 2, spread = sel.length > 1 ? 1.6 : 0;
        orderMove(u, g.x + Math.cos(a) * spread, g.z + Math.sin(a) * spread);
      });
      prompt = 'Moving.';
    }
    notify();
  };

  const orderMove = (u: Unit, x: number, z: number) => { u.target = null; u.path = findPath(u.x, u.z, x, z); };
  const orderAttack = (u: Unit, t: Unit | Building) => { u.target = t; u.path = findPath(u.x, u.z, t.x, t.z); };

  const alive = (t: Unit | Building) => (isUnit(t) ? units.includes(t) : buildings.includes(t));

  const removeUnit = (u: Unit) => {
    const i = units.indexOf(u);
    if (i >= 0) units.splice(i, 1);
    ctx?.scene.remove(u.root);
    if (u.team === 1) score += 10;
  };

  const hit = (t: Unit | Building, dmg: number) => {
    t.hp -= dmg;
    if (t.hp > 0) return;
    if (isUnit(t)) removeUnit(t);
    else {
      const i = buildings.indexOf(t);
      if (i >= 0) buildings.splice(i, 1);
      ctx?.scene.remove(t.root);
      for (let rr = 0; rr < GRID; rr++) for (let cc = 0; cc < GRID; cc++) {
        const p = centreOf(cc, rr);
        if (Math.hypot(p.x - t.x, p.z - t.z) < t.r + 0.6 && !rocks.some((k) => Math.hypot(p.x - k.x, p.z - k.z) < k.r + 0.6) && !buildings.some((b) => Math.hypot(p.x - b.x, p.z - b.z) < b.r + 0.6)) blocked[rr * GRID + cc] = 0;
      }
      if (t.kind === 'base') over = t.team === 1 ? 'won' : 'lost';
      if (t.team === 1) score += t.kind === 'base' ? 200 : 50;
    }
  };

  const nearestEnemy = (u: Unit, range: number): Unit | Building | null => {
    let best: Unit | Building | null = null, bd = range;
    for (const o of units) { if (o.team === u.team) continue; const d = Math.hypot(o.x - u.x, o.z - u.z); if (d < bd) { bd = d; best = o; } }
    for (const b of buildings) { if (b.team === u.team) continue; const d = Math.hypot(b.x - u.x, b.z - u.z) - b.r; if (d < bd) { bd = d; best = b; } }
    return best;
  };

  const stepUnit = (u: Unit, dt: number) => {
    u.cooldown = Math.max(0, u.cooldown - dt);
    // Fight what is in reach; chase an attack order's target.
    let foe = nearestEnemy(u, 2.2);
    if (!foe && u.target && alive(u.target)) {
      const d = Math.hypot(u.target.x - u.x, u.target.z - u.z) - (isUnit(u.target) ? 0 : (u.target as Building).r);
      if (d < 2.2) foe = u.target;
      else if (!u.path.length) u.path = findPath(u.x, u.z, u.target.x, u.target.z);
    }
    if (u.target && !alive(u.target)) u.target = null;
    if (foe) {
      if (u.cooldown <= 0) { hit(foe, 6); u.cooldown = 0.9; u.swing = 0.25; }
      u.root.rotation.y = Math.atan2(foe.x - u.x, foe.z - u.z);
      return;
    }
    const next = u.path[0];
    if (!next) return;
    const dx = next.x - u.x, dz = next.z - u.z, d = Math.hypot(dx, dz);
    if (d < 0.4) { u.path.shift(); return; }
    const step = Math.min(d, 5 * dt);
    u.x += (dx / d) * step;
    u.z += (dz / d) * step;
    u.root.rotation.y = Math.atan2(dx, dz);
  };

  const separate = () => {
    for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) {
      const a = units[i], b = units[j];
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 1.1) {
        const push = (1.1 - d) / 2;
        a.x -= (dx / d) * push; a.z -= (dz / d) * push;
        b.x += (dx / d) * push; b.z += (dz / d) * push;
      }
    }
  };

  const spawnFrom = (team: Team) => {
    const home = buildings.find((b) => b.team === team && b.kind === 'barracks') ?? buildings.find((b) => b.team === team && b.kind === 'base');
    if (!home) return;
    const sx = team === 0 ? 1 : -1;
    makeUnit(team, home.x + sx * (home.r + 2), home.z - sx * (home.r + 2));
  };

  const buildBarracks = () => {
    if (over) return;
    if (buildings.some((b) => b.team === 0 && b.kind === 'barracks')) { prompt = 'You already have a Barracks.'; notify(); return; }
    if (gold < BARRACKS_COST) { prompt = 'Not enough gold for a Barracks (' + BARRACKS_COST + ').'; notify(); return; }
    gold -= BARRACKS_COST;
    makeBuilding(0, 'barracks', -13, 22);
    prompt = 'Barracks built. Train soldiers from it.';
    notify();
  };

  const trainSoldier = () => {
    if (over) return;
    if (!buildings.some((b) => b.team === 0 && b.kind === 'barracks')) { prompt = 'Build a Barracks first.'; notify(); return; }
    if (gold < SOLDIER_COST) { prompt = 'Not enough gold for a soldier (' + SOLDIER_COST + ').'; notify(); return; }
    if (queue.length >= 5) return;
    gold -= SOLDIER_COST;
    queue.push(TRAIN_SECONDS);
    notify();
  };

  const runAi = (dt: number) => {
    enemyGold += GOLD_PER_SECOND * dt;
    if (!buildings.some((b) => b.team === 1 && b.kind === 'barracks') && enemyGold >= BARRACKS_COST + 10) {
      enemyGold -= BARRACKS_COST;
      makeBuilding(1, 'barracks', 13, -22);
    }
    if (buildings.some((b) => b.team === 1 && b.kind === 'barracks') && enemyGold >= SOLDIER_COST && enemyQueue.length < 3) {
      enemyGold -= SOLDIER_COST;
      enemyQueue.push(TRAIN_SECONDS);
    }
    for (let i = 0; i < enemyQueue.length; i++) enemyQueue[i] -= dt;
    if (enemyQueue.length && enemyQueue[0] <= 0) { enemyQueue.shift(); spawnFrom(1); }
    aiClock += dt;
    if (aiClock < 12) return;
    aiClock = 0;
    const army = units.filter((u) => u.team === 1);
    if (army.length < 4) return;
    const base = buildings.find((b) => b.team === 0 && b.kind === 'base');
    if (!base) return;
    for (const u of army) orderAttack(u, base);
  };

  const updateFog = () => {
    if (!fogMesh) return;
    const visible = new Uint8Array(GRID * GRID);
    const reveal = (x: number, z: number, radius: number) => {
      for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
        const p = centreOf(c, r);
        if (Math.hypot(p.x - x, p.z - z) < radius) { visible[r * GRID + c] = 1; fogSeen[r * GRID + c] = 1; }
      }
    };
    for (const u of units) if (u.team === 0) reveal(u.x, u.z, 9);
    for (const b of buildings) if (b.team === 0) reveal(b.x, b.z, 11);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
      const k = r * GRID + c;
      const s = visible[k] ? 0 : 1;
      const p = centreOf(c, r);
      m.compose(new THREE.Vector3(p.x, 0.08, p.z), q, new THREE.Vector3(s, s, s));
      fogMesh.setMatrixAt(k, m);
      // Explored but not in sight now: a lighter shade than ground never seen.
      fogMesh.setColorAt(k, fogSeen[k] ? SHADE_SEEN : SHADE_UNSEEN);
    }
    if (fogMesh.instanceColor) fogMesh.instanceColor.needsUpdate = true;
    fogMesh.instanceMatrix.needsUpdate = true;
    (fogMesh.material as THREE.MeshBasicMaterial).opacity = 0.72;
    for (const u of units) if (u.team === 1) { const [c, r] = cellOf(u.x, u.z); u.root.visible = visible[r * GRID + c] === 1; }
    for (const b of buildings) if (b.team === 1) { const [c, r] = cellOf(b.x, b.z); b.root.visible = fogSeen[r * GRID + c] === 1; }
  };

  const update = (c: GameContext, dt: number) => {
    if (!ctx) ctx = c;
    if (state.status === 'playing' && !over) {
      const axis = c.input.axis();
      anchor.position.x = Math.max(-HALF, Math.min(HALF, anchor.position.x + axis.x * 18 * dt));
      anchor.position.z = Math.max(-HALF, Math.min(HALF, anchor.position.z + axis.y * 18 * dt));
      gold += GOLD_PER_SECOND * dt;
      for (let i = 0; i < queue.length; i++) queue[i] -= dt;
      if (queue.length && queue[0] <= 0) { queue.shift(); spawnFrom(0); }
      for (const u of [...units]) stepUnit(u, dt);
      separate();
      for (const u of units) {
        u.root.position.set(u.x, 0, u.z);
        u.swing = Math.max(0, u.swing - dt);
      }
      for (const b of buildings) {
        const f = Math.max(0.02, b.hp / b.maxHp);
        b.bar.scale.x = f;
      }
      runAi(dt);
      updateFog();
    }
    if (over) prompt = over === 'won' ? 'Victory! You destroyed the enemy base.' : 'Defeat. Your base was destroyed.';
    try { (window as unknown as { __nbGame?: { report?: (r: { score: number }) => void } }).__nbGame?.report?.({ score }); } catch { /* no hook */ }
  };

  const dispose = () => {
    for (const off of offs) { try { off(); } catch { /* gone */ } }
    offs.length = 0;
    if (boxEl) { boxEl.remove(); boxEl = null; }
    listeners.clear();
  };

  const pan = (dx: number, dz: number) => {
    anchor.position.x = Math.max(-HALF, Math.min(HALF, anchor.position.x + dx * 8));
    anchor.position.z = Math.max(-HALF, Math.min(HALF, anchor.position.z + dz * 8));
  };

  return {
    setup, update, dispose, buildBarracks, trainSoldier, pan,
    hud: (): Hud => ({
      gold: Math.floor(gold), army: units.filter((u) => u.team === 0).length, enemyArmy: units.filter((u) => u.team === 1 && u.root.visible).length,
      selected: selectedUnits().length, queue: queue.length, barracks: buildings.some((b) => b.team === 0 && b.kind === 'barracks'), prompt, over,
    }),
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

export function RtsGame(props: RtsGameProps = {}) {
  const game = useRef<ReturnType<typeof createRts> | null>(null);
  if (!game.current) game.current = createRts(props);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [hud, setHud] = useState<Hud>(() => g.hud());
  useEffect(() => { const id = setInterval(() => setHud(g.hud()), 120); return () => clearInterval(id); }, [g]);
  const options = {
    camera: 'top-down' as const,
    gameId: 'rts-starter',
    touchControls: false as const,
    startScreen: {
      title: props.title ?? 'Battle Command',
      subtitle: props.subtitle ?? 'Select your soldiers, move and attack, build a Barracks and destroy the enemy base.',
      controls: { touch: 'Tap a soldier to select · drag a box to select many · tap ground to move · tap enemy to attack', keyboard: 'Click to select · drag a box · right click to move / attack · WASD / arrows pan the view' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const chip = { background: '#0f172acc', color: 'white', borderRadius: 8, padding: '4px 10px', fontSize: 15, fontWeight: 600 } as const;
  const button = { ...chip, pointerEvents: 'auto', cursor: 'pointer', border: 'none', minHeight: 42, padding: '6px 14px' } as const;
  return <>
    <GameCanvas options={options} />
    <div style={{ position: 'fixed', left: 12, top: 12, display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>Gold {hud.gold}</span>
      <span style={chip}>Army {hud.army} · selected {hud.selected}</span>
      <span style={chip}>Enemy seen {hud.enemyArmy}</span>
    </div>
    {hud.prompt && <div style={{ position: 'fixed', top: '14%', left: 0, right: 0, textAlign: 'center', pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>{hud.prompt}</span>
    </div>}
    <div style={{ position: 'fixed', left: 12, bottom: 24, display: 'grid', gridTemplateColumns: 'repeat(3, 44px)', gap: 4, zIndex: 6 }}>
      <span />
      <button aria-label="Pan up" onClick={() => g.pan(0, -1)} style={button}>▲</button>
      <span />
      <button aria-label="Pan left" onClick={() => g.pan(-1, 0)} style={button}>◀</button>
      <span />
      <button aria-label="Pan right" onClick={() => g.pan(1, 0)} style={button}>▶</button>
      <span />
      <button aria-label="Pan down" onClick={() => g.pan(0, 1)} style={button}>▼</button>
      <span />
    </div>
    <div style={{ position: 'fixed', right: 12, bottom: 24, display: 'flex', flexDirection: 'column', gap: 8, zIndex: 6 }}>
      {!hud.barracks && <button onClick={() => g.buildBarracks()} style={button}>Build Barracks (60 gold)</button>}
      {hud.barracks && <button onClick={() => g.trainSoldier()} style={button}>Train Soldier (25 gold){hud.queue ? ' · queue ' + hud.queue : ''}</button>}
    </div>
  </>;
}
`;

/** The starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateRtsStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [RTS_STARTER_PATH]: RTS_STARTER }, dependencies: [], instructions: '' };
}
