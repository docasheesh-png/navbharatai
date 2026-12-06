// 📱 P6 E10 step 2: a NEW build of a Left / Right genre (platformer, runner, fighting, sports) may get Left / Right pads on a
// phone through its own src/game/ui/touchLayoutChoice.ts. Every game ships that file NEUTRAL ({} = today's joystick), so an
// existing game — including one a kit refresh brings up to date — keeps exactly today's controls.
import { describe, it, expect } from 'vitest';
import ts from 'typescript';
import { generateGameShell, TOUCH_LAYOUT_CHOICE, TOUCH_LAYOUT_CHOICE_PATH } from '../src/server/lib/GameShellGenerator';
import { generateGameRuntime } from '../src/server/lib/GameRuntimeGenerator';
import {
  genreTouchLayoutEnabled, padsTouchLayoutChoice, planNewBuildTouchLayoutChoice, touchLayoutChoiceContent,
} from '../src/server/lib/touchLayoutChoiceWriter';
import { planKitRefresh } from '../src/server/lib/gameRecipeLayers';
import { isPlatformSeededFile } from '../src/server/AgentV3/platformAuthored';

const shell = generateGameShell().files;
const TOUCH = shell['src/game/ui/touchControls.ts'];
const runtime = generateGameRuntime().files;

function load(src: string, globals: Record<string, unknown>, deps: Record<string, unknown> = {}): Record<string, any> {
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = { exports: {} as Record<string, any> };
  const names = Object.keys(globals);
  new Function('module', 'exports', 'require', ...names, js)(mod, mod.exports, (id: string) => deps[id], ...names.map((n) => globals[n]));
  return mod.exports;
}

