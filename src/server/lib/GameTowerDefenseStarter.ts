/**
 * 🏰 THE TOWER DEFENSE STARTER — a ready, playable tower-defense map on the 2D canvas stage.
 *
 * The rules already lived in src/game/genres/towerDefense.ts. This starter draws the map, lets the player tap a
 * build tile to place the selected tower, start waves, and survive. Keyboard + tap. Start / pause / win / lose.
 *
 * Plain TypeScript inside a template string (no backticks, no dollar-brace).
 */

export const TOWER_DEFENSE_STARTER_PATH = 'src/game/towerdefense/TowerDefenseGame.ts';

export const TOWER_DEFENSE_MAP: readonly string[] = [
  'S...##########',
  '###.##########',
  '###.##########',
  '###......#####',
  '########.#####',
  '########.#####',
  '########.....E',
];

export const TOWER_DEFENSE_STARTER = String.raw`// THE TOWER DEFENSE STARTER — tap a build tile to place the selected tower, tap Start wave, survive every wave.
import { PuzzleBase, type PuzzleBaseOptions } from '../runner2d/canvasStage';
import { createTowerDefense, placeTower, startWave, stepTowerDefense, TOWERS, type TowerDefense, type TdEvent } from '../genres/towerDefense';
import { addScore, resetRun } from '../core/state';

export interface TowerDefenseGameOptions extends PuzzleBaseOptions {
  title?: string;
  map?: string[];
  waves?: number;
}

const MAP = [
  'S...##########',
  '###.##########',
  '###.##########',
  '###......#####',
  '########.#####',
  '########.#####',
  '########.....E',
];
const KINDS = ['arrow', 'cannon', 'frost', 'sniper'] as const;
const VW = 900, VH = 520;

export class TowerDefenseGame extends PuzzleBase {
  private td: TowerDefense;
  private kind: (typeof KINDS)[number] = 'arrow';
  private note = '';
  private noteFor = 0;
  private readonly map: string[];
  private readonly waves: number;

  constructor(root: HTMLElement, options: TowerDefenseGameOptions = {}) {
    super(root, { hint: 'Tap a dark tile to place a tower. Pick a tower at the bottom. Start the wave when you are ready.', background: '#14532d', ...options }, options.title ?? 'Tower Defense');
    this.map = options.map ?? MAP;
    this.waves = options.waves ?? 8;
    this.td = createTowerDefense({ map: this.map, money: 180, lives: 15, waves: this.waves, breakSeconds: 6 });
    this.canvas.addEventListener('pointerup', (e) => this.onBoardTap(e));
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  protected reset(): void {
    resetRun();
    this.td = createTowerDefense({ map: this.map, money: 180, lives: 15, waves: this.waves, breakSeconds: 6 });
    this.kind = 'arrow'; this.note = ''; this.noteFor = 0;
  }

  private tileSize(): { ox: number; oy: number; s: number } {
    const s = Math.min((VW - 40) / this.td.width, (VH - 120) / this.td.height);
    return { ox: (VW - s * this.td.width) / 2, oy: 56, s };
  }

  private onBoardTap(e: PointerEvent): void {
    if (this.status !== 'playing') return;
    const r = this.canvas.getBoundingClientRect();
    const lx = (e.clientX - r.left) / r.width * this.cssW;
    const ly = (e.clientY - r.top) / r.height * this.cssH;
    const scale = Math.min(this.cssW / VW, this.cssH / VH);
    const ox = (this.cssW - VW * scale) / 2, oy = (this.cssH - VH * scale) / 2;
    const x = (lx - ox) / scale, y = (ly - oy) / scale;
    if (y > VH - 52) {
      const i = Math.floor((x - 20) / 140);
      if (i >= 0 && i < KINDS.length) this.kind = KINDS[i];
      if (x > VW - 180) startWave(this.td);
      return;
    }
    const t = this.tileSize();
    const cx = Math.floor((x - t.ox) / t.s), cy = Math.floor((y - t.oy) / t.s);
    const placed = placeTower(this.td, this.kind, cx, cy);
    this.note = placed ? this.kind + ' placed' : 'Cannot place there';
    this.noteFor = 1;
  }

  protected update(dt: number): void {
    try {
      const events = stepTowerDefense(this.td, dt);
      for (const e of events) this.onEvent(e);
      if (this.noteFor > 0) this.noteFor -= dt;
      if (this.td.result === 'won') this.setStatus('won');
      if (this.td.result === 'lost') this.setStatus('gameover');
    } catch {
      this.setStatus('gameover');
    }
  }

  private onEvent(e: TdEvent): void {
    if (e.type === 'killed') addScore(e.reward * 10);
    if (e.type === 'wave-start') { this.note = 'Wave ' + e.wave; this.noteFor = 1.2; }
    if (e.type === 'leaked') { this.note = 'Leaked! Lives ' + e.lives; this.noteFor = 1; }
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const w = this.cssW, h = this.cssH;
    ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, w, h);
    const scale = Math.min(w / VW, h / VH);
    ctx.save();
    ctx.translate((w - VW * scale) / 2, (h - VH * scale) / 2);
    ctx.scale(scale, scale);
    const t = this.tileSize();
    for (let y = 0; y < this.td.height; y++) for (let x = 0; x < this.td.width; x++) {
      const ch = this.td.tiles[y][x];
      ctx.fillStyle = ch === '#' ? '#365314' : ch === 'S' ? '#1d4ed8' : ch === 'E' ? '#b91c1c' : '#a16207';
      ctx.fillRect(t.ox + x * t.s + 1, t.oy + y * t.s + 1, t.s - 2, t.s - 2);
    }
    for (const tower of this.td.towers) {
      ctx.fillStyle = tower.spec.kind === 'frost' ? '#67e8f9' : tower.spec.kind === 'cannon' ? '#fb923c' : tower.spec.kind === 'sniper' ? '#c4b5fd' : '#fde68a';
      ctx.beginPath(); ctx.arc(t.ox + (tower.x + 0.5) * t.s, t.oy + (tower.y + 0.5) * t.s, t.s * 0.32, 0, Math.PI * 2); ctx.fill();
    }
    for (const e of this.td.enemies) {
      ctx.fillStyle = e.spec.flying ? '#f9a8d4' : '#f8fafc';
      ctx.beginPath(); ctx.arc(t.ox + (e.x + 0.5) * t.s, t.oy + (e.y + 0.5) * t.s, t.s * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22c55e'; ctx.fillRect(t.ox + e.x * t.s, t.oy + e.y * t.s, t.s * (e.hp / e.maxHp), 4);
    }
    for (const shot of this.td.shots) {
      ctx.strokeStyle = '#fef08a'; ctx.beginPath();
      ctx.moveTo(t.ox + (shot.x + 0.5) * t.s, t.oy + (shot.y + 0.5) * t.s);
      const enemy = this.td.enemies.find((en) => en.id === shot.to);
      if (enemy) ctx.lineTo(t.ox + (enemy.x + 0.5) * t.s, t.oy + (enemy.y + 0.5) * t.s);
      ctx.stroke();
    }
    ctx.fillStyle = '#ecfccb'; ctx.font = '700 20px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('Money ' + this.td.money + '   Lives ' + this.td.lives + '   Wave ' + this.td.wave + '/' + this.td.waves, 20, 32);
    if (this.noteFor > 0) { ctx.textAlign = 'center'; ctx.fillText(this.note, VW / 2, 32); }
    KINDS.forEach((k, i) => {
      ctx.fillStyle = this.kind === k ? '#facc15' : '#334155';
      ctx.fillRect(20 + i * 140, VH - 48, 128, 36);
      ctx.fillStyle = '#0f172a'; ctx.font = '700 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(k + ' ' + TOWERS[k].cost, 84 + i * 140, VH - 25);
    });
    ctx.fillStyle = '#22c55e'; ctx.fillRect(VW - 170, VH - 48, 150, 36);
    ctx.fillStyle = '#052e16'; ctx.fillText(this.td.waveActive ? 'Wave running' : 'Start wave', VW - 95, VH - 25);
    ctx.restore();
  }

  protected hookExtras(): Record<string, unknown> {
    return { player: { x: 0, y: 0, z: 0 }, money: this.td.money, lives: this.td.lives, wave: this.td.wave, enemies: this.td.enemies.length };
  }
}

export function mountTowerDefenseGame(root: HTMLElement, options: TowerDefenseGameOptions = {}): TowerDefenseGame {
  return new TowerDefenseGame(root, options);
}
`;

export function generateTowerDefenseStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [TOWER_DEFENSE_STARTER_PATH]: TOWER_DEFENSE_STARTER }, dependencies: [], instructions: '' };
}
