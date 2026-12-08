/**
 * 🧩 THE PUZZLE PACK (game-maker plan P3, E5 #4).
 *
 * Ready, playable 2D canvas games written by generate_game_runtime for a puzzle / snake / arcade request: sudoku (a
 * puzzle with exactly one solution, three difficulties), 2048, Tetris (guideline rules: 7-bag, SRS rotation with wall
 * kicks, hold, ghost), snake, flappy and breakout. Every game stands on puzzleBase.ts (a canvas sized to its box, the
 * runtime's fixed-step loop and input, start / pause / game over / won screens with a big "Play again", keyboard +
 * swipe + tap controls, the read-only window.__nbGame hook). Built ON the runtime — never a second loop or input.
 *
 * Each game is source text for the user's project. Plain TypeScript inside a template string (no backticks, no
 * dollar-brace).
 */

export const PUZZLE_DIR = 'src/game/puzzle';

export type PuzzleStarterId = 'sudoku' | '2048' | 'tetris' | 'snake' | 'flappy' | 'breakout';

export const PUZZLE_BASE_PATH = 'src/game/puzzle/puzzleBase.ts';

export const PUZZLE_BASE = String.raw`// 🧩 THE PUZZLE PACK — shared stage (game-maker plan P3, E5 #4). The base every puzzle-pack game stands on: a canvas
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

export const SNAKE_STARTER_PATH = 'src/game/puzzle/snake.ts';

export const SNAKE_STARTER = String.raw`// 🐍 SNAKE — a ready snake game of the puzzle pack. Arrows / WASD / swipe to turn; eat food to grow and score; hitting a
// wall or yourself ends the run. The snake moves one grid cell per step on a timer, so it plays the same at any frame rate.
import { PuzzleBase, seededRandom, type Dir, type PuzzleBaseOptions } from './puzzleBase';
import { state, addScore, resetRun } from '../core/state';

export interface SnakeGameOptions extends PuzzleBaseOptions {
  /** Grid cells across. Default 17. */
  cols?: number;
  /** Grid cells down. Default 21. */
  rows?: number;
  /** Seconds per step at the start. Default 0.16. */
  stepSeconds?: number;
  /** Seed for the food. Default: from the clock. */
  seed?: number;
}

interface Cell { x: number; y: number }

const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const STEP: Record<Dir, Cell> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

export class SnakeGame extends PuzzleBase {
  readonly cols: number;
  readonly rows: number;
  private readonly baseStep: number;
  private readonly rng: () => number;
  private body: Cell[] = [];
  private dir: Dir = 'right';
  private queue: Dir[] = [];
  private food: Cell = { x: 0, y: 0 };
  private timer = 0;
  // NB-10: after Play the snake waited for nothing and ran into the right wall about 1.5 s later (8 cells at 0.16 s), before a
  // new player had touched a key. It now waits where it is until the first turn (an arrow / WASD, or a swipe), like the
  // classic snake. Play again waits again.
  private waitingForTurn = true;

  constructor(root: HTMLElement, options: SnakeGameOptions = {}) {
    super(root, { hint: 'Arrows, WASD or swipe to turn. Eat the red food. Do not hit the wall or yourself.', background: '#0b1220', ...options }, 'Snake');
    this.cols = Math.max(8, Math.floor(options.cols ?? 17));
    this.rows = Math.max(8, Math.floor(options.rows ?? 21));
    this.baseStep = Math.max(0.05, options.stepSeconds ?? 0.16);
    this.rng = seededRandom(options.seed ?? (Date.now() & 0xffffffff));
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  protected reset(): void {
    resetRun();
    const cy = Math.floor(this.rows / 2), cx = Math.floor(this.cols / 2);
    this.body = [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }];
    this.dir = 'right';
    this.queue = [];
    this.timer = 0;
    this.waitingForTurn = true;
    this.placeFood();
  }

  private placeFood(): void {
    const free: Cell[] = [];
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) if (!this.body.some((c) => c.x === x && c.y === y)) free.push({ x, y });
    this.food = free.length ? free[Math.floor(this.rng() * free.length)] : { x: -1, y: -1 };
  }

  private turn(d: Dir): void {
    const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
    if (d === OPPOSITE[last]) return;
    // The first arrow / swipe starts the snake, even when it points the way the snake already faces.
    this.waitingForTurn = false;
    if (d === last) return;
    if (this.queue.length < 2) this.queue.push(d);
  }

  protected onSwipe(d: Dir): void { this.turn(d); }

  protected update(dt: number): void {
    const k = this.directionPressed();
    if (k) this.turn(k);
    if (this.waitingForTurn) return;
    this.timer += dt;
    // Each food eaten speeds the snake a little, down to a floor.
    const step = Math.max(0.07, this.baseStep - state.score * 0.004);
    while (this.timer >= step) {
      this.timer -= step;
      if (!this.stepOnce()) return;
    }
  }

  /** One grid step. Returns false when the run ended. */
  private stepOnce(): boolean {
    if (this.queue.length) this.dir = this.queue.shift() as Dir;
    const s = STEP[this.dir];
    const head = { x: this.body[0].x + s.x, y: this.body[0].y + s.y };
    const eats = head.x === this.food.x && head.y === this.food.y;
    // The tail moves away this step unless the snake grows, so the tail cell is not a hit.
    const hitBody = this.body.some((c, i) => c.x === head.x && c.y === head.y && (eats || i < this.body.length - 1));
    if (head.x < 0 || head.y < 0 || head.x >= this.cols || head.y >= this.rows || hitBody) {
      this.setStatus('gameover');
      return false;
    }
    this.body.unshift(head);
    if (eats) { addScore(1); this.placeFood(); } else this.body.pop();
    return true;
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW, H = this.cssH;
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, W, H);
    const top = 44;
    const cell = Math.floor(Math.min((W - 16) / this.cols, (H - top - 16) / this.rows));
    const ox = Math.floor((W - cell * this.cols) / 2), oy = Math.floor(top + (H - top - cell * this.rows) / 2);
    ctx.fillStyle = '#111c31';
    ctx.fillRect(ox, oy, cell * this.cols, cell * this.rows);
    ctx.strokeStyle = '#1e2c47';
    ctx.lineWidth = 1;
    for (let x = 0; x <= this.cols; x++) { ctx.beginPath(); ctx.moveTo(ox + x * cell, oy); ctx.lineTo(ox + x * cell, oy + this.rows * cell); ctx.stroke(); }
    for (let y = 0; y <= this.rows; y++) { ctx.beginPath(); ctx.moveTo(ox, oy + y * cell); ctx.lineTo(ox + this.cols * cell, oy + y * cell); ctx.stroke(); }
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(ox + (this.food.x + 0.5) * cell, oy + (this.food.y + 0.5) * cell, cell * 0.36, 0, Math.PI * 2);
    ctx.fill();
    this.body.forEach((c, i) => {
      ctx.fillStyle = i === 0 ? '#86efac' : '#22c55e';
      const p = Math.max(1, cell * 0.08);
      ctx.fillRect(ox + c.x * cell + p, oy + c.y * cell + p, cell - 2 * p, cell - 2 * p);
    });
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Score ' + state.score, W / 2, 24);
    if (this.waitingForTurn && state.status === 'playing') {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.fillText('Press an arrow or swipe to start · शुरू करने के लिए तीर दबाएँ', W / 2, oy + this.rows * cell + 12 > H - 10 ? H - 10 : oy + this.rows * cell + 12);
    }
  }

  protected hookExtras(): Record<string, unknown> {
    return { snake: { length: this.body.length, head: this.body[0], food: this.food, dir: this.dir } };
  }
}

