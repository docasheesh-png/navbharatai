// The game RUNTIME the generated game targets — NavBharatAI's game-engine foundation.
//
// WHY THIS EXISTS, AND WHY IT COMES FIRST (admin 2026-08-09: "4D games banane me bhi kisi se kam na
// rahe"). The instinct is that AI-generated games look bad because of ASSETS. That is half the story
// and the less important half. They play badly because the model is asked to hand-roll an engine every
// single time: a `requestAnimationFrame` loop using raw delta, an ad-hoc keydown handler, a `new`
// inside the update loop. Each of those has a specific, well-known failure:
//
//   • RAW DELTA makes physics frame-rate dependent. The same jump reaches a different height on a
//     144 Hz monitor and a cheap Android, and a single long frame tunnels the player through a wall.
//   • NO DELTA CLAMP means alt-tabbing for a minute produces one 60-second frame — the "spiral of
//     death" — and the player teleports across the level or the simulation NaNs out.
//   • EVENT-DRIVEN INPUT loses presses: a key pressed and released between two frames never happened
//     as far as the game is concerned, and holding a key repeats at the OS key-repeat rate.
//   • ALLOCATING IN THE LOOP (a bullet, a particle) hands the garbage collector work every frame; the
//     GC pause is the single most common cause of stutter in browser games.
//
// A model given a runtime that has already solved these writes a game that feels good. A model asked
// to solve them inline writes one that jitters. So the engine layer ships FIRST, and every later
// generator (world, enemies, VFX) targets it.
//
// DEPENDENCY-FREE AND ENGINE-AGNOSTIC. Nothing here imports three.js, a physics engine or a framework:
// it is the loop, input, events, pooling, state and game-feel that a 2D canvas game and a 3D scene
// need identically. That keeps it usable for both, keeps the generated app light, and means the 3D
// layer can be swapped without touching gameplay code.
//
// PURE builder → the caller writes the files. Real, complete code — no stubs (the real-features rule).

export interface GameRuntimeResult {
  files: Record<string, string>;
  dependencies: Array<{ name: string; version: string }>;
  instructions: string;
}

import { puzzleStarterFiles, PUZZLE_STARTERS, type PuzzleStarterId } from './GamePuzzlePackStarter';
import { INDIC_GAME_STRINGS, INDIC_GAME_LANGUAGES } from './gameStringsIndic';
import { RHYTHM_STAGE_PATH, RHYTHM_STAGE, RHYTHM_STARTER_PATH, RHYTHM_STARTER } from './GameRhythmStarter';
import { IDLE_STARTER_PATH, IDLE_STARTER } from './GameIdleStarter';
import { QUIZ_STARTER_PATH, QUIZ_STARTER } from './GameQuizStarter';
import { FARMING_STARTER_PATH, FARMING_STARTER } from './GameFarmingStarter';
import { CANVAS_STAGE, CANVAS_STAGE_PATH } from './GameRunner2DStarter';
import { CUSTOM_STARTER, CUSTOM_STARTER_PATH } from './GameCustomStarter';
import { BLUEPRINT_PATH, blueprintFileText, compileGameBlueprint, type GameBlueprint } from './GameBlueprint';

/** The nine Indian-language tables, as TypeScript the kit's strings.ts compiles (JSON is valid TS; no backtick inside). */
const INDIC_TABLES = INDIC_GAME_LANGUAGES.map((l) => '  ' + l + ': ' + JSON.stringify(INDIC_GAME_STRINGS[l]) + ',').join('\n');
const INDIC_UNION = INDIC_GAME_LANGUAGES.map((l) => "'" + l + "'").join(' | ');

const LOOP = `/**
 * The game loop — FIXED TIMESTEP with interpolated rendering.
 *
 * Logic runs at a constant rate (default 60 Hz) no matter what the display does, so a jump reaches the
 * same height on a 144 Hz monitor and a slow phone, and collision cannot be skipped by one long frame.
 * Rendering happens as often as the browser allows and INTERPOLATES between the last two logic states,
 * so motion still looks smooth at any refresh rate.
 *
 * The accumulator is CLAMPED. Without that, returning to a backgrounded tab hands the loop one giant
 * delta, which it tries to catch up on in a single frame — each catch-up step making the next delta
 * bigger. That is the "spiral of death"; the page freezes and the player teleports. Clamping simply
 * drops the missed time, which is what every shipped engine does.
 */
export type UpdateFn = (fixedDelta: number) => void;
export type RenderFn = (alpha: number, frameDelta: number) => void;

export interface GameLoopOptions {
  /** Logic steps per second. 60 is right for almost everything. */
  hz?: number;
  /** Never simulate more than this much real time in one frame (seconds). */
  maxFrameTime?: number;
  /**
   * ⏱️ PLAYTEST VIRTUAL CLOCK (game-maker plan P2). true: every rendered frame is exactly one logic step (1/60 s), or stepsPerFrame when set,
   * whatever the real time between frames; false: the real clock. Left out: on only when the page address carries
   * ?nbPlaytest=1 (NavBharatAI's playtest opens the game's preview address itself; players open the plain address).
   */
  playtestClock?: boolean;
  /** Logic steps per rendered frame on the playtest clock (1–4, default 1). */
  stepsPerFrame?: number;
}

/**
 * Is this page NavBharatAI's playtest? Its address carries ?nbPlaytest=1. NavBharatAI's playtest opens the game's preview
 * address itself. Never throws (a sandboxed page can refuse to read its address).
 */
export function playtestClockRequested(): boolean {
  try {
    if (typeof location === 'undefined' || typeof URLSearchParams === 'undefined') return false;
    return new URLSearchParams(location.search).get('nbPlaytest') === '1';
  } catch {
    return false;
  }
}

export class GameLoop {
  private readonly step: number;
  private readonly maxFrameTime: number;
  private accumulator = 0;
  private last = 0;
  private rafId: number | null = null;
  private running = false;
  private paused = false;
  private readonly playtestClock: boolean;
  private readonly stepsPerFrame: number;
  private ticks = 0;

  constructor(
    private readonly update: UpdateFn,
    private readonly render: RenderFn,
    options: GameLoopOptions = {},
  ) {
    const hz = options.hz && options.hz > 0 ? options.hz : 60;
    this.step = 1 / hz;
    // 0.25s = 15 dropped frames at 60Hz. Beyond that we are catching up on time nobody watched.
    this.maxFrameTime = options.maxFrameTime ?? 0.25;
    this.playtestClock = options.playtestClock ?? playtestClockRequested();
    const spf = Math.floor(Number(options.stepsPerFrame ?? 1));
    this.stepsPerFrame = Number.isFinite(spf) ? Math.min(4, Math.max(1, spf)) : 1;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.accumulator = 0;
    const frame = (now: number) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(frame);
      let frameTime = (now - this.last) / 1000;
      this.last = now;
      // ⏱️ PLAYTEST VIRTUAL CLOCK: the rendered frame is the clock. A software-rendered playtest draws 1–4 frames a
      // second, so the real clock's 0.25 s clamp made the game crawl; here every rendered frame runs the same number of
      // logic steps, so the same inputs give the same game, however slow the browser draws.
      if (this.playtestClock) {
        if (!this.paused) {
          for (let i = 0; i < this.stepsPerFrame; i++) { this.update(this.step); this.ticks++; }
        }
        // The REAL seconds this frame took go to render, not the virtual step: the shell measures the device's pace from
        // it (auto quality) and reports fps, and the playtest must see how slow the software renderer really is.
        this.render(1, frameTime > 0 && Number.isFinite(frameTime) ? frameTime : 0);
        return;
      }
      if (frameTime > this.maxFrameTime) frameTime = this.maxFrameTime; // drop the missed time
      if (!this.paused) {
        this.accumulator += frameTime;
        while (this.accumulator >= this.step) {
          this.update(this.step);
          this.accumulator -= this.step;
          this.ticks++;
        }
      }
      // alpha = how far we are between the last logic state and the next one.
      this.render(this.paused ? 1 : this.accumulator / this.step, frameTime);
    };
    this.rafId = requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) { cancelAnimationFrame(this.rafId); this.rafId = null; }
  }

  /** Pause LOGIC but keep rendering — menus stay responsive and the scene does not freeze black. */
  setPaused(paused: boolean): void { this.paused = paused; }
  get isPaused(): boolean { return this.paused; }
  get isRunning(): boolean { return this.running; }
  /** True while the playtest virtual clock drives this loop. */
  get isPlaytestClock(): boolean { return this.playtestClock; }
  /** Logic steps run since the loop was created (the playtest counts game time in steps: ticks / 60 seconds). */
  get tick(): number { return this.ticks; }
}
`;

const INPUT = `/**
 * Input as POLLED STATE — keyboard, mouse, gamepad and touch behind one interface.
 *
 * A game loop asks "is jump held?" at a fixed moment; it does not react to a keydown whenever the OS
 * decides to send one. Event-driven input in a game loop loses a press that starts and ends between
 * two frames, and repeats at the OS key-repeat rate while a key is held.
 *
 * \`wasPressed\` is edge-triggered and cleared once per frame by \`endFrame()\`, which the loop calls
 * after update — that is what makes "jump on the frame the key went down" exact.
 */
export type ActionMap = Record<string, string[]>;

/** Sensible defaults; pass your own to remap. Codes are KeyboardEvent.code (layout-independent). */
export const DEFAULT_ACTIONS: ActionMap = {
  // Pad:N is a STANDARD-mapping gamepad's button N (A=0 B=1 X=2 Y=3 LB=4 RB=5 LT=6 RT=7 Start=9 L3=10, d-pad 12-15).
  up: ['KeyW', 'ArrowUp', 'Pad:12'],
  down: ['KeyS', 'ArrowDown', 'Pad:13'],
  left: ['KeyA', 'ArrowLeft', 'Pad:14'],
  right: ['KeyD', 'ArrowRight', 'Pad:15'],
  jump: ['Space', 'Pad:0'],
  sprint: ['ShiftLeft', 'ShiftRight', 'Pad:5', 'Pad:10'],
  interact: ['KeyE', 'Pad:1'],
  // A keyboard player can attack too (it was the mouse button only, so a laptop with no mouse could never fire).
  attack: ['Mouse0', 'KeyF', 'KeyJ', 'Pad:2', 'Pad:7'],
  aim: ['Mouse2', 'Pad:6'],
  pause: ['Escape', 'Pad:9'],
  kick: ['KeyK'],
  reload: ['KeyR', 'Pad:3'],
  // Crouch, and dive while swimming (play/character.ts) — C, Left Ctrl, or the right stick pressed in.
  crouch: ['KeyC', 'ControlLeft', 'Pad:11'],
  drift: ['Space', 'Pad:4'],
  // The held gun's scope: 1x → 2x → 4x → 8x (the shell's zoomScope).
  zoom: ['KeyZ'],
};

/** A stick inside this radius is at rest (worn sticks never read exactly 0). */
export const PAD_DEADZONE = 0.15;
/** Right-stick look speed, in mouse-pixels per fixed step at full tilt. */
export const PAD_LOOK_SPEED = 14;

/**
 * Names that MEAN the same action (admin 2026-11-19: "fire button press kiya … kabhi kabhi action bhi nahi hota").
 * A game that reads 'fire' or 'shoot' while the on-screen button sets 'attack' heard nothing: its action had no key
 * and no button. Every name in a group answers to the keys AND the buttons of every other name in it.
 */
export const ACTION_GROUPS: readonly (readonly string[])[] = [
  ['attack', 'fire', 'shoot', 'punch', 'strike', 'melee', 'hit', 'slash'],
  ['interact', 'use', 'action'],
  ['sprint', 'run', 'boost', 'nitro'],
  ['drift', 'handbrake'],
];
/**
 * TWO PLAYERS ON ONE DEVICE (admin 2026-11-19 game-gap audit: no local multiplayer). Player 1 keeps every default key
 * except the arrows; player 2 gets the arrows and the keys by them. Each player reads only their own gamepad.
 */
export const PLAYER1_ACTIONS: ActionMap = Object.fromEntries(Object.entries(DEFAULT_ACTIONS).map(([a, codes]) => [a, codes.filter((c) => !c.startsWith('Arrow'))]));
export const PLAYER2_ACTIONS: ActionMap = {
  up: ['ArrowUp', 'Pad:12'], down: ['ArrowDown', 'Pad:13'], left: ['ArrowLeft', 'Pad:14'], right: ['ArrowRight', 'Pad:15'],
  jump: ['ShiftRight', 'Numpad0', 'Pad:0'], attack: ['Slash', 'Enter', 'Numpad1', 'Pad:2', 'Pad:7'], interact: ['Period', 'Numpad2', 'Pad:1'],
  sprint: ['ControlRight', 'Pad:5', 'Pad:10'], aim: ['Pad:6'], reload: ['Comma', 'Pad:3'], drift: ['Numpad3', 'Pad:4'], pause: ['Pad:9'],
};

const GROUP_OF: Record<string, readonly string[]> = Object.fromEntries(ACTION_GROUPS.flatMap((g) => g.map((name) => [name, g])));

/**
 * Does this mouse move turn the camera? Only while the page holds the pointer (pointer lock, after a click in play), or
 * while a mouse button is held (a drag — the way to look around where the browser refuses the lock). A free cursor: no.
 */
export function lookActive(e: { buttons?: number }): boolean {
  const locked = typeof document !== 'undefined' && !!(document as Document & { pointerLockElement?: Element | null }).pointerLockElement;
  return locked || ((e.buttons ?? 0) & 3) !== 0;
}

export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private released = new Set<string>();
  private readonly actions: ActionMap;
  private detach: Array<() => void> = [];

  /** Mouse/stick movement since the last frame, in pixels. Reset by endFrame(). */
  lookX = 0;
  lookY = 0;
  /** Analogue move vector (-1..1). Touch joystick and gamepad write here; keys synthesise it. */
  moveX = 0;
  moveY = 0;
  /** A gamepad is connected and was read last step. */
  gamepad = false;
  /** The left stick wrote moveX/moveY (so letting it go clears only what the pad wrote, never the touch joystick). */
  private padMoving = false;
  private padDown = new Set<string>();

  /** Read only this gamepad (0 = the first one plugged in, 1 = the second…); undefined = the first connected pad. */
  readonly padIndex: number | undefined;

  constructor(target: HTMLElement | Window = window, actions: ActionMap = DEFAULT_ACTIONS, options: { padIndex?: number } = {}) {
    this.padIndex = Number.isInteger(options.padIndex) ? options.padIndex : undefined;
    this.actions = actions;
    const el = target as Window;

    const onKeyDown = (e: KeyboardEvent) => {
      // Ignore the OS auto-repeat: holding a key is "down", not a stream of new presses.
      if (e.repeat) return;
      this.set(e.code, true);
    };
    const onKeyUp = (e: KeyboardEvent) => this.set(e.code, false);
    const onMouseDown = (e: MouseEvent) => this.set('Mouse' + e.button, true);
    const onMouseUp = (e: MouseEvent) => this.set('Mouse' + e.button, false);
    // 🖱️ THE MOUSE TURNS THE CAMERA ONLY WHEN THE GAME HAS IT (admin 2026-11-27, choice "A" — the PC shooter way): after a
    // click the game captures the pointer and the mouse turns camera and aim together; Esc frees it. A FREE cursor never
    // turns the camera — it used to, on every plain move, so moving toward a button swung the whole frame (and the preview,
    // which refused the lock, never stopped doing it). Where the browser refuses the lock, dragging with a button held still
    // looks around. lookActive() is the one rule.
    const onMouseMove = (e: MouseEvent) => { if (!lookActive(e)) return; this.lookX += e.movementX || 0; this.lookY += e.movementY || 0; };
    // A tab-switch must release everything, or the player keeps running after they come back.
    const onBlur = () => { this.down.clear(); this.moveX = 0; this.moveY = 0; };

    el.addEventListener('keydown', onKeyDown as EventListener);
    el.addEventListener('keyup', onKeyUp as EventListener);
    el.addEventListener('mousedown', onMouseDown as EventListener);
    el.addEventListener('mouseup', onMouseUp as EventListener);
    el.addEventListener('mousemove', onMouseMove as EventListener);
    el.addEventListener('blur', onBlur);
    this.detach = [
      () => el.removeEventListener('keydown', onKeyDown as EventListener),
      () => el.removeEventListener('keyup', onKeyUp as EventListener),
      () => el.removeEventListener('mousedown', onMouseDown as EventListener),
      () => el.removeEventListener('mouseup', onMouseUp as EventListener),
      () => el.removeEventListener('mousemove', onMouseMove as EventListener),
      () => el.removeEventListener('blur', onBlur),
    ];
  }

  private set(code: string, isDown: boolean): void {
    if (isDown) {
      if (!this.down.has(code)) this.pressed.add(code);
      this.down.add(code);
    } else {
      if (this.down.has(code)) this.released.add(code);
      this.down.delete(code);
    }
  }

  private codes(action: string): string[] {
    const group = GROUP_OF[action];
    if (!group) return this.actions[action] || [];
    return group.flatMap((name) => this.actions[name] || []);
  }

  /** Held right now. */
  isDown(action: string): boolean { return this.codes(action).some((c) => this.down.has(c)); }
  /** Went down THIS frame. */
  wasPressed(action: string): boolean { return this.codes(action).some((c) => this.pressed.has(c)); }
  /** Came up THIS frame. */
  wasReleased(action: string): boolean { return this.codes(action).some((c) => this.released.has(c)); }

  /** Movement vector from keys + analogue sources, normalised so diagonals are not faster. */
  axis(): { x: number; y: number } {
    let x = this.moveX;
    let y = this.moveY;
    if (this.isDown('left')) x -= 1;
    if (this.isDown('right')) x += 1;
    if (this.isDown('up')) y -= 1;
    if (this.isDown('down')) y += 1;
    const len = Math.hypot(x, y);
    // Without this, holding two directions moves you 1.41x faster than one — the classic bug.
    return len > 1 ? { x: x / len, y: y / len } : { x, y };
  }

  /**
   * Read the GAMEPAD (the Gamepad API is polled, it sends no events): the first connected pad with the standard layout.
   * Left stick moves, right stick looks, buttons press actions (Pad:N in the action map). Call once per step BEFORE the
   * game reads input — the shell does. Nothing happens without a pad (or in a browser without the API).
   */
  pollGamepads(): void {
    let pad: Gamepad | null = null;
    try {
      const pads = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
      const usable = Array.from(pads ?? []).filter((p): p is Gamepad => !!p && p.connected && (p.mapping === 'standard' || p.axes.length >= 2));
      pad = this.padIndex === undefined ? (usable[0] ?? null) : (usable[this.padIndex] ?? null);
    } catch { pad = null; }
    this.gamepad = pad !== null;
    const now = new Set<string>();
    if (pad) {
      pad.buttons.forEach((b, i) => { if (b && (b.pressed || b.value > 0.5)) now.add('Pad:' + i); });
      const dz = (v: number | undefined): number => { const x = typeof v === 'number' && Number.isFinite(v) ? v : 0; return Math.abs(x) < PAD_DEADZONE ? 0 : (x - Math.sign(x) * PAD_DEADZONE) / (1 - PAD_DEADZONE); };
      const lx = dz(pad.axes[0]), ly = dz(pad.axes[1]);
      if (lx || ly) { this.setAnalogueMove(lx, ly); this.padMoving = true; }
      else if (this.padMoving) { this.setAnalogueMove(0, 0); this.padMoving = false; }
      const rx = dz(pad.axes[2]), ry = dz(pad.axes[3]);
      this.lookX += rx * PAD_LOOK_SPEED; this.lookY += ry * PAD_LOOK_SPEED;
    } else if (this.padMoving) { this.setAnalogueMove(0, 0); this.padMoving = false; }
    for (const code of now) if (!this.padDown.has(code)) this.set(code, true);
    for (const code of this.padDown) if (!now.has(code)) this.set(code, false);
    this.padDown = now;
  }

  /**
   * Call AFTER update. Clears the one-frame edges and the accumulated look delta. keepPresses = true keeps the
   * press/release edges for the next frame: a hit-stop freeze passes it, so a press made during the freeze is
   * still seen when the game runs again instead of being wiped unseen.
   */
  endFrame(keepPresses = false): void {
    if (!keepPresses) {
      this.pressed.clear();
      this.released.clear();
    }
    this.lookX = 0;
    this.lookY = 0;
  }

  /** Touch joystick / gamepad feed this. Values are clamped to the unit square. */
  setAnalogueMove(x: number, y: number): void {
    this.moveX = Math.max(-1, Math.min(1, x));
    this.moveY = Math.max(-1, Math.min(1, y));
  }

  /** Virtual buttons for touch controls — same action names as the keyboard. */
  setVirtualButton(action: string, isDown: boolean): void {
    const code = 'Virtual:' + action;
    if (!this.actions[action]) this.actions[action] = [];
    if (!this.actions[action].includes(code)) this.actions[action].push(code);
    this.set(code, isDown);
  }

  dispose(): void { this.detach.forEach((off) => off()); this.detach = []; this.down.clear(); }
}
`;

