/**
 * Phase 3 — In-browser React/Vite preview (no server, no WebContainer).
 *
 * Frontend React projects (the default `vite-react` scaffold) can't be served by
 * the plain static builder (they use JSX + ESM module imports) and the heavy
 * WebContainer/server-container runtimes aren't always provisioned. This builds
 * ONE self-contained HTML document that previews such an app entirely in the
 * browser: React/ReactDOM from a CDN, Babel-standalone to transpile JSX/TS, and a
 * tiny module loader that wires the project's own ESM modules together.
 *
 * Scope (kept honest): relative imports (`./x`, `../y`), CSS imports (injected as
 * <style>), and the `react` / `react-dom` / `react-dom/client` bare specifiers.
 * Any other bare dependency surfaces a clear in-preview error rather than a silent
 * blank screen — heavier apps still belong on the server/WebContainer runtime.
 *
 * Pure + dependency-free (string in → string out) → unit-testable.
 */
import { jsxDevRuntimeUrl } from '../../lib/jsxDevRuntimeFacade';
import { extractHonestyBanner } from '../../lib/honestyBanner';
import { NON_RUNTIME_FILE_SOURCE } from '../../lib/previewNonRuntimeFiles';
import { readFileSync } from 'fs';
import { join } from 'path';
import { VirtualFileSystem } from '../project/ProjectModel';
import { normalizePath } from '../project/ProjectModel';
import { ashokChakraSvg } from '../../lib/ashokChakra';
import { precompileModulesWithImports } from './PreviewPrecompile';
import { bundleCssModules, cssModuleExportsJs } from '../../lib/cssModules';
import { detectTailwindFlavour, tailwindHeadTags, tailwindStyleBody, TAILWIND_DIRECTIVE_RE_SOURCE, SHADCN_TW_CONFIG, SHADCN_CSS_VARS } from '../../lib/previewTailwind';
import { startDepWarmup, getWarmDepUrls, WARMUP_MAX_MODULES } from './PreviewDepWarmup';
import { IMPORT_META_IDENT, IMPORT_META_ENV_SOURCE, PROCESS_SHIM_SOURCE, NAVDATA_RUNTIME_SOURCE, STORAGE_SHIM_SOURCE, APP_TOUCH_CSS, APP_FEEL_LISTENER_SOURCE } from './previewImportMeta';
import { proveBackendRunnable } from './browserBackend/capability';
import { EXPRESS_SHIM_SOURCE, BACKEND_BRIDGE_SOURCE, EXPRESS_SHIM_PATH, BACKEND_BRIDGE_PATH } from './browserBackend/expressShim';
import { pgShimSource, pgliteDataDir, PG_SHIM_PATH, PGLITE_VERSION } from './browserBackend/pgShim';
import { previewBridgeSource } from '../AgentV3/previewBridge';
import { REACT_CORE_SPECS, REACT_CORE_LOADER_SOURCE } from './reactCoreLoader';
import { REACT_SPLIT_FAULT_MESSAGE } from '../../lib/previewPlatformFault';
import { expandImportMetaGlob } from './previewImportMetaGlob';

// Compiler is self-hosted on NavBharatAI's own origin (served from public/vendor)
// so it is never blocked by a third-party CDN; CDNs are only a fallback chain.
const BABEL_PRIMARY = '/vendor/babel.min.js';

// COMPILER DELIVERY — a cacheable <script src>, not a 2.85 MB inline copy (admin report 2026-08-04:
// "in-browser preview load hone me 2-4 min lagta hai").
//
// MEASURED ROOT CAUSE: for a hello-world app the generated preview was 2.88 MB, of which 2.85 MB was
// the inlined Babel compiler and ~0 MB the user's actual code. Inline script is part of the HTML, so
// the browser CANNOT cache it — every preview, every refresh, every rebuild re-downloaded and
// re-parsed ~3 MB before a single line of the app ran. On a mid-range phone that is the reported
// multi-minute wait. Served as a <script src> the same document is 40 KB (72× smaller) and the
// compiler is fetched ONCE and cached for every later preview.
//
// WHY INLINING WAS CORRECT WHEN IT WAS WRITTEN, AND IS NOT NOW (2026-06-29 entry in PROGRESS.md):
// it was introduced because "every third-party CDN fallback is blocked by the app's CSP
// (scriptSrc 'self')" — so a failed same-origin fetch left NO way to get a compiler. That is no
// longer true: the CSP now allow-lists cdn.jsdelivr.net and cdnjs.cloudflare.com (added later for the
// preview's ESM chain), and the loader below already walks BABEL_FALLBACKS when `Babel` is undefined.
// The belt-and-braces copy is now paying a 2.85 MB tax on every load to guard a hole that is closed.
//
// HONEST RESIDUAL RISK: if the same-origin asset 404s AND both CDNs fail, the preview reports the
// compiler error instead of silently working. `AGENTV3_INLINE_BABEL=on` restores the old inlining
// instantly, without a deploy, if that ever shows up in a real report.
let _babelInlineCache: string | null | undefined;
function babelInlineSource(): string | null {
  if (_babelInlineCache !== undefined) return _babelInlineCache;
  // Default is now the cacheable <script src>; inlining is opt-in via the kill switch. Tests assert
  // the <script src=…> markup, so VITEST keeps taking this path too.
  if (process.env.AGENTV3_INLINE_BABEL !== 'on' || process.env.VITEST) { _babelInlineCache = null; return null; }
  const candidates = [
    join(process.cwd(), 'public/vendor/babel.min.js'),
    join(process.cwd(), 'dist/vendor/babel.min.js'),
    join(process.cwd(), 'node_modules/@babel/standalone/babel.min.js'),
  ];
  for (const p of candidates) {
    try {
      const src = readFileSync(p, 'utf8');
      if (src && src.length > 100_000) { _babelInlineCache = src; return src; }
    } catch { /* try the next path */ }
  }
  _babelInlineCache = null; // none readable — fall back to <script src=…>
  return null;
}
const BABEL_FALLBACKS = [
  'https://cdn.jsdelivr.net/npm/@babel/standalone@7.26.4/babel.min.js',
  'https://unpkg.com/@babel/standalone@7.26.4/babel.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.26.4/babel.min.js',
];
const ESM = 'https://esm.sh/';
// Externalize ONLY react/react-dom on esm.sh (single shared React); everything else a package
// needs is bundled by esm.sh with absolute URLs — see the note in buildImportmap.
const EXTERNAL_REACT_Q = '?external=react,react-dom';

const SOURCE_EXT = ['.jsx', '.js', '.tsx', '.ts', '.mjs'];
const CSS_EXT = ['.css'];

// shadcn/ui token registry for the in-browser Tailwind Play CDN (admin 2026-07-17). The constants now
// live in src/lib/previewTailwind.ts — ONE definition for this renderer and the client bundler — and are
// re-exported here so the tests and callers that import them from this module keep working.
export { SHADCN_TW_CONFIG, SHADCN_CSS_VARS };

/** True if this VFS looks like a frontend React app we can bundle in-browser. */
export function isReactProject(vfs: VirtualFileSystem): boolean {
  const pkgText = vfs.readText('package.json');
  if (pkgText) {
    try {
      const pkg = JSON.parse(pkgText);
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      if (deps.react) return true;
    } catch (e) { console.warn('[preview] package.json parse failed:', e); } // BUG C2 FIX
  }
  // fallback: any JSX/TSX source present
  return vfs.paths().some((p) => p.endsWith('.jsx') || p.endsWith('.tsx'));
}

/** True if `p` is a source (not test) module file. */
const isEntryCandidateFile = (p: string): boolean =>
  SOURCE_EXT.some((e) => p.endsWith(e)) && !/\.(test|spec)\.[jt]sx?$/.test(p);

/**
 * Pick the best entry from a set of candidate paths: prefer `main.*` over `index.*`, then a
 * shallower path (closer to root / in `src/`). Deterministic.
 */
function pickBestEntry(paths: string[]): string | null {
  if (paths.length === 0) return null;
  return [...paths].sort((a, b) => {
    const am = /(^|\/)main\.[jt]sx?$/.test(a) ? 0 : 1;
    const bm = /(^|\/)main\.[jt]sx?$/.test(b) ? 0 : 1;
    return am - bm || a.split('/').length - b.split('/').length || a.length - b.length;
  })[0];
}

/**
 * Find the module entry: the <script type=module src> in index.html, else common defaults, else a
 * RESILIENT fallback to any `main`/`index` source file anywhere in the tree. The fallback matters
 * because the file map can reach the preview keyed under an unexpected prefix or from a partial
 * restore — without it the preview died with "No React entry module found" even though an entry
 * clearly exists (e.g. src/main.tsx referenced by index.html).
 */
