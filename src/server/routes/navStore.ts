import { explicitStoreAdmin, storeAdminRequest } from '../lib/storeAdminPermission';
import { getAppMartPins, setAppMartPin, APP_MART_PIN_LIMIT, type AppMartPinKind } from '../lib/appMartPins';
// Nav App Store — a place where a NavBharatAI user can publish their Android app, and anyone can
// install it.
//
// THE SAFETY MODEL, stated once because every route below depends on it (admin 2026-07-27):
//
//   1. Every upload is INSPECTED (is this really a signed Android package? what does it ask for?).
//   2. Every upload is SCANNED against ~70 malware engines. No scan, no publication — ever.
//   3. Every upload lands as 'pending'. NOTHING in this file can make an app public. Only an admin,
//      explicitly, can approve one — because malware built for a specific campaign is routinely
//      unknown to every engine on the day it ships, so a clean scan informs the reviewer rather than
//      replacing them.
//   4. Every app's exact bytes are hashed and its uploader recorded, so a takedown is possible and
//      provable. Removing an app deletes the file, not just a flag.
//
// The admin asked for free uploads (₹0) now, rising later. Free is fine — but the fee was the only
// thing standing between this store and anyone with a banking trojan, so the human review step is
// what replaces it, and that is not a setting.

import type { GrantEmail } from '../AgentV3/featureFlag';
import type { Express, Request, Response } from 'express';
import { verifyFirebaseIdentity } from '../lib/authMiddleware';
import { canAccessNavData, withNavDataAccess, NAVDATA_TOKEN_HEADER } from '../lib/navDataAccess';
import { storeApiOrigin, withApiOrigin } from '../lib/storeApiOrigin';
import { LIBRARY_MODEL_FILE, storePublicAccess, storePublicCacheControl, storePublicMime, storePublicPath, withPublicFiles } from '../lib/storePublicFiles';
import { readWorkspaceAssetBytes } from '../AgentV3/WorkspaceAssetStore';
import { createDurableAssetCache } from '../AgentV3/gameAssets/assetCache';
import { gameAssetObjectStore } from '../AgentV3/gameAssets/objectStore';
import { REVIEWED_GAME_ASSETS } from '../AgentV3/gameAssets/providers';
import { IMPORT_LIMITS } from '../../lib/importRules';
import { createHash } from 'node:crypto';
import { SharedReadCache } from '../lib/boundedCache';
import { inspectApk, MAX_APK_BYTES, publishableApkLimitBytes } from '../lib/apkInspect';
import axios from 'axios';
import { fetchBuildArtifact, type ArtifactFetcher } from '../lib/buildArtifact';

/** Real HTTP at the edge, so the artifact logic itself stays testable without a network. */
const githubZipFetcher: ArtifactFetcher = async (url, token) => {
  const r = await axios.get(url, {
    headers: { Authorization: `token ${token}` }, responseType: 'arraybuffer', maxRedirects: 5,
  });
  return { status: r.status, data: r.data as ArrayBuffer };
};

/** JSZip lazily — only the publish-from-build path needs it. */
const jsZipLoader = async (buf: Buffer) => {
  const JSZip = (await import('jszip')).default;
  return await JSZip.loadAsync(buf) as unknown as { files: Record<string, { async: (t: 'nodebuffer') => Promise<Buffer> }> };
};
import { scanFile, isScanningConfigured, MAX_SCANNABLE_BYTES} from '../lib/malwareScan';
import { githubTokenFromRequest } from '../lib/mobileShipAuth';
import {
  isStorageConfigured, putApk, getApk, getApkStream, deleteApk, deleteApkIfUnreferenced, saveApp, getApp, updateApp,
  listApps, listAppsByUid, toPublic, findRepublishTarget,
  type StoreApp, type SubmissionStatus,
} from '../lib/navStoreStore';
import { notifyStoreApproval } from '../lib/storeApprovalNotify';
import { notifyFollowersOfNewApp } from '../lib/appMartSocialStore';
import {
  evaluateWebPublish, hashAppPassword, verifyAppPassword, toPublicWebApp, newWebAppId,
  saveWebApp, getWebApp, getWebAppFiles, listListedWebApps, listMyWebApps, listUnlistedWebApps,
  saveWebAppBakedPage, readWebAppBake,
  updateWebApp, makeWebAppPublic, bumpWebAppCounter, removeWebApp, reportWebApp,
  recordRemixOrigin, getRemixOrigin, keyShapedEnvVars, listWebAppReports,
  sanitizeScreenshots, saveWebAppScreenshots, getWebAppScreenshots, webAppServableTo,
  type WebStoreApp,
} from '../lib/navStoreWeb';
import { generateEnvExample } from '../AgentV3/EnvExampleGenerator';
import { loadWorkspaceFiles, saveWorkspaceFiles, workspaceHoldsProject } from '../AgentV3/WorkspaceFileStore';
import { storeEditTarget, EDIT_TARGET_GONE } from '../lib/storeEditTarget';
import { validateRemixPrice, hasPurchased, canAffordRemix, settleRemixPurchase, resalePriceCheck, resalePriceFloor, MAX_REMIX_PRICE_INR, PAID_REMIX_ENABLED, listPurchases } from '../lib/navStoreRemixPurchase';
import { addDataRow, listDataRows, isValidDataCollection } from '../lib/navStoreWebData';
import { rateLimiter } from '../lib/authMiddleware';
import { privateAppPasswordBudget } from '../lib/privateAppPasswordBudget';
import { addressRateKey } from '../lib/clientAddress';
import { verifiedWorkspaceReadOk } from '../lib/workspaceIdentity';
import { verifyFirebaseToken } from '../lib/authMiddleware';
import { renderPreview } from '../runtime/renderPreview';
import { VirtualFileSystem } from '../project/ProjectModel';
import { escapeHtml } from '../../lib/escapeHtml';
import { readReviewReason, recordedReviewReason, NO_REASON_LEGACY } from '../../lib/storeReviewReason';
import { bakeIsCurrent } from '../runtime/previewRuntimeSignature';
import { assessPublishSafety } from '../lib/storePublishSafety';
import { userProfileStore } from '../lib/UserProfileStore';
import { resolveCreators, realCreatorLookupDeps } from '../lib/storeCreator';
import { adultPreferenceFrom, hiddenFromBrowse } from '../../lib/adultContent';
import { isNativeRequest } from '../lib/cors';
import { audit } from '../lib/audit';
import { recordTakedown, hashContent } from '../lib/takedownLedger';
import { hostingPlansEnabled, hostingPlanPriceInr, probeHostingPlan } from '../lib/hostingPlan';
import { isAgentV3FreeUser, identityGrantEmail } from '../AgentV3/featureFlag';
import { remixGate, remixRefusal } from '../lib/remixPlanGate';
import { routeParam, routeParams, splatPath } from '../lib/expressCompat';
import { forYouEnabled, parseSortMode, cleanSeed, cleanEvents, rankForYou, pageOf } from '../../lib/appMartForYou';
import { recordEvents, readSignals, readAffinity, type AppMeta } from '../lib/appMartSignals';
import {
  downloadSignInRequired, signDownloadTicket, verifyDownloadTicket, downloadTicketQuery,
  ticketRefusalMessage, ticketSecret, DOWNLOAD_TICKET_TTL_MS,
} from '../lib/downloadTicket';

/** What an upload costs today. One value, so raising it later is a one-line change. */
export const UPLOAD_FEE_INR = 0;

/**
 * How big an app may be before publish stops pre-compiling its page.
 *
 * The bake is a speed optimisation, and past a certain size it stops being one: a huge app costs the
 * most CPU to compile and then produces a page too large for the 1 MiB document the bake lives in, so
 * the work is spent and thrown away. Skipping is not a degradation — the serve-time compile that
 * every app used before the bake existed is still there and still correct.
 *
 * 🔴 THE CAP WAS BELOW THE PLATFORM'S OWN GAME (admin report 2026-12-18: "games open karne par hang hote hai"). It was
 * 2 MB of source. The kit the platform itself lays down for an open-world game (GTA / PUBG style) is 2.2 MB before the user
 * has written a line, so no such game was ever baked: every first open on every server instance read every file and
 * compiled for about four seconds with the instance's only thread held, before the phone received a byte. The cap's own
 * reason is the 1 MiB document, and that page fits it (gzip about 0.2 of the source once the compile drops comments and
 * layout). `tests/aBigGameIsBakedNotCompiledOnOpen.test.ts` keeps the kit's game under both limits.
 */
export const BAKE_MAX_SOURCE_BYTES = 4_500_000;
export const BAKE_MAX_SOURCE_FILES = 400;
/** Whether an app of this size is baked. One rule for the publish and for the open that finds no usable bake. PURE. */
export function bakeWorthTrying(sizeBytes: number, fileCount: number): boolean {
  return sizeBytes <= BAKE_MAX_SOURCE_BYTES && fileCount <= BAKE_MAX_SOURCE_FILES;
}

/**
 * The largest listing icon a store record may carry, as data-URL characters.
 *
 * A Firestore document is capped at 1 MiB and the icon rides inside the record, so this is a real
 * limit rather than a preference. The CLIENT fits every icon well under it before sending
 * (`STORE_ICON_MAX_CHARS` in `src/lib/appIcon.ts`, deliberately lower so the two can never meet at the
 * boundary) — this is the server's own guarantee, not a duplicate of that one.
 */
export const STORE_ICON_MAX_CHARS = 200_000;

export const STORE_CATEGORIES = [
  'Business', 'Education', 'Entertainment', 'Finance', 'Food & Drink', 'Games',
  'Health & Fitness', 'Lifestyle', 'News', 'Productivity', 'Shopping', 'Social', 'Tools', 'Travel',
] as const;

/** Who may review. Read from the same admin list the rest of the platform uses. */

/**
 * The two public listings, read at most once a minute per instance (audit 2026-10-11). Public and the same for
 * every viewer; the viewer's own 18+ setting is applied after the read. An admin review on this instance clears
 * them so the reviewer sees the change at once; other instances catch up within the TTL.
 */
const publicListings = new SharedReadCache<Array<ReturnType<typeof toPublicWebApp>>>({ maxEntries: 4, ttlMs: 60_000 });
/** The shared, viewer-independent LISTED web apps (cached 1 min per instance). Browse, For You and events all read this. */
function listedWebAppsShared() {
  return publicListings.get('web-apps', async () => {
    const rows = await listListedWebApps();
    const creators = await resolveCreators(rows.map((a) => a.uid), realCreatorLookupDeps).catch(() => new Map());
    return rows.map((a) => toPublicWebApp(a, creators.get(a.uid)));
  });
}
/** For You: the public metadata of a LISTED web app (undefined if not listed / lookup fails). */
export async function listedWebAppMeta(id: string): Promise<AppMeta | undefined> {
  const all = await listedWebAppsShared().catch(() => []);
  return all.find((a) => a.id === id);
}
const publicApprovedApps = new SharedReadCache<StoreApp[]>({ maxEntries: 4, ttlMs: 60_000 });

/** The email half of store authority only. Routes ask `storeAdminRequest(req, …)`, which also accepts the admin session. */
export function isStoreAdmin(email: GrantEmail | null): boolean { // a verified email only (Q-624)
  return explicitStoreAdmin(email, process.env.NAV_STORE_ADMINS);
}
export { storeAdminRequest };

export interface SubmissionForm {
  developerName: string;
  developerEmail: string;
  developerPhone?: string;
  developerWebsite?: string;
  appName: string;
  versionName: string;
  shortDescription: string;
  description: string;
  category: string;
  iconDataUrl?: string;
  /** The developer must state they have the right to publish this. Recorded, not decorative. */
  acceptedTerms: boolean;
}

/**
 * Check the submission form.
 *
 * Pure, so every rule is visible and tested. These are not bureaucracy: a real contact for the
 * developer is what makes a takedown or an abuse report actionable, and an unattributable app is
 * exactly what a malware uploader wants.
 */
