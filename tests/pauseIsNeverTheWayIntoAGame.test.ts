/**
 * PAUSE IS NEVER THE WAY INTO A GAME (failedbr #2571, #2572, #2573, #2576, #2577, #2578 — 2026-12-08).
 *
 * Six racing builds in a row scored "Controls 0 — holding the accelerator moved nothing" and the release gate refused
 * them. The game was fine. The click explorer had pressed "Pause" on the already-running race and seen a "Resume"
 * button appear (its record, verbatim: `OK "Pause" — it responded` / `OK "Resume" (on the "Pause" screen)`).
 * `opensGameSession` read that as proof "Pause" was the way into the game, `startLabelRank` ranked a vouched label
 * above every exclusion, and the playtest pressed "Pause" first — then held the accelerator on a paused game.
 */
import { describe, it, expect } from 'vitest';
import {
  IN_GAME_ONLY, startLabelRank, opensGameSession, startLabelsFromExplore, gamePlaytestConfig, gamePlaytestModule,
} from '../src/server/AgentV3/gamePlaytest';

// The explorer's presses on BR #2578, as its record shows them.
const BR2578_PRESSES = [
  { label: 'Pause', verdict: 'ok', changed: true, kind: 'press' },
  { label: 'Resume', verdict: 'ok', changed: true, kind: 'press', via: 'Pause' },
];

describe('a control that only works inside a running game is never pressed to start it', () => {
  it('🔴 BR #2578: the explorer\'s "Pause" → "Resume" is not evidence that "Pause" starts the game', () => {
    expect(opensGameSession('Pause', BR2578_PRESSES)).toBe(false);
    expect(startLabelsFromExplore(BR2578_PRESSES)).toEqual([]);
  });

  it('🔴 a vouched label is still refused when it is an in-game control (it used to rank 3, above every exclusion)', () => {
    for (const label of ['Pause', 'PAUSE', '⏸', '⏸ Pause', 'Paused', 'Respawn', 'Quit Game', 'Exit Race', 'Leave Match', 'Game Over']) {
      expect([label, startLabelRank(label, [label])]).toEqual([label, 0]);
    }
  });

  it('the ways in still work: start words, a label the explorer saw open a game, and Resume on a pause menu', () => {
    expect(startLabelRank('Start Race')).toBe(2);
    expect(startLabelRank('Enter Battleground', ['Enter Battleground'])).toBe(3);
    expect(startLabelRank('Resume')).toBe(2);
    expect(startLabelsFromExplore([
      { label: 'Enter Battleground', verdict: 'ok', changed: true, kind: 'press' },
      { label: 'Quit Game', verdict: 'ok', changed: true, kind: 'press', via: 'Enter Battleground' },
    ])).toEqual(['Enter Battleground']);
  });

  it('the pattern does not catch ordinary words that merely contain the letters', () => {
    for (const label of ['Start Race', 'Pausanias quiz', 'Spawn point editor', 'Play', 'Overtake']) expect(IN_GAME_ONLY.test(label)).toBe(false);
  });

  it('🔒 the in-browser runner gets the same rule and applies it before a vouched label', () => {
    const cfg = gamePlaytestConfig('http://127.0.0.1:1/', null, ['Pause']) as { start: { inGame: string; inGameFlags: string; known: string[] } };
    expect(new RegExp(cfg.start.inGame, cfg.start.inGameFlags).test('Pause')).toBe(true);
    const mod = gamePlaytestModule(cfg as Record<string, unknown>);
    expect(mod).toMatch(/const rank = never\.test\(t\) \|\| inGame\.test\(t\) \? 0 : known\.has\(t\.toLowerCase\(\)\) \? 3/);
  });
});
