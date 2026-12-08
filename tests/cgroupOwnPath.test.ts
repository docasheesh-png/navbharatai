// AUTOPSY 303e8a6f (2026-10-12), item O — "Peak memory: not available on this machine (no cgroup accounting
// exposed)", on this build and on every E2B build since the probe shipped (2026-09-11); six autopsies read the
// sentence as fact and the template-RAM decision has waited on it ever since. The probe read
// `/sys/fs/cgroup/memory.peak` — a file the kernel never creates in the ROOT cgroup (`CFTYPE_NOT_ON_ROOT`). An E2B
// sandbox is a VM: envd runs every build command in `/sys/fs/cgroup/user`, whose `memory.peak` holds the real
// high-water mark. The probe looked one directory too high, and the report blamed the machine.
//
// The CLASS: a non-root-only cgroup-v2 file read at the mount root instead of in the process's own cgroup — right
// in a namespaced container, silently empty on a VM — and "could not read" reported as "the machine has no
// accounting". The probe is executed here against real fixture trees for each layout, not pinned as a string.
//
// ⚠️ CORRECTED BY THE ADVERSARIAL REVIEW: the v1 branch read the HOST's root (the same class, one hierarchy over);
// the number is the machine's lifetime peak unless a start reading says otherwise; the percentage is of the
// cgroup's own limit; the probe has no redirection at all; the memory limit walks own→root and takes the smallest;
// and the census is keyed on cgroup FILE NAMES, because a concatenated path slips past a full-path census.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { peakMemoryProbe, PEAK_MEMORY_PROBE, parsePeakMemory, describePeakMemory } from '../src/server/AgentV3/sandboxSessions';
import { effectiveMemoryLimitBytes, ownCgroupV1MemoryDir, cgroupV2Ancestors } from '../src/server/lib/cgroupSelf';
import { ownCgroupV2Dir, cgroupV2FileCandidates } from '../src/server/lib/cgroupSelf';
import { readMemoryLimitBytes } from '../src/server/lib/serverLoad';

let base = '';
const layout = (name: string, files: Record<string, string>): { root: string; self: string } => {
  const dir = join(base, name);
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), c);
  }
  mkdirSync(join(dir, 'cg'), { recursive: true });
  return { root: join(dir, 'cg'), self: join(dir, 'self-cgroup') };
};
const run = (l: { root: string; self: string }) => execFileSync('sh', ['-c', peakMemoryProbe(l.root, l.self)], { encoding: 'utf8' }).trim();

let VM: { root: string; self: string };
let CONTAINER: { root: string; self: string };
let V1: { root: string; self: string };
let HYBRID: { root: string; self: string };
let EMPTY: { root: string; self: string };
let WARM: { root: string; self: string };

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), 'cgroup-own-'));
  // The E2B layout (build 303e8a6f): no memory.peak at the root — the kernel guarantees it — and the build's
  // commands in /user.
  VM = layout('vm', {
    'self-cgroup': '0::/user\n',
    'cg/cgroup.controllers': 'cpu memory pids\n',
    'cg/user/memory.peak': '1610612736\n',
    'cg/user/memory.events': 'low 0\nhigh 12\nmax 0\noom 0\noom_kill 0\n',
    'cg/user/memory.max': '4160749568\n',
  });
  // A container with a private cgroup namespace: its own cgroup IS the mount root.
  CONTAINER = layout('ctr', { 'self-cgroup': '0::/\n', 'cg/memory.peak': '734003200\n', 'cg/memory.events': 'oom_kill 2\n' });
  // cgroup v1, in its OWN memory cgroup — with a DECOY at the hierarchy root holding a different (host-wide) number.
  V1 = layout('v1', { 'self-cgroup': '4:memory:/build/job7\n', 'cg/memory/build/job7/memory.max_usage_in_bytes': '524288000\n', 'cg/memory/memory.max_usage_in_bytes': '15095373824\n' });
  // A hybrid host: a unified line with no memory controller there, and memory on v1.
  HYBRID = layout('hybrid', { 'self-cgroup': '9:name=systemd:/\n4:memory:/process_api/x\n0::/process_api/x\n', 'cg/memory/process_api/x/memory.max_usage_in_bytes': '734003200\n', 'cg/memory/memory.max_usage_in_bytes': '15095373824\n' });
  EMPTY = layout('empty', { 'self-cgroup': '0::/user\n' });
  // failedbr #2495/#2496: a warm VM whose mark sits at 99% of its limit, mostly page cache, with no pressure at all.
  WARM = layout('warm', {
    'self-cgroup': '0::/user\n',
    'cg/user/memory.peak': '3962125107\n',
    'cg/user/memory.events': 'low 0\nhigh 0\nmax 0\noom 0\noom_kill 0\n',
    'cg/user/memory.max': '3983582413\n',
    'cg/user/memory.current': '3221225472\n',
    'cg/user/memory.stat': 'anon 1073741824\nfile 2147483648\nkernel 0\n',
  });
});
afterAll(() => { if (base) rmSync(base, { recursive: true, force: true }); });

