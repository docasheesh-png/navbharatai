/**
 * User profile routes.
 *
 * GET  /api/profile          — fetch profile + wallet balance + monthly AI spend
 * PUT  /api/profile          — update display name / bio / phone / photo URL
 * PUT  /api/profile/budget   — set or clear the monthly spend budget (INR)
 * GET  /api/profile/history  — build history, filterable by period/date range
 *
 * All routes require a valid Firebase ID token (Bearer header).
 */
import type { Express, Request, Response } from 'express';
// ADMIN-SDK binding (bypasses security rules) — see serverDb.ts. Reads user_token_wallets (owner-only).
import { getServerDb as getDb } from '../lib/serverDb';
import { firestoreWalletReader } from '../AgentV3/WalletBalance';
import { maskWalletForView, freeProgramPaused } from '../lib/freeProgram';
import { verifyFirebaseToken, verifyFirebaseIdentity, deleteAuthAccount, rateLimiter } from '../lib/authMiddleware';
import { proAttachmentStore } from '../lib/proAttachmentStore';
import { getRetentionDb, deleteUserData } from '../lib/DataRetentionManager';
import { accountErasureMarker } from '../lib/accountErasure';
import { deleteUserDerivedIdData, LEGACY_HISTORY_ERASURE_LIMITATION, WORKSPACE_OWNERSHIP_ERASURE_LIMITATION } from '../lib/derivedIdErase';
import { deleteUserWorkspaceData } from '../lib/workspaceDataErase';
import { eraseUserSnapshots, liveSnapshotEraseDeps } from '../lib/snapshotErase';
import { eraseUserWorkspaceAssetObjects, unconfirmedWorkspaceAssetEraseReport } from '../lib/workspaceAssetErase';
import { eraseUserProofPictures } from '../AgentV3/gameProofPictures';
import { eraseSyncedWorkspace, type SyncEraseFirestore } from '../lib/syncWorkspaceErase';
import { deIdentifyPublishedListings, getListingDb } from '../lib/publishedListingErase';
import { navStoreApkObjects } from '../lib/navStoreStore';
import { eraseUserShareHtml } from '../lib/ShareStore';
import { eraseUserZipUploadChunks } from '../lib/zipUploadStore';
import { eraseUserNativeArtifacts } from '../lib/mobileBuild/nativeArtifactStore';
import { sendSafeError } from '../lib/httpError';
import { userProfileStore } from '../lib/UserProfileStore';
import { userBuildHistoryStore, type BuildHistoryQuery } from '../lib/UserBuildHistoryStore';
import { userCostStore } from '../lib/UserCostStore';
import { buildCostAlertReport } from '../lib/CostAlertEngine';
import { usdToInr } from '../lib/UsdInrRate';
import { adultPreferenceFrom, ADULT_CONFIRMATIONS } from '../../lib/adultContent';
import { audit } from '../lib/audit';
import { parseAcceptanceRequest, recordTermsAcceptance } from '../lib/termsAcceptance';
import { scanProfanity } from '../lib/pollinationsGuard';
import { publicCreatorId, forgetCreator } from '../lib/storeCreator';
import { forgetPerson } from '../lib/appMartSocialStore';
import {
  parseAvatarUpload, checkAvatar, saveAvatar, deleteAvatar, avatarUrl, AvatarStoreUnavailable,
} from '../lib/profileAvatar';

/**
 * A name or bio other people will read (App Mart profiles, comments, likers) — the same word list the
 * comments use (admin 2026-10-01: the App Mart profile is now editable in place). PURE.
 */
export function profileTextAbuse(fields: { displayName?: unknown; bio?: unknown }): string | null {
  for (const v of [fields.displayName, fields.bio]) {
    if (typeof v === 'string' && v.trim() && !scanProfanity(v).ok) {
      return 'Your name or bio has a word that is not allowed on a public profile. Please change it and save again.';
    }
  }
  return null;
}

/** A name or photo changed: the next App Mart read of this person must be fresh, on this server at least. */
function forgetPublicProfile(uid: string): void {
  try { forgetPerson(uid); forgetCreator(uid); } catch { /* best-effort */ }
}

