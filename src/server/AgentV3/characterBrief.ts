/**
 * 🎭 THE CHARACTER BRIEF READER (NB-12 PR 5 — owner t435u: "user jaisa character aur moves chahe, AI call se waisa bane").
 *
 * Modelled on gameIntentReader.ts: ONE small structured AI call through the existing free router (no new paid provider)
 * reads the user's intention in any language (English, Hindi, Hinglish) and returns a strictly validated look + moveset
 * brief. Invalid JSON, timeout, failure, or the kill switch (AGENTV3_CHARACTER_BRIEF=off) leaves default behaviour untouched.
 *
 * PURE except the injected aiCall: tests use a mock, routes supply the free router. Never overwrites a user-edited player.ts.
 */
import { actionKey, LIBRARY_ACTIONS } from '../lib/GameActionsGenerator';
import { GAME_PLAYER_FILE, GAME_PLAYER_FILE_VARIANTS } from '../lib/GamePlayerBodyGenerator';

export const CHARACTER_MOVES_FILE_PATH = 'src/game/actions/enabled.ts';

export const BRIEF_GENDERS = ['male', 'female', 'neutral'] as const;
export const BRIEF_AGES = ['adult', 'child'] as const;
export const BRIEF_BUILDS = ['slim', 'medium', 'heavy'] as const;
export const BRIEF_HAIR_STYLES = ['short', 'medium', 'long', 'ponytail', 'bun', 'curly', 'spiky', 'bald'] as const;
export const BRIEF_FACIAL_HAIR = ['none', 'stubble', 'beard', 'moustache'] as const;
export const BRIEF_OUTFITS = ['tshirt', 'shirt', 'jacket', 'hoodie', 'kurta', 'suit', 'athletic'] as const;
export const BRIEF_HEADWEAR = ['none', 'cap', 'beanie', 'helmet', 'turban'] as const;

export interface CharacterLookBrief {
  gender?: (typeof BRIEF_GENDERS)[number];
  age?: (typeof BRIEF_AGES)[number];
  build?: (typeof BRIEF_BUILDS)[number];
  height?: number;
  skin?: number;
  hair?: number;
  hairStyle?: (typeof BRIEF_HAIR_STYLES)[number];
  facialHair?: (typeof BRIEF_FACIAL_HAIR)[number];
  outfit?: (typeof BRIEF_OUTFITS)[number];
  shirt?: number;
  trousers?: number;
  shoes?: number;
  eyeColor?: number;
  headwear?: (typeof BRIEF_HEADWEAR)[number];
}

export interface CharacterBrief {
  style: 'realistic' | 'cartoon';
  look: CharacterLookBrief;
  /** Canonical move names verified against the kit's 200+ move library. */
  moves: string[];
  /** Requested moves not yet in the library — eligible for compose_action. */
  customMoves: string[];
  npcs?: { crowdStyle?: string; roles?: string[] };
}

export type CharacterBriefOutcome = 'answered' | 'invalid' | 'failed' | 'off' | 'empty';

export interface CharacterBriefResult {
  brief: CharacterBrief | null;
  outcome: CharacterBriefOutcome;
}

/** Kill switch: AGENTV3_CHARACTER_BRIEF=off. Default ON (consistent with t420u). */
export function characterBriefEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_CHARACTER_BRIEF ?? '').trim().toLowerCase() !== 'off';
}

const KNOWN_MOVE_SET: ReadonlySet<string> = new Set(LIBRARY_ACTIONS.map((a) => a.name));

function parseHexColor(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 0xffffff) return Math.round(v);
  if (typeof v === 'string') {
    const s = v.trim().replace(/^#|^0x/i, '');
    if (/^[0-9a-f]{6}$/i.test(s)) return parseInt(s, 16);
  }
  return undefined;
}

function pickEnum<T extends string>(v: unknown, allowed: readonly T[]): T | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim().toLowerCase();
  return (allowed as readonly string[]).includes(s) ? (s as T) : undefined;
}

