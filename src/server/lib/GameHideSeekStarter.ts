/**
 * 🙈 THE HIDE AND SEEK STARTER (game-maker plan, remaining canonical games: hide-seek).
 *
 * A ready hide-and-seek game for children, written by generate_game_2d (with the 2D canvas stage) ONLY for a hide-and-seek /
 * lukka-chhipi request drawn flat: a playground seen from above with hiding spots (trees, bushes, boxes, a haystack, a well, a
 * cart); friends hide while you count (the screen is covered); then drag your seeker (or arrow keys) around and tap a spot next
 * to you to look behind it. Find every friend before the time runs out. 3 levels, more friends and less time each level; score
 * and best, start / pause / end screens with Play again. Bilingual hints (English and Hindi). Built ON the 2D canvas stage.
 *
 * The file is source text for the user's project. Plain TypeScript inside a template string (no backticks, no dollar-brace).
 */

export const HIDE_SEEK_STARTER_PATH = 'src/game/hideseek/HideSeekGame.ts';

export const HIDE_SEEK_STARTER = String.raw`// 🙈 THE HIDE AND SEEK STARTER — a ready hide-and-seek game for children, seen from above. Your friends hide while you count
// (the screen is covered), then drag your seeker (or use the arrow keys) around the playground and tap a hiding spot next to you
// to look behind it. Find every friend before the time runs out. 3 levels, more friends and less time each level. Score and
// best, start / pause / end screens with Play again. Bilingual hints (English and Hindi).
import { PuzzleBase, seededRandom, type PuzzleBaseOptions } from '../runner2d/canvasStage';
import { addScore, resetRun, state } from '../core/state';

export interface HideSeekGameOptions extends PuzzleBaseOptions {
  /** Seed for where the friends hide. Default: from the clock. */
  seed?: number;
  /** Levels in a game. Default 3. */
  levels?: number;
}

const VW = 480, VH = 800;
const SEEKER_R = 18;
const REACH = 78;                 // how close the seeker must be to look behind a spot

type SpotKind = 'tree' | 'bush' | 'box' | 'hay' | 'well' | 'cart';
interface Spot { kind: SpotKind; x: number; y: number; r: number; hider: number | null; searched: boolean; shake: number }
interface Friend { icon: string; found: boolean }

const SPOTS: Array<{ kind: SpotKind; x: number; y: number; r: number }> = [
  { kind: 'tree', x: 80, y: 170, r: 40 }, { kind: 'bush', x: 240, y: 140, r: 36 }, { kind: 'box', x: 400, y: 180, r: 34 },
  { kind: 'hay', x: 120, y: 340, r: 38 }, { kind: 'well', x: 360, y: 330, r: 36 }, { kind: 'cart', x: 230, y: 420, r: 40 },
  { kind: 'bush', x: 70, y: 520, r: 36 }, { kind: 'tree', x: 410, y: 520, r: 40 }, { kind: 'box', x: 160, y: 640, r: 34 },
  { kind: 'hay', x: 340, y: 660, r: 38 },
];
const FRIEND_ICONS = ['🧒', '👧', '👦', '🐶', '🐱'];

export class HideSeekGame extends PuzzleBase {
  private readonly rng: () => number;
  private readonly levels: number;
  private level = 1;
  private spots: Spot[] = [];
  private friends: Friend[] = [];
  private seekerX = VW / 2;
  private seekerY = VH - 70;
  private drag: { id: number; dx: number; dy: number; x: number; y: number; moved: boolean } | null = null;
  private counting = 0;            // seconds left of counting (screen covered)
  private timeLeft = 60;
  private message = '';
  private messageFor = 0;
  private levelDone = 0;

  constructor(root: HTMLElement, options: HideSeekGameOptions = {}) {
    super(root, { hint: 'Count to ten while your friends hide. Then drag your seeker and tap a spot next to you to look. · दोस्त छिपते हैं, फिर उन्हें ढूँढो!', background: '#bbf7d0', ...options }, 'Hide and Seek · लुका-छिपी');
    this.rng = seededRandom(options.seed ?? Math.floor(Math.random() * 2 ** 31));
    this.levels = Math.max(1, Math.floor(options.levels ?? 3));
    const down = (e: PointerEvent) => {
      if (state.status !== 'playing') return;
      const p = this.toWorld(e.clientX, e.clientY);
      this.drag = { id: e.pointerId, dx: this.seekerX - p.x, dy: this.seekerY - p.y, x: p.x, y: p.y, moved: false };
    };
    const move = (e: PointerEvent) => {
      if (!this.drag || e.pointerId !== this.drag.id || state.status !== 'playing' || this.counting > 0) return;
      const p = this.toWorld(e.clientX, e.clientY);
      if (Math.hypot(p.x - this.drag.x, p.y - this.drag.y) > 10) this.drag.moved = true;
      if (this.drag.moved) { this.seekerX = p.x + this.drag.dx; this.seekerY = p.y + this.drag.dy; this.clampSeeker(); }
    };
    const up = (e: PointerEvent) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const tap = !this.drag.moved;
      const p = this.toWorld(e.clientX, e.clientY);
      this.drag = null;
      if (tap) this.tapAt(p.x, p.y);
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

  private clampSeeker(): void {
    this.seekerX = Math.max(SEEKER_R, Math.min(VW - SEEKER_R, this.seekerX));
    this.seekerY = Math.max(90 + SEEKER_R, Math.min(VH - SEEKER_R, this.seekerY));
  }

  protected reset(): void {
    resetRun();
    this.level = 1;
    this.beginLevel();
  }

  private beginLevel(): void {
    this.spots = SPOTS.map((s) => ({ ...s, hider: null, searched: false, shake: 0 }));
    const count = Math.min(this.spots.length - 2, 2 + this.level);   // always at least 2 empty spots
    this.friends = [];
    const order = this.spots.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
    for (let k = 0; k < count; k++) {
      this.spots[order[k]].hider = k;
      this.friends.push({ icon: FRIEND_ICONS[k % FRIEND_ICONS.length], found: false });
    }
    this.seekerX = VW / 2;
    this.seekerY = VH - 70;
    this.counting = 5;
    this.timeLeft = Math.max(30, 75 - this.level * 10);
    this.levelDone = 0;
    this.message = '';
  }

  private say(text: string): void { this.message = text; this.messageFor = 1.6; }

  private tapAt(x: number, y: number): void {
    if (this.counting > 0 || this.levelDone > 0) return;
    let best: Spot | null = null, bestD = Infinity;
    for (const s of this.spots) { const d = Math.hypot(s.x - x, s.y - y); if (d < s.r + 14 && d < bestD) { best = s; bestD = d; } }
    if (!best) return;
    if (Math.hypot(best.x - this.seekerX, best.y - this.seekerY) > REACH + best.r) { this.say('Go closer! · पास जाओ!'); return; }
    this.search(best);
  }

  private searchNearest(): void {
    if (this.counting > 0 || this.levelDone > 0) return;
    let best: Spot | null = null, bestD = Infinity;
    for (const s of this.spots) { const d = Math.hypot(s.x - this.seekerX, s.y - this.seekerY); if (d < REACH + s.r && d < bestD) { best = s; bestD = d; } }
    if (best) this.search(best); else this.say('Go closer to a spot · किसी जगह के पास जाओ');
  }

  private search(spot: Spot): void {
    spot.shake = 0.4;
    if (spot.hider !== null && !this.friends[spot.hider].found) {
      this.friends[spot.hider].found = true;
      addScore(100);
      this.say('Found ' + this.friends[spot.hider].icon + '! · मिल गया!');
      if (this.friends.every((f) => f.found)) {
        addScore(Math.floor(this.timeLeft) * 2);
        this.levelDone = 2.2;
      }
    } else {
      spot.searched = true;
      this.say('Nobody here · यहाँ कोई नहीं');
    }
  }

  protected update(dt: number): void {
    this.messageFor = Math.max(0, this.messageFor - dt);
    for (const s of this.spots) s.shake = Math.max(0, s.shake - dt);
    if (this.counting > 0) { this.counting -= dt; return; }
    if (this.levelDone > 0) {
      this.levelDone -= dt;
      if (this.levelDone <= 0) {
        if (this.level >= this.levels) { this.setStatus('won'); return; }
        this.level++;
        this.beginLevel();
      }
      return;
    }
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) { this.timeLeft = 0; this.setStatus('gameover'); return; }

    const speed = 260;
    let kx = 0, ky = 0;
    if (this.input.isDown('left')) kx -= 1;
    if (this.input.isDown('right')) kx += 1;
    if (this.input.isDown('up')) ky -= 1;
    if (this.input.isDown('down')) ky += 1;
    if (kx || ky) { this.seekerX += kx * speed * dt; this.seekerY += ky * speed * dt; this.clampSeeker(); }
    if (this.input.wasPressed('jump') || this.input.wasPressed('interact')) this.searchNearest();
  }

  protected wonText(): string { return 'You found everyone! · सब मिल गए!'; }
  protected overText(): string { return "Time's up! · समय समाप्त!"; }

  private drawSpot(ctx: CanvasRenderingContext2D, s: Spot): void {
    const shake = s.shake > 0 ? Math.sin(s.shake * 60) * 4 : 0;
    const x = s.x + shake, y = s.y;
    if (s.kind === 'tree') {
      ctx.fillStyle = '#78350f'; ctx.fillRect(x - 6, y + 6, 12, 30);
      ctx.fillStyle = '#15803d'; ctx.beginPath(); ctx.arc(x, y - 8, s.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.arc(x - 10, y - 16, s.r * 0.6, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === 'bush') {
      ctx.fillStyle = '#22c55e';
      for (const [dx, dy, k] of [[-14, 4, 0.7], [12, 6, 0.7], [0, -6, 0.85]] as Array<[number, number, number]>) { ctx.beginPath(); ctx.arc(x + dx, y + dy, s.r * k, 0, Math.PI * 2); ctx.fill(); }
    } else if (s.kind === 'box') {
      ctx.fillStyle = '#d97706'; ctx.fillRect(x - s.r, y - s.r * 0.8, s.r * 2, s.r * 1.6);
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3; ctx.strokeRect(x - s.r, y - s.r * 0.8, s.r * 2, s.r * 1.6);
      ctx.beginPath(); ctx.moveTo(x - s.r, y - s.r * 0.8); ctx.lineTo(x + s.r, y + s.r * 0.8); ctx.stroke();
    } else if (s.kind === 'hay') {
      ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.ellipse(x, y, s.r * 1.1, s.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * 12, y - s.r * 0.6); ctx.lineTo(x + i * 12 + 6, y + s.r * 0.6); ctx.stroke(); }
    } else if (s.kind === 'well') {
      ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.ellipse(x, y, s.r, s.r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e3a8a'; ctx.beginPath(); ctx.ellipse(x, y, s.r * 0.65, s.r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#b45309'; ctx.fillRect(x - s.r, y - s.r * 0.5, s.r * 2, s.r);
      ctx.fillStyle = '#1f2937';
      for (const dx of [-s.r * 0.55, s.r * 0.55]) { ctx.beginPath(); ctx.arc(x + dx, y + s.r * 0.55, 9, 0, Math.PI * 2); ctx.fill(); }
    }
    if (s.hider !== null && this.friends[s.hider].found) {
      ctx.font = '34px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(this.friends[s.hider].icon, x + s.r * 0.7, y - s.r * 0.7);
    } else if (s.searched) {
      ctx.fillStyle = '#475569';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('✗', x, y - s.r - 8);
    }
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW, H = this.cssH;
    ctx.fillStyle = '#bbf7d0';
    ctx.fillRect(0, 0, W, H);
    const s = this.scaleInfo();
    ctx.save();
    ctx.translate(s.ox, s.oy);
    ctx.scale(s.scale, s.scale);
    ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.clip();
    ctx.fillStyle = '#bbf7d0'; ctx.fillRect(0, 0, VW, VH);
    // Paths
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 26; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(VW / 2, VH - 40); ctx.lineTo(VW / 2, 420); ctx.lineTo(120, 300); ctx.moveTo(VW / 2, 420); ctx.lineTo(380, 300); ctx.stroke();

    for (const spot of this.spots) this.drawSpot(ctx, spot);

    // The seeker, with its reach ring
    ctx.strokeStyle = '#0ea5e955'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(this.seekerX, this.seekerY, REACH, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#0ea5e9'; ctx.beginPath(); ctx.arc(this.seekerX, this.seekerY, SEEKER_R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(this.seekerX - 6, this.seekerY - 4, 4, 0, Math.PI * 2); ctx.arc(this.seekerX + 6, this.seekerY - 4, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(this.seekerX - 6, this.seekerY - 4, 2, 0, Math.PI * 2); ctx.arc(this.seekerX + 6, this.seekerY - 4, 2, 0, Math.PI * 2); ctx.fill();

    // HUD
    ctx.fillStyle = '#14532d';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('Score ' + state.score, 14, 14);
    ctx.textAlign = 'right';
    ctx.fillText('Level ' + this.level + ' / ' + this.levels, VW - 14, 14);
    ctx.textAlign = 'center';
    const found = this.friends.filter((f) => f.found).length;
    ctx.fillText('Found ' + found + ' / ' + this.friends.length + '   ⏱ ' + Math.ceil(this.timeLeft), VW / 2, 46);

    if (this.messageFor > 0) {
      ctx.globalAlpha = Math.min(1, this.messageFor * 1.5);
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 28px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.message, VW / 2, VH - 40);
      ctx.globalAlpha = 1;
    }

    if (this.counting > 0) {
      ctx.fillStyle = '#052e16ee';
      ctx.fillRect(0, 0, VW, VH);
      ctx.fillStyle = '#fef9c3';
      ctx.font = '800 40px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Counting… ' + Math.max(1, Math.ceil(this.counting * 2)), VW / 2, VH / 2 - 30);
      ctx.font = '600 24px system-ui, sans-serif';
      ctx.fillText('Friends are hiding! · दोस्त छिप रहे हैं!', VW / 2, VH / 2 + 30);
    } else if (this.levelDone > 0) {
      ctx.fillStyle = '#fef9c3';
      ctx.font = '800 40px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(this.level >= this.levels ? 'All found!' : 'Level ' + (this.level + 1), VW / 2, VH / 2);
    }
    ctx.restore();
  }

  protected hookExtras(): Record<string, unknown> {
    return {
      player: { x: this.seekerX, y: this.seekerY, z: 0 }, level: this.level,
      hideSeek: { found: this.friends.filter((f) => f.found).length, friends: this.friends.length, timeLeft: Math.ceil(this.timeLeft), counting: this.counting > 0 },
    };
  }
}

export function mountHideSeekGame(root: HTMLElement, options: HideSeekGameOptions = {}): HideSeekGame {
  return new HideSeekGame(root, options);
}
`;

/** The hide-and-seek starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateHideSeekStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [HIDE_SEEK_STARTER_PATH]: HIDE_SEEK_STARTER }, dependencies: [], instructions: '' };
}