describe('1 · the probe reads the build\'s own cgroup, on every layout', () => {
  it('the report\'s VM: 1.50 GB in /user, against /user\'s own limit, with its reclaim and OOM counts', () => {
    expect(run(VM)).toBe('v2 1610612736 max=4160749568 high=12 oom_kill=0 current= anon= file= cgroup=/user');
    const peak = parsePeakMemory(run(VM));
    expect(peak).toMatchObject({ bytes: 1610612736, limitBytes: 4160749568, highEvents: 12, oomKills: 0, cgroup: '/user' });
    expect(describePeakMemory(peak, 4)).toMatch(/^Peak memory since this machine came up: 1\.50 GB of 3\.88 GB \(the cgroup's own limit; template 4 GB\) \(39%, cgroup-v2 \/user/);
  });

  it('a namespaced container reads exactly what it read before', () => {
    expect(run(CONTAINER)).toBe('v2 734003200 max= high= oom_kill=2 current= anon= file= cgroup=/');
    expect(parsePeakMemory(run(CONTAINER))).toMatchObject({ kind: 'value', bytes: 734003200, oomKills: 2 });
  });

  it('🔒 cgroup v1 reads the process\'s OWN memory cgroup — never the decoy at the hierarchy root', () => {
    expect(run(V1)).toBe('v1 524288000 cgroup=/build/job7');
    expect(parsePeakMemory(run(V1))).toMatchObject({ kind: 'value', bytes: 524288000, source: 'cgroup-v1' });
  });

  it('a hybrid host (unified line, memory on v1) reads its own v1 memory cgroup', () => {
    expect(run(HYBRID)).toBe('v1 734003200 cgroup=/process_api/x');
  });

  it('nothing to read is said as exactly that, naming the cgroup looked in', () => {
    expect(run(EMPTY)).toBe('unavailable cgroup=/user');
    expect(describePeakMemory(parsePeakMemory(run(EMPTY)), 4)).toContain("the build's cgroup (/user) keeps no peak-memory counter");
  });

  it('production runs the tested builder', () => {
    expect(PEAK_MEMORY_PROBE).toBe(peakMemoryProbe());
  });

  it('the start/end pair: a build that raised the mark owns it; one that did not is told so', () => {
    const start = parsePeakMemory('v2 1073741824 max=4160749568 high=10 oom_kill=0 cgroup=/user');
    const rose = parsePeakMemory(run(VM));
    expect(describePeakMemory(rose, 4, { start })).toMatch(/^Peak memory during this build: 1\.50 GB .*2 reclaim-throttle events during this build\)$/);
    expect(describePeakMemory(rose, 4, { start: rose })).toMatch(/stayed under the machine's earlier high-water mark/);
  });

  it('a probe that never answered is "not measured", never a claim about the machine', () => {
    expect(describePeakMemory(parsePeakMemory(undefined), 4)).toMatch(/not measured/);
    expect(describePeakMemory(parsePeakMemory(undefined), 4)).not.toMatch(/accounting exposed/);
  });
});

describe('1b · a full cache is not a shortage (failedbr #2495/#2496)', () => {
  it('the probe reads what is in use now and how it splits', () => {
    expect(run(WARM)).toBe('v2 3962125107 max=3983582413 high=0 oom_kill=0 current=3221225472 anon=1073741824 file=2147483648 cgroup=/user');
    expect(parsePeakMemory(run(WARM))).toMatchObject({ currentBytes: 3221225472, anonBytes: 1073741824, fileBytes: 2147483648 });
  });

  it('the #2496 shape: a pre-build 99% mark with zero pressure says so, and shows the real split', () => {
    const warm = parsePeakMemory(run(WARM));
    const line = describePeakMemory(warm, 4, { start: warm });
    expect(line).toMatch(/stayed under the machine's earlier high-water mark of 3\.69 GB/);
    expect(line).toContain('No memory pressure during this build');
    expect(line).toContain("Right now: 3.00 GB in use — 1.00 GB the programs' own memory, 2.00 GB reclaimable file cache.");
  });

  it('never claims calm when the counters moved', () => {
    const warm = parsePeakMemory(run(WARM));
    const start = { ...warm!, highEvents: -1 } as typeof warm;
    const throttled = { ...warm!, highEvents: 3 } as typeof warm;
    expect(describePeakMemory(throttled, 4, { start: { ...(start as object), highEvents: 0 } as typeof warm })).not.toContain('No memory pressure');
    expect(describePeakMemory({ ...warm!, oomKills: 1 } as typeof warm, 4, { start: warm })).not.toContain('No memory pressure');
  });
});

describe('2 · one place resolves a process\'s own cgroup', () => {
  it('own directory from /proc/self/cgroup', () => {
    expect(ownCgroupV2Dir('0::/user\n')).toBe('/sys/fs/cgroup/user');
    expect(ownCgroupV2Dir('0::/\n')).toBe('/sys/fs/cgroup');
    expect(ownCgroupV2Dir('0::/system.slice/envd.service')).toBe('/sys/fs/cgroup/system.slice/envd.service');
    expect(ownCgroupV2Dir('4:memory:/\n')).toBeNull(); // cgroup v1 has no unified line
    expect(ownCgroupV2Dir('0::/../etc')).toBeNull();
    expect(cgroupV2FileCandidates('memory.max', '0::/user')).toEqual(['/sys/fs/cgroup/user/memory.max', '/sys/fs/cgroup/memory.max']);
    expect(cgroupV2FileCandidates('memory.max', '0::/')).toEqual(['/sys/fs/cgroup/memory.max']);
  });

  it('own → root ancestors; the v1 memory line is read even beside other controllers', () => {
    expect(cgroupV2Ancestors('0::/a/b\n')).toEqual(['/sys/fs/cgroup/a/b', '/sys/fs/cgroup/a', '/sys/fs/cgroup']);
    expect(cgroupV2Ancestors('0::/\n')).toEqual(['/sys/fs/cgroup']);
    expect(ownCgroupV1MemoryDir('4:memory:/build/job7\n')).toBe('/sys/fs/cgroup/memory/build/job7');
    expect(ownCgroupV1MemoryDir('3:cpu,memory:/x\n')).toBe('/sys/fs/cgroup/memory/x');
    expect(ownCgroupV1MemoryDir('0::/user\n')).toBeNull();
  });

  it('🔒 the effective limit is the SMALLEST from the own cgroup up — a larger leaf never wins', () => {
    const files: Record<string, string> = {
      '/proc/self/cgroup': '0::/a/b\n', '/sys/fs/cgroup/a/b/memory.max': '8589934592\n', '/sys/fs/cgroup/a/memory.max': '2147483648\n', '/sys/fs/cgroup/memory.max': 'max\n',
    };
    expect(effectiveMemoryLimitBytes((p) => { if (p in files) return files[p]!; throw new Error('ENOENT'); })).toBe(2147483648);
    // v1 own → root, with the root's "no limit" sentinel skipped.
    const v1: Record<string, string> = { '/proc/self/cgroup': '4:memory:/job\n', '/sys/fs/cgroup/memory/job/memory.limit_in_bytes': '1073741824', '/sys/fs/cgroup/memory/memory.limit_in_bytes': '9223372036854771712' };
    expect(effectiveMemoryLimitBytes((p) => { if (p in v1) return v1[p]!; throw new Error('ENOENT'); })).toBe(1073741824);
  });

  it('the server\'s own memory limit is read in its own cgroup first (the sibling in serverLoad.ts)', () => {
    const files: Record<string, string> = { '/proc/self/cgroup': '0::/user\n', '/sys/fs/cgroup/user/memory.max': '4160749568\n' };
    expect(readMemoryLimitBytes((p) => { if (p in files) return files[p]!; throw new Error('ENOENT'); })).toBe(4160749568);
    // A namespaced container: identical to before.
    const ctr: Record<string, string> = { '/proc/self/cgroup': '0::/\n', '/sys/fs/cgroup/memory.max': '536870912' };
    expect(readMemoryLimitBytes((p) => { if (p in ctr) return ctr[p]!; throw new Error('ENOENT'); })).toBe(536870912);
  });
});

describe('3 · 🔒 census: cgroup file names live in ONE module', () => {
  it('outside cgroupSelf.ts, no string or template literal names a cgroup memory file', () => {
    const ROOT = join(__dirname, '..');
    const walk = (d: string, out: string[] = []): string[] => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (n === 'node_modules' || n === 'dist') continue;
        if (statSync(p).isDirectory()) walk(p, out);
        else if (/\.(?:ts|tsx|mjs|js)$/.test(n) && !/\.test\.tsx?$/.test(n)) out.push(p);
      }
      return out;
    };
    const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
    // Keyed on the FILE NAMES (adversarial review): a path assembled as `${root}/memory.peak` passes a full-path census.
    const NAMES = /memory\.(?:peak|max|current|high|events|min|low|stat)\b|usage_in_bytes|limit_in_bytes/;
    const hits: string[] = [];
    for (const f of [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'scripts')), join(ROOT, 'server.ts')]) {
      if (f.endsWith('src/server/lib/cgroupSelf.ts')) continue;
      const code = stripComments(readFileSync(f, 'utf8'));
      for (const lit of code.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) ?? []) {
        if (NAMES.test(lit)) hits.push(`${f.slice(ROOT.length + 1)}: ${lit.slice(0, 60)}`);
      }
    }
    expect(hits).toEqual([]);
  });
});


