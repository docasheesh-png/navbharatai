/**
 * 🧬 P6 E7 step 3: the kit version stamp is written at ONE point of the build turn that comes after both the kit seed
 * (a new build) and the kit refresh (an edit turn), and only for those two intents.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const route = readFileSync('src/server/routes/agentv3.ts', 'utf8');

describe('the kit version stamp is wired after the seed and the refresh', () => {
  it('one call, covering new builds and edit turns, before the shared BR1954 point', () => {
    const calls = route.split('await syncKitVersionStamp(').length - 1;
    expect(calls).toBe(1);
    const at = route.indexOf('await syncKitVersionStamp(');
    const guard = route.lastIndexOf("if (!isImportTurn && !projectModuleRef && (intent === 'new_build' || intent === 'edit_existing')) {", at);
    expect(guard).toBeGreaterThan(0);
    expect(at - guard).toBeLessThan(400);
    const refresh = route.indexOf('planKitRefreshAgainstSandbox(');
    const seed = route.indexOf("if (intent === 'new_build' && !projectModuleRef && !isImportTurn) {");
    expect(refresh).toBeGreaterThan(0);
    expect(seed).toBeGreaterThan(0);
    expect(at).toBeGreaterThan(refresh);
    expect(at).toBeGreaterThan(seed);
    expect(route.indexOf('// BR1954: existing-game edits', at)).toBeGreaterThan(at);
  });
});
