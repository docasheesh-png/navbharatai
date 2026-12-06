/**
 * NB-10 (owner pt426u, 2026-12-06: "han test karo, aur kharcha kiye bina"): the FREE starter playtest bench plays the
 * platform's own ready starters in a headless browser and never calls a model, production or a secret.
 * Pinned here: the set covers every ready starter once, each starter's project bundles, the weekly workflow has no
 * secrets and cannot start the paid bench, and the Markdown never calls an unplayed starter a pass.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import yaml from 'js-yaml';
import {
  STARTER_BENCH_SET, kitFilesForBench, benchAppSource, starterBenchMarkdown, type StarterBenchRow,
} from '../scripts/starter-playtest-bench';

describe('the free starter playtest bench set', () => {
  it('lists each ready starter once, and every entry has exactly one way to mount it', () => {
    const ids = STARTER_BENCH_SET.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of STARTER_BENCH_SET) expect(!!c.mount !== !!c.shellComponent, c.id).toBe(true);
  });

  it('covers every mounted starter the platform has', () => {
    const src = readFileSync('src/server/AgentV3/gameStarterMount.ts', 'utf8');
    const block = src.slice(src.indexOf('export type StarterMountId'), src.indexOf(';', src.indexOf('export type StarterMountId')));
    const mounts = [...block.matchAll(/'([a-z0-9]+)'/g)].map((m) => m[1]);
    expect(mounts.length).toBeGreaterThan(20);
    const covered = new Set(STARTER_BENCH_SET.map((c) => c.mount).filter(Boolean));
    expect(mounts.filter((m) => !covered.has(m as never))).toEqual([]);
  });

  it('lays down the cricket rules file the cricket starter imports', () => {
    const kit = kitFilesForBench();
    expect(kit['src/game/cricketRules.ts']).toBeTruthy();
  });

  it('every starter in the set bundles with esbuild (no model, no network)', () => {
    const kit = kitFilesForBench();
    const failures: string[] = [];
    for (const c of STARTER_BENCH_SET) {
      const dir = mkdtempSync(join(tmpdir(), 'nbai-starter-test-'));
      try {
        for (const [p, content] of Object.entries(kit)) { const f = join(dir, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, content); }
        mkdirSync(join(dir, 'src'), { recursive: true });
        writeFileSync(join(dir, 'src/App.tsx'), benchAppSource(c));
        writeFileSync(join(dir, 'src/main.tsx'), "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);\n");
        execFileSync('ln', ['-s', join(process.cwd(), 'node_modules'), join(dir, 'node_modules')]);
        try {
          execFileSync(join(process.cwd(), 'node_modules/.bin/esbuild'), ['src/main.tsx', '--bundle', '--format=esm', '--outfile=bundle.js', '--log-level=error', '--jsx=automatic'], { cwd: dir, stdio: 'pipe' });
        } catch (e) {
          failures.push(`${c.id}: ${String((e as { stderr?: Buffer }).stderr ?? e).slice(0, 200)}`);
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
    expect(failures).toEqual([]);
  }, 120_000);
});

describe('the free starter playtest Markdown', () => {
  const rows: StarterBenchRow[] = [
    { id: 'racing-road', family: 'racing', bundled: true, played: 'played-ok', score: 98 },
    { id: 'quiz', family: 'quiz', bundled: true, played: 'not-played', code: 'GAME_PLAYTEST_NOT_RUN' },
    { id: 'broken', family: 'x', bundled: false, played: 'not-played' },
  ];
  it('counts played OK, issues and not played separately and states $0 model spend', () => {
    const md = starterBenchMarkdown(rows, true);
    expect(md).toContain('Played OK: 1 · played with issues: 0 · not played: 2 · drawn in the page (canvas playtest does not score it): 0 · starters: 3. Model spend: $0.');
    expect(md).toContain('| quiz | quiz | yes | not-played |');
    expect(md).toContain('| broken | x | NO | not-played |');
  });
  it('counts a game drawn in the page apart from "not played", and marks quiz, idle and farming as drawn in the page', () => {
    const md = starterBenchMarkdown([{ id: 'quiz', family: 'quiz', bundled: true, played: 'drawn-in-page' }], true);
    expect(md).toContain('not played: 0 · drawn in the page (canvas playtest does not score it): 1');
    expect(STARTER_BENCH_SET.filter((c) => c.dom).map((c) => c.id).sort()).toEqual(['farming', 'idle', 'quiz']);
  });

  it('says plainly when no browser was available, so nothing was played', () => {
    expect(starterBenchMarkdown(rows, false)).toContain('No browser was available');
  });
});

describe('the weekly free starter playtest workflow', () => {
  const raw = readFileSync('.github/workflows/starter-playtest-weekly.yml', 'utf8');
  type Step = { run?: string; uses?: string; env?: Record<string, string> };
  const wf = yaml.load(raw) as { on: Record<string, unknown>; permissions?: Record<string, string>; jobs: Record<string, { 'timeout-minutes'?: number; steps: Step[] }> };

  it('runs weekly or by hand only — never on a pull request or a push', () => {
    expect(Object.keys(wf.on).sort()).toEqual(['schedule', 'workflow_dispatch']);
  });

  it('uses no secrets and only reads the repo', () => {
    expect(raw).not.toMatch(/secrets\./);
    expect(wf.permissions).toEqual({ contents: 'read' });
  });

  it('never calls the paid live bench', () => {
    expect(raw).not.toMatch(/agentv3-reliability-bench|bench:reliability|BENCH_CONFIRM/);
    expect(raw).toContain('scripts/starter-playtest-bench.ts');
  });

  it('has a hard timeout under GitHub\'s ceiling', () => {
    const job = Object.values(wf.jobs)[0];
    expect(job['timeout-minutes']).toBeGreaterThan(0);
    expect(job['timeout-minutes']).toBeLessThanOrEqual(330);
  });
});
