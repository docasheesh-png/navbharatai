// Q-3801, report 2623 (2026-12-08, "Create a instagram like app"). The gate went RED on
// `JOURNEY_FAILED: the item was submitted but never appeared on the page`, and the report could not say
// which form was used, what was filled, what stayed empty or which control was pressed. A post form
// that needs a photo was submitted without one, because a file input has nothing to type into, so the
// form's correct refusal was reported as the app's failure.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import http from 'http';
import type { AddressInfo } from 'net';
import {
  journeyScript, parseJourneyResults, journeyDetailLine, summarizeJourneys,
  JOURNEY_IMAGE_BASE64, JOURNEY_REQUIRED_LEFT_EMPTY_NOTE, TOOLS_DIR, type Journey, type JourneyResult,
} from '../src/server/AgentV3/journeyDerivation';
import { makeTempDir } from './helpers/tempDir';

const post: Journey = { id: 'j1', kind: 'create-persists', route: '/', title: 'Create a post (src/components/NewPost.tsx)', writes: true, fields: [{ target: { kind: 'placeholder', value: 'Write a caption' }, value: 'NBAI-MARK-9' }], submit: { kind: 'text', value: 'Share' } };

describe('the check image', () => {
  it('is a real PNG', () => {
    const bytes = Buffer.from(JOURNEY_IMAGE_BASE64, 'base64');
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.subarray(-8, -4).toString('latin1')).toBe('IEND');
  });
});

describe('the report line says what was done', () => {
  const r: JourneyResult = { id: 'j1', kind: 'create-persists', route: '/', verdict: 'failed', step: 'after-submit', note: 'the item was submitted but never appeared on the page', errors: ['boom'], filled: 1, absent: 2, attached: 1, leftEmpty: [], pressed: 'Share' };
  it('names the form, the fields, the image, the control and the page errors', () => {
    const line = journeyDetailLine(r, post);
    expect(line).toContain('FAILED / (after-submit) — the item was submitted but never appeared on the page');
    expect(line).toContain('Create a post (src/components/NewPost.tsx)');
    expect(line).toContain('filled 1 field;');
    expect(line).toContain('2 not on the page');
    expect(line).toContain('attached 1 image');
    expect(line).toContain('pressed "Share"');
    expect(line).toContain('page errors: boom');
  });
  it('names a required field that stayed empty', () => {
    expect(journeyDetailLine({ ...r, leftEmpty: ['file:resume'] })).toContain('required and left empty: file:resume');
  });
  it('a result from an older runner still gives the old line', () => {
    expect(journeyDetailLine({ id: 'j', kind: 'form-submit', route: '/a', verdict: 'passed', step: 'after-submit', note: 'ok', errors: [] })).toBe('PASSED /a (after-submit) — ok');
  });
  it('the route writes the detail with this one function', () => {
    const route = readFileSync(join(__dirname, '../src/server/routes/agentv3.ts'), 'utf8');
    expect(route).toContain('journeyResults.map((r) => journeyDetailLine(r, journeys.find((j) => j.id === r.id)))');
    expect(route).not.toContain('`${r.verdict.toUpperCase()} ${r.route} (${r.step})');
  });
});

describe('the generated runner', () => {
  const script = journeyScript('http://x', [post], 'NBAI-MARK-9');
  it('attaches the image after filling and before pressing submit', () => {
    const fill = script.indexOf("out.step = 'fill';");
    const attach = script.indexOf('setInputFiles');
    const press = script.indexOf('await btn.click(');
    expect(fill).toBeGreaterThan(-1);
    expect(attach).toBeGreaterThan(fill);
    expect(press).toBeGreaterThan(attach);
    expect(script).toContain(JOURNEY_IMAGE_BASE64);
  });
  it('a required field left empty is never a failed verdict', () => {
    const at = script.indexOf('if (appeared === 0 && out.leftEmpty.length > 0) {');
    expect(at).toBeGreaterThan(-1);
    const branch = script.slice(at, script.indexOf('} else if (appeared === 0) {', at));
    expect(branch).not.toContain("out.verdict = 'failed'");
  });
});

// A REAL BROWSER, where one exists (the session container); skipped visibly in CI, which has none.
const PW = '/opt/node22/lib/node_modules/playwright/index.js';
const BROWSERS = '/opt/pw-browsers';
const haveBrowser = existsSync(PW) && existsSync(BROWSERS);

