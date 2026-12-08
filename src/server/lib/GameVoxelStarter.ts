/**
 * 🧱 THE VOXEL SANDBOX STARTER (game-maker plan P5, E5 #9).
 *
 * A ready, playable block sandbox, written by the game shell ONLY for a voxel / block-building / Minecraft-style request:
 * a small block world (rolling hills, a few trees) drawn as merged block faces (only the faces that touch air, so a
 * thousand blocks are a handful of draw calls). The player walks in first person, breaks a block (Break / left click) and
 * places the chosen block (Place / right click) on the face looked at. A hotbar picks grass, dirt, stone, wood, leaves or
 * sand. Blocks broken and placed score. Built ON the 3D shell (GameCanvas: start screen, first-person camera, touch
 * stick) — no asset files, procedural colours only, no GPL code.
 *
 * The starter reports blocks changed to the genre playtest through window.__nbGame.report({ score }).
 *
 * Plain TypeScript/TSX inside a template string (no backticks, no dollar-brace).
 */

export const VOXEL_STARTER_PATH = 'src/game/VoxelGame.tsx';

export const VOXEL_STARTER = String.raw`import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { state } from './core/state';

/** How the voxel sandbox starter plays. Every field is optional. */
export interface VoxelGameProps {
  title?: string;
  subtitle?: string;
  /** World size in blocks along X and Z (16 to 48). Default 32. */
  size?: number;
}

type BlockId = 0 | 1 | 2 | 3 | 4 | 5 | 6;
const AIR = 0;
const BLOCKS: Array<{ id: BlockId; name: string; color: number }> = [
  { id: 1, name: 'Grass', color: 0x5aa83c },
  { id: 2, name: 'Dirt', color: 0x8a5a34 },
  { id: 3, name: 'Stone', color: 0x8b8f96 },
  { id: 4, name: 'Wood', color: 0xa0713f },
  { id: 5, name: 'Leaves', color: 0x2f7d32 },
  { id: 6, name: 'Sand', color: 0xdccb8a },
];

interface Hud { selected: string; broken: number; placed: number; prompt: string }

const HEIGHT = 24;
const REACH = 6;

// Faces of a unit cube: normal, and the four corners (counter-clockwise seen from outside).
const FACES: Array<{ n: [number, number, number]; c: Array<[number, number, number]>; shade: number }> = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.8 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.8 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.55 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.9 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.7 },
];

function createVoxel(props: VoxelGameProps) {
  const size = Math.max(16, Math.min(48, Math.floor(props.size ?? 32)));
  let ctx: GameContext | null = null;
  const blocks = new Uint8Array(size * HEIGHT * size);
  let mesh: THREE.Mesh | null = null;
  let selected: BlockId = 1;
  let broken = 0;
  let placed = 0;
  let prompt = '';
  const highlight = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), new THREE.LineBasicMaterial({ color: 0x111111 }));
  highlight.visible = false;
  const ray = new THREE.Raycaster();
  const offs: Array<() => void> = [];
  const listeners = new Set<() => void>();
  const notify = () => { for (const l of listeners) { try { l(); } catch { /* a listener's own error */ } } };

  const idx = (x: number, y: number, z: number) => (y * size + z) * size + x;
  const inside = (x: number, y: number, z: number) => x >= 0 && z >= 0 && x < size && z < size && y >= 0 && y < HEIGHT;
  const get = (x: number, y: number, z: number): number => (inside(x, y, z) ? blocks[idx(x, y, z)] : (y < 0 ? 3 : 0));
  const set = (x: number, y: number, z: number, b: number) => { if (inside(x, y, z)) blocks[idx(x, y, z)] = b; };

  const heightAt = (x: number, z: number): number => {
    const h = 5 + Math.sin(x * 0.21) * 1.6 + Math.cos(z * 0.17) * 1.4 + Math.sin((x + z) * 0.09) * 1.2;
    return Math.max(2, Math.min(HEIGHT - 8, Math.round(h)));
  };

  const generate = () => {
    for (let x = 0; x < size; x++) {
      for (let z = 0; z < size; z++) {
        const h = heightAt(x, z);
        for (let y = 0; y <= h; y++) set(x, y, z, y === h ? (h <= 3 ? 6 : 1) : y >= h - 2 ? 2 : 3);
      }
    }
    // A few trees.
    for (let t = 0; t < Math.floor(size / 4); t++) {
      const x = 2 + ((t * 7 + 3) % (size - 4));
      const z = 2 + ((t * 11 + 5) % (size - 4));
      const h = heightAt(x, z);
      if (get(x, h, z) !== 1) continue;
      for (let y = 1; y <= 4; y++) set(x, h + y, z, 4);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 3; dy <= 5; dy++) {
        if (Math.abs(dx) + Math.abs(dz) + (dy === 5 ? 1 : 0) > 3) continue;
        if (get(x + dx, h + dy, z + dz) === AIR) set(x + dx, h + dy, z + dz, 5);
      }
    }
  };

  const rebuild = () => {
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    const colour = new THREE.Color();
    for (let y = 0; y < HEIGHT; y++) for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
      const b = blocks[idx(x, y, z)];
      if (b === AIR) continue;
      const def = BLOCKS[b - 1];
      for (const f of FACES) {
        if (get(x + f.n[0], y + f.n[1], z + f.n[2]) !== AIR) continue;
        colour.setHex(def.color).multiplyScalar(f.shade);
        const q = f.c.map(([cx, cy, cz]) => [x + cx, y + cy, z + cz]);
        for (const k of [0, 1, 2, 0, 2, 3]) {
          pos.push(q[k][0], q[k][1], q[k][2]);
          nor.push(f.n[0], f.n[1], f.n[2]);
          col.push(colour.r, colour.g, colour.b);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (mesh) { mesh.geometry.dispose(); mesh.geometry = geo; }
    else {
      mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
      mesh.name = 'voxel-world';
      mesh.receiveShadow = true;
      ctx?.scene.add(mesh);
    }
  };

  /** The block the camera looks at, and the empty cell in front of the face hit. */
  const target = (): { block: [number, number, number]; place: [number, number, number] } | null => {
    if (!ctx || !mesh) return null;
    ray.setFromCamera(new THREE.Vector2(0, 0), ctx.camera);
    ray.far = REACH;
    const hit = ray.intersectObject(mesh, false)[0];
    if (!hit || !hit.face) return null;
    const n = hit.face.normal;
    const p = hit.point;
    const bx = Math.floor(p.x - n.x * 0.01), by = Math.floor(p.y - n.y * 0.01), bz = Math.floor(p.z - n.z * 0.01);
    const px = Math.floor(p.x + n.x * 0.01), py = Math.floor(p.y + n.y * 0.01), pz = Math.floor(p.z + n.z * 0.01);
    if (!inside(bx, by, bz)) return null;
    return { block: [bx, by, bz], place: [px, py, pz] };
  };

  const breakBlock = () => {
    const t = target();
    if (!t) return;
    const [x, y, z] = t.block;
    if (y === 0 || get(x, y, z) === AIR) return;   // the bottom layer stays
    set(x, y, z, AIR);
    broken++;
    rebuild();
    notify();
  };

  const placeBlock = () => {
    const t = target();
    if (!t) return;
    const [x, y, z] = t.place;
    if (!inside(x, y, z) || get(x, y, z) !== AIR) return;
    // Do not place a block inside the player.
    try {
      const p = ctx!.camera.position;
      if (Math.abs(p.x - (x + 0.5)) < 0.8 && Math.abs(p.z - (z + 0.5)) < 0.8 && p.y - 1.7 < y + 1 && p.y > y) return;
    } catch { /* no camera */ }
    set(x, y, z, selected);
    placed++;
    rebuild();
    notify();
  };

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    generate();
    rebuild();
    c.scene.add(highlight);
    const sx = Math.floor(size / 2), sz = Math.floor(size / 2);
    try { c.player.teleport(sx + 0.5, heightAt(sx, sz) + 1.01, sz + 0.5); } catch { /* older shell */ }

    const canvas = c.renderer.domElement;
    let down: { x: number; y: number; t: number; button: number } | null = null;
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), button: e.button }; };
    const onUp = (e: PointerEvent) => {
      const d = down; down = null;
      if (!d || state.status !== 'playing') return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || performance.now() - d.t > 400) return;
      // A left click is the 'attack' action (Break) below; only the right button places here.
      if (d.button === 2) placeBlock();
    };
    const onMenu = (e: Event) => e.preventDefault();
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('contextmenu', onMenu);
    offs.push(() => { canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('contextmenu', onMenu); });
    return mesh ? [mesh] : [];
  };

  const update = (c: GameContext, _dt: number) => {
    if (!ctx) ctx = c;
    const playing = state.status === 'playing';
    if (playing) {
      if (c.input.wasPressed('attack')) breakBlock();
      if (c.input.wasPressed('interact')) placeBlock();
    }
    const t = playing ? target() : null;
    if (t) { highlight.visible = true; highlight.position.set(t.block[0] + 0.5, t.block[1] + 0.5, t.block[2] + 0.5); }
    else highlight.visible = false;
    const next = 'Look at a block: Break removes it, Place puts the chosen block on it';
    if (next !== prompt) { prompt = next; notify(); }
    try { (window as unknown as { __nbGame?: { report?: (r: { score: number }) => void } }).__nbGame?.report?.({ score: broken + placed }); } catch { /* no hook */ }
  };

  const dispose = () => { for (const off of offs.splice(0)) off(); listeners.clear(); };

  return {
    setup, update, dispose,
    select: (id: BlockId) => { selected = id; notify(); },
    hud: (): Hud => ({ selected: BLOCKS[selected - 1].name, broken, placed, prompt }),
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

export function VoxelGame(props: VoxelGameProps = {}) {
  const game = useRef<ReturnType<typeof createVoxel> | null>(null);
  if (!game.current) game.current = createVoxel(props);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [hud, setHud] = useState<Hud>(() => g.hud());
  useEffect(() => { const id = setInterval(() => setHud(g.hud()), 100); return () => clearInterval(id); }, [g]);
  const options = {
    camera: 'first-person' as const,
    gameId: 'voxel-starter',
    touchControls: { buttons: [{ action: 'attack', label: 'Break' }, { action: 'interact', label: 'Place' }] },
    startScreen: {
      title: props.title ?? 'Block Sandbox',
      subtitle: props.subtitle ?? 'Explore the block world, break blocks and build with them.',
      controls: { touch: 'Left thumb to move · drag right to look · Break · Place', keyboard: 'WASD to move · mouse to look · left click / F break · right click place · tap a block below to choose it' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const chip = { background: '#0f172acc', color: 'white', borderRadius: 8, padding: '4px 10px', fontSize: 15, fontWeight: 600 } as const;
  const button = { ...chip, pointerEvents: 'auto', cursor: 'pointer', border: '2px solid transparent', minWidth: 60, minHeight: 40 } as const;
  return <>
    <GameCanvas options={options} />
    <div style={{ position: 'fixed', left: '50%', top: '50%', width: 14, height: 14, marginLeft: -7, marginTop: -7, border: '2px solid white', borderRadius: '50%', pointerEvents: 'none', zIndex: 5, opacity: 0.8 }} />
    <div style={{ position: 'fixed', left: 12, top: 12, display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>🧱 Broken {hud.broken} · placed {hud.placed}</span>
    </div>
    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 96, display: 'flex', justifyContent: 'center', gap: 6, zIndex: 6, pointerEvents: 'none' }}>
      {BLOCKS.map((b) => (
        <button key={b.id} onClick={() => g.select(b.id)} style={{ ...button, background: '#' + b.color.toString(16).padStart(6, '0'), borderColor: hud.selected === b.name ? 'white' : 'transparent' }}>{b.name}</button>
      ))}
    </div>
  </>;
}
`;

/** The starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateVoxelStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [VOXEL_STARTER_PATH]: VOXEL_STARTER }, dependencies: [], instructions: '' };
}
