import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  namedPartsOf, renderNamedPartsContract, auditNamedParts, namedPartsNudge,
  significantWords, MAX_NAMED_PARTS, MAX_REPORTED_UNTRACED,
} from './namedParts';
import { requestedFeatureLabels } from './RequirementCoverage';
import { requestNotesFor } from './requestNotes';

// The request that showed the gap: six named parts, of which the curated table read exactly one.
const DUKAAN = 'ek dukaan app banao jisme billing, stock, barcode scanner, udhaar khata, gst invoice aur whatsapp share ho';
const FITNESS = 'Build a fitness app with workout timer, calorie counter, water reminder, dark mode, and progress charts';
const QUIZ = 'a quiz game with leaderboard, daily challenge, hints, and lifelines';

describe('namedPartsOf — the user\'s own list, not our categories', () => {
  it('carries every part the user named, in their words and order', () => {
    expect(namedPartsOf(DUKAAN)).toEqual(['stock', 'barcode scanner', 'udhaar khata', 'gst invoice', 'whatsapp share']);
    expect(namedPartsOf(QUIZ)).toEqual(['leaderboard', 'daily challenge', 'hints', 'lifelines']);
  });

  it('the gap itself: the curated table alone read one of six', () => {
    expect(requestedFeatureLabels(DUKAAN)).toEqual(['payment']);
    expect(namedPartsOf(DUKAAN).length + requestedFeatureLabels(DUKAAN).length).toBe(6);
  });

  it('leaves out a part the curated table is already grading, so nothing is listed twice', () => {
    expect(requestedFeatureLabels(FITNESS)).toContain('analytics / reports / charts');
    expect(namedPartsOf(FITNESS)).toEqual(['workout timer', 'calorie counter', 'water reminder', 'dark mode']);
  });

  it('a delete list names nothing to build', () => {
    expect(namedPartsOf('remove the banner, footer and sidebar')).toEqual([]);
    expect(namedPartsOf('banner, footer aur sidebar hata do')).toEqual([]);
  });

  it('a declined part is not a requirement', () => {
    const parts = namedPartsOf('a shop app with product catalogue, order tracking, coupons, no ads');
    expect(parts).toContain('order tracking');
    expect(parts.join('|')).not.toMatch(/ads/);
  });

  it('a complaint, a restyle and an error message are not lists of parts', () => {
    expect(namedPartsOf('button kaam nahi kar raha, screen blank hai, aur app crash ho raha hai')).toEqual([]);
    expect(namedPartsOf('make the header blue, the buttons round and the font bigger')).toEqual([]);
    expect(namedPartsOf('change colors to red, green and blue')).toEqual([]);
    expect(namedPartsOf('the app is slow, ugly and confusing')).toEqual([]);
    expect(namedPartsOf('TypeError: x is undefined at foo, bar, baz')).not.toContain('x is undefined at foo');
    expect(namedPartsOf('fix the login, signup and cart bugs')).toEqual([]);
  });

  it('reads a list in Hinglish and a bulleted spec', () => {
    expect(namedPartsOf('gta jaisa game banao jisme gaadi, police, bandook aur helicopter ho')).toEqual(['gaadi', 'police', 'bandook', 'helicopter']);
    expect(namedPartsOf('recipe app\n- ingredient scaler\n- shopping list\n- cooking timer\n- voice read-aloud')).toEqual(
      ['ingredient scaler', 'shopping list', 'cooking timer', 'voice read-aloud']);
  });

  it('a request that names no parts yields nothing', () => {
    expect(namedPartsOf('todo app banao')).toEqual([]);
    expect(namedPartsOf('')).toEqual([]);
  });

  it('is bounded', () => {
    const many = `an app with ${Array.from({ length: 40 }, (_, i) => `gadget${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))} panel`).join(', ')}`;
    expect(namedPartsOf(many).length).toBeLessThanOrEqual(MAX_NAMED_PARTS);
  });
});

describe('renderNamedPartsContract — handed to the builder before the first file', () => {
  it('numbers the user\'s own words', () => {
    const c = renderNamedPartsContract(DUKAAN);
    expect(c).toContain('1. stock');
    expect(c).toContain('2. barcode scanner');
    expect(c).toContain('3. udhaar khata');
    expect(c).toMatch(/every one of these must be in the finished app/);
  });

  it('is empty for a request naming no parts, so that prompt is unchanged', () => {
    expect(renderNamedPartsContract('todo app banao')).toBe('');
  });
});

