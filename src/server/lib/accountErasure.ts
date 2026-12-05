// Q-3730 — a write that BEGAN before account deletion must not land AFTER it.
//
// The race: a request verified a moment before DELETE /api/profile (another tab importing a signing key, a
// native build being started) is still running while the erasers sweep the user's collections. If its write
// commits after the eraser for that collection has run, it re-creates a user-scoped row for an account that no
// longer exists — data the user asked us to erase, kept with nothing left that points at it.
//
// The fix has two halves, and both read ONE marker (`ACCOUNT_ERASURE_FIELD` on `session_revocations/{uid}`):
//   1. NEW requests: `readSessionCutoff` treats a marked account as having no current session, so every route
//      that verifies identity refuses it from the moment the marker is written. That is the whole app, centrally.
//   2. IN-FLIGHT requests (verified before the marker): a user-scoped writer re-reads the marker INSIDE its write
//      transaction (`refuseWriteIfAccountErasing`). Firestore re-runs a transaction whose read document changed
//      before commit, so either the write commits BEFORE the marker (and the eraser that runs after the marker
//      sweeps it) or it sees the marker and is refused. There is no third ordering.
//
// The marker is written FIRST by DELETE /api/profile, before anything is erased, and is retained with the rest of
// `session_revocations` (a UID and a timestamp — nothing else). If the deletion stops early with the account
// kept so the user can retry, the route clears it again.
import { doc, getServerDb, runTransaction } from './serverDb';
import { ACCOUNT_ERASURE_FIELD, SESSION_REVOCATIONS_COLLECTION, accountErasureStarted } from './sessionRevocation';

/** Thrown by a user-scoped writer when the account's deletion has started. Routes answer it with 410. */
export class AccountErasureError extends Error {
  readonly status = 410;
  readonly code = 'account-deleted';
  constructor() {
    super('This account is being deleted, so nothing new can be saved to it.');
    this.name = 'AccountErasureError';
  }
}

export function isAccountErasureError(e: unknown): e is AccountErasureError {
  return e instanceof AccountErasureError;
}

/** The 410 body every route sends for a refused write, so the wording is one place. */
export const ACCOUNT_ERASURE_ANSWER = Object.freeze({
  error: 'This account is being deleted, so nothing new can be saved to it.',
  code: 'account-deleted',
});

/** Minimal transaction surface: the admin SDK's and the test doubles' both satisfy it. */
export interface ErasureTx {
  get(ref: unknown): Promise<{ exists: boolean | (() => boolean); data(): Record<string, unknown> | undefined }>;
}
/** Minimal database surface for the marker's document reference. */
export interface ErasureDb {
  collection(name: string): { doc(id: string): unknown };
}

/**
 * Read the erasure marker INSIDE the caller's write transaction and refuse if deletion has started. Call it
 * before the transaction's writes (Firestore requires every read first). Fails CLOSED on a missing uid.
 */
export async function refuseWriteIfAccountErasing(tx: ErasureTx, db: ErasureDb, uid: string): Promise<void> {
  if (!uid) throw new AccountErasureError();
  const snap = await tx.get(db.collection(SESSION_REVOCATIONS_COLLECTION).doc(uid));
  const exists = typeof snap.exists === 'function' ? snap.exists() : snap.exists;
  if (exists && accountErasureStarted(snap.data())) throw new AccountErasureError();
}

export interface AccountErasureMarker {
  mark(uid: string, nowMs: number): Promise<void>;
  clear(uid: string): Promise<void>;
}

/** The production marker store. `null` when the database is unavailable — the route then refuses to start. */
export function accountErasureMarker(): AccountErasureMarker | null {
  const db = getServerDb();
  if (!db) return null;
  return {
    mark: (uid, nowMs) => runTransaction(db, async (tx) => {
      if (!uid || !Number.isSafeInteger(nowMs) || nowMs <= 0) throw new Error('Invalid erasure marker');
      const ref = doc(db, SESSION_REVOCATIONS_COLLECTION, uid);
      const snap = await tx.get(ref);
      const old = snap.exists() ? snap.data() : {};
      // Keep the cutoff the document already carries (the session check fails closed on a missing one).
      tx.set(ref, { revokeTime: old?.revokeTime ?? 0, [ACCOUNT_ERASURE_FIELD]: nowMs }, { merge: true });
    }),
    clear: (uid) => runTransaction(db, async (tx) => {
      const ref = doc(db, SESSION_REVOCATIONS_COLLECTION, uid);
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      tx.set(ref, { [ACCOUNT_ERASURE_FIELD]: null }, { merge: true });
    }),
  };
}
