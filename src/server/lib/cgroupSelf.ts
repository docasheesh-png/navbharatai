/**
 * WHERE A PROCESS'S OWN cgroup-v2 FILES LIVE — the one place that answers it (autopsy 303e8a6f, 2026-10-12).
 *
 * 🔴 The kernel creates `memory.peak`, `memory.current`, `memory.max`, `memory.high`, `memory.min`, `memory.low` and
 * `memory.events` only in NON-ROOT cgroups (`CFTYPE_NOT_ON_ROOT`, mm/memcontrol.c). Reading them at the mount root
 * works inside a container with a private cgroup namespace — where the root IS the container's own cgroup — and
 * silently finds nothing on a VM. An E2B sandbox is a Firecracker VM: its envd runs every build command in
 * `/sys/fs/cgroup/user`, so the peak-memory probe read one directory too high and reported "no cgroup accounting
 * exposed" on every build since it shipped (2026-09-11), and six autopsies took that sentence as fact.
 *
 * The own cgroup comes from `/proc/self/cgroup` (`0::<path>` on cgroup v2). Under a cgroup namespace that path is
 * `/`, which resolves to the mount root — so a namespaced container reads exactly what it read before. PURE.
 */

export const CGROUP_V2_ROOT = '/sys/fs/cgroup';
export const SELF_CGROUP_FILE = '/proc/self/cgroup';
/** Where a cgroup-v1 memory hierarchy is mounted (beside the v2 root on a hybrid host). */
export const CGROUP_V1_MEMORY_ROOT = `${CGROUP_V2_ROOT}/memory`;

/**
 * ⚠️ EVERY cgroup FILE NAME LIVES IN THIS MODULE (adversarial review of 303e8a6f). The census in
 * tests/cgroupOwnPath.test.ts fails on `memory.peak`, `memory.max`, `max_usage_in_bytes`, … in a string anywhere
 * else — keyed on the file NAMES, because a path built by concatenation slips past a census of full literal paths.
 */

/** The process's own cgroup-v2 directory, from the text of `/proc/self/cgroup`, or null when there is none. */
export function ownCgroupV2Dir(selfCgroupText: string | null | undefined, root: string = CGROUP_V2_ROOT): string | null {
  const m = /^0::(\/\S*)\s*$/m.exec(String(selfCgroupText ?? ''));
  if (!m) return null;
  const path = m[1]!.replace(/\/+$/, '');
  if (path.split('/').includes('..')) return null;
  return `${root.replace(/\/+$/, '')}${path}`;
}

/**
 * Where to look for one cgroup-v2 file, nearest first: the process's own cgroup, then the mount root (a namespaced
 * container, or a host whose `/proc/self/cgroup` could not be read). Deduplicated. PURE.
 */
export function cgroupV2FileCandidates(file: string, selfCgroupText: string | null | undefined, root: string = CGROUP_V2_ROOT): string[] {
  const own = ownCgroupV2Dir(selfCgroupText, root);
  const rootPath = `${root.replace(/\/+$/, '')}/${file}`;
  return [...new Set([...(own ? [`${own}/${file}`] : []), rootPath])];
}

/** The own cgroup's directory and every ancestor up to the mount root, nearest first. PURE. */
export function cgroupV2Ancestors(selfCgroupText: string | null | undefined, root: string = CGROUP_V2_ROOT): string[] {
  const base = root.replace(/\/+$/, '');
  const own = ownCgroupV2Dir(selfCgroupText, root);
  const out: string[] = [];
  for (let d = own; d && d.length >= base.length; d = d.slice(0, d.lastIndexOf('/'))) {
    out.push(d);
    if (d === base) break;
  }
  if (!out.includes(base)) out.push(base);
  return out;
}

/** The process's own cgroup-v1 MEMORY directory (`N:memory:/path`), or null. PURE. */
export function ownCgroupV1MemoryDir(selfCgroupText: string | null | undefined, root: string = CGROUP_V1_MEMORY_ROOT): string | null {
  const m = /^\d+:(?:[^:\n]*,)?memory(?:,[^:\n]*)?:(\/\S*)\s*$/m.exec(String(selfCgroupText ?? ''));
  if (!m) return null;
  const path = m[1]!.replace(/\/+$/, '');
  if (path.split('/').includes('..')) return null;
  return `${root.replace(/\/+$/, '')}${path}`;
}

