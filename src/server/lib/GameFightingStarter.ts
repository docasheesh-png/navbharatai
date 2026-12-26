/**
 * 🥊 THE FIGHTING STARTER — a ready, playable one-on-one fight drawn on the 2D canvas stage.
 *
 * The rules already lived in src/game/genres/fighting.ts (startup / active / recovery, hit-stun, combos, blocking,
 * throws, specials, rounds). Nothing drew them, so a fighting request left the builder to invent the fight. This
 * starter draws that match, reads keyboard + touch, and owns start / pause / KO / Play again.
 *
 * Plain TypeScript inside a template string (no backticks, no dollar-brace).
 */

export const FIGHTING_STARTER_PATH = 'src/game/fighting/FightingGame.ts';

export const FIGHTING_STARTER = String.raw`// THE FIGHTING STARTER — a ready one-on-one fight. Move with A/D or the Left / Right pads, crouch with S,
// punch F / J, kick Space, throw E, sweep R, block Shift. Best of three rounds against the computer.
import { PuzzleBase, type PuzzleBaseOptions } from '../runner2d/canvasStage';
import { createMatch, stepMatch, readFighterInput, roundSeconds, type Match, type FightEvent } from '../genres/fighting';
import { addScore, resetRun, state } from '../core/state';

export interface FightingGameOptions extends PuzzleBaseOptions {
  title?: string;
  seed?: number;
}

const VW = 900, VH = 480;
const GROUND = 360;
const SCALE = 58;

export class FightingGame extends PuzzleBase {
  private match: Match;
  private flash = 0;
  private banner = '';
  private bannerFor = 0;
  private shake = 0;
  private readonly seed: number;

  constructor(root: HTMLElement, options: FightingGameOptions = {}) {
    super(root, { hint: 'A D move, S crouch, F punch, Space kick, E throw, Shift block. Best of three.', background: '#1e1b4b', ...options }, options.title ?? 'Fight');
    this.seed = (options.seed ?? 1) >>> 0;
    this.match = createMatch({ ai: 'normal', maxHp: 100, seed: this.seed });
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  protected reset(): void {
    resetRun();
    this.match = createMatch({ ai: 'normal', maxHp: 100, seed: this.seed });
    this.flash = 0; this.banner = ''; this.bannerFor = 0; this.shake = 0;
  }

  protected update(dt: number): void {
    try {
      if (this.match.pause > 0) { stepMatch(this.match, {}); return; }
      const input = readFighterInput(this.input);
      const events = stepMatch(this.match, input);
      for (const e of events) this.onEvent(e);
      if (this.flash > 0) this.flash -= dt;
      if (this.bannerFor > 0) this.bannerFor -= dt;
      if (this.shake > 0) this.shake -= dt;
      if (this.match.over) {
        if (this.match.winner === 'p1') { addScore(1000); this.setStatus('won'); }
        else this.setStatus('gameover');
      }
    } catch {
      this.setStatus('gameover');
    }
  }

  private onEvent(e: FightEvent): void {
    if (e.type === 'hit') { this.flash = 0.12; this.shake = 0.18; this.banner = e.combo > 1 ? e.combo + ' HIT' : e.move; this.bannerFor = 0.6; addScore(e.damage * 10); }
    if (e.type === 'blocked') { this.banner = 'BLOCK'; this.bannerFor = 0.4; }
    if (e.type === 'ko' || e.type === 'timeout') { this.banner = e.type === 'ko' ? 'KO' : 'TIME'; this.bannerFor = 1.2; }
    if (e.type === 'round') { this.banner = 'ROUND ' + this.match.round; this.bannerFor = 1; }
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const w = this.cssW, h = this.cssH;
    ctx.save();
    const sx = this.shake > 0 ? (Math.random() - 0.5) * 8 : 0;
    ctx.translate(sx, 0);
    ctx.fillStyle = '#1e1b4b'; ctx.fillRect(0, 0, w, h);
    const scaleX = w / VW, scaleY = h / VH, s = Math.min(scaleX, scaleY);
    ctx.translate((w - VW * s) / 2, (h - VH * s) / 2);
    ctx.scale(s, s);
    ctx.fillStyle = '#312e81'; ctx.fillRect(40, GROUND, VW - 80, 18);
    this.drawFighter(ctx, this.match.p1, '#38bdf8');
    this.drawFighter(ctx, this.match.p2, '#fb7185');
    this.bar(ctx, 40, 24, this.match.p1.hp, this.match.p1.maxHp, '#38bdf8');
    this.bar(ctx, VW - 340, 24, this.match.p2.hp, this.match.p2.maxHp, '#fb7185');
    ctx.fillStyle = '#f8fafc'; ctx.font = '800 28px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(String(roundSeconds(this.match)), VW / 2, 48);
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText('Rounds ' + this.match.p1.rounds + ' - ' + this.match.p2.rounds, VW / 2, 74);
    if (this.bannerFor > 0) { ctx.font = '800 36px system-ui, sans-serif'; ctx.fillText(this.banner, VW / 2, 120); }
    if (this.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(0, 0, VW, VH); }
    ctx.restore();
  }

  private bar(ctx: CanvasRenderingContext2D, x: number, y: number, hp: number, max: number, color: string): void {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(x, y, 300, 18);
    ctx.fillStyle = color; ctx.fillRect(x, y, 300 * Math.max(0, hp) / Math.max(1, max), 18);
  }

  private drawFighter(ctx: CanvasRenderingContext2D, f: Match['p1'], color: string): void {
    const x = VW / 2 + f.x * SCALE;
    const crouch = f.crouching || f.state === 'crouch';
    const h = crouch ? 70 : 110;
    const y = GROUND - h;
    ctx.fillStyle = f.state === 'hitstun' ? '#fff' : color;
    ctx.fillRect(x - 22, y, 44, h);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(x + f.facing * 8, y + 18, 6, 0, Math.PI * 2); ctx.fill();
    if (f.state === 'attack' && f.move) {
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x + f.facing * 22, y + 40); ctx.lineTo(x + f.facing * (22 + f.move.range * SCALE), y + 40); ctx.stroke();
    }
  }

  protected hookExtras(): Record<string, unknown> {
    return { player: { x: this.match.p1.x, y: 0, z: 0 }, p1hp: this.match.p1.hp, p2hp: this.match.p2.hp, round: this.match.round };
  }
}

export function mountFightingGame(root: HTMLElement, options: FightingGameOptions = {}): FightingGame {
  return new FightingGame(root, options);
}
`;

export function generateFightingStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [FIGHTING_STARTER_PATH]: FIGHTING_STARTER }, dependencies: [], instructions: '' };
}
