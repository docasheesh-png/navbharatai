/**
 * A BUILD THAT MAY BE LOST CARRIES ITS SERVER'S MEMORY (failedbr #2521–#2530, Q-3354, 2026-11-25).
 * Seven "server lost" builds in one evening; no report said how much memory the instance used. The build's tick now records
 * it once per band crossed (serverMemoryPulse.ts) — so the next loss shows how close the server was to its limit.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { noteServerMemory, SERVER_MEMORY_CODE } from '../src/server/AgentV3/buildPhases/serverMemoryPulse';

const MiB = 1024 * 1024;
const at = (rssMb: number, limitMb: number | null) => () => ({ memoryRssBytes: rssMb * MiB, memoryLimitBytes: limitMb ? limitMb * MiB : null, memoryPercent: limitMb ? Math.round((rssMb / limitMb) * 1000) / 10 : null, inFlightRequests: 3 });

describe('the memory pulse', () => {
  it('records once per higher band, never a line per tick, and warns near the limit', () => {
    const rec: any[] = []; const st = { band: 0 };
    const ports = (s: ReturnType<typeof at>) => ({ record: (i: any) => rec.push(i), snapshot: s, container: () => null });
    expect(noteServerMemory(st, ports(at(1000, 4096)), 60_000)).toBe(0);            // 24 %: nothing to say
    expect(noteServerMemory(st, ports(at(2600, 4096)), 120_000)).toBe(60);
    expect(noteServerMemory(st, ports(at(2650, 4096)), 180_000)).toBe(0);           // same band: silent
    expect(noteServerMemory(st, ports(at(3800, 4096)), 240_000)).toBe(90);
    expect(rec.map((r) => [r.code, r.severity])).toEqual([[SERVER_MEMORY_CODE, 'info'], [SERVER_MEMORY_CODE, 'warning']]);
    expect(rec[1].message).toMatch(/^240 s in: the server running this build is using 3800 MiB of its 4096 MiB limit \(92\.8%\), with 3 request/);
  });
  it('an unknown limit falls back to absolute sizes; a broken reading never throws', () => {
    const rec: any[] = [];
    expect(noteServerMemory({ band: 0 }, { record: (i) => rec.push(i), snapshot: at(2100, null), container: () => null }, 1000)).toBe(2048);
    expect(rec[0].message).toMatch(/its limit is unknown/);
    expect(noteServerMemory({ band: 0 }, { record: () => { throw new Error('x'); }, snapshot: () => { throw new Error('y'); } }, 0)).toBe(0);
  });
  // Q-3753 (failedbr #2583–#2599, 2026-12-08): twelve builds lost with the user connected and NO band on any report —
  // the band read only this Node process. The host's limit counts the whole container.
  it('🔴 the band reads the WHOLE container: a child process or an in-memory /tmp file the server process never sees', () => {
    const rec: any[] = [];
    // Node itself is at 500 MiB of 2048 (24 %) — the old pulse said nothing. The container holds 1300 MiB of
    // programs' memory and 400 MiB of in-memory files: 1700 MiB = 83 %.
    const ctr = () => ({ currentBytes: 1900 * MiB, peakBytes: 2010 * MiB, anonBytes: 1300 * MiB, shmemBytes: 400 * MiB, fileBytes: 200 * MiB });
    expect(noteServerMemory({ band: 0 }, { record: (i) => rec.push(i), snapshot: at(500, 2048), container: ctr }, 660_000)).toBe(75);
    expect(rec[0].message).toMatch(/^660 s in: the server running this build is using 1700 MiB of its 2048 MiB limit \(83%\)/);
    expect(rec[0].message).toMatch(/whole container is charged 1900 MiB \(highest so far 2010 MiB\): this server process 500 MiB, programs' own memory 1300 MiB, files kept in memory 400 MiB, reclaimable cache 200 MiB/);
  });
  it('reclaimable cache alone never raises the band (it is not what kills a container)', () => {
    const ctr = () => ({ currentBytes: 1950 * MiB, peakBytes: 1950 * MiB, anonBytes: 300 * MiB, shmemBytes: 0, fileBytes: 1650 * MiB });
    expect(noteServerMemory({ band: 0 }, { record: () => {}, snapshot: at(300, 2048), container: ctr }, 1000)).toBe(0);
  });
  it('an unreadable container falls back to the process, and says so', () => {
    const rec: any[] = [];
    expect(noteServerMemory({ band: 0 }, { record: (i) => rec.push(i), snapshot: at(1300, 2048), container: () => { throw new Error('no cgroup'); } }, 1000)).toBe(60);
    expect(rec[0].message).toMatch(/could not be read, so this is the server process alone/);
  });
  it('🔒 the build\'s tick calls it', () => {
    const route = readFileSync(join(__dirname, '../src/server/routes/agentv3.ts'), 'utf8');
    expect(route).toMatch(/noteServerMemory\(memoryPulse, \{ record: \(issue\) => buildDiagRef\?\.record\(issue\) \}, Date\.now\(\) - memoryPulse\.since\);\s*\/\/ Q-3354[^\n]*\n(?:\s*noteBuildWatchers\([^\n]*\n)?\s*etaTick \+= 1;/);
  });
  it('🔒 one calculation: the admin load reading and the pulse both use memoryHeldBytes, and nothing divides a bare RSS by the limit', () => {
    const load = readFileSync(join(__dirname, '../src/server/lib/serverLoad.ts'), 'utf8');
    const pulse = readFileSync(join(__dirname, '../src/server/AgentV3/buildPhases/serverMemoryPulse.ts'), 'utf8');
    expect(load).toMatch(/memoryHeldBytes\(rss, containerMemoryUsage\(/);
    expect(pulse).toMatch(/memoryHeldBytes\(rss, ctr\)/);
    for (const src of [load, pulse]) expect(src).not.toMatch(/\(\s*rss\s*\/\s*(?:this\.)?memoryLimit/);
  });
});
