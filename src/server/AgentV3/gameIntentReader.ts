/**
 * 🧭 THE GAME INTENT READER (owner t421u, 2026-12-05: "user ke words par nahi intention par game/app bane!").
 *
 * The keyword readers (gameKitSeed, genreRegistry) only know the words they list, so "gaadi wala game jisme police peeche
 * aaye" or a plain "zombie game" can miss their genre. This reader asks ONE small structured AI call — through the same
 * free router the builder's intention reader already uses (AIRouterManager.getRouter('free'); no new paid provider) — to map
 * the user's request, in any language, to a genre-registry family, 2D/3D and key features. The answer is JSON, validated
 * against the registry; anything invalid, a timeout or a failure leaves the keyword reading exactly as it was.
 *
 * PURE except the injected call: the caller supplies the AI call, so tests use a mock and the route supplies the router.
 */
import type { GenreFamily } from './genreRegistry';

/**
 * The families a reading may name: the registry's GenreFamily values, listed here so this module stays a LEAF
 * (genreRegistry imports gameKitSeed, so importing the registry here and the reader from the seed would be a cycle).
 * A test checks this list against GENRE_REGISTRY.
 */
export const INTENT_FAMILIES: readonly GenreFamily[] = [
  'racing', 'shooter', 'platformer', 'puzzle', 'quiz', 'card', 'board', 'runner',
  'arcade', 'sports', 'fighting', 'rpg', 'strategy', 'snake', 'simulator', 'unknown',
  'fps', 'tps', 'battle-royale',
  'rhythm', 'idle', 'horror', 'voxel', 'rts', 'tower-defense',
  'sports-football', 'sports-cricket', 'sports-basketball',
  'physics-sandbox',
  'archery', 'hide-seek',
];

/** One canonical English phrase per family, appended to the request the keyword readers see (never shown to the user). */
export const FAMILY_CANONICAL_WORDS: Partial<Record<GenreFamily, string>> = {
  racing: 'racing game',
  shooter: 'shooter game',
  fps: 'first person shooter game',
  tps: 'third person shooter game',
  platformer: 'platformer game',
  puzzle: 'puzzle game',
  runner: 'runner game',
  rhythm: 'rhythm game',
  idle: 'idle game',
  'sports-football': 'football game',
  'sports-basketball': 'basketball game',
  'sports-cricket': 'cricket game',
  'physics-sandbox': 'physics sandbox game',
};

export interface GameIntentReading {
  /** Is the request a GAME at all? An app request (notes, shop, website) is never forced into a game. */
  isGame: boolean;
  family: GenreFamily | null;
  dimension: '2d' | '3d' | 'unspecified';
  features: string[];
}

export type GameIntentOutcome = 'answered' | 'invalid' | 'failed' | 'off' | 'not-a-game-turn';

export interface GameIntentResult {
  reading: GameIntentReading | null;
  outcome: GameIntentOutcome;
}

/** Kill switch: `AGENTV3_GAME_INTENT_READER=off`. Default ON (owner decision 2026-12-05). */
export function gameIntentReaderEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_GAME_INTENT_READER ?? '').trim().toLowerCase() !== 'off';
}

const FAMILIES: readonly string[] = INTENT_FAMILIES;

export function intentReaderPrompt(request: string): string {
  return 'Read what the user WANTS, not only the words. The request may be in English, Hindi, Hinglish or any language, and may be vague.\n'
    + 'Reply with ONE JSON object only, no other text:\n'
    + '{"isGame": true|false, "family": <one of the families below or null>, "dimension": "2d"|"3d"|"unspecified", "features": [<short English phrases>]}\n'
    + 'isGame is true only when the user wants a GAME built. A website, notes, shop, chat, tool or other app is NOT a game (isGame false).\n'
    + 'Families: ' + FAMILIES.join(', ') + '.\n'
    + 'Examples: "gaadi wala game jisme police peeche aaye" -> racing, with a police chase. "zombie game" -> fps or tps shooter with zombies.\n'
    + 'User request: ' + JSON.stringify(String(request ?? '').slice(0, 1500));
}

