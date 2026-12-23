// P2.4 — Disaster Recovery: liveness + readiness probes and the backup trigger.
//
//   • GET  /api/live   — liveness: is the process alive? Always 200 while running.
//   • GET  /api/ready  — readiness: has the server finished initialization? Returns 503
//                        until ready (so Cloud Run's startup probe holds traffic), then
//                        200 with a per-dependency check report. Dependency degradation is
//                        REPORTED but does not 503 (avoids needlessly pulling a healthy
//                        instance out of rotation — see DR_RUNBOOK.md).
//   • POST /api/admin/backup/firestore — admin-triggered Firestore export (DR backup).

import { publicFlags } from '../lib/publicFlags';
import type { Express, Request, Response } from 'express';
import { firestoreBackup } from '../lib/FirestoreBackup';
import { audit } from '../lib/audit';
import { noteAppOpen } from '../lib/ownAudience';
import { doraMetrics } from '../lib/DoraMetrics';
import { tierEngineAvailable } from '../AgentV3/tierLadder';
import { buildHealthReport, renderStatusPageHtml, type HealthCheck } from '../lib/HealthReport';
import { adminRequestOk, adminUsername } from '../lib/adminAuth';
import { normalizeFeePct } from '../../lib/platformFee';
import { grievanceOfficerFrom, type GrievanceOfficer } from '../../content/legal/grievance';
import { grievanceOfficer } from '../lib/grievanceOfficer';
import { appCheckSiteKey, appCheckStats } from '../lib/appCheck';
import { googleAdsPublicConfig, type GoogleAdsPublicConfig } from '../lib/googleAdsConfig';
import { scheduler } from '../lib/ScheduledJobs';
import { tickAuth, firestoreRunLog, SCHEDULER_TICK_HEADER, type RunLogStore } from '../lib/schedulerTick';
import { getServerDb } from '../lib/serverDb';
import { siteOrigin } from '../lib/siteIndex';

// Set true once the server has finished initialization (wired from server.ts).
let serverReady = false;
export function markServerReady(): void {
  const wasReady = serverReady;
  serverReady = true;
  // P-DEPLOY.1 — a production server reaching ready = a new Cloud Run revision going live
  // = a deployment. Record it (once per boot) so DORA deployment-frequency reflects real
  // revisions. Best-effort; skipped under tests / non-production.
  if (!wasReady && process.env.NODE_ENV === 'production') {
    try { doraMetrics.recordDeploy({ success: true }); } catch { /* never block readiness */ }
  }
}
export function isServerReady(): boolean { return serverReady; }

export interface ReadinessReport {
  ready: boolean;
  uptime: number;
  checks: { initialized: boolean; backupConfigured: boolean };
}

/** Pure (unit-tested): compute the readiness report from current signals. */
/** The public runtime config the browser may read. Nothing secret may ever be added to this shape. */
export interface PublicConfig {
  /** Meta advertising pixel id, or null when unset OR unusable — the client treats both as "no pixel". */
  metaPixelId: string | null;
  /**
   * The wallet-recharge platform fee, in percent. Served so the browser can show the user the SAME
   * split the server will apply BEFORE they pay, instead of the two sides doing their own arithmetic.
   * A rate is not a secret — it is printed on the purchase screen either way.
   */
  platformFeePct: number;
  /**
   * The Grievance Officer's published contact details.
   *
   * Public by construction — IT Rules, 2021 require them to be published, so serving them
   * unauthenticated discloses nothing. They are here so the IN-APP grievance page shows the same
   * details as the public /grievance URL instead of the unconfigured fallback; two versions of a
   * compliance page is precisely the drift these documents warn about.
   */
  grievance: GrievanceOfficer;
  /**
   * The reCAPTCHA Enterprise site key App Check uses on the website, or null (App Check off on the web).
   * Public by construction — a site key sits in the page of every site that uses one; the matching
   * SECRET is Google's and never touches this server.
   */
  appCheckSiteKey: string | null;
  /** Runtime Google Ads public config (inert when IDs are unset or NAVBHARAT_GOOGLE_ADS=off). */
  googleAds: GoogleAdsPublicConfig;
}

