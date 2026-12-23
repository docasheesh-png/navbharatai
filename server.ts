import 'dotenv/config';
// FIRST, before any import can create an SDK client: the AI provider switches' network layer (providerSwitches.ts).
import './src/server/lib/providerSwitchInstall';
import express from 'express';
import { normalizeMissingBody } from './src/server/lib/expressCompat';
import helmet from 'helmet';
import crypto from 'crypto';
import net from 'net';
import rateLimit from 'express-rate-limit';
import { corsMiddleware } from './src/server/lib/cors';
import { TRUSTED_PROXY_HOPS } from './src/server/lib/clientAddress';
import { denyServerOnlyArtifacts } from './src/server/lib/serverOnlyArtifacts';
// Side-effect import: every axios error in this process loses its credential headers (P1, 2026-10-04).
import './src/server/lib/axiosCredentialRedaction';
import { registerPwaRoutes, type PwaStore, type PwaEntry } from './src/server/routes/pwa';
import { BoundedCache } from './src/server/lib/boundedCache';
import { spaFallbackShouldDefer, isMissingStaticFilePath } from './src/server/lib/spaFallback';
import { noteWebsiteVisit } from './src/server/lib/ownAudience';
// The rate-limit keys (forensic audit 2026-10-04): an address string, or a verified uid — never a request.
import { identityRateKey, addressRateKey } from './src/server/lib/clientAddress';
import { registerTelemetryRoutes } from './src/server/routes/telemetry';
import { registerTeamRoutes } from './src/server/routes/team';
import { registerShareRoutes } from './src/server/routes/share';
import { audit } from './src/server/lib/audit';
import { adaptiveGuard } from './src/server/lib/adaptiveRateLimit';
import { appCheckGuard } from './src/server/lib/appCheck';
import { securityHeadersConfig, permissionsPolicyMiddleware, popupReturnOpenerPolicyMiddleware } from './src/server/lib/securityHeaders';
import { responseCompression } from './src/server/lib/responseCompression';
import { envFlag } from './src/server/lib/envFlag';
import { registerWalletRoutes } from './src/server/routes/wallet';
import { registerReferralRoutes } from './src/server/routes/referral';
import { registerSecretsRoutes } from './src/server/routes/secrets';
import { registerAppLockRoutes } from './src/server/routes/appLock';
import { registerPushRoutes } from './src/server/routes/push';
import { registerSbomRoutes } from './src/server/routes/sbom';
import { registerLegalRoutes } from './src/server/routes/legal';
import { registerSiteIndexRoutes } from './src/server/routes/siteIndex';
import { registerMarketingRoutes } from './src/server/routes/marketing';
import { registerUseCaseRoutes } from './src/server/routes/useCases';
import { registerAssistantPageRoutes } from './src/server/routes/assistants';
import { registerHowItWorksRoute } from './src/server/routes/howItWorks';
import { spaHeadFor, readSpaShell } from './src/server/lib/spaHead';
import { siteOrigin } from './src/server/lib/siteIndex';
import { registerCheckoutHandoffRoute } from './src/server/routes/checkoutHandoff';
import { registerBuildAnalyticsRoutes } from './src/server/routes/buildAnalytics';
import { registerEmailUnsubscribeRoutes } from './src/server/routes/emailUnsubscribe';
import { registerSupabaseIntegrationRoutes } from './src/server/routes/supabaseIntegration';
import { verifyFirebaseToken as verifyFirebaseTokenForIntegrations } from './src/server/lib/authMiddleware';
import { registerNavigateRoutes } from './src/server/routes/navigate';
import { registerWebhookRoutes } from './src/server/routes/webhooks';
import { registerBotRoutes } from './src/server/routes/bots';
import { registerChangelogRoutes } from './src/server/routes/changelog';
import { registerSiteAboutRoutes } from './src/server/routes/siteAbout';
import { registerTechDebtRoutes } from './src/server/routes/techDebt';
import { registerVersionRoutes } from './src/server/routes/version';
import { registerHallucinationRoutes } from './src/server/routes/hallucination';
import { registerHooksCheckRoutes } from './src/server/routes/hooksCheck';
import { registerImportCheckRoutes } from './src/server/routes/importCheck';
import { registerJsxCheckRoutes } from './src/server/routes/jsxCheck';
import { registerScaleCheckRoutes } from './src/server/routes/scaleCheck';
import { registerGalleryRoutes } from './src/server/routes/gallery';
import { registerWorkspaceHealthRoutes } from './src/server/routes/healthCheck';
import { registerUndefinedHookCheckRoutes } from './src/server/routes/undefinedHookCheck';
import { registerDepConstraintCheckRoutes } from './src/server/routes/depConstraintCheck';
import { registerReleaseGateRoutes } from './src/server/routes/releaseGate';
import { registerTeamLibraryRoutes } from './src/server/routes/teamLibrary';
import { registerTraceabilityRoutes } from './src/server/routes/traceability';
import { registerExplainCodeRoutes } from './src/server/routes/explainCode';
import { registerDebugRoutes } from './src/server/routes/debug';
import { registerWebsiteCheckupRoutes } from './src/server/routes/websiteCheckup';
import { registerAppDebugRoutes } from './src/server/routes/appDebug';
import { registerVoiceAiRoutes } from './src/server/routes/voiceAi';
import { registerImageGenRoutes } from './src/server/routes/imageGen';
import { registerDevtoolsProxyRoutes } from './src/server/routes/devtoolsProxy';
import { registerScreenshotToPromptRoutes } from './src/server/routes/screenshotToPrompt';
import { registerSiteImportRoutes } from './src/server/routes/siteImport';
import { registerFigmaProxyRoutes } from './src/server/routes/figmaProxy';
import { registerCodeReviewRoutes } from './src/server/routes/codeReview';
import { registerPaymentRoutes } from './src/server/routes/payment';
import { registerGithubRoutes } from './src/server/routes/github';
import { registerMobileShipRoutes } from './src/server/routes/mobileShip';
import { registerMinifyRoutes } from './src/server/routes/minify';
import { registerWorkspaceFileRoutes } from './src/server/routes/workspaceFiles';
import { registerMobileSetupRoutes } from './src/server/routes/mobileSetup';
import { registerMobileBuildRoutes } from './src/server/routes/mobileBuilds';
import { registerNavStoreRoutes } from './src/server/routes/navStore';
import { registerHouseAdRoutes } from './src/server/routes/houseAds';
import { registerRewardedAdRoutes } from './src/server/routes/rewardedAds';
import { registerAppMartSocialRoutes } from './src/server/routes/appMartSocial';
import { registerPlatformRatingRoutes } from './src/server/routes/platformRating';
import { registerAppAiRoutes } from './src/server/routes/appAi';
import { registerAppAiOwnerRoutes } from './src/server/routes/appAiOwner';
import { registerReportRoutes } from './src/server/routes/reports';
import { registerCloudsyncRoutes } from './src/server/routes/cloudsync';
// RETIRED — AppMaker telemetry routes (old engine). Unregistered in the v3.0 cutover; no frontend uses them.
// import { registerAppmakerRoutes } from './src/server/routes/appmaker';
import { registerAuthRoutes } from './src/server/routes/auth';
import { registerGithubAuthRoutes } from './src/server/routes/githubAuth';
import { registerFirebaseAuthRoutes } from './src/server/routes/firebaseAuth';
import { registerCreateOrderRoute } from './src/server/routes/createOrder';
import { registerAuditRoutes } from './src/server/routes/audit';
import { registerFreeAnswerQuotaRoutes } from './src/server/lib/freeAnswerQuota';
import { registerChatRoutes } from './src/server/routes/chat';
import { brandScrubMiddleware } from './src/server/lib/brandScrubMiddleware';
import { registerProRoutes } from './src/server/routes/pro';
import { registerSdaRoutes } from './src/server/routes/sda';
import { registerProfessionalsRoutes } from './src/server/routes/professionals';
import { registerRepoAnalystRoutes } from './src/server/routes/repoAnalyst';
import { registerAppReviewRoutes } from './src/server/routes/appReview';
import { registerNotificationRoutes } from './src/server/routes/notifications';
import { registerUserActionRoutes } from './src/server/routes/userActions';
// DELETED — Engineer AI routes (/api/engineer-*) were unregistered in the v3.0 cutover and the
// dead files (routes/engineer.ts, EngineerAIChat.tsx, EngineerRouterFactory, WebAgentLoop, legacy
// LocalActuator) were removed on 2026-07-09. Replaced by Pro v3.0. The rest of src/server/EngineerAI/
// powered only the legacy /api/build pipeline; that pipeline was retired on 2026-09-25 (both
// endpoints now answer 410) and the folder was removed with it. The LIVE actuators are the separate
// copies under src/server/AgentV3/sandbox/EngineerAI/ — those are not legacy.
import { registerAgentV3Routes } from './src/server/routes/agentv3';
import { registerDomainsRoutes } from './src/server/routes/domains';
import { registerNbaiDomainsRoutes } from './src/server/routes/nbaiDomains';
import { registerZipRoutes } from './src/server/routes/zip';
import { registerZipUploadRoutes } from './src/server/routes/zipUpload';
import { registerPreviewRoutes } from './src/server/routes/preview';
import { registerEsmMirrorRoutes } from './src/server/routes/esmMirror';
import { registerBuildRoutes } from './src/server/routes/build';
import { getPreviewService } from './src/server/runtime/PreviewService';
import { previewSandboxGate } from './src/server/lib/previewHost';
import { sanitizeProxyRequestHeaders, sanitizeUpgradeResponseHeaders } from './src/server/lib/proxyHeaders';
import { handleSonicUpgrade } from './src/server/sonic/sonicWs';
import { handleRoyaleUpgrade } from './src/server/lib/royaleOnline/royaleWs';
import { registerSonicRoutes } from './src/server/sonic/sonicRoute';
import { serverStats } from './src/server/lib/serverStats';
import { aiMaintenanceGuard } from './src/server/lib/aiMaintenanceGuard';
import { registerAdminRoutes } from './src/server/routes/admin';
import { registerFailedReportRoutes } from './src/server/routes/failedReports';
import { attachMetricsTimeline } from './src/server/lib/metricsTimeline';
import { serverLoad } from './src/server/lib/serverLoad';
import { registerSyncRoutes } from './src/server/routes/sync';
import { registerProfileRoutes } from './src/server/routes/profile';
import { registerExportRoutes } from './src/server/routes/export';
import { registerProAttachmentRoutes } from './src/server/routes/proAttachments';
import { registerSpreadsheetFileRoutes } from './src/server/routes/spreadsheetFiles';
import { registerMapLibraryRoutes } from './src/server/routes/mapLibrary';
import { registerApiContractRoutes } from './src/server/lib/apiContract';
import { registerKnowledgeDocsRoutes } from './src/server/lib/KnowledgeDocs';
import { registerApiKeyRoutes } from './src/server/routes/apiKeys';
import { registerDeveloperApiRoutes } from './src/server/routes/developerApi';
import { apiVersionMiddleware } from './src/server/routes/apiVersion';
import { formBodyParser, jsonBodyParser, type TooLargeEvent } from './src/server/lib/requestBodyLimits';
import { tracer, parseCloudTraceContext } from './src/server/observability/Tracer';
import { registerObservabilityRoutes } from './src/server/routes/observability';
import { registerReleaseNotesRoutes } from './src/server/routes/releaseNotes';
import { registerBuildEstimateRoutes } from './src/server/routes/buildEstimate';
import { registerRetrospectiveRoutes } from './src/server/routes/retrospective';
import { registerDesignRoutes } from './src/server/routes/design';
import { registerDeployArtifactsRoutes } from './src/server/routes/deployArtifacts';
import { errorTracker, installGlobalErrorHandlers } from './src/server/observability/ErrorTracker';
import { registerHealthRoutes, markServerReady } from './src/server/routes/health';
import { registerWarmRoute } from './src/server/routes/warm';
import { cacheControlFor } from './src/server/lib/staticCache';
import { precompressedStatic } from './src/server/lib/precompressedStatic';