export function characterBriefPrompt(request: string): string {
  return [
    'Read the user intention for the game character(s) and their movements. The request may be in English, Hindi, Hinglish or any language.',
    'Reply with ONE JSON object only, no other text:',
    '{"style":"realistic"|"cartoon","look":{"gender":"male"|"female"|"neutral","age":"adult"|"child","build":"slim"|"medium"|"heavy","height":1.75,"skin":"#c99a6b","hair":"#1b1410","hairStyle":"short"|"medium"|"long"|"ponytail"|"bun"|"curly"|"spiky"|"bald","facialHair":"none"|"stubble"|"beard"|"moustache","outfit":"tshirt"|"shirt"|"jacket"|"hoodie"|"kurta"|"suit"|"athletic","shirt":"#35506b","trousers":"#2a2f3a","shoes":"#14161a","eyeColor":"#3b2618","headwear":"none"|"cap"|"beanie"|"helmet"|"turban"},"moves":[<move names>],"npcs":{"crowdStyle":<short phrase>,"roles":[<npc kinds>]}}',
    'Examples:',
    '- "GTA jaisa open world game" -> realistic adult casual jacket/tshirt, moves: ["walk","run","sprint","jump","vault","climb-wall","mantle","swim","get-in-car","drive","punch","kick","aim","fire-pistol","tactical-reload","lean-cover","phone-call"].',
    '- "gaon ka kisan kurta pehne" -> realistic adult male, outfit "kurta", headwear "turban", moves: ["walk","plough","water-plants","carry-on-head","wave","namaste"].',
    'User request: ' + JSON.stringify(String(request ?? '').slice(0, 1500)),
  ].join('\n');
}

