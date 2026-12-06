/**
 * 🧬 THE KIT'S VERSION, PER FILE (game-maker plan P6, E7 — RC-7: existing projects fall behind the kit).
 *
 * src/server/lib/gameKitHistory.ts already keeps, for every kit path, the sha256 of every version a recipe ever wrote
 * (oldest first, the current kit last). This module reads that list as a VERSION NUMBER: version 1 is the first shipped
 * version, the last entry is the current kit. From a project's files it says, for each kit file the project holds:
 *   • current    — exactly the current kit version;
 *   • older-kit  — exactly an older version the kit wrote (nobody edited it), with how many versions behind it is;
 *   • edited     — bytes no recipe ever wrote (somebody changed it; never overwritten);
 * and lists the kit files a NEWER version added that this project does not have.
 *
 * PURE and read-only: it writes nothing and changes no refresh decision. It gives later steps (a version stamp written into
 * the project, a per-module upgrade) one shared answer to "which kit version is this game on?".
 */
import { createHash } from 'node:crypto';
import { GAME_KIT_HISTORY } from './gameKitHistory';
import { isNotFoundError } from '../AgentV3/fsErrors';

export type KitVersionHistory = Readonly<Record<string, readonly string[]>>;

export type KitFileVersionState = 'current' | 'older-kit' | 'edited';

export interface KitFileVersion {
  path: string;
  state: KitFileVersionState;
  /** 1-based version in the kit history; null when the file was edited (no known version). */
  version: number | null;
  /** How many versions the kit has written for this path. */
  latest: number;
  /** latest − version for an older kit file; 0 when current; null when edited. */
  behind: number | null;
}

export interface KitVersionReport {
  /** A short id of the CURRENT kit (all paths and their latest hashes), the same for every project on this release. */
  kitId: string;
  files: KitFileVersion[];
  /** Kit paths the kit ships that this project does not hold. */
  absent: string[];
  /** The oldest known version any held, unedited kit file is on; null when no held kit file is a known version. */
  oldestVersionHeld: number | null;
  counts: { current: number; olderKit: number; edited: number };
}

const sha = (s: string): string => createHash('sha256').update(s, 'utf8').digest('hex');

/** A short, stable id of the current kit: the first 12 hex of the hash over "path\0latestHash" lines, sorted. PURE. */
export function currentKitId(history: KitVersionHistory = GAME_KIT_HISTORY): string {
  const lines = Object.keys(history).sort().map((p) => {
    const v = history[p];
    return `${p}\0${v[v.length - 1] ?? ''}`;
  });
  return sha(lines.join('\n')).slice(0, 12);
}

/** Which kit version one file is, from its content. PURE. */
export function kitFileVersion(path: string, content: string, history: KitVersionHistory = GAME_KIT_HISTORY): KitFileVersion | null {
  const versions = history[path];
  if (!versions || versions.length === 0) return null;
  // The newest occurrence: a version that shipped again later is the later one.
  const i = versions.lastIndexOf(sha(content));
  const latest = versions.length;
  if (i < 0) return { path, state: 'edited', version: null, latest, behind: null };
  const version = i + 1;
  return { path, state: version === latest ? 'current' : 'older-kit', version, latest, behind: latest - version };
}

/**
 * The kit version of every kit file a project holds. `projectFiles` maps path → content (null: present but unreadable,
 * left out of the report). PURE.
 */
export function kitVersionReport(
  projectFiles: Readonly<Record<string, string | null | undefined>>,
  history: KitVersionHistory = GAME_KIT_HISTORY,
): KitVersionReport {
  const files: KitFileVersion[] = [];
  const absent: string[] = [];
  for (const path of Object.keys(history).sort()) {
    if (!(path in projectFiles)) { absent.push(path); continue; }
    const content = projectFiles[path];
    if (typeof content !== 'string') continue;
    const v = kitFileVersion(path, content, history);
    if (v) files.push(v);
  }
  const known = files.filter((f) => f.version !== null).map((f) => f.version as number);
  return {
    kitId: currentKitId(history),
    files,
    absent,
    oldestVersionHeld: known.length ? Math.min(...known) : null,
    counts: {
      current: files.filter((f) => f.state === 'current').length,
      olderKit: files.filter((f) => f.state === 'older-kit').length,
      edited: files.filter((f) => f.state === 'edited').length,
    },
  };
}