/** Parse and validate the model's answer against the registry. PURE. */
export function parseIntentReading(raw: string | null | undefined): GameIntentReading | null {
  const text = String(raw ?? '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let obj: unknown;
  try { obj = JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const o = obj as Record<string, unknown>;
  if (typeof o.isGame !== 'boolean') return null;
  let family: GenreFamily | null = null;
  if (typeof o.family === 'string' && o.family.trim()) {
    const f = o.family.trim().toLowerCase();
    if (!FAMILIES.includes(f)) return null;
    family = f as GenreFamily;
  }
  const dim = typeof o.dimension === 'string' ? o.dimension.trim().toLowerCase() : 'unspecified';
  const dimension: GameIntentReading['dimension'] = dim === '2d' || dim === '3d' ? dim : 'unspecified';
  const features = Array.isArray(o.features)
    ? o.features.filter((x): x is string => typeof x === 'string').map((x) => x.replace(/[\r\n\[\]{}`]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean).slice(0, 8)
    : [];
  return { isGame: o.isGame, family: o.isGame ? family : null, dimension, features: o.isGame ? features : [] };
}

/** ONE bounded call. Never throws. */
export async function readGameIntent(
  request: string,
  aiCall: (prompt: string) => Promise<string>,
  opts: { timeoutMs?: number; enabled?: boolean } = {},
): Promise<GameIntentResult> {
  if (opts.enabled === false || !gameIntentReaderEnabled()) return { reading: null, outcome: 'off' };
  if (!String(request ?? '').trim()) return { reading: null, outcome: 'not-a-game-turn' };
  const timeoutMs = opts.timeoutMs ?? 6_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const raw = await Promise.race([
      aiCall(intentReaderPrompt(request)),
      new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error('intent reader timeout')), timeoutMs); }),
    ]);
    const reading = parseIntentReading(raw);
    return reading ? { reading, outcome: 'answered' } : { reading: null, outcome: 'invalid' };
  } catch {
    return { reading: null, outcome: 'failed' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Families whose ready starter / kit is the 3D one: a game reading of one of these is drawn in 3D unless the user said 2D. */
export const THREE_D_STARTER_FAMILIES: readonly GenreFamily[] = ['shooter', 'fps', 'tps', 'racing', 'sports-football', 'sports-basketball', 'physics-sandbox'];

/** The user themselves asked for a flat / 2D game. PURE. */
export function userSaid2D(text: string): boolean {
  return /\b(?:2\s*-?\s*d|two\s*-?\s*dimensional)\b|2डी|टू ?डी/i.test(String(text ?? ''));
}

/**
 * The request the keyword readers (kit seed, genre registry) see once the intent reader has answered. The user's words are
 * kept first and unchanged; one canonical English phrase for the read family is appended, and "3d" for a read 3D view. Only a GAME reading changes anything: an app reading, a failed / invalid / switched-off reading returns the
 * request as it was. PURE.
 */
export function intentEffectiveRequest(
  request: string,
  reading: GameIntentReading | null | undefined,
  /** What the keyword readers made of the request on their own (buildGenreSpec). When they already named a family, the
   *  reading never overrides them: the intent reader only FILLS a gap. */
  keyword?: { isGame: boolean; family: string } | null,
): string {
  const text = String(request ?? '');
  if (!reading || !reading.isGame) return text;
  if (keyword && keyword.isGame && keyword.family !== 'unknown') return text;
  // A request the keyword readers do not see as a game ("quiz app for students", "notes app") is never turned into a game.
  if (keyword && !keyword.isGame) return text;
  const extra: string[] = [];
  const words = reading.family ? FAMILY_CANONICAL_WORDS[reading.family] : undefined;
  if (words) extra.push(words);
  // The 3D starters (zombie arena, football, basketball, racing, physics sandbox) are seeded only for a 3D game. A game
  // reading of one of those families is drawn in 3D unless the user themselves said 2D.
  const threeD = reading.dimension === '3d' || (!!reading.family && THREE_D_STARTER_FAMILIES.includes(reading.family) && !userSaid2D(text));
  if (threeD) extra.push(extra.length > 0 ? '3d' : '3d game');
  // A read '2d' is NOT appended: the flat readers would take a 3D game (racing, open world) down to the flat kit, which a wrong
  // reading must never do. Only a read '3d' is added.
  if (extra.length === 0) return text;
  return `${text}${INTENT_LINE_MARK}${extra.join(' ')}]`;
}

/** One line for the builder: what the user wants, as the intent reader read it. '' when there is nothing to say. PURE. */
export function intentBuilderLine(reading: GameIntentReading | null | undefined): string {
  if (!reading || !reading.isGame) return '';
  const parts: string[] = [];
  if (reading.family && reading.family !== 'unknown') parts.push(`genre: ${reading.family}`);
  if (reading.dimension !== 'unspecified') parts.push(`view: ${reading.dimension}`);
  if (reading.features.length) parts.push(`features: ${reading.features.join(', ')}`);
  if (parts.length === 0) return '';
  return `🧭 WHAT THE USER MEANS (read from their intention, whatever language they wrote in): ${parts.join('; ')}. Build the game they mean.`;
}

/** What the kit seed uses once the intent reader has been asked (or not). */
export interface KitIntent {
  /** The request the kit seed's readers see (the user's words, plus the read intent where it fills a gap). */
  request: string;
  /** The line for the builder ('' when there is nothing to add). */
  builderLine: string;
  outcome: GameIntentOutcome | 'not-asked';
  reading: GameIntentReading | null;
}

/**
 * ONE reading per build turn for the kit seed. Asked only when the keyword readers did not already name a game family
 * (a clear "racing game" never waits on a model). Never throws; any failure leaves the request exactly as it was.
 */
export async function kitIntentFor(
  request: string,
  keyword: { isGame: boolean; family: string },
  aiCall: (prompt: string) => Promise<string>,
  opts: { timeoutMs?: number } = {},
): Promise<KitIntent> {
  const text = String(request ?? '');
  if (keyword.isGame && keyword.family !== 'unknown') return { request: text, builderLine: '', outcome: 'not-asked', reading: null };
  // Not a game by the words: no call (no cost), and the reading could not add a game anyway.
  if (!keyword.isGame) return { request: text, builderLine: '', outcome: 'not-a-game-turn', reading: null };
  const r = await readGameIntent(text, aiCall, { timeoutMs: opts.timeoutMs ?? 4_000 });
  return { request: intentEffectiveRequest(text, r.reading, keyword), builderLine: intentBuilderLine(r.reading), outcome: r.outcome, reading: r.reading };
}

/** The admin report line. PURE. */
export function kitIntentMessage(k: KitIntent): string {
  if (k.outcome === 'not-asked') return 'Game intent reader not asked: the words already named the game.';
  if (k.outcome === 'off') return 'Game intent reader switched off (AGENTV3_GAME_INTENT_READER=off).';
  if (k.outcome === 'failed') return 'Game intent reader failed or timed out; the keyword reading stands.';
  if (k.outcome === 'invalid') return 'Game intent reader gave an answer outside the genre registry; the keyword reading stands.';
  const r = k.reading;
  if (!r || !r.isGame) return 'Game intent reader: not a game (the request is left as an app request).';
  return `Game intent reader: a ${r.dimension === 'unspecified' ? '' : r.dimension + ' '}${r.family ?? 'game'}${r.features.length ? ' (' + r.features.join(', ') + ')' : ''}.`;
}

/** The marker line the intent reader appends under the user's own words. */
export const INTENT_LINE_MARK = '\n[intent: ';

/** The user's own words, without the intent line appended under them. PURE. */
export function requestOwnWords(request: string | null | undefined): string {
  const text = String(request ?? '');
  const i = text.indexOf(INTENT_LINE_MARK);
  return i < 0 ? text : text.slice(0, i);
}
