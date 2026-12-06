/**
 * 📱 PER-GENRE TOUCH LAYOUT FOR NEW BUILDS ONLY (game-maker plan P6, E10 step 2). Every game ships the neutral
 * src/game/ui/touchLayoutChoice.ts ({} = today's joystick). This plans writing { movement: 'pads' } into that file for a NEW
 * build whose genre is played with Left / Right pads (platformer, runner, fighting, sports). It never plans anything for an
 * edit turn, and only when the file is byte-exact the neutral kit version: a file somebody changed is left alone.
 * Kill switch AGENTV3_GENRE_TOUCH_LAYOUT=off.
 */
import { TOUCH_LAYOUT_CHOICE, TOUCH_LAYOUT_CHOICE_PATH } from './GameShellGenerator';
import { genreTouchPlan, KIT_DEFAULT_TOUCH_PLAN_BUTTONS } from '../AgentV3/genreTouchPlan';
const GENRE_FAMILIES: readonly GenreFamily[] = [...new Set<GenreFamily>([...GENRE_REGISTRY.map((r) => r.family), 'unknown'])];
import { GENRE_REGISTRY, type GenreFamily } from '../AgentV3/genreRegistry';

export { TOUCH_LAYOUT_CHOICE_PATH };

/** Default ON (owner rule: game-maker switches on, =off kills). PURE (reads env). */
export function genreTouchLayoutEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return String(env.AGENTV3_GENRE_TOUCH_LAYOUT ?? '').trim().toLowerCase() !== 'off';
}

/** The neutral choice's last line, the one a platform choice replaces. */
const NEUTRAL_DECL_RE = /export const touchLayoutChoice: \{[^\n]*\} = \{\};/;

export interface TouchChoiceValue {
  movement?: 'pads';
  buttons?: Array<{ action: string; label: string }>;
}

/** The choice file content for a value. The comments of the neutral file stay. PURE. */
export function touchLayoutChoiceContent(value: TouchChoiceValue): string {
  const parts: string[] = [];
  if (value.movement === 'pads') parts.push("movement: 'pads'");
  if (value.buttons) parts.push(`buttons: [${value.buttons.map((b) => `{ action: ${JSON.stringify(b.action)}, label: ${JSON.stringify(b.label)} }`).join(', ')}]`);
  const literal = parts.length ? `{ ${parts.join(', ')} }` : '{}';
  return TOUCH_LAYOUT_CHOICE.replace(NEUTRAL_DECL_RE, (m) => m.replace(/= \{\};$/, `= ${literal};`));
}

/** The choice file content that asks for Left / Right pads. PURE. */
export function padsTouchLayoutChoice(): string {
  return touchLayoutChoiceContent({ movement: 'pads' });
}

/** Every choice content the platform itself may write (for platform-authored detection). PURE. */
export function platformTouchLayoutChoices(): string[] {
  // { movement: 'pads' } alone: written by E10 step 2 (#4702) for new Left / Right builds.
  const out = new Set<string>([padsTouchLayoutChoice()]);
  for (const family of GENRE_FAMILIES) {
    const v = newBuildTouchChoice(family);
    if (v) out.add(touchLayoutChoiceContent(v));
  }
  return [...out];
}

/**
 * What a NEW build of this family should choose, or null when the kit of today is already right for it:
 *   • Left / Right families → movement 'pads';
 *   • the family's own action buttons, when they differ from today's Attack / Jump / Use / Run;
 *   • drive families keep the kit's own drive pads and buttons (nothing written);
 *   • an unknown family keeps the kit of today.
 * PURE.
 */
export function newBuildTouchChoice(family: GenreFamily): TouchChoiceValue | null {
  if (family === 'unknown') return null;
  const plan = genreTouchPlan(family);
  if (plan.movement === 'drive-pads') return null;
  const value: TouchChoiceValue = {};
  if (plan.movement === 'left-right-pads') value.movement = 'pads';
  const same = plan.buttons.length === KIT_DEFAULT_TOUCH_PLAN_BUTTONS.length
    && plan.buttons.every((b, i) => b.action === KIT_DEFAULT_TOUCH_PLAN_BUTTONS[i].action && b.label === KIT_DEFAULT_TOUCH_PLAN_BUTTONS[i].label);
  if (!same) value.buttons = plan.buttons.map((b) => ({ action: b.action, label: b.label }));
  return value.movement || value.buttons ? value : null;
}

/**
 * The write for a new build, or null: not a new build, flag off, the family keeps the kit of today, the choice file
 * is absent, or it is not exactly the neutral kit content. PURE.
 */
export function planNewBuildTouchLayoutChoice(
  intent: string | null | undefined,
  family: GenreFamily,
  currentChoice: string | null | undefined,
  enabled: boolean = genreTouchLayoutEnabled(),
): { path: string; content: string } | null {
  if (!enabled || intent !== 'new_build') return null;
  if (currentChoice !== TOUCH_LAYOUT_CHOICE) return null;
  const value = newBuildTouchChoice(family);
  if (!value) return null;
  const content = touchLayoutChoiceContent(value);
  if (content === TOUCH_LAYOUT_CHOICE) return null;
  return { path: TOUCH_LAYOUT_CHOICE_PATH, content };
}
