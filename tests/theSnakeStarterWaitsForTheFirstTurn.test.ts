/**
 * NB-10: the free starter playtest bench saw the ready Snake starter run into the right wall about 1.5 s after Play
 * (8 cells at 0.16 s a step), before the player touched a key. The snake now waits where it is until the first turn
 * (an arrow / WASD or a swipe), and says so on the board. Play again waits again.
 */
import { describe, it, expect } from 'vitest';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';

function snakeSource(): string {
  const files = generateGameRuntime(undefined, { puzzleStarters: ['snake'] } as never).files;
  const path = Object.keys(files).find((p) => /snake/i.test(p));
  expect(path, 'snake starter file').toBeTruthy();
  return files[path!];
}

describe('the ready Snake starter', () => {
  it('does not move after Play until the first turn', () => {
    const src = snakeSource();
    expect(src).toContain('private waitingForTurn = true;');
    const update = src.slice(src.indexOf('protected update(dt: number): void {'), src.indexOf('private stepOnce'));
    expect(update).toContain('if (this.waitingForTurn) return;');
    expect(update.indexOf('if (this.waitingForTurn) return;')).toBeLessThan(update.indexOf('this.timer += dt;'));
  });

  it('the first turn (also straight ahead) starts it; the opposite way does not', () => {
    const src = snakeSource();
    const turn = src.slice(src.indexOf('private turn(d: Dir): void {'), src.indexOf('protected onSwipe'));
    expect(turn).toContain('if (d === OPPOSITE[last]) return;');
    expect(turn).toContain('this.waitingForTurn = false;');
    expect(turn.indexOf('this.waitingForTurn = false;')).toBeLessThan(turn.indexOf('if (d === last) return;'));
  });

  it('waits again after Play again, and shows a start hint while it waits', () => {
    const src = snakeSource();
    const reset = src.slice(src.indexOf('protected reset(): void {'), src.indexOf('private placeFood'));
    expect(reset).toContain('this.waitingForTurn = true;');
    expect(src).toContain('if (this.waitingForTurn && state.status === \'playing\') {');
    expect(src).toContain('Press an arrow or swipe to start');
  });
});
