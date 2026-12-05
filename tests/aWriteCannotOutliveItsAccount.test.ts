/**
 * Q-3730 — a write that began before account deletion cannot land after it.
 *
 * Found while fixing Q-3703 (#4616): a signing-key import or generate request already in flight in another tab
 * when the account is deleted could still save a key AFTER the erase. The class is wider than signing keys —
 * any request verified before DELETE /api/profile could write after the eraser for its collection — so the fix
 * is one marker read two ways (`accountErasure.ts`):
 *   1. every NEW request is refused centrally: `readSessionCutoff` says no session of a marked account is current;
 *   2. an IN-FLIGHT writer re-reads the marker inside its own transaction and is refused (410), including when the
 *      marker lands between its read and its commit.
 * What this locks:
 *   A. the marker turns into "no session is current", and nothing else does;
 *   B. a key save / build start with the marker present writes NOTHING (no key, no event, no job);
 *   C. the exact race: the marker written AFTER the save read it and BEFORE it committed — the save is refused;
 *   D. export / delete / sign write their event only while the key row exists (no event after the erase);
 *   E. the routes answer 410 with the one shared wording;
 *   F. DELETE /api/profile writes the marker BEFORE any eraser, refuses to start without it, and lifts it when it
 *      stops early with the account kept;
 *   G. CENSUS: every row-creating write in the native build store sits behind the marker or behind its key row.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { captureRoutes, mockRes } from './helpers/routeTestUtils';
import { NativeBuildFirestore } from './helpers/nativeBuildFirestore';

const who = { uid: 'user-a' as string | null };
vi.mock('../src/server/lib/authMiddleware', () => ({
  verifyFirebaseIdentity: async () => (who.uid ? { uid: who.uid, email: null, emailVerified: false } : null),
}));
vi.mock('../src/server/lib/mobileBuild/nativeBuildRunner', async (orig) => {
  const real = await orig<typeof import('../src/server/lib/mobileBuild/nativeBuildRunner')>();
  return { ...real, startNativeBuildSweeper: () => {} };
});

import * as store from '../src/server/lib/mobileBuild/nativeBuildStore';
import { registerMobileBuildRoutes } from '../src/server/routes/mobileBuilds';
import { AccountErasureError, ACCOUNT_ERASURE_ANSWER, refuseWriteIfAccountErasing } from '../src/server/lib/accountErasure';
import { ACCOUNT_ERASURE_FIELD, SESSION_REVOCATIONS_COLLECTION, accountErasureStarted, sessionTokenIsCurrent } from '../src/server/lib/sessionRevocation';
import type { NativeBuildJob } from '../src/server/lib/mobileBuild/types';

const ENV = { MOBILE_NATIVE_BUILD_ENABLED: 'on', E2B_API_KEY: 'k', MOBILE_NATIVE_BUILD_TEMPLATE: 'tpl', MOBILE_BUILD_ARTIFACT_BUCKET: 'bucket-x', SECRET_ENCRYPTION_KEY: 'unit-test-key-0123456789abcdef!!' };
const routes = captureRoutes(registerMobileBuildRoutes);
const call = async (key: string, req: Record<string, unknown> = {}) => {
  const res = mockRes() as any;
  const handler = routes.get(key);
  if (!handler) throw new Error(`no route ${key}`);
  await handler({ headers: {}, query: {}, params: {}, body: {}, ...req }, res);
  return res;
};
const KEY = { keystore: Buffer.from('KEYSTORE'), storePassword: 'sp', keyPassword: 'kp', alias: 'upload', certSha256: 'AB:CD', source: 'generated' as const };
const job = (userId: string): NativeBuildJob => ({ id: `nb_${userId}`, userId, state: 'preparing' } as unknown as NativeBuildJob);

let db: NativeBuildFirestore;
const markErasing = (uid: string) => db.collection(SESSION_REVOCATIONS_COLLECTION).doc(uid).set({ revokeTime: 0, [ACCOUNT_ERASURE_FIELD]: 1_764_000_000_000 });

beforeEach(() => {
  Object.assign(process.env, ENV);
  db = new NativeBuildFirestore();
  store.setNativeBuildDbForTests(db as any);
  who.uid = 'user-a';
});

describe('A. the marker means "no session is current", and only the marker does', () => {
  it('reads a positive integer start time as started, and nothing else', () => {
    expect(accountErasureStarted({ [ACCOUNT_ERASURE_FIELD]: 1_764_000_000_000 })).toBe(true);
    for (const v of [null, undefined, 0, -1, 1.5, '1764000000000', true]) expect(accountErasureStarted({ [ACCOUNT_ERASURE_FIELD]: v })).toBe(false);
    expect(accountErasureStarted(undefined)).toBe(false);
  });
  it('the cutoff a marked account is given refuses even a sign-in made this second', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(sessionTokenIsCurrent({ auth_time: now }, Number.MAX_SAFE_INTEGER)).toBe(false);
  });
  it('readSessionCutoff turns the marker into that cutoff (source guard: checked before the revokeTime read)', () => {
    const src = readFileSync('src/server/lib/sessionRevocation.ts', 'utf8');
    const fn = src.slice(src.indexOf('export async function readSessionCutoff'), src.indexOf('export function sessionTokenIsCurrent'));
    expect(fn).toMatch(/if \(accountErasureStarted\(snap\.data\(\)\)\) return Number\.MAX_SAFE_INTEGER;/);
    expect(fn.indexOf('accountErasureStarted')).toBeLessThan(fn.indexOf('revokeTime'));
  });
  it('a sign-out-everywhere during deletion cannot wipe the marker (the rate bucket merges)', () => {
    const src = readFileSync('src/server/lib/sessionRevocation.ts', 'utf8');
    expect(src).toMatch(/tx\.set\(ref, \{ revokeTime: old\.revokeTime \?\? 0, window, count: used \+ 1 \}, \{ merge: true \}\)/);
  });
});

describe('B. with the marker down, nothing is created', () => {
  it('a key save is refused and leaves no key and no event', async () => {
    await markErasing('user-a');
    await expect(store.saveKey('user-a', 'com.a.app', KEY, { replace: false })).rejects.toBeInstanceOf(AccountErasureError);
    expect(db.rows(store.KEYS)).toEqual([]);
    expect(db.rows(store.KEY_EVENTS)).toEqual([]);
  });
  it('a build start is refused and leaves no job row', async () => {
    await markErasing('user-a');
    await expect(store.createJobIfAbsent(job('user-a'))).rejects.toBeInstanceOf(AccountErasureError);
    expect(db.rows(store.BUILDS)).toEqual([]);
  });
  it('another account is untouched by one account\'s marker', async () => {
    await markErasing('user-a');
    expect((await store.saveKey('user-b', 'com.b.app', KEY, { replace: false })).ok).toBe(true);
    expect((await store.createJobIfAbsent(job('user-b'))).created).toBe(true);
    expect(db.rows(store.KEY_EVENTS).map((e) => e.event)).toEqual(['generated']);
  });
  it('the guard fails closed on an empty uid', async () => {
    await expect(refuseWriteIfAccountErasing({ get: async () => ({ exists: false, data: () => undefined }) }, db as any, '')).rejects.toBeInstanceOf(AccountErasureError);
  });
});

describe('C. the exact race: the marker lands between the save\'s read and its commit', () => {
  it('the transaction re-runs, sees the marker and saves nothing', async () => {
    const run = db.runTransaction.bind(db);
    let interleaved = false;
    (db as any).runTransaction = (fn: (tx: any) => Promise<unknown>) => run(async (tx: any) => {
      const out = await fn(tx);
      if (!interleaved) { interleaved = true; await markErasing('user-a'); } // DELETE /api/profile starts now
      return out;
    });
    await expect(store.saveKey('user-a', 'com.a.app', KEY, { replace: false })).rejects.toBeInstanceOf(AccountErasureError);
    expect(interleaved).toBe(true);
    expect(db.rows(store.KEYS)).toEqual([]);
    expect(db.rows(store.KEY_EVENTS)).toEqual([]);
  });
  it('a save that committed BEFORE the marker is an ordinary row, which the eraser after the marker sweeps', async () => {
    expect((await store.saveKey('user-a', 'com.a.app', KEY, { replace: false })).ok).toBe(true);
    expect(db.rows(store.KEYS)).toHaveLength(1);
    expect(db.rows(store.KEY_EVENTS).map((e) => e.event)).toEqual(['generated']);
  });
});

describe('D. export, delete and sign write their event only while the key exists', () => {
  it('after the key rows are erased, none of them leaves an event behind', async () => {
    await store.saveKey('user-a', 'com.a.app', KEY, { replace: false });
    for (const id of [...db.data.get(store.KEYS)!.keys()]) await db.collection(store.KEYS).doc(id).delete(); // the eraser
    const before = db.rows(store.KEY_EVENTS).length;
    expect(await store.exportKey('user-a', 'com.a.app')).toBeNull();
    expect(await store.deleteKey('user-a', 'com.a.app')).toBe(false);
    expect(await store.openKeyForSigning('user-a', 'com.a.app', 'nb_x')).toBeNull();
    expect(db.rows(store.KEY_EVENTS)).toHaveLength(before);
  });
  it('while the key exists, delete removes it and records the event in the same commit', async () => {
    await store.saveKey('user-a', 'com.a.app', KEY, { replace: false });
    expect(await store.deleteKey('user-a', 'com.a.app')).toBe(true);
    expect(db.rows(store.KEYS)).toEqual([]);
    expect(db.rows(store.KEY_EVENTS).map((e) => e.event)).toEqual(['generated', 'deleted']);
    expect((await store.exportKey('user-b', 'com.a.app'))).toBeNull();
  });
});

describe('E. the routes say what happened', () => {
  it('generate answers 410 with the shared wording, and saves nothing', async () => {
    await markErasing('user-a');
    const res = await call('POST /api/mobile-builds/signing-key/generate', { body: { appId: 'com.new.app', appName: 'New', consent: true, confirmNeverPublished: true } });
    expect(res.statusCode).toBe(410);
    expect(res.body).toEqual({ ...ACCOUNT_ERASURE_ANSWER });
    expect(db.rows(store.KEYS)).toEqual([]);
  });
  it('a store failure on save is a 502 that says nothing was saved — never a hang or a 500', async () => {
    (db as any).runTransaction = async () => { throw new Error('UNAVAILABLE'); };
    const res = await call('POST /api/mobile-builds/signing-key/generate', { body: { appId: 'com.new.app', appName: 'New', consent: true, confirmNeverPublished: true } });
    expect(res.statusCode).toBe(502);
    expect(res.body.code).toBe('save-unavailable');
  });
  it('the build runner turns the refusal into a 410, not a thrown error (source guard)', () => {
    const src = readFileSync('src/server/lib/mobileBuild/nativeBuildRunner.ts', 'utf8');
    expect(src).toMatch(/if \(isAccountErasureError\(e\)\) return \{ ok: false, status: 410, body: \{ \.\.\.ACCOUNT_ERASURE_ANSWER \} \};/);
  });
});

describe('F. DELETE /api/profile puts the marker down first', () => {
  const src = readFileSync('src/server/routes/profile.ts', 'utf8');
  const route = src.slice(src.indexOf("app.delete('/api/profile',"));
  it('marks before the first eraser, and refuses to start when it cannot', () => {
    const mark = route.indexOf('await marker.mark(identity.uid');
    expect(mark).toBeGreaterThan(0);
    for (const eraser of ['proAttachmentStore.erase(', 'deleteUserDerivedIdData(', 'eraseUserSnapshots(', 'deleteUserData(db', 'deleteAuthAccount(']) {
      expect(route.indexOf(eraser), eraser).toBeGreaterThan(mark);
    }
    expect(route.slice(0, route.indexOf('proAttachmentStore.erase('))).toMatch(/Nothing was removed/);
  });
  it('lifts it on both early stops that keep the account', () => {
    const attachmentFail = route.slice(route.indexOf('await proAttachmentStore.erase('), route.indexOf('Private attachment removal could not complete'));
    expect(attachmentFail).toMatch(/await unmark\(\);/);
    const catchAll = route.slice(route.lastIndexOf('} catch (err: any) {'), route.indexOf("'account deletion'"));
    expect(catchAll).toMatch(/await unmark\(\);/);
  });
});

describe('G. census: every row-creating write in the native build store is guarded', () => {
  const src = readFileSync('src/server/lib/mobileBuild/nativeBuildStore.ts', 'utf8');
  it('no write outside a transaction can create a row (no bare add / set on a collection)', () => {
    expect(src).not.toMatch(/\.collection\([^)]*\)\.add\(/);
    expect(src).not.toMatch(/\.doc\([^)]*\)\.set\(/);
    expect(src).not.toMatch(/recordKeyEvent/);
  });
  it('every transaction that sets or creates a row first proves the account or its key row', () => {
    const bodies = src.split('runTransaction(').slice(1).map((b) => b.slice(0, b.indexOf('\n  });')));
    expect(bodies.length).toBeGreaterThanOrEqual(8);
    for (const body of bodies) {
      if (!/t\.(set|create)\(/.test(body)) continue;
      const guarded = /refuseWriteIfAccountErasing\(t, db\(\), /.test(body) || /if \(!snap\.exists\) return (null|false);/.test(body);
      expect(guarded, body.slice(0, 160)).toBe(true);
    }
  });
});
