/**
 * 🚀 THE SPACE SHOOTER STARTER (game-maker plan, remaining canonical games: space-shooter).
 *
 * A ready vertical space shooter, written by generate_game_2d (with the 2D canvas stage) ONLY for a space / spaceship shooter
 * request drawn flat: your ship at the bottom fires by itself, drag it (or arrow keys / A D W S) to move, asteroids and enemy
 * ships come down in waves, every third wave a boss with a health bar, power-ups (double shot, shield), three lives, score and
 * best, start / pause / game over screens with Play again. Built ON the 2D canvas stage (src/game/runner2d/canvasStage.ts).
 *
 * The file is source text for the user's project. Plain TypeScript inside a template string (no backticks, no dollar-brace).
 */

export const SPACE_SHOOTER_STARTER_PATH = 'src/game/spaceshooter/SpaceShooterGame.ts';

export const SPACE_SHOOTER_STARTER = String.raw`// 🚀 THE SPACE SHOOTER STARTER — a ready vertical space shooter: your ship at the bottom fires by itself; drag it (or use the
// arrow keys / A D W S) to move. Asteroids and enemy ships come down in waves; every third wave a boss with a health bar. Pick up
// a double shot or a shield. Three lives, score and best, start / pause / game over screens with Play again.
import { PuzzleBase, seededRandom, type PuzzleBaseOptions } from '../runner2d/canvasStage';
import { addScore, resetRun, state } from '../core/state';

export interface SpaceShooterGameOptions extends PuzzleBaseOptions {
  /** Seed for the waves. Default: from the clock. */
  seed?: number;
  /** Lives at the start. Default 3. */
  lives?: number;
}

const VW = 480, VH = 800;          // virtual world, px (portrait, like a phone)
const SHIP_R = 18;
const BOSS_EVERY = 3;              // waves
const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

type EnemyKind = 'asteroid' | 'fighter';
interface Enemy { kind: EnemyKind; x: number; y: number; vx: number; vy: number; r: number; hp: number; t: number; fire: number; spin: number }
interface Shot { x: number; y: number; vx: number; vy: number; from: 'player' | 'enemy' }
interface Power { x: number; y: number; kind: 'double' | 'shield'; t: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface Boss { x: number; y: number; hp: number; maxHp: number; t: number; fire: number; entering: boolean }

export class SpaceShooterGame extends PuzzleBase {
  private readonly rng: () => number;
  private readonly startLives: number;
  private shipX = VW / 2;
  private shipY = VH - 110;
  private drag: { id: number; dx: number; dy: number } | null = null;
  private lives = 3;
  private wave = 1;
  private waveLeft = 0;            // enemies still to spawn in this wave
  private spawnIn = 0;
  private wavePause = 0;
  private boss: Boss | null = null;
  private enemies: Enemy[] = [];
  private shots: Shot[] = [];
  private powers: Power[] = [];
  private sparks: Spark[] = [];
  private stars: Array<{ x: number; y: number; s: number; v: number }> = [];
  private fireIn = 0;
  private doubleFor = 0;
  private shieldFor = 0;
  private hurtFor = 0;
  private banner = '';
  private bannerFor = 0;

  constructor(root: HTMLElement, options: SpaceShooterGameOptions = {}) {
    super(root, { hint: 'Drag your ship (or arrow keys). It fires by itself. Survive the waves and the boss.', background: '#020617', ...options }, 'Space Shooter');
    this.rng = seededRandom(options.seed ?? Math.floor(Math.random() * 2 ** 31));
    this.startLives = Math.max(1, Math.floor(options.lives ?? 3));
    for (let i = 0; i < 70; i++) this.stars.push({ x: this.rng() * VW, y: this.rng() * VH, s: 0.6 + this.rng() * 1.8, v: 20 + this.rng() * 60 });
    const move = (e: PointerEvent) => {
      if (!this.drag || e.pointerId !== this.drag.id || state.status !== 'playing') return;
      const p = this.toWorld(e.clientX, e.clientY);
      this.shipX = p.x + this.drag.dx;
      this.shipY = p.y + this.drag.dy;
      this.clampShip();
    };
    const down = (e: PointerEvent) => {
      if (state.status !== 'playing') return;
      const p = this.toWorld(e.clientX, e.clientY);
      this.drag = { id: e.pointerId, dx: this.shipX - p.x, dy: this.shipY - p.y };
    };
    const up = (e: PointerEvent) => { if (this.drag && e.pointerId === this.drag.id) this.drag = null; };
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

  private clampShip(): void {
    this.shipX = Math.max(SHIP_R, Math.min(VW - SHIP_R, this.shipX));
    this.shipY = Math.max(VH * 0.35, Math.min(VH - SHIP_R - 8, this.shipY));
  }

  protected reset(): void {
    resetRun();
    this.shipX = VW / 2;
    this.shipY = VH - 110;
    this.lives = this.startLives;
    this.wave = 1;
    this.enemies = [];
    this.shots = [];
    this.powers = [];
    this.sparks = [];
    this.boss = null;
    this.doubleFor = 0;
    this.shieldFor = 0;
    this.hurtFor = 0;
    this.beginWave();
  }

  private beginWave(): void {
    this.wavePause = 1.6;
    this.banner = this.wave % BOSS_EVERY === 0 ? 'BOSS!' : 'Wave ' + this.wave;
    this.bannerFor = 1.6;
    this.waveLeft = this.wave % BOSS_EVERY === 0 ? 0 : 5 + this.wave * 2;
    this.spawnIn = 0.6;
  }

  private spawnEnemy(): void {
    const fighter = this.wave >= 2 && this.rng() < 0.35;
    const r = fighter ? 16 : 14 + this.rng() * 18;
    this.enemies.push({
      kind: fighter ? 'fighter' : 'asteroid',
      x: 30 + this.rng() * (VW - 60), y: -r - 10,
      vx: (this.rng() - 0.5) * (fighter ? 90 : 50),
      vy: (fighter ? 70 : 55) + this.wave * 6 + this.rng() * 30,
      r, hp: fighter ? 2 : Math.max(1, Math.round(r / 12)), t: this.rng() * 6, fire: 1 + this.rng() * 2, spin: (this.rng() - 0.5) * 2,
    });
  }

  private spawnBoss(): void {
    const hp = 30 + this.wave * 10;
    this.boss = { x: VW / 2, y: -80, hp, maxHp: hp, t: 0, fire: 1.2, entering: true };
  }

  private burst(x: number, y: number, color: string, n = 10): void {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2, v = 40 + this.rng() * 140;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + this.rng() * 0.3, color });
    }
  }

  private hurtShip(): void {
    if (this.hurtFor > 0) return;
    if (this.shieldFor > 0) { this.shieldFor = 0; this.hurtFor = 0.8; this.burst(this.shipX, this.shipY, '#38bdf8', 14); return; }
    this.lives--;
    this.hurtFor = 1.6;
    this.burst(this.shipX, this.shipY, '#fb923c', 18);
    if (this.lives <= 0) this.setStatus('gameover');
  }

  protected update(dt: number): void {
    for (const st of this.stars) { st.y += st.v * dt; if (st.y > VH) { st.y = -2; st.x = this.rng() * VW; } }
    for (const s of this.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    this.bannerFor = Math.max(0, this.bannerFor - dt);
    this.doubleFor = Math.max(0, this.doubleFor - dt);
    this.shieldFor = Math.max(0, this.shieldFor - dt);
    this.hurtFor = Math.max(0, this.hurtFor - dt);

    // Keyboard / pad movement (drag is handled by the pointer listeners).
    const speed = 330;
    let kx = 0, ky = 0;
    if (this.input.isDown('left')) kx -= 1;
    if (this.input.isDown('right')) kx += 1;
    if (this.input.isDown('up')) ky -= 1;
    if (this.input.isDown('down')) ky += 1;
    if (kx || ky) { this.shipX += kx * speed * dt; this.shipY += ky * speed * dt; this.clampShip(); }

    // The ship fires by itself.
    this.fireIn -= dt;
    if (this.fireIn <= 0) {
      this.fireIn = 0.2;
      if (this.doubleFor > 0) {
        this.shots.push({ x: this.shipX - 10, y: this.shipY - 16, vx: 0, vy: -620, from: 'player' });
        this.shots.push({ x: this.shipX + 10, y: this.shipY - 16, vx: 0, vy: -620, from: 'player' });
      } else {
        this.shots.push({ x: this.shipX, y: this.shipY - 20, vx: 0, vy: -620, from: 'player' });
      }
    }

    // Waves.
    if (this.wavePause > 0) {
      this.wavePause -= dt;
      if (this.wavePause <= 0 && this.wave % BOSS_EVERY === 0 && !this.boss) this.spawnBoss();
    } else if (this.waveLeft > 0) {
      this.spawnIn -= dt;
      if (this.spawnIn <= 0) { this.spawnEnemy(); this.waveLeft--; this.spawnIn = Math.max(0.35, 1.1 - this.wave * 0.06); }
    } else if (!this.boss && this.enemies.length === 0) {
      this.wave++;
      this.beginWave();
    }

    for (const e of this.enemies) {
      e.t += dt;
      e.x += (e.vx + (e.kind === 'fighter' ? Math.sin(e.t * 2.2) * 60 : 0)) * dt;
      e.y += e.vy * dt;
      if (e.x < e.r) { e.x = e.r; e.vx = Math.abs(e.vx); }
      if (e.x > VW - e.r) { e.x = VW - e.r; e.vx = -Math.abs(e.vx); }
      if (e.kind === 'fighter') {
        e.fire -= dt;
        if (e.fire <= 0 && e.y > 0 && e.y < VH * 0.6) {
          e.fire = 1.6 + this.rng();
          const dx = this.shipX - e.x, dy = this.shipY - e.y, d = Math.hypot(dx, dy) || 1;
          this.shots.push({ x: e.x, y: e.y + e.r, vx: (dx / d) * 240, vy: (dy / d) * 240, from: 'enemy' });
        }
      }
    }

    const boss = this.boss;
    if (boss) {
      boss.t += dt;
      if (boss.entering) { boss.y += 60 * dt; if (boss.y >= 120) { boss.y = 120; boss.entering = false; } }
      else boss.x = VW / 2 + Math.sin(boss.t * 0.8) * (VW / 2 - 80);
      boss.fire -= dt;
      if (boss.fire <= 0 && !boss.entering) {
        boss.fire = Math.max(0.55, 1.3 - this.wave * 0.04);
        for (const a of [-0.35, 0, 0.35]) this.shots.push({ x: boss.x, y: boss.y + 40, vx: Math.sin(a) * 260, vy: Math.cos(a) * 260, from: 'enemy' });
      }
    }

    for (const s of this.shots) { s.x += s.vx * dt; s.y += s.vy * dt; }
    for (const p of this.powers) { p.y += 90 * dt; p.t += dt; }

    // Player shots hit enemies and the boss.
    const kept: Shot[] = [];
    for (const s of this.shots) {
      if (s.y < -30 || s.y > VH + 30 || s.x < -30 || s.x > VW + 30) continue;
      if (s.from === 'player') {
        let hit = false;
        for (const e of this.enemies) {
          if (Math.hypot(s.x - e.x, s.y - e.y) < e.r + 4) { e.hp--; hit = true; break; }
        }
        if (!hit && boss && Math.abs(s.x - boss.x) < 70 && Math.abs(s.y - boss.y) < 40) { boss.hp--; hit = true; this.burst(s.x, s.y, '#fde68a', 3); }
        if (hit) continue;
      } else if (this.hurtFor <= 0 && Math.hypot(s.x - this.shipX, s.y - this.shipY) < SHIP_R + 3) {
        this.hurtShip();
        continue;
      }
      kept.push(s);
    }
    this.shots = kept;

    // Destroyed enemies: score, and sometimes a power-up.
    const alive: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.hp <= 0) {
        addScore(e.kind === 'fighter' ? 30 : 10 * Math.max(1, Math.round(e.r / 12)));
        this.burst(e.x, e.y, e.kind === 'fighter' ? '#f472b6' : '#a8a29e');
        if (this.rng() < 0.12) this.powers.push({ x: e.x, y: e.y, kind: this.rng() < 0.5 ? 'double' : 'shield', t: 0 });
        continue;
      }
      if (e.y - e.r > VH) continue;               // left the bottom
      if (Math.hypot(e.x - this.shipX, e.y - this.shipY) < e.r + SHIP_R - 4) {
        this.hurtShip();
        if (e.kind === 'asteroid') { this.burst(e.x, e.y, '#a8a29e'); continue; }
      }
      alive.push(e);
    }
    this.enemies = alive;

    if (boss && boss.hp <= 0) {
      addScore(250);
      this.burst(boss.x, boss.y, '#fbbf24', 40);
      this.powers.push({ x: boss.x, y: boss.y, kind: 'double', t: 0 });
      this.boss = null;
      this.wave++;
      this.beginWave();
    }

    this.powers = this.powers.filter((p) => {
      if (Math.hypot(p.x - this.shipX, p.y - this.shipY) < 26 + SHIP_R) {
        if (p.kind === 'double') this.doubleFor = 8; else this.shieldFor = 8;
        addScore(5);
        return false;
      }
      return p.y < VH + 30;
    });
  }

  protected overText(): string { return 'Ship destroyed! · Wave ' + this.wave; }

  protected render(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW, H = this.cssH;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, W, H);
    const s = this.scaleInfo();
    ctx.save();
    ctx.translate(s.ox, s.oy);
    ctx.scale(s.scale, s.scale);
    ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.clip();
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, VW, VH);
    for (const st of this.stars) { ctx.globalAlpha = 0.4 + st.s / 4; ctx.fillStyle = '#e2e8f0'; ctx.fillRect(st.x, st.y, st.s, st.s); }
    ctx.globalAlpha = 1;

    for (const p of this.powers) {
      ctx.fillStyle = p.kind === 'double' ? '#f59e0b' : '#38bdf8';
      ctx.beginPath(); ctx.arc(p.x, p.y, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 16px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(p.kind === 'double' ? '2x' : 'S', p.x, p.y + 1);
    }

    for (const e of this.enemies) {
      if (e.kind === 'asteroid') {
        ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.t * e.spin);
        ctx.fillStyle = '#78716c';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = e.r * (i % 2 ? 0.85 : 1); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = '#e11d48';
        ctx.beginPath(); ctx.moveTo(e.x, e.y + e.r); ctx.lineTo(e.x - e.r, e.y - e.r); ctx.lineTo(e.x, e.y - e.r * 0.4); ctx.lineTo(e.x + e.r, e.y - e.r); ctx.closePath(); ctx.fill();
      }
    }

    const boss = this.boss;
    if (boss) {
      ctx.fillStyle = '#7c3aed';
      ctx.beginPath(); ctx.moveTo(boss.x - 70, boss.y - 20); ctx.lineTo(boss.x - 40, boss.y + 36); ctx.lineTo(boss.x + 40, boss.y + 36); ctx.lineTo(boss.x + 70, boss.y - 20); ctx.lineTo(boss.x + 30, boss.y - 36); ctx.lineTo(boss.x - 30, boss.y - 36); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(boss.x, boss.y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e293b'; ctx.fillRect(60, 52, VW - 120, 12);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(60, 52, (VW - 120) * Math.max(0, boss.hp / boss.maxHp), 12);
    }

    for (const sh of this.shots) {
      ctx.fillStyle = sh.from === 'player' ? '#a5f3fc' : '#fb7185';
      ctx.fillRect(sh.x - 2.5, sh.y - 9, 5, 18);
    }

    for (const sp of this.sparks) { ctx.globalAlpha = Math.max(0, sp.life * 2); ctx.fillStyle = sp.color; ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4); }
    ctx.globalAlpha = 1;

    // The ship (blinks while hurt).
    if (!(this.hurtFor > 0 && Math.floor(this.hurtFor * 12) % 2 === 0)) {
      ctx.fillStyle = '#fb923c';
      ctx.beginPath(); ctx.moveTo(this.shipX - 5, this.shipY + 16); ctx.lineTo(this.shipX + 5, this.shipY + 16); ctx.lineTo(this.shipX, this.shipY + 32); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.moveTo(this.shipX, this.shipY - 24); ctx.lineTo(this.shipX - 18, this.shipY + 16); ctx.lineTo(this.shipX + 18, this.shipY + 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath(); ctx.arc(this.shipX, this.shipY - 2, 5, 0, Math.PI * 2); ctx.fill();
    }
    if (this.shieldFor > 0) { ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(this.shipX, this.shipY, SHIP_R + 10, 0, Math.PI * 2); ctx.stroke(); }

    // HUD
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 22px ' + FONT;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('Score ' + state.score, 14, 14);
    ctx.textAlign = 'right';
    ctx.fillText('Wave ' + this.wave, VW - 14, 14);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fb7185';
    ctx.fillText('♥'.repeat(Math.max(0, this.lives)), 14, 42);
    if (this.bannerFor > 0) {
      ctx.globalAlpha = Math.min(1, this.bannerFor);
      ctx.fillStyle = this.banner === 'BOSS!' ? '#f87171' : '#fde68a';
      ctx.font = '800 48px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(this.banner, VW / 2, VH * 0.4);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  protected hookExtras(): Record<string, unknown> {
    return {
      player: { x: this.shipX, y: this.shipY, z: 0 }, lives: this.lives, wave: this.wave,
      enemies: this.enemies.length + (this.boss ? 1 : 0),
    };
  }
}

export function mountSpaceShooterGame(root: HTMLElement, options: SpaceShooterGameOptions = {}): SpaceShooterGame {
  return new SpaceShooterGame(root, options);
}
`;

/** The space shooter starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateSpaceShooterStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [SPACE_SHOOTER_STARTER_PATH]: SPACE_SHOOTER_STARTER }, dependencies: [], instructions: '' };
}
