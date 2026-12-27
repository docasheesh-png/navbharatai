// AgentV3 — THE USER'S OWN CONSTRAINTS, READ FROM THEIR WORDS (admin 2026-12-27: follow exactly
// what the user asked).
//
// Named parts already carry WHAT to build. This module carries what the user ruled OUT, the size
// they stated in Hindi as well as English, an "only X" limit, and a follow-up that points at the
// app already here ("usme login add karo"). None of that is a new product default: every line is
// restated from the request. A request that names none of these leaves the prompt byte-identical.
//
// PURE — no I/O, no clock, no model call. Kill switch: AGENTV3_REQUEST_CONTRACT=off.

import { userAskedForSmallScope } from '../lib/RequirementGapAnalyzer';

export function requestContractEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_REQUEST_CONTRACT ?? '').trim().toLowerCase() !== 'off';
}

const GENERIC = new Set([
  'the', 'a', 'an', 'any', 'this', 'that', 'it', 'them', 'and', 'or', 'for', 'with', 'app', 'feature',
  'features', 'thing', 'things', 'problem', 'doubt', 'issue', 'need', 'needed', 'please', 'just',
]);

const EXCLUSION_LATIN = [
  /\b(?:bina|without|no)\s+(?:an?\s+|any\s+)?([a-z][a-z0-9-]{1,24}(?:\s+[a-z][a-z0-9-]{1,20}){0,2})\b/gi,
  /\b([a-z][a-z0-9-]{1,24})\s+(?:ki\s+)?(?:zarurat\s+|zaroorat\s+)?(?:nahi|nahin|nhi|mat)\s+(?:chahiye|dalna|daalna|rakhna|lagana|banana)?\b/gi,
  /\b(?:mat|don't|do not|never)\s+(?:add|include|put|dalna|daalna|lagana|rakhna)\s+([a-z][a-z0-9-]{1,24}(?:\s+[a-z][a-z0-9-]{1,20}){0,2})\b/gi,
];

const EXCLUSION_INDIC = [
  /(?:बिना|के बिना)\s+([ऀ-ॿ]{2,24}(?:\s+[ऀ-ॿ]{2,20}){0,2})/g,
  /([ऀ-ॿ]{2,24})\s+(?:नहीं|मत)\s+(?:चाहिए|डालना|रखना|लगाना)?/g,
];

const ONLY_LATIN = /\b(?:sirf|only|bas|just|keval|sirf\s+hi)\s+([a-z0-9][\w'-]*(?:\s+[a-z0-9][\w'-]*){0,5})/i;
const ONLY_INDIC = /(?:सिर्फ|केवल|बस)\s+([ऀ-ॿ]{2,24}(?:\s+[ऀ-ॿ]{2,20}){0,4})/;

/** "usmein" inside "jismein 3D ho aur usmein ham chala sake" is a relative clause, not a pointer at this app. */
const FOLLOW_UP = /^(?:usme|usmein|isme|ismein)\b|\b(?:usme|usmein)\s+(?:bhi\s+)?(?:add|daalo|dalo|daal|lagao|laga|jodo|jod|hatao|hata|fix|badlo|login|naya|nayi|ek)\b|\b(?:isi\s+app|this\s+app|is\s+app|the\s+same\s+app)\b|^(?:उसमें|इसमें)/i

const SMALL_SCOPE_HI = /\b(?:simple|basic|minimal)\s+(?:rakhna|rakho|rakh\s+do|hi\s+rakhna|rakhna\s+hai)\b|\bzyada\s+(?:features?|cheezein|cheezien|cheez)\s+mat\b|\bsirf\s+(?:simple|basic)\b|(?:सिंपल|सरल)\s+(?:रखना|रखो)|ज़्यादा\s+(?:फीचर|फ़ीचर)\s+मत/i;

export interface RequestContract {
  exclusions: string[];
  only: string[];
  smallScope: boolean;
  followUp: boolean;
}

function cleanPhrase(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().replace(/[.,;:!?।]+$/g, '');
}

function keepPhrase(phrase: string): boolean {
  const words = phrase.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 6) return false;
  if (words.every((w) => GENERIC.has(w))) return false;
  return phrase.length >= 2 && phrase.length <= 48;
}

function collect(text: string, patterns: readonly RegExp[]): string[] {
  const out: string[] = [];
  for (const re of patterns) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const phrase = cleanPhrase(m[1] ?? '');
      if (!keepPhrase(phrase)) continue;
      if (!out.some((x) => x.toLowerCase() === phrase.toLowerCase())) out.push(phrase);
      if (out.length >= 8) return out;
    }
  }
  return out;
}

/** Read the constraints the user actually wrote. Empty arrays mean "they said nothing of this kind". PURE. */
export function readRequestContract(prompt: string): RequestContract {
  const text = String(prompt ?? '');
  const onlyLatin = ONLY_LATIN.exec(text);
  const onlyIndic = ONLY_INDIC.exec(text);
  const only: string[] = [];
  for (const hit of [onlyLatin?.[1], onlyIndic?.[1]]) {
    const phrase = cleanPhrase(hit ?? '');
    if (keepPhrase(phrase) && !only.some((x) => x.toLowerCase() === phrase.toLowerCase())) only.push(phrase);
  }
  return {
    exclusions: [...collect(text, EXCLUSION_LATIN), ...collect(text, EXCLUSION_INDIC)].slice(0, 8),
    only,
    smallScope: userAskedForSmallScope(text) || SMALL_SCOPE_HI.test(text),
    followUp: FOLLOW_UP.test(text),
  };
}

export function requestContractIsEmpty(c: RequestContract): boolean {
  return c.exclusions.length === 0 && c.only.length === 0 && !c.smallScope && !c.followUp;
}

/**
 * The builder note. '' when the request named no constraint, so an ordinary "a todo app" is unchanged.
 * Every line restates the user's words; nothing is added as a product default.
 */
export function renderRequestContract(prompt: string, env: NodeJS.ProcessEnv = process.env): string {
  if (!requestContractEnabled(env)) return '';
  const c = readRequestContract(prompt);
  if (requestContractIsEmpty(c)) return '';
  const lines = [
    'THE USER\'S OWN CONSTRAINTS — follow these exactly; they outrank a domain\'s usual extras:',
  ];
  if (c.followUp) {
    lines.push('- This message points at the app that is already here ("usme" / "this app"). Change THAT app. Do not start a different one.');
  }
  if (c.smallScope) {
    lines.push('- The user asked for a small / simple app. Build what they named. Do not add extra modules, settings or required fields they did not ask for.');
  }
  if (c.only.length) {
    lines.push(`- Only this: ${c.only.join('; ')}. Do not widen the app beyond it.`);
  }
  if (c.exclusions.length) {
    lines.push('- Leave these OUT, because the user declined them:');
    for (const x of c.exclusions) lines.push(`  • ${x}`);
  }
  lines.push('If a constraint conflicts with a generic suggestion, the user\'s constraint wins.');
  return lines.join('\n');
}
