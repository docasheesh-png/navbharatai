/**
 * THE SERVER'S MEMORY, ON THE REPORT OF A BUILD THAT MAY DIE (failedbr #2521–#2530, Q-3354, 2026-11-25).
 *
 * Seven builds in one evening ended "the server running it was lost", and not one of their reports said how much memory
 * the instance was using: the only place the exit reason lives is Cloud Run's log, which no session can read. An instance
 * killed for memory dies without running any JS, so the evidence has to be on the report BEFORE it dies — the throttled
 * in-progress saves carry whatever was recorded. So the build's own two-minute tick records the instance's memory as an
 * info line each time it crosses a higher band (60 %, 75 %, 90 % of the container's limit), with the absolute bytes when
 * the limit is unknown — once per band, never a line per tick. Evidence only: it never stops, slows or charges a build.
 * Never throws.
 *
 * 🔴 IT MEASURED THE WRONG THING UNTIL 2026-12-08 (failedbr #2583–#2599, Q-3753). The band read this Node process's RSS,
 * and twelve builds were then lost on one day with the user connected, no SIGTERM drain and no band on any report. The
 * host's limit counts the WHOLE container — child processes, native buffers, files in an in-memory /tmp — so the band
 * now reads the larger of the process's RSS and the container's non-reclaimable charge (anon + shmem), and every line
 * names the container's total and its high-water mark, so a loss after it says which kind of memory was growing.
 */
import { readFileSync } from 'node:fs';
import { serverLoad, type ServerLoadSnapshot } from '../../lib/serverLoad';
import { containerMemoryUsage, memoryHeldBytes, type ContainerMemoryUsage } from '../../lib/cgroupSelf';

export const MEMORY_BANDS = [60, 75, 90] as const;
/** With no known limit, record at these absolute sizes instead (MiB). */
export const MEMORY_BANDS_MB = [1024, 2048, 3072] as const;
export const SERVER_MEMORY_CODE = 'SERVER_MEMORY_HIGH';

export interface MemoryPulseState { band: number }
export interface MemoryPulsePorts {
  record: (issue: { phase: 'build'; severity: 'info' | 'warning'; code: string; message: string; autoResolved: boolean }) => void;
  snapshot?: () => Pick<ServerLoadSnapshot, 'memoryRssBytes' | 'memoryLimitBytes' | 'memoryPercent' | 'inFlightRequests'>;
  /** The whole container's memory (cgroupSelf.ts); null where it cannot be read. */
  container?: () => ContainerMemoryUsage | null;
}

const readContainer = (): ContainerMemoryUsage | null => containerMemoryUsage((p) => readFileSync(p, 'utf8'));

const mb = (b: number): number => Math.round(b / (1024 * 1024));

/** Record the instance's memory when it has crossed a higher band than this build last recorded. Returns the band (0 = none). */
export function noteServerMemory(state: MemoryPulseState, ports: MemoryPulsePorts, elapsedMs: number): number {
  try {
    const s = (ports.snapshot ?? (() => serverLoad.snapshot()))();
    const rss = Number(s.memoryRssBytes);
    if (!Number.isFinite(rss) || rss <= 0) return 0;
    let ctr: ContainerMemoryUsage | null = null;
    try { ctr = (ports.container ?? readContainer)(); } catch { ctr = null; }
    const used = memoryHeldBytes(rss, ctr);   // what the host cannot reclaim (cgroupSelf.ts)
    const limitBytes = typeof s.memoryLimitBytes === 'number' && s.memoryLimitBytes > 0 ? s.memoryLimitBytes : null;
    const pct = limitBytes !== null ? Math.round((used / limitBytes) * 1000) / 10
      : (typeof s.memoryPercent === 'number' && Number.isFinite(s.memoryPercent) ? s.memoryPercent : null);
    const bands: readonly number[] = pct !== null ? MEMORY_BANDS : MEMORY_BANDS_MB;
    const value = pct !== null ? pct : mb(used);
    let band = 0;
    for (const b of bands) if (value >= b) band = b;
    if (band <= state.band) return 0;
    state.band = band;
    const limit = limitBytes !== null ? ` of its ${mb(limitBytes)} MiB limit (${pct}%)` : ' (its limit is unknown)';
    const whole = ctr
      ? ` The whole container is charged ${mb(ctr.currentBytes)} MiB${ctr.peakBytes !== null ? ` (highest so far ${mb(ctr.peakBytes)} MiB)` : ''}: `
        + `this server process ${mb(rss)} MiB, programs' own memory ${ctr.anonBytes !== null ? `${mb(ctr.anonBytes)} MiB` : 'unknown'}, `
        + `files kept in memory ${ctr.shmemBytes !== null ? `${mb(ctr.shmemBytes)} MiB` : 'unknown'}, reclaimable cache ${ctr.fileBytes !== null ? `${mb(ctr.fileBytes)} MiB` : 'unknown'}.`
      : ' The container\'s own memory figures could not be read, so this is the server process alone.';
    ports.record({
      phase: 'build', severity: pct !== null && pct >= 90 ? 'warning' : 'info', code: SERVER_MEMORY_CODE, autoResolved: true,
      message: `${Math.round(elapsedMs / 1000)} s in: the server running this build is using ${mb(used)} MiB${limit}, with ${s.inFlightRequests} request(s) in flight.${whole} `
        + 'Recorded so a build that is lost afterwards shows how close its server was to its memory limit.',
    });
    return band;
  } catch { return 0; }
}
