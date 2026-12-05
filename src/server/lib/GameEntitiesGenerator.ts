/**
 * 👥 ONE WAY TO PUT A CHARACTER IN A GAME (master audit 2026-11-25, Parts B, C and D).
 *
 * The admin's report: enemies sometimes never appear; a spawned enemy stands still; the player walks through other
 * characters; a punch passes through a body. The root cause, confirmed in the kit: every piece existed — the AI
 * (systems/ai.ts), Health (systems/combat.ts), a body (three/humanoid.ts), a walking capsule (play/character.ts) — and
 * NOTHING assembled them. Each game wired them by hand, so one forgot to add the body to the scene (it "spawned" and was
 * never seen), one never called stepEnemyAI each frame (it stood still), and none pushed characters apart (the capsule
 * only collides with marked world meshes, never with another character). The royale practice had its own private copy.
 *
 * So the kit now has one assembler, `Entities`:
 *   • spawn() builds the walking capsule, the body and the Health, adds them to the scene, and VERIFIES it: the entity is
 *     in the scene graph, at a finite position, with a visible body. A failed spawn is rolled back (nothing half-built is
 *     left behind), said with ENTITY_SPAWN_FAILED and counted — never reported as spawned. A good one emits ENTITY_SPAWNED.
 *   • it ticks itself through ctx.onStep (the shell's per-step hook), so an entity cannot be forgotten: the AI decides,
 *     the capsule walks (walls, slopes, ground), the body faces where it walks and plays its walk, Health ticks.
 *   • characters are pushed apart from each other AND from the player, every step — no one walks through anyone.
 *   • targets() / applyHits() connect bullets; melee() is a forward-cone strike — the same hit list for both.
 *   • death plays the body's fall, emits ENTITY_DIED (and Health's own ENEMY_DIED for a hostile one), and after a few
 *     seconds the entity is removed from the scene and disposed (ENTITY_REMOVED). A dead entity is never a target.
 *   • goTo(x, z) walks it to a point and emits ENTITY_ARRIVED only when it is really there (police, a delivery, a guard).
 *   • spawnAround(n, spec) puts characters in a ring AROUND THE PLAYER, on the ground (2026-11-26, report #2519: "Knight
 *     Boxer enemy show nahi ho rahe" — the enemies of a 1000-house city stood around a fixed centre far from the hero).
 *   • dress(entity, modelOrPromise) puts a model on a character while it LOADS without ever hiding it: the kit body stays
 *     until the model is there (2026-11-26, reports #2518/#2519: bots hidden before their knight model loaded).
 *   • window.__nbEntities() is a read-only list of every live character (kind, hostile, position, a visible body) and the
 *     player's position, so the playtest can PROVE that the enemies a game was asked for are there and in view
 *     (gamePlaceholderProbe.ts MISSING_ENEMIES). It reads; it never changes the game.
 */
export const GAME_ENTITIES_PATH = 'src/game/systems/entities.ts';