// Traceability Infrastructure
export interface TraceContext {
  requestId: string;
  sessionId: string;
  conversationId: string;
  /** P2.1 — the distributed-trace id for this request (W3C 32-hex). */
  traceId?: string;
}

declare global {
  namespace Express {
    interface Request {
      traceContext: TraceContext;
    }
  }
}

const traceMiddleware = (req: any, res: any, next: any) => {
  const requestId = crypto.randomUUID();
  const sessionId = (req.headers['x-session-id'] as string) || crypto.randomUUID();
  const conversationId = (req.headers['x-conversation-id'] as string) || crypto.randomUUID();

  req.traceContext = { requestId, sessionId, conversationId };

  // P2.1 — start a ROOT request span. Join the platform trace from Cloud Run's
  // `X-Cloud-Trace-Context` header when present, so our spans correlate into Cloud Trace.
  const cloudCtx = parseCloudTraceContext(req.headers['x-cloud-trace-context'] as string | undefined);
  const span = tracer.startSpan(`HTTP ${req.method} ${req.path}`, {
    traceId: cloudCtx?.traceId,
    parentSpanId: cloudCtx?.parentSpanId,
    // The client's session and conversation ids ride on the span (one structured line, correlated into Cloud
    // Trace) instead of a second console line per request (audit 2026-10-11, F13). Header values are the
    // client's own, so they are cut to a bounded length.
    attributes: {
      'http.method': req.method, 'http.path': req.path, requestId,
      sessionId: String(sessionId).slice(0, 128), conversationId: String(conversationId).slice(0, 128),
    },
  });
  req.traceContext.traceId = span.data.traceId;
  res.on('finish', () => {
    span.setAttribute('http.status_code', res.statusCode);
    span.setStatus(res.statusCode >= 500 ? 'error' : 'ok');
    span.end();
  });

  // Keep the span's context active for everything awaited downstream (so the AI provider
  // call attaches a child span to THIS request's trace).
  tracer.runInSpan(span, () => next());
};

import { Cashfree } from 'cashfree-pg';
import path from 'path';
import https from 'https';
import fs from 'fs';
import { appleDomainAssociation, APPLE_DOMAIN_ASSOCIATION_PATH } from './src/server/lib/appleDomainAssociation';
import { assetLinksJson, malformedFingerprints, ASSET_LINKS_PATH } from './src/server/lib/assetLinks';
import { createAuthProxy, FIREBASE_AUTH_HOST, AUTH_PROXY_TIMEOUT_MS } from './src/server/lib/authProxy';
import { canonicalHostRedirect, canonicalHostFromEnv } from './src/server/lib/canonicalHost';
import { auditEnv } from './src/server/audit_env';
import { assertProductionConfig } from './src/server/lib/productionConfigContract';

auditEnv();
// The production configuration contract — before any route exists (productionConfigContract.ts).
assertProductionConfig();

// ── In-memory server stats ─────────────────────────────────────────────────
// serverStats singleton — extracted to src/server/lib/serverStats.ts (Phase 1).

// Fallback: load a local .env file (skip placeholder values).
//
// 🔒 FORENSIC AUDIT 2026-10-04 — two things were removed from this block, on purpose:
//  • `.env.example` is no longer loaded. It is a TEMPLATE committed to git; loading it turned any
//    non-placeholder line in it into live configuration (it carried one, a redirect URI nothing reads).
//    An example file is documentation, never config.
//  • The boot-time "debug dump" is gone. It wrote an environment dump file on EVERY boot, including
//    production, listing every environment variable with its length and its first six characters — a
//    prefix of every secret the server holds, on disk, for anything that can read the working directory.
//    Nothing read the file. `tests/noEnvValueMaterialInLogsOrFiles.test.ts` keeps the class out.
const isEnvPlaceholder = (v: string) =>
  v.startsWith('your_') || v.endsWith('_here') || v === '' || v === 'undefined';

const loadEnvFile = (filePath: string) => {
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf8');
      content.split('\n').forEach(line => {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
          const eqIdx = trimmed.indexOf('=');
          const key = trimmed.slice(0, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim();
          if (key && val && !process.env[key] && !isEnvPlaceholder(val)) {
            process.env[key] = val;
          }
        }
      });
    }
  } catch (e) {
    console.error(`Error loading env file ${filePath}:`, e);
  }
};

loadEnvFile(path.join(process.cwd(), '.env'));

// Read the Firebase web config for its api key (used by the token-exchange fallbacks below).
//
// 🔒 AUDIT 2026-10-11 (F9): this block also started the CLIENT Firestore SDK and shared its handle with route
// modules through `lib/db.ts`. On a server that handle has no signed-in user, so every read and write through it
// ran as an anonymous browser against the security rules — and it is not the admin API at all: the workspace
// build lease called `.collection()` / `.runTransaction()` on it, threw, and its fail-open path let a zip import
// overwrite a workspace another instance was building. Every server read and write goes through
// `getServerDb()` (the admin SDK); the client handle and `lib/db.ts` are gone, and
// `tests/theServerNeverUsesTheClientFirestoreSdk.test.ts` keeps them gone.
let firebaseApiKey: string | undefined = undefined;

try {
  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    firebaseApiKey = firebaseConfig.apiKey;
    console.log('✅ Firebase config loaded. Resolved fallback ApiKey:', firebaseApiKey ? 'present' : 'absent');
  } else {
    console.warn('⚠️ firebase-applet-config.json not found. Firebase features will be disabled.');
  }
} catch (error) {
  console.error('⚠️ Failed to initialize Firebase:', error);
}

// Encryption & secrets helpers — extracted to src/server/lib/secrets.ts (Phase 1).


// Token counter helpers
// ══ PWA App Store: per-instance read-through cache of `pwa_apps` (24h TTL) ══
// Bounded (audit 2026-10-11): an entry is up to 900 KB of HTML, and an hourly sweep by age alone let a busy
// instance hold every app visited in a day. 200 entries bound it to ~180 MB in the worst case; a miss is one
// Firestore read.
const pwaStore: PwaStore = new BoundedCache<string, PwaEntry>({ maxEntries: 200, ttlMs: 24 * 60 * 60 * 1000 });


