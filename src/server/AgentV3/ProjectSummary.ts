// AgentV3 — Project Summary ("What I built", Layer 27 / Product Understanding).
//
// After a SUCCESSFUL v5.0 build, we derive a short, friendly summary of what was
// actually created — detected stack/framework, counts of files/components/routes,
// a few key files, and how to run it — straight from the project graph. The route
// emits it as a final narration so the user sees a clear, honest recap of the
// build in the chat (a user-facing benefit, not internal telemetry).
//
// PURE & deterministic: no I/O, derived only from the real ProjectGraph that was
// built from actual writes/edits. Best-effort at the call site — wrapped so it can
// NEVER affect the build result. Kept in simple English with the universal
// "Preview tab" hint (the build already runs in the user's language; this recap
// stays English and safe).

import type { ProjectGraph } from './WorkspaceMemory';

/** Hard cap for the whole summary so it stays a concise chat message. */
const MAX_CHARS = 1200;
/** How many key components / routes to name. */
const MAX_COMPONENTS = 5;
const MAX_ROUTES = 5;

/** True if any file in the graph matches one of the given extensions. */
function hasExt(files: string[], exts: string[]): boolean {
  return files.some((f) => exts.some((e) => f.toLowerCase().endsWith(e)));
}

/**
 * Best-guess stack/framework label from the external dependencies and file
 * extensions. Deterministic and order-stable — the FIRST matching rule wins, so
 * more specific frameworks (Next.js) are checked before generic ones (React).
 */
function detectStack(graph: ProjectGraph): string {
  const deps = new Set(graph.dependencies);
  const has = (d: string): boolean => deps.has(d);
  const pyFiles = hasExt(graph.files, ['.py']);

  if (has('next')) return 'Next.js';
  if (has('nuxt')) return 'Nuxt';
  if (has('@remix-run/react') || has('@remix-run/node')) return 'Remix';
  if (has('@angular/core')) return 'Angular';
  // A React app that merely names vue/svelte somewhere is still a React app: those two need their own
  // component files to be the stack (autopsy 70e030bb told a React user "Stack: Vue").
  const reactWithoutOwnFiles = (ext: string): boolean => has('react') && !hasExt(graph.files, [ext]);
  if ((has('svelte') || has('@sveltejs/kit')) && !reactWithoutOwnFiles('.svelte')) return 'Svelte';
  if (has('vue') && !reactWithoutOwnFiles('.vue')) return 'Vue';
  if (has('react')) return has('vite') ? 'React + Vite' : 'React';
  if (has('express') || has('fastify') || has('koa')) return 'Node/Express';
  if (pyFiles && (has('fastapi') || has('flask') || has('django'))) return 'Python';
  if (pyFiles) return 'Python';
  if (has('vite')) return 'Vite';
  return 'Web app';
}

/**
 * Generic, safe "how to run" hint for a detected stack. Never fabricates exact commands.
 * When `previewLive` is false, the LIVE preview did NOT come up during this build — so we do NOT
 * claim "see it live" (the dishonest message a real build report showed while the preview never
 * rendered). Instead we point the user at the reliable paths: In-browser preview + Diagnose.
 */
function runHint(stack: string, previewLive: boolean, packageJson?: string | null): string {
  if (packageJson !== undefined && stack !== 'Python') {
    let dev: unknown;
    try { dev = JSON.parse(packageJson ?? '').scripts?.dev; } catch { /* unavailable/malformed is not a command */ }
    const command = typeof dev === 'string' && dev.trim() ? 'Run: npm install && npm run dev.'
      : 'No verified npm dev command is available; inspect the project entry and package scripts.';
    return command + (previewLive ? ' The Preview tab has a live server.' : ' Runtime is not verified; inspect the Preview tab for available preview options.');
  }
  const runCmd = stack === 'Python'
    ? 'Run: pip install -r requirements.txt, then start the server.'
    : 'Run: npm install && npm run dev.';
  if (previewLive) {
    return `${runCmd} Use the Preview tab to see it live.`;
  }
  return `${runCmd} The live preview didn't start automatically — open the Preview tab, use the In-browser preview, or click "Diagnose" to boot the live server.`;
}