export function mountSnakeGame(root: HTMLElement, options: SnakeGameOptions = {}): SnakeGame {
  return new SnakeGame(root, options);
}
`;

export const GAME_2048_STARTER_PATH = 'src/game/puzzle/g2048.ts';

export const GAME_2048_STARTER = String.raw`// 🔢 2048 — a ready 2048 game of the puzzle pack. Arrows / WASD / swipe slide every tile; two equal tiles merge into
// their sum and score it. A new 2 (or 4) appears after every move that changed the board. Reach 2048 to win (keep
// playing), no move left = game over.
import { PuzzleBase, seededRandom, type Dir, type PuzzleBaseOptions } from './puzzleBase';
import { state, addScore, resetRun } from '../core/state';

export interface Game2048Options extends PuzzleBaseOptions {
  /** Grid size. Default 4. */
  size?: number;
  /** Tile value that wins. Default 2048. */
  target?: number;
  seed?: number;
}

/** Slide one line toward its start, merging equal neighbours once each. Returns the new line and the points made. */
export function slideLine(line: number[]): { line: number[]; gained: number } {
  const vals = line.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < vals.length; i++) {
    if (i + 1 < vals.length && vals[i] === vals[i + 1]) { const m = vals[i] * 2; out.push(m); gained += m; i++; } else out.push(vals[i]);
  }
  while (out.length < line.length) out.push(0);
  return { line: out, gained };
}

const COLORS: Record<number, [string, string]> = {
  2: ['#eee4da', '#776e65'], 4: ['#ede0c8', '#776e65'], 8: ['#f2b179', '#f9f6f2'], 16: ['#f59563', '#f9f6f2'],
  32: ['#f67c5f', '#f9f6f2'], 64: ['#f65e3b', '#f9f6f2'], 128: ['#edcf72', '#f9f6f2'], 256: ['#edcc61', '#f9f6f2'],
  512: ['#edc850', '#f9f6f2'], 1024: ['#edc53f', '#f9f6f2'], 2048: ['#edc22e', '#f9f6f2'],
};

export class Game2048 extends PuzzleBase {
  readonly size: number;
  private readonly target: number;
  private readonly rng: () => number;
  private board: number[][] = [];
  private won = false;

  constructor(root: HTMLElement, options: Game2048Options = {}) {
    super(root, { hint: 'Arrows, WASD or swipe to slide the tiles. Two equal tiles join. Reach 2048!', background: '#faf8ef', ...options }, '2048');
    this.size = Math.max(3, Math.min(6, Math.floor(options.size ?? 4)));
    this.target = Math.max(8, options.target ?? 2048);
    this.rng = seededRandom(options.seed ?? (Date.now() & 0xffffffff));
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  protected reset(): void {
    resetRun();
    this.board = Array.from({ length: this.size }, () => new Array<number>(this.size).fill(0));
    this.won = false;
    this.spawn();
    this.spawn();
  }

  private spawn(): void {
    const free: Array<[number, number]> = [];
    this.board.forEach((row, r) => row.forEach((v, c) => { if (v === 0) free.push([r, c]); }));
    if (!free.length) return;
    const [r, c] = free[Math.floor(this.rng() * free.length)];
    this.board[r][c] = this.rng() < 0.9 ? 2 : 4;
  }

  /** Read a line in the move's direction, as a list from the edge it slides toward. */
  private readLine(d: Dir, i: number): number[] {
    const n = this.size, out: number[] = [];
    for (let k = 0; k < n; k++) {
      if (d === 'left') out.push(this.board[i][k]);
      else if (d === 'right') out.push(this.board[i][n - 1 - k]);
      else if (d === 'up') out.push(this.board[k][i]);
      else out.push(this.board[n - 1 - k][i]);
    }
    return out;
  }

  private writeLine(d: Dir, i: number, line: number[]): void {
    const n = this.size;
    for (let k = 0; k < n; k++) {
      if (d === 'left') this.board[i][k] = line[k];
      else if (d === 'right') this.board[i][n - 1 - k] = line[k];
      else if (d === 'up') this.board[k][i] = line[k];
      else this.board[n - 1 - k][i] = line[k];
    }
  }

  move(d: Dir): boolean {
    if (this.status !== 'playing') return false;
    let changed = false, gained = 0;
    for (let i = 0; i < this.size; i++) {
      const before = this.readLine(d, i);
      const r = slideLine(before);
      if (r.line.some((v, k) => v !== before[k])) changed = true;
      gained += r.gained;
      this.writeLine(d, i, r.line);
    }
    if (!changed) return false;
    if (gained) addScore(gained);
    this.spawn();
    if (!this.won && this.board.some((row) => row.some((v) => v >= this.target))) { this.won = true; this.setStatus('won'); return true; }
    if (!this.hasMove()) this.setStatus('gameover');
    return true;
  }

  private hasMove(): boolean {
    for (let r = 0; r < this.size; r++) for (let c = 0; c < this.size; c++) {
      const v = this.board[r][c];
      if (v === 0) return true;
      if (c + 1 < this.size && this.board[r][c + 1] === v) return true;
      if (r + 1 < this.size && this.board[r + 1][c] === v) return true;
    }
    return false;
  }

  protected onSwipe(d: Dir): void { this.move(d); }

  protected update(_dt: number): void {
    const k = this.directionPressed();
    if (k) this.move(k);
  }

  protected wonText(): string { return 'You made ' + this.target + '!'; }
  protected overText(): string { return 'No moves left'; }

  private grid(): { cell: number; ox: number; oy: number; gap: number } {
    const W = this.cssW, H = this.cssH, top = 56;
    const side = Math.floor(Math.min(W - 24, H - top - 24));
    const gap = Math.max(4, Math.floor(side * 0.025));
    const cell = Math.floor((side - gap * (this.size + 1)) / this.size);
    const total = cell * this.size + gap * (this.size + 1);
    return { cell, gap, ox: Math.floor((W - total) / 2), oy: Math.floor(top + (H - top - total) / 2) };
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW, H = this.cssH;
    ctx.fillStyle = '#faf8ef';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#776e65';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Score ' + state.score, W / 2, 30);
    const g = this.grid();
    const total = g.cell * this.size + g.gap * (this.size + 1);
    ctx.fillStyle = '#bbada0';
    ctx.beginPath();
    ctx.roundRect(g.ox, g.oy, total, total, 8);
    ctx.fill();
    for (let r = 0; r < this.size; r++) for (let c = 0; c < this.size; c++) {
      const x = g.ox + g.gap + c * (g.cell + g.gap), y = g.oy + g.gap + r * (g.cell + g.gap);
      const v = this.board[r][c];
      const [bg, fg] = v ? (COLORS[v] ?? ['#3c3a32', '#f9f6f2']) : ['#cdc1b4', '#cdc1b4'];
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x, y, g.cell, g.cell, 5);
      ctx.fill();
      if (v) {
        ctx.fillStyle = fg;
        const digits = String(v).length;
        ctx.font = '700 ' + Math.floor(g.cell * (digits <= 2 ? 0.5 : digits === 3 ? 0.4 : 0.32)) + 'px system-ui, sans-serif';
        ctx.fillText(String(v), x + g.cell / 2, y + g.cell / 2);
      }
    }
  }

