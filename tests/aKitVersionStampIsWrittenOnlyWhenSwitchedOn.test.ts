/**
 * 🧬 Game-maker plan P6 (E7, step 2): a version stamp `.navbharatai/kit-version.json` records which kit version each kit file
 * in a project is. Behind a flag, default ON (kill switch =off). Migration safety: the plan writes ONLY the stamp path, never a game file;
 * an existing game without a stamp gets one only when switched on; an unreadable stamp is left as it is.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import {
  KIT_VERSION_STAMP_PATH, kitVersionReport, kitVersionStampContent, kitVersionStampEnabled, planKitVersionStamp, syncKitVersionStamp,
} from '../src/server/lib/gameKitVersion';

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const HISTORY = {
  'src/game/a.ts': [sha('a1'), sha('a2'), sha('a3')],
  'src/game/b.ts': [sha('b1')],
};

describe('the flag', () => {
  it('is on by default; only "off" switches it off', () => {
    expect(kitVersionStampEnabled({})).toBe(true);
    expect(kitVersionStampEnabled({ AGENTV3_KIT_VERSION_STAMP: 'off' })).toBe(false);
    expect(kitVersionStampEnabled({ AGENTV3_KIT_VERSION_STAMP: ' OFF ' })).toBe(false);
    expect(kitVersionStampEnabled({ AGENTV3_KIT_VERSION_STAMP: 'on' })).toBe(true);
  });
});

describe('the stamp plan (migration safety)', () => {
  const project = { 'src/game/a.ts': 'a2', 'src/game/b.ts': 'my edit', 'src/App.tsx': 'app' };

  it('flag off: nothing is written, even for an old game with no stamp', () => {
    expect(planKitVersionStamp(project, null, false, HISTORY)).toBeNull();
  });

  it('flag on: an old game with no stamp gets ONE new file, the stamp, and nothing else', () => {
    const plan = planKitVersionStamp(project, null, true, HISTORY);
    expect(plan?.path).toBe(KIT_VERSION_STAMP_PATH);
    expect(KIT_VERSION_STAMP_PATH === 'src/game/nb-kit-version.json').toBe(true);
    const stamp = JSON.parse(plan!.content);
    expect(stamp.format).toBe(1);
    expect(stamp.files).toEqual({
      'src/game/a.ts': { state: 'older-kit', version: 2, latest: 3 },
      'src/game/b.ts': { state: 'edited', version: null, latest: 1 },
    });
  });

  it('planning does not change the project files it reads', () => {
    const copy = JSON.stringify(project);
    planKitVersionStamp(project, null, true, HISTORY);
    expect(JSON.stringify(project)).toBe(copy);
  });

  it('a stamp that already says the same is not rewritten', () => {
    const same = kitVersionStampContent(kitVersionReport(project, HISTORY));
    expect(planKitVersionStamp(project, same, true, HISTORY)).toBeNull();
  });

  it('a stamp that is out of date is replaced by the new one', () => {
    const plan = planKitVersionStamp({ ...project, 'src/game/a.ts': 'a3' }, kitVersionStampContent(kitVersionReport(project, HISTORY)), true, HISTORY);
    expect(JSON.parse(plan!.content).files['src/game/a.ts']).toEqual({ state: 'current', version: 3, latest: 3 });
  });

  it('a stamp that could not be read is left as it is', () => {
    expect(planKitVersionStamp(project, undefined, true, HISTORY)).toBeNull();
  });

  it('a project with no kit file (not a kit game) gets no stamp', () => {
    expect(planKitVersionStamp({ 'src/App.tsx': 'app' }, null, true, HISTORY)).toBeNull();
  });
});

describe('syncing the stamp through ports (migration safety)', () => {
  const project = { 'src/game/a.ts': 'a2', 'src/App.tsx': 'app' };
  const ports = (stamp: string | null | Error) => {
    const writes: Array<[string, string]> = [];
    return {
      writes,
      read: async () => { if (stamp instanceof Error) throw stamp; return stamp; },
      write: async (p: string, c: string) => { writes.push([p, c]); },
    };
  };

  it('flag off: no read needed, nothing written', async () => {
    const p = ports(null);
    expect(await syncKitVersionStamp(project, p, false, HISTORY)).toBe('off');
    expect(p.writes).toEqual([]);
  });

  it('an old game with no stamp gets only the stamp file', async () => {
    const p = ports(null);
    expect(await syncKitVersionStamp(project, p, true, HISTORY)).toBe('written');
    expect(p.writes.map(([path]) => path)).toEqual([KIT_VERSION_STAMP_PATH]);
  });

  it('a not-found read counts as no stamp', async () => {
    const p = ports(new Error('ENOENT: no such file'));
    expect(await syncKitVersionStamp(project, p, true, HISTORY)).toBe('written');
  });

  it('a stamp that cannot be read (other error) is left as it is', async () => {
    const p = ports(new Error('sandbox timeout'));
    expect(await syncKitVersionStamp(project, p, true, HISTORY)).toBe('unreadable');
    expect(p.writes).toEqual([]);
  });

  it('a write that fails changes nothing and does not throw', async () => {
    const p = ports(null);
    p.write = async () => { throw new Error('refused'); };
    expect(await syncKitVersionStamp(project, p, true, HISTORY)).toBe('write-failed');
  });

  it('a project with no kit file gets nothing', async () => {
    const p = ports(null);
    expect(await syncKitVersionStamp({ 'src/App.tsx': 'app' }, p, true, HISTORY)).toBe('no-kit');
    expect(p.writes).toEqual([]);
  });

  it('with the default flag, an existing game gets only the stamp; its own files are untouched', async () => {
    const before = JSON.stringify(project);
    const p = ports(null);
    expect(await syncKitVersionStamp(project, p, kitVersionStampEnabled({}), HISTORY)).toBe('written');
    expect(p.writes.map(([path]) => path)).toEqual([KIT_VERSION_STAMP_PATH]);
    expect(JSON.stringify(project)).toBe(before);
  });
});