(async () => {
  // P2.2 — install process-level error handlers ASAP so nothing goes unreported
  // (best-effort capture to Cloud Error Reporting; report-and-continue, never crash).
  installGlobalErrorHandlers();

  const app = express();
  // P-TQA.10 — HTTP security headers. The exact policy (CSP directives, COOP, etc.) lives in
  // src/server/lib/securityHeaders.ts so it can be unit-tested; see that file for why each
  // directive is shaped the way it is (Firebase Auth popups, live-preview iframes, OAuth opener).
  app.use(helmet(securityHeadersConfig));
  app.use(permissionsPolicyMiddleware());
  // …except on the pages that run INSIDE a sign-in popup and answer the app: our opener policy there cut
  // the popup off from the app, and Google login failed for anyone who took >10 s to type (Q-732).
  app.use(popupReturnOpenerPolicyMiddleware());
  app.use(traceMiddleware);
  // gzip for JSON/HTML/JS/CSS — an ALLOWLIST so it can never buffer a live stream (the v5 build's
  // text/plain NDJSON progress, chat's event-stream). See responseCompression.ts for the reasoning
  // and the measured numbers; mounted early so it wraps routes AND the static bundle below.
  app.use(responseCompression());
  // White-label backstop: user-facing error JSON / stream error events never name a backend vendor.
  app.use(brandScrubMiddleware());

  // Bundled native shell CORS + OPTIONS preflight (Capacitor): for native shells (Android/iOS app)
  // whose WebView runs locally (https://localhost, capacitor://localhost), every API call is cross-origin.
  // This middleware sets CORS headers for allowlisted native origins and short-circuits OPTIONS
  // preflights with 204 + reflected request headers. For same-origin web traffic (no Origin header),
  // it is a pure no-op.
  // SERVER LOAD — count in-flight requests. Mounted FIRST so the count covers every request, not
  // only the ones that survive the middleware below it; an "how busy is it" number that silently
  // excludes rejected or redirected traffic would understate exactly the load worth seeing.
  serverLoad.start();
  app.use(serverLoad.middleware);
  app.use(corsMiddleware());
  // Refuse before body parsing, quota reservation, billing or any model call.
  app.use(aiMaintenanceGuard());

  // ── Rate Limiters (4.3) ──────────────────────────────────────────────────
  // 🔴 FORENSIC AUDIT 2026-10-04 — until this change NONE of these limited anything. Each was keyed
  // `ipKeyGenerator(req as any)`: that function takes an address string, returns a non-string argument
  // unchanged, and so every request carried a key nobody had seen before. And under `trust proxy: true`
  // the address itself was the caller's own X-Forwarded-For. Both are fixed in clientAddress.ts; the
  // census in tests/aCallerCannotChooseItsOwnAddress.test.ts keeps a request out of the address slot.
  //
  // Because these limits now really apply for the first time, each is sized to the traffic that already
  // goes through it, so no real user meets a limit that was never there before:
  //  • signed-in traffic is keyed on the VERIFIED account, not the address — an Indian mobile carrier puts
  //    many phones behind one address, and they must not share one budget;
  //  • a forged or missing token falls back to the real address, so it cannot mint fresh buckets;
  //  • the live preview gets its own, wider limit: it re-bundles 500 ms after every file change, so a
  //    build writing files is many bundles a minute, and it spends server CPU, not AI money.
  const identityKey = (req: any) => identityRateKey(req, verifyFirebaseTokenForIntegrations);
  const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,   // 20 req/min per account (per address for a guest) — generous for chat, tight for abuse
    keyGenerator: identityKey,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a moment before sending again.' },
  });

  const previewLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 240,  // the preview re-bundles on every file change; this bounds abuse, never a build in flight
    keyGenerator: identityKey,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many preview refreshes. Please wait a moment.' },
  });

  const paymentLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,   // one payment is create-order + verify + a reconcile or two; ten leaves room for a retry
    keyGenerator: identityKey,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many payment requests. Please slow down.' },
  });

  // Native Cloud Build: starting a build and importing a key each start a cloud machine, so they are
  // bounded per account. (Status polling is not limited — it is cheap and drives the build forward.)
  const mobileBuildLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    keyGenerator: identityKey,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many build requests. Please wait a moment.' },
  });

  const adminLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 5,    // admin LOGIN — the caller has no account token yet, so the real address is the key
    keyGenerator: (req: any) => addressRateKey(req),
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many admin requests.' },
  });

  // ── ONE CANONICAL HOST (admin's console, 2026-08-22: `POST https://www.navbharatai.com/... 401`) ──
  //
  // The site answered on BOTH `navbharatai.com` and `www.navbharatai.com`, and auth works on only one:
  // `authDomain` is a SINGLE value, chosen so the auth handler is SAME-ORIGIN with the app. On `www.`
  // that property is gone — the session is partitioned away from the page and every request goes out
  // without a token, so a user who has just signed in successfully is 401 everywhere. It looked like
  // every provider broke at once, with no error, because from the browser's side nothing failed.
  //
  // Mounted FIRST so nothing else can answer on the wrong host, and narrow by construction: it moves
  // only the `www.` twin of the configured host and is OFF entirely unless CANONICAL_HOST is set.
  const CANONICAL_HOST = canonicalHostFromEnv();
  app.use((req: any, res: any, next: any) => {
    const d = canonicalHostRedirect({ host: req.headers?.host, originalUrl: req.originalUrl || req.url || '/', canonical: CANONICAL_HOST });
    if (!d.redirectTo) { next(); return; }
    res.redirect(d.status, d.redirectTo);
  });

  // ── Structured Audit Logger (4.7) ────────────────────────────────────────
  // ── Security Middleware: Block malware scanner paths ─────────────────────
  app.use((req, res, next) => {
    const maliciousPaths = ['/wp-admin', '/wp-content', '/wp-includes', '/.env', '/config.php'];
    if (maliciousPaths.some(path => req.path.startsWith(path))) {
      audit('BLOCKED_SCAN', { ip: req.ip, path: req.path });
      return res.status(403).send('Forbidden');
    }
    next();
  });

  // ── P-SEC.8 — Adaptive bot detection + progressive backoff ───────────────
  // Behavioural layer in FRONT of the static per-IP limiters below: bot-UA + burst
  // fingerprinting with an escalating slow-down, then a short hard block for repeat
  // offenders. Scoped to the /api/ surface (the expensive, abuse-prone endpoints).
  // A signed-in person behind a busy shared address (carrier NAT, office, college) is judged on their own
  // VERIFIED account once that address is hot, instead of being blocked with strangers (audit 2026-10-11, F3).
  app.use(adaptiveGuard({ verifyUid: verifyFirebaseTokenForIntegrations }));

  // App Check — "is this the real NavBharatAI app?" on the routes that spend money (build, chat, image,
  // Professionals, OTP). Default MONITOR: it verifies and counts, and refuses nothing. See appCheck.ts
  // for why it is scoped to those routes and why `enforce` must wait for the phone apps.
  app.use(appCheckGuard());

  const PORT = Number(process.env.PORT || 8080);
  // aiRouter — shared singleton from src/server/lib/aiRouter.ts (Phase 1, AI-core).

  // Trust EXACTLY ONE proxy hop — Google's Cloud Run front end (navbharatai.com resolves to it). With
  // `true`, req.ip was the FIRST X-Forwarded-For entry, which the caller writes, so every per-address
  // limit (admin login lockout, OTP sends, the bot guard, auth rate limits) could be walked past with one
  // header. One hop makes req.ip the address Google saw — the same answer as clientAddress().
  // req.protocol / req.hostname still come from that trusted hop. See src/server/lib/clientAddress.ts.
  app.set('trust proxy', TRUSTED_PROXY_HOPS);

    // JSON bodies: 1 MB everywhere, 30 MB only on the routes that receive attachments, images or whole
    // projects, and the raw bytes (`req.rawBody`) only where a signature is checked over them or the
    // preview proxy forwards them verbatim (Q-627). Both lists, and the census that keeps them complete,
    // live in requestBodyLimits.ts — a new big-body route is added THERE, never by raising this.
    const onTooLarge = (event: TooLargeEvent, err: unknown): void => {
      console.warn(`[BODY_TOO_LARGE] ${event.method} ${event.path} over ${event.limit}${event.length ? ` (${event.length} bytes)` : ''}`);
      errorTracker.capture(err, { source: 'middleware', httpMethod: event.method, httpUrl: event.path, httpStatus: 413 });
    };
    app.use(jsonBodyParser({ onTooLarge }));
    // Form bodies only where a standard demands them (OAuth token/revoke), with each route's own limits.
    app.use(formBodyParser({ onTooLarge }));

    // EXPRESS 5 restores nothing that Express 4 gave for free: `req.body` is now left UNDEFINED when
    // no parser matched, where it used to be `{}`. 419 places in this repo read it, all typed `any`,
    // so a typecheck cannot see any of them. Fill the default in once, here, immediately after the
    // parsers — see normalizeMissingBody.
    app.use(normalizeMissingBody);

  // Hit counter middleware
  app.use((req: any, _res: any, next: any) => {
    serverStats.totalHits++;
    const today = new Date().toISOString().slice(0, 10);
    serverStats.dailyHits.set(today, (serverStats.dailyHits.get(today) || 0) + 1);
    next();
  });

  // P1.1 — API Versioning. Mounted before route matching so `/api/v1/...` is
  // internally rewritten to the existing `/api/...` handlers (canonical), while
  // bare `/api/...` keeps working as a deprecated shim (Deprecation + Link headers).
  app.use(apiVersionMiddleware);
  // The private report screen serves only a sign-in shell before its authenticated API reads.
  app.use('/failedbr', (_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Cache-Control', 'private, no-store');
    next();
  });

  // Cashfree Configuration
  if (process.env.CASHFREE_APP_ID) (Cashfree as any).XClientId = process.env.CASHFREE_APP_ID;
  if (process.env.CASHFREE_SECRET_KEY) (Cashfree as any).XClientSecret = process.env.CASHFREE_SECRET_KEY;
  (Cashfree as any).XEnvironment = 'PRODUCTION';
  
  // Firebase Auth helper proxy. With authDomain pointed at our own domain (so
  // signInWithRedirect returns SIGNED-IN and the Google consent screen reads
  // "continue to navbharatai.com"), the browser requests the sign-in helper code
  // from OUR origin. We reverse-proxy those `/__/auth/*` and `/__/firebase/*`
  // requests to the project's Firebase host, which serves the real handler/iframe.
  // Registered before the SPA catch-all so it isn't swallowed and returned as
  // index.html. Streams the request/response untouched (any method).
  // Keep-alive agent: the sign-in handler pulls several sub-resources back-to-back; reusing one warm
  // TLS connection removes a fresh handshake per request (a big chunk of the perceived login latency).
  const firebaseAuthAgent = new https.Agent({ keepAlive: true, maxSockets: 64, timeout: AUTH_PROXY_TIMEOUT_MS });
  // A stalled upstream must FAIL FAST, never hang. Node's https.request has NO default timeout, so a
  // stuck socket could leave the login popup waiting minutes (the exact "Google login takes 5–7 min"
  // symptom). Cap it at 15s → the browser retries a fresh request instead of hanging on a dead one.
  // The handler itself lives in lib/authProxy.ts so the post-headers destroy path is unit-tested
  // without booting this file. Cookie rewrite and opener-policy stripping stay inside that handler.
  const proxyFirebaseAuth = createAuthProxy({
    request: (options, callback) => https.request(options, callback),
    agent: firebaseAuthAgent,
    hostname: FIREBASE_AUTH_HOST,
    timeoutMs: AUTH_PROXY_TIMEOUT_MS,
  });
  // APPLE DOMAIN VERIFICATION (admin 2026-08-21) — mounted BEFORE the static handler, whose `dotfiles`
  // default is 'ignore' and would skip a `.well-known` directory even if the file were on disk. See
  // lib/appleDomainAssociation.ts for why Apple's own authorize endpoint 403s without this.
  app.get(APPLE_DOMAIN_ASSOCIATION_PATH, (_req: any, res: any) => {
    const body = appleDomainAssociation(process.env, (f) => fs.readFileSync(path.join(process.cwd(), f), 'utf8'));
    if (!body) {
      // Honest 404, never an empty 200 — Apple would read an empty body as a MISMATCHED file, and the
      // admin would be debugging the wrong thing.
      res.status(404).type('text/plain').send('Apple domain association file is not configured.');
      return;
    }
    res.type('text/plain').send(body);
  });

  // ANDROID APP LINKS (admin 2026-09-19) — mounted here for the SAME reason as the Apple route above:
  // `express.static`'s `dotfiles` default is 'ignore', so a `.well-known` path never reaches it.
  //
  // This is what makes a navbharatai.com link open the APP instead of a browser. Android fetches it
  // once at install and re-checks periodically; until `ANDROID_CERT_SHA256` is set it 404s, which is
  // exactly today's behaviour (the path is not served at all right now), so link handling simply stays
  // off rather than breaking. An empty 200 would be read as a malformed statement list and send the
  // admin debugging a parse error instead of a missing value.
  app.get(ASSET_LINKS_PATH, (_req: any, res: any) => {
    const body = assetLinksJson(process.env);
    if (!body) {
      // Said once, on the request, because a fingerprint that is present but MALFORMED is the failure
      // with nothing to see: Android rejects the whole file, so a single typo disables link handling
      // for the good fingerprint beside it. Never logs the value itself.
      const bad = malformedFingerprints(process.env).length;
      if (bad > 0) {
        console.warn(`[APP_LINKS] ${bad} ANDROID_CERT_SHA256 entr${bad === 1 ? 'y is' : 'ies are'} not a SHA-256 fingerprint (32 hex pairs joined by colons) — App Links stay off.`);
      }
      res.status(404).type('text/plain').send('Android App Links are not configured.');
      return;
    }
    res.type('application/json').send(body);
  });

  app.use('/__/auth', proxyFirebaseAuth);
  app.use('/__/firebase', proxyFirebaseAuth);

  // Sonic Chat status (GET) — registered BEFORE the SPA catch-all (app.get('*')) so the dev
  // Vite middleware doesn't swallow it and return index.html. Experimental, flag+creds gated.
  registerSonicRoutes(app);

  async function initializeServer() {
    // UI-S1 — /preview-sandbox.html is inert on the app origin. Helmet (above) has already written
    // the app CSP; previewSandboxGate 404s unless Host is the preview hostname and replaces only that
    // CSP. Registered BEFORE vite.middlewares / express.static so the file cannot be served first.
    app.get('/preview-sandbox.html', previewSandboxGate);

    // Vite integration.
    //
    // Imported LAZILY, inside the dev-only branch. Vite is a DEV bundler — production serves the
    // pre-built dist/ below and never calls this. A top-level `import ... from 'vite'` nevertheless
    // loaded the whole bundler into every production boot, which is why vite had to be a runtime
    // dependency, which is why its nested esbuild Go binary shipped to Cloud Run and answered for 14
    // HIGH CVEs in a container that never bundles anything (Trivy, 2026-08-04).
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      // Robust production path resolution
      const distPath = path.join(process.cwd(), 'dist');
      console.log(`[PRODUCTION] Serving static files from: ${distPath}`);
      // The build's ready-made brotli-11 / gzip-9 copies of JS/CSS (written by scripts/precompress.mjs in
      // the Dockerfile). Falls through to express.static below whenever there is no copy.
      // The server's own bundle, its sourcemap and every other source map live in dist/ too — never served.
      // ONE check (serverOnlyArtifacts.ts, on the DECODED name) — #3529's isPrivateBuildFile was merged into it.
      app.use(denyServerOnlyArtifacts());
      app.use(precompressedStatic(distPath));
      // 12.7 — CDN-friendly Cache-Control headers for static assets
      app.use(express.static(distPath, {
        maxAge: '1y',          // JS/CSS hashed by Vite → safe to cache 1 year
        immutable: true,
        setHeaders: (res, filePath) => {
          // P3.4 — CDN/edge cache policy (single source of truth in staticCache.ts).
          const cc = cacheControlFor(filePath);
          if (cc) res.setHeader('Cache-Control', cc);
          if (filePath.endsWith('.html')) {
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          }
        }
      }));
      // EXPRESS 5: a bare '*' is no longer a valid path — path-to-regexp v8 THROWS at startup on it.
      // '/*splat' is the Express 5 spelling of the same catch-all; the handler below never reads the
      // captured value, it only decides whether to defer, so nothing else about this route changes.
      app.get('/*splat', (req, res, next) => {
        // The SPA fallback is registered (inside initializeServer) BEFORE the API
        // and preview routes below. Because app.get('*') matches every GET, it
        // would otherwise swallow GET routes registered afterwards (live preview,
        // GET APIs) and return index.html with a 200 — which is exactly why the
        // preview silently "worked" in audits but showed the main app. Let those
        // paths fall through to their real handlers.
        // ONE source of truth for this decision (src/server/lib/spaFallback.ts). The list used to live
        // inline here and drifted twice: the live preview once, and then DEPLOYED USER APPS (/pwa/<id>)
        // — a user's deployed app link opened NavBharatAI instead of their own app, because /pwa/ was
        // never added. A test now reads the real route modules and fails if any server route is missing
        // from the list, so the next added route cannot silently return index.html.
        if (spaFallbackShouldDefer(req.path)) {
          return next();
        }
        // A FILE that express.static (above) did not find gets an honest 404, never the app shell with
        // a 200 — see isMissingStaticFilePath in lib/spaFallback.ts for the three things that broke.
        if (isMissingStaticFilePath(req.path)) {
          res.setHeader('Cache-Control', 'no-cache');
          res.status(404).type('text/plain').send('Not found');
          return;
        }
        // ONE VISIT TO NAVBHARATAI'S OWN WEBSITE. Counted HERE because this is the single line every
        // real page view passes through, and because the request already carries the IP and user-agent
        // to us — counting it collects nothing new and cannot be blocked by an ad-blocker, which would
        // quietly under-report and make the number a lie. It never throws and never delays the page.
        noteWebsiteVisit({
          path: req.path,
          ip: req.ip || '',
          userAgent: String(req.headers['user-agent'] ?? ''),
          headers: req.headers as Record<string, unknown>,
          nowMs: Date.now(),
        });
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        // PER-ROUTE HEAD (SEO audit 2026-10-18): every SPA path used to carry the homepage's
        // canonical, so App Mart (/store) told search engines it WAS the homepage, and every unknown
        // path was a 200 duplicate of it. spaHeadFor() gives /store its own canonical and title, and
        // marks paths that are not public pages `noindex`. The shell's BODY is untouched, so the app
        // boots exactly as before; if the file cannot be read the old sendFile path runs unchanged.
        const shell = readSpaShell(distPath);
        if (shell) {
          res.type('html').send(spaHeadFor(req.path, shell, siteOrigin()));
        } else {
          res.sendFile(path.join(distPath, 'index.html'));
        }
      });
    }
    
   }
  
  // MCP discovery must return JSON before Vite/the SPA fallback can answer with index.html.
  registerFailedReportRoutes(app);
  await initializeServer();

  // Auth routes (OTP gateway) — extracted to src/server/routes/auth.ts (Phase 1).
  registerAuthRoutes(app);

  // Health/liveness/readiness + the public status page + admin Firestore backup trigger all live in
  // registerHealthRoutes. U-15 made GET /api/health a DEEP report (status + real uptime/memory/version
  // + per-dependency checks); it still returns status:'ok' when healthy, so existing probes keep working.
  // The old inline shallow /api/health ({status,uptime,port}) was removed so it can't shadow the deep one.
  registerHealthRoutes(app);
  // User reports (admin 2026-08-21): one submit route for everyone, and the admin routes that READ them
  // — deliberately registered together, because a report nobody can read is what this replaced.
  registerReportRoutes(app);

  // P3.3 — keep-warm: GET /api/warm pre-warms the heavy PRO/SDA singletons. Hit by an
  // external Cloud Scheduler so min-instances=0 stays (see docs/SCALABILITY.md).
  registerWarmRoute(app);

  // RETIRED — AppMaker telemetry/job routes (old engine). Unregistered in the v3.0 cutover.
  // registerAppmakerRoutes(app);

  // Create Order Endpoint
  // Create-order route — extracted to src/server/routes/createOrder.ts (Phase 1).
  registerCreateOrderRoute(app);

  // AI clients + key resolution — extracted to src/server/lib/aiClients.ts (Phase 1, AI-core step a).

  // NAVBHARAT_OS_V2 system prompt — extracted to src/server/lib/prompts.ts (Phase 1, AI-core step b0).

  // Mode/agent context builders — extracted to src/server/lib/prompts.ts (Phase 1, AI-core step b0).

  // AI Call functions
  // AI call functions (callGemini/Groq/DeepSeek/OpenAI/Claude/OpenRouter) — extracted to src/server/lib/aiCalls.ts (Phase 1, AI-core step b).

  // generateOfflineResponse — extracted to src/server/lib/offlineResponse.ts (Phase 1, AI-core step b2).

  // API Endpoints
  // GitHub OAuth Flow
  // GitHub OAuth routes — extracted to src/server/routes/githubAuth.ts (Phase 1).
  registerGithubAuthRoutes(app);

  // Firebase OAuth / Google Consent Mock Flow
  // Firebase auth (mock) routes — extracted to src/server/routes/firebaseAuth.ts (Phase 1).
  registerFirebaseAuthRoutes(app);

  // Secure Cloud Sync Endpoints (with Authenticated user validation check)
  // Cloud-sync provider routes — extracted to src/server/routes/cloudsync.ts (Phase 1).
  registerCloudsyncRoutes(app);

  // GitHub data-API routes — extracted to src/server/routes/github.ts (Phase 1).
  registerGithubRoutes(app);

  // Ship-to-stores: generate a real GitHub Actions build pipeline for a user's app (signed .aab +
  // .ipa → TestFlight) and dispatch it. See src/server/lib/mobileShipKit.ts for why the binary is
  // built on GitHub's runners rather than here.
  registerMobileShipRoutes(app);

  // Code Minifier — real AST minification (esbuild) of the user's OWN app files, with a verified
  // restore point before anything is overwritten. See src/server/routes/minify.ts for why the
  // checkpoint and the write are both read back rather than trusted.
  registerMinifyRoutes(app);

  // The shared "read and change one of my apps" API behind every Design & Build tool. Its writes go
  // through the same verified-restore-point sequence the Minifier uses — see lib/workspaceEdit.ts.
  registerWorkspaceFileRoutes(app);

  // "Set up my app for the stores" — assembles a user's v5 app into a GitHub repo whose workflows
  // build a genuine signed .aab/.ipa on GitHub's runners. See routes/mobileSetup.ts for who does what.
  registerMobileSetupRoutes(app);

  // Provider-neutral Android builds: the two-provider choice and the Native Cloud Build (a disposable
  // build machine per build, signing in a separate network-less machine). See routes/mobileBuilds.ts.
  registerMobileBuildRoutes(app, mobileBuildLimiter);

  // Nav App Store — user-published Android apps. Every upload is inspected and malware-scanned, and
  // NOTHING becomes public without an explicit admin approval. See routes/navStore.ts.
  registerNavStoreRoutes(app);
  // The admin's own product ads — what a screen asks for and the picture it draws. Paid accounts get
  // nothing; every doubt answers `{ ad: null }`. The admin half lives in routes/admin.ts. See routes/houseAds.ts.
  registerHouseAdRoutes(app);
  registerRewardedAdRoutes(app);
  // App Mart social — likes, dislikes, comments, creator profiles and their notifications. Reads are
  // open; every write needs a verified sign-in. See routes/appMartSocial.ts.
  registerAppMartSocialRoutes(app);
  // Rate NavBharatAI — asked once a user's app goes live, never again once they have rated. Writes need
  // a verified sign-in; the summary is admin-only. See routes/platformRating.ts.
  registerPlatformRatingRoutes(app);

  // The AI gateway a PUBLISHED app calls — no key to paste, the owner's own wallet pays. Public and
  // cross-origin by design; every defence it has is in routes/appAi.ts. Off unless APP_AI_GATEWAY=on.
  registerAppAiRoutes(app);
  registerAppAiOwnerRoutes(app);

  // Security scan + website audit routes — extracted to src/server/routes/audit.ts (Phase 1, AI-core step e).
  registerAuditRoutes(app);

  // New Isolated Chat Endpoints
  // Chat routes (the general/FREE chat) — extracted to src/server/routes/chat.ts (Phase 1, AI-core step c).
  registerChatRoutes(app, chatLimiter);
  registerFreeAnswerQuotaRoutes(app);

  // Pro engine routes (pro-chat + pro-build + callClaudePro) — extracted to src/server/routes/pro.ts (Phase 1, AI-core step d).
  registerProRoutes(app);
  // Senior Doctor Assistant (SDA) chat route — extracted to src/server/routes/sda.ts (Phase 1, AI-core step e).
  registerSdaRoutes(app);
  registerProfessionalsRoutes(app);
  registerRepoAnalystRoutes(app);
  // Connect-App code review (/api/app-review/review) — real AI review of a connected
  // NavBharatAI app or GitHub repo, from the AI Code Review tool's "Connect App" flow.
  registerAppReviewRoutes(app);
  registerNotificationRoutes(app);
  // WHAT THE USER MUST DO — the build's asks, out of the chat stream and into one tray (2026-09-20).
  registerUserActionRoutes(app);
  // DELETED — Engineer AI (/api/engineer-*) was unregistered in the v3.0 cutover and its dead
  // files were removed on 2026-07-09 (see the import-block note above). Replaced by Pro v3.0.

  // AgentV3 (Vargen 3.0) — v3.0 agent engine, strangler-fig P0 skeleton.
  // Flag-gated (AGENTV3_ENABLED, default OFF); imports nothing from the live
  // build paths, so it cannot affect the live app until explicitly enabled.
  registerAgentV3Routes(app);

  // Custom-domain connect (Cloudflare for SaaS).
  registerDomainsRoutes(app);
  // Firebase-native custom-domain connect (Slice 2; gated by AGENTV3_FIREBASE_CUSTOM_DOMAINS).
  registerNbaiDomainsRoutes(app);

  // Wallet / sync / payment / admin / secrets / anthropic / zip routes (Phase 1 extractions).
  registerWalletRoutes(app);
  registerReferralRoutes(app);
  registerSyncRoutes(app);
  registerPaymentRoutes(app, paymentLimiter);
  registerAdminRoutes(app, adminLimiter);
  // MONITOR — point the shared metrics registry at the time-series store, ONCE. Every existing
  // getMetrics().recordBuild/recordModelCall call site then feeds the admin Monitor's charts with no
  // change at those call sites (see metricsTimeline.ts for why it is a sink and not a direct import).
  attachMetricsTimeline();
  // P2.1 — observability: recent distributed traces + live metrics (admin-gated).
  registerObservabilityRoutes(app);
  // P-PME.2 — release-notes generator (stateless blueprint-diff → structured notes).
  registerReleaseNotesRoutes(app);
  // P-PME.4 — build-time estimate / deadline prediction (stateless complexity+history → ETA).
  registerBuildEstimateRoutes(app);
  // P-PME.5 — build retrospective engine (stateless failed-build → classification + warnings).
  registerRetrospectiveRoutes(app);
  // P-DESIGN.5 — AI design pass (real multi-model FREE router): suggestions + palette/type-scale.
  registerDesignRoutes(app);
  // P-CGE.9 — deploy artifact generator (stateless → Dockerfile / compose / CI workflow).
  registerDeployArtifactsRoutes(app);
  registerSecretsRoutes(app);
  // The App Lock's own PIN routes. Separate from the secrets CRUD above because the PIN now guards
  // several parts of the app, not just the vault (admin 2026-09-13).
  registerAppLockRoutes(app);
  registerPushRoutes(app); // Push-notification device-token registration (native mobile app)
  registerSbomRoutes(app);
  // PUBLIC legal pages (/privacy, /terms) — server-rendered HTML, no auth, no JavaScript required.
  // Meta needs the Privacy Policy URL to take the app Live and Play needs it for Data safety, and
  // both are checked by tools that may not run JS. Both paths are declared in spaFallback.ts, so the
  // SPA catch-all defers to these handlers instead of returning index.html.
  registerLegalRoutes(app);
  // PUBLIC product pages (/about, /pricing, /ai-app-builder, /indian-ai-assistant, /hindi-ai-assistant)
  // — server-rendered like the legal pages, declared in spaFallback.ts via MARKETING_PATHS.
  registerMarketingRoutes(app);
  // Curated app ideas (/apps, /app/<slug>) — server HTML, not users' published apps.
  registerUseCaseRoutes(app);
  registerAssistantPageRoutes(app);
  registerHowItWorksRoute(app);
  // robots.txt + sitemap.xml, derived from the same legal-page list (declared in spaFallback.ts too).
  registerSiteIndexRoutes(app);
  // PUBLIC checkout hand-off (/pay) — the ONE origin the payment gateway has approved. The native
  // Android shell opens this in the system browser because its own WebView origin (https://localhost)
  // can never be whitelisted. Declared in spaFallback.ts, or the catch-all would swallow it.
  registerCheckoutHandoffRoute(app);
  registerBuildAnalyticsRoutes(app);
  // Unsubscribe link in notification emails (emailUnsubscribe.ts) — public, verified by an HMAC in the link.
  registerEmailUnsubscribeRoutes(app);
  // ROADMAP #1 Phase 1 — one-click database (connect the user's OWN Supabase account).
  registerSupabaseIntegrationRoutes(app, verifyFirebaseTokenForIntegrations);
  registerNavigateRoutes(app);
  registerWebhookRoutes(app);
  registerBotRoutes(app); // Hosted chat bots — real Telegram/WhatsApp connectors for the Bot Builder
  registerChangelogRoutes(app);
  // About Us — a PUBLIC read so every user sees the same page, and an admin-gated write so an edit
  // reaches them. Before this the content lived in one browser's localStorage and reached nobody.
  registerSiteAboutRoutes(app);
  registerTechDebtRoutes(app);
  registerVersionRoutes(app);
  registerHallucinationRoutes(app);
  registerHooksCheckRoutes(app); // AgentV3 — React Rules-of-Hooks check (POST /api/workspace/hooks-check)
  registerImportCheckRoutes(app); // AgentV3 — import/export consistency check (POST /api/workspace/import-check)
  registerJsxCheckRoutes(app); // AgentV3 — JSX undefined-component check (POST /api/workspace/jsx-check)
  registerScaleCheckRoutes(app); // AgentV3 — scaling check (POST /api/workspace/scale-check)
  registerGalleryRoutes(app); // Community gallery / remix — publish gate + admin-only approval
  registerWorkspaceHealthRoutes(app); // AgentV3 — one-call build-health aggregate (POST /api/workspace/health-check)
  // (registerSonicRoutes is registered earlier, before the SPA catch-all — see above.)
  registerUndefinedHookCheckRoutes(app); // AgentV3 — undefined-hook-call check (POST /api/workspace/hook-resolution-check)
  registerDepConstraintCheckRoutes(app); // P-AI.14 — dependency version-constraint check (POST /api/workspace/dependency-check)
  registerReleaseGateRoutes(app); // P-DEPLOY.5 — public release freeze/approval gate status (GET /api/release/gate)
  registerTeamLibraryRoutes(app); // P-COLLAB.4 — team-scoped shared library (prompts/templates/components)
  registerTraceabilityRoutes(app); // P-PME.12 — requirement→file→test traceability matrix (POST/GET /api/workspace/traceability)
  registerExplainCodeRoutes(app); // P-DEV.10 — deterministic code explanation (POST /api/workspace/explain)
  registerDebugRoutes(app); // AI Debugger — real free-tier AI error analysis (POST /api/debug)
  registerWebsiteCheckupRoutes(app); // Website Checkup — passive health check of the USER'S OWN published site (GET /api/website-checkup/sites, POST /api/website-checkup)
  registerAppDebugRoutes(app); // Full-App Debugger — whole-codebase scan (GET /api/app-debug/sources, POST /api/app-debug/run)
  registerVoiceAiRoutes(app);
  registerImageGenRoutes(app); // AI Image Gen — real image generation on our own key (POST /api/image/generate)
  registerDevtoolsProxyRoutes(app); // API Tester — SSRF-guarded server proxy (POST /api/devtools/proxy)
  registerScreenshotToPromptRoutes(app); // Screenshot→Code — vision → build prompt (POST /api/screenshot/to-prompt)
  registerSiteImportRoutes(app); // Website→App — SSRF-guarded fetch → deterministic build prompt (POST /api/site-import/to-prompt)
  registerFigmaProxyRoutes(app); // Figma Import — server-side Figma fetch (POST /api/figma/proxy)
  registerCodeReviewRoutes(app); // P-DEV.11 — inline code review comments (/api/workspace/:workspaceId/review)
  registerZipRoutes(app, chatLimiter);
  // Chunked zip import — the only path a project larger than one HTTP request can take (see zipUpload.ts).
  registerZipUploadRoutes(app);
  // Preview routes (Phase 3 — hybrid runtime preview via PreviewService).
  registerPreviewRoutes(app, previewLimiter);
  // Same-origin npm mirror for the in-browser preview — immutable-cached, host-pinned to esm.sh.
  // Deliberately NOT rate-limited: one preview legitimately requests dozens of modules in a burst,
  // and a 429 here would blank it; the LRU + entry caps are the resource bound.
  registerEsmMirrorRoutes(app);
  // Engine-backed build route (Phase 4 — VFS + EditEngine + Verifier + RepairLoop + preview).
  registerBuildRoutes(app);

  // User profile (My Profile page: display name, photo, build history, budget).
  registerProfileRoutes(app);
  registerExportRoutes(app); // P-DATA.7 — user data export (build history + usage as CSV/JSON/Excel)
  // Upload rollout is gated inside the route; existing owners can still retrieve/delete originals.
  registerProAttachmentRoutes(app, chatLimiter);
  registerSpreadsheetFileRoutes(app); // NavBharatAI Pro's engine-made Excel/CSV files (spreadsheetRequest.ts)
  registerMapLibraryRoutes(app); // the user's saved game maps: list, save, delete (mapLibraryStore.ts)
  registerApiContractRoutes(app); // P-DATA.5 — OpenAPI 3.0.3 contract at /api/openapi.json + /api/docs viewer
  registerKnowledgeDocsRoutes(app); // U-9 — docs site at /guide + machine-readable /api/knowledge-base
  registerApiKeyRoutes(app); // U-7 — public API keys (/api/keys) + key-gated /api/v1/me
  registerDeveloperApiRoutes(app); // the NavBharatAI API v1 — /usage, /builds, /chat/completions (Developer Tools)

  // PWA "App Store" routes — extracted to src/server/routes/pwa.ts (Phase 1).
  registerPwaRoutes(app, pwaStore);

  // Team collaboration routes — extracted to src/server/routes/team.ts (Phase 1).
  registerTeamRoutes(app);

  // Client / stakeholder read-only share portal + feedback (P-COLLAB.3).
  registerShareRoutes(app);

  // Telemetry / analysis routes — extracted to src/server/routes/telemetry.ts (Phase 1).
  registerTelemetryRoutes(app);

  // P2.2 — Express error-handling middleware (must be LAST, after all routes). Captures
  // any error thrown/forwarded by a route into Cloud Error Reporting + the admin view,
  // correlated with the request's trace, and returns a clean 500 (no internals leaked).
  app.use((err: any, req: any, res: any, _next: any) => {
    errorTracker.capture(err, {
      source: 'middleware',
      httpMethod: req.method,
      httpUrl: req.originalUrl || req.url,
      httpStatus: 500,
    });
    if (res.headersSent) return;
    res.status(500).json({ error: 'Internal server error' });
  });

  // Final diagnostic and server start

  try {
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
      // P2.4 — the server is initialized and listening → readiness probe goes green.
      markServerReady();
      // The AI provider on/off switches: read the shared state now and every 10 s on this instance.
      import('./src/server/lib/providerSwitches')
        .then(({ startProviderSwitchSync }) => startProviderSwitchSync())
        .catch(() => { /* nothing is switched off until a sync succeeds; boot is never blocked */ });
      // Traffic Manager V2 control store: read now, then every 15–60 s (adaptive, jittered). Until a read succeeds
      // this instance enforces nothing extra, which is exactly today's routing; boot is never blocked.
      import('./src/server/AI/TrafficRegistry/controlSync')
        .then(({ startTrafficControlSync }) => startTrafficControlSync())
        .catch(() => { /* no control document is applied until a read succeeds */ });
      // Traffic Manager V2 P3: shared provider health across instances. Default OBSERVE: publish and read, never act.
      import('./src/server/AI/ProviderHealth/healthShare')
        .then(({ startHealthShare }) => startHealthShare())
        .catch(() => { /* sharing is an observer; boot never depends on it */ });
      // Traffic Manager V2 P4: decision records (sampled) and complete SLO counters, flushed in the background.
      import('./src/server/AI/TrafficRegistry/decisionRecords')
        .then(({ startDecisionSink }) => startDecisionSink())
        .catch(() => { /* recording is an observer; boot never depends on it */ });
      // P-BRE.6 — recover build jobs orphaned by a previous instance's restart/crash: any job left
      // in a non-terminal status with a stale heartbeat is honestly marked FAILED (never silently
      // stuck). Fire-and-forget + self-guarded so it can never delay or crash startup.
      import('./src/server/AppMakerLab/jobs/BuildJobManager')
        .then(({ BuildJobManager }) => BuildJobManager.recoverStaleJobs())
        .then((ids) => { if (ids.length) console.log(`[P-BRE.6] recovered ${ids.length} orphaned build job(s):`, ids.join(', ')); })
        .catch(() => { /* best-effort — recovery must never affect boot */ });

      // P-ORCH.1 — start the shared scheduled-jobs engine and register recurring internal jobs through
      // it (instead of hand-rolled setInterval timers). Runs while this instance is alive; a guaranteed
      // cron surviving scale-to-0 needs Cloud Scheduler (honest follow-up).
      import('./src/server/lib/ScheduledJobs')
        .then(async ({ scheduler }) => {
          /** Set only when the purge is enabled; fired once the cross-instance claim is in place. */
          let bootRun: (() => void) | null = null;
          // P-DATA.4 — TTL retention purge, OPT-IN (DATA_RETENTION_PURGE_ENABLED) so no automated
          // deletion runs in production without explicit admin sign-off. Daily @ 03:00 UTC + once at boot.
          //
          // 🔒 READ THROUGH `envFlag`, NOT `=== 'true'`. The admin turns features on by writing `on`
          // — CLAUDE.md records several flags set exactly that way — and under the strict comparison
          // `on`, `1`, `yes` and `TRUE` all left this purge OFF with nothing anywhere to say so. The
          // whole point of the 2026-08-09 one-parser sweep; this call site was outside the tree that
          // sweep's guard walks, because `server.ts` sits at the repo ROOT and not under `src/`.
          if (envFlag('DATA_RETENTION_PURGE_ENABLED')) {
            const runPurge = () => import('./src/server/lib/DataRetentionManager')
              .then(async ({ getRetentionDb, purgeExpired, getSubcollectionRetentionSource, purgeExpiredSubcollections, cappedCollections, purgeFailureSummary }) => {
                const db = getRetentionDb();
                const top = db ? await purgeExpired(db, Date.now()) : null;
                // Q-134: subcollections under every parent (past build reports), purged parent by parent.
                const sub = getSubcollectionRetentionSource();
                const nested = sub ? await purgeExpiredSubcollections(sub, Date.now()) : null;
                /**
                 * 🔴 Q-767 — WHICH STORES RAN OUT OF ALLOWANCE, said out loud.
                 *
                 * Each policy may delete at most `maxPerRun` (500 by default) documents per night. For a
                 * store whose daily ARRIVAL rate is higher than that, the cap is not a slow drain: the
                 * collection grows for ever while every registry in the repo says it is on a clock, and the
                 * old log line — a single total — reported that as a successful purge. Nothing in a session
                 * can measure the real arrival rate, so this does not guess a bigger number; it makes the
                 * condition visible. One capped night is a backlog draining. Capped EVERY night means that
                 * collection's `maxPerRun` is below its write rate and the window is not really being kept.
                 */
                const capped = [...cappedCollections(top ?? { collections: [], totalDeleted: 0 }),
                                ...cappedCollections(nested ?? { collections: [], totalDeleted: 0 })];
                const failed = purgeFailureSummary(top ?? { collections: [], totalDeleted: 0 }, nested ?? { collections: [], totalDeleted: 0 });
                return { n: (top?.totalDeleted ?? 0) + (nested?.totalDeleted ?? 0), capped, failed };
              })
              .then(({ n, capped, failed }) => {
                if (n) console.log(`[P-DATA.4] retention purge removed ${n} expired record(s)`);
                if (capped.length) {
                  console.warn(
                    `[P-DATA.4] hit the per-run cap on: ${capped.join(', ')} — more had expired than one run may `
                    + 'remove. Normal while a backlog drains; every night means maxPerRun is below the write rate.',
                  );
                }
                if (failed.count) {
                  console.warn(`[P-DATA.4] retention purge failed for ${failed.count} collection(s): ${failed.collections.join(', ')}`
                    + (failed.omitted ? `; ${failed.omitted} additional collection(s)` : '')
                    + '. Incomplete cleanup remains pending; error details are not logged.');
                }
              })
              .catch(() => { console.warn('[P-DATA.4] retention purge could not complete; error details are not logged.'); });
            // `exclusive`: this DELETES, and every instance runs its own tick loop. The deletes are
            // idempotent, so N instances would not destroy anything they should not — they would
            // simply do the whole purge N times, paying N times the Firestore reads and writes on a
            // schedule. See ROADMAP §12 #1 and lib/jobLease.ts.
            scheduler.register({ id: 'retention-purge', exclusive: true, schedule: { kind: 'dailyAtUtc', hour: 3, minute: 0 }, handler: runPurge });
            /**
             * EXPIRED SHARE LINKS (Q-3704) — a share stops working at its expiry and was never deleted: its record,
             * its visitors' feedback and its offloaded page stayed for ever. Not a `RETENTION_POLICIES` entry on
             * purpose: the generic purge deletes documents, and the page in the bucket is reachable only through the
             * record, so a generic purge would orphan it. Same opt-in as the purge above (automated deletion of user
             * data); `exclusive`, bounded per run, and it says what it kept and why.
             */
            scheduler.register({
              id: 'expired-share-purge',
              exclusive: true,
              schedule: { kind: 'dailyAtUtc', hour: 3, minute: 25 },
              handler: async () => {
                await import('./src/server/lib/ShareStore')
                  .then(async ({ liveExpiredShareDeps, purgeExpiredShares }) => {
                    const deps = liveExpiredShareDeps();
                    if (!deps) return;
                    const r = await purgeExpiredShares(deps);
                    if (r.error) { console.warn(`[share-purge] ${r.error}`); return; }
                    if (r.scanned) {
                      console.log(`[share-purge] purged ${r.purged} of ${r.scanned} expired share link(s) (${r.pagesDeleted} page(s), ${r.feedbackDeleted} feedback); `
                        + `kept for retry ${r.kept}, refused (page outside its own path) ${r.refused}${r.more ? '; more are waiting for the next run' : ''}.`);
                    }
                  })
                  .catch(() => { console.warn('[share-purge] could not complete; error details are not logged.'); });
              },
            });
            /**
             * 🔒 THE BOOT RUN GOES THROUGH THE SCHEDULER TOO, and it waits for the claim to be wired.
             *
             * This used to be a bare `runPurge()` — the handler called directly, straight past the
             * scheduler — so marking the job `exclusive` protected its 03:00 run and did nothing for
             * this one. With the instance ceiling raised to 100 (§12 #2), a single deploy could mean a
             * hundred simultaneous purges. Nothing would break (the deletes are idempotent and capped
             * at `maxPerRun`), but it is precisely the duplicated scheduled work `exclusive` exists to
             * prevent, arriving through the one door that did not check.
             *
             * The wait matters as much as the routing: `setClaim` is wired by an async import below, so
             * a boot run fired before it lands would find no claim and run on every instance anyway.
             */
            bootRun = () => { void scheduler.runNow('retention-purge'); };
          }
          /**
           * OUTBOUND RE-SCAN (NavBharat Cloud slice 4) — an app clean on Monday can be listed by
           * Friday. Daily, over already-live apps, re-asking about the hosts their code points at.
           *
           * `exclusive`: this HOLDS apps, so it is exactly the class of job the lease exists for —
           * ten instances would each hold the same app and each write the same admin record. It is
           * also gated on the same switch as the publish-time lookup, so one key turns the whole
           * outbound check on or off.
           */
          if (process.env.NAVBHARAT_WEB_RISK?.trim().toLowerCase() === 'on') {
            scheduler.register({
              id: 'outbound-rescan',
              exclusive: true,
              schedule: { kind: 'dailyAtUtc', hour: 4, minute: 30 },
              handler: async () => {
                await import('./src/server/AgentV3/outboundRescan')
                  .then(async ({ runOutboundRescan, rescanSummary }) => {
                    const [{ deploymentStore }, { scanOriginsWithBudget }, { getServerDb }, { GoogleAuth }] = await Promise.all([
                      import('./src/server/AgentV3/DeploymentStore'),
                      import('./src/server/AgentV3/webRiskBudget'),
                      import('./src/server/lib/serverDb'),
                      import('google-auth-library'),
                    ]);
                    const report = await runOutboundRescan({
                      list: (o) => deploymentStore.list(o),
                      // The sweep is the bigger of the two spenders (200 apps a day), so it goes
                      // through the SAME monthly ceiling as publish — one budget, not two.
                      scan: async (origins) => {
                        const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
                        const token = await auth.getAccessToken().catch(() => null);
                        return scanOriginsWithBudget({ origins, token: token ? String(token) : null, store: getServerDb() as never });
                      },
                      // HELD, not taken down: reversible by the admin, because a machine acting on a
                      // third party's list should never give the irreversible verdict.
                      hold: async (workspaceId, note) => {
                        const [{ takeAppOffline }, { FirebaseHostingDeployer }] = await Promise.all([
                          import('./src/server/AgentV3/hostedAppLifecycle'), import('./src/server/AgentV3/Deployment'),
                        ]);
                        // This scan flagged the CURRENTLY SERVING app, unlike a refused new version.
                        // Remove every serving path first. Restore then requires an explicit republish.
                        const held = await takeAppOffline(workspaceId, 'held', {
                          deleteChannel: (id) => new FirebaseHostingDeployer().deleteChannel(id),
                          get: (id) => deploymentStore.getStrict(id),
                          setStatus: (id, status) => deploymentStore.setStatus(id, status, { heldFrom: 'unpublished' }),
                        });
                        if (!held) throw new Error('The app was removed but its review hold could not be recorded.');
                        await deploymentStore.setOutboundVerdict(workspaceId, { outboundNote: note, flagged: true });
                      },
                    });
                    if (report.held.length > 0 || report.checked > 0) console.log(`[SLICE4] ${rescanSummary(report)}`);
                  })
                  .catch(() => { /* a safety sweep must never affect the server */ });
              },
            });
          }
          // SLEEPING DATABASES (2026-10-06): Supabase pauses a free project after about a week without use,
          // and an app on it cannot load or save data. Once a day, tell each owner — once per episode, with a
          // tap straight to the Wake button. Never wakes anything itself (supabaseProjectState.ts says why).
          // Exclusive: one instance asks Supabase. Kill switch SUPABASE_PAUSE_WATCH=off.
          scheduler.register({
            id: 'supabase-pause-watch',
            exclusive: true,
            schedule: { kind: 'dailyAtUtc', hour: 5, minute: 10 },
            handler: async () => {
              await import('./src/server/lib/supabasePauseWatch')
                .then(({ runSupabasePauseWatch }) => runSupabasePauseWatch())
                .then((r) => { if (r.notified || r.unreadable) console.log(`[supabase-pause-watch] accounts ${r.accounts}, checked ${r.checked}, owners told ${r.notified}, grants lapsed ${r.unreadable}`); })
                .catch(() => { /* a reminder sweep must never affect the server */ });
            },
          });
          // MONITOR ALERTS — the admin is TOLD when build success, preview rate or build time leaves
          // its normal range, instead of finding out by happening to open the panel. Every 15 minutes;
          // the sweep itself decides what is worth saying (new / still-firing-after-a-cooldown /
          // recovered) and says NOTHING when the window cannot be judged. Kill switch: MONITOR_ALERTS=off.
          // SITE UPTIME (ROADMAP §13, 1.8): probe every connected custom domain and tell its OWNER
          // when it is down — exclusive, so one instance probes rather than every instance. Kill
          // switch SITE_UPTIME_SWEEP=off. Never throws; a domain that cannot be probed is "unknown".
          scheduler.register({
            id: 'site-uptime',
            exclusive: true,
            schedule: { kind: 'everyMs', ms: 15 * 60_000 },
            handler: async () => {
              await import('./src/server/lib/siteUptimeSweep')
                .then(({ runSiteUptimeSweep }) => runSiteUptimeSweep())
                .then((r) => { if (r.alertedDown || r.alertedUp) console.log(`[site-uptime] probed ${r.probed}, down alerts ${r.alertedDown}, recoveries ${r.alertedUp}`); })
                .catch(() => { /* best-effort — the sweep must never affect the server */ });
            },
          });
          /**
           * THE DAILY HOSTING BILL (ROADMAP §11 slice 2.1). Measure yesterday's Cloud Run usage for
           * every app NavBharatAI hosts, price it at D5's cost + 20%, and debit the owner's ONE wallet.
           *
           * 🔒 `exclusive`, and this is the job the lease matters most for. Two instances running it
           * would each try to charge the same app for the same day — and while `HostingBillingStore`'s
           * `create` guard would refuse the second, defending a money path on a race nobody watches is
           * not a design, it is luck. The lease is the design; the guard is the proof.
           *
           * 04:00 UTC, so the day it bills (the last COMPLETE UTC day) closed four hours ago and
           * Google's monitoring has had time to settle. Nothing is charged at all unless the admin has
           * set NAVBHARAT_BILL_HOSTING=on — until then it measures, records and reports, exactly as
           * slice 2's admin route already does.
           */
          scheduler.register({
            id: 'hosting-daily-bill',
            exclusive: true,
            schedule: { kind: 'dailyAtUtc', hour: 4, minute: 0 },
            handler: async () => {
              await import('./src/server/AgentV3/hostingBillingSweep')
                .then(({ runHostingBillingSweep }) => runHostingBillingSweep())
                .then((r) => {
                  if (r.considered > 0 || !r.registryComplete) {
                    console.log(`[hosting-bill] ${r.day}: considered ${r.considered}, charged ${r.charged} (₹${r.totalInr}), skipped ${r.skipped}, frontend reported ${r.frontendOwnersReported}, warnings ${r.warningsSent}${r.registryComplete ? '' : ' ⚠️ registry read INCOMPLETE — some apps may not have been billed'}`);
                    for (const n of r.notes) console.log(`[hosting-bill] ${n}`);
                  }
                })
                .catch(() => { /* billing must never affect the server; under-charging is the safe side */ });
            },
          });
          /**
           * THE DAILY IMAGE CLEANUP (ROADMAP §11, the cost line no overage offsets).
           *
           * Every publish pushes a new immutable container image and nothing ever removed the
           * previous one — not a republish, not a takedown. Registry storage is the only hosting cost
           * that is a STOCK rather than a flow: it never falls on its own, and an app nobody has
           * opened in a year still pays for it every month.
           *
           * 🔒 `exclusive`, because this DELETES. Two instances racing the same digest would have one
           * of them read a 404 and report a failure for work that actually succeeded — and the
           * cheaper reason still stands on its own: the same deletes do not need doing twice.
           *
           * 05:00 UTC, an hour after the hosting bill, so the two never contend for the same Google
           * quota and a slow billing run cannot delay the cleanup (or the reverse).
           *
           * Set NAVBHARAT_IMAGE_CLEANUP=report to see what it WOULD delete without deleting, or =off
           * to stop it entirely.
           */
          scheduler.register({
            id: 'image-cleanup',
            exclusive: true,
            schedule: { kind: 'dailyAtUtc', hour: 5, minute: 0 },
            handler: async () => {
              await import('./src/server/AgentV3/imageCleanupSweep')
                .then(({ runImageCleanupSweep }) => runImageCleanupSweep())
                .then((r) => {
                  if (r.scanned > 0 || r.notes.length > 0) {
                    console.log(`[image-cleanup] mode ${r.mode}: ${r.apps} app(s), ${r.scanned} image(s), deleted ${r.deleted}/${r.eligible}${r.reclaimedMb === null ? '' : ` (~${r.reclaimedMb} MB)`}, staged sources ${r.sourcesDeleted}${r.sourcesReclaimedMb === null ? '' : ` (~${r.sourcesReclaimedMb} MB)`}${r.complete ? '' : ' ⚠️ registry read INCOMPLETE'}`);
                    for (const n of r.notes) console.log(`[image-cleanup] ${n}`);
                  }
                })
                .catch(() => { /* cleanup must never affect the server; cleaning less is the safe side */ });
            },
          });
          /**
           * GOOGLE PLAY REFUNDS AND CHARGEBACKS (Q-690, admin 2026-10-06). Once a day, read Play's
           * Voided Purchases list with the purchase verifier's own service account and take back the
           * tokens each voided pack bought — the same `applyOrderReversal` the Cashfree webhook uses.
           *
           * 🔒 `exclusive`: it moves money. The reversal is idempotent, so two instances could not take
           * twice — but the lease is the design and the marker is the proof, exactly as for the bill.
           * Unconfigured (no package name / service account) it records "not-configured" and calls
           * nothing. 06:00 UTC, after the bill and the cleanup, so the three never share a quota window.
           * The outcome lands in `job_runs/play-voided-purchases`, which the admin's Revenue page shows.
           */
          scheduler.register({
            id: 'play-voided-purchases',
            exclusive: true,
            schedule: { kind: 'dailyAtUtc', hour: 6, minute: 0 },
            handler: async () => {
              await import('./src/server/lib/playVoidedPurchases')
                .then(({ runPlayVoidedPurchases }) => runPlayVoidedPurchases())
                .then((r) => {
                  if (r.status !== 'ok' || r.seen > 0) {
                    console.log(`[play-voided] ${r.status}: seen ${r.seen}, reversed ${r.reversed}, already ${r.alreadyReversed}, unknown ${r.unknown}, errors ${r.errors}${r.reason ? ` — ${r.reason}` : ''}`);
                  }
                })
                .catch(() => { /* a refund sweep must never affect the server; the next day re-reads the window */ });
            },
          });
          /**
           * PERMANENT BUILD REPORT NUMBERS (admin 2026-11-02: "numbering rocksolid karo"). Every report is
           * numbered by its own history write once the counter is ready; this job creates that counter
           * by numbering every report saved before the registry existed, oldest first, then numbers the
           * few saved while it ran. Once both are done a run is ONE document read and returns.
           *
           * 🔒 `exclusive` plus the counter's own lease: two runners can never hand out the same number.
           */
          scheduler.register({
            id: 'build-report-numbering',
            exclusive: true,
            schedule: { kind: 'everyMs', ms: 15 * 60_000 },
            handler: async () => {
              await Promise.all([import('./src/server/lib/buildReportRegistry'), import('./src/server/lib/serverDb')])
                .then(([{ runBuildReportNumbering }, { getServerDb }]) => {
                  const db = getServerDb();
                  return db ? runBuildReportNumbering(db, `${process.env.K_REVISION || 'local'}:${process.pid}:${Date.now()}`) : null;
                })
                .then((r) => {
                  if (!r) { console.error('[build-report-numbering] Firestore unavailable; the next run retries.'); return; }
                  if (r.status !== 'ready') console.log(`[build-report-numbering] ${r.status}: numbered ${r.numbered}, swept ${r.swept}`);
                })
                .catch((err) => { console.error('[build-report-numbering] run failed; the next run retries:', err instanceof Error ? err.message : err); });
            },
          });
          /**
           * LIVE USD→INR — the rate every build's bill is converted at.
           *
           * 🔴 THE BUG THIS CLOSES (revenue audit 2026-09-10). `refreshUsdInrRate()` has existed, and
           * been unit-tested, since the billing model was written — and it was NEVER CALLED anywhere
           * outside its own test file. So `usdInrRate()` returned its 85 fallback forever, while the
           * real rate sat around 87-88. Every single build was billed roughly 3% under its real cost,
           * silently, with nothing failing to reveal it. Nothing was broken; a wire was simply missing.
           *
           * ⚠️ DELIBERATELY NOT `exclusive`. The rate is an IN-MEMORY cache per instance, so an
           * exclusive job would refresh exactly one instance and leave every other one billing at 85 —
           * which is the current bug with extra steps. Every instance must refresh its own copy. The
           * cost of that is one tiny HTTP call per instance every six hours.
           *
           * Failure is already handled inside the module: it keeps the last good value and never
           * throws, so a dead FX source means yesterday's rate rather than a broken bill.
           */
          const refreshFx = async () => {
            await import('./src/server/lib/UsdInrRate')
              .then(({ refreshUsdInrRate }) => refreshUsdInrRate())
              .then((rate) => console.log(`[fx] USD→INR = ${rate}`))
              .catch(() => { /* best-effort — billing must never break on FX */ });
          };
          scheduler.register({ id: 'usd-inr-refresh', schedule: { kind: 'everyMs', ms: 6 * 60 * 60_000 }, handler: refreshFx });
          // AND ONCE AT BOOT. Without this the first six hours of a fresh instance — which includes
          // every build right after a deploy — would still bill at the fallback.
          void refreshFx();
          scheduler.register({ id: 'voice-ai-refund-recovery', schedule: { kind: 'everyMs', ms: 60_000 }, exclusive: true,
            handler: async () => { await import('./src/server/lib/voiceAiStore').then(m => m.reconcileVoiceHolds()); } });
          // Q-3463 (failedbr #2523): a build whose server died stays "running" in its report until the next build of that
          // app — 922 s in that report. Every two minutes, one instance settles reports whose heartbeat stopped and whose
          // workspace lease lapsed (DiagnosticsStore.sweepAbandonedBuildReports). Idempotent; a failed run changes nothing.
          scheduler.register({
            id: 'abandoned-build-reports', exclusive: true, schedule: { kind: 'everyMs', ms: 2 * 60_000 },
            handler: async () => {
              await import('./src/server/AgentV3/DiagnosticsStore')
                .then(({ sweepAbandonedBuildReports }) => sweepAbandonedBuildReports())
                .catch(() => { /* a report sweep must never affect the server */ });
            },
          });
          scheduler.register({
            id: 'monitor-alerts',
            schedule: { kind: 'everyMs', ms: 15 * 60_000 },
            handler: async () => {
              await import('./src/server/lib/monitorAlerts')
                .then(({ runMonitorAlertSweep }) => runMonitorAlertSweep())
                .catch(() => { /* monitoring must never affect the server */ });
            },
          });
          /**
           * ONE INSTANCE RUNS AN EXCLUSIVE JOB (ROADMAP §12 #1). Wired here rather than inside the
           * scheduler so that module stays free of Firestore and fully testable.
           *
           * 🔒 If the lease store cannot be reached, `claimJobRun` returns TRUE and the job runs. A
           * database hiccup silently cancelling every scheduled job on the platform is a far worse
           * outcome than running a purge twice.
           */
          void import('./src/server/lib/jobLease')
            .then(({ claimJobRun }) => import('./src/server/lib/serverDb').then(({ getServerDb }) => {
              // Resolved per CALL, not at wiring time: the db may not be set yet at boot, and a null
              // store means the job runs — never that it is silently cancelled.
              scheduler.setClaim((jobId) => ['live-model-registry', 'live-image-model-registry', 'surplus-metadata-registry', 'qubax-public-price-feed'].includes(jobId) ? Promise.resolve(true) : claimJobRun(getServerDb() as any, { jobId }));
            }))
            .catch(() => { /* no claim wired ⇒ every job runs, exactly as before */ })
            // Either way the boot run happens — a claim that could not be wired must delay the purge,
            // never cancel it.
            .finally(() => { bootRun?.(); });
          // Public GET-only prices, opt-in and isolated from dispatch approvals. Uses its own short,
          // fail-closed fence instead of the generic fail-open ten-minute lease above.
          try {
            const prices = await import('./src/server/lib/qubaxPriceFeedRuntime');
            prices.registerQubaxPriceFeed(scheduler);
          } catch { console.warn('[QUBAX_PRICE_FEED] Public observations unavailable; dispatch authority is unchanged.'); }
          // Optional public metadata only. Its own durable fenced lease fails closed; no inference or key required.
          try {
            const surplus = await import('./src/server/AI/SurplusRegistry/runtime');
            const config = surplus.surplusRegistryConfig();
            if (config.enabled) {
              scheduler.register({ id: surplus.SURPLUS_SYNC_JOB, schedule: { kind: 'everyMs', ms: config.intervalMs }, exclusive: true,
                handler: async () => { await surplus.refreshSurplusRegistry(); } });
              void surplus.refreshSurplusRegistry().catch(() => {});
            }
          } catch { console.warn('[SURPLUS_REGISTRY] Metadata scheduler unavailable; inference remains disabled.'); }
          // Registry sync uses its own fail-closed, fenced transaction. Scheduler's generic lease is fail-open.
          try {
          const liveRegistry = await import('./src/server/AI/LiveRegistry/runtime');
          if (liveRegistry.registryConfig().enabled) {
            scheduler.register({ id: 'live-image-model-registry', schedule: { kind: 'everyMs', ms: 3600000 }, exclusive: true, handler: async () => { await liveRegistry.syncLiveImageModels(); } });
            void liveRegistry.syncLiveImageModels().catch(() => {});
            scheduler.register({ id: 'live-model-registry', schedule: { kind: 'everyMs', ms: liveRegistry.registryConfig().syncIntervalMs }, exclusive: true,
              handler: async () => { await liveRegistry.syncLiveModels(); } });
            void liveRegistry.syncLiveModels().catch(() => { /* audited; stale metadata never enables inference */ });
          }
          } catch { console.warn('[LIVE_MODEL_REGISTRY] Scheduler integration unavailable; existing jobs still start.'); }
          try {
            const gateway = await import('./src/server/AI/InferenceGateway/runtime');
            if (gateway.inferenceGatewayEnabled()) {
              const maintain = async () => {
                const { getServerDb } = await import('./src/server/lib/serverDb');
                const db = getServerDb();
                if (!db) throw new Error('Gateway quota maintenance store unavailable');
                await gateway.maintainGatewayQuotaWindows(db);
              };
              scheduler.register({ id: 'free-gateway-quota-maintenance', schedule: { kind: 'everyMs', ms: 30000 }, exclusive: true, handler: maintain });
              void maintain().catch(() => { console.warn('[INFERENCE_GATEWAY] Quota maintenance unavailable; dispatch remains fail-closed.'); });
            }
          } catch { console.warn('[INFERENCE_GATEWAY] Scheduler integration unavailable; dispatch remains fail-closed.'); }
          scheduler.start();
        })
        .catch(() => { /* best-effort — the scheduler must never affect boot */ });
    });

    // WebSocket / HMR reverse proxy for live previews. The HTTP side is handled
    // by routes/preview.ts, but WebSocket upgrades never reach Express route
    // handlers — they must be forwarded at the raw-socket level here. Without
    // this, a previewed Vite/Next dev server's HMR client fails in the browser
    // with "WebSocket connection error" and hot reload never connects.
    server.on('upgrade', (req, clientSocket, head) => {
      const url = req.url || '';
      // Sonic Chat (Nova Sonic voice) — isolated, flag+creds gated. Owns the upgrade for its
      // own path only; returns false (falls through to preview) for everything else.
      if (handleSonicUpgrade(req, clientSocket, head)) return;
      // Online Royale matches (store games) — owns its own path only; kill switch AGENTV3_ONLINE_MATCH, hard quotas inside.
      if (handleRoyaleUpgrade(req, clientSocket, head)) return;
      const m = url.match(/^\/preview-app\/([^/?]+)(\/[^?]*)?(\?.*)?$/);
      if (!m) { clientSocket.destroy(); return; }
      // Same registry as the HTTP proxy. Production never registers a server-container target
      // (host exec is refused before start), so an unknown session — including that refusal — dies here.
      const target = getPreviewService().serverTarget(m[1]);
      if (!target) { clientSocket.destroy(); return; }

      const rest = (m[2] || '/') + (m[3] || '');
      const upstream = net.connect(target.port, target.host, () => {
        // Replay the upgrade handshake to the dev server with the
        // /preview-app/:sessionId prefix stripped, then pipe both ways.
        // Credential headers are stripped; host is still forwarded (the dev server is local).
        const lines = [`${req.method} ${rest} HTTP/1.1`];
        for (const [key, val] of Object.entries(sanitizeProxyRequestHeaders(req.headers))) {
          if (Array.isArray(val)) for (const v of val) lines.push(`${key}: ${v}`);
          else if (val !== undefined) lines.push(`${key}: ${val}`);
        }
        upstream.write(lines.join('\r\n') + '\r\n\r\n');
        if (head && head.length) upstream.write(head);
        // The 101 response can carry Set-Cookie. Buffer only the header block, strip it, then
        // forward frames. Do not pipe the raw upstream — that would put the cookie back.
        let pending = Buffer.alloc(0);
        let headersSent = false;
        upstream.on('data', (chunk: Buffer) => {
          if (headersSent) { clientSocket.write(chunk); return; }
          pending = Buffer.concat([pending, chunk]);
          const end = pending.indexOf('\r\n\r\n');
          if (end < 0) {
            if (pending.length > 65_536) { upstream.destroy(); clientSocket.destroy(); }
            return;
          }
          headersSent = true;
          const raw = pending.slice(0, end).toString('latin1');
          const rest = pending.slice(end + 4);
          clientSocket.write(sanitizeUpgradeResponseHeaders(raw) + '\r\n\r\n');
          if (rest.length) clientSocket.write(rest);
        });
        clientSocket.pipe(upstream);
      });
      upstream.setTimeout(10_000, () => { upstream.destroy(); clientSocket.destroy(); });
      upstream.on('error', () => clientSocket.destroy());
      clientSocket.on('error', () => upstream.destroy());
    });

    // VAJRA V4-1c (NIRMAN Phase A, server half) — graceful drain on a deploy/rotation. Cloud Run
    // sends SIGTERM ~10s before killing the instance; without this, in-flight AgentV3 builds die
    // abruptly. Here we signal every live build honestly ("restarting — resumes automatically") and
    // abort it so its own finally (durable file + diagnostics save) runs, then close the HTTP server.
    // Fully bounded + catch-all: a hard timer force-exits so shutdown can NEVER hang the platform.
    let draining = false;
    const gracefulShutdown = (signal: string) => {
      if (draining) return; // a second signal must not re-run the drain
      draining = true;
      try {
        // The Monitor's pending counters live in this process's memory until their next flush. Write
        // them AFTER the drain (a drained build records its own telemetry as it ends) and BEFORE exit,
        // or the builds of the last minute vanish with the instance (admin Monitor capture 2026-09-27:
        // AI cost beside "0 builds"). Bounded at 2.5s so grace (≤6s) + flush stays inside the 9s backstop.
        // The product-analytics buffer (`AnalyticsPipeline`, audit 2026-10-11 D8) is the same shape: up to 10s of
        // events held in memory, so it is written in the same bounded window.
        const flushTelemetry = (): Promise<void> => Promise.all([
          import('./src/server/lib/metricsTimeline').then(({ metricsTimeline }) => metricsTimeline.flushNow(2500)),
          import('./src/server/lib/AnalyticsPipeline').then(({ flushAnalytics }) => Promise.race([
            flushAnalytics(), new Promise<void>((r) => setTimeout(r, 2500).unref()),
          ])),
        ].map((p) => p.catch(() => { /* telemetry never blocks shutdown */ }))).then(() => undefined);
        // Live online Royale matches cannot outlive this process: tell their players now, honestly (matchService.drain).
        void import('./src/server/lib/royaleOnline/royaleWs').then(({ royaleMatchService }) => royaleMatchService.drain()).catch(() => { /* never blocks shutdown */ });
        const exitNow = () => { try { server.close(); } catch { /* already closing */ } process.exit(0); };
        void import('./src/server/routes/agentv3')
          .then(({ drainRunningBuilds, shutdownGraceMs }) => {
            let n = 0;
            try { n = drainRunningBuilds(); } catch { /* best-effort */ }
            const grace = shutdownGraceMs(n);
            if (n) console.log(`[VAJRA V4-1c] ${signal}: draining ${n} in-flight build(s), grace ${grace}ms`);
            setTimeout(() => { void flushTelemetry().finally(exitNow); }, grace).unref();
          })
          .catch(() => { void flushTelemetry().finally(exitNow); });
      } catch { process.exit(0); }
      // Absolute backstop: never let shutdown hang past the platform's grace window.
      setTimeout(() => process.exit(0), 9_000).unref();
    };
    process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.once('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (startupError: any) {
    console.error('❌ FATAL: Server failed to start:', startupError);
    process.exit(1);
  }
})();


