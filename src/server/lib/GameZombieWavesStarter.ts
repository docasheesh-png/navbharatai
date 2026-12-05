/**
 * 🧟 THE FPS / ZOMBIE-WAVE ARENA STARTER (game-maker plan P3, E5 #2).
 *
 * A ready, playable first-person (or third-person) zombie-wave arena, written by the game shell ONLY for a shooter /
 * zombie request drawn in 3D: a walled arena with crates for cover, a rifle with ammo and reload, green-skinned zombies
 * that come in waves (each wave more and tougher, systems/spawner.ts planWave), lives with a respawn in the middle, a
 * score for every zombie down, and "You survived" after the last wave. It is built ON the 3D shell (GameCanvas: start
 * screen, HUD, touch controls, crosshair, window.__nbGame hook) and the systems kit (Entities, Weapon, ProjectileSystem)
 * — never a second engine.
 *
 * The starter reports its wave to the genre playtest through window.__nbGame.report({ wave }).
 *
 * Plain TypeScript/TSX inside a template string (no backticks, no dollar-brace).
 */

export const ZOMBIE_WAVES_STARTER_PATH = 'src/game/ZombieWavesGame.tsx';

export const ZOMBIE_WAVES_STARTER = String.raw`import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameCanvas } from './GameCanvas';
import type { GameContext } from './Game';
import { events } from './core/events';
import { state, addScore, damagePlayer, setStatus } from './core/state';
import { Entities } from './systems/entities';
import { ProjectileSystem } from './systems/projectile';
import { Weapon } from './systems/weapon';
import { planWave } from './systems/spawner';
import { worldBlocker } from './play/bulletCollision';

/** How the zombie-wave starter plays. Every field is optional. */
export interface ZombieWavesGameProps {
  title?: string;
  subtitle?: string;
  /** 'first-person' (default) or 'third-person' (over the shoulder). */
  view?: 'first-person' | 'third-person';
  /** Waves before "You survived". Default 5; 0 = endless. */
  waves?: number;
  /** Half-size of the square arena, metres. Default 28. */
  arena?: number;
  /** Points for one zombie down. Default 10. */
  pointsPerZombie?: number;
}

/** Read-only extras of the round, for the on-screen overlay. */
interface Hud { wave: number; left: number; ammo: number; magazine: number; reloading: boolean; rest: number; survived: boolean }

const ZOMBIE_SKINS = [0x6b8f5a, 0x7a8a62, 0x5e7d55, 0x8a9a6e];
const ZOMBIE_SHIRTS = [0x4a3b2e, 0x3d4550, 0x5a2f2f, 0x3b3b2a];

function createZombieWaves(props: ZombieWavesGameProps) {
  const totalWaves = Math.max(0, Math.floor(props.waves ?? 5));
  const arena = Math.max(14, props.arena ?? 28);
  const points = props.pointsPerZombie ?? 10;
  let ctx: GameContext | null = null;
  let npcs: Entities | null = null;
  let bullets: ProjectileSystem | null = null;
  let gun: Weapon | null = null;
  let tracer: THREE.InstancedMesh | null = null;
  let walls: ReturnType<typeof worldBlocker> | null = null;
  let wave = 0;
  let spawnedThisWave = 0;
  let rest = 0; // seconds until the next wave (0 = a wave is running)
  let survived = false;
  const offs: Array<() => void> = [];

  const report = () => {
    try { (window as unknown as { __nbGame?: { report?: (r: { wave: number }) => void } }).__nbGame?.report?.({ wave }); } catch { /* no hook: an older shell */ }
  };

  const spawnWave = (index: number) => {
    if (!npcs || !ctx) return;
    const plan = planWave(index, 1);
    wave = index + 1;
    const hp = Math.round(30 * plan.healthMultiplier);
    npcs.spawnAround(plan.count, {
      kind: 'zombie', hostile: true, ai: 'melee', health: hp, damage: 8, attackEvery: 1.1,
      body: { skin: ZOMBIE_SKINS[index % ZOMBIE_SKINS.length], shirt: ZOMBIE_SHIRTS[index % ZOMBIE_SHIRTS.length], trousers: 0x2b2f36 },
    }, { near: 12, far: Math.min(arena - 4, 24) });
    spawnedThisWave = npcs.alive('zombie').length;
    report();
  };

  const resetRound = () => {
    if (npcs) for (const e of [...npcs.all]) e.remove();
    wave = 0; spawnedThisWave = 0; survived = false;
    rest = 2.5; // a short breather before wave 1
    if (gun) { gun.ammo = gun.spec.magazine; gun.reloading = 0; }
    report();
  };

  const setup = (c: GameContext): THREE.Object3D[] => {
    ctx = c;
    const scene = c.scene;
    // THE ARENA: a ground slab, four walls, and crates to hide behind.
    // A slab whose top is y = 0, returned from setup so the player and the zombies stand on it (a plain plane is no collider).
    const ground = new THREE.Mesh(new THREE.BoxGeometry(arena * 2 + 4, 1, arena * 2 + 4), new THREE.MeshStandardMaterial({ color: 0x3a3f34, roughness: 1 }));
    ground.position.y = -0.5;
    ground.receiveShadow = true;
    ground.name = 'arena-ground';
    scene.add(ground);
    const solid: THREE.Object3D[] = [ground];
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x555a52, roughness: 0.9 });
    const h = 4, t = 1, len = arena * 2 + t;
    for (const [x, z, w, d] of [[0, -arena, len, t], [0, arena, len, t], [-arena, 0, t, len], [arena, 0, t, len]] as const) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      wall.position.set(x, h / 2, z);
      wall.name = 'arena-wall';
      scene.add(wall);
      solid.push(wall);
    }
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x7a5a36, roughness: 0.85 });
    const crates: Array<[number, number, number, number]> = [
      // Beside the player, to the sides: a crate dead ahead of the spawn ring trapped a zombie behind it (the kit's enemy
      // AI walks straight at the player), and the wave could never be cleared.
      [8, -7, 2.2, 1.4], [-9, -6, 2.6, 1.6], [-8, 8, 2.2, 1.2], [9, 8, 3, 1.5], [0, 13, 4, 1.3], [-13, 1, 1.6, 2.2], [13, -1, 1.6, 2.2],
    ];
    for (const [x, z, w, ch] of crates) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(w, ch, w), crateMat);
      crate.position.set(x, ch / 2, z);
      crate.castShadow = true;
      crate.name = 'cover-crate';
      scene.add(crate);
      solid.push(crate);
    }
    c.player.teleport(0, 0, 0);

    npcs = new Entities(c, { onAttack: (_e, amount) => damagePlayer(amount) });
    bullets = new ProjectileSystem(128);
    gun = new Weapon('rifle', 7);
    walls = worldBlocker(scene);
    const tracerGeo = new THREE.BoxGeometry(0.04, 0.04, 0.6);
    tracer = new THREE.InstancedMesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffe08a }), 128);
    tracer.frustumCulled = false;
    tracer.count = 0;
    scene.add(tracer);

    offs.push(events.on('ENTITY_DIED', (p: { kind?: string } | undefined) => { if (p?.kind === 'zombie') addScore(points); }));
    // A life lost with lives left: back in the middle with full health (the round goes on). The last life is the
    // runtime's game over (damagePlayer), and Play again starts a fresh round through GAME_STARTED.
    offs.push(events.on('PLAYER_DIED', (p: { livesLeft?: number } | undefined) => {
      if (state.status !== 'playing' || !(Number(p?.livesLeft) > 0)) return;
      state.health = state.maxHealth;
      events.emit('PLAYER_HEALED', { amount: state.maxHealth, health: state.health });
      c.player.teleport(0, 0, 0);
    }));
    offs.push(events.on('GAME_STARTED', resetRound));
    report();
    return solid;
  };

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();

  const update = (c: GameContext, dt: number) => {
    if (!npcs || !bullets || !gun) return;
    const playing = state.status === 'playing';
    // THE GUN: the attack button / click / Fire on a phone. The weapon decides rate, ammo and reload.
    const held = playing && !survived && c.input.isDown('attack');
    const a = c.aim({ range: 200 });
    if (c.input.wasPressed('reload') && playing) gun.reload();
    gun.update(dt, held, a.muzzle, a.shot, bullets);
    const hits = bullets.update(dt, npcs.targets(), walls ?? undefined);
    if (hits.length) npcs.applyHits(hits); // no ownerId on a hit = the player's own gun (entities.ts)
    if (tracer) {
      let n = 0;
      bullets.forEachActive((x, y, z) => { pos.set(x, y, z); m4.compose(pos, q, one); tracer!.setMatrixAt(n++, m4); });
      tracer.count = n;
      tracer.instanceMatrix.needsUpdate = true;
    }
    if (!playing || survived) return;
    // THE WAVES: all zombies of a wave down → a breather → the next wave (harder). After the last wave: survived.
    const alive = npcs.alive('zombie').length;
    if (rest > 0) {
      rest -= dt;
      if (rest <= 0) { rest = 0; spawnWave(wave); }
    } else if (spawnedThisWave > 0 && alive === 0) {
      if (totalWaves > 0 && wave >= totalWaves) { survived = true; addScore(100); setStatus('won'); }
      else rest = planWave(wave, 1).restSeconds;
    }
  };

  const hud = (): Hud => ({
    wave, left: npcs ? npcs.alive('zombie').length : 0, ammo: gun ? gun.ammo : 0, magazine: gun ? gun.spec.magazine : 0,
    reloading: !!gun && gun.reloading > 0, rest: Math.max(0, rest), survived,
  });

  const dispose = () => {
    for (const off of offs.splice(0)) off();
    npcs?.dispose();
    if (tracer) { tracer.removeFromParent(); tracer.dispose(); }
  };

  return { setup, update, hud, dispose };
}

/** The ready zombie-wave arena: <ZombieWavesGame title="Night Outbreak" />. */
export function ZombieWavesGame(props: ZombieWavesGameProps = {}) {
  const game = useRef<ReturnType<typeof createZombieWaves> | null>(null);
  if (!game.current) game.current = createZombieWaves(props);
  const g = game.current;
  useEffect(() => () => { g.dispose(); }, [g]);
  const [hud, setHud] = useState<Hud>(() => g.hud());
  useEffect(() => { const id = setInterval(() => setHud(g.hud()), 150); return () => clearInterval(id); }, [g]);
  const firstPerson = (props.view ?? 'first-person') === 'first-person';
  const options = {
    camera: firstPerson ? ('first-person' as const) : ('third-person' as const),
    lighting: 'overcast' as const,
    gameId: 'zombie-waves-starter',
    crosshair: true,
    startScreen: {
      title: props.title ?? 'Zombie Waves',
      subtitle: props.subtitle ?? 'Survive the waves. Every wave brings more zombies.',
      controls: { touch: 'Left thumb to move · drag right to look · Fire · Reload', keyboard: 'WASD to move · mouse to look · click or F to fire · R to reload · Esc to pause' },
    },
    setup: (ctx: GameContext) => g.setup(ctx),
    update: (ctx: GameContext, dt: number) => g.update(ctx, dt),
  };
  const chip = { background: '#0f172acc', color: 'white', borderRadius: 8, padding: '4px 10px', fontSize: 15, fontWeight: 600 } as const;
  return <>
    <GameCanvas options={options} onReady={(shell) => {
      // The kit's view starts tilted 0.2 rad down (third-person framing); at eye height that puts the crosshair on
      // the ground ~9 m ahead, short of every zombie. A shooter starts looking level.
      try { if ((props.view ?? 'first-person') === 'first-person') shell.rig.look(0, -0.2 / 0.0025); } catch { /* an older rig: the player looks up by hand */ }
    }} />
    <div style={{ position: 'fixed', left: 12, bottom: 12, display: 'flex', gap: 6, pointerEvents: 'none', zIndex: 5 }}>
      <span style={chip}>🧟 Wave {hud.wave}{props.waves === 0 ? '' : ' / ' + (props.waves ?? 5)}</span>
      <span style={chip}>Left {hud.left}</span>
      <span style={chip}>{hud.reloading ? 'Reloading…' : 'Ammo ' + hud.ammo + ' / ' + hud.magazine}</span>
    </div>
    {hud.rest > 0 && <div style={{ position: 'fixed', top: '22%', left: 0, right: 0, textAlign: 'center', color: '#fca5a5', fontSize: 28, fontWeight: 700, pointerEvents: 'none', zIndex: 5, textShadow: '0 2px 6px #000' }}>
      Wave {hud.wave + 1} in {Math.ceil(hud.rest)}…
    </div>}
  </>;
}
`;

/** The starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateZombieWavesStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [ZOMBIE_WAVES_STARTER_PATH]: ZOMBIE_WAVES_STARTER }, dependencies: [], instructions: '' };
}