describe('4 · the whole container\'s memory (Q-3753)', () => {
  const reader = (files: Record<string, string>) => (p: string) => { if (p in files) return files[p]!; throw new Error('ENOENT ' + p); };
  it('cgroup v2, namespaced container: current, peak and the anon / shmem / file split', async () => {
    const { containerMemoryUsage } = await import('../src/server/lib/cgroupSelf');
    const u = containerMemoryUsage(reader({
      '/proc/self/cgroup': '0::/\n',
      '/sys/fs/cgroup/memory.current': '1992294400\n',
      '/sys/fs/cgroup/memory.peak': '2107637760\n',
      '/sys/fs/cgroup/memory.stat': 'anon 1363148800\nfile 209715200\nshmem 419430400\nfile_mapped 1\n',
    }));
    expect(u).toEqual({ currentBytes: 1992294400, peakBytes: 2107637760, anonBytes: 1363148800, shmemBytes: 419430400, fileBytes: 209715200 });
  });
  it('the own cgroup is read before the mount root', async () => {
    const { containerMemoryUsage } = await import('../src/server/lib/cgroupSelf');
    const u = containerMemoryUsage(reader({
      '/proc/self/cgroup': '0::/user\n',
      '/sys/fs/cgroup/user/memory.current': '100\n',
      '/sys/fs/cgroup/memory.current': '999999\n',
    }));
    expect(u?.currentBytes).toBe(100);
    expect(u?.peakBytes).toBeNull();
    expect(u?.anonBytes).toBeNull();
  });
  it('cgroup v1: usage, max usage, rss / shmem / cache', async () => {
    const { containerMemoryUsage } = await import('../src/server/lib/cgroupSelf');
    const u = containerMemoryUsage(reader({
      '/proc/self/cgroup': '4:memory:/job\n',
      '/sys/fs/cgroup/memory/job/memory.usage_in_bytes': '500\n',
      '/sys/fs/cgroup/memory/job/memory.max_usage_in_bytes': '700\n',
      '/sys/fs/cgroup/memory/job/memory.stat': 'cache 50\nrss 300\nshmem 20\n',
    }));
    expect(u).toEqual({ currentBytes: 500, peakBytes: 700, anonBytes: 300, shmemBytes: 20, fileBytes: 50 });
  });
  it('nothing readable, or garbage, is null — never a made-up figure', async () => {
    const { containerMemoryUsage } = await import('../src/server/lib/cgroupSelf');
    expect(containerMemoryUsage(reader({}))).toBeNull();
    expect(containerMemoryUsage(reader({ '/proc/self/cgroup': '0::/\n', '/sys/fs/cgroup/memory.current': 'max\n' }))).toBeNull();
  });
});
