/**
 * 🏃 THE 2D RUNNER STARTER (game-maker plan P3, E5 #5).
 *
 * A ready endless runner seen from the side (the dino-runner kind), written by generate_game_2d ONLY for a runner request
 * drawn flat (2D / side-scrolling / the dino runner): the runner runs by itself and speeds up, Space / up / tap to jump over
 * low blocks, down / swipe down to duck under high birds, coins to collect. Built ON the runtime's LaneRunner
 * (core/runner.ts, one lane: spawning, swept hits, coins) and a small 2D canvas stage (canvasStage.ts: loop, input,
 * start / pause / game over screens with Play again, the read-only window.__nbGame hook).
 *
 * Plain TypeScript inside a template string (no backticks, no dollar-brace).
 */

export const CANVAS_STAGE_PATH = 'src/game/runner2d/canvasStage.ts';

export const CANVAS_STAGE = String.raw`// 🎮 THE 2D CANVAS STAGE (game-maker plan P3). The base a ready 2D canvas starter stands on: a canvas
// sized to its box, the runtime's fixed-step loop and input, start / pause / game over / won screens with a big
// "Play again", keyboard + swipe controls, and the read-only window.__nbGame hook for the genre playtest. Built ON the
// runtime (core/loop.ts, core/input.ts, core/state.ts) — never a second loop or input.
import { GameLoop } from '../core/loop';
import { Input, DEFAULT_ACTIONS, type ActionMap } from '../core/input';
import { state, setStatus } from '../core/state';

export type PuzzleStatus = 'menu' | 'playing' | 'paused' | 'gameover' | 'won';
export type Dir = 'up' | 'down' | 'left' | 'right';

export interface PuzzleBaseOptions {
  title?: string;
  /** Words on the start screen under the title. */
  hint?: string;
  /** Background colour of the stage. */
  background?: string;
  /** Extra key actions of the game (added to the runtime's default keys). */
  actions?: ActionMap;
}

const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

/** Seeded random numbers (mulberry32): the same seed gives the same game, so a test can replay it. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export abstract class PuzzleBase {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly input: Input;
  readonly title: string;
  readonly hint: string;
  cssW = 1;
  cssH = 1;
  private dpr = 1;
  private loop!: GameLoop;
  private overlay: HTMLDivElement;
  private disposed = false;
  protected readonly cleanups: Array<() => void> = [];
  private pointerStart: { x: number; y: number; t: number } | null = null;
  private tapQueued = false;

  constructor(protected readonly root: HTMLElement, options: PuzzleBaseOptions = {}, fallbackTitle = 'Puzzle') {
    this.title = options.title ?? fallbackTitle;
    this.hint = options.hint ?? '';
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    this.root.style.position = this.root.style.position || 'relative';
    this.root.style.background = options.background ?? '#0f172a';
    this.root.appendChild(this.canvas);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot draw on a canvas.');
    this.ctx = ctx;
    this.input = new Input(window, { ...DEFAULT_ACTIONS, ...(options.actions ?? {}) });
    this.overlay = document.createElement('div');
    this.overlay.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;z-index:4;background:#000b;color:white;font:600 22px ' + FONT + ';text-align:center';
    this.root.appendChild(this.overlay);
    this.resize();
    const onResize = () => { this.resize(); this.layout(); };
    window.addEventListener('resize', onResize);
    this.cleanups.push(() => window.removeEventListener('resize', onResize));

    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') return; // the focused screen button handles Enter / Space itself
      if (e.code === 'Escape' || e.code === 'KeyP') { this.togglePause(); return; }
      if (state.status !== 'playing') {
        if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR') && state.status !== 'paused') {
          e.preventDefault();
          this.playAgain();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    this.cleanups.push(() => window.removeEventListener('keydown', onKey));

    const down = (e: PointerEvent) => { this.pointerStart = { x: e.clientX, y: e.clientY, t: performance.now() }; };
    const up = (e: PointerEvent) => {
      const s = this.pointerStart;
      this.pointerStart = null;
      if (!s) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      const dist = Math.hypot(dx, dy);
      const r = this.canvas.getBoundingClientRect();
      const lx = e.clientX - r.left, ly = e.clientY - r.top;
      if (dist >= 28 && performance.now() - s.t < 800) {
        const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        if (state.status === 'playing') this.onSwipe(dir);
        return;
      }
      if (state.status !== 'playing' && state.status !== 'paused') { this.playAgain(); return; }
      if (state.status === 'playing') { this.tapQueued = true; this.onTap(lx, ly); }
    };
    this.canvas.addEventListener('pointerdown', down);
    this.canvas.addEventListener('pointerup', up);
    this.cleanups.push(() => { this.canvas.removeEventListener('pointerdown', down); this.canvas.removeEventListener('pointerup', up); });
  }

  protected startLoop(): void {
    this.loop = new GameLoop((dt) => this.frame(dt), () => this.drawFrame());
    this.installHook();
    this.loop.start();
  }

  private frame(dt: number): void {
    if (state.status === 'playing') this.update(dt);
    this.input.endFrame();
    this.tapQueued = false;
  }

  private drawFrame(): void {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.render(this.ctx);
  }

  private resize(): void {
    const w = Math.max(1, this.root.clientWidth || 360);
    const h = Math.max(1, this.root.clientHeight || 640);
    this.cssW = w;
    this.cssH = h;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
  }

  /** A key or a tap that a game reads as its one action (jump / flap / drop). */
  protected tapped(...actions: string[]): boolean {
    return this.tapQueued || actions.some((a) => this.input.wasPressed(a));
  }

  protected directionPressed(): Dir | null {
    for (const d of ['up', 'down', 'left', 'right'] as Dir[]) if (this.input.wasPressed(d)) return d;
    return null;
  }

  // ── Screens ───────────────────────────────────────────────────────────────────────────────────────────
  protected setStatus(s: PuzzleStatus): void {
    setStatus(s);
    this.drawOverlay(s);
  }

  get status(): PuzzleStatus { return state.status as PuzzleStatus; }

  togglePause(): void {
    if (state.status === 'playing') this.setStatus('paused');
    else if (state.status === 'paused') this.setStatus('playing');
  }

  /** Start from the menu, or restart after game over / won. */
  playAgain(): void {
    this.reset();
    this.setStatus('playing');
  }

  private button(label: string, onClick: () => void, primary = true): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'font:700 20px ' + FONT + ';padding:12px 28px;border-radius:12px;border:0;cursor:pointer;' + (primary ? 'background:#f59e0b;color:#111' : 'background:#334155;color:#fff');
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return b;
  }

  private drawOverlay(s: PuzzleStatus): void {
    const o = this.overlay;
    o.replaceChildren();
    if (s === 'playing') { o.style.display = 'none'; o.style.pointerEvents = 'none'; return; }
    o.style.display = 'grid';
    o.style.pointerEvents = 'auto';
    const box = document.createElement('div');
    box.style.cssText = 'display:flex;flex-direction:column;gap:14px;align-items:center;padding:20px';
    const h = document.createElement('div');
    h.style.fontSize = '32px';
    if (s === 'menu') {
      h.textContent = this.title;
      box.appendChild(h);
      if (this.hint) { const p = document.createElement('div'); p.style.cssText = 'font:400 16px ' + FONT + ';opacity:.85;max-width:320px'; p.textContent = this.hint; box.appendChild(p); }
      const b = this.button('Play', () => this.playAgain());
      box.appendChild(b);
      setTimeout(() => b.focus(), 0);
    } else if (s === 'paused') {
      h.textContent = 'Paused';
      box.appendChild(h);
      box.appendChild(this.button('Resume', () => this.togglePause()));
    } else {
      h.textContent = s === 'won' ? this.wonText() : this.overText();
      box.appendChild(h);
      const sc = document.createElement('div');
      sc.style.cssText = 'font:500 18px ' + FONT;
      sc.textContent = 'Score ' + state.score + (state.highScore > 0 ? '  ·  Best ' + state.highScore : '');
      box.appendChild(sc);
      const b = this.button('Play again', () => this.playAgain());
      box.appendChild(b);
      setTimeout(() => b.focus(), 0);
    }
    o.appendChild(box);
  }

  protected overText(): string { return 'Game over'; }
  protected wonText(): string { return 'You won!'; }

  // ── Read-only state for the genre playtest ────────────────────────────────────────────────────────────
  private installHook(): void {
    const game = this;
    const hook = {
      state: () => ({
        status: state.status, score: state.score, level: state.level, health: null, lives: null,
        player: null, vehicle: null, actors: [], enemies: 0, lap: null, wave: null, ball: null,
        ...game.hookExtras(),
      }),
      report: () => { /* the starter knows its own state */ },
    };
    const w = window as unknown as { __nbGame?: unknown };
    if (!w.__nbGame) w.__nbGame = hook;
    this.cleanups.push(() => { if (w.__nbGame === hook) delete w.__nbGame; });
  }

  /** Extra read-only facts of the game (board, pieces) for the playtest. */
  protected hookExtras(): Record<string, unknown> { return {}; }

  // ── What each game fills in ───────────────────────────────────────────────────────────────────────────
  protected abstract reset(): void;
  protected abstract update(dt: number): void;
  protected abstract render(ctx: CanvasRenderingContext2D): void;
  protected layout(): void { /* a game that caches sizes overrides this */ }
  protected onSwipe(_dir: Dir): void { /* optional */ }
  protected onTap(_x: number, _y: number): void { /* optional */ }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loop?.stop();
    for (const c of this.cleanups) c();
    this.input.dispose();
    this.canvas.remove();
    this.overlay.remove();
  }
}
`;

