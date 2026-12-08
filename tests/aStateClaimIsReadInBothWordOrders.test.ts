// A "GOOD STATE" CLAIM IS READ IN BOTH WORD ORDERS, AND JUDGED AGAINST WHAT EVERY CONSOLE READER SAW (Q-3760).
//
// Build report #2566's reply ended "The clean console confirms it." Two defects let it through, and the order of the
// fix matters:
//   1. The claim audit's console facts came from the opt-in runtime auto-fix loop alone, so the preview-verify
//      loop's reads (which run on every build, and in #2566 saw an error) never reached it. Widening the pattern
//      first would have told that user "the console could not be captured" about a console that was read.
//   2. Every console pattern was noun-first ("console is clean"); the adjective form ("the clean console") is the
//      same claim. The same gap sat in the typecheck, build and preview claims — the census below holds all four.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditSummaryClaims, consoleCleanClaimed, typecheckCleanClaimed, buildCleanClaimed, previewRendersClaimed, type MeasuredFacts } from '../src/server/AgentV3/claimAudit';
import { createConsoleReadLedger, isAppConsoleCapture } from '../src/server/AgentV3/consoleReadLedger';

const REAL = 'The clean console confirms it.'; // build report #2566 (7ac680e1), verbatim
const base: MeasuredFacts = { consoleCaptured: false, screenshotTaken: true, previewVerified: true };
const kinds = (summary: string, facts: Partial<MeasuredFacts>) => auditSummaryClaims(summary, { ...base, ...facts }).map((c) => c.kind);

describe('#2566\'s real sentence, against each thing the console could have shown', () => {
  it('captured and clean — the claim stands, nothing is corrected', () => {
    const k = kinds(REAL, { consoleCaptured: true, consoleErrorsFound: 0 });
    expect(k).not.toContain('console-clean');
    expect(k).not.toContain('console-clean-but-errors');
  });
  it('captured and holding an error — the claim is corrected as false, never as "unread"', () => {
    const c = auditSummaryClaims(REAL, { ...base, consoleCaptured: true, consoleErrorsFound: 1 });
    expect(c.map((x) => x.kind)).toEqual(['console-clean-but-errors']);
    expect(c[0].measured).toMatch(/WAS read on this run and 1 error remained/);
  });
  it('never captured — the claim is corrected as unverified', () => {
    const c = auditSummaryClaims(REAL, { ...base, consoleCaptured: false });
    expect(c.map((x) => x.kind)).toEqual(['console-clean']);
    expect(c[0].measured).toMatch(/could not be captured/);
  });
});

describe('the console facts come from every reader of the live console (consoleReadLedger)', () => {
  it('a verify-loop read alone makes the console captured, with its count', () => {
    const l = createConsoleReadLedger();
    expect(l.facts()).toEqual({ consoleCaptured: false, consoleErrorsFound: 0 });
    l.note({ captured: isAppConsoleCapture({ captured: true }), errors: 1 }); // #2566: the verify loop read an error
    expect(l.facts()).toEqual({ consoleCaptured: true, consoleErrorsFound: 1 });
    expect(kinds(REAL, l.facts())).toEqual(['console-clean-but-errors']);
  });
  it('the LATEST captured read decides the count — a later clean read clears an earlier error', () => {
    const l = createConsoleReadLedger();
    l.note({ captured: true, errors: 2 });
    l.note({ captured: true, errors: 0 });
    expect(l.facts()).toEqual({ consoleCaptured: true, consoleErrorsFound: 0 });
  });
  it('an uncaptured read never erases a capture, and a count-less capture keeps the last count', () => {
    const l = createConsoleReadLedger();
    l.note({ captured: true, errors: 3 });
    l.note({ captured: false, errors: 0 });
    l.note({ captured: true });
    expect(l.facts()).toEqual({ consoleCaptured: true, consoleErrorsFound: 3 });
  });
  it('no live session, or a stopped server, is not a capture of the app\'s console', () => {
    expect(isAppConsoleCapture({ captured: false })).toBe(false);
    expect(isAppConsoleCapture({ captured: true }, true)).toBe(false);
    expect(isAppConsoleCapture({})).toBe(true); // omitted = captured, the actuators' documented back-compat
    expect(isAppConsoleCapture(null)).toBe(false);
  });
});