/**
 * The process's EFFECTIVE memory limit, in bytes, or null on any doubt — the SMALLEST numeric limit from its own
 * cgroup up to the root (adversarial review of 303e8a6f: a leaf can carry a larger number than an ancestor that
 * really binds it, and a too-large denominator understates a real memory problem). cgroup v2 first ("max" = no
 * limit, skipped); then v1, own memory cgroup up to its root (a ~1 TB+ value is v1's "no limit" sentinel). PURE
 * apart from the injected reader.
 */
export function effectiveMemoryLimitBytes(read: (p: string) => string): number | null {
  let self: string | null = null;
  try { self = read(SELF_CGROUP_FILE); } catch { /* no /proc here — the root candidates still apply */ }
  const numeric = (path: string): number | null => {
    try {
      const raw = read(path).trim();
      if (!raw || raw === 'max') return null;
      const n = Number(raw);
      return Number.isFinite(n) && n > 0 && n < 1024 ** 4 ? n : null;
    } catch { return null; }
  };
  const min = (paths: string[]): number | null => {
    const vals = paths.map(numeric).filter((n): n is number => n !== null);
    return vals.length ? Math.min(...vals) : null;
  };
  const v2 = min(cgroupV2Ancestors(self).map((d) => `${d}/memory.max`));
  if (v2 !== null) return v2;
  const v1Own = ownCgroupV1MemoryDir(self);
  const v1Dirs: string[] = [];
  for (let d = v1Own; d && d.length >= CGROUP_V1_MEMORY_ROOT.length; d = d.slice(0, d.lastIndexOf('/'))) {
    v1Dirs.push(d);
    if (d === CGROUP_V1_MEMORY_ROOT) break;
  }
  if (!v1Dirs.includes(CGROUP_V1_MEMORY_ROOT)) v1Dirs.push(CGROUP_V1_MEMORY_ROOT);
  return min(v1Dirs.map((d) => `${d}/memory.limit_in_bytes`));
}

/**
 * The shell probe that reads the high-water mark of the cgroup the probe ITSELF runs in — on an E2B VM, the
 * `/user` cgroup envd starts every build command in. Read-only, and with NO redirection at all: every read is
 * guarded by `[ -r … ]`, so the write-ban test stays as strict as it was (adversarial review of 303e8a6f).
 *
 *   v2 <peak> max=<own memory.max> high=<reclaim-throttle events> oom_kill=<n> current=<now> anon=<now> file=<now> cgroup=<path>
 *   v1 <max_usage_in_bytes> cgroup=<path>          (the probe's OWN v1 memory cgroup — never the host's root)
 *   unavailable cgroup=<path>
 */
export function ownCgroupMemoryProbe(root: string = CGROUP_V2_ROOT, selfFile: string = SELF_CGROUP_FILE): string {
  const r = root.replace(/\/+$/, '');
  const ev = (key: string) => `$(if [ -r "$d/memory.events" ]; then sed -n 's/^${key} //p' "$d/memory.events"; fi)`;
  // What is in use NOW, split into the programs' own memory (anon) and reclaimable file cache (failedbr #2495/#2496:
  // a cache-inflated 99% high-water mark with zero pressure read as a near-crash).
  const st = (key: string) => `$(if [ -r "$d/memory.stat" ]; then sed -n 's/^${key} //p' "$d/memory.stat"; fi)`;
  return `if [ -r ${selfFile} ]; then cg=$(sed -n 's/^0:://p' ${selfFile} | head -n1); m1=$(sed -n 's/^[0-9]*:\\(.*,\\)\\{0,1\\}memory\\(,[^:]*\\)\\{0,1\\}://p' ${selfFile} | head -n1); fi; `
    + `d="${r}\${cg%/}"; v="${r}/memory\${m1%/}"; `
    + `if [ -n "$cg" ] && [ -r "$d/memory.peak" ]; then `
    + `echo "v2 $(cat "$d/memory.peak") max=$(if [ -r "$d/memory.max" ]; then cat "$d/memory.max"; fi) high=${ev('high')} oom_kill=${ev('oom_kill')} `
    + `current=$(if [ -r "$d/memory.current" ]; then cat "$d/memory.current"; fi) anon=${st('anon')} file=${st('file')} cgroup=\${cg:-/}"; `
    + `elif [ -n "$m1" ] && [ -r "$v/memory.max_usage_in_bytes" ]; then echo "v1 $(cat "$v/memory.max_usage_in_bytes") cgroup=\${m1:-/}"; `
    + `else echo "unavailable cgroup=\${cg:-\${m1:-unknown}}"; fi`;
}

