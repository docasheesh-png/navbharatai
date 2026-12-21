// PR 3 — 200+ GENUINELY ANIMATED GTA-STYLE MOVES (NB-12):
// Verifies library size (>= 200), unique names, self-validation, non-empty motion,
// distinct key-pose signatures (no duplicate stubs), and Hindi/Hinglish alias resolution.
import { describe, it, expect } from 'vitest';
import { MOVE_LIBRARY, MOVE_ALIASES, moveNames } from '../src/server/lib/gameMoveLibrary';
import { LIBRARY_ACTIONS, validateAction, actionKey } from '../src/server/lib/GameActionsGenerator';

describe('NB-12 PR 3 — 200+ genuinely animated human & GTA moves', () => {
  it('ships at least 200 unique, self-validating moves in MOVE_LIBRARY', () => {
    expect(MOVE_LIBRARY.length).toBeGreaterThanOrEqual(200);
    expect(LIBRARY_ACTIONS.length).toBeGreaterThanOrEqual(205);
    const names = moveNames();
    expect(new Set(names).size).toBe(names.length);
    for (const m of MOVE_LIBRARY) {
      expect(validateAction(m), m.name).toEqual(m);
      const hasMotion = m.keys.some((k) => Object.keys(k.pose).length > 0 || !!k.body);
      expect(hasMotion, m.name + ' moves at least one joint or body field').toBe(true);
    }
  });

  it('has distinct key data across the new GTA/human moves (no duplicate lazy stubs)', () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const m of MOVE_LIBRARY) {
      const sig = JSON.stringify({ keys: m.keys, loop: !!m.loop, hold: !!m.hold, requires: m.requires || '' });
      if (seen.has(sig)) dupes.push(`${m.name} == ${seen.get(sig)}`);
      else seen.set(sig, m.name);
    }
    expect(dupes, 'no two moves share identical key choreography').toEqual([]);
  });

  it('resolves new GTA & Hindi/Hinglish aliases cleanly', () => {
    const checks: Array<[string, string]> = [
      ['latakna', 'ledge-hang'],
      ['pullup', 'pull-up'],
      ['wallrun', 'wall-run'],
      ['dabe paon', 'tiptoe'],
      ['cover lena', 'lean-cover'],
      ['darwaza todna', 'kick-door'],
      ['phone baat', 'phone-call'],
      ['selfie lena', 'take-selfie'],
      ['bhangra', 'dance-bhangra'],
      ['giraftaar', 'arrested'],
      ['baat karna', 'talk'],
    ];
    const libSet = new Set(LIBRARY_ACTIONS.map((a) => a.name));
    for (const [alias, target] of checks) {
      expect(actionKey(alias), alias).toBe(target);
      expect(libSet.has(target), target).toBe(true);
    }
    // Every alias in MOVE_ALIASES points to a real move in LIBRARY_ACTIONS
    for (const [k, v] of Object.entries(MOVE_ALIASES)) {
      expect(libSet.has(v), `alias ${k} -> ${v}`).toBe(true);
    }
  });
});
