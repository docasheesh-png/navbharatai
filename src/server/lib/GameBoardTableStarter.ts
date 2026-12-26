/**
 * 🎲 THE BOARD TABLE STARTER — a ready, playable table for the India games pack.
 *
 * Chess, Ludo, Snakes & Ladders, carrom, Teen Patti, match-3 and Business already had tested rules. The builder
 * still had to draw the board and wire every tap, so a family game often arrived as rules with no table. This
 * starter draws the named game and plays those engines. Tap / drag. Start / pause / win / Play again.
 *
 * Plain TypeScript inside a template string (no backticks, no dollar-brace).
 */

export type BoardTableMode = 'chess' | 'ludo' | 'snakes' | 'carrom' | 'teenpatti' | 'match3' | 'business';

export const BOARD_TABLE_STARTER_PATH = 'src/game/board/BoardTableGame.ts';
export const BOARD_TABLE_MODE_PATH = 'src/game/board/tableMode.ts';

export function boardTableModeFile(mode: BoardTableMode): string {
  return '// Written by NavBharatAI from the user\'s request. The board table reads this so the mounted game is the one asked for.\n'
    + 'export type BoardTableMode = \'chess\' | \'ludo\' | \'snakes\' | \'carrom\' | \'teenpatti\' | \'match3\' | \'business\';\n'
    + 'export const BOARD_TABLE_MODE: BoardTableMode = \'' + mode + '\';\n';
}

