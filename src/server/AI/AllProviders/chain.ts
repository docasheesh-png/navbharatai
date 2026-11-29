// Order, race and sequential runner for the rungs ALL_PROVIDERS adds (see config.ts for the owner's decision).
//
//   FREE  user : [spread pick, only with CHAT_SUPPLIER_SPREAD] → existing chain → cheap rungs → expensive (LAST)
//   PAID  user : race(top PAID_RACE_WIDTH expensive) → remaining expensive → existing chain → cheap rungs
//   HEALTH turn: no plan at all — the existing chain runs exactly as before.
//
// Every added rung gets the NavBharatAI identity first in its system prompt, streams through BrandSafeStream,
// is skipped when its family is switched off / unhealthy / over the daily spend guard, and an EMPTY reply is a
// skip, never an answer.

import { noteProviderCall, shouldSkipProvider } from '../ProviderHealth/trafficHealth';
import {
  allProvidersEnabled, allProvidersMaxTokens, expensiveForFreeEnabled, paidRaceEnabled, paidRaceWidth,
  supplierSpreadEnabled, supplierSpreadPercent, type Env,
} from './config';
import { BrandSafeStream, scrubSelfIdentification, withIdentity } from './identity';
import { estimateTokens, holdSpend, settleSpend } from './ledger';
import {
  CHEAP_ORDER, EXPENSIVE_FREE_ORDER, EXPENSIVE_PAID_ORDER, SPREAD_ORDER, freeChainRungsForProfessional, rungsFor, type ExtraRung,
} from './rungs';
import { callRung, RungFailure } from './transport';

export interface ExtraTurn {
  surface: 'chat' | 'professional';
  /** Paid = an existing Pass holder or a free-listed account, read exactly the way the code reads it today. */
  paid: boolean;
  /** Health / medical turn: nothing is added, the existing chain runs unchanged. */
  health: boolean;
  /**
   * Private turn: the user's profile or memory is in the prompt (FreeChainContext.privateTurn for Chat; a
   * memory-on professional for a signed-in user, or recalled memory, for Professional). Only `privateOk` rungs
   * are added — the same exclusion FreeChain already applies to its paid rungs.
   */
  private?: boolean;
  system?: string;
  prompt: string;
  signal?: AbortSignal;
  /** Visible answer text for the user (streaming). Absent ⇒ the caller wants the whole answer at the end. */
  onText?: (text: string) => void;
  /** Stable per-turn value for the spread pick (e.g. uid + conversation). */
  seed?: string;
}

export interface ExtraPlan { race: ExtraRung[]; before: ExtraRung[]; after: ExtraRung[] }

/** An added rung's outcome. `stalled` = visible text already reached the user, then the rung stopped. */
export interface ExtraOutcome {
  ok: boolean;
  reason?: 'stalled';
  content: string;
  /** ADMIN-ONLY ledger label and model. */
  provider: string;
  model: string;
  latencyMs: number;
  usage?: { inputTokens: number; outputTokens: number };
  raced: boolean;
}

function hashPercent(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 100;
}

/** The added rungs for this turn, or null when nothing is added (switch off, health turn). Pure apart from env. */
export function planExtraRungs(turn: Pick<ExtraTurn, 'surface' | 'paid' | 'health' | 'seed' | 'private'>, env: Env = process.env): ExtraPlan | null {
  if (turn.health || !allProvidersEnabled(env)) return null;
  if (turn.private) {
    // Privacy first, for paid and free alike: no race, no expensive or reseller rung — only rungs FreeChain
    // itself lets serve a private turn, after the existing chain.
    const safe = (turn.surface === 'professional' ? freeChainRungsForProfessional(env) : []).filter((r) => r.privateOk === true);
    return { race: [], before: [], after: safe };
  }
  const cheap = rungsFor(CHEAP_ORDER, env);
  const professionalFree = turn.surface === 'professional' ? freeChainRungsForProfessional(env) : [];
  if (turn.paid) {
    const expensive = rungsFor(EXPENSIVE_PAID_ORDER, env);
    const race = paidRaceEnabled(env) && expensive.length >= 2 ? expensive.slice(0, paidRaceWidth(env)) : [];
    return { race, before: expensive.filter((r) => !race.includes(r)), after: [...professionalFree, ...cheap] };
  }
  const expensive = expensiveForFreeEnabled(env) ? rungsFor(EXPENSIVE_FREE_ORDER, env) : [];
  const before: ExtraRung[] = [];
  if (turn.surface === 'chat' && supplierSpreadEnabled(env)) {
    const seed = turn.seed ?? String(Math.random());
    const spread = rungsFor(SPREAD_ORDER, env);
    if (spread.length && hashPercent(`${seed}:spread`) < supplierSpreadPercent(env)) before.push(spread[hashPercent(`${seed}:pick`) % spread.length]);
  }
  return { race: [], before, after: [...professionalFree, ...cheap.filter((r) => !before.some((b) => b.id === r.id)), ...expensive] };
}

