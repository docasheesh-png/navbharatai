/**
 * 🥁 THE RHYTHM STARTER (game-maker plan P3, E5 #6).
 *
 * A ready four-lane rhythm game, written by generate_game_runtime ONLY for a rhythm / piano-tiles / music-game request:
 * notes slide down the lanes in time with the beat, the player taps the lane (D F J K) as each note reaches the line.
 * Timing is judged on the AUDIO clock (AudioContext.currentTime), not the screen; perfect / good / miss with early or
 * late; combo, accuracy and grade; three songs written as readable step charts; a latency offset found by "Time the
 * beat" (a calibration for slow speakers and Bluetooth headphones), saved on the device. Stands on the 2D canvas stage
 * (a copy of the puzzle pack's puzzleBase.ts — to be shared once both are on main). Built ON the runtime.
 *
 * Each file is source text for the user's project. Plain TypeScript inside a template string (no backticks, no
 * dollar-brace).
 */

export const RHYTHM_STAGE_PATH = 'src/game/rhythm/canvasStage.ts';

export const RHYTHM_STAGE = String.raw`// 🎮 THE 2D CANVAS STAGE (game-maker plan P3). The base a ready 2D canvas starter stands on: a canvas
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
    if ((s === 'gameover' || s === 'won') && this.accuracyLine()) {
      const line = document.createElement('div');
      line.style.cssText = 'font:500 17px ' + FONT + ';opacity:.9;margin-top:-6px';
      line.textContent = this.accuracyLine();
      const again = [...box.querySelectorAll('button')].pop();
      if (again) box.insertBefore(line, again); else box.appendChild(line);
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

  /** A line under the score on the game-over screen (the rhythm starter shows accuracy and the best combo). */
  protected accuracyLine(): string { return ''; }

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

export const RHYTHM_STARTER_PATH = 'src/game/rhythm/RhythmGame.ts';

export const RHYTHM_STARTER = String.raw`// 🥁 THE RHYTHM STARTER — a ready four-lane rhythm game. Notes slide down the lanes in time with the beat; tap the lane
// (or press D F J K, or arrows / W A S D for lanes 1-4) as each note reaches the line. Judged on the AUDIO clock
// (AudioContext.currentTime), not the screen, so the beat and the judging agree; perfect / good / miss with early or late;
// combo, accuracy and grade; songs written as readable step charts (one character per half-beat); a latency offset the
// player finds with "Time the beat" (a calibration for slow speakers and Bluetooth headphones), saved on the device.
// Built ON the runtime (the fixed-step loop, input and score of the 2D canvas stage) — never a second loop.
import { PuzzleBase, type PuzzleBaseOptions } from './canvasStage';
import { addScore, resetRun, state } from '../core/state';

export interface RhythmGameOptions extends PuzzleBaseOptions {
  /** Songs to play. Default: the three built-in songs. */
  songs?: Record<string, RhythmSong>;
}

export interface RhythmSong {
  name: string;
  bpm: number;
  /** One line per lane, one character per half-beat: x = note, . = rest. Every line in a song is the same length. */
  lanes: string[];
  /** Tone of each lane's note (Hz). */
  tones: number[];
}

// ── OPTIONS — change any of these ─────────────────────────────────────────────
export const RHYTHM_OPTIONS = {
  perfectMs: 55,        // within this many milliseconds of the beat = perfect
  goodMs: 120,          // within this = good; later than this = miss
  lookAhead: 1.7,       // seconds a note is on screen before the line
  countInBeats: 4,      // beats of count-in before the first note
};

const KEYS: string[][] = [['KeyD', 'ArrowLeft', 'KeyA'], ['KeyF', 'ArrowDown', 'KeyS'], ['KeyJ', 'ArrowUp', 'KeyW'], ['KeyK', 'ArrowRight']];
const COLORS = ['#f43f5e', '#f59e0b', '#22c55e', '#38bdf8'];
const KEY_LABELS = ['D', 'F', 'J', 'K'];
const OFFSET_KEY = 'nb-rhythm-offset-ms';
const CAL_BPM = 100;
const CAL_BEATS = 12;

