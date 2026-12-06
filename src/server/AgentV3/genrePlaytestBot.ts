/**
 * 🤖 SCRIPTED GENRE BOTS FOR THE GENRE PLAYTEST (game-maker plan P2, E3 items 3 and 5; owner-approved 2026-12-04).
 *
 * WHY: NavBharatAI's playtest presses the arrows, WASD and a click and compares pictures. That shows a game MOVES, not that
 * it plays its GENRE: a racing game should gain distance, a shooter should hit an enemy, a runner should keep running. The
 * genre registry (P1b) already names a playtest adapter per family; nothing read it (Q-3492).
 *
 * WHAT: for each registry family, ONE scripted bot — a list of input steps counted in LOGIC STEPS (1/60 s each on the
 * playtest clock of P2a, so the same bot plays the same game in a slow or fast browser) — and the assertions a bot's run
 * must meet, read from the read-only state snapshot (window.__nbGame.state(), P2b). `judgeGenreBot` turns two snapshots
 * (before, after) into held / not-held / not-verified. A check that cannot be read is NOT VERIFIED, never failed (the
 * plan's false-failure rule).
 *
 * PURE — no I/O, no browser. Read-only for the build path: nothing calls it yet; the playtest wiring is a later P2 PR.
 */
import { GENRE_REGISTRY, genreRegistryRow, type GenreFamily, type RegistryPlaytestAdapter } from './genreRegistry';

/** One input the bot holds for `steps` logic steps. Keys are KeyboardEvent.code values the kit's input reads. */
export interface BotStep {
  /** Keys held during the step (empty = nothing held). */
  keys: readonly string[];
  /** A mouse/touch look drag in pixels during the step (shooter look), if any. */
  look?: { dx: number; dy: number };
  steps: number;
}

/** The part of window.__nbGame.state() a bot's assertions read. Every field may be missing (older kit) → not verified. */
export interface GameStateSnapshot {
  status?: string | null;
  score?: number | null;
  level?: number | null;
  player?: { x: number; y: number; z: number } | null;
  vehicle?: { x: number; y: number; z: number } | null;
  enemies?: number | null;
  actors?: ReadonlyArray<{ hostile?: boolean; alive?: boolean; health?: number | null }> | null;
  lap?: number | null;
  wave?: number | null;
  ball?: { x: number; y: number; z: number } | null;
}

export type BotCheckId =
  | 'player-moved' | 'vehicle-moved' | 'enemy-hurt-or-down' | 'score-up' | 'still-playing-or-won' | 'lap-counted' | 'wave-advanced';

export interface GenreBot {
  family: GenreFamily;
  adapter: RegistryPlaytestAdapter;
  steps: readonly BotStep[];
  checks: readonly BotCheckId[];
}

const hold = (keys: readonly string[], steps: number, look?: { dx: number; dy: number }): BotStep => (look ? { keys, look, steps } : { keys, steps });

const MOVE_FORWARD = [hold(['KeyW'], 180), hold(['ArrowUp'], 60)];
const DRIVE = [hold(['ArrowUp'], 240), hold(['ArrowUp', 'ArrowLeft'], 60), hold(['ArrowUp'], 120), hold(['ArrowUp', 'ArrowRight'], 60)];
const AIM_AND_FIRE = [hold(['KeyW'], 60), hold(['KeyF'], 30, { dx: 40, dy: 0 }), hold(['KeyW'], 60), hold(['KeyF'], 30, { dx: -40, dy: 0 })];
const FIGHT = [hold(['ArrowRight'], 60), hold(['KeyF'], 10), hold(['KeyJ'], 10), hold(['ArrowRight'], 30), hold(['KeyF'], 10)];
const RUN_LANES = [hold([], 60), hold(['ArrowLeft'], 10), hold(['ArrowRight'], 20), hold(['Space'], 10)];
const SPORTS = [hold(['ArrowUp'], 60), hold(['KeyF'], 10), hold(['ArrowRight'], 60), hold(['KeyF'], 10)];
const WAIT = [hold([], 300)];

type BotPlan = { steps: readonly BotStep[]; checks: readonly BotCheckId[] };

const FAMILY_BOTS: Partial<Record<GenreFamily, BotPlan>> = {
  racing: { steps: DRIVE, checks: ['vehicle-moved', 'still-playing-or-won'] },
  runner: { steps: RUN_LANES, checks: ['still-playing-or-won'] },
  rpg: { steps: MOVE_FORWARD, checks: ['player-moved'] },
  'battle-royale': { steps: AIM_AND_FIRE, checks: ['player-moved'] },
  shooter: { steps: AIM_AND_FIRE, checks: ['enemy-hurt-or-down'] },
  fps: { steps: AIM_AND_FIRE, checks: ['enemy-hurt-or-down'] },
  tps: { steps: AIM_AND_FIRE, checks: ['enemy-hurt-or-down'] },
  fighting: { steps: FIGHT, checks: ['enemy-hurt-or-down'] },
  sports: { steps: SPORTS, checks: ['still-playing-or-won'] },
  'sports-cricket': { steps: SPORTS, checks: ['still-playing-or-won'] },
  'sports-football': { steps: SPORTS, checks: ['still-playing-or-won'] },
  'sports-basketball': { steps: SPORTS, checks: ['still-playing-or-won'] },
  platformer: { steps: [hold(['ArrowRight'], 120), hold(['ArrowRight', 'Space'], 10), hold(['ArrowRight'], 60)], checks: ['player-moved'] },
  horror: { steps: MOVE_FORWARD, checks: ['player-moved'] },
  voxel: { steps: MOVE_FORWARD, checks: ['player-moved'] },
  'hide-seek': { steps: MOVE_FORWARD, checks: ['player-moved'] },
  simulator: { steps: DRIVE, checks: ['still-playing-or-won'] },
};