  protected hookExtras(): Record<string, unknown> {
    return { board: this.board.map((r) => r.slice()) };
  }
}

export function mountGame2048(root: HTMLElement, options: Game2048Options = {}): Game2048 {
  return new Game2048(root, options);
}
`;

export const SUDOKU_STARTER_PATH = 'src/game/puzzle/sudoku.ts';

export const SUDOKU_STARTER = String.raw`// 🔲 SUDOKU — a ready sudoku game of the puzzle pack. A puzzle with exactly ONE solution is made for the chosen
// difficulty (filled grid, then cells removed while the solution stays unique). Tap a cell, then a number (or press
// 1-9); a wrong number is shown in red and counted as a mistake. Fill the grid correctly to win.
import { PuzzleBase, seededRandom, type PuzzleBaseOptions } from './puzzleBase';
import { state, resetRun } from '../core/state';

export type SudokuDifficulty = 'easy' | 'medium' | 'hard';

export interface SudokuGameOptions extends PuzzleBaseOptions {
  difficulty?: SudokuDifficulty;
  /** Mistakes allowed before game over. Default 3; 0 = unlimited. */
  mistakes?: number;
  seed?: number;
}

type Grid = number[]; // 81 cells, 0 = empty

const GIVENS: Record<SudokuDifficulty, number> = { easy: 40, medium: 32, hard: 26 };

function shuffled<T>(arr: T[], rng: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function canPlace(g: Grid, i: number, v: number): boolean {
  const r = Math.floor(i / 9), c = i % 9;
  for (let k = 0; k < 9; k++) {
    if (g[r * 9 + k] === v || g[k * 9 + c] === v) return false;
  }
  const br = Math.floor(r / 3) * 3, bc = Math.floor(c / 3) * 3;
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) if (g[(br + y) * 9 + bc + x] === v) return false;
  return true;
}

/** Count solutions up to limit (2 is enough to know it is not unique). */
export function countSudokuSolutions(grid: Grid, limit = 2): number {
  const g = grid.slice();
  let count = 0;
  const solve = (): void => {
    if (count >= limit) return;
    let best = -1, bestOpts: number[] = [];
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const opts: number[] = [];
      for (let v = 1; v <= 9; v++) if (canPlace(g, i, v)) opts.push(v);
      if (opts.length === 0) return;
      if (best < 0 || opts.length < bestOpts.length) { best = i; bestOpts = opts; }
      if (opts.length === 1) break;
    }
    if (best < 0) { count++; return; }
    for (const v of bestOpts) { g[best] = v; solve(); g[best] = 0; if (count >= limit) return; }
  };
  solve();
  return count;
}

function fillGrid(rng: () => number): Grid {
  const g: Grid = new Array<number>(81).fill(0);
  const fill = (i: number): boolean => {
    if (i === 81) return true;
    for (const v of shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], rng)) {
      if (canPlace(g, i, v)) { g[i] = v; if (fill(i + 1)) return true; g[i] = 0; }
    }
    return false;
  };
  fill(0);
  return g;
}

/** A full solution and a puzzle cut from it that has exactly one solution. */
export function makeSudoku(difficulty: SudokuDifficulty = 'medium', seed = 1): { puzzle: Grid; solution: Grid } {
  const rng = seededRandom(seed);
  const solution = fillGrid(rng);
  const puzzle = solution.slice();
  let givens = 81;
  for (const i of shuffled(Array.from({ length: 81 }, (_, k) => k), rng)) {
    if (givens <= GIVENS[difficulty]) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (countSudokuSolutions(puzzle, 2) !== 1) puzzle[i] = keep; else givens--;
  }
  return { puzzle, solution };
}

export class SudokuGame extends PuzzleBase {
  private readonly difficulty: SudokuDifficulty;
  private readonly maxMistakes: number;
  private seed: number;
  private puzzle: Grid = [];
  private solution: Grid = [];
  private entries: Grid = [];
  private selected = -1;
  private mistakes = 0;
  private pad: Array<{ x: number; y: number; w: number; h: number; v: number }> = [];
  private cells: { x: number; y: number; size: number } = { x: 0, y: 0, size: 0 };

  constructor(root: HTMLElement, options: SudokuGameOptions = {}) {
    super(root, { actions: { ...Object.fromEntries(Array.from({ length: 9 }, (_, k) => ['digit' + (k + 1), ['Digit' + (k + 1), 'Numpad' + (k + 1)]])), erase: ['Backspace', 'Delete'] }, hint: 'Tap a cell, then a number. Every row, column and 3×3 box needs 1-9 once.', background: '#f8fafc', ...options }, 'Sudoku');
    this.difficulty = options.difficulty ?? 'medium';
    this.maxMistakes = Math.max(0, Math.floor(options.mistakes ?? 3));
    this.seed = options.seed ?? (Date.now() & 0xffffffff);
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  protected reset(): void {
    resetRun();
    const made = makeSudoku(this.difficulty, this.seed);
    this.seed = (this.seed + 0x9e3779b9) >>> 0; // Play again: a new puzzle
    this.puzzle = made.puzzle;
    this.solution = made.solution;
    this.entries = made.puzzle.slice();
    this.selected = -1;
    this.mistakes = 0;
  }

  private enter(v: number): void {
    if (this.status !== 'playing' || this.selected < 0 || this.puzzle[this.selected]) return;
    this.entries[this.selected] = v;
    if (v === 0) return;
    if (v !== this.solution[this.selected]) {
      this.mistakes++;
      if (this.maxMistakes > 0 && this.mistakes >= this.maxMistakes) { this.setStatus('gameover'); return; }
    }
    if (this.entries.every((x, i) => x === this.solution[i])) this.setStatus('won');
  }

  private layoutGrid(): void {
    const W = this.cssW, H = this.cssH, top = 44;
    const size = Math.floor(Math.min(W - 16, (H - top - 16) * 0.66));
    this.cells = { size, x: Math.floor((W - size) / 2), y: top + 8 };
    // Two rows of number buttons (1-5, 6-9 + erase) so each is big enough for a thumb.
    const cols = 5, rows = 2, gap = 6;
    const bw = Math.min((W - 16 - gap * (cols - 1)) / cols, 84);
    const py = this.cells.y + size + 12;
    const bh = Math.max(36, Math.min(76, (H - py - 12 - gap) / rows));
    const px = (W - (bw * cols + gap * (cols - 1))) / 2;
    this.pad = Array.from({ length: 10 }, (_, k) => {
      const r = Math.floor(k / cols), c = k % cols;
      return { x: px + c * (bw + gap), y: py + r * (bh + gap), w: bw, h: bh, v: k < 9 ? k + 1 : 0 }; // 0 = erase
    });
  }

  protected onTap(x: number, y: number): void {
    this.layoutGrid();
    const c = this.cells;
    if (x >= c.x && x < c.x + c.size && y >= c.y && y < c.y + c.size) {
      const col = Math.floor((x - c.x) / (c.size / 9)), row = Math.floor((y - c.y) / (c.size / 9));
      this.selected = row * 9 + col;
      return;
    }
    for (const p of this.pad) if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) { this.enter(p.v); return; }
  }