describe('auditNamedParts — looked for in what was built', () => {
  const src = (path: string, content: string) => ({ path, content });

  it('a part built under its own name is traced by a path, an identifier or a label', () => {
    const a = auditNamedParts(QUIZ, ['src/App.tsx', 'src/components/Leaderboard.tsx'], [
      src('src/App.tsx', 'const dailyChallenge = pick(); function useHint() {} <button>Lifeline 50:50</button>'),
    ]);
    expect(a.untraced).toEqual([]);
    expect(a.traced).toEqual(['leaderboard', 'daily challenge', 'hints', 'lifelines']);
  });

  it('a part no file mentions is named back — the dropped feature this module exists to catch', () => {
    const a = auditNamedParts(QUIZ, ['src/App.tsx'], [src('src/App.tsx', 'export default function Quiz() { return <Question /> }')]);
    expect(a.untraced).toEqual(['leaderboard', 'daily challenge', 'hints', 'lifelines']);
    const nudge = namedPartsNudge(a);
    expect(nudge).toContain('? "leaderboard"');
    expect(nudge).toMatch(/built under another name/);
    expect(nudge).toMatch(/build it now/);
  });

  it('is silent before anything is built, and when every part has a trace', () => {
    expect(auditNamedParts(QUIZ, [], []).named).toEqual([]);
    expect(namedPartsNudge(auditNamedParts(QUIZ, [], []))).toBe('');
    expect(namedPartsNudge({ named: ['x'], traced: ['x'], untraced: [], unchecked: [] })).toBe('');
  });

  it('a known Hindi part is audited through its English synonym; an unknown Hindi word stays unchecked', () => {
    const req = 'एक ऐप बनाओ जिसमें बारकोड स्कैनर, उधार खाता, स्टॉक और बिल हो';
    const parts = namedPartsOf(req);
    expect(parts.length).toBeGreaterThan(0);
    const missing = auditNamedParts(req, ['src/App.tsx'], [src('src/App.tsx', 'export default function App() {}')]);
    expect(missing.unchecked).toEqual([]);
    expect(missing.untraced.length).toBeGreaterThan(0);
    const found = auditNamedParts(req, ['src/BarcodeScanner.tsx'], [
      src('src/App.tsx', 'const creditLedger = []; const stock = []; function Invoice() { return <BarcodeScanner /> }'),
    ]);
    expect(found.traced.length).toBeGreaterThan(0);
    const unknown = auditNamedParts('एक ऐप बनाओ जिसमें कुआं हो', ['src/App.tsx'], [src('src/App.tsx', 'export default function App() {}')]);
    if (unknown.named.length) expect(unknown.unchecked.length + unknown.untraced.length).toBeGreaterThan(0);
  });

  it('caps what one evaluation names back', () => {
    const untraced = Array.from({ length: 12 }, (_, i) => `part ${i}`);
    const nudge = namedPartsNudge({ named: untraced, traced: [], untraced, unchecked: [] });
    expect(nudge.match(/^ {2}\? "/gm)?.length).toBe(MAX_REPORTED_UNTRACED);
    expect(nudge).toContain('and 4 more');
  });

  it('generic words prove nothing', () => {
    expect(significantWords('user management system')).toEqual([]);
    expect(significantWords('barcode scanner')).toEqual(['barcode', 'scanner']);
  });
});

// THE CLASS, not the instance: the two halves must stay wired. Remove either call and a named part is once again
// neither asked for nor looked for, with every unit test above still green.
describe('the named parts reach the build — source guard', () => {
  const read = (rel: string): string => readFileSync(join(__dirname, rel), 'utf8');

  it('the contract is a request note, so every lane reads it', () => {
    const notes = (prompt: string, extra: Partial<Parameters<typeof requestNotesFor>[0]> = {}) => requestNotesFor({
      prompt, planningText: prompt, newBuild: true, editing: false, importTurn: false, framework: 'react', ...extra,
    });
    const built = notes(QUIZ);
    expect(built.notes.find((n) => n.code === 'named-parts')?.text).toContain('1. leaderboard');
    expect(built.text).toContain('THE PARTS THE USER NAMED');
    // An edit names parts too: "add dark mode, pdf export and a qr scanner".
    expect(notes('add dark mode, pdf export and a qr scanner', { newBuild: false, editing: true }).text).toContain('pdf export');
    expect(notes(QUIZ, { importTurn: true }).notes.find((n) => n.code === 'named-parts')?.text).toBe('');
    expect(notes('todo app banao').notes.find((n) => n.code === 'named-parts')?.text).toBe('');
  });

  it('the evaluation audits them and shows the builder the result', () => {
    const d = read('./ToolDispatcher.ts');
    expect(d).toMatch(/namedPartsNudge\(auditNamedParts\(requestText, snap\.files, snap\.sources\)\)/);
    expect(d).toMatch(/requirementCoverageSummary\(reqCoverage\)\}\$\{namedNudge \?/);
  });
});