/** Output tokens a race loser is assumed to have produced before it was aborted (spend-brake estimate only). */
const RACE_LOSER_OUTPUT_ESTIMATE = 256;

/** Admin-only server log; never a user surface. */
function adminLog(line: string): void { console.log(line); }

function surfaceOf(turn: ExtraTurn): 'chat' | 'professional' { return turn.surface; }

/** Try each rung in order. Null when none answered and nothing was shown (the caller continues its chain). */
export async function runRungsInOrder(rungs: ExtraRung[], turn: ExtraTurn, env: Env = process.env): Promise<ExtraOutcome | null> {
  const system = withIdentity(turn.system);
  const maxTokens = allProvidersMaxTokens(env);
  const inputTokens = estimateTokens(system + turn.prompt);
  for (const rung of rungs) {
    if (turn.signal?.aborted) return null;
    if (shouldSkipProvider(rung.family)) continue;
    const hold = holdSpend(rung, !turn.paid, inputTokens, maxTokens, env);
    if (!hold) { adminLog(`[ALL_PROVIDERS] skip=${rung.id} reason=daily-cap`); continue; }
    const stream = turn.onText ? new BrandSafeStream(turn.onText) : null;
    const ctl = new AbortController();
    const onParent = () => ctl.abort();
    turn.signal?.addEventListener('abort', onParent, { once: true });
    const started = Date.now();
    try {
      const result = await callRung(rung, { system, prompt: turn.prompt, maxTokens, signal: ctl.signal, onDelta: (t) => stream?.push(t) });
      settleSpend(hold, rung, result.usage);
      noteProviderCall({ provider: rung.family, model: rung.model, surface: surfaceOf(turn), ok: true, totalMs: result.latencyMs });
      stream?.end();
      return { ok: true, content: scrubSelfIdentification(result.content), provider: rung.label, model: result.model, latencyMs: result.latencyMs,
        ...(result.usage ? { usage: result.usage } : {}), raced: false };
    } catch (error) {
      const failure = error instanceof RungFailure ? error : null;
      // Refused by policy before dispatch: nothing was spent.
      settleSpend(hold, rung, failure?.kind === 'policy' ? { inputTokens: 0, outputTokens: 0 } : null);
      if (failure?.kind !== 'aborted' && failure?.kind !== 'policy') noteProviderCall({ provider: rung.family, model: rung.model, surface: surfaceOf(turn), ok: false, totalMs: Date.now() - started, error });
      adminLog(`[ALL_PROVIDERS] rung=${rung.id} failed=${failure?.kind ?? 'error'}`);
      if (stream && stream.sent > 0) {
        // Text already reached the user: finish what is held and stop here — switching models mid-answer would
        // splice two answers together.
        stream.end();
        return { ok: false, reason: 'stalled', content: scrubSelfIdentification(failure?.partial ?? ''), provider: rung.label, model: rung.model,
          latencyMs: Date.now() - started, raced: false };
      }
    } finally {
      turn.signal?.removeEventListener('abort', onParent);
    }
  }
  return null;
}

/**
 * PAID-user race: the same request to the top rungs in parallel. The first rung to produce VISIBLE text wins,
 * every other lane is aborted at that moment (AbortController), and only the winner streams. Null when every
 * lane failed before producing text — the caller then continues with the sequential chain.
 */