class FakeEl {
  children: FakeEl[] = [];
  classes = new Set<string>();
  style: Record<string, string> = {};
  attrs: Record<string, string> = {};
  textContent = '';
  parent: FakeEl | null = null;
  listeners: Record<string, Array<(e: unknown) => void>> = {};
  constructor(public tag = 'div') {}
  classList = {
    add: (...c: string[]) => c.forEach((x) => this.classes.add(x)),
    remove: (...c: string[]) => c.forEach((x) => this.classes.delete(x)),
    contains: (c: string) => this.classes.has(c),
    toggle: (c: string, on?: boolean) => { const want = on ?? !this.classes.has(c); if (want) this.classes.add(c); else this.classes.delete(c); return want; },
  };
  get className() { return [...this.classes].join(' '); }
  set className(v: string) { this.classes = new Set(v.split(/\s+/).filter(Boolean)); }
  appendChild(c: FakeEl) { c.parent = this; this.children.push(c); return c; }
  append(...cs: FakeEl[]) { cs.forEach((c) => this.appendChild(c)); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  getAttribute(k: string) { return this.attrs[k] ?? null; }
  removeAttribute(k: string) { delete this.attrs[k]; }
  addEventListener(t: string, f: (e: unknown) => void) { (this.listeners[t] ||= []).push(f); }
  removeEventListener() {}
  setPointerCapture() {}
  releasePointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  contains() { return false; }
  insertBefore(c: FakeEl) { return this.appendChild(c); }
  replaceChildren() { this.children = []; }
  find(cls: string): FakeEl | undefined {
    if (this.classes.has(cls)) return this;
    for (const c of this.children) { const hit = c.find(cls); if (hit) return hit; }
    return undefined;
  }
}

function mount(choice: Record<string, unknown>, options: Record<string, unknown> = {}) {
  const doc = { createElement: (t: string) => new FakeEl(t), addEventListener: () => {}, removeEventListener: () => {}, hidden: false, head: new FakeEl('head'), body: new FakeEl('body') };
  const win = Object.assign(new FakeEl('window'), { matchMedia: () => ({ matches: true }) });
  const globals = { document: doc, window: win, getComputedStyle: (el: FakeEl) => ({ position: el.style.position || 'static' }), navigator: { maxTouchPoints: 5 }, localStorage: { getItem: () => null, setItem: () => {} } };
  const events = load(runtime['src/game/core/events.ts'], globals);
  const strings = load(runtime['src/game/core/strings.ts'], globals, { './events': events });
  const { Input } = load(runtime['src/game/core/input.ts'], globals);
  const mod = load(TOUCH, globals, { '../core/strings': strings, './touchLayoutChoice': { touchLayoutChoice: choice } });
  const container = new FakeEl('div');
  const tc = new mod.TouchControls(container, new Input(new FakeEl('canvas')), options);
  return { tc, root: container.find('nbg-tc')!, mod };
}

describe('the choice file', () => {
  it('ships with the touch controls, neutral', () => {
    expect(shell[TOUCH_LAYOUT_CHOICE_PATH]).toBe(TOUCH_LAYOUT_CHOICE);
    expect(TOUCH_LAYOUT_CHOICE).toContain("export const touchLayoutChoice: { movement?: 'pads'; buttons?: Array<{ action: string; label: string }> } = {};");
    expect(TOUCH).toContain("import { touchLayoutChoice } from './touchLayoutChoice';");
    expect(TOUCH).not.toMatch(/import\.meta\.glob\s*(?:<[^>]*>)?\s*\(/);
  });
  it('the pads content differs from neutral only by the movement value', () => {
    expect(padsTouchLayoutChoice()).toBe(TOUCH_LAYOUT_CHOICE.replace('= {};', "= { movement: 'pads' };"));
  });
});

describe('the generated controls read the choice', () => {
  it('neutral choice: no pads class (today\'s joystick)', () => {
    const { root, mod } = mount({});
    expect(mod.chosenTouchMovement()).toBeNull();
    expect(root.classList.contains('pads')).toBe(false);
  });
  it('pads choice: the pads class is on, the drive class is not', () => {
    const { root } = mount({ movement: 'pads' });
    expect(root.classList.contains('pads')).toBe(true);
    expect(root.classList.contains('drive')).toBe(false);
  });
  it('a game that chose its own layout keeps it', () => {
    const { root } = mount({ movement: 'pads' }, { layout: 'drive' });
    expect(root.classList.contains('drive')).toBe(true);
    expect(root.classList.contains('pads')).toBe(false);
  });
  it('an unknown value is today\'s joystick', () => {
    const { root } = mount({ movement: 'sideways' });
    expect(root.classList.contains('pads')).toBe(false);
  });
});

describe('the platform writes pads only for a NEW build of a Left / Right genre', () => {
  it('new build, platformer, neutral file → pads', () => {
    // Step 3: a platformer also gets its own action button (Jump) instead of Attack / Jump / Use / Run.
    expect(planNewBuildTouchLayoutChoice('new_build', 'platformer', TOUCH_LAYOUT_CHOICE)?.content)
      .toBe(touchLayoutChoiceContent({ movement: 'pads', buttons: [{ action: 'jump', label: 'Jump' }] }));
  });
  it('edit turn → never', () => {
    expect(planNewBuildTouchLayoutChoice('edit_existing', 'platformer', TOUCH_LAYOUT_CHOICE)).toBeNull();
  });
  it('a genre that is not Left / Right → never', () => {
    // Step 3: puzzle (tap) and shooter get their own action buttons; racing (drive pads) and unknown keep the kit of today.
    expect(planNewBuildTouchLayoutChoice('new_build', 'puzzle', TOUCH_LAYOUT_CHOICE)?.content).toBe(touchLayoutChoiceContent({ buttons: [] }));
    expect(planNewBuildTouchLayoutChoice('new_build', 'shooter', TOUCH_LAYOUT_CHOICE)?.content)
      .toBe(touchLayoutChoiceContent({ buttons: [{ action: 'aim', label: 'Aim' }, { action: 'attack', label: 'Fire' }, { action: 'reload', label: 'Reload' }] }));
    expect(planNewBuildTouchLayoutChoice('new_build', 'racing', TOUCH_LAYOUT_CHOICE)).toBeNull();
    expect(planNewBuildTouchLayoutChoice('new_build', 'unknown', TOUCH_LAYOUT_CHOICE)).toBeNull();
  });
  it('a choice file somebody changed, or absent → never', () => {
    expect(planNewBuildTouchLayoutChoice('new_build', 'platformer', `${TOUCH_LAYOUT_CHOICE}\n// mine`)).toBeNull();
    expect(planNewBuildTouchLayoutChoice('new_build', 'platformer', null)).toBeNull();
  });
  it('flag: default ON, =off kills', () => {
    expect(genreTouchLayoutEnabled({})).toBe(true);
    expect(genreTouchLayoutEnabled({ AGENTV3_GENRE_TOUCH_LAYOUT: 'off' })).toBe(false);
    expect(planNewBuildTouchLayoutChoice('new_build', 'platformer', TOUCH_LAYOUT_CHOICE, false)).toBeNull();
  });
});

describe('platform bookkeeping', () => {
  it('neutral and pads choice files are platform-written; an edited one is the user\'s', () => {
    expect(isPlatformSeededFile(TOUCH_LAYOUT_CHOICE_PATH, TOUCH_LAYOUT_CHOICE)).toBe(true);
    expect(isPlatformSeededFile(TOUCH_LAYOUT_CHOICE_PATH, padsTouchLayoutChoice())).toBe(true);
    expect(isPlatformSeededFile(TOUCH_LAYOUT_CHOICE_PATH, `${padsTouchLayoutChoice()}// mine`)).toBe(false);
  });
});

describe('migration: a kit refresh never gives an existing game the pads', () => {
  it('a refresh writes at most the NEUTRAL choice file', () => {
    const plan = planKitRefresh(shell);
    const w = plan.write[TOUCH_LAYOUT_CHOICE_PATH];
    if (w !== undefined) expect(w).toBe(TOUCH_LAYOUT_CHOICE);
    const withoutChoice = { ...shell };
    delete withoutChoice[TOUCH_LAYOUT_CHOICE_PATH];
    const plan2 = planKitRefresh(withoutChoice);
    const w2 = plan2.write[TOUCH_LAYOUT_CHOICE_PATH];
    if (w2 !== undefined) expect(w2).toBe(TOUCH_LAYOUT_CHOICE);
  });
});

describe('per-genre action buttons (E10 step 3)', () => {
  const buttonsOf = (choice: Record<string, unknown>, options: Record<string, unknown> = {}) => {
    const { root } = mount(choice, options);
    const box = root.find('nbg-tc-buttons')!;
    return box.children.filter((c) => c.classes.has('nbg-tc-btn')).map((c) => `${c.attrs['data-action']}/${c.textContent}`);
  };
  it('neutral choice: the kit\'s buttons of today', () => {
    expect(buttonsOf({})).toEqual(['attack/Attack', 'jump/Jump', 'interact/Use', 'sprint/Run']);
  });
  it('a shooter choice: Aim, Fire, Reload', () => {
    expect(buttonsOf({ buttons: [{ action: 'aim', label: 'Aim' }, { action: 'attack', label: 'Fire' }, { action: 'reload', label: 'Reload' }] }))
      .toEqual(['aim/Aim', 'attack/Fire', 'reload/Reload']);
  });
  it('an empty list: no action buttons', () => {
    expect(buttonsOf({ buttons: [] })).toEqual([]);
  });
  it('a malformed list: the kit\'s buttons of today', () => {
    expect(buttonsOf({ buttons: [{ action: 3 }] })).toEqual(['attack/Attack', 'jump/Jump', 'interact/Use', 'sprint/Run']);
  });
  it('a game that chose its own buttons keeps them', () => {
    expect(buttonsOf({ buttons: [] }, { buttons: [{ action: 'jump', label: 'Jump' }] })).toEqual(['jump/Jump']);
  });
});
