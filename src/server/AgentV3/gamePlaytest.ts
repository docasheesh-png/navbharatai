// A GAME IS PLAYED BEFORE IT IS CALLED DONE — the playtest and the Game Quality Score.
//
// Admin 2026-10-05: "navbharatai jab game banaye to user ko navbharatai ki latt lag jaye", with the brief's
// last section: the builder must not only GENERATE a game but PLAY it, TEST it, find what is weak and say
// so — "technically game chal raha hai, lekin game accha nahi hai" is a defect too.
//
// THE GAP. Every browser check this platform owns looks at a game the way it looks at a form: did it
// paint, did a button throw, does it fit a phone. None of them ever PLAYED one. So the commonest broken
// game passed all of them: a canvas that renders a beautiful scene and ignores every key, a game whose
// joystick moves nothing on a phone, a loop that throws on the first frame of movement. The app "works";
// nobody can play it.
//
// WHAT THIS DOES. One browser, no model call. It opens the running game, starts it (presses a visible
// Start/Play, then taps the game surface — that tap is also the user gesture audio and vibration need),
// and measures, from PIXELS, what a player meets in their first ten seconds:
//   • RUNS     — the game surface is on screen and is not a single flat colour;
//   • ALIVE    — the picture changes by itself (a world that moves);
//   • RESPONDS — the picture changes MORE when the controls are used (arrows/WASD, Space, a drag) than
//                when they are not. This is the question nothing asked before;
//   • MOBILE   — on a phone-sized touch screen, a joystick drag and a tap change the picture, or the game
//                shows on-screen controls;
//   • STABLE   — no uncaught error while it is played;
//   • SMOOTH   — the frame rate it reached. Measured in the build sandbox's SOFTWARE renderer, which is far
//                slower than a phone's GPU: only a game that crawls even there is flagged, and the message
//                says where it was measured;
//   • REPLAY   — read from the code: a best score / progress layer and a restart (meta.ts).
// The pixels are compared at 48×27 inside the page (the screenshot is decoded by the browser itself), so
// nothing here depends on an image library.
//
// THE SCORE. Each dimension is 0–100 from a measurement, never an opinion, and the overall score is their
// weighted mean. The weakest dimension is named with what to do about it, and becomes a one-tap fix offer
// (buildFindingSuggestions.ts). Nothing is changed behind the user's back.
//
// EVIDENCE, NEVER A GATE, and three outcomes, never two: a runner that could not reach the game, or a page
// with no game surface, is GAME_PLAYTEST_NOT_RUN — never a pass. Kill switch AGENTV3_GAME_PLAYTEST=off.
//
// PURE. The runner is a STRING built here and executed by the caller in the sandbox.

import { missingLayerFiles } from '../lib/gameRecipeLayers';
import { scopeMatch, type GameScopeContract, type ScopeMatch } from './gameIntent';
import { SANDBOX_BROWSER_ARGS, browserScriptRunLine, parseScriptDiagnostic, playwrightImport, noPointerLockInstall } from './sandboxBrowserScript';
import { newPageOptionsExpr } from './signInExplore';
import { CONSOLE_NOISE, GAME_READY_WAIT_MS, NEVER_PRESS } from './clickExplorer';
import { GAME_SIGNAL } from './touchPlayableGame';
import { locatedErrorText } from './runtimeErrorSite';
import { gameGeometryProbeEnabled, type GeometryRead, type ModelsRead, type HeapRead } from './gameGeometryProbe';
import { gamePlaceholderProbeEnabled, PLACEHOLDER_PAGE_HOOK, type ControlsRead, type PlaceholderPageRead } from './gamePlaceholderProbe';
import { withoutComments } from '../lib/codeOnly';
import { buildGenreSpec, type GenreFamily } from './genreRegistry';
import { genreBotFor, judgeGenreBot, type GenreBot, type GameStateSnapshot } from './genrePlaytestBot';
import { GENRE_BOT_SCRIPT, GENRE_BOT_RESERVE_MS, GENRE_BOT_STEP_CAP_MS } from './genreBotScript';

export const PLAYTEST_RESULT_MARKER = 'NBAI_PLAYTEST:';
// S4 (admin 2026-11-24, "aapke suggestion ke anusar"): 60 s → 90 s, so a round can be played for up to 45 s to see the game
// progress. The route holds PLAYTEST_RESERVE_MS (buildHeadroom.ts, 95 → 125 s) for it.
export const PLAYTEST_BUDGET_MS = 90_000;
/** S4: the longest a round is played to see the score or the level move. */
export const PROGRESS_PLAY_MS = 45_000;
const LOAD_MS = 15_000;
// GAME_READY_WAIT_MS — how long a game gets to show a canvas or a start control — lives in clickExplorer.ts (both use it).
export { GAME_READY_WAIT_MS };
/**
 * 🖼️ GAME_PROOF's PICTURES (external Game Maker audit, 2026-11-25, adapted). The playtest browser keeps up to three small
 * JPEGs of what the game looked like — the start, after the keyboard moved it, and the same moment with the camera pulled
 * back (three.js only) — in the SANDBOX at `dir`; stdout carries only their size, path and a content id, so the run's
 * output stays small. Bounded: 480 px wide at JPEG quality 0.7 (a few tens of KB each), about a second of the 90 s budget,
 * and skipped (said, never silent) when less than `reserveMs` of the budget is left. Keeping them past the sandbox's life
 * is not built (a storage decision — BUILD_REPORT_QUEUE.md), so the report says where they were, not that they are kept.
 */
export const PROOF_PICTURES = { dir: '/tmp/nbai-playtest-proof', width: 480, quality: 0.7, farPull: 30, reserveMs: 25_000 } as const;
const TOOLS_DIR = '/home/user/.e-tools';

export function gamePlaytestEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_GAME_PLAYTEST ?? '').trim().toLowerCase() !== 'off';
}

const CODE_FILE = /\.(tsx?|jsx?|mjs|html?|vue|svelte)$/i;

/**
 * Is this project a game drawn on a canvas? Only those are played. PURE.
 *
 * 🔴 THE TWO HALVES ARE ASKED SEPARATELY (verification of build 46e2d74b's fixes, 2026-10-11). This used to read
 * `GAME_SIGNAL && /requestAnimationFrame|…/` on one file — and `GAME_SIGNAL` itself contains
 * `requestAnimationFrame`, so the "and" was empty: ONE animation frame anywhere made any app a canvas game.
 * While the answer only decided whether to run a playtest, that cost a wasted run. The same day made two more
 * readers depend on it — a playtest that could not look became a WARNING ("The game was never played"), and
 * `journeyDerivation` began reading a game's checkboxes and selects as SETTINGS — and, measured, a habit
 * tracker whose only data is its checkboxes, with an animated progress bar, was told "this is a game" and its
 * save-and-reload proof was skipped. So a game needs a SURFACE it is drawn on (a 2D/WebGL context, three.js,
 * Phaser, a <canvas>: `GAME_SIGNAL` with the frame left out) AND a LOOP that redraws it. The two may sit in
 * different files, as a hand-written game's scene.ts and loop.ts do (46e2d74b's own layout).
 */
/**
 * A react-three-fiber scene: `<Canvas>` from @react-three/fiber, redrawn by `useFrame` (failedbr #2481, Q-3224). The user
 * asked for GTA and got a purple cube on a green plane drawn this way — and because neither half matched the signals above
 * (`from 'three'`, `<canvas>`, requestAnimationFrame), no playtest ran and the build "succeeded". Counted ONLY when the
 * user asked for a game: a 3D product viewer is drawn the same way and is not a game to be played.
 */