export async function raceRungs(rungs: ExtraRung[], turn: ExtraTurn, env: Env = process.env): Promise<ExtraOutcome | null> {
  const system = withIdentity(turn.system);
  const maxTokens = allProvidersMaxTokens(env);
  const inputTokens = estimateTokens(system + turn.prompt);
  const lanes = rungs
    .filter((rung) => !shouldSkipProvider(rung.family))
    .map((rung) => ({ rung, ctl: new AbortController(), buffered: '', hold: holdSpend(rung, !turn.paid, inputTokens, maxTokens, env) }))
    .filter((lane) => lane.hold !== null);
  if (lanes.length === 0 || turn.signal?.aborted) {
    for (const lane of lanes) settleSpend(lane.hold!, lane.rung, { inputTokens: 0, outputTokens: 0 });
    return null;
  }
  const started = Date.now();
  type Lane = typeof lanes[number];
  let winner: Lane | null = null;
  let stream: BrandSafeStream | null = null;
  const onParent = () => { for (const lane of lanes) lane.ctl.abort(); };
  turn.signal?.addEventListener('abort', onParent, { once: true });

  const crown = (lane: Lane) => {
    winner = lane;
    for (const other of lanes) if (other !== lane) other.ctl.abort();
    adminLog(`[PAID_RACE] surface=${turn.surface} winner=${lane.rung.label}/${lane.rung.model} lanes=${lanes.map((l) => l.rung.id).join(',')} firstTextMs=${Date.now() - started}`);
    if (turn.onText) { stream = new BrandSafeStream(turn.onText); stream.push(lane.buffered); }
  };

  try {
    return await new Promise<ExtraOutcome | null>((resolve) => {
      let open = lanes.length;
      const laneDone = () => { open -= 1; if (open === 0 && !winner) resolve(null); };
      for (const lane of lanes) {
        callRung(lane.rung, {
          system, prompt: turn.prompt, maxTokens, signal: lane.ctl.signal,
          onDelta: (text) => {
            if (winner === lane) { (stream as BrandSafeStream | null)?.push(text); return; }
            if (winner) return;
            lane.buffered += text;
            if (lane.buffered.trim()) crown(lane);
          },
        }).then((result) => {
          settleSpend(lane.hold!, lane.rung, result.usage);
          noteProviderCall({ provider: lane.rung.family, model: lane.rung.model, surface: turn.surface, ok: true, totalMs: result.latencyMs });
          if (!winner) crown(lane);
          if (winner === lane) {
            (stream as BrandSafeStream | null)?.end();
            resolve({ ok: true, content: scrubSelfIdentification(result.content), provider: lane.rung.label, model: result.model, latencyMs: Date.now() - started,
              ...(result.usage ? { usage: result.usage } : {}), raced: true });
          }
          laneDone();
        }, (error) => {
          const failure = error instanceof RungFailure ? error : null;
          // A loser stopped by the race paid for its input and at most a short opening; settle to that estimate
          // instead of keeping its full worst-case hold, so the daily brake measures real spend more closely.
          const abortedLoser = failure?.kind === 'aborted' && winner !== null && winner !== lane;
          settleSpend(lane.hold!, lane.rung, failure?.kind === 'policy' ? { inputTokens: 0, outputTokens: 0 }
            : abortedLoser ? { inputTokens, outputTokens: Math.min(maxTokens, RACE_LOSER_OUTPUT_ESTIMATE) } : null);
          if (failure?.kind !== 'aborted' && failure?.kind !== 'policy') noteProviderCall({ provider: lane.rung.family, model: lane.rung.model, surface: turn.surface, ok: false, totalMs: Date.now() - started, error });
          if (winner === lane) {
            const s = stream as BrandSafeStream | null;
            if (s && s.sent > 0) {
              s.end();
              resolve({ ok: false, reason: 'stalled', content: scrubSelfIdentification(failure?.partial ?? lane.buffered), provider: lane.rung.label, model: lane.rung.model,
                latencyMs: Date.now() - started, raced: true });
            } else {
              resolve(null); // the winner died before anything was shown: the sequential chain takes over
            }
          }
          laneDone();
        });
      }
    });
  } finally {
    turn.signal?.removeEventListener('abort', onParent);
  }
}

/** Everything that runs BEFORE the existing chain: the paid race, then the rest of the front rungs in order. */
export async function runFront(plan: ExtraPlan, turn: ExtraTurn, env: Env = process.env): Promise<ExtraOutcome | null> {
  if (plan.race.length >= 2) {
    const raced = await raceRungs(plan.race, turn, env);
    if (raced) return raced;
    // Every lane failed before showing text: continue with the sequential chain (the remaining expensive rungs
    // here, then the caller's existing chain and the cheap rungs).
    return plan.before.length ? runRungsInOrder(plan.before, turn, env) : null;
  }
  return plan.before.length ? runRungsInOrder(plan.before, turn, env) : null;
}

/**
 * Holds "busy" notices from the existing chain while the added rungs still have a chance, so a user who gets an
 * answer from an added rung never also sees "AI is busy". `flush` releases them when nothing else answered.
 */
export class NoticeGate {
  private held: string[] = [];
  private visible = false;
  constructor(private readonly onChunk: (text: string, source?: 'notice') => void) {}
  readonly wrap = (text: string, source?: 'notice'): void => {
    if (source === 'notice' && !this.visible) { this.held.push(text); return; }
    if (source !== 'notice' && text) this.visible = true;
    this.onChunk(text, source);
  };
  /** Did any answer text reach the user? */
  get sentAnswer(): boolean { return this.visible; }
  flush(): void { const held = this.held; this.held = []; for (const t of held) this.onChunk(t, 'notice'); }
}