export const GAME_ENTITIES = String.raw`import * as THREE from 'three';
import { events } from '../core/events';
import { CharacterController } from '../play/character';
import { createHumanoid, type Humanoid, type HumanoidOptions } from '../three/humanoid';
import { groundHeightAt } from '../three/surfaces';
import { Health, Cooldown } from './combat';
import { stepEnemyAI, initialEnemyState, DEFAULT_ENEMY, RANGED_ENEMY, FLANKER_ENEMY, type EnemyConfig, type EnemyState, type Vec2 } from './ai';
import type { NavGrid } from './nav';
import type { ProjectileHit, ProjectileTarget } from './projectile';
import { lineOfSight } from '../play/bulletCollision';

/** How long an enemy trusts its last look at the player. 0.2 s is quicker than a person reacts and costs 5 rays a second per enemy. */
const SIGHT_RECHECK_SECONDS = 0.2;

/** What the entities need from the game — ctx is one. Without onStep, call entities.update(dt) yourself every step. */
export interface EntityHost {
  scene: THREE.Scene;
  player: { object: THREE.Object3D };
  onStep?: (fn: (delta: number) => void) => () => void;
  /** The game's camera and canvas (the shell's ctx has both): with them, hostiles get on-screen markers (ENEMY_MARKERS). */
  camera?: THREE.Camera;
  renderer?: { domElement: HTMLElement };
}

/**
 * 🎯 WHO IS SHOOTING ME? (Kadam 4, 2026-11-26 — the reference game's answer to "goli kaun maar raha pata nahi"). A player
 * must see at a glance: who, where, how far, and whether they are attacking right now. Every hostile in front of the camera
 * within ENEMY_MARKERS.range gets a red ▼ with its distance above its head (yellow while it attacks), and every attack that
 * lands shows an arrow at the edge of the screen pointing to where it came from. Drawn by Entities itself, so a game that
 * spawns enemies with the kit has them without wiring anything. EntityOptions.markers = false turns it off.
 */
export const ENEMY_MARKERS = { range: 120, attackingSeconds: 0.6, arrowSeconds: 1.3, maxArrows: 6 } as const;

/** Where a world point lands on a w×h screen, or null when it is behind the camera or off the screen. PURE. */
export function screenPoint(camera: THREE.Camera, point: THREE.Vector3, w: number, h: number): { x: number; y: number } | null {
  const v = point.clone().project(camera);
  if (!(v.z > -1 && v.z < 1) || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
  return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h };
}

/**
 * The angle of an attacker around the screen centre, seen from the camera: 0 = straight ahead (top of the screen),
 * +π/2 = to the right, ±π = behind (bottom). Measured on the ground plane. PURE.
 */
export function threatAngle(camera: THREE.Camera, player: THREE.Vector3, attacker: THREE.Vector3): number {
  const f = new THREE.Vector3();
  camera.getWorldDirection(f);
  f.y = 0;
  if (f.lengthSq() < 1e-9) f.set(0, 0, -1);
  f.normalize();
  const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();   // the camera's right on the ground
  const dx = attacker.x - player.x, dz = attacker.z - player.z;
  return Math.atan2(dx * r.x + dz * r.z, dx * f.x + dz * f.z);
}

export interface CharacterSpec {
  x: number;
  z: number;
  /** Feet height; default the ground under (x, z). */
  y?: number;
  /** What it is — 'enemy', 'police', 'villager', 'guard'… Free text; entities.alive('police') finds them. Default 'enemy'. */
  kind?: string;
  /** Chases and attacks the player. Default true for kind 'enemy', false otherwise. */
  hostile?: boolean;
  /** How it fights: 'melee' (default), 'ranged' (keeps its distance), 'flanker' (comes round the side), or a full config. */
  ai?: 'melee' | 'ranged' | 'flanker' | EnemyConfig;
  health?: number;
  /** Damage of one attack on the player (needs options.playerHealth or onAttack). Default 10. */
  damage?: number;
  /** Seconds between attacks. Default 1.2. */
  attackEvery?: number;
  /** Wander this far from where it spawned (0 = stand). Default 4. */
  patrolRadius?: number;
  /** The body: a model (a library character, already loaded) or the kit person's look. Default a kit person. */
  body?: THREE.Object3D | HumanoidOptions;
  radius?: number;
  height?: number;
}

export interface Entity {
  readonly id: string;
  readonly kind: string;
  /** The walking capsule's object — its position is the feet. */
  readonly object: THREE.Object3D;
  readonly controller: CharacterController;
  /** The kit person, or null for a model body. */
  readonly humanoid: Humanoid | null;
  readonly model: THREE.Object3D;
  readonly health: Health;
  hostile: boolean;
  state: EnemyState;
  readonly radius: number;
  readonly height: number;
  readonly alive: boolean;
  /** Walk to (x, z), then onArrive (and ENTITY_ARRIVED). A new goTo replaces the old one; null stops it. */
  goTo(target: Vec2 | null, onArrive?: (e: Entity) => void): void;
  /** Take it out of the game now (no fall, no corpse). */
  remove(): void;
}

export interface EntityOptions {
  /** The player's Health: a hostile entity's attack damages it. */
  playerHealth?: Health;
  /** Called on each landed attack (after playerHealth, if any). */
  onAttack?: (entity: Entity, damage: number) => void;
  /** Walls for the AI's sight and paths (systems/nav.ts). */
  nav?: NavGrid;
  /** Seconds a body lies before it is removed. Default 4. */
  corpseSeconds?: number;
  /** The player's capsule radius, for pushing apart. Default 0.4. */
  playerRadius?: number;
  /** At most this many hostiles land attacks on the player in any ATTACK_WINDOW. Default ENTITY_BALANCE.maxAttackers. */
  maxAttackers?: number;
  /** Seconds after it spawns before a hostile may attack. Default ENTITY_BALANCE.attackGraceSeconds. */
  attackGraceSeconds?: number;
  /** On-screen markers over hostiles and hit-direction arrows (ENEMY_MARKERS). Default true when the host has a camera. */
  markers?: boolean;
}

/**
 * ⚖️ THE FIGHT IS HARD, NEVER UNFAIR — every balance number in ONE place (Kadam 4, 2026-11-26). Before this, every hostile in
 * reach attacked every 1.2 s for 10, with no cap and from the moment it spawned: six enemies took 50 health a second and the
 * hero died in two — the "hero jaldi marta hai" class (the reference game fixed it the same way: a cap on shooters at once
 * and a grace after landing). A game changes these per crowd with EntityOptions; the defaults live here.
 */
export const ENTITY_BALANCE = {
  /** Hostiles that may land attacks on the player in one window. The rest close in and wait their turn. */
  maxAttackers: 3,
  /** Seconds a hostile waits after it spawns before its first attack (the player sees it before it hits). */
  attackGraceSeconds: 2,
  /** How long an attacker holds its place among the maxAttackers. */
  attackWindowSeconds: 1.5,
} as const;

/** Push the walking circles of two bodies apart along the ground. 'a' and 'b' share it by weight (0 = does not move). PURE. */
export function separate(a: THREE.Vector3, ra: number, wa: number, b: THREE.Vector3, rb: number, wb: number): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const min = ra + rb;
  const d2 = dx * dx + dz * dz;
  if (d2 >= min * min || wa + wb <= 0) return false;
  const d = Math.sqrt(d2);
  // Exactly on top of each other: any direction is right, but a fixed one keeps it deterministic.
  const nx = d > 1e-6 ? dx / d : 1;
  const nz = d > 1e-6 ? dz / d : 0;
  const push = min - d;
  const share = wa / (wa + wb);
  a.x -= nx * push * share; a.z -= nz * push * share;
  b.x += nx * push * (1 - share); b.z += nz * push * (1 - share);
  return true;
}

function configOf(ai: CharacterSpec['ai']): EnemyConfig {
  if (ai && typeof ai === 'object') return ai;
  return ai === 'ranged' ? RANGED_ENEMY : ai === 'flanker' ? FLANKER_ENEMY : DEFAULT_ENEMY;
}

function inScene(object: THREE.Object3D, scene: THREE.Scene): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (o === scene) return true;
  return false;
}

function hasVisibleMesh(root: THREE.Object3D): boolean {
  let found = false;
  root.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) found = true; });
  return found;
}

interface Inner extends Entity {
  config: EnemyConfig;
  damage: number;
  cooldown: Cooldown;
  /** Seconds since it spawned, and the crowd clock of its last landed attack (ENTITY_BALANCE). */
  age: number;
  lastAttackAt: number;
  goal: Vec2 | null;
  onArrive?: (e: Entity) => void;
  deadFor: number;
  gone: boolean;
  lastHitByPlayer: boolean;
  /** A model put on the kit body with dress() — it stands in the kit person's place and falls with it. */
  dressed?: THREE.Object3D;
}

let nextId = 1;

/** Every live Entities in the page, for the read-only playtest hook. */
const LIVE = new Set<Entities>();
function publishHook(): void {
  const w = (typeof window !== 'undefined' ? window : null) as unknown as { __nbEntities?: () => unknown } | null;
  if (!w) return;
  if (LIVE.size === 0) { delete w.__nbEntities; return; }
  w.__nbEntities = () => {
    let spawned = 0, failed = 0;
    let player: number[] | null = null;
    // [kind, hostile, alive, x, y, z, visible, health, maxHealth] — health added for the genre playtest's state hook (P2).
    const list: Array<[string, number, number, number, number, number, number, number, number]> = [];
    for (const group of LIVE) {
      spawned += group.report.spawned; failed += group.report.failed;
      const pp = group.playerPosition();
      if (!player && pp) player = [pp.x, pp.y, pp.z];
      for (const e of group.all) {
        if (list.length >= 64) break;
        const p = e.object.position;
        list.push([e.kind.slice(0, 24), e.hostile ? 1 : 0, e.alive ? 1 : 0, p.x, p.y, p.z, hasVisibleMesh(e.model) ? 1 : 0, e.health.current, e.health.max]);
      }
    }
    return { spawned, failed, player, list };
  };
}

export class Entities {
  private readonly list: Inner[] = [];
  /** Line of sight to the player, re-cast every SIGHT_RECHECK_SECONDS per enemy instead of every step (one ray each, not one per frame). */
  private readonly sight = new WeakMap<Inner, { wait: number; can: boolean }>();
  private readonly off: (() => void) | null;
  private readonly offShot: () => void;
  private readonly offBlows: Array<() => void>;
  private readonly options: EntityOptions;
  /** How many spawns were verified, and how many failed and were rolled back — the honest count. */
  readonly report = { spawned: 0, failed: 0, removed: 0 };

  constructor(private readonly host: EntityHost, options: EntityOptions = {}) {
    this.options = options;
    this.off = host.onStep ? host.onStep((dt) => this.update(dt)) : null;
    // The gun the player holds (the shell's hand gun) hits a character it is aimed at: SHOT_HIT names the object hit.
    this.offShot = events.on('SHOT_HIT', (p: { object?: THREE.Object3D | null; point?: { x: number; y: number; z: number }; damage?: number; byPlayer?: boolean } | undefined) => {
      const hit = p?.object;
      if (!hit || !(Number(p?.damage) > 0)) return;
      for (const e of this.list) {
        if (!e.alive) continue;
        for (let o: THREE.Object3D | null = hit; o; o = o.parent) if (o === e.object) { this.hurt(e, Number(p!.damage), p!.point ?? e.object.position, p!.byPlayer !== false); return; }
      }
    });
    // The player's bare fist (the shell's punch, when the game reads no attack of its own) and a car the player drives
    // into someone with WORLD.runOver on: both are blows, and a blow lands on the character it reaches.
    this.offBlows = [
      events.on('PLAYER_PUNCHED', (p: { position?: { x: number; y: number; z: number }; yaw?: number; damage?: number; range?: number } | undefined) => {
        if (!p?.position || !(Number(p.damage) > 0)) return;
        this.melee(new THREE.Vector3(p.position.x, p.position.y, p.position.z), Number(p.yaw) || 0, Number(p.damage), { range: Number(p.range) || 1.6, only: 'first', byPlayer: true, attacker: host.player?.object });
      }),
      events.on('VEHICLE_STRUCK', (p: { position?: { x: number; y: number; z: number }; radius?: number; damage?: number } | undefined) => {
        if (!p?.position || !(Number(p.damage) > 0)) return;
        const r = Number(p.radius) || 1.8;
        for (const e of this.alive()) {
          const q = e.object.position;
          if (Math.hypot(q.x - p.position.x, q.z - p.position.z) - e.radius <= r && Math.abs(q.y - p.position.y) < 2.5) this.hurt(e as Inner, Number(p.damage), e.object.position, true);
        }
      }),
    ];
    LIVE.add(this);
    publishHook();
  }

  /** The player's feet now (the playtest hook reads it). */
  playerPosition(): THREE.Vector3 | null { return this.host.player?.object?.position ?? null; }

  /**
   * Put 'count' characters in a ring AROUND THE PLAYER, between 'near' and 'far' metres away, each on the ground —
   * the way to make sure the enemies the user asked for are where the hero is, not around a fixed point far away.
   * Spread evenly by the golden angle (the same ring every time); a spot whose spawn fails is skipped and counted.
   */
  spawnAround(count: number, spec: Omit<CharacterSpec, 'x' | 'z'> = {}, ring: { near?: number; far?: number } = {}): Entity[] {
    const centre = this.host.player.object.position;
    const near = Math.max(2, ring.near ?? 8), far = Math.max(near, ring.far ?? 20);
    const out: Entity[] = [];
    const n = Math.max(0, Math.min(64, Math.floor(count)));
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963229728653; // the golden angle
      const d = near + (far - near) * ((i * 0.618034) % 1);
      const e = this.spawn({ ...spec, x: centre.x + Math.cos(a) * d, z: centre.z + Math.sin(a) * d });
      if (e) out.push(e);
    }
    return out;
  }

  /** Every entity still in the game (alive, or lying dead before removal). */
  get all(): readonly Entity[] { return this.list; }

  /** The living ones, optionally of one kind. */
  alive(kind?: string): Entity[] { return this.list.filter((e) => e.alive && (!kind || e.kind === kind)); }

  /** Put a character in the game. Returns null — and says why with ENTITY_SPAWN_FAILED — when it could not be verified. */
  spawn(spec: CharacterSpec): Entity | null {
    const kind = String(spec.kind || 'enemy');
    const created: { controller?: CharacterController; humanoid?: Humanoid | null } = {};
    const fail = (reason: string): null => {
      try {
        if (created.controller) this.host.scene.remove(created.controller.object);
        created.humanoid?.dispose();
      } catch { /* a rollback never throws */ }
      this.report.failed++;
      events.emit('ENTITY_SPAWN_FAILED', { kind, reason });
      console.warn('[entities] spawn of ' + kind + ' failed: ' + reason);
      return null;
    };
    try {
      if (!Number.isFinite(spec.x) || !Number.isFinite(spec.z)) return fail('position is not a number');
      const radius = spec.radius ?? 0.4;
      const height = spec.height ?? 1.8;
      const config = configOf(spec.ai);
      const controller = new CharacterController({ radius, height, config: { maxSpeed: config.chaseSpeed } });
      created.controller = controller;
      const y = Number.isFinite(spec.y) ? (spec.y as number) : groundHeightAt(spec.x, spec.z) + 0.05;
      controller.reset(spec.x, y, spec.z);
      let humanoid: Humanoid | null = null;
      let model: THREE.Object3D;
      if (spec.body instanceof THREE.Object3D) model = spec.body;
      else { humanoid = createHumanoid({ height, ...(spec.body || {}) }); model = humanoid.root; }
      created.humanoid = humanoid;
      controller.object.add(model);
      controller.object.name = kind;
      controller.object.userData.bounded = true; // kept inside the map's edge by the shell (play/boundary.ts)
      this.host.scene.add(controller.object);
      controller.object.updateMatrixWorld(true);
      // 🔒 VERIFIED, NOT ASSUMED: in the scene, at a finite position, with something the player can see.
      if (!inScene(controller.object, this.host.scene)) return fail('not in the scene');
      const p = controller.object.position;
      if (!Number.isFinite(p.x + p.y + p.z)) return fail('position is not finite');
      if (!hasVisibleMesh(model)) return fail('the body has no visible mesh');
      const hostile = spec.hostile ?? kind === 'enemy';
      const health = new Health({
        max: spec.health ?? 100,
        invulnerable: 0.15,
        damagedEvent: hostile ? 'ENEMY_DAMAGED' : 'NPC_DAMAGED',
        diedEvent: hostile ? 'ENEMY_DIED' : 'NPC_DIED',
      });
      const list = this.list;
      const report = this.report;
      const scene = this.host.scene;
      const e: Inner = {
        id: kind + '-' + nextId++,
        kind, object: controller.object, controller, humanoid, model, health, hostile,
        state: initialEnemyState(spec.x, spec.z, spec.patrolRadius ?? 4),
        radius, height, config,
        damage: spec.damage ?? 10,
        cooldown: new Cooldown(spec.attackEvery ?? 1.2),
        age: 0, lastAttackAt: -1e9,
        goal: null, deadFor: 0, gone: false, lastHitByPlayer: false,
        get alive() { return !this.gone && !this.health.isDead; },
        goTo(target, onArrive) { this.goal = target ? { x: target.x, z: target.z } : null; this.onArrive = onArrive; },
        remove() {
          if (this.gone) return;
          this.gone = true;
          scene.remove(this.object);
          try { this.humanoid?.dispose(); } catch { /* disposing never throws */ }
          const i = list.indexOf(this);
          if (i >= 0) list.splice(i, 1);
          report.removed++;
          events.emit('ENTITY_REMOVED', { id: this.id, kind: this.kind });
        },
      };
      // ANY ACTION ON ANY CHARACTER (2026-11-26): play/actions.ts finds this character — by its kind ('police',
      // 'villager') or 'all' — through this getter. A function, so cloning the object never copies the body or health.
      controller.object.userData.actor = () => ({ kind: e.kind, humanoid: e.humanoid, model: e.model, health: e.health });
      list.push(e);
      this.report.spawned++;
      events.emit('ENTITY_SPAWNED', { id: e.id, kind, position: { x: p.x, y: p.y, z: p.z } });
      return e;
    } catch (error) {
      return fail(String((error as { message?: string })?.message ?? error).slice(0, 160));
    }
  }

  /**
   * 👕 DRESS A CHARACTER IN A MODEL THAT IS STILL LOADING (failedbr #2518/#2519: "Knight Boxer enemy show nahi ho rahe" — a game
   * hid its bots' bodies first and loaded the knight model after, so every bot was invisible while it loaded, and for good
   * when the load failed). The kit body stays until the model has arrived: then the model takes its place (sized to the
   * character's height, feet on its ground, facing where it faces, falling when it dies) and the kit person's own meshes are
   * hidden. A model that fails to load, or has nothing to see, leaves the kit body as it was. Resolves true when dressed.
   */
  async dress(entity: Entity, model: THREE.Object3D | PromiseLike<THREE.Object3D>): Promise<boolean> {
    const e = entity as Inner;
    let m: THREE.Object3D;
    try { m = await model; } catch (error) { console.warn('[entities] ' + e.kind + ' keeps its body: the model did not load (' + String((error as { message?: string })?.message ?? error).slice(0, 120) + ')'); return false; }
    if (e.gone || !m || !hasVisibleMesh(m)) { if (!e.gone) console.warn('[entities] ' + e.kind + ' keeps its body: the model has nothing to see'); return false; }
    const box = new THREE.Box3().setFromObject(m), tall = box.max.y - box.min.y;
    if (Number.isFinite(tall) && tall > 1e-3) { const k = e.height / tall; m.scale.multiplyScalar(k); m.position.y -= box.min.y * k; }
    if (e.dressed) e.dressed.removeFromParent();
    if (e.humanoid) e.model.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.visible = false; });   // the kit person steps aside
    e.model.add(m);                                                       // turns and falls with the body
    e.dressed = m;
    return true;
  }

  /** One step: decide, walk, face, attack, keep apart, die and clear away. ctx.onStep calls it; never call it twice a step. */
  update(delta: number): void {
    const dt = Math.min(0.1, Math.max(0, Number.isFinite(delta) ? delta : 0));
    if (dt === 0) return;
    const player = this.host.player.object.position;
    const me: Vec2 = { x: player.x, z: player.z };
    const far: Vec2 = { x: 1e9, z: 1e9 };
    this.clock += dt;
    this.drawMarkers();
    for (const e of [...this.list]) {
      e.health.tick(dt);
      e.cooldown.tick(dt);
      e.age += dt;
      if (e.health.isDead) { this.whileDead(e, dt); continue; }
      // An action is playing on it (performAction — sit, dance, salute, swim …): it stands still and lets the action move
      // it, instead of walking off mid-salute. The action clears the flag when it ends (or stopAction does).
      if (e.object.userData.acting) {
        e.controller.update(dt, { moveX: 0, moveZ: 0, sprint: false, jumpPressed: false, jumpHeld: false });
        e.humanoid?.update(dt, 0, true);
        continue;
      }
      const pos = e.object.position;
      // 🎯 A shooter in a fight holds its gun up at the player between shots (the same aim pose as the player's body), not
      // only for the instant of each 'fire'; walking somewhere it was sent, or out of the fight, the arms come down.
      e.humanoid?.aim(!e.goal && e.hostile && e.config.role === 'ranged' && e.state.mode === 'attack');
      let vx = 0;
      let vz = 0;
      if (e.goal) {
        const dx = e.goal.x - pos.x;
        const dz = e.goal.z - pos.z;
        const d = Math.hypot(dx, dz);
        if (d <= Math.max(1, e.radius * 2.5)) {
          const done = e.onArrive;
          e.goal = null; e.onArrive = undefined;
          // It stays where it was sent: that is home now (it used to walk back to where it spawned).
          e.state = { ...e.state, mode: 'idle', timeInMode: 0, home: { x: pos.x, z: pos.z }, path: undefined };
          events.emit('ENTITY_ARRIVED', { id: e.id, kind: e.kind, position: { x: pos.x, y: pos.y, z: pos.z } });
          done?.(e);
        } else { vx = (dx / d) * e.config.chaseSpeed; vz = (dz / d) * e.config.chaseSpeed; }
        e.state = { ...e.state, position: { x: pos.x, z: pos.z } };
        if (!e.goal) { e.controller.update(dt, { moveX: 0, moveZ: 0, sprint: false, jumpPressed: false, jumpHeld: false }); e.humanoid?.update(dt, 0, true); continue; }
      } else {
        const neighbours: Vec2[] = [];
        for (const o of this.list) {
          if (o === e || !o.alive) continue;
          const q = o.object.position;
          if (Math.abs(q.x - pos.x) < 4 && Math.abs(q.z - pos.z) < 4) neighbours.push({ x: q.x, z: q.z });
        }
        e.state = { ...e.state, position: { x: pos.x, z: pos.z } };
        const eyes = { x: pos.x, y: pos.y + 1.5, z: pos.z };
        const chest = { x: player.x, y: player.y + 1.2, z: player.z };
        const seen = this.sight.get(e);
        let canSeePlayer = false;
        if (e.hostile && seen && seen.wait > 0) { seen.wait -= dt; canSeePlayer = seen.can; }
        else if (e.hostile) { canSeePlayer = lineOfSight(this.host.scene, eyes, chest); this.sight.set(e, { wait: SIGHT_RECHECK_SECONDS, can: canSeePlayer }); }
        const decision = stepEnemyAI(e.state, { player: e.hostile ? me : far, neighbours, canSeePlayer, nav: this.options.nav }, e.config, dt);
        e.state = decision.state;
        vx = decision.velocity.x; vz = decision.velocity.z;
        if (decision.alerted) events.emit('ENTITY_ALERTED', { id: e.id, kind: e.kind });
        if (e.hostile && decision.wantsAttack && this.mayAttack(e) && e.cooldown.tryUse()) this.attack(e);
      }
      const max = Math.max(0.01, e.config.chaseSpeed);
      const mx = THREE.MathUtils.clamp(vx / max, -1, 1);
      const mz = THREE.MathUtils.clamp(vz / max, -1, 1);
      e.controller.update(dt, { moveX: mx, moveZ: mz, sprint: false, jumpPressed: false, jumpHeld: false });
      if (Math.hypot(vx, vz) > 0.2) {
        const want = Math.atan2(vx, vz);
        let d = want - e.model.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        e.model.rotation.y += d * Math.min(1, dt * 10);
      } else if (e.hostile && e.state.mode === 'attack') {
        e.model.rotation.y = Math.atan2(player.x - pos.x, player.z - pos.z);
      }
      e.humanoid?.update(dt, e.controller.speed, e.controller.isGrounded);
    }
    this.keepApart();
  }

  /** The living entities as bullet targets (chest height). Pass to ProjectileSystem.update, then applyHits. */
  targets(): ProjectileTarget[] {
    return this.alive().map((e) => {
      const p = e.object.position;
      return { position: { x: p.x, y: p.y + e.height * 0.6, z: p.z }, radius: Math.max(e.radius, 0.35), ref: e };
    });
  }

  /** Damage the entities the bullets hit. Returns the ones that died. Hits on anything else are left alone. */
  applyHits(hits: readonly ProjectileHit[]): Entity[] {
    const killed: Entity[] = [];
    for (const h of hits) {
      const e = h.target.ref as Inner | undefined;
      if (!e || !this.list.includes(e) || !e.alive) continue;
      // No owner is the player's own gun (the kit's convention: an enemy's gun passes its id).
      if (this.hurt(e, h.damage, h.point, !h.ownerId)) killed.push(e);
    }
    return killed;
  }

  /** Any other harm — a grenade's blastDamage, a car that hits someone. Returns true when it died. */
  damage(entity: Entity, amount: number, byPlayer = true): boolean {
    const e = entity as Inner;
    if (!this.list.includes(e) || !e.alive) return false;
    return this.hurt(e, amount, e.object.position, byPlayer);
  }

  /**
   * A punch, a kick, a sword: every living entity in front of origin (facing yaw — models face +Z), within range and the arc,
   * nearest first, takes the damage. Returns who was hit. The attacker itself (by object) is never hit.
   */
  melee(origin: THREE.Vector3, yaw: number, damage: number, options: { range?: number; arc?: number; attacker?: THREE.Object3D; only?: 'first' | 'all'; byPlayer?: boolean; world?: (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => number | null } = {}): Entity[] {
    const range = options.range ?? 1.8;
    const half = (options.arc ?? Math.PI * 0.6) / 2;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const inReach = this.alive().filter((e) => e.object !== options.attacker).map((e) => {
      const p = e.object.position;
      const dx = p.x - origin.x;
      const dz = p.z - origin.z;
      const d = Math.hypot(dx, dz);
      const angle = d > 1e-6 ? Math.acos(THREE.MathUtils.clamp((dx * fx + dz * fz) / d, -1, 1)) : 0;
      // A wall between the fist and the body stops the blow (the same world test a bullet uses: worldBlocker, play/aim.ts).
      const walled = !!options.world && options.world({ x: origin.x, y: origin.y + 1.2, z: origin.z }, { x: p.x, y: p.y + 1.2, z: p.z }) !== null;
      return { e, d, ok: !walled && d - e.radius <= range && angle <= half && Math.abs(p.y - origin.y) < 2 };
    }).filter((x) => x.ok).sort((a, b) => a.d - b.d).map((x) => x.e as Inner);
    const hit = options.only === 'all' ? inReach : inReach.slice(0, 1);
    for (const e of hit) {
      this.hurt(e, damage, e.object.position, options.byPlayer ?? !options.attacker);
      // Knocked back a little, away from the blow, so the hit reads as a hit.
      const p = e.object.position;
      const d = Math.max(1e-6, Math.hypot(p.x - origin.x, p.z - origin.z));
      p.x += ((p.x - origin.x) / d) * 0.25; p.z += ((p.z - origin.z) / d) * 0.25;
    }
    return hit;
  }

  private overlay: HTMLDivElement | null = null;
  private readonly marks = new Map<string, HTMLDivElement>();
  private readonly arrows: Array<{ el: HTMLDivElement; born: number }> = [];

  /** The layer the markers sit in: over the game's canvas, never catching a tap. null without a DOM or a camera. */
  private layer(): HTMLDivElement | null {
    if (this.overlay) return this.overlay;
    if (this.options.markers === false || !this.host.camera || typeof document === 'undefined') return null;
    const parent = this.host.renderer?.domElement?.parentElement ?? document.body;
    const el = document.createElement('div');
    el.setAttribute('data-nb-enemy-markers', '');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5;font:600 11px system-ui,sans-serif';
    if (parent !== document.body && getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    parent.appendChild(el);
    this.overlay = el;
    return el;
  }

  private drawMarkers(): void {
    const layer = this.layer();
    const camera = this.host.camera;
    if (!layer || !camera) return;
    const w = layer.clientWidth || (typeof innerWidth === 'number' ? innerWidth : 0), h = layer.clientHeight || (typeof innerHeight === 'number' ? innerHeight : 0);
    const player = this.host.player.object.position;
    const seen = new Set<string>();
    for (const e of this.list) {
      if (!e.alive || !e.hostile) continue;
      const p = e.object.position;
      const far = Math.hypot(p.x - player.x, p.z - player.z);
      if (far > ENEMY_MARKERS.range) continue;
      const at = screenPoint(camera, new THREE.Vector3(p.x, p.y + e.height + 0.35, p.z), w, h);
      if (!at) continue;
      seen.add(e.id);
      let m = this.marks.get(e.id);
      if (!m) {
        m = document.createElement('div');
        m.style.cssText = 'position:absolute;transform:translate(-50%,-100%);text-align:center;text-shadow:0 1px 2px #000;white-space:nowrap';
        layer.appendChild(m);
        this.marks.set(e.id, m);
      }
      const attacking = this.clock - e.lastAttackAt <= ENEMY_MARKERS.attackingSeconds;
      m.style.color = attacking ? '#ffd23f' : '#ff3b3b';
      m.textContent = '\u25BC ' + Math.round(far) + ' m';
      m.style.left = at.x + 'px';
      m.style.top = at.y + 'px';
    }
    for (const [id, m] of this.marks) if (!seen.has(id)) { m.remove(); this.marks.delete(id); }
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      const age = this.clock - a.born;
      if (age > ENEMY_MARKERS.arrowSeconds) { a.el.remove(); this.arrows.splice(i, 1); } else a.el.style.opacity = String(1 - age / ENEMY_MARKERS.arrowSeconds);
    }
  }

  /** An arrow near the screen edge pointing to where the attack came from. */
  private threatArrow(from: THREE.Vector3): void {
    const layer = this.layer();
    const camera = this.host.camera;
    if (!layer || !camera) return;
    const angle = threatAngle(camera, this.host.player.object.position, from);
    const el = document.createElement('div');
    el.setAttribute('data-nb-threat', String(Math.round(angle * 100) / 100));
    // A long, narrow arrow: a near-equilateral triangle turned 60° looks the same as one turned 180°, so its point was unreadable.
    el.style.cssText = 'position:absolute;left:50%;top:50%;width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-bottom:30px solid #ff3b3b;'
      + 'transform:translate(-50%,-50%) rotate(' + angle + 'rad) translateY(-32vmin)';
    layer.appendChild(el);
    this.arrows.push({ el, born: this.clock });
    while (this.arrows.length > ENEMY_MARKERS.maxArrows) this.arrows.shift()!.el.remove();
  }

  /** Remove every entity and stop ticking. */
  dispose(): void {
    this.overlay?.remove();
    this.overlay = null;
    this.marks.clear();
    this.arrows.length = 0;
    for (const e of [...this.list]) e.remove();
    this.off?.();
    this.offShot();
    for (const off of this.offBlows) off();
    LIVE.delete(this);
    publishHook();
  }

  private hurt(e: Inner, amount: number, at: { x: number; y: number; z: number }, byPlayer: boolean): boolean {
    const r = e.health.damage(amount, { x: at.x, y: at.y, z: at.z });
    if (r.applied > 0) {
      e.lastHitByPlayer = byPlayer;
      // Who did it is said, so a crime (systems/dispatch.ts) is the player's only when it really was.
      events.emit('ENTITY_HURT', { id: e.id, kind: e.kind, hostile: e.hostile, byPlayer, amount: r.applied, died: r.died });
    }
    if (r.applied > 0 && !r.died) e.humanoid?.act('hit');
    // Hurt by the player: it fights back, whatever it was doing.
    if (r.applied > 0 && byPlayer && e.kind === 'enemy') e.hostile = true;
    if (r.died) this.died(e);
    return r.died;
  }

  private died(e: Inner): void {
    e.goal = null;
    e.state = { ...e.state, mode: 'dead' };
    const p = e.object.position;
    const player = this.host.player.object.position;
    // Falls away from the player: backward when the player is in front.
    const facing = e.model.rotation.y;
    const front = Math.sin(facing) * (player.x - p.x) + Math.cos(facing) * (player.z - p.z) >= 0;
    e.humanoid?.die(front);
    if (!e.humanoid) e.model.rotation.x = -Math.PI / 2;
    else if (e.dressed) e.dressed.rotation.x = -Math.PI / 2;            // a dressed model lies down with the body
    events.emit('ENTITY_DIED', { id: e.id, kind: e.kind, hostile: e.hostile, byPlayer: e.lastHitByPlayer, position: { x: p.x, y: p.y, z: p.z } });
  }

  private whileDead(e: Inner, dt: number): void {
    e.deadFor += dt;
    e.humanoid?.update(dt, 0, true);
    if (e.deadFor >= (this.options.corpseSeconds ?? 4)) e.remove();
  }

  /** The crowd clock (seconds of update) — what ENTITY_BALANCE's window is measured on. */
  private clock = 0;

  /** Past its grace, and either already one of the current attackers or there is a free place (ENTITY_BALANCE). */
  private mayAttack(e: Inner): boolean {
    if (e.age < (this.options.attackGraceSeconds ?? ENTITY_BALANCE.attackGraceSeconds)) return false;
    const recent = (o: Inner) => this.clock - o.lastAttackAt <= ENTITY_BALANCE.attackWindowSeconds;
    if (recent(e)) return true;
    let busy = 0;
    for (const o of this.list) if (o !== e && o.alive && o.hostile && recent(o)) busy++;
    return busy < Math.max(1, this.options.maxAttackers ?? ENTITY_BALANCE.maxAttackers);
  }

  private attack(e: Inner): void {
    e.lastAttackAt = this.clock;
    this.threatArrow(e.object.position);
    e.humanoid?.act(e.config.role === 'ranged' ? 'fire' : 'punch');
    const p = e.object.position;
    this.options.playerHealth?.damage(e.damage, { x: p.x, y: p.y, z: p.z });
    this.options.onAttack?.(e, e.damage);
    events.emit('ENTITY_ATTACKED', { id: e.id, kind: e.kind, damage: e.damage });
  }

  /** Nobody walks through anybody: every pair of living bodies, and each body and the player, are pushed apart. */
  private keepApart(): void {
    const living = this.list.filter((e) => e.alive);
    const player = this.host.player.object.position;
    const pr = this.options.playerRadius ?? 0.4;
    for (let i = 0; i < living.length; i++) {
      const a = living[i];
      // The player is pushed too (weight 1 each): walking into someone stops you, it does not walk through them.
      separate(player, pr, 1, a.object.position, a.radius, 1);
      for (let j = i + 1; j < living.length; j++) {
        const b = living[j];
        separate(a.object.position, a.radius, 1, b.object.position, b.radius, 1);
      }
    }
  }
}
`;