const EVENTS = `/**
 * The game event bus — how VFX, audio and UI react without gameplay knowing they exist.
 *
 * Gameplay emits \`PLAYER_DAMAGED\`; the HUD, the hit-flash, the camera shake and the sound each
 * subscribe. Without this, the damage function ends up importing the audio manager, the particle
 * system and the HUD, and every new reaction means editing gameplay code again.
 */
export type GameEvent =
  | 'GAME_STARTED' | 'GAME_OVER' | 'GAME_WON' | 'GAME_PAUSED' | 'GAME_RESUMED' | 'GAME_MENU' | 'SETTINGS_CHANGED' | 'LOADING_PROGRESS' | 'ASSET_LOADING' | 'FULLSCREEN_CHANGED' | 'LANGUAGE_CHANGED' | 'VEHICLE_CRASHED' | 'WEAPON_RELOADING' | 'BOSS_BAR' | 'RACE_COUNTDOWN' | 'RACE_STARTED' | 'RACE_STATUS' | 'RACE_FINISHED' | 'LEVELS_CHANGED' | 'HINT' | 'OBJECTIVES_CHANGED' | 'DIALOGUE_STARTED' | 'DIALOGUE_LINE' | 'DIALOGUE_ENDED' | 'INVENTORY_CHANGED' | 'COINS_CHANGED' | 'SHOP_CHANGED' | 'PERF_CHANGED' | 'POWERUP_STARTED' | 'POWERUP_ENDED' | 'POWERUPS_CHANGED' | 'LOOT_DROPPED' | 'LEADERBOARD_CHANGED' | 'ITEM_CRAFTED'
  | 'LEVEL_STARTED' | 'LEVEL_COMPLETED' | 'CHECKPOINT_REACHED'
  | 'PLAYER_SPAWNED' | 'PLAYER_MOVED' | 'PLAYER_JUMPED' | 'PLAYER_LANDED'
  | 'PLAYER_DAMAGED' | 'PLAYER_HEALED' | 'PLAYER_DIED' | 'PLAYER_FELL'
  | 'ENEMY_SPAWNED' | 'ENEMY_DAMAGED' | 'ENEMY_DIED' | 'ENEMY_ALERTED'
  // systems/entities.ts (every character) and systems/dispatch.ts (police and other services, the wanted level).
  | 'ENTITY_SPAWNED' | 'ENTITY_SPAWN_FAILED' | 'ENTITY_REMOVED' | 'ENTITY_HURT' | 'ENTITY_DIED' | 'ENTITY_ALERTED' | 'ENTITY_ATTACKED' | 'ENTITY_ARRIVED' | 'NPC_DAMAGED' | 'NPC_DIED'
  | 'PROJECTILE_HIT_WORLD'
  | 'DISPATCHED' | 'DISPATCH_ARRIVED' | 'DISPATCH_FAILED' | 'DISPATCH_STOOD_DOWN' | 'WANTED_LEVEL_CHANGED' | 'PLAYER_ARRESTED'
  | 'WEAPON_FIRED' | 'WEAPON_RELOADED' | 'WEAPON_EMPTY' | 'MELEE_SWING' | 'MELEE_HIT' | 'PROJECTILE_HIT'
  // The shell's bare-fist punch (a cone in front of the player) and a car the player drove into someone (WORLD.runOver).
  | 'PLAYER_PUNCHED' | 'VEHICLE_STRUCK'
  // play/cinematics.ts: a camera shot list began / ended (the HUD shows bars and the title, and holds the end card).
  | 'CINEMATIC_STARTED' | 'CINEMATIC_ENDED'
  | 'ITEM_COLLECTED' | 'ITEM_USED' | 'SCORE_CHANGED'
  | 'QUEST_STARTED' | 'QUEST_COMPLETED'
  | 'BOSS_SPAWNED' | 'BOSS_PHASE_CHANGED' | 'BOSS_DEFEATED'
  // The meta layer (meta.ts): what a player sees between and across rounds.
  | 'COMBO_CHANGED' | 'COMBO_MILESTONE' | 'NEW_BEST' | 'LEVEL_UP' | 'ACHIEVEMENT_UNLOCKED'
  | 'DAILY_REWARD' | 'GOAL_COMPLETED' | 'RUN_SUMMARY'
  // The Director (systems/director.ts): the run's rhythm — build, peak, breather.
  | 'PACE_CHANGED';

type Handler = (payload?: any) => void;

export class EventBus {
  private handlers = new Map<string, Set<Handler>>();

  /** Returns an unsubscribe function — always call it when a system is torn down. */
  on(event: GameEvent | string, handler: Handler): () => void {
    let set = this.handlers.get(event);
    if (!set) { set = new Set(); this.handlers.set(event, set); }
    set.add(handler);
    return () => { set!.delete(handler); };
  }

  once(event: GameEvent | string, handler: Handler): () => void {
    const off = this.on(event, (payload) => { off(); handler(payload); });
    return off;
  }

  emit(event: GameEvent | string, payload?: any): void {
    const set = this.handlers.get(event);
    if (!set || set.size === 0) return;
    // Iterate a COPY: a handler that unsubscribes itself (or subscribes another) during dispatch must
    // not corrupt the iteration — a real crash source in event-driven gameplay.
    for (const h of [...set]) {
      // One broken listener must never stop the others, or a cosmetic VFX bug kills the gameplay
      // reaction behind it.
      try { h(payload); } catch (err) { console.error('[events] handler for ' + event + ' threw:', err); }
    }
  }

  clear(): void { this.handlers.clear(); }
}

/** The one bus a generated game shares. */
export const events = new EventBus();
`;

const POOL = `/**
 * Object pool — reuse instead of allocate.
 *
 * A shooter creates and discards hundreds of bullets and thousands of particles a minute. Each \`new\`
 * is work for the garbage collector, and a GC pause is the most common cause of the stutter that makes
 * a browser game feel cheap. Pooling turns that into zero allocations in the steady state.
 *
 * \`reset\` is separate from \`create\` on purpose: a recycled object must be returned to a known state,
 * and forgetting that is how a "new" bullet arrives already carrying the last one's velocity.
 */
export class Pool<T> {
  private free: T[] = [];
  private live = new Set<T>();

  constructor(
    private readonly create: () => T,
    private readonly reset: (item: T) => void,
    prewarm = 0,
  ) {
    for (let i = 0; i < prewarm; i++) this.free.push(create());
  }

  acquire(): T {
    const item = this.free.pop() ?? this.create();
    this.reset(item);
    this.live.add(item);
    return item;
  }

  release(item: T): void {
    // Releasing twice would put the same object in the free list twice, and two callers would then be
    // handed the SAME "new" object — a bug that looks like teleporting bullets.
    if (!this.live.delete(item)) return;
    this.free.push(item);
  }

  releaseAll(): void {
    for (const item of this.live) this.free.push(item);
    this.live.clear();
  }

  get activeCount(): number { return this.live.size; }
  get pooledCount(): number { return this.free.length; }
  /** Iterate the live objects — the update loop's usual entry point. */
  forEachActive(fn: (item: T) => void): void { for (const item of [...this.live]) fn(item); }
}
`;

const GAME_FEEL = `/**
 * Game feel — the code that makes a hit LAND.
 *
 * Two techniques carry most of it, and both are code, not art:
 *
 * SCREEN SHAKE with trauma-squared decay (Squirrel Eiserloh's method). Adding a random offset per
 * frame looks like noise; driving the offset by trauma² makes a big hit punchy and small ones subtle,
 * and the decay curve feels organic instead of linear. Trauma is added, never set, so overlapping hits
 * stack naturally and cap out.
 *
 * HIT-STOP: freeze the simulation for a few dozen milliseconds on impact. It reads as WEIGHT — the
 * single cheapest thing that separates a game that feels good from one that feels floaty.
 */
export class GameFeel {
  private trauma = 0;
  private hitStopRemaining = 0;
  private seed = 1;

  /** 0..1. A light hit ~0.2, a heavy one ~0.5, an explosion ~0.9. */
  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  /** Freeze logic briefly. Seconds — 0.05 is a punch, 0.12 is a kill. */
  addHitStop(seconds: number): void {
    this.hitStopRemaining = Math.max(this.hitStopRemaining, Math.max(0, seconds));
  }

  /** True while the simulation should hold still. The loop skips gameplay update when this is set. */
  get frozen(): boolean { return this.hitStopRemaining > 0; }

  update(delta: number): void {
    if (this.hitStopRemaining > 0) this.hitStopRemaining = Math.max(0, this.hitStopRemaining - delta);
    // Linear trauma decay; the SQUARE is applied when sampling, which is what shapes the feel.
    this.trauma = Math.max(0, this.trauma - delta * 1.4);
  }

  /**
   * Current shake offset. Deterministic PRNG rather than Math.random so a replay or a test produces
   * the same shake — and so nothing here depends on a global the host page might have stubbed.
   */
  shake(maxOffset = 24, maxRoll = 0.08): { x: number; y: number; roll: number } {
    if (this.trauma <= 0) return { x: 0, y: 0, roll: 0 };
    const amount = this.trauma * this.trauma; // the whole trick
    return {
      x: maxOffset * amount * this.noise(),
      y: maxOffset * amount * this.noise(),
      roll: maxRoll * amount * this.noise(),
    };
  }

  private noise(): number {
    // xorshift32 — small, fast, no dependency, and repeatable.
    this.seed ^= this.seed << 13; this.seed ^= this.seed >>> 17; this.seed ^= this.seed << 5;
    return ((this.seed >>> 0) / 0xffffffff) * 2 - 1;
  }

  reset(): void { this.trauma = 0; this.hitStopRemaining = 0; }
}

/** Easing functions — use these instead of linear interpolation; linear motion reads as robotic. */
export const ease = {
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t: number) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
  outElastic: (t: number) =>
    t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
};

/** Frame-rate INDEPENDENT smoothing. \`a + (b - a) * rate\` is not — it moves faster at high FPS. */
export function damp(current: number, target: number, lambda: number, delta: number): number {
  return target + (current - target) * Math.exp(-lambda * delta);
}
`;

const STATE = `/**
 * Game state + save/load.
 *
 * One object, one place. The alternative — values scattered across modules as \`let\` globals — is what
 * makes "restart the level" leave the score from last time, and makes a save file impossible to define.
 *
 * Only DURABLE facts are saved. Transient rendering state (positions mid-animation, particle handles)
 * is deliberately excluded: writing it produces a save that breaks the moment the renderer changes.
 */
import { events } from './events';

export interface GameState {
  status: 'menu' | 'playing' | 'paused' | 'gameover' | 'won';
  level: number;
  score: number;
  highScore: number;
  health: number;
  maxHealth: number;
  lives: number;
  inventory: string[];
  unlocked: string[];
  questsCompleted: string[];
  settings: { musicVolume: number; sfxVolume: number; quality: 'low' | 'medium' | 'high' };
}

export function initialState(): GameState {
  return {
    status: 'menu', level: 1, score: 0, highScore: 0,
    health: 100, maxHealth: 100, lives: 3,
    inventory: [], unlocked: [], questsCompleted: [],
    settings: { musicVolume: 0.6, sfxVolume: 0.8, quality: 'high' },
  };
}

export const state: GameState = initialState();

// 🔎 NavBharatAI's playtest proves the rules the user named by sending the kit's own events and reading what changed
// (gamePlaytest.ts, the rule probes; admin 2026-11-24 "enemy kill karne se score bade"). Read-only except emit, which sends
// one event the game itself listens to. A game that never reads this is not affected.
if (typeof window !== 'undefined') {
  (window as unknown as { __nbRules?: unknown }).__nbRules = {
    status: () => state.status, score: () => state.score, health: () => state.health, lives: () => state.lives,
    emit: (name: string, payload?: unknown) => (events as unknown as { emit(n: string, p?: unknown): void }).emit(name, payload),
  };
}

/** Change state through here so UI and audio can react without polling every frame. */
let rulesStarted = false;
export function setStatus(status: GameState['status']): void {
  if (state.status === status) return;
  const previous = state.status;
  state.status = status;
  // The game's own rules (src/game/gameRules.ts, rules.ts) start with the first round — a dynamic import, so rules.ts
  // can read this state without an import cycle. A game without the file starts nothing.
  if (status === 'playing' && !rulesStarted) { rulesStarted = true; void import('./rules').then((m) => m.autoStartRules()).catch(() => { /* no rules */ }); }
  // Leaving PAUSE is a resume, not a new game. It used to emit GAME_STARTED, so anything that starts a
  // round on that event (music, the meta layer's run timer) restarted on every unpause, and
  // GAME_RESUMED — declared, and listened to by the HUD — never fired at all.
  if (status === 'playing') events.emit(previous === 'paused' ? 'GAME_RESUMED' : 'GAME_STARTED');
  if (status === 'paused') events.emit('GAME_PAUSED');
  if (status === 'gameover') events.emit('GAME_OVER');
  if (status === 'won') events.emit('GAME_WON');
  if (status === 'menu') events.emit('GAME_MENU');
}

export function addScore(points: number): void {
  state.score += points;
  if (state.score > state.highScore) state.highScore = state.score;
  events.emit('SCORE_CHANGED', { score: state.score });
}

export function damagePlayer(amount: number): void {
  if (state.status !== 'playing' || amount <= 0) return;
  state.health = Math.max(0, state.health - amount);
  events.emit('PLAYER_DAMAGED', { amount, health: state.health });
  if (state.health === 0) {
    state.lives -= 1;
    events.emit('PLAYER_DIED', { livesLeft: state.lives });
    if (state.lives <= 0) setStatus('gameover');
  }
}

const SAVE_KEY = 'game-save-v1';

/** Durable progress only. Never throws — a full or blocked localStorage must not crash the game. */
export function save(): boolean {
  try {
    const { status, health, ...durable } = state;
    localStorage.setItem(SAVE_KEY, JSON.stringify(durable));
    return true;
  } catch { return false; }
}

export function load(): boolean {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    // Merge over a FRESH state, so a save written by an older version that lacks newer fields still
    // loads instead of leaving them undefined and crashing on first read.
    Object.assign(state, initialState(), parsed, { status: 'menu' as const });
    return true;
  } catch { return false; }
}

/** A saved game exists on this device (the start screen offers Continue). */
export function hasSave(): boolean {
  try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
}

/** Forget the saved game (New game). */
export function clearSave(): void {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* nothing to forget */ }
}

export function resetRun(): void {
  const { highScore, unlocked, settings } = state;
  Object.assign(state, initialState(), { highScore, unlocked, settings });
}
`;

const STRINGS = `/**
 * THE GAME'S OWN WORDS, IN THE PLAYER'S LANGUAGE (admin 2026-11-19 game-gap audit: every kit screen was hard-coded
 * English — "Paused", "Game over", "Play again"). This is the USER'S game, so its words follow the user: English, Hindi
 * and nine more Indian languages are written here (Tamil, Telugu, Bangla, Marathi, Gujarati, Kannada, Malayalam,
 * Punjabi, Odia — 2026-11-20); any other language is supplied by the builder through options.strings (never guessed).
 * The player can also pick the language in Settings; that choice is saved on the device and wins.
 * Placeholders like {score} are filled by t(key, { score }).
 */
import { events } from './events';

const EN = {
  ready: 'Ready?', play: 'Play', settings: 'Settings', paused: 'Paused', resume: 'Resume', restart: 'Restart', menu: 'Menu',
  gameOver: 'Game over', youWin: 'You win', playAgain: 'Play again', back: 'Back', score: 'Score', best: 'Best',
  sound: 'Sound', volume: 'Volume', music: 'Music', effects: 'Effects', graphics: 'Graphics', graphicsQuality: 'Graphics quality',
  smooth: 'Smooth', balanced: 'Balanced', sharp: 'Sharp', lookSpeed: 'Look speed', vibration: 'Vibration', on: 'On', off: 'Off',
  mute: 'Mute', soundOn: 'Sound on', pause: 'Pause', fullScreen: 'Full screen', exitFullScreen: 'Exit full screen',
  loading: 'Loading', loadingModels: 'Loading models', rotateHint: 'Turn your phone sideways to play',
  controlsTouch: 'Left thumb to move · buttons on the right to act',
  controlsKeyboard: 'WASD / arrow keys to move · Space to jump · F or click to attack · Esc to pause',
  attack: 'Attack', jump: 'Jump', use: 'Use', run: 'Run', left: 'Left', right: 'Right', brake: 'Brake', drift: 'Drift', gas: 'Gas',
  newBest: 'NEW BEST! {score}', soClose: 'So close! Only {n} more to beat your best ({best})', scoreBest: 'Score {score} · Best {best}',
  xpLine: '+{xp} XP · Level {level} ({into}/{next})', levelUp: 'Level up! You reached level {level}', unlocked: 'Unlocked: {name}',
  achievement: 'Achievement: {name}', goalComplete: 'Goal complete: {name}', nextGoal: 'Next goal: {name} ({done})', streak: '{n}-day streak',
  minutes: 'min',
  getIn: '{key} — get in', getOut: '{key} — get out',
  level: 'Level', levels: 'Levels', levelComplete: 'Level complete', nextLevel: 'Next level', locked: 'Locked',
  difficulty: 'Difficulty', easy: 'Easy', normal: 'Normal', hard: 'Hard', checkpoint: 'Checkpoint',
  continue: 'Continue', inventory: 'Bag', inventoryEmpty: 'Your bag is empty', close: 'Close', needs: 'Needs {name}',
  continueGame: 'Continue', newGame: 'New game', credits: 'Credits', craft: 'Craft', crafting: 'Make',
  reduceMotion: 'Reduce motion', largeText: 'Large text', colourSafe: 'Colour-blind colours', captions: 'Captions',
  capHit: 'You were hit', capEnemyDown: 'Enemy down', capPickup: 'Picked up', capReload: 'Reloading', capEmpty: 'Out of ammo', capBoss: 'A boss appears', capBossDown: 'Boss defeated', capLevelUp: 'Level up', capCoin: 'Coin', capDanger: 'Enemy spotted you',
  share: 'Share', copied: 'Copied!', shareText: 'I scored {score} in {game}! Can you beat it?', bestOnDevice: 'Best on this device',
  autoQuality: 'Auto quality', fpsCounter: 'FPS counter',
  shop: 'Shop', coins: 'Coins', buy: 'Buy', equip: 'Use', equipped: 'In use', owned: 'Owned', maxed: 'Max', levelShort: 'Lv {n}',
  controls: 'Controls', pressKey: 'Press a key (Esc to cancel)', resetControls: 'Reset controls', up: 'Up', down: 'Down', reload: 'Reload',
  crouch: 'Crouch / dive', language: 'Language',
  map: 'Map', minimap: 'Minimap', openMap: 'Open map', mapHint: 'Drag to move · pinch or scroll to zoom · tap to mark a spot',
  clearMarker: 'Clear marker', zoomIn: 'Zoom in', zoomOut: 'Zoom out', centreMap: 'My position',
  editControls: 'Edit controls', editControlsHint: 'Drag a control to move it', smaller: 'Smaller', bigger: 'Bigger', controlsOpacity: 'Opacity', done: 'Done',
  joystick: 'Joystick', fixedJoystick: 'Fixed joystick', editControlsMore: 'Pinch to resize · arrow keys move, + / − resize',
  controlsShrunk: 'Controls made smaller to fit this screen',
};

export type StringKey = keyof typeof EN;
export type GameLanguage = 'en' | 'hi' | ${INDIC_UNION};

const HI: Record<StringKey, string> = {
  ready: 'तैयार?', play: 'खेलें', settings: 'सेटिंग्स', paused: 'रुका हुआ', resume: 'जारी रखें', restart: 'फिर से शुरू', menu: 'मेनू',
  gameOver: 'गेम ओवर', youWin: 'आप जीत गए', playAgain: 'फिर खेलें', back: 'वापस', score: 'स्कोर', best: 'बेस्ट',
  sound: 'आवाज़', volume: 'वॉल्यूम', music: 'संगीत', effects: 'इफ़ेक्ट्स', graphics: 'ग्राफ़िक्स', graphicsQuality: 'ग्राफ़िक्स क्वालिटी',
  smooth: 'स्मूथ', balanced: 'संतुलित', sharp: 'शार्प', lookSpeed: 'कैमरा स्पीड', vibration: 'वाइब्रेशन', on: 'चालू', off: 'बंद',
  mute: 'आवाज़ बंद करें', soundOn: 'आवाज़ चालू करें', pause: 'रोकें', fullScreen: 'फ़ुल स्क्रीन', exitFullScreen: 'फ़ुल स्क्रीन बंद करें',
  loading: 'लोड हो रहा है', loadingModels: 'मॉडल लोड हो रहे हैं', rotateHint: 'खेलने के लिए फ़ोन को तिरछा करें',
  controlsTouch: 'बाएँ अंगूठे से चलें · दाईं ओर के बटन से एक्शन करें',
  controlsKeyboard: 'WASD / तीर कुंजियों से चलें · Space से कूदें · F या क्लिक से हमला · Esc से रोकें',
  attack: 'हमला', jump: 'कूदें', use: 'इस्तेमाल', run: 'दौड़ें', left: 'बाएँ', right: 'दाएँ', brake: 'ब्रेक', drift: 'ड्रिफ़्ट', gas: 'गैस',
  newBest: 'नया बेस्ट! {score}', soClose: 'बस {n} और! अपना बेस्ट ({best}) तोड़ने के लिए', scoreBest: 'स्कोर {score} · बेस्ट {best}',
  xpLine: '+{xp} XP · लेवल {level} ({into}/{next})', levelUp: 'लेवल अप! आप लेवल {level} पर पहुँचे', unlocked: 'अनलॉक: {name}',
  achievement: 'उपलब्धि: {name}', goalComplete: 'लक्ष्य पूरा: {name}', nextGoal: 'अगला लक्ष्य: {name} ({done})', streak: '{n} दिन लगातार',
  minutes: 'मिनट',
  getIn: '{key} — अंदर बैठें', getOut: '{key} — बाहर निकलें',
  level: 'लेवल', levels: 'लेवल', levelComplete: 'लेवल पूरा', nextLevel: 'अगला लेवल', locked: 'बंद',
  difficulty: 'कठिनाई', easy: 'आसान', normal: 'सामान्य', hard: 'कठिन', checkpoint: 'चेकपॉइंट',
  continue: 'आगे', inventory: 'थैला', inventoryEmpty: 'थैला खाली है', close: 'बंद करें', needs: '{name} चाहिए',
  continueGame: 'जारी रखें', newGame: 'नया गेम', credits: 'क्रेडिट्स', craft: 'बनाएँ', crafting: 'बनाना',
  reduceMotion: 'कम हलचल', largeText: 'बड़े अक्षर', colourSafe: 'कलर-ब्लाइंड रंग', captions: 'कैप्शन',
  capHit: 'आपको चोट लगी', capEnemyDown: 'दुश्मन गिरा', capPickup: 'उठाया', capReload: 'रीलोड', capEmpty: 'गोलियाँ ख़त्म', capBoss: 'बॉस आ गया', capBossDown: 'बॉस हारा', capLevelUp: 'लेवल अप', capCoin: 'सिक्का', capDanger: 'दुश्मन ने देख लिया',
  share: 'शेयर करें', copied: 'कॉपी हो गया!', shareText: 'मैंने {game} में {score} स्कोर किया! क्या आप इसे हरा सकते हैं?', bestOnDevice: 'इस फ़ोन पर सबसे अच्छे',
  autoQuality: 'ऑटो क्वालिटी', fpsCounter: 'FPS काउंटर',
  shop: 'दुकान', coins: 'सिक्के', buy: 'खरीदें', equip: 'चुनें', equipped: 'चुना हुआ', owned: 'आपका', maxed: 'पूरा', levelShort: 'लेवल {n}',
  controls: 'कंट्रोल्स', pressKey: 'कोई कुंजी दबाएँ (रद्द करने के लिए Esc)', resetControls: 'कंट्रोल्स रीसेट करें', up: 'ऊपर', down: 'नीचे', reload: 'रीलोड',
  crouch: 'झुकें / गोता', language: 'भाषा',
  map: 'नक्शा', minimap: 'छोटा नक्शा', openMap: 'नक्शा खोलें', mapHint: 'खींचकर घुमाएँ · पिंच या स्क्रॉल से ज़ूम करें · टैप करके जगह चिह्नित करें',
  clearMarker: 'निशान हटाएँ', zoomIn: 'ज़ूम इन', zoomOut: 'ज़ूम आउट', centreMap: 'मेरी जगह',
  editControls: 'कंट्रोल्स बदलें', editControlsHint: 'कंट्रोल को खींचकर नई जगह रखें', smaller: 'छोटा', bigger: 'बड़ा', controlsOpacity: 'पारदर्शिता', done: 'हो गया',
  joystick: 'जॉयस्टिक', fixedJoystick: 'स्थिर जॉयस्टिक', editControlsMore: 'पिंच करके आकार बदलें · तीर कुंजियों से खिसकाएँ, + / − से आकार बदलें',
  controlsShrunk: 'इस स्क्रीन में समाने के लिए कंट्रोल्स छोटे किए गए',
};

const INDIC: Record<Exclude<GameLanguage, 'en' | 'hi'>, Record<StringKey, string>> = {
${INDIC_TABLES}
};

export const GAME_STRINGS: Readonly<Record<GameLanguage, Record<StringKey, string>>> = { en: EN, hi: HI, ...INDIC };
/** Every language the kit writes, in the order the Settings list shows them. */
export const GAME_LANGUAGES = Object.keys(GAME_STRINGS) as GameLanguage[];
/** Each language in its own script — how a player finds theirs in a list. */
export const GAME_LANGUAGE_NATIVE_NAMES: Readonly<Record<GameLanguage, string>> = {
  en: 'English', hi: 'हिन्दी', ta: 'தமிழ்', te: 'తెలుగు', bn: 'বাংলা', mr: 'मराठी', gu: 'ગુજરાતી', kn: 'ಕನ್ನಡ', ml: 'മലയാളം', pa: 'ਪੰਜਾਬੀ', or: 'ଓଡ଼ିଆ',
};

let active: Record<StringKey, string> = { ...EN };
let activeLanguage: GameLanguage | 'custom' = 'en';
/** What the game itself chose (setGameLanguage) — the player's own choice, when saved, is shown instead. */
let creator: { language: GameLanguage | 'auto'; overrides: Partial<Record<StringKey, string>> } = { language: 'en', overrides: {} };
const PLAYER_LANGUAGE_KEY = 'nb-game-lang-v1';
const isLanguage = (v: unknown): v is GameLanguage => typeof v === 'string' && v in GAME_STRINGS;

/** The page's own language, then the browser's — for language: 'auto'. */
function detect(): GameLanguage {
  try {
    const page = typeof document !== 'undefined' ? document.documentElement?.lang ?? '' : '';
    const browser = typeof navigator !== 'undefined' ? navigator.language ?? '' : '';
    const code = (tag: string) => (tag.toLowerCase().match(/^[a-z]{2}/) ?? [''])[0];
    const pick = page ? code(page) : code(browser);
    return isLanguage(pick) ? pick : 'en';
  } catch { return 'en'; }
}

/**
 * Choose the words: 'en', 'hi', or 'auto' (the page's language). overrides replaces any key — the way a builder
 * gives Tamil, Bangla or any other language, or changes one label. A non-string override is ignored.
 */
export function setGameLanguage(language: GameLanguage | 'auto' = 'en', overrides: Partial<Record<StringKey, string>> = {}): GameLanguage {
  const clean: Partial<Record<StringKey, string>> = {};
  for (const [k, v] of Object.entries(overrides ?? {})) if (k in EN && typeof v === 'string' && v.trim()) clean[k as StringKey] = v;
  creator = { language: language === 'auto' || isLanguage(language) ? language : 'en', overrides: clean };
  const chosen = playerLanguage();
  return apply(chosen ?? resolve(creator.language), chosen ? {} : clean);
}

function resolve(language: GameLanguage | 'auto'): GameLanguage { return language === 'auto' ? detect() : language; }

function apply(lang: GameLanguage, clean: Partial<Record<StringKey, string>>): GameLanguage {
  active = { ...GAME_STRINGS[lang], ...clean };
  activeLanguage = Object.keys(clean).length ? 'custom' : lang;
  events.emit('LANGUAGE_CHANGED', { language: lang });
  return lang;
}

/** The language the player picked in Settings on this device, or null (the game's own choice stands). */
export function playerLanguage(): GameLanguage | null {
  try { const v = localStorage.getItem(PLAYER_LANGUAGE_KEY); return isLanguage(v) ? v : null; } catch { return null; }
}

/**
 * The player picks a language (Settings → Language); null goes back to the game's own. Saved on the device. The game's
 * own word changes (options.strings) are kept only in the game's own language — they are written in that language.
 */
export function choosePlayerLanguage(language: GameLanguage | null): GameLanguage {
  const lang = isLanguage(language) ? language : null;
  try { if (lang) localStorage.setItem(PLAYER_LANGUAGE_KEY, lang); else localStorage.removeItem(PLAYER_LANGUAGE_KEY); } catch { /* not saved */ }
  const own = resolve(creator.language);
  const target = lang ?? own;
  return apply(target, target === own ? creator.overrides : {});
}

/** The language on screen right now (the player's choice, else the game's). */
export function currentGameLanguage(): GameLanguage { return playerLanguage() ?? resolve(creator.language); }

export function gameLanguage(): GameLanguage | 'custom' { return activeLanguage; }

/** The word for key in the chosen language, with {placeholders} filled. Falls back to English, never to a key name. */
export function t(key: StringKey, vars?: Record<string, string | number>): string {
  let text = active[key] ?? EN[key] ?? '';
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.split('{' + k + '}').join(String(v));
  return text;
}
`;

