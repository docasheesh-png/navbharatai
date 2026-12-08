/**
 * 📱 Game-maker plan P6 (E10): each genre family gets its own phone touch layout, read from the genre registry's controls.
 * Read-only: nothing calls the plan yet, so no existing game changes. Real-phone measurement (device farm) is an owner
 * decision and not tested here.
 */
import { describe, expect, it } from 'vitest';
import { genreTouchPlan, KIT_DEFAULT_TOUCH_PLAN_BUTTONS } from '../src/server/AgentV3/genreTouchPlan';
import { GENRE_REGISTRY } from '../src/server/AgentV3/genreRegistry';

const actions = (f: Parameters<typeof genreTouchPlan>[0]) => genreTouchPlan(f).buttons.map((b) => b.action);
const KNOWN_ACTIONS = new Set(['up', 'down', 'left', 'right', 'jump', 'sprint', 'interact', 'attack', 'aim', 'reload', 'crouch', 'block']);

describe('each genre gets its own touch layout', () => {
  it('a platformer: Left / Right pads and Jump, no joystick', () => {
    expect(genreTouchPlan('platformer')).toEqual({ family: 'platformer', movement: 'left-right-pads', buttons: [{ action: 'jump', label: 'Jump' }] });
  });
  it('a shooter / FPS: joystick with Fire and Aim', () => {
    expect(genreTouchPlan('fps').movement).toBe('joystick');
    expect(actions('fps')).toEqual(['attack', 'aim']);
    expect(actions('shooter')).toEqual(['aim', 'attack', 'reload']);
  });
  it('a fighting game: pads with Attack and Block', () => {
    expect(genreTouchPlan('fighting').movement).toBe('left-right-pads');
    expect(actions('fighting')).toEqual(['attack', 'block']);
  });
  it('racing and simulators: the drive pads, no extra buttons', () => {
    for (const f of ['racing', 'simulator'] as const) expect(genreTouchPlan(f)).toEqual({ family: f, movement: 'drive-pads', buttons: [] });
  });
  it('tap games: no movement control', () => {
    for (const f of ['puzzle', 'board', 'card', 'quiz', 'idle', 'strategy', 'tower-defense', 'rhythm', 'rts'] as const) {
      expect(genreTouchPlan(f).movement, f).toBe('none');
    }
  });
  it('snake moves four ways: a joystick, not Left / Right only', () => {
    expect(genreTouchPlan('snake').movement).toBe('joystick');
  });
  it('a family the registry cannot place keeps the kit layout of today', () => {
    expect(genreTouchPlan('unknown')).toEqual({ family: 'unknown', movement: 'joystick', buttons: [...KIT_DEFAULT_TOUCH_PLAN_BUTTONS] });
  });
  it('every family has a plan; every button presses an action the runtime knows, never twice', () => {
    for (const r of GENRE_REGISTRY) {
      const p = genreTouchPlan(r.family);
      expect(p.family).toBe(r.family);
      for (const b of p.buttons) expect(KNOWN_ACTIONS.has(b.action), `${r.family} ${b.action}`).toBe(true);
      expect(new Set(p.buttons.map((b) => b.action)).size, r.family).toBe(p.buttons.length);
    }
  });
});