// ── SONGS — write new ones the same way ───────────────────────────────────────
export const RHYTHM_SONGS: Record<string, RhythmSong> = {
  dhol: { name: 'Dhol Steps', bpm: 100, tones: [196, 247, 294, 392], lanes: [
    'x...x...x...x...x.x.x...x...x...',
    '..x...x...x...x.....x...x.x.x...',
    '....x.......x.......x.......x.x.',
    '..........x...........x.....x...'] },
  rain: { name: 'Monsoon Run', bpm: 120, tones: [262, 330, 392, 523], lanes: [
    'x.x.x.x.....x.x.x.x.....x.x.x.x.',
    '.x.x.x.x...x.x.x.x.....x.x.x.x..',
    '........x.x.......x.x...........',
    '..........x.x.........x.x.....xx'] },
  train: { name: 'Night Train', bpm: 140, tones: [220, 277, 330, 440], lanes: [
    'x.......x.......x.x.....x.......',
    '..x...x.....x...x.....x...x...x.',
    '....x.......x.......x.......x...',
    '......x.x.......x.x.......x.x.xx'] },
};

// ── RULES — pure ──────────────────────────────────────────────────────────────
export type Hit = 'perfect' | 'good' | 'miss';
export interface RhythmNote { lane: number; time: number; hit?: Hit }

/** A song's notes in seconds from the start of the song clock (after the count-in), sorted by time then lane. */
export function chartFor(song: RhythmSong, countInBeats = RHYTHM_OPTIONS.countInBeats): RhythmNote[] {
  const beat = 60 / song.bpm, half = beat / 2, notes: RhythmNote[] = [];
  song.lanes.forEach((line, lane) => line.split('').forEach((ch, i) => { if (ch === 'x') notes.push({ lane, time: countInBeats * beat + i * half }); }));
  return notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
}

/** How a tap is judged by how far (ms, + = late) it was from its note. */
export function judge(deltaMs: number, o = RHYTHM_OPTIONS): Hit {
  const d = Math.abs(deltaMs);
  return d <= o.perfectMs ? 'perfect' : d <= o.goodMs ? 'good' : 'miss';
}

/** The note a tap in this lane at this time is for: the nearest unjudged one within the good window. */
export function noteFor(notes: RhythmNote[], lane: number, time: number, o = RHYTHM_OPTIONS): RhythmNote | null {
  let best: RhythmNote | null = null;
  for (const n of notes) {
    if (n.lane !== lane || n.hit) continue;
    const d = Math.abs(time - n.time) * 1000;
    if (d <= o.goodMs && (!best || d < Math.abs(time - best.time) * 1000)) best = n;
  }
  return best;
}

/** Accuracy 0–1: perfect counts 1, good ½, miss 0 (over every note of the chart). */
export function accuracy(notes: RhythmNote[]): number {
  if (!notes.length) return 0;
  return notes.reduce((s, n) => s + (n.hit === 'perfect' ? 1 : n.hit === 'good' ? 0.5 : 0), 0) / notes.length;
}

export const gradeFor = (acc: number): string => (acc >= 0.95 ? 'S' : acc >= 0.85 ? 'A' : acc >= 0.7 ? 'B' : acc >= 0.5 ? 'C' : 'D');

export const pointsFor = (hit: Hit, combo: number): number =>
  (hit === 'perfect' ? 100 : hit === 'good' ? 50 : 0) * (1 + Math.min(4, Math.floor(combo / 10)));

/**
 * The latency offset (ms) from calibration taps: each tap is matched to its nearest beat, offsets outside ±250 ms are
 * dropped, and the median of the rest is the answer. null when fewer than 3 taps remain.
 */
