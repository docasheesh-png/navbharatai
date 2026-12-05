/**
 * 🧱 THE PHYSICS SANDBOX STARTER (game-maker plan P5, E5 #12).
 *
 * A ready, playable physics sandbox, written by the game shell ONLY for a physics-sandbox request (a game whose words say
 * "physics sandbox", "physics playground", "ragdoll sandbox" …): pick a tool (Crate, Ball, Ragdoll, Blast, Clear), tap the
 * ground to drop it or set off a blast, watch crates stack and topple and the kit person go limp. It is built ON the 3D
 * shell (GameCanvas: start screen, camera, light) and the kit's real rigid-body physics (src/game/three/physics.ts,
 * cannon-es, MIT) — never a second engine. Every shape is procedural (boxes, spheres, the kit humanoid): no asset files.
 *
 * The starter reports what it holds to the genre playtest through window.__nbGame.report({ score }) (props dropped).
 *
 * Plain TypeScript/TSX inside a template string (no backticks, no dollar-brace).
 */

export const PHYSICS_SANDBOX_STARTER_PATH = 'src/game/PhysicsSandboxGame.tsx';

export const PHYSICS_SANDBOX_STARTER = String.raw`import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { createPhysics, type Physics, type Ragdoll } from './three/physics';
import { createHumanoid } from './three/humanoid';

/** How the physics sandbox plays. Every field is optional. */
export interface PhysicsSandboxGameProps {
  title?: string;
  subtitle?: string;
  /** Most props (crates, balls, ragdolls) kept at once; the oldest goes when one more is dropped. Default 40. */
  maxProps?: number;
}

export type SandboxTool = 'crate' | 'ball' | 'ragdoll' | 'blast' | 'clear';

interface Prop { kind: 'crate' | 'ball' | 'ragdoll'; mesh: THREE.Object3D; doll?: Ragdoll }

const TOOLS: Array<{ id: SandboxTool; label: string }> = [
  { id: 'crate', label: '📦 Crate' },
  { id: 'ball', label: '⚽ Ball' },
  { id: 'ragdoll', label: '🧍 Ragdoll' },
  { id: 'blast', label: '💥 Blast' },
  { id: 'clear', label: '🧹 Clear' },
];

const CRATE_COLOURS = [0xd9a066, 0xc98a4b, 0xe0b27a, 0xb97a3f];
const BALL_COLOURS = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7];

function createPhysicsSandbox(props: PhysicsSandboxGameProps) {
  const maxProps = Math.max(4, Math.floor(props.maxProps ?? 40));
  let ctx: GameContext | null = null;
  let physics: Physics | null = null;
  let tool: SandboxTool = 'crate';
  let dropped = 0;
  let serial = 0;
  const items: Prop[] = [];
  const listeners = new Set<() => void>();
  const offs: Array<() => void> = [];
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ray = new THREE.Raycaster();
  let down: { x: number; y: number; t: number } | null = null;

  const notify = () => { for (const l of listeners) { try { l(); } catch { /* a listener's own error */ } } };
  const report = () => {
    try { (window as unknown as { __nbGame?: { report?: (r: { score: number }) => void } }).__nbGame?.report?.({ score: dropped }); } catch { /* no hook: an older shell */ }
  };

  const removeProp = (p: Prop) => {
    if (!physics) return;
    if (p.doll) p.doll.remove(); else physics.remove(p.mesh);
    p.mesh.removeFromParent();
    p.mesh.traverse((o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
  };

  const trim = () => {
    while (items.length > maxProps) {
      const oldest = items.shift();
      if (oldest) removeProp(oldest);
    }
  };

  const spawnCrate = (at: THREE.Vector3) => {
    if (!physics || !ctx) return;
    const s = 1;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshStandardMaterial({ color: CRATE_COLOURS[serial++ % CRATE_COLOURS.length], roughness: 0.8 }));
    mesh.position.copy(at); mesh.position.y = at.y + s / 2 + 3;   // dropped from above, so it lands and can stack
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = 'sandbox-crate';
    ctx.scene.add(mesh);
    physics.add(mesh, { mass: 4 });
    items.push({ kind: 'crate', mesh });
  };

  const spawnBall = (at: THREE.Vector3) => {
    if (!physics || !ctx) return;
    const r = 0.55;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshStandardMaterial({ color: BALL_COLOURS[serial++ % BALL_COLOURS.length], roughness: 0.45 }));
    mesh.position.copy(at); mesh.position.y = at.y + r + 1.5;
    mesh.castShadow = true;
    mesh.name = 'sandbox-ball';
    ctx.scene.add(mesh);
    physics.add(mesh, { mass: 2, shape: 'sphere', restitution: 0.55 });
    items.push({ kind: 'ball', mesh });
  };

  const spawnRagdoll = (at: THREE.Vector3) => {
    if (!physics || !ctx) return;
    const person = createHumanoid({});
    person.root.position.copy(at); person.root.position.y = at.y + 2.2;
    person.root.rotation.y = (serial++ % 8) * (Math.PI / 4);
    person.root.name = 'sandbox-ragdoll';
    ctx.scene.add(person.root);
    const doll = physics.ragdoll(person);
    items.push({ kind: 'ragdoll', mesh: person.root, doll });
  };

  /** Drop / blast at a point on the ground, as the chosen tool says. */
  const act = (at: THREE.Vector3) => {
    if (!physics) return;
    if (tool === 'crate') spawnCrate(at);
    else if (tool === 'ball') spawnBall(at);
    else if (tool === 'ragdoll') spawnRagdoll(at);
    else if (tool === 'blast') { physics.explode(new THREE.Vector3(at.x, at.y + 0.3, at.z), 60, 7); return; }
    else return;
    dropped++;
    trim();
    report();
    notify();
  };

  const clear = () => {
    for (const p of items.splice(0)) removeProp(p);
    notify();
  };

  /** Where on the ground a screen point lands, or null (looking at the sky). */
  const groundPoint = (clientX: number, clientY: number): THREE.Vector3 | null => {
    if (!ctx) return null;
    const rect = ctx.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1));
    ray.setFromCamera(ndc, ctx.camera);
    const hit = new THREE.Vector3();
    return ray.ray.intersectPlane(ground, hit) ? hit : null;
  };

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    const scene = c.scene;
    // A slab whose top is y = 0: the physics ground plane is y = 0 too, so nothing sinks.
    const slab = new THREE.Mesh(new THREE.BoxGeometry(60, 1, 60), new THREE.MeshStandardMaterial({ color: 0x6b8f71, roughness: 1 }));
    slab.position.y = -0.5;
    slab.receiveShadow = true;
    slab.name = 'sandbox-ground';
    scene.add(slab);
    // A low wall ring keeps props from rolling off the slab.
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x8d7b68, roughness: 0.9 });
    for (const [x, z, w, d] of [[0, -29, 60, 2], [0, 29, 60, 2], [-29, 0, 2, 60], [29, 0, 2, 60]] as const) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, d), wallMat);
      wall.position.set(x, 0.6, z);
      wall.name = 'sandbox-wall';
      scene.add(wall);
    }
    physics = createPhysics(scene, { sceneObstacles: false });
    for (const wall of scene.children.filter((o: THREE.Object3D) => o.name === 'sandbox-wall')) physics.add(wall, { mass: 0 });
    try { c.player.object.visible = false; } catch { /* no kit body */ }

    const canvas = c.renderer.domElement;
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; };
    const onUp = (e: PointerEvent) => {
      const d = down; down = null;
      if (!d) return;
      // A drag is the camera's look, not a drop.
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || performance.now() - d.t > 600) return;
      const at = groundPoint(e.clientX, e.clientY);
      if (at) act(at);
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    offs.push(() => { canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointerup', onUp); });
    return [slab];
  };

  const update = (_c: GameContext, dt: number) => { if (physics) physics.step(dt); };

  const dispose = () => {
    for (const off of offs.splice(0)) off();
    clear();
    if (physics) { physics.dispose(); physics = null; }
    listeners.clear();
  };

  return {
    setup, update, dispose, clear,
    setTool: (t: SandboxTool) => { if (t === 'clear') { clear(); return; } tool = t; notify(); },
    tool: () => tool,
    count: () => items.length,
    dropped: () => dropped,
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
    /** For tests and the builder: drop the chosen tool at a ground point without a pointer. */
    actAt: (x: number, z: number) => act(new THREE.Vector3(x, 0, z)),
  };
}

export function PhysicsSandboxGame(props: PhysicsSandboxGameProps = {}) {
  const game = useRef<ReturnType<typeof createPhysicsSandbox> | null>(null);
  if (!game.current) game.current = createPhysicsSandbox(props);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [, setTick] = useState(0);
  useEffect(() => g.subscribe(() => setTick((n) => n + 1)), [g]);
  const options = {
    camera: 'top-down' as const,
    playerBody: false,
    touchControls: false as const,
    gameId: 'physics-sandbox-starter',
    startScreen: {
      title: props.title ?? 'Physics Sandbox',
      subtitle: props.subtitle ?? 'Pick a tool and tap the ground. Stack crates, bounce balls, drop ragdolls, set off blasts.',
      controls: { touch: 'Tap the ground to use the tool · drag to look', keyboard: 'Click the ground to use the tool · drag to look' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const button = (active: boolean) => ({
    background: active ? '#f59e0b' : '#0f172acc', color: active ? '#111827' : 'white', border: '2px solid #ffffff55', borderRadius: 12,
    padding: '10px 12px', fontSize: 16, fontWeight: 700, minWidth: 64, minHeight: 48, cursor: 'pointer', touchAction: 'manipulation',
  }) as const;
  return <>
    <GameCanvas options={options} />
    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 10, display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', zIndex: 6, pointerEvents: 'none', padding: '0 8px' }}>
      {TOOLS.map((t) => (
        <button key={t.id} type="button" onClick={() => g.setTool(t.id)} style={{ ...button(t.id !== 'clear' && g.tool() === t.id), pointerEvents: 'auto' }}>{t.label}</button>
      ))}
    </div>
    <div style={{ position: 'fixed', right: 12, bottom: 76, background: '#0f172acc', color: 'white', borderRadius: 8, padding: '4px 10px', fontSize: 15, fontWeight: 600, pointerEvents: 'none', zIndex: 5 }}>
      Props {g.count()}
    </div>
  </>;
}
`;

/** The starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generatePhysicsSandboxStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [PHYSICS_SANDBOX_STARTER_PATH]: PHYSICS_SANDBOX_STARTER }, dependencies: [], instructions: '' };
}
