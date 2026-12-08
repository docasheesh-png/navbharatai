/**
 * 🏹 THE ARCHERY STARTER (game-maker plan, remaining canonical games: archery).
 *
 * A ready archery game, written by generate_game_2d (with the 2D canvas stage) ONLY for an archery / bow-and-arrow request drawn
 * flat: a target on the right that moves up and down from round 2, wind that grows each round, drag back on the bow to aim and set
 * the power, release to shoot; 5 arrows a round, 5 rounds; bullseye 10, then 8 / 6 / 4 / 2 by ring; score and best, start / pause /
 * end screens with Play again. Built ON the 2D canvas stage (src/game/runner2d/canvasStage.ts).
 *
 * The file is source text for the user's project. Plain TypeScript inside a template string (no backticks, no dollar-brace).
 */

export const ARCHERY_STARTER_PATH = 'src/game/archery/ArcheryGame.ts';

export const ARCHERY_STARTER = String.raw`// 🏹 THE ARCHERY STARTER — a ready archery game: drag back on the bow to aim and set the power, release to shoot. The target on
// the right moves up and down from round 2, and the wind grows each round. 5 arrows a round, 5 rounds; bullseye 10, then 8 / 6 /
// 4 / 2 by ring. Score and best, start / pause / end screens with Play again.
import { PuzzleBase, seededRandom, type PuzzleBaseOptions } from '../runner2d/canvasStage';
import { addScore, resetRun, state } from '../core/state';

export interface ArcheryGameOptions extends PuzzleBaseOptions {
  /** Seed for the wind and the target's movement. Default: from the clock. */
  seed?: number;
  /** Rounds in a game. Default 5. */
  rounds?: number;
  /** Arrows in a round. Default 5. */
  arrowsPerRound?: number;
}

const VW = 900, VH = 480;         // virtual world, px (landscape)
const BOW_X = 110, BOW_Y = 250;
const TARGET_X = 790;
const GROUND_Y = 430;
const GRAVITY = 520;              // px / s²
const MAX_PULL = 150;             // px of drag for full power
const RING_POINTS = [10, 8, 6, 4, 2];
const RING_RADII = [12, 26, 40, 54, 68];

interface Arrow { x: number; y: number; vx: number; vy: number; stuck: boolean; stuckOffset: number }

export class ArcheryGame extends PuzzleBase {
  private readonly rng: () => number;
  private readonly rounds: number;
  private readonly arrowsPerRound: number;
  private round = 1;
  private arrowsLeft = 5;
  private wind = 0;               // px / s² sideways
  private targetY = 230;
  private targetT = 0;
  private arrow: Arrow | null = null;
  private pull: { id: number; x: number; y: number } | null = null;
  private pullX = 0;
  private pullY = 0;
  private hitText = '';
  private hitFor = 0;
  private nextIn = 0;
  private roundOver = false;

  constructor(root: HTMLElement, options: ArcheryGameOptions = {}) {
    super(root, { hint: 'Drag back on the bow to aim and set the power. Release to shoot. Watch the wind.', background: '#bae6fd', ...options }, 'Archery');
    this.rng = seededRandom(options.seed ?? Math.floor(Math.random() * 2 ** 31));
    this.rounds = Math.max(1, Math.floor(options.rounds ?? 5));
    this.arrowsPerRound = Math.max(1, Math.floor(options.arrowsPerRound ?? 5));
    const down = (e: PointerEvent) => {
      if (state.status !== 'playing' || this.arrow || this.roundOver) return;
      const p = this.toWorld(e.clientX, e.clientY);
      this.pull = { id: e.pointerId, x: p.x, y: p.y };
      this.pullX = 0; this.pullY = 0;
    };
    const move = (e: PointerEvent) => {
      if (!this.pull || e.pointerId !== this.pull.id) return;
      const p = this.toWorld(e.clientX, e.clientY);
      this.pullX = p.x - this.pull.x;
      this.pullY = p.y - this.pull.y;
    };
    const up = (e: PointerEvent) => {
      if (!this.pull || e.pointerId !== this.pull.id) return;
      this.pull = null;
      this.shoot();
    };
    this.canvas.addEventListener('pointerdown', down);
    this.canvas.addEventListener('pointermove', move);
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
    this.cleanups.push(() => {
      this.canvas.removeEventListener('pointerdown', down);
      this.canvas.removeEventListener('pointermove', move);
      this.canvas.removeEventListener('pointerup', up);
      this.canvas.removeEventListener('pointercancel', up);
    });
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  private scaleInfo(): { scale: number; ox: number; oy: number } {
    const scale = Math.min(this.cssW / VW, this.cssH / VH);
    return { scale, ox: (this.cssW - VW * scale) / 2, oy: (this.cssH - VH * scale) / 2 };
  }

  private toWorld(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const s = this.scaleInfo();
    return { x: (clientX - r.left - s.ox) / s.scale, y: (clientY - r.top - s.oy) / s.scale };
  }

  /** The pull as a shot: direction opposite the drag, power from its length. */
  private pullVector(): { dx: number; dy: number; power: number } {
    const len = Math.hypot(this.pullX, this.pullY);
    if (len < 12) return { dx: 1, dy: 0, power: 0 };
    // Dragging back (to the left) aims forward; dragging down aims up.
    let dx = -this.pullX, dy = -this.pullY;
    if (dx < 0.2 * len) dx = 0.2 * len;            // never shoot backwards
    const d = Math.hypot(dx, dy) || 1;
    return { dx: dx / d, dy: dy / d, power: Math.min(1, len / MAX_PULL) };
  }

  private shoot(): void {
    const v = this.pullVector();
    this.pullX = 0; this.pullY = 0;
    if (v.power < 0.12 || state.status !== 'playing') return;
    const speed = 420 + v.power * 620;
    this.arrow = { x: BOW_X + 20, y: BOW_Y, vx: v.dx * speed, vy: v.dy * speed, stuck: false, stuckOffset: 0 };
    this.arrowsLeft--;
  }

  protected reset(): void {
    resetRun();
    this.round = 1;
    this.arrow = null;
    this.pull = null;
    this.pullX = 0; this.pullY = 0;
    this.hitText = '';
    this.hitFor = 0;
    this.nextIn = 0;
    this.beginRound();
  }

  private beginRound(): void {
    this.arrowsLeft = this.arrowsPerRound;
    this.roundOver = false;
    this.targetT = this.rng() * 6;
    const strength = (this.round - 1) * 28;
    const dir = this.rng() < 0.5 ? -1 : 1;
    const size = 0.6 + this.rng() * 0.4;            // drawn now: the wind is never "0" from round 2 on
    this.wind = dir * strength * size;
  }

  private targetNow(): number {
    if (this.round < 2) return 230;
    return 230 + Math.sin(this.targetT * (0.8 + this.round * 0.15)) * (40 + this.round * 12);
  }

  private scoreHit(y: number): void {
    const dist = Math.abs(y - this.targetY);
    let points = 0;
    for (let i = 0; i < RING_RADII.length; i++) if (dist <= RING_RADII[i]) { points = RING_POINTS[i]; break; }
    if (points > 0) {
      addScore(points);
      this.hitText = points === 10 ? 'Bullseye! +10' : '+' + points;
    } else {
      this.hitText = 'Miss';
    }
    this.hitFor = 1.2;
  }

  private afterArrow(): void {
    this.arrow = null;
    if (this.arrowsLeft <= 0) {
      this.roundOver = true;
      this.nextIn = 1.6;
    }
  }

  protected update(dt: number): void {
    this.hitFor = Math.max(0, this.hitFor - dt);
    this.targetT += dt;
    this.targetY = this.targetNow();

    // Keyboard: hold Space / Enter to draw, release to shoot; up / down aim.
    if (!this.arrow && !this.roundOver && !this.pull) {
      const drawing = this.input.isDown('jump') || this.input.isDown('interact');
      if (drawing) {
        this.keyDraw = Math.min(MAX_PULL, this.keyDraw + 110 * dt);
        if (this.input.isDown('up')) this.keyAim -= 0.9 * dt;
        if (this.input.isDown('down')) this.keyAim += 0.9 * dt;
        this.keyAim = Math.max(-0.7, Math.min(0.5, this.keyAim));
      } else if (this.keyDraw > 0) {
        if (this.keyDraw / MAX_PULL >= 0.12) {
          const speed = 420 + (this.keyDraw / MAX_PULL) * 620;
          this.arrow = { x: BOW_X + 20, y: BOW_Y, vx: Math.cos(this.keyAim) * speed, vy: Math.sin(this.keyAim) * speed, stuck: false, stuckOffset: 0 };
          this.arrowsLeft--;
        }
        this.keyDraw = 0;
      }
    }

    const a = this.arrow;
    if (a && !a.stuck) {
      a.vy += GRAVITY * dt;
      a.vx += this.wind * dt;
      const nx = a.x + a.vx * dt, ny = a.y + a.vy * dt;
      const crossY = a.x < TARGET_X && nx >= TARGET_X ? a.y + (ny - a.y) * ((TARGET_X - a.x) / (nx - a.x)) : 0;
      if (a.vx > 0 && a.x < TARGET_X && nx >= TARGET_X && Math.abs(crossY - this.targetY) <= RING_RADII[RING_RADII.length - 1] + 6) {
        const t = (TARGET_X - a.x) / (nx - a.x);
        const y = a.y + (ny - a.y) * t;
        a.x = TARGET_X - 46; a.y = y;
        a.stuck = true;
        a.stuckOffset = y - this.targetY;
        this.scoreHit(y);
        this.nextIn = 1.1;
      } else if (ny >= GROUND_Y || nx > VW + 40 || nx < -40) {
        this.hitText = 'Miss';
        this.hitFor = 1.2;
        this.nextIn = 1.1;
        a.stuck = true;
        a.y = Math.min(ny, GROUND_Y);
        a.x = nx;
      } else {
        a.x = nx; a.y = ny;
      }
    } else if (a && a.stuck && a.x >= TARGET_X - 50 && a.x <= TARGET_X) {
      a.y = this.targetY + a.stuckOffset;       // an arrow in the target moves with it
    }

    if (this.nextIn > 0 && a && a.stuck) {
      this.nextIn -= dt;
      if (this.nextIn <= 0) this.afterArrow();
    }
    if (this.roundOver && !this.arrow) {
      this.nextIn -= dt;
      if (this.nextIn <= 0) {
        if (this.round >= this.rounds) { this.setStatus('won'); return; }
        this.round++;
        this.beginRound();
      }
    }
  }

  private keyDraw = 0;
  private keyAim = -0.15;

  protected wonText(): string { return 'Archery over · Score ' + state.score; }
  protected overText(): string { return 'Archery over'; }

  protected render(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW, H = this.cssH;
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(0, 0, W, H);
    const s = this.scaleInfo();
    ctx.save();
    ctx.translate(s.ox, s.oy);
    ctx.scale(s.scale, s.scale);
    ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.clip();
    // Sky, hills, ground
    ctx.fillStyle = '#bae6fd'; ctx.fillRect(0, 0, VW, VH);
    ctx.fillStyle = '#86efac';
    ctx.beginPath(); ctx.arc(250, GROUND_Y + 120, 220, Math.PI, 0); ctx.arc(650, GROUND_Y + 160, 260, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#4ade80'; ctx.fillRect(0, GROUND_Y, VW, VH - GROUND_Y);

    // Target stand and rings
    ctx.fillStyle = '#92400e';
    ctx.fillRect(TARGET_X + 4, this.targetY + 60, 8, GROUND_Y - this.targetY - 60);
    const colors = ['#facc15', '#ef4444', '#3b82f6', '#111827', '#f8fafc'];
    for (let i = RING_RADII.length - 1; i >= 0; i--) {
      ctx.fillStyle = colors[i];
      ctx.beginPath(); ctx.ellipse(TARGET_X, this.targetY, RING_RADII[i] * 0.45, RING_RADII[i], 0, 0, Math.PI * 2); ctx.fill();
    }

    // Bow and aim line
    const aiming = !!this.pull || this.keyDraw > 0;
    const v = this.pull ? this.pullVector() : { dx: Math.cos(this.keyAim), dy: Math.sin(this.keyAim), power: this.keyDraw / MAX_PULL };
    const angle = Math.atan2(v.dy, v.dx);
    ctx.save();
    ctx.translate(BOW_X, BOW_Y);
    ctx.rotate(angle);
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, 46, -Math.PI / 2.4, Math.PI / 2.4); ctx.stroke();
    const pullBack = aiming ? 10 + v.power * 30 : 0;
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(46 * Math.cos(-Math.PI / 2.4), 46 * Math.sin(-Math.PI / 2.4));
    ctx.lineTo(-pullBack, 0);
    ctx.lineTo(46 * Math.cos(Math.PI / 2.4), 46 * Math.sin(Math.PI / 2.4));
    ctx.stroke();
    if (!this.arrow) {
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-pullBack, 0); ctx.lineTo(40, 0); ctx.stroke();
    }
    ctx.restore();
    if (aiming && v.power >= 0.12 && !this.arrow) {
      ctx.fillStyle = '#0f172a';
      const speed = 420 + v.power * 620;
      let px = BOW_X + 20, py = BOW_Y, vx = v.dx * speed, vy = v.dy * speed;
      for (let i = 0; i < 26; i++) {
        vy += GRAVITY * 0.04; vx += this.wind * 0.04;
        px += vx * 0.04; py += vy * 0.04;
        if (px > TARGET_X || py > GROUND_Y) break;
        if (i % 2 === 0) { ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill(); }
      }
      // Power bar
      ctx.fillStyle = '#1e293b'; ctx.fillRect(BOW_X - 50, BOW_Y + 70, 100, 10);
      ctx.fillStyle = v.power > 0.8 ? '#ef4444' : '#22c55e'; ctx.fillRect(BOW_X - 50, BOW_Y + 70, 100 * v.power, 10);
    }

    // The arrow in flight or stuck
    const a = this.arrow;
    if (a) {
      const ang = a.stuck && a.x >= TARGET_X - 50 ? 0 : Math.atan2(a.vy, a.vx);
      ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(ang);
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-40, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.moveTo(6, -4); ctx.lineTo(14, 0); ctx.lineTo(6, 4); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // HUD
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('Score ' + state.score, 16, 14);
    ctx.fillText('Arrows left: ' + Math.max(0, this.arrowsLeft), 16, 44);
    ctx.textAlign = 'right';
    ctx.fillText('Round ' + this.round + ' / ' + this.rounds, VW - 16, 14);
    const windLabel = Math.abs(this.wind) < 1 ? 'Wind: calm' : 'Wind: ' + (this.wind > 0 ? '→ ' : '← ') + Math.max(1, Math.round(Math.abs(this.wind) / 14));
    ctx.fillText(windLabel, VW - 16, 44);
    if (this.hitFor > 0) {
      ctx.globalAlpha = Math.min(1, this.hitFor * 1.5);
      ctx.fillStyle = this.hitText === 'Miss' ? '#b91c1c' : '#b45309';
      ctx.font = '800 44px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(this.hitText, VW / 2, 110);
      ctx.globalAlpha = 1;
    }
    if (this.roundOver && this.round < this.rounds && !this.arrow) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 36px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Round ' + (this.round + 1), VW / 2, VH / 2);
    }
    ctx.restore();
  }

  protected hookExtras(): Record<string, unknown> {
    return { player: { x: BOW_X, y: BOW_Y, z: 0 }, round: this.round, arrowsLeft: this.arrowsLeft, wind: Math.round(this.wind) };
  }
}

export function mountArcheryGame(root: HTMLElement, options: ArcheryGameOptions = {}): ArcheryGame {
  return new ArcheryGame(root, options);
}
`;

/** The archery starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateArcheryStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [ARCHERY_STARTER_PATH]: ARCHERY_STARTER }, dependencies: [], instructions: '' };
}