/** The bot for a family: its own plan, else nothing to drive (board, quiz, idle… are not played with movement keys). */
export function genreBotFor(family: GenreFamily): GenreBot | null {
  const plan = FAMILY_BOTS[family];
  if (!plan) return null;
  return { family, adapter: genreRegistryRow(family).playtestAdapter, steps: plan.steps, checks: plan.checks };
}

/** Every family that has a bot. */
export function familiesWithBots(): GenreFamily[] {
  return GENRE_REGISTRY.map((r) => r.family).filter((f) => !!FAMILY_BOTS[f]);
}

export type BotVerdict = 'held' | 'not-held' | 'not-verified';
export interface BotCheckResult { id: BotCheckId; verdict: BotVerdict; why: string }

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const dist = (a: GameStateSnapshot['player'], b: GameStateSnapshot['player']): number | null =>
  a && b && finite(a.x) && finite(a.y) && finite(a.z) && finite(b.x) && finite(b.y) && finite(b.z) ? Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) : null;

/** Metres a player or vehicle must move for "moved" to hold. */
export const MOVED_METRES = 1;

function hostileHealth(s: GameStateSnapshot): number | null {
  if (!Array.isArray(s.actors)) return null;
  let sum = 0; let any = false;
  for (const a of s.actors) {
    if (a?.hostile !== true) continue;
    if (finite(a.health)) { sum += Math.max(0, a.health); any = true; }
  }
  return any ? sum : null;
}

function check(id: BotCheckId, before: GameStateSnapshot, after: GameStateSnapshot): BotCheckResult {
  const unverified = (why: string): BotCheckResult => ({ id, verdict: 'not-verified', why });
  const result = (ok: boolean, why: string): BotCheckResult => ({ id, verdict: ok ? 'held' : 'not-held', why });
  switch (id) {
    case 'player-moved': {
      const d = dist(before.player, after.player);
      return d === null ? unverified('player position not reported') : result(d >= MOVED_METRES, `player moved ${d.toFixed(1)} m`);
    }
    case 'vehicle-moved': {
      const d = dist(before.vehicle ?? before.player, after.vehicle ?? after.player);
      return d === null ? unverified('vehicle position not reported') : result(d >= MOVED_METRES, `vehicle moved ${d.toFixed(1)} m`);
    }
    case 'enemy-hurt-or-down': {
      const e0 = finite(before.enemies) ? before.enemies : null, e1 = finite(after.enemies) ? after.enemies : null;
      const h0 = hostileHealth(before), h1 = hostileHealth(after);
      if (e0 === null && h0 === null) return unverified('no enemies reported');
      if ((e0 ?? 0) === 0 && (h0 ?? 0) === 0) return unverified('no enemy in the world to hit');
      const down = e0 !== null && e1 !== null && e1 < e0;
      const hurt = h0 !== null && h1 !== null && h1 < h0;
      return result(down || hurt, `enemies ${e0 ?? '?'} → ${e1 ?? '?'}, enemy health ${h0 ?? '?'} → ${h1 ?? '?'}`);
    }
    case 'score-up': {
      if (!finite(before.score) || !finite(after.score)) return unverified('score not reported');
      return result(after.score > before.score, `score ${before.score} → ${after.score}`);
    }
    case 'still-playing-or-won': {
      if (typeof after.status !== 'string') return unverified('status not reported');
      return result(after.status === 'playing' || after.status === 'won', `status ${after.status}`);
    }
    case 'lap-counted': {
      if (!finite(before.lap) || !finite(after.lap)) return unverified('lap not reported by the starter');
      return result(after.lap > before.lap, `lap ${before.lap} → ${after.lap}`);
    }
    case 'wave-advanced': {
      if (!finite(before.wave) || !finite(after.wave)) return unverified('wave not reported by the starter');
      return result(after.wave > before.wave, `wave ${before.wave} → ${after.wave}`);
    }
  }
}

export interface GenreBotJudgement { family: GenreFamily; verdict: BotVerdict; checks: BotCheckResult[] }

/**
 * Judge a bot's run from the snapshots before and after it. Overall: not-held if any check is not-held; else held if any
 * check is held; else not-verified. No bot for the family → not-verified.
 */
export function judgeGenreBot(family: GenreFamily, before: GameStateSnapshot | null | undefined, after: GameStateSnapshot | null | undefined): GenreBotJudgement {
  const bot = genreBotFor(family);
  if (!bot) return { family, verdict: 'not-verified', checks: [] };
  const b = before ?? {}, a = after ?? {};
  const checks = bot.checks.map((id) => check(id, b, a));
  const verdict: BotVerdict = checks.some((c) => c.verdict === 'not-held') ? 'not-held' : checks.some((c) => c.verdict === 'held') ? 'held' : 'not-verified';
  return { family, verdict, checks };
}

// 📱 The per-genre touch layout plan (game-maker plan P6, E10) reads this registry's defaultControls; exported here so it is reachable.
export * from './genreTouchPlan';