/**
 * Build a short, friendly multi-line summary of what was created from the project
 * graph. PURE — no I/O, fully deterministic. Returns '' for an essentially empty
 * graph (no files) so the caller never shows an empty summary.
 */
/** Engine-written setup files (dev env/config) — changes the PIPELINE made, never the user's source. */
/** The first line of an analysis-only recap — no files were changed. */
export const ANALYSIS_ONLY_HEADLINE = '🔍 I analyzed your project — no files were changed. Overview:';
/** The first line of a fresh-build recap. */
export const BUILT_HEADLINE = "✅ Here's what I built:";
/**
 * The app opened in a real browser, and its production build then failed (build report #2619, Q-3812). The run is not
 * "proven" — but "runtime is not verified" was false too: the same report said "Preview verified — it renders correctly"
 * fifty seconds earlier. Each of the two facts is said as what it is.
 */
export const RENDERED_BUT_BUILD_FAILED_HEADLINE = '⚠️ The app opens in the preview, but its production build failed, so Publish and the APK will not work until that is fixed:';

/**
 * Is this narration the project recap THIS MODULE wrote — a deliverable, not a struggle?
 *
 * 🔴 WHY (the "Top failure patterns" autopsy, 2026-09-17). `BuildDiagnostics` keyword-matches short
 * narrations for problem words so the report can show where the agent struggled, and "no files" is on
 * that list (it catches "no files were produced"). The analysis-only recap above BEGINS with "no files
 * were changed" — the platform's own honest sentence about a turn that had nothing to change — so on a
 * small project (recap under 300 chars) it was recorded as a WARNING-severity problem note, and on an
 * empty build that note became the report's root cause and the admin card's top "failure pattern".
 * The recap is what we told the user, never what went wrong. Matched on the exact first lines this
 * module emits, so nothing a MODEL writes can claim the exemption. PURE.
 */
export function isProjectSummaryNarration(text: string | null | undefined): boolean {
  const first = String(text ?? '').trimStart().split('\n')[0].trim();
  return first === ANALYSIS_ONLY_HEADLINE
    || first === BUILT_HEADLINE
    || first === '📝 Source files prepared — runtime is not verified:'
    || first === RENDERED_BUT_BUILD_FAILED_HEADLINE
    || /^🔍 I analyzed your project\. Your source files are untouched — I only wrote /.test(first)
    || /^🔍 I analyzed your project — none of your files were changed; NavBharatAI only added /.test(first)
    || /^✅ Done — I changed \d+ files? in your project/.test(first)
    || /^📝 No app code was written this time — I only wrote /.test(first);
}

/**
 * Files the ENGINE writes to make an imported app runnable here — never the user's source.
 *
 * ROOT CAUSE, second time (report faa98da9, 2026-09-03 — the same app, mitrify, and the same
 * complaint as the 2026-08-04 autopsy this list was created by). The user said "Do not change any
 * files yet". The engine changed none of their files, and the summary still opened with "✅ Done — I
 * changed 2 files in your project (.env, .gitignore)" — while `E2E_SCAFFOLD_SKIPPED`, in the same
 * report, said "your files were left untouched, as asked". Two contradictory sentences about one
 * turn, and the alarming one led.
 *
 * WHY THE EARLIER FIX FELL OVER, which is the part worth keeping. It was an allowlist of the literal
 * names that turn happened to write: `.env`, `.npmrc`, `.nvmrc`. The next import wrote ONE more file
 * and `.every()` went false, so the honest branch silently stopped firing — a fix to the instance,
 * not the class, and it lasted exactly until the change-set grew.
 *
 * `.gitignore` is not an oversight to patch in and move on from: `devSecretsBoot` writes it in the
 * SAME act as `.env` and only because of it (`gitignoreWithEnv` keeps the user's real keys out of
 * their git repo). Two files, one provisioning step — so a summary that calls one "setup" and the
 * other "your file" is describing something that never happened.
 *
 * ⚠️ Anything added here is a file the engine ITSELF writes during provisioning. A config file the
 * USER asked to change must never be listed, or a real edit would be reported as untouched — the
 * mirror image of this bug, and the worse one.
 */