  protected update(_dt: number): void {
    for (let v = 1; v <= 9; v++) if (this.input.wasPressed('digit' + v)) this.enter(v);
    if (this.input.wasPressed('erase')) this.enter(0);
    const d = this.directionPressed();
    if (d && this.selected >= 0) {
      const r = Math.floor(this.selected / 9), c = this.selected % 9;
      const nr = Math.max(0, Math.min(8, r + (d === 'down' ? 1 : d === 'up' ? -1 : 0)));
      const nc = Math.max(0, Math.min(8, c + (d === 'right' ? 1 : d === 'left' ? -1 : 0)));
      this.selected = nr * 9 + nc;
    } else if (d && this.selected < 0) this.selected = 40;
  }

  protected overText(): string { return 'Too many mistakes'; }
  protected wonText(): string { return 'Solved!'; }

  protected render(ctx: CanvasRenderingContext2D): void {
    this.layoutGrid();
    const W = this.cssW, H = this.cssH;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Mistakes ' + this.mistakes + (this.maxMistakes > 0 ? ' / ' + this.maxMistakes : ''), W / 2, 26);
    const c = this.cells, s = c.size / 9;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(c.x, c.y, c.size, c.size);
    const sel = this.selected;
    for (let i = 0; i < 81; i++) {
      const r = Math.floor(i / 9), col = i % 9;
      const x = c.x + col * s, y = c.y + r * s;
      if (sel >= 0) {
        const sr = Math.floor(sel / 9), sc = sel % 9;
        const sameBox = Math.floor(sr / 3) === Math.floor(r / 3) && Math.floor(sc / 3) === Math.floor(col / 3);
        if (i === sel) ctx.fillStyle = '#bfdbfe';
        else if (r === sr || col === sc || sameBox) ctx.fillStyle = '#eff6ff';
        else continue;
        ctx.fillRect(x, y, s, s);
      }
    }
    for (let k = 0; k <= 9; k++) {
      ctx.strokeStyle = k % 3 === 0 ? '#1e293b' : '#cbd5e1';
      ctx.lineWidth = k % 3 === 0 ? 2.5 : 1;
      ctx.beginPath(); ctx.moveTo(c.x + k * s, c.y); ctx.lineTo(c.x + k * s, c.y + c.size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c.x, c.y + k * s); ctx.lineTo(c.x + c.size, c.y + k * s); ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 81; i++) {
      const v = this.entries[i];
      if (!v) continue;
      const r = Math.floor(i / 9), col = i % 9;
      const given = this.puzzle[i] !== 0;
      ctx.fillStyle = given ? '#0f172a' : v === this.solution[i] ? '#2563eb' : '#dc2626';
      ctx.font = (given ? '700 ' : '500 ') + Math.floor(s * 0.56) + 'px system-ui, sans-serif';
      ctx.fillText(String(v), c.x + (col + 0.5) * s, c.y + (r + 0.5) * s + 1);
    }
    for (const p of this.pad) {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 8);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 ' + Math.floor(p.h * 0.5) + 'px system-ui, sans-serif';
      ctx.fillText(p.v ? String(p.v) : 'Erase', p.x + p.w / 2, p.y + p.h / 2 + 1);
    }
  }

  protected hookExtras(): Record<string, unknown> {
    return { sudoku: { filled: this.entries.filter(Boolean).length, mistakes: this.mistakes } };
  }
}

export function mountSudokuGame(root: HTMLElement, options: SudokuGameOptions = {}): SudokuGame {
  return new SudokuGame(root, options);
}
`;

export const TETRIS_STARTER_PATH = 'src/game/puzzle/tetris.ts';

export const TETRIS_STARTER = String.raw`// 🧱 TETRIS — a ready Tetris game of the puzzle pack with the guideline rules: 7-bag randomiser, SRS rotation with wall
// kicks, hold (once per piece), ghost piece, next-piece preview, lock delay, levels and the classic line scores.
// Left / right move, up or X rotate clockwise, Z rotate anticlockwise, down soft drop, Space hard drop, C / Shift hold.
import { PuzzleBase, seededRandom, type Dir, type PuzzleBaseOptions } from './puzzleBase';
import { state, addScore, resetRun } from '../core/state';

export interface TetrisGameOptions extends PuzzleBaseOptions {
  /** Starting level (speed). Default 1. */
  startLevel?: number;
  seed?: number;
}