const R3F_SURFACE = /from\s+['"]@react-three\/fiber['"]|<Canvas\b/;
const R3F_LOOP = /\buseFrame\s*\(/;

export function isCanvasGameProject(files: Record<string, string>, opts: { gameRequested?: boolean } = {}): boolean {
  let surface = false;
  let loop = false;
  for (const [path, rawContent] of Object.entries(files || {})) {
    if (/(^|\/)node_modules\//.test(path) || !CODE_FILE.test(path) || typeof rawContent !== 'string') continue;
    // 🔴 THE KIT'S OWN ENGINE FILES ARE NOT A SURFACE (build 46e2d74b's fixes, 2026-10-11). Since the platform
    // lays the game kit down for every new game (gameKitSeed.ts), `src/game/` is on disk for a sudoku drawn
    // in the DOM too — and this used to answer "canvas game" for any file under it, so a DOM game was sent
    // to the canvas playtest and, finding no canvas, reported as a game that was "never played". The loop,
    // input, sound and music layers (`src/game/core`, `src/game/fx`, `src/audio`) never draw anything; the
    // surface has to come from the game's own code or from the kit's 3D layer / shell, which do.
    // The kit's 3D layer and shell DO draw (a WebGL canvas), so a project carrying them is a canvas game.
    if (/(^|\/)src\/game\/(?:three\/|ui\/|Game\.ts$|GameCanvas\.tsx$)/.test(path)) return true;
    const content = withoutComments(rawContent); // a comment is not code (codeOnly.ts)
    const kitEngineOnly = /(^|\/)src\/(?:game\/(?:core|fx)|audio)\//.test(path);
    if (!surface && !kitEngineOnly && (GAME_SIGNAL.test(content.replace(/requestAnimationFrame/g, '')) || (opts.gameRequested === true && R3F_SURFACE.test(content)))) surface = true;
    if (!loop && (/requestAnimationFrame|GameLoop|setAnimationLoop/.test(content) || (opts.gameRequested === true && R3F_LOOP.test(content)))) loop = true;
    if (surface && loop) return true;
  }
  return false;
}

/**
 * REPLAY, read from the code: a progress/best-score layer, and a way to play again — and, since build
 * 46e2d74b, whether it is a DRIVING game (`isDrivingGame`), which the score's accelerator probe needs. The
 * one object the route already hands the verdict, so the new fact reaches it without a second read. PURE.
 */
export function replayFromCode(files: Record<string, string>): GameCodeFacts {
  let progress = false;
  let restart = false;
  for (const [path, rawContent] of Object.entries(files || {})) {
    if (/(^|\/)node_modules\//.test(path) || !CODE_FILE.test(path) || typeof rawContent !== 'string') continue;
    // The meta layer's own file only DEFINES these; using them is what counts.
    if (/(^|\/)src\/game\/core\/meta\.ts$/.test(path)) continue;
    const content = withoutComments(rawContent); // a comment is not code (codeOnly.ts)
    if (/\bstartMeta\s*\(/.test(content) || /localStorage\.setItem\([^)]*(best|high|score|level|progress)/i.test(content)) progress = true;
    if (/\b(play again|restart|try again|retry|replay)\b/i.test(content) || /\.restart\s*\(/.test(content)) restart = true;
  }
  const sound = Object.entries(files || {}).some(([p, c]) => typeof c === 'string' && CODE_FILE.test(p) && !/(^|\/)node_modules\//.test(p)
    && !/(^|\/)src\/game\/(?:fx|core)\//.test(p) && GAME_SOUND_USE.test(withoutComments(c)));
  const base = sound ? { progress, restart, sound: true } : { progress, restart };
  if (!isDrivingGame(files)) return base;
  const cockpit = Object.entries(files || {}).some(([p, c]) => typeof c === 'string' && CODE_FILE.test(p) && !/(^|\/)node_modules\//.test(p)
    && !/(^|\/)src\/game\/three\/camera\.ts$/.test(p) && /\b(first-person|cockpit|cab ?view|driver view)\b/i.test(c));
  return cockpit ? { ...base, driving: true, cockpit: true } : { ...base, driving: true };
}

/** The game's OWN code asks for a sound (the kit's fx files only define it, so they are skipped by the caller). */
const GAME_SOUND_USE = /\baudio\.play\s*\(|\bbindGameFeedback\s*\(|\bnew\s+(?:window\.)?(?:Audio|AudioContext|webkitAudioContext)\s*\(|\bMelodyPlayer\b|\.playMelody\s*\(|<audio\b/;

/**
 * 🏁 THE BUTTON THAT STARTS THE GAME IS FOUND BY ITS SHAPE (admin 2026-10-11, build 46e2d74b).
 *
 * 🔴 WHAT HAPPENED. The racing game opened on a title screen whose only control was "Start Race"; the
 * canvas existed only after it was pressed. The playtest pressed a control only when its WHOLE label
 * matched an anchored, closed list — start, play, play now, begin, start game, let's go, go … — and
 * "Start Race" is not on it. Nothing was pressed, no canvas appeared, and the run stopped with "no game
 * surface (canvas) on the page". The game was never played, and the report recorded that as an
 * auto-resolved info line. Measured on the old list, all of these were skipped too: "Play Game",
 * "Race!", "Start Racing", "Begin Race", "Start Level 1", "▶ Play". The earlier racing build 0bb437b4
 * used the same "Start Race" label.
 *
 * 🔑 THE CLASS: a closed vocabulary standing in for "the control that starts the game" — the same class
 * as the review parser's exact tags (same build, `readLeadingTags`). So the label is matched by SHAPE:
 * a short visible control (≤ 40 characters, ≤ 6 words) with a start STEM as a whole word anywhere in it,
 * and nothing in it that says it does something else (help, settings, a shop, a share, a delete — the
 * explorer's own `NEVER_PRESS` list plus the menu words below). A label that STARTS with the stem ranks
 * above one that merely contains it, and a label the caller already saw start this game (`startLabels`,
 * e.g. the click explorer's record) ranks above both. At most three distinct candidates are pressed, one
 * at a time and never one twice, until a game surface appears — bounded, so a title screen with ten
 * buttons is never a tour.
 */
//
// 🔴 AND THE STEM LIST WAS STILL A CLOSED VOCABULARY FOR ONE GENRE (autopsy aba63ead, failedbr #2475, 2026-11-19).
// A battle-royale build opened on a map whose way into the game was "Enter Battleground". The click explorer
// pressed it and a game screen came up (its "Quit Game" was pressed on it), yet the playtest found no start
// stem, pressed nothing, and filed GAME_PLAYTEST_NOT_RUN with "no control that starts a game". Arena, shooter
// and royale games enter, join, deploy, spawn or drop in rather than "play" — those verbs are stems now, and a
// label the explorer saw open a screen with a game-session control is vouched for whatever its words
// (`startLabelsFromExplore`), so the next missing verb is caught by evidence instead of by another list entry.
export const START_STEM = "(?:start|play|race|begin|go|drive|ride|fly|launch|resume|enter|join|deploy|spawn|drop\\s+in|jump\\s+in|find\\s+match|battle|fight|let'?s\\s+go|tap\\s+to\\s+(?:start|play)|press\\s+start|new\\s+game|khelo|shuru|शुरू|खेलें|खेलो|चलो)";
/** A start stem as a whole word, anywhere in the label (`u`: the Hindi words have no ASCII word boundary). */
export const START_LABEL = new RegExp(`(?:^|[^\\p{L}\\p{N}])${START_STEM}(?![\\p{L}\\p{N}])|[▶►⏵]`, 'iu');
/** The same stem at the very start of the label — ranked first. */
export const START_LABEL_LEADING = new RegExp(`^\\s*(?:[▶►⏵]\\s*)?${START_STEM}(?![\\p{L}\\p{N}])|^\\s*[▶►⏵]`, 'iu');
/** Controls on a title screen that do something other than start the game. */
export const NOT_A_START = /\b(?:how|help|rules|tutorial|instructions?|settings?|options|about|credits|store|shop|leader ?board|high ?scores?|scores?|controls|privacy|terms|sign|log ?in|back|menu|mute|unmute|sound|music|volume|quit|exit|google play|app store)\b/i;
/**
 * 🔴 A CONTROL THAT ONLY WORKS INSIDE A RUNNING GAME IS NEVER ITS WAY IN (failedbr #2571–#2578, 2026-12-08). The click
 * explorer pressed "Pause" on a racing game that was already running, a "Resume" button appeared, and
 * `opensGameSession` read that as proof "Pause" was the way into the game. The playtest then pressed "Pause" FIRST —
 * vouched labels ranked above every exclusion — and held the accelerator on a paused game: "Controls 0, the vehicle
 * never speeds up" on six builds in a row, the release gate blocked, and the user told the game was not playable.
 * Pausing, respawning, quitting and game over are never start controls, however they were vouched for. ("Resume" is
 * not here: on a pause menu it is exactly how play continues.)
 */
export const IN_GAME_ONLY = /\b(?:pause[ds]?|respawn)\b|⏸|\b(?:quit|exit|leave|abandon|forfeit)\s+(?:the\s+)?(?:game|match|battle\w*|arena|round|race|level)\b|\bgame\s*over\b/iu;
/** A control that starts the round again after it ended (the kit writes Play again / फिर खेलें). */
export const RESTART_LABEL = /play\s*again|restart|retry|try\s*again|replay|new\s+game|फिर\s*खेलें|फिर\s*से\s*शुरू|दोबारा/i;
/** At most this many start candidates are pressed, one at a time, before the game is called unreachable. */
export const MAX_START_PRESSES = 3;

/**
 * Would the playtest press this label to start the game? 0 = no; 1 = contains a start stem; 2 = starts
 * with one; 3 = the caller already saw this label start the game. The in-browser runner applies the same
 * three regexes (handed over as sources), so this is the one definition. PURE.
 */
export function startLabelRank(label: unknown, known: readonly string[] = []): number {
  const t = String(label ?? '').trim().replace(/\s+/g, ' ');
  if (!t || t.length > 40 || t.split(' ').length > 6) return 0;
  // A control that deletes, pays, shares or logs out is never pressed, whoever vouches for it.
  if (NEVER_PRESS.test(t)) return 0;
  if (IN_GAME_ONLY.test(t)) return 0;
  if (known.some((k) => String(k ?? '').trim().replace(/\s+/g, ' ').toLowerCase() === t.toLowerCase())) return 3;
  if (NOT_A_START.test(t)) return 0;
  if (START_LABEL_LEADING.test(t)) return 2;
  return START_LABEL.test(t) ? 1 : 0;
}

/** A control that only exists while a game is being played: leaving, pausing or respawning in it. */
export const GAME_SESSION_CONTROL = /\b(?:quit|exit|leave|abandon|forfeit)\s+(?:the\s+)?(?:game|match|battle\w*|arena|round|race|level)\b|\b(?:pause|resume|respawn)\b|\bgame\s*over\b/i;

/**
 * EVIDENCE, NOT VOCABULARY (autopsy aba63ead): did pressing `label` on the first screen open a screen that holds
 * a game-session control ("Quit Game", "Pause", "Respawn")? Then it is the way into the game, whatever its words —
 * unless its words say it is something else or must never be pressed. PURE.
 */
export function opensGameSession(label: string, presses: ReadonlyArray<{ label?: unknown; via?: unknown }>): boolean {
  const t = String(label ?? '').trim().replace(/\s+/g, ' ');
  if (!t || t.length > 40 || t.split(' ').length > 6 || NEVER_PRESS.test(t) || NOT_A_START.test(t) || IN_GAME_ONLY.test(t)) return false;
  return presses.some((q) => !!q && String(q.via ?? '').trim().replace(/\s+/g, ' ').toLowerCase() === t.toLowerCase()
    && GAME_SESSION_CONTROL.test(String(q.label ?? '')));
}

/**
 * The start labels the CLICK EXPLORER has already seen work, handed to the playtest (admin 2026-10-11, build
 * 46e2d74b — item L-18). The explorer pressed "Start Race" and the game came up; the playtest then opened its
 * own browser and had to find Start again by its own matcher. Only a first-screen press (no `via`) that
 * responded cleanly and changed the page, and whose label is start-SHAPED by the playtest's own rule, is
 * passed — so "Settings" or "Back" can never be vouched into a start press. PURE.
 */
export function startLabelsFromExplore(presses: ReadonlyArray<{ label?: unknown; verdict?: unknown; changed?: unknown; kind?: unknown; via?: unknown }> | null | undefined): string[] {
  const out: string[] = [];
  const list = presses ?? [];
  for (const p of list) {
    if (!p || p.verdict !== 'ok' || p.changed !== true || p.via) continue;
    if (p.kind !== undefined && p.kind !== 'press') continue;
    const label = String(p.label ?? '').trim().replace(/\s+/g, ' ');
    if (!label || (startLabelRank(label) === 0 && !opensGameSession(label, list))) continue;
    if (!out.some((l) => l.toLowerCase() === label.toLowerCase())) out.push(label);
    if (out.length >= 5) break;
  }
  return out;
}

/**
 * 🏎️ IS THIS A DRIVING GAME? Read from the code, so the playtest knows to ask whether holding the
 * accelerator actually moves the vehicle (see `stalledVehicle`). The kit's own vehicle API counts, and so
 * does hand-written code that names a vehicle, keeps a speed, and reads an accelerator key or a throttle.
 * All three together — a puzzle that mentions a car and a speed setting is not a driving game. PURE.
 */
const VEHICLE_WORD = /\b(?:car|cars|kart|go-?kart|vehicle|truck|bike|motorcycle|motorbike|racer|racecar|race ?car|bus|tractor|rickshaw|scooter)\b/i;
const SPEED_STATE = /\b(?:speed|velocity)\b/;
const ACCELERATOR = /['"](?:ArrowUp|KeyW|w)['"]|\baccelerat\w*|\bthrottle\b|\bgas\b/i;
export function isDrivingGame(files: Record<string, string>): boolean {
  for (const [path, rawContent] of Object.entries(files || {})) {
    if (/(^|\/)node_modules\//.test(path) || !CODE_FILE.test(path) || typeof rawContent !== 'string') continue;
    const content = withoutComments(rawContent); // a comment is not code (codeOnly.ts)
    if (/\bdriveVehicle\s*\(|\bcreateVehicleState\s*\(/.test(content)) return true;
    if (VEHICLE_WORD.test(content) && SPEED_STATE.test(content) && ACCELERATOR.test(content)) return true;
  }
  return false;
}

/** What the game's CODE says the score needs: the replay layer, and whether a vehicle is driven. */
export interface GameCodeFacts {
  progress: boolean;
  restart: boolean;
  /** Present (true) only for a driving game — see `isDrivingGame`. */
  driving?: boolean;
  /** The game offers a cockpit / first-person view, where a camera inside the vehicle is the design. */
  cockpit?: boolean;
  /** The game's own code plays sound (2026-11-19): the kit's audio or melody, Web Audio, or an <audio>. */
  sound?: boolean;
}

/** The in-sandbox shell command. PURE. */
export function gamePlaytestScript(previewUrl: string, opts: { storageState?: string | null; startLabels?: readonly string[]; rules?: readonly string[]; request?: string | null } = {}): string {
  const cfg = {
    ...gamePlaytestConfig(previewUrl, opts.storageState ?? null, opts.startLabels ?? []),
    rules: probedRules(opts.rules), ruleEvents: RULE_EVENTS,
    // 🤖 P2: the genre's scripted bot for this request (null = no bot for this family, or the bot is switched off).
    genreBot: genreBotForRequest(opts.request),
  };
  return `cat > /tmp/nbai-playtest.mjs <<'NBAI_EOF'
${gamePlaytestModule(cfg)}
NBAI_EOF
${browserScriptRunLine({ toolsDir: TOOLS_DIR, scriptPath: '/tmp/nbai-playtest.mjs', marker: PLAYTEST_RESULT_MARKER })}`;
}

/**
 * 🎮 THE RULES A PLAYTEST CAN PROVE BY PLAYING (admin 2026-11-24: "enemy add karo, jisko kill karne se score bade").
 * A rule the user named is sent as the kit's own event once the round is in play, and the kit state is read back:
 *   enemy-dies-score-up → ENEMY_DIED, then the score must rise;   no-health-game-over → PLAYER_DIED, then the round must end.
 * Run at the very end, after the Play again check, so nothing it changes touches the other measures. A game that does not
 * use the kit's state cannot be judged this way and is said to be not checkable, never "broken". PURE.
 */
export const PROBED_RULES = ['enemy-dies-score-up', 'no-health-game-over'] as const;
/** The kit's own event names (combat.ts, Health), handed to the browser script as data. */
export const RULE_EVENTS = { enemyDied: 'ENEMY_DIED', playerDied: 'PLAYER_DIED' } as const;
export function probedRules(ids: readonly string[] | null | undefined): string[] {
  const asked = new Set((ids ?? []).map(String));
  return PROBED_RULES.filter((id) => asked.has(id));          // fixed order: the round-ending probe always last
}
export interface RuleProbe { id: string; verdict: 'held' | 'not-held' | 'not-checkable'; why: string }
/** The admin/user line for the probes, or '' when none ran. PURE. */
export function ruleProbeMessage(probes: readonly RuleProbe[] | null | undefined): string {
  const list = Array.isArray(probes) ? probes : [];
  if (!list.length) return '';
  const words: Record<string, string> = { 'enemy-dies-score-up': 'killing an enemy raises the score', 'no-health-game-over': 'running out of health ends the game', 'player-can-fire': 'the player\'s gun fires' };
  return 'Rules checked while playing: ' + list.map((p) => `${words[p.id] ?? p.id} — ${p.verdict === 'held' ? 'works' : p.verdict === 'not-held' ? 'does NOT work' : 'could not be checked'} (${p.why})`).join('; ') + '.';
}

/**
 * 🤖 The genre bot for a request (P2): the registry family (P1b buildGenreSpec) → its scripted bot (P2d). null when the
 * request is not a game, the family has no bot, there is no request, or AGENTV3_GAME_GENRE_BOT=off. PURE except env.
 */
export function genreBotForRequest(request: string | null | undefined, env: NodeJS.ProcessEnv = process.env): GenreBot | null {
  if (String(env.AGENTV3_GAME_GENRE_BOT ?? '').trim().toLowerCase() === 'off') return null;
  const text = String(request ?? '').trim();
  if (!text) return null;
  try {
    const spec = buildGenreSpec(text);
    if (!spec.isGame) return null;
    return genreBotFor(spec.family);
  } catch { return null; }
}

export function gamePlaytestConfig(previewUrl: string, storageState: string | null = null, startLabels: readonly string[] = [], env: NodeJS.ProcessEnv = process.env): Record<string, unknown> {
  return {
    // ⏱️ P2 (game-maker plan, 2026-12-05): the playtest opens the game with ?nbPlaytest=1, so the kit's loop runs on its
    // virtual clock — exactly one 1/60 s logic step per rendered frame instead of the real time, clamped at 0.25 s, which
    // made a 1–4 fps software-rendered game crawl. =off keeps the plain address. A game without the kit ignores it.
    genreBotReserveMs: GENRE_BOT_RESERVE_MS,
    genreBotStepCapMs: GENRE_BOT_STEP_CAP_MS,
    base: playtestVirtualClockEnabled(env) ? withPlaytestClock(String(previewUrl ?? '').trim()) : String(previewUrl ?? '').trim(),
    // Game Engine Ultra Phase 2: a fixed Math.random seed so two playtests of the same game see the same
    // spawns and layouts. null when AGENTV3_GAME_PLAYTEST_SEED=off.
    seed: playtestSeed(env),
    marker: PLAYTEST_RESULT_MARKER,
    loadMs: LOAD_MS,
    readyMs: GAME_READY_WAIT_MS,
    // The script's OWN deadline (autopsy 61279465): it reports what it measured, and where it got to,
    // before the route's outer timeout (budget + 20 s) kills it with nothing to show.
    budgetMs: PLAYTEST_BUDGET_MS,
    // S4: how long a round is played to see the score or the level move (stops early once it does).
    progressMs: PROGRESS_PLAY_MS,
    // GAME_PROOF's pictures (see PROOF_PICTURES): where they are written in the sandbox and how big — false-y dir: none.
    proof: { ...PROOF_PICTURES },
    // The read-only geometry look (gameGeometryProbe.ts) — false when AGENTV3_GAME_GEOMETRY_PROBE=off.
    geometry: gameGeometryProbeEnabled(env),
    // The placeholder look (gamePlaceholderProbe.ts) — false when AGENTV3_GAME_PLACEHOLDER_PROBE=off.
    placeholders: gamePlaceholderProbeEnabled(env),
    // The "same picture" floor, so the script can tell when the accelerator probe saw nothing move (Q-865).
    stillBelow: STILL_BELOW,
    // How many one-second looks the second accelerator hold may take (Q-869: a 9 s countdown is a working game).
    lateLooks: LATE_LOOKS,
    // How long LEFT is held before the steering snapshot (Q-1097) — the script MEASURES over this window
    // and records the vectors; the reading itself is arithmetic the verdict does, in testable code.
    turnReadMs: TURN_READ_MS,
    // The frames a FLOW read needs before it means anything (Q-1132). Handed to the script so the sampler
    // extends its window for a loaded page instead of returning a read the verdict has to call "could not
    // tell" — the sibling Q-1038 fixed for the turn sample and this one kept.
    flowMinFrames: FLOW_MIN_FRAMES,
    noise: CONSOLE_NOISE.source,
    noiseFlags: CONSOLE_NOISE.flags,
    // The browser's own interventions (a passive-listener preventDefault it ignored): recorded apart from errors.
    intervention: BROWSER_INTERVENTION.source,
    interventionFlags: BROWSER_INTERVENTION.flags,
    // The game saying a model or item the code asked for could not be shown (BR #2535) — recorded apart, as unmet asks.
    notShown: KIT_NOT_SHOWN.source,
    notShownFlags: KIT_NOT_SHOWN.flags,
    // The start-control shape (see `startLabelRank`) — the same regexes, handed to the browser as sources.
    start: { any: START_LABEL.source, lead: START_LABEL_LEADING.source, flags: START_LABEL.flags,
      never: NEVER_PRESS.source, neverFlags: NEVER_PRESS.flags, inGame: IN_GAME_ONLY.source, inGameFlags: IN_GAME_ONLY.flags, notStart: NOT_A_START.source, notStartFlags: NOT_A_START.flags,
      known: startLabels.map((l) => String(l ?? '').trim()).filter((l) => l && l.length <= 40).slice(0, 5),
      max: MAX_START_PRESSES },
    // The controls that start the round again after a game over (2026-11-19) — the kit's English and Hindi words and
    // the usual ones a game writes. Matched against a visible button's text or aria-label.
    restartPattern: RESTART_LABEL.source,
    // NOT reduced motion: a game is supposed to move, and a game that honours the preference would read
    // as frozen. The saved session still applies, so a game behind a login is played signed in.
    pageOpts: { ...JSON.parse(newPageOptionsExpr(storageState)), reducedMotion: 'no-preference' },
    // Software WebGL, said out loud (see SANDBOX_BROWSER_ARGS): newer Chromium no longer falls back to it by itself.
    browserArgs: [...SANDBOX_BROWSER_ARGS],
  };
}

/** The ES module the runner executes — split out so a test can run it as-is in a real browser. */
export function gamePlaytestModule(cfg: Record<string, unknown>, importLine: string = playwrightImport(TOOLS_DIR)): string {
  return `${importLine}
const cfg = ${JSON.stringify(cfg)};
const say = (o) => console.log(cfg.marker + JSON.stringify(o));
// 🖼️ THE PROOF PICTURES (GAME_PROOF, external Game Maker audit 2026-11-25): small JPEGs written in the sandbox, only their
// size, path and fingerprint go to stdout. The clock below lets the late pictures stand down before the budget runs out.
const proofT0 = Date.now();
const { mkdirSync: nbMkdir, writeFileSync: nbWrite } = await import('node:fs');
const { createHash: nbHash } = await import('node:crypto');
const noise = new RegExp(cfg.noise, cfg.noiseFlags);
const intervention = new RegExp(cfg.intervention, cfg.interventionFlags);
const notShownRe = new RegExp(cfg.notShown, cfg.notShownFlags);

// Deterministic randomness (Game Engine Ultra Phase 2): Math.random becomes a seeded mulberry32, so the
// same game is played against the same spawns every run. crypto.getRandomValues is left alone.
const seedRandom = (seed) => {
  let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

// Frames are counted by DISTINCT timestamps, so a game with three requestAnimationFrame loops is not
// counted three times; a gap over 100ms is a long frame (a visible hitch).
const frameCounter = () => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__nb = { frames: 0, long: 0, last: 0 };
  window.requestAnimationFrame = (cb) => raf((t) => {
    const s = window.__nb;
    if (t !== s.last) { if (s.last && t - s.last > 100) s.long++; s.frames++; s.last = t; }
    return cb(t);
  });
};

// COUNT THE SOUNDS THE GAME PLAYS (2026-11-19 game-gap audit: "audio plays" was never checked). Every Web Audio
// source the page starts is counted; an <audio> element's play() too. Counting only — nothing is changed or muted.
const soundCounter = () => {
  window.__nbSounds = 0;
  for (const name of ['AudioContext', 'webkitAudioContext']) {
    const C = window[name];
    if (!C || !C.prototype) continue;
    for (const m of ['createBufferSource', 'createOscillator']) {
      const make = C.prototype[m];
      if (typeof make !== 'function') continue;
      C.prototype[m] = function (...args) {
        const node = make.apply(this, args);
        const start = node.start;
        node.start = function (...a) { window.__nbSounds++; return start.apply(this, a); };
        return node;
      };
    }
  }
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) { if (this instanceof HTMLAudioElement) window.__nbSounds++; return play.apply(this, a); };
};

// READ THE SCENE ITSELF, NOT ONLY ITS PIXELS (Q-869). three.js announces every WebGLRenderer to
// window.__THREE_DEVTOOLS__ at the end of its constructor; wrapping that renderer's render() hands us the scene and the
// camera it draws with. Positions are STATE — a loaded machine that draws few frames moves them less, never the wrong
// way — so where a three.js game is found, the camera and steering verdicts read them first and pixels second.
// The placeholder look's own read-only hook (gamePlaceholderProbe.ts), added after sceneHook on the same hub.
const placeholderHook = ${PLACEHOLDER_PAGE_HOOK};
const sceneHook = () => {
  const hub = new EventTarget();
  const seen = { scene: null, camera: null };
  hub.addEventListener('observe', (e) => {
    const o = e && e.detail;
    if (!o || o.isScene || typeof o.render !== 'function') return;
    const render = o.render;
    o.render = function (scene, camera) {
      if (scene && scene.isScene && camera && camera.isCamera) { seen.scene = scene; seen.camera = camera; }
      // THE FAR VIEW (GAME_PROOF): while window.__nbPull is set, the camera is drawn from further back and higher up, for
      // this draw only — its world matrix is restored straight after, so the game's own camera never moves. A full-screen
      // pass draws with an orthographic camera and a mesh, never a perspective camera and a scene, so it is left alone.
      const pull = window.__nbPull;
      if (pull && scene && scene.isScene && camera && camera.isPerspectiveCamera && camera.matrixWorld) {
        const saved = camera.matrixWorld.clone();
        const auto = camera.matrixWorldAutoUpdate;
        const e = camera.matrixWorld.elements;
        const len = Math.hypot(e[8], e[9], e[10]) || 1;
        e[12] += (e[8] / len) * pull; e[13] += (e[9] / len) * pull + pull * 0.5; e[14] += (e[10] / len) * pull;
        camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
        camera.matrixWorldAutoUpdate = false;
        try { return render.apply(this, arguments); } finally {
          camera.matrixWorld.copy(saved);
          camera.matrixWorldInverse.copy(saved).invert();
          camera.matrixWorldAutoUpdate = auto;
        }
      }
      return render.apply(this, arguments);
    };
  });
  try { Object.defineProperty(window, '__THREE_DEVTOOLS__', { value: hub, configurable: true, writable: true }); } catch (e) { /* the page owns it */ }
  // Every object's horizontal world position, whether it holds a mesh, and whether it rides on the camera.
  window.__nbSnap = () => {
    const sc = seen.scene, cam = seen.camera;
    if (!sc || !cam || !cam.matrixWorld) return null;
    const objs = [];
    const walk = (o, depth, underCam) => {
      if (objs.length > 3000) return false;
      const isCam = o === cam;
      let mesh = !!(o.isMesh || o.isInstancedMesh || o.isSkinnedMesh);
      for (const k of (o.children || [])) { if (walk(k, depth + 1, underCam || isCam)) mesh = true; }
      if (o !== sc && !isCam && o.matrixWorld) { const m = o.matrixWorld.elements; objs.push([o.uuid, m[12], m[14], depth, mesh ? 1 : 0, (underCam || isCam) ? 1 : 0]); }
      return mesh;
    };
    walk(sc, 0, false);
    const c = cam.matrixWorld.elements;
    return { t: performance.now(), cam: [c[12], c[14]], camDir: [-c[8], -c[10]], objs };
  };
  // IS THE CAMERA INSIDE THE VEHICLE IT FOLLOWS (autopsy 61279465: a chase camera sat inside a 20 m train)?
  // Tested per mesh in that mesh's OWN space, with the game's own three.js objects, so a rotated train is not
  // mistaken for its world-aligned box. Returns the enclosing mesh's size in metres, or null.
  window.__nbCamInside = (id) => {
    const sc = seen.scene, cam = seen.camera;
    if (!sc || !cam || !id || typeof sc.getObjectByProperty !== 'function') return null;
    const v = sc.getObjectByProperty('uuid', id);
    if (!v) return null;
    for (let p = cam; p; p = p.parent) if (p === v) return null; // a camera mounted ON the vehicle is a cockpit view
    const eye = cam.getWorldPosition(cam.position.clone());
    let found = null;
    v.traverse((o) => {
      if (found || !o.isMesh || o.isInstancedMesh || !o.visible || !o.geometry) return;
      if (!o.geometry.boundingBox && o.geometry.computeBoundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      if (!b || !o.matrixWorld) return;
      const local = eye.clone().applyMatrix4(o.matrixWorld.clone().invert());
      if (b.containsPoint(local)) {
        const s = o.getWorldScale(o.position.clone());
        found = [(b.max.x - b.min.x) * s.x, (b.max.y - b.min.y) * s.y, (b.max.z - b.min.z) * s.z].map((n) => Math.round(n * 10) / 10);
      }
    });
    return found;
  };
};

async function snapScene(page) {
  return page.evaluate(() => (window.__nbSnap ? window.__nbSnap() : null)).catch(() => null);
}

// Per object, how far it moved between two snapshots, and how fast.
function sceneMoves(a, b) {
  if (!a || !b) return null;
  const before = new Map(a.objs.map((o) => [o[0], o]));
  const dt = Math.max(1, b.t - a.t) / 1000;
  const out = new Map();
  for (const o of b.objs) {
    const p = before.get(o[0]);
    if (p) out.set(o[0], { dx: o[1] - p[1], dz: o[2] - p[2], speed: Math.hypot(o[1] - p[1], o[2] - p[2]) / dt, depth: o[3], mesh: o[4], cam: o[5], x: o[1], z: o[2] });
  }
  return out;
}

// The vehicle: the mesh-holding object the accelerator sped up the most over its idle speed (so a traffic car that
// moves anyway does not win), the outermost of the ones that moved together. null when nothing clearly did.
function pickVehicle(idle, gas) {
  if (!gas) return null;
  let best = 0;
  const score = new Map();
  for (const [id, m] of gas) {
    if (!m.mesh || m.cam) continue;
    const s = m.speed - ((idle && idle.get(id)) ? idle.get(id).speed : 0);
    score.set(id, s);
    if (s > best) best = s;
  }
  if (best < 0.5) return null;
  let pick = null;
  for (const [id, s] of score) {
    if (s < best * 0.9) continue;
    const m = gas.get(id);
    if (!pick || m.depth < gas.get(pick).depth) pick = id;
  }
  return pick;
}

async function surface(page) {
  return page.evaluate(() => {
    let best = null;
    for (const c of document.querySelectorAll('canvas')) {
      const b = c.getBoundingClientRect();
      const s = getComputedStyle(c);
      if (s.display === 'none' || s.visibility === 'hidden' || b.width < 120 || b.height < 80) continue;
      const area = Math.min(b.width, innerWidth) * Math.min(b.height, innerHeight);
      if (!best || area > best.area) best = { x: Math.max(0, b.left), y: Math.max(0, b.top), w: Math.min(b.width, innerWidth - Math.max(0, b.left)), h: Math.min(b.height, innerHeight - Math.max(0, b.top)), area };
    }
    return best;
  });
}

// 🧮 PICTURE WORK NEVER RUNS ON THE GAME'S PAGE (Kadam 1, measured 2026-11-26 on a 6 fps page: 7 compares took 40.9 s of
// the 63 s keyboard stage, so the playtest ran out of time on every heavy game — BR2539, BR2540, BR2542, BR2545, "the
// game was never played"). Decoding two 1280x720 PNGs inside the game's page waits behind every frame the game draws; a
// slow game starved the very check that measures it. Every decode, compare and resize runs on a blank page of its own in
// the same browser context ("the bench"), so its speed no longer depends on the game's. One bench per context.
const benches = new WeakMap();
async function bench(page) {
  const ctx = page.context();
  let b = benches.get(ctx);
  if (!b || b.isClosed()) { b = await ctx.newPage(); benches.set(ctx, b); }
  return b;
}

// One proof picture from a screenshot already taken (PNG, base64): scaled to cfg.proof.width, written as a JPEG in the
// sandbox, and described by its size, path, a content id and how it looks. The PNG is kept only in memory, for the
// near/far and start/moved comparisons. Never throws: a picture that could not be kept says why.
async function proofPicture(page, png, view) {
  if (!cfg.proof || !cfg.proof.dir || !png) return null;
  try {
    const small = await (await bench(page)).evaluate(async ([b64, W, q]) => {
      const blob = await (await fetch('data:image/png;base64,' + b64)).blob();
      const bmp = await createImageBitmap(blob);
      const H = Math.max(1, Math.round((W * bmp.height) / Math.max(1, bmp.width)));
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      c.getContext('2d').drawImage(bmp, 0, 0, W, H);
      return { url: c.toDataURL('image/jpeg', q), w: W, h: H };
    }, [png, cfg.proof.width, cfg.proof.quality]);
    const buf = Buffer.from(String(small.url).split(',')[1] || '', 'base64');
    const id = nbHash('sha256').update(buf).digest('hex').slice(0, 12);
    const path = cfg.proof.dir + '/' + view + '-' + id + '.jpg';
    nbMkdir(cfg.proof.dir, { recursive: true });
    nbWrite(path, buf);
    const lk = await looks(page, png);
    return { view, id, w: small.w, h: small.h, bytes: buf.length, path, colors: lk ? lk.colors : null, edges: lk ? lk.edges : null, png };
  } catch (e) { return { view, error: String(e && e.message || e).slice(0, 100) }; }
}
// The picture's description for stdout — never the image itself.
function proofEntry(p) {
  if (!p) return null;
  const { png, ...rest } = p;
  return rest;
}

async function shot(page, box) {
  const buf = await page.screenshot({ clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
  return buf.toString('base64');
}

// Decode both screenshots IN THE BROWSER and compare them at 48×27. Returns the mean change (0–100), the second
// image's spread of brightness (a single flat colour has none) and its mean brightness (0–255) — recorded so a
// picture too dark to play can be measured, not argued about (Q-980, found beside Q-913).
async function compare(page, a, b) {
  return (await bench(page)).evaluate(async ([a, b]) => {
    const px = async (b64) => {
      const blob = await (await fetch('data:image/png;base64,' + b64)).blob();
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas'); c.width = 48; c.height = 27;
      const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, 48, 27);
      return g.getImageData(0, 0, 48, 27).data;
    };
    const [p, q] = await Promise.all([px(a), px(b)]);
    let diff = 0, sum = 0, sum2 = 0, n = 0;
    for (let i = 0; i < p.length; i += 4) {
      diff += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]);
      const l = 0.299 * q[i] + 0.587 * q[i + 1] + 0.114 * q[i + 2];
      sum += l; sum2 += l * l; n++;
    }
    const mean = sum / n;
    return { change: (diff / (n * 3 * 255)) * 100, spread: Math.sqrt(Math.max(0, sum2 / n - mean * mean)), brightness: mean };
  }, [a, b]);
}

// S4 (admin 2026-11-24): HOW THE PICTURE LOOKS — decoded at 96x54: how many distinct colours (4 bits a channel) and how
// much of it is an edge (neighbours whose brightness differs by more than 24). A flat or grey box has few of both.
async function looks(page, b) {
  return (await bench(page)).evaluate(async (b64) => {
    const blob = await (await fetch('data:image/png;base64,' + b64)).blob();
    const bmp = await createImageBitmap(blob);
    const W = 96, H = 54;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    const seen = new Set(); let edges = 0, pairs = 0;
    const lum = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      seen.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
      if (x + 1 < W) { pairs++; if (Math.abs(lum(i) - lum(i + 4)) > 24) edges++; }
      if (y + 1 < H) { pairs++; if (Math.abs(lum(i) - lum(i + W * 4)) > 24) edges++; }
    }
    return { colors: seen.size, edges: Math.round((edges / Math.max(1, pairs)) * 1000) / 1000 };
  }, b).catch(() => null);
}

// S4: HOW FAST THE CONTROLS FEEL — the milliseconds from pressing RIGHT to the first scene object that was still at idle
// moving. Read from the kit's scene hook (three.js scenes only); null where there is no scene to read, -1 when nothing
// that was still moved within 600 ms (the controls probe already judges a game that does not respond at all).
async function feel(page) {
  const a = await snapScene(page);
  if (!a || !a.objs || !a.objs.length) return null;
  await page.waitForTimeout(150);
  const b = await snapScene(page);
  const idleMoved = new Set();
  const im = sceneMoves(a, b);
  if (im) for (const [id, v] of im) if (Math.hypot(v.dx, v.dz) > 0.02) idleMoved.add(id);
  const t0 = Date.now();
  let ms = -1;
  await page.keyboard.down('ArrowRight');
  try {
    while (Date.now() - t0 < 600) {
      const m = sceneMoves(b, await snapScene(page));
      if (m && [...m].some(([id, v]) => !idleMoved.has(id) && Math.hypot(v.dx, v.dz) > 0.02)) { ms = Date.now() - t0; break; }
      await page.waitForTimeout(16);
    }
  } finally { await page.keyboard.up('ArrowRight').catch(() => {}); }
  await page.waitForTimeout(300);
  return ms;
}

// S4: DOES THE GAME PROGRESS? A round is played for up to cfg.progressMs (the keys a player uses most, a tap on the game),
// reading the kit's own state (window.__nbKit score, window.__nbRules score and level) every 1.5 s; it stops as soon as
// the score or the level has moved. null when the game reports no state to read.
async function progress(page, box, ms) {
  const read = () => page.evaluate(() => {
    const k = window.__nbKit, r = window.__nbRules;
    const score = k && k.score ? Number(k.score()) : r ? Number(r.score) : NaN;
    const level = r && typeof r.level === 'number' ? r.level : NaN;
    return { score: Number.isFinite(score) ? score : null, level: Number.isFinite(level) ? level : null };
  }).catch(() => null);
  const start = await read();
  if (!start || (start.score === null && start.level === null)) return null;
  const t0 = Date.now();
  let end = start, k = 0;
  const moved = (x) => x && ((x.score !== null && start.score !== null && x.score > start.score) || (x.level !== null && start.level !== null && x.level > start.level));
  while (Date.now() - t0 < ms) {
    const key = ['ArrowRight', 'ArrowUp', 'Space', 'ArrowLeft', 'KeyD', 'KeyW'][k++ % 6];
    await page.keyboard.down(key);
    if (box) await page.mouse.click(box.x + box.w / 2, box.y + box.h / 2).catch(() => {});
    await page.waitForTimeout(700);
    await page.keyboard.up(key);
    await page.keyboard.press('Space').catch(() => {});
    await page.waitForTimeout(800);
    end = (await read()) || end;
    if (moved(end)) break;
  }
  return { start, end, ms: Date.now() - t0, advanced: !!moved(end) };
}

// WHICH WAY THE WORLD MOVES (Q-861) — read from CONSECUTIVE frames, inside the page, right after the game drew.
// Two screenshots are too far apart: a road's lane marks repeat, and a car that travels more than half a mark
// between them reads as moving BACKWARDS (aliasing). So the frames are taken in the page's own animation frames —
// our callback runs after the game's in the same frame, while even a WebGL canvas still holds what it just drew —
// and each consecutive pair is matched at 160×90 for the shift (sub-pixel) that best maps one onto the next. 'y'
// reads the lower part (the road under a forward camera), 'x' the horizon band (where a turn pans the world). A
// pair that is faster than the search (an edge of it) or barely changed says nothing; the total, and how many
// pairs agreed on the sign, go to the score, which judges only when they are firm. It stops at 14 DRAWN frames, not at
// a fixed time: a page a loaded machine draws slowly is given up to \`ms\` to draw them (Q-869).
//
// 🔴 AND \`ms\` ALONE WAS STILL A WALL CLOCK — Q-1132, and it is Q-1038's class in the sibling that hunt
// missed. Q-1038 fixed the TURN sample to wait for DRAWN FRAMES because a starved page read null; this
// sampler kept its 3 s window, so a machine running the whole 2717-file suite beside it drew too few
// frames, fewer than 3 voting pairs were collected, and firmFlow answered 0 — "could not tell". The
// verdict stayed honest (never the wrong direction), which is why it took a red CI run to notice: the
// test asks for a definite reading the probe could not promise. Measured on this container, the
// chase-front case read 0 inside the full suite and -1 on its own.
//
// So the window EXTENDS while the minimum is unmet, up to a hard ceiling a dead canvas still ends on,
// and the read now reports how many frames it actually saw so a caller can tell starvation from
// disagreement (flowStarved below — the same shape as probeStarved for the scene read).
async function sampleFlow(page, axis, ms, minFrames) {
  return page.evaluate(async ([axis, ms, minFrames]) => {
    let c = null, area = 0;
    for (const el of document.querySelectorAll('canvas')) {
      const b = el.getBoundingClientRect();
      if (b.width >= 120 && b.height >= 80 && b.width * b.height > area) { area = b.width * b.height; c = el; }
    }
    if (!c) return null;
    // The road's lane marks repeat, so its search stays narrow; the horizon's hills and buildings do not, and a turn on
    // a slow software renderer (≈20 fps) pans it several pixels a frame, so its search is wider.
    const W = 160, H = 90, R = axis === 'y' ? 4 : 8;
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const g = off.getContext('2d', { willReadFrequently: true });
    const frames = [];
    const end = performance.now() + ms;
    // The hard ceiling. A canvas that never draws again must still end the probe, so the extension is
    // bounded rather than open: three times the window, and not one frame past what the verdict needs.
    const hardEnd = performance.now() + ms * 3;
    let last = -1;
    while (frames.length < 14 && performance.now() < hardEnd
      && (performance.now() < end || frames.length < minFrames)) {
      await new Promise((r) => requestAnimationFrame(r));
      try { g.clearRect(0, 0, W, H); g.drawImage(c, 0, 0, W, H); } catch (e) { return null; }
      const d = g.getImageData(0, 0, W, H).data;
      const l = new Float32Array(W * H);
      let sig = 0;
      for (let i = 0, j = 0; i < d.length; i += 4, j++) { l[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; sig += l[j] * ((j % 13) + 1); }
      if (sig === last) continue; // the game did not draw a new frame
      last = sig;
      frames.push(l);
    }
    // Perspective makes the near road move faster than the far road, so 'y' is read in three strips and each votes
    // on its own; a turn pans the whole horizon band alike, so 'x' is one strip.
    const strips = axis === 'y'
      ? [[0.55, 0.68], [0.68, 0.81], [0.81, 1]].map(([a, b]) => [Math.floor(H * a), Math.min(H - R, Math.floor(H * b))])
      : [[Math.floor(H * 0.1), Math.floor(H * 0.6)]];
    const cost = (p, q, d, y0, y1) => {
      let sum = 0, n = 0;
      for (let y = y0; y < y1; y++) {
        const yy = axis === 'y' ? y + d : y;
        if (yy < 0 || yy >= H) continue;
        for (let x = R; x < W - R; x++) { sum += Math.abs(p[y * W + x] - q[yy * W + (axis === 'y' ? x : x + d)]); n++; }
      }
      return n ? sum / n : 0;
    };
    // One vote per frame PAIR (its readable strips summed), never per strip. A strip that hit the edge of the search
    // moved faster than this can read — and a repeating texture read past half its period ALIASES, which is exactly
    // how a correct road can read as backwards — so it is left out and counted (\`edge\`); the slower, farther strips
    // of the same pair still vote. When most strip reads are too fast, the score voids the whole read.
    let total = 0, pos = 0, neg = 0, pairs = 0, edge = 0, read = 0;
    for (let i = 1; i < frames.length; i++) {
      let sum = 0, voted = false, readable = false, up = false, down = false;
      for (const [y0, y1] of strips) {
        const cs = [];
        for (let d = -R; d <= R; d++) cs.push(cost(frames[i - 1], frames[i], d, y0, y1));
        const still = cs[R];
        if (still < 0.5) continue;
        let b = 0;
        for (let k = 1; k < cs.length; k++) if (cs[k] < cs[b]) b = k;
        if (b === 0 || b === cs.length - 1) { edge++; continue; }
        read++;
        readable = true;
        if ((still - cs[b]) / still < 0.1) continue;
        const den = cs[b - 1] - 2 * cs[b] + cs[b + 1];
        const shift = (b - R) + (den > 0 ? (cs[b - 1] - cs[b + 1]) / (2 * den) : 0);
        sum += shift;
        voted = true;
        if (shift > 0.25) down = true; else if (shift < -0.25) up = true;
      }
      if (!readable) continue;
      pairs++;
      // Real motion moves every strip the same way (perspective changes how far, never which way); strips of one pair
      // that disagree mean one of them aliased, so that pair abstains rather than vote.
      if (!voted || (up && down)) continue;
      total += sum;
      if (sum > 0.25) pos++; else if (sum < -0.25) neg++;
    }
    return { total: Math.round(total * 10) / 10, pos, neg, pairs, edge, read, frames: frames.length };
  }, [axis, ms, minFrames]);
}

// The controls that look like they start the game, best first — the in-browser half of startLabelRank
// (gamePlaytest.ts): the same regexes, the same ranks. Each is marked data-nb-start="<n>" so it can be
// pressed by Playwright, which waits for it the way a finger would.
async function startCandidates(page) {
  return page.evaluate((st) => {
    const any = new RegExp(st.any, st.flags), lead = new RegExp(st.lead, st.flags);
    const never = new RegExp(st.never, st.neverFlags), notStart = new RegExp(st.notStart, st.notStartFlags), inGame = new RegExp(st.inGame, st.inGameFlags);
    const known = new Set((st.known || []).map((k) => String(k).toLowerCase()));
    const found = [];
    let order = 0;
    for (const el of document.querySelectorAll('[data-nb-start]')) el.removeAttribute('data-nb-start');
    // A START CONTROL WITHOUT A CONTROL'S TAG (the click explorer's lesson, autopsy f496c75b, missed here until the
    // verification of build 46e2d74b's fix): a hand-written game's "Start Race" is as often a <div onClick> as a
    // <button>. An element counts when it carries an inline onclick or React holds a press handler in its props —
    // never the page's own roots, never inside or around a real control, and only the innermost of nested ones.
    const CONTROL = 'button, [role=button], a, input[type=button], input[type=submit]';
    const reactPress = (el) => {
      for (const k of Object.keys(el)) {
        if (k.indexOf('__reactProps$') !== 0) continue;
        const p = el[k];
        return !!(p && (p.onClick || p.onPointerDown || p.onPointerUp || p.onMouseDown || p.onMouseUp || p.onTouchStart || p.onTouchEnd));
      }
      return false;
    };
    const roots = new Set([document.documentElement, document.body, document.querySelector('#root, #app, #__next')]);
    const extra = [];
    const all = document.body ? document.body.getElementsByTagName('*') : [];
    for (let n = 0; n < all.length && n < 4000; n++) {
      const el = all[n];
      if (roots.has(el) || el.closest(CONTROL) || el.querySelector(CONTROL)) continue;
      if (el.hasAttribute('onclick') || reactPress(el)) extra.push(el);
    }
    const nodes = Array.from(document.querySelectorAll(CONTROL)).concat(extra.filter((el) => !extra.some((o) => o !== el && el.contains(o))));
    for (const el of nodes) {
      const b = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (b.width <= 0 || b.height <= 0 || s.visibility === 'hidden' || s.display === 'none' || el.disabled) continue;
      // A link that leaves the app ("Play on Android", a store page, a new tab) is never the start — the same
      // rule the click explorer applies before it presses a link.
      if (el.tagName === 'A') {
        const href = el.getAttribute('href') || '';
        if (el.target === '_blank' || /^(mailto|tel|sms|javascript):/i.test(href)) continue;
        try { if (href && new URL(href, location.href).origin !== location.origin) continue; } catch { continue; }
      }
      const t = String(el.getAttribute('aria-label') || el.innerText || el.value || '').trim().replace(/\\s+/g, ' ');
      if (!t || t.length > 40 || t.split(' ').length > 6) continue;
      const rank = never.test(t) || inGame.test(t) ? 0 : known.has(t.toLowerCase()) ? 3 : notStart.test(t) ? 0 : lead.test(t) ? 2 : any.test(t) ? 1 : 0;
      if (rank > 0) found.push({ rank, order: order++, t, el });
    }
    found.sort((a, b) => b.rank - a.rank || a.order - b.order);
    return found.slice(0, st.max).map((c, n) => { c.el.setAttribute('data-nb-start', String(n)); return c.t; });
  }, cfg.start);
}

// A start button that pulses for ever never "stops moving", and Playwright will not click a moving
// element (autopsy 0bb437b4 — the explorer met the same "Start Race"). The same element is then clicked
// by dispatch, exactly as the click explorer does; any other refusal is left as a refusal.
async function pressMarked(page, n) {
  const sel = '[data-nb-start="' + n + '"]';
  try { await page.click(sel, { timeout: 3000 }); }
  catch (e) { if (/not stable/i.test(String(e && e.message || e))) await page.dispatchEvent(sel, 'click').catch(() => {}); }
  await page.waitForTimeout(500);
}

async function pressStart(page) {
  const labels = await startCandidates(page);
  if (!labels.length) return null;
  await pressMarked(page, 0);
  return labels[0];
}

// THE LADDER, used only when no game surface is on screen: give the first press a moment more, then press
// the best start candidate NOT yet pressed, one at a time, until a canvas appears — at most cfg.start.max
// distinct controls in all, counting the one already pressed. The candidates are read again before each
// press, so a title screen that leads to a second screen ("Select car" → "Race!") is followed, and a
// control is never pressed twice. Returns the label that revealed the surface, or null.
async function startUntilSurface(page, already) {
  const tried = new Set(already ? [already] : []);
  while (tried.size < cfg.start.max) {
    await page.waitForTimeout(400);
    if (await surface(page)) return null;
    const labels = await startCandidates(page);
    const n = labels.findIndex((t) => !tried.has(t));
    if (n < 0) return null;
    tried.add(labels[n]);
    await pressMarked(page, n);
    if (await surface(page)) return labels[n];
  }
  return null;
}

// WAIT FOR THE GAME TO SHOW ITSELF (GAME_READY_WAIT_MS): poll for a canvas or a start control, returning how long it took
// the moment either is on screen, or -1 when neither came within cfg.readyMs.
async function waitForGame(page) {
  const t0 = Date.now();
  const limit = Math.max(0, Number(cfg.readyMs) || 0);
  for (;;) {
    if (await surface(page).catch(() => null)) return Date.now() - t0;
    if ((await startCandidates(page).catch(() => [])).length) return Date.now() - t0;
    if (Date.now() - t0 >= limit) return -1;
    await page.waitForTimeout(300);
  }
}
// What the screen said when no game appeared — a loading line and an error screen read differently. '' when it showed no text.
async function screenText(page) {
  return page.evaluate(() => String((document.body && document.body.innerText) || '').replace(/\\s+/g, ' ').trim().slice(0, 140)).catch(() => '');
}

const errors = [];
// The stack beside each error (Q-2301): the server reads the app's own frame out of it, so the repair is told
// WHERE the throw is. '' when there is none (a console line carries no stack).
const errorStacks = [];
const interventions = [];
// What the game itself said it could not show (a held item or a character that is not a saved model, a custom car that
// could not be used) — BR #2535: the hand stayed empty and only a hint said so. A warning is recorded here alone; an
// error is recorded here AND as an error, as before.
const notShown = [];
function watch(page) {
  page.on('pageerror', (e) => { errors.push(String(e && e.message || e).slice(0, 160)); errorStacks.push(String(e && e.stack || '').slice(0, 1200)); });
  page.on('console', (m) => {
    if ((m.type() === 'warning' || m.type() === 'error') && notShownRe.test(m.text())) {
      if (notShown.length < 5 && !notShown.includes(m.text().slice(0, 200))) notShown.push(m.text().slice(0, 200));
      if (m.type() === 'warning') return;
    }
    if (m.type() !== 'error' || noise.test(m.text())) return;
    // A browser intervention is the BROWSER declining one call (it ignored a preventDefault) — the game did not crash.
    if (intervention.test(m.text())) { if (interventions.length < 5) interventions.push(m.text().slice(0, 160)); return; }
    errors.push(m.text().slice(0, 160)); errorStacks.push('');
  });
}

// THE FIRE PROBE (build reports #2526–#2530): one probe result for a game that made a gun, or null when it made none.
async function fireProbe(page) {
  const fire = await page.evaluate(() => ({ guns: window.__nbWeapons || 0, kit: !!(window.__nbKit && window.__nbKit.attacks), status: window.__nbKit ? window.__nbKit.status() : null })).catch(() => null);
  if (!fire || !(fire.guns > 0)) return null;
  if (!fire.kit) return { id: 'player-can-fire', verdict: 'not-checkable', why: 'the game does not use the kit shell' };
  if (fire.status !== 'playing') return { id: 'player-can-fire', verdict: 'not-checkable', why: 'the round was not in play (status ' + fire.status + ')' };
  const a0 = await page.evaluate(() => window.__nbKit.attacks()).catch(() => null);
  for (const k of ['KeyF', 'KeyJ', 'KeyF']) { await page.keyboard.down(k).catch(() => {}); await page.waitForTimeout(220); await page.keyboard.up(k).catch(() => {}); await page.waitForTimeout(180); }
  const vp = page.viewportSize() || { width: 800, height: 600 };
  await page.mouse.click(vp.width / 2, vp.height / 2, { delay: 200 }).catch(() => {});
  await page.waitForTimeout(400);
  const a1 = await page.evaluate(() => window.__nbKit.attacks()).catch(() => null);
  const shots = a0 && a1 ? a1.fired - a0.fired : 0;
  const swings = a0 && a1 ? a1.swung - a0.swung : 0;
  return { id: 'player-can-fire', verdict: shots > 0 ? 'held' : 'not-held',
    why: shots > 0 ? shots + ' shot(s) from F, J and a click' : 'F, J and a click fired no shot' + (swings > 0 ? ' (' + swings + ' melee swing(s) instead)' : '') + ' though the game has ' + fire.guns + ' gun(s)' };
}
// FIRE_PROBE_END
async function hold(page, keys, ms) {
  for (const k of keys) await page.keyboard.down(k).catch(() => {});
  await page.waitForTimeout(ms);
  for (const k of keys) await page.keyboard.up(k).catch(() => {});
}

// A FRAME-DRIVEN SIMULATION IS SAMPLED IN FRAMES, NOT MILLISECONDS (Q-1038 — Q-869's class again).
//
// Q-869 removed this dependence from the PIXEL verdicts: a page a loaded machine stops drawing shows the
// same picture whatever the car does, so those looks record how many frames were drawn. The STEERING
// probe below kept measuring in wall-clock: it held a key for a fixed interval and read the turn from the
// vehicle's velocity before and after. The fixture turns 0.03 rad PER FRAME, so a page starved of frames
// moves it too little to clear the 0.2 speed floor, the turn is never computed, and the verdict is a
// silent null. No false claim — and a flake that gated two PRs, because a null is indistinguishable from
// "this game does not steer".
async function drawn(page) {
  return await page.evaluate(() => (window.__nb && window.__nb.frames) || 0).catch(() => 0);
}

/**
 * Run an interval of EXACTLY the length it always was, and report how many frames the page drew in it.
 *
 * 🔴 WHY THIS ONLY MEASURES, AND DOES NOT WAIT LONGER — measured, not reasoned. The first version of this
 * fix held the key until twelve frames had been drawn (what Q-1038's row prescribed). On a loaded machine
 * that stretched a 550 ms accelerator hold to as much as 2500 ms, and the car does not politely wait: it
 * drives four times further, into a wall, off the road, or past the turn the next sample was going to
 * read. Under three CPU hogs aRacingGameIsStartedAndDriven went from 7/7 passing on main to 1 and then
 * 3 failures on that branch. Gathering more frames CHANGED WHAT THERE WAS TO MEASURE.
 *
 * 🧬 So this follows what Q-869 actually did, rather than what it looked like it did. Q-869 did not make
 * the pixel looks longer; it RECORDED how many frames the page drew during them and refused to believe a
 * verdict taken while the page was not drawing. Same here: the interval is untouched, the frames are
 * counted, and a reading taken across too few of them is reported as starved instead of returned as a
 * null that reads exactly like the real finding "this game does not steer".
 */
/**
 * 🔒 AND THE COUNTER IS READ OUTSIDE THE WINDOW, NOT INSIDE IT. An earlier version wrapped the interval
 * in two page.evaluate round-trips, which put one of them BETWEEN the first screenshot and the wait — so
 * the measured window was no longer the window it used to be. On an idle machine that is noise; under
 * full-suite contention a round-trip is not. The sequence between the two shots is now byte-for-byte
 * what it always was, and the frame count is taken from before the first shot to after the last.
 */
function framesBetween(before, after, ms) {
  return { frames: Math.max(0, after - before), ms };
}

const browser = await chromium.launch({ args: cfg.browserArgs });
const out = { ok: true, stage: 'loading the game' };
// 🕒 WHERE THE TIME WENT, PER STAGE (failedbr BR2514–BR2519: six games in a row "ran out of time while starting the game"
// and the report could not say whether the page took 50 s to load or a press hung — so the class had no root cause).
// Each stage's seconds are kept, the unfinished one marked, and said with the out-of-time line.
const startedAt = Date.now();
let stageAt = startedAt;
out.timings = {};
const enter = (name) => { const now = Date.now(); out.timings[out.stage] = Math.round((now - stageAt) / 100) / 10; out.stage = name; stageAt = now; };
const spent = () => { const t = { ...out.timings, [out.stage]: Math.round((Date.now() - stageAt) / 100) / 10 }; return Object.entries(t).map(([k, v]) => k + ' ' + v + ' s' + (k === out.stage ? ' (unfinished)' : '')).join(' · '); };
// THE SCRIPT ENDS ITSELF IN TIME (autopsy 61279465: a heavy 3D train scene ran past the route's 80 s
// timeout, which killed the browser and left only "timed out" — no stage, no frame rate, nothing to fix).
// At its own budget it says which stage it reached and how fast the page was drawing, then exits.
const watchdog = setTimeout(async () => {
  let fps = null;
  try { fps = out.fps ?? null; } catch (e) { /* nothing measured yet */ }
  // 🔴 WHAT WAS ALREADY MEASURED IS KEPT (failedbr #2485, Q-3230). The game had been started and played with the keyboard,
  // its speed and camera read — and the clock ran out in a LATER stage (the score/sound probe, or the phone). This line
  // threw all of it away and reported "the game was never played". Once the keyboard stage is done (out.playedKeyboard),
  // everything measured is sent with what did not finish; only a run that never got that far is "not run".
  if (out.playedKeyboard) {
    say({ ...out, ok: true, partial: true, unfinished: out.stage, phoneChecked: out.phoneChecked === true });
    process.exit(0);
  }
  say({ ok: false, partial: true, webgl: out.webgl, stage: out.stage, fps, started: out.started ?? null, geometry: out.geometry ?? null,
    timings: out.timings, error: 'the playtest ran out of time while ' + out.stage + (fps != null ? ' (the page drew ' + fps + ' frames per second)' : '') + ' — time spent: ' + spent() });
  process.exit(0);
}, Math.max(10000, Number(cfg.budgetMs) || 60000));
${GENRE_BOT_SCRIPT}
try {
  // ── DESKTOP: keyboard + mouse ─────────────────────────────────────────────────────────────────────
  const ctx = await browser.newContext({ ...cfg.pageOpts, viewport: { width: 1280, height: 720 } });
  // No pointer lock under automation (Q-3380): the shared stub, before any app code runs (sandboxBrowserScript.ts).
  ${noPointerLockInstall('ctx')}
  await ctx.addInitScript(frameCounter);
  await ctx.addInitScript(soundCounter);
  await ctx.addInitScript(sceneHook);
  if (cfg.placeholders) await ctx.addInitScript(placeholderHook);
  if (cfg.seed != null) await ctx.addInitScript(seedRandom, cfg.seed);
  const page = await ctx.newPage();
  watch(page);
  await page.goto(cfg.base, { waitUntil: 'load', timeout: cfg.loadMs });
  await page.waitForTimeout(1500);
  // CAN THIS BROWSER DRAW 3D AT ALL? (2026-11-19, builds 2439–2471: every 3D game scored "Controls 0", 0 fps, no
  // canvas, while the game itself showed "Error creating WebGL context"). Recorded so the verdict can tell OUR
  // checker's missing WebGL from a game that ignores its controls.
  out.webgl = await page.evaluate(() => {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return false;
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || 'webgl');
    } catch (e) { return false; }
  }).catch(() => null);
  enter('starting the game');
  out.readyWaitMs = await waitForGame(page);
  out.started = await pressStart(page);
  let box = await surface(page);
  if (!box) {
    const revealed = await startUntilSurface(page, out.started);
    if (revealed) out.started = revealed;
    box = await surface(page);
  }
  if (!box) {
    // Say how long it waited and what the screen showed, so a game still loading and a broken one read differently.
    const shown = await screenText(page);
    const waited = out.readyWaitMs < 0 ? ', after waiting ' + Math.round((Number(cfg.readyMs) || 0) / 1000) + ' s for one to appear' : '';
    const said = shown ? ' — the screen read: "' + shown + '"' : ' — the screen showed no text';
    say({ ok: false, webgl: out.webgl, errors: errors.slice(0, 5), readyWaitMs: out.readyWaitMs, screen: shown,
      error: (out.started ? 'no game surface (canvas) appeared after pressing "' + out.started + '"' : 'no game surface (canvas) on the page, and no control that starts a game' + waited) + said });
    throw null;
  }
  // The tap that starts many games, focuses the canvas for the keyboard, and counts as the user gesture.
  await page.mouse.click(box.x + box.w / 2, box.y + box.h / 2);
  await page.waitForTimeout(400);
  if (!out.started) out.started = await pressStart(page);
  box = (await surface(page)) || box;

  const f0 = await page.evaluate(() => ({ ...window.__nb, t: performance.now() }));
  // The kit's game reports its own state (window.__nbKit, Game.ts): the score before the controls are touched.
  out.kitScoreStart = await page.evaluate(() => (window.__nbKit ? window.__nbKit.score() : null)).catch(() => null);
  const sceneIdle0 = await snapScene(page);
  const a = await shot(page, box);
  await page.waitForTimeout(700);
  const b = await shot(page, box);
  const idleMoves = sceneMoves(sceneIdle0, await snapScene(page));
  const f1 = await page.evaluate(() => ({ ...window.__nb, t: performance.now() }));
  const idle = await compare(page, a, b);
  out.spread = Math.round(idle.spread * 10) / 10;
  out.brightness = Math.round(idle.brightness);
  out.idle = Math.round(idle.change * 100) / 100;
  out.fps = Math.round(((f1.frames - f0.frames) * 1000) / Math.max(1, f1.t - f0.t));
  out.longFrames = f1.long - f0.long;
  out.looks = await looks(page, b); // S4: colours and edges of the idle picture
  // GAME_PROOF: the start view is the idle picture just measured — no extra screenshot.
  const proofStart = await proofPicture(page, b, 'start');
  out.proofShots = proofStart ? [proofEntry(proofStart)] : [];
  // DOES WHAT IS DRAWN AGREE WITH THE LAND? (2026-11-23, the maps-do-not-join autopsy.) The kit's open world answers once,
  // read-only (window.__nbWorld.geometry, openWorld.ts): drawn terrain against its height, big flat meshes the game added
  // off the ground, road faces pointing down, the player off the ground. Its own 3 s limit; a game without it answers null.
  // Advisory only: never scored, never a gate. Off with AGENTV3_GAME_GEOMETRY_PROBE=off.
  if (cfg.geometry) {
    out.geometry = await Promise.race([
      page.evaluate(() => (window.__nbWorld && window.__nbWorld.geometry ? window.__nbWorld.geometry() : null)),
      new Promise((r) => setTimeout(() => r(null), 3000)),
    ]).catch(() => null);
    // The page's memory now (Chromium's performance.memory; null elsewhere), against the end of the round — advisory.
    const heap0 = await page.evaluate(() => (performance && performance.memory ? performance.memory.usedJSHeapSize : null)).catch(() => null);
    if (typeof heap0 === 'number') out.heap = { start: heap0 };
  }

  if (cfg.placeholders) out.placeholderStart = await page.evaluate(() => (window.__nbPlaceholders ? window.__nbPlaceholders() : null)).catch(() => null);
  enter('timing the controls');
  out.feelMs = await feel(page).catch(() => null); // S4
  enter('driving it with the keyboard');
  const moves = [];
  let prev = b;
  const step = async (label, act) => {
    await act();
    const next = await shot(page, box);
    moves.push({ label, change: Math.round((await compare(page, prev, next)).change * 100) / 100 });
    prev = next;
  };
  // THE ACCELERATOR PROBE (admin 2026-10-11, build 46e2d74b: the reviewer's "updateGameState never
  // accelerates the car"). Up/W is held for 0.9 s, and the picture is compared between 0.35 s and 0.9 s
  // INTO the hold: a vehicle that is moving keeps changing the picture; one whose speed never rises does
  // not. Read by the score only for a driving game (see stalledVehicle).
  // 🔴 THE VEHICLE IS IDENTIFIED ONCE (Q-1097). The steering probe below used to re-pick it from its own
  // sample. Measured on this repo's own racer fixture, that is not a harmless duplicate: its traffic car
  // moves 0.5 per frame whatever the player presses and NEVER turns, so a second pick taken on a loaded
  // machine can land on IT — and an object that never turns reads as "no turn at all". That is how a
  // correctly-steering game came back {faces:false, mirrored:null} twice in one day: the camera question
  // was answered about the car and the steering question about something else. One pick, one subject.
  let vehicleId = null;
  await step('up / W', async () => {
    for (const k of ['ArrowUp', 'KeyW']) await page.keyboard.down(k).catch(() => {});
    await page.waitForTimeout(350);
    // 🔴 THE INTERVAL EVERY SCENE VERDICT DEPENDS ON (Q-1038). Both sceneVerdict fields sit behind its
    // moved >= 0.2 guard, so a page starved here nulls the camera AND, through the guard, the steering
    // reading. The frames are counted so that is SAYABLE — and the window between the two shots is
    // UNTOUCHED: not stretched (that drove the car somewhere else) and not interrupted by a round-trip
    // of our own (see framesBetween).
    const fGas0 = await drawn(page);
    const sg0 = await snapScene(page);
    const g0 = await shot(page, box);
    await page.waitForTimeout(550);
    const g1 = await shot(page, box);
    const sg1 = await snapScene(page);
    const legGas = framesBetween(fGas0, await drawn(page), 550);
    const gasMoves = sceneMoves(sg0, sg1);
    const car = pickVehicle(idleMoves, gasMoves);
    vehicleId = car;
    if (car) {
      const inside = await page.evaluate((id) => (window.__nbCamInside ? window.__nbCamInside(id) : null), car).catch(() => null);
      if (inside) out.cameraInside = inside;
    }
    if (car && sg0 && sg1) {
      // Q-869: where the camera is, relative to where the vehicle is going — read from the scene, not from pixels.
      const m = gasMoves.get(car);
      const moved = Math.hypot(m.dx, m.dz);
      const camMoved = Math.hypot(sg1.cam[0] - sg0.cam[0], sg1.cam[1] - sg0.cam[1]);
      const rx = sg1.cam[0] - m.x, rz = sg1.cam[1] - m.z, rl = Math.hypot(rx, rz) || 1;
      const ahead = (rx * m.dx + rz * m.dz) / (rl * (moved || 1));
      const dl = Math.hypot(sg1.camDir[0], sg1.camDir[1]) || 1;
      const looks = (sg1.camDir[0] * -rx + sg1.camDir[1] * -rz) / (dl * rl);
      out.scene = {
        moved: Math.round(moved * 100) / 100, follows: camMoved >= moved * 0.5,
        ahead: Math.round(ahead * 100) / 100, looks: Math.round(looks * 100) / 100,
        // The frames this read actually got. Recorded here because this is the window the whole scene
        // read depends on; the steering probe narrows it to the weakest leg below.
        probeFrames: legGas.frames, probeMs: legGas.ms,
      };
    }
    out.gas = Math.round((await compare(page, g0, g1)).change * 100) / 100;
    // Q-861: which way the road moves while the vehicle drives — down the screen under a camera that looks the way
    // it drives, UP under one that sits in front of it looking back (the headlights view).
    if (out.gas >= cfg.stillBelow) out.gasFlow = await sampleFlow(page, 'y', 3000, cfg.flowMinFrames).catch(() => null);
    for (const k of ['ArrowUp', 'KeyW']) await page.keyboard.up(k).catch(() => {});
    // A SECOND, LONGER LOOK BEFORE "THE CAR NEVER MOVES" (Q-865, Q-869). Working games read as stalled on the first
    // hold: one still showing "Get ready…" (a countdown freezes the car on purpose — measured: a 9 s one), a slow car
    // under a fixed top-down camera, and a page a loaded machine had stopped drawing. So when the first hold saw nothing
    // move, wait past a short countdown and hold again, looking once a second for up to cfg.lateLooks seconds and
    // stopping the moment anything moves. It records how long it looked and how many frames the page DREW meanwhile:
    // a still picture is evidence of a stalled car only if the game was drawing (see stalledVehicle).
    if (out.gas < cfg.stillBelow) {
      await page.waitForTimeout(2500);
      for (const k of ['ArrowUp', 'KeyW']) await page.keyboard.down(k).catch(() => {});
      await page.waitForTimeout(200);
      const n0 = await page.evaluate(() => (window.__nb && window.__nb.frames) || 0).catch(() => 0);
      const t0 = Date.now();
      const h0 = await shot(page, box);
      let most = 0;
      // 🔴 SECONDS, NOT LOOKS (NB-11). This loop used to run cfg.lateLooks TIMES, and each look is a second's wait PLUS a
      // screenshot and a compare. On a slow page (19–21 fps under SwiftShader on a busy machine) one look took ~4 s, so the
      // "8 s" look took ~35 s and a game that ignores every control ran out of the playtest budget in this very stage:
      // reported "not run" instead of "did not respond". Every look compares against h0, so a shorter run of looks over
      // the same window still sees any movement; the window is the cfg.lateLooks seconds the comment above promises, and
      // it always reaches LATE_MIN_MS, so a "never moves" verdict is unchanged.
      for (let k = 0; k < cfg.lateLooks && most < cfg.stillBelow && Date.now() - t0 < cfg.lateLooks * 1000; k++) {
        await page.waitForTimeout(1000);
        most = Math.max(most, (await compare(page, h0, await shot(page, box))).change);
      }
      out.gasLate = Math.round(most * 100) / 100;
      out.gasLateMs = Date.now() - t0;
      out.gasLateFrames = (await page.evaluate(() => (window.__nb && window.__nb.frames) || 0).catch(() => 0)) - n0;
      for (const k of ['ArrowUp', 'KeyW']) await page.keyboard.up(k).catch(() => {});
    }
  });
  await step('left / A', () => hold(page, ['ArrowLeft', 'KeyA'], 500));
  await step('right / D', () => hold(page, ['ArrowRight', 'KeyD'], 500));
  await step('Space', () => hold(page, ['Space'], 120).then(() => page.waitForTimeout(400)));
  await step('mouse drag', async () => {
    await page.mouse.move(box.x + box.w * 0.5, box.y + box.h * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.w * 0.75, box.y + box.h * 0.4, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(300);
  });
  out.moves = moves;
  // THE STEERING PROBE (Q-861). Accelerator and LEFT together — most cars only turn while they move — and which
  // way the horizon pans: a vehicle that turns to the driver's left pans the world to the RIGHT under any camera
  // that follows it. Only read when the vehicle was seen to move.
  if (out.gas >= cfg.stillBelow) {
    // The accelerator alone first (the direction the vehicle is going), then LEFT with it (the direction it turned to).
    for (const k of ['ArrowUp', 'KeyW']) await page.keyboard.down(k).catch(() => {});
    await page.waitForTimeout(300);
    // The turn's own interval: 400 ms, exactly as before, and nothing of ours inside it either. Two
    // frames of travel do not clear the 0.2 speed floor sceneVerdict needs, so the reading is null; what
    // changes is that the frames are counted, so that null can be told apart from a game that genuinely
    // does not steer.
    const fStraight0 = await drawn(page);
    const e0 = await snapScene(page);
    await page.waitForTimeout(400);
    const e1 = await snapScene(page);
    const legStraight = framesBetween(fStraight0, await drawn(page), 400);
    for (const k of ['ArrowLeft', 'KeyA']) await page.keyboard.down(k).catch(() => {});
    await page.waitForTimeout(300);
    const s0 = await snapScene(page);
    // 🔴 A SHORT LOOK AS WELL AS THE LONG ONE (Q-1097). The steering reading is a CHORD angle, which for an
    // arc is HALF its swept angle — so it stops meaning "which way did it turn" as the sweep approaches a
    // full circle — at 360 degrees the chord has no length at all, and past it the sign FLIPS. Measured on
    // this repo's racer fixture (0.03 rad per drawn frame), three seconds of holding LEFT is a 310 degree
    // sweep at 60 fps; one frame-rate step up and a correctly-steering game would be accused of mirrored
    // steering. So a second, short window is snapped here, and its frames counted like every other leg —
    // it is the window the reading now depends on, and Q-1038's rule is that such a window is counted.
    const fEarly0 = await drawn(page);
    await page.waitForTimeout(cfg.turnReadMs);
    const sEarly = await snapScene(page);
    const legEarly = framesBetween(fEarly0, await drawn(page), cfg.turnReadMs);
    // The turning leg's length is sampleFlow's own 3 s, which is generous in frames even when loaded —
    // but it is counted too, so the probe reports the frames it really saw rather than assuming them.
    const turnFrom = await drawn(page);
    out.steerFlow = await sampleFlow(page, 'x', 3000, cfg.flowMinFrames).catch(() => null);
    const legTurn = { frames: (await drawn(page)) - turnFrom };
    const s1 = await snapScene(page);
    for (const k of ['ArrowUp', 'KeyW', 'ArrowLeft', 'KeyA']) await page.keyboard.up(k).catch(() => {});
    const before = sceneMoves(e0, e1), after = sceneMoves(s0, s1), early = sceneMoves(s0, sEarly);
    const car = vehicleId;
    if (out.scene) {
      // Recorded WHETHER OR NOT a turn is computed below — that is the whole point: a null turn beside
      // "3 frames in 2500 ms" is a starved page, and a null turn beside 180 frames is a game that does
      // not steer. Without this they read identically.
      //
      // The WEAKEST leg decides, because any one starved interval is enough to null a reading: the
      // accelerator window above set this, and the two steering legs can only lower it.
      out.scene.probeFrames = Math.min(out.scene.probeFrames ?? Infinity, legStraight.frames, legEarly.frames, legTurn.frames);
      out.scene.probeMs = Math.max(out.scene.probeMs ?? 0, legStraight.ms);
    }
    // 🔴 MEASURE HERE, DECIDE IN THE VERDICT (Q-1097). This block used to compute the steering angle itself
    // — arithmetic that can tell a user their game's steering is backwards, living inside a script string no
    // unit test can reach, over the one window where it can wrap. It now records only what it MEASURED: the
    // direction the vehicle was going, and where it went a short way into the turn and over the whole of it.
    // chordTurn and pickTurn turn that into a reading, once, in code a test can exercise. The old turn field
    // is left for runs recorded before this change (see readTurn). NOTE: no backticks in here — every line
    // of this comment lives inside the probe script's template literal, and one would end the string.
    if (out.scene && car && before && before.get(car)) {
      const vec = (m) => { const v = m && m.get(car); return v ? [v.dx, v.dz] : null; };
      out.scene.aim = { straight: vec(before), early: vec(early), late: vec(after) };
    }
  }
  // ── GAME_PROOF: WHAT IT LOOKED LIKE AFTER MOVING, NEAR AND FAR (external Game Maker audit, 2026-11-25) ─────────────
  // About a second: one picture after the keyboard stage moved the game, and one with the camera pulled back (three.js
  // scenes only, see sceneHook). Skipped, and said, when less than cfg.proof.reserveMs of the budget is left.
  out.proofNotes = {};
  if (!cfg.proof || !cfg.proof.dir) out.proofNotes.all = 'proof pictures are switched off';
  else if (Date.now() - proofT0 > (Number(cfg.budgetMs) || 60000) - cfg.proof.reserveMs) {
    out.proofNotes.moved = out.proofNotes.far = 'not taken: too little of the playtest budget was left';
  } else {
    try {
      const movedPng = await shot(page, box);
      const proofMoved = await proofPicture(page, movedPng, 'moved');
      if (proofMoved) out.proofShots.push(proofEntry(proofMoved));
      if (proofStart && proofStart.png && movedPng) out.proofStartMoved = Math.round((await compare(page, proofStart.png, movedPng)).change * 100) / 100;
      const hasScene = await page.evaluate(() => !!(window.__nbSnap && window.__nbSnap())).catch(() => false);
      if (!hasScene) out.proofNotes.far = 'not taken: the game draws no three.js scene, so there is no camera to pull back';
      else {
        await page.evaluate((d) => { window.__nbPull = d; }, cfg.proof.farPull);
        await page.waitForTimeout(400);
        let farPng = null;
        try { farPng = await shot(page, box); } finally { await page.evaluate(() => { window.__nbPull = 0; }).catch(() => {}); }
        const proofFar = await proofPicture(page, farPng, 'far');
        if (proofFar) out.proofShots.push(proofEntry(proofFar));
        if (movedPng && farPng) out.proofNearFar = Math.round((await compare(page, movedPng, farPng)).change * 100) / 100;
      }
    } catch (e) { out.proofNotes.moved = out.proofNotes.moved || ('not taken: ' + String(e && e.message || e).slice(0, 80)); }
  }
  // ── SCORE, SOUND AND PLAY AGAIN (2026-11-19 game-gap audit: none of the three was ever checked) ─────────────────
  // MEASURED only; the verdict decides. The round is ended through the kit's own hook — never by guessing a losing
  // move — and the play-again control is found by its words and PRESSED, as a player would.
  out.playedKeyboard = true;   // from here on a timeout keeps what the keyboard stage measured (the watchdog above)
  // S4: play a round long enough to see the score or the level move (a timeout keeps what was measured before it).
  enter('playing a round to see it progress');
  out.progression = await progress(page, box, Number(cfg.progressMs) || 0).catch(() => null);
  enter('checking the score, the sound and play again');
  try {
    out.sounds = await page.evaluate(() => (typeof window.__nbSounds === 'number' ? window.__nbSounds : null));
    // What the last frame asked of the GPU, read from the kit game's own renderer after a round of play (budget check).
    out.load = await page.evaluate(() => (window.__nbKit && window.__nbKit.load ? window.__nbKit.load() : null)).catch(() => null);
    // Models still loading after a round of play, and how many never got past 0% (window.__nbKit.models) — advisory.
    if (cfg.placeholders) out.placeholderEnd = await page.evaluate(() => (window.__nbPlaceholders ? window.__nbPlaceholders() : null)).catch(() => null);
    if (cfg.geometry) out.models = await page.evaluate(() => (window.__nbKit && window.__nbKit.models ? window.__nbKit.models() : null)).catch(() => null);
    if (cfg.geometry && out.heap) {
      const heap1 = await page.evaluate(() => (performance && performance.memory ? performance.memory.usedJSHeapSize : null)).catch(() => null);
      if (typeof heap1 === 'number') out.heap.end = heap1;
    }
    const kit = await page.evaluate(() => (window.__nbKit ? { status: window.__nbKit.status(), score: window.__nbKit.score() } : null));
    if (kit) {
      out.kitScoreEnd = kit.score;
      const ended = await page.evaluate(() => { window.__nbKit.endRound(); return window.__nbKit.status(); });
      await page.waitForTimeout(500);
      const pressed = await page.evaluate((source) => {
        const re = new RegExp(source, 'i');
        for (const el of document.querySelectorAll('button, [role=button]')) {
          const b = el.getBoundingClientRect();
          const st = getComputedStyle(el);
          if (b.width < 8 || b.height < 8 || st.display === 'none' || st.visibility === 'hidden') continue;
          const text = ((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim();
          if (re.test(text)) { el.click(); return text.slice(0, 40); }
        }
        return null;
      }, cfg.restartPattern);
      await page.waitForTimeout(600);
      const after = await page.evaluate(() => window.__nbKit.status());
      out.restartCheck = { ended, pressed, after };
    }
    // THE FIRE PROBE (build reports #2526–#2530: a gun was placed, rewritten three times, and never once fired — the
    // playtest only ever pressed the arrows, WASD and Space). A game that made a gun (window.__nbWeapons, counted by the
    // kit's Weapon) is played with the attack keys a person uses — F, J and a click — and the player's own shots are
    // read back from the kit (window.__nbKit.attacks). Before the rules, which may end the round.
    const fired = await fireProbe(page);
    if (fired) { out.rules = out.rules || []; out.rules.push(fired); }
    // The game's features that are SWITCHED OFF, and why (a feature that throws, or an async setup that failed) — the kit's
    // feature host lists them on window.__nbFeatureHosts; before this a crashed enemies feature left no reason anywhere.
    out.featuresOff = await page.evaluate(() => (window.__nbFeatureHosts || []).flatMap((f) => { try { return f(); } catch (e) { return []; } })
      .filter((x) => x && x.state === 'off').slice(0, 10).map((x) => ({ id: String(x.id).slice(0, 60), reason: String(x.reason || '').slice(0, 200) }))).catch(() => null);
    // The rules the user named, proved by playing (see PROBED_RULES): last, so no other measure sees what they change.
    if (Array.isArray(cfg.rules) && cfg.rules.length) {
      out.rules = out.rules || [];
      for (const id of cfg.rules) {
        const r = await page.evaluate(async ([id, ev]) => {
          const h = window.__nbRules;
          if (!h) return { id, verdict: 'not-checkable', why: 'the game does not use the kit state' };
          if (h.status() !== 'playing') return { id, verdict: 'not-checkable', why: 'the round was not in play (status ' + h.status() + ')' };
          const wait = (ms) => new Promise((res) => setTimeout(res, ms));
          if (id === 'enemy-dies-score-up') {
            const s0 = h.score();
            h.emit(ev.enemyDied, { position: { x: 0, y: 0, z: 0 }, overkill: 0 });
            await wait(300);
            const s1 = h.score();
            return { id, verdict: s1 > s0 ? 'held' : 'not-held', why: 'score ' + s0 + ' to ' + s1 + ' after an enemy died' };
          }
          if (id === 'no-health-game-over') {
            h.emit(ev.playerDied, {});
            await wait(300);
            const st = h.status();
            return { id, verdict: st === 'gameover' ? 'held' : 'not-held', why: 'status ' + st + ' after the player died' };
          }
          return { id, verdict: 'not-checkable', why: 'no probe for this rule' };
        }, [id, cfg.ruleEvents]).catch((e) => ({ id, verdict: 'not-checkable', why: String(e && e.message || e).slice(0, 80) }));
        out.rules.push(r);
      }
    }
  } catch (e) { out.restartCheck = { error: String(e && e.message || e).slice(0, 120) }; }
  if (cfg.genreBot) out.genreBot = await genreBot(page, cfg.genreBot).catch((e) => ({ ran: false, family: cfg.genreBot.family, why: 'the bot failed: ' + String(e && e.message || e).slice(0, 100) }));
  await ctx.close();

  // ── PHONE: touch only ─────────────────────────────────────────────────────────────────────────────
  enter('playing it with touch controls on a phone');
  // 🧮 deviceScaleFactor 1, not a real phone's 2 (Kadam 1, measured 2026-11-26): the layout, the touch targets and every
  // CSS pixel are the same, but a software renderer draws four times the pixels at 2 — each phone screenshot of a 6 fps
  // game took 11–14 s, so the phone check ran out of the budget instead of being made. A real phone's GPU is not this one.
  const m = await browser.newContext({ ...cfg.pageOpts, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  // The phone taps the canvas too, and a tap is a click to the game: the same stub (Q-3380 — #4553 left this context bare).
  ${noPointerLockInstall('m')}
  if (cfg.placeholders) await m.addInitScript(placeholderHook);
  const mp = await m.newPage();
  watch(mp);
  await mp.goto(cfg.base, { waitUntil: 'load', timeout: cfg.loadMs });
  await mp.waitForTimeout(1500);
  await waitForGame(mp);
  const phoneStarted = await pressStart(mp);
  let mbox = await surface(mp);
  if (!mbox) { await startUntilSurface(mp, phoneStarted); mbox = await surface(mp); }
  if (mbox) {
    await mp.touchscreen.tap(mbox.x + mbox.w / 2, mbox.y + mbox.h / 2).catch(() => {});
    await mp.waitForTimeout(400);
    await pressStart(mp);
    mbox = (await surface(mp)) || mbox;
    out.touchControls = await mp.evaluate(() => {
      let n = 0;
      for (const el of document.querySelectorAll('button, [role=button], [class*=joystick], [class*=stick], [class*=dpad], [class*=nbg-tc]')) {
        const b = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        if (s.display !== 'none' && s.visibility !== 'hidden' && b.width >= 40 && b.height >= 40 && b.top > innerHeight * 0.45) n++;
      }
      return n;
    });
    if (cfg.placeholders) out.controlsOff = await mp.evaluate(() => (window.__nbControlsOff ? window.__nbControlsOff() : null)).catch(() => null);
    const t0 = await shot(mp, mbox);
    await mp.waitForTimeout(600);
    const t1 = await shot(mp, mbox);
    const tIdle = (await compare(mp, t0, t1)).change;
    // A thumb on a joystick: press low on the left, push up, hold. Raw touch events, so multi-touch
    // games and pointer-event games both see it.
    const cdp = await m.newCDPSession(mp);
    const sx = mbox.x + mbox.w * 0.2, sy = mbox.y + mbox.h * 0.8;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy }] });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: sy - i * 7 }] }); await mp.waitForTimeout(25); }
    await mp.waitForTimeout(600);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await mp.touchscreen.tap(mbox.x + mbox.w * 0.85, mbox.y + mbox.h * 0.8).catch(() => {});
    await mp.waitForTimeout(300);
    const t2 = await shot(mp, mbox);
    out.touchIdle = Math.round(tIdle * 100) / 100;
    out.touch = Math.round((await compare(mp, t1, t2)).change * 100) / 100;
  } else {
    out.touchSurface = false;
  }
  await m.close();
  out.phoneChecked = true;
  out.errors = errors.slice(0, 5);
  out.errorStacks = errorStacks.slice(0, 5);
  out.errorCount = errors.length;
  if (interventions.length) out.interventions = interventions;
  if (notShown.length) out.notShown = notShown;
  say(out);
} catch (e) {
  if (e !== null) say({ ok: false, webgl: out.webgl, error: String(e && e.message || e).slice(0, 200) });
} finally {
  clearTimeout(watchdog);
  await browser.close();
}
`;
}

/** One flow read (Q-861): the summed sub-pixel shift over consecutive frames at 160×90, how the frame pairs voted,
 *  and how many strip reads moved too fast to read (`edge`) against how many could be read (`read`). */
export interface FlowRead { total: number; pos: number; neg: number; pairs: number; edge?: number; read?: number; frames?: number }

/**
 * A three.js game read from its scene (Q-869). `moved`: how far the vehicle went under the accelerator (world units);
 * `follows`: the camera moved with it; `ahead`: cosine between camera-minus-vehicle and the vehicle's motion (+1 = the
 * camera is straight ahead of where it is going); `looks`: cosine between the camera's view and the way to the vehicle;
 * `turn`: degrees the vehicle's direction turned with LEFT held, + toward the driver's left.
 */
/**
 * How many frames the steering probe must see DRAWN before its reading is evidence of anything (Q-1038).
 *
 * The fixture turns 0.03 rad — about 1.7° — per frame, and `sceneVerdict` will not read a turn below 5°,
 * so three frames of turning is the arithmetic floor. Twelve is that floor with room: it is a fifth of a
 * second on an idle machine and still reachable on a loaded one, and it clears the 0.2 speed floor by a
 * margin rather than by luck. The sibling constant for the PIXEL looks is `LATE_MIN_FRAMES` (Q-869).
 */
export const PROBE_MIN_FRAMES = 12;

/**
 * How many degrees the vehicle's direction must have turned before the reading is a finding. Q-1097 gave it
 * a name; the value is `sceneVerdict`'s own literal, unchanged. Below it the turn is real but says nothing
 * about which way the game steers — which is a REASON, not a silence (see `sceneUnread`).
 */
export const TURN_MIN_DEG = 5;

/**
 * How long LEFT is held before the steering snapshot, and how far a chord angle may be trusted (Q-1097).
 *
 * 400 ms keeps the racer fixture's sweep near 40 degrees at 60 fps — a 20 degree chord, four times the floor
 * above — while a page drawing a third as many frames still clears it. 150 degrees is the most a chord may
 * read before a longer window is refused as possibly wrapped: past half a turn its sign stops being evidence.
 */
export const TURN_READ_MS = 400;
export const TURN_WRAP_SAFE_DEG = 150;

/**
 * The angle between where the vehicle was going and where it went next, + toward the driver's left; null when
 * either displacement is too short to have a direction at all. PURE.
 *
 * Lifted out of the probe script by Q-1097. The 0.2 floor is here rather than at the call site because the
 * floor is part of the arithmetic: a displacement that short has no direction to compare.
 */
export function chordTurn(
  a: readonly [number, number] | null | undefined,
  b: readonly [number, number] | null | undefined,
): number | null {
  if (!a || !b) return null;
  if (!(Math.hypot(a[0], a[1]) >= 0.2) || !(Math.hypot(b[0], b[1]) >= 0.2)) return null;
  // + is toward the driver's left: facing +Z, the driver's left is +X (three.js is right-handed, Y up).
  const left = b[0] * a[1] - b[1] * a[0], along = b[0] * a[0] + b[1] * a[1];
  return Math.round(Math.atan2(left, along) * 180 / Math.PI * 10) / 10;
}

/**
 * Which of the two readings to believe: the short window first, the long one only as a fallback for a page too
 * slow to have turned measurably in `TURN_READ_MS` — and only while it cannot have wrapped. PURE.
 *
 * When neither can be trusted the answer is the short one (null, or below the floor), so the verdict comes back
 * null and `sceneUnread` says which reason it was. Never the wrapped reading: that is the one that would call a
 * correct game broken, and a WRONG verdict is worse than no verdict.
 */
export function pickTurn(soon: number | null, late: number | null): number | null {
  if (soon !== null && Math.abs(soon) >= TURN_MIN_DEG) return soon;
  if (late !== null && Math.abs(late) <= TURN_WRAP_SAFE_DEG) return late;
  return soon;
}

/**
 * The steering reading this scene supports, in degrees, or null when it supports none. PURE.
 *
 * `aim` is what the probe measures now; `turn` is what a run recorded before Q-1097 carries, and reading it
 * keeps an older diagnostics record scoreable instead of silently unreadable.
 */
export function readTurn(r: SceneRead | null | undefined): number | null {
  if (!r) return null;
  if (r.aim) return pickTurn(chordTurn(r.aim.straight, r.aim.early), chordTurn(r.aim.straight, r.aim.late));
  return typeof r.turn === 'number' && Number.isFinite(r.turn) ? r.turn : null;
}

export interface SceneRead {
  moved: number;
  follows: boolean;
  ahead: number;
  looks: number;
  turn?: number;
  /**
   * The displacements the steering reading is computed FROM (Q-1097): the way the vehicle was going before
   * LEFT, where it went `TURN_READ_MS` into the turn, and where it went over the whole turning leg. Recorded
   * raw so the arithmetic that can accuse a user's game of backwards steering lives in ONE tested place
   * instead of inside the probe script — and so a diagnostics record can be re-read later. Absent on an
   * older run, which still carries `turn`.
   */
  aim?: {
    straight: readonly [number, number] | null;
    early?: readonly [number, number] | null;
    late?: readonly [number, number] | null;
  };
  /** Frames the page DREW during the steering probe's shortest leg (Q-1038). Absent on an older run. */
  probeFrames?: number;
  /** Wall-clock the probe spent collecting them, so "starved" can be stated with both numbers. */
  probeMs?: number;
}

/**
 * Was the steering probe starved of frames, so that a null turn says nothing about the game? PURE.
 *
 * 🔴 WHY THIS IS NOT "just a flaky test". A null turn had two indistinguishable causes: this game does
 * not steer, and this machine did not draw. The first is a finding; the second is noise. Reporting them
 * identically is what let a real finding and a CPU spike look the same, and it gated two PRs
 * (report 9c612cdb's, then #3703) before anybody traced it.
 *
 * `undefined` probeFrames means the run predates this measurement — that is NOT starvation, and
 * claiming it would turn every old run into a false alarm.
 */
export function probeStarved(r: SceneRead | null | undefined, min = PROBE_MIN_FRAMES): boolean {
  return !!r && typeof r.probeFrames === 'number' && r.probeFrames < min;
}

/**
 * The line to print instead of a silent null, or null when the probe was not starved. PURE.
 *
 * Both numbers are in it on purpose: "3 frames in 2500 ms" is a starved page, and the same null beside
 * 180 frames is a game that really does not steer. One of those is worth an autopsy.
 */
export function probeStarvedNote(r: SceneRead | null | undefined, min = PROBE_MIN_FRAMES): string | null {
  if (!probeStarved(r, min)) return null;
  return `page starved: ${r!.probeFrames} frames in ${r!.probeMs ?? 0} ms — the steering could not be read`;
}

/** One GAME_PROOF picture kept in the sandbox (PROOF_PICTURES): its view, size, content id, path and how it looks. */
export interface ProofShot { view: string; id: string; w: number; h: number; bytes: number; path: string; colors?: number | null; edges?: number | null }

/** What the browser-side genre bot reports (genreBotScript.ts). */
export interface GenreBotRun {
  ran: boolean;
  why?: string;
  family?: string;
  adapter?: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  stepsRun?: number;
  clock?: 'playtest' | 'real';
  ms?: number;
  /** P2f: the Play again / start control the bot pressed to get a round in play, if any. */
  restarted?: string | null;
}

export const GENRE_BOT_CODE = 'GAME_GENRE_BOT';

/**
 * 🤖 The admin line for the genre bot (P2), advisory: never scored, never a gate, never shown to the user. A bot that did
 * not run, or a check that could not be read, is "not verified" — never "failed". '' when no bot was in the script. PURE.
 */
export function genreBotMessage(run: GenreBotRun | null | undefined): string {
  if (!run || typeof run !== 'object') return '';
  const family = String(run.family ?? '') || 'unknown';
  if (run.ran !== true) return `Genre playtest bot (${family}, advisory): not verified — ${String(run.why ?? 'it did not run')}.`;
  const judged = judgeGenreBot(family as GenreFamily, (run.before ?? null) as GameStateSnapshot | null, (run.after ?? null) as GameStateSnapshot | null);
  const words: Record<string, string> = { held: 'works', 'not-held': 'does NOT work', 'not-verified': 'could not be checked' };
  const checks = judged.checks.map((c) => `${c.id} — ${words[c.verdict] ?? c.verdict} (${c.why})`).join('; ');
  const clock = (run.clock === 'playtest' ? 'playtest clock' : 'real clock') + (run.restarted ? ', pressed "' + String(run.restarted).slice(0, 40) + '" to start a round' : '');
  return `Genre playtest bot (${family}${run.adapter ? ', adapter ' + run.adapter : ''}, ${clock}, advisory): ${words[judged.verdict] ?? judged.verdict}${checks ? ' — ' + checks : ''}.`.slice(0, 1200);
}

export interface PlaytestRun {
  /** 🤖 P2: the genre bot's run — snapshots before/after from window.__nbGame.state(), or why it did not run. Advisory. */
  genreBot?: GenreBotRun | null;
  /** S4: the idle picture at 96×54 — distinct colours (4 bits a channel) and the fraction of it that is an edge. */
  looks?: { colors: number; edges: number } | null;
  /** S4: ms from pressing RIGHT to the first still scene object moving; -1 none within 600 ms; null no scene to read. */
  feelMs?: number | null;
  /** S4: a round played to see the score or the level move. null when the game reports no state. */
  progression?: { start: { score: number | null; level: number | null }; end: { score: number | null; level: number | null }; ms: number; advanced: boolean } | null;
  ok: boolean;
  error?: string;
  /** The size (m) of the vehicle mesh the chase camera sat INSIDE while driving (autopsy 61279465), when it did. */
  cameraInside?: number[];
  /** The script hit its own deadline (autopsy 61279465): `stage` says how far it got, `fps` how fast the page drew. */
  partial?: boolean;
  /** A run that timed out AFTER the keyboard stage keeps its measures (Q-3230): the stage that did not finish… */
  unfinished?: string;
  /** …and whether the phone (touch) stage completed. false on such a run: the phone dimension was not measured. */
  phoneChecked?: boolean;
  stage?: string;
  diagnostic?: string | null;
  started?: string | null;
  spread?: number;
  /** Mean brightness of the idle picture, 0–255 (Q-980, found beside Q-913). Recorded, not yet scored: BlockWorld
   *  (50378049) shipped a screen too dark to play, and `spread` alone passes a dark world with a little variation
   *  (Q-913 itself — the playtest never running — is fixed by playtestSkipReason). A threshold needs real numbers from
   *  a dark game AND a legitimately dark one (a space shooter), so it is measured and printed first. */
  brightness?: number;
  idle?: number;
  fps?: number;
  longFrames?: number;
  moves?: Array<{ label: string; change: number }>;
  touchControls?: number;
  touchIdle?: number;
  touch?: number;
  touchSurface?: boolean;
  /** Picture change WHILE up/W stayed held (0.35 s → 0.9 s into the hold) — the accelerator probe. */
  gas?: number;
  /** The second, longer accelerator look — taken only when the first saw nothing move (Q-865): the most it changed. */
  gasLate?: number;
  /** How long that look lasted, and how many frames the page drew during it (Q-869). */
  gasLateMs?: number;
  gasLateFrames?: number;
  /** Which way the lower picture (the road) moved, frame to frame, while the accelerator was held — + is down (Q-861). */
  gasFlow?: FlowRead | null;
  /** Which way the horizon band moved while accelerator + LEFT were held — + is right (Q-861). */
  steerFlow?: FlowRead | null;
  /** Read from a three.js game's own scene (Q-869): see SceneRead. */
  scene?: SceneRead;
  /** Web Audio sources and <audio> plays the page started during the desktop session (2026-11-19). */
  sounds?: number | null;
  /** The kit game's own score before the controls were touched and at the end (window.__nbKit). */
  kitScoreStart?: number | null;
  /** The rules the user named, proved by playing (PROBED_RULES). */
  rules?: RuleProbe[];
  /** The game's features switched off while it was played (the kit's feature host), with the reason. */
  featuresOff?: Array<{ id: string; reason: string }> | null;
  kitScoreEnd?: number | null;
  /** What the kit game's last frame asked of the GPU (window.__nbKit.load) — null for a game that does not report it. */
  load?: { calls: number; triangles: number; geometries: number; textures: number } | null;
  /** The open world's own read-only look at what is drawn (window.__nbWorld.geometry) — advisory, see gameGeometryProbe.ts. */
  geometry?: GeometryRead | null;
  /** Models still loading at the end of the desktop round (window.__nbKit.models) — advisory. */
  models?: ModelsRead | null;
  /** The page's JS heap after the start and at the end of the desktop round (performance.memory) — advisory. */
  heap?: HeapRead | null;
  /** The placeholder look before and after the desktop round, and the phone's controls (gamePlaceholderProbe.ts). */
  placeholderStart?: PlaceholderPageRead | null;
  placeholderEnd?: PlaceholderPageRead | null;
  controlsOff?: ControlsRead | null;
  /** The play-again probe: the status after the round was ended, the control pressed (null: none found), the status after. */
  restartCheck?: { ended?: string; pressed?: string | null; after?: string; error?: string };
  errors?: string[];
  /** The stack captured with each of `errors`, same order ('' when none). Absent from an older script's output. */
  errorStacks?: string[];
  errorCount?: number;
  /** Browser interventions seen while played (e.g. a passive-listener preventDefault it ignored) — not errors. */
  interventions?: string[];
  /** What the game said it could not show (a held item / character not saved, a custom car that failed) — BR #2535. */
  notShown?: string[];
  /** GAME_PROOF: the pictures kept in the sandbox (see PROOF_PICTURES) — a description each, never the image. */
  proofShots?: Array<ProofShot | { view: string; error: string } | null>;
  /** GAME_PROOF: why a picture was not taken, by view ('moved', 'far', 'all'). */
  proofNotes?: Record<string, string>;
  /** GAME_PROOF: how much the picture changed from the start to after moving, and from near to far (0–100). */
  proofStartMoved?: number | null;
  proofNearFar?: number | null;
  /** The checking browser's own WebGL: the renderer name, false when it could not create a context, null when not probed. */
  webgl?: string | false | null;
}

/**
 * OUR CHECKER COULD NOT DRAW 3D — not a fact about the game (2026-11-19, builds 2439, 2440, 2441, 2471, 2476).
 * Every 3D game was scored "Controls 0 · 0 fps · no canvas", and the report told the user their controls do not
 * move anything, while the game itself had rendered its own "Error creating WebGL context" screen: the playtest's
 * browser had no WebGL. A browser without WebGL that saw no frames, no surface or a WebGL error has measured
 * nothing about a 3D game. A 2D canvas game that drew frames without WebGL is still judged normally. PURE.
 */
export function checkerLacksWebGL(run: PlaytestRun): boolean {
  if (run.webgl !== false) return false;
  const glError = (run.errors ?? []).some((e) => /webgl/i.test(String(e)));
  return glError || !run.ok || !run.fps;
}

/** Read the runner's stdout. A run with no result line is `ok: false`, never a pass. PURE. */
export function parsePlaytest(stdout: string | null | undefined): PlaytestRun {
  const text = String(stdout ?? '');
  for (const line of text.split('\n').reverse()) {
    const at = line.indexOf(PLAYTEST_RESULT_MARKER);
    if (at < 0) continue;
    try { return JSON.parse(line.slice(at + PLAYTEST_RESULT_MARKER.length)) as PlaytestRun; } catch { break; }
  }
  return { ok: false, diagnostic: parseScriptDiagnostic(text) };
}

/**
 * A BROWSER INTERVENTION IS NOT A CRASH (failedbr #2477, 2026-11-20). A game that scored 86, answering up / W, left / A,
 * right / D, Space and a drag, was called "the game was played and is not playable (runtime error)" because Chrome
 * logged "Unable to preventDefault inside passive event listener invocation" — the browser declining one call, after
 * which the game ran on. It is recorded apart (run.interventions) and becomes a SOFT finding with its exact fix, never
 * a runtime error. Hiding it entirely would be dishonest: on a phone it means the page can scroll under the thumb.
 */
export const BROWSER_INTERVENTION = /\[Intervention\]|unable to preventdefault inside passive event listener/i;
/**
 * The kit's own sentence for "what the code asked for is not on screen" (BR #2535): `[player] The rifle to hold is not one of
 * this game's saved models…`, `[player] the character "x" could not be used…`, `[race car] Your car "x" could not be used…`.
 */
export const KIT_NOT_SHOWN = /^\[(?:player|race car|race track)\][^]*?(?:is not one of this game's saved models|could not be used|could not be loaded, so nothing is in the hand)/i;

export type Dimension = 'runs' | 'responds' | 'mobile' | 'stable' | 'smooth' | 'alive' | 'replay' | 'feel' | 'progression' | 'visual';
/** S4: the dimensions a run measures only when it can (a three.js scene, a game that reports its state, a picture). */
export const NEW_DIMENSIONS: readonly Dimension[] = ['feel', 'progression', 'visual'];

/** How much each dimension weighs in the overall score. A game nobody can control is not a game. */
//
// S4 (admin 2026-11-24): the seven old weights are kept in proportion (× 0.8, 80 points) and the three new ones take 20
// (feel 8, progression 6, visual 6). A dimension a run did not measure costs nothing and the rest are re-weighted, so a
// game measured only on the old seven scores EXACTLY what it scored before.
export const DIMENSION_WEIGHTS: Readonly<Record<Dimension, number>> = {
  runs: 16, responds: 20, mobile: 12, stable: 12, replay: 8, smooth: 8, alive: 4, feel: 8, progression: 6, visual: 6,
};

/** Below this mean change (0–100 at 48×27) two frames are "the same picture". */
export const STILL_BELOW = 0.15;

/** The second accelerator look: up to this many one-second looks (Q-869). */
export const LATE_LOOKS = 8;
/** A "never moves" verdict needs the whole look (≥ 7 s) and at least this many frames drawn during it — a page a
 *  loaded machine had stopped drawing shows the same picture whatever the car does (Q-869). */
export const LATE_MIN_MS = 7000;
export const LATE_MIN_FRAMES = 40;

/** What a player is told to fix, per weakest dimension — a sentence the build card can show. */
export const DIMENSION_FIX: Readonly<Record<Dimension, string>> = {
  runs: 'The game screen is blank or a single colour — draw the world and the player on it.',
  responds: 'The controls do not move anything — wire the arrow keys/WASD, Space and a drag to the player.',
  mobile: 'On a phone nothing can be controlled — add an on-screen joystick and action buttons (touch only).',
  stable: 'The game throws errors while it is played — fix them so a round can finish.',
  smooth: 'The game crawls even before any action — reduce draw calls (merge, instance, lite detail) and allocations per frame.',
  alive: 'Nothing moves until a key is pressed — add idle motion (the world, an enemy, a hint) so it reads as a game.',
  replay: 'Nothing brings the player back — keep a best score and progress (startMeta) and a one-tap Play again.',
  feel: 'The controls are slow to answer — move the player in the same step the key is read (input in update, never a timer or an await).',
  progression: 'Nothing moves forward while it is played — make the score, the level or the round advance as the player plays.',
  visual: 'The picture is flat — give the world colour, light and detail (a lit scene, textures, a sky), not one plain colour.',
};

export interface PlaytestScore {
  overall: number;
  dimensions: Record<Dimension, number>;
  weakest: Dimension;
  respondedTo: string[];
  /** Dimensions our check never reached (it ran out of time first): not scored, never a defect (Q-3230). */
  unmeasured?: Dimension[];
  /** S4: the new dimensions (feel, progression, visual) this run could not measure — not scored, never a defect. */
  notMeasured?: Dimension[];
  /** A driving game whose picture stayed still at idle AND while the accelerator was held — see below. */
  stalledVehicle?: boolean;
  /** A driving game whose road moved UP the screen as it drove — the camera faces the vehicle (Q-861). */
  cameraFacesVehicle?: boolean;
  /** A driving game seen from a forward camera whose view panned LEFT when LEFT was held (Q-861). */
  steeringMirrored?: boolean;
  /** The chase camera sat INSIDE the vehicle's own geometry (autopsy 61279465). */
  cameraInsideVehicle?: boolean;
}

/**
 * 🏎️ THE CAR THAT NEVER MOVES (admin 2026-10-11, build 46e2d74b). The reviewer wrote "`updateGameState`
 * never accelerates the car" — the third return of the 2026-08-25 "speed nahi badhti" class, which had
 * only a prompt rule and a guard inside the kit (`createVehicleState` starts at speed 5) that a
 * hand-written game never calls. Nothing that PLAYS the game asked the question, so it shipped.
 *
 * Asked here, from pixels, and only where the answer cannot be mistaken: a DRIVING game (read from its
 * code, `isDrivingGame`) whose picture is the SAME picture at idle and the same picture while up/W is held
 * for most of a second (both below STILL_BELOW). A moving vehicle changes the picture under any camera —
 * the road streams past a chase camera, the car crosses a fixed one. A world that moves at idle (an
 * auto-running game, an animated sky) is never judged by this: the probe cannot tell a car that is
 * already moving from one the accelerator should have moved, so it says nothing.
 *
 * ⚠️ THE ONE RESIDUAL, said rather than hidden: a world with nothing in it that can be seen to move — a
 * flat, untextured road and an empty sky under a camera that follows the car — looks the same moving or
 * stopped. Such a game would be offered this fix wrongly; it is also a game a player cannot see moving,
 * which is a defect of its own. PURE.
 */
export const STALLED_VEHICLE_FIX = 'Holding the accelerator (Up / W) moved nothing — the vehicle never speeds up. Start it moving (speed above zero) and raise its speed every frame the accelerator is held, then drive it along its own heading.';

/**
 * 🎥 THE CAMERA THAT FACES THE CAR, AND THE STEERING THAT IS MIRRORED — read by PLAYING (Q-861, found by 46e2d74b).
 * The write-time shape note (`chaseCameraShape`) reads a hand-written camera only when its offset is a literal +Z;
 * one built with `applyQuaternion` or a lerp is invisible to it. Playing it is not: under a camera that looks the
 * way the vehicle drives, the road moves DOWN the screen as it drives, and holding LEFT pans the world RIGHT. A
 * camera in front of the vehicle looking back at it (the headlights view, where LEFT looks like RIGHT) moves the
 * road UP; mirrored steering pans the world LEFT.
 *
 * ⚠️ PRECISION FIRST — a false verdict offers a wrong fix on a working game. Judged only for a DRIVING game, only
 * from consecutive frames (`sampleFlow` — never two screenshots far apart, where repeating lane marks alias), and
 * only when FIRM: at least FLOW_MIN_PX in total, three out of four voting frame pairs agreeing, and no more than half
 * of the strip reads faster than the search can read (those may alias — measured: a correct top-down road at full
 * speed read −5.5 px on the two pairs that did not hit the edge; a near strip alone too fast, as on a dropped frame
 * under load, leaves the farther strips voting — a quarter-of-pairs rule voided a correct chase view that way). A top-down or side
 * view whose camera does not follow the vehicle moves nothing in those bands and gets no verdict; steering is
 * judged only once the camera was proven to look forward. PURE.
 */
export const FLOW_MIN_PX = 3;
/**
 * The agreeing frame PAIRS a flow read needs before `firmFlow` will call a direction, and the frames that
 * takes. One definition: the number lived only as a literal `3` inside `firmFlow`, so nothing upstream
 * could know what the sampler had to collect (Q-1132).
 */
export const FLOW_MIN_PAIRS = 3;
export const FLOW_MIN_FRAMES = FLOW_MIN_PAIRS + 1;

/**
 * Did the read see too few frames to call anything — as opposed to seeing enough and finding no firm
 * direction? The same distinction `probeStarved` makes for the scene read, and for the same reason: a
 * starved read and a disagreeing one both come back `0` from `firmFlow`, and only one of them is a fact
 * about the game. PURE.
 */
export function flowStarved(f: FlowRead | null | undefined): boolean {
  if (!f) return true;
  const frames = f.frames;
  if (typeof frames === 'number' && Number.isFinite(frames)) return frames < FLOW_MIN_FRAMES;
  // An older read carries no frame count. Its votes are the next best evidence of how much it saw.
  return ((f.pos ?? 0) + (f.neg ?? 0)) < FLOW_MIN_PAIRS;
}

/** Why a flow read says nothing, in the words a report can print. null when it is not starved. PURE. */
export function flowStarvedNote(f: FlowRead | null | undefined): string | null {
  if (!flowStarved(f)) return null;
  if (!f) return 'the canvas was never read — no canvas large enough to measure was found on the page';
  const frames = typeof f.frames === 'number' ? f.frames : (f.pos ?? 0) + (f.neg ?? 0);
  return `the page drew only ${frames} frame(s) to measure, fewer than the ${FLOW_MIN_FRAMES} this reading needs`;
}
export const CAMERA_FACES_VEHICLE_FIX = 'Driving forward moves the road UP the screen — the camera sits in front of the vehicle looking back at it, so the player sees its headlights and LEFT looks like RIGHT. Put the camera BEHIND the vehicle (offset along its backward direction, looking along its heading); in the kit, ctx.follow(car) does this.';
export const CAMERA_INSIDE_VEHICLE_FIX = 'The camera sits INSIDE the vehicle it follows — the player sees the inside of its body instead of the vehicle and the way ahead. Place the camera behind and above the vehicle by its real size (a 20 m train needs far more than a car\'s 6 m); in the kit, CameraRig({ kind: \'chase\' }) with rig.follow(vehicle, dt) sizes itself to the model.';
export const STEERING_MIRRORED_FIX = 'Holding LEFT turned the view to the RIGHT — the steering is mirrored. LEFT must turn the vehicle to the driver\'s left and RIGHT to the right; in the kit, driveVehicle already does this.';

/**
 * What a three.js game's own scene says (Q-869): `faces` — the camera sits ahead of the vehicle's motion looking back
 * at it (true), or behind it (false); `mirrored` — LEFT turned it to the driver's right (true) or left (false). null
 * when the scene cannot say: no three.js scene, no vehicle the accelerator clearly moved, or a camera that does not
 * follow it (a fixed camera, or a game that moves the world instead of the car — pixels judge those). PURE.
 */
export function sceneVerdict(r: SceneRead | null | undefined): { faces: boolean | null; mirrored: boolean | null } {
  const none = { faces: null, mirrored: null };
  if (!r || !r.follows || !(r.moved >= 0.2)) return none;
  const faces = r.ahead > 0.3 && r.looks > 0.5 ? true : r.ahead < -0.3 ? false : null;
  const turn = readTurn(r);
  const mirrored = turn !== null && Math.abs(turn) >= TURN_MIN_DEG ? turn < 0 : null;
  return { faces, mirrored };
}

/**
 * WHY an axis of the scene read could not be answered — computed from the SAME read `sceneVerdict` decides on,
 * so the two can never disagree. null for an axis that WAS read. PURE.
 *
 * 🔴 Q-1097, and it is the second half of Q-1038. That one made ONE reason sayable — the page drew too few
 * frames — and left the rest silent. The silent ones are the ones that fired: measured twice in one day on a
 * real browser under load, `{faces:false, mirrored:null}` with 180 frames to spare, so the starved branch
 * never ran and the report printed a passing game whose steering was never read. A frame count is a PROXY;
 * the verdict's own floors (the vehicle seen to move, the camera following it, the turn big enough to call)
 * are the evidence. A predicate and the evidence it guards computed from two different inputs is Q-1022's
 * class, met here one level down.
 *
 * 🔒 The invariant, locked by a test over a grid of reads: for each axis, EXACTLY ONE of `sceneVerdict` and
 * this is non-null. A null reading therefore cannot be silent — not in the report, and not in a test.
 */
export function sceneUnread(
  r: SceneRead | null | undefined,
  min = PROBE_MIN_FRAMES,
): { faces: string | null; mirrored: string | null } {
  // The reason is computed ONLY where the verdict is null, from the verdict itself. That is what makes the
  // invariant hold by construction rather than by two lists being kept in step — and it is the correction my
  // own first draft needed: it returned the starvation note for BOTH axes whenever the frame count was low,
  // which claimed the camera "could not be read" on a read that had just answered it.
  const v = sceneVerdict(r);
  if (!r) {
    const why = 'the scene was never read — no three.js scene, or nothing the accelerator clearly moved';
    return { faces: why, mirrored: why };
  }
  // 🔴 AND STARVATION OUTRANKS THE FLOOR IT CAUSED, but only for an axis that HAS no answer. A page that was
  // not drawing moved the vehicle less, so "the vehicle moved too little" would blame the app for our own
  // instrument (Q-1038). What it must NOT do is contradict a reading that exists: positions are state, and a
  // short look at them is shorter, never wrong — so a starved page whose turn still cleared the floor is a
  // page whose steering WAS read, and the report says nothing about it.
  const starved = probeStarvedNote(r, min);
  const why = (reason: string) => starved ?? reason;
  const floor = !r.follows
    ? 'the camera did not follow the vehicle — a fixed camera, or a game that moves the world instead of the car'
    : !(r.moved >= 0.2) ? `the vehicle moved too little to read (${r.moved} units under the accelerator)` : null;
  const turn = readTurn(r);
  return {
    faces: v.faces !== null ? null : why(floor ?? (r.ahead > 0.3
      ? `the camera was ahead of the vehicle but not looking at it (looks ${r.looks})`
      : `the camera sat square to the vehicle's motion (ahead ${r.ahead})`)),
    mirrored: v.mirrored !== null ? null : why(floor ?? (turn === null
      ? 'no turn was measured — the vehicle was not seen to move in both legs of the steering probe'
      : `the turn was too small to call (${turn}°)`)),
  };
}

/** Is this flow read firm enough to judge, and which way did it go? 0 when it is not. PURE. */
export function firmFlow(f: FlowRead | null | undefined): -1 | 0 | 1 {
  if (!f || typeof f.total !== 'number' || !Number.isFinite(f.total) || Math.abs(f.total) < FLOW_MIN_PX) return 0;
  const agree = f.total > 0 ? f.pos : f.neg;
  const voted = (f.pos ?? 0) + (f.neg ?? 0);
  if (agree < FLOW_MIN_PAIRS || agree < Math.ceil(voted * 0.75)) return 0;
  // Most strip reads faster than the search: what was read may be aliased. No verdict. (A near strip alone being too
  // fast is normal on a slow frame rate — the farther strips of the same pairs still read true.)
  const edge = f.edge ?? 0;
  if (edge > 0 && edge * 2 > edge + (f.read ?? f.pairs ?? 0)) return 0;
  return f.total > 0 ? 1 : -1;
}

/** Turn the measurements into the Game Quality Score. Every number comes from a measurement. PURE. */
export function scorePlaytest(run: PlaytestRun, replay: GameCodeFacts): PlaytestScore {
  const idle = run.idle ?? 0;
  const threshold = Math.max(STILL_BELOW * 4, idle * 1.5 + 0.3);
  const respondedTo = (run.moves ?? []).filter((m) => m.change > threshold).map((m) => m.label);
  const runs = (run.spread ?? 0) >= 3 ? 100 : (run.spread ?? 0) >= 1 ? 50 : 0;
  // "Still" here is the floor this file already uses for "the same picture" (STILL_BELOW), on BOTH reads:
  // the strictest reading there is, because the cost of a false "your car never moves" is a wrong fix
  // offered on a working game. A road with lane marks, kerbs or scenery changes far more than this the
  // moment it moves (measured: a thin-striped test road gave 0.22 moving and 0 stalled).
  // Q-865: and the second, longer look — after any countdown, start of the hold against its end — saw nothing
  // move either. Without that look there is no verdict: a countdown or a slow car under a fixed camera is a
  // working game, and a false "your car never moves" offers a wrong fix.
  // Q-869: and that look lasted its full length with the page DRAWING — measured: a 9 s 'Get ready' countdown was called
  // stalled by a 2 s look, and a page a loaded machine stops drawing is the same picture whatever the car does.
  const stalledVehicle = replay.driving === true && typeof run.gas === 'number'
    && idle < STILL_BELOW && run.gas < STILL_BELOW
    && typeof run.gasLate === 'number' && run.gasLate < STILL_BELOW
    && (run.gasLateMs ?? 0) >= LATE_MIN_MS && (run.gasLateFrames ?? 0) >= LATE_MIN_FRAMES;
  // The scene first, where there is one (Q-869: positions do not depend on how many frames a loaded machine drew);
  // pixels only where the scene could not say — and never against a scene that said the opposite.
  const scene = replay.driving === true && !stalledVehicle ? sceneVerdict(run.scene) : { faces: null, mirrored: null };
  const road = replay.driving === true && !stalledVehicle ? firmFlow(run.gasFlow) : 0;
  const cameraFacesVehicle = scene.faces ?? road === -1;
  const forwardCamera = scene.faces === false || (scene.faces === null && road === 1);
  const steeringMirrored = scene.mirrored ?? (forwardCamera && firmFlow(run.steerFlow) === -1);
  // A chase camera inside the vehicle's own body shows the player the inside of the train (autopsy 61279465).
  const cameraInsideVehicle = replay.driving === true && replay.cockpit !== true && Array.isArray(run.cameraInside) && run.cameraInside.length === 3;
  const backwards = cameraFacesVehicle || steeringMirrored || cameraInsideVehicle;
  // A driving game whose accelerator moves nothing cannot score as controllable, whatever else answered — nor one
  // whose controls read backwards to the player.
  const responds = Math.min(stalledVehicle || backwards ? 40 : 100,
    respondedTo.length >= 3 ? 100 : respondedTo.length === 2 ? 85 : respondedTo.length === 1 ? 65 : 0);
  const touchThreshold = Math.max(STILL_BELOW * 4, (run.touchIdle ?? 0) * 1.5 + 0.3);
  const touchMoved = (run.touch ?? 0) > touchThreshold;
  const mobile = run.touchSurface === false ? 0 : touchMoved ? 100 : (run.touchControls ?? 0) >= 2 ? 60 : 0;
  const errs = run.errorCount ?? 0;
  const stable = errs === 0 ? 100 : errs <= 2 ? 60 : 20;
  const fps = run.fps ?? 0;
  const smooth = fps >= 45 ? 100 : fps >= 25 ? 85 : fps >= 12 ? 60 : fps >= 5 ? 35 : 10;
  const alive = idle >= STILL_BELOW ? 100 : 60;
  const rep = (replay.progress ? 60 : 0) + (replay.restart ? 40 : 0);
  // S4: feel (≤100 ms = 100, ≥400 ms = 0), progression (the score or level moved in a round), visual (colours and edges).
  const feelMs = typeof run.feelMs === 'number' && run.feelMs >= 0 ? run.feelMs : null;
  const feel = feelMs === null ? 0 : Math.round(Math.max(0, Math.min(100, ((400 - feelMs) / 300) * 100)));
  const progression = run.progression ? (run.progression.advanced ? 100 : 0) : 0;
  const lk = run.looks && typeof run.looks.colors === 'number' && typeof run.looks.edges === 'number' ? run.looks : null;
  const visual = lk ? Math.round(50 * Math.min(1, lk.colors / 24) + 50 * Math.min(1, lk.edges / 0.04)) : 0;
  const dimensions: Record<Dimension, number> = { runs, responds, mobile, stable, smooth, alive, replay: rep, feel, progression, visual };
  // A dimension our own check never reached is NOT a zero (Q-3230): it costs no points and names no defect.
  const unmeasured: Dimension[] = phoneUnmeasured(run) ? ['mobile'] : [];
  // S4's three are kept apart (notMeasured): an old run then reports exactly what it reported before.
  const notMeasured: Dimension[] = [];
  if (feelMs === null) notMeasured.push('feel');
  if (!run.progression) notMeasured.push('progression');
  if (!lk) notMeasured.push('visual');
  const skip = [...unmeasured, ...notMeasured];
  let total = 0, weight = 0;
  for (const d of Object.keys(DIMENSION_WEIGHTS) as Dimension[]) { if (skip.includes(d)) continue; total += dimensions[d] * DIMENSION_WEIGHTS[d]; weight += DIMENSION_WEIGHTS[d]; }
  // The weakest dimension is the one costing the most points, so a tie goes to what matters more.
  let weakest: Dimension = 'responds';
  let worst = -1;
  for (const d of Object.keys(DIMENSION_WEIGHTS) as Dimension[]) {
    if (skip.includes(d)) continue;
    const lost = (100 - dimensions[d]) * DIMENSION_WEIGHTS[d];
    if (lost > worst) { worst = lost; weakest = d; }
  }
  // A car that never moves, or one whose controls read backwards, is THE defect, whichever dimension lost more points on paper.
  if (stalledVehicle || backwards) weakest = 'responds';
  return {
    overall: Math.round(total / weight), dimensions, weakest, respondedTo,
    ...(unmeasured.length ? { unmeasured } : {}),
    ...(notMeasured.length ? { notMeasured } : {}),
    ...(stalledVehicle ? { stalledVehicle: true } : {}),
    ...(cameraFacesVehicle ? { cameraFacesVehicle: true } : {}),
    ...(steeringMirrored ? { steeringMirrored: true } : {}),
    ...(cameraInsideVehicle ? { cameraInsideVehicle: true } : {}),
  };
}

/** The run ended on our clock before the phone stage finished: the phone dimension was not measured (Q-3230). PURE. */
export function phoneUnmeasured(run: PlaytestRun): boolean {
  return run.partial === true && run.ok === true && run.phoneChecked !== true;
}

/** The words for a game that met every GOOD_SCORE condition — a playability verdict, never a graphics one. */
export const PLAYS_WELL = 'Plays well';

/** At or above this, with nothing at zero, a game is reported as playable. */
export const PLAYABLE_SCORE = 75;

/**
 * 🌟 A GOOD GAME, NOT ONLY A PLAYABLE ONE (S4, admin 2026-11-24: "aapke suggestion ke anusar"). "Good" is said ONLY when it
 * is measured: an overall of GOOD_SCORE or more, no measured dimension at zero, the progression actually measured, and
 * every rule the user named that could be checked working. Anything less is "playable", never "good".
 */
export const GOOD_SCORE = 88;
export function isGoodGame(score: PlaytestScore, rules?: ReadonlyArray<{ verdict: string }> | null): boolean {
  const un = [...(score.unmeasured ?? []), ...(score.notMeasured ?? [])];
  if (score.overall < GOOD_SCORE || un.includes('progression')) return false;
  if ((Object.keys(score.dimensions) as Dimension[]).some((d) => !un.includes(d) && score.dimensions[d] === 0)) return false;
  return !(rules ?? []).some((r) => r.verdict === 'not-held');
}

export interface PlaytestVerdict {
  code: 'GAME_PLAYTEST_OK' | 'GAME_PLAYTEST_ISSUES' | 'GAME_PLAYTEST_NOT_RUN';
  severity: 'info' | 'warning';
  message: string;
  autoResolved: boolean;
  score: PlaytestScore | null;
}

const LABEL: Readonly<Record<Dimension, string>> = {
  runs: 'Runs', responds: 'Controls', mobile: 'Phone', stable: 'Stable', smooth: 'Smooth', alive: 'Alive', replay: 'Replay',
  feel: 'Feel', progression: 'Progress', visual: 'Picture detail', // colours and edges counted — never a judgement of how realistic it looks
};

/**
 * A GAME THAT WAS NEVER PLAYED IS SAID SO, AS A WARNING (admin 2026-10-11, build 46e2d74b).
 *
 * 🔴 This line used to be recorded `info` and auto-resolved — the way a pass is recorded. In 46e2d74b the
 * playtest never pressed "Start Race", never found a canvas, and the report filed that beside the passes;
 * nothing anywhere said the racing game had never been played, while the admin found within a minute that
 * its car showed its headlights and steered backwards. A check that could not look is not a check that
 * passed: it stays an open WARNING that names what was not done. It is still OUR instrument, not a defect
 * of the user's app (BuildDiagnostics keeps the code process-only, so it costs the app no health points and
 * no money) — the change is that it can no longer read as fine. One sentence for every way it is reached
 * (the runner's own answer, and the route's timeout or crash), so the two can never drift apart. PURE.
 */
export function playtestNotRunVerdict(why: string): PlaytestVerdict {
  const reason = String(why ?? '').trim().replace(/\.+$/, '') || 'the playtest browser produced no result';
  return {
    code: 'GAME_PLAYTEST_NOT_RUN', severity: 'warning', autoResolved: false, score: null,
    message: `The game was never played — ${reason}. Nothing here shows that it is playable: its controls, its speed and its camera were not checked in a browser.`,
  };
}

/**
 * 🔴 THE THIRD WAY THIS CHECK IS REACHED, WHICH HAD NO SENTENCE (Q-913, autopsy `50378049`, 2026-10-12).
 *
 * `playtestNotRunVerdict` above promises *"one sentence for every way it is reached (the runner's own
 * answer, and the route's timeout or crash), so the two can never drift apart."* There is a THIRD way:
 * **the route never calls it at all.** Its gate is one long `if (…)` with no `else`, so when a condition
 * is false the playtest is silently skipped and the report says nothing.
 *
 * That is the reported build. BlockWorld is a canvas game whose screen stayed DARK; the engine's own
 * measurement for exactly that — `scorePlaytest`'s `runs`, read from the brightness spread of a 48×27
 * sample, which scores 0 for *"blank or a single colour"* — never ran, because the preview address had
 * been discarded (Q-900). **Nothing anywhere said the game had not been played**, so the only account of
 * the dark screen left in the report was the MODEL's own prose — *"normal for a sandbox game, players
 * can move and dig to daylight"* — an explanation standing where a measurement belonged.
 *
 * 🔒 "COULD NOT LOOK" AND "NOT APPLICABLE" ARE DIFFERENT, and conflating them would make this a nag.
 * A project with no canvas game, an import turn, a stopped build, a failed build or the kill switch are
 * NOT APPLICABLE — this returns null and the report stays silent, correctly. A canvas game the route
 * could not play — no preview address, a module turn judged as awaiting its shell, no time left, no
 * command channel — is COULD NOT LOOK, and gets the warning that already exists.
 *
 * PURE.
 */
export function playtestSkipReason(ctx: {
  enabled: boolean;
  buildOk: boolean;
  isCanvasGame: boolean;
  isImportTurn: boolean;
  aborted: boolean;
  hasRunCommand: boolean;
  hasPreviewUrl: boolean;
  awaitsShell: boolean;
  /** The platform completed the whole request itself (platformDoneTurn.ts): the turn ends at typecheck + render proof. */
  platformDone?: boolean;
  timeLeft: boolean;
}): string | null {
  // Not applicable — silence is the honest answer, and a warning here would be a nag.
  if (!ctx.enabled || !ctx.isCanvasGame || !ctx.buildOk || ctx.isImportTurn || ctx.aborted) return null;
  // Could not look — each one names what was missing, never "something went wrong".
  if (!ctx.hasPreviewUrl) return 'no live preview address was available to open the game at';
  if (ctx.awaitsShell) return 'this turn built one project module and the app is assembled by a later one';
  if (ctx.platformDone) return 'the platform made the one change asked for itself, and this turn was finished at the typecheck and the real-browser render, without playing the game';
  if (!ctx.hasRunCommand) return 'this sandbox has no way to run a browser';
  if (!ctx.timeLeft) return 'the build had no time left to play it in';
  return null;
}

/** The report line, with the scorecard. PURE. */
export function playtestVerdict(run: PlaytestRun, replay: GameCodeFacts): PlaytestVerdict {
  if (checkerLacksWebGL(run)) return playtestNotRunVerdict('the checking browser could not create a WebGL context, so this 3D game could not be drawn or played here — that is NavBharatAI\'s checker, not the game');
  if (!run.ok) return playtestNotRunVerdict(run.error || run.diagnostic || '');
  const score = scorePlaytest(run, replay);
  // A new dimension (S4) the run could not measure is left off the card, so an old run reads exactly as before.
  const card = (Object.keys(DIMENSION_WEIGHTS) as Dimension[]).filter((d) => !(score.notMeasured ?? []).includes(d)).map((d) => `${LABEL[d]} ${(score.unmeasured ?? []).includes(d) ? 'not checked' : score.dimensions[d]}`).join(' · ');
  // Said in the head, never as a defect of the game: our check ran out of time, and this is the part it did not reach.
  const unfinishedNote = run.partial && run.unfinished ? ` The check ran out of time while ${run.unfinished}, so ${phoneUnmeasured(run) ? 'play on a phone (touch) was not checked' : 'that part was not checked'} — that is NavBharatAI's check, not the game.` : '';
  const played = score.respondedTo.length ? `it responded to ${score.respondedTo.join(', ')}` : 'it did not respond to the arrows/WASD, Space or a drag';
  const fpsNote = typeof run.fps === 'number' ? `; ${run.fps} fps in the build sandbox's software renderer (a phone's GPU is faster)` : '';
  const pictureNote = typeof run.brightness === 'number' ? `; picture brightness ${run.brightness}/255, contrast ${run.spread ?? 0}` : '';
  const errNote = run.errorCount ? `; ${run.errorCount} error(s) while playing: ${firstPlayError(run)}` : '';
  const anyZero = (Object.keys(score.dimensions) as Dimension[]).some((d) => score.dimensions[d] === 0 && d !== 'replay' && !NEW_DIMENSIONS.includes(d) && !(score.unmeasured ?? []).includes(d)); // S4: the new three decide "good", never "playable"
  const ok = score.overall >= PLAYABLE_SCORE && !anyZero && !score.stalledVehicle && !score.cameraFacesVehicle && !score.steeringMirrored && !score.cameraInsideVehicle;
  /**
   * 🔴 A PROBE THAT COULD NOT LOOK DOES NOT READ AS A PASS (Q-1038) — `playtestNotRunVerdict`'s own
   * principle, one level down. When the page was starved of frames the steering verdict is null, and a
   * null used to be indistinguishable in the report from "this game steers correctly". It is appended to
   * the head rather than changing the score: the probe not running is OUR instrument's problem, not the
   * app's, exactly as the not-run warning says — it costs the app no points and no money, and it can no
   * longer read as fine.
   */
  /**
   * 🔴 AND EVERY OTHER REASON IS SAID TOO (Q-1097). This read `probeStarvedNote` alone — one reason out of
   * five. The other four printed NOTHING, so a game whose steering the scene never read appeared in the
   * report as a game that steers correctly. Only where the scene was actually consulted: a driving game, not
   * stalled, that HAS a three.js scene. Without a scene the pixel flow is the designed path, not a failure,
   * and saying otherwise would be the opposite defect.
   *
   * The starved wording is unchanged on purpose — it is Q-1038's sentence — and the camera half is appended
   * only when its reason DIFFERS, so a starved page still reads exactly as it did.
   */
  const unread = replay.driving === true && !score.stalledVehicle && run.scene
    ? sceneUnread(run.scene)
    : { faces: null, mirrored: null };
  /**
   * 🔴 AND THE SAME SILENCE SURVIVED IN THE BRANCH WITHOUT A SCENE (Q-1141, found 2026-10-18 when the
   * racing probe went red under load for the THIRD time — Q-1038, Q-1132, this).
   *
   * Everything above reads `sceneUnread`, which can only speak when the app HAS a three.js scene. A 2-D
   * canvas game has none, so its camera and steering verdicts come from the PIXEL FLOW
   * (`firmFlow(run.gasFlow)`) — and when that read is starved of frames the verdict is withheld, which is
   * right, and NOTHING was said, which is the very defect Q-1038 and Q-1097 exist to prevent: *a game
   * whose camera was never measured reads in the report exactly like a game whose camera is fine.*
   *
   * 🔑 AND THE SIGNAL FOR IT ALREADY EXISTED AND WAS WIRED TO NOTHING. Q-1132 — my own change — added
   * `flowStarved` / `flowStarvedNote` for precisely this, and a repo-wide search found **no consumer**:
   * not the verdict, not a report, not a test. The lesson this repo already records in
   * `backendDeployWiring.ts` applies to our own instruments too — *a server that returns an honest field
   * has not communicated anything until a caller reads it.*
   *
   * 🔒 IT COSTS THE APP NOTHING, which is Q-1038's principle unchanged: appended to the HEAD, never to the
   * score. Our instrument failing to look is our problem, not the app's — no points, no money.
   * Only where the flow read was the one CONSULTED: a driving game, not stalled, and no scene answer for
   * that axis — otherwise this would claim "not measured" about an axis the scene had just measured.
   */
  const flowConsulted = replay.driving === true && !score.stalledVehicle;
  const sceneSaid = replay.driving === true && !score.stalledVehicle ? sceneVerdict(run.scene) : { faces: null, mirrored: null };
  const gasStarved = flowConsulted && sceneSaid.faces === null && flowStarved(run.gasFlow)
    ? flowStarvedNote(run.gasFlow)
    : null;
  const steerStarved = flowConsulted && sceneSaid.mirrored === null && flowStarved(run.steerFlow)
    ? flowStarvedNote(run.steerFlow)
    : null;
  const starvedNote = [
    unread.mirrored ? ` Steering was not read — ${unread.mirrored}.` : '',
    unread.faces && unread.faces !== unread.mirrored ? ` The camera could not be read from the scene — ${unread.faces}.` : '',
    // Said only when the SCENE did not already say it, so a page is never told twice about one axis.
    gasStarved && !unread.faces ? ` The camera could not be read from the picture — ${gasStarved}.` : '',
    steerStarved && !unread.mirrored && steerStarved !== gasStarved
      ? ` Steering could not be read from the picture — ${steerStarved}.`
      : '',
  ].join('');
  // 2026-11-19: what the play-again, score and sound probes measured — evidence in the head, never points.
  const rc = run.restartCheck;
  const probeNote = [
    typeof run.sounds === 'number' ? ` ${run.sounds} sound(s) played.` : '',
    typeof run.kitScoreStart === 'number' && typeof run.kitScoreEnd === 'number' ? ` Score ${run.kitScoreStart} → ${run.kitScoreEnd} while played.` : '',
    rc?.ended === 'gameover' ? (rc.pressed && rc.after === 'playing' ? ` Play again works ("${rc.pressed}").` : ' Play again did NOT start a new round.') : '',
  ].join('');
  const head = `Game Quality Score ${score.overall}/100 for playability, not graphics (${card}) — played in a real browser: ${played}${fpsNote}${pictureNote}${errNote}.${starvedNote}${probeNote}${unfinishedNote}`;
  // "Good" only when measured (S4): said in the head of a passing run, and only then.
  // 🔴 "A good game" read as a verdict on its GRAPHICS (external Game Maker audit, 2026-11-25): the score never judged how
  // realistic anything looks — only that it runs, answers its controls, plays on a phone and progresses. Said so.
  if (ok) return { code: 'GAME_PLAYTEST_OK', severity: 'info', autoResolved: true, score, message: isGoodGame(score, run.rules) ? `${PLAYS_WELL} — ${head}` : head };
  const fix = score.stalledVehicle ? STALLED_VEHICLE_FIX
    : score.cameraInsideVehicle ? `${CAMERA_INSIDE_VEHICLE_FIX} (measured: inside a ${(run.cameraInside ?? []).join(' × ')} m part of it)`
    : score.cameraFacesVehicle ? CAMERA_FACES_VEHICLE_FIX
      : score.steeringMirrored ? STEERING_MIRRORED_FIX
        : DIMENSION_FIX[score.weakest];
  return { code: 'GAME_PLAYTEST_ISSUES', severity: 'warning', autoResolved: false, score, message: `${head} Weakest: ${LABEL[score.weakest]} — ${fix}` };
}

/** The card's three-way outcome from the code the playtest recorded. One place, so the card and the report agree. PURE. */
export function playtestOutcome(code: string | null | undefined): 'passed' | 'failed' | 'not-run' {
  const c = String(code ?? '').trim();
  if (c === 'GAME_PLAYTEST_OK') return 'passed';
  if (c === 'GAME_PLAYTEST_ISSUES') return 'failed';
  return 'not-run';
}

// 🎯 GAME ENGINE ULTRA PHASE 1 — SCOPE MATCH AS EVIDENCE (gameIntent.ts). The playtest answers "can it be
// played?"; this answers "is it the game that was asked for?" from the code the builder wrote, against the
// features the request NAMED. Never a gate and never a charge: an info line for the admin timeline.
export interface GameScopeVerdict { code: 'GAME_SCOPE_OK' | 'GAME_SCOPE_GAP'; severity: 'info'; message: string; autoResolved: true }
/**
 * 🔴 SINCE THE EXTERNAL GAME MAKER AUDIT (2026-11-25): "OK" only when every named feature is PROVEN — a kit call the running
 * game reaches, or a played action whose state change was observed (gameProof.ts `gameFeatureEvidence`, handed in as
 * `match` by the playtest phase). A feature the code only names is said as NOT VERIFIED, never as present. PURE.
 */
export function gameScopeVerdict(contract: GameScopeContract, files: Record<string, string>, match?: ScopeMatch | null): GameScopeVerdict | null {
  if (!contract) return null;
  const m = match ?? scopeMatch(contract, files);
  const nv = m.notVerified ?? [];
  const proven = m.present.map((f) => (m.evidence?.[f] ? `${f} (${m.evidence[f]})` : f)).join(', ');
  const notVerifiedLine = nv.length ? ` Not verified — the code names ${nv.join(', ')}, but no kit call the game reaches and no played action proved ${nv.length === 1 ? 'it' : 'them'}.` : '';
  if (m.unverified?.length) {
    return { code: 'GAME_SCOPE_GAP', severity: 'info', autoResolved: true,
      message: `Runner requirements retained but NOT functionally verified by this code scan: ${m.unverified.join(', ')}. `
        + `Missing ordinary code signals: ${m.missing.join(', ') || 'none'}.${notVerifiedLine} This is not a gameplay pass, a repair order or a billing verdict.` };
  }
  if (contract.requiredFeatures.length === 0) return null;
  if (m.missing.length === 0 && nv.length === 0) {
    return { code: 'GAME_SCOPE_OK', severity: 'info', autoResolved: true, message: `Every feature the request named is proven: ${proven}.` };
  }
  const missingLine = m.missing.length ? ` The request named ${m.missing.join(', ')}, and the game's own code shows no sign of ${m.missing.length === 1 ? 'it' : 'them'}.` : '';
  return { code: 'GAME_SCOPE_GAP', severity: 'info', autoResolved: true,
    message: `Named features proven: ${proven || 'none'}.${notVerifiedLine}${missingLine} Evidence only.` };
}

// ─── GAME ENGINE ULTRA PHASE 2 — SEED, NON-CANVAS GAMES, STRUCTURED DEFECTS ─────────────────────────────

/** The fixed seed the playtest gives Math.random. `AGENTV3_GAME_PLAYTEST_SEED=off` → null (the game's own randomness). */
export const PLAYTEST_SEED = 20261030;
/** The playtest virtual clock (P2): on unless AGENTV3_GAME_PLAYTEST_CLOCK=off. */
export function playtestVirtualClockEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AGENTV3_GAME_PLAYTEST_CLOCK ?? '').trim().toLowerCase() !== 'off';
}

/** The preview address with ?nbPlaytest=1 added (kept if already there; a #fragment stays at the end). '' stays ''. PURE. */
export function withPlaytestClock(url: string): string {
  const u = String(url ?? '').trim();
  if (!u) return u;
  const hashAt = u.indexOf('#');
  const head = hashAt >= 0 ? u.slice(0, hashAt) : u;
  const hash = hashAt >= 0 ? u.slice(hashAt) : '';
  if (/[?&]nbPlaytest=/.test(head)) return u;
  return head + (head.includes('?') ? '&' : '?') + 'nbPlaytest=1' + hash;
}

export function playtestSeed(env: NodeJS.ProcessEnv = process.env): number | null {
  return String(env.AGENTV3_GAME_PLAYTEST_SEED ?? '').trim().toLowerCase() === 'off' ? null : PLAYTEST_SEED;
}

/**
 * A game drawn in the PAGE, not on a canvas (quiz, card, board, word/number puzzle). The canvas playtest
 * reads pixels of a game surface; it cannot score these, so it must say so rather than stay silent or fake a
 * score. Read from the contract's genre (gameIntent.ts) and from the code. null = not a DOM game. PURE.
 */
export type DomGameKind = 'quiz' | 'card' | 'board' | 'puzzle' | 'action';
const DOM_GAME_CODE: ReadonlyArray<[DomGameKind, RegExp]> = [
  ['quiz', /\b(questions?\s*[:=]|correctAnswer|currentQuestion|quizState)/],
  ['board', /\b(board\s*[:=]\s*\[|checkWinner|isCheckmate|currentPlayer)/],
  ['card', /\b(deck\s*[:=]|shuffleDeck|drawCard|dealCards?)/],
  ['puzzle', /\b(grid\s*[:=]\s*\[|isSolved|checkSolution)/],
];
export function domGameKind(files: Record<string, string>, contract?: GameScopeContract | null): DomGameKind | null {
  if (isCanvasGameProject(files)) return null;
  const g = contract?.genre;
  if (g === 'quiz' || g === 'card' || g === 'board' || g === 'puzzle') return g;
  // BR1951: a runner drawn with DOM elements is still a game, not an app we played.
  if (g && g !== 'unknown') return 'action';
  for (const [path, content] of Object.entries(files || {})) {
    if (/(^|\/)node_modules\//.test(path) || !CODE_FILE.test(path) || typeof content !== 'string') continue;
    if (/(^|\/)src\/(?:game\/(?:core|fx)|audio)\//.test(path)) continue;
    for (const [kind, re] of DOM_GAME_CODE) if (re.test(withoutComments(content))) return kind;
  }
  return null;
}

/** The honest line for a DOM game the canvas playtest does not play: no score, never a pass. PURE. */
export function domGameNotPlayedVerdict(kind: DomGameKind): PlaytestVerdict {
  return {
    code: 'GAME_PLAYTEST_NOT_RUN', severity: 'info', autoResolved: true, score: null,
    message: `This ${kind} game is drawn in the page, not on a game canvas, so the canvas playtest did not play it and gave no Game Quality Score. Its buttons are pressed by the click explorer; a ${kind}-specific playthrough is not built yet.`,
  };
}

/**
 * STRUCTURED DEFECT CODES for Phase 3 (repair) to consume — each from a measurement this file already makes
 * or from an autopsy pattern, never a guess. Evidence only: recorded as one GAME_DEFECTS info line.
 */
export type GameDefectCode =
  | 'GAME_DEFECT_START_STUCK'     // build 46e2d74b / Q-1203: no surface after pressing start
  | 'GAME_DEFECT_BLANK'           // runs = 0: blank or a single colour (Q-913)
  | 'GAME_DEFECT_INPUT_IGNORED'   // runs > 0, responds = 0
  | 'GAME_DEFECT_NO_TOUCH'        // mobile = 0
  | 'GAME_DEFECT_RUNTIME_ERROR'   // uncaught errors while played
  | 'GAME_DEFECT_CAMERA_WRONG'    // Q-861: camera faces the vehicle / steering mirrored
  | 'GAME_DEFECT_VEHICLE_STALLED' // build 46e2d74b: the car never moves
  | 'GAME_DEFECT_MISSING_LAYER'   // autopsy 6a55d939: imports a kit layer that is not on disk
  | 'GAME_DEFECT_RESTART_BROKEN'  // 2026-11-19: after the round ended, no play-again control, or pressing it did not restart
  | 'GAME_DEFECT_SILENT'          // 2026-11-19: the game's code plays sound, and a whole playthrough played none
  | 'GAME_DEFECT_TOUCH_SCROLLS'   // 2026-11-20 (failedbr #2477): a touch handler's preventDefault was ignored (passive listener)
  | 'GAME_DEFECT_TOO_HEAVY'       // 2026-11-21: a frame asks more of the GPU than a budget phone can draw smoothly
  | 'GAME_DEFECT_NOT_SHOWN'       // BR #2535: the game said a model or item the code asked for could not be shown
  | 'GAME_DEFECT_ASK_NOT_MET'     // Kadam 2: what THIS request asked for (enemies, an item in the hand) is not in the played game
  | 'GAME_DEFECT_WORLD_GLITCH';   // game-maker plan P2 item 6: a measured world glitch (gameGeometryProbe.ts worldGlitches)
export interface GameDefect { code: GameDefectCode; evidence: string }

export function playtestDefects(run: PlaytestRun | null, score: PlaytestScore | null, missingLayerPaths: readonly string[] = [], replay?: GameCodeFacts | null): GameDefect[] {
  const out: GameDefect[] = [];
  if (run && !run.ok && run.started && /no game surface/i.test(run.error ?? '')) out.push({ code: 'GAME_DEFECT_START_STUCK', evidence: `pressed "${run.started}", no game surface appeared` });
  if (score) {
    const d = score.dimensions;
    if (d.runs === 0) out.push({ code: 'GAME_DEFECT_BLANK', evidence: 'game surface blank or a single colour' });
    else if (d.responds === 0) out.push({ code: 'GAME_DEFECT_INPUT_IGNORED', evidence: 'picture did not change more with controls than without' });
    if (d.mobile === 0 && !(score.unmeasured ?? []).includes('mobile')) out.push({ code: 'GAME_DEFECT_NO_TOUCH', evidence: 'phone drag/tap changed nothing and no on-screen controls' });
    if (score.cameraFacesVehicle || score.steeringMirrored || score.cameraInsideVehicle) out.push({ code: 'GAME_DEFECT_CAMERA_WRONG', evidence: score.cameraInsideVehicle ? 'the camera sat inside the vehicle\'s own geometry while driving' : score.cameraFacesVehicle ? 'road moved up the screen while driving' : 'view panned left when LEFT was held' });
    if (score.stalledVehicle) out.push({ code: 'GAME_DEFECT_VEHICLE_STALLED', evidence: 'picture still at idle and with the accelerator held' });
  }
  const errs = run ? (run.errorCount ?? run.errors?.length ?? 0) : 0;
  // The site is appended AFTER the message's own cap, so a long message can never cut the file off (Q-2301).
  if (run && errs > 0) out.push({ code: 'GAME_DEFECT_RUNTIME_ERROR', evidence: run.errors?.[0] ? firstPlayError(run) : `${errs} error(s)` });
  const rc = run?.restartCheck;
  if (rc && rc.ended === 'gameover') {
    if (!rc.pressed) out.push({ code: 'GAME_DEFECT_RESTART_BROKEN', evidence: 'the round ended and no Play again / Restart control appeared' });
    else if (rc.after !== 'playing') out.push({ code: 'GAME_DEFECT_RESTART_BROKEN', evidence: `pressed "${rc.pressed}" after the round ended, and the game stayed "${rc.after ?? 'unknown'}"` });
  }
  // Only a real zero from a run that counted (null = an older script or no Web Audio at all) and only for a game whose code plays sound.
  if (run && replay?.sound === true && run.sounds === 0) out.push({ code: 'GAME_DEFECT_SILENT', evidence: 'the game\'s code plays sound, and the whole desktop playthrough played none' });
  if (run?.interventions?.some((t) => /passive event listener/i.test(t))) out.push({ code: 'GAME_DEFECT_TOUCH_SCROLLS', evidence: 'a touch handler called preventDefault on a passive listener, so the browser ignored it — the page can scroll or zoom under the player\'s thumb; add the listener with { passive: false } or give the game area touch-action: none' });
  const heavy = run ? tooHeavyForBudgetPhones(run.load) : null;
  if (heavy) out.push({ code: 'GAME_DEFECT_TOO_HEAVY', evidence: heavy });
  if (run?.notShown?.length) out.push({ code: 'GAME_DEFECT_NOT_SHOWN', evidence: run.notShown.slice(0, 3).join(' · ') });
  if (missingLayerPaths.length > 0) out.push({ code: 'GAME_DEFECT_MISSING_LAYER', evidence: `imports kit files not on disk: ${missingLayerPaths.slice(0, 5).join(', ')}` });
  return out;
}

/**
 * WHAT A BUDGET PHONE DRAWS SMOOTHLY (2026-11-21, admin plan: "smooth on cheap Android phones"). The playtest's own frame
 * rate is measured in the sandbox's SOFTWARE renderer, which says little about a phone's GPU. What does carry over is how
 * much each frame asks for: separate draws (each one a fixed cost on a phone's driver) and triangles. A cheap Android GPU
 * holds about this much at 30+ frames a second; past it the game stutters on the phones most players in India hold.
 */
export const BUDGET_PHONE = { calls: 300, triangles: 600_000 } as const;

/** The evidence when a measured frame is over the budget-phone limit, else null (null load: not measured). PURE. */
export function tooHeavyForBudgetPhones(load: PlaytestRun['load']): string | null {
  if (!load || !Number.isFinite(load.calls) || !Number.isFinite(load.triangles)) return null;
  const over: string[] = [];
  if (load.calls > BUDGET_PHONE.calls) over.push(`${load.calls} draw calls a frame (a budget phone keeps up with about ${BUDGET_PHONE.calls})`);
  if (load.triangles > BUDGET_PHONE.triangles) over.push(`${Math.round(load.triangles / 1000)}k triangles a frame (about ${BUDGET_PHONE.triangles / 1000}k)`);
  return over.length ? over.join(' and ') : null;
}

/** The admin line for GAME_DEFECTS ('' when none). PURE. */
export function gameDefectsMessage(defects: readonly GameDefect[]): string {
  if (defects.length === 0) return '';
  return `Game defects measured (evidence, not a gate): ${defects.map((d) => `${d.code} — ${d.evidence}`).join('; ')}.`;
}

/** The kit layer files the project imports but does not have (gameRecipeLayers.ts). PURE. */
export function missingKitLayerPaths(files: Record<string, string>): string[] {
  try { return [...missingLayerFiles(files, new Set(Object.keys(files || {}))).keys()]; } catch { return []; }
}

/**
 * 🔴 "NOT ON DISK" MUST BE ASKED OF THE DISK (failedbr #2494, 2026-11-22). The playtest's file map is the saved
 * copy read back at turn start plus this turn's writes — and on #2494 that saved copy was missing five kit files
 * the sandbox still had (EDIT_BASE_PARTIAL, KIT_REFRESH_BLOCKED "changed in the sandbox"). The production build
 * compiled, so the files were there; the playtest still recorded GAME_DEFECT_MISSING_LAYER and the release gate
 * went RED on it. Every kit layer the map says is missing is read from the sandbox first and added to the map,
 * so the layer check, the scope match and the code facts all judge the project that actually runs. A path the
 * sandbox cannot read stays missing — a real missing layer is still found. Bounded: a few rounds, since a file
 * read back can import a further layer. Never throws.
 */
export async function withKitLayersFromDisk(
  files: Record<string, string>,
  read: (path: string) => Promise<string | null | undefined>,
  maxRounds = 4,
): Promise<Record<string, string>> {
  const out: Record<string, string> = { ...(files || {}) };
  const tried = new Set<string>();
  for (let round = 0; round < maxRounds; round++) {
    const wanted = missingKitLayerPaths(out).filter((p) => !tried.has(p));
    if (wanted.length === 0) break;
    let added = 0;
    for (const p of wanted) {
      tried.add(p);
      try {
        const text = await read(p);
        if (typeof text === 'string') { out[p] = text; added++; }
      } catch { /* unreadable: it stays missing */ }
    }
    if (added === 0) break;
  }
  return out;
}

/** The first error a playthrough hit, with where it was thrown when its stack names an app file (Q-2301). */
export function firstPlayError(run: { errors?: string[]; errorStacks?: string[] }): string {
  const text = String(run.errors?.[0] ?? '').slice(0, 160);
  return text ? locatedErrorText({ text, stack: run.errorStacks?.[0] }) : '';
}