/** The whole container's memory, as the host's memory limit sees it — not just this Node process. */
export interface ContainerMemoryUsage {
  /** Everything the cgroup is charged for right now: every process, plus files kept in memory. */
  currentBytes: number;
  /** The highest `currentBytes` since the cgroup started, or null where the kernel does not keep one. */
  peakBytes: number | null;
  /** Programs' own memory (this process, every child it started, native buffers) — not reclaimable. */
  anonBytes: number | null;
  /** Files held in memory (an in-memory /tmp is charged here) — not reclaimable while the files exist. */
  shmemBytes: number | null;
  /** Reclaimable file cache. */
  fileBytes: number | null;
}

/**
 * THE CONTAINER'S MEMORY, NOT THE PROCESS'S (failedbr #2583–#2599, Q-3753, 2026-12-08).
 *
 * Twelve builds were lost on 2026-11-28 with the user still connected, no SIGTERM drain and no memory band on any
 * report, because the band read `process.memoryUsage().rss` — this Node process only. The host's memory limit counts
 * the whole container: child processes, native buffers and files in an in-memory `/tmp`. A container killed for that
 * reads as "memory fine" on every report. This reads the cgroup's own charge so the next report shows the real figure.
 * Own cgroup first, then the mount root (a namespaced container). cgroup v2, then v1. Null on ANY doubt. PURE apart
 * from the injected reader.
 */
export function containerMemoryUsage(read: (p: string) => string): ContainerMemoryUsage | null {
  let self: string | null = null;
  try { self = read(SELF_CGROUP_FILE); } catch { /* no /proc — the root candidates still apply */ }
  const num = (path: string): number | null => {
    try {
      const raw = read(path).trim();
      if (!/^\d+$/.test(raw)) return null;
      const n = Number(raw);
      return Number.isSafeInteger(n) && n >= 0 && n < 1024 ** 4 ? n : null;
    } catch { return null; }
  };
  const stat = (path: string): Map<string, number> => {
    const out = new Map<string, number>();
    try {
      for (const line of read(path).split('\n')) {
        const m = /^(\w+) (\d+)$/.exec(line.trim());
        if (m) out.set(m[1]!, Number(m[2]));
      }
    } catch { /* unreadable — every field stays null */ }
    return out;
  };
  const pick = (m: Map<string, number>, key: string): number | null => {
    const v = m.get(key);
    return v !== undefined && Number.isSafeInteger(v) && v >= 0 ? v : null;
  };
  for (const dir of cgroupV2FileCandidates('', self).map((p) => p.replace(/\/+$/, ''))) {
    const currentBytes = num(`${dir}/memory.current`);
    if (currentBytes === null) continue;
    const s = stat(`${dir}/memory.stat`);
    return { currentBytes, peakBytes: num(`${dir}/memory.peak`), anonBytes: pick(s, 'anon'), shmemBytes: pick(s, 'shmem'), fileBytes: pick(s, 'file') };
  }
  const v1Own = ownCgroupV1MemoryDir(self);
  for (const dir of [...new Set([...(v1Own ? [v1Own] : []), CGROUP_V1_MEMORY_ROOT])]) {
    const currentBytes = num(`${dir}/memory.usage_in_bytes`);
    if (currentBytes === null) continue;
    const s = stat(`${dir}/memory.stat`);
    return { currentBytes, peakBytes: num(`${dir}/memory.max_usage_in_bytes`), anonBytes: pick(s, 'rss'), shmemBytes: pick(s, 'shmem'), fileBytes: pick(s, 'cache') };
  }
  return null;
}

/**
 * The memory the host will NOT give back: the larger of this process's RSS and the container's programs' memory plus
 * in-memory files. Reclaimable cache is left out — it is not what kills a container. THE ONE place this is computed
 * (the admin load reading and the build's memory pulse both use it). PURE.
 */
export function memoryHeldBytes(processRssBytes: number, container: ContainerMemoryUsage | null): number {
  const rss = Number.isFinite(processRssBytes) && processRssBytes > 0 ? processRssBytes : 0;
  const held = container && container.anonBytes !== null ? container.anonBytes + (container.shmemBytes ?? 0) : 0;
  return Math.max(rss, held);
}