type Piece = 'I' | 'J' | 'L' | 'O' | 'S' | 'T' | 'Z';
const PIECES: Piece[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
const COLS = 10, ROWS = 20, HIDDEN = 2;

// Spawn shapes in a 3×3 box (I and O in 4×4), [row, col] cells.
const SHAPES: Record<Piece, Array<[number, number]>> = {
  I: [[1, 0], [1, 1], [1, 2], [1, 3]],
  J: [[0, 0], [1, 0], [1, 1], [1, 2]],
  L: [[0, 2], [1, 0], [1, 1], [1, 2]],
  O: [[0, 1], [0, 2], [1, 1], [1, 2]],
  S: [[0, 1], [0, 2], [1, 0], [1, 1]],
  T: [[0, 1], [1, 0], [1, 1], [1, 2]],
  Z: [[0, 0], [0, 1], [1, 1], [1, 2]],
};
const COLORS: Record<Piece, string> = { I: '#22d3ee', J: '#3b82f6', L: '#f97316', O: '#facc15', S: '#22c55e', T: '#a855f7', Z: '#ef4444' };

// SRS kicks, in guideline (x right, y UP) coordinates: from rotation state → to state.
type Kick = [number, number];
const KICKS_JLSTZ: Record<string, Kick[]> = {
  '0>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '1>0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '1>2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '2>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '2>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '3>2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '3>0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const KICKS_I: Record<string, Kick[]> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

/** Rotate cells clockwise / anticlockwise inside the piece's box. */
function rotateCells(p: Piece, cells: Array<[number, number]>, cw: boolean): Array<[number, number]> {
  const n = p === 'I' ? 4 : 3;
  return cells.map(([r, c]) => (cw ? [c, n - 1 - r] : [n - 1 - c, r]) as [number, number]);
}

/** The cells of a piece in rotation state 0..3 (0 = spawn). A fresh copy every call, so a caller may move it. */
export function pieceCells(p: Piece, rot: number): Array<[number, number]> {
  let cells = SHAPES[p].map((c) => [...c] as [number, number]);
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) cells = rotateCells(p, cells, true);
  return cells;
}

/** SRS wall kicks for turning from rotation from to to (screen rows grow downward, so the y is flipped). */
export function kicksFor(p: Piece, from: number, to: number): Array<[number, number]> {
  if (p === 'O') return [[0, 0]];
  const table = p === 'I' ? KICKS_I : KICKS_JLSTZ;
  return (table[from + '>' + to] ?? [[0, 0]]).map(([x, y]) => [x, -y] as [number, number]);
}

interface Active { piece: Piece; rot: number; row: number; col: number }

export class TetrisGame extends PuzzleBase {
  private readonly startLevel: number;
  private readonly rng: () => number;
  private grid: Array<Array<Piece | null>> = [];
  private bag: Piece[] = [];
  private queue: Piece[] = [];
  private active: Active | null = null;
  private hold: Piece | null = null;
  private holdUsed = false;
  private fallTimer = 0;
  private lockTimer = 0;
  private lockResets = 0;
  private lines = 0;
  private level: number;
  private dasTimer = 0;
  private dasDir = 0;
  private arrTimer = 0;

  constructor(root: HTMLElement, options: TetrisGameOptions = {}) {
    super(root, {
      actions: { rotateCW: ['ArrowUp', 'KeyX'], rotateCCW: ['KeyZ', 'ControlLeft'], hardDrop: ['Space'], hold: ['KeyC', 'ShiftLeft'] },
      hint: 'Left / right move, up rotate, down soft drop, Space hard drop, C hold. Clear lines!',
      background: '#0b1020', ...options,
    }, 'Tetris');
    this.startLevel = Math.max(1, Math.floor(options.startLevel ?? 1));
    this.level = this.startLevel;
    this.rng = seededRandom(options.seed ?? (Date.now() & 0xffffffff));
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  protected reset(): void {
    resetRun();
    this.grid = Array.from({ length: ROWS + HIDDEN }, () => new Array<Piece | null>(COLS).fill(null));
    this.bag = [];
    this.queue = [];
    this.hold = null;
    this.holdUsed = false;
    this.lines = 0;
    this.level = this.startLevel;
    this.fallTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.spawn();
  }

  private nextFromBag(): Piece {
    if (!this.bag.length) {
      this.bag = PIECES.slice();
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
    }
    return this.bag.pop() as Piece;
  }

  private takeNext(): Piece {
    while (this.queue.length < 4) this.queue.push(this.nextFromBag());
    return this.queue.shift() as Piece;
  }

  private spawn(piece?: Piece): void {
    const p = piece ?? this.takeNext();
    while (this.queue.length < 3) this.queue.push(this.nextFromBag());
    const col = 3;
    this.active = { piece: p, rot: 0, row: p === 'I' ? -1 : 0, col };
    this.fallTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    if (this.collides(this.active)) { this.active = null; this.setStatus('gameover'); }
  }

  private cellsOf(a: Active): Array<[number, number]> {
    return pieceCells(a.piece, a.rot).map(([r, c]) => [a.row + r, a.col + c] as [number, number]);
  }

  private collides(a: Active): boolean {
    for (const [r, c] of this.cellsOf(a)) {
      if (c < 0 || c >= COLS || r >= ROWS + HIDDEN) return true;
      if (r >= 0 && this.grid[r][c]) return true;
    }
    return false;
  }

  private tryMove(dr: number, dc: number): boolean {
    if (!this.active) return false;
    const next = { ...this.active, row: this.active.row + dr, col: this.active.col + dc };
    if (this.collides(next)) return false;
    const wasGrounded = this.grounded();
    this.active = next;
    if (dc !== 0 && wasGrounded && this.lockResets < 15) { this.lockTimer = 0; this.lockResets++; }
    return true;
  }

  private grounded(): boolean {
    if (!this.active) return false;
    return this.collides({ ...this.active, row: this.active.row + 1 });
  }

  rotate(cw: boolean): boolean {
    if (!this.active || this.status !== 'playing') return false;
    const from = this.active.rot;
    const to = (from + (cw ? 1 : 3)) % 4;
    for (const [dc, dr] of kicksFor(this.active.piece, from, to)) {
      const next = { ...this.active, rot: to, row: this.active.row + dr, col: this.active.col + dc };
      if (!this.collides(next)) {
        const wasGrounded = this.grounded();
        this.active = next;
        if (wasGrounded && this.lockResets < 15) { this.lockTimer = 0; this.lockResets++; }
        return true;
      }
    }
    return false;
  }

  holdPiece(): void {
    if (!this.active || this.holdUsed || this.status !== 'playing') return;
    const cur = this.active.piece;
    const swap = this.hold;
    this.hold = cur;
    this.holdUsed = true;
    if (swap) this.spawn(swap); else this.spawn();
  }

  hardDrop(): void {
    if (!this.active || this.status !== 'playing') return;
    let n = 0;
    while (this.tryMove(1, 0)) n++;
    if (n) addScore(n * 2);
    this.lock();
  }

  private ghostRow(): number {
    if (!this.active) return 0;
    let r = this.active.row;
    while (!this.collides({ ...this.active, row: r + 1 })) r++;
    return r;
  }

  private lock(): void {
    if (!this.active) return;
    let above = false;
    for (const [r, c] of this.cellsOf(this.active)) {
      if (r < 0) { above = true; continue; }
      this.grid[r][c] = this.active.piece;
    }
    const before = this.grid.length;
    this.grid = this.grid.filter((row) => row.some((x) => !x));
    const cleared = before - this.grid.length;
    while (this.grid.length < ROWS + HIDDEN) this.grid.unshift(new Array<Piece | null>(COLS).fill(null));
    if (cleared > 0) {
      this.lines += cleared;
      addScore([0, 100, 300, 500, 800][cleared] * this.level);
      this.level = this.startLevel + Math.floor(this.lines / 10);
    }
    this.holdUsed = false;
    if (above) { this.active = null; this.setStatus('gameover'); return; }
    this.spawn();
  }

  private fallInterval(): number {
    // Guideline gravity: (0.8 - (level-1) * 0.007) ^ (level-1) seconds per row.
    const l = this.level - 1;
    return Math.max(0.02, Math.pow(0.8 - l * 0.007, l));
  }

  protected update(dt: number): void {
    if (!this.active) return;
    if (this.input.wasPressed('rotateCW')) this.rotate(true);
    if (this.input.wasPressed('rotateCCW')) this.rotate(false);
    if (this.input.wasPressed('hold')) this.holdPiece();
    if (this.input.wasPressed('hardDrop')) { this.hardDrop(); return; }
    if (!this.active) return;

    // Left / right: tap moves one, holding repeats (delayed auto shift).
    const left = this.input.isDown('left'), right = this.input.isDown('right');
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    if (this.input.wasPressed('left')) this.tryMove(0, -1);
    if (this.input.wasPressed('right')) this.tryMove(0, 1);
    if (dir !== 0 && dir === this.dasDir) {
      this.dasTimer += dt;
      if (this.dasTimer >= 0.17) {
        this.arrTimer += dt;
        while (this.arrTimer >= 0.05) { this.arrTimer -= 0.05; this.tryMove(0, dir); }
      }
    } else { this.dasDir = dir; this.dasTimer = 0; this.arrTimer = 0; }

    const soft = this.input.isDown('down');
    this.fallTimer += dt * (soft ? 20 : 1);
    const interval = this.fallInterval();
    while (this.fallTimer >= interval) {
      this.fallTimer -= interval;
      if (this.tryMove(1, 0) && soft) addScore(1);
    }
    if (this.grounded()) {
      this.lockTimer += dt;
      if (this.lockTimer >= 0.5) this.lock();
    } else this.lockTimer = 0;
  }

  protected onSwipe(d: Dir): void {
    if (d === 'left') this.tryMove(0, -1);
    else if (d === 'right') this.tryMove(0, 1);
    else if (d === 'up') this.rotate(true);
    else this.hardDrop();
  }

  protected onTap(): void { this.rotate(true); }

  private drawCell(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, alpha = 1): void {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
    ctx.fillStyle = '#ffffff33';
    ctx.fillRect(x + 1, y + 1, s - 2, Math.max(2, s * 0.18));
    ctx.globalAlpha = 1;
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW, H = this.cssH;
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, W, H);
    const side = Math.max(64, Math.min(W * 0.26, 120));
    const s = Math.floor(Math.min((W - side - 12) / COLS, (H - 16) / ROWS));
    const bw = s * COLS, bh = s * ROWS;
    const ox = Math.floor((W - bw - side) / 2), oy = Math.floor((H - bh) / 2);
    ctx.fillStyle = '#111a30';
    ctx.fillRect(ox, oy, bw, bh);
    ctx.strokeStyle = '#1c2845';
    for (let c = 0; c <= COLS; c++) { ctx.beginPath(); ctx.moveTo(ox + c * s, oy); ctx.lineTo(ox + c * s, oy + bh); ctx.stroke(); }
    for (let r = 0; r <= ROWS; r++) { ctx.beginPath(); ctx.moveTo(ox, oy + r * s); ctx.lineTo(ox + bw, oy + r * s); ctx.stroke(); }
    for (let r = HIDDEN; r < ROWS + HIDDEN; r++) for (let c = 0; c < COLS; c++) {
      const p = this.grid[r][c];
      if (p) this.drawCell(ctx, ox + c * s, oy + (r - HIDDEN) * s, s, COLORS[p]);
    }
    if (this.active) {
      const ghost = this.ghostRow();
      for (const [r, c] of pieceCells(this.active.piece, this.active.rot)) {
        const gr = ghost + r - HIDDEN;
        if (gr >= 0) this.drawCell(ctx, ox + (this.active.col + c) * s, oy + gr * s, s, COLORS[this.active.piece], 0.22);
      }
      for (const [r, c] of this.cellsOf(this.active)) {
        const vr = r - HIDDEN;
        if (vr >= 0) this.drawCell(ctx, ox + c * s, oy + vr * s, s, COLORS[this.active.piece]);
      }
    }
    // Side panel: hold, next, score — sized from the side strip so it stays readable on a phone.
    const px = ox + bw + 8;
    const pw = Math.max(40, W - px - 6);
    const mini = Math.max(6, Math.floor(Math.min(pw / 4.4, s * 0.55)));
    const fs = Math.max(10, Math.min(16, Math.floor(pw * 0.2)));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 ' + fs + 'px system-ui, sans-serif';
    const drawMini = (p: Piece | null, x: number, y: number) => {
      if (!p) return;
      const cells = pieceCells(p, 0);
      const minC = Math.min(...cells.map((c) => c[1]));
      for (const [r, c] of cells) this.drawCell(ctx, x + (c - minC) * mini, y + r * mini, mini, COLORS[p]);
    };
    let y = oy + 4;
    ctx.fillText('HOLD', px, y);
    y += fs + 6;
    drawMini(this.hold, px, y);
    y += mini * 2 + fs;
    ctx.fillText('NEXT', px, y);
    y += fs + 6;
    for (const p of this.queue.slice(0, 3)) { drawMini(p, px, y); y += mini * 3 + 4; }
    y += fs;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Score', px, y); y += fs + 3;
    ctx.fillText(String(state.score), px, y); y += fs * 2;
    ctx.fillText('Lines', px, y); y += fs + 3;
    ctx.fillText(String(this.lines), px, y); y += fs * 2;
    ctx.fillText('Level', px, y); y += fs + 3;
    ctx.fillText(String(this.level), px, y);
  }

  protected hookExtras(): Record<string, unknown> {
    return { tetris: { lines: this.lines, level: this.level, piece: this.active?.piece ?? null } };
  }
}

export function mountTetrisGame(root: HTMLElement, options: TetrisGameOptions = {}): TetrisGame {
  return new TetrisGame(root, options);
}
`;

export const FLAPPY_STARTER_PATH = 'src/game/puzzle/flappy.ts';

export const FLAPPY_STARTER = String.raw`// 🐤 FLAPPY — a ready flappy-style game of the puzzle pack. Tap / Space / up to flap; fly through the gaps between the
// pipes; every pipe passed scores 1; touching a pipe or the ground ends the run. Physics runs on the fixed step.
import { PuzzleBase, seededRandom, type PuzzleBaseOptions } from './puzzleBase';
import { state, addScore, resetRun } from '../core/state';

export interface FlappyGameOptions extends PuzzleBaseOptions {
  seed?: number;
}

interface Pipe { x: number; gapY: number; scored: boolean }

const GRAVITY = 1500;      // px/s² in a 400×600 virtual world
const FLAP = -430;         // px/s
const SPEED = 150;         // px/s the pipes move left
const GAP = 160;           // px gap between pipes
const SPACING = 230;       // px between pipe pairs
const VW = 400, VH = 600;
const BIRD_R = 14;

export class FlappyGame extends PuzzleBase {
  private readonly rng: () => number;
  private birdY = VH / 2;
  private vy = 0;
  private pipes: Pipe[] = [];
  private flapQueued = false;
  private started = false; // the bird waits in the air until the first flap
  private groundY = VH - 60;

  constructor(root: HTMLElement, options: FlappyGameOptions = {}) {
    super(root, { hint: 'Tap, click or press Space to flap. Fly through the gaps.', background: '#70c5ce', ...options }, 'Flappy');
    this.rng = seededRandom(options.seed ?? (Date.now() & 0xffffffff));
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  protected reset(): void {
    resetRun();
    this.birdY = VH / 2;
    this.vy = 0;
    this.pipes = [];
    this.flapQueued = false;
    this.started = false;
    for (let i = 0; i < 3; i++) this.pipes.push(this.makePipe(VW * 0.75 + i * SPACING));
  }

  private makePipe(x: number): Pipe {
    const margin = 70;
    const gapY = margin + GAP / 2 + this.rng() * (this.groundY - margin * 2 - GAP);
    return { x, gapY, scored: false };
  }

  protected onTap(): void { this.flapQueued = true; }

  protected update(dt: number): void {
    // NB-10: 'attack' is Mouse0 on the window, so clicking the menu's Play button counted as a flap: the bird flew up and fell
    // to the ground about a second after Play, before the player touched anything. A click or tap on the game itself still
    // flaps through onTap (the canvas pointer-up), and Space / up still flap.
    if (this.flapQueued || this.input.wasPressed('jump') || this.input.wasPressed('up')) {
      this.flapQueued = false;
      this.started = true;
      this.vy = FLAP;
    }
    if (!this.started) return;
    this.vy += GRAVITY * dt;
    this.birdY += this.vy * dt;
    const birdX = VW * 0.28;
    for (const p of this.pipes) p.x -= SPEED * dt;
    const last = this.pipes[this.pipes.length - 1];
    if (last && last.x < VW - SPACING + 60) this.pipes.push(this.makePipe(last.x + SPACING));
    this.pipes = this.pipes.filter((p) => p.x > -80);
    for (const p of this.pipes) {
      if (!p.scored && p.x + 60 < birdX) { p.scored = true; addScore(1); }
      const inX = birdX + BIRD_R > p.x && birdX - BIRD_R < p.x + 60;
      const inGap = this.birdY - BIRD_R > p.gapY - GAP / 2 && this.birdY + BIRD_R < p.gapY + GAP / 2;
      if (inX && !inGap) { this.setStatus('gameover'); return; }
    }
    if (this.birdY + BIRD_R >= this.groundY) { this.birdY = this.groundY - BIRD_R; this.setStatus('gameover'); return; }
    if (this.birdY - BIRD_R < 0) { this.birdY = BIRD_R; this.vy = 0; }
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW, H = this.cssH;
    const scale = Math.min(W / VW, H / VH);
    ctx.fillStyle = '#70c5ce';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate((W - VW * scale) / 2, (H - VH * scale) / 2);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.rect(0, 0, VW, VH);
    ctx.clip();
    for (const p of this.pipes) {
      ctx.fillStyle = '#5fb83a';
      ctx.strokeStyle = '#3f7f24';
      ctx.lineWidth = 3;
      const topH = p.gapY - GAP / 2, botY = p.gapY + GAP / 2;
      ctx.fillRect(p.x, 0, 60, topH); ctx.strokeRect(p.x, -3, 60, topH + 3);
      ctx.fillRect(p.x, botY, 60, this.groundY - botY); ctx.strokeRect(p.x, botY, 60, this.groundY - botY + 3);
      ctx.fillRect(p.x - 4, topH - 24, 68, 24); ctx.strokeRect(p.x - 4, topH - 24, 68, 24);
      ctx.fillRect(p.x - 4, botY, 68, 24); ctx.strokeRect(p.x - 4, botY, 68, 24);
    }
    ctx.fillStyle = '#ded895';
    ctx.fillRect(0, this.groundY, VW, VH - this.groundY);
    ctx.fillStyle = '#7cc142';
    ctx.fillRect(0, this.groundY, VW, 14);
    // The bird.
    const bx = VW * 0.28;
    ctx.save();
    ctx.translate(bx, this.birdY);
    ctx.rotate(Math.max(-0.4, Math.min(1.2, this.vy / 600)));
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(0, 0, BIRD_R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(-4, 2, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.moveTo(10, -2); ctx.lineTo(20, 2); ctx.lineTo(10, 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.arc(5, -6, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#00000066';
    ctx.lineWidth = 4;
    ctx.font = '800 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.strokeText(String(state.score), VW / 2, 30);
    ctx.fillText(String(state.score), VW / 2, 30);
    ctx.restore();
  }

  protected hookExtras(): Record<string, unknown> {
    return { player: { x: VW * 0.28, y: this.birdY, z: 0 } };
  }
}

export function mountFlappyGame(root: HTMLElement, options: FlappyGameOptions = {}): FlappyGame {
  return new FlappyGame(root, options);
}
`;

export const BREAKOUT_STARTER_PATH = 'src/game/puzzle/breakout.ts';

export const BREAKOUT_STARTER = String.raw`// 🧱 BREAKOUT — a ready breakout game of the puzzle pack. Move the paddle (arrows / A D / drag / mouse) to bounce the
// ball into the bricks; every brick scores 10; the ball speeds up a little with every brick; lose the ball = lose a
// life (3 lives); clear all bricks = next level, faster; no lives left = game over.
import { PuzzleBase, type PuzzleBaseOptions } from './puzzleBase';
import { state, addScore, resetRun } from '../core/state';

export interface BreakoutGameOptions extends PuzzleBaseOptions {
  lives?: number;
}

interface Brick { x: number; y: number; w: number; h: number; alive: boolean; color: string }

const VW = 400, VH = 600;
const ROW_COLORS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7'];

export class BreakoutGame extends PuzzleBase {
  private readonly startLives: number;
  private paddleX = VW / 2;
  private ball = { x: VW / 2, y: VH - 60, vx: 0, vy: 0 };
  private ballOnPaddle = true;
  private bricks: Brick[] = [];
  private lives = 3;
  private level = 1;
  private speed = 320;
  private pointerX: number | null = null;
  private launchQueued = false;

  constructor(root: HTMLElement, options: BreakoutGameOptions = {}) {
    super(root, { hint: 'Move the paddle with arrows, A / D, or drag. Break every brick!', background: '#0b1020', ...options }, 'Breakout');
    this.startLives = Math.max(1, Math.floor(options.lives ?? 3));
    const track = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      this.pointerX = ((e.clientX - r.left) / Math.max(1, r.width)) ;
    };
    this.canvas.addEventListener('pointermove', track);
    this.canvas.addEventListener('pointerdown', track);
    this.cleanups.push(() => { this.canvas.removeEventListener('pointermove', track); this.canvas.removeEventListener('pointerdown', track); });
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  private scaleInfo(): { scale: number; ox: number; oy: number } {
    const scale = Math.min(this.cssW / VW, this.cssH / VH);
    return { scale, ox: (this.cssW - VW * scale) / 2, oy: (this.cssH - VH * scale) / 2 };
  }

  protected reset(): void {
    resetRun();
    this.lives = this.startLives;
    this.level = 1;
    this.buildLevel();
    this.resetBall();
  }

  private buildLevel(): void {
    this.bricks = [];
    const cols = 8, rows = 6, gap = 4, top = 60, margin = 12;
    const w = (VW - margin * 2 - gap * (cols - 1)) / cols, h = 18;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      this.bricks.push({ x: margin + c * (w + gap), y: top + r * (h + gap), w, h, alive: true, color: ROW_COLORS[r % ROW_COLORS.length] });
    }
    this.speed = 320 + (this.level - 1) * 40;
  }

  private resetBall(): void {
    this.ballOnPaddle = true;
    this.ball = { x: this.paddleX, y: VH - 40 - 8, vx: 0, vy: 0 };
  }

  private launch(): void {
    if (!this.ballOnPaddle) return;
    this.ballOnPaddle = false;
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 0.6;
    this.ball.vx = Math.cos(a) * this.speed;
    this.ball.vy = Math.sin(a) * this.speed;
  }

  protected onTap(): void { this.launchQueued = true; }

  protected update(dt: number): void {
    // Paddle: keys move it, a pointer / finger puts it under the pointer.
    const paddleW = 76, paddleY = VH - 32;
    let dir = 0;
    if (this.input.isDown('left')) dir -= 1;
    if (this.input.isDown('right')) dir += 1;
    if (dir !== 0) { this.paddleX += dir * 520 * dt; this.pointerX = null; }
    if (this.pointerX !== null) {
      const s = this.scaleInfo();
      this.paddleX = (this.pointerX * this.cssW - s.ox) / s.scale;
    }
    this.paddleX = Math.max(paddleW / 2, Math.min(VW - paddleW / 2, this.paddleX));

    if (this.launchQueued || this.input.wasPressed('jump') || this.input.wasPressed('up')) { this.launchQueued = false; this.launch(); }
    if (this.ballOnPaddle) { this.ball.x = this.paddleX; this.ball.y = paddleY - 8; return; }

    const b = this.ball, R = 7;
    // Move in small steps so a fast ball never tunnels through a brick.
    const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / (R * 0.8)));
    const sdt = dt / steps;
    for (let i = 0; i < steps; i++) {
      b.x += b.vx * sdt;
      b.y += b.vy * sdt;
      if (b.x - R < 0) { b.x = R; b.vx = Math.abs(b.vx); }
      if (b.x + R > VW) { b.x = VW - R; b.vx = -Math.abs(b.vx); }
      if (b.y - R < 0) { b.y = R; b.vy = Math.abs(b.vy); }
      // Paddle
      if (b.vy > 0 && b.y + R >= paddleY && b.y + R <= paddleY + 14 && Math.abs(b.x - this.paddleX) <= paddleW / 2 + R) {
        const hit = Math.max(-1, Math.min(1, (b.x - this.paddleX) / (paddleW / 2)));
        const angle = -Math.PI / 2 + hit * (Math.PI / 3);
        const sp = Math.hypot(b.vx, b.vy);
        b.vx = Math.cos(angle) * sp;
        b.vy = Math.sin(angle) * sp;
        b.y = paddleY - R;
      }
      // Bricks
      for (const br of this.bricks) {
        if (!br.alive) continue;
        const nx = Math.max(br.x, Math.min(b.x, br.x + br.w)), ny = Math.max(br.y, Math.min(b.y, br.y + br.h));
        const dx = b.x - nx, dy = b.y - ny;
        if (dx * dx + dy * dy > R * R) continue;
        br.alive = false;
        addScore(10);
        const overlapX = R - Math.abs(dx), overlapY = R - Math.abs(dy);
        if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) b.vy = -b.vy;
        else if (overlapX < overlapY) b.vx = dx < 0 || (dx === 0 && b.x < br.x + br.w / 2) ? -Math.abs(b.vx) : Math.abs(b.vx);
        else b.vy = dy < 0 || (dy === 0 && b.y < br.y + br.h / 2) ? -Math.abs(b.vy) : Math.abs(b.vy);
        const sp = Math.hypot(b.vx, b.vy) * 1.015;
        const k = sp / Math.hypot(b.vx, b.vy);
        b.vx *= k; b.vy *= k;
        break;
      }
      if (b.y - R > VH) {
        this.lives--;
        if (this.lives <= 0) { this.setStatus('gameover'); return; }
        this.resetBall();
        return;
      }
    }
    if (this.bricks.every((br) => !br.alive)) {
      this.level++;
      state.level = this.level;
      this.buildLevel();
      this.resetBall();
    }
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW, H = this.cssH;
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, W, H);
    const s = this.scaleInfo();
    ctx.save();
    ctx.translate(s.ox, s.oy);
    ctx.scale(s.scale, s.scale);
    ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.clip();
    for (const br of this.bricks) {
      if (!br.alive) continue;
      ctx.fillStyle = br.color;
      ctx.beginPath(); ctx.roundRect(br.x, br.y, br.w, br.h, 3); ctx.fill();
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.roundRect(this.paddleX - 38, VH - 32, 76, 12, 6); ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(this.ball.x, this.ball.y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('Score ' + state.score, 12, 28);
    ctx.textAlign = 'right';
    ctx.fillText('Lives ' + this.lives + '   Level ' + this.level, VW - 12, 28);
    if (this.ballOnPaddle && this.status === 'playing') {
      ctx.textAlign = 'center';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.fillText('Tap or press Space to launch', VW / 2, VH / 2 + 60);
    }
    ctx.restore();
  }

  protected hookExtras(): Record<string, unknown> {
    return { player: { x: this.paddleX, y: VH - 32, z: 0 }, ball: { x: this.ball.x, y: this.ball.y, z: 0 }, lives: this.lives };
  }
}

export function mountBreakoutGame(root: HTMLElement, options: BreakoutGameOptions = {}): BreakoutGame {
  return new BreakoutGame(root, options);
}
`;

/** The file each puzzle-pack game lives in, and the function that mounts it. */
export const PUZZLE_STARTERS: Readonly<Record<PuzzleStarterId, { path: string; source: string; mount: string; label: string }>> = {
  sudoku: { path: SUDOKU_STARTER_PATH, source: SUDOKU_STARTER, mount: 'mountSudokuGame', label: 'Sudoku' },
  '2048': { path: GAME_2048_STARTER_PATH, source: GAME_2048_STARTER, mount: 'mountGame2048', label: '2048' },
  tetris: { path: TETRIS_STARTER_PATH, source: TETRIS_STARTER, mount: 'mountTetrisGame', label: 'Tetris' },
  snake: { path: SNAKE_STARTER_PATH, source: SNAKE_STARTER, mount: 'mountSnakeGame', label: 'Snake' },
  flappy: { path: FLAPPY_STARTER_PATH, source: FLAPPY_STARTER, mount: 'mountFlappyGame', label: 'Flappy' },
  breakout: { path: BREAKOUT_STARTER_PATH, source: BREAKOUT_STARTER, mount: 'mountBreakoutGame', label: 'Breakout' },
};

const isPuzzleStarterId = (id: string): id is PuzzleStarterId => Object.prototype.hasOwnProperty.call(PUZZLE_STARTERS, id);

/** The files for the named games (always with the shared stage). PURE. */
export function puzzleStarterFiles(ids: readonly PuzzleStarterId[]): Record<string, string> {
  const files: Record<string, string> = {};
  const wanted = ids.filter(isPuzzleStarterId);
  if (!wanted.length) return files;
  files[PUZZLE_BASE_PATH] = PUZZLE_BASE;
  for (const id of wanted) files[PUZZLE_STARTERS[id].path] = PUZZLE_STARTERS[id].source;
  return files;
}

/** The puzzle pack as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generatePuzzlePackStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: puzzleStarterFiles(Object.keys(PUZZLE_STARTERS) as PuzzleStarterId[]), dependencies: [], instructions: '' };
}