const app = (form: string, needs: string) => `<!doctype html><html lang="en"><head><title>Feed</title></head><body><div id="root">
<h1>Feed</h1><ul id="list"></ul>
<form id="f">${form}<button type="submit">Share</button></form>
</div><script>
const KEY = 'posts';
const draw = () => { document.getElementById('list').innerHTML = JSON.parse(localStorage.getItem(KEY) || '[]').map((h) => '<li>' + h + '</li>').join(''); };
document.getElementById('f').onsubmit = (e) => { e.preventDefault(); if (!(${needs})) return; const v = document.getElementById('cap').value; localStorage.setItem(KEY, JSON.stringify([...JSON.parse(localStorage.getItem(KEY) || '[]'), v])); draw(); };
draw();
</script></body></html>`;

describe.skipIf(!haveBrowser)('in a real browser', () => {
  let server: http.Server;
  let base = '';
  const pages: Record<string, string> = {
    // The post form of report 2623: a caption and a photo, and no post without the photo.
    '/': app('<input placeholder="Write a caption" id="cap"><input type="file" accept="image/*" id="pic" hidden>', "document.getElementById('pic').files.length > 0"),
    // A form whose required field the check has no value for: a document, not a picture.
    '/cv': app('<input placeholder="Write a caption" id="cap"><input type="file" accept=".pdf" name="resume" id="pic" required formnovalidate>', "document.getElementById('pic').files.length > 0"),
    // An input that takes only JPEG, and a form that checks the type it was given (review of #4738).
    '/jpeg': app('<input placeholder="Write a caption" id="cap"><input type="file" accept="image/jpeg" id="pic" hidden>', "document.getElementById('pic').files.length > 0 && document.getElementById('pic').files[0].type === 'image/jpeg'"),
    // An input that takes only a type the check cannot make: nothing is attached.
    '/gif': app('<input placeholder="Write a caption" id="cap"><input type="file" accept="image/gif" name="anim" id="pic" required formnovalidate>', "document.getElementById('pic').files.length > 0"),
    // Nothing is required and nothing is saved: the app's own failure, still reported as one.
    '/broken': app('<input placeholder="Write a caption" id="cap">', 'false'),
  };
  beforeAll(async () => {
    server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(pages[String(q.url).split('?')[0]] ?? pages['/']); });
    await new Promise<void>((res) => server.listen(0, '127.0.0.1', () => res()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((res) => server.close(() => res())));

  const run = async (route: string): Promise<JourneyResult> => {
    const full = journeyScript(base, [{ ...post, route }], 'NBAI-MARK-9');
    const body = full.slice(full.indexOf('\n') + 1, full.lastIndexOf('NBAI_EOF'))
      .replace(`import playwright from '${TOOLS_DIR}/node_modules/playwright/index.js';`, `import playwright from '${PW}';`);
    const file = join(makeTempDir('nbai-journey-photo-'), 'run.mjs');
    writeFileSync(file, body);
    const { execFile } = await import('node:child_process');
    const stdout = await new Promise<string>((res, rej) => execFile(process.execPath, [file], { env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: BROWSERS }, timeout: 90_000 }, (e, out) => (e ? rej(e) : res(out))));
    return parseJourneyResults(stdout)[0];
  };

  it('🔴 a post form that needs a photo is given one, and the post survives a reload', async () => {
    const r = await run('/');
    expect(r.verdict).toBe('passed');
    expect(r.attached).toBe(1);
    expect(r.filled).toBe(1);
    expect(r.pressed).toBe('Share');
  }, 120_000);

  it('a required document the check cannot supply is unreachable, with the field named', async () => {
    const r = await run('/cv');
    expect(r.verdict).toBe('unreachable');
    expect(r.attached).toBe(0);
    expect(r.leftEmpty).toEqual(['file:resume']);
    expect(r.note.startsWith(JOURNEY_REQUIRED_LEFT_EMPTY_NOTE)).toBe(true);
    expect(summarizeJourneys([r]).ok).toBe(true);
  }, 120_000);

  it('an input that takes only JPEG is given a JPEG, not the PNG', async () => {
    const r = await run('/jpeg');
    expect(r.verdict).toBe('passed');
    expect(r.attached).toBe(1);
  }, 120_000);

  it('an input that takes only a type the check cannot make gets nothing', async () => {
    const r = await run('/gif');
    expect(r.attached).toBe(0);
    expect(r.verdict).toBe('unreachable');
    expect(r.leftEmpty).toEqual(['file:anim']);
  }, 120_000);

  it('an app that does not save is still a failed journey', async () => {
    const r = await run('/broken');
    expect(r.verdict).toBe('failed');
    expect(r.note).toBe('the item was submitted but never appeared on the page');
  }, 120_000);
});
