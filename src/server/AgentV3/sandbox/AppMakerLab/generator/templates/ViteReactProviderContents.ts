import { DESIGN_KIT_CSS } from './designKit';
import { APP_VIEWPORT_META } from '../../../../nativeFeel';

export const packageJson = JSON.stringify({
  "name": "project",
  "version": "0.1.0",
  // ShopKhata autopsy 2026-07-17: "type": "module" is LOAD-BEARING, not style. vite.config.ts imported
  // vite-tsconfig-paths (removed 2026-09-30), whose newer 5.x builds are ESM-only; without type:module Vite loads the
  // bundled config via require() and the whole dev server dies on boot ("resolved to an ESM file.
  // ESM file cannot be loaded by `require`") — the app never gets a preview. This is also the
  // create-vite standard. The version is EXACT-pinned for the same reason (Decision-A discipline:
  // a ^range let a fresh npm install drift onto an incompatible build the baked sandbox never saw).
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -p tsconfig.build.json && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    // 🔒 @types/react AND @types/react-dom ARE LOAD-BEARING (verified by a real build, 2026-08-24).
    //
    // They were absent, and the build script is `tsc -p tsconfig.build.json && vite build` — so
    // `npm run build` failed on EVERY app made with this, NavBharatAI's DEFAULT framework:
    //
    //     src/ErrorBoundary.tsx(29,39): error TS2339: Property 'setState' does not exist on type 'ErrorBoundary'.
    //     src/ErrorBoundary.tsx(35,17): error TS2339: Property 'props'    does not exist on type 'ErrorBoundary'.
    //
    // Without React's types, `React.Component` has no members, so `this.setState` and `this.props`
    // vanish from a class that is written perfectly correctly.
    //
    // ⚠️ AND THIS IS THE SECOND TIME THIS EXACT ERROR PAIR WAS "FIXED". On 2026-08-23 a real user hit
    // it, the model rewrote ErrorBoundary.tsx four times trying to satisfy it, and the response was to
    // add a large "PROVIDED AND CORRECT — do not rewrite this file" banner to that file. That banner
    // treated the SYMPTOM: it told the model to stop touching a correct file while the cause — these
    // two missing packages — survived untouched, so every later app kept failing the same way. The
    // banner is still worth keeping (the model should not rewrite that file), but it was never the
    // fix. This is. Proven by installing exactly these two and watching the same scaffold build clean.
    "@types/react": "^18.3.3",
    "@types/react-dom": "^18.3.0",
    // 🔴 VITE 8 / PLUGIN-REACT 5 — a SECURITY pin, not a version-chase (autopsy 31dc61fd, 2026-09-20).
    //
    // `^5.4.1` resolves to 5.4.21, the LAST 5.4.x, and it still carries advisories — so
    // `npm audit fix` (compatible-only, which is what AGENTV3_AUDIT_FIX runs) could NEVER clear
    // them. Every vite-react app we generated shipped them. MEASURED on this exact scaffold:
    //
    //     before: 2 vulnerabilities (1 high, 1 moderate)   ← vite path traversal, esbuild dev server
    //     after : 0 vulnerabilities
    //
    // ⚠️ AND THEY ARE NOT MERELY COSMETIC HERE. They are dev-server flaws — path traversal in
    // optimized-deps `.map` files and a `server.fs.deny` bypass — and NavBharatAI publishes the vite
    // DEV SERVER on a public preview host. A dev-server path traversal on a publicly reachable port
    // is exposure of the sandbox filesystem, not a lint.
    //
    // 🔒 PROVEN, NOT ASSUMED, before it was written: this scaffold was emitted to disk verbatim and
    // built on the new pins — `npm run build` clean (and faster, 947ms → 444ms), `npm run dev` boots
    // and serves HTTP 200 with #root and the module script, and `vite-tsconfig-paths@5.1.4` (exact-
    // pinned above, load-bearing) still resolves. Node in the sandbox image is `node:22-bookworm`,
    // which satisfies vite 8's `^20.19.0 || >=22.12.0`.
    //
    // ✅ THE FOLLOW-UP, DONE (autopsy 728a402d, 2026-09-30): `vite-tsconfig-paths` is gone. Vite 8
    // resolves tsconfig paths itself (`resolve.tsconfigPaths: true` below) and printed a deprecation
    // notice on every build and dev start while the plugin was here; its dependency `tsconfck` is
    // marked unmaintained. PROVEN before it was written, on a scaffold-shaped project: a baseUrl-"src"
    // bare import (`stores/useStore`) and an `@/` import both resolve in `vite build` AND in the dev
    // server's transform. It also makes this template match the sandbox image's warm primer exactly,
    // so a build no longer installs one package the image never had.
    "@vitejs/plugin-react": "^5.2.0",
    "typescript": "^5.5.3",
    "vite": "^8.3.0"
  }
}, null, 2);

