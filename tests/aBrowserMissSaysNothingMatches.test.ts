// failedbr #2623 (Q-3805): a browser click on '.ig-back' waited 8 s for a control that was not on screen, then the builder
// sent the SAME click and waited 8 s more — the timeout error never said the selector matched nothing. A failed selector
// action now says when nothing on the page matches, so the next step looks instead of repeating the wait.
import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { BROWSER_ACTION_SCRIPT, browserActionPayload } from '../src/server/AgentV3/sandbox/EngineerAI/actuators/E2BActuator';

const PREVIEW = 'https://5173-example.e2b.app';

async function runAction(argv: string, matches: number, clickOk = false) {
  const files = new Map<string, string>();
  const fail = async () => { if (!clickOk) throw new Error('locator.click: Timeout 8000ms exceeded.'); };
  const page = {
    url: () => PREVIEW, setViewportSize: async () => {}, goto: async () => {}, evaluate: async () => 0,
    waitForTimeout: async () => {}, waitForLoadState: async () => {}, screenshot: async () => Buffer.from('png'),
    $: async () => null, $$: async () => Array.from({ length: matches }, () => ({})),
    click: fail, fill: fail, hover: fail, dblclick: fail, selectOption: fail,
  };
  const browser = { contexts: () => [{ pages: () => [page], addInitScript: async () => {} }] };
  const proc = { argv: ['node', 'script', argv], stdout: { write: () => {} }, stderr: { write: (t: string) => { throw new Error(t); } }, exit: () => {} };
  await vm.runInNewContext(BROWSER_ACTION_SCRIPT, { URL, Buffer, process: proc, require: (name: string) => {
    if (name === 'playwright') return { chromium: { connectOverCDP: async () => browser } };
    if (name === 'fs') return { writeFileSync: (p: string, t: unknown) => files.set(p, String(t)), appendFileSync: () => {} };
    throw new Error(name);
  } });
  return JSON.parse([...files.entries()].find(([p]) => p.endsWith('last-action.json'))![1]).result as string;
}

describe('a selector that matches nothing is named as such, so the same wait is not repeated', () => {
  it('#2623: click on .ig-back with nothing matching says 0 matches and to look first', async () => {
    const r = await runAction(browserActionPayload('click', { selector: '.ig-back' }, PREVIEW), 0);
    expect(r).toMatch(/^ERROR: /);
    expect(r).toContain('No element on this page matches ".ig-back" (0 matches)');
    expect(r).not.toContain('Timeout 8000ms');
  });
  it('every selector action gets the same note (type, hover, double_click, select_option)', async () => {
    for (const action of ['type', 'hover', 'double_click', 'select_option']) {
      const r = await runAction(browserActionPayload(action, { selector: '#missing', text: 'x' }, PREVIEW), 0);
      expect(r, action).toContain('(0 matches)');
    }
  });
  it('an element that exists but timed out (covered, disabled) keeps the plain error: no false "0 matches"', async () => {
    const r = await runAction(browserActionPayload('click', { selector: '.covered' }, PREVIEW), 1);
    expect(r).toMatch(/^ERROR: /);
    expect(r).not.toContain('0 matches');
  });
  it('a successful click is unchanged', async () => {
    expect(await runAction(browserActionPayload('click', { selector: '.go' }, PREVIEW), 1, true)).toBe('Clicked .go');
  });
});