const LOADING = `/**
 * LOADING — what is still being fetched or built, so the player sees honest progress instead of a blank screen
 * (admin 2026-11-19 game-gap audit: "loading screen nahi"). Real work only: a job is begun when a download or a
 * build starts and ended when it finishes; the fraction never moves on its own. The Hud draws it while active.
 */
import { events } from './events';
import { t } from './strings';

interface Job { label: string; fraction: number }

export interface LoadingState {
  /** Something is still loading. */
  active: boolean;
  /** 0..1 across everything begun since the last time nothing was loading. */
  fraction: number;
  /** What is loading now (the newest job). */
  label: string;
  pending: number;
}

const jobs = new Map<number, Job>();
let nextId = 1;
let finished = 0;

function snapshot(): LoadingState {
  const total = finished + jobs.size;
  let done = finished;
  let label = '';
  for (const job of jobs.values()) { done += Math.max(0, Math.min(1, job.fraction)); label = job.label; }
  return { active: jobs.size > 0, fraction: total === 0 ? 1 : done / total, label, pending: jobs.size };
}
const announce = (): void => { events.emit('LOADING_PROGRESS', snapshot()); };

export const loading = {
  /** A job starts; returns its id. */
  begin(label = t('loading')): number { const id = nextId++; jobs.set(id, { label, fraction: 0 }); announce(); return id; },
  /** How far one job is, 0..1 (only from real bytes or real steps). */
  progress(id: number, fraction: number): void { const job = jobs.get(id); if (!job || !Number.isFinite(fraction)) return; job.fraction = fraction; announce(); },
  /** A job finished (or failed — either way it is no longer loading). */
  end(id: number): void { if (jobs.delete(id)) finished++; if (jobs.size === 0) finished = 0; announce(); },
  get: snapshot,
  /** Track a promise as one job. */
  async track<T>(label: string, work: Promise<T>): Promise<T> { const id = loading.begin(label); try { return await work; } finally { loading.end(id); } },
};

// The model loader (externalAssets.ts / humanRuntime.ts) reports on the event bus, so it never depends on this file.
const assetJob = new Map<number, number>();
events.on('ASSET_LOADING', (p: { id?: unknown; fraction?: unknown; done?: unknown } | undefined) => {
  if (!p || typeof p.id !== 'number') return;
  let id = assetJob.get(p.id);
  if (id === undefined) { id = loading.begin(t('loadingModels')); assetJob.set(p.id, id); }
  if (p.done === true) { loading.end(id); assetJob.delete(p.id); return; }
  if (typeof p.fraction === 'number') loading.progress(id, p.fraction);
});
`;

const LEVELS = `/**
 * LEVELS, CHECKPOINTS AND FIRST-TIME HINTS (admin 2026-11-19 game-gap audit: no stage progression, no respawn at a
 * checkpoint, no tutorial — the LEVEL_* and CHECKPOINT_REACHED events were declared and nothing emitted them).
 *
 *   levels.define([{ name: 'Village' }, { name: 'Forest' }, { name: 'Fort' }], 'my-game');   // once, at start-up
 *   events.on('LEVEL_STARTED', ({ index }) => buildLevel(index));                              // the game builds it
 *   … levels.complete(stars);        // the round is won; the Hud offers Next level
 *   … levels.checkpoint(player.position); on death: const p = levels.respawnPoint(); if (p) put the player there
 *   showHint('jump', 'Press Space or Jump to jump over the gap');   // shown once per game, ever
 * Progress (unlocked levels, stars, the last checkpoint) is saved on the device per game.
 */
import { events } from './events';
import { state, setStatus } from './state';

export interface LevelDef { name: string; /** One line shown in the level list. */ goal?: string }
interface Progress { unlocked: number; stars: number[]; checkpoint: { level: number; x: number; y: number; z: number } | null; hints: string[] }

let defs: LevelDef[] = [];
let gameId = 'game';
let index = 0;
let progress: Progress = { unlocked: 0, stars: [], checkpoint: null, hints: [] };
const key = (): string => 'nb-levels-v1:' + gameId;

function load(): void {
  progress = { unlocked: 0, stars: [], checkpoint: null, hints: [] };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key()) : null;
    if (!raw) return;
    const p = JSON.parse(raw) as Partial<Progress>;
    if (typeof p.unlocked === 'number' && p.unlocked >= 0) progress.unlocked = Math.floor(p.unlocked);
    if (Array.isArray(p.stars)) progress.stars = p.stars.map((n) => (typeof n === 'number' ? Math.max(0, Math.min(3, Math.floor(n))) : 0));
    const c = p.checkpoint;
    if (c && typeof c.level === 'number' && [c.x, c.y, c.z].every((v) => typeof v === 'number' && Number.isFinite(v))) progress.checkpoint = { level: c.level, x: c.x, y: c.y, z: c.z };
    if (Array.isArray(p.hints)) progress.hints = p.hints.filter((h): h is string => typeof h === 'string').slice(0, 200);
  } catch { /* a corrupt save starts fresh */ }
}
function save(): void {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(key(), JSON.stringify(progress)); } catch { /* not saved, still played */ }
}

export const levels = {
  /** Declare the levels (once). Re-declaring keeps the saved progress for the same gameId. */
  define(list: LevelDef[], id = 'game'): void {
    defs = (Array.isArray(list) ? list : []).filter((l) => l && typeof l.name === 'string').map((l) => ({ name: l.name, goal: l.goal }));
    gameId = String(id || 'game');
    load();
    index = Math.min(progress.unlocked, Math.max(0, defs.length - 1));
    state.level = index + 1;
    events.emit('LEVELS_CHANGED', {});
  },
  get count(): number { return defs.length; },
  get list(): readonly LevelDef[] { return defs; },
  get index(): number { return index; },
  get current(): LevelDef | null { return defs[index] ?? null; },
  get hasNext(): boolean { return index + 1 < defs.length; },
  isUnlocked(i: number): boolean { return i >= 0 && i < defs.length && i <= progress.unlocked; },
  stars(i: number): number { return progress.stars[i] ?? 0; },
  /** Begin level i (when unlocked): LEVEL_STARTED { index, name } — the game builds that level. */
  start(i: number): boolean {
    if (!levels.isUnlocked(i)) return false;
    index = i; state.level = i + 1;
    if (progress.checkpoint && progress.checkpoint.level !== i) progress.checkpoint = null;
    save();
    events.emit('LEVEL_STARTED', { index: i, name: defs[i].name });
    return true;
  },
  /** The current level is beaten: stars (0..3) kept at their best, the next level unlocked, the round won. */
  complete(stars = 1): void {
    if (!defs.length) return;
    const s = Math.max(0, Math.min(3, Math.floor(stars)));
    progress.stars[index] = Math.max(progress.stars[index] ?? 0, s);
    progress.unlocked = Math.max(progress.unlocked, Math.min(defs.length - 1, index + 1));
    progress.checkpoint = null;
    save();
    events.emit('LEVEL_COMPLETED', { index, name: defs[index].name, stars: s, next: index + 1 < defs.length });
    setStatus('won');
  },
  /** Start the level after this one. */
  next(): boolean { return levels.start(index + 1); },
  /** Remember where the player is (CHECKPOINT_REACHED); a death can resume here. */
  checkpoint(p: { x: number; y: number; z: number }): void {
    if (![p?.x, p?.y, p?.z].every((v) => typeof v === 'number' && Number.isFinite(v))) return;
    progress.checkpoint = { level: index, x: p.x, y: p.y, z: p.z };
    save();
    events.emit('CHECKPOINT_REACHED', { level: index, position: { x: p.x, y: p.y, z: p.z } });
  },
  /** The last checkpoint in THIS level, or null (start from the level's beginning). */
  respawnPoint(): { x: number; y: number; z: number } | null {
    const c = progress.checkpoint;
    return c && c.level === index ? { x: c.x, y: c.y, z: c.z } : null;
  },
  /** Forget all progress for this game (a "reset progress" button). */
  reset(): void { progress = { unlocked: 0, stars: [], checkpoint: null, hints: [] }; index = 0; save(); events.emit('LEVELS_CHANGED', {}); },
};

/**
 * Show a hint ONCE per game, ever (first-time tutorial): HINT { id, text, seconds }. The kit's Hud shows it; the next
 * time the player plays, it stays quiet. Returns whether it was shown.
 */
export function showHint(id: string, text: string, seconds = 4): boolean {
  if (!id || !text || progress.hints.includes(id)) return false;
  progress.hints.push(id);
  save();
  events.emit('HINT', { id, text, seconds: Math.max(1, Math.min(15, seconds)) });
  return true;
}
`;

const QUESTS = `/**
 * OBJECTIVES AND QUESTS (admin 2026-11-19 game-gap audit: "objective / quest tracker nahi" — QUEST_STARTED and
 * QUEST_COMPLETED were declared and nothing used them). What the player is trying to do, on screen, with progress.
 *
 *   objectives.set([{ id: 'coins', text: 'Collect coins', target: 10 }, { id: 'boss', text: 'Defeat the guard' }]);
 *   objectives.progress('coins');          // +1 (or progress('coins', 3))
 *   objectives.complete('boss');
 *   objectives.allDone                     // true once every one is done
 * The kit's Hud shows the list; QUEST_STARTED / QUEST_COMPLETED / OBJECTIVES_CHANGED are announced.
 */
import { events } from './events';
import { state } from './state';

export interface Objective { id: string; text: string; target: number; progress: number; done: boolean }

let list: Objective[] = [];
const changed = (): void => { events.emit('OBJECTIVES_CHANGED', { objectives: objectives.list }); };

export const objectives = {
  /** Replace the list (a new level, a new chapter). */
  set(items: Array<{ id: string; text: string; target?: number }>): void {
    list = (Array.isArray(items) ? items : []).filter((o) => o && o.id && o.text)
      .map((o) => ({ id: String(o.id), text: String(o.text), target: Math.max(1, Math.floor(o.target ?? 1)), progress: 0, done: false }));
    for (const o of list) events.emit('QUEST_STARTED', { id: o.id, text: o.text });
    changed();
  },
  /** Add progress (default 1); reaching the target completes it. */
  progress(id: string, amount = 1): void {
    const o = list.find((x) => x.id === id);
    if (!o || o.done || !Number.isFinite(amount)) return;
    o.progress = Math.max(0, Math.min(o.target, o.progress + amount));
    if (o.progress >= o.target) objectives.complete(id); else changed();
  },
  complete(id: string): void {
    const o = list.find((x) => x.id === id);
    if (!o || o.done) return;
    o.done = true; o.progress = o.target;
    if (!state.questsCompleted.includes(o.id)) state.questsCompleted.push(o.id);
    events.emit('QUEST_COMPLETED', { id: o.id, text: o.text });
    changed();
  },
  get list(): readonly Objective[] { return list.map((o) => ({ ...o })); },
  get allDone(): boolean { return list.length > 0 && list.every((o) => o.done); },
  clear(): void { list = []; changed(); },
};
`;

const INVENTORY = `/**
 * THE PLAYER'S BAG (admin 2026-11-19 game-gap audit: \`state.inventory\` existed and nothing could add to it, count it,
 * use an item or show it). Items are stacks of ids kept IN \`state.inventory\` itself, so save(), load() and a restart
 * already handle the bag — there is no second copy to drift.
 *
 *   inventory.define({ potion: { name: 'Health potion', icon: '🧪', usable: true }, key: { name: 'Gate key', icon: '🔑' } });
 *   inventory.onUse('potion', () => healPlayer(30));   // return false to keep the item (e.g. already at full health)
 *   inventory.add('potion', 2); inventory.has('key'); inventory.remove('key');
 * The kit's Hud shows a bag button once anything is in it (I on a keyboard); INVENTORY_CHANGED / ITEM_USED are announced.
 */
import { events } from './events';
import { state } from './state';

export interface ItemInfo { name?: string; icon?: string; description?: string; usable?: boolean; max?: number }
export interface ItemStack { id: string; name: string; icon: string; description: string; count: number; usable: boolean }

const info = new Map<string, ItemInfo>();
const handlers = new Map<string, (id: string) => boolean | void>();
const changed = (): void => { events.emit('INVENTORY_CHANGED', { items: inventory.list }); };
const valid = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64;
const whole = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

export const inventory = {
  /** Names, icons and rules for item ids. An undefined id still works — it shows its id. */
  define(items: Record<string, ItemInfo>): void {
    for (const [id, i] of Object.entries(items ?? {})) if (valid(id) && i) info.set(id, i);
    changed();
  },
  /** The item's display name (its id when it was never defined). */
  nameOf(id: string): string { return info.get(id)?.name ?? id; },
  count(id: string): number { return state.inventory.filter((x) => x === id).length; },
  has(id: string, count = 1): boolean { return inventory.count(id) >= Math.max(1, whole(count)); },
  /** Add up to \`count\` (a stack holds at most \`max\`, default 99). Returns how many were added. */
  add(id: string, count = 1): number {
    if (!valid(id)) return 0;
    const room = Math.max(0, whole(info.get(id)?.max ?? 99) - inventory.count(id));
    const n = Math.min(room, whole(count));
    for (let i = 0; i < n; i++) state.inventory.push(id);
    if (n > 0) changed();
    return n;
  },
  /** Take \`count\` away — all of them or none (a recipe needing 3 never takes 2). */
  remove(id: string, count = 1): boolean {
    const n = Math.max(1, whole(count));
    if (!inventory.has(id, n)) return false;
    let left = n;
    for (let i = state.inventory.length - 1; i >= 0 && left > 0; i--) if (state.inventory[i] === id) { state.inventory.splice(i, 1); left--; }
    changed();
    return true;
  },
  /** What happens when the player uses an item. Return false to keep it. */
  onUse(id: string, fn: (id: string) => boolean | void): () => void {
    handlers.set(id, fn);
    return () => { if (handlers.get(id) === fn) handlers.delete(id); };
  },
  /** Use one: runs its onUse, then spends it. False when there is none, or nothing to do with it. */
  use(id: string): boolean {
    const fn = handlers.get(id);
    if (!inventory.has(id) || (!fn && !info.get(id)?.usable)) return false;
    if (fn && fn(id) === false) return false;
    inventory.remove(id, 1);
    events.emit('ITEM_USED', { id, left: inventory.count(id) });
    return true;
  },
  /** One entry per kind, in the order they were first picked up. */
  get list(): ItemStack[] {
    const order: string[] = [];
    for (const id of state.inventory) if (!order.includes(id)) order.push(id);
    return order.map((id) => {
      const i = info.get(id) ?? {};
      return { id, name: inventory.nameOf(id), icon: i.icon ?? '◆', description: i.description ?? '', count: inventory.count(id), usable: !!(i.usable || handlers.has(id)) };
    });
  },
  clear(): void { state.inventory.length = 0; changed(); },
};
`;

const PERF = `/**
 * SMOOTH ON EVERY PHONE (admin 2026-11-19 game-gap audit: no frame-rate watch and no automatic quality — a game that ran
 * at 60 on a laptop ran at 18 on a budget phone and stayed there). The governor watches the real frame time and steps
 * the picture DOWN one level after a few seconds of struggling, and back up after a long good run. It never goes above
 * what the player chose in Settings, and the player can turn it off (Settings → Auto quality).
 *
 *   const gov = createPerfGovernor();
 *   gov.feed(frameSeconds);   // every drawn frame; true when the step changed
 *   gov.fps, gov.drop          // smoothed frames per second; 0, 1 or 2 levels below the player's choice
 * Hitches (a tab switch, a long load) are ignored, and so are the first seconds while the world is still building.
 */
export interface PerfOptions {
  /** Below this many frames a second counts as struggling. */
  low?: number;
  /** Above this counts as comfortable. */
  high?: number;
  /** Seconds of struggling before stepping down. */
  downAfter?: number;
  /** Seconds of comfort before stepping back up. */
  upAfter?: number;
  /** Seconds ignored at the start. */
  warmup?: number;
  /** The most levels it may drop. */
  maxDrop?: number;
  /** Levels below the player's choice to START at (a budget phone starts at 1) — it steps back up after a smooth run. */
  startDrop?: number;
}

/**
 * A BUDGET PHONE (2026-11-21, admin plan: "smooth on cheap Android phones"). Every game started at the highest picture
 * and only stepped down after 3 seconds of stutter — and again after 3 more — so a cheap phone's first impression was a
 * stutter. A phone that says it has 3 GB of memory or less (Chrome's deviceMemory), or — when it does not say — two cores
 * or fewer, starts one level lower instead. Cores alone are not enough: many cheap phones have eight, and iPhones report
 * four. PURE given its input.
 */
export function budgetDevice(nav?: { deviceMemory?: number; hardwareConcurrency?: number } | null): boolean {
  const n = nav === undefined ? (typeof navigator !== 'undefined' ? (navigator as unknown as { deviceMemory?: number; hardwareConcurrency?: number }) : null) : nav;
  if (!n) return false;
  const mem = typeof n.deviceMemory === 'number' && n.deviceMemory > 0 ? n.deviceMemory : null;
  const cores = typeof n.hardwareConcurrency === 'number' && n.hardwareConcurrency > 0 ? n.hardwareConcurrency : null;
  if (mem !== null) return mem <= 3;
  return cores !== null && cores <= 2;
}

export interface PerfGovernor { feed(frameSeconds: number): boolean; readonly fps: number; readonly drop: number; reset(): void }

export function createPerfGovernor(o: PerfOptions = {}): PerfGovernor {
  const low = o.low ?? 40, high = o.high ?? 56, downAfter = o.downAfter ?? 3, upAfter = o.upAfter ?? 12;
  const warmup = o.warmup ?? 2, maxDrop = Math.max(0, Math.floor(o.maxDrop ?? 2));
  const startDrop = Math.min(maxDrop, Math.max(0, Math.floor(o.startDrop ?? 0)));
  let fps = 60, drop = startDrop, elapsed = 0, slow = 0, fast = 0;
  return {
    feed(dt: number): boolean {
      // A hitch is not the device's pace: a tab switch or a long load would otherwise drop quality for nothing.
      if (!Number.isFinite(dt) || dt <= 0 || dt > 0.25) return false;
      elapsed += dt;
      fps += (1 / dt - fps) * Math.min(1, dt * 2);       // smoothed over about half a second
      if (elapsed < warmup) return false;
      if (fps < low) { slow += dt; fast = 0; } else if (fps > high) { fast += dt; slow = 0; } else { slow = 0; fast = 0; }
      if (slow >= downAfter && drop < maxDrop) { drop++; slow = 0; fps = Math.max(fps, low); return true; }
      if (fast >= upAfter && drop > 0) { drop--; fast = 0; return true; }
      return false;
    },
    get fps(): number { return fps; },
    get drop(): number { return drop; },
    reset(): void { fps = 60; drop = startDrop; elapsed = 0; slow = 0; fast = 0; },
  };
}

/** The player's quality stepped down \`drop\` levels (high → medium → low). */
export function steppedQuality(chosen: 'low' | 'medium' | 'high', drop: number): 'low' | 'medium' | 'high' {
  const order = ['high', 'medium', 'low'] as const;
  return order[Math.min(2, order.indexOf(chosen) + Math.max(0, Math.floor(drop)))];
}
`;