/**
 * Pure: resolve the public config from the environment.
 *
 * A MALFORMED value is deliberately treated exactly like an unset one. Meta pixel ids are numeric,
 * so anything else (a placeholder left in the field, a pasted URL, a stray quote) cannot work at
 * Meta's end anyway — and failing here, visibly as "no pixel", beats injecting junk into every page
 * and having advertising measurement fail invisibly.
 */
export function buildPublicConfig(
  rawPixelId: string | undefined | null,
  rawFeePct?: unknown,
  rawGrievance?: Parameters<typeof grievanceOfficerFrom>[0],
  rawAppCheckSiteKey?: string | null,
  adsEnv: NodeJS.ProcessEnv = {},
): PublicConfig {
  const pixel = String(rawPixelId ?? '').trim();
  return {
    metaPixelId: /^\d{8,20}$/.test(pixel) ? pixel : null,
    platformFeePct: normalizeFeePct(rawFeePct),
    grievance: grievanceOfficerFrom(rawGrievance ?? null),
    appCheckSiteKey: appCheckSiteKey({ APP_CHECK_SITE_KEY: rawAppCheckSiteKey ?? '' } as NodeJS.ProcessEnv),
    googleAds: googleAdsPublicConfig(adsEnv),
  };
}

export function buildReadiness(ready: boolean, uptimeSec: number, backupConfigured: boolean): ReadinessReport {
  return { ready, uptime: uptimeSec, checks: { initialized: ready, backupConfigured } };
}

/**
 * Admin gate — the SHARED one (audit finding #3). This used to be a private copy that compared the
 * admin PASSWORD against `req.query.admin`, which wrote that password into Cloud Run access logs,
 * browser history and every proxy `Referer` on the way. It also used `===` on a secret, had no TTL
 * and no MFA. It now goes through the same timestamped, constant-time, expiring token the admin
 * panel uses — read from the `x-admin-token` header, never from a URL.
 */
const adminOk = (req: Request): boolean => adminRequestOk(req);

/** Assemble per-dependency health checks from real, live server state. */
function collectHealthChecks(): HealthCheck[] {
  const checks: HealthCheck[] = [];

  checks.push({
    name: 'Server initialization',
    status: isServerReady() ? 'ok' : 'down',
    detail: isServerReady() ? 'Ready' : 'Still initializing',
  });

  const backupOk = firestoreBackup.isConfigured();
  checks.push({
    name: 'Firestore backup',
    status: backupOk ? 'ok' : 'degraded',
    detail: backupOk ? 'Configured' : 'Not configured (set FIRESTORE_BACKUP_BUCKET)',
  });

  // 🔒 WHITE-LABEL LAW — `/status` and `/api/health` are PUBLIC (no token, no gate). This line used to
  // render "4 enabled (gemini, anthropic, grok, vertex)", so anyone who opened the status page learned
  // exactly which AI vendors NavBharatAI runs on. The standing rule is that a user never encounters a
  // vendor name and that provider identity is ADMIN-ONLY — the admin dashboard still gets the full
  // `providerEnabled` map from `/api/admin/*`. The COUNT is the honest, useful part of this check
  // (it is what tells a reader whether the engine can serve requests at all); the names were never
  // information a visitor could act on.
  //
  // 🔴 AND THE COUNT ITSELF WAS FAKE until 2026-10-11 (audit F16). It counted `serverStats.providerEnabled`, a map
  // nothing routed on and nothing could change, so it read "4 of 4 available" on every instance forever — even
  // with no provider key set. It now counts the build TIERS that can actually run here, by the same predicate
  // the build route refuses on (`tierEngineAvailable`), so the status page and a refusal can never disagree.
  const entries = BUILD_TIERS.map((level) => [level, tierEngineAvailable(level)] as const);
  const enabled = entries.filter(([, on]) => on);
  checks.push({
    name: 'AI engines',
    status: enabled.length === entries.length ? 'ok' : enabled.length > 0 ? 'degraded' : 'down',
    detail: enabled.length > 0
      ? `${enabled.length} of ${entries.length} available`
      : 'No engines available',
  });

  return checks;
}

/** The three build tiers, in the order the admin's engine page lists them. */
const BUILD_TIERS = ['weak', 'off', 'mini'] as const;

