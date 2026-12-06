/**
 * NB-10: the free starter playtest bench scored Controls from PICTURES, so a small player in a big scene (or a game whose
 * picture changes by itself) came back "did not respond" although the read-only state hook (window.__nbGame.state()) showed
 * the game answered. The bench now reads the state hook around each control and around the phone touch test, leaves out the
 * parts of the state that move by themselves, and plays games drawn in the page (quiz, idle, farming) by clicking their own
 * buttons. Production playtest code is untouched.
 */
import { describe, it, expect } from 'vitest';
import {
  changedPaths, stateEvidence, benchVerdictFromState, instrumentPlaytestForState, domProbeScript, parseDomProbe, domVerdict,
} from '../scripts/starter-playtest-bench';
import { gamePlaytestModule, gamePlaytestConfig } from '../src/server/AgentV3/gamePlaytest';

const platformer = (px: number, py: number, enemyX: number) => ({
  status: 'playing', score: 0, player: { x: px, y: py, z: 0 }, actors: [{ kind: 'enemy', position: { x: enemyX, y: 179, z: 0 } }],
});

describe('state hook evidence', () => {
  it('lists the leaf paths that differ', () => {
    expect(changedPaths(platformer(80, 177, 565), platformer(80, 107, 586))).toEqual(['actors[0].position.x', 'player.y']);
  });

  it('credits a control that moved the player even when an enemy walks by itself (platformer)', () => {
    const ev = stateEvidence({
      idleBefore: platformer(80, 177, 565),
      idleAfter: platformer(80, 177, 566),
      steps: [
        { label: 'up / W', before: platformer(80, 177, 566), after: platformer(80, 107, 586) },
        { label: 'left / A', before: platformer(80, 116, 593), after: platformer(80, 116, 593) },
      ],
      phone: { before: platformer(80, 177, 544), after: platformer(80, 177, 593) },
    });
    expect(ev.hook).toBe(true);
    expect(ev.idleChangedPaths).toEqual(['actors[0].position.x']);
    expect(ev.respondedTo).toEqual(['up / W']);
    expect(ev.respondedPaths?.['up / W']).toEqual(['player.y']);
    // The phone touch only saw the enemy walk, which happens by itself: not a phone response.
    expect(ev.phoneResponded).toBe(false);
  });

  it('does not credit a snake that only crawled forward by itself', () => {
    const s = (x: number, dir: string, status = 'playing') => ({ status, score: 0, snake: { head: { x, y: 10 }, dir } });
    const ev = stateEvidence({
      idleBefore: s(8, 'right'), idleAfter: s(11, 'right'),
      steps: [{ label: 'right / D', before: s(11, 'right'), after: s(14, 'right') }],
    });
    expect(ev.respondedTo).toEqual([]);
  });

  it('ignores timer fields', () => {
    expect(changedPaths({ score: 1, timeLeft: 10 }, { score: 1, timeLeft: 9 })).toEqual([]);
  });

  it('reports no hook when the page has none', () => {
    expect(stateEvidence({ idleBefore: null, idleAfter: null, steps: [{ label: 'Space', before: null, after: null }] }).hook).toBe(false);
    expect(stateEvidence(null).hook).toBe(false);
  });
});

describe('bench verdict from the state hook', () => {
  const score = (responds: number, mobile: number, alive = 100) => ({
    overall: 0, dimensions: { runs: 100, responds, mobile, stable: 100, smooth: 100, alive, replay: 100, feel: 0, progression: 0, visual: 64 },
    notMeasured: ['feel', 'progression', 'visual'],
  });
  const ev = (respondedTo: string[], phone: boolean | null) => ({ hook: true, idleChangedPaths: [], idleChanged: false, respondedTo, phoneResponded: phone });

  it('turns a picture-only Controls 0 into played OK when the state hook saw the answer and the score reaches 75', () => {
    const r = benchVerdictFromState('played-issues', { ...score(0, 100, 60), overall: 75 }, ev(['up / W'], false));
    expect(r.cleared).toEqual(['responds']);
    expect(r.dimensions?.responds).toBe(65);
    expect(r.overall).toBeGreaterThanOrEqual(75);
    expect(r.verdict).toBe('played-ok');
  });

  it('keeps issues when the Phone score is still 0 or the score stays under 75', () => {
    const r = benchVerdictFromState('played-issues', { ...score(0, 0), overall: 60 }, ev(['Space'], false));
    expect(r.cleared).toEqual(['responds']);
    expect(r.verdict).toBe('played-issues');
  });

  it('never turns not played into a pass and never clears without evidence', () => {
    expect(benchVerdictFromState('not-played', score(0, 0), ev(['Space'], true)).verdict).toBe('not-played');
    expect(benchVerdictFromState('played-issues', score(0, 0), ev([], false)).cleared).toEqual([]);
  });
});

