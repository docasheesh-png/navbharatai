// THE SAVED DATABASE ADDRESS DOES NOT EXIST — recorded once, and handed to the request notes (Q-3797).
//
// failedbr #2621 and #2622: both builds were wired to a saved address whose name was no longer found. Nothing said so at
// the start; the render check later read the browser's name-not-found line as a failed render and both builds ran into
// the cap. The probe (credentialProbe.ts → `addressGoneVerdict`) now tells it apart; this files it in the report and
// returns the key names the builder note carries. One call in the build route.
import { addressGoneKeyNames, type ProbeVerdict } from '../credentialProbe';

interface DiagSink { record(issue: { phase: string; severity: 'info' | 'warning' | 'error'; code: string; message: string; detail?: string; autoResolved?: boolean }): void }

/** Files SAVED_DATABASE_ADDRESS_GONE (a fact about the user's saved address, never an app blocker) and returns the key names. Never throws. */
export function recordSavedAddressGone(diag: DiagSink | null | undefined, verdicts: readonly ProbeVerdict[] | null | undefined): string[] {
  const names = addressGoneKeyNames(verdicts);
  if (names.length === 0) return [];
  try {
    diag?.record({
      phase: 'plan', severity: 'warning', code: 'SAVED_DATABASE_ADDRESS_GONE', autoResolved: true,
      message: `The database address saved for this app (${names.join(', ')}) does not exist: its name was not found while a control name was. The user and the builder were told at build start.`,
      detail: 'A fact about the saved address, not about the app or the platform. Fixed by the user in Keys & Secrets.',
    });
  } catch { /* a report line never changes a build */ }
  return names;
}