export function registerHealthRoutes(app: Express): void {
  // Q-159 — every instance records each exclusive job's run durably, so the external tick below knows what ran
  // while it slept. Wired here because every instance registers these routes at boot.
  try { scheduler.setRunLog(firestoreRunLog(getServerDb() as unknown as RunLogStore)); } catch { /* no database: the tick reports "unknown" */ }

  // Q-159 — Cloud Scheduler's call (see schedulerTick.ts). Wakes an instance and runs what is due by the record.
  app.post('/api/internal/scheduler-tick', async (req: Request, res: Response) => {
    const auth = tickAuth(process.env.SCHEDULER_TICK_SECRET, req.headers[SCHEDULER_TICK_HEADER]);
    if (auth === 'not-configured') { res.status(503).json({ error: 'SCHEDULER_TICK_SECRET is not set (16+ characters).' }); return; }
    if (auth === 'denied') { audit('SCHEDULER_TICK_DENIED', { ip: req.ip }); res.status(401).json({ error: 'Wrong scheduler secret.' }); return; }
    // A cold instance registers its jobs during boot; wait for that (bounded) rather than report "nothing due".
    const ready = await Promise.race([scheduler.started.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 20_000))]);
    if (!ready) { res.status(503).json({ error: 'The scheduler has not started on this instance yet.' }); return; }
    res.json(await scheduler.catchUp());
  });

  app.get('/api/live', (_req: Request, res: Response) => {
    res.json({ status: 'live', uptime: process.uptime() });
  });

  app.get('/api/ready', (_req: Request, res: Response) => {
    const report = buildReadiness(isServerReady(), process.uptime(), firestoreBackup.isConfigured());
    res.status(report.ready ? 200 : 503).json(report);
  });

  // U-15 — deep health probe: overall status + real uptime/memory/version + per-dependency checks.
  // Public + machine-readable; the /status page polls this. Never 503s on a degraded dependency
  // (mirrors /api/ready) so a healthy instance isn't pulled from rotation for a non-fatal issue.
  app.get('/api/health', (_req: Request, res: Response) => {
    const report = buildHealthReport({
      ready: isServerReady(),
      uptimeSec: process.uptime(),
      version: (process.env.K_REVISION || process.env.SERVICE_VERSION || process.env.GAE_VERSION || 'unknown').trim(),
      nodeVersion: process.version,
      memory: process.memoryUsage(),
      checks: collectHealthChecks(),
    });
    res.status(isServerReady() ? 200 : 503).json(report);
  });

  // STORE VERSION — what the installed Android app compares itself against (admin 2026-08-11:
  // "jab mai new app Play Store par dalu, to old app me notification jaye").
  //
  // The app ships in BUNDLED mode, so an installed copy runs its own frozen frontend forever and has
  // no way to learn that a newer build exists. This is that way: one public, unauthenticated GET (the
  // app must be able to ask before the user has signed in) returning the current store release.
  //
  // SET BY THE ADMIN AFTER EACH PLAY UPLOAD — `ANDROID_LATEST_VERSION_CODE` must match the
  // versionCode of the build that went live (the android-aab workflow stamps it with the CI run
  // number). Automating this needs a Play Developer service account, which this project does not have
  // yet; until it does, a human sets one number and that is stated plainly rather than pretended away.
  //
  // UNSET ⇒ the route answers with a null versionCode, and the client's decideUpdate() treats an
  // unknown as "no update". A misconfiguration therefore shows NOTHING, never a false prompt.
  //
  // 🔢 IT IS ALSO WHERE AN APP OPEN IS COUNTED (admin 2026-09-14: *"hamara app kitne mobiles me install
  // hai?"*). `UpdateBanner` is mounted at the app's root and returns early on web, so this route is hit
  // exactly once per NATIVE launch and nowhere else — the cleanest per-open signal the server has.
  //
  // ⚠️ AN OPEN IS NOT AN INSTALL, and the admin panel says so. Play Console holds installs; a device
  // that installs and never opens is invisible here, and an install we cannot see is not one we may
  // claim. The caller must DECLARE its platform: anyone can curl this route, so counting every request
  // would count scripts as phones.
  app.get('/api/app-version', (req: Request, res: Response) => {
    const num = (v: string | undefined): number | null => {
      const n = Number.parseInt(String(v ?? '').trim(), 10);
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    const platform = req.headers['x-nbai-platform'];
    const open = noteAppOpen({
      platform,
      path: '/api/app-version',
      ip: req.ip || '',
      userAgent: String(req.headers['user-agent'] ?? ''),
      headers: req.headers as Record<string, unknown>,
      nowMs: Date.now(),
    });
    // 🔴 A COUNTED OPEN MUST NOT BE CACHED, or the second launch inside five minutes is never counted
    // and the number quietly under-reports. The native answer is four small fields, so one fresh
    // request per launch costs nothing — and an update notice reaching the user sooner is the right
    // trade anyway. The WEB response keeps the five-minute cache exactly as before.
    res.set('Cache-Control', open.counted ? 'no-store' : 'public, max-age=300');
    res.json({
      androidVersionCode: num(process.env.ANDROID_LATEST_VERSION_CODE),
      androidVersionName: (process.env.ANDROID_LATEST_VERSION_NAME || '').trim() || null,
      // Deliberately separate from the release number: forcing users off an old build is a decision,
      // not a consequence of shipping. Unset on a routine release.
      minAndroidVersionCode: num(process.env.ANDROID_MIN_VERSION_CODE),
      storeUrl: (process.env.ANDROID_STORE_URL || '').trim() || null,
    });
  });

  // PUBLIC RUNTIME CONFIG — non-secret values the browser needs before it can do anything.
  //
  // Today this carries one thing: the Meta (Facebook/Instagram) advertising pixel id.
  //
  // WHY A RUNTIME ROUTE AND NOT A VITE_ BUILD VARIABLE: the web bundle is built inside Docker, and
  // `import.meta.env.VITE_*` is frozen at that moment (cloudbuild.yaml has to pass such values as a
  // --build-arg from a trigger substitution). An admin setting VITE_META_PIXEL_ID in Cloud Run would
  // therefore change NOTHING, with no error to reveal it — the exact doc-vs-reality drift CLAUDE.md
  // warns about. Served here, META_PIXEL_ID takes effect on the next page load with no rebuild.
  //
  // DISCLOSING NOTHING: a pixel id is public by construction — it appears in the page source of every
  // site that runs one — so an unauthenticated route is the right shape. No secret may ever be added
  // to this response; anything that must stay private belongs behind an authenticated route.
  //
  // UNSET (today's state) ⇒ metaPixelId is null ⇒ the client never loads the pixel. A malformed value
  // is treated exactly like an unset one, so a typo disables advertising measurement honestly instead
  // of injecting junk into every page.
  // Go-live wiring: default-OFF UI flags (booleans only). See publicFlags.ts.
  app.get('/api/public-flags', (_req: Request, res: Response) => {
    res.set('Cache-Control', 'public, max-age=60');
    res.json(publicFlags());
  });

  app.get('/api/public-config', (_req: Request, res: Response) => {
    res.set('Cache-Control', 'public, max-age=300');
    res.json(buildPublicConfig(
      process.env.META_PIXEL_ID, process.env.PLATFORM_FEE_PCT, grievanceOfficer(), process.env.APP_CHECK_SITE_KEY, process.env,
    ));
  });

  // App Check — how much real traffic already carries a valid token, per web and per phone app. This is
  // the number that says whether `APP_CHECK_MODE=enforce` would lock anybody out. Admin-only.
  app.get('/api/admin/app-check', (req: Request, res: Response) => {
    if (!adminOk(req)) { res.status(403).json({ error: 'admin only' }); return; }
    res.json(appCheckStats());
  });

  // U-15 — public status page (self-contained, polls /api/health).
  app.get('/status', (_req: Request, res: Response) => {
    res.type('html').send(renderStatusPageHtml(siteOrigin()));
  });

  // DR — trigger a Firestore export. Admin-gated; returns an honest result (incl. a clear
  // "not configured" state when FIRESTORE_BACKUP_BUCKET isn't set).
  app.post('/api/admin/backup/firestore', async (req: Request, res: Response) => {
    if (!adminOk(req)) { res.status(403).json({ error: 'admin only' }); return; }
    const result = await firestoreBackup.trigger();
    audit('ADMIN_FIRESTORE_BACKUP', { admin: adminUsername(), result: result.ok ? 'ok' : (result.configured ? 'failed' : 'not-configured'), ip: req.ip });
    res.status(result.ok ? 200 : (result.configured ? 502 : 400)).json(result);
  });
}
