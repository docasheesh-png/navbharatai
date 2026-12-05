/**
 * 🔧 ONE BOUNDED IN-BUILD REPAIR FOR MEASURED GAME DEFECTS (game-maker plan P4, E6).
 *
 * THE GAP (RC-6). The playtest MEASURES defects — the controls are ignored, a phone's touch changes nothing, pressing start
 * shows no game, the camera faces the vehicle, the car never moves, Play again does not restart — and the genre bot checks
 * the genre's own rules. Until now those findings only reached the NEXT game turn's builder: the user got the broken game,
 * and the fix waited for a turn they might never take. The old automatic repair is suspended (docs/security/
 * game-auto-repair-suspension.md) because its way back was a text map. This repair uses the placeholder repair's way back:
 * a byte-exact tar backup with a sha256 manifest (gameWorkspaceBackup.ts), file tools only, a replay, and keep only when
 * the replay is strictly better.
 *
 * THE SCOPE — a short allow-list of MEASURED defects (REPAIRABLE_DEFECTS) and the genre bot's checks that did NOT hold.
 * Every other defect (blank, runtime error, missing layer, silent, too heavy …) stays next-turn.
 *
 * THE RULE is the placeholder repair's, step for step (backup → one file-tools pass inside a time and token cap → replay
 * → keep only if strictly better → otherwise every byte put back and verified). Kill switch:
 * AGENTV3_GAME_DEFECT_REPAIR=off — DEFAULT ON (owner decision 2026-12-05). PURE except the env read.
 */
import type { GameDefect, GameDefectCode, GenreBotRun } from './gamePlaytest';
import { judgeGenreBot, type GenreBot } from './genrePlaytestBot';
import { isOutsideBackup, type BackupResult, type RestoreResult } from './gameWorkspaceBackup';
import { PLATFORM_CHECKS_THE_FIX } from './repairScope';
import { passAbort } from './buildAbortCause';

export const GAME_DEFECT_REPAIR_CODE = 'GAME_DEFECT_REPAIR';

/** The measured defects this repair may take on. */
export const REPAIRABLE_DEFECTS: ReadonlySet<GameDefectCode> = new Set<GameDefectCode>([
  'GAME_DEFECT_INPUT_IGNORED', 'GAME_DEFECT_NO_TOUCH', 'GAME_DEFECT_START_STUCK',
  'GAME_DEFECT_CAMERA_WRONG', 'GAME_DEFECT_VEHICLE_STALLED', 'GAME_DEFECT_RESTART_BROKEN',
]);

/** What to tell the repair pass about each allowed defect. */
const DEFECT_FIX: Partial<Record<GameDefectCode, string>> = {
  GAME_DEFECT_INPUT_IGNORED: 'make the keyboard / pointer input reach the gameplay: bind the controls to the runtime input (src/game/core/input.ts) and read them inside the fixed-step update.',
  GAME_DEFECT_NO_TOUCH: 'add on-screen touch controls (or touch / swipe handling that is not passive) that press the same actions as the keys, so a phone can play.',
  GAME_DEFECT_START_STUCK: 'make the start control actually start a round: the button must call the game\'s start and show the game surface.',
  GAME_DEFECT_CAMERA_WRONG: 'put the camera behind the vehicle looking the way it drives, outside the vehicle, and make left steer left on screen.',
  GAME_DEFECT_VEHICLE_STALLED: 'make the accelerator move the vehicle forward (check the physics body, the drive force and that input reaches it).',
  GAME_DEFECT_RESTART_BROKEN: 'show a big Play again control when the round ends and make it reset the round and start playing again.',
};

/** One thing to fix, as the pass is told it. */
export interface DefectTarget { kind: string; evidence: string; fix: string }

/** ON by default (owner decision 2026-12-05: turn every game-maker switch on); `AGENTV3_GAME_DEFECT_REPAIR=off` is the kill switch. */
export function defectRepairEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_GAME_DEFECT_REPAIR ?? '').trim().toLowerCase() !== 'off';
}

