/**
 * A TEXT FIELD IN A BUILT APP IS BIG ENOUGH TO TAP (failedbr #2610, #2611 — 2026-12-08).
 *
 * Two builds of the same app ended "Opened at phone size (390×844, touch): 4 control(s) are smaller than 32px to tap
 * ("Jaise: Aarav" 326×19, "Available" 326×19, "98765 43210" 326×19, "Profile banao" 326×19)". Those are the app's own
 * text fields. The native-feel baseline (`/nbai-native.css`) raised their font to 16px and nothing else, so a field
 * with no padding of its own measured 19px tall: a finding the builder created and the checker then reported, on
 * every build of that app. The baseline now gives every typed-into field and select a 44px floor on touch, at zero
 * specificity, so an app's own min-height still wins.
 *
 * Measured with the real phone-size checker (`mobileLayoutModule`), not a re-implementation.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeTempDir } from './helpers/tempDir';
import { mobileLayoutModule, parseMobileLayout, MOBILE_RESULT_MARKER, MIN_TAP_PX } from '../src/server/AgentV3/mobileLayoutCheck';
import { nativeFeelStylesheet, NATIVE_FEEL_HREF, NATIVE_FEEL_CSS } from '../src/server/AgentV3/nativeFeel';

const PW = '/opt/node22/lib/node_modules/playwright/index.js';
const BROWSERS = '/opt/pw-browsers';
const haveBrowser = existsSync(PW) && existsSync(BROWSERS);

// The BR2611 profile form, as the app wrote it: bare inputs with no padding or height of their own.
const form = (withBaseline: boolean, extra = '') => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
${withBaseline ? `<link rel="stylesheet" href="${NATIVE_FEEL_HREF}">` : ''}
<style>input, select { border: 0; padding: 0; width: 326px; display: block; } ${extra}</style></head>
<body style="margin:0;padding:16px"><form>
<input placeholder="Jaise: Aarav"><select><option>Available</option></select><input type="tel" placeholder="98765 43210"><input placeholder="Profile banao">
<label style="display:block;min-height:44px;min-width:44px"><input type="checkbox"> Remember</label>
</form></body></html>`;

describe('the baseline rule itself', () => {
  it('gives typed-into fields a 44px floor on touch, at zero specificity, and leaves checkboxes alone', () => {
    const coarse = NATIVE_FEEL_CSS.slice(NATIVE_FEEL_CSS.indexOf('@media (pointer: coarse)'));
    expect(coarse).toMatch(/:where\(input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\)[^{]*, select\) \{\s*min-height: 44px;/);
    expect(MIN_TAP_PX).toBeLessThanOrEqual(44);
  });
});

describe.skipIf(!haveBrowser)('in a real browser at phone size', () => {
  let server: http.Server;
  let base = '';
  const pages: Record<string, string> = {
    [NATIVE_FEEL_HREF]: nativeFeelStylesheet(),
    '/bare': form(false),
    '/with': form(true),
    '/own': form(true, '.slim { min-height: 20px; }').replace('<input placeholder="Jaise: Aarav">', '<input class="slim" placeholder="Jaise: Aarav">'),
  };
  beforeAll(async () => {
    server = http.createServer((q, r) => {
      const p = (q.url ?? '/').split('?')[0];
      const b = pages[p];
      r.writeHead(b ? 200 : 404, { 'content-type': p.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8' });
      r.end(b ?? 'no');
    });
    await new Promise<void>((res) => server.listen(0, '127.0.0.1', () => res()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((res) => server.close(() => res())));

  async function measure(path: string) {
    const dir = makeTempDir('nbai-tapfield-');
    const file = join(dir, 'run.mjs');
    writeFileSync(file, mobileLayoutModule({ base: base + path, marker: MOBILE_RESULT_MARKER, w: 390, h: 844, minTap: MIN_TAP_PX, loadMs: 15_000 }, `import playwright from '${PW}';\nconst { chromium } = playwright;`));
    const { execFile } = await import('node:child_process');
    const stdout = await new Promise<string>((res, rej) => execFile(process.execPath, [file], { env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: BROWSERS }, timeout: 60_000 }, (e, o) => (e ? rej(e) : res(o))));
    return parseMobileLayout(stdout);
  }

  it('🔴 without the baseline the BR2611 form has four fields too small to tap (the report, reproduced)', async () => {
    const run = await measure('/bare');
    expect(run.ok).toBe(true);
    expect(run.smallCount).toBeGreaterThanOrEqual(4);
    expect(run.small?.[0]?.name).toBe('Jaise: Aarav');
  }, 90_000);

  it('with the baseline every field is tall enough, and nothing is reported', async () => {
    const run = await measure('/with');
    expect(run.ok).toBe(true);
    expect(run.small).toEqual([]);
    expect(run.smallCount).toBe(0);
  }, 90_000);

  it('an app that sets its own min-height keeps it (the floor never fights the app)', async () => {
    const run = await measure('/own');
    expect(run.ok).toBe(true);
    // The app chose 20px for one field: its rule wins over the baseline (so the checker, honestly, still names it).
    expect(run.smallCount).toBe(1);
    expect(run.small?.[0]?.name).toBe('Jaise: Aarav');
  }, 90_000);
});
