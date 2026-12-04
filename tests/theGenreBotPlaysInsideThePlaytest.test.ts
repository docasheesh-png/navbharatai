// 🤖 THE GENRE BOT RUNS INSIDE THE PLAYTEST (game-maker plan P2, E3 items 3 and 5; owner-approved 2026-12-04).
//
// The playtest script carries the genre's scripted bot (P2d) for the request, plays it on the desktop page while the round
// is in play, and reports the read-only state snapshot (P2b) before and after. Node turns that into an ADVISORY line: a bot
// that did not run, or a check that could not be read, is "not verified", never "failed".

import { describe, it, expect } from 'vitest';
import { gamePlaytestScript, genreBotForRequest, genreBotMessage } from '../src/server/AgentV3/gamePlaytest';
import { GENRE_BOT_SCRIPT } from '../src/server/AgentV3/genreBotScript';

const moduleOf = (script: string) => script.slice(script.indexOf('\n') + 1, script.lastIndexOf('\nNBAI_EOF'));

describe('which bot the playtest carries', () => {
  it('a shooter request → the fps/shooter bot; a racing request → the racing bot', () => {
    expect(genreBotForRequest('make a first person shooter game with enemies')?.family).toBe('fps');
    expect(genreBotForRequest('make a car racing game')?.family).toBe('racing');
  });
  it('not a game, no request, or switched off → no bot', () => {
    expect(genreBotForRequest('build a portfolio website')).toBeNull();
    expect(genreBotForRequest('')).toBeNull();
    expect(genreBotForRequest(null)).toBeNull();
    expect(genreBotForRequest('make a first person shooter game', { AGENTV3_GAME_GENRE_BOT: 'off' })).toBeNull();
  });
  it('the script embeds the bot only when there is one, and is valid JavaScript', () => {
    const withBot = moduleOf(gamePlaytestScript('http://localhost:5173/', { request: 'make a first person shooter game with enemies' }));
    const noBot = moduleOf(gamePlaytestScript('http://localhost:5173/'));
    expect(withBot).toMatch(/"genreBot":\{"family":"fps"/);
    expect(noBot).toMatch(/"genreBot":null/);
    expect(withBot).toContain('async function genreBot(page, bot)');
    expect(() => new Function(`return (async () => { ${withBot.replace(/^import .*$/m, '')} })`)).not.toThrow();
  });
  it('the bot runs at the END of the desktop stage, while the page is still open (after the Play again check)', () => {
    // Existing stage-order guards (aPlaytestThatRanOutOfTimeKeepsWhatItMeasured) pin the stages between the keyboard
    // stage and the Play again check, so the bot goes last on the desktop page. If the Play again check ended the round
    // and nothing restarted it, the bot reports "not in play" → not verified, never failed.
    const m = moduleOf(gamePlaytestScript('http://localhost:5173/', { request: 'make a car racing game' }));
    const botAt = m.indexOf('out.genreBot = await genreBot(page, cfg.genreBot)');
    const endAt = m.indexOf('window.__nbKit.endRound()');
    const closeAt = m.indexOf('await ctx.close();');
    expect(botAt).toBeGreaterThan(endAt);
    expect(botAt).toBeLessThan(closeAt);
  });
});

// ── The browser-side bot, driven with a fake Playwright page ─────────────────────────────────────
type Snap = Record<string, unknown>;
function fakePage(opts: { snaps: Array<Snap | null>; search?: string; framesPerPoll?: number; hasHook?: boolean; restartLabel?: string | null }) {
  const log: string[] = [];
  let frames = 0;
  let reads = 0;
  const page = {
    evaluate: async (fn: (...a: unknown[]) => unknown) => {
      const src = fn.toString();
      if (src.includes("typeof window.__nbGame.state === 'function'")) return opts.hasHook !== false;
      if (src.includes('querySelectorAll')) { if (opts.restartLabel) log.push('press ' + opts.restartLabel); return opts.restartLabel ?? null; }
      if (src.includes('window.__nbGame.state()')) { const s = opts.snaps[Math.min(reads, opts.snaps.length - 1)]; reads++; return s; }
      if (src.includes('window.__nb.frames')) { frames += opts.framesPerPoll ?? 1; return frames; }
      if (src.includes('nbPlaytest=1')) return /nbPlaytest=1/.test(opts.search ?? '');
      return null;
    },
    keyboard: { down: async (k: string) => { log.push('down ' + k); }, up: async (k: string) => { log.push('up ' + k); } },
    mouse: { move: async () => { log.push('look'); } },
    viewportSize: () => ({ width: 1280, height: 720 }),
    waitForTimeout: async () => { /* instant */ },
  };
  return { page, log };
}

function loadBot(cfg: Record<string, unknown>, proofT0 = Date.now()) {
  return new Function('cfg', 'proofT0', `${GENRE_BOT_SCRIPT}; return genreBot;`)(cfg, proofT0) as (page: unknown, bot: unknown) => Promise<Record<string, unknown>>;
}

const BOT = { family: 'fps', adapter: 'shooter', steps: [{ keys: ['KeyW'], steps: 3 }, { keys: ['KeyF'], look: { dx: 40, dy: 0 }, steps: 3 }], checks: ['enemy-hurt-or-down'] };

describe('the browser-side bot', () => {
  it('holds each step\'s keys and releases them; reads the snapshot before and after', async () => {
    const { page, log } = fakePage({ snaps: [{ status: 'playing', enemies: 3 }, { status: 'playing', enemies: 2 }], search: '?nbPlaytest=1' });
    const r = await loadBot({ budgetMs: 90000 })(page, BOT);
    expect(r.ran).toBe(true);
    expect(r.clock).toBe('playtest');
    expect(r.before).toMatchObject({ enemies: 3 });
    expect(r.after).toMatchObject({ enemies: 2 });
    expect(log).toEqual(['down KeyW', 'up KeyW', 'down KeyF', 'look', 'look', 'up KeyF']);
    expect(r.stepsRun).toBe(6);
  });

  it('a round not in play → not run, with the reason; no key is pressed', async () => {
    const { page, log } = fakePage({ snaps: [{ status: 'menu' }] });
    const r = await loadBot({ budgetMs: 90000 })(page, BOT);
    expect(r.ran).toBe(false);
    expect(String(r.why)).toMatch(/not in play/);
    expect(log).toEqual([]);
  });

  it('P2f: a round already over → the bot presses Play again once, then plays and says so', async () => {
    const { page, log } = fakePage({ snaps: [{ status: 'gameover' }, { status: 'playing', enemies: 3 }, { status: 'playing', enemies: 2 }], restartLabel: 'Play again' });
    const r = await loadBot({ budgetMs: 90000 })(page, BOT);
    expect(r).toMatchObject({ ran: true, restarted: 'Play again' });
    expect(log[0]).toBe('press Play again');
    expect(r.before).toMatchObject({ status: 'playing', enemies: 3 });
    expect(genreBotMessage(r as never)).toMatch(/pressed "Play again" to start a round/);
  });

  it('P2f: pressing Play again did not start a round → not run, said, no movement key pressed', async () => {
    const { page, log } = fakePage({ snaps: [{ status: 'gameover' }, { status: 'gameover' }], restartLabel: 'Restart' });
    const r = await loadBot({ budgetMs: 90000 })(page, BOT);
    expect(r.ran).toBe(false);
    expect(String(r.why)).toMatch(/even after pressing "Restart"/);
    expect(log).toEqual(['press Restart']);
  });

  it('no state hook (older kit) → not run', async () => {
    const { page } = fakePage({ snaps: [null], hasHook: false });
    const r = await loadBot({ budgetMs: 90000 })(page, BOT);
    expect(r).toMatchObject({ ran: false });
    expect(String(r.why)).toMatch(/no read-only state hook/);
  });

  it('too little budget left → skipped, said', async () => {
    const { page, log } = fakePage({ snaps: [{ status: 'playing' }] });
    const r = await loadBot({ budgetMs: 90000 }, Date.now() - 70000)(page, BOT);
    expect(r.ran).toBe(false);
    expect(String(r.why)).toMatch(/budget/);
    expect(log).toEqual([]);
  });
});

describe('the advisory line', () => {
  it('held / not-held / not-verified in words; a bot that did not run is not verified', () => {
    expect(genreBotMessage({ ran: true, family: 'fps', adapter: 'shooter', clock: 'playtest', before: { enemies: 3 }, after: { enemies: 2 } })).toMatch(/advisory\): works — enemy-hurt-or-down — works/);
    expect(genreBotMessage({ ran: true, family: 'fps', before: { enemies: 3 }, after: { enemies: 3 } })).toMatch(/does NOT work — enemy-hurt-or-down — does NOT work/);
    expect(genreBotMessage({ ran: true, family: 'fps', before: {}, after: {} })).toMatch(/could not be checked/);
    expect(genreBotMessage({ ran: false, family: 'fps', why: 'skipped: too little of the playtest budget was left' })).toMatch(/not verified — skipped/);
    expect(genreBotMessage(null)).toBe('');
  });
});