export const BOARD_TABLE_STARTER = String.raw`// THE BOARD TABLE STARTER — plays one India-pack game on a canvas table.
import { PuzzleBase, type PuzzleBaseOptions } from '../runner2d/canvasStage';
import { createRng, rollDie } from './dice';
import { createChess, movesFrom, play, status as chessStatus, bestMove, colourOf, type ChessState } from './chess';
import { createLudo, legalMoves, move as ludoMove, pass as ludoPass, chooseMove, cellOf, type LudoState } from './ludo';
import { createSnakes, takeTurn, squareCell, type SnakesState } from './snakes';
import { createCarrom, placeStriker, shoot, BOARD, BASELINE, type CarromState } from './carrom';
import { createDeck, shuffleCards, deal, cardName, teenPattiHand, compareTeenPatti, type Card } from './cards';
import { createMatch3, swapTiles, hint, type Match3State } from './match3';
import { createBusiness, roll as rollBusiness, buy, decline, endTurn, computerTurn, type BusinessState } from './business';
import { addScore, resetRun, state } from '../core/state';
import { BOARD_TABLE_MODE } from './tableMode';

export type BoardTableMode = 'chess' | 'ludo' | 'snakes' | 'carrom' | 'teenpatti' | 'match3' | 'business';

export interface BoardTableGameOptions extends PuzzleBaseOptions {
  mode?: BoardTableMode;
  title?: string;
  seed?: number;
  ludoPlayers?: number;
}

const VW = 900, VH = 560;
const GLYPH: Record<string, string> = { K: 'K', Q: 'Q', R: 'R', B: 'B', N: 'N', P: 'P', k: 'k', q: 'q', r: 'r', b: 'b', n: 'n', p: 'p' };

export class BoardTableGame extends PuzzleBase {
  readonly mode: BoardTableMode;
  private readonly seed: number;
  private readonly ludoPlayers: number;
  private rng: () => number;
  private chess: ChessState = createChess();
  private chessPick: number | null = null;
  private ludo: LudoState = createLudo({ players: ['red', 'yellow'] });
  private ludoRoll = 0;
  private snakes: SnakesState = createSnakes({ players: 2 });
  private carrom: CarromState = createCarrom();
  private carromAim: { x: number; y: number } | null = null;
  private teenYou: Card[] = [];
  private teenCpu: Card[] = [];
  private teenShown = false;
  private teenNote = '';
  private match3: Match3State = createMatch3({ seed: 3 });
  private matchPick: { x: number; y: number } | null = null;
  private biz: BusinessState = createBusiness({ players: [{ name: 'You' }, { name: 'CPU', computer: true }], seed: 3 });
  private note = '';

  constructor(root: HTMLElement, options: BoardTableGameOptions = {}) {
    const mode = options.mode ?? BOARD_TABLE_MODE;
    super(root, { hint: hintFor(mode), background: '#1c1917', title: options.title ?? titleFor(mode), ...options }, titleFor(mode));
    this.mode = mode;
    this.seed = (options.seed ?? 11) >>> 0;
    this.ludoPlayers = Math.max(2, Math.min(4, options.ludoPlayers ?? 2));
    this.rng = createRng(this.seed);
    this.canvas.addEventListener('pointerup', (e) => this.onBoard(e));
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  protected reset(): void {
    resetRun();
    this.rng = createRng(this.seed);
    this.chess = createChess(); this.chessPick = null;
    const colours = (['red', 'green', 'yellow', 'blue'] as const).slice(0, this.ludoPlayers);
    this.ludo = createLudo({ players: [...colours] }); this.ludoRoll = 0;
    this.snakes = createSnakes({ players: 2 });
    this.carrom = createCarrom(); this.carromAim = null;
    this.dealTeen(); this.teenShown = false; this.teenNote = '';
    this.match3 = createMatch3({ seed: this.seed, moves: 25, target: 1500 }); this.matchPick = null;
    this.biz = createBusiness({ players: [{ name: 'You' }, { name: 'CPU', computer: true }], seed: this.seed });
    this.note = '';
  }

  private dealTeen(): void {
    const deck = shuffleCards(createDeck(), this.rng);
    const dealt = deal(deck, 3, 2);
    this.teenYou = dealt[0][0]; this.teenCpu = dealt[0][1];
  }

  private world(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const scale = Math.min(this.cssW / VW, this.cssH / VH);
    const ox = (this.cssW - VW * scale) / 2, oy = (this.cssH - VH * scale) / 2;
    return { x: ((e.clientX - r.left) / r.width * this.cssW - ox) / scale, y: ((e.clientY - r.top) / r.height * this.cssH - oy) / scale };
  }

  private onBoard(e: PointerEvent): void {
    if (state.status !== 'playing') return;
    const p = this.world(e);
    try {
      if (this.mode === 'chess') this.tapChess(p);
      else if (this.mode === 'ludo') this.tapLudo(p);
      else if (this.mode === 'snakes') this.tapSnakes();
      else if (this.mode === 'carrom') this.tapCarrom(p);
      else if (this.mode === 'teenpatti') this.tapTeen(p);
      else if (this.mode === 'match3') this.tapMatch(p);
      else if (this.mode === 'business') this.tapBiz(p);
    } catch {
      this.note = 'That move was refused.';
    }
  }

  private tapChess(p: { x: number; y: number }): void {
    if (this.chess.turn !== 'w') return;
    const size = 56, ox = 226, oy = 48;
    const file = Math.floor((p.x - ox) / size), rank = 7 - Math.floor((p.y - oy) / size);
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return;
    const sq = rank * 8 + file;
    if (this.chessPick === null) {
      if (colourOf(this.chess.board[sq]) === 'w') this.chessPick = sq;
      return;
    }
    const moves = movesFrom(this.chess, this.chessPick).filter((m) => m.to === sq);
    if (!moves.length) { this.chessPick = colourOf(this.chess.board[sq]) === 'w' ? sq : null; return; }
    const chosen = moves.find((m) => m.promotion === 'q') ?? moves[0];
    this.chess = play(this.chess, chosen);
    this.chessPick = null;
    this.afterChess();
  }

  private afterChess(): void {
    const st = chessStatus(this.chess);
    if (st !== 'playing') { this.finishChess(st); return; }
    const cpu = bestMove(this.chess, 2);
    if (cpu) this.chess = play(this.chess, cpu);
    this.finishChess(chessStatus(this.chess));
  }

  private finishChess(st: string): void {
    if (st === 'playing') return;
    if (st === 'checkmate' && this.chess.turn === 'b') { addScore(500); this.setStatus('won'); }
    else if (st === 'checkmate') this.setStatus('gameover');
    else this.setStatus('won');
  }

  private tapLudo(p: { x: number; y: number }): void {
    if (this.ludo.players[this.ludo.turn].colour !== 'red' && this.ludo.turn !== 0) return;
    if (p.y > 500) { this.rollLudo(); return; }
    if (!this.ludoRoll) return;
    const size = 30, ox = 225, oy = 40;
    const col = Math.floor((p.x - ox) / size), row = Math.floor((p.y - oy) / size);
    const legal = legalMoves(this.ludo, this.ludoRoll);
    for (const t of legal) {
      const cell = cellOf(this.ludo.players[this.ludo.turn].colour, this.ludo.players[this.ludo.turn].tokens[t], t);
      if (cell.col === col && cell.row === row) {
        const r = ludoMove(this.ludo, t, this.ludoRoll);
        this.ludo = r.state;
        if (r.won) { addScore(400); this.setStatus('won'); return; }
        if (!r.extraTurn) this.ludoRoll = 0;
        this.cpuLudo();
        return;
      }
    }
  }

  private rollLudo(): void {
    if (this.ludo.over || this.ludoRoll) return;
    this.ludoRoll = rollDie(this.rng);
    const legal = legalMoves(this.ludo, this.ludoRoll);
    if (!legal.length) { this.ludo = ludoPass(this.ludo, this.ludoRoll).state; this.ludoRoll = 0; this.cpuLudo(); }
  }

  private cpuLudo(): void {
    let guard = 0;
    while (!this.ludo.over && this.ludo.turn !== 0 && guard++ < 24) {
      const roll = rollDie(this.rng);
      const pick = chooseMove(this.ludo, roll);
      if (pick === null) this.ludo = ludoPass(this.ludo, roll).state;
      else {
        const r = ludoMove(this.ludo, pick, roll);
        this.ludo = r.state;
        if (r.extraTurn) continue;
      }
    }
    if (this.ludo.over) {
      if (this.ludo.ranking[0] === 'red') { addScore(400); this.setStatus('won'); }
      else this.setStatus('gameover');
    }
  }

  private tapSnakes(): void {
    if (this.snakes.winner !== null) return;
    if (this.snakes.turn !== 0) return;
    const r = takeTurn(this.snakes, rollDie(this.rng));
    this.snakes = r.state;
    this.note = r.via ? r.via : '';
    if (r.won) { addScore(300); this.setStatus('won'); return; }
    if (!r.extraTurn) this.cpuSnakes();
  }

  private cpuSnakes(): void {
    let guard = 0;
    while (this.snakes.winner === null && this.snakes.turn !== 0 && guard++ < 8) {
      const r = takeTurn(this.snakes, rollDie(this.rng));
      this.snakes = r.state;
      if (r.won) { this.setStatus('gameover'); return; }
      if (!r.extraTurn) break;
    }
  }

  private tapCarrom(p: { x: number; y: number }): void {
    if (this.carrom.over || this.carrom.turn !== 0) return;
    const cx = VW / 2, cy = VH / 2 - 10, scale = 0.55;
    const bx = (p.x - cx) / scale, by = (cy - p.y) / scale;
    if (Math.abs(by - BASELINE) < 40) { this.carrom = placeStriker(this.carrom, bx); return; }
    const striker = this.carrom.discs.find((d) => d.kind === 'striker')!;
    const angle = Math.atan2(-(p.y - (cy - striker.y * scale)), p.x - (cx + striker.x * scale));
    const power = Math.min(1, Math.hypot(p.x - (cx + striker.x * scale), p.y - (cy - striker.y * scale)) / 180);
    const shot = shoot(this.carrom, angle, Math.max(0.25, power));
    this.carrom = shot.state;
    this.note = shot.message;
    if (this.carrom.over) {
      if (this.carrom.winner === 0) { addScore(this.carrom.points * 20); this.setStatus('won'); }
      else this.setStatus('gameover');
      return;
    }
    if (this.carrom.turn === 1) this.cpuCarrom();
  }

  private cpuCarrom(): void {
    if (this.carrom.over) return;
    this.carrom = placeStriker(this.carrom, (this.rng() * 2 - 1) * 120);
    const shot = shoot(this.carrom, Math.PI / 2 + (this.rng() - 0.5) * 0.6, 0.55 + this.rng() * 0.3);
    this.carrom = shot.state;
    if (this.carrom.over) {
      if (this.carrom.winner === 0) this.setStatus('won');
      else this.setStatus('gameover');
    }
  }

  private tapTeen(p: { x: number; y: number }): void {
    if (p.y < 400) { this.teenShown = true; return; }
    this.teenShown = true;
    const cmp = compareTeenPatti(this.teenYou, this.teenCpu);
    this.teenNote = teenPattiHand(this.teenYou).name + ' vs ' + teenPattiHand(this.teenCpu).name;
    if (cmp > 0) { addScore(150); this.setStatus('won'); }
    else if (cmp < 0) this.setStatus('gameover');
    else this.note = 'Tie — deal again with Play again after a loss, or tap Show to redeal.';
    if (cmp === 0) { this.dealTeen(); this.teenShown = false; }
  }

  private tapMatch(p: { x: number; y: number }): void {
    const size = 48, ox = 258, oy = 70;
    const x = Math.floor((p.x - ox) / size), y = Math.floor((p.y - oy) / size);
    if (x < 0 || y < 0 || x >= this.match3.width || y >= this.match3.height) {
      if (p.y > 500) { const h = hint(this.match3); if (h) this.note = 'Hint ready'; }
      return;
    }
    if (!this.matchPick) { this.matchPick = { x, y }; return; }
    const r = swapTiles(this.match3, this.matchPick, { x, y });
    this.matchPick = null;
    if (!r.ok) { this.note = r.reason ?? 'No match'; return; }
    this.match3 = r.state;
    addScore(r.steps.reduce((n, s) => n + s.points, 0));
    if (this.match3.status === 'won') this.setStatus('won');
    if (this.match3.status === 'lost') this.setStatus('gameover');
  }

  private tapBiz(p: { x: number; y: number }): void {
    if (this.biz.phase === 'over') return;
    if (this.biz.players[this.biz.turn].computer) { this.cpuBiz(); return; }
    if (p.y < 480) return;
    if (this.biz.phase === 'roll') {
      const r = rollBusiness(this.biz, rollDie(this.rng), rollDie(this.rng));
      this.biz = r.state; this.note = r.events.map((e) => e.type).join(', ');
    } else if (this.biz.phase === 'buy') {
      const r = p.x < VW / 2 ? buy(this.biz) : decline(this.biz);
      this.biz = r.state;
    } else if (this.biz.phase === 'end') {
      this.biz = endTurn(this.biz).state;
    }
    this.cpuBiz();
    if (this.biz.phase === 'over') {
      if (this.biz.winner === 0) { addScore(600); this.setStatus('won'); }
      else this.setStatus('gameover');
    }
  }

  private cpuBiz(): void {
    let guard = 0;
    while (this.biz.phase !== 'over' && this.biz.players[this.biz.turn].computer && guard++ < 12) {
      this.biz = computerTurn(this.biz, this.rng).state;
    }
  }

  protected update(_dt: number): void {
    if (this.mode === 'ludo' && this.ludo.turn !== 0) this.cpuLudo();
    if (this.mode === 'snakes' && this.snakes.turn !== 0 && this.snakes.winner === null) this.cpuSnakes();
    if (this.mode === 'business' && this.biz.players[this.biz.turn]?.computer) this.cpuBiz();
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const w = this.cssW, h = this.cssH;
    ctx.fillStyle = '#1c1917'; ctx.fillRect(0, 0, w, h);
    const scale = Math.min(w / VW, h / VH);
    ctx.save();
    ctx.translate((w - VW * scale) / 2, (h - VH * scale) / 2);
    ctx.scale(scale, scale);
    if (this.mode === 'chess') this.drawChess(ctx);
    else if (this.mode === 'ludo') this.drawLudo(ctx);
    else if (this.mode === 'snakes') this.drawSnakes(ctx);
    else if (this.mode === 'carrom') this.drawCarrom(ctx);
    else if (this.mode === 'teenpatti') this.drawTeen(ctx);
    else if (this.mode === 'match3') this.drawMatch(ctx);
    else this.drawBiz(ctx);
    if (this.note) { ctx.fillStyle = '#fde68a'; ctx.font = '600 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(this.note, VW / 2, VH - 12); }
    ctx.restore();
  }

  private drawChess(ctx: CanvasRenderingContext2D): void {
    const size = 56, ox = 226, oy = 48;
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      ctx.fillStyle = (r + f) % 2 ? '#b45309' : '#fde68a';
      ctx.fillRect(ox + f * size, oy + (7 - r) * size, size, size);
      const sq = r * 8 + f;
      if (this.chessPick === sq) { ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 3; ctx.strokeRect(ox + f * size + 2, oy + (7 - r) * size + 2, size - 4, size - 4); }
      const piece = this.chess.board[sq];
      if (piece) { ctx.fillStyle = colourOf(piece) === 'w' ? '#fff' : '#111'; ctx.font = '800 28px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(GLYPH[piece] ?? piece, ox + f * size + 28, oy + (7 - r) * size + 36); }
    }
    ctx.fillStyle = '#f8fafc'; ctx.font = '700 18px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(this.chess.turn === 'w' ? 'Your move' : 'Computer', 24, 32);
  }

  private drawLudo(ctx: CanvasRenderingContext2D): void {
    const size = 30, ox = 225, oy = 40;
    ctx.fillStyle = '#44403c'; ctx.fillRect(ox, oy, size * 15, size * 15);
    const colors: Record<string, string> = { red: '#ef4444', green: '#22c55e', yellow: '#eab308', blue: '#3b82f6' };
    for (const pl of this.ludo.players) {
      ctx.fillStyle = colors[pl.colour];
      pl.tokens.forEach((prog, t) => {
        const cell = cellOf(pl.colour, prog, t);
        ctx.beginPath(); ctx.arc(ox + cell.col * size + 15, oy + cell.row * size + 15, 10, 0, Math.PI * 2); ctx.fill();
      });
    }
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(350, 510, 200, 36);
    ctx.fillStyle = '#111'; ctx.font = '800 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(this.ludoRoll ? 'Rolled ' + this.ludoRoll : 'Roll', 450, 534);
  }

  private drawSnakes(ctx: CanvasRenderingContext2D): void {
    const size = 44, ox = 230, oy = 40;
    for (let n = 1; n <= 100; n++) {
      const c = squareCell(n);
      ctx.fillStyle = n % 2 ? '#fef3c7' : '#fde68a';
      ctx.fillRect(ox + c.col * size, oy + c.row * size, size - 1, size - 1);
      ctx.fillStyle = '#78716c'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(String(n), ox + c.col * size + 3, oy + c.row * size + 12);
    }
    ctx.fillStyle = '#2563eb';
    const a = this.snakes.positions[0] > 0 ? squareCell(this.snakes.positions[0]) : { col: 0, row: 9 };
    ctx.beginPath(); ctx.arc(ox + a.col * size + 16, oy + a.row * size + 28, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dc2626';
    const b = this.snakes.positions[1] > 0 ? squareCell(this.snakes.positions[1]) : { col: 0, row: 9 };
    ctx.beginPath(); ctx.arc(ox + b.col * size + 30, oy + b.row * size + 28, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.font = '700 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Tap to roll', VW / 2, VH - 28);
  }

  private drawCarrom(ctx: CanvasRenderingContext2D): void {
    const cx = VW / 2, cy = VH / 2 - 10, scale = 0.55;
    ctx.fillStyle = '#d6d3d1'; ctx.fillRect(cx - BOARD * scale / 2, cy - BOARD * scale / 2, BOARD * scale, BOARD * scale);
    for (const d of this.carrom.discs) {
      if (d.pocketed) continue;
      ctx.fillStyle = d.kind === 'queen' ? '#e11d48' : d.kind === 'striker' ? '#1d4ed8' : d.kind === 'white' ? '#fafaf9' : '#1c1917';
      ctx.beginPath(); ctx.arc(cx + d.x * scale, cy - d.y * scale, d.r * scale, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#f8fafc'; ctx.font = '700 16px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Slide the striker on the baseline, then tap to aim and shoot', VW / 2, 28);
  }

  private drawTeen(ctx: CanvasRenderingContext2D): void {
    const drawHand = (cards: Card[], y: number, hide: boolean) => {
      cards.forEach((c, i) => {
        ctx.fillStyle = '#fafaf9'; ctx.fillRect(240 + i * 140, y, 120, 160);
        ctx.fillStyle = '#111'; ctx.font = '800 22px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(hide ? '?' : cardName(c), 300 + i * 140, y + 88);
      });
    };
    drawHand(this.teenCpu, 40, !this.teenShown);
    drawHand(this.teenYou, 230, false);
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(350, 430, 200, 48);
    ctx.fillStyle = '#111'; ctx.font = '800 20px system-ui, sans-serif'; ctx.fillText('Show', 450, 460);
    if (this.teenNote) { ctx.fillStyle = '#f8fafc'; ctx.fillText(this.teenNote, VW / 2, 420); }
  }

  private drawMatch(ctx: CanvasRenderingContext2D): void {
    const palette = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
    const size = 48, ox = 258, oy = 70;
    for (let y = 0; y < this.match3.height; y++) for (let x = 0; x < this.match3.width; x++) {
      const t = this.match3.grid[y][x];
      ctx.fillStyle = palette[t.color] ?? '#334155';
      ctx.fillRect(ox + x * size + 2, oy + y * size + 2, size - 4, size - 4);
      if (this.matchPick && this.matchPick.x === x && this.matchPick.y === y) { ctx.strokeStyle = '#fff'; ctx.strokeRect(ox + x * size + 2, oy + y * size + 2, size - 4, size - 4); }
    }
    ctx.fillStyle = '#f8fafc'; ctx.font = '700 18px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('Score ' + this.match3.score + ' / ' + this.match3.target + '   Moves ' + this.match3.movesLeft, 24, 36);
  }

  private drawBiz(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#f8fafc'; ctx.font = '700 18px system-ui, sans-serif'; ctx.textAlign = 'left';
    this.biz.players.forEach((p, i) => ctx.fillText(p.name + '  Rs ' + p.cash + '  @ ' + this.biz.board[p.position].name, 40, 40 + i * 28));
    ctx.fillText('Phase: ' + this.biz.phase, 40, 120);
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(80, 490, 220, 44);
    ctx.fillRect(520, 490, 220, 44);
    ctx.fillStyle = '#111'; ctx.font = '800 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    const left = this.biz.phase === 'buy' ? 'Buy' : this.biz.phase === 'end' ? 'End turn' : 'Roll';
    ctx.fillText(left, 190, 518);
    ctx.fillText(this.biz.phase === 'buy' ? 'Skip' : 'Wait', 630, 518);
  }

  protected hookExtras(): Record<string, unknown> {
    return { player: { x: 0, y: 0, z: 0 }, mode: this.mode };
  }
}

function titleFor(mode: BoardTableMode): string {
  return ({ chess: 'Chess', ludo: 'Ludo', snakes: 'Snakes and Ladders', carrom: 'Carrom', teenpatti: 'Teen Patti', match3: 'Match 3', business: 'Business' })[mode];
}
function hintFor(mode: BoardTableMode): string {
  if (mode === 'chess') return 'Tap a piece, then a square. You play white against the computer.';
  if (mode === 'ludo') return 'Tap Roll, then tap a token that can move.';
  if (mode === 'snakes') return 'Tap the board to roll. Reach 100 exactly.';
  if (mode === 'carrom') return 'Tap the baseline to place the striker, then tap to aim and shoot.';
  if (mode === 'teenpatti') return 'Tap Show to reveal and compare hands. Points only.';
  if (mode === 'match3') return 'Tap two neighbouring tiles to swap them.';
  return 'Tap Roll, Buy or Skip, then End turn. Pretend money only.';
}

export function mountBoardTableGame(root: HTMLElement, options: BoardTableGameOptions = {}): BoardTableGame {
  return new BoardTableGame(root, options);
}
`;