const ECONOMY = `/**
 * COINS, A SHOP, UPGRADES AND A GARAGE (admin 2026-11-19 game-gap audit: no currency, no shop, no upgrades, no car or
 * character to choose — nothing to come back for). Saved on the device per game, so coins and purchases survive a
 * restart and a reload.
 *
 *   economy.setup({ id: 'desert-rally', startCoins: 50, items: [
 *     { id: 'red',    name: 'Red car',    price: 0,   slot: 'car' },             // price 0 = owned and in use from the start
 *     { id: 'blue',   name: 'Blue racer', price: 300, slot: 'car', icon: '🏎️' },
 *     { id: 'engine', name: 'Engine',     price: 100, levels: 5 },               // an upgrade: 100, 150, 225 … (priceStep 1.5)
 *     { id: 'potion', name: 'Potion',     price: 40,  kind: 'item' },            // a consumable: goes in the bag
 *   ] });
 *   economy.earn(10);                                 // a coin picked up
 *   const top = economy.stat('engine', 30, 4);        // 30 + 4 per engine level
 *   economy.equipped('car')                           // 'red' — build that car; SHOP_CHANGED says when it changes
 * The kit's Hud shows the coins and a Shop on the start and game-over screens. COINS_CHANGED / SHOP_CHANGED are announced.
 */
import { events } from './events';
import { inventory } from './inventory';

export interface ShopItem {
  id: string; name: string; price: number; icon?: string; description?: string;
  /** A slot ('car', 'character', 'gun'): owned items in it are chosen between, one in use at a time. */
  slot?: string;
  /** An upgrade: how many times it can be bought. Each level costs priceStep (default 1.5) times the last. */
  levels?: number; priceStep?: number;
  /** 'item' = a consumable that goes in the bag (core/inventory.ts) every time it is bought. */
  kind?: 'item';
}
export type BuyResult = 'bought' | 'owned' | 'poor' | 'max' | 'unknown';
export interface ShopEntry extends ShopItem { owned: boolean; level: number; nextPrice: number | null; inUse: boolean }

interface Saved { coins: number; owned: Record<string, number>; equipped: Record<string, string> }
let key = 'nb-economy:game';
let items: ShopItem[] = [];
let data: Saved = { coins: 0, owned: {}, equipped: {} };
const whole = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

function persist(): void { try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* full or blocked storage: play on */ } }
function read(): Saved | null {
  try {
    const p = JSON.parse(localStorage.getItem(key) || 'null');
    if (!p || typeof p !== 'object') return null;
    const owned: Record<string, number> = {}; const equipped: Record<string, string> = {};
    for (const [k, v] of Object.entries(p.owned ?? {})) if (whole(v) > 0) owned[k] = whole(v);
    for (const [k, v] of Object.entries(p.equipped ?? {})) if (typeof v === 'string') equipped[k] = v;
    return { coins: whole(p.coins), owned, equipped };
  } catch { return null; }
}
const find = (id: string): ShopItem | undefined => items.find((i) => i.id === id);
const maxLevel = (i: ShopItem): number => (i.kind === 'item' ? Infinity : Math.max(1, whole(i.levels ?? 1)));
const coinsChanged = (): void => { events.emit('COINS_CHANGED', { coins: data.coins }); };
const shopChanged = (id: string, action: string): void => { events.emit('SHOP_CHANGED', { id, action }); };

/** Free items are owned, and every slot has something in use when anything in it is owned. */
function settle(): void {
  for (const i of items) if (whole(i.price) === 0 && i.kind !== 'item' && !data.owned[i.id]) data.owned[i.id] = 1;
  const slots = new Set(items.filter((i) => i.slot).map((i) => i.slot as string));
  for (const slot of slots) {
    const current = find(data.equipped[slot] ?? '');
    if (current && current.slot === slot && data.owned[current.id]) continue;
    const first = items.find((i) => i.slot === slot && data.owned[i.id]);
    if (first) data.equipped[slot] = first.id; else delete data.equipped[slot];
  }
}

export const economy = {
  /** Declare the shop and load this game's saved wallet. Call once, before the start screen shows. */
  setup(o: { id?: string; items?: ShopItem[]; startCoins?: number }): void {
    key = 'nb-economy:' + String(o?.id ?? 'game');
    items = (Array.isArray(o?.items) ? o.items : []).filter((i) => i && typeof i.id === 'string' && i.id && typeof i.name === 'string')
      .map((i) => ({ ...i, price: whole(i.price) }));
    data = read() ?? { coins: whole(o?.startCoins), owned: {}, equipped: {} };
    settle(); persist();
    coinsChanged(); shopChanged('', 'setup');
  },
  get ready(): boolean { return items.length > 0; },
  get coins(): number { return data.coins; },
  earn(amount: number): void { const n = whole(amount); if (!n) return; data.coins += n; persist(); coinsChanged(); },
  /** Pay \`amount\` if the player has it — all or nothing. */
  spend(amount: number): boolean {
    const n = whole(amount);
    if (n > data.coins) return false;
    if (!n) return true;
    data.coins -= n; persist(); coinsChanged();
    return true;
  },
  level(id: string): number { return data.owned[id] ?? 0; },
  owns(id: string): boolean { return (data.owned[id] ?? 0) > 0; },
  /** What the next purchase of \`id\` costs, or null when it cannot be bought again. */
  priceOf(id: string): number | null {
    const i = find(id);
    if (!i) return null;
    const lv = economy.level(id);
    if (lv >= maxLevel(i)) return null;
    if (i.kind === 'item') return i.price;
    return Math.round(i.price * Math.pow(i.priceStep && i.priceStep > 0 ? i.priceStep : 1.5, lv));
  },
  buy(id: string): BuyResult {
    const i = find(id);
    if (!i) return 'unknown';
    const price = economy.priceOf(id);
    if (price === null) return maxLevel(i) === 1 ? 'owned' : 'max';
    if (!economy.spend(price)) return 'poor';
    if (i.kind === 'item') inventory.add(i.id, 1);
    else data.owned[id] = economy.level(id) + 1;
    // A new car or character is put to use at once — that is why it was bought.
    if (i.slot) data.equipped[i.slot] = i.id;
    persist(); shopChanged(id, 'bought');
    return 'bought';
  },
  /** Put an owned slot item in use. */
  equip(id: string): boolean {
    const i = find(id);
    if (!i || !i.slot || !economy.owns(id)) return false;
    data.equipped[i.slot] = id; persist(); shopChanged(id, 'equipped');
    return true;
  },
  equipped(slot: string): string | null { return data.equipped[slot] ?? null; },
  /** A number that grows with an upgrade: base + perLevel × its level. */
  stat(id: string, base: number, perLevel: number): number { return base + perLevel * economy.level(id); },
  get list(): ShopEntry[] {
    return items.map((i) => ({ ...i, owned: economy.owns(i.id), level: economy.level(i.id), nextPrice: economy.priceOf(i.id), inUse: !!i.slot && data.equipped[i.slot] === i.id }));
  },
  /** Wipe this game's wallet and purchases (a "reset progress" button). */
  reset(): void { data = { coins: 0, owned: {}, equipped: {} }; settle(); persist(); coinsChanged(); shopChanged('', 'reset'); },
};
`;

const POWERUPS = `/**
 * POWER-UPS (admin 2026-11-19 game-gap audit: no timed boosts — every "speed boost" or "shield" was a hand-rolled
 * setTimeout that kept running through the pause menu and survived a restart). A power-up here lasts game time: it
 * counts down only while the round runs, freezes in the pause menu, and every one ends when a new round starts.
 *
 *   powerUps.define({ speed: { name: 'Speed', icon: '⚡', seconds: 6 }, shield: { name: 'Shield', icon: '🛡️', seconds: 8 },
 *                     magnet: { name: 'Magnet', icon: '🧲', seconds: 10, stack: 'extend' } });
 *   powerUps.give('speed');                                   // on pickup
 *   const run = powerUps.value('speed', 6, 10);               // 10 while it lasts, 6 otherwise
 *   if (powerUps.active('shield')) return;                    // ignore the hit
 * Picking one up again: 'refresh' (default) restarts its clock, 'extend' adds its time, 'stack' raises its level (up to
 * maxStacks) and restarts the clock. The kit's Hud shows each with a ring for the time left.
 */
import { events } from './events';

export interface PowerUpDef {
  name?: string; icon?: string;
  /** How long one pickup lasts, in seconds of play. */
  seconds: number;
  stack?: 'refresh' | 'extend' | 'stack';
  maxStacks?: number;
  /** Called when it starts (and with the new level when it stacks). */
  onStart?: (level: number) => void;
  onEnd?: () => void;
}
export interface ActivePowerUp { id: string; name: string; icon: string; remaining: number; total: number; level: number }

const defs = new Map<string, PowerUpDef>();
const live = new Map<string, { remaining: number; total: number; level: number }>();
const changed = (): void => { events.emit('POWERUPS_CHANGED', { active: powerUps.list }); };
const safe = (fn: (() => void) | undefined): void => { try { fn?.(); } catch (e) { console.error('[powerUps]', e); } };

export const powerUps = {
  define(items: Record<string, PowerUpDef>): void {
    for (const [id, d] of Object.entries(items ?? {})) if (id && d && Number.isFinite(d.seconds) && d.seconds > 0) defs.set(id, d);
  },
  /** Start (or re-apply) a power-up. Unknown ids are refused. seconds overrides the defined length. */
  give(id: string, seconds?: number): boolean {
    const d = defs.get(id);
    if (!d) return false;
    const len = Number.isFinite(seconds) && (seconds as number) > 0 ? (seconds as number) : d.seconds;
    const cur = live.get(id);
    if (!cur) {
      live.set(id, { remaining: len, total: len, level: 1 });
      safe(() => d.onStart?.(1));
      events.emit('POWERUP_STARTED', { id, level: 1 });
    } else if ((d.stack ?? 'refresh') === 'extend') {
      cur.remaining += len; cur.total = Math.max(cur.total, cur.remaining);
    } else if (d.stack === 'stack') {
      const level = Math.min(Math.max(1, Math.floor(d.maxStacks ?? 3)), cur.level + 1);
      if (level !== cur.level) { cur.level = level; safe(() => d.onStart?.(level)); events.emit('POWERUP_STARTED', { id, level }); }
      cur.remaining = Math.max(cur.remaining, len); cur.total = Math.max(cur.total, len);
    } else {
      cur.remaining = Math.max(cur.remaining, len); cur.total = Math.max(cur.total, cur.remaining);
    }
    changed();
    return true;
  },
  /** Advance the clocks by dt seconds of play (the 3D shell calls this every step of a running round). */
  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0 || live.size === 0) return;
    const ended: string[] = [];
    for (const [id, p] of live) { p.remaining -= dt; if (p.remaining <= 0) ended.push(id); }
    for (const id of ended) powerUps.end(id);
  },
  end(id: string): void {
    if (!live.delete(id)) return;
    safe(() => defs.get(id)?.onEnd?.());
    events.emit('POWERUP_ENDED', { id });
    changed();
  },
  active(id: string): boolean { return live.has(id); },
  level(id: string): number { return live.get(id)?.level ?? 0; },
  remaining(id: string): number { return Math.max(0, live.get(id)?.remaining ?? 0); },
  /** boosted while the power-up lasts, base otherwise. */
  value<T>(id: string, base: T, boosted: T): T { return live.has(id) ? boosted : base; },
  get list(): ActivePowerUp[] {
    return [...live].map(([id, p]) => { const d = defs.get(id) ?? { seconds: p.total }; return { id, name: d.name ?? id, icon: d.icon ?? '★', remaining: Math.max(0, p.remaining), total: p.total, level: p.level }; });
  },
  /** End every power-up (a new round). */
  clear(): void { for (const id of [...live.keys()]) powerUps.end(id); },
};
`;

const LOOT = `/**
 * LOOT TABLES (admin 2026-11-19 game-gap audit: no drops — an enemy died and nothing happened, or the model wrote
 * Math.random() < 0.1 and a player went 40 kills without the item). Weighted entries with rarities, a "nothing" entry,
 * amounts, and a pity rule so bad luck has a ceiling.
 *
 *   const drops = createLootTable([
 *     { item: null, weight: 50 },                                  // nothing
 *     { item: 'coin', weight: 40, count: [1, 5] },
 *     { item: 'potion', weight: 9, rarity: 'rare' },
 *     { item: 'golden-sword', weight: 1, rarity: 'legendary' },
 *   ], { pity: { rarity: 'rare', after: 15 } });                    // a rare or better at least every 15 rolls
 *   const d = drops.roll();      // { item, rarity, count } — LOOT_DROPPED is announced when there is an item
 */
import { events } from './events';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
const ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
export interface LootEntry { item: string | null; weight: number; rarity?: Rarity; count?: [number, number] }
export interface LootDrop { item: string | null; rarity: Rarity; count: number }
export interface LootTable { roll(rng?: () => number): LootDrop; chances(): Array<{ item: string | null; rarity: Rarity; chance: number }>; readonly sincePity: number }

export function createLootTable(entries: LootEntry[], o: { pity?: { rarity: Rarity; after: number } } = {}): LootTable {
  const list = (Array.isArray(entries) ? entries : []).filter((e) => e && Number.isFinite(e.weight) && e.weight > 0).map((e) => ({ ...e, rarity: e.rarity ?? 'common' as Rarity }));
  if (list.length === 0) throw new Error('a loot table needs at least one entry with a positive weight');
  const total = list.reduce((n, e) => n + e.weight, 0);
  const pity = o.pity && ORDER.includes(o.pity.rarity) && o.pity.after >= 1 ? o.pity : null;
  const pityPool = pity ? list.filter((e) => e.item !== null && ORDER.indexOf(e.rarity) >= ORDER.indexOf(pity.rarity)) : [];
  let since = 0;
  const pick = (pool: typeof list, r: number) => {
    const sum = pool.reduce((n, e) => n + e.weight, 0);
    let x = r * sum;
    for (const e of pool) { x -= e.weight; if (x < 0) return e; }
    return pool[pool.length - 1];
  };
  return {
    roll(rng: () => number = Math.random): LootDrop {
      const forced = pity && pityPool.length > 0 && since >= pity.after - 1;
      const e = forced ? pick(pityPool, rng()) : pick(list, rng());
      const counts = e.count ?? [1, 1];
      const lo = Math.max(0, Math.floor(Math.min(counts[0], counts[1]))), hi = Math.max(lo, Math.floor(Math.max(counts[0], counts[1])));
      const count = e.item === null ? 0 : lo + Math.floor(rng() * (hi - lo + 1));
      if (pity) since = e.item !== null && ORDER.indexOf(e.rarity) >= ORDER.indexOf(pity.rarity) ? 0 : since + 1;
      const drop = { item: e.item, rarity: e.rarity, count };
      if (drop.item !== null && drop.count > 0) events.emit('LOOT_DROPPED', drop);
      return drop;
    },
    chances() { return list.map((e) => ({ item: e.item, rarity: e.rarity, chance: e.weight / total })); },
    get sincePity() { return since; },
  };
}
`;

const LEADERBOARD = `/**
 * THE BEST SCORES ON THIS DEVICE (admin 2026-11-19 game-gap audit: no leaderboard — one "best" number, nothing to climb).
 * A top ten per game, saved on the device. It is honest about what it is: the scores played HERE, not the world — a
 * worldwide board needs an online service the game does not have.
 *
 *   leaderboard.record('desert-rally', 1250)   → 3 (the place it took), or null outside the top ten
 *   leaderboard.top('desert-rally', 5)          → [{ score, name, at }, …] best first
 * The 3D shell records every finished round by itself and the end screen lists the top five.
 */
import { events } from './events';

export interface ScoreEntry { score: number; name: string; at: number }
const SIZE = 10;
const key = (gameId: string): string => 'nb-leaderboard:' + String(gameId || 'game');

function read(gameId: string): ScoreEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key(gameId)) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((e) => e && Number.isFinite(e.score) && e.score >= 0)
      .map((e) => ({ score: Math.floor(e.score), name: String(e.name ?? 'You').slice(0, 24), at: Number.isFinite(e.at) ? e.at : 0 }))
      .sort((a, b) => b.score - a.score || a.at - b.at).slice(0, SIZE);
  } catch { return []; }
}

let last: { gameId: string; at: number } | null = null;

export const leaderboard = {
  /** Record a finished round. Returns its place (1 = best) or null when it did not make the top ten. */
  record(gameId: string, score: number, name = 'You'): number | null {
    if (!Number.isFinite(score) || score <= 0) return null;
    const entry: ScoreEntry = { score: Math.floor(score), name: String(name).slice(0, 24) || 'You', at: Date.now() };
    const list = [...read(gameId), entry].sort((a, b) => b.score - a.score || a.at - b.at).slice(0, SIZE);
    const place = list.indexOf(entry);
    if (place < 0) return null;
    try { localStorage.setItem(key(gameId), JSON.stringify(list)); } catch { /* full or blocked storage: the round still counts on screen */ }
    last = { gameId, at: entry.at };
    events.emit('LEADERBOARD_CHANGED', { gameId, place: place + 1 });
    return place + 1;
  },
  top(gameId: string, n = SIZE): ScoreEntry[] { return read(gameId).slice(0, Math.max(0, n)); },
  /** Is this entry the one just recorded (for highlighting it)? */
  isLatest(gameId: string, e: ScoreEntry): boolean { return !!last && last.gameId === gameId && last.at === e.at; },
  clear(gameId: string): void { try { localStorage.removeItem(key(gameId)); } catch { /* nothing to clear */ } last = null; events.emit('LEADERBOARD_CHANGED', { gameId, place: null }); },
};
`;

const CRAFTING = `/**
 * CRAFTING (admin 2026-11-19 game-gap audit: no crafting — a survival game's "make a sword from wood and iron" was a
 * hand-rolled check that took the wood and then found there was no iron). Recipes over the bag (core/inventory.ts):
 * crafting takes every ingredient or none of them.
 *
 *   crafting.define([{ id: 'sword', name: 'Sword', needs: { wood: 2, iron: 3 }, makes: { item: 'sword', count: 1 } },
 *                    { id: 'torch', name: 'Torch', needs: { wood: 1, coal: 1 }, makes: { item: 'torch', count: 4 } }]);
 *   crafting.canCraft('sword');  crafting.missing('sword') → [{ item: 'iron', need: 3, have: 1 }]
 *   crafting.craft('sword')      → true: the ingredients are gone and the sword is in the bag (ITEM_CRAFTED)
 * The kit's bag screen lists the recipes with what each needs and a Craft button.
 */
import { events } from './events';
import { inventory } from './inventory';

export interface Recipe { id: string; name: string; icon?: string; needs: Record<string, number>; makes: { item: string; count?: number } }
export interface RecipeView extends Recipe { can: boolean; missing: Array<{ item: string; need: number; have: number }> }

let recipes: Recipe[] = [];
const whole = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

export const crafting = {
  define(list: Recipe[]): void {
    recipes = (Array.isArray(list) ? list : []).filter((r) => r && r.id && r.makes && r.makes.item && r.needs && Object.values(r.needs).some((n) => whole(n) > 0));
  },
  missing(id: string): Array<{ item: string; need: number; have: number }> {
    const r = recipes.find((x) => x.id === id);
    if (!r) return [];
    return Object.entries(r.needs).map(([item, n]) => ({ item, need: whole(n), have: inventory.count(item) })).filter((m) => m.need > m.have);
  },
  canCraft(id: string): boolean { return recipes.some((r) => r.id === id) && crafting.missing(id).length === 0; },
  /** Make it: every ingredient is taken, or none is. Returns false when something is missing (or the bag is full). */
  craft(id: string): boolean {
    const r = recipes.find((x) => x.id === id);
    if (!r || !crafting.canCraft(id)) return false;
    const count = Math.max(1, whole(r.makes.count ?? 1));
    // Room check first: a full stack must not swallow the ingredients and give nothing back.
    const before = inventory.count(r.makes.item);
    const taken: Array<[string, number]> = [];
    for (const [item, n] of Object.entries(r.needs)) { if (whole(n) > 0 && inventory.remove(item, whole(n))) taken.push([item, whole(n)]); }
    const added = inventory.add(r.makes.item, count);
    if (added === 0 && inventory.count(r.makes.item) === before) {
      for (const [item, n] of taken) inventory.add(item, n);   // put everything back
      return false;
    }
    events.emit('ITEM_CRAFTED', { id: r.id, item: r.makes.item, count: added });
    return true;
  },
  get list(): RecipeView[] { return recipes.map((r) => ({ ...r, can: crafting.canCraft(r.id), missing: crafting.missing(r.id) })); },
};
`;

const DIALOGUE = `/**
 * TALKING TO PEOPLE (admin 2026-11-19 game-gap audit: an RPG had no dialogue box and no choices). A speaker, a line,
 * and — when the story forks — choices; a choice can need an item from the bag. While someone is talking the game
 * holds still (the shell does not run your update), and the press that ends the talk is not also a jump.
 *
 *   await dialogue.say('Guard', 'Halt! Who goes there?');
 *   const pick = await dialogue.open({ start: 'hi', nodes: {
 *     hi:  { speaker: 'Trader', text: 'Want a potion?', choices: [
 *            { id: 'buy', text: 'Yes (1 coin)', requires: { item: 'coin' }, onChoose: () => { inventory.remove('coin'); inventory.add('potion'); }, next: 'bye' },
 *            { id: 'no',  text: 'No thanks' } ] },
 *     bye: { speaker: 'Trader', text: 'Stay safe out there.' } } });
 * A plain list of lines works too: dialogue.open([{ speaker: 'Mira', text: 'Follow me.' }, { text: '…' }]).
 * The promise resolves with the id of the last choice made (or null). DIALOGUE_STARTED / _LINE / _ENDED are announced.
 */
import { events } from './events';
import { inventory } from './inventory';

export interface DialogueChoice { id?: string; text: string; next?: string; requires?: { item: string; count?: number }; onChoose?: () => void }
export interface DialogueNode { speaker?: string; text: string; next?: string; choices?: DialogueChoice[]; onEnter?: () => void }
export type DialogueScript = DialogueNode[] | { start: string; nodes: Record<string, DialogueNode> };
export interface DialogueView { speaker: string; text: string; choices: Array<{ text: string; available: boolean; needs: string | null }> }

let nodes: Record<string, DialogueNode> = {};
let at: string | null = null;
let lastChoice: string | null = null;
let resolve: ((choice: string | null) => void) | null = null;
let justEnded = false;

function enter(id: string | undefined): void {
  const n = id != null ? nodes[id] : undefined;
  if (!n || typeof n.text !== 'string') { dialogue.close(); return; }
  at = id!;
  try { n.onEnter?.(); } catch (e) { console.error('[dialogue] onEnter failed', e); }
  events.emit('DIALOGUE_LINE', dialogue.current);
}

export const dialogue = {
  /** Start a conversation (it replaces one already open, which ends with null). */
  open(script: DialogueScript): Promise<string | null> {
    if (at !== null) dialogue.close();
    if (Array.isArray(script)) {
      nodes = {};
      script.forEach((n, i) => { nodes[String(i)] = { ...n, next: n.next ?? (n.choices?.length ? undefined : (i + 1 < script.length ? String(i + 1) : undefined)) }; });
      if (script.length === 0) return Promise.resolve(null);
      return dialogue.begin('0');
    }
    nodes = { ...(script?.nodes ?? {}) };
    return dialogue.begin(script?.start);
  },
  /** One line from one speaker. */
  say(speaker: string, text: string): Promise<string | null> { return dialogue.open([{ speaker, text }]); },
  begin(start: string | undefined): Promise<string | null> {
    if (start == null || !nodes[start]) return Promise.resolve(null);
    lastChoice = null;
    const done = new Promise<string | null>((r) => { resolve = r; });
    events.emit('DIALOGUE_STARTED', {});
    enter(start);
    return done;
  },
  get active(): boolean { return at !== null; },
  get current(): DialogueView | null {
    const n = at !== null ? nodes[at] : undefined;
    if (!n) return null;
    return {
      speaker: n.speaker ?? '',
      text: n.text,
      choices: (n.choices ?? []).map((c) => {
        const r = c.requires;
        const ok = !r || inventory.has(r.item, r.count ?? 1);
        return { text: c.text, available: ok, needs: ok || !r ? null : inventory.nameOf(r.item) };
      }),
    };
  },
  /** Next line (Continue). Does nothing while choices are waiting — the player has to pick one. */
  advance(): void {
    const n = at !== null ? nodes[at] : undefined;
    if (!n || n.choices?.length) return;
    enter(n.next);
  },
  /** Pick choice \`index\`. A choice whose item is missing cannot be picked. */
  choose(index: number): boolean {
    const n = at !== null ? nodes[at] : undefined;
    const c = n?.choices?.[index];
    if (!c || (c.requires && !inventory.has(c.requires.item, c.requires.count ?? 1))) return false;
    lastChoice = c.id ?? c.text;
    try { c.onChoose?.(); } catch (e) { console.error('[dialogue] onChoose failed', e); }
    if (at === null) return true;          // onChoose opened or closed a conversation itself
    enter(c.next);
    return true;
  },
  close(): void {
    if (at === null) return;
    at = null;
    justEnded = true;
    const r = resolve; resolve = null;
    events.emit('DIALOGUE_ENDED', { choice: lastChoice });
    r?.(lastChoice);
  },
  /** True once after a conversation ends — the shell skips that step so the closing press is not also a jump. */
  takeJustEnded(): boolean { const j = justEnded; justEnded = false; return j; },
};
`;