const ENGINE_CONFIG_PATH = /^(\.env(\..*)?|\.gitignore|\.npmrc|\.nvmrc)$/;

/**
 * A document, not app code — a report, a README, a plan. Matched on the extension alone: a note is a
 * note wherever it lives. Deliberately narrow (Markdown and plain text): a `.json` or `.yml` can be real
 * configuration the app runs on, and calling that "only a note" would hide a real change.
 */
const NOTE_PATH = /\.(md|mdx|markdown|txt)$/i;

export function summarizeProject(graph: ProjectGraph, request: string, opts?: { previewLive?: boolean; changedFiles?: number; editMode?: boolean; changedPaths?: string[]; platformAdded?: number; awaitingShell?: string | null; packageJson?: string | null; runProven?: boolean; renderedButBuildFailed?: boolean }): string {
  void request; // reserved for future tailoring; summary is graph-derived for now.
  if (!graph || graph.files.length === 0) return '';
  // Default TRUE (backward-compatible) — the caller passes the REAL preview state (whether a live
  // preview URL was actually published this build) so the recap never claims "see it live" falsely.
  const previewLive = opts?.previewLive !== false;
  // HONESTY (build-report autopsy 2026-07-05): how many files did THIS run actually create/modify,
  // and was it operating on an EXISTING app (edit/import) or building fresh? A read-only run
  // (import + survey, a question, an analysis) previously ended with "✅ Here's what I built: …
  // 165 files, 186 routes" — claiming authorship of an app it never touched. The header must say
  // what ACTUALLY happened: analyzed (0 changes) / edited (changed files in an existing app) /
  // built (fresh build, or the caller didn't track changes — today's wording, backward-compatible).
  // NOTE: editMode (not a changed-vs-total size comparison) distinguishes edit from fresh build —
  // a fresh build's graph also contains scaffold files the AI didn't write, so sizes can't be trusted.
  const changed = opts?.changedFiles;

  const stack = detectStack(graph);
  const lines: string[] = [];
  const analysisOnly = changed === 0;
  const editRun = typeof changed === 'number' && changed > 0 && opts?.editMode === true;
  // WHICH files changed (mitrify autopsy 2026-08-04): on a "do not change any files" survey turn the
  // header said "I changed 1 file in your project" — the pipeline's own dev .env from key-provisioning —
  // and named nothing. To the user that read as a broken promise. Naming the files (≤3) turns the
  // confusion into information, and a change-set that is ONLY engine-written setup config is said as
  // exactly that: setup, with their source untouched.
  const paths = (opts?.changedPaths ?? []).filter((p) => typeof p === 'string' && p);
  const named = paths.length > 0 && paths.length <= 3 ? ` (${paths.join(', ')})` : '';
  const onlyEngineConfig = paths.length > 0 && paths.every((p) => ENGINE_CONFIG_PATH.test(p));
  // 🔴 A TURN THAT WROTE ONLY NOTES DID NOT BUILD AN APP (autopsy 0d297b25). A fresh-build turn whose
  // only write was `INSPECTION_REPORT.md` was recapped "✅ Here's what I built: … 11 files" — the eleven
  // being the starter scaffold the engine seeded. `changedPaths` names what this run wrote, so a run
  // that wrote documents and nothing else says exactly that, and the project's size is labelled as the
  // project's, never as this run's output.
  const onlyNotes = paths.some((p) => NOTE_PATH.test(p)) && paths.every((p) => NOTE_PATH.test(p) || ENGINE_CONFIG_PATH.test(p));
  // 🧩 A PROJECT MODULE IS ONE PART OF AN APP (autopsy 0311186f). Its recap said "Here's what I built … The
  // live preview didn't start automatically — open the Preview tab", about a turn that wrote two type
  // files for an app whose shell is the plan's last module. There is nothing to open yet, and saying so
  // is the whole message.
  // Only ever narrows the unproven wording; a proven run is untouched.
  const renderedOnly = opts?.runProven === false && opts?.renderedButBuildFailed === true;
  const awaitingShell = String(opts?.awaitingShell ?? '').trim();
  if (awaitingShell && !analysisOnly) {
    lines.push(`🧩 Built one part of your app${typeof changed === 'number' && changed > 0 ? `: ${changed} file${changed === 1 ? '' : 's'}${named}` : ''}.`);
    lines.push(opts?.runProven === false ? `Detected source: ${stack} (not a verified runtime stack)` : `Stack: ${stack}`);
    lines.push(`There is nothing to open yet: the "${awaitingShell}" module puts the app together, and the preview starts then.`);
    return lines.join('\n');
  }
  // Files NavBharatAI's own finishing passes added this turn (launch basics, starter tests) — not the
  // model's changes, so never counted as "I changed", and never hidden behind "no files were changed".
  const platformAdded = Math.max(0, Math.floor(opts?.platformAdded ?? 0));
  if (analysisOnly && platformAdded > 0) {
    lines.push(`🔍 I analyzed your project — none of your files were changed; NavBharatAI only added ${platformAdded === 1 ? 'a launch file' : `${platformAdded} launch files`} of its own. Overview:`);
  } else if (analysisOnly) {
    lines.push(ANALYSIS_ONLY_HEADLINE);
  } else if (onlyNotes) {
    lines.push(`📝 No app code was written this time — I only wrote ${paths.length === 1 ? 'a note' : `${paths.length} notes`}${named}. Overview:`);
  } else if (editRun && onlyEngineConfig) {
    lines.push(`🔍 I analyzed your project. Your source files are untouched — I only wrote ${paths.length === 1 ? 'a setup file' : `${paths.length} setup files`}${named} so the app can run here. Overview:`);
  } else if (editRun) {
    lines.push(`✅ Done — I changed ${changed} file${changed === 1 ? '' : 's'} in your project${named}. Overview:`);
  } else {
    lines.push(opts?.runProven !== false ? BUILT_HEADLINE : renderedOnly ? RENDERED_BUT_BUILD_FAILED_HEADLINE : '📝 Source files prepared — runtime is not verified:');
  }
  lines.push(opts?.runProven === false && !renderedOnly ? `Detected source: ${stack} (not a verified runtime stack)` : `Stack: ${stack}`);

  const counts: string[] = [`${graph.files.length} file${graph.files.length === 1 ? '' : 's'}`];
  if (graph.components.length) {
    counts.push(`${graph.components.length} component${graph.components.length === 1 ? '' : 's'}`);
  }
  if (graph.routes.length) {
    counts.push(`${graph.routes.length} route${graph.routes.length === 1 ? '' : 's'}`);
  }
  // For analysis/edit runs the counts describe the EXISTING project, not this run's output.
  lines.push((analysisOnly || editRun || onlyNotes ? 'Project: ' : '') + counts.join(', ') + '.');

  if (graph.components.length) {
    const names = graph.components.slice(0, MAX_COMPONENTS).join(', ');
    const more = graph.components.length > MAX_COMPONENTS ? ', …' : '';
    lines.push(`Components: ${names}${more}`);
  }
  if (graph.routes.length) {
    const paths = graph.routes.slice(0, MAX_ROUTES).join(', ');
    const more = graph.routes.length > MAX_ROUTES ? ', …' : '';
    lines.push(`Routes: ${paths}${more}`);
  }

  lines.push(runHint(stack, previewLive, opts?.packageJson));

  const out = lines.join('\n');
  if (out.length <= MAX_CHARS) return out;
  // Trim to the bound without cutting a line in half where avoidable.
  const clipped = out.slice(0, MAX_CHARS - 1);
  const lastNl = clipped.lastIndexOf('\n');
  return (lastNl > MAX_CHARS * 0.6 ? clipped.slice(0, lastNl) : clipped) + '…';
}

/** Thin wrapper — single clear entry point alias for the route/other callers. */
export function projectSummaryNote(graph: ProjectGraph, request: string, opts?: { previewLive?: boolean; changedFiles?: number; editMode?: boolean }): string {
  return summarizeProject(graph, request, opts);
}

/** Current source read only, with Stop ownership. A stored graph/start-of-turn manifest is not current scripts. */
export async function readSummaryManifest(io: { stopped: () => boolean; read: () => Promise<string> }): Promise<string | null> {
  if (io.stopped()) return null;
  try { return await io.read(); } catch { return null; }
}