export function findReactEntry(vfs: VirtualFileSystem): string | null {
  const html = vfs.readText('index.html');
  if (html) {
    const m = html.match(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/i);
    if (m) {
      const spec = m[1].replace(/^\//, '');
      const resolved = resolveModule(vfs, normalizePath(spec));
      if (resolved) return resolved;
      // The script src didn't resolve by exact path — match its BASENAME anywhere in the tree
      // (handles a file map keyed under an unexpected prefix / leading slash).
      const base = (spec.split('/').pop() || '').replace(/\.[^./]+$/, '');
      if (base) {
        const byBase = vfs.paths().filter(
          (p) => isEntryCandidateFile(p) && (p.split('/').pop() || '').replace(/\.[^./]+$/, '') === base,
        );
        const best = pickBestEntry(byBase);
        if (best) return best;
      }
    }
  }
  for (const cand of ['src/main.jsx', 'src/main.tsx', 'src/index.jsx', 'src/index.tsx', 'src/main.js', 'src/index.js']) {
    if (vfs.has(cand)) return cand;
  }
  // LAST RESORT — any main/index source file anywhere in the tree, so the in-browser preview renders
  // instead of failing when the entry sits at a non-standard path or under an unexpected key prefix.
  return pickBestEntry(vfs.paths().filter((p) => isEntryCandidateFile(p) && /(^|\/)(main|index)\.[jt]sx?$/.test(p)));
}

/** Strip // line and /* *\/ block comments so a commented tsconfig.json still JSON-parses. */
function stripJsonComments(raw: string): string {
  return raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/**
 * Build the project's path-alias map for the in-browser resolver — the fix for imported
 * shadcn/Vite/Next/Lovable/Bolt apps whose `@/…` imports were wrongly sent to the esm.sh CDN
 * ("Could not load @/components/ui/toaster") instead of resolving to a LOCAL file. Returns a map of
 * `aliasPrefix → root-absolute target` (e.g. `{ '@': '/client/src' }`), read in priority order from:
 *   1. tsconfig/jsconfig `compilerOptions.paths` (JSON — the reliable source: `"@/*": ["./client/src/*"]`)
 *   2. `vite.config.*` `resolve.alias` (best-effort regex)
 *   3. a heuristic: if `@/…` imports appear but no config declares the alias, infer `@` → the entry's
 *      src root (shadcn's `@` always maps to the src dir). Pure + unit-testable.
 */
export function buildAliasMap(vfs: VirtualFileSystem, entry: string | null): Record<string, string> {
  const aliases: Record<string, string> = {};
  const addAlias = (prefix: string, targetDir: string): void => {
    const p = prefix.replace(/\/\*$/, '').replace(/\*$/, '').replace(/\/$/, '');
    const d = targetDir.replace(/\/\*$/, '').replace(/\*$/, '').replace(/^\.\//, '').replace(/^\//, '').replace(/\/$/, '');
    if (p && d && !aliases[p]) aliases[p] = '/' + d;
  };
  // 1. tsconfig / jsconfig compilerOptions.paths
  for (const cfg of ['tsconfig.json', 'tsconfig.app.json', 'tsconfig.base.json', 'jsconfig.json']) {
    const raw = vfs.readText(cfg);
    if (!raw) continue;
    let json: { compilerOptions?: { paths?: Record<string, unknown> } };
    try { json = JSON.parse(stripJsonComments(raw)); } catch { continue; }
    const paths = json?.compilerOptions?.paths;
    if (paths && typeof paths === 'object') {
      for (const key of Object.keys(paths)) {
        const t = paths[key];
        const target = Array.isArray(t) ? t[0] : t;
        if (typeof key === 'string' && typeof target === 'string') addAlias(key, target);
      }
    }
  }
  // 2. vite.config.* resolve.alias (best-effort — the config is JS, so a targeted regex, not a parse)
  for (const cfg of vfs.paths().filter((p) => /(^|\/)vite\.config\.[cm]?[jt]s$/.test(p))) {
    const raw = vfs.readText(cfg) || '';
    // Matches  '@': path.resolve(__dirname, './client/src')  |  '@': '/src'  |  "@": fileURLToPath(new URL('./src', …))
    // The lazy [^}\n]*? spans a helper call's own args (incl. commas) up to the FIRST quoted …src… path.
    const re = /['"]([^'"]+)['"]\s*:\s*[^}\n]*?['"](\.?\/?[^'"]*src[^'"]*)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw))) addAlias(m[1], m[2]);
  }
  // 3. Heuristic default for `@` when the app uses it but no config declared it (very common export shape).
  if (!aliases['@']) {
    const usesAt = vfs.paths().some((p) => SOURCE_EXT.some((e) => p.endsWith(e)) && /(?:from|import|require\(|import\()\s*['"]@\//.test(vfs.readText(p) || ''));
    if (usesAt && entry) {
      const srcIdx = entry.lastIndexOf('/src/');
      if (srcIdx >= 0) aliases['@'] = '/' + entry.slice(0, srcIdx + 4);       // client/src/main.tsx → /client/src
      else if (entry.startsWith('src/')) aliases['@'] = '/src';               // src/main.tsx → /src
      else if (entry.includes('/')) aliases['@'] = '/' + entry.slice(0, entry.lastIndexOf('/')); // entry dir
    }
  }
  return aliases;
}

/** Resolve a module path (with/without extension, or /index) against the VFS. */
function resolveModule(vfs: VirtualFileSystem, path: string): string | null {
  if (vfs.has(path)) return path;
  for (const ext of [...SOURCE_EXT, ...CSS_EXT]) {
    if (vfs.has(path + ext)) return path + ext;
  }
  for (const ext of SOURCE_EXT) {
    if (vfs.has(`${path}/index${ext}`)) return `${path}/index${ext}`;
  }
  return null;
}

/** Collect the base stylesheet(s) referenced by index.html (local <link>). */
function baseStyles(vfs: VirtualFileSystem): string {
  const html = vfs.readText('index.html');
  if (!html) return '';
  const css: string[] = [];
  const re = /<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const href = m[0].match(/href=["']([^"']+)["']/i)?.[1];
    if (!href || /^(https?:)?\/\//.test(href)) continue;
    const text = vfs.readText(normalizePath(href.replace(/^\//, '')));
    if (text) css.push(text);
  }
  return css.join('\n');
}

/**
 * The starter entry imports `./index.css`, and a model can delete that file without removing the
 * import. The preview used to stub the missing stylesheet as a JavaScript function, then a later
 * crash was reported by phones as a blank page saying only "Script error." Supply the file as an
 * empty stylesheet so the import is CSS, the app can mount, and the gap is not a boot failure.
 * Existing stylesheets are never overwritten.
 */
export function supplyMissingStylesheets(files: Record<string, string>): string[] {
  const supplied: string[] = [];
  const seen = new Set<string>();
  for (const importer of Object.keys(files)) {
    if (!/\.(tsx?|jsx?|mjs|cjs)$/.test(importer)) continue;
    const re = /['"]([^'"]+\.css)['"]/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(files[importer]))) {
      const spec = stylesheetSpec(match[1]);
      if (!spec) continue;
      const path = resolveStylesheet(importer, spec);
      if (!path || files[path] != null || seen.has(path)) continue;
      seen.add(path);
      files[path] = '/* preview: missing stylesheet supplied */\n';
      supplied.push(path);
    }
  }
  return supplied;
}

/** A relative or root stylesheet import. Bare package CSS (a dependency) is not ours to invent. */
function stylesheetSpec(spec: string): string | null {
  const bare = spec.split('?')[0].split('#')[0];
  if (!/\.css$/i.test(bare) || /^(https?:)?\/\//.test(bare)) return null;
  if (bare.startsWith('.') || bare.startsWith('/') || bare.startsWith('src/')) return bare;
  return null;
}

/** Resolve `./index.css` imported by `src/main.tsx` to `src/index.css`. */
function resolveStylesheet(importer: string, spec: string): string {
  const bare = spec.replace(/^\/+/, '');
  if (!spec.startsWith('.')) return bare;
  const dir = importer.includes('/') ? importer.slice(0, importer.lastIndexOf('/')) : '';
  const parts = `${dir ? `${dir}/` : ''}${spec}`.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

/**
 * Build a self-contained, in-browser-bundled React preview document.
 * Returns an HTML string; if no entry module is found, falls back to a clear notice.
 */
export function buildReactPreview(vfs: VirtualFileSystem, origin?: string, workspaceId?: string, opts?: { building?: boolean }): string {
  const entry = findReactEntry(vfs);

  // Gather every source + css module so the in-browser loader can resolve imports.
  const gathered: Record<string, string> = {};
  for (const path of vfs.paths()) {
    if ([...SOURCE_EXT, ...CSS_EXT].some((e) => path.endsWith(e))) {
      const text = vfs.readText(path);
      if (text != null) gathered[path] = text;
    }
  }
  // A saved project can import src/index.css after the file itself was never written. Put an empty
  // stylesheet in the bundle so the import stays CSS — a JS stub here is what blanked the preview.
  supplyMissingStylesheets(gathered);
  // CSS MODULES ARE REAL HERE (admin 2026-09-28, the unstyled "secret calculator"). Every `.module.css`
  // is scoped on the server and its class map shipped beside the sources, so `styles.card` is a real
  // class name in the page instead of `undefined`. Done BEFORE precompilation so the Babel-in-browser
  // fallback ships the same scoped stylesheet — one transform, both paths. src/lib/cssModules.ts.
  const cssBundle = bundleCssModules(gathered);
  // `import.meta.glob` IS EXPANDED HERE, with Vite's semantics, against the files this page holds — before
  // either compile path sees the code, so the server precompile and the Babel-in-browser fallback ship the
  // same expansion (previewImportMetaGlob.ts). A call that cannot be proven is left untouched; the
  // capability prover refuses that app, so it never reaches a viewer.
  const modules = expandImportMetaGlob(cssBundle.files).modules;

  if (!entry) {
    return `<!doctype html><html><body style="font-family:system-ui;padding:24px;color:#444">`
      + `<h3>No React entry module found</h3>`
      + `<p>Expected a module entry (e.g. <code>src/main.jsx</code>) referenced by index.html.</p></body></html>`;
  }

  // PRECOMPILED PATH (admin 2026-08-05, "Bolt jaisa"): compile every module on the SERVER with the
  // exact pipeline the browser loader uses, ship the compiled code, and ship NO compiler at all —
  // the device just executes. When precompilation declines (kill switch, or any module failing to
  // compile), `compiled` is null and the page below is byte-for-byte today's browser-Babel page,
  // where the same compiler reports the same error honestly.
  const pre = precompileModulesWithImports(modules);
  const compiled = pre ? pre.code : null;
  const precompiled = compiled != null;

  // Load the self-hosted compiler via an ABSOLUTE same-origin URL when the caller's origin is known
  // (root-relative paths don't resolve inside a sandboxed <iframe srcDoc>). Falls back to the
  // root-relative path when no origin is provided (e.g. unit tests, the /preview/:id static route).
  const babelPrimary = origin ? `${origin.replace(/\/$/, '')}${BABEL_PRIMARY}` : BABEL_PRIMARY;
  // Prefer INLINING the compiler (always works); fall back to a <script src=…> only when the source
  // can't be read from disk. The escapes guard against the (extremely unlikely) "</script>" in the
  // minified source breaking out of the tag. A precompiled page ships no compiler in any form.
  const inlineBabel = precompiled ? null : babelInlineSource();
  const babelTag = precompiled
    ? ''
    : inlineBabel
      ? `<script>${inlineBabel.replace(/<\/script>/gi, '<\\/script>')}</script>`
      : `<script src="${babelPrimary}"></script>`;

  /**
   * PHASE 2 — can this app's own backend run here?
   *
   * The prover's default is NO, so an app it cannot vouch for produces a page byte-for-byte identical
   * to today's. When it says yes, the shim + bridge are added to the module map AFTER precompilation,
   * deliberately: they ship exactly as the tests execute them, never through a compiler pass that no
   * test covered.
   */
  const backend = proveBackendRunnable(modules);
  // The database comes through the SAME same-origin mirror every other dependency uses, so it is
  // cached immutably by the browser and a reopened app pays nothing for it a second time.
  const mirrorBase = origin && process.env.AGENTV3_PREVIEW_DEP_PROXY !== 'off'
    ? `${origin.replace(/\/$/, '')}/api/esm/`
    : ESM;
  const pgliteUrl = `${mirrorBase}@electric-sql/pglite@${PGLITE_VERSION}`;
  const shipped: Record<string, string> = { ...(compiled ?? modules) };
  const usesPg = backend.runnable && backend.imports.includes('pg');
  if (backend.runnable && backend.entry) {
    shipped[EXPRESS_SHIM_PATH] = EXPRESS_SHIM_SOURCE;
    shipped[BACKEND_BRIDGE_PATH] = BACKEND_BRIDGE_SOURCE;
    // The database is shipped ONLY when the server actually imports it. PGlite is a multi-megabyte
    // WebAssembly download, and an app that never queries must never pay for it — speed is the first
    // reason this whole preview exists.
    if (usesPg) shipped[PG_SHIM_PATH] = pgShimSource(pgliteUrl, pgliteDataDir(workspaceId));
  }
  const backendEntry = backend.runnable ? backend.entry : null;

  const payload = JSON.stringify({ entry, modules: shipped, backendEntry, cssModules: cssBundle.exports, ...(pre ? { imports: pre.imports } : {}) }).replace(/<\//g, '<\\/');
  // Serve dependencies from OUR origin when we know it (the /api/esm mirror): the browser then holds
  // every version-pinned module as an immutable cache entry, so reopening an old app loads its deps
  // from disk with zero network — and a CDN outage stops being a preview outage. Without an origin
  // (unit tests, the origin-less static route) or with the kill switch off, this is plain esm.sh and
  // the page is exactly what it was before.
  const depBase = origin && process.env.AGENTV3_PREVIEW_DEP_PROXY !== 'off'
    ? `${origin.replace(/\/$/, '')}/api/esm/`
    : ESM;
  const imports = buildImportmap(vfs, depBase, entry, origin);
  const importmap = JSON.stringify({ imports }).replace(/<\//g, '<\\/');
  // START THE DOWNLOADS NOW, not after the compiler finishes (admin 2026-08-05: "kitne bhi din baad
  // open karo, preview pehle jaisa hi chalega").
  //
  // The loader can only call import() once Babel has loaded AND collectBare() has scanned the sources,
  // so package downloading was fully SERIALIZED behind the compiler: two slow phases back to back on a
  // phone with a cold cache. Nothing required that ordering — `specUrl` returns the importmap entry
  // verbatim for every package.json dependency, so the exact URLs are known HERE, at render time.
  //
  // Declaring them as modulepreload lets the browser fetch them in parallel with the compiler; by the
  // time import() runs they are already in the HTTP cache. This is a pure scheduling win with no new
  // failure mode: a preload that 404s or is never used is a console note, and the real import() still
  // walks its full three-rung CDN fallback. It shortens the wait — it cannot change the outcome.
  //
  // FULL-GRAPH PRELOADS + SERVER WARMUP (admin 2026-08-08, "Bolt me preview turant, hamare me
  // 13s"): top-level preloads still leave the browser DISCOVERING each package's internal chunks
  // one parse at a time — a dependent-round-trip waterfall that dominates load time on mobile RTT.
  // The server crawls the graph once (warming the shared mirror cache as it goes) and, when the
  // crawl is done, the page ships a preload for EVERY module — entries and chunks — so the whole
  // graph arrives in one parallel burst. Cold path is unchanged (today's top-level preloads);
  // the crawl runs in the background and the next render gets the full set.
  const originClean = origin ? origin.replace(/\/$/, '') : '';
  const importUrls = Object.values(imports).map((u) => (originClean && u.startsWith(originClean) ? u.slice(originClean.length) : u));
  startDepWarmup(importUrls);
  const warmUrls = getWarmDepUrls(importUrls);
  const preloadTags = warmUrls
    ? buildWarmPreloads(warmUrls)
    : buildModulePreloads(imports);
  // Path aliases (@/… → local src) so imported shadcn/Vite/Next apps resolve locally, not via esm.sh.
  const aliasesJson = JSON.stringify(buildAliasMap(vfs, entry)).replace(/<\//g, '<\\/');
  const css = baseStyles(vfs);
  // TAILWIND: an app that uses Tailwind (its CSS has @tailwind directives, or a tailwind.config exists)
  // needs PostCSS to generate the utility classes — which the no-build in-browser preview can't run, so
  // the preview was UNSTYLED. The Tailwind Play CDN compiles Tailwind in the browser at runtime: load it,
  // and put the project CSS in a <style type="text/tailwindcss"> so @tailwind/@apply are processed too.
  // Vite apps import their CSS from JS (`import './index.css'`) rather than via a <link>, so most Tailwind
  // CSS arrives through the runtime loader's injectCss — which appends into the `#__nbai-tw` block below.
  // WHICH TAILWIND (src/lib/previewTailwind.ts): v3 directives → the Play CDN + the shadcn token config;
  // v4 (`@import "tailwindcss"`, `@theme`) → the v4 browser build, because the Play CDN compiles NOTHING
  // from a v4 stylesheet and the app renders as raw HTML (admin 2026-09-28). One detector, shared with the
  // client bundler, so the two renderers cannot disagree about what an app needs.
  const twProbe: Record<string, string> = { ...modules };
  for (const p of vfs.paths()) {
    if (p === 'package.json' || /(^|\/)tailwind\.config\.[cm]?[jt]s$/.test(p)) twProbe[p] = vfs.readText(p) ?? '';
  }
  const twFlavour = detectTailwindFlavour(twProbe);
  const usesTailwind = twFlavour != null;
  const tailwindCdn = tailwindHeadTags(twFlavour);
  // The red "DEMO — not real" block the platform put into the app's index.html (fakeFeatureScan.ts): this
  // shell builds its own <body>, so it has to carry the block, or the in-browser preview — the screen the
  // user looks at most — would show a demo login with no line on it. '' when the app has none.
  const honestyBanner = extractHonestyBanner(vfs.readText('index.html'));
  const twCss = tailwindStyleBody(twFlavour, css);
  const styleTag = usesTailwind
    ? `<style id="__nbai-tw" type="text/tailwindcss">\n${twCss}\n</style>`
    : (css ? `<style>\n${css}\n</style>` : '');

  // The loader runs in the browser. It transpiles each module with Babel (JSX
  // automatic runtime, so no React-in-scope needed), wires a CommonJS-style
  // require graph for the project's own files, and loads EVERY bare dependency
  // (react, react-dom, and any npm package in package.json) from esm.sh — so
  // complex React apps (router/state/UI libs) preview without a server.
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Preview</title>
<style>${APP_TOUCH_CSS}</style>
<script>${STORAGE_SHIM_SOURCE}
${APP_FEEL_LISTENER_SOURCE}</script>
${tailwindCdn}
${styleTag}
<script type="importmap">${importmap}</script>
${preloadTags}
${babelTag}
</head>
<body>
<div id="root"></div>
<!-- BOOT OVERLAY (admin 2026-07-07: "preview load ho raha hai ya fail, dikh hi nahi raha"): from the
     very first paint until the app actually mounts, a rotating Ashok Chakra + a live seconds counter
     make the loading phase VISIBLE — the blank-white mystery screen is gone. showError() and the
     25s watchdog below replace it with an explicit reason when the boot fails or hangs. -->
<div id="__nbai_boot" style="position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#ffffff;z-index:99998">
  <div style="width:64px;height:64px;animation:__nbai_spin 1.6s linear infinite">${ashokChakraSvg(64)}</div>
  <div style="font:13px/1.4 system-ui;color:#555">Loading preview… <span id="__nbai_boot_s" style="font-family:monospace;color:#888"></span></div>
</div>
<style>@keyframes __nbai_spin{to{transform:rotate(360deg)}}</style>
<script type="application/json" id="__bundle__">${payload}</script>
<script>
(function () {
  var bundle = JSON.parse(document.getElementById('__bundle__').textContent);
  var SOURCES = bundle.modules;
  var ENTRY = bundle.entry;
  // path → { writtenClass: scopedClass } for every CSS Module, built by src/lib/cssModules.ts.
  var CSS_MODULES = bundle.cssModules || {};
  // PHASE 2 — the app's own server, when the prover vouched for it. Null on every other page, which is
  // what keeps this whole path invisible to apps that never had a backend.
  var BACKEND_ENTRY = bundle.backendEntry || null;
  // True when every module arrived ALREADY COMPILED from the server — the device then runs no
  // compiler at all (no Babel download, no per-module transform on the phone's main thread).
  var PRECOMPILED = ${precompiled};
  var IMAP = ${importmap ? 'JSON.parse(document.querySelector(\'script[type="importmap"]\').textContent).imports' : '{}'};
  // Path aliases (e.g. '@' -> '/client/src'): rewrite an alias-prefixed import to a root-absolute
  // LOCAL path so it resolves against the project's own files instead of being fetched from the CDN.
  var ALIASES = ${aliasesJson};
  ${backendEntry ? `// Route the bare specifiers to the shims rather than to the CDN.
  ALIASES['express'] = '/${EXPRESS_SHIM_PATH.replace(/\.js$/, '')}';` : ''}
  ${usesPg ? `ALIASES['pg'] = '/${PG_SHIM_PATH.replace(/\.js$/, '')}';` : ''}
  function applyAlias(spec) {
    for (var a in ALIASES) {
      if (spec === a) return ALIASES[a];
      if (spec.indexOf(a + '/') === 0) return ALIASES[a] + spec.slice(a.length);
    }
    return spec;
  }
  var ESM = '${ESM}';
  // The base the importmap was BUILT with — the same-origin mirror when available, else esm.sh.
  // specUrlAlt slices the version segment out of importmap entries, so it must know the real base.
  var DEP_BASE = ${JSON.stringify(depBase)};
  // Fallback ESM CDN: if esm.sh flakes/times-out for a package, retry from jsdelivr's ESM (esm.run)
  // before giving up — one CDN hiccup should not blank the whole preview. (esm.run has no ?external
  // flag, so a React library loaded via the fallback may bundle its own React; acceptable only when
  // esm.sh is down anyway, and strictly better than a dead preview.)
  var ESM_ALT = 'https://esm.run/';
  // React's core loads as ONE unit from ONE rung, and is proven to be one React before the app runs —
  // see src/server/runtime/reactCoreLoader.ts for the report that cost a user five builds.
${REACT_CORE_LOADER_SOURCE}
  var cache = {};
  var bareCache = {};
  var bareLoadErrors = {}; // spec → the REAL reason its CDN import failed (surfaced in the error)
  // PROGRESS, not elapsed time. See the watchdog below — every module that finishes (or definitively
  // fails) stamps this, and that is what decides whether the preview is working or hung.
  var nbaiLastProgress = Date.now();
  var nbaiPkgsDone = 0;
  var nbaiPkgsTotal = 0;
  var nbaiPending = 0;   // package downloads currently IN FLIGHT — see nbaiPkgDeadline below
  function nbaiProgress() { nbaiLastProgress = Date.now(); }
  // Packages download in PARALLEL, so "nothing completed recently" does NOT by itself mean stuck: one
  // big dependency (firebase, @mui — a megabyte-plus) can still be streaming long after every small
  // one finished. Killing the preview then would repeat the exact bug the stall watchdog was built to
  // end. So a stall only counts while NOTHING is in flight, and each download carries its own generous
  // deadline — which is what guarantees nbaiPending returns to 0 even against a CDN that accepts the
  // connection and then never answers (the one hang a stall check cannot otherwise see).
  var PKG_TIMEOUT_MS = 180000;
  // ONE budget per PACKAGE, shared across every CDN rung — which is what the comment above always
  // claimed ("the shared per-package deadline") and what the code did NOT do.
  //
  // THE REAL COST OF THAT GAP (Mitrify report de674a44, 2026-08-21): each rung called this fresh, so a
  // package that never arrives burned 180 s on esm.sh, 180 s on the fallback CDN and 180 s on plain —
  // 540 SECONDS, NINE MINUTES, of a user watching a spinner before being told it failed. The report's
  // own error line spells it out: "timed out after 180s | alt CDN: timed out after 180s | plain:
  // timed out after 180s".
  //
  // Now the clock starts at the FIRST attempt for a spec and every later rung races what is LEFT of
  // it. A CDN that is merely slow still gets the generous window the big-dependency case needs
  // (firebase, @mui); a package that is never coming costs three minutes instead of nine, and the
  // fallback rungs still get their chance inside that window rather than after it.
  var nbaiPkgStart = {};
  function nbaiPkgDeadline(spec) {
    if (!nbaiPkgStart[spec]) nbaiPkgStart[spec] = Date.now();
    var left = PKG_TIMEOUT_MS - (Date.now() - nbaiPkgStart[spec]);
    var secs = Math.max(1, Math.round(PKG_TIMEOUT_MS / 1000));
    return new Promise(function (_res, rej) {
      setTimeout(function () { rej(new Error('timed out after ' + secs + 's')); }, Math.max(0, left));
    });
  }
  var missingLocal = {};   // resolved path → importer, for local files referenced but never created
  // 🖥️ EARLY PREVIEW (src/server/AgentV3/earlyPreview.ts). While a build is running, a SCREEN that is
  // imported but not written yet renders as a "being built" card that the next write replaces, instead
  // of nothing plus a red "missing file" banner. An entry written early then shows the app's real frame
  // at once. Only a capitalised name is a screen; a lowercase module (a helper, a hook) keeps the old
  // empty stub, because rendering a card where a value was expected would be a different bug. After
  // the build BUILDING is false and every missing file is reported exactly as before.
  var BUILDING = ${JSON.stringify(opts?.building === true)};
  var buildingLocal = {};  // resolved path → importer, for screens a running build has not written yet
  function nbaiPartName(p) {
    var parts = String(p || '').split('/');
    var base = parts.pop() || '';
    var dot = base.lastIndexOf('.');
    var name = dot > 0 ? base.slice(0, dot) : base;
    if (name === 'index' && parts.length) name = parts.pop() || name;
    return name;
  }
  function nbaiIsScreenName(n) { var c = String(n || '').charAt(0); return c >= 'A' && c <= 'Z'; }
  function nbaiBuildingPart(label) {
    return function NbaiBuildingPart() {
      var props = { role: 'status', 'data-nbai-building': label, style: { margin: '12px 0', padding: '16px', border: '1px dashed rgba(127,127,127,0.55)', borderRadius: '12px', background: 'rgba(127,127,127,0.08)', color: 'inherit', opacity: 0.85, font: '14px/1.4 system-ui, sans-serif', textAlign: 'center' } };
      var text = '\\u23F3 ' + label + ' is being built\\u2026';
      var R = bareCache['react'];
      if (R && !R.createElement && R['default']) R = R['default'];
      if (R && R.createElement) return R.createElement('div', props, text);
      var J = bareCache['react/jsx-runtime'];
      if (J && !J.jsx && J['default']) J = J['default'];
      if (J && J.jsx) { props.children = text; return J.jsx('div', props); }
      return null;
    };
  }
  var SRC_EXT = ['.jsx', '.js', '.tsx', '.ts', '.mjs'];
  // ROOT-LOCAL SPECIFIERS (CoreUI report 2026-07-07): real Vite apps import from the project ROOT
  // without a leading './' — \`import { logo } from 'src/assets/brand/logo'\`, \`from 'src/components'\`
  // (Vite resolve.alias / jsconfig baseUrl). The loader treated every such spec as an npm package and
  // sent it to the CDN (https://esm.sh/src/assets/brand/logo → dead preview). A spec whose first
  // segment names a top-level dir/file that actually EXISTS in this project is LOCAL, not bare.
  var ROOT_SEGS = {};
  Object.keys(SOURCES).forEach(function (p) { ROOT_SEGS[p.split('/')[0]] = true; });
  function isLocalRootSpec(spec) {
    if (!spec || spec.indexOf(':') >= 0) return false; // node:path / http(s): are never local
    return ROOT_SEGS.hasOwnProperty(spec.split('/')[0]);
  }
  // Local binary assets (images) are not in the text file map — imports of them resolve to a tiny
  // transparent placeholder URL so the app renders (Vite semantics: an image import IS a URL string).
  var IMG_RE = /\\.(png|jpe?g|gif|webp|avif|ico|bmp|svg)$/i;
  var IMG_PLACEHOLDER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  // Boot-overlay lifecycle: hidden the moment the app REALLY paints (first child in #root) or an
  // error takes over. THE WATCHDOG WATCHES PROGRESS, NOT THE CLOCK.
  //
  // It used to be a flat timeout — 25s, then raised to 45s for the same reason, and still firing on
  // apps that were merely slow (admin 2026-08-05: an old, fully-built app reopened days later, error
  // "npm packages are still downloading", with bareLoadErrors EMPTY — i.e. nothing had failed; a
  // working preview was killed mid-load). Raising the number again is a treadmill: any fixed ceiling
  // is wrong for SOME app on SOME network, and the bigger the project the more certainly it is wrong.
  //
  // A preview that is still pulling modules IS working, however long it takes; one that has not
  // advanced in STALL_MS is genuinely stuck. So every module that resolves — or definitively fails —
  // stamps nbaiLastProgress, and only a stall raises the error. A big app on a slow phone can now take
  // as long as it needs, and a truly hung one is reported FASTER than the old 45s.
  //
  // The absolute ceiling remains, far out, purely so a pathological loop cannot spin forever.
  var bootEl = document.getElementById('__nbai_boot');
  var bootStart = Date.now();
  var STALL_MS = 20000;        // no module has resolved for this long ⇒ genuinely stuck
  var HARD_CEILING_MS = 600000; // 10 min, backstop only
  var bootTick = setInterval(function () {
    var s = document.getElementById('__nbai_boot_s');
    if (!s) return;
    // Show real progress, not just a rising number. "12/34 packages" tells the user it is working;
    // a bare seconds counter on a slow network reads exactly like a hang.
    var secs = Math.round((Date.now() - bootStart) / 1000) + 's';
    s.textContent = nbaiPkgsTotal > 0 ? (nbaiPkgsDone + '/' + nbaiPkgsTotal + ' packages · ' + secs) : secs;
  }, 1000);
  function nbaiBootFail() {
    if (!bootEl) return; // already mounted or errored
    var failed = Object.keys(bareLoadErrors);
    var waited = Math.round((Date.now() - bootStart) / 1000);
    var reason = 'The preview stopped making progress after ' + waited + ' seconds.\\n\\n';
    if (failed.length) {
      reason += 'These npm packages FAILED to load from the CDN:\\n'
        + failed.map(function (s) { return '  • ' + s + ' — ' + bareLoadErrors[s]; }).join('\\n')
        + '\\n\\nCheck your network and tap the reload (↻) button to retry.';
    } else if (nbaiPending > 0) {
      reason += nbaiPending + ' of ' + nbaiPkgsTotal + ' packages were still downloading after ' + waited
        + ' seconds — the network is extremely slow right now. Tap the reload (↻) button to retry.';
    } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      reason += 'You appear to be OFFLINE. The preview needs the network once to download npm packages — reconnect and tap the reload (↻) button.';
    } else {
      reason += 'Loaded ' + nbaiPkgsDone + ' of ' + nbaiPkgsTotal + ' packages, then the network went quiet. Tap the reload (↻) button to retry.';
    }
    showError(reason);
  }
  var bootWatchdog = setInterval(function () {
    if (!bootEl) { clearInterval(bootWatchdog); return; }
    // A download still in flight is NOT a stall — a single large package can stream for a long time
    // after every small one has finished, and treating that quiet gap as a hang is precisely the
    // false failure this watchdog replaced. Its own per-package deadline bounds that wait instead.
    var stalled = nbaiPending === 0 && Date.now() - nbaiLastProgress > STALL_MS;
    if (stalled || Date.now() - bootStart > HARD_CEILING_MS) {
      clearInterval(bootWatchdog);
      nbaiBootFail();
    }
  }, 2000);
  function hideBoot() {
    if (!bootEl) return;
    bootEl.style.display = 'none';
    bootEl = null;
    clearInterval(bootTick);
    clearInterval(bootWatchdog);   // an interval now, not a timeout — see the watchdog above
  }
  // PAINTED = the app genuinely reached the screen. Everything before this moment is a boot, where a
  // failure must be SHOWN (a blank screen is the lie); everything after is a RUNNING app, where an
  // uncaught error must NOT be allowed to destroy it — see showError.
  var nbaiPainted = false;
  try {
    new MutationObserver(function () {
      if (document.getElementById('root').childNodes.length > 0) { nbaiPainted = true; hideBoot(); }
    }).observe(document.getElementById('root'), { childList: true });
  } catch (e) { /* observer unavailable — the explicit post-mount hide below still fires */ }

  // \`platform\` marks a fault that is the PREVIEW's own (see src/lib/previewPlatformFault.ts): the host
  // then knows not to offer a paid repair of the user's files for it.
  function showError(msg, platform) {
    // THE GAME-OVER CRASH (store's first real play report, 2026-08-15): this handler used to wipe
    // #root on EVERY uncaught error, forever. Right during boot — a failed boot must show its reason.
    // Wrong after the app painted: a mid-game throw (a storage write at game over) replaced the
    // running app's DOM with a red banner, which the player experienced as a hang. After paint the
    // error still reaches the host via the console mirror's own listeners; the app keeps its DOM.
    if (nbaiPainted) return;
    hideBoot(); // an explicit reason always replaces the loading chakra — never both, never neither
    var el = document.getElementById('root');
    el.innerHTML = '<pre style="white-space:pre-wrap;color:#b00;padding:16px;font:13px/1.5 monospace">Preview error:\\n' +
      String(msg).replace(/&/g,'&amp;').replace(/</g,'&lt;') + '</pre>';
    // Report the REAL preview error up to the host so it can be captured into the build report
    // (cross-origin srcdoc → postMessage is the only channel). Best-effort; the iframe still shows it.
    try { (window.parent || window.top).postMessage({ __nbaiPreviewError: true, source: 'in-browser', message: String(msg), platform: platform === true }, '*'); } catch (e) {}
  }
  // CONSOLE MIRROR + FAILED-NETWORK MIRROR — the shared bridge (see AgentV3/previewBridge.ts).
  //
  // This used to be ~28 lines written INLINE here, which is precisely why the LIVE preview had no
  // console: the mirror existed only in the document THIS module builds. It now lives in one module
  // that both previews interpolate, so the live sandbox and the in-browser render can never drift —
  // the same class of bug as the four copies of safeRelPath this repo already paid for once.
${previewBridgeSource('in-browser')}
  // PROCESS SHIM (Phase 1b) — the same bug class as import.meta, one layer along. "process" is a Node
  // global; in a browser it does not exist, so a module reading process.env.NODE_ENV throws
  // "ReferenceError: process is not defined" and dies, taking the preview with it. That line is one of
  // the most common in ordinary React source (dev-only logging and checks), and while packages from the
  // dependency mirror are built with it already substituted, the USER's own code is not — and the
  // user's own code is the entire imported project.
  //
  // Defined on window so a free "process" identifier inside a module resolves through the global scope
  // chain, which covers the precompiled path and the browser-compiled path with one declaration. An
  // existing process (a page that already polyfilled one) is left completely alone.
  ${PROCESS_SHIM_SOURCE}
  ${NAVDATA_RUNTIME_SOURCE}
  function dirname(p) { var i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }
  function normalize(p) {
    var parts = p.split('/'), out = [];
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (seg === '' || seg === '.') continue;
      if (seg === '..') out.pop(); else out.push(seg);
    }
    return out.join('/');
  }
  function resolve(importer, spec) {
    var base = spec.charAt(0) === '/' ? spec.slice(1) : normalize(dirname(importer) + '/' + spec);
    var t = [base];
    for (var i = 0; i < SRC_EXT.length; i++) t.push(base + SRC_EXT[i]);
    t.push(base + '.css', base + '.json');
    for (var k = 0; k < SRC_EXT.length; k++) t.push(base + '/index' + SRC_EXT[k]);
    for (var j = 0; j < t.length; j++) if (SOURCES.hasOwnProperty(t[j])) return t[j];
    return base;
  }
  function interop(ns) { var m = {}; for (var k in ns) m[k] = ns[k]; m.__esModule = true; if (m.default === undefined) m.default = ns; return m; }
  var styleEl, twStyleEl;
  function injectCss(text) {
    var t = text || '';
    // CSS carrying @tailwind/@apply MUST land in a <style type="text/tailwindcss"> so the Tailwind Play
    // CDN compiles it — a plain <style> would leave the directives as inert (no-op) CSS and the app would
    // render unstyled. Reuse the head's #__nbai-tw block when present (Vite imports CSS from JS at runtime).
    // Every Tailwind directive, v3 and v4 alike (src/lib/previewTailwind.ts) — a v4 @import "tailwindcss"
    // in a plain <style> is an unresolvable import and the app renders unstyled. (No backticks in this
    // comment: it lives inside the loader's template literal.)
    if (/${TAILWIND_DIRECTIVE_RE_SOURCE}/.test(t)) {
      if (!twStyleEl) {
        twStyleEl = document.getElementById('__nbai-tw');
        if (!twStyleEl) { twStyleEl = document.createElement('style'); twStyleEl.setAttribute('type', 'text/tailwindcss'); document.head.appendChild(twStyleEl); }
      }
      twStyleEl.appendChild(document.createTextNode('\\n' + t));
      return;
    }
    if (!styleEl) { styleEl = document.createElement('style'); document.head.appendChild(styleEl); }
    styleEl.appendChild(document.createTextNode('\\n' + t));
  }

  // The runtime twin of importMetaObjectSource (previewImportMeta.ts). The env literal is interpolated
  // from the SAME exported constant the server path uses, so the two can never disagree about what an
  // app sees. "hot" stays undefined on purpose — there is no HMR in a static render, and an app guarded
  // with "if (import.meta.hot)" must take the false branch rather than register callbacks that never fire.
  function nbaiImportMeta(p) {
    // No regex on purpose: this whole loader is a template literal, where a backslash escape is
    // consumed before the browser ever sees it — /^\\/+/ silently emitted the broken /^/+/ and the
    // page stopped parsing. A plain loop cannot be mangled by the layer it is written inside.
    var s = String(p);
    while (s.charAt(0) === '/') s = s.slice(1);
    return { url: 'file:///' + s, env: ${IMPORT_META_ENV_SOURCE}, hot: undefined };
  }

  function requireModule(path) {
    if (cache.hasOwnProperty(path)) return cache[path].exports;
    var code = SOURCES[path];
    if (code == null) throw new Error('Module not found: ' + path);
    // A CSS Module hands its importer the class map (default export = the map, every class also named);
    // a plain stylesheet is injected and exports nothing. Shape from cssModuleExportsJs — shared with the
    // client bundler, so the two loaders cannot drift.
    if (/\\.module\\.css$/.test(path)) { injectCss(code); cache[path] = { exports: ${cssModuleExportsJs('CSS_MODULES[path]')} }; return cache[path].exports; }
    if (/\\.css$/.test(path)) { injectCss(code); cache[path] = { exports: {} }; return cache[path].exports; }
    if (/\\.json$/.test(path)) { cache[path] = { exports: JSON.parse(code) }; return cache[path].exports; }
    var isTs = /\\.tsx?$/.test(path), isTsx = /\\.tsx$/.test(path);
    // 🔒 development:false, AND IT MUST STAY FALSE. This one boolean killed every React app in the
    // in-browser preview, including games published 10-12 days earlier that had never been touched
    // (admin report 2026-08-27, a calculator and a car-racing game on App Mart):
    //
    //     Preview error: Run src/main.tsx: (0, _jsxDevRuntime.jsxDEV) is not a function
    //
    // development:true makes Babel emit jsxDEV(...) calls against the react/jsx-dev-runtime module.
    // React's PRODUCTION build of that module -- which is what a CDN serves by default -- contains,
    // verbatim:
    //
    //     exports.Fragment = REACT_FRAGMENT_TYPE
    //     exports.jsxDEV = void 0            <- react/cjs/react-jsx-dev-runtime.production.js
    //
    // So the module resolves, the object exists, and its one function is undefined. Every JSX element
    // in the app then throws on first render. The plain react/jsx-runtime module (development:false)
    // exports real jsx and jsxs functions in BOTH builds, so it cannot fail this way at all.
    //
    // WHAT WE GIVE UP: nothing that is still used. development:true also attached each element's
    // source position for the Visual Editor to read off the fiber's _debugSource. The Visual Editor
    // stopped reading _debugSource on 2026-07-29 -- it was null for library and nested elements and is
    // gone in React 19 -- and now uses the data-nbai-src attribute stamped by nbaiSrcPlugin below,
    // which is our own plugin and independent of the JSX runtime. Nothing in the codebase reads
    // _debugSource at runtime any more. This flag was paying a real cost for a dead consumer.
    //
    // NOTE FOR WHOEVER EDITS THIS COMMENT: it lives INSIDE a template literal (this whole function is
    // built as a string and shipped to the browser). A backtick here ends the literal and breaks the
    // file, so the module names above are written bare on purpose.
    //
    // allowDeclareFields:true — Babel's preset-typescript otherwise THROWS on a declare class field
    // ("The 'declare' modifier is only allowed when 'allowDeclareFields' is enabled"), even though tsc
    // and vite/esbuild accept it silently. Without this the in-browser preview white-screens on any app
    // whose class components use declare-state/declare-props (a legal, common TS pattern), while the
    // build's own tsc gate and the E2B/vite preview pass — a compiler divergence that shipped a broken
    // preview as "verified". Enabling it erases the type-only fields exactly like tsc does.
    var presets = isTs
      ? [['react', { runtime: 'automatic', development: false }], ['typescript', { isTSX: isTsx, allExtensions: true, allowDeclareFields: true }]]
      : [['react', { runtime: 'automatic', development: false }]];
    var transformed;
    // VISUAL EDITOR mapping (reliable, admin 2026-07-29): stamp data-nbai-src="file:line:col" onto every
    // HOST (lowercase) JSX element of the USER's code so the inspector can map ANY clicked element back to
    // its real source via el.closest('[data-nbai-src]') — instead of React's _debugSource, which is null
    // for library/nested elements (shadcn/lucide/etc.) and gone in React 19, the reason "Edit" silently
    // did nothing on most clicks. Line/col match _debugSource's 1-based convention so VisualEditPatcher is
    // unchanged. Runs before the react preset transforms the JSX away.
    var nbaiSrcPlugin = function (babel) {
      var t = babel.types;
      return { visitor: { JSXOpeningElement: function (p) {
        var nm = p.node.name;
        if (!nm || nm.type !== 'JSXIdentifier') return;                 // skip <Component/> and member/namespace
        var tag = nm.name;
        if (tag.charAt(0) !== tag.charAt(0).toLowerCase()) return;       // host (lowercase) elements only
        if (!p.node.loc) return;
        for (var i = 0; i < p.node.attributes.length; i++) {
          var a = p.node.attributes[i];
          if (a.type === 'JSXAttribute' && a.name && a.name.name === 'data-nbai-src') return; // no dup
        }
        var v = path + ':' + p.node.loc.start.line + ':' + (p.node.loc.start.column + 1);
        p.node.attributes.push(t.jsxAttribute(t.jsxIdentifier('data-nbai-src'), t.stringLiteral(v)));
      } } };
    };
    // IMPORT.META (Phase 1b) — the browser twin of importMetaPlugin (previewImportMeta.ts). Babel's
    // commonjs transform leaves \`import.meta\` verbatim, and \`import.meta\` inside a new Function body
    // is a SyntaxError that kills the module and with it the whole preview — the single biggest reason
    // an IMPORTED Vite app showed nothing. Replaced with an identifier the wrapper binds below.
    // Hand-written here because this path builds a script as a template string and cannot import a
    // module; previewImportMeta.test.ts locks the two together, exactly as the stamping plugin is.
    var nbaiImportMetaPlugin = { visitor: { MetaProperty: function (p) { p.replaceWithSourceString(${JSON.stringify(IMPORT_META_IDENT)}); } } };
    // Precompiled pages: the server already ran this exact transform (PreviewPrecompile.ts) — the
    // code in SOURCES IS the compiled output, so it runs as-is. The Babel branch is the fallback
    // path and the two must stay semantically identical (locked by ReactPreview.precompile.test.ts).
    try { transformed = PRECOMPILED ? code : Babel.transform(code, { filename: path, presets: presets, plugins: [nbaiSrcPlugin, nbaiImportMetaPlugin, 'transform-modules-commonjs'], sourceType: 'module' }).code; }
    catch (e) { throw new Error('Compile ' + path + ': ' + e.message); }
    var module = { exports: {} };
    cache[path] = module;
    function localRequire(spec) {
      spec = applyAlias(spec); // @/… → /client/src/… so it resolves locally, not via the CDN
      // node: builtins cannot run in a browser — stub them (usually only config-file imports) so one
      // stray \`import path from 'node:path'\` never kills the whole preview.
      if (spec.indexOf('node:') === 0) {
        console.warn('[preview] node builtin stubbed in the browser preview:', spec);
        var nodeStub = new Proxy(function () { return ''; }, {
          get: function (_t, k) { if (k === '__esModule') return true; if (k === 'default') return nodeStub; return function () { return ''; }; },
        });
        return nodeStub;
      }
      // Root-local Vite import ('src/…') → make it a local absolute path, NEVER a CDN package.
      if (spec.charAt(0) !== '.' && spec.charAt(0) !== '/' && isLocalRootSpec(spec)) spec = '/' + spec;
      if (spec.charAt(0) !== '.' && spec.charAt(0) !== '/') {
        if (bareCache[spec]) return bareCache[spec];
        // Surface the REAL reason the CDN import failed (CSP block, network/fetch error, 404, CORS)
        // instead of a bare "not in package.json" — this is what pinpoints why React won't load.
        if (bareLoadErrors[spec]) throw new Error('Could not load "' + spec + '" (imported by ' + path + ') from the CDN: ' + bareLoadErrors[spec]);
        throw new Error('Missing dependency "' + spec + '" (imported by ' + path + '). It is not in package.json.');
      }
      var resolved = resolve(path, spec);
      // RESILIENCE: a single local file the generator referenced but never created (a "dangling
      // import", e.g. NoteCard importing ../utils/formatDate) should NOT blank the ENTIRE preview.
      // Instead of throwing, substitute a forgiving stub so the rest of the app renders, and record
      // the gap so a banner can tell the user exactly which file is missing (honest, not hidden).
      if (!SOURCES.hasOwnProperty(resolved)) {
        // A local IMAGE import (binary — never in the text file map) is a URL string in Vite
        // semantics: hand back a transparent placeholder so avatars/logos degrade gracefully
        // instead of the import dying at the CDN (the CoreUI avatars/*.jpg failure).
        if (IMG_RE.test(resolved)) {
          cache[resolved] = { exports: { __esModule: true, default: IMG_PLACEHOLDER } };
          return cache[resolved].exports;
        }
        // A missing stylesheet is CSS, not a component. A function stub here is what the phone
        // then reported as a blank page and a content-free "Script error."
        if (/\\.css$/i.test(resolved) || /\\.css$/i.test(spec)) {
          if (BUILDING) buildingLocal[resolved] = path; else missingLocal[resolved] = path;
          cache[resolved] = { exports: { __esModule: true, default: {} } };
          return cache[resolved].exports;
        }
        if (BUILDING && nbaiIsScreenName(nbaiPartName(resolved))) {
          buildingLocal[resolved] = path;
          var part = nbaiBuildingPart(nbaiPartName(resolved));
          var partStub = new Proxy(part, {
            get: function (_t, k) {
              if (k === '__esModule') return true;
              if (k === 'default') return part;
              if (typeof k === 'string' && nbaiIsScreenName(k)) return nbaiBuildingPart(k);
              return function () { return ''; };
            },
          });
          cache[resolved] = { exports: partStub };
          return partStub;
        }
        // Mid-build a missing helper is not written YET, not missing: it gets the empty stub but no red
        // "missing file" report — that report is for a build that has finished.
        if (BUILDING) buildingLocal[resolved] = path; else missingLocal[resolved] = path;
        var stub = new Proxy(function () { return ''; }, {
          get: function (_t, k) { if (k === '__esModule') return true; if (k === 'default') return stub; return function () { return ''; }; },
        });
        cache[resolved] = { exports: stub };
        return stub;
      }
      return requireModule(resolved);
    }
    // The 4th parameter binds what the plugin substituted for \`import.meta\`. Passed as an argument
    // rather than declared in the source so it works for BOTH paths identically: a precompiled module
    // already carries its own \`var\` declaration (which simply shadows this), while a browser-compiled
    // one relies on this binding.
    try { (new Function('require', 'module', 'exports', ${JSON.stringify(IMPORT_META_IDENT)}, transformed))(localRequire, module, module.exports, nbaiImportMeta(path)); }
    catch (e) { throw new Error('Run ' + path + ': ' + e.message); }
    return module.exports;
  }

  var NON_RUNTIME = new RegExp(${JSON.stringify(NON_RUNTIME_FILE_SOURCE)}, 'i');
  // WHAT EACH MODULE REALLY IMPORTS — read from its syntax tree by the server (PreviewPrecompile.ts
  // importCollectorPlugin), for every module the server compiled. The scan of the source TEXT below read
  // English as code: a message saying "could not load X from " + url, or a comment saying from 'a' to 'b',
  // became a package to download, and the app waited for it on three CDN rungs before it could start
  // (admin report 2026-12-18, games that hang on opening). A module the server did not compile (the
  // browser-compiler fallback page, and the platform's own shims added after the compile) is still scanned
  // as text: nothing else knows its imports.
  var IMPORTS = bundle.imports || null;
  function collectBare() {
    var found = {}, re = /(?:from|import|require\\(|import\\()\\s*['"]([^'"]+)['"]/g;
    // Skip node: builtins (browser can't load them; vite.config imports land here too) and
    // root-local Vite specs ('src/…' — they resolve from THIS project's files, never the CDN).
    function take(raw) { var s = applyAlias(raw); if (s && s.charAt(0) !== '.' && s.charAt(0) !== '/' && s.indexOf('node:') !== 0 && !isLocalRootSpec(s)) found[s] = true; }
    Object.keys(SOURCES).forEach(function (p) {
      // Test, spec and tool-config files never run in the app — their imports are never pre-loaded
      // (see src/lib/previewNonRuntimeFiles.ts).
      if (NON_RUNTIME.test(p)) return;
      if (IMPORTS && Object.prototype.hasOwnProperty.call(IMPORTS, p)) { IMPORTS[p].forEach(take); return; }
      var src = SOURCES[p] || '', m; re.lastIndex = 0;
      while ((m = re.exec(src))) take(m[1]);
    });
    return Object.keys(found);
  }
  function specUrl(spec) {
    if (IMAP[spec]) return IMAP[spec];
    var root = spec.charAt(0) === '@' ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
    // Sub-path import of a mapped package ('firebase/app', 'react-router-dom/server'): insert
    // the sub-path BEFORE the entry's ?external=… query so the deep import keeps the same
    // single-shared-React externalization.
    if (IMAP[root]) {
      var base = IMAP[root], qi = base.indexOf('?');
      if (qi < 0) return base + spec.slice(root.length);
      return base.slice(0, qi) + spec.slice(root.length) + base.slice(qi);
    }
    // Unknown dep (not in package.json): same targeted external so it shares the single React.
    var isReactPkg = root === 'react' || root === 'react-dom';
    return ESM + spec + (isReactPkg ? '' : ${JSON.stringify(EXTERNAL_REACT_Q)});
  }
  // Fallback URL for the SAME spec on the alternate CDN (pins the version from the importmap when known
  // so the fallback matches package.json, e.g. react@18.3.1). Used only when specUrl() failed to load.
  function specUrlAlt(spec) {
    var root = spec.split('/')[0]; if (spec[0] === '@') root = spec.split('/').slice(0, 2).join('/');
    if (IMAP[root]) { var b = IMAP[root], qi = b.indexOf('?'); var noQ = qi < 0 ? b : b.slice(0, qi); var verPart = noQ.slice(DEP_BASE.length + root.length); return ESM_ALT + root + verPart + spec.slice(root.length); }
    return ESM_ALT + spec;
  }

  var lastBootDetail = '';
  var origConsoleError = console.error;
  console.error = function () {
    try {
      if (!lastBootDetail) {
        var parts = [];
        for (var i = 0; i < arguments.length; i++) {
          var a = arguments[i];
          if (a && typeof a === 'object' && (a.message || a.stack)) parts.push(String(a.message || a.stack));
          else parts.push(String(a));
        }
        var line = parts.join(' ').trim();
        if (line && line !== 'Script error.' && line !== 'Script error') lastBootDetail = line.slice(0, 1500);
      }
    } catch (ignore) {}
    return origConsoleError.apply(console, arguments);
  };
  function bootErrorMessage(e) {
    if (e && e.target && e.target !== window && e.target.nodeType === 1) return '';
    var err = e && e.error;
    var msg = (err && err.message) || (e && e.message) || '';
    var stack = err && err.stack;
    if (!msg || msg === 'Script error.' || msg === 'Script error') {
      if (stack && stack !== msg) msg = stack;
      else if (lastBootDetail) msg = lastBootDetail;
      else msg = 'The app crashed while starting' + ((e && e.filename) ? (' (' + e.filename + ':' + (e.lineno || 0) + ')') : '') + '. The browser hid the real reason.';
    } else if (stack && stack.indexOf(msg) < 0) msg = msg + '\\n' + stack;
    return msg;
  }
  window.addEventListener('error', function (e) { var msg = bootErrorMessage(e); if (msg) showError(msg); });
  window.addEventListener('unhandledrejection', function (e) { showError((e && e.reason && (e.reason.stack || e.reason.message)) || e.reason || 'Promise rejected'); });

  function loadScript(u){return new Promise(function(res){var s=document.createElement('script');s.src=u;s.onload=res;s.onerror=res;document.head.appendChild(s);});}
  var BABEL_FALLBACKS = ${JSON.stringify(BABEL_FALLBACKS)};

  var forced = ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime'];
  (async function () {
    try {
      // Self-hosted compiler loads from <head>; if that failed, try CDN fallbacks before giving up.
      // A PRECOMPILED page ships no compiler and needs none — the compile already happened on the
      // server, so boot goes straight to dependencies.
      for (var bi = 0; bi < BABEL_FALLBACKS.length && !PRECOMPILED && typeof Babel === 'undefined'; bi++) { await loadScript(BABEL_FALLBACKS[bi]); }
      if (!PRECOMPILED && typeof Babel === 'undefined') { showError('Could not load the preview compiler (network blocked?).'); return; }
      var bare = collectBare();
      forced.forEach(function (s) { if (bare.indexOf(s) < 0) bare.push(s); });
      nbaiPkgsTotal = bare.length; nbaiProgress();
      // REACT'S CORE FIRST, AS ONE UNIT (autopsy "Lekhan Sahyak", 2026-09-27). Each core spec used to
      // walk its own rung ladder, so \`react\` could land on jsdelivr while \`react-dom/client\` came
      // from the mirror — two Reacts, a null hook dispatcher, and a crash the user was offered a paid
      // repair for. The group moves between rungs together, and a probe proves one React before the
      // app runs. Pinned rungs only: the unpinned "plain" rung below could serve a different major.
      var REACT_CORE = ${JSON.stringify(REACT_CORE_SPECS)};
      var coreRungs = [specUrl, specUrlAlt];
      if (DEP_BASE !== ESM) coreRungs.push(function (s) { var u = specUrl(s); return u.indexOf(DEP_BASE) === 0 ? ESM + u.slice(DEP_BASE.length) : u; });
      var core = { mods: null, single: false, rung: -1, errors: [] };
      nbaiPending++;
      try {
        core = await nbaiLoadReactCore(REACT_CORE, coreRungs, function (u) { return import(u); }, nbaiPkgDeadline, interop, function () { return document.createElement('div'); });
      } catch (e) {
        core.errors.push((e && e.message) ? e.message : String(e));
      } finally {
        nbaiPending--; nbaiPkgsDone += REACT_CORE.length; nbaiProgress();
      }
      if (core.mods) {
        REACT_CORE.forEach(function (s) { bareCache[s] = core.mods[s]; });
        if (core.rung > 0) console.warn('[preview] loaded React from fallback rung', core.rung + 1, '—', core.errors.join(' | '));
      } else {
        REACT_CORE.forEach(function (s) { bareLoadErrors[s] = core.errors.join(' | ') || 'could not be loaded'; });
      }
      if (core.mods && !core.single) {
        console.warn('[preview] no rung served one consistent React —', core.errors.join(' | '));
        // What each rung did, in words that name no vendor — so the admin's report says WHICH rung
        // refused instead of only that one did (autopsy 1a32248f carried no per-rung evidence at all).
        var rungWhy = nbaiRungSummary(core.errors);
        showError(${JSON.stringify(REACT_SPLIT_FAULT_MESSAGE)} + (rungWhy ? ' (' + rungWhy + ')' : ''), true);
        return;
      }
      bare = bare.filter(function (s) { return REACT_CORE.indexOf(s) < 0; });
      await Promise.all(bare.map(async function (spec) {
        // An npm package's CSS file ('simplebar-react/dist/simplebar.min.css') is a STYLESHEET, not
        // an ES module — dynamic import() of it fails outright (the CoreUI failure). Load it as a
        // <link> from the CDN (raw file, no ?external query) and satisfy the import with an empty
        // module, exactly what a bundler does with CSS imports.
        if (/\\.css$/i.test(spec)) {
          var link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = specUrl(spec).split('?')[0];
          document.head.appendChild(link);
          bareCache[spec] = { __esModule: true, default: {} };
          nbaiPkgsDone++; nbaiProgress();
          return;
        }
        // Each rung races the shared per-package deadline, so a CDN that accepts the connection and
        // then never answers cannot hold nbaiPending above zero forever (see nbaiPkgDeadline).
        nbaiPending++;
        try {
          try { bareCache[spec] = interop(await Promise.race([import(specUrl(spec)), nbaiPkgDeadline(spec)])); }
          catch (e) {
            // esm.sh flaked for this package — retry ONCE from the fallback CDN before giving up, so a
            // single transient CDN hiccup doesn't blank the whole preview.
            try {
              bareCache[spec] = interop(await Promise.race([import(specUrlAlt(spec)), nbaiPkgDeadline(spec)]));
              console.warn('[preview] loaded', spec, 'from fallback CDN after esm.sh failed');
            } catch (e2) {
              // LAST RUNG (Conduit report 2026-07-07): plain esm.sh WITHOUT the react-externalization
              // query. A legacy package (React 16/17 era) whose externalized \`import {Component} from
              // 'react'\` hits a named-export binding mismatch ("does not provide an export named
              // 'Component'") loads fine when it bundles its OWN react copy. Class-component apps
              // tolerate that; a rare dual-React hook conflict then surfaces as its own honest error.
              try {
                bareCache[spec] = interop(await Promise.race([import(ESM + spec), nbaiPkgDeadline(spec)]));
                console.warn('[preview] loaded', spec, 'WITHOUT react-externalization (legacy interop fallback)');
              } catch (e3) {
                // Record EVERY rung's real failure so the surfaced error names the true causes,
                // not just the first rung's message.
                bareLoadErrors[spec] = [
                  (e && e.message) ? e.message : String(e),
                  (e2 && e2.message) ? 'alt CDN: ' + e2.message : '',
                  (e3 && e3.message) ? 'plain: ' + e3.message : '',
                ].filter(Boolean).join(' | ');
                console.warn('[preview] failed to load', spec, 'on all 3 rungs —', bareLoadErrors[spec]);
              }
            }
          }
        } finally {
          // Settled either way — loaded or definitively failed. A definitive failure IS progress: it
          // is what lets the wait end instead of hanging on a package that is never going to arrive.
          nbaiPending--; nbaiPkgsDone++; nbaiProgress();
        }
      }));
      // SECOND LAYER: nothing may crash for want of a DEBUG-ONLY export.
      //
      // The transform above no longer emits jsxDEV, which is the real fix. This is the net under it,
      // because we do not control every module that reaches this loader: a user's own vendored or
      // pre-built file, an npm package shipping a dev-runtime build, or a future config drift can all
      // still call jsxDEV — and React's PRODUCTION jsx-dev-runtime answers with "void 0" rather than a
      // function, which is not a failure any caller can see coming. (No backticks in this comment: it
      // is inside a template literal, and one would end the string and break the file.)
      //
      // The substitution is exact, not approximate. jsxDEV(type, config, key, isStaticChildren, …)
      // differs from jsx/jsxs ONLY in the trailing arguments, which exist for development warnings and
      // for the source position we no longer read. Static children route to jsxs exactly as the real
      // implementation does. If react/jsx-runtime is itself unavailable we leave the module alone, so
      // the honest "could not load React" error stands instead of a stub that pretends.
      (function () {
        var dev = bareCache['react/jsx-dev-runtime'];
        if (dev && typeof dev.jsxDEV === 'function') return;
        var rt = bareCache['react/jsx-runtime'] || {};
        var jsx = rt.jsx || (rt.default && rt.default.jsx);
        var jsxs = rt.jsxs || (rt.default && rt.default.jsxs) || jsx;
        if (typeof jsx !== 'function') return;
        var patched = {};
        for (var k in (dev || {})) patched[k] = dev[k];
        patched.jsxDEV = function (type, config, maybeKey, isStaticChildren) {
          return (isStaticChildren && typeof jsxs === 'function' ? jsxs : jsx)(type, config, maybeKey);
        };
        if (patched.Fragment === undefined) patched.Fragment = rt.Fragment || (rt.default && rt.default.Fragment);
        patched.__esModule = true;
        patched.default = patched;
        bareCache['react/jsx-dev-runtime'] = patched;
        console.warn('[preview] react/jsx-dev-runtime had no jsxDEV (production build) — substituted the standard JSX runtime.');
      })();

      // THE APP'S OWN SERVER RUNS FIRST. The bridge patches fetch, the server module registers its
      // routes, and only then does the frontend mount — otherwise a component fetching on mount would
      // race the server that is supposed to answer it. A server that throws must NOT take the frontend
      // down with it: the app still renders, and its API calls fail honestly, which is strictly better
      // than a blank page.
      ${backendEntry ? `try {
        var nbaiBridge = requireModule('${BACKEND_BRIDGE_PATH}');
        requireModule(BACKEND_ENTRY);
        var nbaiExpress = requireModule('${EXPRESS_SHIM_PATH}');
        var nbaiApp = nbaiExpress && (nbaiExpress.__nbaiLastApp || (nbaiExpress.default && nbaiExpress.default.__nbaiLastApp));
        if (nbaiApp) nbaiBridge.register(nbaiApp);
        else console.warn('[preview] the server module ran but created no app — API calls will go to the network');
      } catch (e) {
        console.warn('[preview] the app server could not start:', (e && e.message) || e);
      }` : ''}
      requireModule(ENTRY);
      // The entry executed without throwing — the app is mounting. The MutationObserver above
      // normally hides the boot overlay on the first real paint; this explicit hide covers apps
      // that render outside #root (portals, canvas appended to body — the coin-collector case) so
      // the chakra can never sit over a working app. It marks PAINTED for the same apps, so a later
      // runtime error cannot paint the boot-failure banner over an app that is visibly running.
      setTimeout(function () { nbaiPainted = true; hideBoot(); }, 300);
      // If any local file was missing, the app still rendered (stubbed) — show an honest, non-blocking
      // banner naming the missing files and report them to the host so the build report captures them.
      var pending = Object.keys(buildingLocal);
      if (pending.length) console.info('[preview] still being built: ' + pending.join(', '));
      var miss = Object.keys(missingLocal);
      if (miss.length) {
        var note = 'Missing file' + (miss.length > 1 ? 's' : '') + ' (stubbed so the preview still renders): '
          + miss.map(function (m) { return m + ' (imported by ' + missingLocal[m] + ')'; }).join('; ');
        var bar = document.createElement('div');
        bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#7c2d12;color:#fed7aa;font:12px/1.4 system-ui;padding:6px 10px';
        bar.textContent = '⚠️ ' + note;
        document.body.appendChild(bar);
        try { (window.parent || window.top).postMessage({ __nbaiPreviewError: true, source: 'in-browser', message: note }, '*'); } catch (e) {}
        console.warn('[preview]', note);
      }
    } catch (err) {
      // Show the actual MESSAGE first — some browsers (notably iOS Safari) put only stack FRAMES in
      // err.stack with no message line, which is why a real reason like "Cannot resolve './x' imported
      // by src/App.tsx" used to surface as a cryptic "requireModule@about:srcdoc:81". The message is the
      // useful part; the stack is appended after it for context.
      var emsg = (err && err.message) ? err.message : '';
      var estk = (err && err.stack) ? err.stack : '';
      showError(emsg ? (estk && estk.indexOf(emsg) < 0 ? emsg + '\\n\\n' + estk : (estk || emsg)) : (estk || String(err)));
    }
  })();
})();
</script>
${VISUAL_EDITOR_SCRIPT}
${honestyBanner}
</body>
</html>`;
}

// VISUAL EDITOR (v1) — a separate script/scope from the loader above so it never interferes with the
// module graph. Toggled on/off by the PARENT page via postMessage (never active unless explicitly
// turned on), and reports back through postMessage too — this document is same-origin `srcDoc`, so a
// direct call would also work, but postMessage matches the established pattern this preview already
// uses for error reporting (__nbaiPreviewError), keeping ONE communication channel.
//
// Mechanism: `data-nbai-src="file:line:col"`, stamped onto every host JSX element of the USER's code by
// nbaiSrcPlugin at transform time, and read back with `el.closest('[data-nbai-src]')`. So a clicked
// element maps to EXACTLY the JSX that produced it — no guessing, every React version, library and
// nested elements included.
//
// ⚠️ THIS COMMENT USED TO SAY the mechanism was React's `_debugSource`, attached by the JSX transform's
// development:true. That stopped being true on 2026-07-29 (when the stamp replaced it) and the JSX
// transform stopped setting development:true on 2026-08-27 — it was emitting jsxDEV, which React's
// production runtime does not implement. `_debugSource` therefore reads null now. It remains as the
// last fallback in srcFor below, which costs nothing and covers no case the stamp misses; the editor
// does not depend on it and has not for a month. Corrected here rather than left to mislead the next
// person into "restoring" a flag that breaks every published app.
const VISUAL_EDITOR_SCRIPT = `<script>
(function () {
  var editMode = false;
  var hovered = null;
  var editing = null;
  var selected = null;      // the element picked in edit mode (Phase 2 — toolbar/resize/reposition target)
  var selectedSrc = null;   // { fileName, lineNumber, columnNumber } for the selected element
  // MULTI-ELEMENT SELECT (ROADMAP §2): ctrl/cmd/shift-click adds more elements. 'selected' stays the
  // PRIMARY one — it keeps owning the resize grip and text editing, which are single-element by nature —
  // and 'extras' holds the rest. A style change applies to the primary AND every extra.
  var extras = [];          // [{ el, src }]

  function fiberOf(el) {
    var key = Object.keys(el).find(function (k) { return k.indexOf('__reactFiber$') === 0; });
    return key ? el[key] : null;
  }
  function debugSourceFor(el) {
    var fiber = fiberOf(el);
    while (fiber) {
      if (fiber._debugSource) return fiber._debugSource;
      fiber = fiber.return;
    }
    return null;
  }
  // Reliable source: the nearest ancestor carrying data-nbai-src="file:line:col" (stamped at transform
  // time). Works for library/nested elements and every React version. Falls back to _debugSource.
  function srcFor(el) {
    var host = el && el.closest ? el.closest('[data-nbai-src]') : null;
    if (host) {
      var raw = host.getAttribute('data-nbai-src') || '';
      var c2 = raw.lastIndexOf(':'), c1 = raw.lastIndexOf(':', c2 - 1);
      if (c1 > 0 && c2 > c1) {
        var f = raw.slice(0, c1), ln = parseInt(raw.slice(c1 + 1, c2), 10), co = parseInt(raw.slice(c2 + 1), 10);
        if (f && ln) return { host: host, fileName: f, lineNumber: ln, columnNumber: co || 1 };
      }
    }
    var d = debugSourceFor(el);
    if (d && d.fileName) return { host: el, fileName: d.fileName, lineNumber: d.lineNumber, columnNumber: d.columnNumber };
    return null;
  }
  // Honest feedback: a brief red dashed outline when a clicked element maps to no editable source (so the
  // user never faces a silent no-op — the old behaviour that made "Edit" feel broken).
  function flashNotEditable(el) {
    if (!el || !el.style) return;
    var prev = el.style.outline;
    el.style.outline = '2px dashed #f43f5e';
    setTimeout(function () { el.style.outline = prev; }, 600);
  }
  function clearHover() {
    if (hovered) { hovered.style.outline = ''; hovered.style.cursor = ''; hovered = null; }
  }
  // The current styles of an element the toolbar cares about (so the controls open showing real values).
  function readStyles(el) {
    var cs = window.getComputedStyle(el);
    return {
      fontSize: cs.fontSize, color: cs.color, fontWeight: cs.fontWeight,
      textAlign: cs.textAlign, padding: cs.padding,
      width: el.style && el.style.width || '', height: el.style && el.style.height || ''
    };
  }
  function clearExtras() {
    for (var i = 0; i < extras.length; i++) {
      try { extras[i].el.style.outline = ''; extras[i].el.style.outlineOffset = ''; } catch (e) {}
    }
    extras = [];
  }
  function clearSelection() {
    if (selected) { selected.style.outline = ''; selected.style.outlineOffset = ''; }
    clearExtras();
    selected = null; selectedSrc = null;
    if (handle) handle.style.display = 'none';
  }
  function indexOfExtra(el) {
    for (var i = 0; i < extras.length; i++) { if (extras[i].el === el) return i; }
    return -1;
  }
  /** Every selected element's source position — the primary first, then the extras, in click order. */
  function selectionList() {
    var out = [];
    if (selectedSrc) {
      out.push({ file: selectedSrc.fileName, line: selectedSrc.lineNumber, column: selectedSrc.columnNumber,
        tag: selected && selected.tagName ? selected.tagName.toLowerCase() : '' });
    }
    for (var i = 0; i < extras.length; i++) {
      out.push({ file: extras[i].src.fileName, line: extras[i].src.lineNumber, column: extras[i].src.columnNumber,
        tag: extras[i].el && extras[i].el.tagName ? extras[i].el.tagName.toLowerCase() : '' });
    }
    return out;
  }
  function reportSelection() {
    if (!selected || !selectedSrc) return;
    try {
      (window.parent || window.top).postMessage({
        __nbaiSelect: true, file: selectedSrc.fileName, line: selectedSrc.lineNumber, column: selectedSrc.columnNumber,
        tag: (selected.tagName || '').toLowerCase(), styles: readStyles(selected),
        // Multi-select: every element the change will touch, so the parent can group them by file and
        // send ONE request per file.
        targets: selectionList(),
      }, '*');
    } catch (e) {}
  }
  // Select an element (draw the selection box + resize grip + tell the parent, which shows the toolbar).
  // Does NOT edit text — that's a double-click (or the toolbar's "Edit text") — so a single click is safe.
  //
  // 'additive' (ctrl/cmd/shift-click) ADDS to the selection instead of replacing it, and clicking an
  // already-selected element removes it again — the behaviour every file manager and design tool has, so
  // it needs no explaining. The primary selection is never removed this way: it owns the resize grip and
  // text editing, and leaving those with no owner would break them.
  function selectEl(host, info, additive) {
    clearHover();
    if (additive && selected && selected !== host) {
      var at = indexOfExtra(host);
      if (at >= 0) {
        try { extras[at].el.style.outline = ''; extras[at].el.style.outlineOffset = ''; } catch (e) {}
        extras.splice(at, 1);
      } else {
        // Dashed outline distinguishes the extras from the primary at a glance.
        host.style.outline = '2px dashed #10b981';
        host.style.outlineOffset = '1px';
        extras.push({ el: host, src: { fileName: info.fileName, lineNumber: info.lineNumber, columnNumber: info.columnNumber } });
      }
      reportSelection();
      return;
    }
    if (selected && selected !== host) { selected.style.outline = ''; selected.style.outlineOffset = ''; }
    if (!additive) clearExtras();
    selected = host;
    selectedSrc = { fileName: info.fileName, lineNumber: info.lineNumber, columnNumber: info.columnNumber };
    host.style.outline = '2px solid #10b981';
    host.style.outlineOffset = '1px';
    ensureHandle();
    positionHandle();
    reportSelection();
  }

  // ---- Slice D (resize) + E (reposition): a bottom-right grip resizes width/height; dragging the selected
  // element's body moves it via transform: translate(...) — a LAYOUT-SAFE move (transform never reflows
  // siblings, so responsive layouts don't break). Both persist through the same applyVisualStyleEdit. ----
  var handle = null;
  var drag = null; // { kind:'resize'|'move', sx, sy, w, h, tx, ty, moved } while a drag is active
  function isUi(el) { return !!(el && el.getAttribute && el.getAttribute('data-nbai-ui')); }
  function ensureHandle() {
    if (handle) return handle;
    handle = document.createElement('div');
    handle.setAttribute('data-nbai-ui', '1');
    handle.style.cssText = 'position:fixed;width:14px;height:14px;background:#10b981;border:2px solid #fff;border-radius:3px;z-index:2147483647;cursor:nwse-resize;box-shadow:0 1px 4px rgba(0,0,0,.4);display:none';
    handle.addEventListener('mousedown', onHandleDown, true);
    document.body.appendChild(handle);
    return handle;
  }
  function positionHandle() {
    if (!handle) return;
    if (!selected) { handle.style.display = 'none'; return; }
    var r = selected.getBoundingClientRect();
    handle.style.left = (r.right - 7) + 'px';
    handle.style.top = (r.bottom - 7) + 'px';
    handle.style.display = 'block';
  }
  function parseTranslate(el) {
    var m = (el.style.transform || '').match(/translate\\(\\s*(-?[0-9.]+)px\\s*,\\s*(-?[0-9.]+)px\\s*\\)/);
    return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : { x: 0, y: 0 };
  }
  function commitStyle(updates) {
    if (!selectedSrc) return;
    try {
      (window.parent || window.top).postMessage({
        __nbaiStyleCommit: true, file: selectedSrc.fileName, line: selectedSrc.lineNumber, column: selectedSrc.columnNumber, styleUpdates: updates,
      }, '*');
    } catch (e) {}
  }
  function onHandleDown(e) {
    if (!editMode || !selected) return;
    e.preventDefault(); e.stopPropagation();
    var r = selected.getBoundingClientRect();
    drag = { kind: 'resize', sx: e.clientX, sy: e.clientY, w: r.width, h: r.height };
  }
  function onBodyDown(e) {
    if (!editMode || editing || isUi(e.target)) return;
    var info = srcFor(e.target);
    // A MOVE drag only starts on the ALREADY-selected element (first click just selects, via onClick).
    if (info && selected === info.host) {
      var tr = parseTranslate(selected);
      drag = { kind: 'move', sx: e.clientX, sy: e.clientY, tx: tr.x, ty: tr.y, moved: false };
    }
  }
  function onMove(e) {
    if (!drag) return;
    var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (drag.kind === 'resize') {
      selected.style.width = Math.max(8, Math.round(drag.w + dx)) + 'px';
      selected.style.height = Math.max(8, Math.round(drag.h + dy)) + 'px';
      drag.moved = true;
      positionHandle();
    } else {
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      if (drag.moved) { selected.style.transform = 'translate(' + Math.round(drag.tx + dx) + 'px, ' + Math.round(drag.ty + dy) + 'px)'; positionHandle(); }
    }
  }
  function onUp() {
    if (!drag) return;
    var d = drag; drag = null;
    if (!d.moved) return;
    if (d.kind === 'resize') { commitStyle({ width: selected.style.width, height: selected.style.height }); reportSelection(); }
    else { commitStyle({ transform: selected.style.transform }); }
  }
  function onMouseOver(e) {
    if (!editMode || editing || isUi(e.target)) return;
    var info = srcFor(e.target);
    var host = info ? info.host : e.target;
    if (hovered && hovered !== host) clearHover();
    hovered = host;
    hovered.style.outline = '2px solid #6366f1';
    hovered.style.cursor = 'text';
  }
  function stopEditing(commit) {
    if (!editing) return;
    var el = editing, src = editing.__nbaiSrc;
    editing.contentEditable = 'false';
    editing.style.outline = '';
    editing = null;
    if (commit && src) {
      try {
        (window.parent || window.top).postMessage({
          __nbaiVisualEditCommit: true,
          file: src.fileName, line: src.lineNumber, column: src.columnNumber,
          newText: el.textContent,
        }, '*');
      } catch (e) {}
    }
  }
  // A single click SELECTS (safe to explore); the parent shows the toolbar. Text editing is a deliberate
  // double-click (or the toolbar's "Edit text"), so clicking to inspect/style never traps you in a caret.
  function onClick(e) {
    if (!editMode || editing || isUi(e.target)) return;
    var info = srcFor(e.target);
    if (!info) { flashNotEditable(e.target); return; }
    e.preventDefault();
    e.stopPropagation();
    // Ctrl/Cmd (and Shift) add to the selection — the convention from every file manager and design tool.
    selectEl(info.host, info, !!(e.ctrlKey || e.metaKey || e.shiftKey));
  }
  function beginTextEdit(host, src) {
    editing = host;
    editing.__nbaiSrc = src;
    if (selected === host) { selected.style.outline = ''; selected.style.outlineOffset = ''; }
    editing.contentEditable = 'true';
    editing.style.outline = '2px solid #10b981';
    editing.focus();
    var range = document.createRange();
    range.selectNodeContents(editing);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
  function onDblClick(e) {
    if (!editMode || editing) return;
    var info = srcFor(e.target);
    if (!info) { flashNotEditable(e.target); return; }
    e.preventDefault();
    e.stopPropagation();
    beginTextEdit(info.host, { fileName: info.fileName, lineNumber: info.lineNumber, columnNumber: info.columnNumber });
  }
  function onBlur(e) { if (editing === e.target) stopEditing(true); }
  function onKeyDown(e) {
    if (!editing) return;
    if (e.key === 'Enter') { e.preventDefault(); editing.blur(); }
    if (e.key === 'Escape') { e.preventDefault(); stopEditing(false); }
  }
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.__nbaiSetEditMode !== undefined) {
      editMode = !!d.__nbaiSetEditMode;
      if (!editMode) { clearHover(); stopEditing(false); clearSelection(); }
      document.body.style.cursor = editMode ? 'crosshair' : '';
      return;
    }
    // Live-apply a style change to the SELECTED element (instant preview; the parent also persists it to
    // source via the visual-edit endpoint). camelCase CSS keys; '' removes the inline value.
    if (d.__nbaiApplyStyle && typeof d.__nbaiApplyStyle === 'object' && selected) {
      // Applies to the primary AND every extra — otherwise multi-select would preview a change on one
      // element while silently saving it to all of them.
      var targetEls = [selected];
      for (var xi = 0; xi < extras.length; xi++) targetEls.push(extras[xi].el);
      for (var ti = 0; ti < targetEls.length; ti++) {
        for (var k in d.__nbaiApplyStyle) {
          if (Object.prototype.hasOwnProperty.call(d.__nbaiApplyStyle, k)) {
            try { targetEls[ti].style[k] = d.__nbaiApplyStyle[k]; } catch (err) {}
          }
        }
      }
      reportSelection();
      return;
    }
    // Toolbar asked to edit the selected element's text.
    if (d.__nbaiEditText && selected && selectedSrc) { beginTextEdit(selected, selectedSrc); return; }
    if (d.__nbaiDeselect) { clearSelection(); return; }
  });
  document.addEventListener('mouseover', onMouseOver, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('dblclick', onDblClick, true);
  document.addEventListener('mousedown', onBodyDown, true);
  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('mouseup', onUp, true);
  window.addEventListener('scroll', positionHandle, true);
  window.addEventListener('resize', positionHandle);
  document.addEventListener('blur', onBlur, true);
  document.addEventListener('keydown', onKeyDown, true);
})();
</script>`;

/**
 * `<link rel="modulepreload">` tags for the packages the loader is going to import anyway.
 *
 * Exported for testing. Bounded and deliberately conservative:
 *
 * - **Capped** (`MAX_MODULE_PRELOADS`). A preload is a promise to the browser that the module WILL be
 *   used; hundreds of them compete with the compiler for the same connections and would slow the very
 *   thing this speeds up. The cap keeps the win where it is real. React's own entries are emitted first
 *   because every React app loads them, so a huge dependency list can never crowd them out.
 * - **Deduplicated by URL.** `react` and `react/jsx-runtime` are separate map keys that can resolve to
 *   the same URL; preloading one URL twice is a wasted request.
 * - **http(s) only.** The map is ours today, but a preload is emitted into the page unescaped-by-nature
 *   — restricting the scheme means a future map entry can never turn into a `javascript:` URL here.
 */
export const MAX_MODULE_PRELOADS = 24;

export function buildModulePreloads(imports: Record<string, string>): string {
  // React first — every React app needs these, so they must never be the ones the cap drops.
  const reactFirst = ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime'];
  const ordered = [
    ...reactFirst.filter((k) => imports[k]),
    ...Object.keys(imports).filter((k) => !reactFirst.includes(k)),
  ];
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const key of ordered) {
    const url = imports[key];
    if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    urls.push(url);
    if (urls.length >= MAX_MODULE_PRELOADS) break;
  }
  return urls
    .map((u) => `<link rel="modulepreload" href="${u.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" crossorigin />`)
    .join('\n');
}

/**
 * Preload tags for a WARMED graph — every module the server's crawl discovered, entries and chunks
 * alike, in BFS order (what loads first preloads first). This is what collapses the mobile
 * dependency waterfall to one parallel burst. Exported for testing.
 *
 * The higher cap is deliberate and safe here: unlike guesses, these URLs are KNOWN-used (the crawl
 * found each one imported by the graph), they are same-origin mirror hits already warm in the
 * server cache, and on a precompiled page there is no compiler competing for the connections.
 * Only mirror-relative (`/api/esm/...`) and http(s) URLs are emitted — same injection guard as
 * buildModulePreloads.
 */
export const MAX_WARM_PRELOADS = WARMUP_MAX_MODULES;

export function buildWarmPreloads(urls: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of urls) {
    if (!u || seen.has(u)) continue;
    if (!u.startsWith('/api/esm/') && !/^https?:\/\//i.test(u)) continue;
    seen.add(u);
    out.push(u);
    if (out.length >= MAX_WARM_PRELOADS) break;
  }
  return out
    .map((u) => `<link rel="modulepreload" href="${u.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" crossorigin />`)
    .join('\n');
}

/**
 * Build the dependency importmap from package.json deps (+ always-needed React entries).
 *
 * `depBase` is where packages are served FROM: the same-origin mirror (`<origin>/api/esm/`) when the
 * caller's origin is known — the browser then caches every version-pinned module as immutable, which
 * is what makes reopening an old app instant and CDN-independent — or esm.sh directly (tests, the
 * origin-less static route, or kill switch `AGENTV3_PREVIEW_DEP_PROXY=off`). The URL SHAPE after the
 * base is identical either way, so the loader's sub-path surgery and esm.run fallback work unchanged.
 */
/**
 * The package.json that governs a module — the NEAREST one at or above its directory. Pure + exported
 * for tests.
 *
 * MONOREPOS (Phase 1b, admin 2026-08-13: imported GitHub projects). The importmap used to read
 * `package.json` at the ROOT only. In a workspace repo — `apps/web/`, `packages/ui/`, a pnpm workspace
 * — the root manifest lists no runtime dependencies at all, so EVERY one of the app's packages was
 * missing from the importmap and resolved without a version pin. The app's own manifest sits beside
 * its source, one directory up from the entry, and that is the one that describes what it needs.
 *
 * Returns 'package.json' when nothing nearer exists, so a normal single-package project — every app
 * this engine generates — takes exactly the path it took before. This can only ADD a manifest that was
 * previously invisible; it can never take one away.
 */
export function nearestPackageJson(vfs: VirtualFileSystem, entry: string | null): string {
  const parts = String(entry ?? '').split('/');
  for (let i = parts.length - 1; i > 0; i--) {
    const candidate = `${parts.slice(0, i).join('/')}/package.json`;
    const raw = vfs.readText(candidate);
    if (!raw) continue;
    try {
      const pkg = JSON.parse(raw);
      // A manifest with no dependencies of its own describes nothing the importmap needs; keep walking
      // up rather than stopping at, say, a `packages/ui/package.json` that only declares a name.
      if (pkg && (pkg.dependencies || pkg.devDependencies)) return candidate;
    } catch { /* unreadable manifest — keep walking up */ }
  }
  return 'package.json';
}

// `origin` is threaded in only for the jsx-dev-runtime facade, which must be served from OUR origin
// rather than the dependency mirror — see jsxDevRuntimeFacade.ts. Optional, so every existing
// caller and test keeps working and simply gets the root-relative path.
function buildImportmap(vfs: VirtualFileSystem, depBase: string = ESM, entry: string | null = null, origin?: string): Record<string, string> {
  const deps: Record<string, string> = {};
  try {
    const pkg = JSON.parse(vfs.readText(nearestPackageJson(vfs, entry)) || '{}');
    Object.assign(deps, pkg.dependencies || {}, pkg.devDependencies || {});
  } catch { /* ignore */ }
  const ver = (name: string): string => {
    const v = deps[name];
    return v ? '@' + v.replace(/^[\^~>=<\s]*/, '').split(/\s/)[0] : '';
  };
  const reactVer = ver('react') || '@18.3.1';
  const rdVer = ver('react-dom') || '@18.3.1';
  const imap: Record<string, string> = {
    react: depBase + 'react' + reactVer,
    'react-dom': depBase + 'react-dom' + rdVer,
    'react-dom/client': depBase + 'react-dom' + rdVer + '/client',
    'react/jsx-runtime': depBase + 'react' + reactVer + '/jsx-runtime',
    // OUR OWN FACADE, never the CDN — see jsxDevRuntimeFacade.ts.
    'react/jsx-dev-runtime': jsxDevRuntimeUrl(origin),
  };
  // CRITICAL for any React library (react-router-dom, @mui, framer-motion, …): externalize
  // react + react-dom (`?external=react,react-dom`) so those bare `import "react"` specifiers
  // resolve through THIS importmap to the single React above, instead of esm.sh bundling a
  // second private copy. Two React copies is the #1 cause of "Invalid hook call" → a blank or
  // crashing preview for router/state/UI-library apps.
  //
  // Deliberately NOT the old `*` (external-ALL) flag: `*` also externalized every OTHER
  // dependency of the package — e.g. firebase's internal `@firebase/app` — leaving bare
  // specifiers this importmap doesn't contain, so the browser failed with 'Failed to resolve
  // module specifier "@firebase/app"' and the whole imported-app preview died (admin bug,
  // 2026-07-04). With the targeted external list, esm.sh bundles those internals as absolute
  // URLs while the single shared React is still preserved. React's own entries stay plain
  // (they ARE the shared copy).
  for (const name of Object.keys(deps)) {
    if (!imap[name]) imap[name] = depBase + name + ver(name) + EXTERNAL_REACT_Q;
  }
  return imap;
}