export function calibrationOffset(taps: number[], beats: number[]): number | null {
  const ds: number[] = [];
  for (const t of taps) {
    let best = Infinity;
    for (const b of beats) if (Math.abs(t - b) < Math.abs(best)) best = t - b;
    if (Math.abs(best) <= 0.25) ds.push(best * 1000);
  }
  if (ds.length < 3) return null;
  ds.sort((a, b) => a - b);
  const m = Math.floor(ds.length / 2);
  return Math.round(ds.length % 2 ? ds[m] : (ds[m - 1] + ds[m]) / 2);
}

function readOffset(): number {
  try { const n = parseInt(localStorage.getItem(OFFSET_KEY) || '', 10); return Number.isFinite(n) ? n : 0; } catch { return 0; }
}
function writeOffset(ms: number): void {
  try { localStorage.setItem(OFFSET_KEY, String(ms)); } catch { /* blocked storage: keep it for this visit */ }
}

const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

type Mode = 'song' | 'calibrate';

export class RhythmGame extends PuzzleBase {
  readonly songs: Record<string, RhythmSong>;
  private songId: string;
  private mode: Mode = 'song';
  private audio: AudioContext | null = null;
  private startAt = 0;               // audio-clock time of song time 0
  private silentStart = 0;           // page-clock time of song time 0, when the browser has no Web Audio
  private notes: RhythmNote[] = [];
  private songEnd = 0;
  private combo = 0;
  private maxCombo = 0;
  private flash = [0, 0, 0, 0];
  private last = '';
  private finished = false;
  private offsetMs = readOffset();
  private calTaps: number[] = [];
  private calBeats: number[] = [];
  private calResult: number | null = null;
  private panel: HTMLDivElement;
  private panelFor = '';

  constructor(root: HTMLElement, options: RhythmGameOptions = {}) {
    const songs = options.songs && Object.keys(options.songs).length ? options.songs : RHYTHM_SONGS;
    super(root, { hint: 'Tap the lane (D F J K) as each note reaches the line.', background: '#0f0a1e', ...options }, 'Rhythm');
    this.songs = songs;
    this.songId = Object.keys(songs)[0];
    this.panel = document.createElement('div');
    this.panel.style.cssText = 'position:absolute;left:0;right:0;bottom:8px;display:flex;flex-wrap:wrap;gap:8px;justify-content:center;z-index:5;font:600 15px ' + FONT + ';color:#fff';
    this.root.appendChild(this.panel);
    // Lane presses are timed on pointerdown (not pointerup): a rhythm tap must be judged when the finger lands.
    const down = (e: PointerEvent) => {
      if (state.status !== 'playing') return;
      const r = this.canvas.getBoundingClientRect();
      const lane = Math.min(3, Math.max(0, Math.floor(((e.clientX - r.left) / Math.max(1, r.width)) * 4)));
      this.press(lane);
    };
    this.canvas.addEventListener('pointerdown', down);
    this.cleanups.push(() => this.canvas.removeEventListener('pointerdown', down));
    const key = (e: KeyboardEvent) => {
      if (e.repeat || state.status !== 'playing') return;
      if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') return;
      const lane = KEYS.findIndex((codes) => codes.includes(e.code));
      if (lane >= 0) { e.preventDefault(); this.press(lane); }
    };
    window.addEventListener('keydown', key);
    this.cleanups.push(() => window.removeEventListener('keydown', key));
    const vis = () => { if (document.hidden && state.status === 'playing') this.togglePause(); };
    document.addEventListener('visibilitychange', vis);
    this.cleanups.push(() => document.removeEventListener('visibilitychange', vis));
    this.reset();
    this.setStatus('menu');
    this.startLoop();
  }

