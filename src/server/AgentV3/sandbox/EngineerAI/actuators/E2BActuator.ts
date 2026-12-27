import { SANDBOX_BROWSER_ARGS, SANDBOX_PLAYWRIGHT_VERSION, NO_POINTER_LOCK_INIT, noPointerLockInstall } from '../../../sandboxBrowserScript';
import { exclusiveCreateCommand } from '../../../../lib/proceduralObjects/exclusiveCreateCommand';
import { randomUUID } from 'node:crypto';
import { assertNotCanaryWorkspace } from '../../../reliability/canaryIsolation';
import { assertCanaryLegacyAllowed } from '../../../reliability/canarySpendGuard';
import { manifestRangeRepairEnabled, repairUnavailableRanges, manifestRepairNote } from '../../../manifestRangeRepair';
import { missingRanges, latestVersionsCommand, isSafePackageName } from '../../../npmVersionHint';
import { shouldSeedStarter } from './seedStarter';
import { Sandbox, SandboxNotFoundError } from 'e2b';
import { parseNpmAuditSummary } from '../../../npmAuditSummary';
import { shouldRunAuditFix, AUDIT_FIX_COMMAND, AUDIT_FIX_TIMEOUT_MS } from '../../../npmAuditFix';
import { commandFailureResult, commandLogTail } from '../../../../lib/sandboxCommandError';
import type { CommandHandle } from 'e2b';
import { TemplateRegistry } from '../../AppMakerLab/generator/templates/TemplateRegistry';
import { starterFilesToComplete, MAX_FRAGMENT_FILES, isOurStarterFile, starterTemplates } from '../../../starterFragment';
import { applyStrictTrial } from '../../../strictTrial';
import { IEngineerActuator, BackendProvisionResult, EnsureWorkspaceOptions } from './IEngineerActuator';
import { BackendProvisioner } from '../BackendProvisioner';
import { usageTracker } from '../UsageTracker';
import { ensureHostBinding, buildPreKillPortCommand, buildPortWaitCommand, pinDevServerPort, detectDevPort, shouldReprobeBoundPort, shouldSkipDevServerLaunch, devCommandForcesRestart, stripDevServerBackgrounding, dropProbesAfterDevServer, buildDepsStaleCheckCommand, isLongRunningCommand, disableDevServerAutoOpen, redirectDevServerOutput, resolvePmScript, detectDevFramework, isNodeServerCommand, buildHttpLivenessCommand, backgroundedServerSmokeCheckMs, DEV_SERVER_LOG_PATH, devServerWatchdogCommand, isTransientNpmFsFailure, buildStillStartingWaitCommand, shouldWaitOnStartingServer, STILL_STARTING_EXTRA_SECONDS, buildPrebundleStaleCheckCommand, VITE_PREBUNDLE_DIR } from './devServerHost';
import { fullstackDevPort } from '../../../devServerLaunchPlan';
import { buildPortSweepCommand, parsePortSweep, portCandidates, shouldSweep, sweepFoundSummary } from './portSweep';
import { appPortsFrom } from '../../../appPorts';
import type { DevFramework } from './devServerHost';
import { planDevServerRecovery, classifyDevServerFailure, undeclaredDevDependency, devServerHealthLine, devServerRunnerMissing, type DevServerDiagnosis } from './DevServerRecovery';
import { recordDevServerLaunch } from '../../../devServerLaunchLog';
import { dbProvisionScript, parseDbProvision, provisionOutcomeNote, provisionDiagnostics, CANONICAL_DB_URL, type DbProvisionOutcome } from '../../dbProvisionVerify';
import { ensureViteAllowedHosts } from '../../../ViteConfigGuard';
import { toWorkspaceRelPath } from '../../../../lib/workspacePath';
import { isDeadSandboxSignal, isDeadSandboxError, resolveThrownCommandExit, thrownCommandOutput, recordCommandLatency, newSandboxLatencyState } from './sandboxHealth';
import { postgresWatchdogCommand, mergeEnvVar } from '../../../postgresProvision';
import { resolveTemplateId } from './fullstackRouting';
import { sandboxStore, sandboxResumeEnabled } from '../../../SandboxStore';
import { resumeSandboxChoice } from '../../../sandboxResumeChoice';
import { SandboxRecoveryUnavailableError, isSandboxRecoveryUnavailable, rethrowSandboxRecoveryUnavailable } from '../../../SandboxRecoveryError';
import { isE2BConcurrentCapacityError } from '../../../e2bConcurrentCapacity';
import { sandboxLifecycle } from '../../../previewWake';
import { countRunningSandboxes, type LiveSandboxCount } from '../../../liveSandboxCount';
import { reapAfterMs, buildFlagExpiryMs, sandboxesToReap, shouldTouchDurable, PAUSE_FAILURE_WARNING_THRESHOLD } from '../../../sandboxReaper';
import { sandboxLifetimeMs, heartbeatIntervalMs, shouldExtendLifetime, heartbeatTargets, idleLimitFor } from '../../../sandboxLifetime';
import { currentSandboxReason } from '../../../sandboxSessionZone';
import type { SandboxSession } from '../../../sandboxSessions';

/**
 * How often a stream of user-activity pings is written to the durable record.
 *
 * Well inside the 5-minute idle window so a single dropped write cannot let a viewed app be paused,
 * and slow enough that a viewer costs one Firestore write a minute rather than one per ping.
 */
const USER_ACTIVITY_WRITE_MS = 60_000;

// Phase 12E — auto-pause a sandbox after this much inactivity to stop compute
// billing on abandoned sessions. Shorter than the sandbox LIFETIME (sandboxLifetime.ts) so on a
// healthy instance this sweep still fires before E2B's own timer pauses the machine.
//
// The limit itself now lives in sandboxReaper.ts (15 minutes, env-tunable) — it was 45, which meant a
// five-minute build was followed by three quarters of an hour of billed idle VM, usually for someone
// who had already closed the tab.
const IDLE_SWEEP_INTERVAL_MS = 2 * 60 * 1000;

/** How many source files the workspace holds, outside dependencies and VCS — a starter has a handful. */
const REAL_PROJECT_PROBE = "find . -type f \\( -name '*.ts' -o -name '*.tsx' -o -name '*.js' -o -name '*.jsx' -o -name '*.py' \\) -not -path './node_modules/*' -not -path './.git/*' 2>/dev/null | head -200 | wc -l";

/**
 * Bounds on putting a dead workspace's app back into a fresh machine (`_restoreFreshSandbox`).
 *
 * Each one is a CEILING, never a budget to spend: the restore is a Firestore read plus file writes, so
 * the normal case is seconds. They exist so a slow store or a throttled sandbox DELAYS the caller
 * instead of hanging it — `getSandbox` sits on the hot path of every write, command and port sweep, so
 * an unbounded wait here would hang a build, a publish and the preview door together.
 *
 * A breach leaves a PARTIAL restore and returns the sandbox anyway, because a partial app builds far
 * more often than an empty one — and the outcome is recorded, so nothing reports it as a clean setup.
 */
const DURABLE_RESTORE_LOAD_MS = 20_000;
const DURABLE_RESTORE_WRITE_MS = 4 * 60_000;
const DURABLE_RESTORE_ASSET_MS = 90_000;

import {
  BROWSE_PAINT_DEADLINE_MS, BROWSE_PAINT_POLL_MS, BROWSE_MAIN_GRACE_MS, MAIN_REGION_EMPTY_JS, splitPaintMarker,
} from '../../../PreviewVerify';
import { STYLE_EVIDENCE_JS, STYLE_MARKER, splitStyleMarker, type RenderStyleEvidence } from '../../../renderStyle';
import { assertWriteAllowed, runInPass } from '../../../greenFreeze';
import { loadWorkspaceFiles } from '../../../WorkspaceFileStore';
import { isEmptyManifest, pickManifestRestore, EMPTY_MANIFEST_EVIDENCE_COMMAND, emptyManifestNote } from '../../../emptyManifest';
import { writeWorkspaceFiles } from '../../../WorkspaceFiles';
import { restoreWorkspaceAssets } from '../../../WorkspaceAssetStore';
import {
  mergeRestoreSources, restoreFailed, summarizeRestore, type SandboxRestoreOutcome,
} from '../../../sandboxRestore';
import { shellQuote } from '../../../../lib/shellQuote';
import { needsLegacyPeerDeps } from '../../../npmInstallFallback';
import { buildOutputCandidates, configDumpCommand, parseConfigDump } from '../../../builtSiteCheck';
import { injectPreviewBridge, withoutPreviewBridge, PREVIEW_BRIDGE_MARKER } from '../../../previewBridge';
import { browseConsoleCaptureEnabled, CANCELLED_REQUEST_RE } from '../../../renderCheckConsole';
import { gunzipSync } from 'zlib';
import { LIST_PRUNE_DIRS, isListPrunedPath, isPlatformScratchPath } from '../../../../lib/generatedDirs';
import type { ActuatorCommandTiming } from '../../../commandTiming';
import { NPM_INSTALL_LOCK, NPM_INSTALL_LOCK_FRESH, INSTALL_WAIT_SECONDS, PRIME_NODE_MODULES, WARM_NODE_MODULES, STAMP_NODE_MODULES } from '../../../tscCommand';

const WORKSPACE_ROOT = '/home/user/workspace';

/**
 * Sanitize an AI/agent-supplied path so it can never escape WORKSPACE_ROOT. Delegates to the shared
 * normalizer, which ALSO accepts an absolute in-workspace path ("/home/user/workspace/src/App.tsx" →
 * "src/App.tsx"). The old segment-only filter kept the root as literal segments, so the file ops'
 * `${WORKSPACE_ROOT}/${...}` join DOUBLED the root and every such read/write/edit failed with
 * "path does not exist" (build-diagnostics root cause, 2026-07-03).
 */
function safeRelPath(filePath: string): string {
  return toWorkspaceRelPath(filePath, WORKSPACE_ROOT);
}

/** Reject identifiers that are not safe to interpolate into a shell command. */
function assertSafeId(id: string, label: string): string {
  if (!/^[A-Za-z0-9._-]+$/.test(String(id ?? ''))) {
    throw new Error(`Invalid ${label}: ${JSON.stringify(id)}`);
  }
  return id;
}
// Dedicated tools dir outside the user's workspace — persists across workspace resets
const TOOLS_DIR = '/home/user/.e-tools';

/**
 * Where a generated sandbox script MUST live if it `require()`s anything we installed.
 *
 * 🔴 THE BUG THIS EXISTS TO KILL, and it is the reason the platform's own browser had NEVER run.
 *
 * Playwright is installed with `npm install playwright@<SANDBOX_PLAYWRIGHT_VERSION> --prefix ${TOOLS_DIR}`, so it resolves from
 * `${TOOLS_DIR}/node_modules`. **Node resolves `require()` by walking up from the SCRIPT'S OWN
 * DIRECTORY — never from `cwd`.** A script written to `/tmp` therefore searches `/tmp/node_modules`
 * and `/node_modules`, finds no playwright, and exits non-zero. Passing `cwd: TOOLS_DIR` to the
 * command does nothing about it: `cwd` governs relative PATHS, not module resolution.
 *
 * ⚠️ AND THE PREVIOUS FIX IS WHAT INTRODUCED IT — the exact "a fix must never trade one problem for
 * another" case. These bodies used to run as `node -e "…"`, which had a real shell-quoting bug (the
 * URL's own double quotes closed the string). Moving the body into a FILE fixed the quoting — and
 * silently moved the module-resolution root from `cwd` (which `node -e` does use, and which was
 * already TOOLS_DIR) to the file's directory, `/tmp`. One bug traded for another, and the curl
 * fallback hid the new one exactly as it had hidden the old one.
 *
 * Evidence, from build 31dc61fd: `IN_BUILD_GREEN_UNCHECKED` thirteen times across 912 seconds, every
 * one of them "WITHOUT a real browser" — while in the SAME sandbox the agent's own `screenshot` and
 * `browser_action` tools succeeded. Those run `${TOOLS_DIR}/screenshot.js` and
 * `${TOOLS_DIR}/browser-action.js`; the two that failed were the two written to `/tmp`.
 *
 * The unique filename is KEPT — it is why these moved out of a fixed path in the first place: a
 * long-lived sandbox only has to make one fixed name un-writable to break every later run.
 * TOOLS_DIR is guaranteed to exist here, because every caller reaches this only after
 * `_kickoffPlaywright` has resolved true, and that creates it.
 */
function toolsScriptPath(prefix: string): string {
  return `${TOOLS_DIR}/nb_${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}.cjs`;
}

// THE SANDBOX LIFETIME IS NO LONGER AN HOUR. It used to be a one-hour constant here, refreshed on
// every activity — a backstop nobody expected to fire, which is exactly why every deploy-orphaned
// machine billed for the full twenty-minute reaper window (and, before #2782, for the whole hour and
// then died). The lifetime now comes from sandboxLifetime.ts: SHORT (six minutes), extended by every
// operation, every viewer ping, and a timer-driven heartbeat while a build or an operation is in
// flight. When nothing extends it, E2B pauses the machine itself — no matter which instance created
// it, or whether that instance still exists. See that file for why this is the permanent answer to
// the orphan window rather than a shorter one.
const COMMAND_TIMEOUT_MS = 5 * 60 * 1000;
// Hard cap on how long Sandbox.create()/connect() may block. The e2b SDK's timeoutMs
// option is the sandbox LIFETIME, not a connect-request timeout — so without this a
// slow/throttled/misconfigured E2B makes workspace setup HANG with no event emitted
// (the "infinite loading then stop" symptom). On timeout we throw, so the route's
// ensureWorkspace try/catch surfaces an honest "sandbox unavailable" instead of hanging.
// One page of the sandbox list, bounded because it runs inside an admin panel request.
const SANDBOX_LIST_TIMEOUT_MS = 8_000;
const SANDBOX_CREATE_TIMEOUT_MS = Math.max(
  10_000,
  parseInt(process.env.AGENTV3_SANDBOX_CREATE_TIMEOUT_MS || '', 10) || 45_000,
);

/** Reject if `p` does not settle within `ms` — bounds a call that could otherwise hang forever.
 *  Exported for unit testing. */
export function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

// Directories excluded from listFiles — dependency/build/VCS output the agent never edits.
// ONE list for every copy in the repo: see lib/generatedDirs.ts for why it had to stop being ten
// .
const IGNORED_LIST_DIRS: ReadonlySet<string> = new Set(LIST_PRUNE_DIRS);

/** True if a workspace-relative path lives under an ignored dir (any path segment matches).
 *  Exported for unit testing. */
export function isIgnoredListPath(relPath: string): boolean {
  return isListPrunedPath(relPath);
}

/**
 * PRUNE IN THE SANDBOX, NOT ON THE WIRE .
 *
 * `listFiles` used to call `sb.files.list(root, { depth: 10 })` — which enumerates EVERYTHING,
 * `node_modules` included — and only then dropped the ignored dirs with a client-side `.filter`. After
 * an `npm install` that directory holds tens of thousands of entries, so we paid to enumerate and
 * transfer a tree whose every path we were about to throw away.
 *
 * Enumerating installed dependencies can delay the first model call while background installation is running. It is a per-TURN tax on every large app — the File Guardian calls
 * `collectWorkspaceFiles` (→ `listFiles`) before the agent edits anything — not an import-only cost.
 *
 * 🔒 THIS IS THE FOURTH INSTANCE OF ONE BUG CLASS: doing per-file work over a network for files we do
 * not want. The sandbox landing (648s), the Firestore merge, and the serial reads in
 * WorkspaceFiles.ts (790s) were the first three, and each was fixed by moving the work off the wire
 * rather than by making it faster. Same discipline here: `find` prunes the directories INSIDE the
 * sandbox, so ~170 relevant paths cross the network instead of ~100,000.
 *
 * The prune list is derived from IGNORED_LIST_DIRS — the same single source of truth the client-side
 * filter uses — so the two can never drift. Pure command builder.
 */
export function buildListFilesCommand(root: string, maxDepth = 10): string {
  const names = [...IGNORED_LIST_DIRS].map((d) => `-name '${d}'`).join(' -o ');
  return `find '${root}' -maxdepth ${maxDepth} \\( ${names} \\) -prune -o -type f -print 2>/dev/null`;
}

/**
 * Parse `find` output into workspace-relative paths. Tolerant by design: a blank line, a stray `./`
 * prefix, or a path outside the root is dropped rather than trusted, because this feeds the file map
 * the agent edits. Pure.
 */
