import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';

// ROOT CAUSE (NB-11): `playwright install --with-deps` only supports the Ubuntu releases its own version was built
// for. A job on `ubuntu-latest` silently changes OS when GitHub moves that label, while the Playwright version in
// the workflow stays pinned — so the job breaks with no code change. That is exactly how the weekly free starter
// playtest died (run 49087762855: "Playwright does not support chromium on ubuntu26.04-x64").
// Rule: any job that installs Playwright's system dependencies names an explicit Ubuntu release.
const DIR = '.github/workflows';
const SUPPORTED = new Set(['ubuntu-22.04', 'ubuntu-24.04']);

type Job = { 'runs-on'?: unknown; steps?: Array<{ run?: string }> };
const jobs: Array<{ file: string; name: string; job: Job }> = [];
for (const file of readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f))) {
  const wf = yaml.load(readFileSync(join(DIR, file), 'utf8')) as { jobs?: Record<string, Job> } | null;
  for (const [name, job] of Object.entries(wf?.jobs ?? {})) jobs.push({ file, name, job });
}
const installsPlaywrightDeps = (j: Job) =>
  (j.steps ?? []).some((s) => typeof s.run === 'string' && /playwright["']?\s+install\b[^\n]*--with-deps|playwright["']?\s+install-deps/.test(s.run));

describe('a workflow job that installs Playwright system deps pins its runner', () => {
  const pw = jobs.filter((j) => installsPlaywrightDeps(j.job));

  it('finds the jobs it guards (the census is not empty)', () => {
    expect(pw.map((j) => j.file)).toContain('starter-playtest-weekly.yml');
  });

  it('never runs them on a moving label like ubuntu-latest', () => {
    const bad = pw.filter((j) => !SUPPORTED.has(String(j.job['runs-on'])));
    expect(bad.map((j) => `${j.file}:${j.name} runs-on ${String(j.job['runs-on'])}`)).toEqual([]);
  });
});
