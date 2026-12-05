// AgentV3 — WHAT THE BUILD ACTUALLY READ FROM THE APP'S CONSOLE, ACROSS EVERY LOOP THAT READS IT (Q-3760).
//
// THE DEFECT. The claim audit (claimAudit.ts) compares "no console errors" / "the clean console confirms it" in
// the model's summary against two facts: was the console read, and how many errors were left in it. Both facts
// came from ONE place — the runtime auto-fix loop, which only runs when AGENTV3_AUTOFIX is on. The loops that
// read the SAME live-preview console on every build (the render rescue, the preview-verify loop and the
// last-chance proof) never reported what they read. So on an ordinary build the audit believed the console was
// never captured, even when the verify loop had just read it — and, in build report #2566, read an error in it.
// Widening the claim pattern on top of that would have told #2566's user "the console could not be captured"
// about a console that was captured and held an error: a wrong correction is worse than none.
//
// THE CLASS. A fact the audit trusts was owned by one reader while several readers existed. So every reader of
// the live-preview console now writes to this one ledger, and the audit asks the ledger, never a loop.
//
// THE RULES (each one is the existing discipline of the auto-fix loop, now applied to all of them):
//   • A read counts as a capture only when a real browser session answered it (`captured !== false`; an omitted
//     flag is the actuators' documented back-compat "captured") AND the app was actually up — a stopped server's
//     console is not the app's console, so it neither accuses the app nor vouches for it.
//   • An uncaptured read never erases an earlier capture: "we could not look this time" does not undo a look.
//   • The error count is the LATEST captured read's, in the order the reads happened — the final state of the
//     build. A mid-build number would accuse the summary of hiding an error a later repair already fixed.
//   • A captured read that carries no count (`errors` omitted) marks the console as read and keeps the last known
//     count, so a reader that only learns "the session answered" can never invent or erase an error.
//
// Deliberately NOT a reader here: the per-route page checks (a separate Playwright run through runCommand that
// skips the home page — a different browser and different pages) and the red-team fuzz (the console after
// hostile input, which is a finding about input handling, not a statement about the app's normal console).
//
// PURE. No I/O, no clock. Never throws.

export interface ConsoleRead {
  /** Did a real browser session answer, with the app up? */
  captured: boolean;
  /** Actionable error lines this read saw. Omitted = the read proved the session answered, count unknown. */
  errors?: number;
}

export interface ConsoleFacts {
  /** At least one reader actually read the app's console this build. */
  consoleCaptured: boolean;
  /** Actionable errors in the latest captured read (0 when none was captured). */
  consoleErrorsFound: number;
}

export interface ConsoleReadLedger {
  note(read: ConsoleRead): void;
  facts(): ConsoleFacts;
}

/** Was this actuator answer a real capture of a running app's console? (the actuators' `captured` contract) */
export function isAppConsoleCapture(cap: { captured?: boolean } | null | undefined, appWasDown = false): boolean {
  return !!cap && cap.captured !== false && !appWasDown;
}

export function createConsoleReadLedger(): ConsoleReadLedger {
  let captured = false;
  let errors = 0;
  return {
    note(read) {
      if (!read || !read.captured) return;
      captured = true;
      if (typeof read.errors === 'number' && Number.isFinite(read.errors) && read.errors >= 0) errors = Math.floor(read.errors);
    },
    facts() {
      return { consoleCaptured: captured, consoleErrorsFound: errors };
    },
  };
}
