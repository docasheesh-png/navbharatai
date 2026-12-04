/**
 * Admin report 2026-12-04 ("Indian car racing"): the car picked from the game library showed in the preview and was gone
 * once the game was published — the game said "Your car "convertible" could not be used: "convertible" is not one of this
 * game's saved models", and drove the standard car.
 *
 * 🔎 Root: a store app runs in a sandboxed srcdoc iframe (location.href "about:srcdoc", origin "null") with no public/
 * folder; its .glb files are binary and never in the text snapshot. The kit resolves a model with
 * `new URL(BASE_URL + 'game-assets/<sha>.glb', location.href)`, which THROWS there, so every library model of every
 * published game fell back to the code-built object.
 *
 * Class: a published app's own binary files (models, sounds) had no way to reach it. These tests run the kit's own
 * resolve-and-fetch steps in that environment, with and without the page's public/ folder (storePublicFiles.ts).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  publicFilesShim, storePublicAccess, storePublicCacheControl, storePublicMime, storePublicPath, withPublicFiles,
} from '../src/server/lib/storePublicFiles';
import { generateGameAssetRuntime } from '../src/server/lib/GameAssetRuntimeGenerator';

const SHA = 'a'.repeat(64);
const API = 'https://navbharatai.com';

/** The store player's iframe, as far as the kit's loader can see it. */
function storePage(withShim: boolean) {
  const calls: Array<{ url: string; init: unknown }> = [];
  class HTMLImageElement { private v = ''; get src() { return this.v; } set src(x: string) { this.v = String(x); } }
  const window: Record<string, unknown> = {
    URL,
    HTMLImageElement,
    fetch: (url: unknown, init: unknown) => { calls.push({ url: String(url), init }); return Promise.resolve({ ok: true }); },
    __NBAI_API_ORIGIN: API,
    __NBAI_STORE_APP_ID: 'app_123',
  };
  const ctx = vm.createContext({ window, document: { baseURI: API + '/store/app/app_123' }, location: { href: 'about:srcdoc', origin: 'null' } });
  if (withShim) vm.runInContext(publicFilesShim(), ctx);
  /** The kit's exact steps (externalAssets.ts loadGameAsset → readOwnedModel), with BASE_URL "/" as the store compiles it. */
  const loadLibraryModel = (sha: string) => vm.runInContext(`(function () {
    var url = new window.URL('/' + 'game-assets/' + ${JSON.stringify(sha)} + '.glb', location.href);
    if (url.origin !== location.origin) throw Error('External gameplay asset refused');
    return window.fetch(url, { redirect: 'error' });
  })()`, ctx) as Promise<unknown>;
  const setImageSrc = (src: string) => vm.runInContext(`(function () { var i = new window.HTMLImageElement(); i.src = ${JSON.stringify(src)}; return i.src; })()`, ctx) as string;
  const fetchPath = (href: string) => vm.runInContext(`window.fetch(${JSON.stringify(href)})`, ctx) as Promise<unknown>;
  return { calls, loadLibraryModel, fetchPath, setImageSrc, window };
}