const SETTINGS = `/**
 * THE PLAYER'S SETTINGS — one place, saved on this device, and actually APPLIED (admin 2026-11-19 audit: the old
 * \`state.settings\` held a music volume, an sfx volume and a quality that nothing ever read, and there was no mute).
 *
 * The shell (Game.ts) applies every change at once: volumes and mute to the audio buses, quality to the renderer,
 * look sensitivity to the camera; vibration is read by buzz(). The pause menu edits them. A game can read them too:
 * settings.get(), settings.subscribe(fn), or the SETTINGS_CHANGED event.
 */
import { events } from './events';
import { state } from './state';

export type Quality = 'low' | 'medium' | 'high';

export interface GameSettings {
  /** 0..1, all sound. */
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  /** Silence everything without losing the volumes. */
  muted: boolean;
  /** low = fewer pixels and no shadows (smoother on a weak phone) — with Auto quality off, also a big world's light geometry tier (three/surfaces geometryTier, read as each city is built); high = full resolution and shadows. */
  quality: Quality;
  /** Camera look speed, 0.25..3 (1 = default). */
  lookSensitivity: number;
  /** Phone vibration on hits and rewards. */
  vibration: boolean;
  /** How hard the game is; read it with difficultyScale(). */
  difficulty: Difficulty;
  /** Lower the picture by itself when the device cannot keep up (never above \`quality\`). */
  autoQuality: boolean;
  /** Show the frames-per-second counter. */
  showFps: boolean;
  /** No camera shake. On by itself when the device asks for reduced motion. */
  reduceMotion: boolean;
  /** Menus and the HUD drawn larger. */
  largeText: boolean;
  /** Colours that colour-blind players can tell apart (health bar, minimap). */
  colourSafe: boolean;
  /** Short text for important sounds (a hit, an enemy down, a boss…). */
  captions: boolean;
  /** Show the corner minimap (the full map still opens with M). */
  showMinimap: boolean;
}

export type Difficulty = 'easy' | 'normal' | 'hard';

/**
 * What a difficulty means, as multipliers a game applies to its own numbers (admin 2026-11-19 game-gap audit: no Easy /
 * Normal / Hard). enemyDamage and enemyHealth scale enemies; enemySpeed their movement; spawn how many come.
 *   const k = difficultyScale(); hp.max = 100 * k.enemyHealth; …
 */
export function difficultyScale(d: Difficulty = current.difficulty): { enemyDamage: number; enemyHealth: number; enemySpeed: number; spawn: number } {
  if (d === 'easy') return { enemyDamage: 0.6, enemyHealth: 0.75, enemySpeed: 0.85, spawn: 0.7 };
  if (d === 'hard') return { enemyDamage: 1.35, enemyHealth: 1.3, enemySpeed: 1.12, spawn: 1.3 };
  return { enemyDamage: 1, enemyHealth: 1, enemySpeed: 1, spawn: 1 };
}

export const DEFAULT_SETTINGS: Readonly<GameSettings> = {
  masterVolume: 0.9, musicVolume: 0.6, sfxVolume: 0.8, muted: false, quality: 'high', lookSensitivity: 1, vibration: true, difficulty: 'normal', autoQuality: true, showFps: false, reduceMotion: false, largeText: false, colourSafe: false, captions: false, showMinimap: true,
};

const KEY = 'nb-game-settings-v1';
const unit = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);

/** Anything read from storage is untrusted: every field is checked, and a bad one falls back to its default. */
export function sanitizeSettings(raw: unknown): GameSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const look = typeof r.lookSensitivity === 'number' && Number.isFinite(r.lookSensitivity) ? Math.max(0.25, Math.min(3, r.lookSensitivity)) : DEFAULT_SETTINGS.lookSensitivity;
  return {
    masterVolume: unit(r.masterVolume, DEFAULT_SETTINGS.masterVolume),
    musicVolume: unit(r.musicVolume, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: unit(r.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    muted: typeof r.muted === 'boolean' ? r.muted : DEFAULT_SETTINGS.muted,
    quality: r.quality === 'low' || r.quality === 'medium' || r.quality === 'high' ? r.quality : DEFAULT_SETTINGS.quality,
    lookSensitivity: look,
    vibration: typeof r.vibration === 'boolean' ? r.vibration : DEFAULT_SETTINGS.vibration,
    difficulty: r.difficulty === 'easy' || r.difficulty === 'normal' || r.difficulty === 'hard' ? r.difficulty : DEFAULT_SETTINGS.difficulty,
    autoQuality: typeof r.autoQuality === 'boolean' ? r.autoQuality : DEFAULT_SETTINGS.autoQuality,
    showFps: typeof r.showFps === 'boolean' ? r.showFps : DEFAULT_SETTINGS.showFps,
    reduceMotion: typeof r.reduceMotion === 'boolean' ? r.reduceMotion : DEFAULT_SETTINGS.reduceMotion,
    largeText: typeof r.largeText === 'boolean' ? r.largeText : DEFAULT_SETTINGS.largeText,
    colourSafe: typeof r.colourSafe === 'boolean' ? r.colourSafe : DEFAULT_SETTINGS.colourSafe,
    captions: typeof r.captions === 'boolean' ? r.captions : DEFAULT_SETTINGS.captions,
    showMinimap: typeof r.showMinimap === 'boolean' ? r.showMinimap : DEFAULT_SETTINGS.showMinimap,
  };
}

function read(): GameSettings {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(KEY);
      if (raw) return sanitizeSettings(JSON.parse(raw));
    }
  } catch { /* private mode or a corrupt value: the defaults */ }
  // A first visit follows the device: someone who asked their phone for reduced motion gets no camera shake.
  let reduce = false;
  try { reduce = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* no media queries */ }
  return { ...DEFAULT_SETTINGS, reduceMotion: reduce };
}

let current: GameSettings = read();
const listeners = new Set<(s: GameSettings) => void>();
// The older fields stay in step, so code that reads state.settings sees the same values.
const mirror = (): void => { state.settings = { musicVolume: current.musicVolume, sfxVolume: current.sfxVolume, quality: current.quality }; };
mirror();

function set(patch: Partial<GameSettings>): GameSettings {
  current = sanitizeSettings({ ...current, ...patch });
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* not saved, still applied */ }
  mirror();
  const copy = { ...current };
  for (const fn of [...listeners]) { try { fn({ ...copy }); } catch { /* one listener must not stop the others */ } }
  events.emit('SETTINGS_CHANGED', copy);
  return copy;
}

export const settings = {
  get: (): GameSettings => ({ ...current }),
  set,
  toggleMute: (): boolean => set({ muted: !current.muted }).muted,
  reset: (): GameSettings => set({ ...DEFAULT_SETTINGS }),
  /** Called with the new settings after every change. Returns an unsubscribe. */
  subscribe(fn: (s: GameSettings) => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
};
`;

const META = `/**
 * META — the reasons a player presses "Play again", and comes back tomorrow.
 *
 * A game that plays well but forgets everything the moment it ends is played once. What brings a
 * player back is almost never more content; it is a handful of small, honest systems that every
 * successful casual game shares:
 *   • a BEST SCORE that survives a reload, and a loud "NEW BEST!" when it falls;
 *   • the NEAR MISS — "only 12 more to beat your best" — the strongest one-more-try there is;
 *   • a COMBO multiplier, so playing well feels different from playing at all;
 *   • XP and LEVELS that always move forward, even on a bad run, with something unlocked on the way;
 *   • ACHIEVEMENTS for the things a player is proud of;
 *   • a DAILY STREAK and three DAILY GOALS that adapt to what this game actually has.
 *
 * 🔒 ENGAGEMENT, NEVER MANIPULATION. Everything here rewards PLAYING and getting BETTER. There are no
 * loot boxes, no random paid rewards, no fake countdown timers, no guilt messages, and nothing that
 * costs money. A missed day resets the streak quietly and the best streak is kept forever. Many players
 * of these games are children; a reward loop built on chance or pressure is not something we ship.
 *
 * Wiring is ONE call: startMeta({ gameId }). It listens to the events the game already emits
 * (GAME_STARTED, GAME_OVER, GAME_WON, ENEMY_DIED, ITEM_COLLECTED, SCORE_CHANGED), so gameplay code does
 * not change. Add combo.hit() on each successful action for a combo, and combo.update(dt) in the loop.
 * Pure TypeScript, no dependency; storage failures never throw.
 */
import { events } from './events';
import { state, addScore } from './state';
import { settings } from './settings';
import { t } from './strings';

export interface RunStats {
  score: number;
  kills: number;
  items: number;
  maxCombo: number;
  seconds: number;
  won: boolean;
  /** Beat the best score that stood when this round began. */
  newBest: boolean;
}

export type GoalStat = 'runs' | 'time' | 'score' | 'kills' | 'items' | 'combo' | 'seconds';

export interface Goal {
  id: string;
  stat: GoalStat;
  text: string;
  target: number;
  progress: number;
  done: boolean;
  xp: number;
}

export interface Profile {
  version: 1;
  xp: number;
  level: number;
  runs: number;
  bestScore: number;
  bestSeconds: number;
  bestCombo: number;
  totalKills: number;
  totalItems: number;
  streak: number;
  bestStreak: number;
  lastPlayedDay: string;
  dailyClaimedDay: string;
  achievements: string[];
  unlocked: string[];
  goals: { day: string; list: Goal[] };
  haptics: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  /** Checked when a run ends, with the profile already updated by that run. */
  test: (profile: Profile, run: RunStats) => boolean;
}

export interface RunSummary {
  run: RunStats;
  best: number;
  previousBest: number;
  newBest: boolean;
  /** Points still needed to beat the best, when the run came within 20% of it; otherwise null. */
  nearMiss: number | null;
  xpGained: number;
  level: number;
  levelsGained: number;
  xpIntoLevel: number;
  xpForNext: number;
  unlockedNow: string[];
  achievementsNow: AchievementDef[];
  goalsCompletedNow: Goal[];
  goals: Goal[];
  streak: number;
}

export interface MetaConfig {
  /** Separates saves when one site hosts several games. */
  gameId?: string;
  /** Extra achievements for this game, on top of the built-in ones. */
  achievements?: AchievementDef[];
  /** Rewards unlocked at a level: { 3: 'Red car', 5: 'Night track' }. */
  unlocks?: Record<number, string>;
  /** Clock and storage are injectable so the whole layer is testable and deterministic. */
  now?: () => number;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

/** XP needed to go from \`level\` to the next one. Early levels come fast — the first one inside a run. */
export function xpForLevel(level: number): number {
  return Math.round(40 * Math.pow(Math.max(1, level), 1.5));
}

export const BUILTIN_ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first-run', title: 'First steps', description: 'Finish your first round', test: (p) => p.runs >= 1 },
  { id: 'ten-runs', title: 'Regular', description: 'Play 10 rounds', test: (p) => p.runs >= 10 },
  { id: 'fifty-runs', title: 'Devoted', description: 'Play 50 rounds', test: (p) => p.runs >= 50 },
  { id: 'beat-best', title: 'Getting better', description: 'Beat your own best score', test: (p, r) => p.runs > 1 && r.newBest },
  { id: 'combo-10', title: 'On fire', description: 'Reach a x10 combo', test: (_p, r) => r.maxCombo >= 10 },
  { id: 'combo-25', title: 'Unstoppable', description: 'Reach a x25 combo', test: (_p, r) => r.maxCombo >= 25 },
  { id: 'streak-3', title: 'Three days running', description: 'Play three days in a row', test: (p) => p.streak >= 3 },
  { id: 'streak-7', title: 'A whole week', description: 'Play seven days in a row', test: (p) => p.streak >= 7 },
  { id: 'level-5', title: 'Level 5', description: 'Reach level 5', test: (p) => p.level >= 5 },
  { id: 'level-10', title: 'Level 10', description: 'Reach level 10', test: (p) => p.level >= 10 },
  { id: 'winner', title: 'Champion', description: 'Win a round', test: (_p, r) => r.won },
];

function freshProfile(): Profile {
  return {
    version: 1, xp: 0, level: 1, runs: 0, bestScore: 0, bestSeconds: 0, bestCombo: 0, totalKills: 0, totalItems: 0,
    streak: 0, bestStreak: 0, lastPlayedDay: '', dailyClaimedDay: '', achievements: [], unlocked: [],
    goals: { day: '', list: [] }, haptics: true,
  };
}

/** Local calendar day, so a streak follows the player's own midnight, not UTC's. */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  const m = d.getMonth() + 1, day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

function previousDay(ms: number): string {
  const d = new Date(ms);
  d.setDate(d.getDate() - 1);
  return dayKey(d.getTime());
}

/** 1, 2, 5, 10, 20, 50 … — a target a person can say out loud. */
function niceNumber(n: number): number {
  if (n <= 5) return Math.max(1, Math.round(n));
  const p = Math.pow(10, Math.floor(Math.log10(n)));
  const f = n / p;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * Three goals for the day, chosen only from what THIS game has shown it does: a game that never
 * emitted ENEMY_DIED never asks for kills. Targets scale from the player's own bests, so they are
 * reachable today and a little ahead of yesterday. Deterministic per day.
 */
export function goalsForDay(day: string, p: Profile): Goal[] {
  const pool: Array<Omit<Goal, 'progress' | 'done'>> = [
    { id: 'runs', stat: 'runs', target: 3, text: 'Play 3 rounds', xp: 30 },
    // Every game has time, so a brand-new player always gets three goals.
    { id: 'time', stat: 'time', target: 180, text: 'Play for 3 minutes', xp: 30 },
  ];
  if (p.bestScore > 0) {
    const t = niceNumber(Math.max(1, p.bestScore * 0.7));
    pool.push({ id: 'score', stat: 'score', target: t, text: 'Score ' + t + ' in one round', xp: 40 });
  }
  if (p.bestSeconds >= 10) {
    const t = niceNumber(Math.max(10, p.bestSeconds * 0.8));
    pool.push({ id: 'seconds', stat: 'seconds', target: t, text: 'Last ' + t + ' seconds in one round', xp: 30 });
  }
  if (p.totalKills > 0) {
    const t = niceNumber(Math.max(5, (p.totalKills / Math.max(1, p.runs)) * 2));
    pool.push({ id: 'kills', stat: 'kills', target: t, text: 'Defeat ' + t + ' enemies', xp: 40 });
  }
  if (p.totalItems > 0) {
    const t = niceNumber(Math.max(5, (p.totalItems / Math.max(1, p.runs)) * 2));
    pool.push({ id: 'items', stat: 'items', target: t, text: 'Collect ' + t + ' items', xp: 30 });
  }
  if (p.bestCombo >= 3) {
    const t = Math.max(3, Math.round(p.bestCombo * 0.8));
    pool.push({ id: 'combo', stat: 'combo', target: t, text: 'Reach a x' + t + ' combo', xp: 40 });
  }
  if (pool.length < 3) pool.push({ id: 'runs5', stat: 'runs', target: 5, text: 'Play 5 rounds', xp: 50 });
  // A seeded shuffle: the same three goals all day, different ones tomorrow.
  let seed = hashString(day);
  const shuffled = pool.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = tmp;
  }
  return shuffled.slice(0, 3).map((g) => ({ ...g, progress: 0, done: false }));
}

/**
 * COMBO — consecutive successes inside a short window raise a multiplier. Missing the window (or
 * taking a hit, via break()) resets it. The multiplier is what makes a skilful run score differently
 * from a long one.
 */
export class Combo {
  count = 0;
  best = 0;
  private timer = 0;
  constructor(public windowSeconds = 2.5, public step = 5, public maxMultiplier = 8) {}

  get multiplier(): number { return Math.min(this.maxMultiplier, 1 + Math.floor(this.count / this.step)); }

  /** One success. Adds \`points × multiplier\` to the score when points are given; returns what was added. */
  hit(points = 0): number {
    this.count += 1;
    this.timer = this.windowSeconds;
    if (this.count > this.best) this.best = this.count;
    events.emit('COMBO_CHANGED', { count: this.count, multiplier: this.multiplier });
    if (this.count % 10 === 0) events.emit('COMBO_MILESTONE', { count: this.count });
    if (points <= 0) return 0;
    const gained = Math.round(points * this.multiplier);
    addScore(gained);
    return gained;
  }

  update(dt: number): void {
    if (this.count === 0) return;
    this.timer -= dt;
    if (this.timer <= 0) this.break();
  }

  break(): void {
    if (this.count === 0) return;
    this.count = 0;
    this.timer = 0;
    events.emit('COMBO_CHANGED', { count: 0, multiplier: 1 });
  }

  reset(): void { this.count = 0; this.best = 0; this.timer = 0; }
}

export const combo = new Combo();

/** A short vibration on a phone that supports it. Off when the player turned haptics off. */
export function buzz(pattern: number | number[]): void {
  // The player's Vibration setting (pause menu → Settings) and this game's own haptics toggle must both be on.
  if (!meta.profile.haptics || !settings.get().vibration) return;
  try {
    const nav = typeof navigator !== 'undefined'
      ? (navigator as Navigator & { vibrate?: (p: number | number[]) => boolean; userActivation?: { hasBeenActive: boolean } })
      : null;
    // Before the player's first tap the browser blocks vibration AND logs an error to the console — and a
    // console error reads as a broken app. The daily reward fires at start-up, before any tap.
    if (nav && nav.userActivation && !nav.userActivation.hasBeenActive) return;
    if (nav && typeof nav.vibrate === 'function') nav.vibrate(pattern);
  } catch { /* vibration is a nicety; it must never break the game */ }
}

class Meta {
  profile: Profile = freshProfile();
  lastSummary: RunSummary | null = null;
  private config: MetaConfig = {};
  private key = 'nb-meta-v1:game';
  private offs: Array<() => void> = [];
  private run: RunStats | null = null;
  private runStartedAt = 0;
  private pausedAt = 0;
  private pausedTotal = 0;
  private bestAtStart = 0;

  private now(): number { return this.config.now ? this.config.now() : Date.now(); }
  private store(): Pick<Storage, 'getItem' | 'setItem'> | null {
    if (this.config.storage !== undefined) return this.config.storage;
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
  }

  /** Load the profile and start listening. Safe to call twice (the second call re-binds). */
  start(config: MetaConfig = {}): Profile {
    this.stop();
    // A round left unfinished (the player left the game mid-round) must not leak into the next game:
    // it would inherit that round's start time and combo.
    this.run = null;
    this.pausedAt = 0;
    combo.reset();
    this.config = config;
    this.key = 'nb-meta-v1:' + (config.gameId || 'game');
    this.profile = this.read();
    // The HUD and every game that reads state.highScore see the REAL best, from the first frame.
    state.highScore = Math.max(state.highScore, this.profile.bestScore);
    this.offs = [
      events.on('GAME_STARTED', () => this.beginRun()),
      events.on('GAME_PAUSED', () => { this.pausedAt = this.now(); }),
      events.on('GAME_RESUMED', () => { if (this.pausedAt) { this.pausedTotal += this.now() - this.pausedAt; this.pausedAt = 0; } }),
      events.on('ENEMY_DIED', () => { if (this.run) this.run.kills += 1; }),
      events.on('ITEM_COLLECTED', () => { if (this.run) this.run.items += 1; }),
      events.on('GAME_OVER', () => { this.endRun(false); }),
      events.on('GAME_WON', () => { this.endRun(true); }),
    ];
    return this.profile;
  }

  stop(): void { for (const off of this.offs) off(); this.offs = []; }

  setHaptics(on: boolean): void { this.profile.haptics = on; this.write(); }

  /** Today's goals, refreshed at the first look of a new day. */
  goals(): Goal[] {
    const today = dayKey(this.now());
    if (this.profile.goals.day !== today) {
      this.profile.goals = { day: today, list: goalsForDay(today, this.profile) };
      this.write();
    }
    return this.profile.goals.list;
  }

  /** Called on GAME_STARTED. Idempotent while a run is live — resuming from pause emits it too. */
  beginRun(): void {
    if (this.run) return;
    this.lastSummary = null; // the game-over screen must never show the PREVIOUS round's summary
    const t = this.now();
    this.run = { score: 0, kills: 0, items: 0, maxCombo: 0, seconds: 0, won: false, newBest: false };
    this.runStartedAt = t;
    this.pausedAt = 0;
    this.pausedTotal = 0;
    this.bestAtStart = this.profile.bestScore;
    combo.reset();
    this.touchDay(t);
    this.goals();
  }

  /** The streak and the once-a-day reward. A missed day resets the streak quietly; the best is kept. */
  private touchDay(t: number): void {
    const today = dayKey(t);
    const p = this.profile;
    if (p.lastPlayedDay !== today) {
      p.streak = p.lastPlayedDay === previousDay(t) ? p.streak + 1 : 1;
      p.bestStreak = Math.max(p.bestStreak, p.streak);
      p.lastPlayedDay = today;
    }
    if (p.dailyClaimedDay !== today) {
      p.dailyClaimedDay = today;
      const xp = 20 * Math.min(p.streak, 7);
      this.addXp(xp);
      events.emit('DAILY_REWARD', { streak: p.streak, xp });
      buzz(30);
    }
    this.write();
  }

  private addXp(amount: number): { levels: number; unlocked: string[] } {
    const p = this.profile;
    p.xp += Math.max(0, Math.round(amount));
    let levels = 0;
    const unlocked: string[] = [];
    while (p.xp >= xpForLevel(p.level)) {
      p.xp -= xpForLevel(p.level);
      p.level += 1;
      levels += 1;
      const reward = this.config.unlocks ? this.config.unlocks[p.level] : undefined;
      if (reward && p.unlocked.indexOf(reward) < 0) { p.unlocked.push(reward); unlocked.push(reward); }
      events.emit('LEVEL_UP', { level: p.level, reward: reward || null });
      buzz([40, 60, 40]);
    }
    return { levels, unlocked };
  }

  /** Called on GAME_OVER / GAME_WON. Returns the summary the game-over screen shows. */
  endRun(won: boolean): RunSummary | null {
    const run = this.run;
    if (!run) return null;
    this.run = null;
    const t = this.now();
    if (this.pausedAt) { this.pausedTotal += t - this.pausedAt; this.pausedAt = 0; }
    run.score = state.score;
    run.won = won;
    run.maxCombo = combo.best;
    run.seconds = Math.max(0, Math.round((t - this.runStartedAt - this.pausedTotal) / 1000));
    combo.break();

    const p = this.profile;
    const previousBest = this.bestAtStart;
    const newBest = run.score > previousBest && run.score > 0;
    run.newBest = newBest;
    p.runs += 1;
    p.bestScore = Math.max(p.bestScore, run.score);
    p.bestSeconds = Math.max(p.bestSeconds, run.seconds);
    p.bestCombo = Math.max(p.bestCombo, run.maxCombo);
    p.totalKills += run.kills;
    p.totalItems += run.items;
    state.highScore = Math.max(state.highScore, p.bestScore);

    // XP is scale-free: it rewards playing, lasting and improving, never a raw score whose size
    // differs a thousandfold between games.
    let xp = 10 + Math.min(30, Math.floor(run.seconds / 10)) + (newBest ? 25 : 0) + (won ? 20 : 0);

    const goalsCompletedNow: Goal[] = [];
    for (const g of this.goals()) {
      if (g.done) continue;
      const value = g.stat === 'runs' ? 1 : g.stat === 'time' ? run.seconds : g.stat === 'kills' ? run.kills : g.stat === 'items' ? run.items
        : g.stat === 'score' ? run.score : g.stat === 'combo' ? run.maxCombo : run.seconds;
      // Counters accumulate over the day; "in one round" goals keep the best single round.
      g.progress = g.stat === 'runs' || g.stat === 'time' || g.stat === 'kills' || g.stat === 'items' ? g.progress + value : Math.max(g.progress, value);
      if (g.progress >= g.target) {
        g.progress = g.target;
        g.done = true;
        goalsCompletedNow.push(g);
        xp += g.xp;
        events.emit('GOAL_COMPLETED', { goal: g });
      }
    }

    const achievementsNow: AchievementDef[] = [];
    for (const a of BUILTIN_ACHIEVEMENTS.concat(this.config.achievements || [])) {
      if (p.achievements.indexOf(a.id) >= 0) continue;
      let earned = false;
      try { earned = a.test(p, run); } catch { earned = false; }
      if (earned) {
        p.achievements.push(a.id);
        achievementsNow.push(a);
        xp += 20;
        events.emit('ACHIEVEMENT_UNLOCKED', { achievement: a });
      }
    }

    const levelBefore = p.level;
    const gained = this.addXp(xp);
    if (newBest) { events.emit('NEW_BEST', { score: run.score, previousBest }); buzz([60, 40, 120]); }

    const nearMiss = !newBest && previousBest > 0 && run.score >= previousBest * 0.8 ? previousBest - run.score + 1 : null;
    const summary: RunSummary = {
      run, best: p.bestScore, previousBest, newBest, nearMiss, xpGained: xp,
      level: p.level, levelsGained: p.level - levelBefore, xpIntoLevel: p.xp, xpForNext: xpForLevel(p.level),
      unlockedNow: gained.unlocked, achievementsNow, goalsCompletedNow, goals: this.goals().slice(), streak: p.streak,
    };
    this.lastSummary = summary;
    this.write();
    events.emit('RUN_SUMMARY', summary);
    return summary;
  }

  private read(): Profile {
    try {
      const raw = this.store()?.getItem(this.key);
      if (!raw) return freshProfile();
      const parsed = JSON.parse(raw) as Partial<Profile>;
      // Merge over a fresh profile, so a save from an older version still loads with every field.
      const p = { ...freshProfile(), ...parsed } as Profile;
      if (!Array.isArray(p.achievements)) p.achievements = [];
      if (!Array.isArray(p.unlocked)) p.unlocked = [];
      if (!p.goals || !Array.isArray(p.goals.list)) p.goals = { day: '', list: [] };
      return p;
    } catch { return freshProfile(); }
  }

  private write(): void {
    try { this.store()?.setItem(this.key, JSON.stringify(this.profile)); } catch { /* full or blocked storage */ }
  }
}

/** The one meta layer a game shares. */
export const meta = new Meta();

/** Start the meta layer. Call once, after the game is created. */
export function startMeta(config: MetaConfig = {}): Profile { return meta.start(config); }

/**
 * The run summary as short lines, for any game-over screen: React, canvas or DOM. The first line is
 * the hook — a new best, or exactly how close the player came.
 */
export function summaryLines(s: RunSummary): string[] {
  const lines: string[] = [];
  if (s.newBest) lines.push(t('newBest', { score: s.run.score }));
  else if (s.nearMiss !== null) lines.push(t('soClose', { n: s.nearMiss, best: s.previousBest }));
  else lines.push(t('scoreBest', { score: s.run.score, best: s.best }));
  lines.push(t('xpLine', { xp: s.xpGained, level: s.level, into: s.xpIntoLevel, next: s.xpForNext }));
  if (s.levelsGained > 0) lines.push(t('levelUp', { level: s.level }));
  for (const u of s.unlockedNow) lines.push(t('unlocked', { name: u }));
  for (const a of s.achievementsNow) lines.push(t('achievement', { name: a.title }));
  for (const g of s.goalsCompletedNow) lines.push(t('goalComplete', { name: g.text }));
  const open = s.goals.filter((g) => !g.done)[0];
  if (open) {
    const done = open.stat === 'time' ? Math.floor(open.progress / 60) + '/' + open.target / 60 + ' ' + t('minutes') : open.progress + '/' + open.target;
    lines.push(t('nextGoal', { name: open.text, done }));
  }
  if (s.streak > 1) lines.push(t('streak', { n: s.streak }));
  return lines;
}

/**
 * Small announcements over the game — NEW BEST, LEVEL UP, ACHIEVEMENT, DAILY REWARD, GOAL, COMBO.
 * Plain DOM so it works in a React game, a canvas game or a 3D one; returns its own teardown.
 * Text goes in with textContent, never HTML, and the region is announced to screen readers.
 */
export function mountMetaToasts(root?: HTMLElement): () => void {
  if (typeof document === 'undefined') return () => undefined;
  const host = root || document.body;
  const box = document.createElement('div');
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  box.style.cssText = 'position:fixed;left:50%;top:max(56px,env(safe-area-inset-top));transform:translateX(-50%);display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none;z-index:50;font-family:system-ui,sans-serif';
  host.appendChild(box);
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const show = (text: string, color: string) => {
    while (box.childElementCount >= 3) box.removeChild(box.firstChild as Node);
    const t = document.createElement('div');
    t.textContent = text;
    t.style.cssText = 'padding:8px 16px;border-radius:999px;font-weight:800;font-size:16px;color:#111;box-shadow:0 6px 20px rgba(0,0,0,.35);background:' + color + ';transition:transform .25s,opacity .25s;' + (reduced ? '' : 'transform:scale(.6);opacity:0');
    box.appendChild(t);
    if (!reduced) requestAnimationFrame(() => { t.style.transform = 'scale(1)'; t.style.opacity = '1'; });
    setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 2400);
  };
  const offs = [
    events.on('NEW_BEST', (p: { score: number }) => show('NEW BEST! ' + p.score, '#fde047')),
    events.on('LEVEL_UP', (p: { level: number; reward: string | null }) => show('LEVEL ' + p.level + '!' + (p.reward ? ' Unlocked ' + p.reward : ''), '#86efac')),
    events.on('ACHIEVEMENT_UNLOCKED', (p: { achievement: AchievementDef }) => show('🏆 ' + p.achievement.title, '#fdba74')),
    events.on('DAILY_REWARD', (p: { streak: number; xp: number }) => show((p.streak > 1 ? p.streak + '-day streak! ' : 'Welcome back! ') + '+' + p.xp + ' XP', '#93c5fd')),
    events.on('GOAL_COMPLETED', (p: { goal: Goal }) => show('✓ ' + p.goal.text, '#a7f3d0')),
    events.on('COMBO_MILESTONE', (p: { count: number }) => show('COMBO x' + p.count + '!', '#f0abfc')),
  ];
  return () => { for (const off of offs) off(); box.remove(); };
}
`;

