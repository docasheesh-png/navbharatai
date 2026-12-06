/**
 * 📱 PER-GENRE TOUCH LAYOUT FOR NEW BUILDS ONLY (game-maker plan P6, E10 step 2). Every game ships the neutral
 * src/game/ui/touchLayoutChoice.ts ({} = today's joystick). This plans writing { movement: 'pads' } into that file for a NEW
 * build whose genre is played with Left / Right pads (platformer, runner, fighting, sports). It never plans anything for an
 * edit turn, and only when the file is byte-exact the neutral kit version: a file somebody changed is left alone.
 * Kill switch AGENTV3_GENRE_TOUCH_LAYOUT=off.
 */
import { TOUCH_LAYOUT_CHOICE, TOUCH_LAYOUT_CHOICE_PATH } from './GameShellGenerator';
import { genreTouchPlan } from '../AgentV3/genreTouchPlan';
import type { GenreFamily } from '../AgentV3/genreRegistry';

export { TOUCH_LAYOUT_CHOICE_PATH };

/** Default ON (owner rule: game-maker switches on, =off kills). PURE (reads env). */
export function genreTouchLayoutEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return String(env.AGENTV3_GENRE_TOUCH_LAYOUT ?? '').trim().toLowerCase() !== 'off';
}

/** The choice file content that asks for Left / Right pads. PURE. */
export function padsTouchLayoutChoice(): string {
  return TOUCH_LAYOUT_CHOICE.replace('export const touchLayoutChoice: { movement?: \'pads\' } = {};', "export const touchLayoutChoice: { movement?: 'pads' } = { movement: 'pads' };");
}

/**
 * The write for a new build, or null: not a new build, flag off, the genre does not use Left / Right pads, the choice file
 * is absent, or it is not exactly the neutral kit content. PURE.
 */
export function planNewBuildTouchLayoutChoice(
  intent: string | null | undefined,
  family: GenreFamily,
  currentChoice: string | null | undefined,
  enabled: boolean = genreTouchLayoutEnabled(),
): { path: string; content: string } | null {
  if (!enabled || intent !== 'new_build') return null;
  if (genreTouchPlan(family).movement !== 'left-right-pads') return null;
  if (currentChoice !== TOUCH_LAYOUT_CHOICE) return null;
  const content = padsTouchLayoutChoice();
  if (content === TOUCH_LAYOUT_CHOICE) return null;
  return { path: TOUCH_LAYOUT_CHOICE_PATH, content };
}
