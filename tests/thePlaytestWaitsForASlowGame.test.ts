/**
 * THE PLAYTEST WAITS FOR A GAME THAT IS STILL BUILDING ITS WORLD (failedbr #2588, #2589, #2590, #2592, #2597 — 2026-12-08).
 *
 * Five open-world builds in a row were filed "The game was never played — no game surface (canvas) on the page, and no
 * control that starts a game". The playtest had looked once 1.5 s after the page's `load`, once more 0.4 s later, and
 * given up after 3.8 s in all — while a 5 km map with a hundred houses was still being built in a software renderer. The
 * report could not tell a slow game from a broken one. Now the runner polls for a canvas or a start control up to
 * GAME_READY_WAIT_MS, and when nothing comes it says how long it waited and what the screen showed.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeTempDir } from './helpers/tempDir';
import { gamePlaytestConfig, gamePlaytestModule, parsePlaytest, GAME_READY_WAIT_MS, type PlaytestRun } from '../src/server/AgentV3/gamePlaytest';

const PW = '/opt/node22/lib/node_modules/playwright/index.js';
const BROWSERS = '/opt/pw-browsers';
const haveBrowser = existsSync(PW) && existsSync(BROWSERS);

/** A game that shows "Building the world…" for `ms`, then its title screen with a Play button over a canvas. */
const slowWorld = (ms: number) => `<!doctype html><html><body style="margin:0;background:#111;color:#eee">
<div id="loading">Building the world…</div>
<script>
setTimeout(() => {
  document.getElementById('loading').remove();
  const c = document.createElement('canvas'); c.width = 640; c.height = 360; c.style.cssText = 'width:640px;height:360px;display:block';
  document.body.appendChild(c);
  const g = c.getContext('2d'); let x = 0, running = false, v = 0;
  const b = document.createElement('button'); b.textContent = 'Play'; b.style.cssText = 'position:absolute;left:280px;top:160px;padding:12px';
  b.onclick = () => { running = true; b.remove(); }; document.body.appendChild(b);
  addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'd') v = 4; });
  addEventListener('keyup', () => { v = 0; });
  (function f() { if (running) x = (x + v + 1) % 600; g.fillStyle = '#234'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#f80'; g.fillRect(x, 160, 40, 40); requestAnimationFrame(f); })();
}, ${ms});
</script></body></html>`;

const PAGES: Record<string, string> = {
  '/slow': slowWorld(4500),
  '/never': '<!doctype html><html><body><p>Loading world… please wait</p></body></html>',
};

describe('the wait is bounded and wired', () => {
  it('a game gets up to GAME_READY_WAIT_MS to show a canvas or a start control', () => {
    expect(GAME_READY_WAIT_MS).toBeGreaterThanOrEqual(10_000);
    expect((gamePlaytestConfig('http://127.0.0.1:1/') as { readyMs: number }).readyMs).toBe(GAME_READY_WAIT_MS);
  });
  it('🔒 both the desktop and the phone sessions wait before pressing start, and a failure names the wait and the screen', () => {
    const mod = gamePlaytestModule(gamePlaytestConfig('http://127.0.0.1:1/') as Record<string, unknown>);
    expect(mod).toMatch(/out\.readyWaitMs = await waitForGame\(page\);\s*out\.started = await pressStart\(page\);/);
    expect(mod).toMatch(/await waitForGame\(mp\);\s*const phoneStarted = await pressStart\(mp\);/);
    expect(mod).toMatch(/after waiting ' \+ Math\.round/);
    expect(mod).toMatch(/the screen read: "/);
    // The regex inside the browser source keeps its backslash (a template literal eats a bare `\s`).
    expect(mod).toContain(".replace(/\\s+/g, ' ').trim().slice(0, 140)");
  });
});

describe('🔒 sibling: the click explorer looks again while the first screen has nothing on it', () => {
  it('its first look is retried for up to the same wait (it filed "No control on the home screen could be pressed")', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(join(__dirname, '../src/server/AgentV3/clickExplorer.ts'), 'utf8');
    expect(src).toMatch(/readyMs: GAME_READY_WAIT_MS,/);
    expect(src).toMatch(/plan = await page\.evaluate\(collect, cfg\);\s*\/\/[^\n]*\n(?:\s*\/\/[^\n]*\n)*\s*for \(const t0 = Date\.now\(\); !plan\.chosen\.length && Date\.now\(\) - t0 < \(Number\(cfg\.readyMs\) \|\| 0\);\) \{\s*await page\.waitForTimeout\(400\);\s*plan = await page\.evaluate\(collect, cfg\);/);
  });
});

describe.skipIf(!haveBrowser)('in a real browser', () => {
  let server: http.Server;
  let base = '';
  beforeAll(async () => {
    server = http.createServer((q, r) => { const b = PAGES[(q.url ?? '/').split('?')[0]]; r.writeHead(b ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }); r.end(b ?? 'no'); });
    await new Promise<void>((res) => server.listen(0, '127.0.0.1', () => res()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((res) => server.close(() => res())));

  async function play(path: string, cfgPatch: Record<string, unknown> = {}): Promise<PlaytestRun & { screen?: string; readyWaitMs?: number }> {
    const dir = makeTempDir('nbai-slow-playtest-');
    const file = join(dir, 'run.mjs');
    const cfg = { ...gamePlaytestConfig(base + path), budgetMs: 40_000, ...cfgPatch } as Record<string, unknown>;
    writeFileSync(file, gamePlaytestModule(cfg, `import playwright from '${PW}';\nconst { chromium } = playwright;`));
    const { execFile } = await import('node:child_process');
    const stdout = await new Promise<string>((res, rej) => execFile(process.execPath, [file], { env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: BROWSERS }, timeout: 120_000 }, (e, o) => (e ? rej(e) : res(o))));
    return parsePlaytest(stdout) as PlaytestRun & { screen?: string; readyWaitMs?: number };
  }

  it('🔴 a world that takes 4.5 s to build is still started and played (it was "never played — no canvas")', async () => {
    const run = await play('/slow');
    expect(run.started).toBe('Play');
    expect(run.error ?? '').not.toMatch(/no game surface/);
  }, 120_000);

  it('a page that never shows a game says how long it waited and what the screen read', async () => {
    const run = await play('/never', { readyMs: 2_500 });
    expect(run.ok).toBe(false);
    expect(run.error).toMatch(/no control that starts a game, after waiting 3 s for one to appear — the screen read: "Loading world… please wait"/);
  }, 120_000);
});
