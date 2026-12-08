/**
 * NB-10: the free starter playtest bench saw the ready Flappy starter die about a second after the player pressed Play.
 * The menu button's mouse-down is a window Mouse0 press, which the kit's Input maps to 'attack', and the Flappy update
 * treated 'attack' as a flap — so the bird flew and fell before the player did anything. Space / up and a tap on the
 * game (onTap) still flap.
 */
import { describe, it, expect } from 'vitest';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';

function flappySource(): string {
  const files = generateGameRuntime(undefined, { puzzleStarters: ['flappy'] } as never).files;
  const path = Object.keys(files).find((p) => /flappy/i.test(p));
  expect(path, 'flappy starter file').toBeTruthy();
  return files[path!];
}

describe('the ready Flappy starter', () => {
  it('does not treat the mouse attack press (the Play button click) as a flap', () => {
    const src = flappySource();
    const line = src.split('\n').find((l) => l.includes('this.flapQueued ||'));
    expect(line).toBeTruthy();
    expect(line).not.toContain("wasPressed('attack')");
  });

  it('still flaps on Space / up and on a tap on the game', () => {
    const src = flappySource();
    const line = src.split('\n').find((l) => l.includes('this.flapQueued ||'))!;
    expect(line).toContain("wasPressed('jump')");
    expect(line).toContain("wasPressed('up')");
    expect(src).toMatch(/protected onTap\(\): void \{ this\.flapQueued = true; \}/);
  });
});