const SWIPE = `/**
 * SWIPE (admin 2026-11-20 game-gap audit: an endless runner on a phone had no swipe — every builder hand-rolled a
 * touchstart/touchend pair, with a passive listener the browser refused to let it cancel, or LEFT and RIGHT backwards).
 * A swipe here presses the SAME action a key does, so the game reads one thing whatever the player uses:
 *
 *   swipe left  → 'left'  (A / ArrowLeft)       swipe up   → 'jump' (Space)
 *   swipe right → 'right' (D / ArrowRight)      swipe down → 'down' (S / ArrowDown — slide / duck)
 *
 *   const off = bindSwipe(container, input);   // once; call off() when the game is torn down
 *   if (input.wasPressed('left')) runner.left();  // the same line answers ArrowLeft and a swipe
 *
 * Pointer events, never touch events: nothing here calls preventDefault on a passive listener, and the container gets
 * touch-action: none so the page does not scroll under the swipe. A swipe fires the moment the finger has travelled far
 * enough, not when it lifts — a runner must turn while the thumb is still moving. A press that starts on a button is the
 * button's, never a swipe.
 */
import type { Input } from './input';

export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

export interface SwipeOptions {
  /** How far a finger travels before it counts as a swipe, in CSS pixels. Default 30. */
  minDistance?: number;
  /** A finger slower than this (ms from touch to threshold) is a drag, not a swipe. Default 600. */
  maxMs?: number;
  /** Which action each direction presses. Default DEFAULT_SWIPE_ACTIONS. */
  actions?: Partial<Record<SwipeDirection, string>>;
  /** Read mouse drags as swipes too — for testing on a desktop. Default false. */
  mouse?: boolean;
  /** Called with each swipe, after its action is pressed. */
  onSwipe?: (direction: SwipeDirection) => void;
}

export const DEFAULT_SWIPE_ACTIONS: Readonly<Record<SwipeDirection, string>> = { left: 'left', right: 'right', up: 'jump', down: 'down' };

/**
 * Which way a finger went, or null when it is not a swipe. PURE. Screen y grows DOWNWARD, so a finger moving up the
 * screen has a NEGATIVE dy and is 'up'. The longer axis wins; a near-diagonal still picks one.
 */
export function swipeDirection(dx: number, dy: number, ms: number, minDistance = 30, maxMs = 600): SwipeDirection | null {
  if (![dx, dy, ms].every(Number.isFinite)) return null;
  if (Math.hypot(dx, dy) < minDistance || ms > maxMs) return null;
  return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
}

/** One tap of an action: wasPressed(action) is true until the next endFrame(), isDown(action) is not held. */
export function tapAction(input: Pick<Input, 'setVirtualButton'>, action: string): void {
  input.setVirtualButton(action, true);
  input.setVirtualButton(action, false);
}

const now = (): number => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

/** Listen for swipes on target and press the matching action. Returns the function that stops listening. */
export function bindSwipe(target: HTMLElement | Window, input: Pick<Input, 'setVirtualButton'>, options: SwipeOptions = {}): () => void {
  const min = Number.isFinite(options.minDistance) && (options.minDistance as number) > 0 ? (options.minDistance as number) : 30;
  const maxMs = Number.isFinite(options.maxMs) && (options.maxMs as number) > 0 ? (options.maxMs as number) : 600;
  const actions = { ...DEFAULT_SWIPE_ACTIONS, ...(options.actions ?? {}) };
  const live = new Map<number, { x: number; y: number; t: number; done: boolean }>();
  const el = target as HTMLElement;
  let oldTouchAction: string | null = null;
  if (el && el.style && typeof el.style === 'object') { oldTouchAction = el.style.touchAction ?? ''; el.style.touchAction = 'none'; }

  const onDown = (ev: Event): void => {
    const e = ev as PointerEvent;
    if (e.pointerType === 'mouse' && !options.mouse) return;
    const from = e.target as Element | null;
    if (from && typeof from.closest === 'function' && from.closest('button, a, input, select, textarea, [role="button"]')) return;
    live.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now(), done: false });
  };
  const onMove = (ev: Event): void => {
    const e = ev as PointerEvent;
    const s = live.get(e.pointerId);
    if (!s || s.done) return;
    const dir = swipeDirection(e.clientX - s.x, e.clientY - s.y, now() - s.t, min, maxMs);
    if (!dir) {
      // Too slow: start measuring again from here, so a pause and then a flick still swipes.
      if (now() - s.t > maxMs) { s.x = e.clientX; s.y = e.clientY; s.t = now(); }
      return;
    }
    s.done = true; // one swipe per finger-down
    tapAction(input, actions[dir]);
    try { options.onSwipe?.(dir); } catch (err) { console.error('[swipe]', err); }
  };
  const onEnd = (ev: Event): void => {
    const e = ev as PointerEvent;
    const s = live.get(e.pointerId);
    if (s && !s.done) onMove(ev); // a fast flick can lift before its next move event
    live.delete(e.pointerId);
  };
  const pairs: Array<[string, (e: Event) => void]> = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onEnd], ['pointercancel', onEnd]];
  for (const [type, fn] of pairs) target.addEventListener(type, fn);
  return () => {
    for (const [type, fn] of pairs) target.removeEventListener(type, fn);
    live.clear();
    if (oldTouchAction !== null) el.style.touchAction = oldTouchAction;
  };
}
`;

const RUNNER = `/**
 * THE ENDLESS RUNNER (admin 2026-11-20 game-gap audit: every runner was hand-written, and the same three bugs kept coming
 * back — a row of obstacles with no way through, a fast run that jumped clean THROUGH an obstacle between two frames, and
 * lanes that slid in a different direction from the key). This is the rules of a lane runner, with no drawing in it, so
 * a 3D runner (z is depth) and a 2D side-scroller (z is across the screen, lanes: 1) share it.
 *
 *   const run = new LaneRunner({ lanes: 3, seed: Date.now() });
 *   // in update(dt), after the input:
 *   for (const ev of run.update(dt, runnerInput(input))) if (ev.type === 'crash') setStatus('gameover');
 *   // in render: the player at (run.x, run.y, run.distance); each run.obstacles[i] at (run.laneX(o.lane), 0, o.z)
 *
 * WHAT IT GUARANTEES:
 * - Every row of obstacles leaves at least one lane with no 'block' in it, and the next row is far enough away, at the
 *   speed when it was laid, to reach that lane from any lane before it arrives. A run is never unwinnable by layout.
 * - A hit is tested over the WHOLE distance travelled this step, not at the end point, so no speed tunnels through.
 * - Lane 0 is the LEFT lane: left() lowers the lane, laneX() grows to the right. One convention, everywhere.
 * - 'block' needs a lane change, 'low' needs a jump, 'high' needs a slide. Coins sit on the ground in a free lane.
 *
 * EXTRAS (template round R10; ideas studied from open-source runners, our own code): power-ups in a free lane — a MAGNET
 * pulls in coins from every lane, a SHIELD takes one hit, DOUBLE makes each coin count twice — laid from their OWN seeded
 * stream, so a seed still gives exactly the same obstacles and coins as before. revive() brings a crashed run back once
 * (clearing the road just ahead and giving a moment of grace); a game that never calls it plays as before. RunnerMissions
 * is a set of three goals at a time; finishing all three raises the level and the score multiplier (run.scoreMultiplier).
 */

export type RunnerObstacleKind = 'block' | 'low' | 'high';
export interface RunnerObstacle { id: number; lane: number; z: number; kind: RunnerObstacleKind }
export interface RunnerCoin { id: number; lane: number; z: number }
export type RunnerPowerKind = 'magnet' | 'shield' | 'double';
export interface RunnerPowerUp { id: number; lane: number; z: number; kind: RunnerPowerKind }
export interface RunnerControls { left?: boolean; right?: boolean; jump?: boolean; slide?: boolean }
export type RunnerEvent =
  | { type: 'lane'; lane: number }
  | { type: 'jump' }
  | { type: 'slide' }
  | { type: 'coin'; coin: RunnerCoin; coins: number }
  | { type: 'crash'; obstacle: RunnerObstacle }
  | { type: 'powerup'; power: RunnerPowerUp }
  | { type: 'shielded'; obstacle: RunnerObstacle }
  | { type: 'revive' };

export interface RunnerOptions {
  /** Number of lanes. Default 3. Use 1 for a one-line side-scroller (jump and slide only). */
  lanes?: number;
  /** World units between lane centres. Default 2. */
  laneWidth?: number;
  /** World units per second at the start, and the most it ever reaches. Defaults 10 and 30. */
  startSpeed?: number;
  maxSpeed?: number;
  /** Speed gained per second of running. Default 0.25. */
  acceleration?: number;
  /** How long a jump lasts and how high it goes. Defaults 0.7 s and 1.6 units. */
  jumpSeconds?: number;
  jumpHeight?: number;
  /** Height a jump must reach to clear a 'low' obstacle. Default 0.6. */
  lowClearance?: number;
  /** How long a slide lasts. Default 0.7 s. */
  slideSeconds?: number;
  /** Time to move one lane across. Default 0.15 s. */
  laneChangeSeconds?: number;
  /** How far ahead rows are laid, in world units. Default 90. */
  spawnAhead?: number;
  /** Seconds of reaction the player always gets on top of the lane-change time. Default 0.45. */
  reactionSeconds?: number;
  /** Length of an obstacle along the track. Default 1.2. */
  obstacleDepth?: number;
  /** A run's layout is decided by this: the same seed gives the same course. Default: random. */
  seed?: number;
  /** Chance (0–1) that a row is a coin trail instead of obstacles. Default 0.25. */
  coinRowChance?: number;
  /** Chance (0–1) that a row also carries a power-up in its free lane. Default 0.12; 0 turns power-ups off. */
  powerUpChance?: number;
  /** How long each power-up lasts, in seconds. Defaults 8 (magnet), 10 (shield, or until it takes a hit), 10 (double). */
  magnetSeconds?: number;
  shieldSeconds?: number;
  doubleSeconds?: number;
  /** How far ahead a magnet pulls coins in, world units. Default 5. */
  magnetReach?: number;
  /** Revives a run may use (see revive()). Default 1. */
  revives?: number;
  /** Seconds after a revive or a shield hit when obstacles pass through the player. Default 1.5. */
  graceSeconds?: number;
}

/** A small, fast, seeded random source (mulberry32). PURE given its seed. */
export function seededRandom(seed: number): () => number {
  let a = (Math.floor(seed) >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The kit's Input (or anything with wasPressed) read as runner controls: arrows/A-D/swipes steer, Space/up/swipe-up jump, down/S/swipe-down slide. */
export function runnerInput(input: { wasPressed(action: string): boolean }): RunnerControls {
  return {
    left: input.wasPressed('left'),
    right: input.wasPressed('right'),
    jump: input.wasPressed('jump') || input.wasPressed('up'),
    slide: input.wasPressed('down'),
  };
}

const num = (v: unknown, d: number, min = -Infinity, max = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;

export class LaneRunner {
  readonly lanes: number;
  readonly laneWidth: number;
  /** The lane the player is in or moving to (0 = left). */
  lane = 0;
  /** Sideways position, world units; 0 is the middle of the road. */
  x = 0;
  /** Height above the ground, world units. */
  y = 0;
  /** How far the player has run; the player stands at z = distance. */
  distance = 0;
  speed = 0;
  coins = 0;
  alive = true;
  obstacles: RunnerObstacle[] = [];
  pickups: RunnerCoin[] = [];
  /** Power-ups still on the road. */
  powerUps: RunnerPowerUp[] = [];
  /** Seconds left on each power-up (0 = off). */
  magnet = 0;
  shield = 0;
  double = 0;
  /** Seconds left when obstacles pass through (after a revive or a shield hit). */
  grace = 0;
  revivesLeft = 0;
  /** Multiplies the score; missions raise it. Kept across runs, 1 by default. */
  scoreMultiplier = 1;
  private jumpT = -1;
  private slideT = -1;
  private nextRowZ = 0;
  private nextId = 1;
  private rand: () => number;
  private powerRand: () => number;
  /** Power-ups count their ids apart from obstacles and coins, so those keep the same ids for a seed. */
  private nextPowerId = 1_000_000;
  private readonly o: Required<RunnerOptions>;

  constructor(options: RunnerOptions = {}) {
    const lanes = Math.round(num(options.lanes, 3, 1, 7));
    const startSpeed = num(options.startSpeed, 10, 0.1);
    this.o = {
      lanes,
      laneWidth: num(options.laneWidth, 2, 0.01),
      startSpeed,
      maxSpeed: Math.max(startSpeed, num(options.maxSpeed, 30, 0.1)),
      acceleration: num(options.acceleration, 0.25, 0),
      jumpSeconds: num(options.jumpSeconds, 0.7, 0.05),
      jumpHeight: num(options.jumpHeight, 1.6, 0.01),
      lowClearance: num(options.lowClearance, 0.6, 0),
      slideSeconds: num(options.slideSeconds, 0.7, 0.05),
      laneChangeSeconds: num(options.laneChangeSeconds, 0.15, 0.01),
      spawnAhead: num(options.spawnAhead, 90, 10),
      reactionSeconds: num(options.reactionSeconds, 0.45, 0),
      obstacleDepth: num(options.obstacleDepth, 1.2, 0.01),
      seed: num(options.seed, Math.floor(Math.random() * 2 ** 31)),
      coinRowChance: num(options.coinRowChance, 0.25, 0, 1),
      powerUpChance: num(options.powerUpChance, 0.12, 0, 1),
      magnetSeconds: num(options.magnetSeconds, 8, 0),
      shieldSeconds: num(options.shieldSeconds, 10, 0),
      doubleSeconds: num(options.doubleSeconds, 10, 0),
      magnetReach: num(options.magnetReach, 5, 0),
      revives: Math.round(num(options.revives, 1, 0, 99)),
      graceSeconds: num(options.graceSeconds, 1.5, 0),
    };
    this.lanes = lanes;
    this.laneWidth = this.o.laneWidth;
    this.rand = seededRandom(this.o.seed);
    this.powerRand = seededRandom(this.o.seed ^ 0x2545f491);
    this.reset();
  }

  /** Start a fresh run with the same seed (the same course) unless a new one is given. */
  reset(seed?: number): void {
    if (typeof seed === 'number' && Number.isFinite(seed)) this.o.seed = seed;
    this.rand = seededRandom(this.o.seed);
    // Power-ups have their own stream: turning them on or off never changes the obstacles a seed lays.
    this.powerRand = seededRandom(this.o.seed ^ 0x2545f491);
    this.powerUps = []; this.nextPowerId = 1_000_000; this.magnet = 0; this.shield = 0; this.double = 0; this.grace = 0; this.revivesLeft = this.o.revives;
    this.lane = Math.floor((this.lanes - 1) / 2);
    this.x = this.laneX(this.lane);
    this.y = 0; this.distance = 0; this.speed = this.o.startSpeed; this.coins = 0; this.alive = true;
    this.obstacles = []; this.pickups = []; this.jumpT = -1; this.slideT = -1; this.nextId = 1;
    // The first row is never on top of the player: a clear run-up of two seconds.
    this.nextRowZ = this.o.startSpeed * 2;
    this.fill();
  }

  /** The sideways position of a lane's centre. Lane 0 is the leftmost. */
  laneX(lane: number): number { return (lane - (this.lanes - 1) / 2) * this.laneWidth; }
  get jumping(): boolean { return this.jumpT >= 0; }
  get sliding(): boolean { return this.slideT >= 0; }
  /** Distance plus ten per coin, times the mission multiplier (1 unless missions raised it). */
  get score(): number { return (Math.floor(this.distance) + this.coins * 10) * this.scoreMultiplier; }

  left(): boolean { return this.changeLane(-1); }
  right(): boolean { return this.changeLane(1); }
  jump(): boolean {
    if (!this.alive || this.jumping) return false;
    this.slideT = -1; this.jumpT = 0; return true;
  }
  /** A slide in mid-air drops the player to the ground first. */
  slide(): boolean {
    if (!this.alive) return false;
    this.jumpT = -1; this.y = 0; this.slideT = 0; return true;
  }

  /**
   * Bring a crashed run back: uses one revive, clears the road from just behind to about 1.5 s ahead, and gives a moment
   * of grace. Returns false (and changes nothing) when the run is still going or no revives are left.
   */
  revive(): boolean {
    if (this.alive || this.revivesLeft <= 0) return false;
    this.revivesLeft -= 1;
    this.alive = true; this.jumpT = -1; this.slideT = -1; this.y = 0;
    const clearTo = this.distance + Math.max(this.speed * 1.5, 10);
    this.obstacles = this.obstacles.filter((ob) => ob.z < this.distance - 2 || ob.z > clearTo);
    this.grace = this.o.graceSeconds;
    return true;
  }

  /** Advance dt seconds. Returns what happened this step, in order. Nothing moves once the player has crashed. */
  update(dt: number, controls: RunnerControls = {}): RunnerEvent[] {
    const out: RunnerEvent[] = [];
    if (!this.alive || !Number.isFinite(dt) || dt <= 0) return out;
    dt = Math.min(dt, 0.25);
    if (controls.left && this.left()) out.push({ type: 'lane', lane: this.lane });
    if (controls.right && this.right()) out.push({ type: 'lane', lane: this.lane });
    if (controls.jump && this.jump()) out.push({ type: 'jump' });
    if (controls.slide && this.slide()) out.push({ type: 'slide' });

    // Sideways: a fixed rate, so one lane always takes laneChangeSeconds.
    const target = this.laneX(this.lane);
    const step = (this.laneWidth / this.o.laneChangeSeconds) * dt;
    this.x = Math.abs(target - this.x) <= step ? target : this.x + Math.sign(target - this.x) * step;

    if (this.jumpT >= 0) {
      this.jumpT += dt;
      if (this.jumpT >= this.o.jumpSeconds) { this.jumpT = -1; this.y = 0; }
      else this.y = this.o.jumpHeight * Math.sin(Math.PI * (this.jumpT / this.o.jumpSeconds));
    }
    if (this.slideT >= 0) { this.slideT += dt; if (this.slideT >= this.o.slideSeconds) this.slideT = -1; }
    this.magnet = Math.max(0, this.magnet - dt); this.shield = Math.max(0, this.shield - dt);
    this.double = Math.max(0, this.double - dt); this.grace = Math.max(0, this.grace - dt);

    const from = this.distance;
    this.speed = Math.min(this.o.maxSpeed, this.speed + this.o.acceleration * dt);
    this.distance += this.speed * dt;
    const to = this.distance;
    const half = this.o.obstacleDepth / 2;
    // The lane the body is in NOW: during a change it is whichever lane centre is nearer.
    const bodyLane = Math.round(this.x / this.laneWidth + (this.lanes - 1) / 2);

    for (const ob of this.obstacles) {
      if (ob.lane !== bodyLane) continue;
      if (ob.z + half < from || ob.z - half > to) continue; // swept over the whole step
      if (ob.kind === 'low' && this.y >= this.o.lowClearance) continue;
      if (ob.kind === 'high' && this.sliding) continue;
      if (this.grace > 0) continue;
      if (this.shield > 0) {
        this.shield = 0; this.grace = Math.min(this.o.graceSeconds, 0.6);
        this.obstacles = this.obstacles.filter((o) => o !== ob);
        out.push({ type: 'shielded', obstacle: ob });
        break;
      }
      this.alive = false;
      out.push({ type: 'crash', obstacle: ob });
      return out;
    }
    const kept: RunnerCoin[] = [];
    const reach = this.magnet > 0 ? this.o.magnetReach : 0;
    for (const c of this.pickups) {
      const inLane = c.lane === bodyLane && c.z <= to + 0.5 && c.z >= from - 0.5 && this.y < this.o.jumpHeight * 0.75;
      const pulled = reach > 0 && c.z <= to + reach && c.z >= from - 0.5;
      if (inLane || pulled) {
        this.coins += this.double > 0 ? 2 : 1;
        out.push({ type: 'coin', coin: c, coins: this.coins });
      } else kept.push(c);
    }
    this.pickups = kept;
    const keptPowers: RunnerPowerUp[] = [];
    for (const p of this.powerUps) {
      if (p.lane === bodyLane && p.z <= to + 0.5 && p.z >= from - 0.5) {
        if (p.kind === 'magnet') this.magnet = this.o.magnetSeconds;
        else if (p.kind === 'shield') this.shield = this.o.shieldSeconds;
        else this.double = this.o.doubleSeconds;
        out.push({ type: 'powerup', power: p });
      } else keptPowers.push(p);
    }
    this.powerUps = keptPowers.filter((p) => p.z > this.distance - 10);
    const behind = this.distance - 10;
    this.obstacles = this.obstacles.filter((ob) => ob.z > behind);
    this.pickups = this.pickups.filter((c) => c.z > behind);
    this.fill();
    return out;
  }

  private changeLane(dir: -1 | 1): boolean {
    if (!this.alive) return false;
    const next = this.lane + dir;
    if (next < 0 || next >= this.lanes) return false;
    this.lane = next;
    return true;
  }

  /**
   * Lay rows up to spawnAhead. Each row keeps a free lane, and the gap to the next row is the time to cross every lane
   * plus a reaction margin, at the speed the player will have reached by then — so the free lane is always reachable.
   */
  private fill(): void {
    while (this.nextRowZ < this.distance + this.o.spawnAhead) {
      const z = this.nextRowZ;
      const arrival = Math.min(this.o.maxSpeed, this.speed + this.o.acceleration * Math.max(0, (z - this.distance) / Math.max(this.speed, 0.1)));
      const free = Math.floor(this.rand() * this.lanes);
      if (this.rand() < this.o.coinRowChance) {
        for (let i = 0; i < 5; i++) this.pickups.push({ id: this.nextId++, lane: free, z: z + i * 1.5 });
      } else {
        for (let l = 0; l < this.lanes; l++) {
          if (l === free) continue;
          const r = this.rand();
          if (r < 0.55) this.obstacles.push({ id: this.nextId++, lane: l, z, kind: 'block' });
          else if (r < 0.8) this.obstacles.push({ id: this.nextId++, lane: l, z, kind: 'low' });
          else this.obstacles.push({ id: this.nextId++, lane: l, z, kind: 'high' });
        }
        if (this.lanes === 1) {
          // The only lane is the free lane, so the loop laid nothing: one 'low' or 'high' here, never a 'block'.
          this.obstacles.push({ id: this.nextId++, lane: 0, z, kind: this.rand() < 0.6 ? 'low' : 'high' });
        } else if (this.rand() < 0.5) {
          this.pickups.push({ id: this.nextId++, lane: free, z });
        }
      }
      if (this.o.powerUpChance > 0 && this.powerRand() < this.o.powerUpChance) {
        const r = this.powerRand();
        this.powerUps.push({ id: this.nextPowerId++, lane: free, z, kind: r < 0.4 ? 'magnet' : r < 0.7 ? 'shield' : 'double' });
      }
      // Worst case: the free lane is at the far side of the road from where the player stands.
      const crossings = Math.max(1, this.lanes - 1);
      const needSeconds = crossings * this.o.laneChangeSeconds + this.o.reactionSeconds + Math.max(this.o.jumpSeconds, this.o.slideSeconds) * 0.5;
      const gap = Math.max(arrival * needSeconds + this.o.obstacleDepth, 6) * (1.2 + this.rand() * 0.6);
      this.nextRowZ = z + gap;
    }
  }
}

// ── MISSIONS — three goals at a time; finish all three to raise the level and the score multiplier ─────────────────
export type RunnerMissionKind = 'distance' | 'coins' | 'jumps' | 'slides' | 'powerups' | 'lanes';
export interface RunnerMission { kind: RunnerMissionKind; target: number; progress: number }
export interface RunnerMissionsSave { level: number; goals: RunnerMission[] }
/** What a level-0 goal asks for; each level asks for half as much again. 'distance' is in ONE run, the rest add up. */
export const RUNNER_MISSION_BASE: Record<RunnerMissionKind, number> = { distance: 500, coins: 40, jumps: 15, slides: 10, powerups: 3, lanes: 40 };
const MISSION_ORDER: RunnerMissionKind[] = ['distance', 'coins', 'jumps', 'slides', 'powerups', 'lanes'];

export class RunnerMissions {
  level = 0;
  goals: RunnerMission[] = [];
  constructor(saved?: unknown) {
    const s = saved as Partial<RunnerMissionsSave> | null | undefined;
    const ok = (g: unknown): g is RunnerMission => !!g && typeof g === 'object' && MISSION_ORDER.includes((g as RunnerMission).kind)
      && Number.isFinite((g as RunnerMission).target) && Number.isFinite((g as RunnerMission).progress);
    if (s && Number.isFinite(s.level) && Array.isArray(s.goals) && s.goals.length === 3 && s.goals.every(ok)) {
      this.level = Math.max(0, Math.floor(s.level as number)); this.goals = s.goals.map((g) => ({ ...g }));
    } else this.goals = RunnerMissions.goalsFor(0);
  }
  /** The three goals for a level: a different trio each level, each a bit bigger. */
  static goalsFor(level: number): RunnerMission[] {
    const k = 1 + level * 0.5;
    return [0, 2, 4].map((i) => {
      const kind = MISSION_ORDER[(i + level) % MISSION_ORDER.length];
      return { kind, target: Math.round(RUNNER_MISSION_BASE[kind] * k), progress: 0 };
    });
  }
  /** Score multiplier this level gives: 1, 2, 3 … up to 30. */
  get multiplier(): number { return Math.min(30, 1 + this.level); }
  /** A new run starts: single-run goals (distance) start again from zero. */
  newRun(): void { for (const g of this.goals) if (g.kind === 'distance' && g.progress < g.target) g.progress = 0; }
  /**
   * Count one step's events (and the run's distance). Returns the goals finished in this step; when all three are done
   * the level goes up and three new goals arrive (levelledUp is true).
   */
  track(events: ReadonlyArray<RunnerEvent>, run: { distance: number }): { finished: RunnerMission[]; levelledUp: boolean } {
    const finished: RunnerMission[] = [];
    for (const g of this.goals) {
      if (g.progress >= g.target) continue;
      if (g.kind === 'distance') g.progress = Math.max(g.progress, Math.floor(run.distance));
      for (const ev of events) {
        if (g.kind === 'coins' && ev.type === 'coin') g.progress += 1;
        if (g.kind === 'jumps' && ev.type === 'jump') g.progress += 1;
        if (g.kind === 'slides' && ev.type === 'slide') g.progress += 1;
        if (g.kind === 'powerups' && ev.type === 'powerup') g.progress += 1;
        if (g.kind === 'lanes' && ev.type === 'lane') g.progress += 1;
      }
      if (g.progress >= g.target) { g.progress = g.target; finished.push(g); }
    }
    const levelledUp = this.goals.every((g) => g.progress >= g.target);
    if (levelledUp) { this.level += 1; this.goals = RunnerMissions.goalsFor(this.level); }
    return { finished, levelledUp };
  }
  save(): RunnerMissionsSave { return { level: this.level, goals: this.goals.map((g) => ({ ...g })) }; }
}
`;

