/**
 * 🤖 THE GENRE BOT, RUN INSIDE THE PLAYTEST (game-maker plan P2, E3 items 3 and 5; owner-approved 2026-12-04).
 *
 * The browser script the playtest runs (gamePlaytest.ts) gets this function as source text. It plays the genre's
 * scripted bot (genrePlaytestBot.ts) on the desktop page and reads the read-only snapshot (window.__nbGame.state(),
 * P2b) before and after. It only MEASURES: the verdict is computed in Node by judgeGenreBot and recorded as an
 * advisory line — never scored, never a gate.
 *
 * TIME IS COUNTED IN LOGIC STEPS. On the playtest clock (P2a, ?nbPlaytest=1) the kit's loop runs one 1/60 s step per
 * rendered frame, so the bot waits for rendered frames (window.__nb.frames, counted by the playtest's frame counter);
 * on the real clock a step is 1/60 s of real time. Either way a step never waits longer than its cap.
 *
 * Budget: the bot runs only while at least GENRE_BOT_RESERVE_MS of the playtest budget is left for the later stages
 * (score, sound, play again, rules, phone); otherwise it is skipped and says so.
 *
 * Plain JavaScript inside a template string (no backticks, no ${...}).
 */

/** Milliseconds of the playtest budget kept for the stages after the bot. */
export const GENRE_BOT_RESERVE_MS = 30_000;
/** The longest one bot step waits (ms). */
export const GENRE_BOT_STEP_CAP_MS = 4_000;

export const GENRE_BOT_SCRIPT = String.raw`
// 🤖 GENRE BOT (P2): plays the genre's scripted bot and reads window.__nbGame.state() before and after. Measures only.
async function genreBot(page, bot) {
  const t0 = Date.now();
  const budget = Number(cfg.budgetMs) || 60000;
  const left = budget - (t0 - proofT0);
  if (left < (Number(cfg.genreBotReserveMs) || 30000) + 3000) return { ran: false, family: bot && bot.family, why: 'skipped: too little of the playtest budget was left' };
  const has = await page.evaluate(() => !!(window.__nbGame && typeof window.__nbGame.state === 'function')).catch(() => false);
  if (!has) return { ran: false, family: bot && bot.family, why: 'the game has no read-only state hook (window.__nbGame) — an older kit or not a kit game' };
  const read = () => page.evaluate(() => { try { return window.__nbGame.state(); } catch (e) { return null; } }).catch(() => null);
  const frames = () => page.evaluate(() => (window.__nb && typeof window.__nb.frames === 'number' ? window.__nb.frames : null)).catch(() => null);
  const clock = await page.evaluate(() => /[?&]nbPlaytest=1(&|$)/.test(location.search)).catch(() => false);
  let before = await read();
  if (!before) return { ran: false, family: bot && bot.family, why: 'the state hook could not be read' };
  // P2f: the bot runs after the Play again check, which may have ended the round. If the round is over, the bot presses
  // the visible Play again / Restart control (or a start control) once, as a player would, and looks again.
  let restarted = null;
  if (before.status !== 'playing') {
    restarted = await page.evaluate((pats) => {
      const restart = new RegExp(pats.restart, 'i');
      const start = new RegExp(pats.start, pats.startFlags);
      const never = new RegExp(pats.never, pats.neverFlags);
      const visible = [];
      for (const el of document.querySelectorAll('button, [role=button]')) {
        const b = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        if (b.width < 8 || b.height < 8 || st.display === 'none' || st.visibility === 'hidden') continue;
        const text = ((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim();
        if (!text || never.test(text)) continue;
        visible.push({ el, text });
      }
      const pick = visible.find((v) => restart.test(v.text)) || visible.find((v) => start.test(v.text));
      if (!pick) return null;
      pick.el.click();
      return pick.text.slice(0, 40);
    }, { restart: cfg.restartPattern || 'play\\s*again|restart|retry', start: (cfg.start && cfg.start.any) || '(?!)', startFlags: (cfg.start && cfg.start.flags) || 'iu', never: (cfg.start && cfg.start.never) || '(?!)', neverFlags: (cfg.start && cfg.start.neverFlags) || 'i' }).catch(() => null);
    if (restarted) { await page.waitForTimeout(800); before = await read(); }
    if (!before || before.status !== 'playing') return { ran: false, family: bot && bot.family, restarted, why: 'the round was not in play (status ' + (before && before.status) + ')' + (restarted ? ' even after pressing "' + restarted + '"' : ' and no Play again / start control was found'), before };
  }
  const cap = Number(cfg.genreBotStepCapMs) || 4000;
  const held = [];
  let stepsRun = 0;
  try {
    for (const s of bot.steps) {
      const n = Math.max(1, Math.floor(Number(s.steps) || 1));
      for (const k of s.keys || []) { await page.keyboard.down(k).catch(() => {}); held.push(k); }
      if (s.look && (s.look.dx || s.look.dy)) {
        const vp = page.viewportSize() || { width: 1280, height: 720 };
        await page.mouse.move(vp.width / 2, vp.height / 2).catch(() => {});
        await page.mouse.move(vp.width / 2 + (Number(s.look.dx) || 0), vp.height / 2 + (Number(s.look.dy) || 0), { steps: 5 }).catch(() => {});
      }
      const f0 = clock ? await frames() : null;
      const s0 = Date.now();
      for (;;) {
        await page.waitForTimeout(50);
        const waited = Date.now() - s0;
        if (waited >= cap) break;
        if (clock && f0 !== null) { const f = await frames(); if (f !== null && f - f0 >= n) break; }
        else if (waited >= n * 1000 / 60) break;
      }
      for (const k of s.keys || []) { await page.keyboard.up(k).catch(() => {}); }
      held.length = 0;
      stepsRun += n;
      if (budget - (Date.now() - proofT0) < (Number(cfg.genreBotReserveMs) || 30000)) break;
    }
  } finally {
    for (const k of held) await page.keyboard.up(k).catch(() => {});
  }
  const after = await read();
  return { ran: true, family: bot.family, adapter: bot.adapter, before, after, restarted, stepsRun, clock: clock ? 'playtest' : 'real', ms: Date.now() - t0 };
}
`;
