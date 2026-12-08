/**
 * A FOLLOW-UP EDIT KEEPS ITS PREVIEW'S REVIVAL RECIPE (failedbr #2620, 2026-12-08).
 *
 * An accessibility edit on a running vite-react app rendered in a real browser and still recorded
 * `PREVIEW_REVIVAL_RECIPE` "no revival recipe could be stored" with `gaps=no-command,no-port`, and the user was told
 * "⚠️ Preview is running, but the start command could not be recorded". The route read only the in-process launch log,
 * which is empty when the dev server was started on an earlier turn or by another instance, although the rendered
 * port was known and a recipe proven on it was already stored. `revivalLaunchFor` decides from all the evidence.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { revivalLaunchFor } from '../src/server/AgentV3/buildPhases/revivalLaunch';
import { buildRecipe } from '../src/server/AgentV3/previewRevival';

const PKG = '{"name":"jarvis","scripts":{"dev":"vite","build":"vite build"}}';
const STORED = { devCommand: 'npm run dev -- --host 0.0.0.0 --port 5173', port: 5173, provenAt: 1 };

describe('🔴 BR #2620: the server was already running, so this process saw no launch', () => {
  it('a recipe already proven on the port that rendered is kept, not reported missing', () => {
    const l = revivalLaunchFor({ lastLaunch: null, renderedPort: 5173, stored: STORED, packageJson: PKG });
    expect(l).toEqual({ command: STORED.devCommand, port: 5173, source: 'stored', alreadyStored: true });
    expect(buildRecipe({ devCommand: l.command, port: l.port, now: 2 }).gaps).toEqual([]);
  });

  it('with no stored recipe, the platform preview starter\'s own command is used on the rendered port', () => {
    const l = revivalLaunchFor({ lastLaunch: null, renderedPort: 5173, stored: null, packageJson: PKG });
    expect(l).toMatchObject({ command: 'npm run dev', port: 5173, source: 'derived', alreadyStored: false });
    expect(buildRecipe({ devCommand: l.command, port: l.port, now: 2 }).ok).toBe(true);
  });

  it('a stored recipe for a different port keeps its command but takes the port that rendered now', () => {
    const l = revivalLaunchFor({ lastLaunch: null, renderedPort: 3000, stored: STORED, packageJson: PKG });
    expect(l).toMatchObject({ command: STORED.devCommand, port: 3000, source: 'derived', alreadyStored: false });
  });
});

describe('the earlier rules are unchanged', () => {
  it('a launch observed in this process wins', () => {
    expect(revivalLaunchFor({ lastLaunch: { command: 'npm run dev -- --port 5174', port: 5174 }, renderedPort: 5174, stored: STORED, packageJson: PKG }))
      .toEqual({ command: 'npm run dev -- --port 5174', port: 5174, source: 'observed', alreadyStored: false });
  });
  it('a stored Python backend command is never replayed as the preview', () => {
    const l = revivalLaunchFor({ lastLaunch: null, renderedPort: 5173, stored: { devCommand: 'python app.py', port: 5173, provenAt: 1 }, packageJson: PKG });
    expect(l).toMatchObject({ command: 'npm run dev', source: 'derived', alreadyStored: false });
  });
  it('with no rendered port nothing is derived, and the gap stays honest', () => {
    const l = revivalLaunchFor({ lastLaunch: null, renderedPort: null, stored: STORED, packageJson: PKG });
    expect(l).toEqual({ source: 'none', alreadyStored: false });
    expect(buildRecipe({ devCommand: l.command, port: l.port, now: 2 }).gaps).toEqual(['no-command', 'no-port']);
  });
});

describe('🔒 the build route asks this one function', () => {
  it('the post-render recipe uses revivalLaunchFor and no private copy of the rule', () => {
    const route = readFileSync(resolve(__dirname, '../src/server/routes/agentv3.ts'), 'utf8');
    expect(route).toMatch(/const launch = revivalLaunchFor\(\{/);
    expect(route).not.toContain('lastLaunch && isPythonServerCommand(lastLaunch.command)');
  });
});