export const RUNNER_2D_STARTER_PATH = 'src/game/runner2d/Runner2DGame.ts';

export const RUNNER_2D_STARTER = String.raw`// 🏃 THE 2D RUNNER STARTER — a ready endless runner seen from the side (the dino-runner kind): the runner runs by itself and
// speeds up, Space / up / tap to jump over low blocks and birds flying low, down / swipe down to duck under high birds, coins to
// collect. Built ON the runtime's LaneRunner (core/runner.ts, one lane: spawning, swept hits, coins) and the 2D canvas stage.
import { PuzzleBase, type Dir, type PuzzleBaseOptions } from './canvasStage';
import { LaneRunner, runnerInput } from '../core/runner';
import { addScore, resetRun } from '../core/state';

export interface Runner2DGameOptions extends PuzzleBaseOptions {
  /** Seed for the course. Default: from the clock. */
  seed?: number;
}

const VW = 800, VH = 360;           // virtual world, px
const GROUND_Y = 300;
const PX_PER_UNIT = 22;             // LaneRunner z units → px
const RUNNER_X = 120;

export class Runner2DGame extends PuzzleBase {
  private readonly run: LaneRunner;
  private duckHeld = false;
  private crashed = false;
  private flash = 0;
  private shown = 0;

  constructor(root: HTMLElement, options: Runner2DGameOptions = {}) {
    super(root, { hint: 'Space / up / tap to jump. Down / swipe down to duck. Collect coins.', background: '#f8fafc', ...options }, 'Endless Runner');
    this.run = new LaneRunner({ lanes: 1, startSpeed: 9, maxSpeed: 24, acceleration: 0.18, seed: options.seed ?? Math.floor(Math.random() * 2 ** 31), revives: 0 });
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  protected reset(): void {
    resetRun();
    this.run.reset();
    this.crashed = false;
    this.flash = 0;
    this.shown = 0;
  }

  protected onSwipe(d: Dir): void {
    if (d === 'up') this.run.jump();
    else if (d === 'down') this.run.slide();
  }

  protected onTap(): void { this.run.jump(); }

  protected update(dt: number): void {
    const c = runnerInput(this.input);
    // Holding down keeps the duck going.
    const downHeld = this.input.isDown('down');
    if (downHeld && !this.duckHeld && !this.run.sliding) this.run.slide();
    this.duckHeld = downHeld;
    const events = this.run.update(dt, { jump: c.jump });
    for (const ev of events) {
      if (ev.type === 'crash') { this.crashed = true; this.flash = 0.3; }
    }
    if (this.crashed) {
      this.flash -= dt;
      if (this.flash <= 0) this.setStatus('gameover');
    }
    const score = Math.floor(this.run.score);
    if (score > this.shown) { addScore(score - this.shown); this.shown = score; }
  }

  protected overText(): string { return 'Crashed!'; }

  private scaleInfo(): { scale: number; ox: number; oy: number } {
    const scale = Math.min(this.cssW / VW, this.cssH / VH);
    return { scale, ox: (this.cssW - VW * scale) / 2, oy: (this.cssH - VH * scale) / 2 };
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW, H = this.cssH;
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 0, W, H);
    const s = this.scaleInfo();
    ctx.save();
    ctx.translate(s.ox, s.oy);
    ctx.scale(s.scale, s.scale);
    ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.clip();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 0, VW, VH);
    // Ground and its scrolling marks.
    ctx.fillStyle = '#a3a380';
    ctx.fillRect(0, GROUND_Y, VW, VH - GROUND_Y);
    ctx.fillStyle = '#78785a';
    ctx.fillRect(0, GROUND_Y, VW, 4);
    const scroll = (this.run.distance * PX_PER_UNIT) % 60;
    ctx.fillStyle = '#8a8a66';
    for (let x = -scroll; x < VW; x += 60) ctx.fillRect(x, GROUND_Y + 18, 26, 3);

    const toX = (z: number) => RUNNER_X + (z - this.run.distance) * PX_PER_UNIT;
    // Coins
    for (const coin of this.run.pickups) {
      const x = toX(coin.z);
      if (x < -30 || x > VW + 30) continue;
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(x, GROUND_Y - 70, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 2; ctx.stroke();
    }
    // Obstacles: 'block' / 'low' on the ground (jump), 'high' in the air (duck).
    for (const ob of this.run.obstacles) {
      const x = toX(ob.z);
      if (x < -60 || x > VW + 60) continue;
      if (ob.kind === 'high') {
        ctx.fillStyle = '#7c3aed';
        ctx.beginPath(); ctx.ellipse(x, GROUND_Y - 78, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - 6, GROUND_Y - 80); ctx.lineTo(x - 26, GROUND_Y - 98); ctx.lineTo(x + 4, GROUND_Y - 84); ctx.closePath(); ctx.fill();
      } else {
        const h = ob.kind === 'low' ? 26 : 44;
        ctx.fillStyle = '#15803d';
        ctx.fillRect(x - 12, GROUND_Y - h, 24, h);
        ctx.fillStyle = '#166534';
        ctx.fillRect(x - 18, GROUND_Y - h + 8, 8, 14);
        ctx.fillRect(x + 10, GROUND_Y - h + 4, 8, 18);
      }
    }
    // The runner.
    const sliding = this.run.sliding;
    const h = sliding ? 26 : 52, w = sliding ? 60 : 34;
    const y = GROUND_Y - this.run.y * 40 - h;
    ctx.fillStyle = this.crashed ? '#dc2626' : '#334155';
    ctx.beginPath(); ctx.roundRect(RUNNER_X - w / 2, y, w, h, 6); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(RUNNER_X + (sliding ? 20 : 8), y + (sliding ? 10 : 14), 4, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('Score ' + Math.floor(this.run.score) + '   Coins ' + this.run.coins, VW - 16, 14);
    ctx.restore();
  }

  protected hookExtras(): Record<string, unknown> {
    return { player: { x: RUNNER_X, y: GROUND_Y - this.run.y * 40, z: 0 }, distance: Math.floor(this.run.distance), coins: this.run.coins };
  }
}

export function mountRunner2DGame(root: HTMLElement, options: Runner2DGameOptions = {}): Runner2DGame {
  return new Runner2DGame(root, options);
}
`;

/** The 2D runner starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateRunner2DStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [CANVAS_STAGE_PATH]: CANVAS_STAGE, [RUNNER_2D_STARTER_PATH]: RUNNER_2D_STARTER }, dependencies: [], instructions: '' };
}
