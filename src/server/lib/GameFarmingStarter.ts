/**
 * 🌾 THE FARMING STARTER (game-maker plan, remaining canonical games: farming).
 *
 * A ready farming game, written by generate_game_runtime ONLY for a farming / kheti request drawn flat: a field of plots, pick a
 * seed (wheat, tomato, corn, pumpkin), tap an empty plot to plant it (seeds cost coins), watch it grow in real time (it keeps
 * growing while the game is closed), tap a ripe crop to harvest and sell it, buy more plots with coins. Coins are kept by the
 * runtime's economy (core/economy.ts), the field is saved on the device. Plain DOM, big tap targets, bilingual labels (English and
 * Hindi). PLAY COINS ONLY.
 *
 * The file is source text for the user's project. Plain TypeScript inside a template string (no backticks, no dollar-brace).
 */

export const FARMING_STARTER_PATH = 'src/game/farming/FarmingGame.ts';

export const FARMING_STARTER = String.raw`// 🌾 THE FARMING STARTER — a ready farming game. Pick a seed, tap an empty plot to plant it (seeds cost coins), watch it grow in
// real time (it keeps growing while the game is closed), tap a ripe crop to harvest and sell it, buy more plots with coins. Coins
// are kept by the runtime's economy (core/economy.ts), the field is saved on the device. PLAY COINS ONLY. Plain DOM: big tap
// targets, bilingual labels (English and Hindi).
import { economy } from '../core/economy';

export interface FarmCrop {
  id: string;
  name: string;
  nameHi: string;
  icon: string;
  /** Coins to plant one. */
  seedCost: number;
  /** Coins for harvesting one. */
  sellPrice: number;
  /** Seconds to grow. */
  growSeconds: number;
}

export interface FarmingGameOptions {
  title?: string;
  crops?: FarmCrop[];
  /** Plots open at the start. Default 6. */
  startPlots?: number;
  /** Plots in the field at most. Default 12. */
  maxPlots?: number;
  /** Coins at the very start (a new farm). Default 30. */
  startCoins?: number;
  id?: string;
}

export const FARM_CROPS: FarmCrop[] = [
  { id: 'wheat', name: 'Wheat', nameHi: 'गेहूँ', icon: '🌾', seedCost: 5, sellPrice: 12, growSeconds: 15 },
  { id: 'tomato', name: 'Tomato', nameHi: 'टमाटर', icon: '🍅', seedCost: 12, sellPrice: 30, growSeconds: 40 },
  { id: 'corn', name: 'Corn', nameHi: 'मक्का', icon: '🌽', seedCost: 25, sellPrice: 70, growSeconds: 90 },
  { id: 'pumpkin', name: 'Pumpkin', nameHi: 'कद्दू', icon: '🎃', seedCost: 60, sellPrice: 190, growSeconds: 240 },
];

interface Plot { crop: string | null; plantedAt: number }

const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

export class FarmingGame {
  private readonly crops: FarmCrop[];
  private readonly maxPlots: number;
  private readonly saveKey: string;
  private plots: Plot[] = [];
  private unlocked = 6;
  private selected: string;
  private harvested = 0;
  private readonly wrap: HTMLDivElement;
  private readonly coinsEl: HTMLDivElement;
  private readonly field: HTMLDivElement;
  private readonly seedBar: HTMLDivElement;
  private readonly message: HTMLDivElement;
  private readonly shop: HTMLButtonElement;
  private tick = 0;
  private disposed = false;
  private readonly cleanups: Array<() => void> = [];

  constructor(root: HTMLElement, options: FarmingGameOptions = {}) {
    this.crops = (options.crops && options.crops.length ? options.crops : FARM_CROPS).filter((c) => c && c.id);
    this.maxPlots = Math.max(1, Math.floor(options.maxPlots ?? 12));
    this.unlocked = Math.min(this.maxPlots, Math.max(1, Math.floor(options.startPlots ?? 6)));
    this.selected = this.crops[0] ? this.crops[0].id : '';
    this.saveKey = 'nb-farm:' + (options.id ?? 'farm');
    economy.setup({ id: options.id ?? 'farm', items: [], startCoins: Math.max(0, Math.floor(options.startCoins ?? 30)) });
    this.load();

    this.wrap = document.createElement('div');
    this.wrap.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;padding:12px;box-sizing:border-box;overflow-y:auto;background:#ecfccb;color:#1a2e05;font:600 16px ' + FONT + ';touch-action:manipulation';
    root.style.position = root.style.position || 'relative';
    root.appendChild(this.wrap);

    const top = document.createElement('div');
    top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px';
    const title = document.createElement('div');
    title.style.cssText = 'font:800 24px ' + FONT;
    title.textContent = '🌾 ' + (options.title ?? 'My Farm · मेरा खेत');
    this.coinsEl = document.createElement('div');
    this.coinsEl.style.cssText = 'font:800 20px ' + FONT + ';background:#fef9c3;border-radius:999px;padding:6px 14px';
    top.append(title, this.coinsEl);

    this.seedBar = document.createElement('div');
    this.seedBar.style.cssText = 'display:flex;gap:8px;overflow-x:auto;padding-bottom:4px';

    this.field = document.createElement('div');
    this.field.style.cssText = 'display:grid;grid-template-columns:repeat(3, 1fr);gap:10px';

    this.message = document.createElement('div');
    this.message.style.cssText = 'min-height:22px;text-align:center;color:#3f6212';

    this.shop = document.createElement('button');
    this.shop.type = 'button';
    this.shop.style.cssText = 'font:700 17px ' + FONT + ';padding:12px;border-radius:12px;border:0;cursor:pointer;background:#65a30d;color:#fff';
    this.shop.addEventListener('click', () => this.buyPlot());

    this.wrap.append(top, this.seedBar, this.field, this.message, this.shop);
    this.renderSeeds();
    this.render();
    this.tick = window.setInterval(() => this.render(), 500);
    this.installHook();
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(this.saveKey);
      const v = raw ? JSON.parse(raw) as { plots?: Plot[]; unlocked?: number; harvested?: number } : null;
      if (v && Array.isArray(v.plots)) this.plots = v.plots.map((p) => ({ crop: typeof p.crop === 'string' ? p.crop : null, plantedAt: Number(p.plantedAt) || 0 }));
      if (v && typeof v.unlocked === 'number') this.unlocked = Math.min(this.maxPlots, Math.max(this.unlocked, Math.floor(v.unlocked)));
      if (v && typeof v.harvested === 'number') this.harvested = Math.max(0, Math.floor(v.harvested));
    } catch { /* no storage or broken save: a fresh farm */ }
    while (this.plots.length < this.maxPlots) this.plots.push({ crop: null, plantedAt: 0 });
    this.plots = this.plots.slice(0, this.maxPlots);
  }

  private save(): void {
    try { localStorage.setItem(this.saveKey, JSON.stringify({ plots: this.plots, unlocked: this.unlocked, harvested: this.harvested })); } catch { /* no storage: the farm lasts this visit */ }
  }

  private cropOf(id: string | null): FarmCrop | undefined { return id ? this.crops.find((c) => c.id === id) : undefined; }

  /** 0..1 grown. */
  growth(plot: Plot, now = Date.now()): number {
    const c = this.cropOf(plot.crop);
    if (!c) return 0;
    return Math.max(0, Math.min(1, (now - plot.plantedAt) / 1000 / Math.max(1, c.growSeconds)));
  }

  private plotPrice(): number { return Math.round(40 * Math.pow(1.6, Math.max(0, this.unlocked - 6))); }

  private say(text: string): void { this.message.textContent = text; }

  private tapPlot(i: number): void {
    const plot = this.plots[i];
    if (i >= this.unlocked) { this.say('Locked · बंद — buy this plot below'); return; }
    const c = this.cropOf(plot.crop);
    if (!c) {
      const seed = this.cropOf(this.selected);
      if (!seed) return;
      if (!economy.spend(seed.seedCost)) { this.say('Not enough coins · सिक्के कम हैं'); return; }
      plot.crop = seed.id;
      plot.plantedAt = Date.now();
      this.say('Planted ' + seed.name + ' · ' + seed.nameHi + ' बोया');
    } else if (this.growth(plot) >= 1) {
      economy.earn(c.sellPrice);
      this.harvested++;
      plot.crop = null;
      plot.plantedAt = 0;
      this.say('Harvested ' + c.name + ' · +' + c.sellPrice + ' coins');
    } else {
      const left = Math.ceil(c.growSeconds * (1 - this.growth(plot)));
      this.say(c.name + ' is growing · ' + left + ' s left');
    }
    this.save();
    this.render();
  }

  private buyPlot(): void {
    if (this.unlocked >= this.maxPlots) return;
    const price = this.plotPrice();
    if (!economy.spend(price)) { this.say('Not enough coins · सिक्के कम हैं'); return; }
    this.unlocked++;
    this.say('New plot! · नया खेत!');
    this.save();
    this.render();
  }

  private renderSeeds(): void {
    this.seedBar.replaceChildren();
    for (const c of this.crops) {
      const b = document.createElement('button');
      b.type = 'button';
      const on = c.id === this.selected;
      b.style.cssText = 'flex:0 0 auto;font:700 15px ' + FONT + ';padding:10px 12px;border-radius:12px;cursor:pointer;border:3px solid ' + (on ? '#4d7c0f' : 'transparent') + ';background:' + (on ? '#d9f99d' : '#fff');
      b.textContent = c.icon + ' ' + c.name + ' · ' + c.nameHi + '  ' + c.seedCost + '🪙 → ' + c.sellPrice + '🪙  ' + c.growSeconds + 's';
      b.addEventListener('click', () => { this.selected = c.id; this.renderSeeds(); });
      this.seedBar.appendChild(b);
    }
  }

  private render(): void {
    if (this.disposed) return;
    this.coinsEl.textContent = '🪙 ' + economy.coins;
    this.field.replaceChildren();
    const now = Date.now();
    for (let i = 0; i < this.maxPlots; i++) {
      const plot = this.plots[i];
      const b = document.createElement('button');
      b.type = 'button';
      const locked = i >= this.unlocked;
      b.style.cssText = 'position:relative;aspect-ratio:1/1;border-radius:14px;border:3px solid #a16207;cursor:pointer;font:700 34px ' + FONT + ';display:flex;align-items:center;justify-content:center;overflow:hidden;background:' + (locked ? '#d6d3d1' : '#a16207');
      const c = this.cropOf(plot.crop);
      if (locked) {
        b.textContent = '🔒';
      } else if (!c) {
        b.textContent = '';
        b.setAttribute('aria-label', 'Empty plot');
      } else {
        const g = this.growth(plot, now);
        b.textContent = g >= 1 ? c.icon : g >= 0.5 ? '🌿' : '🌱';
        const bar = document.createElement('div');
        bar.style.cssText = 'position:absolute;left:6px;right:6px;bottom:6px;height:8px;border-radius:4px;background:#0004';
        const fill = document.createElement('div');
        fill.style.cssText = 'height:100%;border-radius:4px;background:' + (g >= 1 ? '#facc15' : '#84cc16') + ';width:' + Math.round(g * 100) + '%';
        bar.appendChild(fill);
        b.appendChild(bar);
        if (g >= 1) b.style.boxShadow = '0 0 0 4px #facc15';
      }
      b.addEventListener('click', () => this.tapPlot(i));
      this.field.appendChild(b);
    }
    if (this.unlocked >= this.maxPlots) {
      this.shop.textContent = 'All plots open · सभी खेत खुले';
      this.shop.disabled = true;
      this.shop.style.opacity = '.6';
    } else {
      this.shop.textContent = 'Buy a plot · नया खेत खरीदें  🪙 ' + this.plotPrice();
      this.shop.disabled = false;
      this.shop.style.opacity = '1';
    }
  }

  private installHook(): void {
    const game = this;
    const hook = {
      state: () => ({
        status: 'playing', score: economy.coins, level: game.unlocked, health: null, lives: null,
        player: null, vehicle: null, actors: [], enemies: 0, lap: null, wave: null, ball: null,
        farm: { coins: economy.coins, plots: game.unlocked, planted: game.plots.filter((p) => p.crop).length, harvested: game.harvested },
      }),
      report: () => { /* the starter knows its own state */ },
    };
    const w = window as unknown as { __nbGame?: unknown };
    if (!w.__nbGame) w.__nbGame = hook;
    this.cleanups.push(() => { if (w.__nbGame === hook) delete w.__nbGame; });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.clearInterval(this.tick);
    this.save();
    for (const c of this.cleanups) c();
    this.wrap.remove();
  }
}

export function mountFarmingGame(root: HTMLElement, options: FarmingGameOptions = {}): FarmingGame {
  return new FarmingGame(root, options);
}
`;

/** The farming starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateFarmingStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [FARMING_STARTER_PATH]: FARMING_STARTER }, dependencies: [], instructions: '' };
}