export function generateBoardTableStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [BOARD_TABLE_STARTER_PATH]: BOARD_TABLE_STARTER, [BOARD_TABLE_MODE_PATH]: boardTableModeFile('chess') }, dependencies: [], instructions: '' };
}

/** Which board-table mode a request names. PURE. */
export function boardTableModeFor(request: string | null | undefined): BoardTableMode | null {
  const t = String(request ?? '');
  if (/\bmatch[-\s]?(?:3|three)\b|\bcandy\s*crush\b/i.test(t)) return 'match3';
  if (/\bchess\b|शतरंज/i.test(t)) return 'chess';
  if (/\bludo\b|लूडो/i.test(t)) return 'ludo';
  if (/\bsnakes?\s*(?:and|&|n)?\s*ladders?\b|\bsa+n+p\s*(?:aur\s*)?(?:seedhi|sidhi)\b|साँप|सांप/i.test(t) && /ladder|seedhi|sidhi|सीढ़ी/i.test(t)) return 'snakes';
  if (/\bcarrom\b|कैरम/i.test(t)) return 'carrom';
  if (/\bteen\s*patti\b|\btin\s*patti\b|तीन\s*पत्ती/i.test(t)) return 'teenpatti';
  if (/\b(?:business|vyapaa?r|monopoly)\b|व्यापार/i.test(t)) return 'business';
  if (/\b(?:board\s*game|card\s*game)\b/i.test(t)) return 'chess';
  return null;
}