describe('🏁 the kit loader in the store page', () => {
  it('the kit still resolves its models this way (if it changes, this test must follow)', () => {
    const runtime = generateGameAssetRuntime();
    expect(runtime).toContain("new URL(import.meta.env.BASE_URL + 'game-assets/' + asset.sha256 + '.glb', location.href)");
    expect(runtime).toContain("if (url.origin !== location.origin) throw Error('External gameplay asset refused');");
  });

  it('WITHOUT the public/ folder: the URL throws — the exact failure the published car hit', () => {
    const page = storePage(false);
    expect(() => page.loadLibraryModel(SHA)).toThrow(/Invalid URL/);
    expect(page.calls).toEqual([]);
  });

  it('WITH it: the library car resolves on the page\'s own origin and is fetched from the app\'s public route', async () => {
    const page = storePage(true);
    await page.loadLibraryModel(SHA);
    expect(page.calls).toHaveLength(1);
    expect(page.calls[0].url).toBe(`${API}/api/nav-store/web/app/app_123/public/game-assets/${SHA}.glb`);
    expect(page.calls[0].init).toMatchObject({ mode: 'cors', credentials: 'omit' });
  });

  it('a private app\'s capability goes in the header, never in the URL', async () => {
    const page = storePage(true);
    page.window.__NBAI_NAVDATA_TOKEN = '123.abc';
    await page.fetchPath('/models/car.glb');
    expect(page.calls[0].url).not.toContain('123.abc');
    expect(page.calls[0].init).toMatchObject({ headers: { 'X-NavData-Token': '123.abc' } });
  });

  it('an own model, a sound and three\'s absolute Request URL go the same way; anything else is untouched', async () => {
    const page = storePage(true);
    await page.fetchPath('/models/my car.glb');
    await page.fetchPath('/sfx/library/engine.ogg');
    await page.fetchPath(`${API}/models/truck.glb`);
    await page.fetchPath('/api/something');
    await page.fetchPath('https://cdn.example.com/x.glb');
    await page.fetchPath(`${API}/brand/logo.png`);
    expect(page.calls.map((c) => c.url)).toEqual([
      `${API}/api/nav-store/web/app/app_123/public/models/my%20car.glb`,
      `${API}/api/nav-store/web/app/app_123/public/sfx/library/engine.ogg`,
      `${API}/api/nav-store/web/app/app_123/public/models/truck.glb`,
      '/api/something',
      'https://cdn.example.com/x.glb',
      `${API}/brand/logo.png`,
    ]);
  });

  it('a texture (three sets image.src) loads from the app\'s public route; a picture with a full address is the app\'s own', () => {
    const page = storePage(true);
    expect(page.setImageSrc('/game-assets/textures/brick-color.png')).toBe(`${API}/api/nav-store/web/app/app_123/public/game-assets/textures/brick-color.png`);
    expect(page.setImageSrc('blob:null/__nbai_public/game-assets/textures/a.jpg')).toBe(`${API}/api/nav-store/web/app/app_123/public/game-assets/textures/a.jpg`);
    expect(page.setImageSrc('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
    expect(page.setImageSrc(`${API}/brand/logo.png`)).toBe(`${API}/brand/logo.png`);
    expect(page.setImageSrc('data:image/gif;base64,R0lGOD')).toBe('data:image/gif;base64,R0lGOD');
  });

  it('a URL that already worked is unchanged, and the URL class keeps its statics and instanceof', () => {
    const page = storePage(true);
    const Shimmed = page.window.URL as typeof URL;
    expect(new Shimmed('https://a.com/b').href).toBe('https://a.com/b');
    expect(new Shimmed('c.png', 'https://a.com/b/').href).toBe('https://a.com/b/c.png');
    expect(new Shimmed('/x.glb', 'https://a.com/').href).toBe('https://a.com/x.glb');
    expect(new Shimmed('https://a.com') instanceof URL).toBe(true);
    expect(typeof Shimmed.canParse).toBe('function');
  });

  it('without the API origin or the app id (an editor preview, an old shell) the page is left exactly as it was', () => {
    const window: Record<string, unknown> = { URL, fetch: () => null };
    vm.runInContext(publicFilesShim(), vm.createContext({ window, document: { baseURI: 'about:blank' }, location: { href: 'about:srcdoc' } }));
    expect(window.URL).toBe(URL);
  });
});

describe('📦 which files, for whom', () => {
  it('names only binary files under public/, never a way out of it', () => {
    expect(storePublicPath(`game-assets/${SHA}.glb`)).toBe(`game-assets/${SHA}.glb`);
    expect(storePublicPath('public/models/my%20car.glb')).toBe('models/my car.glb');
    expect(storePublicPath('sfx/library/engine.ogg')).toBe('sfx/library/engine.ogg');
    expect(storePublicPath('game-assets/textures/brick-color.png')).toBe('game-assets/textures/brick-color.png');
    for (const bad of ['../secrets.glb', 'models/../../x.glb', 'src/App.tsx', '.env', 'models/x.glb.exe', '%E0%A4%A', '']) {
      expect(storePublicPath(bad), bad).toBeNull();
    }
  });
  it('a library model is served for any app on the store; the creator\'s own files for a public app, or a private one opened with its password', () => {
    expect(storePublicAccess(`game-assets/${SHA}.glb`, { visibility: 'private' })).toBe('library');
    expect(storePublicAccess('models/car.glb', { visibility: 'public' })).toBe('own');
    expect(storePublicAccess('models/car.glb', { visibility: 'private' })).toBe('refused');
    expect(storePublicAccess('models/car.glb', { visibility: 'private' }, true)).toBe('own');
    expect(storePublicAccess('models/car.glb', { visibility: 'private', heldForReview: true }, true)).toBe('refused');
    expect(storePublicAccess('models/car.glb', { visibility: 'public', heldForReview: true })).toBe('refused');
  });
  it('content types and cache rules', () => {
    expect(storePublicMime('a/b.glb')).toBe('model/gltf-binary');
    expect(storePublicMime('a/b.ogg')).toBe('audio/ogg');
    expect(storePublicCacheControl(`game-assets/${SHA}.glb`)).toContain('immutable');
    expect(storePublicCacheControl('models/car.glb')).not.toContain('immutable');
  });
});

describe('🔌 wired into the page and the server', () => {
  it('the shim goes after the globals it reads and before the app', () => {
    const html = '<html><body><script>window.__NBAI_API_ORIGIN="https://a.com";</script><script>window.__NBAI_STORE_APP_ID="x";</script><div id="root"></div><script>app()</script></body>';
    const out = withPublicFiles(html);
    const shimAt = out.indexOf('__NBAI_PUBLIC_FILES');
    expect(shimAt).toBeGreaterThan(out.indexOf('__NBAI_STORE_APP_ID="x"'));
    expect(shimAt).toBeLessThan(out.indexOf('<div id="root">'));
  });
  it('the open route adds it to every page it serves, and the public route exists with CORS for the opaque iframe', () => {
    const route = readFileSync('src/server/routes/navStore.ts', 'utf8');
    expect(route).toContain('res.json({ html: withPublicFiles(withApiOrigin(withNavDataAccess(compiled.html, found), apiOrigin)), name: found.name });');
    expect(route).toContain("app.get('/api/nav-store/web/app/:id/public/*splat'");
    expect(route).toMatch(/const publicCors[\s\S]{0,120}Access-Control-Allow-Origin', '\*'/);
    // A library model is served only as the bytes its name pins.
    expect(route).toContain("createHash('sha256').update(bytes).digest('hex') !== sha");
  });
});

describe('🗣️ saved but not loaded is not "not saved"', () => {
  it('the race car and the player body tell the two apart', () => {
    expect(readFileSync('src/server/lib/GameRaceCustomGenerator.ts', 'utf8')).toContain('is saved in this game, but its model file could not be loaded');
    expect(readFileSync('src/server/lib/GamePlayerBodyGenerator.ts', 'utf8')).toContain("'it is saved in this game, but its model file could not be loaded'");
  });
});