export const viteConfig = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Mirror tsconfig's baseUrl/paths into Vite so a root-relative import such as
  // \`import { useStore } from 'stores/useStore'\` resolves at BUILD & RUNTIME too — not just in
  // tsc. Without this, tsc (baseUrl) resolves it but Vite can't, so the app type-checks clean yet
  // the preview crashes with "Failed to resolve import". Vite 8 does this natively.
  resolve: { tsconfigPaths: true },
  // Bind to 0.0.0.0 so the dev server is reachable through the cloud sandbox's
  // preview URL (e.g. https://5173-<sandbox>.e2b.app). A localhost-only bind makes
  // the preview show "connection refused" even though the server is running.
  // allowedHosts:true disables Vite's host check — newer Vite otherwise BLOCKS the
  // sandbox proxy host with "Blocked request. This host is not allowed", breaking the preview.
  server: { host: true, port: 5173, allowedHosts: true },
  preview: { host: true, port: 5173, allowedHosts: true },
});
`;

export const tsconfig = JSON.stringify({
  "compilerOptions": {
    "target": "ESNext",
    "useDefineForClassFields": true,
    "module": "ESNext",
    "lib": ["ESNext", "DOM", "DOM.Iterable"],
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    // TypeScript 6 reports an implicit any when this is unset. The scaffold is not strict: a callback
    // over an untyped object (three, before its types load) must still compile, as it did on 5.x.
    "noImplicitAny": false,
    // ROOT-CAUSE FIX (Kanban build autopsy 2026-07-13): generated code overwhelmingly uses the
    // baseUrl-"src" import convention (e.g. \`from 'stores/useBoardStore'\`, \`from 'types'\`,
    // \`from 'components/ui/Button'\`) — the single most common style LLMs emit. Without a baseUrl the
    // scaffold rejected EVERY such import (TS2307 → TYPECHECK_FAILED) even though the target file was
    // written under src/. baseUrl:"src" makes \`stores/x\` resolve to \`src/stores/x\` (packages still
    // fall through to node_modules); paths adds the \`@/…\` alias many generators also use. Vite mirrors
    // this via \`resolve.tsconfigPaths\` in vite.config.ts, so it holds at build & runtime, not just in tsc.
    "baseUrl": "src",
    "paths": { "@/*": ["*"] }
  },
  "include": ["src"]
}, null, 2);

/**
 * The RELEASE typecheck config — tsconfig's rules, minus the tests.
 *
 * ROOT CAUSE (admin report 2026-08-11, a real user APK build): the release build is
 * `tsc && vite build` and tsconfig includes ALL of `src`, so `src/components/Login.test.tsx` importing
 * a member `Login.tsx` does not export killed the build with exit code 2 — and no APK was produced.
 * A broken TEST stopped a RELEASE, which is the wrong shape: tests are checked by the test runner, and
 * a release build should typecheck what actually SHIPS.
 *
 * tsconfig.json is deliberately UNCHANGED, so tests keep their editor and vitest typechecking. They
 * simply cannot block a release any more.
 */
export const tsconfigBuild = JSON.stringify({
  extends: './tsconfig.json',
  exclude: [
    '**/*.test.ts', '**/*.test.tsx', '**/*.spec.ts', '**/*.spec.tsx',
    '**/__tests__/**', '**/__mocks__/**',
  ],
}, null, 2) + '\n';

export const tsconfigNode = JSON.stringify({
  "compilerOptions": {
    "composite": true,
    "skipLibCheck": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowSyntheticDefaultImports": true
  },
  "include": ["vite.config.ts"]
}, null, 2);

export const indexHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    ${APP_VIEWPORT_META}
    <title>App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

export const mainTsx = `// ENTRY POINT — provided and correct. Put routing, context providers and global wrappers inside
// src/App.tsx, NOT here. Keep the ErrorBoundary import and the <ErrorBoundary> wrapper below: the app
// root is already protected, and rewriting this file is what drops the boundary and breaks the build.
import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import ErrorBoundary from './ErrorBoundary';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
`;

// Ships in EVERY vite-react app so a single component crash shows a friendly fallback instead of a
// blank white screen (the #1 "built but the preview is blank" class), and the readiness gate's
// "no error boundary" warning never fires. A real class boundary (getDerivedStateFromError +
// componentDidCatch) — the exact signals ErrorBoundaryAnalysis looks for.
export const errorBoundaryTsx = `// PROVIDED AND CORRECT — do not rewrite this file.
//
// It already extends React.Component with its Props/State generics, which is the ONLY thing that
// gives \`this.state\`, \`this.setState\` and \`this.props\` their types. A rewrite that drops the
// \`extends\` clause compiles to nothing but errors:
//
//     Property 'setState' does not exist on type 'ErrorBoundary'.
//     Property 'props' does not exist on type 'ErrorBoundary'.
//
// That happened to a real user (2026-08-23): the file was replaced, then rewritten three more times,
// each attempt still missing the clause, on an app whose preview was already rendering. If you need
// different fallback UI, edit the markup inside render() — leave the class declaration alone.
import React from 'react';

