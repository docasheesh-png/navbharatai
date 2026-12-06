/**
 * 📱 TOUCH CONTROLS PER GENRE (game-maker plan P6, E10). The genre registry already says which controls a family is played
 * with (defaultControls: direction, jump, fire, aim…). This module turns that list into the on-screen touch layout a phone
 * should show for that family, so the kit does not put a joystick and Attack / Jump / Use / Run on every game alike:
 *   • platformer, sports-basketball, sports-cricket, sports, fighting → Left / Right pads (no joystick) + the
 *     family's own buttons (Jump; Shoot; Attack / Block…);
 *   • racing, simulator → the drive pads the kit already has (Left / Right + Brake / Gas);
 *   • shooter, fps, tps, battle-royale, rpg, horror, voxel, football, snake (four ways) → joystick + the family's buttons;
 *   • a family the registry cannot place (unknown) keeps the kit's layout of today: joystick + Attack, Jump, Use, Run;
 *   • runner → Left / Right (lane change) + Jump / Slide;
 *   • tap families (puzzle, board, card, quiz, idle, strategy, tower defense, rhythm, rts, archery) → no movement control.
 * A button is named by an ACTION the runtime already knows (jump, attack, aim, reload, interact, sprint, up, down…), so a
 * touch button drives the same action as the keyboard.
 *
 * PURE and read-only: nothing calls it yet. It is the one table later steps use to lay the touch controls out per genre,
 * behind a flag. Real-phone measurement needs a device farm (owner decision) and is not part of this.
 */
import { genreRegistryRow, type GenreFamily } from './genreRegistry';

export type TouchMovement = 'joystick' | 'left-right-pads' | 'drive-pads' | 'none';

export interface TouchButtonPlan {
  /** The runtime action this button presses. */
  action: string;
  label: string;
}

export interface GenreTouchPlan {
  family: GenreFamily;
  movement: TouchMovement;
  /** Buttons under the right thumb, in order. */
  buttons: TouchButtonPlan[];
}

/** Registry control word → the runtime action (and label) a touch button presses. Words with no button are movement. */
const BUTTON_FOR_CONTROL: Readonly<Record<string, TouchButtonPlan>> = {
  jump: { action: 'jump', label: 'Jump' },
  slide: { action: 'down', label: 'Slide' },
  fire: { action: 'attack', label: 'Fire' },
  shoot: { action: 'attack', label: 'Shoot' },
  attack: { action: 'attack', label: 'Attack' },
  aim: { action: 'aim', label: 'Aim' },
  reload: { action: 'reload', label: 'Reload' },
  block: { action: 'block', label: 'Block' },
  interact: { action: 'interact', label: 'Use' },
  action: { action: 'attack', label: 'Action' },
  pass: { action: 'interact', label: 'Pass' },
  place: { action: 'interact', label: 'Place' },
  break: { action: 'attack', label: 'Break' },
  'shot-timing': { action: 'attack', label: 'Shot' },
  release: { action: 'attack', label: 'Shoot' },
};

const LEFT_RIGHT_FAMILIES: ReadonlySet<string> = new Set(['platformer', 'sports', 'sports-basketball', 'sports-cricket', 'fighting', 'runner']);
const DRIVE_FAMILIES: ReadonlySet<string> = new Set(['racing', 'simulator']);
const NO_MOVEMENT_FAMILIES: ReadonlySet<string> = new Set(['puzzle', 'board', 'card', 'quiz', 'idle', 'strategy', 'tower-defense', 'rhythm', 'rts']);

/** The kit's layout today (joystick + Attack, Jump, Use, Run): what a family the registry cannot place keeps. */
export const KIT_DEFAULT_TOUCH_PLAN_BUTTONS: readonly TouchButtonPlan[] = [
  { action: 'attack', label: 'Attack' }, { action: 'jump', label: 'Jump' }, { action: 'interact', label: 'Use' }, { action: 'sprint', label: 'Run' },
];

/** The touch layout a phone should show for a genre family. An unknown family keeps the kit's layout of today. PURE. */
export function genreTouchPlan(family: GenreFamily): GenreTouchPlan {
  if (family === 'unknown') return { family, movement: 'joystick', buttons: KIT_DEFAULT_TOUCH_PLAN_BUTTONS.map((b) => ({ ...b })) };
  const controls = genreRegistryRow(family).defaultControls;
  const movement: TouchMovement = DRIVE_FAMILIES.has(family) ? 'drive-pads'
    : LEFT_RIGHT_FAMILIES.has(family) ? 'left-right-pads'
      : NO_MOVEMENT_FAMILIES.has(family) ? 'none'
        : controls.includes('joystick') || controls.includes('direction') ? 'joystick' : 'none';
  const buttons: TouchButtonPlan[] = [];
  if (movement !== 'drive-pads') {
    for (const c of controls) {
      const b = BUTTON_FOR_CONTROL[c];
      if (b && !buttons.some((x) => x.action === b.action)) buttons.push({ ...b });
    }
  }
  return { family, movement, buttons };
}
