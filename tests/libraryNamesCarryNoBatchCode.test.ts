// 🏷️ A LIBRARY NAME CARRIES NO BATCH CODE (PR #4618 "Still open", 2026-12-05).
//
// 🧬 THE CLASS: the display name of a library model is derived from its catalogue id, and the pack list that strips the
// id's internal prefix was an enumeration of the codes seen so far. Every batch added after it leaked its code to users:
// "Q6 Car Sedan", "Q7 Ranger Man", "K8 Bow" — 76 of 1022 rows (q6, q7, q9, q10, q11, q16, k8) — on the library screen, in
// the @-mention expansion, in the builder's handoff and in the "Done — your player character is now …" message, all of
// which read libraryDisplayName. A batch code is now matched by its SHAPE (one letter and digits), so a new batch is
// covered on arrival; this census runs over the REAL catalogue, so a new code that escapes the shape fails here.
//
// The old names stay recognised: requests typed or saved before the change carry them (tests/aRequestThePlatform…).
import { describe, it, expect } from 'vitest';
import { REVIEWED_GAME_ASSETS } from '../src/server/AgentV3/gameAssets/providers';
import { libraryBrowseRows, libraryDisplayName, libraryDisplayNamesEverShown } from '../src/server/AgentV3/gameAssets/libraryThumbnails';
import { expandLibraryMentions } from '../src/server/AgentV3/gameAssets/libraryMention';

/** A catalogue id's internal batch/pack code: one or more letters then digits ("q7", "k8", "lib12"). */
const CODE_WORD = /^[a-z]+\d+$/i;

describe('no display name in the real catalogue starts with a batch or pack code', () => {
  const rows = libraryBrowseRows(REVIEWED_GAME_ASSETS, () => false);
  it('census: every row of the library screen', () => {
    expect(rows.length).toBeGreaterThan(900);
    const coded = rows.filter((r) => CODE_WORD.test(r.name.split(' ')[0] ?? '')).map((r) => `${r.id} → ${r.name}`);
    expect(coded).toEqual([]);
  });
  it('the reported names are clean: the code goes, and a pack word after it, as for every other pack', () => {
    expect(libraryDisplayName('q7-ranger-man')).toBe('Ranger Man');
    expect(libraryDisplayName('q6-car-sedan')).toBe('Car Sedan');
    expect(libraryDisplayName('k8-bow')).toBe('Bow');
    expect(libraryDisplayName('q10-city-street')).toBe('Street');
    expect(libraryDisplayName('q11-village-house')).toBe('House');
    // A future batch is covered by shape, not by a list someone has to extend.
    expect(libraryDisplayName('q17-fire-truck')).toBe('Fire Truck');
    expect(libraryDisplayName('k9-war-hammer')).toBe('War Hammer');
  });
  it('every model whose name changed keeps exactly its old coded name as a second, recognisable name', () => {
    const changed = rows.filter((r) => libraryDisplayNamesEverShown(r.id).length > 1);
    expect(changed.length).toBe(76);
    for (const r of changed) {
      const [now, old] = libraryDisplayNamesEverShown(r.id);
      expect(now).toBe(r.name);
      expect(old).toMatch(/^[A-Z]\d+ /);
      expect(now).not.toMatch(/^[A-Z]\d+ /);
    }
  });
  it('a mention reads with the clean name', () => {
    const out = expandLibraryMentions('@model:k8-bow aur ek ghar');
    expect(out).toContain('the Bow from the NavBharatAI library');
    expect(out).not.toMatch(/\bK8\b/);
  });
});