/** The genre bot's checks that did NOT hold ("not-verified" is never a failure). PURE. */
export function genreBotFailures(run: GenreBotRun | null | undefined): DefectTarget[] {
  if (!run || run.ran !== true) return [];
  try {
    const family = String(run.family ?? 'unknown') as GenreBot['family'];
    const judged = judgeGenreBot(family, (run.before ?? null) as never, (run.after ?? null) as never);
    return judged.checks
      .filter((c) => c.verdict === 'not-held')
      .map((c) => ({ kind: 'GENRE_' + c.id.toUpperCase().replace(/-/g, '_'), evidence: `genre playtest bot (${family}): ${c.id} does not work — ${c.why}`, fix: `make the ${family} game pass its own check "${c.id}" by fixing the game's rules at their root.` }));
  } catch { return []; }
}

/** The targets of the repair: allowed measured defects plus genre bot failures, each once. PURE. */
export function defectRepairTargets(defects: readonly GameDefect[] | null | undefined, genreBot?: GenreBotRun | null): DefectTarget[] {
  const out: DefectTarget[] = [];
  const seen = new Set<string>();
  for (const d of Array.isArray(defects) ? defects : []) {
    const code = d?.code as GameDefectCode;
    if (!d || !REPAIRABLE_DEFECTS.has(code) || seen.has(code)) continue;
    seen.add(code);
    out.push({ kind: code, evidence: String(d.evidence ?? ''), fix: DEFECT_FIX[code] ?? 'fix it at its root in the game\'s own source.' });
  }
  for (const g of genreBotFailures(genreBot)) {
    if (seen.has(g.kind)) continue;
    seen.add(g.kind);
    out.push(g);
  }
  return out;
}

export function defectRepairPrompt(userPrompt: string, targets: readonly DefectTarget[]): string {
  return [
    'NavBharatAI PLAYED this game in a real browser and MEASURED these defects. Fix ONLY these, at their root, by changing',
    'the game\'s own source files. You have file tools only (read, write, edit, search) — no shell, no installer.',
    'Never delete a feature to hide a defect, and keep everything that already works.',
    PLATFORM_CHECKS_THE_FIX,
    '',
    `The user's request: ${String(userPrompt ?? '').slice(0, 1200)}`,
    '',
    ...targets.slice(0, 6).map((t, i) => `${i + 1}. ${t.kind}: ${t.evidence}. Fix: ${t.fix}`),
  ].join('\n');
}

/** What a play measured, for the keep-or-undo judgement. */
export interface DefectMeasure {
  /** The repair targets found in this play (allowed defects + genre bot failures), by kind. */
  targets: readonly string[];
  /** Every measured defect of this play, by code. */
  defects: readonly string[];
  score: number | null;
  /** Named features the game's code no longer has — a repair may never remove one. */
  scopeMissing?: readonly string[];
  /** The playtest's own answer: was the game played (not "could not look")? */
  played: boolean;
  /** Placeholder stand-ins of this play, by kind. */
  placeholders?: readonly string[];
}

/** Strictly better: fewer targets, no new measured defect, no new stand-in, no named feature lost, score not lower, played. PURE. */
export function defectReplayBetter(before: DefectMeasure, after: DefectMeasure | null): { better: boolean; reason: string } {
  if (!after || !after.played) return { better: false, reason: 'the game could not be played again after the repair' };
  const hadDefects = new Set(before.defects);
  const newDefect = after.defects.find((d) => !hadDefects.has(d));
  if (newDefect) return { better: false, reason: `the repair brought a new defect (${newDefect})` };
  const newPlaceholder = (after.placeholders ?? []).find((p) => !(before.placeholders ?? []).includes(p));
  if (newPlaceholder) return { better: false, reason: `the repair brought a new stand-in (${newPlaceholder})` };
  const lostFeature = (after.scopeMissing ?? []).find((f) => !(before.scopeMissing ?? []).includes(f));
  if (lostFeature) return { better: false, reason: `the repair removed a feature the user asked for (${lostFeature})` };
  if (before.score !== null && (after.score === null || after.score < before.score)) {
    return { better: false, reason: `the playtest score went down (${before.score} → ${after.score ?? 'none'})` };
  }
  const hadTargets = new Set(before.targets);
  const newTarget = after.targets.find((t) => !hadTargets.has(t));
  if (newTarget) return { better: false, reason: `the repair brought a new genre failure (${newTarget})` };
  if (after.targets.length >= before.targets.length) {
    return { better: false, reason: `the measured defects did not go down (${before.targets.length} → ${after.targets.length})` };
  }
  return { better: true, reason: `measured defects ${before.targets.length} → ${after.targets.length}, score ${before.score ?? 'none'} → ${after.score ?? 'none'}` };
}

