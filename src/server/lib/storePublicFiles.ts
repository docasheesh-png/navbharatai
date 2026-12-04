// A PUBLISHED GAME'S OWN 3D MODELS AND SOUNDS, SERVED TO THE STORE PLAYER (admin report 2026-12-04, verbatim:
// "jo car maine add ki thi, game library se woh preview me to dikh rahi, par game publish ke bad gayab ho gayi").
//
// 🔎 THE ROOT. A game's library models (public/game-assets/<sha256>.glb), its own uploads (public/models/*.glb) and
// its recorded sounds (public/sfx/…) and its textures (public/game-assets/textures/…) are BINARY files. They live in the workspace asset store, never in the text
// snapshot a store publish saves (navStoreWeb.ts evaluateWebPublish: "the snapshot is TEXT ONLY"). In the creator's
// preview the sandbox's dev server serves public/, so the picked car showed. A published app runs in the player's
// sandboxed srcdoc iframe (opaque origin, location.href "about:srcdoc"), which has no public/ folder at all, and the
// kit's loader resolves a model with `new URL(BASE_URL + 'game-assets/…', location.href)` — which THROWS there
// ("Invalid URL": about:srcdoc cannot be a base). The loader caught it, fell back to the code-built car, and the game
// told the user their car "is not one of this game's saved models". It was saved; the store simply had no way to
// hand it over. Every library model of every published game (scenery, characters, cars) failed the same way.
//
// THE FIX, in two halves:
//   1. A route that serves a published app's binary files (GET /api/nav-store/web/app/:id/public/<path>), from the
//      creator's workspace asset store, a library model's bytes checked against its sha256 (and from the platform's
//      reviewed library when the workspace no longer holds them).
//   2. The store page gets back what the dev server gave the preview: a public/ folder. `publicFilesShim` runs before
//      the app's modules. A root-relative public file resolved against about:srcdoc (which would throw) becomes an
//      opaque `blob:null/…` address — same origin as the opaque page, so the kit's own same-origin check holds — and
//      fetch() of such an address, or of a root-relative public file, goes to the route above. Nothing that works
//      today changes: only a URL that would have thrown, and a fetch that would have reached the platform's own SPA.
//
// Added PER RESPONSE (never to the shared compiled-page cache or the bake), like the app id and the API origin.
// PURE.

/** The binary files a published app may load from its own public/ folder. Text files ship in the snapshot. */
export const STORE_PUBLIC_FILE = /^(?!.*(?:^|\/)\.\.?(?:\/|$))[A-Za-z0-9_ .-]{1,120}(?:\/[A-Za-z0-9_ .-]{1,120}){0,7}\.(?:glb|gltf|bin|ogg|mp3|wav|m4a|png|jpe?g|webp)$/i;

/** Pictures load through an <img> (three's TextureLoader sets image.src), not fetch(): only a root-relative one is rerouted. */
const PICTURE = /\.(?:png|jpe?g|webp)$/i;

/** A library model's content address: public/game-assets/<sha256>.glb. Its bytes are checked against the name. */
export const LIBRARY_MODEL_FILE = /^game-assets\/([a-f0-9]{64})\.glb$/;

const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream',
  ogg: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4',
};

/** The path under public/ a request names, or null when it is not one of the files this route serves. PURE. */
export function storePublicPath(raw: string | null | undefined): string | null {
  let path = String(raw ?? '');
  try { path = decodeURIComponent(path); } catch { return null; }
  while (path.startsWith('/')) path = path.slice(1);
  if (path.startsWith('public/')) path = path.slice('public/'.length);
  return path.length <= 240 && STORE_PUBLIC_FILE.test(path) ? path : null;
}

/** The content type to serve a public file as. PURE. */
export function storePublicMime(path: string): string {
  return MIME[(path.split('.').pop() || '').toLowerCase()] ?? 'application/octet-stream';
}

/**
 * Who may load which file. A library model is the platform's reviewed, publicly licensed bytes, pinned by its hash, so
 * it is served for any app still on the store. The creator's own files (an uploaded car, a recorded sound) are served
 * for a public app, and for a private one only with the capability its open handed the page (`privateAccess`: the
 * X-NavData-Token header, checked by canAccessNavData — never a URL, so a picture of a private app, which an <img>
 * cannot send a header for, stays refused). An app held for review is seen only by its owner and a store admin, whose
 * session the sandboxed page cannot carry, so its own files stay refused. PURE.
 */
export function storePublicAccess(path: string, app: { visibility?: string; heldForReview?: boolean }, privateAccess = false): 'library' | 'own' | 'refused' {
  if (LIBRARY_MODEL_FILE.test(path)) return 'library';
  if (app.heldForReview) return 'refused';
  return app.visibility !== 'private' || privateAccess ? 'own' : 'refused';
}

