// A BIG GAME IS BAKED, NOT COMPILED ON OPEN (admin report 2026-12-18, verbatim: "navbharatai me bane games ko open karne
// par hang hote hai, mobile me theek se open nahi hote. jabki real pubg/free fire etc bade bade game easily open ho jate hai").
//
// Measured: the kit the platform lays down for an open-world game is 2.2 MB of source, and the bake limit was 2.0 MB. So the
// platform's own biggest game could never be baked: every first open on every server instance read every file and compiled
// for about four seconds, holding the instance's only thread, before the phone received a byte. The class: a limit set
// without looking at what the platform itself produces. These tests read the limit against the kit, so the kit growing past
// it (or the page past its document) fails here, not on a user's phone.
import { describe, it, expect } from 'vitest';
import { gzipSync } from 'node:zlib';
import { gameKitPlan, gameKitRecipeInput } from '../src/server/AgentV3/gameKitSeed';
import { GAME_RECIPES } from '../src/server/lib/gameRecipeLayers';
import { bakeWorthTrying, BAKE_MAX_SOURCE_BYTES } from '../src/server/routes/navStore';
import { BAKED_MAX_GZ_BYTES } from '../src/server/lib/navStoreWeb';
import { renderPreview } from '../src/server/runtime/renderPreview';
import { VirtualFileSystem } from '../src/server/project/ProjectModel';
import { openWorldAppSource, gameWorldFileSource, GAME_WORLD_FILE_PATH, GAME_FEATURES_INDEX_PATH, GAME_PLAYER_FILE, GAME_PLAYER_FILE_PATH } from '../src/server/lib/GameOpenWorldGenerator';
import * as OpenWorld from '../src/server/lib/GameOpenWorldGenerator';

// Real requests: the open-world games the admin names.
const REQUESTS = ['GTA jaisa open world game banao jisme city, town aur village ho', 'pubg jaisa battle royale shooting game banao', 'free fire jaisa game banao'];

/** The files the kit seed lays down for a request, exactly as the recipes write them. */
function kitFor(request: string): Record<string, string> {
  const plan = gameKitPlan(request);
  const files: Record<string, string> = {};
  for (const recipe of plan) {
    const input = gameKitRecipeInput(recipe, plan, request) as { include?: string[] } | undefined;
    Object.assign(files, (GAME_RECIPES[recipe] as (i?: unknown) => { files: Record<string, string> })(input?.include ?? input).files);
  }
  return files;
}
const bytesOf = (files: Record<string, string>): number => Object.values(files).reduce((n, c) => n + Buffer.byteLength(c, 'utf8'), 0);

describe('🎮 the platform\'s own biggest game fits the bake', () => {
  it('🔴 the kit of an open-world game is within the limit, with room for the user\'s own game', () => {
    for (const request of REQUESTS) {
      const files = kitFor(request);
      expect(Object.keys(files).length, request + ': the kit plan is empty').toBeGreaterThan(50);
      // Half as much again for what the builder and the user add on top of the kit.
      expect(bakeWorthTrying(Math.round(bytesOf(files) * 1.5), Math.round(Object.keys(files).length * 1.5)), `${request}: ${bytesOf(files)} bytes of kit against a limit of ${BAKE_MAX_SOURCE_BYTES}`).toBe(true);
    }
  });

  it('the old limit of 2 MB is what left it out (the measured failure)', () => {
    expect(bytesOf(kitFor(REQUESTS[0]))).toBeGreaterThan(2_000_000);
  });

  it('🔴 its compiled page fits the document a bake is stored in, with room to grow', () => {
    const files = kitFor(REQUESTS[0]);
    files[GAME_WORLD_FILE_PATH] = gameWorldFileSource({ city: true, regions: [{ id: 'main-city', kind: 'city' }, { id: 'old-town', kind: 'town' }, { id: 'hill-village', kind: 'village' }] });
    files[GAME_PLAYER_FILE_PATH] = GAME_PLAYER_FILE;
    files[GAME_FEATURES_INDEX_PATH] = (OpenWorld as unknown as { GAME_FEATURES_INDEX: string }).GAME_FEATURES_INDEX;
    files['src/App.tsx'] = openWorldAppSource({ city: true, title: 'Bake test' });
    files['src/main.tsx'] = "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);\n";
    files['index.html'] = '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>';
    files['package.json'] = JSON.stringify({ dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0', three: '^0.180.0', 'cannon-es': '^0.20.0' } });
    const html = renderPreview(VirtualFileSystem.fromRecord(files), 'https://example.test', 'store-bake-test');
    expect(html, 'the game no longer compiles on the server, so the phone would compile it').toContain('var PRECOMPILED = true;');
    const gz = gzipSync(Buffer.from(html, 'utf8')).length;
    expect(gz, `the page is ${gz} bytes gzipped`).toBeLessThan(BAKED_MAX_GZ_BYTES * 0.7);
  }, 120_000);
});
