import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  namedPartsOf, renderNamedPartsContract, withNamedPartsContract, auditNamedParts, namedPartsNudge,
  significantWords, MAX_NAMED_PARTS, MAX_REPORTED_UNTRACED,
} from './namedParts';
import { requestedFeatureLabels } from './RequirementCoverage';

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
    expect(withNamedPartsContract('', 'todo app banao')).toBe('');
    expect(withNamedPartsContract('CURATED', 'todo app banao')).toBe('CURATED');
  });

  it('joins the curated contract and the named parts', () => {
    const both = withNamedPartsContract('CURATED', QUIZ);
    expect(both.startsWith('CURATED\n\n')).toBe(true);
    expect(both).toContain('1. leaderboard');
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

  it('a part written in a non-Latin script is contracted but never audited by word', () => {
    const req = 'एक ऐप बनाओ जिसमें बारकोड स्कैनर, उधार खाता, स्टॉक और बिल हो';
    const parts = namedPartsOf(req);
    expect(parts.length).toBeGreaterThan(0);
    const a = auditNamedParts(req, ['src/App.tsx'], [src('src/App.tsx', 'export default function App() {}')]);
    expect(a.untraced).toEqual([]);
    expect(a.unchecked).toEqual(parts);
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

  it('the build route hands the builder the named-parts contract', () => {
    expect(read('../routes/agentv3.ts')).toMatch(/withNamedPartsContract\(renderRequestedFeatureContract\(/);
  });

  it('the evaluation audits them and shows the builder the result', () => {
    const d = read('./ToolDispatcher.ts');
    expect(d).toMatch(/namedPartsNudge\(auditNamedParts\(requestText, snap\.files, snap\.sources\)\)/);
    expect(d).toMatch(/requirementCoverageSummary\(reqCoverage\)\}\$\{namedNudge \?/);
  });
});
