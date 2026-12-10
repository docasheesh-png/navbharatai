// Q-3806, report 2624 (2026-12-08). An edit that removed the money lines from a home page ended with
// "playwright: FAIL (1/2 passed, 1 failed)" and the gate YELLOW. The report did not say WHICH test failed, so nobody
// could tell whether the app broke or a test still expected the text the user had just asked to remove. Every other
// framework's parser names its failing tests; the Playwright one read only the counts.
// Reversion: remove the name loop from the 'playwright' case and the first three tests fail.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseTestOutcome, testOutcomeRepairPrompt, type TestPlan } from '../src/server/AgentV3/testRunner';

const plan: TestPlan = { framework: 'playwright', command: 'npx playwright test', reason: 'test' };

// The list reporter's output for one pass and one failure, as Playwright prints it.
const LIST = `
Running 2 tests using 1 worker

  ✓  1 [chromium] › e2e/smoke.spec.ts:3:1 › home page renders (1.2s)
  ✘  2 [chromium] › e2e/smoke.spec.ts:9:1 › shows the fund balance (5.4s)

  1) [chromium] › e2e/smoke.spec.ts:9:1 › shows the fund balance ───────────────────────────────

    Error: expect(locator).toBeVisible() failed

    Locator: getByText('Fund balance')
    Expected: visible
    Timeout: 5000ms

      10 |   await page.goto('/');
    > 11 |   await expect(page.getByText('Fund balance')).toBeVisible();
         |                                                ^
        at /home/user/app/e2e/smoke.spec.ts:11:48

  1 failed
    [chromium] › e2e/smoke.spec.ts:9:1 › shows the fund balance ────────────────────────────────
  1 passed (8.1s)
`;

describe('a failed Playwright test is named', () => {
  it("the report's shape: 1 of 2 failed, and the summary says which", () => {
    const o = parseTestOutcome(plan, 1, LIST, '');
    expect([o.passed, o.failed, o.total]).toEqual([1, 1, 2]);
    expect(o.failingTests).toEqual(['[chromium] › e2e/smoke.spec.ts:9:1 › shows the fund balance']);
  });
  it('the passing test, the stack line and the code frame are not failures', () => {
    const o = parseTestOutcome(plan, 1, LIST, '');
    expect(o.failingTests.join('\n')).not.toMatch(/home page renders|smoke\.spec\.ts:11/);
  });
  it('no project name, a describe block, two failures, a .test.tsx file', () => {
    const out = `
  1) e2e/cart.spec.ts:12:3 › cart › adds an item ─────────────────
    Error: boom
  2) tests/login.test.tsx:4:1 › signs in ─────────────────────────
    Error: boom

  2 failed
    e2e/cart.spec.ts:12:3 › cart › adds an item ──────────────────
    tests/login.test.tsx:4:1 › signs in ──────────────────────────
  3 passed (4.0s)
`;
    const o = parseTestOutcome(plan, 1, out, '');
    expect(o.failingTests).toEqual(['e2e/cart.spec.ts:12:3 › cart › adds an item', 'tests/login.test.tsx:4:1 › signs in']);
    expect(o.failed).toBe(2);
  });
  it('a suite that passed names nothing', () => {
    const o = parseTestOutcome(plan, 0, '\n  ✓  1 [chromium] › e2e/smoke.spec.ts:3:1 › home page renders (1.2s)\n\n  1 passed (2.0s)\n', '');
    expect(o.ok).toBe(true);
    expect(o.failingTests).toEqual([]);
  });
  it('the repair prompt carries the name', () => {
    expect(testOutcomeRepairPrompt(parseTestOutcome(plan, 1, LIST, ''))).toContain('shows the fund balance');
  });
});

describe('the sibling the census found: Maven', () => {
  const mvn: TestPlan = { framework: 'maven', command: 'mvn test', reason: 'test' };
  it('Surefire 3 and Surefire 2 lines both name the test; the per-class summary line does not', () => {
    const out = `
[ERROR] Tests run: 3, Failures: 1, Errors: 1, Skipped: 0, Time elapsed: 0.05 s <<< FAILURE! - in com.shop.CartTest
[ERROR] com.shop.CartTest.addsAnItem -- Time elapsed: 0.012 s <<< FAILURE!
[ERROR] totals(com.shop.CartTest)  Time elapsed: 0.003 s  <<< ERROR!
`;
    const o = parseTestOutcome(mvn, 1, out, '');
    expect(o.failingTests).toEqual(['com.shop.CartTest.addsAnItem', 'totals(com.shop.CartTest)']);
    expect(o.failed).toBe(2);
  });
});

describe('🔒 census: every framework the parser knows names its failing tests', () => {
  it('each case in parseTestOutcome pushes to failingTests', () => {
    const src = readFileSync(join(__dirname, '../src/server/AgentV3/testRunner.ts'), 'utf8');
    const body = src.slice(src.indexOf('export function parseTestOutcome('));
    const cases = [...body.matchAll(/\n    case '([a-z-]+)': \{([\s\S]*?)\n      break;\n    \}/g)];
    expect(cases.length).toBeGreaterThanOrEqual(4);
    const silent = cases.filter((c) => !c[2].includes('failingTests.push')).map((c) => c[1]);
    expect(silent).toEqual([]);
  });
});