const TUNING = `/**
 * TUNING — the numbers a creator wants to feel out by playing (admin 2026-11-21: "a tuning panel in the preview: sliders
 * for speed, difficulty and so on, without prompting again"). A game declares what is adjustable:
 *
 *   const speed = tunable('speed', 10, { label: 'Speed', min: 4, max: 30 });
 *   // every frame: player.velocity = speed.value;
 *
 * Inside NavBharatAI's preview a Tune panel shows a slider for each; dragging one changes the game at once (a message
 * from the preview window — nothing else may set a value), and Save writes the values into src/game/tuning.values.ts,
 * so the published game starts with them. Outside the preview nothing changes: the saved values are just the numbers.
 */
import { TUNING } from '../tuning.values';

export interface TunableSpec { label?: string; min: number; max: number; step?: number }
export interface TunableInfo { key: string; label: string; min: number; max: number; step: number; value: number; fallback: number }

interface Entry { info: TunableInfo; handle: { value: number } }
const entries = new Map<string, Entry>();
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Declare an adjustable number and get a handle whose .value is always the current one. The saved value (tuning.values.ts)
 * wins over the fallback; every value is kept inside min..max. Declaring the same key again returns the same handle.
 */
export function tunable(key: string, fallback: number, spec: TunableSpec): { readonly value: number } {
  const existing = entries.get(key);
  if (existing) return existing.handle;
  if (!KEY.test(key)) throw new Error('tunable: the key must be a short name of letters, digits and _ (got "' + key + '")');
  const min = Number.isFinite(spec.min) ? spec.min : 0;
  const max = Number.isFinite(spec.max) && spec.max > min ? spec.max : min + 1;
  const step = Number.isFinite(spec.step) && (spec.step as number) > 0 ? (spec.step as number) : (max - min) / 100;
  const saved = (TUNING as Record<string, unknown>)[key];
  const start = clamp(typeof saved === 'number' && Number.isFinite(saved) ? saved : fallback, min, max);
  const handle = { value: start };
  entries.set(key, { info: { key, label: spec.label || key, min, max, step, value: start, fallback: clamp(fallback, min, max) }, handle });
  announce();
  return handle;
}

/** Every adjustable number, as the Tune panel lists it. */
export function tunables(): TunableInfo[] {
  return [...entries.values()].map((e) => ({ ...e.info, value: e.handle.value }));
}

/** Set one (kept inside its range). False for an unknown key or a value that is not a number. */
export function setTunable(key: string, value: number): boolean {
  const e = entries.get(key);
  if (!e || typeof value !== 'number' || !Number.isFinite(value)) return false;
  e.handle.value = clamp(value, e.info.min, e.info.max);
  return true;
}

/** The source of src/game/tuning.values.ts holding these values — what the Tune panel's Save writes. */
export function tuningFile(values: Record<string, number>): string {
  const lines = Object.keys(values).filter((k) => KEY.test(k) && Number.isFinite(values[k])).sort()
    .map((k) => '  ' + k + ': ' + Number(values[k]) + ',');
  return '// Saved from the Tune panel in NavBharatAI\\'s preview. Edit here or drag the sliders and Save again.\\n'
    + '// Each number overrides the default its game declared with tunable(); the game still keeps it inside that slider\\'s range.\\n'
    + 'export const TUNING: Record<string, number> = {\\n' + lines.join('\\n') + (lines.length ? '\\n' : '') + '};\\n';
}

/** Forget every declared number (tests, a full reset). */
export function clearTunables(): void { entries.clear(); }

// ── The preview bridge ── only inside a frame, and only the parent window (NavBharatAI's preview) may set a value.
// The list goes ONLY to the parent's own origin, never to '*': known from the page that framed us (the referrer) or
// from the parent's first message. Unknown origin = nothing is sent.
let parentOrigin: string | null = null;
try { parentOrigin = typeof document !== 'undefined' && document.referrer ? new URL(document.referrer).origin : null; } catch { parentOrigin = null; }
let announceQueued = false;
function announce(): void {
  if (typeof window === 'undefined' || window.parent === window || announceQueued) return;
  announceQueued = true;
  queueMicrotask(() => {
    announceQueued = false;
    if (!parentOrigin || parentOrigin === 'null') return;
    try { window.parent.postMessage({ nbTuneList: tunables() }, parentOrigin); } catch { /* no parent to tell */ }
  });
}
if (typeof window !== 'undefined' && window.parent !== window) {
  window.addEventListener('message', (e: MessageEvent) => {
    if (e.source !== window.parent) return;
    if (typeof e.origin === 'string' && e.origin && e.origin !== 'null') parentOrigin = e.origin;
    const d = e.data as { nbTune?: string; nbTuneSet?: { key?: unknown; value?: unknown } } | null;
    if (!d || typeof d !== 'object') return;
    if (d.nbTune === 'list') announce();
    const set = d.nbTuneSet;
    if (set && typeof set.key === 'string' && typeof set.value === 'number') {
      if (setTunable(set.key, set.value)) announce();
    }
  });
}
`;

/** The saved Tune-panel values: empty until the creator presses Save. The kit never overwrites an edited copy. */
const TUNING_VALUES = `// Saved from the Tune panel in NavBharatAI's preview. Edit here or drag the sliders and Save again.
// Each number overrides the default its game declared with tunable(); the game still keeps it inside that slider's range.
export const TUNING: Record<string, number> = {
};
`;

const KEYBINDS = `/**
 * KEY REBINDING (admin 2026-11-20 game-gap audit: the keys were fixed — a left-handed player, an AZERTY keyboard or a
 * player who wanted Jump on J had no way to change them). The player picks a key for each action in Settings → Controls,
 * and it is saved on this device.
 *
 *   const keys = loadKeyBindings();          // the saved keys over the defaults (the shell does this for you)
 *   const input = new Input(canvas, keys);   // Input reads the SAME object, so a change applies at once
 *   rebindKey(keys, 'jump', 'KeyJ');         // also takes J away from any other action, and saves
 *
 * Only keyboard keys are rebound; the mouse buttons, the gamepad and the touch buttons keep theirs. Escape is never
 * given away — it is how a player gets out of a menu (and how a key capture is cancelled).
 */
import { DEFAULT_ACTIONS, type ActionMap } from './input';

/** The actions a player can rebind, in the order Settings lists them. */
export const REBINDABLE_ACTIONS: readonly string[] = ['up', 'down', 'left', 'right', 'jump', 'sprint', 'crouch', 'attack', 'interact', 'reload', 'drift'];

const STORAGE_KEY = 'nb-game-keys-v1';
const KEY_CODE = /^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(?:Up|Down|Left|Right)|F(?:[1-9]|1[0-2])|Space|Enter|Tab|Backspace|Shift(?:Left|Right)|Control(?:Left|Right)|Alt(?:Left|Right)|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backslash|Minus|Equal|Backquote)$/;

/** Can this KeyboardEvent.code be given to an action? Escape, media keys and odd codes cannot. */
export function isBindableKey(code: string): boolean { return typeof code === 'string' && KEY_CODE.test(code); }

const isKeyboard = (code: string): boolean => !code.startsWith('Mouse') && !code.startsWith('Pad:') && !code.startsWith('Virtual:');

/** The key shown for an action: its first keyboard key, or '' when it has none. */
export function primaryKey(map: ActionMap, action: string): string {
  return (map[action] ?? []).find(isKeyboard) ?? '';
}

/** A short label for a key: KeyW → W, Digit1 → 1, ArrowUp → ↑, ShiftLeft → Shift. */
export function keyLabel(code: string): string {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  const arrows: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  if (arrows[code]) return arrows[code];
  return code.replace(/(Left|Right)$/, '');
}

function copyMap(base: ActionMap): ActionMap {
  const out: ActionMap = {};
  for (const [a, codes] of Object.entries(base)) out[a] = codes.filter((c) => !c.startsWith('Virtual:'));
  return out;
}

/** The defaults with the saved keyboard keys laid over them. Anything unreadable or invalid in storage is ignored. */
export function loadKeyBindings(base: ActionMap = DEFAULT_ACTIONS): ActionMap {
  const map = copyMap(base);
  let saved: unknown = null;
  try { if (typeof localStorage !== 'undefined') saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { saved = null; }
  if (!saved || typeof saved !== 'object') return map;
  for (const action of REBINDABLE_ACTIONS) {
    const keys = (saved as Record<string, unknown>)[action];
    if (!Array.isArray(keys)) continue;
    const valid = keys.filter((k): k is string => typeof k === 'string' && isBindableKey(k));
    if (!valid.length) continue;
    map[action] = [...valid, ...(map[action] ?? []).filter((c) => !isKeyboard(c))];
  }
  return map;
}

/** Save the keyboard keys of every rebindable action. */
export function saveKeyBindings(map: ActionMap): void {
  const out: Record<string, string[]> = {};
  for (const a of REBINDABLE_ACTIONS) out[a] = (map[a] ?? []).filter(isKeyboard);
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(out)); } catch { /* not saved, still applied */ }
}

export interface RebindResult {
  ok: boolean;
  /** The actions the key was taken from. */
  takenFrom: string[];
  /** Actions left with no key, which were given this action's old key. */
  gaveOldKeyTo: string[];
  reason?: string;
}

/**
 * Give 'code' to 'action' as its main key, in place (Input sees it at once), and save. The key is taken from every other
 * action; one left with no keyboard key at all gets this action's old key, so no action is ever unreachable.
 */
export function rebindKey(map: ActionMap, action: string, code: string): RebindResult {
  if (!REBINDABLE_ACTIONS.includes(action)) return { ok: false, takenFrom: [], gaveOldKeyTo: [], reason: 'not a rebindable action' };
  if (!isBindableKey(code)) return { ok: false, takenFrom: [], gaveOldKeyTo: [], reason: 'that key cannot be used' };
  const old = primaryKey(map, action);
  const own = map[action] ?? [];
  map[action] = [code, ...own.filter((c) => c !== code && c !== old)];
  const takenFrom: string[] = [];
  const gaveOldKeyTo: string[] = [];
  for (const other of Object.keys(map)) {
    if (other === action || !(map[other] ?? []).includes(code)) continue;
    map[other] = map[other].filter((c) => c !== code);
    takenFrom.push(other);
    if (old && old !== code && !map[other].some(isKeyboard)) { map[other] = [old, ...map[other]]; gaveOldKeyTo.push(other); }
  }
  saveKeyBindings(map);
  return { ok: true, takenFrom, gaveOldKeyTo };
}

/** Put every action back on its default keys, in place, and forget the saved ones. */
export function resetKeyBindings(map: ActionMap, base: ActionMap = DEFAULT_ACTIONS): void {
  const fresh = copyMap(base);
  for (const a of Object.keys(map)) if (!(a in fresh)) delete map[a];
  for (const [a, codes] of Object.entries(fresh)) map[a] = codes;
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY); } catch { /* nothing saved */ }
}

/**
 * Wait for the next key on target and hand its code to done; Escape (or cancel()) hands null. The key is consumed, so
 * pressing the new Jump key does not also make the player jump. Returns cancel().
 */
export function captureKey(target: Window | HTMLElement, done: (code: string | null) => void): () => void {
  let live = true;
  const finish = (code: string | null): void => {
    if (!live) return;
    live = false;
    target.removeEventListener('keydown', onKey as EventListener, true);
    done(code);
  };
  const onKey = (e: KeyboardEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    if (e.code === 'Escape') return finish(null);
    if (isBindableKey(e.code)) finish(e.code);
  };
  target.addEventListener('keydown', onKey as EventListener, true);
  return () => finish(null);
}
`;