export function validateSubmission(form: Partial<SubmissionForm>): { ok: true; value: SubmissionForm } | { ok: false; error: string } {
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const developerName = str(form.developerName);
  const developerEmail = str(form.developerEmail);
  const appName = str(form.appName);
  const versionName = str(form.versionName);
  const shortDescription = str(form.shortDescription);
  const description = str(form.description);
  const category = str(form.category);

  if (developerName.length < 2) return { ok: false, error: 'Please enter the developer or company name.' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(developerEmail)) return { ok: false, error: 'Please enter a valid contact email — it is how anyone reports a problem with your app.' };
  if (appName.length < 2) return { ok: false, error: 'Please enter the app name.' };
  if (appName.length > 60) return { ok: false, error: 'The app name is too long (60 characters maximum).' };
  if (!versionName) return { ok: false, error: 'Please enter the version, for example 1.0.0.' };
  if (shortDescription.length < 10) return { ok: false, error: 'Please write a one-line description (at least 10 characters).' };
  if (shortDescription.length > 120) return { ok: false, error: 'The one-line description must be 120 characters or fewer.' };
  if (description.length < 30) return { ok: false, error: 'Please describe what your app does, in at least 30 characters.' };
  if (!(STORE_CATEGORIES as readonly string[]).includes(category)) return { ok: false, error: 'Please choose a category.' };
  if (form.acceptedTerms !== true) return { ok: false, error: 'Please confirm you have the right to publish this app.' };

  const developerWebsite = str(form.developerWebsite);
  if (developerWebsite && !/^https?:\/\/[^\s"'<>]+$/i.test(developerWebsite)) {
    return { ok: false, error: 'The website must start with http:// or https://.' };
  }

  return {
    ok: true,
    value: {
      developerName, developerEmail,
      developerPhone: str(form.developerPhone) || undefined,
      developerWebsite: developerWebsite || undefined,
      appName, versionName, shortDescription, description, category,
      iconDataUrl: typeof form.iconDataUrl === 'string' && form.iconDataUrl.startsWith('data:image/') ? form.iconDataUrl : undefined,
      acceptedTerms: true,
    },
  };
}

/** Base64 payload → bytes, refusing anything that is not plausibly a file. */
/**
 * The ONE path from "we have APK bytes" to "a pending store record exists".
 *
 * Extracted when a second caller appeared (publish-from-build). Every guarantee the store rests on
 * lives HERE, so neither entry point can accidentally skip one:
 *   • the app MUST be one NavBharatAI built — `provenance` is REQUIRED, so there is no code path that
 *     can ingest an arbitrary file a user uploaded from their device (admin 2026-08-16: the store
 *     carries only NavBharatAI-built apps — "kisi aur ka banaya virus nahi"). A NavBharatAI build that
 *     lives in the user's own GitHub is still a NavBharatAI build and reaches here through
 *     publish-from-build; a random `.apk`/`.zip` from a device has no way in at all;
 *   • the file must genuinely be an installable, signed Android package;
 *   • it must be scanned — no verdict means NO publication, ever;
 *   • malware is recorded but never stored (we keep no copy of it);
 *   • the record lands as `pending`; nothing in this file can make an app public.
 * Returns an HTTP status + body rather than writing to the response, so it stays testable and both
 * routes report identically.
 */
async function ingestApkSubmission(
  bytes: Buffer,
  form: SubmissionForm,
  uid: string,
  provenance: { source: 'navbharatai-build'; repo: string; artifactId: string },
): Promise<{ httpStatus: number; body: Record<string, unknown> }> {
    // 1) Is this genuinely an installable Android app?
    const facts = await inspectApk(bytes);
    if (!facts.ok) return { httpStatus: 422, body: { error: facts.error } };

    // 2) Malware scan. No verdict means no publication — this is the rule the store rests on.
    const scan = await scanFile(bytes, facts.sha256);
    if (scan.verdict === 'malicious') {
      // Recorded but never stored: we keep no copy of something the engines call malware.
      return { httpStatus: 422, body: {
        error: `This app was flagged as malicious by ${scan.malicious} security engines, so it cannot be published.`,
        flaggedBy: scan.flaggedBy.slice(0, 5),
        reportUrl: scan.reportUrl,
      } };
    }
    if (scan.verdict === 'unavailable') {
      return { httpStatus: 503, body: { error: `Your app could not be scanned, so it was not uploaded. ${scan.reason || ''}`.trim() } };
    }

    // RE-PUBLISH = SAME LISTING, A NEW REVIEW (2026-09-16, mirrors saveWebApp's "one app id per
    // (owner, workspace)" rule in navStoreWeb.ts, applied to the APK store's own identity). Without
    // this, editing an app in its own repo and sending it for review again created a SECOND,
    // unrelated store record: an already-approved app kept its old listing live while a brand-new
    // 'pending' one queued up beside it, and an admin working the queue had no way to know the two
    // were the same app. See findRepublishTarget for the matching rule (uid + provenance.repo,
    // excluding a real takedown).
    //
    // Status ALWAYS resets to 'pending' here, even replacing an 'approved' submission — a NEW BINARY
    // needs its OWN scan and its OWN human look; silently carrying an old approval forward onto
    // different bytes is exactly the shortcut this store's safety model (rule 3, top of this file)
    // exists to refuse. The previously-live app is therefore off the public store the instant an
    // update is sent for review, until an admin looks again — the honest reading of "the old app is
    // replaced", not "two versions run at once under one listing".
    const priorSubmissions = await listAppsByUid(uid);
    const existing = findRepublishTarget(priorSubmissions, provenance.repo);
    const id = existing?.id ?? `${facts.sha256.slice(0, 16)}_${Date.now().toString(36)}`;

    try {
      const storagePath = await putApk(facts.sha256, bytes);
      const record: StoreApp = {
        id,
        status: 'pending',
        uid,
        developer: {
          name: form.developerName,
          email: form.developerEmail,
          phone: form.developerPhone,
          website: form.developerWebsite,
        },
        appName: form.appName,
        packageName: '',
        versionName: form.versionName,
        shortDescription: form.shortDescription,
        description: form.description,
        category: form.category,
        iconDataUrl: form.iconDataUrl,
        sha256: facts.sha256,
        sizeBytes: facts.sizeBytes,
        permissions: facts.permissions,
        highRisk: facts.highRisk,
        inspectionWarnings: facts.warnings,
        scanVerdict: scan.verdict,
        scanMalicious: scan.malicious,
        scanEnginesTotal: scan.enginesTotal,
        scanFlaggedBy: scan.flaggedBy,
        scanReportUrl: scan.reportUrl,
        scanReason: scan.reason,
        storagePath,
        // A re-publish carries the app's lifetime download count forward — the same continuity rule
        // saveWebApp already applies to `runs`/`remixes`. A brand-new submission starts at zero.
        downloads: existing?.downloads ?? 0,
        submittedAt: Date.now(),
        ...(provenance ? { provenance } : {}),
      };
      await saveApp(record);
      // The PREVIOUS version's bytes are no longer referenced by THIS record once this save lands — clean
      // them up, unless another listing names the same content-addressed object (identical bytes submitted
      // by someone else share one object, Q-3612). Best-effort: a failed delete leaves an orphaned blob,
      // never a broken submission.
      if (existing?.storagePath && existing.storagePath !== storagePath) {
        await deleteApkIfUnreferenced(existing.storagePath, id).catch(() => {});
      }
      const suspicious = scan.verdict === 'suspicious';
      return { httpStatus: 200, body: {
        ok: true,
        id,
        status: 'pending',
        scanVerdict: scan.verdict,
        enginesChecked: scan.enginesTotal,
        highRisk: facts.highRisk,
        message: existing
          ? (suspicious
            ? 'Your updated app was uploaded, but one security engine flagged it — a reviewer will look closely before it replaces the version on the store.'
            : 'Your updated app was uploaded and passed the malware scan. A reviewer will check it before it replaces the version already on the store.')
          : (suspicious
            ? 'Your app was uploaded, but one security engine flagged it — a reviewer will look closely before it goes live.'
            : 'Your app was uploaded and passed the malware scan. A reviewer will check it before it appears in the store.'),
      } };
    } catch {
      return { httpStatus: 502, body: { error: 'Your app could not be saved. Nothing was published — please try again.' } };
    }
}

/**
 * May the caller of `req` be served this web app? `webAppServableTo` is the rule; this only supplies
 * who is asking — and asks ONLY for a held app, so an ordinary open costs no extra token check.
 * A held app (admin 2026-11-26) answers its owner and a store admin, and is "not on the store" to
 * everyone else, link included.
 */
async function webAppServable(req: Request, found: WebStoreApp | null | undefined): Promise<boolean> {
  if (!found || found.status === 'removed') return false;
  if (!found.heldForReview) return true;
  const me = await verifyFirebaseIdentity(req).catch(() => null);
  return webAppServableTo(found, { uid: me?.uid ?? null, isStoreAdmin: storeAdminRequest(req, identityGrantEmail(me)) });
}

export function registerNavStoreRoutes(app: Express): void {
  /**
   * Is the store open for submissions at all?
   *
   * Answered honestly and up front, so the upload screen can say "not accepting apps yet" instead of
   * taking someone's file and failing halfway.
   */
  app.get('/api/nav-store/status', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    const storage = isStorageConfigured();
    const scanning = isScanningConfigured();
    res.json({
      acceptingUploads: storage && scanning,
      uploadFeeInr: UPLOAD_FEE_INR,
      categories: STORE_CATEGORIES,
      // The number users see must be the one that can actually publish (see publishableApkLimitBytes).
      maxSizeMb: publishableApkLimitBytes(MAX_APK_BYTES, MAX_SCANNABLE_BYTES) / 1024 / 1024,
      isAdmin: storeAdminRequest(req, identityGrantEmail(me)),
      // Named plainly so the admin knows exactly what to switch on, rather than seeing a dead button.
      missing: [
        ...(storage ? [] : ['app storage (NAV_STORE_BUCKET)']),
        ...(scanning ? [] : ['malware scanning (VIRUSTOTAL_API_KEY)']),
      ],
    });
  });

  // NO DEVICE-UPLOAD ROUTE — the store carries ONLY apps NavBharatAI built (admin 2026-08-16).
  //
  // There used to be a `POST /api/nav-store/submit` that ingested a raw `.apk` the user picked from
  // their device (chunked upload / base64). That was the one hole through which "kisi aur ka banaya
  // virus" could enter the store — the malware scan + admin review sat downstream of an untrusted
  // SOURCE. It also contradicted the store's own stated rule (see publish-from-build below). It has
  // been removed entirely: the ONLY way bytes reach `ingestApkSubmission` is publish-from-build, which
  // pulls a NavBharatAI build artifact from the user's own GitHub Actions server-side. A NavBharatAI
  // build stored in the user's GitHub is still allowed (that IS publish-from-build); a device file, a
  // hand-uploaded `.zip`, or anyone else's `.apk` has no route in at all. `ingestApkSubmission` now
  // REQUIRES provenance, so even a future caller cannot re-open this hole by accident.

  /**
   * PUBLISH FROM THE BUILD — the button that sits next to "Download APK" (admin 2026-08-04).
   *
   * The Nav App Store carries only apps NavBharatAI built, and the user should never have to handle
   * the file: `/api/mobile-ship/download` already pulls the finished artifact from GitHub Actions
   * SERVER-SIDE, so the same bytes can go straight into the store. No upload, no "choose file".
   *
   * It reuses `fetchBuildArtifact` (shared with the download route) and `ingestApkSubmission` (shared
   * with the manual upload), so scanning, the pending-only rule and the honest failures cannot be
   * skipped on this path — they are the same code.
   *
   * HONEST LIMIT, recorded rather than implied: this is PROVENANCE, not proof. The build runs in the
   * USER's own GitHub Actions with the USER's signing key, so a determined user could push arbitrary
   * code into their own repo before building. That is exactly why the scan and admin approval stay
   * mandatory here — publishing from a build earns no shortcut past either.
   */
  app.post('/api/nav-store/publish-from-build', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!me?.uid) return res.status(401).json({ error: 'Please sign in to publish an app.' });

    if (!isStorageConfigured() || !isScanningConfigured()) {
      return res.status(503).json({
        error: 'The Nav App Store is not accepting apps yet — malware scanning and app storage must be switched on first. Nothing was uploaded.',
      });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const parsed = validateSubmission(body as Partial<SubmissionForm>);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    // The GitHub token is the USER's — we read their artifact on their behalf, exactly as the
    // download button already does, and from the SAME place it does.
    //
    // ROOT CAUSE (admin 2026-08-19: "github connected hai fir bhi yeh error"). This line used to read
    // `body.githubToken`, while the client — `PublishToNavStore.tsx`, sharing the download button's
    // own `ghHeaders()` — sends it as the `X-GitHub-Token` HEADER. The token was therefore ALWAYS
    // empty here, so "Send for review" failed 100% of the time with "Connect GitHub first", sending
    // the user to reconnect an account that was already connected perfectly.
    //
    // This is the THIRD copy of "where does the GitHub token live", and `mobileShipAuth.ts` exists
    // precisely because the first two disagreed — its header documents that exact outage. The lesson
    // was written down and then missed anyway, because its test asserted only the two route files
    // that existed at the time, and this route was written later. A rule that guards a fixed list of
    // files does not guard the rule; the test now covers EVERY route that takes a GitHub token.
    const token = githubTokenFromRequest(req) ?? '';
    const owner = String(body.owner ?? '');
    const repo = String(body.repo ?? '');
    const artifactId = String(body.artifactId ?? '');

    const got = await fetchBuildArtifact({ owner, repo, artifactId, token }, githubZipFetcher, jsZipLoader);
    if (!got.ok) {
      const status = got.failure === 'expired' ? 404 : got.failure === 'not-app' ? 422 : got.failure === 'bad-request' ? 400 : 502;
      return res.status(status).json({ error: got.message, failure: got.failure });
    }

    const publishCap = publishableApkLimitBytes(MAX_APK_BYTES, MAX_SCANNABLE_BYTES);
    if (got.bytes.length > publishCap) {
      return res.status(413).json({ error: `That file is over the ${publishCap / 1024 / 1024} MB limit.` });
    }

    const out = await ingestApkSubmission(got.bytes, parsed.value, me.uid, {
      source: 'navbharatai-build', repo: `${owner}/${repo}`, artifactId,
    });
    return res.status(out.httpStatus).json(out.body);
  });

  /** A developer's own submissions, with the real status of each. */
  app.get('/api/nav-store/mine', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!me?.uid) return res.status(401).json({ error: 'Please sign in.' });
    try {
      const apps = await listAppsByUid(me.uid);
      res.json({
        apps: apps.map((a) => ({
          id: a.id, appName: a.appName, versionName: a.versionName, status: a.status,
          submittedAt: a.submittedAt, reviewedAt: a.reviewedAt, reviewNote: a.reviewNote,
          scanVerdict: a.scanVerdict, downloads: a.downloads, sizeBytes: a.sizeBytes,
        })),
      });
    } catch {
      res.status(502).json({ error: 'Could not load your apps.' });
    }
  });

  /** The public store. Approved apps only — there is no parameter that can widen this. */
  app.get('/api/nav-store/apps', async (req: Request, res: Response) => {
    try {
      const category = String(req.query.category || '');
      const apps = await publicApprovedApps.get('approved', () => listApps('approved', 100));
      res.setHeader('Cache-Control', 'public, max-age=60');
      const filtered = category ? apps.filter((a) => a.category === category) : apps;
      const pins = await getAppMartPins().catch(() => []);
      const rank = new Map<string, number>(pins.map((p, index) => [`${p.kind}:${p.id}`, index] as const));
      // 📌 A PIN IS NEVER SAID TO THE PUBLIC (admin 2026-11-26: "admin jis app ko pin kare users ko pata bhi nahi lage … user ko
      // naturally woh app top par show ho"). The ORDER carries it — a pinned app simply comes first — and no field of the
      // public list says it was pinned (the admin's own Pin / Unpin reads /api/nav-store/admin/pins).
      const publicApps = filtered.map(toPublic);
      publicApps.sort((a, b) => {
        const ar = rank.get(`apk:${a.id}`), br = rank.get(`apk:${b.id}`);
        return (ar === undefined ? 1 : 0) - (br === undefined ? 1 : 0)
          || (ar === undefined ? 0 : ar) - (br === undefined ? 0 : br);
      });
      res.json({ apps: publicApps });
    } catch {
      res.status(502).json({ error: 'Could not load the store.' });
    }
  });

  /** One approved app's full detail. */
  app.get('/api/nav-store/app/:id', async (req: Request, res: Response) => {
    try {
      const found = await getApp(String(routeParam(req.params.id) || ''));
      if (!found || found.status !== 'approved') return res.status(404).json({ error: 'That app is not available.' });
      res.json({ app: toPublic(found) });
    } catch {
      res.status(502).json({ error: 'Could not load that app.' });
    }
  });

  /**
   * Download an approved app.
   *
   * Served through here rather than from a public bucket URL, so removing an app genuinely stops the
   * download instead of leaving a link alive somewhere.
   */
  /**
   * MINT A DOWNLOAD TICKET (admin 2026-09-12: "download ke liye sign in jaruri hai").
   *
   * This is the ONLY place sign-in is actually checked for a download — and it is an ordinary
   * `fetch`, so it CAN read the Authorization header. The download itself is a browser navigation
   * (and in the Android shell, a hand-off to the system downloader) and can carry no header at all,
   * which is why the answer is a short-lived signed ticket rather than an auth check on the file
   * route. See `downloadTicket.ts` for why this shape and not the obvious one.
   *
   * The app is checked here too, so a signed-in user cannot mint a ticket for something that is not
   * on the store and then meet the refusal only after the download has appeared to start.
   */
  app.post('/api/nav-store/download-ticket/:id', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!me?.uid) return res.status(401).json({ error: 'Please sign in to download this app.', needsSignIn: true });
    let found: Awaited<ReturnType<typeof getApp>> = null;
    try {
      found = await getApp(String(routeParam(req.params.id) || ''));
    } catch {
      return res.status(502).json({ error: 'Could not reach the store just now.' });
    }
    if (!found || found.status !== 'approved') return res.status(404).json({ error: 'That app is not available.' });
    const exp = Date.now() + DOWNLOAD_TICKET_TTL_MS;
    const sig = signDownloadTicket(found.id, me.uid, exp, ticketSecret());
    res.json({
      ok: true,
      // A path, not an absolute URL: the client resolves it through `resolveApiHref`, which is what
      // makes it work in the bundled app where a relative /api points at the shell, not at us.
      path: `/api/nav-store/download/${encodeURIComponent(found.id)}?${downloadTicketQuery(me.uid, exp, sig)}`,
      expiresAt: exp,
    });
  });

  app.get('/api/nav-store/download/:id', async (req: Request, res: Response) => {
    // A DOWNLOAD IS A NAVIGATION, SO A FAILURE MUST READ LIKE A PAGE (admin report 2026-08-19:
    // "app mart se apk download hi nahi hoti"). This route is opened by the browser itself, not by
    // fetch — so answering a failure with a JSON body showed the user a line of raw code, or nothing
    // at all, and the button simply looked dead. Say what happened, in words.
    const fail = (code: number, message: string) => {
      if (String(req.headers.accept || '').includes('application/json')) {
        return res.status(code).json({ error: message });
      }
      res.status(code).type('html').send(
        `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">` +
        `<body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;` +
        `background:#0d1117;color:#e6edf3;font:16px/1.6 system-ui,sans-serif;padding:24px;text-align:center">` +
        `<div><p style="font-weight:700;margin:0 0 8px">${escapeHtml(message)}</p>` +
        `<p style="color:#8b949e;margin:0;font-size:14px">Go back to App Mart and try again.</p></div>`,
      );
    };

    let found: Awaited<ReturnType<typeof getApp>> = null;
    try {
      found = await getApp(String(routeParam(req.params.id) || ''));
    } catch {
      return fail(502, 'Could not reach the store just now.');
    }
    if (!found || found.status !== 'approved') return fail(404, 'That app is not available.');

    // SIGN-IN, CHECKED THE ONLY WAY A NAVIGATION ALLOWS — see `downloadTicket.ts`. The three
    // verdicts are kept apart because the sentence the user reads differs: sign in / press Download
    // again / this link is not valid. Each is something they can act on; "not allowed" is not.
    // 401 for a missing ticket and 403 for a bad or stale one, so the status matches the sentence.
    if (downloadSignInRequired()) {
      const verdict = verifyDownloadTicket(found.id, req.query as Record<string, unknown>, ticketSecret(), Date.now());
      if (verdict !== 'ok') {
        return fail(verdict === 'missing' ? 401 : 403, ticketRefusalMessage(verdict));
      }
    }

    const safeName = found.appName.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 40) || 'app';
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-${found.versionName}.apk"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Known from the record, so the phone can show a real progress bar instead of an unknown size.
    if (typeof found.sizeBytes === 'number' && found.sizeBytes > 0) {
      res.setHeader('Content-Length', String(found.sizeBytes));
    }

    // STREAMED, not buffered: an app is 5–50 MB, and holding all of it in the server's memory before
    // sending a byte is both slow to start and a real memory risk under two concurrent downloads.
    let stream: NodeJS.ReadableStream;
    try {
      stream = getApkStream(found.storagePath);
    } catch {
      return fail(502, 'This app’s file could not be opened.');
    }
    stream.on('error', () => {
      // Once bytes are on the wire the status is already sent, so the only honest signal left is to
      // break the connection — a truncated file the user believes is complete would be worse.
      if (res.headersSent) res.destroy();
      else fail(502, 'This app’s file could not be read.');
    });
    stream.pipe(res);
    // The count is updated once the file is genuinely on its way, and never allowed to fail it.
    await updateApp(found.id, { downloads: (found.downloads || 0) + 1 }).catch(() => { /* a count is never worth failing a download */ });
  });

  // ── Admin pin management (six shared slots across APK + Web Apps) ──────────
  app.get('/api/nav-store/admin/pins', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!storeAdminRequest(req, identityGrantEmail(me))) return res.status(403).json({ error: 'Not allowed.' });
    try { res.json({ pins: await getAppMartPins(), limit: APP_MART_PIN_LIMIT }); }
    catch { res.status(502).json({ error: 'Could not load App Mart pins.' }); }
  });

  app.post('/api/nav-store/admin/pin', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!storeAdminRequest(req, identityGrantEmail(me))) return res.status(403).json({ error: 'Not allowed.' });
    const kind = String(req.body?.kind || '') as AppMartPinKind;
    const id = String(req.body?.id || '').trim();
    const pinned = req.body?.pinned;
    if (!id || !['apk', 'web'].includes(kind) || typeof pinned !== 'boolean') {
      return res.status(400).json({ error: 'A valid app kind, id and pinned boolean are required.' });
    }
    try {
      if (pinned) {
        if (kind === 'apk') {
          const app = await getApp(id);
          if (!app || app.status !== 'approved') return res.status(409).json({ error: 'Only approved APKs can be pinned.' });
        } else {
          const app = await getWebApp(id);
          if (!app || app.status !== 'listed') return res.status(409).json({ error: 'Only listed Web Apps can be pinned.' });
        }
      }
      const pins = await setAppMartPin(kind, id, pinned);
      publicApprovedApps.forget();
      publicListings.forget();
      // A pin decides what every visitor to App Mart sees first, so it leaves the same record every
      // other store-admin decision does (everyAdminDecisionIsAudited.test.ts).
      audit('STORE_APP_MART_PIN', { reviewer: me?.email || '', kind, id, pinned, slots: pins.length, limit: APP_MART_PIN_LIMIT, result: 'ok' });
      return res.json({ ok: true, pins, limit: APP_MART_PIN_LIMIT });
    } catch (error) {
      if (error instanceof Error && error.message === 'APP_MART_PIN_LIMIT_REACHED') {
        return res.status(409).json({ error: 'All 6 App Mart pin slots are occupied. Unpin an app first.' });
      }
      return res.status(502).json({ error: 'Could not update App Mart pins.' });
    }
  });

  // ── Admin review ───────────────────────────────────────────────────────────

  /** The review queue, with everything a reviewer needs to decide. */
  app.get('/api/nav-store/admin/queue', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!storeAdminRequest(req, identityGrantEmail(me))) return res.status(403).json({ error: 'Not allowed.' });
    try {
      const status = String(req.query.status || 'pending') as SubmissionStatus;
      const valid: SubmissionStatus[] = ['pending', 'approved', 'rejected', 'removed'];
      res.json({ apps: await listApps(valid.includes(status) ? status : 'pending', 100) });
    } catch {
      res.status(502).json({ error: 'Could not load the queue.' });
    }
  });

  /**
   * Approve, reject or remove an app.
   *
   * This is the only door to 'approved' in the entire system, and it requires a real admin. Removing
   * an app deletes its bytes, so a takedown is genuine rather than a hidden flag.
   */
  app.post('/api/nav-store/admin/review', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!storeAdminRequest(req, identityGrantEmail(me))) return res.status(403).json({ error: 'Not allowed.' });
    publicApprovedApps.forget(); // only an admin's review clears the shared listing

    const { id, decision } = (req.body || {}) as Record<string, unknown>;
    const appId = String(id || '');
    const allowed = ['approved', 'rejected', 'removed'];
    if (!appId || !allowed.includes(String(decision))) {
      return res.status(400).json({ error: 'An app id and a decision (approved, rejected or removed) are required.' });
    }
    // Q-681: a reject / remove deletes the creator's APK, so it carries the admin's own reason.
    const why = readReviewReason(req.body, decision !== 'approved');
    if (!why.ok) return res.status(400).json({ error: why.error });
    const note = decision === 'approved' ? why.reason : recordedReviewReason(why);

    try {
      const found = await getApp(appId);
      if (!found) return res.status(404).json({ error: 'No such app.' });

      const status = String(decision) as SubmissionStatus;
      if (status === 'removed') await setAppMartPin('apk', appId, false).catch(() => undefined);
      // Fires only on the TRANSITION into 'approved' — re-clicking an already-approved app (or a
      // decision that was not 'approved' at all) must never re-congratulate the creator.
      const enteringApproved = status === 'approved' && found.status !== 'approved';
      await updateApp(appId, {
        status,
        reviewedAt: Date.now(),
        reviewedBy: me?.email || 'admin',
        reviewNote: note ?? undefined,
      });
      // A removed app must actually stop existing, not merely stop being listed.
      if (status === 'removed' || status === 'rejected') {
        // THE RECORD IS WRITTEN BEFORE THE BYTES GO (180-day duty). Not because the order is legally
        // required, but because a delete that succeeds while the record fails would leave us having
        // removed something with no account of what it was — the exact state the duty forbids. There
        // is no hash here: the APK's bytes live in Storage, not in a file map we hold.
        await recordTakedown({
          surface: 'app_mart_apk',
          contentId: found.id,
          name: found.appName,
          ownerUid: found.uid,
          ownerEmail: found.developer?.email,
          reason: note || NO_REASON_LEGACY,
          actor: 'admin',
          removedBy: me?.email || 'admin',
          removedAt: Date.now(),
        });
        await deleteApk(found.storagePath);
      }

      audit('STORE_APK_REVIEW_DECISION', { reviewer: me?.email || '', id: appId, ownerUid: found.uid, before: found.status, decision: status, note: note || '', reasonGiven: !why.legacy, result: 'ok' });
      res.json({ ok: true, id: appId, status });
      // Congratulate the creator AFTER the response — the same "side effects after the response"
      // discipline web/publish's bake already uses below, so a slow/unconfigured email provider can
      // never hold up the admin's review screen.
      if (enteringApproved) {
        void notifyStoreApproval(found.uid, found.appName, 'apk');
        // The creator's followers hear about a new app the moment it is on App Mart (admin 2026-10-01).
        void notifyFollowersOfNewApp({ creatorUid: found.uid, appKey: `apk:${found.id}`, appName: found.appName });
      }
    } catch {
      res.status(502).json({ error: 'Could not save that decision.' });
    }
  });

  // ═══ WEB APPS — the browser-run store (Kadam 0/1 of the ecosystem plan, admin 2026-08-15) ═══
  //
  // See src/server/lib/navStoreWeb.ts for the full safety model. Shape of the lifecycle:
  // publish (gated) → live via direct link (`unlisted`) → admin lists it (`listed`) → takedown
  // (`removed`, snapshot deleted). Private apps demand their password SERVER-side on every open.

  /**
   * Compiled-player cache. A snapshot is immutable (re-publish bumps `version`), so a compiled page
   * can be reused for every viewer of that version — the compile cost is paid once per version per
   * instance, and 10,000 viewers of one app cost the same CPU as one. Keyed by id+version; bounded.
   */
  /**
   * Bake the store app id in, which flips window.NavData from its per-device preview backend to the
   * REAL shared rows — the difference between "a chat app that talks to yourself" and one that talks
   * to everyone. Injected at SERVE time in both branches (baked page and live compile), never stored
   * in the bake, so the bake stays a pure function of the published files.
   */
  const withStoreAppId = (html: string, id: string): string => {
    const idTag = `<script>window.__NBAI_STORE_APP_ID=${JSON.stringify(id)};</script>`;
    return html.includes('<body>') ? html.replace('<body>', `<body>${idTag}`) : idTag + html;
  };
  const webPlayerCache = new Map<string, { html: string; kind: string }>();
  const WEB_PLAYER_CACHE_MAX = 40;

  /** One-click publish: snapshot the workspace, gate it, and hand back the share link. */
  /**
   * Server-side forensics for every web-store catch. The USER-facing reply stays generic (the
   * white-label law — no provider or infra detail ever reaches a user), but the REAL error must
   * land in the Cloud Run logs: the store's first live publish failed and this catch swallowed the
   * cause without a trace, turning a one-grep diagnosis into an autopsy. Logging is the fix's other
   * half — the query-shape fix kills this instance; the log line kills the silence for the class.
   */
  const logStoreError = (where: string, e: unknown) =>
    console.error(`[nav-store] ${where} failed:`, e instanceof Error ? e.stack || e.message : e);

  app.post('/api/nav-store/web/publish', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!me?.uid) return res.status(401).json({ error: 'Sign in to publish to the store.' });

    const workspaceId = typeof req.body?.workspaceId === 'string' ? req.body.workspaceId : '';
    if (!workspaceId) return res.status(400).json({ error: 'workspaceId is required.' });
    // Publishing DISTRIBUTES code — strict gate: the verified account must own the workspace.
    if (!verifiedWorkspaceReadOk(await verifyFirebaseToken(req), workspaceId)) {
      return res.status(403).json({ error: 'This workspace does not belong to you.' });
    }

    const name = (typeof req.body?.name === 'string' ? req.body.name : '').trim().slice(0, 60);
    const description = (typeof req.body?.description === 'string' ? req.body.description : '').trim().slice(0, 600);
    // AN ICON IS EITHER USED OR REFUSED OUT LOUD — never silently dropped (rule 5, honesty).
    // This used to fall back to `undefined` for anything oversized, so a creator who added an icon
    // published successfully and then found a listing with no icon and no explanation. The client now
    // fits every icon under the cap before sending (src/lib/appIcon.ts), so reaching this refusal means
    // something genuinely unusable arrived — and saying so beats a blank card.
    const rawIcon = typeof req.body?.iconDataUrl === 'string' ? req.body.iconDataUrl : '';
    if (rawIcon && !rawIcon.startsWith('data:image/')) {
      return res.status(400).json({ error: 'That app icon could not be read as an image. Pick a PNG or JPG.' });
    }
    if (rawIcon.length >= STORE_ICON_MAX_CHARS) {
      return res.status(400).json({ error: 'That app icon is too large. Use a smaller square picture — or press "Make icon" and let NavBharatAI create one.' });
    }
    const iconDataUrl = rawIcon || undefined;
    // Listing screenshots (admin report 2026-08-19). The sanitizer is the boundary of what may be stored
    // — anything non-image / oversize / over the count is dropped, never truncated into a broken image.
    const screenshots = sanitizeScreenshots(req.body?.screenshots);
    const visibility = req.body?.visibility === 'private' ? 'private' as const : 'public' as const;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!name) return res.status(400).json({ error: 'Give your app a name.' });
    if (visibility === 'private' && password.length < 4) {
      return res.status(400).json({ error: 'A private app needs a password of at least 4 characters.' });
    }

    try {
      // THE UNDERCUT RULE (admin 2026-08-15, superseding the flat re-list ban of the same day): a
      // paid remix MAY be re-listed — but never at or below the original creator's price, and never
      // free, however much it was edited ("chahe woh kitna bhi edit kar le"). Lineage makes editing
      // irrelevant: the parent travels with the workspace from the moment of remix.
      //
      // Publish carries no price field, so a paid remix LISTS AT THE FLOOR (one rupee above the
      // original) and the owner may raise it later — settings enforce the same floor. Refusing
      // publish until a price was typed would be a dead end; auto-pricing AT the floor is the only
      // number that is simultaneously lawful, minimal, and not our invention (the rule fixes it).
      const remixParent = await getRemixOrigin(workspaceId);
      let resaleFloorPrice: number | undefined;
      // PAID REMIX PARKED — with every remix free, there is no original price to undercut, so
      // auto-pricing a resale would invent a charge nobody asked for. The rule itself is untouched
      // and returns with the money.
      if (PAID_REMIX_ENABLED && remixParent) {
        const parentApp = await getWebApp(remixParent);
        if (parentApp && parentApp.status !== 'removed' && (parentApp.priceInr ?? 0) > 0) {
          const floor = resalePriceFloor(parentApp.priceInr ?? 0);
          if (floor > MAX_REMIX_PRICE_INR) {
            return res.status(403).json({ error: 'The original app is at the store\'s maximum price, so a resale above it isn\'t possible. The app is fully yours to build on — publish it with hosting or as an Android app instead.' });
          }
          resaleFloorPrice = floor;
        }
      }
      const workspaceFiles = await loadWorkspaceFiles(workspaceId);
      const gate = evaluateWebPublish(workspaceFiles);
      if (!gate.ok) return res.status(422).json({ error: gate.reason });

      /**
       * CONTENT-SAFETY SCAN (admin 2026-09-12: "app mart me app post ke samay scans chala do").
       *
       * Runs BEFORE anything is saved, because a refused publish must leave nothing behind. It is
       * regex over the app's own text, bounded per file — cheap next to the Firestore writes below,
       * and it costs no model call.
       *
       * The same scanner NavBharatAI hosting has used since hosting Phase A. It was never wired
       * here, which meant an instant app went live, reachable by anyone with the link, with nothing
       * having looked at it. See storePublishSafety.ts for the second hole this closes — an already
       * LISTED app being quietly rewritten into something else under its approved listing.
       */
      // The creator's own +18 setting decides the ADULT tier only — never the illegal one, which is
      // refused for every account in every state (see illegalContentRules.ts). Unreadable ⇒ off, the
      // safe direction, exactly as the setting itself resolves everywhere else.
      const publisherAdult = adultPreferenceFrom(
        await userProfileStore.get(me.uid)
          .then((p) => ({ optedIn: p?.adultOptIn, optedInAt: p?.adultOptInAt }))
          .catch(() => null),
      );
      const safety = assessPublishSafety(gate.files, undefined, { adultOptIn: publisherAdult.optedIn });
      if (safety.refuse) {
        audit('STORE_PUBLISH_REFUSED', { uid: me.uid, workspaceId, class: safety.contentClass, findings: safety.summary });
        return res.status(422).json({ error: safety.refusalMessage });
      }
      if (safety.flagged) {
        audit('STORE_PUBLISH_FLAGGED', { uid: me.uid, workspaceId, class: safety.contentClass, findings: safety.summary, held: safety.holdForReview });
      }

      // RE-PUBLISH = same listing, new version — one app id per (owner, workspace), so updating
      // never spawns a duplicate listing and the share link the creator already sent keeps working.
      const mine = await listMyWebApps(me.uid);
      const existing = mine.find((a) => a.workspaceId === workspaceId && a.status !== 'removed');
      const id = existing?.id ?? newWebAppId();
      const pw = visibility === 'private' ? hashAppPassword(password) : undefined;
      const record: WebStoreApp = {
        id,
        /**
         * A re-publish keeps its earned place: a listed app stays listed (same owner, same listing —
         * the admin reviewed the LISTING; content updates are the point of re-publishing).
         *
         * 🔴 UNLESS THE SCAN FLAGGED IT. That exemption was the attack: publish something clean, wait
         * for an admin to list it, then re-publish a phishing page into the same, already-approved
         * listing. A flagged app goes back to `unlisted` and back into the queue however it got
         * listed — the app still publishes and its own link still works, but being FEATURED has to
         * be earned again.
         *
         * A HELD app (admin 2026-11-26 — the sexual/illegal text check fired) goes further: its link
         * does NOT work for anyone but the owner and a store admin until an admin lists it. There is no
         * auto-approval for a web app at all; `forceUnlisted` is always true when it is held, so not
         * even an earlier listing survives.
         */
        status: existing?.status === 'listed' && !safety.forceUnlisted ? 'listed' : 'unlisted',
        heldForReview: safety.holdForReview,
        uid: me.uid,
        name, description, iconDataUrl,
        visibility,
        ...(pw ? { passwordHash: pw.hash, passwordSalt: pw.salt } : {}),
        workspaceId,
        // LINEAGE: a workspace born as a remix carries its parent onto everything it publishes. The
        // fact was recorded at remix time — the only moment it is knowable — and survives here.
        ...((existing?.parentAppId || await getRemixOrigin(workspaceId)) ? { parentAppId: existing?.parentAppId || (await getRemixOrigin(workspaceId))! } : {}),
        fileCount: Object.keys(gate.files).length,
        sizeBytes: Object.values(gate.files).reduce((n, c) => n + Buffer.byteLength(c, 'utf8'), 0),
        // "api sell nahi hogi" — the vars a remixer will have to bring, known at publish and shown
        // BEFORE anyone pays. The creator's own keys are already physically absent (scan + .env drop).
        apiVarsUsed: keyShapedEnvVars(gate.files),
        runs: existing?.runs ?? 0,
        remixes: existing?.remixes ?? 0,
        // RE-PUBLISH MUST NOT WIPE MONEY OR QUOTA STATE (found while adding the undercut rule): the
        // record replaces the doc wholesale, so any field not carried here is silently reset. The
        // price resetting to free on every update would undercut the CREATOR THEMSELVES; the data-row
        // counter resetting would let an app evade its storage quota by republishing.
        ...((): Record<string, number> => {
          const carried: Record<string, number> = {};
          const keptPrice = existing?.priceInr ?? 0;
          const price = resaleFloorPrice !== undefined ? Math.max(keptPrice, resaleFloorPrice) : keptPrice;
          if (price > 0) carried.priceInr = price;
          const rows = (existing as unknown as { dataRows?: number } | undefined)?.dataRows;
          if (typeof rows === 'number' && rows > 0) carried.dataRows = rows;
          return carried;
        })(),
        screenshotCount: screenshots.length,
        // What the scan actually saw, on the record an admin reads. Capped, and recorded on EVERY
        // publish (an empty array after a flagged version is the honest "this one came back clean").
        safetyFindings: safety.findings,
        safetyScannedAt: Date.now(),
        /**
         * What the app IS. `adult` gives it the 18+ badge and hides it from viewers who have not
         * turned the setting on; `general` changes nothing.
         *
         * `illegal` is no longer refused (admin 2026-11-26) — such an app is HELD (`heldForReview`
         * above), never served to the public. It is narrowed to `general` rather than cast, so the
         * stored class only ever means "how to show it once a person has listed it"; the finding
         * itself lives in `safetyFindings`, which is what the admin's review screen reads.
         */
        contentClass: safety.contentClass === 'adult' ? 'adult' as const : 'general' as const,
        publishedAt: Date.now(),
        version: (existing?.version ?? 0) + 1,
      };
      await saveWebApp(record, gate.files);
      // BAKE THE PAGE NOW, while we already hold the files (admin 2026-08-25, "app mart me app
      // jaldi open ho"): the page a viewer gets is fully determined at publish time, so compiling it
      // per-instance on first open was pure repeated latency — one doc read now replaces a
      // subcollection read + a 200–500 ms compile on every cold serve. Best-effort by design: the
      // publish already saved app + files above, and a failed or skipped bake (page too big for a
      // doc) only means opens fall back to today's serve-time compile — slower, never broken.
      //
      // 🔒 THE BAKE MUST NEVER BE ON THE PUBLISH'S CRITICAL PATH — and it was, which is why publishing
      // to App Mart stopped working (admin report 2026-08-27: "app mart me publish kar rahe hai, to
      // infinity loading hoti ja rahi hai … pahle ho rahe the"). This bake landed on 2026-08-25.
      //
      // The comment above promises "a failed or skipped bake only means opens fall back to today's
      // serve-time compile — slower, never broken". That reasoning covered a THROW, and a throw really
      // is harmless here: the try/catch swallows it and the publish completes.
      //
      // It did not cover SLOWNESS, and slowness is the failure this code actually has.
      // `renderPreview` Babel-compiles every module and `gzipSync` compresses the result — both
      // SYNCHRONOUS and CPU-bound. On a big app (a 3D game, a car-racing game) that is seconds of
      // blocked event loop inside the request, with no timeout, and a timeout could not have saved it
      // anyway: you cannot race a promise against synchronous work that is holding the only thread.
      // The user watches a spinner that has no end condition, and every other request served by that
      // Cloud Run instance waits behind it.
      //
      // Two changes, and the first is the one that matters:
      //   1. The bake happens AFTER the response is sent. The publish is already durable — app, files
      //      and screenshots are saved above — so the bake is pure speed optimisation and belongs
      //      nowhere near the user's wait. This is what makes an oversized app impossible to hang on.
      //   2. A size ceiling, so the biggest apps skip the CPU entirely rather than spending it to
      //      produce a page that saveWebAppBakedPage would refuse for exceeding the doc cap anyway.
      const hdrHost = req.get('host');
      const bakeOrigin = hdrHost ? `${(req.headers['x-forwarded-proto'] as string) || req.protocol || 'https'}://${hdrHost}` : undefined;
      const bakeAfterResponse = (): void => {
        if (!bakeWorthTrying(record.sizeBytes, record.fileCount)) return;
        // setImmediate, not a bare call: the response is flushed on this tick, so this runs strictly
        // after the user already has their answer.
        setImmediate(() => {
          try {
            void saveWebAppBakedPage(id, record.version, renderPreview(VirtualFileSystem.fromRecord(gate.files), bakeOrigin, `store-${id}`))
              .catch((e) => logStoreError('web/publish bake', e));
          } catch (e) { logStoreError('web/publish bake', e); }
        });
      };
      // Screenshots replace wholesale, in their own subcollection — best-effort so a screenshot write
      // failure never fails a publish whose app + files already saved. screenshotCount above stays
      // honest to what was ACCEPTED; getWebAppScreenshots is what the detail view actually serves.
      try { await saveWebAppScreenshots(id, screenshots); } catch (e) { logStoreError('web/publish screenshots', e); }
      webPlayerCache.delete(id); // the old version's compiled page must not survive the update
      res.json({
        ok: true, id, status: record.status, version: record.version, shareUrl: `/store/app/${id}`,
        // Held for a person: the creator is told plainly, with no rule name and no matched text.
        ...(safety.holdForReview ? { heldForReview: true as const, heldNotice: safety.heldMessage } : {}),
        ...(safety.contentClass === 'adult' ? { contentClass: 'adult' as const } : {}),
        // Not a refusal — they are allowed to build it, they simply have not said they are an adult
        // yet. Saying which switch would have made this ordinary beats leaving them to guess why
        // their app is waiting for review.
        ...(safety.adultWithoutOptIn ? {
          adultNotice: 'This app looks like it contains adult content, so it is waiting for review before it can be listed. '
            + 'Turn on Settings → Profile Settings → General → Adult content (18+) to publish 18+ apps normally — they are then shown only to viewers who have turned it on too.',
        } : {}),
        ...(resaleFloorPrice !== undefined && record.priceInr ? {
          priceInr: record.priceInr,
          priceNote: `This is a paid remix, so it lists at ₹${record.priceInr} — the rule is that a remix always costs more than the original. You can raise the price (never lower it below the original) under Nav App Store → My apps.`,
        } : {}),
      });
      // The user has their answer; the speed optimisation runs on our time, not theirs.
      bakeAfterResponse();
    } catch (e) {
      logStoreError('web/publish', e);
      res.status(502).json({ error: 'Publishing failed — nothing was published. Try again.' });
    }
  });

  /** Public listing metadata. A removed app is gone for viewers, honestly 404. */
  app.get('/api/nav-store/web/app/:id', async (req: Request, res: Response) => {
    try {
      const found = await getWebApp(String(routeParam(req.params.id) || ''));
      if (!found || !(await webAppServable(req, found))) return res.status(404).json({ error: 'This app is not on the store.' });
      // The detail view is the ONE place the screenshot bytes ship — never on the browse list, so a
      // gallery of listings stays light. Best-effort: a screenshot read failure still returns the app.
      const screenshots = (found.screenshotCount ?? 0) > 0 ? await getWebAppScreenshots(found.id).catch(() => []) : [];
      const creators = await resolveCreators([found.uid], realCreatorLookupDeps).catch(() => new Map());
      res.json({ app: toPublicWebApp(found, creators.get(found.uid)), screenshots });
    } catch (e) {
      logStoreError('web/app meta', e);
      res.status(502).json({ error: 'Could not load that app.' });
    }
  });

  /**
   * EDIT WITH AI (admin 2026-12-15) — which project the listing's OWNER should be taken back to.
   *
   * Identity comes from the verified token only. A caller who is not the owner gets `{ owner: false }`
   * and nothing about the workspace. For the owner, the project must still hold files: opening an
   * empty session would look exactly like "my app is gone", so a deleted project is said plainly
   * instead (the client shows the sentence, never a button that opens nothing).
   */
  app.get('/api/nav-store/web/app/:id/edit-target', async (req: Request, res: Response) => {
    try {
      const found = await getWebApp(String(routeParam(req.params.id) || ''));
      if (!found) return res.status(404).json({ error: 'This app is not on the store.' });
      const target = storeEditTarget(await verifyFirebaseToken(req), found);
      if (target.owner && target.sessionId) {
        // Only a definite "no project" (false) closes the door. `null` = the read failed: fail OPEN to
        // the project, because telling an owner their work is gone on a transient error is a lie.
        const holds = await workspaceHoldsProject(target.workspaceId).catch(() => null);
        if (holds === false) return res.json({ owner: true, sessionId: null, reason: EDIT_TARGET_GONE });
      }
      res.json(target);
    } catch (e) {
      logStoreError('web/edit-target', e);
      res.status(502).json({ error: 'Could not check this app right now.' });
    }
  });

  /**
   * OPEN = serve the compiled player page. The one place a private password is checked — and it is
   * checked HERE, before any file leaves the server, which is what makes "private" true rather than
   * decorative. POST so the password travels in a body, never in a URL that lands in logs/history.
   */
  const playerOpenLimiter = rateLimiter({ name: 'store-player-open', authed: 600, anon: 300, noun: 'app opens', anonGlobalPerHour: 50_000 });
  app.post('/api/nav-store/web/app/:id/open', playerOpenLimiter, async (req: Request, res: Response) => {
    try {
      const appId = String(routeParam(req.params.id) || '');
      /**
       * Both reads start together. See the note at the fast path below for why this is safe: the
       * bake is addressed by id and self-describes its version, so it cannot serve a stale page just
       * because it was fetched before we knew which version was current.
       *
       * `.catch(() => null)` because this is an OPTIMISATION, not the answer — a failed bake read
       * must fall through to the compile, never fail the open. And it is attached immediately so the
       * promise can never be an unhandled rejection while the listing read is still in flight.
       */
      const bakedEarly = readWebAppBake(appId).catch(() => null);
      const found = await getWebApp(appId);
      if (!found || !(await webAppServable(req, found))) {
        void bakedEarly;  // resolved and discarded — an app that is gone serves nothing
        return res.status(404).json({ error: 'This app is not on the store.' });
      }
      if (found.visibility === 'private') {
        const pw = typeof req.body?.password === 'string' ? req.body.password : '';
        // The password is a credential: guesses are counted per (app, address), across instances (privateAppPasswordBudget.ts).
        const budget = await privateAppPasswordBudget(found.id, addressRateKey(req), pw);
        if (!budget.allowed) {
          res.setHeader('Retry-After', String(budget.retryAfterSec));
          return res.status(429).json({ error: 'Too many password attempts. Please wait a few minutes and try again.', requiresPassword: true });
        }
        if (!verifyAppPassword(pw, found.passwordHash, found.passwordSalt)) {
          return res.status(401).json({ error: 'This app is private — the password is wrong or missing.', requiresPassword: true });
        }
      }
      const cacheKey = `${found.id}@${found.version}`;
      let compiled = webPlayerCache.get(cacheKey);
      if (!compiled) {
        // FAST PATH — the page baked at publish time: one small doc read instead of every file +
        // a compile. Version-checked inside, so a re-publish can never serve its predecessor.
        //
        // ⚡ IT WAITS FOR NOTHING (admin 2026-09-12: "app open speed badha sakte ho to badha dena").
        // The bake read used to start only after the listing read had come back, so a cold open paid
        // TWO Firestore round trips end to end. It does not actually need the listing: the bake doc
        // is addressed by id alone and carries its own version and runtime, so it is started in
        // parallel with the listing read above (see `bakedEarly`) and judged HERE, where the current
        // version is known. The staleness rule itself is unchanged and still lives in exactly one
        // place — `bakeIsCurrent` — so a superseded or wrong-runtime bake is discarded exactly as
        // before. The only thing that changed is that the wait no longer happens twice.
        const bake = await bakedEarly;
        const baked = bake && bakeIsCurrent({ version: bake.version, runtime: bake.runtime }, found.version)
          ? bake.html
          : null;
        if (baked) compiled = { html: withStoreAppId(baked, found.id), kind: 'web' };
      }
      // A page compiled HERE had no usable bake: the app was published before bakes covered its size, or a platform release
      // changed the runtime that made its bake. It is kept after the answer is sent, so that one open pays the compile
      // and the next open on any instance does not (bakes were written only at publish, so such an app stayed slow until
      // its creator published again).
      let bakeLater: (() => void) | null = null;
      if (!compiled) {
        const files = await getWebAppFiles(found.id);
        if (Object.keys(files).length === 0) return res.status(404).json({ error: 'This app has no published files.' });
        const hdrHost = req.get('host');
        const origin = hdrHost ? `${(req.headers['x-forwarded-proto'] as string) || req.protocol || 'https'}://${hdrHost}` : undefined;
        const vfs = VirtualFileSystem.fromRecord(files);
        // The SAME compiler the in-browser preview uses — one engine, one set of guarantees. The
        // client renders this html in a sandboxed iframe WITHOUT allow-same-origin (opaque origin),
        // so a store app can never read the platform's storage or tokens.
        const html = renderPreview(vfs, origin, `store-${found.id}`);
        compiled = { html: withStoreAppId(html, found.id), kind: 'web' };
        const sourceBytes = Object.values(files).reduce((n, c) => n + Buffer.byteLength(c, 'utf8'), 0);
        if (bakeWorthTrying(sourceBytes, Object.keys(files).length)) {
          const version = found.version;
          bakeLater = () => { void saveWebAppBakedPage(found.id, version, html).catch((e) => logStoreError('web/open bake', e)); };
        }
      }
      // One L1 write for BOTH sources (baked doc or live compile), so a hot app costs zero reads.
      if (!webPlayerCache.has(cacheKey)) {
        webPlayerCache.set(cacheKey, compiled);
        if (webPlayerCache.size > WEB_PLAYER_CACHE_MAX) {
          const oldest = webPlayerCache.keys().next().value;
          if (oldest !== undefined) webPlayerCache.delete(oldest);
        }
      }
      bumpWebAppCounter(found.id, 'runs');
      res.setHeader('Cache-Control', 'private, no-store');
      // The API origin this request reached, so a store app's online socket dials the API and not the phone's own
      // shell (storeApiOrigin.ts). Per response, like the access capability — never in the shared cache.
      const apiOrigin = storeApiOrigin(req.headers as Record<string, string | string[] | undefined>, req.protocol);
      // The page's public/ folder (its 3D models and sounds) — storePublicFiles.ts. Reads the two globals above, so it goes last.
      res.json({ html: withPublicFiles(withApiOrigin(withNavDataAccess(compiled.html, found), apiOrigin)), name: found.name });
      if (bakeLater) setImmediate(bakeLater);
    } catch (e) {
      logStoreError('web/open', e);
      res.status(502).json({ error: 'Could not open that app.' });
    }
  });

  /** The browsable store — LISTED apps only (admin-curated discovery; links work from `unlisted`). */
  app.get('/api/nav-store/web/apps', async (req: Request, res: Response) => {
    try {
      /**
       * 18+ APPS ARE HIDDEN FROM BROWSE unless the viewer has turned the setting on (Phase 2 + 5).
       *
       * Filtered on the SERVER, not in the client's render: a client-side filter ships the listings
       * to the browser and merely declines to draw them, which is not hiding. A signed-out or
       * unreadable viewer is treated as OFF — the safe direction for this one, always.
       *
       * The app's own LINK still works: this governs discovery, which is what the setting promises.
       */
      const viewer = await verifyFirebaseToken(req)
        .then((uid) => (uid ? userProfileStore.get(uid) : null))
        .then((p) => adultPreferenceFrom({ optedIn: p?.adultOptIn, optedInAt: p?.adultOptInAt }))
        .catch(() => adultPreferenceFrom(null));
      // The shared part — the same for every viewer — read at most once a minute per instance (audit 2026-10-11:
      // it was up to 500 documents plus a profile read per creator on EVERY page view). The viewer's own 18+
      // setting is applied below, after the shared read, never baked into it.
      const listed = await publicListings.get('web-apps', async () => {
        const rows = await listListedWebApps();
        // Who made each app (admin 2026-09-27). A lookup failure costs the creator line, never the list.
        const creators = await resolveCreators(rows.map((a) => a.uid), realCreatorLookupDeps).catch(() => new Map());
        return rows.map((a) => toPublicWebApp(a, creators.get(a.uid)));
      });
      let visible = listed.filter((a) => !hiddenFromBrowse({ contentClass: a.contentClass }, {
        optedIn: viewer.optedIn,
        // The native shell never shows 18+ content at all — see adultContent.ts for why that is a
        // Play-policy decision rather than a preference.
        isNative: isNativeRequest(req),
      }));
      const appMartPins = await getAppMartPins().catch(() => []);
      const webPinRank = new Map<string, number>(appMartPins.map((p, index) => [`${p.kind}:${p.id}`, index] as const));
      const pinnedFirst = <T extends { id: string }>(rows: T[]): T[] => rows.map((row, index) => ({ row, index }))
        .sort((a, b) => {
          const ar = webPinRank.get(`web:${a.row.id}`), br = webPinRank.get(`web:${b.row.id}`);
          return (ar === undefined ? 1 : 0) - (br === undefined ? 1 : 0)
            || (ar === undefined ? a.index - b.index : (ar - (br ?? 0)));
        }).map(({ row }) => row);                                        // the order says it; no "pinned" field (see /api/nav-store/apps)
      visible = pinnedFirst(visible);
      // FOR YOU (admin 2026-10-14). `?sort=newest` or no `sort` = the list exactly as before (newest
      // first). `?sort=foryou&seed=…` = personalised + trending, seed-stable so paging never reshuffles.
      // Any failure in the ranking falls back to the chronological list — the store never breaks for it.
      if (req.query.sort === 'foryou' && forYouEnabled(process.env.APPMART_FOR_YOU)) {
        try {
          const uid = await verifyFirebaseToken(req).catch(() => null);
          const [signals, affinity] = await Promise.all([readSignals(), readAffinity(uid ?? null)]);
          const ranked = pinnedFirst(rankForYou(visible, { signals, affinity, seed: cleanSeed(req.query.seed), now: Date.now() }));
          const page = pageOf(ranked, req.query.offset, req.query.limit);
          res.setHeader('Cache-Control', 'private, no-store');
          return res.json({ apps: page.items, nextOffset: page.nextOffset, sort: 'foryou', personalized: !!affinity });
        } catch (e) {
          logStoreError('web/apps foryou', e);
        }
      }
      res.setHeader('Cache-Control', 'private, max-age=30');
      res.json({ apps: visible, sort: parseSortMode(req.query.sort) === 'foryou' ? 'newest-fallback' : 'newest' });
    } catch (e) {
      logStoreError('web/apps list', e);
      res.status(502).json({ error: 'Could not load the store.' });
    }
  });

  /**
   * App Mart engagement events for For You — batched by the client (≤50 per call, sendBeacon on hide).
   * Signed-out viewers count toward global trending only. Unknown/unlisted app ids are dropped.
   */
  const eventsLimiter = rateLimiter({ name: 'appmart-events', authed: 120, anon: 60, noun: 'events', durable: false, anonGlobalPerHour: 50_000 });
  app.post('/api/app-mart/events', eventsLimiter, async (req: Request, res: Response) => {
    if (!forYouEnabled(process.env.APPMART_FOR_YOU)) return res.status(204).end();
    try {
      const events = cleanEvents((req.body as { events?: unknown } | undefined)?.events);
      if (events.length === 0) return res.status(204).end();
      const uid = await verifyFirebaseToken(req).catch(() => null);
      const listed = await listedWebAppsShared();
      const byId = new Map<string, AppMeta>(listed.map((a) => [a.id, a]));
      recordEvents(uid ?? null, events, (id) => byId.get(id));
      res.status(204).end();
    } catch (e) {
      logStoreError('appmart events', e);
      res.status(204).end();
    }
  });

  /** The creator's own web apps — includes unlisted/removed, because they are the owner. */
  app.get('/api/nav-store/web/mine', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!me?.uid) return res.status(401).json({ error: 'Sign in first.' });
    try {
      const mine = await listMyWebApps(me.uid);
      const creators = await resolveCreators([me.uid], realCreatorLookupDeps).catch(() => new Map());
      res.json({ apps: mine.map((a) => ({ ...toPublicWebApp(a, creators.get(a.uid)), status: a.status, workspaceId: a.workspaceId, heldForReview: !!a.heldForReview })) });
    } catch (e) {
      logStoreError('web/mine', e);
      res.status(502).json({ error: 'Could not load your apps.' });
    }
  });

  /** Owner controls: visibility/password, or unpublish (a real removal — snapshot deleted). */
  app.post('/api/nav-store/web/app/:id/settings', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!me?.uid) return res.status(401).json({ error: 'Sign in first.' });
    try {
      const found = await getWebApp(String(routeParam(req.params.id) || ''));
      if (!found || found.uid !== me.uid) return res.status(404).json({ error: 'No such app of yours.' });
      if (req.body?.action === 'unpublish') {
        // An owner unpublishing their own app is recorded too, marked `owner` — it is not a takedown,
        // and an investigator must be able to tell the two apart at a glance rather than infer it.
        await recordTakedown({
          surface: 'app_mart_web',
          contentId: found.id,
          name: found.name,
          ownerUid: found.uid,
          ownerEmail: me.email || '',
          reason: 'unpublished by the owner',
          actor: 'owner',
          removedAt: Date.now(),
          contentHash: hashContent(await getWebAppFiles(found.id).catch(() => null)),
        });
        await removeWebApp(found.id, 'unpublished by the owner', me.email || me.uid);
        return res.json({ ok: true, status: 'removed' });
      }
      if (req.body?.priceInr !== undefined) {
        // Refused HERE, not just hidden in the UI: a price that cannot be stored cannot later be
        // charged by any path. Honest about what it is — parked, not broken.
        if (!PAID_REMIX_ENABLED) {
          return res.status(503).json({ error: 'Selling apps is coming soon — every app on the store is free to remix right now. Publish and share it; you will be able to set a price when it opens.' });
        }
        const price = validateRemixPrice(req.body.priceInr);
        if (!price.ok) return res.status(400).json({ error: price.reason });
        // The undercut rule, at the second place a price is ever set. The floor is the parent's
        // price AT THIS MOMENT — the original creator's current ask is what must not be undercut.
        if (found.parentAppId) {
          const parent = await getWebApp(found.parentAppId);
          if (parent && parent.status !== 'removed') {
            const check = resalePriceCheck(price.priceInr, parent.priceInr ?? 0);
            if (!check.ok) return res.status(403).json({ error: check.reason });
          }
        }
        await updateWebApp(found.id, { priceInr: price.priceInr });
        return res.json({ ok: true, priceInr: price.priceInr });
      }
      const visibility = req.body?.visibility === 'private' ? 'private' as const : req.body?.visibility === 'public' ? 'public' as const : null;
      if (!visibility) return res.status(400).json({ error: 'Nothing to change.' });
      if (visibility === 'private') {
        const password = typeof req.body?.password === 'string' ? req.body.password : '';
        if (password.length < 4) return res.status(400).json({ error: 'A private app needs a password of at least 4 characters.' });
        const pw = hashAppPassword(password);
        await updateWebApp(found.id, { visibility, passwordHash: pw.hash, passwordSalt: pw.salt });
      } else {
        await makeWebAppPublic(found.id);
      }
      res.json({ ok: true, visibility });
    } catch (e) {
      logStoreError('web/settings', e);
      res.status(502).json({ error: 'Could not save that change.' });
    }
  });

  /**
   * REMIX — "make it yours" (Kadam 2). Copies the published snapshot into the CALLER'S OWN fresh
   * workspace, so the store's viewer becomes a creator in one tap.
   *
   * The trust rules, in order:
   *   • A PRIVATE app demands its password here exactly as /open does — remix is a stronger read
   *     than viewing (it hands over the code), so it can never require less.
   *   • The TARGET workspace must belong to the caller (verified owner, or an anon workspace by its
   *     unguessable sid — the same capability model v5 itself uses, so signed-out remix works).
   *   • The target must be EMPTY. Remixing into a workspace that has files would silently bury
   *     someone's real work under a stranger's app — refused, never merged.
   *   • What is copied is the published SNAPSHOT — never the creator's live workspace.
   */
  app.post('/api/nav-store/web/app/:id/remix', async (req: Request, res: Response) => {
    try {
      const found = await getWebApp(String(routeParam(req.params.id) || ''));
      if (!found || !(await webAppServable(req, found))) return res.status(404).json({ error: 'This app is not on the store.' });
      if (found.visibility === 'private') {
        const pw = typeof req.body?.password === 'string' ? req.body.password : '';
        // The password is a credential: guesses are counted per (app, address), across instances (privateAppPasswordBudget.ts).
        const budget = await privateAppPasswordBudget(found.id, addressRateKey(req), pw);
        if (!budget.allowed) {
          res.setHeader('Retry-After', String(budget.retryAfterSec));
          return res.status(429).json({ error: 'Too many password attempts. Please wait a few minutes and try again.', requiresPassword: true });
        }
        if (!verifyAppPassword(pw, found.passwordHash, found.passwordSalt)) {
          return res.status(401).json({ error: 'This app is private — the password is wrong or missing.', requiresPassword: true });
        }
      }
      // WHO IS THIS? Asked ONCE, at the top, and reused by every decision below. Verifying the same
      // token twice in one request is a way for two answers to disagree (a token expiring between
      // the two calls), and "who is the caller" must have exactly one answer per request.
      const remixerIdentity = await verifyFirebaseIdentity(req);
      const remixerUid = remixerIdentity?.uid ?? null;
      const remixerEmail = identityGrantEmail(remixerIdentity);
      const target = typeof req.body?.targetWorkspaceId === 'string' ? req.body.targetWorkspaceId : '';
      if (!target) return res.status(400).json({ error: 'targetWorkspaceId is required.' });
      if (!verifiedWorkspaceReadOk(remixerUid, target)) {
        return res.status(403).json({ error: 'That workspace does not belong to you.' });
      }
      const already = await loadWorkspaceFiles(target);
      if (Object.keys(already).length > 0) {
        return res.status(409).json({ error: 'That workspace already has files — remix into a fresh app instead.' });
      }
      // ── PLAN GATE (admin 2026-09-12: "remix sirf wahi user kar sakta hai, jisme 149₹ ya usse
      // adhik ka plan liya hai, har koi nahi") ──────────────────────────────────────────────────
      //
      // The SAME decision the Community Gallery's remix uses — `remixPlanGate.ts`, shared on purpose,
      // because this exact gap is what let one pricing page be true on one screen and false on the
      // other. Both hosting tiers have always listed "Remix any app in the gallery" as an included
      // benefit; this is what makes that sentence true here too.
      //
      // Three exemptions live in the shared module and are load-bearing: your OWN app, an app you
      // ALREADY BOUGHT (the store's "buy once, take the code whenever you like" promise, which a
      // plan gate must never retroactively take back), and the admin free-list. It fails OPEN.
      const ownsThisApp = !!remixerUid && remixerUid === found.uid;
      // Only asked when it can change the answer: an owner is already exempt, and a signed-out
      // visitor has nothing to have bought.
      const boughtThisApp = !ownsThisApp && !!remixerUid && PAID_REMIX_ENABLED
        ? await hasPurchased(found.id, remixerUid).catch(() => false)
        : false;
      const plansOn = hostingPlansEnabled();
      // The probe is the only step that costs a read, so it is skipped whenever the gate cannot need
      // it. `known: false` is the honest "we could not ask", which the gate treats as ALLOW.
      const planProbe = plansOn && remixerUid && !ownsThisApp && !boughtThisApp
        ? await probeHostingPlan(remixerUid).catch(() => ({ known: false, active: false }))
        : { known: false, active: false };
      const gate = remixGate({
        plansEnabled: plansOn,
        uid: remixerUid,
        freeListed: isAgentV3FreeUser(remixerUid ?? undefined, remixerEmail),
        isOwnApp: ownsThisApp,
        alreadyPurchased: boughtThisApp,
        planKnown: planProbe.known,
        planActive: planProbe.active,
      });
      if (!gate.allow) {
        const refusal = remixRefusal(gate.reason, hostingPlanPriceInr());
        return res.status(refusal.status).json(refusal.body);
      }

      // ── PAID REMIX (Kadam 3) ──────────────────────────────────────────────────────────────────
      // Non-refundable by decision, fair by construction (the app is free to RUN before buying).
      // Owners and past buyers pay nothing; an anonymous viewer has no wallet, so a paid remix
      // needs sign-in — said plainly, never a dead button.
      // The single place a remix's price is READ. Parked ⇒ 0, so every branch below (sign-in demand,
      // wallet check, debit, creator credit) is skipped by the same condition that already handled a
      // free app — no separate "disabled" code path to keep in sync, and no way for a stored price
      // on an old listing to charge anyone.
      const price = PAID_REMIX_ENABLED ? (found.priceInr ?? 0) : 0;
      // Reused from the gate above rather than re-verified: two `verifyFirebaseToken` calls in one
      // request could, in principle, disagree (an expiring token), and "who is this?" must have one
      // answer per request — the gate's answer.
      const buyerUid = remixerUid;
      let settlementNote: string | undefined;
      // "Buy once, take the code whenever you like" (admin 2026-08-16) — reported back so v5 can say
      // "copied again" rather than "yours now". Only read when there IS a price: while paid remix is
      // parked this stays false and costs no lookup.
      let alreadyOwned = false;
      if (price > 0 && buyerUid !== found.uid) {
        if (!buyerUid) return res.status(401).json({ error: `This remix costs ₹${price} — sign in to buy it (it's non-refundable; you can use the app free first).` });
        // Already resolved by the gate (it is one of the gate's exemptions), so this is a reuse, not
        // a second read of the same record.
        const owned = boughtThisApp;
        alreadyOwned = owned;
        if (!owned) {
          const afford = await canAffordRemix(buyerUid, price);
          if (!afford.ok) return res.status(402).json({ error: afford.reason });
        }
      }
      const files = await getWebAppFiles(found.id);
      if (Object.keys(files).length === 0) return res.status(404).json({ error: 'This app has no published files.' });
      // DELIVER FIRST, CHARGE AFTER — the platform's "working result or free" order. A debit failure
      // after delivery means the buyer got it free; the reverse order could take money for nothing.
      // THE ADMIN'S KEY RULE ("api user B ko deni hogi"): the creator's keys were never in the
      // snapshot — but B's copy must SAY what it needs, or B's first build fails mysteriously. An
      // .env.example listing the key-shaped vars is the platform's own convention: v5's existing
      // secret-preflight reads it and asks B for THEIR OWN keys at the right moment. Merged over the
      // snapshot's own example if one shipped, so nothing the creator wrote is lost.
      const neededVars = keyShapedEnvVars(files);
      const delivered: Record<string, string> = { ...files };
      if (neededVars.length > 0) {
        delivered['.env.example'] = generateEnvExample(neededVars, files['.env.example'] ?? null);
      }
      await saveWorkspaceFiles(target, delivered);
      await recordRemixOrigin(target, found.id);
      if (price > 0 && buyerUid && buyerUid !== found.uid) {
        const settled = await settleRemixPurchase({ appId: found.id, appName: found.name, buyerUid, creatorUid: found.uid, priceInr: price });
        settlementNote = settled.note;
      }
      bumpWebAppCounter(found.id, 'remixes');
      res.json({ ok: true, fileCount: Object.keys(files).length, name: found.name, apiKeysNeeded: neededVars, alreadyOwned, ...(settlementNote ? { settlementNote } : {}) });
    } catch (e) {
      logStoreError('web/remix', e);
      res.status(502).json({ error: 'The remix failed — nothing was copied.' });
    }
  });

  /**
   * WHAT THIS BUYER OWNS (admin 2026-08-16: "purchase ho jaye to us par kharidne wale ka naam likh
   * jaye, fir jitni baar chahe code copy kare — par bas wahi ek app").
   *
   * A purchase is a permanent entitlement, not a one-shot download. The record and the free
   * re-remix already existed; this is the missing half — being able to SEE what you own, so the
   * guarantee is usable instead of theoretical. Nothing here grants anything: the remix route
   * re-checks `hasPurchased` for the ONE app being copied, so this list can never widen access.
   */
  app.get('/api/nav-store/web/purchases', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!me?.uid) return res.status(401).json({ error: 'Sign in to see the apps you own.' });
    try {
      const owned = await listPurchases(me.uid);
      // The listing may have been removed or renamed since the purchase; the ENTITLEMENT survives
      // either way, so a missing listing is reported honestly rather than dropped from the list.
      const apps = await Promise.all(owned.map(async (p) => {
        const found = await getWebApp(p.appId);
        return {
          appId: p.appId,
          priceInr: p.priceInr,
          at: p.at,
          name: found && found.status !== 'removed' ? found.name : null,
          available: !!found && found.status !== 'removed',
        };
      }));
      res.json({ apps });
    } catch (e) {
      logStoreError('web/purchases', e);
      res.status(502).json({ error: 'Could not load the apps you own.' });
    }
  });

  /** Viewer report — the store's immune system. Requires sign-in so reports carry accountability. */
  //
  // 🔒 A SIGNED-OUT VIEWER MAY REPORT. This required sign-in, and that was backwards for this store.
  //
  // App Mart's whole promise is "one click — others run your app instantly in their browser. No APK,
  // no hosting, no install." The person who opens a shared link and finds a scam, a stolen app or a
  // broken game is therefore, in the ordinary case, NOT signed in — so the requirement excluded
  // precisely the people the reporting exists for, and did it silently (the player showed nothing at
  // all on a 401, which is how the admin met this on 2026-08-27).
  //
  // It did not buy safety in exchange. A report triggers nothing automatic — it queues for a human —
  // and anyone willing to abuse it can make an account in a minute. The requirement stopped honest
  // viewers and inconvenienced nobody else. The real ceiling on abuse is the rate limit below, and
  // an anonymous report is recorded honestly as anonymous so a reviewer can weigh it accordingly.
  // Per HOUR. DURABLE on purpose (the default) — the shared Firestore bucket, not the per-instance
  // one: with several Cloud Run instances a per-instance limit multiplies by the instance count, which
  // is not a limit at all for the one endpoint whose whole protection IS the limit. Reports are rare,
  // so the write it costs is nothing. anonGlobalPerHour is the ceiling a per-IP limit cannot give —
  // it caps the whole platform's anonymous reports, so rotating IPs buys nothing.
  const reportLimiter = rateLimiter({ name: 'store-report', authed: 30, anon: 10, noun: 'reports', anonGlobalPerHour: 2_000 });
  app.post('/api/nav-store/web/app/:id/report', reportLimiter, async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    const reason = (typeof req.body?.reason === 'string' ? req.body.reason : '').trim();
    if (reason.length < 5) return res.status(400).json({ error: 'Say briefly what is wrong with this app.' });
    try {
      const found = await getWebApp(String(routeParam(req.params.id) || ''));
      if (!found || !(await webAppServable(req, found))) return res.status(404).json({ error: 'This app is not on the store.' });
      await reportWebApp(found.id, me?.uid || 'anon', reason);
      res.json({ ok: true });
    } catch (e) {
      logStoreError('web/report', e);
      res.status(502).json({ error: 'Could not send the report.' });
    }
  });

  /**
   * Admin: WHAT PEOPLE ACTUALLY REPORTED.
   *
   * 🔒 THE REASON THIS ROUTE EXISTS AT ALL (admin 2026-08-27). Reports were written to a Firestore
   * subcollection that NOTHING in the codebase read. Not a route, not a screen, not an alert. A
   * viewer could report a scam, get "Report sent — a person will look at it", and no person ever
   * would — because there was no way for one to look.
   *
   * That is the second absolute rule exactly: a feature that looks done and does nothing. The button
   * failing silently was the visible bug; this was the real one, and it would have survived the fix
   * to the button completely intact.
   */
  app.get('/api/nav-store/web/admin/reports', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!storeAdminRequest(req, identityGrantEmail(me))) return res.status(403).json({ error: 'Not allowed.' });
    try {
      res.json({ reports: await listWebAppReports() });
    } catch (e) {
      logStoreError('web/admin reports', e);
      res.status(502).json({ error: 'Could not load the reports.' });
    }
  });

  // ═══ SHARED DATA (Kadam 4) — append + list, hard-quota'd; see navStoreWebData.ts ═══
  //
  // CORS IS THE POINT, not an oversight: the caller is the app itself, running in the player's
  // OPAQUE-ORIGIN iframe, so every one of its fetches is cross-origin. Anonymous by design (viewers
  // have no session inside the sandbox); protection is quotas + the platform's rate limiter — the
  // same trade /api/esm/* already makes for the same iframe.
  const dataCors = (res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', `Content-Type, ${NAVDATA_TOKEN_HEADER}`);
    res.setHeader('Cache-Control', 'private, no-store');
  };
  app.options('/api/nav-store/web/app/:id/data/:collection', (_req: Request, res: Response) => {
    dataCors(res);
    res.status(204).end();
  });

  const dataWriteLimiter = rateLimiter({ name: 'store-data-write', authed: 600, anon: 300, noun: 'writes', durable: false, anonGlobalPerHour: 20_000 });
  const dataReadLimiter = rateLimiter({ name: 'store-data-read', authed: 2_000, anon: 1_000, noun: 'reads', durable: false });

  app.post('/api/nav-store/web/app/:id/data/:collection', dataWriteLimiter, async (req: Request, res: Response) => {
    dataCors(res);
    const collection = String(routeParam(req.params.collection) || '');
    if (!isValidDataCollection(collection)) return res.status(400).json({ error: 'Collection names are short lowercase words (letters, digits, - or _).' });
    try {
      const found = await getWebApp(String(routeParam(req.params.id) || ''));
      if (!found || found.status === 'removed') return res.status(404).json({ error: 'This app is not on the store.' });
      if (!canAccessNavData(found, req.get(NAVDATA_TOKEN_HEADER))) {
        return res.status(401).json({ error: 'Private app access has expired or is missing. Reopen the app and enter its password.', requiresPassword: true });
      }
      const result = await addDataRow(found.id, collection, req.body?.data);
      if (!result.ok) return res.status(result.status).json({ error: result.reason });
      res.json({ ok: true, row: result.row });
    } catch (e) {
      logStoreError('web/data write', e);
      res.status(502).json({ error: 'The row could not be saved — nothing was stored.' });
    }
  });

  app.get('/api/nav-store/web/app/:id/data/:collection', dataReadLimiter, async (req: Request, res: Response) => {
    dataCors(res);
    const collection = String(routeParam(req.params.collection) || '');
    if (!isValidDataCollection(collection)) return res.status(400).json({ error: 'Collection names are short lowercase words (letters, digits, - or _).' });
    try {
      const found = await getWebApp(String(routeParam(req.params.id) || ''));
      if (!found || found.status === 'removed') return res.status(404).json({ error: 'This app is not on the store.' });
      if (!canAccessNavData(found, req.get(NAVDATA_TOKEN_HEADER))) {
        return res.status(401).json({ error: 'Private app access has expired or is missing. Reopen the app and enter its password.', requiresPassword: true });
      }
      res.json({ rows: await listDataRows(found.id, collection, Number(req.query.limit) || 50) });
    } catch (e) {
      logStoreError('web/data read', e);
      res.status(502).json({ error: 'Could not load the rows.' });
    }
  });

  // ═══ THE APP'S OWN public/ FILES — its 3D models and sounds (storePublicFiles.ts) ═══
  //
  // A store app's snapshot is text only; its .glb models and recorded sounds stay in the creator's workspace asset
  // store. Without this route a published game could not load a single one of them (admin report 2026-12-04: the car
  // picked from the library showed in the preview and was gone once published). Anonymous and CORS-open for the same
  // reason as the shared data above: the caller is the app in the player's opaque-origin iframe.
  const publicCors = (res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', NAVDATA_TOKEN_HEADER);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  };
  let libraryModels: ReturnType<typeof createDurableAssetCache> | null = null;
  const libraryModelBytes = async (sha: string): Promise<Uint8Array | null> => {
    try {
      libraryModels ??= createDurableAssetCache(gameAssetObjectStore(), REVIEWED_GAME_ASSETS);
      return await libraryModels.read(sha);
    } catch { return null; }
  };
  const publicFileLimiter = rateLimiter({ name: 'store-public-file', authed: 3_000, anon: 1_500, noun: 'file loads', durable: false });
  app.options('/api/nav-store/web/app/:id/public/*splat', (_req: Request, res: Response) => {
    publicCors(res);
    res.status(204).end();
  });
  app.get('/api/nav-store/web/app/:id/public/*splat', publicFileLimiter, async (req: Request, res: Response) => {
    publicCors(res);
    const path = storePublicPath(splatPath(req.params));
    if (!path) return res.status(404).json({ error: 'Not a file this app can load.' });
    try {
      const found = await getWebApp(String(routeParam(req.params.id) || ''));
      if (!found || found.status === 'removed') return res.status(404).json({ error: 'This app is not on the store.' });
      const access = storePublicAccess(path, found, canAccessNavData(found, req.get(NAVDATA_TOKEN_HEADER)));
      if (access === 'refused') return res.status(404).json({ error: 'This file loads only for people who opened the app with its password.' });
      let bytes: Uint8Array | null = await readWorkspaceAssetBytes(found.workspaceId, `public/${path}`, IMPORT_LIMITS.maxEmbeddedMediaBytes);
      const sha = LIBRARY_MODEL_FILE.exec(path)?.[1];
      if (sha) {
        // A library model is exactly the bytes its name pins — never anything else, whoever's store held them.
        if (bytes && createHash('sha256').update(bytes).digest('hex') !== sha) bytes = null;
        bytes ??= await libraryModelBytes(sha);
      }
      if (!bytes) return res.status(404).json({ error: 'This file is not in the published app.' });
      res.setHeader('Content-Type', storePublicMime(path));
      res.setHeader('Content-Length', String(bytes.byteLength));
      // A private app's own file is never kept by a shared cache.
      res.setHeader('Cache-Control', access === 'own' && found.visibility === 'private' ? 'private, no-store' : storePublicCacheControl(path));
      res.status(200).end(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    } catch (e) {
      logStoreError('web/public file', e);
      res.status(502).json({ error: 'Could not load that file.' });
    }
  });

  /** Admin: the listing queue + decisions. Same review discipline as the APK store. */
  app.get('/api/nav-store/web/admin/queue', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!storeAdminRequest(req, identityGrantEmail(me))) return res.status(403).json({ error: 'Not allowed.' });
    try {
      // `?status=listed` returns the apps ON the store, so an app the admin just listed stays on the review
      // screen saying so, with a Remove button — the APK lane has done this since 2026-08-21, and the web
      // lane was its unhunted sibling: listing an app emptied the review page (admin 2026-10-04).
      const listed = String(req.query.status || '') === 'listed';
      res.json({ apps: listed ? await listListedWebApps(200) : await listUnlistedWebApps() });
    } catch (e) {
      logStoreError('web/admin queue', e);
      res.status(502).json({ error: 'Could not load the queue.' });
    }
  });

  app.post('/api/nav-store/web/admin/review', async (req: Request, res: Response) => {
    const me = await verifyFirebaseIdentity(req);
    if (!storeAdminRequest(req, identityGrantEmail(me))) return res.status(403).json({ error: 'Not allowed.' });
    publicListings.forget(); // only an admin's review clears the shared listing
    const id = String(req.body?.id || '');
    const decision = String(req.body?.decision || '');
    if (!id || !['listed', 'removed'].includes(decision)) {
      return res.status(400).json({ error: 'An app id and a decision (listed or removed) are required.' });
    }
    // Q-681: a removal deletes the creator's app, so it carries the admin's own reason.
    const why = readReviewReason(req.body, decision === 'removed');
    if (!why.ok) return res.status(400).json({ error: why.error });
    const removalReason = recordedReviewReason(why);
    try {
      const found = await getWebApp(id);
      if (!found) return res.status(404).json({ error: 'No such app.' });
      // Fires only on the TRANSITION into 'listed' — a re-publish that was already listed and stays
      // listed (see navStoreWeb.ts's saveWebApp) must never re-congratulate the creator.
      const enteringListed = decision === 'listed' && found.status !== 'listed';
      if (decision === 'removed') {
        await setAppMartPin('web', id, false).catch(() => undefined);
        // Before the snapshot is deleted, while the files can still be hashed.
        await recordTakedown({
          surface: 'app_mart_web',
          contentId: id,
          name: found.name,
          ownerUid: found.uid,
          reason: removalReason,
          actor: 'admin',
          removedBy: me?.email || 'admin',
          removedAt: Date.now(),
          contentHash: hashContent(await getWebAppFiles(id).catch(() => null)),
          findings: (found.safetyFindings ?? []).map((f) => `${f.severity}:${f.rule}`),
        });
        await removeWebApp(id, removalReason, me?.email || 'admin');
      } else {
        // Listing is the admin's approval, so it is also what releases a HELD app (admin 2026-11-26).
        await updateWebApp(id, { status: 'listed', heldForReview: false, reviewedAt: Date.now(), reviewedBy: me?.email || 'admin' });
      }
      audit('STORE_WEB_REVIEW_DECISION', { reviewer: me?.email || '', id, ownerUid: found.uid, before: found.status, wasHeld: !!found.heldForReview, decision, note: decision === 'removed' ? removalReason : (why.reason || ''), reasonGiven: decision !== 'removed' || !why.legacy, result: 'ok' });
      res.json({ ok: true, id, status: decision });
      // Congratulate the creator AFTER the response — same discipline as web/publish's bake above,
      // so a slow/unconfigured email provider can never hold up the admin's review screen.
      if (enteringListed) {
        void notifyStoreApproval(found.uid, found.name, 'web');
        void notifyFollowersOfNewApp({ creatorUid: found.uid, appKey: `web:${found.id}`, appName: found.name });
      }
    } catch (e) {
      logStoreError('web/admin review', e);
      res.status(502).json({ error: 'Could not save that decision.' });
    }
  });
}