/** Parse and strictly validate the AI brief JSON. PURE. */
export function parseCharacterBrief(raw: string | null | undefined): CharacterBrief | null {
  const text = String(raw ?? '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let obj: unknown;
  try { obj = JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const o = obj as Record<string, unknown>;
  const styleRaw = typeof o.style === 'string' ? o.style.trim().toLowerCase() : 'realistic';
  const style: 'realistic' | 'cartoon' = styleRaw === 'cartoon' ? 'cartoon' : 'realistic';

  const look: CharacterLookBrief = {};
  if (o.look && typeof o.look === 'object' && !Array.isArray(o.look)) {
    const l = o.look as Record<string, unknown>;
    const gender = pickEnum(l.gender, BRIEF_GENDERS); if (gender) look.gender = gender;
    const age = pickEnum(l.age, BRIEF_AGES); if (age) look.age = age;
    const build = pickEnum(l.build, BRIEF_BUILDS); if (build) look.build = build;
    if (typeof l.height === 'number' && Number.isFinite(l.height)) {
      look.height = Math.round(Math.min(2.2, Math.max(0.9, l.height)) * 100) / 100;
    }
    const skin = parseHexColor(l.skin); if (skin !== undefined) look.skin = skin;
    const hair = parseHexColor(l.hair); if (hair !== undefined) look.hair = hair;
    const hairStyle = pickEnum(l.hairStyle, BRIEF_HAIR_STYLES); if (hairStyle) look.hairStyle = hairStyle;
    const facialHair = pickEnum(l.facialHair, BRIEF_FACIAL_HAIR); if (facialHair) look.facialHair = facialHair;
    const outfit = pickEnum(l.outfit, BRIEF_OUTFITS); if (outfit) look.outfit = outfit;
    const shirt = parseHexColor(l.shirt); if (shirt !== undefined) look.shirt = shirt;
    const trousers = parseHexColor(l.trousers); if (trousers !== undefined) look.trousers = trousers;
    const shoes = parseHexColor(l.shoes); if (shoes !== undefined) look.shoes = shoes;
    const eyeColor = parseHexColor(l.eyeColor); if (eyeColor !== undefined) look.eyeColor = eyeColor;
    const headwear = pickEnum(l.headwear, BRIEF_HEADWEAR); if (headwear) look.headwear = headwear;
  }

  const moves: string[] = [];
  const customMoves: string[] = [];
  if (Array.isArray(o.moves)) {
    for (const m of o.moves.slice(0, 32)) {
      if (typeof m !== 'string') continue;
      const key = actionKey(m);
      if (!key) continue;
      if (KNOWN_MOVE_SET.has(key)) {
        if (!moves.includes(key)) moves.push(key);
      } else {
        const clean = m.replace(/[\r\n\[\]{}`]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
        if (clean && !customMoves.includes(clean) && customMoves.length < 8) customMoves.push(clean);
      }
    }
  }

  if (!Object.keys(look).length && !moves.length && !customMoves.length) return null;

  const out: CharacterBrief = { style, look, moves, customMoves };
  if (o.npcs && typeof o.npcs === 'object' && !Array.isArray(o.npcs)) {
    const n = o.npcs as Record<string, unknown>;
    const crowdStyle = typeof n.crowdStyle === 'string' ? n.crowdStyle.replace(/[\r\n`]+/g, ' ').trim().slice(0, 80) : undefined;
    const roles = Array.isArray(n.roles)
      ? n.roles.filter((r): r is string => typeof r === 'string').map((r) => r.trim().toLowerCase().slice(0, 32)).filter(Boolean).slice(0, 8)
      : undefined;
    if (crowdStyle || (roles && roles.length)) out.npcs = { ...(crowdStyle ? { crowdStyle } : {}), ...(roles && roles.length ? { roles } : {}) };
  }
  return out;
}

/** ONE bounded structured call. Never throws. */
export async function readCharacterBrief(
  request: string,
  aiCall: (prompt: string) => Promise<string>,
  opts: { timeoutMs?: number; enabled?: boolean; env?: NodeJS.ProcessEnv } = {},
): Promise<CharacterBriefResult> {
  if (opts.enabled === false || !characterBriefEnabled(opts.env)) return { brief: null, outcome: 'off' };
  if (!String(request ?? '').trim()) return { brief: null, outcome: 'empty' };
  const timeoutMs = opts.timeoutMs ?? 6_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const raw = await Promise.race([
      aiCall(characterBriefPrompt(request)),
      new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error('character brief timeout')), timeoutMs); }),
    ]);
    const brief = parseCharacterBrief(raw);
    return brief ? { brief, outcome: 'answered' } : { brief: null, outcome: 'invalid' };
  } catch {
    return { brief: null, outcome: 'failed' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** True only when src/game/player.ts is still an untouched platform starter file. PURE. */
export function isUntouchedStarterPlayerFile(source: string): boolean {
  const norm = String(source ?? '').trim();
  if (!norm) return true;
  if (norm === GAME_PLAYER_FILE.trim()) return true;
  for (const v of GAME_PLAYER_FILE_VARIANTS) if (norm === v.trim()) return true;
  return false;
}

/**
 * Apply the brief's look to src/game/player.ts ONLY if the user has not edited it.
 * Never overwrites user customizations. PURE.
 */
export function applyCharacterBriefToPlayerFile(
  currentSource: string,
  brief: CharacterBrief,
): { updated: boolean; source: string } {
  if (!isUntouchedStarterPlayerFile(currentSource)) return { updated: false, source: currentSource };
  const lookObj: Record<string, unknown> = { ...brief.look };
  if (brief.style === 'cartoon') lookObj.realistic = false;
  if (!Object.keys(lookObj).length) return { updated: false, source: currentSource };
  const formattedLook = JSON.stringify(lookObj, null, 4)
    .replace(/"([a-zA-Z0-9_]+)":/g, '$1:')
    .replace(/^/gm, '  ')
    .trimStart();
  const base = currentSource.trim() ? currentSource : GAME_PLAYER_FILE;
  const replaced = base.replace(/look:\s*\{[\s\S]*?\},/, `look: ${formattedLook},`);
  if (replaced === base) return { updated: false, source: currentSource };
  return { updated: true, source: replaced };
}

/** Emit src/game/actions/enabled.ts listing the moveset chosen for this game. PURE. */
export function characterMovesFileSource(brief: CharacterBrief): string {
  return [
    '// Character moveset chosen for this game — wire these to controls with performAction(ctx, name).',
    `export const ENABLED_MOVES: readonly string[] = ${JSON.stringify(brief.moves)};`,
    `export const CUSTOM_MOVE_REQUESTS: readonly string[] = ${JSON.stringify(brief.customMoves)};`,
    '',
  ].join('\n');
}

/** Concise builder handoff note (never names any model or provider). PURE. */
export function characterBriefHandoff(brief: CharacterBrief): string {
  const parts: string[] = [];
  if (Object.keys(brief.look).length) parts.push(`Player look preset: ${JSON.stringify(brief.look)} (style: ${brief.style}).`);
  if (brief.moves.length) parts.push(`Recommended moveset (${brief.moves.length}): ${brief.moves.join(', ')}.`);
  if (brief.customMoves.length) parts.push(`Additional custom moves to compose if needed: ${brief.customMoves.join(', ')}.`);
  if (brief.npcs?.roles?.length) parts.push(`NPC roles: ${brief.npcs.roles.join(', ')}.`);
  return parts.join(' ');
}