const RULES = `/**
 * THE GAME'S RULES, AS DATA (NavBharatAI game factory, admin 2026-11-24: "hame game factory banna hai").
 *
 * A rule the user named ("kill an enemy and the score goes up") is one line of DATA in src/game/gameRules.ts, written by
 * NavBharatAI from the request — not code the builder has to remember to wire. This engine reads that file by itself and
 * starts when the first round starts (state.ts), so every game on the kit follows its rules the same way:
 *   { when: 'ENEMY_DIED', then: { addScore: 10 } }      an enemy's Health (systems/combat.ts) dying raises the score
 *   { when: 'ITEM_COLLECTED', then: { addScore: 5 } }   picking something up raises the score
 *   { when: 'PLAYER_DIED', then: { gameOver: true } }   the player's death ends the round
 *   { when: 'SCORE_CHANGED', then: { nextLevelEvery: 100 } }  every 100 points moves to the next level
 * The game only EMITS the events (the kit already does for Health and damagePlayer). Never add a second listener for a
 * rule that is here — it would count twice.
 */
import { events } from './events';
import { state, addScore, setStatus } from './state';

export type RuleWhen = 'ENEMY_DIED' | 'ITEM_COLLECTED' | 'PLAYER_DIED' | 'PLAYER_DAMAGED' | 'SCORE_CHANGED';
export interface RuleThen { addScore?: number; gameOver?: boolean; nextLevelEvery?: number }
export interface GameRule { when: RuleWhen; then: RuleThen }

const WHEN: ReadonlySet<string> = new Set(['ENEMY_DIED', 'ITEM_COLLECTED', 'PLAYER_DIED', 'PLAYER_DAMAGED', 'SCORE_CHANGED']);

/** Only well-formed rules run: an unknown event or an action of the wrong type is dropped, never guessed. */
export function validRules(rules: unknown): GameRule[] {
  if (!Array.isArray(rules)) return [];
  const out: GameRule[] = [];
  for (const r of rules) {
    const when = r && typeof r === 'object' ? (r as { when?: unknown }).when : undefined;
    const then = r && typeof r === 'object' ? (r as { then?: unknown }).then : undefined;
    if (typeof when !== 'string' || !WHEN.has(when) || !then || typeof then !== 'object') continue;
    const t = then as Record<string, unknown>;
    const clean: RuleThen = {};
    if (typeof t.addScore === 'number' && Number.isFinite(t.addScore) && t.addScore > 0) clean.addScore = Math.round(t.addScore);
    if (t.gameOver === true) clean.gameOver = true;
    if (typeof t.nextLevelEvery === 'number' && Number.isFinite(t.nextLevelEvery) && t.nextLevelEvery > 0) clean.nextLevelEvery = Math.round(t.nextLevelEvery);
    if (Object.keys(clean).length) out.push({ when: when as RuleWhen, then: clean });
  }
  return out;
}

/** Start the rules; returns a function that stops them. A second start replaces the first. */
let stopCurrent: (() => void) | null = null;
export function startRules(rules: readonly GameRule[]): () => void {
  stopCurrent?.();
  const offs: Array<() => void> = [];
  for (const rule of validRules(rules)) {
    offs.push(events.on(rule.when, (payload?: { livesLeft?: unknown }) => {
      if (state.status !== 'playing') return;
      const t = rule.then;
      if (t.addScore) addScore(t.addScore);
      if (t.nextLevelEvery) {
        const target = Math.floor(state.score / t.nextLevelEvery) + 1;
        if (target > state.level) { state.level = target; events.emit('LEVEL_UP', { level: state.level }); }
      }
      // A life lost with lives still left is not the end: damagePlayer says livesLeft, and ends the round itself at 0.
      const livesLeft = payload && typeof payload.livesLeft === 'number' ? payload.livesLeft : 0;
      if (t.gameOver && livesLeft <= 0) setStatus('gameover');
    }));
  }
  const stop = () => { for (const off of offs) off(); if (stopCurrent === stop) stopCurrent = null; };
  stopCurrent = stop;
  return stop;
}

/** The game's own rules: src/game/gameRules.ts and every file under src/game/rules/ (one NavBharatAI made on request). */
export function gameRulesFromProject(): GameRule[] {
  try {
    const found = import.meta.glob(['../gameRules.ts', '../rules/?*.ts'], { eager: true }) as Record<string, { RULES?: unknown }>; // ?* = any name
    const out: GameRule[] = [];
    for (const key of Object.keys(found).sort()) out.push(...validRules(found[key] && found[key].RULES));
    return out;
  } catch { return []; }
}

/** Called once by state.ts when the first round starts. */
export function autoStartRules(): void {
  const rules = gameRulesFromProject();
  if (rules.length) startRules(rules);
}
`;

const FILES: Record<string, string> = {
  'src/game/core/rules.ts': RULES,
  'src/game/core/loop.ts': LOOP,
  'src/game/core/input.ts': INPUT,
  'src/game/core/events.ts': EVENTS,
  'src/game/core/pool.ts': POOL,
  'src/game/core/feel.ts': GAME_FEEL,
  'src/game/core/state.ts': STATE,
  'src/game/core/meta.ts': META,
  'src/game/core/settings.ts': SETTINGS,
  'src/game/core/loading.ts': LOADING,
  'src/game/core/strings.ts': STRINGS,
  'src/game/core/levels.ts': LEVELS,
  'src/game/core/quests.ts': QUESTS,
  'src/game/core/inventory.ts': INVENTORY,
  'src/game/core/dialogue.ts': DIALOGUE,
  'src/game/core/economy.ts': ECONOMY,
  'src/game/core/perf.ts': PERF,
  'src/game/core/powerups.ts': POWERUPS,
  'src/game/core/loot.ts': LOOT,
  'src/game/core/leaderboard.ts': LEADERBOARD,
  'src/game/core/crafting.ts': CRAFTING,
  // Swipe input and the lane-runner rules — 2026-11-20 game-gap audit.
  'src/game/core/swipe.ts': SWIPE,
  'src/game/core/runner.ts': RUNNER,
  // Saved key bindings and the change-a-key capture — 2026-11-20 game-gap audit.
  'src/game/core/keybinds.ts': KEYBINDS,
  'src/game/core/tuning.ts': TUNING,
  'src/game/tuning.values.ts': TUNING_VALUES,
};

/** Every module this generator can emit, by the name callers pass to `include`. PURE. */
/** Files the runtime writes that are DATA, not a module: the Tune panel's saved values (rewritten by its Save, kept by the kit). */
export const GAME_RUNTIME_DATA_FILES: readonly string[] = ['src/game/tuning.values.ts'];

export const GAME_RUNTIME_MODULES: readonly string[] = ['loop', 'input', 'events', 'pool', 'feel', 'state', 'meta', 'settings', 'loading', 'strings', 'levels', 'quests', 'inventory', 'dialogue', 'economy', 'perf', 'powerups', 'loot', 'leaderboard', 'crafting', 'swipe', 'runner', 'keybinds', 'tuning', 'rules'];

/**
 * Generate the game runtime. `include` optionally filters by module name; default = all.
 *
 * `state` imports `events`, so asking for it alone would emit a file that does not compile —
 * dependencies are pulled in automatically, for the same reason the motion pack does it. Pure; never
 * throws.
 */
/** The rules file NavBharatAI writes from the request (data, read by core/rules.ts). */
export const GAME_RULES_FILE = 'src/game/gameRules.ts';

/** One rule as data — the same shape core/rules.ts validates in the browser. */
export interface GameRuleData { when: 'ENEMY_DIED' | 'ITEM_COLLECTED' | 'PLAYER_DIED' | 'PLAYER_DAMAGED' | 'SCORE_CHANGED'; then: { addScore?: number; gameOver?: boolean; nextLevelEvery?: number } }

const RULE_WHEN: ReadonlySet<string> = new Set(['ENEMY_DIED', 'ITEM_COLLECTED', 'PLAYER_DIED', 'PLAYER_DAMAGED', 'SCORE_CHANGED']);

/** Keep only well-formed rules (the tool input is model-supplied). PURE. */
export function cleanGameRules(raw: unknown): GameRuleData[] {
  if (!Array.isArray(raw)) return [];
  const out: GameRuleData[] = [];
  for (const r of raw.slice(0, 20)) {
    if (!r || typeof r !== 'object') continue;
    const when = (r as { when?: unknown }).when;
    const then = (r as { then?: unknown }).then;
    if (typeof when !== 'string' || !RULE_WHEN.has(when) || !then || typeof then !== 'object') continue;
    const t = then as Record<string, unknown>;
    const clean: GameRuleData['then'] = {};
    if (typeof t.addScore === 'number' && Number.isFinite(t.addScore) && t.addScore > 0) clean.addScore = Math.min(1_000_000, Math.round(t.addScore));
    if (t.gameOver === true) clean.gameOver = true;
    if (typeof t.nextLevelEvery === 'number' && Number.isFinite(t.nextLevelEvery) && t.nextLevelEvery > 0) clean.nextLevelEvery = Math.min(1_000_000, Math.round(t.nextLevelEvery));
    if (Object.keys(clean).length) out.push({ when: when as GameRuleData['when'], then: clean });
  }
  return out;
}

/** Combat rules as data — the shape src/game/systems/combat.ts reads (cleanCombatRules there). */
export interface CombatRuleData { enemyHitsToKill?: number; playerHitsToKill?: number; bleed?: { seconds: number; perSecond: number } }

/** Keep only well-formed combat rules (model-supplied). The same limits the kit applies. PURE. */
export function cleanCombatData(raw: unknown): CombatRuleData {
  const out: CombatRuleData = {};
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const whole = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.min(1000, Math.round(v)) : undefined);
  const e = whole(r.enemyHitsToKill); if (e) out.enemyHitsToKill = e;
  const p = whole(r.playerHitsToKill); if (p) out.playerHitsToKill = p;
  const b = r.bleed as Record<string, unknown> | undefined;
  if (b && typeof b === 'object' && typeof b.seconds === 'number' && typeof b.perSecond === 'number' && Number.isFinite(b.seconds) && Number.isFinite(b.perSecond) && b.seconds > 0 && b.perSecond > 0) {
    out.bleed = { seconds: Math.min(30, Math.max(0.5, b.seconds)), perSecond: Math.min(10000, Math.max(0.1, b.perSecond)) };
  }
  return out;
}

/** The text of src/game/gameRules.ts (or a src/game/rules/ file) for these rules. PURE. */
export function gameRulesFileText(rules: readonly GameRuleData[], combat: CombatRuleData = {}, typeImport = './core/rules'): string {
  const hasCombat = Object.keys(combat).length > 0;
  return [
    '// The rules this game keeps, written by NavBharatAI from your request. src/game/core/rules.ts runs them when',
    '// the first round starts. To change a rule, change a number here; to add one, add a line.',
    `import type { GameRule } from '${typeImport}';`,
    '',
    'export const RULES: GameRule[] = [',
    ...rules.map((r) => `  ${JSON.stringify(r)},`),
    '];',
    ...(hasCombat ? [
      '',
      '// Combat, read by src/game/systems/combat.ts: hits to kill an enemy or the player, and how a hit enemy bleeds.',
      `export const COMBAT = ${JSON.stringify(combat)};`,
    ] : []),
    '',
  ].join('\n');
}

/** 🧩 What the builder is told about the puzzle-pack games laid down with the runtime. */
function puzzleInstructions(ids: readonly PuzzleStarterId[]): string {
  if (!ids.length) return '';
  const lines = ids.map((id) => {
    const s = PUZZLE_STARTERS[id];
    return '  - ' + s.label + ': ' + s.path + ' — import { ' + s.mount + " } from './game/puzzle/" + s.path.split('/').pop()!.replace(/\.ts$/, '') + "'; "
      + 'const game = ' + s.mount + "(ref.current) in a useEffect on a full-size <div ref={ref} />, and game.dispose() on unmount.";
  });
  return '\n🧩 THE PUZZLE PACK ALREADY PLAYS ON DISK (start / pause / game over with Play again, keyboard + swipe + tap):\n'
    + lines.join('\n')
    + '\nMount the game the user asked for once from src/App.tsx. Make it the user\'s game by editing it or its options; never write a second copy of it.';
}

export function generateGameRuntime(include?: string[], opts: { rules?: unknown; combat?: unknown; puzzleStarters?: readonly PuzzleStarterId[]; rhythmStarter?: boolean; idleStarter?: boolean; quizStarter?: boolean; farmingStarter?: boolean; customStarter?: boolean; blueprint?: GameBlueprint } = {}): GameRuntimeResult {
  const wanted = Array.isArray(include) && include.length
    ? new Set(include.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean))
    : null;

  let files: Record<string, string>;
  if (!wanted) {
    files = { ...FILES };
  } else {
    files = {};
    for (const [path, content] of Object.entries(FILES)) {
      const base = (path.split('/').pop() || '').replace(/\.ts$/i, '').toLowerCase();
      if (wanted.has(base)) files[path] = content;
    }
    // meta.ts imports state.ts (and events.ts); state.ts imports events.ts.
    if (files['src/game/core/meta.ts']) { files['src/game/core/state.ts'] = FILES['src/game/core/state.ts']; files['src/game/core/settings.ts'] = FILES['src/game/core/settings.ts']; }
    if (files['src/game/core/settings.ts']) files['src/game/core/state.ts'] = FILES['src/game/core/state.ts'];
    if (files['src/game/core/loading.ts']) { files['src/game/core/events.ts'] = FILES['src/game/core/events.ts']; files['src/game/core/strings.ts'] = FILES['src/game/core/strings.ts']; }
    if (files['src/game/core/meta.ts']) files['src/game/core/strings.ts'] = FILES['src/game/core/strings.ts'];
    if (files['src/game/core/strings.ts']) files['src/game/core/events.ts'] = FILES['src/game/core/events.ts'];
    // The Tune panel's saved values travel with the tuning module (it imports them).
    if (files['src/game/core/tuning.ts']) files['src/game/tuning.values.ts'] = FILES['src/game/tuning.values.ts'];
    if (files['src/game/core/levels.ts']) files['src/game/core/state.ts'] = FILES['src/game/core/state.ts'];
    if (files['src/game/core/quests.ts']) files['src/game/core/state.ts'] = FILES['src/game/core/state.ts'];
    if (files['src/game/core/economy.ts'] || files['src/game/core/crafting.ts']) files['src/game/core/inventory.ts'] = FILES['src/game/core/inventory.ts'];
    if (files['src/game/core/dialogue.ts']) files['src/game/core/inventory.ts'] = FILES['src/game/core/inventory.ts'];
    if (files['src/game/core/inventory.ts']) files['src/game/core/state.ts'] = FILES['src/game/core/state.ts'];
    if (files['src/game/core/powerups.ts'] || files['src/game/core/loot.ts'] || files['src/game/core/leaderboard.ts']) files['src/game/core/events.ts'] = FILES['src/game/core/events.ts'];
    if (files['src/game/core/rules.ts']) files['src/game/core/state.ts'] = FILES['src/game/core/state.ts'];
    // state.ts starts the game's rules with a dynamic import of rules.ts, so the two always travel together.
    if (files['src/game/core/state.ts']) files['src/game/core/rules.ts'] = FILES['src/game/core/rules.ts'];
    if (files['src/game/core/state.ts']) files['src/game/core/events.ts'] = FILES['src/game/core/events.ts'];
    // swipe.ts presses actions on the Input class.
    if (files['src/game/core/swipe.ts']) files['src/game/core/input.ts'] = FILES['src/game/core/input.ts'];
    // keybinds.ts reads the default actions from input.ts.
    if (files['src/game/core/keybinds.ts']) files['src/game/core/input.ts'] = FILES['src/game/core/input.ts'];
    if (Object.keys(files).length === 0) files = { ...FILES };
  }
  const rules = cleanGameRules(opts.rules);
  const combat = cleanCombatData(opts.combat);
  if ((rules.length || Object.keys(combat).length) && files['src/game/core/rules.ts']) files[GAME_RULES_FILE] = gameRulesFileText(rules, combat);
  // 🧩 THE PUZZLE PACK (game-maker plan P3, E5 #4): a puzzle / snake / flappy / breakout request gets the ready games
  // with the runtime (the runtime is the one layer every flat game gets).
  const puzzleIds = (opts.puzzleStarters ?? []).filter((id) => Object.prototype.hasOwnProperty.call(PUZZLE_STARTERS, id));
  if (puzzleIds.length) Object.assign(files, puzzleStarterFiles(puzzleIds));
  // 🥁 THE RHYTHM STARTER (game-maker plan P3, E5 #6): a rhythm request gets the ready four-lane rhythm game with the
  // runtime (the runtime is the one layer every flat game gets).
  const rhythm = opts.rhythmStarter === true;
  if (rhythm) { files[RHYTHM_STAGE_PATH] = RHYTHM_STAGE; files[RHYTHM_STARTER_PATH] = RHYTHM_STARTER; }
  // 💰 THE IDLE TYCOON STARTER (game-maker plan P3, E5 #7): an idle / tycoon / clicker request gets the ready idle game
  // with the runtime.
  const idle = opts.idleStarter === true;
  if (idle) files[IDLE_STARTER_PATH] = IDLE_STARTER;
  // ❓ THE QUIZ STARTER: a quiz / GK / trivia request gets the ready quiz game with the runtime (the one layer every flat game gets).
  if (opts.quizStarter === true) files[QUIZ_STARTER_PATH] = QUIZ_STARTER;
  // 🌾 THE FARMING STARTER: a farming / kheti request gets the ready farming game with the runtime (it holds the economy).
  if (opts.farmingStarter === true) files[FARMING_STARTER_PATH] = FARMING_STARTER;
  // THE CUSTOM STARTER: a game request that matched no named starter still plays from the first preview.
  if (opts.customStarter === true) {
    files[CANVAS_STAGE_PATH] = CANVAS_STAGE;
    files[CUSTOM_STARTER_PATH] = CUSTOM_STARTER;
    files[BLUEPRINT_PATH] = blueprintFileText(opts.blueprint ?? compileGameBlueprint(''));
  }

  return {
    files,
    dependencies: [], // the runtime is plain TypeScript — no engine, no physics lib, no bundle cost
    instructions:
      `Added the game runtime (${Object.keys(files).length} files under src/game/core). Wire it like this:\n` +
      '```ts\n' +
      "import { GameLoop } from './game/core/loop';\n" +
      "import { Input } from './game/core/input';\n" +
      "import { GameFeel } from './game/core/feel';\n" +
      "import { events } from './game/core/events';\n" +
      "import { state, setStatus, damagePlayer } from './game/core/state';\n" +
      "import { startMeta, mountMetaToasts, combo, meta, summaryLines } from './game/core/meta';\n\n" +
      "startMeta({ gameId: 'my-game', unlocks: { 3: 'Red car', 5: 'Night level' } }); // once, at start-up\n" +
      'mountMetaToasts(); // NEW BEST / LEVEL UP / achievement / daily-reward announcements\n' +
      'const input = new Input();\n' +
      'const feel = new GameFeel();\n' +
      'const loop = new GameLoop(\n' +
      '  (dt) => { feel.update(dt); if (!feel.frozen) { /* gameplay at a FIXED 60Hz */ } input.endFrame(); },\n' +
      '  (alpha) => { /* draw, interpolating by alpha; apply feel.shake() to the camera */ },\n' +
      ');\n' +
      'loop.start();\n' +
      '```\n' +
      'RULES THAT KEEP IT FEELING GOOD:\n' +
      '- Put gameplay in update(dt) with the FIXED dt — never in render. Physics in render is frame-rate dependent.\n' +
      '- Call input.endFrame() at the END of update, or wasPressed() stays true for several frames.\n' +
      '- Never allocate in the loop: pool bullets and particles with Pool.\n' +
      '- On every impact: feel.addTrauma(0.2–0.9) + feel.addHitStop(0.05–0.12), and emit an event so VFX,\n' +
      '  audio and UI react without gameplay importing them.\n' +
      '- Use damp() for camera follow, not `a + (b-a)*0.1` — the latter moves faster at higher frame rates.\n' +
      'WHAT BRINGS THE PLAYER BACK (meta.ts — wire it in EVERY game, it is one call):\n' +
      '- startMeta({ gameId }) once. It listens to GAME_STARTED / GAME_OVER / GAME_WON / ENEMY_DIED /\n' +
      '  ITEM_COLLECTED by itself and keeps best score, XP + levels, achievements, a daily streak and three\n' +
      '  daily goals in localStorage. state.highScore is the REAL best from the first frame.\n' +
      '- Score successful actions through combo.hit(points) (and call combo.update(dt) in update; combo.break()\n' +
      '  when the player is hit) so playing WELL scores more than playing LONG.\n' +
      '- The game-over screen shows summaryLines(meta.lastSummary) — first line is the hook (NEW BEST, or\n' +
      '  "Only 12 more to beat your best") — with a big, already-focused "Play again" that restarts in one\n' +
      '  tap (and on Enter/Space/R). A slow or buried restart is where players stop.\n' +
      '- Never add loot boxes, paid randomness, fake timers or guilt messages. Reward playing and improving.\n' +
      'ENDLESS RUNNER / SWIPE GAMES (core/runner.ts + core/swipe.ts — never hand-write lanes, obstacle rows or touchstart):\n' +
      "- bindSwipe(container, input) once: a swipe presses the SAME actions as the keys (left/right, up → 'jump', down → 'down').\n" +
      '- const run = new LaneRunner({ lanes: 3 }); in update: for (const ev of run.update(dt, runnerInput(input))) react to\n' +
      "  'crash' (game over), 'coin', 'jump', 'slide'. Draw the player at (run.x, run.y, run.distance) and each obstacle at\n" +
      '  (run.laneX(o.lane), 0, o.z). Every row leaves a reachable free lane; hits are swept, so no speed tunnels through.\n' +
      '- A side-scroller (one line, jump and duck) is new LaneRunner({ lanes: 1 }) with z drawn across the screen.' + puzzleInstructions(puzzleIds) +
      (rhythm
        ? '\n🥁 THE RHYTHM GAME ALREADY PLAYS ON DISK: src/game/rhythm/RhythmGame.ts (on src/game/rhythm/canvasStage.ts) — four lanes, '
          + 'notes timed on the audio clock, perfect / good / miss, combo, accuracy and grade, three songs as step charts, and "Time the beat" '
          + 'latency calibration. Mount it once from src/App.tsx: import { mountRhythmGame } from \'./game/rhythm/RhythmGame\'; '
          + 'const game = mountRhythmGame(ref.current) in a useEffect on a full-size <div ref={ref} />, and game.dispose() on unmount. '
          + 'Make it the user\'s game by editing it or its options (songs, timing windows); never write a second rhythm game beside it.'
        : '') +
      (idle
        ? '\n💰 THE IDLE TYCOON GAME ALREADY PLAYS ON DISK: src/game/idle/IdleGame.ts — tap the big coin, hire businesses that '
          + 'earn every second, buy ×2 upgrades, and collect offline earnings on return (Welcome back → Collect). Mount it once from '
          + 'src/App.tsx: import { mountIdleGame } from \'./game/idle/IdleGame\'; const game = mountIdleGame(ref.current) in a useEffect '
          + 'on a full-size <div ref={ref} />, and game.dispose() on unmount. Make it the user\'s tycoon by editing IDLE_BUSINESSES '
          + '(names, icons, prices, rates) or its options; never write a second idle game beside it.'
        : '') +
      (opts.quizStarter === true
        ? '\n❓ THE QUIZ GAME ALREADY PLAYS ON DISK: src/game/quiz/QuizGame.ts — a start screen, one question at a time with four '
          + 'answers and a countdown (a time-out counts as wrong), the right answer shown after each tap, a score and streak bonus, '
          + 'and an end screen with the best score and Play again; the built-in questions are bilingual (English and Hindi). Mount it '
          + 'once from src/App.tsx: import { mountQuizGame } from \'./game/quiz/QuizGame\'; const game = mountQuizGame(ref.current) in a '
          + 'useEffect on a full-size <div ref={ref} />, and game.dispose() on unmount. Make it the user\'s quiz by passing '
          + 'options.questions (or editing QUIZ_QUESTIONS); never write a second quiz game beside it.'
        : '') +
      (opts.farmingStarter === true
        ? '\n🌾 THE FARMING GAME ALREADY PLAYS ON DISK: src/game/farming/FarmingGame.ts — a field of plots: pick a seed (wheat, tomato, corn, '
          + 'pumpkin), tap an empty plot to plant it (seeds cost coins), watch it grow in real time (it keeps growing while the game is closed), '
          + 'tap a ripe crop to harvest and sell it, buy more plots; bilingual labels (English and Hindi); play coins only. Mount it '
          + 'once from src/App.tsx: import { mountFarmingGame } from \'./game/farming/FarmingGame\'; const game = mountFarmingGame(ref.current) in a '
          + 'useEffect on a full-size <div ref={ref} />, and game.dispose() on unmount. Make it the user\'s farm by passing '
          + 'options.crops (or editing FARM_CROPS); never write a second farming game beside it.'
        : '') +
      (opts.customStarter === true
        ? '\nTHE CUSTOM GAME ALREADY PLAYS ON DISK: src/game/custom/CustomGame.ts reads src/game/custom/blueprint.ts (compiled from the user\'s request). '
          + 'Mount it once from src/App.tsx: import { mountCustomGame } from \'./game/custom/CustomGame\'; const game = mountCustomGame(ref.current) in a '
          + 'useEffect on a full-size <div ref={ref} />, and game.dispose() on unmount. Make it the user\'s game by editing the blueprint or the starter; never write a second game beside it.'
        : ''),
  };
}