describe('the build route reports every render check\'s console read to the ledger', () => {
  const route = readFileSync(join(__dirname, '..', 'src/server/routes/agentv3.ts'), 'utf8');
  it('rescue, verify loop and last-chance proof read through the one closure that notes the read', () => {
    expect(route).toMatch(/consoleErrs = await readJudgedConsole\(rescueCheckStartedAt, verdict\)/);
    expect(route).toMatch(/consoleErrs = await readJudgedConsole\(verifyCheckStartedAt, verdict\)/);
    expect(route).toMatch(/consoleErrs = await readJudgedConsole\(proofStartedAt, verdict\)/);
    expect(route).toMatch(/consoleReads\.note\(\{ captured: isAppConsoleCapture\(cap, verdict\.serverDown === true\), errors: judged\.length \}\)/);
    // No render check may read the console around the ledger again.
    expect(route).not.toMatch(/renderJudgingConsole\(filterActionableErrors\(\(await actuator\.getConsoleErrors/);
  });
  it('the auto-fix loop writes to the same ledger, and the audit reads the ledger', () => {
    expect(route).toMatch(/consoleReads\.note\(\{ captured: isAppConsoleCapture\(fin,/);
    expect(route).toContain('consoleCaptured: consoleReads.facts().consoleCaptured,');
    expect(route).toContain('consoleErrorsFound: consoleReads.facts().consoleErrorsFound,');
    expect(route).not.toMatch(/runtimeCaptureAvailable|runtimeErrorsRemaining/);
  });
});

// Each claim: sentences in the NOUN-FIRST order and in the ADJECTIVE-FIRST order, and the facts that make it a
// contradiction. A new "good state" pattern in claimAudit.ts must add a row here (census below).
const CENSUS: Record<string, { claimed: (t: string) => boolean; facts: Partial<MeasuredFacts>; kind: string; nounFirst: string[]; adjectiveFirst: string[] }> = {
  CONSOLE_CLEAN: {
    claimed: consoleCleanClaimed, facts: { consoleCaptured: false }, kind: 'console-clean',
    nounFirst: ['The console is clean.', 'No errors in the console.', 'The console was clean after the fix.', 'The browser console stayed empty.', 'The console showed no errors.'],
    adjectiveFirst: [REAL, 'It rendered with a clean console.', 'A real browser loaded it with an error-free console.', 'Clean browser console, no warnings.'],
  },
  TYPECHECK_CLEAN: {
    claimed: typecheckCleanClaimed, facts: { typecheckRan: false }, kind: 'typecheck-clean',
    nounFirst: ['The typecheck passes.', 'TypeScript compiles cleanly.'],
    adjectiveFirst: ['A clean typecheck confirms the types.', 'Got a passing tsc run.', 'A successful TypeScript check.'],
  },
  BUILD_CLEAN: {
    claimed: buildCleanClaimed, facts: { prodBuildFailed: true }, kind: 'build-clean-but-failed',
    nounFirst: ['The build is clean.', 'Game build clean hai.', 'The production build passed.'],
    adjectiveFirst: ['A clean build confirms it.', 'Green production build.', 'It ends on a successful build.'],
  },
  PREVIEW_RENDERS: {
    claimed: previewRendersClaimed, facts: { previewVerified: false }, kind: 'preview-renders',
    nounFirst: ['The preview is working.', 'The app is rendering.'],
    adjectiveFirst: ['You now have a working preview.', 'Here is the working live preview.'],
  },
};

describe('every good-state claim is read in BOTH word orders', () => {
  for (const [name, row] of Object.entries(CENSUS)) {
    for (const s of [...row.nounFirst, ...row.adjectiveFirst]) {
      it(`${name}: "${s}"`, () => {
        expect(row.claimed(s)).toBe(true);
        expect(kinds(s, row.facts)).toContain(row.kind);
      });
    }
  }

  it('census: every *_CLEAN / PREVIEW_RENDERS pattern in claimAudit.ts has a row here and an adjective-first form there', () => {
    const src = readFileSync(join(__dirname, '..', 'src/server/AgentV3/claimAudit.ts'), 'utf8');
    const patterns = [...src.matchAll(/^const ([A-Z_]+_CLEAN|PREVIEW_RENDERS) = new RegExp/gm)].map((m) => m[1]);
    expect(patterns.length).toBeGreaterThanOrEqual(4);
    for (const p of patterns) {
      expect(Object.keys(CENSUS), `${p} has no both-orders census row`).toContain(p);
      expect(src, `${p} has no adjective-first (_STATED) forms`).toMatch(new RegExp(`^const ${p}_STATED: readonly RegExp\\[\\] = \\[`, 'm'));
      expect(CENSUS[p].adjectiveFirst.length).toBeGreaterThan(0);
    }
  });
});

describe('a negated, conditional or questioned state is NOT a claim (precision first)', () => {
  const honest = [
    'I could not confirm a clean console on this run.',
    'Once the console is clean, the app is ready.',
    'Is the console clean?',
    'The console was not clean: two errors remain.',
    'We need a clean build before publishing.',
    'A clean typecheck is not confirmed yet.',
    'The clean console could not be verified on this run.',
    'Open the live preview to see it.',
  ];
  for (const s of honest) {
    it(`"${s}"`, () => {
      expect(kinds(s, { consoleCaptured: false, typecheckRan: false, prodBuildFailed: true, previewVerified: false })).toEqual([]);
    });
  }
});