export function registerProfileRoutes(app: Express): void {
  // ── GET /api/profile ──────────────────────────────────────────────────────────
  app.get('/api/profile', async (req: Request, res: Response) => {
    const userId = await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });

    const [profile, walletSnap, monthlyUsage] = await Promise.all([
      userProfileStore.get(userId),
      fetchWallet(userId),
      userCostStore.get(userId),
    ]);

    return res.json({
      profile: profile ?? {
        userId,
        displayName: '',
        bio: '',
        phone: '',
        photoUrl: '',
        budgetLimitInr: 0,
        updatedAt: 0,
        createdAt: 0,
      },
      // The +18 setting, normalised — the client never has to interpret a missing field, and an
      // unreadable value arrives as OFF rather than as something the screen has to guess about.
      adult: adultPreferenceFrom({ optedIn: profile?.adultOptIn, optedInAt: profile?.adultOptInAt }),
      wallet: walletSnap
        ? {
            remainingBalance: walletSnap.remaining_balance ?? 0,
            totalBalance: walletSnap.total_balance ?? 0,
            tokenBalance: walletSnap.tokenBalance ?? 0,
            lastRechargeAt: walletSnap.lastRechargeAt ?? null,
          }
        : null,
      monthlyAiSpend: monthlyUsage ?? {
        month: new Date().toISOString().slice(0, 7),
        totalBuilds: 0,
        totalCostUsd: 0,
        updatedAt: 0,
      },
    });
  });

  // ── PUT /api/profile ──────────────────────────────────────────────────────────
  app.put('/api/profile', async (req: Request, res: Response) => {
    const userId = await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });

    const { displayName, bio, phone, photoUrl } = req.body ?? {};
    const update: Record<string, string> = {};
    if (typeof displayName === 'string') update.displayName = displayName.trim().slice(0, 80);
    if (typeof bio === 'string') update.bio = bio.trim().slice(0, 300);
    if (typeof phone === 'string') update.phone = phone.trim().slice(0, 20);
    if (typeof photoUrl === 'string') update.photoUrl = photoUrl.trim().slice(0, 500);

    if (Object.keys(update).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update.' });
    }
    const abuse = profileTextAbuse(update);
    if (abuse) return res.status(400).json({ error: abuse });

    await userProfileStore.update(userId, update);
    forgetPublicProfile(userId);
    return res.json({ ok: true });
  });

  // ── PUT /api/profile/budget ───────────────────────────────────────────────────
  // ── POST/DELETE /api/profile/photo ────────────────────────────────────────────
  // An uploaded profile photo (profileAvatar.ts): checked by its real bytes, checked for nudity before
  // it is saved (a check that cannot run refuses), stored under the public creator code and served by
  // GET /api/app-mart/avatar/:creatorId. Rate-limited because every upload costs a vision call.
  const photoLimiter = rateLimiter({ name: 'profile-photo', authed: 20, anon: 5, noun: 'photo uploads' });
  app.post('/api/profile/photo', photoLimiter, async (req: Request, res: Response) => {
    const userId = await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });
    const parsed = parseAvatarUpload((req.body ?? {}).dataUrl);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const verdict = await checkAvatar(parsed.mime, parsed.bytes);
    if (verdict === 'unsafe') {
      return res.status(400).json({ error: 'This photo cannot be used on a public profile. Please choose a different one.' });
    }
    if (verdict !== 'safe') {
      return res.status(503).json({ error: 'The photo could not be checked right now, so it was not saved. Please try again in a moment.' });
    }
    try {
      const creatorId = publicCreatorId(userId);
      const version = await saveAvatar(creatorId, userId, parsed.mime, parsed.bytes);
      const photoUrl = avatarUrl(creatorId, version);
      await userProfileStore.update(userId, { photoUrl });
      forgetPublicProfile(userId);
      return res.json({ ok: true, photoUrl });
    } catch (e) {
      if (e instanceof AvatarStoreUnavailable) return res.status(503).json({ error: 'The photo could not be saved right now. Please try again.' });
      return sendSafeError(res, 500, 'The photo could not be saved. Please try again.', e);
    }
  });

  app.delete('/api/profile/photo', async (req: Request, res: Response) => {
    const userId = await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });
    try {
      await deleteAvatar(publicCreatorId(userId)).catch((e) => { if (!(e instanceof AvatarStoreUnavailable)) throw e; });
      await userProfileStore.update(userId, { photoUrl: '' });
      forgetPublicProfile(userId);
      return res.json({ ok: true });
    } catch (e) {
      return sendSafeError(res, 500, 'The photo could not be removed. Please try again.', e);
    }
  });

  // ── POST /api/profile/terms-acceptance ─────────────────────────────
  // The evidence behind the sign-in checkbox "I am 18 or older, and I agree to the Terms of Service and Privacy
  // Policy" (admin 2026-10-21): which versions, when (the SERVER's clock), and that the age was confirmed.
  // The app posts it the moment an account is signed in and clears its held marker only on `{ ok: true }`.
  // See src/server/lib/termsAcceptance.ts and src/lib/signupAcceptance.ts.
  const acceptanceLimiter = rateLimiter({ name: 'terms-acceptance', authed: 60, anon: 5, noun: 'requests' });
  app.post('/api/profile/terms-acceptance', acceptanceLimiter, async (req: Request, res: Response) => {
    const userId = await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });
    const parsed = parseAcceptanceRequest(req.body);
    if (parsed.ok === false) return res.status(400).json({ error: parsed.error });
    const db = getDb() as any;
    if (!db) return res.status(503).json({ error: 'The record could not be saved right now.' });
    const saved = await recordTermsAcceptance(db, userId, parsed.value);
    // Honest: `ok` only after the document was really written. The app keeps its marker on anything else.
    if (!saved) return res.status(503).json({ error: 'The record could not be saved right now.' });
    return res.json({ ok: true });
  });

  app.put('/api/profile/budget', async (req: Request, res: Response) => {
    const userId = await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });

    const { budgetLimitInr } = req.body ?? {};
    if (typeof budgetLimitInr !== 'number' || budgetLimitInr < 0) {
      return res.status(400).json({ error: 'budgetLimitInr must be a non-negative number.' });
    }

    await userProfileStore.update(userId, { budgetLimitInr });
    return res.json({ ok: true, budgetLimitInr });
  });

  /**
   * PUT /api/profile/adult — the +18 setting.
   *
   * ITS OWN ROUTE, not a field on PUT /api/profile, and that is deliberate: this one is a recorded
   * CONSENT, not a preference. It demands an explicit confirmation, it is audited, and it stamps the
   * date. Folding it in with display-name edits would mean a client that sends the whole profile
   * back could flip it as a side effect of saving a bio.
   *
   * 🔒 It does not unlock anything unlawful, and cannot: the gate
   * (src/lib/adultContent.ts) checks the content CLASS before this preference, so every
   * always-refused category ignores it entirely. See that file for why the line is enforced there
   * rather than described here.
   */
  app.put('/api/profile/adult', async (req: Request, res: Response) => {
    const userId = await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });

    const optedIn = req.body?.optedIn === true;
    // Turning it ON requires the tick; turning it OFF never does — withdrawing consent must always
    // be easier than giving it.
    if (optedIn && req.body?.confirmed !== true) {
      return res.status(400).json({ error: 'Please confirm you are 18 or older and have read what this allows.', confirmations: ADULT_CONFIRMATIONS });
    }
    const at = optedIn ? new Date().toISOString() : '';
    await userProfileStore.update(userId, { adultOptIn: optedIn, adultOptInAt: at });
    audit(optedIn ? 'ADULT_CONTENT_OPT_IN' : 'ADULT_CONTENT_OPT_OUT', { userId, ip: req.ip });
    return res.json({ ok: true, adult: adultPreferenceFrom({ optedIn, optedInAt: at }) });
  });

  // ── GET /api/profile/cost-alerts ──────────────────────────────────────────────
  // U-5 — real month-to-date spend vs the user's own monthly budget → approaching/exceeded alerts.
  // Identity from the verified token (own data only); spend converted USD→INR at the canonical rate.
  app.get('/api/profile/cost-alerts', async (req: Request, res: Response) => {
    const userId = await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });

    const [profile, monthlyUsage] = await Promise.all([
      userProfileStore.get(userId),
      userCostStore.get(userId),
    ]);
    const spendInr = usdToInr(monthlyUsage?.totalCostUsd ?? 0);
    const budgetInr = profile?.budgetLimitInr ?? 0;
    return res.json({
      ...buildCostAlertReport(spendInr, budgetInr),
      month: monthlyUsage?.month ?? new Date().toISOString().slice(0, 7),
    });
  });

  // ── GET /api/profile/history ──────────────────────────────────────────────────
  app.get('/api/profile/history', async (req: Request, res: Response) => {
    const userId = await verifyFirebaseToken(req);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });

    const period = (req.query.period as string) || 'month';
    const from = req.query.from ? Number(req.query.from) : undefined;
    const to = req.query.to ? Number(req.query.to) : undefined;

    const opts: BuildHistoryQuery = { limit: 200 };
    if (period === 'week' || period === 'month') {
      opts.period = period;
    } else if (period === 'custom' && from && to) {
      opts.period = 'custom';
      opts.from = from;
      opts.to = to;
    } else {
      opts.period = 'month';
    }

    const [records, summary] = await Promise.all([
      userBuildHistoryStore.list(userId, opts),
      userBuildHistoryStore.getSummary(userId, opts),
    ]);

    return res.json({ records, summary });
  });

  // ── DELETE /api/profile — right-to-be-forgotten (P-DATA.4) ──────────────────────
  // Erase attributable data across the verified user-scoped collections. Identity is taken from
  // the VERIFIED Firebase token (never a body param), so a user can only ever delete their OWN data.
  // An explicit `{ "confirm": "DELETE" }` body is required so it can never fire by accident.
  app.delete('/api/profile', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseIdentity(req);
    if (!identity) return res.status(401).json({ error: 'Unauthorized' });
    if ((req.body?.confirm) !== 'DELETE') {
      return res.status(400).json({
        error: 'Confirmation required',
        hint: 'Send { "confirm": "DELETE" } to delete your account and erase attributable data. Old snapshots with unverified ownership require review. This cannot be undone.',
      });
    }
    const db = getRetentionDb();
    if (!db) return res.status(503).json({ error: 'Data store unavailable — please try again shortly.' });
    // THE ERASURE MARKER GOES DOWN BEFORE ANYTHING IS ERASED (Q-3730). From here every new request from this
    // account is refused (`readSessionCutoff`), and a user-scoped write already in flight from another tab is
    // refused inside its own transaction (`refuseWriteIfAccountErasing`) — so nothing can re-create a row after
    // the erasers below have swept it. If the marker cannot be written, nothing has been erased yet: say so.
    const marker = accountErasureMarker();
    try {
      if (!marker) throw new Error('marker store unavailable');
      await marker.mark(identity.uid, Date.now());
    } catch {
      return res.status(503).json({ ok: false, accountDeleted: false, error: 'Account deletion could not start safely. Nothing was removed — please try again.' });
    }
    // An early stop that KEEPS the account (so the owner can retry) lifts the marker again; best-effort, and a
    // failure to lift it only keeps the account refusing writes, never erases anything.
    const unmark = () => marker.clear(identity.uid).catch(() => undefined);
    try {
      // Originals must be removed before their metadata or sign-in. A failure keeps
      // the owner able to retry; the store fences new uploads during account erasure.
      try {
        await proAttachmentStore.erase(identity.uid);
      } catch {
        await unmark();
        return res.status(503).json({
          ok: false, accountDeleted: false,
          error: 'Private attachment removal could not complete. Your sign-in is retained so you can retry account deletion.',
          proAttachments: { removed: false, retryRequired: true },
        });
      }
      // DERIVED IDS FIRST OF ALL — BEFORE ANYTHING THAT DELETES THE KEYS THEY ARE DERIVED FROM.
      // `derivedIdErase` reaches documents whose id is BUILT from a key rather than equal to one:
      // Exact-owner bot ids must be resolved before their parent records disappear. Legacy history
      // references cannot prove ownership of a colliding physical key; those paths retain their
      // records with explicit limitations instead of deriving ownership from the key.
      // Best-effort like the rest: reported, never thrown, so it can never block the deletion the user
      // actually asked for.
      const derived = await deleteUserDerivedIdData(identity.uid)
        .catch((e) => ({ uid: identity.uid, collections: [], totalDeleted: 0, keys: { bots: 0, historySessions: 0 }, error: e instanceof Error ? e.message : String(e) }));
      // …AND THE SNAPSHOTS OF THEIR APPS, ON OUR HOSTING (Q-795). A copy of each built app sits in the bucket
      // (`s-…`) or a Firebase channel (`sn-…`), keyed by the workspace id. Legacy attribution is
      // refused before listing or deleting snapshots, with a separately reported ownership limitation.
      const snapshots = await eraseUserSnapshots(identity.uid, liveSnapshotEraseDeps())
        .catch((e) => ({ uid: identity.uid, workspaces: 0, bucketRemoved: 0, channelsRemoved: 0, failures: [e instanceof Error ? e.message : String(e)] }));
      // New private spills carry independently verified owner keys, so their completed bytes can be
      // erased even after pointer loss. Legacy workspace-id keys have ambiguous ownership and stay
      // retained for review; in-flight uploads also need separate reconciliation.
      const workspaceAssetObjects = await eraseUserWorkspaceAssetObjects(identity.uid)
        .catch(() => ({
          ...unconfirmedWorkspaceAssetEraseReport(),
          failures: ['Workspace asset storage could not confirm removal.'],
        }));
      // …AND THE GAME PROOF PICTURES (Q-3410): the playtest's private screenshots of the user's game, filed under the
      // VERIFIED owner since Q-3410 so this can find them before their 30 days end. Owner-less legacy pictures are
      // reported as a limitation (they still expire by day 30). Best-effort like every eraser here: reported, never thrown.
      const gameProofPictures = await eraseUserProofPictures(identity.uid)
        .catch(() => ({ attempted: false, ownerPicturesRemoved: false, foldersDeleted: 0, failures: ['Game proof picture storage could not confirm removal.'], limitations: [] as string[] }));
      // …AND THE BUCKET OBJECTS ONLY A RECORD COULD FIND (Q-3611, Q-3613), which is why these two run HERE, before
      // `deleteUserData` erases the `shares` and `zip_uploads` records that point at them: the large share-link pages
      // and the chunks of unfinished zip uploads. Then the phone app build files (Q-3614), owner-derived, with any
      // running build stopped first. Each reports its own line; a failure is a failure, never a removal.
      const shareLinkPages = await eraseUserShareHtml(identity.uid)
        .catch(() => ({ attempted: false, htmlRemoved: false, legacyObjectsDeleted: 0, ownerFolderDeleted: false, failures: ['Share link storage could not confirm removal.'] }));
      const zipUploadChunks = await eraseUserZipUploadChunks(identity.uid)
        .catch(() => ({ attempted: false, chunksRemoved: false, uploadsCleared: 0, failures: ['Zip upload storage could not confirm removal.'] }));
      const nativeBuildFiles = await eraseUserNativeArtifacts(identity.uid)
        .catch(() => ({ attempted: false, artifactsRemoved: false, ownerFolderDeleted: false, runningBuildsStopped: 0, failures: ['Phone app build storage could not confirm removal.'], limitations: [] as string[] }));
      // DATA FIRST, THEN THE CREDENTIAL. Erasing the sign-in first would strand any data whose
      // deletion then failed, with the owner unable to sign in and retry. Retained unverified records
      // are disclosed even when sign-in removal succeeds.
      const report = await deleteUserData(db, identity.uid);
      // …AND THE APPS THEY BUILT. `deleteUserData` covers the platform's own user records and says so
      // in its header ("not generated apps"); PROGRESS.md carried the rest as an OPEN root cause twice.
      // Legacy workspace keys cannot independently establish ownership, so this registered path
      // currently refuses attribution and reports retained records before any destructive selection.
      const apps = await deleteUserWorkspaceData(identity.uid)
        .catch((e) => ({ uid: identity.uid, collections: [], totalDeleted: 0, error: e instanceof Error ? e.message : String(e) }));
      // Deleting the documents is not deleting the ACCOUNT: without this the Auth record survives and
      // the person who asked to be deleted can sign back in to a blank account. That is not what the
      // button says, and not what Play's deletion requirement means.
      // …AND THE SYNCED WORKSPACE (Q-763). `user_workspaces/{uid}` is only a MANIFEST; the person's
      // chat sessions and last built app live in `user_workspaces/{uid}__c{i}`. Those exact composite
      // keys can also be another account's manifest. The dedicated module retains all unverified
      // historical sync records and reports the ownership refusal.
      // Best-effort like the two above: reported, never thrown, so it cannot block the deletion.
      const syncDb = getDb() as unknown as SyncEraseFirestore | null;
      const synced = syncDb
        ? await eraseSyncedWorkspace(syncDb, identity.uid)
          .catch((e) => ({ uid: identity.uid, chunks: 0, manifestDeleted: false, probed: 0, error: e instanceof Error ? e.message : String(e) }))
        : { uid: identity.uid, chunks: 0, manifestDeleted: false, probed: 0, error: 'data store unavailable' };
      /**
       * …AND THE APPS THEY PUBLISHED, WHICH ARE NOT ONLY THEIRS (Q-766, Q-682 items 6–8).
       *
       * This is the one eraser that mostly does NOT delete. A published listing can have been BOUGHT,
       * and Terms §4 makes such a purchase non-refundable *because the app can be run free before
       * buying* — so erasing a listing on its author's departure would take away something a stranger
       * paid for and cannot get back. The admin chose recommendation (b): erase what was never public,
       * de-identify and unlist what was. Three stores, three different identity fields, and the money
       * path closes with it (`creatorHasLeft` refuses a purchase that could only credit a tombstone).
       *
       * Best-effort like every eraser above: reported, never thrown, so it cannot block the deletion.
       */
      const listingDb = getListingDb();
      const listings = listingDb
        // The APK bucket goes in too (Q-3612): a never-public APK listing's bytes are deleted BEFORE its record, and
        // a listing whose APK could not be confirmed deleted is kept de-identified and counted in `objectsNotConfirmed`.
        ? await deIdentifyPublishedListings(listingDb, identity.uid, undefined, navStoreApkObjects())
          .catch((e) => ({ uid: identity.uid, collections: [], totalDeleted: 0, totalDeIdentified: 0, objectsNotConfirmed: 0, error: e instanceof Error ? e.message : String(e) }))
        : { uid: identity.uid, collections: [], totalDeleted: 0, totalDeIdentified: 0, objectsNotConfirmed: 0, error: 'data store unavailable' };
      const account = await deleteAuthAccount(identity.uid);
      const accountDeleted = account === 'deleted' || account === 'not-found';
      return res.json({
        ok: true,
        // Account removal and data erasure are separate outcomes. Never claim every snapshot is gone:
        // the old global history has no trustworthy ownership proof and per-store erasures can fail.
        message: accountDeleted
          ? `Your account has been deleted. Data erasure results are reported separately. ${LEGACY_HISTORY_ERASURE_LIMITATION.message} ${WORKSPACE_OWNERSHIP_ERASURE_LIMITATION.message}`
          : `Your sign-in could not be removed automatically. Please email info@navbharatai.com so we can finish account deletion. Data erasure results are reported separately. ${LEGACY_HISTORY_ERASURE_LIMITATION.message} ${WORKSPACE_OWNERSHIP_ERASURE_LIMITATION.message}`,
        accountDeleted,
        account,
        limitations: [LEGACY_HISTORY_ERASURE_LIMITATION, WORKSPACE_OWNERSHIP_ERASURE_LIMITATION],
        ...report,
        // Reported SEPARATELY rather than folded into the totals above: these are the user's built
        // apps, and someone checking whether their work is really gone should be able to see that line
        // on its own. `refusal` appears when ownership cannot be independently proved (see
        // planWorkspaceErase) — surfaced, never swallowed.
        apps,
        // Likewise its own line: the cross-device workspace, which is neither a platform record nor a
        // built app. `probed` says how many chunk ids were swept, so the number is checkable rather
        // than a bare claim.
        synced,
        // Its own line too, for the same reason as `apps` and `synced`: these are documents no key
        // could previously reach, so someone checking whether their data is really gone should be able
        // to see that they were swept. `keys` says how many derived ids were resolved, so the counts
        // are checkable rather than a bare claim.
        derived,
        // Its own line (Q-795): the copies of their apps on our HOSTING, which no Firestore count covers.
        // `failures` names every location that could not be confirmed removed — never counted as done.
        snapshots,
        // A separate storage outcome, never folded into Firestore's document deletion count.
        workspaceAssetObjects,
        // Its own line (Q-3410): the game proof pictures, with any legacy owner-less limitation said, never folded in.
        gameProofPictures,
        // Their own lines (Q-3611, Q-3613, Q-3614): large share-link pages, unfinished zip upload parts, phone app files.
        shareLinkPages,
        zipUploadChunks,
        nativeBuildFiles,
        proAttachments: { removed: true },
        /**
         * Its own line, and the one line here that is NOT a deletion count. `totalDeIdentified` is how
         * many published listings were kept and stripped of their author; `totalDeleted`, how many were
         * never public and so went entirely. Someone checking what happened to the apps they put on the
         * store deserves to see that the app survived and the person did not — folding it into a
         * deletion total would say the opposite of what happened.
         */
        listings,
      });
    } catch (err: any) {
      // "Please try again" must stay true: lift the marker so the owner can sign in and retry.
      await unmark();
      return sendSafeError(res, 500, 'Deletion failed. Please try again.', err, 'account deletion');
    }
  });
}

async function fetchWallet(userId: string): Promise<any | null> {
  const db = getDb() as any;
  if (!db || !userId) return null;
  try {
    const wallet = await firestoreWalletReader(db)(userId);
    return wallet ? maskWalletForView(wallet as Record<string, unknown>, await freeProgramPaused()) : null;
  } catch {
    return null;
  }
}

