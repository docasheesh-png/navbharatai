/**
 * 🍄 THE 2D PLATFORMER STARTER (game-maker plan P3, E5 #1; owner-approved 2026-12-04).
 *
 * A ready, playable side-scrolling platformer written by generate_game_2d ONLY for a platformer request: three levels
 * written as text rows, coins, patrolling enemies (jump on them to beat them), checkpoints, a goal flag, lives, a double
 * jump, keyboard + gamepad + on-screen touch controls, and the kit's score. It is built ON the 2D kit (Tilemap,
 * PlatformerController, Camera2D, Parallax, touch) and the runtime (GameLoop, Input, state) — never a second physics.
 *
 * Read-only for the genre playtest: it installs window.__nbGame.state() (the 2D kit has no 3D shell, which is where the
 * 3D games' hook lives) with the status, score, level, lives, the player and the enemies.
 *
 * Plain TypeScript inside a template string (no backticks, no dollar-brace).
 */

export const PLATFORMER_STARTER_PATH = 'src/game/2d/PlatformerGame.ts';

export const PLATFORMER_STARTER = String.raw`// 🍄 THE 2D PLATFORMER STARTER — a ready, playable platformer (NavBharatAI).
//
//   import { mountPlatformerGame } from './game/2d/PlatformerGame';
//   mountPlatformerGame(document.getElementById('root')!);
//
// Level rows: '#' ground / wall, '=' one-way platform, '^' spikes, 'C' coin, 'E' patrolling enemy, 'K' checkpoint,
// 'G' goal flag, 'P' player start. Change a level by editing LEVELS; add a level by adding rows.
import { Tilemap, Camera2D, DEFAULT_LEGEND, PlatformerController, createBody, overlaps, Parallax, hills, mountTouchControls2D, type Body } from './index';
import { GameLoop } from '../core/loop';
import { Input } from '../core/input';
import { state, setStatus, addScore, resetRun } from '../core/state';

export const LEVELS: string[][] = [
  [
    '................................',
    '................................',
    '..........C........C............',
    '.......====.....=====...........',
    '..P....................G..###...',
    '.............E..................',
    '########..######################',
    '########..######################',
  ],
  [
    '........................................',
    '................C.......................',
    '.............=====..........C...........',
    '.......C.................=====..........',
    '.....=====..............................',
    '..P.........................G..#####....',
    '............K.....E.....................',
    '#############..#########################',
    '#############..#########################',
  ],
  [
    '............................................',
    '............................................',
    '.....C.........C..........C.................',
    '...=====.....=====......=====...............',
    '............................................',
    '..P......................................G..',
    '......K.......^^^..E............E..^^.......',
    '############################################',
    '############################################',
    '############################################'
  ],
];

export interface PlatformerGameOptions {
  levels?: string[][];
  title?: string;
  lives?: number;
}

type Status = 'menu' | 'playing' | 'paused' | 'gameover' | 'won';

interface Coin { x: number; y: number; taken: boolean }
interface Enemy { body: Body; dir: 1 | -1; alive: boolean; left: number; right: number }
interface Spot { x: number; y: number }

const TILE = 32;

export class PlatformerGame {
  readonly canvas: HTMLCanvasElement;
  readonly input: Input;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly levels: string[][];
  private readonly title: string;
  private readonly startLives: number;
  private map!: Tilemap;
  private player!: PlatformerController;
  private cam!: Camera2D;
  private sky = new Parallax([{ factor: 0, draw: (c, w, h) => { c.fillStyle = '#7dd3fc'; c.fillRect(0, 0, w, h); } }, { factor: 0.3, draw: hills('#16a34a') }]);
  private coins: Coin[] = [];
  private enemies: Enemy[] = [];
  private checkpoints: Array<Spot & { on: boolean }> = [];
  private goal: Spot | null = null;
  private start: Spot = { x: TILE, y: TILE };
  private respawn: Spot = { x: TILE, y: TILE };
  private level = 0;
  private lives = 3;
  private airJumps = 0;
  private hurtFor = 0;
  private loop: GameLoop;
  private touch: { dispose?: () => void } | null = null;
  private overlay: HTMLDivElement;
  private disposed = false;
  private cleanups: Array<() => void> = [];

  constructor(private readonly root: HTMLElement, options: PlatformerGameOptions = {}) {
    this.levels = options.levels && options.levels.length ? options.levels : LEVELS;
    this.title = options.title ?? 'Platform Adventure';
    this.startLives = Math.max(1, Math.floor(options.lives ?? 3));
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;background:#7dd3fc';
    this.root.style.position = this.root.style.position || 'relative';
    this.root.appendChild(this.canvas);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot draw on a canvas.');
    this.ctx = ctx;
    this.input = new Input(window);
    this.touch = mountTouchControls2D(this.root, this.input, { buttons: [{ action: 'jump', label: 'Jump' }] }) as { dispose?: () => void };
    this.overlay = document.createElement('div');
    this.overlay.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;z-index:4;background:#0007;color:white;font:600 22px system-ui,sans-serif;text-align:center';
    this.root.appendChild(this.overlay);
    this.resize();
    const onResize = () => this.resize();
    window.addEventListener('resize', onResize);
    this.cleanups.push(() => window.removeEventListener('resize', onResize));
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') this.togglePause();
    };
    window.addEventListener('keydown', onKey);
    this.cleanups.push(() => window.removeEventListener('keydown', onKey));
    this.loadLevel(0, true);
    this.setStatus('menu');
    this.loop = new GameLoop((dt) => this.update(dt), () => this.render());
    this.installHook();
    this.loop.start();
  }

  // ── Levels ────────────────────────────────────────────────────────────────────────────────────────
  private loadLevel(index: number, full: boolean): void {
    this.level = Math.max(0, Math.min(this.levels.length - 1, index));
    // Markers (coins, enemies, checkpoints, goal, start) are read from the rows, then cleared: they are not tiles.
    const rows = this.levels[this.level].map((r) => String(r ?? ''));
    this.map = Tilemap.fromRows(rows, TILE, { ...DEFAULT_LEGEND });
    const p = (() => { for (let r = 0; r < rows.length; r++) { const c = rows[r].indexOf('P'); if (c >= 0) return { x: (c + 0.5) * TILE, y: (r + 0.5) * TILE }; } return null; })();
    this.start = p ? { x: p.x, y: p.y } : { x: TILE * 1.5, y: TILE };
    this.respawn = { ...this.start };
    // Tuned for 32 px tiles: a jump rises about 2.5 tiles (a tile-sized step or platform), a double jump about 4.5.
    this.player = new PlatformerController(createBody(this.start.x, this.start.y, 22, 30), { jumpSpeed: 520, gravity: 1700 });
    const marks = (ch: string): Spot[] => {
      const out: Spot[] = [];
      rows.forEach((line, r) => { for (let c = 0; c < line.length; c++) if (line[c] === ch) out.push({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE }); });
      return out;
    };
    this.coins = marks('C').map((c) => ({ x: c.x, y: c.y, taken: false }));
    this.checkpoints = marks('K').map((c) => ({ x: c.x, y: c.y, on: false }));
    const g = marks('G')[0];
    this.goal = g ? { x: g.x, y: g.y } : null;
    this.enemies = marks('E').map((m) => {
      const e = { col: Math.floor(m.x / TILE), row: Math.floor(m.y / TILE), x: m.x };
      // Patrol between the nearest walls / gaps on both sides.
      let l = e.col, r = e.col;
      while (l > 0 && !this.solidTile(l - 1, e.row) && this.floorBelow(l - 1, e.row)) l--;
      while (r < this.map.cols - 1 && !this.solidTile(r + 1, e.row) && this.floorBelow(r + 1, e.row)) r++;
      return { body: createBody(e.x, (e.row + 1) * TILE - 13, 26, 26), dir: 1 as const, alive: true, left: l * TILE + 13, right: (r + 1) * TILE - 13 };
    });
    for (const ch of ['C', 'E', 'K', 'G', 'P']) for (const m of this.map.markers(ch)) this.map.set(m.col, m.row, '.');
    this.cam = new Camera2D(this.cssW, this.cssH, { bounds: { x: 0, y: 0, w: this.map.width, h: this.map.height }, lookAhead: 60 });
    this.cam.x = this.player.body.x;
    this.cam.y = this.player.body.y;
    this.airJumps = 0;
    this.hurtFor = 0;
    if (full) this.lives = this.startLives;
    state.level = this.level + 1;
  }

  private solidTile(col: number, row: number): boolean {
    return this.map.solidAt(col * TILE + TILE / 2, row * TILE + TILE / 2);
  }

  private floorBelow(col: number, row: number): boolean {
    const x = col * TILE + TILE / 2, y = (row + 1) * TILE + TILE / 2;
    const t = this.map.typeAtPoint(x, y);
    return t === 'solid' || t === 'platform';
  }

  // ── Status and screens ────────────────────────────────────────────────────────────────────────────
  private setStatus(s: Status): void {
    setStatus(s);
    this.drawOverlay(s);
  }

  private drawOverlay(s: Status): void {
    const o = this.overlay;
    o.replaceChildren();
    if (s === 'playing') { o.style.display = 'none'; return; }
    o.style.display = 'grid';
    const box = document.createElement('div');
    box.style.cssText = 'display:flex;flex-direction:column;gap:12px;align-items:center;padding:20px';
    const h = document.createElement('div');
    h.style.fontSize = '32px';
    const line = document.createElement('div');
    line.style.fontSize = '16px';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.cssText = 'font-size:22px;padding:12px 26px;border-radius:12px;border:0;background:#f59e0b;color:#111;font-weight:700;cursor:pointer';
    if (s === 'menu') {
      h.textContent = this.title;
      line.textContent = 'Move: arrows or A / D · Jump: Space (press again in the air for a double jump)';
      btn.textContent = 'Play';
      btn.onclick = () => this.startGame();
    } else if (s === 'paused') {
      h.textContent = 'Paused';
      btn.textContent = 'Resume';
      btn.onclick = () => this.togglePause();
    } else if (s === 'gameover') {
      h.textContent = 'Game over';
      line.textContent = 'Score ' + state.score;
      btn.textContent = 'Play again';
      btn.onclick = () => this.startGame();
    } else {
      h.textContent = 'You won!';
      line.textContent = 'Score ' + state.score;
      btn.textContent = 'Play again';
      btn.onclick = () => this.startGame();
    }
    box.append(h, line, btn);
    o.appendChild(box);
  }

  startGame(): void {
    resetRun();
    this.loadLevel(0, true);
    this.setStatus('playing');
  }

  togglePause(): void {
    if (state.status === 'playing') this.setStatus('paused');
    else if (state.status === 'paused') this.setStatus('playing');
  }

  // ── Update ────────────────────────────────────────────────────────────────────────────────────────
  private update(dt: number): void {
    if (state.status !== 'playing') return;
    const inp = this.input;
    const jumpPressed = inp.wasPressed('jump') || inp.wasPressed('up');
    const input = { x: inp.axis().x, jumpPressed, jumpHeld: inp.isDown('jump') || inp.isDown('up'), down: inp.isDown('down') };
    const b = this.player.body;
    this.player.step(input, this.map, dt);
    if (b.onGround) this.airJumps = 0;
    // Double jump: a jump press in the air, after the ground jump (and its coyote time) is used up.
    if (jumpPressed && !this.player.jumped && !b.onGround && this.airJumps < 1) {
      b.vy = -this.player.t.jumpSpeed * 0.85;
      this.airJumps++;
    }
    if (this.hurtFor > 0) this.hurtFor -= dt;

    for (const c of this.coins) {
      if (!c.taken && overlaps(b, { x: c.x, y: c.y, w: 20, h: 20 })) { c.taken = true; addScore(10); }
    }
    for (const k of this.checkpoints) {
      if (!k.on && Math.abs(k.x - b.x) < 24 && Math.abs(k.y - b.y) < 40) { k.on = true; this.respawn = { x: k.x, y: k.y }; }
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.body.x += e.dir * 70 * dt;
      if (e.body.x > e.right) { e.body.x = e.right; e.dir = -1; }
      if (e.body.x < e.left) { e.body.x = e.left; e.dir = 1; }
      if (overlaps(b, e.body)) {
        const stomped = b.vy > 0 && b.y + b.h / 2 - e.body.y < 8;
        if (stomped) { e.alive = false; b.vy = -this.player.t.jumpSpeed * 0.6; addScore(50); }
        else this.hurt();
      }
    }
    if (this.goal && Math.abs(this.goal.x - b.x) < 24 && Math.abs(this.goal.y - b.y) < 48) {
      addScore(100);
      if (this.level + 1 < this.levels.length) { this.loadLevel(this.level + 1, false); }
      else this.setStatus('won');
      return;
    }
    // Fell into a pit: the bottom of the level is solid to the kit, so a pit is a fall below the lowest ground row.
    if (b.y - b.h / 2 >= (this.map.rows - 1) * TILE) this.hurt(true);
    else {
      // Spikes: standing on them, or the body inside them.
      if (this.map.typeAtPoint(b.x, b.y + b.h / 2 + 1) === 'hazard' || this.map.typeAtPoint(b.x, b.y + b.h / 2 - 2) === 'hazard') this.hurt();
    }
    this.cam.follow(b.x + this.player.facing * 40, b.y, dt);
  }

  private hurt(fell = false): void {
    if (this.hurtFor > 0 && !fell) return;
    this.lives--;
    this.hurtFor = 1.2;
    if (this.lives <= 0) { this.setStatus('gameover'); return; }
    const b = this.player.body;
    b.x = this.respawn.x; b.y = this.respawn.y; b.vx = 0; b.vy = 0;
  }

  // ── Draw ──────────────────────────────────────────────────────────────────────────────────────────
  private render(): void {
    const ctx = this.ctx;
    const w = this.canvas.width, h = this.canvas.height;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.sky.draw(ctx, this.cam.x, this.cam.y, w / this.dpr, h / this.dpr);
    this.cam.begin(ctx);
    this.map.draw(ctx, this.cam.view);
    for (const c of this.coins) {
      if (c.taken) continue;
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(c.x, c.y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2; ctx.stroke();
    }
    for (const k of this.checkpoints) {
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(k.x - 2, k.y - 28, 4, 60);
      ctx.fillStyle = k.on ? '#22c55e' : '#ef4444';
      ctx.beginPath(); ctx.moveTo(k.x + 2, k.y - 28); ctx.lineTo(k.x + 22, k.y - 20); ctx.lineTo(k.x + 2, k.y - 12); ctx.closePath(); ctx.fill();
    }
    if (this.goal) {
      ctx.fillStyle = '#e5e7eb'; ctx.fillRect(this.goal.x - 2, this.goal.y - 40, 4, 72);
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.moveTo(this.goal.x + 2, this.goal.y - 40); ctx.lineTo(this.goal.x + 30, this.goal.y - 28); ctx.lineTo(this.goal.x + 2, this.goal.y - 16); ctx.closePath(); ctx.fill();
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const eb = e.body;
      ctx.fillStyle = '#7c3aed';
      ctx.fillRect(eb.x - eb.w / 2, eb.y - eb.h / 2, eb.w, eb.h);
      ctx.fillStyle = 'white';
      ctx.fillRect(eb.x - 8 + e.dir * 3, eb.y - 6, 5, 5); ctx.fillRect(eb.x + 3 + e.dir * 3, eb.y - 6, 5, 5);
    }
    const b = this.player.body;
    if (!(this.hurtFor > 0 && Math.floor(this.hurtFor * 10) % 2 === 0)) {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
      ctx.fillStyle = 'white';
      ctx.fillRect(b.x - 7 + this.player.facing * 3, b.y - 9, 5, 5); ctx.fillRect(b.x + 2 + this.player.facing * 3, b.y - 9, 5, 5);
    }
    this.cam.end(ctx);
    // HUD
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText('Score ' + state.score, 14, 28);
    ctx.fillText('Level ' + (this.level + 1) + '/' + this.levels.length, 130, 28);
    ctx.fillText('Lives ' + Math.max(0, this.lives), 240, 28);
  }

  private dpr = 1;
  private cssW = 800;
  private cssH = 450;
  private resize(): void {
    const rect = this.root.getBoundingClientRect();
    const cssW = Math.max(320, Math.floor(rect.width || window.innerWidth));
    const cssH = Math.max(240, Math.floor(rect.height || window.innerHeight));
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(cssW * this.dpr);
    this.canvas.height = Math.floor(cssH * this.dpr);
    if (this.cam) { this.cam.width = cssW; this.cam.height = cssH; }
  }

  // ── Read-only state for the genre playtest ────────────────────────────────────────────────────────
  private installHook(): void {
    const game = this;
    const hook = {
      state: () => ({
        status: state.status, score: state.score, level: game.level + 1, health: null, lives: Math.max(0, game.lives),
        player: { x: game.player.body.x, y: game.player.body.y, z: 0 },
        vehicle: null,
        actors: game.enemies.map((e) => ({ kind: 'enemy', hostile: true, alive: e.alive, position: { x: e.body.x, y: e.body.y, z: 0 }, health: e.alive ? 1 : 0, maxHealth: 1 })),
        enemies: game.enemies.filter((e) => e.alive).length,
        lap: null, wave: null, ball: null,
      }),
      report: () => { /* the starter knows its own state */ },
    };
    const w = window as unknown as { __nbGame?: unknown };
    if (!w.__nbGame) w.__nbGame = hook;
    this.cleanups.push(() => { if (w.__nbGame === hook) delete w.__nbGame; });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loop.stop();
    for (const c of this.cleanups) c();
    this.touch?.dispose?.();
    this.canvas.remove();
    this.overlay.remove();
  }
}

/** Put the platformer in a page element: mountPlatformerGame(document.getElementById('root')!). */
export function mountPlatformerGame(root: HTMLElement, options: PlatformerGameOptions = {}): PlatformerGame {
  return new PlatformerGame(root, options);
}
`

/** The starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generatePlatformerStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [PLATFORMER_STARTER_PATH]: PLATFORMER_STARTER }, dependencies: [], instructions: '' };
}
