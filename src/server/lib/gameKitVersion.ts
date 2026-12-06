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
  const i = versions.indexOf(sha(content));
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
