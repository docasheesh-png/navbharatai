// 🎮 THE PLAYED-GAME SCOREBOARD, PER GENRE (game-maker plan P0/E4, §8). The planning coverage (gameCoverage.ts) says what the
// platform GIVES the builder; this says whether the finished game was PLAYED and passed, grouped by genre family. It reads a
// game-bench result file that already exists (the weekly bench, or a bench run on demand) — it never builds anything and
// never spends a token. With no result file it says "not measured", never a made-up number. PURE.
import { buildGenreSpec } from './genreRegistry';
import type { BenchResultFile } from './reliability/benchHarness';

export interface BenchPromptRef { id: string; prompt: string }

export type PlayedVerdict = 'played-pass' | 'not-passed' | 'not-played' | 'not-measured';

export interface PlayedRun {
  id: string;
  family: string;
  verdict: Exclude<PlayedVerdict, 'not-measured'>;
  cls: string;
}

export interface PlayedGenreRow {
  family: string;
  runs: number;
  playedPass: number;
  notPassed: number;
  notPlayed: number;
  /** played-pass / runs, 0..1. */
  passRate: number;
}

export interface PlayedScoreboard {
  measured: boolean;
  rows: PlayedGenreRow[];
  runs: number;
  playedPass: number;
  /** Runs with a game reading whose prompt id is not in the fixture: counted under family 'unknown'. */
  unmatched: number;
}

/** §8: a build is PASS only if it built, the playtest RAN, and the playtest passed with no game-reason failure. PURE. */
export function playedVerdictOf(run: BenchResultFile['runs'][number]): Exclude<PlayedVerdict, 'not-measured'> {
  const g = run.game;
  if (!g || g.signals.playtest === 'not-run' || g.signals.playtest === null || g.cls === 'not-played') return 'not-played';
  return g.cls === 'ok' && g.signals.playtest === 'passed' && !g.signals.gateBlocked ? 'played-pass' : 'not-passed';
}

function familyOf(prompt: string | undefined): string {
  if (!prompt) return 'unknown';
  try { return buildGenreSpec(prompt).family; } catch { return 'unknown'; }
}

/** Group the bench runs by genre family. `result` null = no bench result: not measured. PURE. */
export function playedScoreboard(result: BenchResultFile | null | undefined, prompts: readonly BenchPromptRef[]): PlayedScoreboard {
  if (!result || !Array.isArray(result.runs) || result.runs.length === 0) {
    return { measured: false, rows: [], runs: 0, playedPass: 0, unmatched: 0 };
  }
  const byId = new Map(prompts.map((p) => [p.id, p.prompt]));
  const rows = new Map<string, PlayedGenreRow>();
  let unmatched = 0;
  let playedPass = 0;
  for (const run of result.runs) {
    const prompt = byId.get(run.id);
    // A run with no game reading at all (a transport failure) was not played either.
    const verdict = playedVerdictOf(run);
    if (prompt === undefined && run.game) unmatched++;
    const family = familyOf(prompt);
    const row = rows.get(family) ?? { family, runs: 0, playedPass: 0, notPassed: 0, notPlayed: 0, passRate: 0 };
    row.runs++;
    if (verdict === 'played-pass') { row.playedPass++; playedPass++; }
    else if (verdict === 'not-played') row.notPlayed++;
    else row.notPassed++;
    rows.set(family, row);
  }
  const list = [...rows.values()].sort((a, b) => a.family.localeCompare(b.family));
  for (const r of list) r.passRate = r.runs ? r.playedPass / r.runs : 0;
  return { measured: true, rows: list, runs: result.runs.length, playedPass, unmatched };
}

const pct = (x: number) => `${Math.round(x * 100)} %`;

/** The played scoreboard as a short report. PURE. */
export function playedScoreboardText(board: PlayedScoreboard): string {
  if (!board.measured) {
    return 'Played pass rate: not measured (no game-bench result file). The weekly bench needs the owner\'s two secrets; until then nothing is claimed.';
  }
  const lines = [`Played pass rate: ${board.playedPass} of ${board.runs} bench builds played and passed (${pct(board.runs ? board.playedPass / board.runs : 0)}).`];
  lines.push('genre              runs  played-pass  not-passed  not-played  pass rate');
  for (const r of board.rows) {
    lines.push(`${r.family.padEnd(18)} ${String(r.runs).padStart(4)}  ${String(r.playedPass).padStart(11)}  ${String(r.notPassed).padStart(10)}  ${String(r.notPlayed).padStart(10)}  ${pct(r.passRate).padStart(9)}`);
  }
  if (board.unmatched) lines.push(`${board.unmatched} run(s) had a prompt id not in the fixture: counted as unknown.`);
  return lines.join('\n');
}
