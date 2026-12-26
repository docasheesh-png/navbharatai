/**
 * 🎲 THE CUSTOM STARTER — a ready game for a request that matches no named starter.
 *
 * The blueprint (src/game/custom/blueprint.ts) is compiled from the user's words. Modes: a top-down arena
 * (collect, avoid, optional shooting), rock-paper-scissors, memory cards, hangman, paddle / pong, tennis or
 * badminton rally, and golf. Keyboard, tap and drag. Start / pause / win / lose / Play again.
 *
 * Plain TypeScript inside a template string (no backticks, no dollar-brace).
 */

import { blueprintFileText, compileGameBlueprint } from './GameBlueprint';

export const CUSTOM_STARTER_PATH = 'src/game/custom/CustomGame.ts';

export const CUSTOM_STARTER = String.raw`// THE CUSTOM STARTER — plays the blueprint NavBharatAI wrote from the user's request.
import { PuzzleBase, seededRandom, type PuzzleBaseOptions } from '../runner2d/canvasStage';
import { GAME_BLUEPRINT, type GameBlueprint } from './blueprint';
import { addScore, resetRun, state } from '../core/state';

export interface CustomGameOptions extends PuzzleBaseOptions {
  blueprint?: GameBlueprint;
  seed?: number;
}

interface Body { x: number; y: number; vx: number; vy: number; r: number }
interface Card { id: number; face: number; open: boolean; done: boolean }

const VW = 900, VH = 520;
const WORDS = ['INDIA', 'GAME', 'TIGER', 'RIVER', 'MANGO', 'CRICKET', 'MONSOON', 'TEMPLE'];

export class CustomGame extends PuzzleBase {
  private readonly bp: GameBlueprint;
  private readonly rng: () => number;
  private player: Body = { x: 120, y: 260, vx: 0, vy: 0, r: 16 };
  private foes: Body[] = [];
  private gems: Body[] = [];
  private shots: Body[] = [];
  private lives = 3;
  private inv = 0;
  private ball: Body = { x: 450, y: 260, vx: 220, vy: 140, r: 10 };
  private padY = 220;
  private foePadY = 220;
  private rallyYou = 0;
  private rallyFoe = 0;
  private rpsYou = 0;
  private rpsFoe = 0;
  private rpsLast = '';
  private cards: Card[] = [];
  private pick: number[] = [];
  private lock = 0;
  private word = 'INDIA';
  private guessed = new Set<string>();
  private misses = 0;
  private hole = { x: 760, y: 160, r: 18 };
  private golfBall: Body = { x: 120, y: 400, vx: 0, vy: 0, r: 10 };
  private strokes = 0;
  private holeN = 1;
  private aim: { x: number; y: number } | null = null;
  private drag: { x: number; y: number } | null = null;

  constructor(root: HTMLElement, options: CustomGameOptions = {}) {
    const bp = options.blueprint ?? GAME_BLUEPRINT;
    super(root, { hint: hintFor(bp), background: bp.background, title: bp.title, ...options }, bp.title);
    this.bp = bp;
    this.rng = seededRandom(options.seed ?? 7);
    this.canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    this.canvas.addEventListener('pointerup', (e) => this.onUp(e));
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  protected reset(): void {
    resetRun();
    this.lives = this.bp.lives;
    this.inv = 0;
    this.player = { x: 120, y: 260, vx: 0, vy: 0, r: 16 };
    this.foes = []; this.gems = []; this.shots = [];
    this.ball = { x: 450, y: 260, vx: 240, vy: 150, r: 10 };
    this.padY = 220; this.foePadY = 220; this.rallyYou = 0; this.rallyFoe = 0;
    this.rpsYou = 0; this.rpsFoe = 0; this.rpsLast = '';
    this.cards = []; this.pick = []; this.lock = 0;
    this.word = WORDS[Math.floor(this.rng() * WORDS.length)];
    this.guessed = new Set(); this.misses = 0;
    this.holeN = 1; this.strokes = 0; this.aim = null; this.drag = null;
    this.golfBall = { x: 120, y: 400, vx: 0, vy: 0, r: 10 };
    this.hole = { x: 760, y: 160, r: 18 };
    if (this.bp.mode === 'arena') this.spawnArena();
    if (this.bp.mode === 'memory') this.dealMemory();
  }

  private spawnArena(): void {
    for (let i = 0; i < 6; i++) this.gems.push({ x: 80 + this.rng() * 740, y: 80 + this.rng() * 360, vx: 0, vy: 0, r: 10 });
    for (let i = 0; i < 4; i++) this.foes.push({ x: 500 + this.rng() * 300, y: 80 + this.rng() * 360, vx: 0, vy: 0, r: 14 });
  }

  private dealMemory(): void {
    const faces = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8];
    for (let i = faces.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); const t = faces[i]; faces[i] = faces[j]; faces[j] = t; }
    this.cards = faces.map((face, id) => ({ id, face, open: false, done: false }));
  }

  private world(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const scale = Math.min(this.cssW / VW, this.cssH / VH);
    const ox = (this.cssW - VW * scale) / 2, oy = (this.cssH - VH * scale) / 2;
    return { x: ((e.clientX - r.left) / r.width * this.cssW - ox) / scale, y: ((e.clientY - r.top) / r.height * this.cssH - oy) / scale };
  }

  private onDown(e: PointerEvent): void {
    if (state.status !== 'playing') return;
    const p = this.world(e);
    this.drag = p;
    if (this.bp.mode === 'golf') this.aim = p;
  }

  private onUp(e: PointerEvent): void {
    if (state.status !== 'playing') { this.drag = null; return; }
    const p = this.world(e);
    const mode = this.bp.mode;
    if (mode === 'rps') this.playRps(p);
    else if (mode === 'memory') this.playMemory(p);
    else if (mode === 'hangman') this.playHangman(p);
    else if (mode === 'golf' && this.aim) {
      const dx = this.golfBall.x - p.x, dy = this.golfBall.y - p.y;
      const pow = Math.min(520, Math.hypot(dx, dy) * 3);
      const n = Math.hypot(dx, dy) || 1;
      this.golfBall.vx = dx / n * pow; this.golfBall.vy = dy / n * pow;
      this.strokes++; this.aim = null;
    }
    this.drag = null;
  }

  private playRps(p: { x: number; y: number }): void {
    if (p.y < 340) return;
    const choice = p.x < 300 ? 0 : p.x < 600 ? 1 : 2;
    const cpu = Math.floor(this.rng() * 3);
    const names = ['Rock', 'Paper', 'Scissors'];
    let result = 'Draw';
    if (choice !== cpu) {
      const win = (choice === 0 && cpu === 2) || (choice === 1 && cpu === 0) || (choice === 2 && cpu === 1);
      if (win) { this.rpsYou++; addScore(100); result = 'You win'; }
      else { this.rpsFoe++; result = 'You lose'; }
    }
    this.rpsLast = names[choice] + ' vs ' + names[cpu] + ' — ' + result;
    if (this.rpsYou >= this.bp.winScore) this.setStatus('won');
    if (this.rpsFoe >= this.bp.winScore) this.setStatus('gameover');
  }

  private playMemory(p: { x: number; y: number }): void {
    if (this.lock > 0) return;
    const col = Math.floor((p.x - 170) / 140), row = Math.floor((p.y - 80) / 100);
    if (col < 0 || col > 3 || row < 0 || row > 3) return;
    const i = row * 4 + col;
    const c = this.cards[i];
    if (!c || c.open || c.done) return;
    c.open = true; this.pick.push(i);
    if (this.pick.length === 2) {
      const a = this.cards[this.pick[0]], b = this.cards[this.pick[1]];
      if (a.face === b.face) { a.done = b.done = true; addScore(50); this.pick = []; if (this.cards.every((x) => x.done)) this.setStatus('won'); }
      else this.lock = 0.7;
    }
  }

  private playHangman(p: { x: number; y: number }): void {
    if (p.y < 300) return;
    const i = Math.floor((p.x - 40) / 32);
    const letter = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i];
    if (!letter || this.guessed.has(letter)) return;
    this.guessed.add(letter);
    if (!this.word.includes(letter)) this.misses++;
    if (this.word.split('').every((ch) => this.guessed.has(ch))) { addScore(200); this.setStatus('won'); }
    if (this.misses >= 6) this.setStatus('gameover');
  }

  protected update(dt: number): void {
    try {
      if (this.lock > 0) {
        this.lock -= dt;
        if (this.lock <= 0) { for (const i of this.pick) this.cards[i].open = false; this.pick = []; }
      }
      const mode = this.bp.mode;
      if (mode === 'arena') this.stepArena(dt);
      else if (mode === 'paddle' || mode === 'rally') this.stepPaddle(dt);
      else if (mode === 'golf') this.stepGolf(dt);
    } catch {
      this.setStatus('gameover');
    }
  }

  private stepArena(dt: number): void {
    const sp = 220;
    let mx = (this.input.isDown('right') ? 1 : 0) - (this.input.isDown('left') ? 1 : 0);
    let my = (this.input.isDown('down') ? 1 : 0) - (this.input.isDown('up') ? 1 : 0);
    if (this.drag) { mx = Math.max(-1, Math.min(1, (this.drag.x - this.player.x) / 40)); my = Math.max(-1, Math.min(1, (this.drag.y - this.player.y) / 40)); }
    this.player.x = Math.max(20, Math.min(VW - 20, this.player.x + mx * sp * dt));
    this.player.y = Math.max(20, Math.min(VH - 20, this.player.y + my * sp * dt));
    if (this.bp.shoot && (this.input.wasPressed('attack') || this.input.wasPressed('jump'))) {
      this.shots.push({ x: this.player.x, y: this.player.y, vx: 360, vy: 0, r: 5 });
    }
    for (const g of this.gems) {
      if (Math.hypot(g.x - this.player.x, g.y - this.player.y) < g.r + this.player.r) {
        g.x = -99; addScore(25);
      }
    }
    this.gems = this.gems.filter((g) => g.x > 0);
    if (this.gems.length === 0) {
      if (state.score >= this.bp.winScore * 25) this.setStatus('won');
      else this.spawnArena();
    }
    for (const f of this.foes) {
      const dx = this.player.x - f.x, dy = this.player.y - f.y, n = Math.hypot(dx, dy) || 1;
      f.x += dx / n * 90 * dt; f.y += dy / n * 90 * dt;
    }
    for (const s of this.shots) { s.x += s.vx * dt; s.y += s.vy * dt; }
    this.shots = this.shots.filter((s) => s.x < VW + 20);
    for (const s of this.shots) for (const f of this.foes) {
      if (Math.hypot(s.x - f.x, s.y - f.y) < s.r + f.r) { f.x = -99; s.x = VW + 99; addScore(40); }
    }
    this.foes = this.foes.filter((f) => f.x > 0);
    if (this.foes.length < 3) this.foes.push({ x: VW - 40, y: 60 + this.rng() * 400, vx: 0, vy: 0, r: 14 });
    if (this.inv > 0) this.inv -= dt;
    else for (const f of this.foes) if (Math.hypot(f.x - this.player.x, f.y - this.player.y) < f.r + this.player.r) {
      this.lives--; this.inv = 1.1;
      if (this.lives <= 0) this.setStatus('gameover');
    }
  }

  private stepPaddle(dt: number): void {
    const speed = this.bp.mode === 'rally' ? 280 : 240;
    if (this.input.isDown('up')) this.padY -= speed * dt;
    if (this.input.isDown('down')) this.padY += speed * dt;
    if (this.drag) this.padY = this.drag.y - 40;
    this.padY = Math.max(20, Math.min(VH - 100, this.padY));
    this.ball.x += this.ball.vx * dt; this.ball.y += this.ball.vy * dt;
    if (this.ball.y < 12 || this.ball.y > VH - 12) this.ball.vy *= -1;
    if (this.ball.x < 48 && this.ball.y > this.padY && this.ball.y < this.padY + 80) { this.ball.vx = Math.abs(this.ball.vx) + 8; this.ball.x = 48; }
    if (this.ball.x > VW - 48 && this.ball.y > this.foePadY && this.ball.y < this.foePadY + 80) { this.ball.vx = -Math.abs(this.ball.vx) - 8; this.ball.x = VW - 48; }
    this.foePadY += Math.sign(this.ball.y - (this.foePadY + 40)) * 180 * dt;
    this.foePadY = Math.max(20, Math.min(VH - 100, this.foePadY));
    if (this.ball.x < 0) { this.rallyFoe++; this.serve(1); }
    if (this.ball.x > VW) { this.rallyYou++; addScore(100); this.serve(-1); }
    if (this.rallyYou >= this.bp.winScore) this.setStatus('won');
    if (this.rallyFoe >= this.bp.winScore) this.setStatus('gameover');
  }

  private serve(dir: number): void {
    this.ball = { x: 450, y: 260, vx: 240 * dir, vy: (this.rng() * 2 - 1) * 160, r: 10 };
  }

  private stepGolf(dt: number): void {
    this.golfBall.x += this.golfBall.vx * dt; this.golfBall.y += this.golfBall.vy * dt;
    this.golfBall.vx *= 0.985; this.golfBall.vy *= 0.985;
    if (this.golfBall.x < 16 || this.golfBall.x > VW - 16) this.golfBall.vx *= -0.7;
    if (this.golfBall.y < 16 || this.golfBall.y > VH - 16) this.golfBall.vy *= -0.7;
    this.golfBall.x = Math.max(16, Math.min(VW - 16, this.golfBall.x));
    this.golfBall.y = Math.max(16, Math.min(VH - 16, this.golfBall.y));
    if (Math.hypot(this.golfBall.vx, this.golfBall.vy) < 8) { this.golfBall.vx = 0; this.golfBall.vy = 0; }
    if (Math.hypot(this.golfBall.x - this.hole.x, this.golfBall.y - this.hole.y) < this.hole.r && Math.hypot(this.golfBall.vx, this.golfBall.vy) < 80) {
      addScore(Math.max(20, 120 - this.strokes * 10));
      this.holeN++;
      if (this.holeN > 3) this.setStatus('won');
      else {
        this.golfBall = { x: 120, y: 400, vx: 0, vy: 0, r: 10 };
        this.hole = { x: 200 + this.rng() * 600, y: 80 + this.rng() * 280, r: 18 };
        this.strokes = 0;
      }
    }
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const w = this.cssW, h = this.cssH;
    ctx.fillStyle = this.bp.background; ctx.fillRect(0, 0, w, h);
    const scale = Math.min(w / VW, h / VH);
    ctx.save();
    ctx.translate((w - VW * scale) / 2, (h - VH * scale) / 2);
    ctx.scale(scale, scale);
    const mode = this.bp.mode;
    if (mode === 'arena') this.drawArena(ctx);
    else if (mode === 'rps') this.drawRps(ctx);
    else if (mode === 'memory') this.drawMemory(ctx);
    else if (mode === 'hangman') this.drawHangman(ctx);
    else if (mode === 'golf') this.drawGolf(ctx);
    else this.drawPaddle(ctx);
    ctx.restore();
  }

  private drawArena(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = this.bp.pickupColor;
    for (const g of this.gems) { ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = this.bp.enemyColor;
    for (const f of this.foes) { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#f8fafc';
    for (const s of this.shots) { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = this.inv > 0 ? '#fff' : this.bp.playerColor;
    ctx.beginPath(); ctx.arc(this.player.x, this.player.y, this.player.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.font = '700 20px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(this.bp.playerNoun + '  Lives ' + this.lives + '  Score ' + state.score, 16, 28);
  }

  private drawRps(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#f8fafc'; ctx.font = '800 28px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('You ' + this.rpsYou + '  —  CPU ' + this.rpsFoe, VW / 2, 80);
    ctx.font = '600 20px system-ui, sans-serif'; ctx.fillText(this.rpsLast || 'First to ' + this.bp.winScore, VW / 2, 140);
    ['Rock', 'Paper', 'Scissors'].forEach((n, i) => {
      ctx.fillStyle = '#f59e0b'; ctx.fillRect(40 + i * 290, 360, 250, 90);
      ctx.fillStyle = '#111'; ctx.font = '800 28px system-ui, sans-serif'; ctx.fillText(n, 165 + i * 290, 415);
    });
  }

  private drawMemory(ctx: CanvasRenderingContext2D): void {
    this.cards.forEach((c, i) => {
      const col = i % 4, row = Math.floor(i / 4);
      const x = 170 + col * 140, y = 80 + row * 100;
      ctx.fillStyle = c.open || c.done ? '#fde68a' : '#334155';
      ctx.fillRect(x, y, 120, 84);
      if (c.open || c.done) { ctx.fillStyle = '#111'; ctx.font = '800 32px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(c.face), x + 60, y + 52); }
    });
  }

  private drawHangman(ctx: CanvasRenderingContext2D): void {
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(80, 260); ctx.lineTo(80, 40); ctx.lineTo(200, 40); ctx.lineTo(200, 70); ctx.stroke();
    if (this.misses > 0) { ctx.beginPath(); ctx.arc(200, 95, 22, 0, Math.PI * 2); ctx.stroke(); }
    if (this.misses > 1) { ctx.beginPath(); ctx.moveTo(200, 117); ctx.lineTo(200, 190); ctx.stroke(); }
    if (this.misses > 2) { ctx.beginPath(); ctx.moveTo(200, 140); ctx.lineTo(160, 170); ctx.stroke(); }
    if (this.misses > 3) { ctx.beginPath(); ctx.moveTo(200, 140); ctx.lineTo(240, 170); ctx.stroke(); }
    if (this.misses > 4) { ctx.beginPath(); ctx.moveTo(200, 190); ctx.lineTo(165, 240); ctx.stroke(); }
    if (this.misses > 5) { ctx.beginPath(); ctx.moveTo(200, 190); ctx.lineTo(235, 240); ctx.stroke(); }
    ctx.fillStyle = '#f8fafc'; ctx.font = '800 36px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(this.word.split('').map((ch) => this.guessed.has(ch) ? ch : '_').join(' '), VW / 2 + 80, 180);
    ctx.font = '700 18px system-ui, sans-serif';
    for (let i = 0; i < 26; i++) {
      const letter = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i];
      ctx.fillStyle = this.guessed.has(letter) ? '#64748b' : '#f59e0b';
      ctx.fillText(letter, 50 + i * 32, 360);
    }
  }

  private drawPaddle(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(24, this.padY, 16, 80);
    ctx.fillStyle = '#fb7185'; ctx.fillRect(VW - 40, this.foePadY, 16, 80);
    ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(this.ball.x, this.ball.y, this.ball.r, 0, Math.PI * 2); ctx.fill();
    ctx.font = '800 28px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(this.rallyYou + '  :  ' + this.rallyFoe, VW / 2, 40);
  }

  private drawGolf(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, VW, VH);
    ctx.fillStyle = '#052e16'; ctx.beginPath(); ctx.arc(this.hole.x, this.hole.y, this.hole.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(this.golfBall.x, this.golfBall.y, this.golfBall.r, 0, Math.PI * 2); ctx.fill();
    if (this.aim) { ctx.strokeStyle = '#fde68a'; ctx.beginPath(); ctx.moveTo(this.golfBall.x, this.golfBall.y); ctx.lineTo(this.aim.x, this.aim.y); ctx.stroke(); }
    ctx.fillStyle = '#ecfccb'; ctx.font = '700 20px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('Hole ' + this.holeN + '/3   Strokes ' + this.strokes, 16, 28);
  }

  protected hookExtras(): Record<string, unknown> {
    return { player: { x: this.player.x, y: this.player.y, z: 0 }, mode: this.bp.mode, lives: this.lives };
  }
}

function hintFor(bp: GameBlueprint): string {
  if (bp.mode === 'rps') return 'Tap Rock, Paper or Scissors. First to ' + bp.winScore + '.';
  if (bp.mode === 'memory') return 'Tap two cards to find every pair.';
  if (bp.mode === 'hangman') return 'Tap letters to guess the word. Six misses and you lose.';
  if (bp.mode === 'golf') return 'Drag back from the ball and release to putt. Sink 3 holes.';
  if (bp.mode === 'paddle' || bp.mode === 'rally') return 'Move your paddle with W/S or drag. First to ' + bp.winScore + '.';
  return 'Move with WASD, arrows or drag. Collect ' + bp.pickupNoun + 's and avoid ' + bp.enemyNoun + 's.' + (bp.shoot ? ' F or tap fire to shoot.' : '');
}

export function mountCustomGame(root: HTMLElement, options: CustomGameOptions = {}): CustomGame {
  return new CustomGame(root, options);
}
`;

export function generateCustomStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return {
    files: {
      [CUSTOM_STARTER_PATH]: CUSTOM_STARTER,
      'src/game/custom/blueprint.ts': blueprintFileText(compileGameBlueprint('')),
    },
    dependencies: [],
    instructions: '',
  };
}