describe('state probe in the bench copy of the playtest', () => {
  it('adds the state snapshots to the generated playtest module and leaves it valid JavaScript', () => {
    const m = gamePlaytestModule(gamePlaytestConfig('http://127.0.0.1:1/') as never, "import playwright from 'playwright';\nconst { chromium } = playwright;");
    const r = instrumentPlaytestForState(m);
    expect(r.ok).toBe(true);
    expect(r.module).toContain('out.nbState = nbState');
    expect(r.module).toContain('nbState.steps.push');
    // The watchdog's partial exit (clock ran out after the keyboard stage) carries the snapshots too.
    const partialAt = r.module.indexOf('partial: true, unfinished: out.stage');
    expect(partialAt).toBeGreaterThan(0);
    expect(r.module.slice(Math.max(0, partialAt - 200), partialAt)).toContain('out.nbState = nbState');
    expect(instrumentPlaytestForState('nothing here').ok).toBe(false);
  });
});

describe('games drawn in the page', () => {
  it('generates a valid probe script that clicks page buttons and reads the state hook', () => {
    const s = domProbeScript('http://127.0.0.1:1/', 'playwright', undefined);
    expect(s).toContain('window.__nbGame');
    expect(s).toContain('NB_DOM_PROBE:');
  });

  it('scores played OK only when a desktop click and a phone tap changed the state, with no page errors', () => {
    const ok = parseDomProbe('noise\nNB_DOM_PROBE:' + JSON.stringify({
      hook: true, idleChangedPaths: [], clicks: [{ button: 'Earn coins', changed: true, paths: ['idle.coins'] }],
      phone: { idleChangedPaths: [], taps: [{ button: 'Earn coins', changed: true, paths: ['idle.taps'] }] }, errors: [],
    }));
    expect(domVerdict(ok).verdict).toBe('played-ok');
    const noPhone = parseDomProbe('NB_DOM_PROBE:' + JSON.stringify({
      hook: true, idleChangedPaths: [], clicks: [{ button: 'Empty plot', changed: true, paths: ['farm.planted'] }],
      phone: { idleChangedPaths: [], taps: [{ button: 'Empty plot', changed: false, paths: [] }] }, errors: [],
    }));
    expect(domVerdict(noPhone).verdict).toBe('played-issues');
    expect(domVerdict(null).verdict).toBe('not-played');
  });
});

describe('second bench pass: quick phone swipe, hide-and-seek counting, physics ground click', () => {
  const mod = () => gamePlaytestModule(gamePlaytestConfig('http://127.0.0.1:1/') as never, "import playwright from 'playwright';\nconst { chromium } = playwright;");

  it('adds a quick phone swipe (touch to lift well under 800 ms) before the phone snapshot, for every starter', () => {
    const r = instrumentPlaytestForState(mod());
    expect(r.ok).toBe(true);
    const swipeAt = r.module.indexOf('quick swipes (up, then left) dispatched INSIDE the page');
    expect(swipeAt).toBeGreaterThan(0);
    expect(swipeAt).toBeLessThan(r.module.indexOf('nbState.phone = { before:'));
    // Dispatched inside the page (no CDP round trips), so touch-to-lift is a few ms.
    expect(r.module).toContain("new PointerEvent(type, { bubbles: true");
    expect(r.module).toContain('await nbSwipe(0, -120);');
    expect(r.module).toContain('await nbSwipe(-120, 0);');
    expect(r.module).not.toContain('Counting…');
    expect(r.module).not.toContain("step('ground click'");
  });

  it('waits past the hide-and-seek counting phase on the desktop and the phone page only when asked', () => {
    const r = instrumentPlaytestForState(mod(), { waitForCounting: true });
    expect(r.ok).toBe(true);
    expect(r.module.split('wait past the "Counting…" phase').length - 1).toBe(2);
    expect(r.module).toContain('await page.evaluate(');
    expect(r.module).toContain('await mp.evaluate(');
  });

  it('adds a ground-click control for the physics sandbox only when asked', () => {
    const r = instrumentPlaytestForState(mod(), { groundClicks: true });
    expect(r.ok).toBe(true);
    const at = r.module.indexOf("step('ground click'");
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(r.module.indexOf('  out.moves = moves;'));
  });
});