export function parseListFilesOutput(stdout: string, root: string): string[] {
  const prefix = root.endsWith('/') ? root : `${root}/`;
  const out: string[] = [];
  for (const raw of String(stdout || '').split('\n')) {
    const line = raw.trim();
    if (!line || !line.startsWith(prefix)) continue;
    const rel = line.slice(prefix.length).replace(/^\.\//, '');
    if (rel) out.push(rel);
  }
  return out;
}

/**
 * A3 (v5.0 redesign — E2B reliability) — resolve the custom E2B image the sandbox should launch from.
 *
 * Root cause the audit found: every sandbox was created from E2B's DEFAULT base image because the
 * committed custom template (`navbharat-builder`, pinned modern Node — see infra/e2b/) was NEVER
 * wired into Sandbox.create(). This is the #1 reason v5.0 builds felt unreliable (wrong runtime).
 *
 * When `E2B_TEMPLATE_ID` is set, that id is passed as SandboxOpts.template so Sandbox.create() launches
 * the pinned image; when unset it returns undefined → no `template` field → E2B's default base, i.e. the
 * EXACT current behavior. So this is a safe, env-gated no-op until the admin publishes the template and
 * sets the env var (see infra/e2b/README.md). Pure + exported → unit-testable.
 */
export function resolveE2bTemplate(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const t = env.E2B_TEMPLATE_ID?.trim();
  return t ? t : undefined;
}

const CDP_PORT = 9222;
const CONSOLE_LOG = `${TOOLS_DIR}/console.log`;

/**
 * WAIT FOR THE APP TO PAINT, NOT FOR A CLOCK — the in-sandbox snippet, shared by every capture path.
 *
 * ROOT CAUSE : all three capture paths waited a FIXED number of
 * milliseconds and then looked. A fixed sleep has exactly one failure mode — an app slower than the
 * guess is captured mid-load. The screenshot then shows a spinner or a blank page, the DOM scan finds
 * no elements, the preview verdict reads an empty `<div id="root">` and declares the app crashed, and
 * a repair pass edits code that was never broken. The repair restarts the dev server, the preview
 * really does go down, and the next capture can be early again. That loop turned a 7-minute app into a
 * 34-minute build.
 *
 * Polling ends the moment content appears, so a fast app is captured SOONER than the old fixed sleep
 * while a slow one stops being libelled. Written ONCE and shared, because three copies of a timing
 * rule is three chances for one of them to keep the old bug (the safeRelPath lesson).
 *
 * `networkidle` is not an option and never was: a Vite/CRA dev server's HMR socket never goes idle.
 */
//
// 🆕 THE FRAME IS NOT THE PAGE . A nav bar paints first; a page that returns `null` while its
// data loads leaves `<main>` empty for a moment. Stopping at the first content photographed that moment,
// and a check that reads an empty main as "only the frame rendered" would then accuse a working app. So
// after the first paint, an EMPTY main region gets up to BROWSE_MAIN_GRACE_MS more to fill — inside the
// SAME paint deadline (`i+g`), so no capture can take longer than it already could and every script's
// timeout still holds. A page whose main is already filled pays nothing.
const paintWaitJs = (page: string): string => `
  var painted=0;
  for(var i=0;i<${Math.ceil(BROWSE_PAINT_DEADLINE_MS / BROWSE_PAINT_POLL_MS)};i++){
    var n=await ${page}.evaluate(function(){
      var r=document.getElementById('root')||document.getElementById('app')||document.body;
      if(!r) return 0;
      return (r.children?r.children.length:0)+((r.innerText||'').trim().length);
    }).catch(function(){return 0;});
    if(n>0){painted=1;break;}
    await ${page}.waitForTimeout(${BROWSE_PAINT_POLL_MS});
  }
  if(painted){
    for(var g=0;g<${Math.ceil(BROWSE_MAIN_GRACE_MS / BROWSE_PAINT_POLL_MS)}&&i+g<${Math.ceil(BROWSE_PAINT_DEADLINE_MS / BROWSE_PAINT_POLL_MS)};g++){
      var frameOnly=await ${page}.evaluate(${MAIN_REGION_EMPTY_JS}).catch(function(){return false;});
      if(!frameOnly) break;
      await ${page}.waitForTimeout(${BROWSE_PAINT_POLL_MS});
    }
    await ${page}.waitForTimeout(250);
  }
`;



// Long-lived browser the agent drives across multiple interaction steps.
// Launched once in the background; exposes a CDP port that action scripts
// connect to. The DOM/cookies/current-URL persist between actions.
// It also attaches console/pageerror/requestfailed/response listeners to every
// page (existing and future) and appends runtime errors to CONSOLE_LOG as NDJSON —
// this is how the agent SEES runtime errors, not just compile/build errors.
// The 'response' listener captures HTTP 5xx SERVER errors: a fetch/XHR that
// COMPLETES with a 500 does NOT fire 'requestfailed' (that is transport-only), so
// a broken API call is otherwise invisible to the auto-fix loop unless the app
// happens to console.error it. Only 5xx is captured — 4xx (401/403/404) is left
// out on purpose (auth/probing is routinely intentional and would be noise).

/**
 * THE PUBLISH PATH IS THE THIRD DOOR .
 *
 * `injectPreviewBridge` writes NavBharatAI's console mirror into the SANDBOX's `index.html` so the live
 * preview can report runtime errors. Vite then copies that same document into `dist/`, and `dist/` is
 * exactly what this class hands to a publish, to the bucket mirror and to the GitHub push. The comment
 * at the injection site asserted the opposite in writing — "a download, a publish and the user's own
 * code never see it" — which is why the gap survived: the claim read like a guarantee.
 *
 * 🔒 `withoutPreviewBridge` REMAINS THE ONLY AUTHORITY on what gets stripped. This wrapper exists only
 * to keep BYTES out of it: `dist/` is mostly images, fonts and hashed JS, and decoding every asset to a
 * string to ask a question about HTML would be both wasteful and a way to corrupt a binary. The marker
 * test runs on the raw buffer, so a non-HTML file is returned as the very same Buffer object.
 *
 * ⚠️ The sandbox's own `index.html` is deliberately NOT touched — it is the document the running dev
 * server serves, and stripping it would turn the live console off, which is the thing the bridge is for.
 *
 * ⚠️ And this is NOT done in `collectWorkspaceFiles` or in the actuator factory, both of which look like
 * tidier homes and are traps. `StaticPreview.ts` injects no bridge at all, so stripping at the workspace
 * level would leave every plain HTML/CSS/JS app with a console drawer that is permanently empty and says
 * the app has printed nothing — a false statement to the user, worse than the leak. And a delegating
 * wrapper in `buildActuator()` would silently drop `sandboxHeldSeconds`, which the billing path
 * duck-types off the actuator — sandbox cost would quietly become ₹0.
 */
export function stripBridgeFromBuiltFile(relPath: string, bytes: Buffer): Buffer {
  // Cheap byte test first: no marker, nothing to do, and the original Buffer is returned untouched.
  if (!bytes.includes(PREVIEW_BRIDGE_MARKER)) return bytes;
  const text = bytes.toString('utf8');
  const stripped = withoutPreviewBridge(relPath, text);
  return stripped === text ? bytes : Buffer.from(stripped, 'utf8');
}

/**
 * 🔴 THE CONSOLE LISTENER LIVED ON ONE BROWSER LANE OF THREE .
 *
 * `CONSOLE_LOG` is the ONLY thing `getConsoleErrors` reads, and until now the only script that ever
 * wrote to it was the agent-driven CDP daemon below — which starts solely when the MODEL calls the
 * `browser_action` tool. An ordinary build never does. Meanwhile the PLATFORM opens a real browser on
 * essentially every build (`browseUrl`: the render proof, the verify loop, GreenGuard, verifyAfterFix)
 * and attached no listener at all, so every one of those navigations threw the console away.
 *
 * MEASURED, not read: the generated `browseUrl` script contained no `page.on('console')`, no
 * `pageerror`, and no write to this file — and the documented second source of truth
 * (`runtimeRecordFromPageChecks`, 2026-08-19) can answer only when `extractPageRoutes` finds a
 * non-home route, which is true for **0 of this repo's 40 golden scaffolds**. So all three lanes were
 * shut at once and `RUNTIME_UNCHECKED` was the structural outcome of an ordinary build, not a fault.
 *
 * 🔒 ONE DEFINITION, EVERY LANE THAT CAN CARRY IT. The listeners are extracted here rather than copied
 * into `browseUrl`, because a second copy is exactly the drifted-copy class this repo has already paid
 * for four times (`safeRelPath` ×4, `tagsOnLine` ×2, the HTML boot guard ×2, `PLAYWRIGHT_BROWSERS_PATH`).
 *
 * ⚠️ IT WRITES TO A FILE AND NEVER TO STDOUT. `browseUrl` parses its script's stdout for the paint
 * marker and the page HTML, so a single stray `console.log` here would corrupt the DOM every caller
 * reads. `rec` is append-only for the same reason the daemon's is: two lanes share one log.
 */
const CONSOLE_RECORDER_JS = `
const __nbaiFs=require('fs');
const __nbaiLog=${JSON.stringify(CONSOLE_LOG)};
function rec(kind,text,stack){ try{ __nbaiFs.appendFileSync(__nbaiLog, JSON.stringify({t:Date.now(),kind,text:String(text).slice(0,500),stack:stack?String(stack).slice(0,1200):undefined})+'\\n'); }catch(e){} }
// A CLEAN APP AND A BROWSER THAT NEVER RAN MUST NOT LOOK THE SAME .
// \`rec\` only fires ON AN ERROR, so without this the log is absent for a perfectly clean app too and
// getConsoleErrors reads that absence as \`captured:false\` — "we never looked". Append, never
// truncate: a second lane must not erase what the first one recorded.
// 🕒 IT IS STAMPED (Q-2303). An empty append proved only that SOME session once existed, so a log left by an
// earlier turn made a window in which no browser looked read as "read and clean". The stamp says WHEN.
function recSessionExisted(){ try{ __nbaiFs.appendFileSync(__nbaiLog, JSON.stringify({t:Date.now(),kind:'session'})+'\\n'); }catch(e){} }
`.trim();

/** The four listeners, applied to one page. Shared so the daemon and `browseUrl` can never drift. */
const attachConsoleJs = (page: string): string => `
  ${page}.on('console',m=>{ if(m.type()==='error') rec('console',m.text()); });
  ${page}.on('pageerror',e=>rec('pageerror',e&&e.message||e,e&&e.stack));
  ${page}.on('requestfailed',r=>{ const f=r.failure(); const why=(f&&f.errorText)||'failed'; if(/${CANCELLED_REQUEST_RE.source}/.test(why)) return; rec('requestfailed',r.url()+' — '+why); });
  ${page}.on('response',res=>{ try{ const s=res.status(); if(s>=500) rec('httperror','HTTP '+s+' from '+res.url()); }catch(e){} });
`;

// 🎧 The fallback lane LISTENS too (Q-2303): it opened the app with no listener, so whatever the page threw while
// the builder looked at it was lost, and a later console read could only say "clean". Shared recorder.
export const SCREENSHOT_SCRIPT = `
const {chromium}=require('playwright');
${CONSOLE_RECORDER_JS}
(async()=>{
  const b=await chromium.launch({args:[...${JSON.stringify(SANDBOX_BROWSER_ARGS)},'--disable-setuid-sandbox']});
  const p=await b.newPage();
  ${noPointerLockInstall('p')}
${attachConsoleJs('p').trimEnd()}
  const vw=parseInt(process.argv[3],10)||1280;
  const vh=parseInt(process.argv[4],10)||720;
  await p.setViewportSize({width:vw,height:vh});
  const url=process.argv[2]||'about:blank';
  await p.goto(url,{waitUntil:'domcontentloaded',timeout:15000}).catch(()=>{});
${paintWaitJs('p')}
  if(painted) recSessionExisted();
  const buf=await p.screenshot({type:'png',fullPage:false});
  require('fs').writeFileSync('${TOOLS_DIR}/last-shot.png', buf);
  process.stdout.write('OK');
  await b.close();
})().catch(e=>{process.stderr.write(String(e));process.exit(1)});
`.trim();

/** BR1956: inspection must observe the same page the action tools drove, not a fresh home screen.
 * Canonical URL comparison also prevents a trailing slash from resetting an in-memory SPA. */
export function persistentBrowserPageJs(target = "''", width = '1280', height = '720'): string {
  return `
  const browser=await chromium.connectOverCDP('http://localhost:${CDP_PORT}');
  const ctx=browser.contexts()[0]||await browser.newContext({viewport:{width:${width},height:${height}}});
  // No pointer lock under automation (Q-3380): the actions click the app, and a game that locks the pointer floods this
  // headless browser with synthetic input. The shared stub — for documents this connection opens, and the open one now.
  ${noPointerLockInstall('ctx')}
  let page=ctx.pages()[0]||await ctx.newPage();
  await page.evaluate(${NO_POINTER_LOCK_INIT}).catch(()=>{});
  await page.setViewportSize({width:${width},height:${height}}).catch(()=>{});
  const requested=${target};
  const canonical=(u)=>{try{return new URL(u).href;}catch{return u;}};
  if(requested && canonical(page.url())!==canonical(requested)){
    await page.goto(requested,{waitUntil:'domcontentloaded',timeout:15000});
  }
`;
}

// Screenshot via the SAME persistent CDP browser the agent drives (Phase 3),
// so a screenshot taken after a browser_action flow (login, navigation) reflects
// the real session/cookies/current-page — not a clean fresh browser. If a target
// URL is given and differs from the current page, navigate there first; otherwise
// just capture the live page. Exits WITHOUT closing the browser (state persists).
export const SCREENSHOT_CDP_SCRIPT = `
const {chromium}=require('playwright');
(async()=>{
  const target=process.argv[2]||'';
  const vw=parseInt(process.argv[3],10)||1280;
  const vh=parseInt(process.argv[4],10)||720;
${persistentBrowserPageJs('target', 'vw', 'vh')}
${paintWaitJs('page')}
  // The daemon's listeners record this page's errors; this stamps that a browser LOOKED at it now (Q-2303).
  if(painted){ try{ require('fs').appendFileSync(${JSON.stringify(CONSOLE_LOG)}, JSON.stringify({t:Date.now(),kind:'session'})+'\\n'); }catch(e){} }
  const buf=await page.screenshot({type:'png',fullPage:false});
  require('fs').writeFileSync('${TOOLS_DIR}/last-shot.png', buf);
  process.stdout.write('OK');
  process.exit(0);
})().catch(e=>{process.stderr.write(String(e&&e.message||e));process.exit(1);});
`.trim();

/**
 * The script `browseUrl` runs in the sandbox: open the app in a real browser, wait for it to PAINT,
 * record anything its console says, and print the paint marker plus the rendered DOM.
 *
 * EXPORTED AND PURE so it can be PARSED by a test. This function's two predecessors both shipped
 * broken — a shell-quoting bug that made `node` receive a fragment, and a path bug that put the file
 * where `require('playwright')` could not resolve — and BOTH were invisible for weeks because the
 * caller falls back to curl on any failure. A generated script is code; code that nothing ever parses
 * is code that is presumed to work. `node --check` on this exact string is the cheapest proof there is.
 *
 * ⚠️ Everything it prints to STDOUT is parsed by the caller (`splitPaintMarker`). The recorder writes
 * to a FILE precisely so it can never appear here.
 */
export function browsePageScript(url: string, opts?: { recordConsole?: boolean }): string {
  // Default ON: the measurement was missing, which is the whole finding. `recordConsole: false`
  // emits the pre-2026-09-21 script byte for byte, so the kill switch is a real revert and not a
  // different code path that merely looks quiet.
  // (The one line both modes share that the 2026-09-21 script lacked is the pointer-lock stub every page this
  // file opens carries — Q-3380, sandboxBrowserScript.ts. It is not console capture, so the switch leaves it.)
  const record = opts?.recordConsole !== false;
  return `
const {chromium}=require('playwright');
${record ? CONSOLE_RECORDER_JS : ''}
(async()=>{
  const b=await chromium.launch({args:[...${JSON.stringify(SANDBOX_BROWSER_ARGS)},'--disable-setuid-sandbox']});
  const p=await b.newPage();
  ${noPointerLockInstall('p')}
${record ? attachConsoleJs('p').trimEnd() : ''}
  await p.goto(${JSON.stringify(url)},{waitUntil:'domcontentloaded',timeout:15000}).catch(()=>{});
${paintWaitJs('p')}
${record ? '  if(painted) recSessionExisted();' : ''}
  // DID ANY OF THE APP'S OWN STYLING REACH THE PAGE? (renderStyle.ts). Measured only
  // on a painted page, printed BEFORE the paint marker so splitPaintMarker's html slice never sees it.
  if(painted){var styleEv=await p.evaluate(${STYLE_EVIDENCE_JS}).catch(function(){return null;});if(styleEv)console.log(${JSON.stringify(STYLE_MARKER)}+JSON.stringify(styleEv));}
  console.log('NBAI_PAINTED:'+painted);
${dropBridgeJs('p')}
  console.log((await p.content()).slice(0,30000));
  await b.close();
})().catch(e=>{process.stderr.write(e.message);process.exit(1)});
`;
}

/**
 * 🔴 OUR OWN SCRIPT ATE THE APP'S DOM (build 15151196, 2026-09-27). The captured page is cut at 30,000
 * characters, and the preview bridge we inject into the head is ~18 KB of it — before Vite's dev CSS.
 * The memory-match game's capture came back `html=30001B inputs=0 buttons=0` for an app with 17
 * buttons: the body never made it into the budget, so the feature probe, and every other reader of
 * this DOM, judged a page that was mostly our debugging code. The bridge has already run by now, so
 * removing its node changes nothing on the page — only what we read back. Matched by the bridge's own
 * marker, never by position.
 */
//
// ⚖️ AND VITE'S DEV CSS, ONLY WHEN THE PAGE WOULD NOT FIT . In dev, Vite
// inlines every stylesheet as `<style data-vite-dev-id>` — ~10 KB on that app, more on a CSS-heavy
// one — ahead of the body. Every reader that looks at this DOM strips `<style>` anyway (PreviewVerify,
// FeaturePresence), so its text buys nothing and costs the body. It is emptied ONLY when the page is
// over the budget; a page that fits is read byte for byte as before. The tag stays, with a note.
const dropBridgeJs = (page: string): string =>
  `  await ${page}.evaluate(m=>{for(const s of Array.from(document.querySelectorAll('script')))if((s.textContent||'').includes(m))s.remove();`
  + `if(document.documentElement.outerHTML.length>30000)for(const st of Array.from(document.querySelectorAll('style[data-vite-dev-id]'))){const n=(st.textContent||'').length;st.textContent='/* '+n+' bytes of dev CSS omitted from this capture */';}`
  + `},${JSON.stringify(PREVIEW_BRIDGE_MARKER)}).catch(()=>{});`;

/**
 * `AGENTV3_BROWSE_CONSOLE=off` — the no-deploy revert for the lane-C recorder.
 *
 * ⚠️ IT IS NOT MERELY A REPORTING SWITCH, which is why it exists at all. With the console captured,
 * `getConsoleErrors` starts returning `captured:true` on builds where it always returned false — so
 * a build carrying a REAL runtime error now reaches the auto-fix loop (`AGENTV3_AUTOFIX`, on) and
 * spends a repair pass it previously could not. That is the feature working, and on the Weak tier
 * NavBharatAI pays for it, so the operator gets one value to turn it off with.
 */
// The switch itself lives in renderCheckConsole.ts, beside the render-check window that depends on it,
// so the recorder and the window read ONE value. Re-exported here for every existing caller.
export { browseConsoleCaptureEnabled };

export const BROWSER_DAEMON_SCRIPT = `
const {chromium}=require('playwright');
${CONSOLE_RECORDER_JS}
(async()=>{
  const browser=await chromium.launch({headless:true,args:[...${JSON.stringify(SANDBOX_BROWSER_ARGS)},'--disable-setuid-sandbox','--remote-debugging-port=${CDP_PORT}']});
  // The browser really launched, so the session is real — see recSessionExisted above.
  recSessionExisted();
  const seen=new WeakSet();
  function attach(page){
    if(seen.has(page))return; seen.add(page);
${attachConsoleJs('page').trimEnd()}
  }
  // A new page is listened to the moment it opens (Q-2303): the 1-second poll alone missed what a page threw
  // while it loaded — the errors that break an app. The poll stays as the net for a context it has not seen.
  const seenCtx=new WeakSet();
  setInterval(()=>{ try{ for(const ctx of browser.contexts()){ if(!seenCtx.has(ctx)){ seenCtx.add(ctx); ctx.on('page',attach); } for(const p of ctx.pages()){ attach(p); } } }catch(e){} }, 1000);
  setInterval(()=>{}, 1<<30);
})().catch(e=>{ process.stderr.write(String(e)); process.exit(1); });
`.trim();

/**
 * Before a browser daemon is started: reuse one that already answers on the CDP port, otherwise kill every stale
 * daemon and every Chromium still holding that port (failedbr #2495/#2496 — a second daemon cannot bind the port, never
 * answers and never exits, so each relaunch leaked a whole browser). Prints exactly one marker line. PURE.
 */
export function browserDaemonPrecheckCommand(): string {
  return `if curl -s --max-time 3 http://localhost:${CDP_PORT}/json/version | grep -q webSocketDebuggerUrl; then echo NBAI_DAEMON_ALIVE; `
    // The bracket in each pattern keeps pkill -f from matching THIS shell's own command line (which contains the text).
    + `else pkill -f '${TOOLS_DIR}/daemon[.]js' ; pkill -f -- '--remote-debugging-port=[${String(CDP_PORT)[0]}]${String(CDP_PORT).slice(1)}' ; echo NBAI_DAEMON_START; fi`;
}

/** Did the precheck find a daemon that answers? Only an explicit marker counts. PURE. */
export function browserDaemonAlive(stdout: string | null | undefined): boolean {
  return /^NBAI_DAEMON_ALIVE$/m.test(String(stdout ?? ''));
}

// Connects to the persistent browser via CDP, performs ONE action, screenshots,
// then exits WITHOUT closing the browser (so state survives for the next action).
// Also emits cursorX/cursorY: the pixel coordinates of the element interacted with
// (bounding-box center for click/type; sensible defaults for other actions).
// The frontend uses these to render an animated cursor overlay on the screenshot.
export const BROWSER_ACTION_SCRIPT = `
const {chromium}=require('playwright');
(async()=>{
  const a=JSON.parse(process.argv[2]||'{}');
${persistentBrowserPageJs()}
  let result='';
  let reopened='';
  let cursorX=640,cursorY=360;
  async function elCenter(sel){
    try{const el=await page.$(sel);if(el){const b=await el.boundingBox();if(b){return{x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};}}return null;}catch(e){return null;}
  }
  try{
    // failedbr #2498: the shared browser can come back blank between calls (a relaunched daemon starts on about:blank).
    // Reopen the page this build was last looking at — or the URL this call names — instead of failing the action.
    if(a.action!=='navigate' && page.url()==='about:blank'){
      const reopen=a.url||a.reopenUrl||'';
      if(!reopen) throw new Error('No app page is open in the shared browser. Navigate to the preview first; no interaction was performed.');
      await page.goto(reopen,{waitUntil:'domcontentloaded',timeout:15000});
      await page.waitForTimeout(1200);
      reopened='The shared browser had no page open, so it reopened '+reopen+' first (the page started fresh). ';
    }
    if(a.action==='navigate'){await page.goto(a.url,{waitUntil:'networkidle',timeout:20000});result='Navigated to '+a.url;}
    else if(a.action==='click_xy'){cursorX=a.x;cursorY=a.y;await page.mouse.click(a.x,a.y);await page.waitForLoadState('networkidle',{timeout:8000}).catch(()=>{});result='Clicked ('+a.x+','+a.y+')';}
    else if(a.action==='type_text'){await page.keyboard.type(a.text||'');result='Typed text';}
    else if(['click','type','hover','double_click','select_option'].indexOf(a.action)>=0){
      // Q-3805: a missing selector used to wait out the 8 s timeout. If nothing matches, say so at once.
      let missing=false;
      try{missing=(await page.$$(a.selector)).length===0;}catch(_e){missing=false;}
      if(missing) throw new Error('No element on this page matches '+JSON.stringify(a.selector)+' (0 matches), so the same selector will only wait again. Look at the page first (screenshot or page text) and use a selector that exists.');
      const c=await elCenter(a.selector);if(c){cursorX=c.x;cursorY=c.y;}
      if(a.action==='click'){await page.click(a.selector,{timeout:8000});result='Clicked '+a.selector;}
      else if(a.action==='type'){await page.fill(a.selector,a.text||'',{timeout:8000});result='Typed into '+a.selector;}
      else if(a.action==='hover'){await page.hover(a.selector,{timeout:8000});result='Hovered '+a.selector;}
      else if(a.action==='double_click'){await page.dblclick(a.selector,{timeout:8000});result='Double-clicked '+a.selector;}
      else{await page.selectOption(a.selector,a.text||'',{timeout:8000});result='Selected "'+(a.text||'')+'" in '+a.selector;}
    }
    else if(a.action==='scroll'){cursorX=640;cursorY=a.direction==='up'?200:520;await page.evaluate(d=>window.scrollBy(0,d==='up'?-700:700),a.direction||'down');result='Scrolled '+(a.direction||'down');}
    else if(a.action==='press'){await page.keyboard.press(a.text||'Enter');result='Pressed '+(a.text||'Enter');}
    else if(a.action==='wait'){await page.waitForTimeout(2500);result='Waited';}
    else{result='Unknown browser action: '+a.action;}
    await page.waitForTimeout(600);
  }catch(e){
    result='ERROR: '+String(e&&e.message||e);
    // failedbr #2623 (Q-3805): a click on '.ig-back' waited out its 8 s timeout, and the builder sent the SAME click again
    // and waited another 8 s, because the timeout error did not say the selector matched NOTHING. Say so, once, on failure.
    if(a.selector&&['click','type','hover','double_click','select_option'].indexOf(a.action)>=0 && result.indexOf('(0 matches)')<0){
      try{const n=(await page.$$(a.selector)).length;if(n===0)result+=' | No element on this page matches '+JSON.stringify(a.selector)+' (0 matches), so the same selector will only wait again. Look at the page first (screenshot or page text) and use a selector that exists.';}catch(_e){}
    }
  }
  if(reopened)result=result.startsWith('ERROR: ')?'ERROR: '+reopened+result.slice(7):reopened+result;
  const url=page.url();
  const buf=await page.screenshot({type:'png'});
  // Write the PNG to a FILE instead of embedding its base64 in stdout. The sandbox caps commands.run
  // stdout at 64KB (65536 bytes); a base64 screenshot blows past that, which truncated the JSON
  // mid-string and broke JSON.parse with "Unterminated string in JSON at position 65536" on EVERY
  // interaction (BENCHMARK #2/#3 + the restart-button fix, 2026-08-12) — so the model could never
  // verify a click and fell back to claiming PASS it had not confirmed. The TS side reads the bytes.
  require('fs').writeFileSync('${TOOLS_DIR}/last-action.png', buf);
  // Metadata also belongs in a file: verbose browser errors can exceed the stdout limit.
  // Bound the payload so transport truncation cannot masquerade as an action failure.
  //
  // Capped as well as re-routed: an error message longer than this is useless to a model, and a cap
  // means a future channel with its own limit cannot resurrect the same bug.
  var meta=JSON.stringify({result:String(result).slice(0,4000),url,cursorX,cursorY});
  try{require('fs').writeFileSync('${TOOLS_DIR}/last-action.json', meta);}catch(_e){}
  // The daemon's listeners heard whatever this action made the page throw; this stamps that a browser was on
  // the app now (Q-2303), so a console read after the action counts it as a look.
  if(url!=='about:blank')try{require('fs').appendFileSync(${JSON.stringify(CONSOLE_LOG)}, JSON.stringify({t:Date.now(),kind:'session'})+'\\n');}catch(_e){}
  // stdout is KEPT as a fallback: a sandbox that is already warm still holds the OLD script on disk,
  // and the TS side prefers the file only when it can read one. Small now, because of the cap.
  process.stdout.write(meta);
  process.exit(0);
})().catch(e=>{process.stderr.write(String(e&&e.message||e));process.exit(1);});
`.trim();

/**
 * The JSON handed to BROWSER_ACTION_SCRIPT. `reopenUrl` is the page this build last opened in the shared browser, used
 * only when the browser is found blank (failedbr #2498); a `navigate` never needs it. PURE.
 */
export function browserActionPayload(action: string, args: Record<string, unknown>, reopenUrl?: string): string {
  return JSON.stringify({ action, ...args, ...(action !== 'navigate' && reopenUrl ? { reopenUrl } : {}) });
}

/** The exact bounded element scan, using the action browser's live state (BR1956). */
export function uiScanScript(url: string): string {
  return `
const {chromium}=require('playwright');
(async()=>{
${persistentBrowserPageJs(JSON.stringify(url), '1280', '800')}
  const p=page;
${paintWaitJs('p')}
  const out=await p.evaluate(()=>{
    var res=[];
    var all=document.querySelectorAll('body *');
    for(var i=0;i<all.length && res.length<600;i++){
      var e=all[i];
      var r=e.getBoundingClientRect();
      if(r.width<=0||r.height<=0) continue;              // invisible: no box
      var cs=getComputedStyle(e);
      if(cs.visibility==='hidden'||cs.display==='none'||Number(cs.opacity)===0) continue;
      var host=e.closest?e.closest('[data-nbai-src]'):null;
      var own=e.children.length===0?(e.textContent||'').trim():'';
      // A form control has no text of its own: its NAME is its label (build b4745cb1 — the finder returned
      // the label and the .field wrapper, never the <input id="desc"> itself).
      var tg=e.tagName;
      var isCtl=tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT';
      var isNamed=isCtl||tg==='BUTTON'||tg==='A'||e.getAttribute('role')==='button';
      var lab='';
      if(isNamed){try{lab=((e.labels&&e.labels[0]&&e.labels[0].textContent)||e.getAttribute('aria-label')||e.getAttribute('placeholder')||e.getAttribute('name')||e.getAttribute('title')||'').trim();}catch(x){lab='';}}
      var nm=isCtl?e.getAttribute('name'):null;
      res.push({
        tag:e.tagName.toLowerCase(),
        role:e.getAttribute('role')||undefined,
        className:typeof e.className==='string'?e.className.slice(0,240):'',
        id:e.id||undefined,
        text:(own||(isNamed?e.innerText:''))?String(own||(isNamed?e.innerText:'')).trim().slice(0,120):undefined,
        label:lab?lab.slice(0,120):undefined,
        inputType:isCtl?(e.getAttribute('type')||tg.toLowerCase()):undefined,
        selector:(e.id?('#'+e.id):(nm?(tg.toLowerCase()+'[name="'+nm.replace(/"/g,'')+'"]'):'')||(e.tagName.toLowerCase()+(typeof e.className==='string'&&e.className.trim()?('.'+e.className.trim().split(/\\\\s+/).slice(0,3).join('.')):''))).slice(0,160),
        source:host?(host.getAttribute('data-nbai-src')||undefined):undefined,
        rect:{x:r.x,y:r.y,w:r.width,h:r.height},
        bg:cs.backgroundColor,
        color:cs.color,
        borderRadius:cs.borderRadius,
        src:e.tagName==='IMG'?(e.getAttribute('src')||undefined):undefined
      });
    }
    return res;
  }).catch(function(){return [];});
  // A FILE, for the third time in this file and the same reason: stdout is capped at 64KB, and this
  // payload GROWS WITH THE PAGE — every element carries a selector, text, a rect and four computed
  // styles. So the richer the app, the more certainly the scan was truncated, and the caller's
  // try/catch turned that into "no elements found". The engine went blind on exactly the pages it
  // most needed to see, and said nothing, because an empty scan looks like a simple page.
  try{require('fs').writeFileSync('${TOOLS_DIR}/last-scan.json', JSON.stringify(out));}catch(_e){}
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
})().catch(e=>{process.stderr.write(String(e&&e.message||e));process.exit(1)});
`;
}

/**
 * Read a browser action's metadata, and NEVER throw a raw parser error at the model.
 *
 * Metadata may exceed the stdout limit even when the browser action succeeds.
 * Read bounded metadata from its file and distinguish parsing failures from action failures.
 *
 * That distinction is the whole point of this function: a parse failure means WE could not read the
 * answer, not that the action failed. Reported as such, in a sentence a model can act on. PURE.
 */
export function parseActionMeta(raw: string): { result: string; url?: string; cursorX?: number; cursorY?: number } {
  const text = String(raw ?? '').trim();
  if (!text) return { result: 'ERROR: the browser action returned nothing to read.' };
  try {
    const o = JSON.parse(text) as { result?: unknown; url?: unknown; cursorX?: unknown; cursorY?: unknown };
    return {
      result: typeof o?.result === 'string' ? o.result : '',
      url: typeof o?.url === 'string' ? o.url : undefined,
      cursorX: typeof o?.cursorX === 'number' ? o.cursorX : undefined,
      cursorY: typeof o?.cursorY === 'number' ? o.cursorY : undefined,
    };
  } catch {
    // Says which side failed, and what it means. A model reading "the browser is broken" would go and
    // rebuild working code; reading this, it retries or moves on.
    return {
      result:
        'ERROR: the browser action ran, but its report was too large to read back in one piece, so the '
        + 'outcome is unknown. The page itself was not necessarily affected — try a narrower action.',
    };
  }
}

/** Wrap a string as a single shell argument (safe for arbitrary JSON payloads). */

/**
 * Run a browser action, retrying exactly ONCE after relaunching the CDP daemon if the first attempt
 * fails (BENCHMARK #2, 2026-08-12 — browser_action failed twice with a bare "exit status 1" because the
 * daemon was not reachable and the failure was never retried, so the model reported interactive features
 * PASS it had never driven). Pure control-flow: both effects are injected, so the retry behaviour is
 * unit-testable without a live sandbox. `relaunch` drops the cached (dead) daemon so the second `attempt`
 * re-ensures a fresh one; a second failure is thrown honestly rather than swallowed.
 */
export async function withDaemonRetry<T>(attempt: () => Promise<T>, relaunch: () => void): Promise<T> {
  try {
    return await attempt();
  } catch {
    relaunch();
    return await attempt();
  }
}

/** Guess the dev-server port from the launch command for health-check polling. */
function extractDevPort(command: string): number {
  // Explicit --port / PORT= always wins
  const flag = command.match(/--port[=\s]+(\d+)/i);
  if (flag) return parseInt(flag[1], 10);
  const env = command.match(/\bPORT=(\d+)/);
  if (env) return parseInt(env[1], 10);
  // Spring Boot / Go used to fall through to Vite's 5173 (autopsy BR1987).
  const named = fullstackDevPort(command);
  if (named) return named;
  // Python-style port argument (uvicorn main:app --port 8000 / runserver 0.0.0.0:8000)
  const pyPort = command.match(/\bport\s+(\d+)|\d+\.?\d*\.\d+\.?\d*:(\d+)/i);
  if (pyPort) return parseInt(pyPort[1] ?? pyPort[2], 10);
  // Framework-specific defaults
  if (/\bng\s+serve\b/.test(command)) return 4200;           // Angular
  if (/\bastro\b/.test(command)) return 4321;               // Astro
  if (/\bnext\b/.test(command) || /react-scripts/.test(command)) return 3000; // Next.js / CRA
  if (/\bnuxt\b/.test(command)) return 3000;               // Nuxt
  if (/\buvicorn\b|\bgunicorn\b|\bflask\b|\bdjango\b|\bmanage\.py\b/.test(command)) return 8000; // Python
  if (/\bflask\s+run\b/.test(command)) return 5000;         // Flask default
  if (/\bnestjs\b|\bnest\b/.test(command)) return 3000;     // NestJS
  if (/\bexpress\b/.test(command)) return 3000;             // Express
  if (/\bfastify\b/.test(command)) return 3000;             // Fastify
  if (/\bserve\b/.test(command) && !/npm/.test(command)) return 3000; // http-server/serve
  // A direct Node server launcher (`tsx server/index.ts`, `node dist/server.js`, `nodemon app.js`) carries
  // no framework keyword, so it used to fall through to Vite's 5173 while the Express/Fastify server bound
  // a Node port rather than the framework default. Treat it as a Node port.
  if (isNodeServerCommand(command)) return 3000;
  return 5173; // Vite default
}

/**
 * Phase 2 actuator: each workspaceId gets its own real e2b.dev cloud sandbox
 * (separate VM, real OS-level isolation). Requires E2B_API_KEY.
 */
/**
 * How a workspace's sandbox was obtained on the most recent `getSandbox`.
 *
 * `created-after-failed-resume` is the one worth reading: we HAD a sandbox id, asked for it, and got
 * an error — so the machine handed back is empty and everything the workspace owns has to be restored
 * into it. That is expensive and it is invisible in a report that only says "resumed=yes".
 */
export type SandboxOrigin = 'warm' | 'resumed' | 'created-after-failed-resume' | 'created-fresh';

/**
 * The script that collects a built site inside the sandbox. PURE — exported so a test can RUN it.
 *
 * It walks the first candidate directory that has files, maps each relative path to its base64 bytes,
 * and writes that map as GZIPPED JSON to `resultPath`. Exit 2 means "no build output here" — the
 * caller turns that into its own honest sentence. Uses only Node built-ins, so it resolves anywhere.
 */
export function distReaderScript(dirs: string[], resultPath: string): string {
  return [
    "const fs=require('fs'),path=require('path'),zlib=require('zlib');",
    "function walk(d,b,o){",
    "  try{for(const f of fs.readdirSync(d)){",
    "    const a=path.join(d,f),r=(b?b+'/':'')+f;",
    "    if(fs.statSync(a).isDirectory()) walk(a,r,o);",
    "    else o[r]=fs.readFileSync(a).toString('base64');",
    "  }}catch(e){}",
    "  return o;",
    "}",
    "let out={};",
    `const dirs=${JSON.stringify(dirs)};`,
    "for(const d of dirs){const r=walk(d,'',{});if(Object.keys(r).length){out=r;break;}}",
    "if(!Object.keys(out).length){console.error('dist/ and out/ are empty or do not exist');process.exit(2);}",
    `fs.writeFileSync(${JSON.stringify(resultPath)}, zlib.gzipSync(Buffer.from(JSON.stringify(out)),{level:6}));`,
  ].join('\n');
}

export class E2BActuator implements IEngineerActuator {
  private sandboxes = new Map<string, Sandbox>();
  private templateRegistry = new TemplateRegistry();
  /** Template files put back into a workspace that held only a piece of our starter (starterFragment.ts). */
  private _starterCompleted = new Map<string, number>();
  /** How many files the workspace held when the starter was completed (0 = it was empty). */
  private _starterPresentBefore = new Map<string, number>();
  // Tracks per-sandbox playwright install progress
  private _playwrightReady = new Map<string, Promise<boolean>>();
  // Tracks per-sandbox persistent-browser daemon launch
  private _browserDaemon = new Map<string, Promise<boolean>>();
  // The last page each workspace's builder opened in the shared browser (screenshot, element scan, navigate), so an
  // action that finds the browser blank can reopen it instead of failing (failedbr #2498).
  private _lastBrowserUrl = new Map<string, string>();
  // Phase 12E — last activity timestamp per workspace, drives idle auto-pause.
  private _lastActivity = new Map<string, number>();
  // Warm-sandbox durability (2026-07-05): a bounded write-through cache of the SOURCE files written to
  // each sandbox, so when a dead sandbox is evicted and recreated mid-build the fresh one is restored
  // instead of coming back empty. Source only — node_modules / big / binary writes are skipped (they
  // re-install), so the cache stays small (<~1 MB for a normal app).
  private _fileCache = new Map<string, Map<string, string>>();

  /**
   * Trivial-command latency, for the DEGRADED-sandbox check in runCommand.
   *
   * Per-actuator rather than per-workspace on purpose: the evidence is about the MACHINE, and one
   * actuator serves one build's sandbox. Reset whenever a sandbox is dropped, so a fresh machine is
   * never judged on the last one's record.
   */
  private _latency = newSandboxLatencyState();
  private static readonly FILE_CACHE_MAX_FILES = 500;
  private static readonly FILE_CACHE_MAX_BYTES = 256 * 1024; // per file
  // Scaffold files the last ensureWorkspace() seeded into a fresh sandbox, per workspace. These bypass
  // the write-tracking hook, so the route drains them (takeSeededScaffold) and persists them durably —
  // otherwise package.json only reaches durable via a flaky end scan ("No package.json found" preview bug).
  private _seededScaffold = new Map<string, Record<string, string>>();
  // Last time each workspace's DURABLE record was refreshed, so a live build's timestamp says "in use"
  // to the cross-instance orphan reaper. Throttled — see shouldTouchDurable.
  private _lastDurableTouch = new Map<string, number>();
  // Last time each workspace's E2B LIFETIME was extended (`sandbox.setTimeout`), by any path. The hot
  // paths throttle on it (shouldExtendLifetime) and the heartbeat skips a machine extended within the
  // last tick. Cleared with the sandbox — a resumed machine starts a fresh clock.
  private _lastLifetimeExtend = new Map<string, number>();
  // Workspaces whose saved copy is CURRENT — raised by the route when a snapshot is saved, cleared
  // here on any write (the copy is stale the moment a byte changes) and when a build starts. While
  // set, the idle sweep uses the shorter snapshot window: the user is looking at the copy, not at
  // the machine. In-memory on purpose — it only ever shortens THIS instance's sweep.
  private _snapshotCurrent = new Set<string>();
  // The live SESSION per workspace — see sandboxSessions.ts. Started on create/resume, fed by the
  // op-hold (busy time), finalised when this instance pauses or drops the machine.
  private _session = new Map<string, SandboxSession>();
  // Key by the exact local observation, not workspace: reconnects must not borrow an old promise.
  // Weak keys plus explicit removal at end avoid retaining completed observations.
  private _sessionStartWrites = new WeakMap<SandboxSession, Promise<void>>();
  // When the op count went 0 → 1, so busy time is the union of overlapping operations, not their sum.
  private _busySince = new Map<string, number>();
  // When this workspace's sandbox was created/resumed here. A v5 build runs a real VM billed by
  // WALL-CLOCK, which is a completely different cost shape from token spend — a build that used almost
  // no tokens but held a VM for forty minutes still cost real money, and nothing in the build report
  // showed it. See sandboxCost.ts.
  private _sandboxStartedAt = new Map<string, number>();

  /**
   * Optional per-user E2B API key. When provided (e.g. a Pro user's own key for
   * the top execution tier), it overrides the global E2B_API_KEY so the sandbox
   * is billed to the user, not NavBharatAI. Falls back to the env key when empty.
   */
  constructor(private apiKey?: string) {
    // Phase 12E — periodic idle sweep. unref() so it never keeps the process alive.
    const timer = setInterval(() => { void this._sweepIdleSandboxes(); }, IDLE_SWEEP_INTERVAL_MS);
    if (typeof timer.unref === 'function') timer.unref();
    // The lifetime heartbeat — see sandboxLifetime.ts. Extends E2B's timer on every BUSY sandbox this
    // instance holds, on a clock rather than on sandbox activity, so a build inside a long model call
    // is never mistaken for an abandoned machine. Idle sandboxes are deliberately left to expire.
    const heartbeat = setInterval(() => { void this._heartbeatLifetimes(); }, heartbeatIntervalMs());
    if (typeof heartbeat.unref === 'function') heartbeat.unref();
  }

  /** Build the e2b SDK options, injecting the per-user key when set, and — A3 — the custom template
   *  when E2B_TEMPLATE_ID is configured (else omitted → E2B default base image, unchanged behavior).
   *  AB-1: when `framework` is a polyglot backend (spring-boot/go) AND FULLSTACK_E2B_TEMPLATE_ID is
   *  published, route that build onto the fullstack image (JDK 17 + Maven, Go, Mongo, Redis) instead;
   *  otherwise resolveTemplateId falls back to the exact default behaviour (doubly env-gated no-op).
   *  SandboxOpts.template is ignored by Sandbox.connect (which reattaches by id), so sharing this
   *  across create+connect is harmless. */
  private _opts(extra?: Record<string, unknown>, framework?: string): { timeoutMs: number; apiKey?: string; template?: string; lifecycle: { onTimeout: 'pause' } } {
    const template = resolveTemplateId(framework);
    return {
      timeoutMs: sandboxLifetimeMs(),
      // 🔒 PAUSE, NEVER KILL, WHEN THE HOUR RUNS OUT (retain snapshots across idle timeouts).
      //
      // E2B's default action at `timeoutMs` is to DELETE the sandbox. Our two sweeps pause an idle
      // machine long before that — but a machine both of them miss (a deploy-orphan whose pause was
      // refused three times and then marked paused so the reaper stopped looking) reached the hour
      // and was destroyed. The durable record still named it, so the next wake tried a dead id,
      // fell back to an EMPTY machine, and had to reinstall everything from scratch inside a budget
      // that could not hold it (see previewWake.ts). With `pause`, the missed case costs nothing and
      // resumes by id with its files and node_modules exactly as the sweeps' own pause does.
      // Ignored by Sandbox.connect like `template` is — a lifecycle is set at creation.
      lifecycle: sandboxLifecycle(),
      ...(this.apiKey ? { apiKey: this.apiKey } : {}),
      ...(template ? { template } : {}),
      ...extra,
    };
  }

  /**
   * Install npm dependencies with automatic peer-dep fallback:
   *   1. npm ci       — fastest, reproducible (requires package-lock.json)
   *   2. npm install  — creates/updates lock, resolves new deps
   *   3. npm install --legacy-peer-deps  — only when ERESOLVE is detected
   * Never throws; returns success flag + combined log for the agent to read.
   */
  private async _npmInstall(sandbox: Sandbox, workspaceId?: string): Promise<{ success: boolean; log: string; manifestNote?: string }> {
    // An EMPTY package.json is put back before npm reads it (emptyManifest.ts). Every install path
    // funnels through here, so no path can install over — or fail on — an emptied manifest unseen.
    const manifestNote = workspaceId ? await this._restoreEmptyManifest(sandbox, workspaceId) : null;
    const result = await this._npmInstallLocked(sandbox);
    return manifestNote ? { ...result, log: `${manifestNote}\n${result.log}`, manifestNote } : result;
  }

  /**
   * When the sandbox's package.json holds nothing, record what the machine was doing and write back the
   * last valid copy: this session's own last write first, then the saved project. Null when the file is
   * not empty (the ordinary case: one read). Never throws.
   */
  private async _restoreEmptyManifest(sandbox: Sandbox, workspaceId: string): Promise<string | null> {
    try {
      const raw = await sandbox.files.read(`${WORKSPACE_ROOT}/package.json`).catch(() => null);
      if (!isEmptyManifest(typeof raw === 'string' ? raw : null)) return null;
      const evidence = await sandbox.commands
        .run(EMPTY_MANIFEST_EVIDENCE_COMMAND, { cwd: WORKSPACE_ROOT, timeoutMs: 10_000 })
        .then((r) => `${r.stdout}${r.stderr}`)
        .catch(() => '');
      // 🔒 NEVER OUR STARTER OVER SOMEONE'S PROJECT . Both copies can be stale —
      // the cache missed a bulk landing, the durable index missed a timed-out save — and both then held our
      // starter's manifest, which was written over an imported app. In a workspace holding a real project
      // (more files than any starter has), the starter manifest is not a candidate: an empty file fails
      // loudly; a wrong app's manifest fails silently, which is worse.
      const realProject = await sandbox.commands
        .run(REAL_PROJECT_PROBE, { cwd: WORKSPACE_ROOT, timeoutMs: 10_000 })
        .then((r) => Number((r.stdout || '').trim()) > MAX_FRAGMENT_FILES)
        .catch(() => false);
      const usable = (c: string | null | undefined): string | null | undefined =>
        realProject && typeof c === 'string' && isOurStarterFile('package.json', c, starterTemplates()) ? null : c;
      let restore = pickManifestRestore(usable(this._fileCache.get(workspaceId)?.get('package.json')));
      if (!restore) {
        const saved = await withTimeout(loadWorkspaceFiles(workspaceId), DURABLE_RESTORE_LOAD_MS, 'loadWorkspaceFiles(manifest)')
          .catch(() => null);
        restore = pickManifestRestore(usable(saved?.['package.json']));
      }
      if (restore) await sandbox.files.write(`${WORKSPACE_ROOT}/package.json`, restore);
      const note = emptyManifestNote(Boolean(restore), evidence);
      console.warn(`[E2BActuator] ${workspaceId}: ${note.split('\n')[0]}`);
      return note;
    } catch {
      return null;
    }
  }

  /**
   * The install running in each sandbox, so a second one WAITS for it instead of starting beside it.
   *
   * 🔴 THE LOCK THAT WAS NOT ONE . `_npmInstallLocked` only TOUCHED the marker —
   * it never waited for someone else's. The marker held off the typecheck, but two of our own installs (the
   * import's migration step and the dev-server health check, both through `_npmInstall`) still ran into one
   * `node_modules` at once: `ENOTEMPTY: directory not empty, rename …/node_modules/@babel/…` twice, and the
   * database migration was skipped. Now: one install per sandbox in this process, and a bounded wait on a
   * fresh marker another process holds.
   */
  private _installsInFlight = new WeakMap<object, Promise<unknown>>();

  private async _npmInstallLocked(sandbox: Sandbox): Promise<{ success: boolean; log: string }> {
    const before = this._installsInFlight.get(sandbox) ?? Promise.resolve();
    const mine = before.catch(() => undefined).then(() => this._npmInstallExclusive(sandbox));
    this._installsInFlight.set(sandbox, mine.catch(() => undefined));
    return mine;
  }

  private async _npmInstallExclusive(sandbox: Sandbox): Promise<{ success: boolean; log: string }> {
    // Another PROCESS (a second server instance on the same machine) may hold the marker: wait for it, bounded
    // — the same wait the typecheck uses, so a marker left by a crash costs seconds, not the install.
    await sandbox.commands
      .run(`_nbw=0; while ${NPM_INSTALL_LOCK_FRESH} && [ $_nbw -lt ${INSTALL_WAIT_SECONDS} ]; do sleep 1; _nbw=$((_nbw+1)); done`,
        { timeoutMs: (INSTALL_WAIT_SECONDS + 5) * 1000 })
      .catch(() => {});
    // 🔒 THE INSTALL SAYS IT IS RUNNING . A typecheck that found the tree "stale" used to
    // start its own `npm install` into the same node_modules as this one, and `typescript` came out torn.
    // `TSC_ENSURE` waits while this marker is fresh. Best-effort both ways: a marker we could not write
    // only means the old behaviour, and one we could not remove goes stale in minutes.
    await sandbox.commands.run(`touch ${NPM_INSTALL_LOCK}`, { timeoutMs: 5_000 }).catch(() => {});
    try {
      return await this._npmInstallUnlocked(sandbox);
    } finally {
      await sandbox.commands.run(`rm -f ${NPM_INSTALL_LOCK}`, { timeoutMs: 5_000 }).catch(() => {});
    }
  }

  private async _npmInstallUnlocked(sandbox: Sandbox): Promise<{ success: boolean; log: string }> {
    // Step 0 (SPEED — warm node_modules primer): the custom E2B template bakes a fully-installed
    // vite-react baseline at /home/user/.warm/vite-react (see infra/e2b/e2b.Dockerfile). When the
    // workspace has NO node_modules yet AND declares react (a vite-react-family app), copy that baked
    // tree in as a LOCAL fs copy (~1-3s) instead of a 30-90s cold network install. The npm ci/install
    // steps below then run as a fast DELTA (only generator-added deps like tailwind are fetched), and
    // reconcile any version drift. Fully guarded: if the warm dir isn't present (i.e. the template
    // hasn't been rebuilt yet) this is a no-op and behaviour is byte-identical to today.
    try {
      const warmDir = WARM_NODE_MODULES;
      const [warmExists, hasModules] = await Promise.all([
        sandbox.files.exists(warmDir).catch(() => false),
        sandbox.files.exists(`${WORKSPACE_ROOT}/node_modules`).catch(() => false),
      ]);
      if (warmExists && !hasModules) {
        const pkgRaw = await sandbox.files.read(`${WORKSPACE_ROOT}/package.json`).catch(() => null);
        const pkg = typeof pkgRaw === 'string' ? pkgRaw : (pkgRaw ? new TextDecoder().decode(pkgRaw as Uint8Array) : '');
        // Only prime for React-family apps — a Vue/Next/Python workspace must NOT get a React tree.
        if (/["']react["']\s*:/.test(pkg)) {
          // Staged and RENAMED into place (Q-304): the typecheck's own primer does the same, and a
          // plain `cp -a` racing it would copy into an existing node_modules (node_modules/node_modules).
          await sandbox.commands.run(PRIME_NODE_MODULES, {
            cwd: WORKSPACE_ROOT, timeoutMs: 60_000,
          }).catch(() => { /* copy is best-effort — a failure just falls through to a full install */ });
        }
      }
    } catch { /* warm-primer is best-effort — never blocks the real install below */ }

    /**
     * SECURITY REMEDIATION . npm has just told us, in this very log, how many known
     * vulnerabilities the tree carries. When high/critical ones are present and the admin has switched
     * this on, apply npm's OWN SemVer-compatible fixes — never `--force`, which applies breaking major
     * upgrades and is a way to break a working app while claiming to secure it (see npmAuditFix.ts).
     *
     * It runs HERE, inside the one install implementation every path funnels through, so no build path
     * can quietly skip it — and it lands BEFORE the typecheck and build gates, so the rare regression a
     * patch release causes is caught by checks that already exist rather than shipped.
     *
     * Best-effort in every direction: a failure, a timeout, or an unreadable result all fall through to
     * the install's own result. Securing dependencies must never be able to fail a working build.
     */
    const withAuditFix = async (log: string): Promise<string> => {
      try {
        if (!shouldRunAuditFix(parseNpmAuditSummary(log))) return log;
        const fix = await sandbox.commands
          .run(AUDIT_FIX_COMMAND, { cwd: WORKSPACE_ROOT, timeoutMs: AUDIT_FIX_TIMEOUT_MS })
          .catch((err: any) => commandFailureResult(err));
        // The fix's own output carries the POST-fix audit summary, so appending it is what lets the
        // report state the tree the app actually ships with rather than the one it started from.
        return `${log}\n[${AUDIT_FIX_COMMAND}]\n${fix.stdout}${fix.stderr}`;
      } catch {
        return log; // a security step that breaks the install would be worse than the vulnerability
      }
    };

    // A successful install stamps node_modules, so `[ package.json -nt node_modules ]` — the stale test
    // every install decision reads — goes quiet once the tree is reconciled. An "up to date" npm install
    // changes nothing in the directory itself, so without the stamp a package.json rewritten by an edit
    // read as stale for the rest of the build .
    const settled = async (r: { success: boolean; log: string }): Promise<{ success: boolean; log: string }> => {
      // STAMP_NODE_MODULES, never a bare `touch`: a project with no dependencies has no directory to stamp (failedbr #2224).
      if (r.success) await sandbox.commands.run(STAMP_NODE_MODULES, { cwd: WORKSPACE_ROOT, timeoutMs: 5_000 }).catch(() => {});
      return r;
    };

    // Step 1: npm ci when a lock file exists (clean, reproducible install) — and ONLY into an EMPTY tree.
    //
    // 🔴 `npm ci` DELETES node_modules before installing. Run over a tree that already exists it is not a
    // reconcile, it is a wipe — and a wipe that other commands on the same machine (the write-time
    // typecheck, the model's own `npm run build`) can meet half-done: in that report a turn began with
    // `tsc: not found` and a missing react after a dev-server start re-ran `npm ci` over a healthy tree.
    // A present tree is reconciled by `npm install` below, which honours the same lock without deleting.
    const hasLock = await sandbox.files.exists(`${WORKSPACE_ROOT}/package-lock.json`).catch(() => false);
    const treePresent = await sandbox.files.exists(`${WORKSPACE_ROOT}/node_modules`).catch(() => false);
    if (hasLock && !treePresent) {
      const ci = await sandbox.commands.run('npm ci', {
        cwd: WORKSPACE_ROOT, timeoutMs: COMMAND_TIMEOUT_MS,
      }).catch((err: any) => commandFailureResult(err));
      if (ci.exitCode === 0) return settled({ success: true, log: await withAuditFix(ci.stdout + ci.stderr) });
      // npm ci failed (stale lock, missing lock entry) — fall through to npm install
    }

    // Step 2: npm install (resolves all deps, creates/updates lock file)
    const install = await sandbox.commands.run('npm install', {
      cwd: WORKSPACE_ROOT, timeoutMs: COMMAND_TIMEOUT_MS,
    }).catch((err: any) => commandFailureResult(err));
    const installLog = install.stdout + install.stderr;
    if (install.exitCode === 0) return settled({ success: true, log: await withAuditFix(installLog) });

    // Step 2.5: TRANSIENT FS RACE (transient overlay-filesystem errors). One plain retry, only for the fs-race errno classes the pure predicate names —
    // a deterministic failure (ERESOLVE/404/EINTEGRITY) is never retried here, it falls through to its
    // own handling. This is the upstream half of the migration-skip heal: with the install no longer
    // failing on the race, the migration never gets skipped in the first place.
    if (isTransientNpmFsFailure(installLog)) {
      const again = await sandbox.commands.run('npm install', {
        cwd: WORKSPACE_ROOT, timeoutMs: COMMAND_TIMEOUT_MS,
      }).catch((err: any) => commandFailureResult(err));
      const againLog = installLog + '\n[transient fs-race retry]\n' + again.stdout + again.stderr;
      if (again.exitCode === 0) return settled({ success: true, log: await withAuditFix(againLog) });
      // Fell through: let the ERESOLVE branch below look at the ORIGINAL log too.
    }

    // Step 2.6: A DECLARED VERSION THAT DOES NOT EXIST (ETARGET) — see manifestRangeRepair.ts.
    // Running the same install again cannot succeed; only a confirmed registry version permits a manifest
    // repair and retry. Failed or inconclusive lookups leave it unchanged. Same repair as the build's
    // own bare `npm install`, for every path that funnels through here (preview boot, hydration, publish).
    if (manifestRangeRepairEnabled() && /ETARGET|No matching version found/i.test(installLog)) {
      try {
        const missing = missingRanges(installLog, 8);
        const lookup = latestVersionsCommand(missing);
        const printed = lookup
          ? await sandbox.commands.run(lookup, { cwd: WORKSPACE_ROOT, timeoutMs: 30_000 }).then((r) => r.stdout ?? '').catch(() => '')
          : '';
        const latest = new Map<string, string>();
        for (const m of String(printed).matchAll(/^NBAI_LATEST ((?:@[\w.-]+\/)?[\w.-]+)=(\d+\.\d+\.\d+[\w.-]*)\s*$/gm)) latest.set(m[1], m[2]);
        const raw = await sandbox.files.read(`${WORKSPACE_ROOT}/package.json`).catch(() => null);
        const repair = repairUnavailableRanges(
          typeof raw === 'string' ? raw : '',
          missing.filter((m) => isSafePackageName(m.name)),
          latest,
        );
        if (repair.text !== null) {
          await sandbox.files.write(`${WORKSPACE_ROOT}/package.json`, repair.text);
          const again = await sandbox.commands.run('npm install', {
            cwd: WORKSPACE_ROOT, timeoutMs: COMMAND_TIMEOUT_MS,
          }).catch((err: any) => commandFailureResult(err));
          const againLog = `${installLog}\n${manifestRepairNote(repair.changes, again.exitCode === 0)}\n${again.stdout}${again.stderr}`;
          if (again.exitCode === 0) return settled({ success: true, log: await withAuditFix(againLog) });
          return { success: false, log: againLog };
        }
      } catch { /* repair is best-effort — the original failure is reported below */ }
    }

    // Step 3: peer-dep conflict — retry with --legacy-peer-deps
    if (needsLegacyPeerDeps(installLog)) {
      const retry = await sandbox.commands.run('npm install --legacy-peer-deps', {
        cwd: WORKSPACE_ROOT, timeoutMs: COMMAND_TIMEOUT_MS,
      }).catch((err: any) => commandFailureResult(err));
      const retryLog = retry.stdout + retry.stderr;
      const combined = installLog + '\n[--legacy-peer-deps retry]\n' + retryLog;
      return settled({
        success: retry.exitCode === 0,
        // Only a SUCCESSFUL install gets the remediation pass — running it over a broken tree would
        // spend two minutes on a dependency graph that does not resolve in the first place.
        log: retry.exitCode === 0 ? await withAuditFix(combined) : combined,
      });
    }

    return { success: false, log: installLog };
  }

  /** Pause sandboxes with no activity for the idle limit (abandoned sessions). */
  /**
   * Workspaces with a build IN FLIGHT → the epoch it started. The idle sweep skips these.
   *
   * Idle is measured from the last SANDBOX operation, and a long model call is not one: while the AI
   * is thinking, nothing touches the sandbox. That silence is indistinguishable from an abandoned
   * session, so a short idle window would pause a sandbox in the middle of a live build — a broken app
   * for a real user, which no amount of saved compute is worth.
   */
  private _activeBuilds = new Map<string, number>();
  /**
   * Who holds the flag through `holdBuildActive`. A v5 build calls `setBuildActive` directly and takes
   * the flag over (the owner token is dropped), so a holder's release then leaves the flag alone — a
   * build that started DURING the phone-ship's prebuild keeps its idle-sweep protection.
   */
  private _activeBuildOwners = new Map<string, object>();

  /** @see IEngineerActuator.isBuildActive */
  isBuildActive(workspaceId: string): boolean {
    return this._activeBuilds.has(workspaceId);
  }

  /** @see IEngineerActuator.holdBuildActive */
  holdBuildActive(workspaceId: string): () => void {
    const token = {};
    this.setBuildActive(workspaceId, true);
    this._activeBuildOwners.set(workspaceId, token);
    return () => {
      if (this._activeBuildOwners.get(workspaceId) !== token) return; // somebody else owns it now
      this._activeBuildOwners.delete(workspaceId);
      this._activeBuilds.delete(workspaceId);
    };
  }

  /** @see IEngineerActuator.setBuildActive */
  setBuildActive(workspaceId: string, active: boolean): void {
    // A direct set or clear is the build engine's own: it owns the flag from here on.
    this._activeBuildOwners.delete(workspaceId);
    if (active) {
      this._activeBuilds.set(workspaceId, Date.now());
      // A build is about to write. Whatever copy exists will not describe the app it produces.
      this._snapshotCurrent.delete(workspaceId);
    } else {
      this._activeBuilds.delete(workspaceId);
    }
  }

  /** @see IEngineerActuator.noteSnapshotCurrent */
  noteSnapshotCurrent(workspaceId: string, current: boolean): void {
    if (!workspaceId) return;
    if (current) this._snapshotCurrent.add(workspaceId);
    else this._snapshotCurrent.delete(workspaceId);
  }

  /**
   * True while a build is genuinely in flight.
   *
   * ⚠️ THE FLAG EXPIRES ON ITS OWN. A build that crashes between `true` and `false` would otherwise
   * keep its VM alive forever — the exact opposite of what this whole change is for, and a far more
   * expensive bug than the one it prevents. Past one full max-length build plus a margin, the flag is
   * ignored and the sandbox is swept like any other.
   */
  private _buildInFlight(workspaceId: string, now: number): boolean {
    const startedAt = this._activeBuilds.get(workspaceId);
    if (startedAt === undefined) return false;
    // buildFlagExpiryMs, NOT reapAfterMs — see the note on both. This must outlast the longest build
    // that may legally run; the orphan window is a different question with a different answer.
    if (now - startedAt > buildFlagExpiryMs()) {
      this._activeBuilds.delete(workspaceId);
      return false;
    }
    return true;
  }

  /**
   * A real person is looking at this app right now — treat that as activity.
   *
   * THE GAP THIS CLOSES :
   * idle is measured from the last SANDBOX operation, and somebody using their app performs none —
   * their browser talks to the sandbox host, never to us. The Live tab's watchdog papered over that
   * only while our own preview pane was the visible surface; a popped-out preview tab had none of our
   * JavaScript, so the sweep paused a machine somebody was actively using.
   *
   * Stamps BOTH clocks on purpose. The in-memory one is what this instance's 5-minute sweep reads; the
   * durable one is what every OTHER instance's sweep can read, and a ping can land on any instance.
   * Returns whether this instance is the one holding the sandbox, for honest diagnostics only.
   */
  noteUserActivity(workspaceId: string): boolean {
    assertCanaryLegacyAllowed('sandbox-infrastructure');
    assertNotCanaryWorkspace(workspaceId);
    if (!workspaceId) return false;
    const now = Date.now();
    this._lastActivity.set(workspaceId, now);
    const held = this.sandboxes.get(workspaceId);
    // NOT `_touchDurable`. That one is throttled to `touchIntervalMs` (5 min) because it rides the hot
    // path of every file write during a build, and 5 min is exactly the idle limit — a durable stamp
    // written no more often than the window it has to beat is a coin flip. User activity is rare
    // enough (one ping a minute per viewer, and capped by the shell's own ceiling) to write on its own
    // throttle, chosen to sit comfortably inside the window rather than on its edge.
    if (held?.sandboxId) {
      const lastWrite = this._lastUserActivityWrite.get(workspaceId) ?? 0;
      if (now - lastWrite >= USER_ACTIVITY_WRITE_MS) {
        this._lastUserActivityWrite.set(workspaceId, now);
        void sandboxStore.touch(workspaceId, held.sandboxId).catch(() => {});
      }
      // A viewer keeps E2B's own timer fresh too — with a six-minute lifetime, our sweeps standing
      // down is no longer enough on its own. Throttled like every other extension.
      this._extendLifetime(workspaceId, held);
      return true;
    }
    // NOT HELD HERE: the ping landed on an instance that never created this sandbox — the exact shape
    // of the 2026-08-23 report (a finished app dying under its user). The holder's sweep reads the
    // durable stamp written above, but E2B's timer on that machine is extended only by whoever
    // touches it. So extend it by id, from here, best-effort: one read and one static API call per
    // throttle window, and never against a record we believe is paused (a static setTimeout on a
    // paused sandbox is at best an error and must not be the thing that wakes a paid machine).
    const lastWrite = this._lastUserActivityWrite.get(workspaceId) ?? 0;
    if (now - lastWrite >= USER_ACTIVITY_WRITE_MS) {
      this._lastUserActivityWrite.set(workspaceId, now);
      void (async () => {
        const rec = await sandboxStore.getRecord(workspaceId).catch(() => null);
        if (!rec?.sandboxId) return;
        const pausedAt = Number(rec.pausedAt);
        if (Number.isFinite(pausedAt) && pausedAt > 0 && pausedAt >= Number(rec.updatedAt)) return;
        await sandboxStore.touch(workspaceId, rec.sandboxId).catch(() => {});
        await withTimeout(Sandbox.setTimeout(rec.sandboxId, sandboxLifetimeMs()), 5_000, 'Sandbox.setTimeout').catch(() => {});
      })();
    }
    return false;
  }

  /** Last time a user-activity ping was written durably, per workspace. See noteUserActivity. */
  private _lastUserActivityWrite = new Map<string, number>();

  /**
   * HOW THIS WORKSPACE'S SANDBOX WAS OBTAINED — the outcome, not the intent.
   *
   * ⚠️ WHY THIS EXISTS (five real build reports, 2026-08-24). Every one of them recorded
   * `resumed=yes` with setup finishing in ~200ms, and three of the five ALSO recorded that the durable
   * store held 22-24 files while the live sandbox read ONE. Those two sentences cannot both describe a
   * successful resume, and the report gave no way to tell which was wrong.
   *
   * The reason is that `resumed=yes` never meant "we resumed". It was
   * `resumeSandboxId ? 'yes' : 'no (cold)'` — a report on whether an ID EXISTED, printed as though it
   * were a report on what happened. `getSandbox` will happily fall through a failed `Sandbox.connect`
   * to a brand-new EMPTY `Sandbox.create`, and nothing above it could see the difference. Same bug
   * class as every other one in this file's history: an artifact standing in for the thing it was
   * meant to prove.
   *
   * Observation only. Nothing branches on it — it exists so the next report can name which of
   * "resumed", "fell back to a fresh machine" or "already warm" actually happened, which is the
   * difference between a diagnosable data-loss finding and a contradictory one.
   */
  private _sandboxOrigin = new Map<string, SandboxOrigin>();

  /** How this workspace's current sandbox was obtained, or null if we have not made one this process. */
  sandboxOrigin(workspaceId: string): SandboxOrigin | null {
    return this._sandboxOrigin.get(workspaceId) ?? null;
  }

  /**
   * What the last restore onto a FRESH machine for this workspace actually achieved.
   *
   * Reported, never inferred — and it is the other half of `sandboxOrigin`. The origin says the machine
   * came up empty; only this says whether the app got put back into it. A report carrying one without
   * the other is what let "created a fresh machine" sit beside a blank preview for weeks with nothing
   * to point at.
   */
  private _restoreOutcome = new Map<string, SandboxRestoreOutcome>();

  /** The last fresh-machine restore for this workspace, or null when none has run this process. */
  sandboxRestore(workspaceId: string): SandboxRestoreOutcome | null {
    return this._restoreOutcome.get(workspaceId) ?? null;
  }

  /**
   * Creations in flight, per workspace, so concurrent callers share ONE machine instead of each
   * making their own and orphaning all but the last. See the note at the lock in `getSandbox`.
   */
  private _creating = new Map<string, Promise<Sandbox>>();

  /**
   * Consecutive pauses we asked for and could not confirm, per physical sandbox.
   *
   * In memory on purpose. An instance recycle resets it to zero, which restarts the retries — the safe
   * direction, since the expensive mistake is giving up on a machine that is still running. A durable
   * counter would buy nothing but a schema change and a way to persist a wrong verdict.
   */
  private _pauseFailures = new Map<string, number>();
  private _idleSweepRunning = false;

  /**
   * Sandbox OPERATIONS in flight per workspace — a command, an install, a dev-server launch.
   *
   * 🔒 THE TORN node_modules (preserve paused snapshots).
   * Idle is measured from the last sandbox operation's START, and a single `npm install` on a cold
   * machine runs longer than the five-minute idle window. The build path was protected by the build
   * flag; the WAKE path held that flag only for as long as its own 90-second wait, then released it
   * while the install it had started kept running. The sweep then saw a workspace with no build and
   * no recent activity, paused the machine mid-install, and left a half-written tree that no later
   * boot could import. Every wake after that failed identically.
   *
   * The class, not the instance: ANY operation still running on a sandbox is proof it is not idle, so
   * the hold lives in the actuator around the operation itself — not in whichever caller remembered
   * to raise a flag, and not for the caller's wait but for the work's real duration. A count, because
   * operations overlap (a health probe during a launch). Released in `finally`, so a thrown command
   * cannot pin a machine; and the idle clock is re-stamped at RELEASE, so the five minutes start when
   * the work ends rather than when it began.
   */
  private _opsInFlight = new Map<string, number>();

  /** Hold the sandbox for one operation. Returns the release; call it exactly once, in `finally`. */
  private _holdSandboxOp(workspaceId: string): () => void {
    const before = this._opsInFlight.get(workspaceId) ?? 0;
    this._opsInFlight.set(workspaceId, before + 1);
    // SESSION ACCOUNTING (sandboxSessions.ts): busy time is the union of overlapping operations, so
    // the clock starts only on the 0 → 1 edge and stops only on the 1 → 0 edge.
    const s = this._session.get(workspaceId);
    if (s) {
      const now = Date.now();
      s.ops++;
      if (s.firstOpAt === undefined) s.firstOpAt = now;
      if (before === 0) this._busySince.set(workspaceId, now);
    }
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const n = (this._opsInFlight.get(workspaceId) ?? 1) - 1;
      if (n <= 0) this._opsInFlight.delete(workspaceId);
      else this._opsInFlight.set(workspaceId, n);
      this._lastActivity.set(workspaceId, Date.now());
      const now = Date.now();
      const sess = this._session.get(workspaceId);
      if (sess) {
        sess.lastOpAt = now;
        const since = this._busySince.get(workspaceId);
        if (n <= 0 && since !== undefined) {
          sess.busyMs += Math.max(0, now - since);
          this._busySince.delete(workspaceId);
        }
      }
    };
  }

  /** The live session for the build report, or null when this instance never started one. */
  sandboxSession(workspaceId: string): SandboxSession | null {
    const s = this._session.get(workspaceId);
    if (!s) return null;
    // Include an operation still in flight, so a report written mid-operation is not short.
    const since = this._busySince.get(workspaceId);
    const busyMs = s.busyMs + (since !== undefined ? Math.max(0, Date.now() - since) : 0);
    return { ...s, busyMs };
  }

  /** Close this local observation; the end is not proof that a provider pause succeeded. */
  private _endSession(workspaceId: string, endedBy: SandboxSession['endedBy']): void {
    const s = this._session.get(workspaceId);
    this._session.delete(workspaceId);
    this._busySince.delete(workspaceId);
    if (!s) return;
    const final: SandboxSession = { ...s, endedAt: Date.now(), endedBy };
    const startWrite = this._sessionStartWrites.get(s);
    this._sessionStartWrites.delete(s);
    void (startWrite ?? Promise.resolve()).then(() => sandboxStore.recordSessionEnd(workspaceId, final)).catch(() => {});
  }

  /** True while any sandbox operation is still running for this workspace. */
  private _opInFlight(workspaceId: string): boolean {
    return (this._opsInFlight.get(workspaceId) ?? 0) > 0;
  }

  /**
   * The dev-server launch in flight per workspace, so a second request JOINS it instead of starting
   * another. A person pressing Wake up while the preview watchdog's own auto-heal is already
   * installing used to run two `npm install`s into one node_modules at once — the other way a tree
   * ends up torn. One launch per workspace at a time is the only shape in which that cannot happen;
   * both callers receive the same result, because both asked the same question ("is it up?").
   */
  private _devLaunches = new Map<string, Promise<{ exitCode: number; stdout: string; stderr: string }>>();

  /**
   * Forget a workspace's live sandbox AND everything derived from it.
   *
   * ⚠️ WHY THIS IS ONE FUNCTION (found 2026-08-24, auditing two same-day changes against each other).
   * THREE separate sites drop a dead or degraded sandbox so the next `getSandbox` builds a fresh one,
   * and every one of them deleted from `this.sandboxes` alone. The moment `_sandboxStartedAt` began
   * being read for MONEY, that became a real defect: `getSandbox` re-stamps only when the map has no
   * entry, so a replacement machine inherited the DEAD one's start time and `sandboxHeldSeconds`
   * counted minutes on a VM that no longer existed.
   *
   * The user's bill is protected by an unrelated cap (a build is never charged more sandbox time than
   * its own duration), so this was not an overcharge — but the ADMIN's cost figure is uncapped by
   * design, and it is the number the E2B analysis is built on. A cost investigation reading inflated
   * seconds is worse than one reading none.
   *
   * The class, not the instance: this state lives in several maps, so any site that forgets one is a
   * silent drift. One function to drop a sandbox means there is one place to keep correct.
   *
   * ⚠️ `_fileCache` is DELIBERATELY NOT cleared here. A fresh sandbox comes back empty and the replay
   * of those cached files is what saves the build — dropping them would turn a recoverable dead
   * sandbox into lost work. Only the sweeps clear it, and only for a workspace going idle.
   */
  private _dropSandbox(workspaceId: string): void {
    this.sandboxes.delete(workspaceId);
    this._sandboxStartedAt.delete(workspaceId);
    this._sandboxOrigin.delete(workspaceId);
    this._lastLifetimeExtend.delete(workspaceId);
    this._snapshotCurrent.delete(workspaceId);
    this._endSession(workspaceId, 'dropped');
  }

  /** Record a pause we could not confirm and return the new count. */
  private _notePauseFailure(sandboxId: string): number {
    // A new allocation must not inherit another machine's failures. Bound retained diagnostics,
    // saturate counts, and warn once at the threshold rather than on every two-minute tick.
    if (!this._pauseFailures.has(sandboxId) && this._pauseFailures.size >= 1000) {
      this._pauseFailures.delete(this._pauseFailures.keys().next().value!);
    }
    const n = Math.min(PAUSE_FAILURE_WARNING_THRESHOLD + 1, (this._pauseFailures.get(sandboxId) ?? 0) + 1);
    this._pauseFailures.set(sandboxId, n);
    if (n === PAUSE_FAILURE_WARNING_THRESHOLD) console.warn(`SANDBOX_PAUSE_UNCONFIRMED ${sandboxId}; retained for retry, not deleted`);
    return n;
  }

  private async _sweepIdleSandboxes(): Promise<void> {
    // A page of slow provider calls can outlast the interval. Never run two cleanup passes together.
    if (this._idleSweepRunning) return;
    this._idleSweepRunning = true;
    try {
      const now = Date.now();
      for (const [workspaceId, sandbox] of [...this.sandboxes]) {
        if (this._buildInFlight(workspaceId, now) || this._opInFlight(workspaceId)) continue;
        const limit = idleLimitFor(this._snapshotCurrent.has(workspaceId));
        const last = this._lastActivity.get(workspaceId) ?? now;
        if (now - last <= limit) continue;
        const durable = await sandboxStore.getRecord(workspaceId).catch(() => null);
        const durableAt = Number(durable?.updatedAt);
        if (sandboxResumeEnabled() && (!durable || durable.sandboxId !== sandbox.sandboxId || !Number.isFinite(durableAt) || durableAt <= 0)) continue;
        if (Number.isFinite(durableAt) && durableAt > 0 && Date.now() - durableAt <= limit) {
          this._lastActivity.set(workspaceId, durableAt);
          continue;
        }
        // Work may have started while the durable read was pending.
        if (this.sandboxes.get(workspaceId) !== sandbox || this._creating.has(workspaceId)
          || this._buildInFlight(workspaceId, Date.now()) || this._opInFlight(workspaceId)) continue;
        if (Date.now() - (this._lastActivity.get(workspaceId) ?? Date.now()) <= limit) continue;
        const activityBeforePause = this._lastActivity.get(workspaceId);
        this._endSession(workspaceId, 'idle-sweep');
        const paused = await this.pauseSandbox(sandbox.sandboxId).catch(() => false);
        if (!this.sandboxes.has(workspaceId) && !this._creating.has(workspaceId)
          && this._lastActivity.get(workspaceId) === activityBeforePause
          && !this._buildInFlight(workspaceId, Date.now()) && !this._opInFlight(workspaceId)) {
          this._lastActivity.delete(workspaceId);
          this._lastDurableTouch.delete(workspaceId);
          this._sandboxStartedAt.delete(workspaceId);
          this._fileCache.delete(workspaceId);
        }
        if (paused) {
          this._pauseFailures.delete(sandbox.sandboxId);
          if (durable) await sandboxStore.markPausedIfUnchanged(durable, 'idle-sweep').catch(() => false);
        } else this._notePauseFailure(sandbox.sandboxId);
      }
      await this._sweepOrphanSandboxes().catch(() => {});
    } finally {
      this._idleSweepRunning = false;
    }
  }

  /**
   * Pause sandboxes NO instance can see any more — the leak the sweep above cannot reach.
   *
   * The in-memory sweep only knows about sandboxes in THIS process's map. Cloud Run runs several
   * instances and recycles them, and NavBharatAI redeploys on every merge to main, so the instance
   * that created a sandbox can disappear while the sandbox is still running. This durable sweep is
   * a secondary safety net behind E2B's short pause-on-timeout lifetime.
   *
   * This pass reads the DURABLE record instead, so an orphan is visible whichever instance made it.
   * Sandbox.pause is a static cloud-side call, so this instance can stop a VM it never held.
   *
   * Safety: the cut-off allows three missed durable touches plus a margin (reapAfterMs). Re-read the
   * exact allocation before pausing and skip local builds, operations and held handles. Every step is best-effort and swallowed — a
   * cost sweep must never be able to fail a build.
   */
  private async _sweepOrphanSandboxes(): Promise<void> {
    if (!sandboxResumeEnabled()) return;
    const now = Date.now();
    const records = await sandboxStore.listStale(now - reapAfterMs()).catch(() => []);
    for (const rec of sandboxesToReap(records, now)) {
      const busyHere = () => this.sandboxes.has(rec.workspaceId) || this._creating.has(rec.workspaceId)
        || this._buildInFlight(rec.workspaceId, Date.now()) || this._opInFlight(rec.workspaceId);
      if (busyHere()) continue;
      // Earlier candidates can take seconds to pause. Re-read before acting, and never turn an
      // unknown read or an allocation/activity change into permission to pause a user's machine.
      const current = await sandboxStore.getRecord(rec.workspaceId).catch(() => null);
      if (!current || current.sandboxId !== rec.sandboxId || current.updatedAt !== rec.updatedAt) continue;
      if (!sandboxesToReap([current], Date.now()).length || busyHere()) continue;
      const activityBeforePause = this._lastActivity.get(rec.workspaceId);
      const paused = await this.pauseSandbox(rec.sandboxId).catch(() => false);
      if (paused) {
        this._pauseFailures.delete(rec.sandboxId);
        const settled = await sandboxStore.markPausedIfUnchanged(current, 'orphan-sweep').catch(() => false);
        // A replacement acquired during the provider await owns its own cache and clocks.
        if (settled && !this.sandboxes.has(rec.workspaceId) && !this._creating.has(rec.workspaceId)
          && this._lastActivity.get(rec.workspaceId) === activityBeforePause && !busyHere()) {
          this._lastActivity.delete(rec.workspaceId);
          this._lastDurableTouch.delete(rec.workspaceId);
          this._sandboxStartedAt.delete(rec.workspaceId);
          this._fileCache.delete(rec.workspaceId);
        }
      } else {
        // Failed pause is uncertainty, never proof of deletion or a reason to destroy state.
        // Keep the durable record live for a later pass; E2B's pause-on-timeout remains the backstop.
        this._notePauseFailure(rec.sandboxId);
      }
    }

    // CAS losers that could not be killed/capped are stored independently of the winning workspace
    // allocation. Retry them here; they are never eligible for resume or user traffic.
    const pendingOrphans = await sandboxStore.listPendingOrphanAllocations(50).catch(() => []);
    for (const orphan of pendingOrphans) {
      const paused = await this.pauseSandbox(orphan.sandboxId).catch(() => false);
      if (paused) {
        const settled = await sandboxStore.markOrphanAllocationHandled(orphan.sandboxId, 'paused').catch(() => false);
        if (settled) this._pauseFailures.delete(orphan.sandboxId);
        continue;
      }
      const killed = await withTimeout(Sandbox.kill(orphan.sandboxId), 10_000, 'Sandbox.kill(pending-orphan)').catch(() => false);
      if (killed) {
        const settled = await sandboxStore.markOrphanAllocationHandled(orphan.sandboxId, 'killed').catch(() => false);
        if (settled) this._pauseFailures.delete(orphan.sandboxId);
        continue;
      }
      // pauseSandbox already updates the in-process failure counter; persist one durable attempt here.
      await sandboxStore.noteOrphanAllocationAttempt(orphan.sandboxId);
    }
  }

  /**
   * Tell the DURABLE record this sandbox is in use right now, so the cross-instance orphan reaper can
   * tell a running build apart from an abandoned VM.
   *
   * The record used to be written only when a build FINISHED, which meant a build in progress looked
   * exactly like one that ended long ago. Throttled to one write per few minutes and deliberately not
   * awaited — the caller is on the hot path of every file write and command, and a slow Firestore must
   * never add latency to a build. (It writes no userId: a record created here is filled in by the
   * end-of-build record(), and nothing about resume or reaping depends on that field.)
   */
  private _touchDurable(workspaceId: string, sandboxId: string): Promise<void> | undefined {
    if (!sandboxResumeEnabled() || !workspaceId || !sandboxId) return;
    const now = Date.now();
    if (!shouldTouchDurable(this._lastDurableTouch.get(workspaceId), now)) return;
    this._lastDurableTouch.set(workspaceId, now);
    return sandboxStore.touch(workspaceId, sandboxId).catch(() => {});
  }

  /** A cached handle's heartbeat must not overwrite a newer allocation owned elsewhere. */
  private _touchDurableIfCurrent(workspaceId: string, sandboxId: string): void {
    if (!sandboxResumeEnabled() || !workspaceId || !sandboxId) return;
    const now = Date.now();
    if (!shouldTouchDurable(this._lastDurableTouch.get(workspaceId), now)) return;
    this._lastDurableTouch.set(workspaceId, now);
    void sandboxStore.touchIfCurrent(workspaceId, sandboxId).catch(() => false);
  }

  /**
   * Push E2B's own expiry for this sandbox `sandboxLifetimeMs()` into the future.
   *
   * Throttled unless `force`d (the heartbeat forces; hot paths do not), fire-and-forget, and swallowed
   * — a failed extension is repaired by the next one, and if none comes the machine pauses, which is
   * recoverable by design (previewWake.ts: the expiry action is `pause`, and a paused handle fails
   * with a shape `isDeadSandboxError` catches so `getSandbox` reconnects and resumes).
   */
  private _extendLifetime(workspaceId: string, sandbox: Sandbox, force = false): void {
    assertCanaryLegacyAllowed('sandbox-infrastructure');
    assertNotCanaryWorkspace(workspaceId);
    const now = Date.now();
    if (!force && !shouldExtendLifetime(this._lastLifetimeExtend.get(workspaceId), now)) return;
    this._lastLifetimeExtend.set(workspaceId, now);
    try { sandbox.setTimeout(sandboxLifetimeMs()).catch(() => {}); } catch { /* non-fatal */ }
  }

  /**
   * The heartbeat tick: extend every BUSY sandbox this instance holds. Busy = a build flag raised and
   * not expired, or an operation in flight. The decision is pure (heartbeatTargets); this only
   * applies it. Best-effort throughout — a cost mechanism must never be able to fail a build.
   */
  private async _heartbeatLifetimes(): Promise<void> {
    const now = Date.now();
    const candidates = [...this.sandboxes.keys()].map((workspaceId) => ({
      workspaceId,
      buildStartedAt: this._activeBuilds.get(workspaceId) ?? null,
      opsInFlight: this._opsInFlight.get(workspaceId) ?? 0,
      lastExtendAt: this._lastLifetimeExtend.get(workspaceId) ?? null,
    }));
    for (const workspaceId of heartbeatTargets(candidates, now)) {
      const sandbox = this.sandboxes.get(workspaceId);
      if (sandbox) {
        this._extendLifetime(workspaceId, sandbox, true);
        // A long model/tool call is still a live build. Other instances must see the same liveness
        // as E2B's timer, even when no file or command has completed during the orphan window.
        this._touchDurableIfCurrent(workspaceId, sandbox.sandboxId);
      }
    }
  }

  private async getSandbox(workspaceId: string, resumeSandboxId?: string, framework?: string): Promise<Sandbox> {
    assertCanaryLegacyAllowed('sandbox-infrastructure');
    assertNotCanaryWorkspace(workspaceId);
    // Refresh activity FIRST so any in-flight operation protects its sandbox from
    // the idle sweep for its full window.
    this._lastActivity.set(workspaceId, Date.now());

    const existing = this.sandboxes.get(workspaceId);
    if (existing) {
      // Extend the E2B cloud-side lifetime on activity (throttled). Fire-and-forget — failure is
      // non-fatal, and the heartbeat covers a busy machine regardless. See sandboxLifetime.ts.
      this._extendLifetime(workspaceId, existing);
      this._touchDurable(workspaceId, existing.sandboxId);
      // A WARM SANDBOX STILL NEEDS A START TIME, and its absence was costing real money.
      //
      // ROOT CAUSE . `_sandboxStartedAt` was
      // stamped ONLY on the create/connect path below. The idle sweep DELETES it when it pauses a
      // sandbox — but leaves the sandbox in `this.sandboxes`, so every later build for that workspace
      // returns right here and never re-stamps. `sandboxHeldSeconds` then returns null, which is
      // honestly reported as "not measured", and `sandboxCost` bills ZERO. Permanently, for that
      // workspace on that instance.
      //
      // The evidence is exactly that shape: the 23rd's build was a fresh create and recorded
      // `443s ≈ $0.0102`; every build on the 24th came back to a paused-then-resumed sandbox and
      // recorded no sandbox cost at all — while E2B billed us $124.05 for the month regardless.
      //
      // Re-stamping here is CORRECT rather than a patch: after a pause and resume the machine's clock
      // genuinely restarts, so "held since now" is the true answer. Guarded by `has`, so a sandbox that
      // was never paused keeps its original start time and nothing about a normal build changes.
      if (!this._sandboxStartedAt.has(workspaceId)) this._sandboxStartedAt.set(workspaceId, Date.now());
      this._sandboxOrigin.set(workspaceId, 'warm');
      return existing;
    }

    /**
     * 🔒 CONCURRENT CALLERS SHARE ONE CREATION — and this is not a tidy-up, it is a cost fix.
     *
     * There was no lock here. Every file write, command and port sweep calls `getSandbox`, and a build
     * fires several of those at once, so two callers arriving before `this.sandboxes` was populated
     * BOTH created a machine — and only the second one was remembered. The first became an orphan
     * billed by the minute until a sweep found it, which is a standing candidate for the 1,110
     * sandbox starts a single tester's month recorded.
     *
     * It also has to exist BEFORE the durable restore below, or the window would get much worse: the
     * restore makes creation take seconds-to-minutes instead of milliseconds, widening the exact race
     * it would otherwise lose.
     *
     * No deadlock is possible. `_createSandbox` publishes into `this.sandboxes` BEFORE restoring, so
     * the `writeFile` / `runCommand` calls the restore itself makes re-enter at the warm path above
     * and never reach this map.
     */
    const inFlight = this._creating.get(workspaceId);
    if (inFlight) return await inFlight;
    const creation = this._createSandbox(workspaceId, resumeSandboxId, framework);
    this._creating.set(workspaceId, creation);
    try {
      return await creation;
    } finally {
      // Cleared whatever happened: a failed create must be retryable, not remembered as in-flight.
      this._creating.delete(workspaceId);
    }
  }

  /**
   * Obtain a sandbox for a workspace that has none in this instance's memory: reconnect its recorded
   * machine, or create/restore only after a successful no-id read or terminal reconnect-not-found.
   *
   * Split out of `getSandbox` so the in-flight lock above has something to hold. Unknown recovery
   * refuses without creating or restoring a replacement.
   */
  /** Kill a newly-created machine that lost the durable allocation CAS. */
  private async _killUnrecordedSandbox(workspaceId: string, sandbox: Sandbox, reason: 'losing-allocation' | 'unrecorded-allocation'): Promise<void> {
    const killed = await withTimeout(Sandbox.kill(sandbox.sandboxId), 10_000, reason).catch(() => false);
    if (killed) return;

    // Try a cloud-side pause before relying on expiry. If it succeeds, record the terminal state
    // when possible; otherwise retain a durable pending orphan for the cross-instance sweeper.
    const paused = await this.pauseSandbox(sandbox.sandboxId).catch(() => false);
    if (paused) {
      const recorded = await sandboxStore.recordOrphanAllocation(sandbox.sandboxId, reason);
      if (recorded) await sandboxStore.markOrphanAllocationHandled(sandbox.sandboxId, 'paused');
      return;
    }

    // A successful cap is a temporary backstop, not proof of cleanup: still persist the orphan so
    // another instance can pause/kill it on the next durable sweep.
    const capped = await sandbox.setTimeout(60_000).then(() => true).catch(() => false);
    const recorded = await sandboxStore.recordOrphanAllocation(sandbox.sandboxId, reason);
    if (recorded) {
      if (!capped) console.error(`SANDBOX_ORPHAN_CLEANUP_PENDING ${sandbox.sandboxId.slice(0, 12)}; durable sweep will retry`);
      return;
    }

    // If Firestore cannot retain the orphan either, make one final provider kill attempt and emit
    // an explicit critical signal rather than silently treating failed cleanup as success.
    const retryKilled = await withTimeout(Sandbox.kill(sandbox.sandboxId), 10_000, `${reason}-retry`).catch(() => false);
    if (!retryKilled && !capped) {
      console.error(`SANDBOX_ORPHAN_UNTRACKED_CRITICAL ${sandbox.sandboxId.slice(0, 12)}; provider kill, pause, timeout cap and durable record all failed`);
    }
  }

  private async _createSandbox(workspaceId: string, resumeSandboxId?: string, framework?: string): Promise<Sandbox> {
    assertCanaryLegacyAllowed('sandbox-infrastructure');
    assertNotCanaryWorkspace(workspaceId);
    // Every create/connect is bounded by SANDBOX_CREATE_TIMEOUT_MS so a slow E2B can
    // never hang the build silently — on timeout we throw and the caller surfaces it.
    let sandbox: Sandbox;
    let freshCreate = false;
    // 🔒 A COLD INSTANCE MUST NOT INVENT A NEW MACHINE . `this.sandboxes` is THIS server instance's memory: empty after every deploy, every
    // recycle, and on every other instance behind the load balancer. The workspace's real sandbox id was
    // durable the whole time; only the wake route ever read it. Without this, a cold instance fell
    // through to `Sandbox.create()` — a brand-new EMPTY machine, with an empty replay cache to match.
    // Unknown storage is not a missing id: replacing a possibly live machine would strand its data
    // and origin. An explicit id does not need another read; the resume rollback flag stays intact.
    const explicitResumeId = typeof resumeSandboxId === 'string' ? resumeSandboxId.trim() : '';
    const resumeEnabled = sandboxResumeEnabled();
    let durableResumeId: string | undefined;
    if (!explicitResumeId && resumeEnabled) {
      let identity;
      try {
        identity = await withTimeout(sandboxStore.lookupRecoveryIdentity(workspaceId), 3_000, 'sandboxStore.lookupRecoveryIdentity');
      } catch {
        throw new SandboxRecoveryUnavailableError('identity-lookup');
      }
      if (identity.state === 'unavailable') throw new SandboxRecoveryUnavailableError('identity-unavailable');
      if (identity.state === 'found') durableResumeId = identity.sandboxId;
    }
    const resumeId = resumeSandboxChoice({
      explicit: explicitResumeId,
      durable: durableResumeId,
      resumeEnabled,
    });
    if (resumeId) {
      // Reconnect to the persisted sandbox — auto-resumes it if paused, restoring
      // all files, node_modules, and any running dev server. Fall back to a fresh
      // sandbox if the resume target was killed/expired.
      try {
        sandbox = await withTimeout(Sandbox.connect(resumeId, this._opts()), SANDBOX_CREATE_TIMEOUT_MS, 'Sandbox.connect');
        // A resumed machine's clock starts now — connect does not apply the create-time lifetime.
        await sandbox.setTimeout(sandboxLifetimeMs()).catch(() => {});
        this._lastLifetimeExtend.set(workspaceId, Date.now());
        this._sandboxOrigin.set(workspaceId, 'resumed');
      } catch (error) {
        // At this specific SDK boundary Sandbox.connect maps API code 404 to this class. Transport,
        // authentication, rate-limit and deadline failures leave the target's state unknown. Broad
        // dead-sandbox message matching is appropriate for handle eviction, not machine replacement.
        // A proven concurrent-cap refusal is also not evidence the machine is gone — do not replace
        // it. Rethrow the original message so setup and the admission budget keep their existing cap
        // path (wait for a slot; do not abort with "please retry shortly").
        if (!(error instanceof SandboxNotFoundError)) {
          if (isE2BConcurrentCapacityError(error)) throw error;
          throw new SandboxRecoveryUnavailableError('connect-unknown');
        }
        sandbox = await withTimeout(Sandbox.create(this._opts(undefined, framework)), SANDBOX_CREATE_TIMEOUT_MS, 'Sandbox.create');
        freshCreate = true;
        // THE CASE THE OLD LINE COULD NOT SAY. We had an id, asked for it, and were refused — so this
        // machine is EMPTY and every file the workspace owns must be restored into it. Recorded here
        // rather than inferred later, because by the time the File Guardian sees an empty sandbox the
        // reason is gone.
        this._sandboxOrigin.set(workspaceId, 'created-after-failed-resume');
      }
    } else {
      sandbox = await withTimeout(Sandbox.create(this._opts(undefined, framework)), SANDBOX_CREATE_TIMEOUT_MS, 'Sandbox.create');
      freshCreate = true;
      this._sandboxOrigin.set(workspaceId, 'created-fresh');
    }
    // The allocation CAS is authoritative across Cloud Run instances. A loser must never publish
    // or use a sandbox that the durable workspace record does not name.
    if (resumeEnabled) {
      const recorded = await sandboxStore.recordAllocation(workspaceId, null, sandbox.sandboxId, resumeId ?? null);
      if (!recorded) {
        const winner = await sandboxStore.lookupRecoveryIdentity(workspaceId).catch(() => ({ state: 'unavailable' as const }));
        if (winner.state !== 'found') {
          if (freshCreate) await this._killUnrecordedSandbox(workspaceId, sandbox, 'unrecorded-allocation');
          this._sandboxOrigin.delete(workspaceId);
          this._lastLifetimeExtend.delete(workspaceId);
          throw new SandboxRecoveryUnavailableError('allocation-unrecorded');
        }
        if (winner.sandboxId !== sandbox.sandboxId) {
          // A newly created loser is ours to discard. A resumed old machine may still be in use by
          // another request, so never kill it merely because another instance installed a new id.
          if (!freshCreate) {
            this._sandboxOrigin.delete(workspaceId);
            this._lastLifetimeExtend.delete(workspaceId);
            throw new SandboxRecoveryUnavailableError('allocation-lost');
          }
          await this._killUnrecordedSandbox(workspaceId, sandbox, 'losing-allocation');
          try {
            sandbox = await withTimeout(Sandbox.connect(winner.sandboxId, this._opts()), SANDBOX_CREATE_TIMEOUT_MS, 'Sandbox.connect(winning-allocation)');
            await sandbox.setTimeout(sandboxLifetimeMs()).catch(() => {});
            this._lastLifetimeExtend.set(workspaceId, Date.now());
            this._sandboxOrigin.set(workspaceId, 'resumed');
            freshCreate = false;
          } catch (error) {
            this._sandboxOrigin.delete(workspaceId);
            this._lastLifetimeExtend.delete(workspaceId);
            if (isE2BConcurrentCapacityError(error)) throw error;
            throw new SandboxRecoveryUnavailableError('winner-reconnect');
          }
        }
      }
    }

    this.sandboxes.set(workspaceId, sandbox);
    usageTracker.record(workspaceId, 'sandbox');
    // WHY, not just THAT: the zone names the caller (a build, the preview door, a wake, a publish,
    // a file read…), and the session record is what turns "1,110 starts a month" into a table.
    const session: SandboxSession = {
      observationId: randomUUID(),
      sandboxId: sandbox.sandboxId,
      origin: this._sandboxOrigin.get(workspaceId) ?? 'unknown',
      reason: currentSandboxReason(),
      startedAt: Date.now(),
      busyMs: 0,
      ops: 0,
    };
    this._session.set(workspaceId, session);
    this._busySince.delete(workspaceId);
    const startSnapshot = { ...session };
    if (!this._sandboxStartedAt.has(workspaceId)) this._sandboxStartedAt.set(workspaceId, Date.now());
    this._lastDurableTouch.delete(workspaceId);
    if (resumeEnabled) {
      this._sessionStartWrites.set(session,
        sandboxStore.recordSessionStart(workspaceId, startSnapshot).catch(() => {}));
    }
    // RECREATE-AFTER-DEATH restore: a fresh sandbox comes back EMPTY, so the app goes back INTO it —
    // from the durable store first and this instance's warm cache second. See `_restoreFreshSandbox`.
    if (freshCreate) await this._restoreFreshSandbox(workspaceId);
    return sandbox;
  }

  /**
   * Put the workspace's app back into a machine that came up EMPTY.
   *
   * Restore durable project files whenever a replacement machine starts empty.
   *
   * This line used to replay `_fileCache` and nothing else. That cache is in this instance's MEMORY:
   * the idle sweep DELETES it when it pauses a workspace, and it dies with its Cloud Run instance on
   * every deploy. So in the one situation that matters — days later, another instance, the paused
   * snapshot gone from the vendor — the restore source was empty, the machine stayed empty, and every
   * retry re-ran the same nothing. Restoring a process cannot substitute for restoring the durable project files.
   *
   * The app itself was never at risk. `WorkspaceFileStore` is Firestore, has no TTL, and is written on
   * every build and every edit. Two paths already read it before touching a sandbox — publish and
   * GitHub push, via `sandboxSeed.ts` — because each was fixed on the day it broke. The PREVIEW, the
   * surface the user actually looks at, was outside both. Doing it HERE is what makes that
   * impossible to be outside of again: every path into a sandbox goes through `getSandbox`, so the
   * door's port sweep, a publish, a push, a read and a build all inherit one guarantee instead of
   * each remembering to ask.
   *
   * 🔒 WHY THIS IS NOT A COST PROBLEM. There is no model call anywhere in it — the files are copied,
   * not regenerated — so the whole thing is one Firestore read plus the writes, and `writeWorkspaceFiles`
   * lands a large project in two round trips via its archive path rather than one per file. A brand-new
   * workspace reads an empty store and returns immediately.
   *
   * 🔒 WHY IT CANNOT MAKE THINGS WORSE. It only ever runs on a machine we JUST created, so there is no
   * live work to overwrite; it is bounded, so a slow Firestore delays a build instead of hanging it;
   * and it never throws, because a failed restore must still hand back the sandbox and be REPORTED as
   * empty rather than crashing the caller that asked for it.
   */
  private async _restoreFreshSandbox(workspaceId: string): Promise<void> {
    const warm = this._fileCache.get(workspaceId) ?? null;
    let durable: Record<string, string> = {};
    try {
      durable = await withTimeout(
        loadWorkspaceFiles(workspaceId), DURABLE_RESTORE_LOAD_MS, 'loadWorkspaceFiles(restore)',
      ) ?? {};
    } catch {
      // An unreadable store must not lose the warm copy too — fall through with whatever we still hold.
      durable = {};
    }
    const files = mergeRestoreSources(durable, warm);
    const attempted = Object.keys(files).length;
    const outcome: SandboxRestoreOutcome = {
      durable: Object.keys(durable).length, warm: warm?.size ?? 0, attempted,
      restored: 0, assets: 0, skipped: 0,
    };
    if (attempted === 0) { this._restoreOutcome.set(workspaceId, outcome); return; }
    try {
      // ONE shared landing path, not a fifth copy of "write a project into a sandbox".
      // `writeWorkspaceFiles` is the tested implementation that also carries the archive fast path (a
      // 2,460-file project took 648 SECONDS of one-write-per-file before it existed), and the actuator
      // satisfies its sink interface exactly.
      //
      // The pass name matters: every `writeFile` passes through Green Freeze, which refuses to touch a
      // verified-working app from a pass it does not recognise. `sandbox-file-restore` is on its
      // allowed list for precisely this reason — copying an app's own durable bytes into a machine
      // that has none alters nothing, and refusing it does not protect the app, it strands it.
      const landed = await withTimeout(
        runInPass('sandbox-file-restore', () => writeWorkspaceFiles(this, workspaceId, files)),
        DURABLE_RESTORE_WRITE_MS, 'writeWorkspaceFiles(restore)',
      );
      outcome.restored = landed.written.length;
      // A refusal is reported, not hidden: a live `.env` is excluded on purpose (the app's keys are
      // re-minted from the user's own vault, never restored out of a shared store), and a reader who
      // sees only "23/24" would go looking for a bug that is not there.
      outcome.skipped = landed.skipped.length;
    } catch {
      // A timeout here leaves a PARTIAL restore, which still builds far more often than an empty
      // machine — so the sandbox is returned either way and the outcome below tells the truth.
    }
    try {
      // The logo, icons and fonts are source too: an app restored without them is back but visibly
      // broken, which is the same report arriving a second time. Same durable-store guarantee, same
      // best-effort contract, and it writes nothing when the workspace has no assets.
      outcome.assets = await withTimeout(
        runInPass('sandbox-file-restore', () => restoreWorkspaceAssets(this, workspaceId)),
        DURABLE_RESTORE_ASSET_MS, 'restoreWorkspaceAssets(restore)',
      );
    } catch { /* an un-restored image 404s; it never blocks the app from coming back */ }
    this._restoreOutcome.set(workspaceId, outcome);
    if (restoreFailed(outcome)) {
      // HONESTY (fourth rule, step 5). A machine we could not fill is the state the old code reported
      // as a successful setup. It is logged loudly because nothing downstream can distinguish it from
      // a workspace that genuinely has no files, and the build report carries the same line.
      console.error(`[E2BActuator] fresh-sandbox restore FAILED for ${workspaceId}: ${summarizeRestore(outcome)}`);
    }
  }

  /** A bulk landing wrote these — the cache must describe the project that is really there (Q-740). */
  noteFilesLanded(workspaceId: string, files: Record<string, string>): void {
    for (const [rel, content] of Object.entries(files)) this._cacheFileWrite(workspaceId, rel.replace(/^\.?\/+/, ''), content);
  }

  /** Record a source-file write in the bounded per-workspace cache (for recreate-after-death restore). */
  private _cacheFileWrite(workspaceId: string, relPath: string, content: string): void {
    if (content.length > E2BActuator.FILE_CACHE_MAX_BYTES) return;      // skip huge files (they re-install/re-generate)
    if (/(^|\/)(node_modules|\.git|dist|build)\//.test(relPath)) return; // never cache dependency/build output
    if (isPlatformScratchPath(relPath)) return; // our own temporary files are never replayed onto a new sandbox (failedbr #2496)
    let m = this._fileCache.get(workspaceId);
    if (!m) { m = new Map(); this._fileCache.set(workspaceId, m); }
    if (!m.has(relPath) && m.size >= E2BActuator.FILE_CACHE_MAX_FILES) return; // bounded — never grows unbounded
    m.set(relPath, content);
  }

  /**
   * ONE workspace setup at a time per workspace .
   *
   * 🔴 THE RACE. `ensureWorkspace` treats "the workspace directory exists" as "the workspace is ready",
   * and it creates that directory BEFORE it writes the template into it. So a second caller arriving
   * while the first is still writing — a build started while the Files view or a wake was setting up
   * the same sandbox — saw the directory, returned in 221 ms, and the architect's first reads of
   * `src/App.tsx`, `src/main.tsx` and `src/index.css` failed "does not exist" while `package.json`
   * (already landed) read fine. Eight seconds later every file was there. The report said
   * `sandbox=warm`: the machine was in THIS process's cache, so the other caller was in this process.
   *
   * Every caller now shares the one in-flight setup and returns only when it has finished. A finished
   * setup is dropped from the map, so the next call re-checks the machine exactly as before.
   * ⚠️ Scope, stated plainly: this closes the race inside one server instance, which is where a warm
   * sandbox lives. Two instances setting up one brand-new machine in the same seconds is not covered.
   */
  private readonly _ensuring = new Map<string, Promise<void>>();

  async ensureWorkspace(workspaceId: string, projectType?: string, resumeSandboxId?: string, opts?: EnsureWorkspaceOptions): Promise<void> {
    const inFlight = this._ensuring.get(workspaceId);
    if (inFlight) return inFlight;
    const run = this._ensureWorkspaceOnce(workspaceId, projectType, resumeSandboxId, shouldSeedStarter(projectType, opts))
      .finally(() => { if (this._ensuring.get(workspaceId) === run) this._ensuring.delete(workspaceId); });
    this._ensuring.set(workspaceId, run);
    return run;
  }

  /**
   * 🔴 A STALE HANDLE MADE A WORKING BUILD "SANDBOX UNAVAILABLE" .
   *
   * This instance still held the workspace's machine from an earlier build, and E2B had since let it
   * go ("The sandbox was not found … sandbox timeout"). The first operation of setup hit that corpse
   * and threw. Every other operation already recovers from exactly this: `fileOp` drops a dead handle
   * and the NEXT call reconnects by id or creates. Setup was the one caller with no next call — the
   * route recorded SANDBOX_UNAVAILABLE, told the user the engine could not create files, and a build
   * whose app then rendered in a real browser 12 minutes later was reported as never having run and
   * made free. So setup gets the same recovery, once: drop the corpse, try again.
   */
  private async _ensureWorkspaceOnce(workspaceId: string, projectType?: string, resumeSandboxId?: string, seedStarter = true): Promise<void> {
    try {
      return await this._ensureWorkspaceAttempt(workspaceId, projectType, resumeSandboxId, seedStarter);
    } catch (e) {
      if (isSandboxRecoveryUnavailable(e)) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      if (!isDeadSandboxError(msg) && !/ timed out after /.test(msg)) throw e;
      this._dropSandbox(workspaceId);
      return await this._ensureWorkspaceAttempt(workspaceId, projectType, resumeSandboxId, seedStarter);
    }
  }

  private async _ensureWorkspaceAttempt(workspaceId: string, projectType?: string, resumeSandboxId?: string, seedStarter = true): Promise<void> {
    // Per SETUP, not per machine : a second build on the same machine reprinted the
    // first build's "completed 11 missing template file(s)" although this setup put back nothing.
    this._starterCompleted.delete(workspaceId);
    // AB-1: pass the framework so the FIRST sandbox create for this workspace can route a polyglot
    // backend (spring-boot/go) onto the fullstack E2B image. Follow-up getSandbox() calls reuse the
    // cached sandbox, so the framework only needs to be known here at creation time.
    const sandbox = await this.getSandbox(workspaceId, resumeSandboxId, projectType);
    // Bound each setup file op (15-30s) so a stalled E2B can't hang workspace setup — this runs at
    // the very START of a build and a hang here means "stuck at 'setting up workspace…'" forever.
    const exists = await withTimeout(sandbox.files.exists(WORKSPACE_ROOT), 15_000, 'files.exists');
    if (exists) {
      // Resumed sandbox already has the workspace — just ensure browser tooling is warming up.
      // 🔴 …unless what is there is only a PIECE of our own starter :
      // "the directory exists" is not "the project is set up". Best-effort and bounded; a failure here is
      // today's behaviour exactly.
      // An import's workspace is the user's project — never completed into our starter (build d62bf22d).
      if (seedStarter) await this._completeStarterFragment(sandbox, workspaceId, projectType).catch(() => {});
      this._kickoffPlaywright(sandbox, workspaceId);
      return;
    }

    await withTimeout(sandbox.files.makeDir(WORKSPACE_ROOT), 15_000, 'files.makeDir');

    // 🔴 AN IMPORT STARTS EMPTY (build d62bf22d). `'import'` used to fall through `_templateFilesFor` to
    // vite-react, so the "empty" import workspace got our 11-file starter, the import landed beside it, and
    // the leftover src/App.tsx + root index.html were later judged "the app is still the starter".
    if (!seedStarter) { this._kickoffPlaywright(sandbox, workspaceId); return; }

    // Resolve template: fall back to vite-react for unknown/auto types (`_templateFilesFor`, shared with
    // the starter-fragment completion so the two can never seed different templates).
    // Note: this.templateRegistry keys are e.g. 'vite-react', 'nextjs', 'vue' — NOT 'react'.
    try {
      const files = this._templateFilesFor(projectType, workspaceId);
      await withTimeout(sandbox.files.writeFiles(
        Object.entries(files).map(([p, content]) => ({ path: `${WORKSPACE_ROOT}/${safeRelPath(p)}`, data: content }))
      ), 30_000, 'files.writeFiles(template)');
      // Record the seeded scaffold (workspace-relative) so the route can persist it durably — these
      // writes bypass the onFileWrite hook, so without this package.json never reliably reaches durable.
      this._rememberSeededScaffold(workspaceId, files);
    } catch {
      // Last-resort fallback: seed a minimal vite-react project so the workspace is never empty.
      try {
        const fallbackFiles = applyStrictTrial(this.templateRegistry.getProvider('vite-react').getFiles([]), workspaceId);
        await withTimeout(sandbox.files.writeFiles(
          Object.entries(fallbackFiles).map(([p, content]) => ({ path: `${WORKSPACE_ROOT}/${safeRelPath(p)}`, data: content }))
        ), 30_000, 'files.writeFiles(fallback)');
        this._rememberSeededScaffold(workspaceId, fallbackFiles);
      } catch { /* if this also fails, agent will scaffold manually */ }
    }

    // Kick off playwright install in background immediately — by the time the agent
    // builds an app and starts a dev server, it'll be ready.
    this._kickoffPlaywright(sandbox, workspaceId);
  }

  /**
   * The template files `ensureWorkspace` seeds for this project type — ONE resolution for both paths.
   * A workspace in the strict-mode trial (Q-008, strictTrial.ts) gets the strict tsconfig.
   */
  private _templateFilesFor(projectType: string | undefined, workspaceId: string): Record<string, string> {
    const templateKey =
      projectType && projectType !== 'auto' && projectType !== 'node' && projectType !== 'python'
        ? projectType
        : (projectType === 'python' ? 'python-fastapi' : 'vite-react');
    const key = this.templateRegistry.listFrameworks().includes(templateKey) ? templateKey : 'vite-react';
    return applyStrictTrial(this.templateRegistry.getProvider(key).getFiles([]), workspaceId);
  }

  /**
   * Put back the template files a workspace is missing when everything in it is a byte-identical piece
   * of our own starter (see starterFragment.ts for the report and the precision rule). One `exists`
   * call on the common path: a workspace holding the template's manifest is set up, full stop.
   */
  private async _completeStarterFragment(sandbox: Sandbox, workspaceId: string, projectType?: string): Promise<void> {
    const template = Object.fromEntries(
      Object.entries(this._templateFilesFor(projectType, workspaceId)).map(([p, c]) => [safeRelPath(p), c] as const),
    );
    const manifest = ['package.json', 'requirements.txt', 'pom.xml', 'go.mod'].find((m) => m in template);
    if (manifest && await withTimeout(sandbox.files.exists(`${WORKSPACE_ROOT}/${manifest}`), 15_000, 'files.exists(manifest)')) return;
    const listed = await withTimeout(
      sandbox.commands.run(buildListFilesCommand(WORKSPACE_ROOT), { timeoutMs: 20_000 }), 25_000, 'files.list(fragment)',
    );
    const paths = parseListFilesOutput(listed?.stdout ?? '', WORKSPACE_ROOT).filter((p) => !isIgnoredListPath(p));
    if (paths.length > MAX_FRAGMENT_FILES) return;
    const present: Record<string, string | null> = {};
    for (const p of paths) {
      present[p] = await withTimeout(sandbox.files.read(`${WORKSPACE_ROOT}/${p}`), 15_000, 'files.read(fragment)')
        .then((c) => (typeof c === 'string' ? c : null))
        .catch(() => null);
    }
    const missing = starterFilesToComplete(present, template);
    if (missing.length === 0) return;
    const files = Object.fromEntries(missing.map((p) => [p, template[p]] as const));
    await withTimeout(sandbox.files.writeFiles(
      Object.entries(files).map(([p, content]) => ({ path: `${WORKSPACE_ROOT}/${p}`, data: content })),
    ), 30_000, 'files.writeFiles(starter fragment)');
    // 🔴 THE WHOLE STARTER IS REMEMBERED, NOT ONLY THE PART WRITTEN NOW . The route saves
    // this map to the durable store, and it used to hold only the MISSING files — so a workspace that had
    // our `index.html` and gained the other ten was saved without its `index.html`. The next fresh machine
    // is refilled from that store, finds `package.json`, and is "set up" with no entry document. The
    // pieces that were already there are byte-identical to the template (`starterFilesToComplete` refuses
    // anything else), so saving the template's copy of them is exact.
    this._rememberSeededScaffold(workspaceId, template);
    this._starterCompleted.set(workspaceId, missing.length);
    this._starterPresentBefore.set(workspaceId, paths.length);
  }

  /** How many template files the last setup put back into a starter fragment (0 when none). */
  starterCompletedCount(workspaceId: string): number {
    return this._starterCompleted.get(workspaceId) ?? 0;
  }

  /** How many files the workspace held before that completion (0 = it was empty), or undefined. */
  starterPresentBefore(workspaceId: string): number | undefined {
    return this._starterCompleted.has(workspaceId) ? this._starterPresentBefore.get(workspaceId) : undefined;
  }

  /** Store the scaffold files seeded for a workspace (kept small — a template is a handful of files). */
  private _rememberSeededScaffold(workspaceId: string, files: Record<string, string>): void {
    try {
      const rel: Record<string, string> = {};
      for (const [p, content] of Object.entries(files || {})) {
        if (typeof content === 'string') rel[safeRelPath(p)] = content;
      }
      if (Object.keys(rel).length > 0) this._seededScaffold.set(workspaceId, rel);
    } catch { /* best-effort — scaffold durability must never break workspace setup */ }
  }

  /** IEngineerActuator — drain the scaffold seeded by the last ensureWorkspace (see interface doc). */
  takeSeededScaffold(workspaceId: string): Record<string, string> | undefined {
    const seeded = this._seededScaffold.get(workspaceId);
    if (seeded) this._seededScaffold.delete(workspaceId);
    return seeded;
  }

  /** Fire-and-forget: installs playwright + chromium in a dedicated tools dir. */
  private _kickoffPlaywright(sandbox: Sandbox, workspaceId: string): void {
    if (this._playwrightReady.has(workspaceId)) return;
    const promise: Promise<boolean> = (async () => {
      try {
        await sandbox.files.makeDir(TOOLS_DIR).catch(() => {});
        const hasPkg = await sandbox.files.exists(`${TOOLS_DIR}/node_modules/playwright`).catch(() => false);
        if (!hasPkg) {
          // --prefix installs into TOOLS_DIR without touching the workspace
          const install = await sandbox.commands.run(
            `npm install playwright@${SANDBOX_PLAYWRIGHT_VERSION} --prefix ${TOOLS_DIR} --no-save 2>&1`,
            { timeoutMs: 120_000 }
          );
          if (install.exitCode !== 0) return false;
        }
        // Install chromium browser binaries
        const hasBin = await sandbox.files.exists(`${TOOLS_DIR}/.browsers/chromium-*/chrome-linux/chrome`).catch(() => false);
        if (!hasBin) {
          const pw = await sandbox.commands.run(
            `PLAYWRIGHT_BROWSERS_PATH=${TOOLS_DIR}/.browsers node ${TOOLS_DIR}/node_modules/.bin/playwright install chromium 2>&1`,
            { timeoutMs: 180_000 }
          );
          if (pw.exitCode !== 0) return false;
        }
        // Write the reusable browser scripts once
        await sandbox.files.write(`${TOOLS_DIR}/screenshot.js`, SCREENSHOT_SCRIPT);
        await sandbox.files.write(`${TOOLS_DIR}/screenshot-cdp.js`, SCREENSHOT_CDP_SCRIPT);
        await sandbox.files.write(`${TOOLS_DIR}/daemon.js`, BROWSER_DAEMON_SCRIPT);
        await sandbox.files.write(`${TOOLS_DIR}/browser-action.js`, BROWSER_ACTION_SCRIPT);
        return true;
      } catch {
        return false;
      }
    })();
    this._playwrightReady.set(workspaceId, promise);
  }

  /**
   * Run a single E2B file operation, BOUNDED by a timeout. The e2b SDK's `files.*` methods (unlike
   * `commands.run`) take no timeoutMs, so without this a stalled SDK call or a sandbox E2B reaped
   * server-side hangs the build forever (no per-op deadline; the 12-min wall-clock can't cancel an
   * in-flight promise). On timeout we ALSO evict the cached sandbox so the next call gets a fresh one
   * instead of repeatedly hanging against a dead reference. (audit P0-B / P1)
   */
  private async fileOp<T>(workspaceId: string, label: string, op: (sandbox: Sandbox) => Promise<T>, timeoutMs = 30_000, evictOnTimeout = true): Promise<T> {
    const sandbox = await this.getSandbox(workspaceId);
    try {
      return await withTimeout(op(sandbox), timeoutMs, label);
    } catch (e) {
      // Evict the cached sandbox on a DEAD-sandbox signal — not just a timeout. A reaped sandbox
      // rejects FAST (the "exit -1 in 0s" from the report), so the old timeout-only check never fired
      // and the corpse was reused forever. isDeadSandboxError catches the reaped/not-running/network
      // shapes too, so the next getSandbox recreates (and replays the cached source files).
      // BR1997: an ADVISORY op (evictOnTimeout=false) never drops the sandbox for its own timeout.
      if (e instanceof Error && (isDeadSandboxError(e.message) || (evictOnTimeout && / timed out after /.test(e.message))) && this.sandboxes.get(workspaceId) === sandbox) {
        this._dropSandbox(workspaceId);
        // 🔴 THE CALL THAT FOUND THE CORPSE WAS LOST . Dropping the handle
        // fixes the NEXT call, but this one threw. An architect's `edit_file` on `src/index.css` came
        // back "Error: fetch failed"; the model moved on, the styles were never written, 23 classes
        // shipped undefined and a 64-second repair pass wrote them afterwards. A fast dead-connection
        // error is retried ONCE on a fresh handle (reconnect by id, or recreate). Every caller of this
        // method is idempotent (a full-content write, a read, a listing), so a second try cannot
        // double anything. A TIMEOUT is not retried: against a hung machine that only doubles the wait.
        if (isDeadSandboxError(e.message) && !/ timed out after /.test(e.message)) {
          const fresh = await this.getSandbox(workspaceId);
          return await withTimeout(op(fresh), timeoutMs, label);
        }
      }
      throw e;
    }
  }

  /** Atomic create used by additive procedural recipes. No overwrite fallback. */
  async createFileExclusive(workspaceId:string,filePath:string,content:string):Promise<void> {
    const rel=safeRelPath(filePath);
    assertWriteAllowed(workspaceId,rel);
    this._snapshotCurrent.delete(workspaceId);
    const result=await this.fileOp(workspaceId,'source.createExclusive',(sb)=>sb.commands.run(exclusiveCreateCommand(WORKSPACE_ROOT,rel,content),{timeoutMs:20000}),25000);
    if(result.exitCode!==0||!result.stdout.includes('NBI_EXCLUSIVE_CREATED'))throw new Error('Atomic source creation failed; existing or partial source preserved.');
    this._cacheFileWrite(workspaceId,rel,content);
  }

  async writeFile(workspaceId: string, filePath: string, content: string): Promise<void> {
    const rel = safeRelPath(filePath);
    // GREEN FREEZE — refuse to overwrite a file on a verified-working app unless an allowlisted pass is
    // doing it . Checked at the ONE place every sandbox write passes through, before
    // disk is touched, so a corrupting post-green pass is a no-op rather than damage. Throws, which the
    // caller's write-then-record idiom skips cleanly (sandbox + writtenFiles + durable save together).
    assertWriteAllowed(workspaceId, rel);
    this._snapshotCurrent.delete(workspaceId); // the saved copy no longer describes this app
    await this.fileOp(workspaceId, 'files.write', (sb) => sb.files.write(`${WORKSPACE_ROOT}/${rel}`, content));
    this._cacheFileWrite(workspaceId, rel, content); // warm-durability: remember for recreate-after-death restore
  }

  async writeBinaryFile(workspaceId: string, filePath: string, base64: string): Promise<void> {
    const rel = safeRelPath(filePath);
    // GREEN FREEZE — a binary asset (a logo/icon/font the working app depends on) is source too, so a
    // post-green overwrite of one is refused by the same rule as a code file (adversarial review 2026-08-12).
    assertWriteAllowed(workspaceId, rel);
    const bytes = Uint8Array.from(Buffer.from(base64, 'base64'));
    this._snapshotCurrent.delete(workspaceId); // a binary asset changed — the saved copy is stale too
    await this.fileOp(workspaceId, 'files.write', (sb) => sb.files.write(`${WORKSPACE_ROOT}/${rel}`, bytes.buffer));
  }

  async readFile(workspaceId: string, filePath: string): Promise<string> {
    return this.fileOp(workspaceId, 'files.read', (sb) => sb.files.read(`${WORKSPACE_ROOT}/${safeRelPath(filePath)}`));
  }

  /**
   * BR1997: an ADVISORY read (the deleted-import note). Bounded by `timeoutMs`; its timeout never drops
   * the cached sandbox, because a slow optional read is no evidence the machine is dead. A dead-sandbox
   * error is handled exactly as for `readFile`.
   */
  async readFileAdvisory(workspaceId: string, filePath: string, timeoutMs = 5_000): Promise<string> {
    return this.fileOp(workspaceId, 'files.read', (sb) => sb.files.read(`${WORKSPACE_ROOT}/${safeRelPath(filePath)}`), timeoutMs, false);
  }

  /** A file's RAW bytes as base64 — for a binary asset, which `readFile` would mangle as UTF-8. */
  async readBinaryFile(workspaceId: string, filePath: string): Promise<string> {
    const bytes = await this.fileOp(workspaceId, 'files.read', (sb) => sb.files.read(`${WORKSPACE_ROOT}/${safeRelPath(filePath)}`, { format: 'bytes' }));
    return Buffer.from(bytes as Uint8Array).toString('base64');
  }

  async listFiles(workspaceId: string): Promise<string[]> {
    // FAST PATH — prune the ignored dirs INSIDE the sandbox (see buildListFilesCommand for the 226s
    // report this closes). Bounded and best-effort: any failure, timeout, or empty result falls
    // through to the original enumeration below, so this can only ever be faster, never worse. The
    // client-side filter still runs on the result, so the returned set is identical either way.
    try {
      const listed = await this.fileOp(
        workspaceId,
        'files.list.find',
        (sb) => sb.commands.run(buildListFilesCommand(WORKSPACE_ROOT), { timeoutMs: 20_000 }),
        25_000,
      );
      const paths = parseListFilesOutput(listed?.stdout ?? '', WORKSPACE_ROOT);
      // An EMPTY result is not trusted: a genuinely empty workspace and a silently-failed `find` look
      // identical here, and wrongly reporting "no files" would make the File Guardian think the
      // project vanished. The slow path settles it.
      if (paths.length > 0) return paths.filter((p) => !isIgnoredListPath(p));
    } catch (error) {
      rethrowSandboxRecoveryUnavailable(error);
      /* Ordinary listing failures still fall through to the original enumeration. */
    }
    const entries = await this.fileOp(workspaceId, 'files.list', (sb) => sb.files.list(WORKSPACE_ROOT, { depth: 10 }));
    return entries
      .filter(e => e.type === 'file')
      .map(e => e.path.slice(WORKSPACE_ROOT.length + 1))
      // Exclude dependency / build / VCS dirs (matches LocalActuator). After `npm install`
      // node_modules holds THOUSANDS of files — without this the edit-mode prompt was fed 5000+
      // paths ("Editing your existing app (5115 files)"), bloating the context and slowing every
      // turn. The agent only ever edits the real source files, never these.
      .filter(p => !isIgnoredListPath(p));
  }

  async build(workspaceId: string): Promise<{ success: boolean; logs: string }> {
    const sandbox = await this.getSandbox(workspaceId);
    usageTracker.record(workspaceId, 'build');
    try {
      // Python project: install deps via pip, then do a syntax check (no compile step).
      const hasPyMain = await sandbox.files.exists(`${WORKSPACE_ROOT}/main.py`).catch(() => false);
      if (hasPyMain) {
        const hasReqs = await sandbox.files.exists(`${WORKSPACE_ROOT}/requirements.txt`).catch(() => false);
        let installLog = '';
        if (hasReqs) {
          const install = await sandbox.commands.run(
            'pip install -r requirements.txt -q',
            { cwd: WORKSPACE_ROOT, timeoutMs: COMMAND_TIMEOUT_MS },
          );
          installLog = install.stdout + install.stderr;
        }
        const check = await sandbox.commands.run('python3 -m py_compile main.py', {
          cwd: WORKSPACE_ROOT, timeoutMs: 30_000,
        });
        return { success: check.exitCode === 0, logs: installLog + check.stdout + check.stderr };
      }

      // Static project (no package.json): nothing to build.
      const hasPkg = await sandbox.files.exists(`${WORKSPACE_ROOT}/package.json`).catch(() => false);
      if (!hasPkg) {
        return { success: true, logs: '(no build step — static project)' };
      }

      // Node/npm project: install if needed (with peer-dep fallback), then build.
      let installLog = '';
      const hasModules = await sandbox.files.exists(`${WORKSPACE_ROOT}/node_modules`).catch(() => false);
      // Re-install when node_modules is MISSING, or STALE (package.json edited after the last
      // install — e.g. the scaffold/agent added `tailwindcss`). The old "skip if node_modules
      // exists" gate left newly-declared deps uninstalled, so `npm run dev` crashed with
      // "Cannot find module 'tailwindcss'" and the preview never came up.
      const depsStale = hasModules && await sandbox.commands
        .run(buildDepsStaleCheckCommand(), { cwd: WORKSPACE_ROOT, timeoutMs: 10_000 })
        .then((r) => r.stdout.includes('STALE'))
        .catch(() => false);
      if (!hasModules || depsStale) {
        const installResult = await this._npmInstall(sandbox, workspaceId);
        installLog = installResult.log;
        if (!installResult.success) {
          return { success: false, logs: installLog };
        }
      }
      const build = await sandbox.commands.run('npm run build', {
        cwd: WORKSPACE_ROOT,
        timeoutMs: COMMAND_TIMEOUT_MS,
      });
      return {
        success: build.exitCode === 0,
        logs: installLog + build.stdout + build.stderr,
      };
    } catch (err: any) {
      return { success: false, logs: `${err.stdout || ''}${err.stderr || ''}${err.message || String(err)}` };
    }
  }

  /**
   * Install the project's dependencies if they are missing or stale — see IEngineerActuator for the
   * failure this closes (a migration that ran before `npm install` and died with "drizzle-kit: not
   * found"). Uses the SAME staleness check and installer as the dev-server boot, so there is one
   * install implementation and the two can never drift; a warm tree returns instantly with
   * `ran: false`. Ordinary install failures return an honest result; uncertain workspace recovery
   * propagates so the caller cannot mistake it for missing project dependencies.
   */
  async ensureDependencies(workspaceId: string): Promise<{ ok: boolean; ran: boolean; log: string }> {
    // Held for the install's real duration — an install is the longest single sandbox operation
    // there is, and the one the idle sweep must never interrupt (see `_opsInFlight`).
    const release = this._holdSandboxOp(workspaceId);
    try {
      const sandbox = await this.getSandbox(workspaceId);
      const hasPkg = await sandbox.files.exists(`${WORKSPACE_ROOT}/package.json`).catch(() => false);
      if (!hasPkg) return { ok: true, ran: false, log: '(no package.json — nothing to install)' };
      const hasModules = await sandbox.files.exists(`${WORKSPACE_ROOT}/node_modules`).catch(() => false);
      const stale = hasModules && await sandbox.commands
        .run(buildDepsStaleCheckCommand(), { cwd: WORKSPACE_ROOT, timeoutMs: 10_000 })
        .then((r) => r.stdout.includes('STALE'))
        .catch(() => false);
      if (hasModules && !stale) return { ok: true, ran: false, log: '(dependencies already installed)' };
      const res = await this._npmInstall(sandbox, workspaceId);
      return { ok: res.success, ran: true, log: res.log };
    } catch (err: any) {
      rethrowSandboxRecoveryUnavailable(err);
      return { ok: false, ran: false, log: err?.message ? String(err.message) : String(err) };
    } finally {
      release();
    }
  }

  /**
   * Run a command in the workspace — held against the idle sweep for its whole duration, and with
   * dev-server launches COALESCED per workspace (see `_opsInFlight` and `_devLaunches` for the two
   * failures this shape closes). The work itself is `_runCommandInner`; this wrapper exists so that
   * no call site can run a command on a sandbox without the hold, and no two callers can install into
   * the same node_modules at the same time.
   */
  /**
   * A sandbox for this workspace is already in THIS process's map — see IEngineerActuator for why this
   * must never reach the provider. `sandboxes` is populated by `getSandbox`, so a true here means a
   * machine this process created or resumed is still held; a paused or reclaimed one is dropped from
   * the map by the same paths that notice it is dead.
   */
  hasLiveSandbox(workspaceId: string): boolean {
    return this.sandboxes.has(workspaceId);
  }

  async runCommand(workspaceId: string, command: string): Promise<{ exitCode: number; stdout: string; stderr: string; timing?: ActuatorCommandTiming }> {
    const release = this._holdSandboxOp(workspaceId);
    try {
      if (isLongRunningCommand(command)) {
        const inFlight = this._devLaunches.get(workspaceId);
        if (inFlight) return await inFlight;
        const tracked: Promise<{ exitCode: number; stdout: string; stderr: string; timing?: ActuatorCommandTiming }> = this._runCommandInner(workspaceId, command)
          .finally(() => { if (this._devLaunches.get(workspaceId) === tracked) this._devLaunches.delete(workspaceId); });
        this._devLaunches.set(workspaceId, tracked);
        return await tracked;
      }
      return await this._runCommandInner(workspaceId, command);
    } finally {
      release();
    }
  }

  private async _runCommandInner(workspaceId: string, command: string): Promise<{ exitCode: number; stdout: string; stderr: string; timing?: ActuatorCommandTiming }> {
    // Q-273: reaching the machine (a reconnect, or resuming a paused sandbox) is timed apart from the
    // command, so a slow line in the report says which of the two it was (see commandTiming.ts).
    const reachStartedAt = Date.now();
    const sandbox = await this.getSandbox(workspaceId);
    let sandboxMs = Date.now() - reachStartedAt;
    usageTracker.record(workspaceId, 'command');

    // Long-running commands (dev servers, watchers) never exit — run in background,
    // poll the port, then disconnect and leave the process alive. A non-background run
    // would block until the 5-minute command timeout (deadline_exceeded). Detection lives
    // in the pure isLongRunningCommand() so a missed pattern (e.g. bare `npx vite`) is a
    // one-line, unit-tested fix instead of an inline regex drift.
    if (isLongRunningCommand(command)) {
      let stdout = '';
      let stderr = '';
      // Force the dev server to bind 0.0.0.0 so the PUBLIC E2B preview URL is
      // reachable. A localhost-only bind (Vite/Next default unless host:true is
      // set) passes the `nc -z localhost` check below yet 502s on the public
      // preview — the #1 "built but the preview is blank" cause. No-op if the
      // command already binds a host (e.g. our vite-react template's host:true).
      // Resolve `npm run dev` → its CONCRETE underlying tool (best-effort, from package.json) so the
      // host/port flags match the ACTUAL framework. A Vite scaffold is byte-for-byte unchanged; a
      // Next/Astro/Nuxt/Angular scaffold no longer gets Vite-only flags (`--strictPort`, Vite-style
      // `--host`) that its dev server rejects on boot → blank preview ("preview never comes up").
      // Any failure falls back to the raw command (today's Vite-assumption behaviour).
      // A script whose later lines probe the server it just backgrounded is reduced to its setup lines
      // plus the server — the launcher below does the probing (see dropProbesAfterDevServer).
      const serverOnly = dropProbesAfterDevServer(command);
      if (serverOnly !== command) {
        stdout += `\n[health-check] ran only the dev-server part of this command; the lines after it were not run. The dev server's output is in ${DEV_SERVER_LOG_PATH}.`;
      }
      const strippedForResolve = stripDevServerBackgrounding(serverOnly);
      let resolvedCommand = strippedForResolve;
      try {
        const pkgRaw = await sandbox.files.read(`${WORKSPACE_ROOT}/package.json`);
        resolvedCommand = resolvePmScript(strippedForResolve, JSON.parse(pkgRaw)?.scripts);
      } catch { /* no package.json / parse error — keep the raw command (unchanged behaviour) */ }
      const framework: DevFramework = detectDevFramework(resolvedCommand);
      const port = extractDevPort(resolvedCommand);
      // ⚠️ COMPUTED HERE — ABOVE `armKeepalive` AND THE FAST PATH — ON PURPOSE . This block used to sit ~60 lines further down, below the already-up
      // fast path — but `armKeepalive` closes over `devCommand`, and the fast path calls it first. So
      // on exactly the path the keepalive fix was written for (a server we ADOPTED rather than
      // started), the closure hit the temporal dead zone and threw: the fast path died, the adopted
      // server AGAIN ran without a watchdog, and the tool burned retries until the full path ran. The
      // whole computation is pure string work on the values above, so hoisting is order-safe; the .env
      // wrap comes along so the watchdog's restart command is byte-identical on both paths.
      let devCommand = redirectDevServerOutput(
        // `resolvedCommand` is passed so the pin decision can see THROUGH `npm run dev` to the script it
        // actually runs (report 26a8e81c): a Node server behind a pm script used to get Vite's
        // `--port … --strictPort`, which it ignores, and the health check then watched the wrong port.
        disableDevServerAutoOpen(pinDevServerPort(ensureHostBinding(strippedForResolve, framework, resolvedCommand), port, framework, resolvedCommand)),
      );
      // LOAD .env INTO THE DEV-SERVER ENV : a Drizzle/Express app that reads
      // process.env.DATABASE_URL directly (no dotenv) crashes on boot even though .env holds the value —
      // the launch never loaded it. Auto-export every KEY=value from .env into the process env before
      // starting, so ANY app (dotenv or not) sees its env. `set -a` auto-exports; sourcing is guarded with
      // `2>/dev/null || true` so a malformed user line can never abort the launch (worst case = today's
      // behaviour). Kill switch: AGENTV3_DEVSERVER_LOAD_DOTENV=off.
      if ((process.env.AGENTV3_DEVSERVER_LOAD_DOTENV ?? '').trim().toLowerCase() !== 'off') {
        devCommand = `set -a; if [ -f .env ]; then . ./.env 2>/dev/null || true; fi; set +a; ${devCommand}`;
      }
      // E6 — FAST PATH: if a healthy dev server is ALREADY bound on this port and package.json hasn't
      // changed, skip the whole config-patch → pre-kill → launch → 25s port-wait → recovery sequence.
      // A managed preview re-runs `npm run dev` on every update_preview; a running Vite/Next server
      // already reflects file edits via HMR, so relaunching just re-pays ~25s+ for nothing. Both checks
      // are real sandbox probes (a false "up"/"fresh" is impossible), and on ANY doubt we fall through
      // to the full, proven sequence below — never worse than today. AGENTV3_DEVSERVER_FASTPATH=off bypasses.
      // ARM THE KEEPALIVE — from ONE place, so a path cannot quietly skip it.
      //
      // ROOT CAUSE . The watchdog was armed only after a FRESH
      // launch. The fast path below — "already healthy on port N, reused it" — returned a healthy
      // verdict and armed nothing, so a server we adopted rather than started had no keepalive at all.
      // It then died mid-build with nothing watching, the preview went to the host's closed-port page,
      // and the platform spent an LLM repair pass concluding "the app itself is fine; it just needed
      // the dev server restarted". Three times, in one build.
      //
      // Restarting well was the second half of that fix. This is the first half: not needing to.
      const armKeepalive = async (livePort: number): Promise<void> => {
        await sandbox.commands
          .run(devServerWatchdogCommand({ port: livePort, runCommand: devCommand, cwd: WORKSPACE_ROOT }), { timeoutMs: 15_000 })
          .catch(() => null); // best-effort: every reactive net still stands if detaching is refused
      };

      if (process.env.AGENTV3_DEVSERVER_FASTPATH !== 'off') {
        const alreadyUp = await sandbox.commands.run(buildPortWaitCommand(port, 2), { timeoutMs: 6000 })
          .then((r) => r.stdout.includes('PORT_UP')).catch(() => false);
        if (alreadyUp) {
          const stale = await sandbox.commands.run(buildDepsStaleCheckCommand(), { cwd: WORKSPACE_ROOT, timeoutMs: 8000 })
            .then((r) => r.stdout.includes('STALE')).catch(() => false);
          // A package installed after the running server pre-bundled its dependencies :
          // the server keeps serving the OLD copy, so it is relaunched with its cache cleared.
          const prebundleStale = await sandbox.commands.run(buildPrebundleStaleCheckCommand(), { cwd: WORKSPACE_ROOT, timeoutMs: 8000 })
            .then((r) => r.stdout.includes('PREBUNDLE_STALE')).catch(() => false);
          if (prebundleStale) {
            await sandbox.commands.run(`rm -rf ${VITE_PREBUNDLE_DIR}`, { cwd: WORKSPACE_ROOT, timeoutMs: 15_000 }).catch(() => null);
            console.log('[E2B] a dependency changed after the dev server pre-bundled its packages — relaunching it');
          }
          if (shouldSkipDevServerLaunch(alreadyUp, stale, prebundleStale, devCommandForcesRestart(command))) {
            const boundPort = port;
            // A server we ADOPTED needs the keepalive exactly as much as one we started — arguably
            // more, since nobody in this process has been watching it so far.
            await armKeepalive(boundPort);
            // A server we ADOPTED is as much a proven launch as one we started — this command, on this
            // port, is serving right now. Recording it here too is what stops the revival recipe from
            // depending on which of the two paths a build happened to take. See devServerLaunchLog.ts.
            recordDevServerLaunch(workspaceId, command, boundPort);
            return { exitCode: 0, stdout: `[health-check] dev server already healthy on port ${boundPort} — reused it (no relaunch; edits apply via HMR).\n${devServerHealthLine(true, boundPort)}`, stderr: '' };
          }
        }
      }
      // Pin the port so the server binds EXACTLY `port` (or fails loudly) instead of
      // silently drifting to 5174 when 5173 is busy — the drift is what made the
      // preview connect to a dead port and the build loop until the time-limit cap.
      // Strip the agent's own `… &` / `nohup … &` FIRST: E2B already backgrounds this
      // command, and a self-backgrounded vite is orphaned + reaped (prints "Killed" right
      // after "ready") — the root cause of the preview-restart loop and BUILD_TIMEOUT.
      // disableDevServerAutoOpen: stop Vite/CRA from spawning `xdg-open` (absent in the headless
      // sandbox) — that ENOENT can crash the server right after "ready" and leave the preview dead.
      // redirectDevServerOutput: send the server's output to a FILE (not the live SDK stream) so that
      // when we disconnect below, vite writing its next log line can't SIGPIPE-kill itself — the real
      // "vite dies on 5173 while a silent node server survives on 3333" reaping seen in the build report.
      // DETERMINISTIC PREVIEW-HOST GATE: before a Vite dev server starts, guarantee its config allows
      // the E2B preview host. Even with the write-time backstop (ToolDispatcher/ViteConfigGuard), a
      // config written BEFORE this safeguard existed would still 502 the preview with "Blocked
      // request … is not allowed". This last-line net reads the on-disk config and, only if it lacks
      // allowedHosts AND can be safely patched, writes it back — so the very next preview loads.
      // Best-effort: a read/write hiccup must never block the dev server from starting.
      // DETECTION-INDEPENDENT : patch whenever a vite config EXISTS on disk — NOT only
      // when the framework label is 'vite' or the command literally contains "vite". An IMPORTED app (or
      // any app whose dev script is just `npm run dev`) runs Vite with NEITHER signal, so its config was
      // being skipped here and the preview 502'd with "Blocked request … is not allowed" . The per-file exists() check below is the real gate — this whole block is a
      // cheap no-op (a handful of exists() probes) for a non-Vite app that has no vite config.
      {
        for (const cfg of ['vite.config.ts', 'vite.config.js', 'vite.config.mjs', 'vite.config.cjs', 'vite.config.mts', 'vite.config.cts']) {
          try {
            const full = `${WORKSPACE_ROOT}/${cfg}`;
            if (!(await sandbox.files.exists(full).catch(() => false))) continue;
            const current = await sandbox.files.read(full);
            const patched = ensureViteAllowedHosts(cfg, current);
            if (patched !== current) {
              await sandbox.files.write(full, patched);
              stdout += `\n[preview-host] patched ${cfg} to allow the E2B preview host (allowedHosts).`;
            }
            break; // only one vite config is loaded by Vite — stop at the first that exists
          } catch { /* best-effort — never block the dev server on a config patch */ }
        }
      }

      // ── THE PREVIEW BRIDGE (gap analysis 2026-09-10) ────────────────────────────────────────────
      // Give the LIVE preview the console the in-browser preview has had since August.
      //
      // THE GAP: the console mirror was built into the document ReactPreview.ts generates, so it
      // existed only for the in-browser render. The Live preview — the app running for real, on a
      // real machine, with its real dependencies, which is where a runtime error matters MOST — sent
      // nothing back. A user watching their live app throw saw no rows, no error badge and no "Fix
      // with AI"; the only way to see the error was devtools, which is the thing this product exists
      // not to require.
      //
      // WHY HERE: the block immediately above already reads and rewrites a config file inside the
      // SANDBOX at this exact point, best-effort, to make the preview work. This is the same move on
      // the same seam, for the same reason, and it inherits the same properties: the DURABLE files
      // are untouched; a reboot or a second update_preview re-injects if the model rewrote the
      // document meanwhile; and any failure at all just means today's behaviour.
      //
      // 🔴 CORRECTION . The paragraph above used to carry a
      // third clause, asserting that a download and a publish never see the bridge either.
      // **The download and the publish DID see it.** Vite copies this very `index.html` into `dist/`,
      // `downloadDistFiles` reads `dist/` back verbatim, and that Map is what a publish uploads and
      // what the GitHub push writes into the user's own repository. So our ~18 KB of unminified
      // instrumentation shipped inside a page that is otherwise a few hundred bytes, visible in
      // View Source.
      //
      // That clause was not merely optimistic — it was the reason nobody looked, because it read like
      // a guarantee. It is removed above and recorded here, so the next reader knows it was checked
      // rather than wondering whether anyone ever had.
      //
      // 🔒 The bridge is now stripped on the THREE paths that could carry it into the user's real
      // code — ToolDispatcher's read_file (so the model never SEES a script it did not write), its
      // write path (so a model that reproduced it anyway cannot store it), and `downloadDistFiles`
      // (so a publish cannot ship it). All three, deliberately: making that branch unlikely is not
      // the same as making it impossible.
      //
      // ⚠️ The SANDBOX's own copy keeps its bridge, and must: it is the document the running dev
      // server serves, and the live preview's console mirror is the whole point of injecting it.
      //
      // Frameworks with no index.html (Next, Nuxt) simply get no bridge — an honest limit, not a
      // silent one: the panel says the live console is unavailable rather than showing an empty
      // drawer that implies the app printed nothing.
      if ((process.env.AGENTV3_PREVIEW_BRIDGE ?? '').trim().toLowerCase() !== 'off') {
        for (const doc of ['index.html', 'public/index.html']) {
          try {
            const full = `${WORKSPACE_ROOT}/${doc}`;
            if (!(await sandbox.files.exists(full).catch(() => false))) continue;
            const current = await sandbox.files.read(full);
            const bridged = injectPreviewBridge(current, 'live');
            if (bridged !== current) {
              await sandbox.files.write(full, bridged);
              stdout += `\n[preview-bridge] ${doc} now reports its console and failed network calls to the preview panel.`;
            }
            break; // one entry document is enough — the first that exists is the one being served
          } catch { /* best-effort — a console is never worth failing a dev server for */ }
        }
      }

      // Ensure dependencies are installed BEFORE starting the dev server. If the
      // scaffold/agent declared a new dep (e.g. tailwindcss) but node_modules is stale,
      // `npm run dev` crashes on boot ("Cannot find module 'tailwindcss'") and the preview
      // never comes up. Best-effort + only when actually stale, so a warm tree starts instantly.
      const depsStale = await sandbox.commands
        .run(buildDepsStaleCheckCommand(), { cwd: WORKSPACE_ROOT, timeoutMs: 10_000 })
        .then((r) => r.stdout.includes('STALE'))
        .catch(() => false);
      if (depsStale) {
        stdout += '\n[health-check] installing dependencies (package.json changed)…';
        const dep: { success: boolean; log: string; manifestNote?: string } = await this._npmInstall(sandbox, workspaceId).catch(() => ({ success: false, log: '' }));
        if (dep.manifestNote) stdout += `\n${dep.manifestNote}\n`;
        if (dep.success) {
          stdout += ' done.';
        } else {
          // Fix 40 (CoreUI retest 2026-07-07: "sh: 1: vite: not found"): "starting anyway" after a
          // FAILED install on a tree with NO node_modules is a guaranteed dead boot — the binaries
          // don't exist, and npm install's OWN error (the real root cause) was never surfaced. On a
          // first boot: stop honestly with the install log. On a warm tree (a re-install for a
          // changed package.json), the old binaries still exist, so starting is genuinely viable.
          const hasModules = await sandbox.commands
            .run(`test -d ${WORKSPACE_ROOT}/node_modules/.bin && echo HAS_BIN`, { timeoutMs: 5000 })
            .then((r) => r.stdout.includes('HAS_BIN')).catch(() => false);
          if (!hasModules) {
            const installTail = (dep.log || '').split('\n').slice(-25).join('\n');
            stdout += ` FAILED — and node_modules is empty, so the dev server cannot start.\n[health-check] npm install's own error is the root cause:\n${installTail || '(npm produced no log — it may have been killed: out of memory or a network failure)'}`;
            return { exitCode: 1, stdout, stderr };
          }
          stdout += ' (install reported errors — existing node_modules still present, starting anyway).';
        }
      }

      // Pre-kill any stale dev server still holding this port from a previous
      // attempt (now reliable — tries fuser/lsof/ss, not a Vite-blind pkill).
      await sandbox.commands.run(buildPreKillPortCommand(port), { timeoutMs: 5000 })
        .catch(() => {});

      // Launch the dev server + a BOUNDED, CAUSE-SPECIFIC recovery loop (production-grade). Each round:
      // launch → poll the port (return the moment it's up) → if still down, read the dev server's own
      // log, classify the REAL failure, and apply the ONE correct recovery — reinstall a missing dep,
      // free a busy port, STOP on a code error the agent must fix (a restart can never help it), or
      // plain-retry a transient crash. This replaces the old single blind restart and yields an HONEST
      // root cause when it still can't come up (instead of a generic "check the logs").
      let lastLaunchPid: number | undefined;
      const launchAndWait = async (seconds: number): Promise<boolean> => {
        const h = await sandbox.commands.run(devCommand, {
          cwd: WORKSPACE_ROOT, background: true,
          onStdout: s => { stdout += s; }, onStderr: s => { stderr += s; },
        });
        lastLaunchPid = typeof (h as { pid?: unknown }).pid === 'number' ? (h as { pid: number }).pid : undefined;
        const w = await sandbox.commands.run(buildPortWaitCommand(port, seconds), { timeoutMs: (seconds + 5) * 1000 })
          .catch(() => ({ stdout: 'PORT_DOWN' } as { stdout: string }));
        await h.disconnect().catch(() => {});
        const up = w.stdout.includes('PORT_UP');
        // ARM THE KEEPALIVE the moment the port is genuinely up — the sibling of the Postgres watchdog
        // above, for the same root cause. The Shiv Medical Store report (2026-08-10) showed a dev server
        // that started fine and was simply GONE ~4 minutes later, with no error in its log to classify,
        // twice; the sandbox had reaped it. Bounded (see devServerWatchdogCommand) so a server dying of
        // a real code error is never restarted forever. Best-effort: if nohup/setsid cannot detach in
        // this sandbox, every existing reactive net still stands.
        if (up) await armKeepalive(port);
        return up;
      };
      const readDevLog = async (): Promise<string> =>
        sandbox.commands.run(`cat ${DEV_SERVER_LOG_PATH} 2>/dev/null | tail -80`, { cwd: WORKSPACE_ROOT, timeoutMs: 5000 })
          .then((r) => r.stdout).catch(() => '');

      let portUp = await launchAndWait(25);
      let devLog = '';
      let lastDiagnosis: DevServerDiagnosis | undefined;
      const MAX_RECOVERY = 2;
      for (let attempt = 1; !portUp && attempt <= MAX_RECOVERY; attempt++) {
        devLog = await readDevLog();
        // ROOT CAUSE : this used to call
        // planDevServerRecovery(devLog, attempt, MAX_RECOVERY), which escalates to `give_up` as soon as
        // `attempt >= maxAttempts`. With MAX_RECOVERY = 2 that made the LAST attempt do NOTHING: it was
        // diagnosed, then broke out before the recovery ran. So "2 recovery attempts" only ever performed
        // ONE action — and worse, the give_up branch printed the diagnosis detail verbatim, which for a
        // db_unreachable reads "provisioning PostgreSQL, writing DATABASE_URL, and retrying". The user was
        // told we were provisioning a database while we provisioned nothing. Announcing an action we do
        // not take is exactly the fake-success the second absolute rule forbids.
        // The escalation is now decided AFTER the loop (below), so every attempt inside it performs a real
        // recovery. `code_fix` still short-circuits — a source error fails identically on every restart.
        const failure = classifyDevServerFailure(devLog);
        const diag = failure.recovery === 'reinstall'
          ? undeclaredDevDependency(failure, devLog, await sandbox.files.read(`${WORKSPACE_ROOT}/package.json`).catch(() => null))
          : failure;
        lastDiagnosis = diag;
        if (diag.recovery === 'code_fix') {
          stdout += `\n[health-check] ${diag.detail}`;
          break;
        }
        // A LIVING server with a clean log is still starting — give it more time on the SAME process
        // before any restart .
        // A process that has exited answers PROC_GONE within a second, so a real crash restarts as before.
        if (shouldWaitOnStartingServer(diag.cause, lastLaunchPid)) {
          const w = await sandbox.commands
            .run(buildStillStartingWaitCommand(lastLaunchPid as number, port, STILL_STARTING_EXTRA_SECONDS), { timeoutMs: (STILL_STARTING_EXTRA_SECONDS + 5) * 1000 })
            .catch(() => ({ stdout: 'PORT_DOWN' } as { stdout: string }));
          if (w.stdout.includes('PORT_UP')) {
            await armKeepalive(port);
            portUp = true;
            stdout += `\n[health-check] the dev server was still starting (its process was alive and its log showed no error) — it came up after more time on the same process, with no restart.`;
            break;
          }
        }
        stdout += `\n[health-check] attempt ${attempt} — ${diag.detail}`;
        if (diag.recovery === 'reinstall') {
          // PARTIAL-INSTALL REPAIR : when the log proves ONE package
          // installed only partially (its own file could not resolve a sibling — e.g. lucide-react's
          // barrel importing ./icons/*.js that never landed), a plain `npm install` is a NO-OP: the
          // dependency is already in package.json and the directory already exists, so npm has nothing
          // to do and the next restart fails identically. The broken tree must be REMOVED first, or the
          // "heal" runs, reports success, and changes nothing — the fake-heal this rule forbids.
          if (diag.corruptPackage && /^(?:@[\w.-]+\/)?[\w.-]+$/.test(diag.corruptPackage)) {
            await sandbox.commands
              .run(`rm -rf ${WORKSPACE_ROOT}/node_modules/${diag.corruptPackage}`, { cwd: WORKSPACE_ROOT, timeoutMs: 30_000 })
              .catch(() => { /* best-effort — the reinstall below still runs */ });
            stdout += ` (removed the incomplete "${diag.corruptPackage}" so it reinstalls cleanly)`;
          }
          const dep: { success: boolean; log: string; manifestNote?: string } = await this._npmInstall(sandbox, workspaceId).catch(() => ({ success: false, log: '' }));
          if (dep.manifestNote) stdout += `\n${dep.manifestNote}\n`;
          stdout += dep.success ? ' (dependencies reinstalled).' : ' (reinstall reported errors — retrying anyway).';
        }
        // DB reaped/never-started : a from-scratch Prisma+Postgres app can
        // preview many minutes after the build began, by which point the sandbox Postgres has been reaped —
        // `npm run dev` then crashes on boot with P1001 and a blind restart can never revive it. Restart the
        // DB itself (provisionBackend is idempotent: it re-runs `pg_ctlcluster … start` in the same sandbox,
        // fast when Postgres is already installed) BEFORE relaunching, so the dev server can connect. The
        // .env DATABASE_URL written when the DB was first provisioned still points at the same local Postgres.
        if (diag.recovery === 'reprovision_db') {
          try {
            const prov = await this.provisionBackend(workspaceId, ['db']);
            // FIRST-TIME provision : a from-scratch Drizzle/Express app was never
            // provisioned, so there is no DATABASE_URL anywhere. provisionBackend restarted Postgres AND
            // returned the URL — write it into .env (merge, preserving the user's other vars) so the app can
            // read it. For a previously-provisioned app whose DB was merely reaped, .env already has the same
            // URL and this merge is a harmless no-op. The relaunch below loads .env into the dev-server env.
            const url = prov?.envVars?.DATABASE_URL;
            if (url) {
              const envPath = `${WORKSPACE_ROOT}/.env`;
              const current = await sandbox.files.read(envPath).catch(() => '');
              await sandbox.files.write(envPath, mergeEnvVar(current, 'DATABASE_URL', url)).catch(() => {});
            }
            // Report verified database reachability, not merely the presence of a URL.
            stdout += ` ${provisionOutcomeNote({ verified: prov?.dbVerified === true, failure: prov?.dbVerifyFailure ?? 'no-output' })}`;
          } catch (error) {
            rethrowSandboxRecoveryUnavailable(error);
            stdout += ' (PostgreSQL provision reported errors — retrying anyway).';
          }
        }
        // Free the port before every restart (reinstall / kill_port_retry / plain_retry all need it clean)
        // — AND, when the log named a DIFFERENT port as the occupied one, free that one too. Without it
        // the recovery frees the port we watch while the orphan sits on the port the app actually binds,
        // so every attempt reproduces the same EADDRINUSE and "recovery exhausted" is guaranteed before
        // the first restart runs . conflictPort is read from the error text
        // only, and never names an infrastructure port we must not kill (PROTECTED_PORTS).
        const killPorts = diag.conflictPort && diag.conflictPort !== port ? [port, diag.conflictPort] : port;
        await sandbox.commands.run(buildPreKillPortCommand(killPorts), { timeoutMs: 5000 }).catch(() => {});
        portUp = await launchAndWait(20);
      }
      // Attempts are spent and the server is still down: NOW escalate to give_up, with a detail that
      // states the terminal truth instead of the "here is what I am about to do" text the loop used.
      if (!portUp && lastDiagnosis && lastDiagnosis.recovery !== 'code_fix') {
        lastDiagnosis = planDevServerRecovery(devLog, MAX_RECOVERY + 1, MAX_RECOVERY);
      }

      // The dev server's output goes to a FILE (redirectDevServerOutput), so read it for drift detection
      // instead of the live stream (intentionally empty now). Best-effort — fall back to the pinned port.
      if (!devLog) devLog = await readDevLog();
      if (devLog) stdout += devLog;

      // SOURCE OF TRUTH for the preview: the port the server ACTUALLY bound (parsed from its own output),
      // not the assumed default. If it drifted despite pinning, preview the REAL port so update_preview
      // can never aim at the wrong one.
      const boundPort = detectDevPort(devLog || stdout, port);
      // Re-probe the REAL bound port whenever it drifted from the assumed one — NOT only when the
      // assumed port already read UP. The old `portUp &&` guard meant a drifted-but-healthy server
      // whose assumed port was down was reported DOWN forever (the agent then never published the
      // working port). The re-probe can only ever UPGRADE portUp to true — it can never mark a
      // healthy server down — so this is safe. (root-cause helper: shouldReprobeBoundPort.)
      if (shouldReprobeBoundPort(port, boundPort)) {
        const reUp = await sandbox.commands.run(buildPortWaitCommand(boundPort, 10), { timeoutMs: 15_000 })
          .catch(() => ({ stdout: 'PORT_DOWN' } as { stdout: string }));
        if (reUp.stdout.includes('PORT_UP')) portUp = true;
      }
      // FALSE-POSITIVE GUARD (Fix 42, report 2026-07-11): the port-wait's first probe is `nc -z` (a
      // pure TCP-open check), so a stale/zombie process or the sandbox proxy holding the port reads as
      // "PORT_UP" even when the dev log screams `sh: 1: vite: not found` (the runner never started).
      // That shipped a false "dev server is UP" + "preview verified renders correctly". When the log
      // shows the RUNNER BINARY was not found, demand a REAL HTTP response before trusting the port —
      // a genuinely-serving prior attempt answers HTTP (stays UP); a stale TCP port does not (honest
      // DOWN with the real reason). Only triggers on the runner-missing signal, so a normal healthy
      // build is never affected.
      if (portUp && devServerRunnerMissing(devLog || stdout)) {
        const httpOk = await sandbox.commands.run(buildHttpLivenessCommand(boundPort), { timeoutMs: 6000 })
          .then((r) => r.stdout.includes('HTTP_OK')).catch(() => false);
        if (!httpOk) {
          portUp = false;
          lastDiagnosis = { cause: 'missing_module', recovery: 'code_fix', detail: `The dev-server runner (e.g. vite) was "not found" and nothing is serving real HTTP on port ${boundPort} — the port was only held by a stale/unrelated process. The app's dependencies did not install correctly (ensure the framework CLI is in devDependencies and the install completed).` };
        }
      }
      // SMART PORT SWITCH — before declaring the server dead, look where else it might be.
      //
      // Everything above needs the server to cooperate: pinning needs the launch to go through the
      // managed path, and detectDevPort needs a recognisable announcement in the log. When neither
      // holds, `boundPort` is just the port we ASSUMED, and one failed probe of it condemns a server
      // that may be perfectly healthy one port away.
      //
      // That is the 2026-08-15 report exactly: the model launched the server itself with a piped
      // command (so pinning correctly skipped it), the app came up on 3000, the framework had been
      // read as `vite-react` so the platform watched 5173, and a working app was reported dead — after
      // which the model spent ten minutes trying to move the working server to the port we wanted.
      //
      // It runs ONLY when the expected port is already down, so a healthy build pays nothing, and it
      // is ONE command for all candidates because a bare `ls` on that build's degraded sandbox took
      // 116 seconds — a probe per port could outlast the build itself.
      let livePort = boundPort;
      if (shouldSweep(portUp)) {
        const found = await sandbox.commands
          .run(buildPortSweepCommand(portCandidates(boundPort)), { timeoutMs: 30_000 })
          .then((r) => parsePortSweep(r.stdout))
          .catch(() => null);
        if (found !== null) {
          // A REAL HTTP responder — the same standard the Fix-42 guard demands, so a stale TCP holder
          // cannot promote itself here either.
          portUp = true;
          livePort = found;
          /**
           * Ask the app which of its OWN ports this is before announcing that it "moved" — the sweep's
           * summary used to assert a move on every full-stack app . One bounded
           * read of package.json, and only on the sweep path, which already only runs when the expected
           * port missed; a healthy build still pays nothing. Unreadable ⇒ null ⇒ today's wording.
           */
          const appPorts = await sandbox.files
            .read(`${WORKSPACE_ROOT}/package.json`)
            .then((raw) => appPortsFrom({ 'package.json': raw }))
            .catch(() => null);
          stdout += `\n${sweepFoundSummary(boundPort, found, appPorts)}`;
        }
      }
      // Honest health line: the verified port when UP, the REAL root cause when DOWN.
      stdout += `\n${devServerHealthLine(portUp, livePort, portUp ? undefined : (lastDiagnosis ?? classifyDevServerFailure(devLog)))}`;
      // Only a launch that came UP is evidence. A failed one must leave no trace, or a later revival
      // would faithfully replay the command that did not work.
      if (portUp) recordDevServerLaunch(workspaceId, command, livePort);

      return { exitCode: portUp ? 0 : 1, stdout, stderr };
    }

    // REGULAR command with DEAD-SANDBOX recreate-retry (root-cause fix for the "81 commands died on a
    // reaped sandbox for 21 min" build): on a dead-sandbox signal, evict + recreate ONCE (getSandbox
    // replays the cached source files onto the fresh sandbox) and retry — so a mid-build sandbox death
    // is invisible instead of a corpse grind. A normal nonzero program exit is returned as-is and NEVER
    // triggers a recreate (isDeadSandboxSignal distinguishes a dead sandbox from a failed command).
    // A backgrounded long-lived-server smoke check (`npm run server & sleep; curl …`) holds the E2B
    // pipe and would otherwise block the FULL 300s command timeout (deadline_exceeded) before returning
    // — two of these burned ~10 min in deep-test App #7/#8/#9. Cap ONLY that narrow pattern so the held
    // server is killed early and the agent moves on ~270s sooner; every other command keeps the normal
    // timeout (the detector is deliberately narrow and never shortens a legit build/install/dev command).
    const cmdTimeoutMs = backgroundedServerSmokeCheckMs(command) ?? COMMAND_TIMEOUT_MS;
    let sb = sandbox;
    let priorRunMs = 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      const t0 = Date.now();
      try {
        const result = await sb.commands.run(command, { cwd: WORKSPACE_ROOT, timeoutMs: cmdTimeoutMs });
        // DEGRADED-SANDBOX CHECK — the failure mode the dead-sandbox detector cannot see.
        //
        // Everything in the catch block below answers "did this FAIL like a dead sandbox?". The
        // 2026-08-15 report failed in the opposite way: every command SUCCEEDED, and `ls -la` took 97
        // and 116 seconds while a `timeout 10` command took 129. Nothing errored, so nothing was
        // evicted, and 36 minutes were spent on a machine where listing a directory cost two minutes.
        //
        // Only TRIVIAL commands are measured, and only on SUCCESS: their runtime is evidence about the
        // machine rather than the work, which is what makes this safe to act on. The sandbox is then
        // dropped exactly as a dead one is — the next getSandbox creates a fresh one and replays the
        // cached files, a path in production since 2026-07-05 rather than a new one invented here.
        if (recordCommandLatency(this._latency, command, Date.now() - t0) && this.sandboxes.get(workspaceId) === sb) {
          this._dropSandbox(workspaceId);
          this._latency = newSandboxLatencyState(); // the fresh sandbox starts with a clean record
        }
        return { exitCode: result.exitCode, stdout: result.stdout, stderr: result.stderr, timing: { sandboxMs, runMs: priorRunMs + Date.now() - t0 } };
      } catch (err: any) {
        // A non-zero exit REJECTS here (E2B CommandExitError) — recover the REAL exit code so a genuine
        // command failure (tsc exit 2) is reported honestly, not flattened to the -1 dead-sandbox sentinel.
        const realExit = resolveThrownCommandExit(err);
        const dead = isDeadSandboxSignal({ exitCode: realExit, durationMs: Date.now() - t0, stdout: err?.stdout, stderr: err?.stderr, errorMessage: err?.message });
        if (attempt === 0 && dead && this.sandboxes.get(workspaceId) === sb) {
          this._dropSandbox(workspaceId); // drop the reaped sandbox reference and its derived state
          priorRunMs += Date.now() - t0; // the attempt that died is still command time, not ours
          const recreateStartedAt = Date.now();
          try { sb = await this.getSandbox(workspaceId); sandboxMs += Date.now() - recreateStartedAt; continue; } // recreate (replays source) + retry once
          catch (recoveryError) {
            rethrowSandboxRecoveryUnavailable(recoveryError);
            /* Other reconnect failures retain the original command diagnostics below. */
          }
        }
        // Each channel keeps its OWN real content — `err.stderr || err.message` used to replace an
        // empty stderr with "exit status 2" even when the real diagnostics sat in stdout (tsc prints
        // type errors to STDOUT), which is how Publish showed a bare exit-status for five days.
        const thrown = thrownCommandOutput(err);
        return { exitCode: realExit, stdout: thrown.stdout, stderr: thrown.stderr, timing: { sandboxMs, runMs: priorRunMs + Date.now() - t0 } };
      }
    }
    return { exitCode: -1, stdout: '', stderr: 'sandbox unavailable after recreate attempt' };
  }

  async browseUrl(workspaceId: string, url: string, opts?: { recordConsole?: boolean }): Promise<{ html: string; painted?: boolean; source?: 'browser' | 'curl'; style?: RenderStyleEvidence }> {
    const sandbox = await this.getSandbox(workspaceId);

    // Ensure the shared Playwright install (same one the screenshot path uses) has been kicked
    // off, then wait briefly for it. This method used to run `node -e "require('playwright')"`
    // from WORKSPACE_ROOT with no PLAYWRIGHT_BROWSERS_PATH — but Playwright lives under TOOLS_DIR,
    // not the workspace, so the require ALWAYS failed and browseUrl silently degraded to a curl of
    // the static HTML shell. The preview self-check then only ever saw the un-hydrated shell (never
    // the client-rendered DOM), which made it both rubber-stamp broken apps and "heal" working ones.
    // Bounded so a slow/failed install degrades to curl instead of hanging the self-check.
    if (!this._playwrightReady.has(workspaceId)) {
      this._kickoffPlaywright(sandbox, workspaceId);
    }
    const ready = await Promise.race([
      this._playwrightReady.get(workspaceId)!,
      new Promise<boolean>(resolve => setTimeout(() => resolve(false), 60_000)),
    ]).catch(() => false);

    if (ready) {
      // Rendered DOM via the real headless browser. Runs from TOOLS_DIR (where playwright is
      // installed) with PLAYWRIGHT_BROWSERS_PATH set, exactly like the screenshot scripts — so
      // `require('playwright')` resolves and Chromium actually launches.
      // waitUntil MUST NOT be 'networkidle' for a Vite/CRA dev server: its HMR WebSocket stays open
      // forever, so the network is NEVER idle → goto times out at 15s and p.content() captures the
      // un-hydrated shell (root #root empty) — the exact false "Present: none" from deep-test build #2.
      //
      // WAIT FOR THE APP TO PAINT, NOT FOR A CLOCK . The previous fix
      // for that was `waitForTimeout(1800)` — a guess, and a guess has exactly one failure mode: an app
      // that takes longer than the guess is snapshotted BLANK. PreviewVerify then reads the empty
      // `<div id="root"></div>` and declares "a runtime error likely crashed it before render", the
      // build launches a repair pass for a bug that does not exist, the repair restarts the dev server,
      // the preview really does go down for a while, and the next check may snapshot early again. That
      // loop is what turned a 7-minute app into a 34-minute build.
      //
      // The condition replaces the clock: poll until the mount root actually has content, up to a
      // bounded deadline. A fast app is snapshotted SOONER than the old fixed sleep; a slow one is no
      // longer libelled. Whether it ever painted is reported, because "I looked and nothing had
      // painted" and "the app crashed" are different facts and only one of them is a defect.
      // ⚠️ THE SCRIPT GOES TO A FILE, NOT `node -e "…"` (root cause proven 2026-08-19).
      //
      // This was a double-quoted shell string with `${JSON.stringify(url)}` inside it. JSON.stringify
      // emits DOUBLE quotes, so the URL closed the shell string and node received a fragment:
      //
      //     [eval]:2  const t=https://abc123.e2b.app;  SyntaxError: Unexpected token ':'
      //
      // Reproduced exactly, in a shell, before this was changed — it is not a reading of the code.
      // There is no URL for which it worked, so THE BROWSER PATH HAS NEVER RUN: every call landed in
      // the `source: 'curl'` fallback below, which is the platform's own documented
      // `PREVIEW_UNVERIFIED` — "fetched without running its JavaScript". The fallback is what kept it
      // invisible. Apply the same rendering checks across browser lanes.
      // Unique per call, for the same reason downloadDistFiles is (see its comment): a fixed name is
      // shared by every run in a sandbox that lives for days, and it only has to become un-writable
      // once for every later browse to fail. A browse that fails here falls back to the curl path,
      // which is PREVIEW_UNVERIFIED — the quiet failure that hid TWO successive bugs in this exact
      // function. ⚠️ The DIRECTORY is not a detail: it must be TOOLS_DIR, or `require('playwright')`
      // cannot resolve and this path fails 100% of the time. See `toolsScriptPath`.
      const browsePath = toolsScriptPath('browse'); // TOOLS_DIR, never /tmp — see toolsScriptPath.
      //
      // 🎧 AND IT LISTENS . This navigation is the one
      // the platform makes on essentially every build; attaching the SHARED listeners costs nothing
      // (the browser is already launching) and is what turns `RUNTIME_UNCHECKED` back into a real
      // measurement instead of the structural default. The listeners must be attached BEFORE `goto`,
      // or the errors thrown while the page loads — precisely the ones that break an app — are missed.
      //
      // 🔒 THE SESSION MARKER IS GATED ON `painted`, AND THAT GATE IS LOAD-BEARING. `getConsoleErrors`
      // reports `captured:true` when the log FILE exists, and `provenFromTimeline` reads the resulting
      // `RUNTIME_VERIFIED` as "the app ran in a real browser". A browser that loaded a 404 page has a
      // perfectly clean console, so marking the session unconditionally would let a dead preview earn
      // a render proof. Painted ⇒ the app's own mount root had content ⇒ the app really ran.
      // An error is recorded either way: a crash that prevents paint is exactly what must be reported.
      const playwrightBody = browsePageScript(url, { recordConsole: opts?.recordConsole !== false && browseConsoleCaptureEnabled() });
      await sandbox.files.write(browsePath, playwrightBody);
      // 🔴 NO `2>/dev/null`, AND NO `.catch(() => null)` — both discarded the only explanation there
      // would ever be. The SDK REJECTS on a non-zero exit and carries the command's real stdout /
      // stderr / exitCode ON THE ERROR, which is exactly what `commandFailureResult` exists to keep
      // (see sandboxCommandError.ts — centralised for the npm-install path and never applied to the
      // browser ones). Stderr was never on stdout to begin with, so keeping it cannot corrupt the
      // HTML this parses. The fallback below is honest about NOT having seen the app; it was silent
      // about WHY, so a browser that could not launch at all looked identical to a slow SPA.
      const playwrightScript = `PLAYWRIGHT_BROWSERS_PATH=${TOOLS_DIR}/.browsers node ${browsePath}`;
      const pw = await sandbox.commands.run(playwrightScript, {
        cwd: TOOLS_DIR, timeoutMs: BROWSE_PAINT_DEADLINE_MS + 20_000,
      }).catch((err: unknown) => commandFailureResult(err));
      if (pw.exitCode === 0 && pw.stdout.trim()) {
        const { painted, html } = splitPaintMarker(pw.stdout);
        // The style line precedes the paint marker, so it is never inside `html`; it is read from the raw stdout.
        const { style } = splitStyleMarker(pw.stdout);
        return { html, painted, source: 'browser', style };
      }
      const browseWhy = commandLogTail(pw, 4);
      if (browseWhy) {
        console.error(`[E2BActuator] browseUrl fell back to curl for ${workspaceId} — the browser did not answer: ${browseWhy.slice(0, 300)}`);
      }
    }

    // Fallback: raw HTML via curl (static shell only — no client-rendered DOM).
    //
    // `source: 'curl'` is the important part of this return, not the html. For ANY single-page app the
    // static shell is `<div id="root"></div>` and nothing else — so judged by the same rules as a real
    // browser snapshot, a perfectly healthy React app looks exactly like one that crashed on mount.
    // Every caller must treat an un-painted curl snapshot as "we could not see the app", never as
    // evidence against it.
    const result = await sandbox.commands.run(
      `curl -s -L --max-time 20 -A "Mozilla/5.0" "${url}" 2>/dev/null | head -c 30000`,
      { cwd: WORKSPACE_ROOT, timeoutMs: 30_000 }
    );
    return { html: result.stdout || result.stderr, painted: false, source: 'curl' };
  }

  async getPortUrl(workspaceId: string, port: number): Promise<string> {
    const sandbox = await this.getSandbox(workspaceId);
    return `https://${sandbox.getHost(port)}`;
  }

  /**
   * Scan the RENDERED page and return every visible element with the facts needed to locate it in the
   * source: its class string (greppable verbatim), text, position, computed colours, and the
   * `data-nbai-src` stamp when the preview provides one.
   *
   * WHY : the agent could screenshot a page but had no pixel→file path, so
   * a request to remove a small green dot became ~30 blind greps over 20 minutes and then a destructive
   * guess. This is the missing half — see UiElementFinder.ts for the matching + the honest
   * proof-of-absence. Bounded and best-effort: an unavailable browser returns an empty list, and the
   * caller reports that honestly rather than pretending the element is absent.
   */
  async scanUiElements(workspaceId: string, url: string): Promise<{ elements: unknown[]; scanned: boolean }> {
    const sandbox = await this.getSandbox(workspaceId);
    if (url) this._lastBrowserUrl.set(workspaceId, url);
    if (!this._playwrightReady.has(workspaceId)) this._kickoffPlaywright(sandbox, workspaceId);
    const ready = await Promise.race([
      this._playwrightReady.get(workspaceId)!,
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 60_000)),
    ]).catch(() => false);
    // NO BROWSER ⇒ scanned:false, NOT "no elements". The difference matters: an empty list from a real
    // scan is evidence the thing is absent; an empty list from a failed scan is evidence of nothing.
    if (!ready) return { elements: [], scanned: false };

    // domcontentloaded + settle, never networkidle: a Vite dev server's HMR socket never goes idle, so
    // networkidle times out and captures the un-hydrated shell (the exact false-negative that made the
    // preview self-check report "Present: none" for every React build).
    // Same shell-quoting root cause as browseUrl above — `${JSON.stringify(url)}` inside a
    // double-quoted `node -e "…"` closed the string, so this screenshot script has never run either.
    // Proven by reproducing the exact shape in a shell, not by reading it. The script goes to a file.
    // Unique per call — same reasoning as browseUrl and downloadDistFiles above.
    // ⚠️ IN TOOLS_DIR, never /tmp: it shared browseUrl's SECOND bug too (see `toolsScriptPath`), so
    // after the quoting was fixed this had still never run — for a different reason, silently.
    const shotPath = toolsScriptPath('shot'); // TOOLS_DIR, never /tmp — see toolsScriptPath.
    await this._ensureBrowserDaemon(sandbox, workspaceId);
    const shotBody = uiScanScript(url);
    await sandbox.files.write(shotPath, shotBody);
    // Same correction as browseUrl above: keep the reason. `scanned: false` was already the honest
    // answer, but on its own it cannot tell "this page has no elements" from "the browser never
    // started" — and the second one is a platform outage that would otherwise look like a simple app.
    const script = `PLAYWRIGHT_BROWSERS_PATH=${TOOLS_DIR}/.browsers node ${shotPath}`;
    const run = await sandbox.commands.run(script, { cwd: TOOLS_DIR, timeoutMs: 30_000 })
      .catch((err: unknown) => commandFailureResult(err));
    if (run.exitCode !== 0) {
      const why = commandLogTail(run, 4);
      console.error(`[E2BActuator] element scan did not run for ${workspaceId}${why ? ` — ${why.slice(0, 300)}` : ''}`);
      return { elements: [], scanned: false };
    }
    // File first, stdout second — a warm sandbox still holds the old script, which writes no file.
    const scanRaw = await sandbox.files
      .read(`${TOOLS_DIR}/last-scan.json`)
      .then((t) => String(t ?? '').trim())
      .catch(() => '');
    const raw = scanRaw || run.stdout.trim();
    if (!raw) return { elements: [], scanned: false };
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? { elements: parsed, scanned: true } : { elements: [], scanned: false };
    } catch {
      // `scanned: false` is the honest answer and always was — it says "we did not see", not "there is
      // nothing there". Kept deliberately: the caller already treats the two differently, and the fix
      // above is what makes this branch rare rather than routine on a complex app.
      return { elements: [], scanned: false };
    }
  }

  async screenshot(workspaceId: string, url: string, viewport?: { width: number; height: number }): Promise<{ base64: string; mimeType: 'image/png' }> {
    const sandbox = await this.getSandbox(workspaceId);
    usageTracker.record(workspaceId, 'screenshot');
    if (url) this._lastBrowserUrl.set(workspaceId, url);
    const vw = viewport?.width ?? 1280;
    const vh = viewport?.height ?? 720;

    // Ensure playwright background install has been kicked off
    if (!this._playwrightReady.has(workspaceId)) {
      this._kickoffPlaywright(sandbox, workspaceId);
    }

    // Wait up to 90 s for the install to complete (it runs in parallel with coding steps)
    const ready = await Promise.race([
      this._playwrightReady.get(workspaceId)!,
      new Promise<boolean>(resolve => setTimeout(() => resolve(false), 90_000)),
    ]);

    if (!ready) {
      throw new Error(
        'Playwright not ready yet (still installing or failed). ' +
        'Ask the agent to run: npm install playwright && npx playwright install chromium'
      );
    }

    // Prefer the SHARED persistent browser (CDP) so the screenshot reflects the
    // same session the agent's browser_action hands have been driving. Falls back
    // to a fresh standalone browser if the daemon/CDP isn't reachable.
    // The PNG is read from a FILE, never stdout. commands.run caps stdout at 64KB (65536 bytes), so a
    // base64 screenshot past that was silently TRUNCATED to a corrupt image (the same 64KB cap that broke
    // browser_action loudly; here it failed quietly because raw base64 needs no JSON.parse). files.read
    // has no such cap. Returns '' when the file is missing, so an empty result falls through / throws.
    const readShotBase64 = async (): Promise<string> => {
      const bytes = await sandbox.files.read(`${TOOLS_DIR}/last-shot.png`, { format: 'bytes' }).catch(() => null);
      return bytes ? Buffer.from(bytes as Uint8Array).toString('base64') : '';
    };

    await this._ensureBrowserDaemon(sandbox, workspaceId).catch(() => {});
    const cdp = await sandbox.commands.run(
      `PLAYWRIGHT_BROWSERS_PATH=${TOOLS_DIR}/.browsers node ${TOOLS_DIR}/screenshot-cdp.js ${JSON.stringify(url)} ${vw} ${vh}`,
      { cwd: TOOLS_DIR, timeoutMs: 30_000 }
    ).catch(() => null);
    if (cdp && cdp.exitCode === 0) {
      const b64 = await readShotBase64();
      if (b64) return { base64: b64, mimeType: 'image/png' };
    }

    // Fallback: fresh standalone browser (clean session, but always works).
    // The `.catch` is what makes the message below REACHABLE. Without it the SDK's own rejection on a
    // non-zero exit escapes first, carrying a bare status line, and this crafted line — the one that
    // names what the browser actually said — could never run.
    const result = await sandbox.commands.run(
      `PLAYWRIGHT_BROWSERS_PATH=${TOOLS_DIR}/.browsers node ${TOOLS_DIR}/screenshot.js ${JSON.stringify(url)} ${vw} ${vh}`,
      { cwd: TOOLS_DIR, timeoutMs: 30_000 }
    ).catch((err: unknown) => commandFailureResult(err));

    if (!result.stdout || result.exitCode !== 0) {
      throw new Error(`Screenshot failed: ${(commandLogTail(result, 4) || result.stderr).slice(0, 300)}`);
    }

    const b64 = await readShotBase64();
    if (!b64) throw new Error('Screenshot produced no image file');
    return { base64: b64, mimeType: 'image/png' };
  }

  /** Launch the persistent browser daemon once and wait for its CDP port to open. */
  private async _ensureBrowserDaemon(sandbox: Sandbox, workspaceId: string): Promise<boolean> {
    const existing = this._browserDaemon.get(workspaceId);
    if (existing) return existing;

    const promise: Promise<boolean> = (async () => {
      // ONE BROWSER PER SANDBOX (failedbr #2495/#2496). This cache is per server process, and a sandbox outlives it:
      // it is paused, resumed and reached from a different Cloud Run instance on a later build, and the action retry
      // drops the cache after one failed action. Each time, a second `daemon.js` used to start — its Chromium cannot
      // bind the CDP port the first one holds, so it never answers, yet it never exits either (the script idles
      // forever). One whole headless browser leaked per occurrence, for the life of the sandbox. Now: a daemon that
      // already answers is reused, and a dead or hung one is killed before the fresh one starts.
      const pre = await sandbox.commands.run(browserDaemonPrecheckCommand(), { timeoutMs: 10_000 }).catch(() => ({ stdout: '' } as { stdout: string }));
      if (browserDaemonAlive(pre.stdout)) return true;
      // daemon.js is written during playwright install; rewrite defensively in case.
      await sandbox.files.write(`${TOOLS_DIR}/daemon.js`, BROWSER_DAEMON_SCRIPT).catch(() => {});
      await sandbox.commands
        .run(`PLAYWRIGHT_BROWSERS_PATH=${TOOLS_DIR}/.browsers node ${TOOLS_DIR}/daemon.js`, {
          cwd: TOOLS_DIR,
          background: true,
        })
        .catch(() => {});

      // Poll the CDP version endpoint until the browser is reachable (up to ~20 s)
      for (let i = 0; i < 20; i++) {
        const c = await sandbox.commands
          .run(`curl -s http://localhost:${CDP_PORT}/json/version || true`, { timeoutMs: 5000 })
          .catch(() => ({ stdout: '' } as any));
        if (c.stdout && c.stdout.includes('webSocketDebuggerUrl')) return true;
        await new Promise(r => setTimeout(r, 1000));
      }
      // The CDP port never opened. Report it HONESTLY as false, not the old optimistic `true`.
      // Returning true here (BENCHMARK #2, 2026-08-12) is exactly what made browser_action fail with a
      // bare "exit status 1": the action script then ran connectOverCDP() against a daemon that was not
      // there, its outer catch fired, and the model — told only "exit status 1" — went on to report
      // interactive features PASS that it had never actually driven.
      return false;
    })();

    this._browserDaemon.set(workspaceId, promise);
    // NEVER cache a FAILED daemon. The old code cached the optimistic `true` forever, so once the daemon
    // was (wrongly) marked ready every later browser_action reused it and kept failing — the report's two
    // consecutive exit-1s. Dropping the cache on a false/rejected result means the next call relaunches it.
    promise.then((ok) => { if (!ok) this._browserDaemon.delete(workspaceId); })
      .catch(() => { this._browserDaemon.delete(workspaceId); });
    return promise;
  }

  async browserAction(
    workspaceId: string,
    action: 'click' | 'type' | 'navigate' | 'scroll' | 'press' | 'wait' | 'hover' | 'double_click' | 'select_option' | 'click_xy' | 'type_text',
    args: { selector?: string; text?: string; url?: string; direction?: 'up' | 'down'; x?: number; y?: number },
  ): Promise<{ screenshot: string; result: string; cursorX?: number; cursorY?: number }> {
    const sandbox = await this.getSandbox(workspaceId);

    if (!this._playwrightReady.has(workspaceId)) this._kickoffPlaywright(sandbox, workspaceId);
    const ready = await Promise.race([
      this._playwrightReady.get(workspaceId)!,
      new Promise<boolean>(resolve => setTimeout(() => resolve(false), 120_000)),
    ]);
    if (!ready) {
      throw new Error('Playwright not ready yet (still installing or failed).');
    }

    if (args.url) this._lastBrowserUrl.set(workspaceId, args.url);
    const payload = browserActionPayload(action, args, this._lastBrowserUrl.get(workspaceId));
    // ONE attempt: ensure the CDP daemon is genuinely reachable, then drive the action against it.
    const attempt = async (): Promise<{ result: string; url?: string; screenshot: string; cursorX?: number; cursorY?: number }> => {
      await this._ensureBrowserDaemon(sandbox, workspaceId);
      const result = await sandbox.commands.run(
        `PLAYWRIGHT_BROWSERS_PATH=${TOOLS_DIR}/.browsers node ${TOOLS_DIR}/browser-action.js ${shellQuote(payload)}`,
        { cwd: TOOLS_DIR, timeoutMs: 30_000 },
      );
      if (!result.stdout || result.exitCode !== 0) {
        throw new Error(`Browser action failed: ${result.stderr.slice(0, 300) || 'the browser was not reachable'}`);
      }
      // THE META COMES FROM A FILE TOO, for the same reason the screenshot does — see the script.
      // stdout is capped at 64KB, and on a complex page a Playwright error dumps enough DOM context
      // into `result` to pass it. Read the file first; fall back to stdout only when there is no file,
      // which is what a sandbox still holding the OLD script looks like.
      const metaRaw = await sandbox.files
        .read(`${TOOLS_DIR}/last-action.json`)
        .then((t) => String(t ?? '').trim())
        .catch(() => '');
      const meta = parseActionMeta(metaRaw || result.stdout.trim());
      // The screenshot comes from a FILE, never stdout — stdout is capped at 64KB and a base64 PNG blows
      // past it, which is exactly what broke every interaction with "Unterminated string in JSON at
      // position 65536". files.read has no such cap. A missing file degrades to no image, never a throw.
      const shot = await sandbox.files.read(`${TOOLS_DIR}/last-action.png`, { format: 'bytes' }).catch(() => null);
      const screenshot = shot ? Buffer.from(shot as Uint8Array).toString('base64') : '';
      return { ...meta, screenshot };
    };

    // The one failure worth retrying: the CDP daemon was not reachable (the action script's OUTER catch,
    // exit 1). A genuine action error — a missing selector — never reaches here, because the script
    // returns it as `result:"ERROR: …"` with exit 0. `withDaemonRetry` drops the cached daemon so it is
    // RELAUNCHED, then retries exactly once. If it still fails it throws honestly, so the caller reports
    // the tool as unavailable rather than the model treating a bare exit-1 as licence to claim success.
    const parsed = await withDaemonRetry(attempt, () => { this._browserDaemon.delete(workspaceId); });

    const detail = parsed.url ? `${parsed.result} (now at ${parsed.url})` : parsed.result;
    return {
      screenshot: parsed.screenshot,
      result: detail,
      cursorX: typeof parsed.cursorX === 'number' ? parsed.cursorX : undefined,
      cursorY: typeof parsed.cursorY === 'number' ? parsed.cursorY : undefined,
    };
  }

  async getConsoleErrors(
    workspaceId: string,
    sinceMs: number,
  ): Promise<{ errors: { t: number; kind: string; text: string; stack?: string }[]; captured: boolean; lastSessionAt?: number }> {
    const sandbox = await this.getSandbox(workspaceId);
    let raw = '';
    try {
      raw = await withTimeout(sandbox.files.read(CONSOLE_LOG), 15_000, 'files.read(console)');
    } catch {
      // No CONSOLE_LOG (no live browser session was ever opened) / read stalled → we did NOT actually
      // capture the console. captured:false so the caller records "runtime unchecked", not a false clean.
      return { errors: [], captured: false };
    }
    const errors: { t: number; kind: string; text: string; stack?: string }[] = [];
    let lastSessionAt: number | undefined;
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const e = JSON.parse(trimmed);
        if (typeof e.t !== 'number') continue;
        // A stamped session marker (Q-2303): a browser looked at the app at `t`. Not an error.
        if (e.kind === 'session') { if (lastSessionAt === undefined || e.t > lastSessionAt) lastSessionAt = e.t; continue; }
        if (e.t > sinceMs) {
          errors.push({
            t: e.t,
            kind: String(e.kind || 'console'),
            text: String(e.text || ''),
            // Absent on every line an OLDER daemon wrote, and on every kind that never had one — so
            // it is read as optional rather than defaulted. "Not captured" must not become ''.
            ...(typeof e.stack === 'string' && e.stack ? { stack: e.stack } : {}),
          });
        }
      } catch { /* skip malformed line */ }
    }
    // 🔴 CAPTURED MEANS A BROWSER LOOKED IN THIS WINDOW (Q-2303, autopsy 8701aaa1 / c71e56de). It used to mean
    // "the log file exists" — and the file outlives the turn that wrote it (the sandbox resumes, the log is
    // append-only), so a window in which NO browser opened the app read as "the console was read and it was
    // clean". The builder believed it three times in one build and declared the game fixed while it threw 1,298
    // errors. An error in the window is first-hand evidence on its own; otherwise a stamped session must be in it.
    const captured = errors.length > 0 || (lastSessionAt !== undefined && lastSessionAt > sinceMs);
    // Cap to the most recent 20 to keep the AI prompt bounded.
    return { errors: errors.slice(-20), captured, ...(lastSessionAt !== undefined ? { lastSessionAt } : {}) };
  }

  /**
   * Seconds this instance has held a sandbox for the workspace, or null when it never created one
   * (a build served entirely from another instance's sandbox, or no sandbox at all). Null means
   * "not measured" — the report says exactly that rather than showing a zero that looks like a fact.
   */
  sandboxHeldSeconds(workspaceId: string): number | null {
    const started = this._sandboxStartedAt.get(workspaceId);
    if (!started) return null;
    return Math.max(0, Math.round((Date.now() - started) / 1000));
  }

  /**
   * How many sandboxes E2B says are RUNNING right now — the only number that reflects real spend.
   *
   * The Monitor used to derive this from our own durable records ("everything we did not pause
   * ourselves"), which counts a machine E2B paused at its own timeout, or killed, as though it were
   * still billing. See liveSandboxCount.ts for the screenshot that exposed it.
   *
   * Bounded and best-effort by construction: the pure counter walks at most MAX_SANDBOX_PAGES, each
   * page call is time-capped, and any failure yields a null count with a reason rather than a
   * reassuring zero. Never throws — an admin panel must not break over a cost tile.
   */
  async countRunningSandboxes(): Promise<LiveSandboxCount> {
    return countRunningSandboxes(async (nextToken?: string) => {
      // A fresh paginator per page: the SDK's own object carries the cursor, and re-creating it with
      // the token we were handed keeps this function honest about where it is in the walk.
      const paginator = Sandbox.list({
        ...(this.apiKey ? { apiKey: this.apiKey } : {}),
        query: { state: ['running'] },
        ...(nextToken ? { nextToken } : {}),
      });
      const items = await withTimeout(paginator.nextItems(), SANDBOX_LIST_TIMEOUT_MS, 'Sandbox.list');
      return { items: items as { state?: string | null }[], nextToken: paginator.hasNext ? paginator.nextToken : null };
    });
  }

  async getSandboxId(workspaceId: string): Promise<string | null> {
    const sandbox = this.sandboxes.get(workspaceId);
    if (sandbox) return sandbox.sandboxId;
    // MEMORY IS NOT THE RECORD . Returning null here on a cold instance is what
    // silenced the preview health probe: it gates on this id, so `livePortUp` stayed unknown, the app
    // was never classified as stopped, and the auto-restore never fired — the user just got E2B's
    // closed-port page and every reload repeated it. The durable store knew the answer all along.
    if (!sandboxResumeEnabled()) return null;
    return await withTimeout(sandboxStore.get(workspaceId), 3_000, 'sandboxStore.get').catch(() => null);
  }

  // ---------------------------------------------------------------------------------------------
  // PtyHost — real, persistent shells for Code Studio (see ShellSessions.ts for the why).
  //
  // `runCommand` above runs one command to completion and returns; these four run a genuine TTY that
  // stays alive between commands, which is what makes `cd`, Ctrl+C, colours and interactive prompts
  // work at all. The PTY is a process inside the sandbox that is ALREADY running for this workspace,
  // so a shell costs a process, not a machine.
  // ---------------------------------------------------------------------------------------------

  /** Live PTY handles by pid, so the shell can be killed and so the process isn't garbage-collected. */
  private ptys = new Map<number, { handle: CommandHandle; workspaceId: string }>();

  async openPty(
    workspaceId: string,
    opts: { cols: number; rows: number; onData: (chunk: string) => void; onExit: (code?: number) => void },
  ): Promise<{ pid: number }> {
    const sandbox = await this.getSandbox(workspaceId);
    usageTracker.record(workspaceId, 'command');

    // A STREAMING decoder, not `new TextDecoder().decode(chunk)` per callback. PTY output arrives in
    // arbitrary byte-sized pieces, so a multi-byte character (₹, an emoji, a box-drawing glyph in a
    // progress bar) is routinely split across two chunks. Decoding each chunk independently would
    // turn every such split into a replacement character — the terminal would look subtly corrupted
    // for exactly the output that matters most to an Indian user.
    const decoder = new TextDecoder('utf-8');

    const handle = await sandbox.pty.create({
      cols: opts.cols,
      rows: opts.rows,
      cwd: WORKSPACE_ROOT,
      // Interactive programs read TERM to decide whether they may use colour and cursor movement.
      // Without it they fall back to dumb output and the shell looks nothing like a real terminal.
      envs: { TERM: 'xterm-256color' },
      // The SDK default is 60 SECONDS — a persistent shell needs an hour. ShellSessions reaps idle
      // shells long before this; this is the sandbox-side backstop against a forgotten process.
      timeoutMs: 60 * 60 * 1000,
      onData: (data: Uint8Array) => {
        try { opts.onData(decoder.decode(data, { stream: true })); } catch { /* never break the stream */ }
      },
    });

    this.ptys.set(handle.pid, { handle, workspaceId });
    // `wait()` rejects with CommandExitError on a non-zero exit — for a shell that is the ORDINARY
    // case (`exit 1`, or Ctrl+D after a failed command), not an error to log. Either way the shell is
    // over, and the reader is told honestly.
    void handle
      .wait()
      .then((r) => opts.onExit(typeof r.exitCode === 'number' ? r.exitCode : undefined))
      .catch((e: unknown) => opts.onExit(typeof (e as { exitCode?: number })?.exitCode === 'number' ? (e as { exitCode: number }).exitCode : undefined))
      .finally(() => { this.ptys.delete(handle.pid); });

    return { pid: handle.pid };
  }

  async writePty(workspaceId: string, pid: number, data: string): Promise<void> {
    const sandbox = await this.getSandbox(workspaceId);
    await sandbox.pty.sendInput(pid, new TextEncoder().encode(data));
  }

  async resizePty(workspaceId: string, pid: number, cols: number, rows: number): Promise<void> {
    const sandbox = await this.getSandbox(workspaceId);
    await sandbox.pty.resize(pid, { cols, rows });
  }

  /**
   * Record that a terminal is doing real work in this sandbox, WITHOUT touching the sandbox.
   *
   * Deliberately synchronous and handle-free. The obvious implementation — call `getSandbox()`, which
   * already refreshes activity — would turn a passive liveness note into a real sandbox round-trip,
   * and worse, into a sandbox CREATE for a workspace that had legitimately been paused. A note says
   * "the VM you can already see is busy"; it must never be able to start one.
   *
   * Everything here is best-effort: the caller is a shell's output stream, and a cost optimisation
   * must never be able to break it.
   */
  noteActivity(workspaceId: string): void {
    if (!workspaceId) return;
    const existing = this.sandboxes.get(workspaceId);
    if (!existing) return; // nothing warm to hold — never resurrect a paused VM from a note
    this._lastActivity.set(workspaceId, Date.now());
    // Extend the cloud-side lifetime too, for the same reason a build does: our sweep is not the only
    // clock that can end a long-running command.
    this._extendLifetime(workspaceId, existing);
    // Keeps the DURABLE record fresh so the cross-instance orphan reaper can tell a watched terminal
    // apart from an abandoned VM. Internally throttled by shouldTouchDurable.
    this._touchDurable(workspaceId, existing.sandboxId);
  }

  async killPty(workspaceId: string, pid: number): Promise<boolean> {
    this.ptys.delete(pid);
    try {
      const sandbox = await this.getSandbox(workspaceId);
      return await sandbox.pty.kill(pid);
    } catch (error) {
      rethrowSandboxRecoveryUnavailable(error);
      return false; // sandbox already gone ⇒ the PTY is gone with it
    }
  }

  async searchFiles(workspaceId: string, terms: string[]): Promise<string[]> {
    if (terms.length === 0) return [];
    const sandbox = await this.getSandbox(workspaceId);
    const termArgs = terms.slice(0, 8).map(t => `-e ${shellQuote(t)}`).join(' ');
    const result = await sandbox.commands.run(
      `grep -rl ${termArgs} \
        --include="*.ts" --include="*.tsx" --include="*.js" --include="*.jsx" \
        --include="*.py" --include="*.css" --include="*.json" --include="*.html" \
        --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist \
        --exclude-dir=.next --exclude-dir=build --exclude-dir=__pycache__ \
        ${WORKSPACE_ROOT} 2>/dev/null | head -40`,
      { cwd: WORKSPACE_ROOT, timeoutMs: 10_000 }
    ).catch(() => ({ stdout: '', stderr: '', exitCode: -1 }));
    return result.stdout
      .split('\n')
      .map(p => p.trim())
      .filter(Boolean)
      .map(p => p.startsWith(`${WORKSPACE_ROOT}/`) ? p.slice(`${WORKSPACE_ROOT}/`.length) : p);
  }

  async pauseSandbox(sandboxId: string): Promise<boolean> {
    const held = [...this.sandboxes].filter(([, sandbox]) => sandbox.sandboxId === sandboxId);
    try {
      // Static pause works across server instances — operates on the cloud
      // resource directly, even if this instance never held the live object.
      // Bounded (10s, like create/connect) so a throttled E2B API can't leave the
      // periodic idle-sweep's fire-and-forget pause promise hanging forever.
      return await withTimeout(Sandbox.pause(sandboxId), 10_000, 'Sandbox.pause');
    } catch {
      return false;
    } finally {
      // DROP THE LIVE REFERENCE WHATEVER HAPPENED — this used to run only on success.
      //
      // A handle we could not confirm is a lie in every failure mode, and each one is repaired by
      // letting go: if the pause actually landed (a 10s timeout on a call that then succeeded is the
      // likeliest case) the object is a paused machine that answers nothing; if the sandbox is gone,
      // it is a dead pointer; if it is alive and merely unpausable, `getSandbox` reconnects to it by
      // its durable id, which resumes it and works. Keeping it was the only outcome with no recovery.
      for (const [wid, sb] of held) {
        if (this.sandboxes.get(wid) === sb) this._dropSandbox(wid);
      }
    }
  }

  /**
   * Explicit destructive lifecycle operation. Automatic cost sweeps never call this:
   * a failed pause does not prove that a machine or its data is safe to delete.
   */
  async killSandbox(sandboxId: string): Promise<boolean> {
    try {
      return await withTimeout(Sandbox.kill(sandboxId), 10_000, 'Sandbox.kill');
    } catch {
      return false;
    } finally {
      for (const [wid, sb] of [...this.sandboxes]) {
        if (sb.sandboxId === sandboxId) this._dropSandbox(wid);
      }
    }
  }

  // Checkpoints directory lives outside WORKSPACE_ROOT so it survives a restore.
  private static readonly CKPT_DIR = '/home/user/.e-checkpoints';

  async checkpoint(workspaceId: string, triggeredBy = 'manual'): Promise<string> {
    const sandbox = await this.getSandbox(workspaceId);
    assertSafeId(workspaceId, 'workspaceId');
    const id = `ckpt_${Date.now()}`;
    const dir = `${E2BActuator.CKPT_DIR}/${workspaceId}`;
    const meta = JSON.stringify({ id, createdAt: Date.now(), triggeredBy: triggeredBy.slice(0, 80) });
    await sandbox.commands.run(
      `mkdir -p ${dir} && tar --exclude=./node_modules --exclude=./dist --exclude=./.git --exclude=./.next --exclude=./.e-checkpoints -czf ${dir}/${id}.tar.gz -C ${WORKSPACE_ROOT} . && printf %s ${shellQuote(meta)} > ${dir}/${id}.json`,
      { timeoutMs: 30_000 },
    ).catch(() => ({ stdout: '', stderr: '', exitCode: -1 }));
    return id;
  }

  async downloadDistFiles(workspaceId: string): Promise<Map<string, Buffer>> {
    const sandbox = await this.getSandbox(workspaceId);
    // WHERE THE SITE ACTUALLY IS — asked of the project, not assumed .
    //
    // This used to be exactly two paths, `dist` then `out`. Every framework that writes anywhere else
    // — Create React App and SvelteKit (`build/`), Nuxt (`.output/public`), Remix (`build/client`),
    // Angular (`dist/<app>/browser`, nested BELOW a dist/ full of server bundles) — reached this line
    // with a perfectly good built site and was told "No build output found in dist/ or out/". The
    // publish route's gate had already passed it, because the two sides were reading different lists.
    //
    // Now both read buildOutputCandidates(). A failure to identify the framework falls back to exactly
    // the old order (dist, out, …), so this can only ever find MORE than before, never less.
    let projectFiles: Record<string, string> = {};
    try {
      const dump = await sandbox.commands.run(`cd ${WORKSPACE_ROOT} && ${configDumpCommand()}`, { timeoutMs: 15_000 });
      projectFiles = parseConfigDump(String(dump.stdout ?? ''));
    } catch { /* unreadable ⇒ the defaults below stand */ }
    const searchPaths = buildOutputCandidates(projectFiles).map((d) => `${WORKSPACE_ROOT}/${d}`);

    // ── WHY THIS RUNS FROM A FILE AND NOT `node -e "…"` ─────────────────────────────────────────
    //
    // It used to be a shell one-liner: `node -e "<script>"`, with the directory paths interpolated by
    // `JSON.stringify()`. JSON.stringify emits DOUBLE quotes, and the wrapper was double-quoted too, so
    // the first interpolated path CLOSED the shell string. Node received everything up to
    // `const dirs=[` and nothing after it, and answered with a SyntaxError — reported to the user as
    // `Could not read the built site: exit status 1`.
    //
    // WORKSPACE_ROOT is a constant, so there was no input for which this worked: the deploy step could
    // only ever fail. Keep shell quoting out of script execution.
    //
    // Writing the script to a file removes the shell from the path entirely, so the whole class of
    // quoting bug cannot come back — not by adding a path, a quote, a newline, or an apostrophe.
    //
    // The RESULT also goes to a file rather than stdout. A dist/ is easily megabytes once base64'd, and
    // a captured stdout has limits we do not control; a truncated JSON would fail `JSON.parse` with a
    // message that looks nothing like its cause. This is the same lesson one layer along.
    // 🔒 A FRESH PATH PER CALL — THE SECOND PUBLISH USED TO FAIL BECAUSE OF THE FIRST.
    //
    // Reusing fixed temporary paths can inherit unwritable files from an earlier publish. A sandbox is long-lived and is resumed across
    // sessions, so whatever ownership or mode the leftover ended up with is what the next publish
    // inherits — and it only has to be un-writable ONCE for every later publish of that app to fail.
    // The advice in the message was wrong too: the build had already succeeded; nothing about running
    // it again could have helped.
    //
    // This is the same shape as the day's other findings — a leftover from a previous run in the same
    // workspace deciding the fate of the next one — and the same answer applies: do not share mutable
    // state between runs that have no reason to share it. A unique name per invocation cannot collide
    // with anything, whoever owns the leftover, and both files are removed afterwards so a long-lived
    // sandbox does not slowly fill /tmp with them.
    const runId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const readerPath = `/tmp/nb_read_dist_${runId}.cjs`;
    const resultPath = `/tmp/nb_dist_${runId}.json.gz`;
    const readerScript = distReaderScript(searchPaths, resultPath);

    await sandbox.files.write(readerPath, readerScript);

    // ⚠️ THE SDK THROWS ON A NON-ZERO EXIT (E2B CommandExitError) — it does NOT return one.
    //
    // So the honest message below was UNREACHABLE for the exact case it was written for: the script
    // exits non-zero precisely when dist/ and out/ are missing, the SDK threw, and the caller reported
    // the SDK's own words — `exit status 1` — to a user with no idea what to do.
    const result = await sandbox.commands
      .run(`node ${readerPath}`, { timeoutMs: 60_000 })
      .catch((err: any) => ({
        exitCode: typeof err?.exitCode === 'number' ? err.exitCode : 1,
        stdout: String(err?.stdout ?? ''),
        stderr: String(err?.stderr ?? err?.message ?? err),
      }));
    if (result.exitCode !== 0) {
      // EXIT 2 IS OUR OWN SCRIPT SAYING "there is nothing here". ANY OTHER EXIT IS OUR TOOLING FAILING,
      // and telling that user to run a build they already ran successfully is advice that cannot work —
      // distinguish missing output from tooling failures instead of recommending an unrelated rebuild.
      const noise = (result.stderr || result.stdout).slice(0, 300);
      if (result.exitCode === 2) {
        throw new Error(
          `No build output found. Looked in: ${searchPaths.map((p) => `${p.slice(WORKSPACE_ROOT.length + 1)}/`).join(', ')}. `
          + `Run "npm run build" first (for Next.js static export add output:'export' to next.config.js).\n${noise}`,
        );
      }
      throw new Error(
        `Your app built fine — the problem is on our side, collecting the files to publish. Please try publishing again.\n${noise}`,
      );
    }

    // The result is GZIPPED JSON read back as BYTES (compression audit, 2026-09-24). It used to be plain
    // base64 JSON read as text — a built site inflated by a third, then sent uncompressed. Text assets
    // (the bulk of a dist/) pack 3–4× before they cross the network, and `format: 'bytes'` is the same
    // SDK call the screenshot path has used in production for months.
    const packed = await sandbox.files.read(resultPath, { format: 'bytes' }).catch(() => null);
    let raw = '';
    try { raw = packed && packed.length ? gunzipSync(Buffer.from(packed)).toString('utf8') : ''; } catch { raw = ''; }
    // Best-effort tidy-up: a resumed sandbox lives for days, and one of these per publish adds up.
    // Deliberately AFTER the read and never awaited into the result — a cleanup that could fail the
    // publish would be a worse bug than the litter it prevents.
    void sandbox.commands.run(`rm -f ${readerPath} ${resultPath}`, { timeoutMs: 10_000 }).catch(() => {});
    if (!raw.trim()) {
      throw new Error('The build output could not be read back from the sandbox — nothing was written to collect.');
    }

    const data: Record<string, string> = JSON.parse(raw.trim());
    const files = new Map<string, Buffer>();
    for (const [relPath, base64] of Object.entries(data)) {
      files.set(relPath, stripBridgeFromBuiltFile(relPath, Buffer.from(base64, 'base64')));
    }
    return files;
  }

  async provisionBackend(workspaceId: string, features: ('db' | 'auth' | 'storage')[]): Promise<BackendProvisionResult> {
    const sandbox = await this.getSandbox(workspaceId);

    let dbUrl = '';
    let dbOutcome: DbProvisionOutcome | undefined;
    let dbDiagnostics = '';
    if (features.includes('db')) {
      // Install PostgreSQL if missing, start it, create the app database — then prove it with a REAL
      // `SELECT 1` over the exact URL the app is handed (script and parser in dbProvisionVerify.ts). pg_isready remains the
      // WAIT; SELECT 1 is the only thing allowed to declare success — pg_isready cannot see a missing
      // database or broken auth, and it is not what the app experiences.
      const pgResult = await sandbox.commands.run(
        dbProvisionScript(),
        { timeoutMs: 120_000 },
      ).catch(() => null);

      dbOutcome = parseDbProvision(pgResult?.stdout);
      // WHY it failed, carried to the caller (report 15985d3b): the previous version told the user
      // the truth — "the server never accepted connections" — and still left us with no idea what to
      // fix, because every reason had been swallowed. These lines are for the admin report's detail,
      // never for the user's message.
      dbDiagnostics = provisionDiagnostics(pgResult?.stdout);
      // The fallback URL is still written on failure — DELIBERATELY — so .env points at the local
      // Postgres and a late-starting server heals without a rewrite (the downstream P1001 detector
      // handles a genuinely-dead DB). What the fallback may no longer do is masquerade as success:
      // `dbVerified` carries the truth to every caller, and "provisioned" can only be SAID where it
      // was PROVEN.
      dbUrl = dbOutcome.url ?? CANONICAL_DB_URL;
      // KEEPALIVE WATCHDOG (last-5-reports class fix, 2026-07-20): the sandbox reaps the Postgres daemon
      // minutes after provision — the root class behind builds #14→#18. Arm ONE in-sandbox loop (pgrep-
      // guarded against duplicates) that restarts the cluster within ~20s of it dying, so a reap
      // self-heals BEFORE any migrate/seed/preview can hit P1001. Armed here — the single provisioning
      // choke point — so first provision, mid-build revival, and preview-boot revival all re-arm it.
      // Best-effort: if nohup/setsid can't detach in this sandbox, the reactive nets still stand.
      if (dbOutcome.verified) {
        await sandbox.commands.run(postgresWatchdogCommand(), { timeoutMs: 15_000 }).catch(() => null);
      }
    }

    const jwtSecret = `jwt_${Math.random().toString(36).slice(2)}_${Date.now()}`;
    const envVars: Record<string, string> = {};
    if (features.includes('db'))      envVars.DATABASE_URL = dbUrl;
    if (features.includes('auth'))    envVars.JWT_SECRET   = jwtSecret;
    if (features.includes('storage')) envVars.STORAGE_DIR  = './uploads';

    const scaffoldFiles = BackendProvisioner.getScaffoldFiles(features);
    return {
      dbUrl, envVars, scaffoldFiles,
      dbVerified: dbOutcome?.verified,
      dbVerifyFailure: dbOutcome ? dbOutcome.failure : undefined,
      dbDiagnostics: dbDiagnostics || undefined,
    };
  }

  async restore(workspaceId: string, checkpointId: string): Promise<void> {
    const sandbox = await this.getSandbox(workspaceId);
    // checkpointId is agent-controlled — validate before it reaches the shell to block injection.
    assertSafeId(workspaceId, 'workspaceId');
    assertSafeId(checkpointId, 'checkpointId');
    this._snapshotCurrent.delete(workspaceId); // a restore rewrites the tree wholesale
    const tarPath = `${E2BActuator.CKPT_DIR}/${workspaceId}/${checkpointId}.tar.gz`;
    const result = await sandbox.commands.run(
      `test -f ${tarPath} && tar -xzf ${tarPath} -C ${WORKSPACE_ROOT} --overwrite`,
      { timeoutMs: 30_000 },
    );
    if (result.exitCode !== 0) {
      throw new Error(`Restore failed: ${result.stderr.slice(0, 300)}`);
    }
  }
}