  private ensureAudio(): AudioContext | null {
    if (!this.audio) {
      try {
        const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        this.audio = C ? new C() : null;
      } catch { this.audio = null; }
    }
    if (this.audio && this.audio.state === 'suspended') void this.audio.resume().catch(() => { /* blocked */ });
    return this.audio;
  }

  private tone(freq: number, at: number, len = 0.12, vol = 0.06, type: OscillatorType = 'triangle'): void {
    const ctx = this.audio; if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + len);
    osc.connect(gain); gain.connect(ctx.destination); osc.start(at); osc.stop(at + len);
  }

  /** Song time in seconds on the audio clock, moved by the saved latency offset (the page clock when there is no audio). */
  private songTime(): number {
    const ctx = this.audio;
    if (!ctx) return (performance.now() - this.silentStart) / 1000;
    return ctx.currentTime - this.startAt - this.offsetMs / 1000;
  }

  protected reset(): void {
    resetRun();
    this.combo = 0;
    this.maxCombo = 0;
    this.last = '';
    this.finished = false;
    this.flash = [0, 0, 0, 0];
    const ctx = this.ensureAudio();
    if (this.mode === 'calibrate') {
      this.notes = [];
      const beat = 60 / CAL_BPM;
      this.calTaps = [];
      this.calBeats = [];
      this.startAt = ctx ? ctx.currentTime + 0.2 : 0;
    this.silentStart = performance.now() + 200;
      for (let b = 0; b < CAL_BEATS; b++) {
        const t = 1 + b * beat;
        this.calBeats.push(t);
        if (ctx) this.tone(b % 4 === 0 ? 880 : 660, this.startAt + t, 0.08, 0.12, 'square');
      }
      this.songEnd = 1 + CAL_BEATS * beat;
      return;
    }
    const song = this.songs[this.songId];
    this.notes = chartFor(song);
    const beat = 60 / song.bpm;
    this.startAt = ctx ? ctx.currentTime + 0.2 : 0;
    this.silentStart = performance.now() + 200;
    const lastNote = this.notes.length ? this.notes[this.notes.length - 1].time : 0;
    this.songEnd = lastNote + beat * 2;
    if (ctx) {
      // Count-in clicks, the backing beat and each note's tone, all scheduled on the audio clock ahead of time.
      for (let b = 0; b < RHYTHM_OPTIONS.countInBeats; b++) this.tone(1200, this.startAt + b * beat, 0.05, 0.08, 'square');
      for (let b = RHYTHM_OPTIONS.countInBeats; b * beat < this.songEnd; b++) this.tone(b % 4 === 0 ? 70 : 95, this.startAt + b * beat, 0.12, 0.07, 'sine');
      for (const n of this.notes) this.tone(song.tones[n.lane] ?? 440, this.startAt + n.time, 0.1, 0.03);
    }
  }

  /** Pausing stops the audio clock too (the scheduled beats wait), so the song and the notes stay together on resume. */
  override togglePause(): void {
    if (state.status === 'playing') { super.togglePause(); try { void this.audio?.suspend(); } catch { /* ignore */ } }
    else if (state.status === 'paused') { try { void this.audio?.resume(); } catch { /* ignore */ } super.togglePause(); }
    else super.togglePause();
  }

  /** A tap on a lane: in a song it is judged; in calibration it is recorded. */
  press(lane: number): void {
    if (state.status !== 'playing') return;
    const t = this.songTime();
    if (this.mode === 'calibrate') { this.calTaps.push(t); this.flash = [0.15, 0.15, 0.15, 0.15]; return; }
    this.flash[lane] = 0.12;
    const n = noteFor(this.notes, lane, t);
    if (!n) { this.combo = 0; return; }                // a tap with no note near it breaks the combo
    const delta = (t - n.time) * 1000;
    n.hit = judge(delta);
    this.score(n.hit, delta);
    const ctx = this.audio;
    if (ctx && n.hit !== 'miss') this.tone(this.songs[this.songId].tones[lane] ?? 440, ctx.currentTime, 0.1, 0.12);
  }

  private score(hit: Hit, deltaMs: number): void {
    this.combo = hit === 'miss' ? 0 : this.combo + 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const pts = pointsFor(hit, this.combo);
    if (pts > 0) addScore(pts);
    this.last = hit === 'perfect' ? 'Perfect!' : (hit === 'good' ? 'Good' : 'Miss') + (deltaMs < 0 ? ' (early)' : ' (late)');
  }

  protected update(dt: number): void {
    for (let i = 0; i < 4; i++) this.flash[i] = Math.max(0, this.flash[i] - dt);
    const t = this.songTime();
    if (this.mode === 'song') {
      for (const n of this.notes) {
        if (!n.hit && t - n.time > RHYTHM_OPTIONS.goodMs / 1000) { n.hit = 'miss'; this.combo = 0; this.last = 'Miss'; }
      }
    }
    if (!this.finished && t >= this.songEnd) {
      this.finished = true;
      if (this.mode === 'calibrate') {
        this.calResult = calibrationOffset(this.calTaps, this.calBeats);
        if (this.calResult !== null) { this.offsetMs = this.calResult; writeOffset(this.offsetMs); }
        this.mode = 'song';
        this.setStatus('menu');
        return;
      }
      this.setStatus('gameover');
    }
  }

  protected overText(): string { return 'Song over'; }

  protected override accuracyLine(): string {
    const acc = accuracy(this.notes);
    return 'Accuracy ' + Math.round(acc * 100) + '%  ·  Grade ' + gradeFor(acc) + '  ·  Best combo ' + this.maxCombo;
  }

  // ── Song choice and calibration: small buttons under the menu / results screen ──
  private smallButton(label: string, onClick: () => void, chosen = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'font:600 15px ' + FONT + ';padding:8px 14px;border-radius:10px;cursor:pointer;color:#fff;background:' + (chosen ? '#7c3aed' : '#1e1b4b') + ';border:2px solid ' + (chosen ? '#c4b5fd' : '#4338ca');
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return b;
  }

  private syncPanel(): void {
    const s = state.status;
    const show = this.mode === 'song' && (s === 'menu' || s === 'gameover' || s === 'won');
    const key = show ? s + '|' + this.songId + '|' + this.offsetMs + '|' + String(this.calResult) : 'hidden';
    if (key === this.panelFor) return;
    this.panelFor = key;
    this.panel.replaceChildren();
    this.panel.style.display = show ? 'flex' : 'none';
    if (!show) return;
    for (const id of Object.keys(this.songs)) {
      this.panel.appendChild(this.smallButton(this.songs[id].name + ' · ' + this.songs[id].bpm, () => { this.songId = id; this.syncPanel(); }, id === this.songId));
    }
    this.panel.appendChild(this.smallButton('Time the beat (' + (this.offsetMs >= 0 ? '+' : '') + this.offsetMs + ' ms)', () => this.startCalibration()));
  }

  /** Play a steady click and tap along: the median tap-to-click gap becomes the latency offset. */
  startCalibration(): void {
    this.mode = 'calibrate';
    this.calResult = null;
    this.playAgain();
  }

  protected render(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW, H = this.cssH;
    this.syncPanel();
    ctx.fillStyle = '#0f0a1e';
    ctx.fillRect(0, 0, W, H);
    const t = state.status === 'playing' || state.status === 'paused' ? this.songTime() : 0;
    if (this.mode === 'calibrate') { this.renderCalibration(ctx, t); return; }
    const laneW = Math.min(110, W / 4.4), left = (W - laneW * 4) / 2;
    // On the menu / results screens the song and calibration buttons sit at the bottom, so the hit line moves up.
    const screenUp = state.status !== 'playing' && state.status !== 'paused';
    const bottomSpace = screenUp ? Math.min(230, H * 0.3) : Math.min(110, H * 0.16);
    const lineY = H - bottomSpace;
    for (let l = 0; l < 4; l++) {
      ctx.fillStyle = this.flash[l] > 0 ? COLORS[l] + '55' : '#1e1b4b';
      ctx.fillRect(left + l * laneW + 2, 0, laneW - 4, H);
    }
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(left, lineY - 3, laneW * 4, 6);
    const noteH = Math.max(14, Math.min(26, H * 0.035));
    for (const n of this.notes) {
      const ahead = n.time - t;
      if (n.hit === 'perfect' || n.hit === 'good' || ahead > RHYTHM_OPTIONS.lookAhead || ahead < -0.25) continue;
      const y = lineY - (ahead / RHYTHM_OPTIONS.lookAhead) * lineY;
      ctx.globalAlpha = n.hit === 'miss' ? 0.3 : 1;
      ctx.fillStyle = COLORS[n.lane];
      ctx.beginPath(); ctx.roundRect(left + n.lane * laneW + 8, y - noteH / 2, laneW - 16, noteH, 7); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.font = '700 16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let l = 0; l < 4; l++) {
      ctx.strokeStyle = COLORS[l]; ctx.lineWidth = 2;
      if (screenUp) continue;
      const keyY = lineY + 12;
      ctx.beginPath(); ctx.roundRect(left + l * laneW + laneW / 2 - 16, keyY, 32, 30, 6); ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(KEY_LABELS[l], left + l * laneW + laneW / 2, keyY + 5);
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 20px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('Score ' + state.score, 12, 10);
    ctx.textAlign = 'right';
    ctx.fillText('Combo ' + this.combo, W - 12, 10);
    if (this.last && state.status === 'playing') {
      ctx.textAlign = 'center';
      ctx.font = '700 26px ' + FONT;
      ctx.fillStyle = this.last.startsWith('Perfect') ? '#facc15' : this.last.startsWith('Good') ? '#4ade80' : '#f87171';
      ctx.fillText(this.last, W / 2, H * 0.3);
    }
  }

  private renderCalibration(ctx: CanvasRenderingContext2D, t: number): void {
    const W = this.cssW, H = this.cssH;
    const beat = 60 / CAL_BPM;
    const phase = ((t - 1) / beat) % 1;
    const near = t >= 1 && t <= 1 + CAL_BEATS * beat && Math.abs(phase) < 0.15;
    ctx.fillStyle = near ? '#facc15' : '#4338ca';
    ctx.beginPath(); ctx.arc(W / 2, H * 0.42, Math.min(W, H) * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.font = '700 22px ' + FONT;
    const done = this.calBeats.filter((b) => b <= t).length;
    ctx.fillText('Tap anywhere on every click  ·  ' + Math.min(done, CAL_BEATS) + ' / ' + CAL_BEATS, W / 2, H * 0.7);
  }

  protected hookExtras(): Record<string, unknown> {
    return {
      rhythm: {
        mode: this.mode, song: this.songId, time: Number(this.songTime().toFixed(3)), offsetMs: this.offsetMs,
        notes: this.notes.map((n) => ({ lane: n.lane, time: Number(n.time.toFixed(3)), hit: n.hit ?? null })),
        combo: this.combo, maxCombo: this.maxCombo, accuracy: Number(accuracy(this.notes).toFixed(3)), calibration: this.calResult,
      },
    };
  }

  dispose(): void {
    this.panel.remove();
    try { void this.audio?.close(); } catch { /* already closed */ }
    super.dispose();
  }
}

export function mountRhythmGame(root: HTMLElement, options: RhythmGameOptions = {}): RhythmGame {
  return new RhythmGame(root, options);
}
`;

/** The rhythm starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateRhythmStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [RHYTHM_STAGE_PATH]: RHYTHM_STAGE, [RHYTHM_STARTER_PATH]: RHYTHM_STARTER }, dependencies: [], instructions: '' };
}