export interface DefectRepairIO<R> {
  backup: () => Promise<BackupResult>;
  repair: (prompt: string, ctl: { signal: AbortSignal; stop: () => void }) => Promise<boolean>;
  touched: () => string[];
  replay: () => Promise<{ measure: DefectMeasure; result: R } | null>;
  restore: () => Promise<RestoreResult>;
  cleanup: () => Promise<void>;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

export interface DefectRepairOutcome<R> {
  attempted: boolean;
  kept: boolean;
  state: 'kept' | 'undone' | 'no-change' | 'skipped' | 'restore-unverified';
  reason: string;
  kinds: string[];
  before: number;
  after: number | null;
  touched: string[];
  timedOut: boolean;
  tokenCapped: boolean;
  repairMs: number;
  result?: R;
}

/**
 * The bounded protocol, the same as the placeholder repair's: complete backup or no repair; one file-tools pass inside
 * the time cap; replay; keep only if strictly better, otherwise restore every byte and verify.
 */
export async function runDefectRepair<R>(
  input: {
    targets: readonly DefectTarget[]; before: DefectMeasure; userPrompt: string; repairMs: number; buildSignal: AbortSignal;
    tokenCapped: () => boolean; enabled?: boolean; settleMs?: number;
  /** Build time already taken on these lines when the pass began (the phase's clock), so the pass is judged on its own time. */
  headroomSpent?: () => number;
  },
  io: DefectRepairIO<R>,
): Promise<DefectRepairOutcome<R>> {
  const kinds = [...new Set(input.targets.map((t) => t.kind))];
  const base = { kinds, before: input.targets.length, after: null as number | null, touched: [] as string[], timedOut: false, tokenCapped: false, repairMs: input.repairMs };
  const skipped = (reason: string): DefectRepairOutcome<R> => ({ ...base, attempted: false, kept: false, state: 'skipped', reason });
  if (input.enabled === false) return skipped('switched off (AGENTV3_GAME_DEFECT_REPAIR=off)');
  if (!input.targets.length) return skipped('no measured defect on the repair allow-list');
  if (input.repairMs <= 0) return skipped('not enough build time left for a repair, its replay and a way back');
  if (input.buildSignal.aborted) return skipped('the build was stopped');
  let backup: BackupResult;
  try { backup = await io.backup(); } catch (e) { backup = { ok: false, reason: `the backup threw (${String((e as Error)?.message ?? e).slice(0, 120)})` }; }
  if (!backup.ok) return skipped(`no complete backup of the project could be taken: ${backup.reason}`);

  const setTimer = io.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = io.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const abort = passAbort(input.buildSignal);
  let finished = false;
  let timedOut = false;
  const clockPoll: unknown[] = [];
  try {
    const run = io.repair(defectRepairPrompt(input.userPrompt, input.targets), { signal: abort.signal, stop: () => abort.abort('repair-budget') });
    let handle: unknown;
    const spent = input.headroomSpent;
    let base = 0;
    try { base = spent ? spent() : 0; } catch { base = 0; }
    // The pass is also judged on the build's own clock (read every second), so the timer is only the backstop: the pass
    // must end at the earlier of the two.
    const buildClock = new Promise<'timeout'>((res) => {
      if (!spent) return;
      const tick = (): void => {
        let used = 0;
        try { used = spent(); } catch { return; }
        if (used - base >= input.repairMs) res('timeout');
      };
      clockPoll.push(setInterval(tick, 1000));
    });
    const outcome = await Promise.race([
      run.then((ok) => (ok ? 'ok' : 'not-finished'), () => 'not-finished' as const),
      buildClock,
      new Promise<'timeout'>((res) => { handle = setTimer(() => res('timeout'), input.repairMs); }),
    ]);
    if (handle !== undefined) clearTimer(handle);
    if (outcome === 'timeout') {
      timedOut = true;
      abort.abort('repair-budget');
      await Promise.race([run.catch(() => undefined), new Promise((res) => setTimer(() => res(undefined), input.settleMs ?? 15_000))]);
    } else {
      finished = outcome === 'ok' && !abort.signal.aborted;
    }
  } finally {
    for (const h of clockPoll) clearInterval(h as ReturnType<typeof setInterval>);
    abort.dispose();
    abort.abort('repair-budget');
  }
  const tokenCapped = input.tokenCapped();
  const touched = [...new Set(io.touched())];
  const done = { ...base, touched, timedOut, tokenCapped };

  const undo = async (reason: string, after: number | null, outside: string[] = []): Promise<DefectRepairOutcome<R>> => {
    let restored: RestoreResult;
    try { restored = await io.restore(); } catch (e) { restored = { ok: false, verified: false, reason: `the restore threw (${String((e as Error)?.message ?? e).slice(0, 120)})` }; }
    if (!restored.ok) {
      return { ...done, after, attempted: true, kept: false, state: 'restore-unverified', reason: `${reason}; putting the files back could not be verified: ${restored.reason}` };
    }
    if (outside.length) {
      return { ...done, after, attempted: true, kept: false, state: 'restore-unverified', reason: `${reason}; the rest was put back and verified, but those paths are outside the backup and cannot be put back exactly` };
    }
    await io.cleanup().catch(() => undefined);
    return { ...done, after, attempted: true, kept: false, state: 'undone', reason };
  };

  const outside = touched.filter(isOutsideBackup);
  if (outside.length) return undo(`the repair wrote where the backup does not reach (${outside.slice(0, 3).join(', ')})`, null, outside);
  if (!finished) {
    return undo(timedOut ? 'the repair did not finish within its time cap' : tokenCapped ? 'the repair reached its token cap' : input.buildSignal.aborted ? 'the build was stopped during the repair' : 'the repair pass did not finish', null);
  }
  if (touched.length === 0) {
    await io.cleanup().catch(() => undefined);
    return { ...done, attempted: true, kept: false, state: 'no-change', reason: 'the repair finished without changing a file' };
  }
  let replay: Awaited<ReturnType<typeof io.replay>> = null;
  try { replay = input.buildSignal.aborted ? null : await io.replay(); } catch { replay = null; }
  const verdict = defectReplayBetter(input.before, replay?.measure ?? null);
  const after = replay ? replay.measure.targets.length : null;
  if (!verdict.better || !replay) return undo(verdict.reason, after);
  await io.cleanup().catch(() => undefined);
  return { ...done, after, attempted: true, kept: true, state: 'kept', reason: verdict.reason, result: replay.result };
}

/** The build report line (admin). Never a gate, never a charge. PURE. */
export function defectRepairRecord(o: DefectRepairOutcome<unknown>): { code: string; severity: 'info' | 'warning'; autoResolved: boolean; message: string } {
  const what = o.kinds.join(' + ') || 'measured defects';
  const files = o.touched.length ? ` Files the repair wrote: ${o.touched.slice(0, 8).join(', ')}${o.touched.length > 8 ? ', …' : ''}.` : '';
  const head = `In-build measured-defect repair`;
  switch (o.state) {
    case 'skipped':
      return { code: GAME_DEFECT_REPAIR_CODE, severity: 'info', autoResolved: true, message: `${head} not tried (${what}): ${o.reason}.` };
    case 'kept':
      return { code: GAME_DEFECT_REPAIR_CODE, severity: 'info', autoResolved: true, message: `${head} tried and KEPT (${what}): ${o.reason}.${files} Repair cost absorbed by the platform.` };
    case 'no-change':
      return { code: GAME_DEFECT_REPAIR_CODE, severity: 'info', autoResolved: true, message: `${head} tried (${what}) and changed nothing.` };
    case 'undone':
      return { code: GAME_DEFECT_REPAIR_CODE, severity: 'info', autoResolved: true, message: `${head} tried and DISCARDED (${what}): ${o.reason}. Every file was put back from the byte-exact backup.` };
    default:
      return { code: GAME_DEFECT_REPAIR_CODE, severity: 'warning', autoResolved: false, message: `${head} tried and DISCARDED (${what}): ${o.reason}. The backup of the game before the repair is kept for recovery.` };
  }
}