/**
 * 🧬 STEP 2 — A VERSION STAMP IN THE PROJECT (game-maker plan P6, E7). One small JSON file, `src/game/nb-kit-version.json`,
 * records which kit version each kit file in the project is, so a later turn (or a per-module upgrade) can read it without
 * re-reading the kit history's meaning. The stamp is NOT a kit file and is never imported by the game, so it cannot change
 * how a game plays or compiles. It is written unless AGENTV3_KIT_VERSION_STAMP=off (default on), and only when its
 * content would change. Writing the stamp never touches any other file.
 */
export const KIT_VERSION_STAMP_PATH = 'src/game/nb-kit-version.json';

/** Default ON (owner rule t420u: game-maker switches on, =off kills). Only the exact word "off" switches the stamp off. PURE (reads env). */
export function kitVersionStampEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return String(env.AGENTV3_KIT_VERSION_STAMP ?? '').trim().toLowerCase() !== 'off';
}

export interface KitVersionStamp {
  format: 1;
  /** The current kit's id when the stamp was written. */
  kitId: string;
  /** Kit files the project holds: path → its state and version. */
  files: Record<string, { state: KitFileVersionState; version: number | null; latest: number }>;
}

/** The stamp's content for a report. Stable: sorted keys, 2-space indent, trailing newline. PURE. */
export function kitVersionStampContent(report: KitVersionReport): string {
  const files: KitVersionStamp['files'] = {};
  for (const f of [...report.files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    files[f.path] = { state: f.state, version: f.version, latest: f.latest };
  }
  const stamp: KitVersionStamp = { format: 1, kitId: report.kitId, files };
  return `${JSON.stringify(stamp, null, 2)}\n`;
}

/**
 * What to write for the stamp, or null when nothing should be written: the flag is off, the project holds no kit file at
 * all (not a kit game), the existing stamp already says the same, or the existing stamp cannot be read (left as it is).
 * `existingStamp`: the stamp file's content, null when absent, undefined when present but unreadable. PURE.
 */
export function planKitVersionStamp(
  projectFiles: Readonly<Record<string, string | null | undefined>>,
  existingStamp: string | null | undefined,
  enabled: boolean = kitVersionStampEnabled(),
  history: KitVersionHistory = GAME_KIT_HISTORY,
): { path: string; content: string } | null {
  if (!enabled) return null;
  if (existingStamp === undefined) return null;
  const report = kitVersionReport(projectFiles, history);
  if (report.files.length === 0) return null;
  const content = kitVersionStampContent(report);
  if (existingStamp === content) return null;
  return { path: KIT_VERSION_STAMP_PATH, content };
}

export interface KitStampPorts {
  read: (path: string) => Promise<string | null>;
  write: (path: string, content: string) => Promise<void>;
}

/**
 * Write the version stamp when the flag is on and it would change. Reads the stamp itself from the project (never a saved
 * copy), so a stamp changed elsewhere is not overwritten unseen: a read that FAILS means "leave it". Never writes any other
 * path, never throws. Returns what happened, for diagnostics. 
 */
export async function syncKitVersionStamp(
  projectFiles: Readonly<Record<string, string | null | undefined>>,
  ports: KitStampPorts,
  enabled: boolean = kitVersionStampEnabled(),
  history: KitVersionHistory = GAME_KIT_HISTORY,
): Promise<'off' | 'no-kit' | 'unchanged' | 'unreadable' | 'written' | 'write-failed'> {
  if (!enabled) return 'off';
  let existing: string | null | undefined;
  try {
    existing = await ports.read(KIT_VERSION_STAMP_PATH);
  } catch (err) {
    // Not found = absent; any other failure = unreadable, left as it is.
    if (isNotFoundError(err)) existing = null; else return 'unreadable';
  }
  const plan = planKitVersionStamp(projectFiles, existing, true, history);
  if (!plan) {
    if (existing === undefined) return 'unreadable';
    return kitVersionReport(projectFiles, history).files.length === 0 ? 'no-kit' : 'unchanged';
  }
  try {
    await ports.write(plan.path, plan.content);
    return 'written';
  } catch {
    return 'write-failed';
  }
}
