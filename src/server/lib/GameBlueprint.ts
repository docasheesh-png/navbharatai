/**
 * 🧭 THE GAME BLUEPRINT — what an unmatched game request becomes as data (admin: "user jo bole wahi ban jaye").
 *
 * Named starters still win. When a game request matches none of them, the platform used to lay only the shared kit
 * and leave the builder to invent a loop, controls, scoring and screens. This compiler reads the user's words into a
 * small typed blueprint; the custom starter plays that blueprint from the first preview. PURE — no I/O, no model call.
 */

export type CustomGameMode = 'arena' | 'rps' | 'memory' | 'hangman' | 'paddle' | 'golf' | 'rally';

export interface GameBlueprint {
  title: string;
  mode: CustomGameMode;
  playerNoun: string;
  enemyNoun: string;
  pickupNoun: string;
  shoot: boolean;
  lives: number;
  winScore: number;
  background: string;
  playerColor: string;
  enemyColor: string;
  pickupColor: string;
}

const RPS = /\b(?:rock\s*paper\s*scissors|stone\s*paper\s*scissors|rock\s*paper|rps)\b|\b(?:patthar|pathar)\s*(?:kagaz|kaagaz|paper)\b|पत्थर\s*काग[ज़ज]\s*कैंची|कागज\s*पत्थर/i;
const MEMORY = /\bmemory(?:\s+game)?\b|\bmatching\s+(?:cards?|pairs?)\b|\bcard\s+match/i;
const HANGMAN = /\bhangman\b|\bword\s+guess/i;
const GOLF = /\bgolf\b|गोल्फ/i;
const RALLY = /\b(?:tennis|badminton)\b|टेनिस|बैडमिंटन/i;
const PADDLE = /\bpong\b|\btable\s*tennis\b|\bping[\s-]?pong\b/i;
const SHOOT = /\b(?:shoot|gun|laser|fire|bullet)\b/i;

const TITLE_STOP = /^(?:a|an|the|ek|make|build|create|banao|bana|game|khel|please|mujhe|chahiye|with|and|or|for|me|ka|ki|ke|wala|wali)$/i;

function clip(s: string, n: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n - 1).trim() + '…';
}

function titleFrom(request: string): string {
  const line = String(request ?? '').split(/\r?\n/)[0] ?? '';
  const cleaned = line.replace(/\[intent:[^\]]*\]/gi, '').replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim();
  const words = cleaned.split(/\s+/).filter((w) => w && !TITLE_STOP.test(w)).slice(0, 6);
  return clip(words.join(' ') || 'Custom Game', 32);
}

function nounAfter(request: string, re: RegExp, fallback: string): string {
  const m = re.exec(request);
  if (!m) return fallback;
  const raw = (m[1] || '').trim();
  return raw ? clip(raw, 16) : fallback;
}

/** Read a game request into the blueprint the custom starter plays. PURE. */
export function compileGameBlueprint(request: string | null | undefined): GameBlueprint {
  const text = String(request ?? '');
  let mode: CustomGameMode = 'arena';
  if (RPS.test(text)) mode = 'rps';
  else if (MEMORY.test(text)) mode = 'memory';
  else if (HANGMAN.test(text)) mode = 'hangman';
  else if (GOLF.test(text)) mode = 'golf';
  else if (RALLY.test(text)) mode = 'rally';
  else if (PADDLE.test(text)) mode = 'paddle';

  const playerNoun = nounAfter(text, /\b(?:play(?:ing)? as|as a|hero(?: is)?|you are)\s+(?:an?\s+)?([A-Za-z][\w-]{1,16})/i, 'Hero');
  const enemyNoun = nounAfter(text, /\b(?:avoid|dodge|fight|beat|against)\s+(?:the\s+)?([A-Za-z][\w-]{1,16})/i, 'Rival');
  const pickupNoun = nounAfter(text, /\b(?:collect|catch|gather|pick(?:ing)? up)\s+(?:the\s+)?([A-Za-z][\w-]{1,16})/i, 'Gem');

  return {
    title: titleFrom(text),
    mode,
    playerNoun,
    enemyNoun,
    pickupNoun,
    shoot: SHOOT.test(text),
    lives: 3,
    winScore: mode === 'arena' ? 12 : 5,
    background: mode === 'golf' ? '#166534' : mode === 'rally' || mode === 'paddle' ? '#0f172a' : '#1e293b',
    playerColor: '#38bdf8',
    enemyColor: '#f97316',
    pickupColor: '#facc15',
  };
}

/** The blueprint as a TypeScript module the custom starter imports. No backticks. */
export function blueprintFileText(bp: GameBlueprint): string {
  return '// Written by NavBharatAI from the user\'s request. Edit these values to restyle the game; keep the same fields.\n'
    + 'export interface GameBlueprint {\n'
    + '  title: string;\n'
    + '  mode: \'arena\' | \'rps\' | \'memory\' | \'hangman\' | \'paddle\' | \'golf\' | \'rally\';\n'
    + '  playerNoun: string;\n'
    + '  enemyNoun: string;\n'
    + '  pickupNoun: string;\n'
    + '  shoot: boolean;\n'
    + '  lives: number;\n'
    + '  winScore: number;\n'
    + '  background: string;\n'
    + '  playerColor: string;\n'
    + '  enemyColor: string;\n'
    + '  pickupColor: string;\n'
    + '}\n\n'
    + 'export const GAME_BLUEPRINT: GameBlueprint = ' + JSON.stringify(bp, null, 2) + ';\n';
}

export const BLUEPRINT_PATH = 'src/game/custom/blueprint.ts';