/** The browser cache rule: a library model never changes under its hash; an own file can be replaced by a republish. */
export function storePublicCacheControl(path: string): string {
  return LIBRARY_MODEL_FILE.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=600';
}

/**
 * The script that gives the store page a public/ folder. Plain ES2015 (it runs before the app's own code, in every
 * browser the store supports). Reads window.__NBAI_API_ORIGIN and window.__NBAI_STORE_APP_ID, both written by the
 * server before it; without them it does nothing.
 */
export function publicFilesShim(): string {
  return [
    '(function () {',
    '  var api = window.__NBAI_API_ORIGIN, id = window.__NBAI_STORE_APP_ID;',
    "  if (typeof api !== 'string' || typeof id !== 'string' || window.__NBAI_PUBLIC_FILES) return;",
    '  window.__NBAI_PUBLIC_FILES = true;',
    "  var BASE = api + '/api/nav-store/web/app/' + encodeURIComponent(id) + '/public/';",
    "  var MARK = 'blob:null/__nbai_public/';",
    `  var FILE = new RegExp(${JSON.stringify(STORE_PUBLIC_FILE.source)}, 'i');`,
    '  var RealURL = window.URL, realFetch = window.fetch;',
    '  function publicPath(p) {',
    "    p = String(p).split('#')[0].split('?')[0];",
    "    if (p.charAt(0) !== '/' || p.charAt(1) === '/') return null;",
    '    p = p.slice(1);',
    '    return FILE.test(p) ? p : null;',
    '  }',
    // new URL('/game-assets/x.glb', 'about:srcdoc') throws; an opaque blob:null address has the page's own origin.
    '  var NbaiURL = class extends RealURL {',
    '    constructor(input, base) {',
    "      var p = arguments.length > 1 && typeof input === 'string' && String(base).indexOf('about:') === 0 ? publicPath(input) : null;",
    '      if (p) super(MARK + p); else if (arguments.length > 1) super(input, base); else super(input);',
    '    }',
    '  };',
    '  window.URL = NbaiURL;',
    `  var PICTURE = new RegExp(${JSON.stringify(PICTURE.source)}, 'i');`,
    "  function routeOf(p) { return BASE + p.split('/').map(encodeURIComponent).join('/'); }",
    // A texture: image.src = '/game-assets/textures/x.png' would resolve against the PARENT page (the platform's SPA).
    "  var img = window.HTMLImageElement && Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, 'src');",
    '  if (img && img.set && img.configurable) {',
    "    Object.defineProperty(window.HTMLImageElement.prototype, 'src', { configurable: true, enumerable: img.enumerable, get: img.get,",
    "      set: function (v) { var p = typeof v !== 'string' ? null : v.indexOf(MARK) === 0 ? v.slice(MARK.length) : publicPath(v); img.set.call(this, p && FILE.test(p) && PICTURE.test(p) ? routeOf(p) : v); } });",
    '  }',
    "  if (typeof realFetch !== 'function') return;",
    '  var pageOrigin = null;',
    '  try { pageOrigin = new RealURL(document.baseURI).origin; } catch (e) { pageOrigin = null; }',
    '  function pathOf(href) {',
    "    if (typeof href !== 'string') return null;",
    '    if (href.indexOf(MARK) === 0) { var m = href.slice(MARK.length); return FILE.test(m) ? m : null; }',
    "    if (href.charAt(0) === '/') return publicPath(href);",
    '    try { var u = new RealURL(href); var q = u.origin === pageOrigin || u.origin === api ? publicPath(u.pathname) : null; return q && !PICTURE.test(q) ? q : null; } catch (e) { return null; }',
    '  }',
    '  window.fetch = function (input, init) {',
    "    var href = typeof input === 'string' ? input : input && typeof input.href === 'string' ? input.href : input && typeof input.url === 'string' ? input.url : null;",
    '    var path = pathOf(href);',
    '    if (!path) return realFetch.apply(this, arguments);',
    '    var signal = (init && init.signal) || (input && input.signal) || undefined;',
    // A private app's capability travels as the header its shared data already uses — never in the URL.
    "    var token = window.__NBAI_NAVDATA_TOKEN, headers = typeof token === 'string' && token ? { 'X-NavData-Token': token } : undefined;",
    "    return realFetch.call(window, routeOf(path), { method: 'GET', mode: 'cors', credentials: 'omit', headers: headers, signal: signal });",
    '  };',
    '})();',
  ].join('\n');
}

/** Added per response, after the API origin and the app id (both of which the shim reads). */
export function withPublicFiles(html: string): string {
  const tag = '<script>' + publicFilesShim() + '</script>';
  // The app id and the API origin are inserted right after <body>; the shim goes after them and before the app.
  const ids = /<body>(?:<script>window\.__NBAI_[A-Z_]+=[^<]*<\/script>)*/.exec(html);
  if (ids) return html.slice(0, ids.index + ids[0].length) + tag + html.slice(ids.index + ids[0].length);
  return tag + html;
}