interface Props { children: React.ReactNode; }
interface State { error: Error | null; }

/** Catches render errors in the tree below so one broken component can't white-screen the whole app. */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error): State { return { error }; }
  componentDidCatch(error: Error, info: React.ErrorInfo) { console.error('App crashed:', error, info); }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif', maxWidth: 640, margin: '40px auto' }}>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ color: '#666', marginBottom: 16 }}>{this.state.error.message}</p>
          <button onClick={() => this.setState({ error: null })} style={{ padding: '8px 16px', cursor: 'pointer' }}>
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
export default ErrorBoundary;
`;

export const appTsx = `function App() {
  return (
    <div>
      <h1>Hello World</h1>
    </div>
  );
}
export default App;
`;

// STARTER GLOBAL STYLESHEET (NotesNest autopsy 2026-07-16): the scaffold used to ship NO stylesheet
// and main.tsx imported none — so when a build's generated CSS never got wired in, the app rendered
// as raw unstyled HTML and nothing anywhere caught it. Shipping index.css + the main.tsx import makes
// "styled" the default by construction: generators OVERWRITE this file's content freely (the import
// is already in place), and a modern base (font stack, box-sizing, color-scheme) is the floor even
// if they never touch it.
// COLOUR-BY-DEFAULT (design autopsy 2026-08-01, "b/w app bani hai, koi colour nahi"): the old starter
// DEFINED --accent but barely USED it — buttons were white cards with grey borders and black text, so
// the baseline every build inherited was essentially black-and-white, and a weak model that lightly
// styled shipped a colourless app. This starter puts REAL, visible colour on the surfaces the eye lands
// on by construction: a saturated brand accent, FILLED primary/submit buttons (white text), coloured
// links, a subtle card shadow and semantic status colours — so even an app the generator barely touches
// looks designed, not raw. Generators still OVERWRITE this file freely; it is the floor, not a ceiling.
// The design kit lives in ONE place (designKit.ts) so every scaffold ships the same one and they
// cannot drift apart. Re-exported under its original name: nothing that imports `indexCss` changes.
export const indexCss = DESIGN_KIT_CSS;
