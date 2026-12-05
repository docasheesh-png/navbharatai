/**
 * 💰 THE IDLE TYCOON STARTER (game-maker plan P3, E5 #7).
 *
 * A ready idle / clicker / tycoon game, written by generate_game_runtime ONLY for an idle / tycoon / clicker request:
 * tap the big coin to earn, hire businesses that earn every second, buy ×2 upgrades, and collect what was earned while
 * the game was closed (offline progress at half rate, capped at 8 hours). Coins and businesses are kept by the runtime's
 * economy (core/economy.ts: wallet and shop with a rising price curve), saved on the device. Plain DOM, big tap targets.
 *
 * The file is source text for the user's project. Plain TypeScript inside a template string (no backticks, no
 * dollar-brace).
 */

export const IDLE_STARTER_PATH = 'src/game/idle/IdleGame.ts';

export const IDLE_STARTER = String.raw`// 💰 THE IDLE TYCOON STARTER — a ready idle / clicker / tycoon game. Tap the big button to earn coins, hire businesses
// that earn coins every second (even while you are away), buy upgrades that double a business, and come back later to
// collect what was earned while the game was closed (offline progress, capped). Coins, businesses and upgrades are kept by
// the runtime's economy (core/economy.ts: wallet + shop with a rising price curve), saved on the device. PLAY COINS ONLY.
// Plain DOM (no canvas): big tap targets, a business list with a Buy button each, readable on a phone.
import { economy, type ShopItem } from '../core/economy';

export interface IdleBusiness {
  id: string;
  name: string;
  icon: string;
  /** Price of the first one. */
  price: number;
  /** Coins per second from one of them. */
  rate: number;
}

export interface IdleGameOptions {
  title?: string;
  businesses?: IdleBusiness[];
  /** Price multiplier of each next business of the same kind. Default 1.15. */
  priceStep?: number;
  /** Most hours of offline earnings counted. Default 8. */
  offlineCapHours?: number;
  /** Share of the normal rate earned while away (0–1). Default 0.5. */
  offlineRate?: number;
  /** Coins for one tap on the big button, before multipliers. Default 1. */
  tapValue?: number;
  /** Storage id (the economy wallet and the idle save). Default 'idle-tycoon'. */
  id?: string;
}

// ── BUSINESSES — change the names, prices and rates to make it the user's tycoon (a chai stall, a farm, a factory) ──
export const IDLE_BUSINESSES: IdleBusiness[] = [
  { id: 'stall', name: 'Chai Stall', icon: '🍵', price: 15, rate: 0.5 },
  { id: 'cart', name: 'Snack Cart', icon: '🛒', price: 100, rate: 3 },
  { id: 'shop', name: 'Sweet Shop', icon: '🍬', price: 1100, rate: 18 },
  { id: 'bakery', name: 'Bakery', icon: '🥐', price: 12000, rate: 90 },
  { id: 'restaurant', name: 'Restaurant', icon: '🍛', price: 130000, rate: 450 },
  { id: 'factory', name: 'Food Factory', icon: '🏭', price: 1400000, rate: 2200 },
];

const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
const SAVE_EVERY_MS = 5000;

// ── RULES — pure ──────────────────────────────────────────────────────────────
/** Short coin numbers: 950, 1.2K, 3.4M, 5.6B, 7.8T. */
export function formatCoins(n: number): string {
  const v = Math.max(0, n);
  const units: Array<[number, string]> = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [size, suffix] of units) {
    if (v >= size) {
      const x = v / size;
      return (x >= 100 ? Math.floor(x).toString() : x.toFixed(1).replace(/\.0$/, '')) + suffix;
    }
  }
  // Under 1000 show one decimal only while coins are few (a 0.5-per-second stall is visible), whole numbers after.
  return v < 10 && v !== Math.floor(v) ? v.toFixed(1) : Math.floor(v).toString();
}

/** Coins earned while away: seconds away (capped) × rate × the offline share. Clock set back → 0. */
export function offlineEarnings(lastSeenMs: number, nowMs: number, ratePerSecond: number, capHours = 8, share = 0.5): { coins: number; seconds: number } {
  if (!(lastSeenMs > 0) || !(nowMs > lastSeenMs) || !(ratePerSecond > 0)) return { coins: 0, seconds: 0 };
  const seconds = Math.min((nowMs - lastSeenMs) / 1000, capHours * 3600);
  return { coins: Math.floor(seconds * ratePerSecond * Math.max(0, Math.min(1, share))), seconds };
}

/** The upgrade that doubles a business: unlocked at 10, 25, 50 and 100 owned; costs 10 × the business price. */
export const UPGRADE_AT = [10, 25, 50, 100];
export function upgradeId(businessId: string, tier: number): string { return businessId + '-x2-' + tier; }

interface IdleSave { lastSeen: number; taps: number }

export class IdleGame {
  private readonly root: HTMLElement;
  private readonly businesses: IdleBusiness[];
  private readonly opts: Required<Omit<IdleGameOptions, 'businesses' | 'title'>> & { title: string };
  private readonly saveKey: string;
  private wrap: HTMLDivElement;
  private coinsEl!: HTMLDivElement;
  private rateEl!: HTMLDivElement;
  private tapBtn!: HTMLButtonElement;
  private listEl!: HTMLDivElement;
  private modal: HTMLDivElement | null = null;
  private fraction = 0;
  private lastTick = 0;
  private lastSaved = 0;
  private timer = 0;
  private taps = 0;
  private disposed = false;
  private rows = new Map<string, { row: HTMLDivElement; count: HTMLSpanElement; rate: HTMLSpanElement; buy: HTMLButtonElement; up: HTMLButtonElement }>();
  private readonly cleanups: Array<() => void> = [];

  constructor(root: HTMLElement, options: IdleGameOptions = {}) {
    this.root = root;
    this.businesses = (options.businesses && options.businesses.length ? options.businesses : IDLE_BUSINESSES).filter((b) => b && b.id);
    this.opts = {
      title: options.title ?? 'Idle Tycoon',
      priceStep: options.priceStep && options.priceStep > 1 ? options.priceStep : 1.15,
      offlineCapHours: options.offlineCapHours && options.offlineCapHours > 0 ? options.offlineCapHours : 8,
      offlineRate: options.offlineRate !== undefined ? options.offlineRate : 0.5,
      tapValue: options.tapValue && options.tapValue > 0 ? options.tapValue : 1,
      id: options.id ?? 'idle-tycoon',
    };
    this.saveKey = 'nb-idle:' + this.opts.id;
    const items: ShopItem[] = [];
    for (const b of this.businesses) {
      items.push({ id: b.id, name: b.name, icon: b.icon, price: b.price, levels: 100000, priceStep: this.opts.priceStep });
      UPGRADE_AT.forEach((_, tier) => items.push({ id: upgradeId(b.id, tier), name: b.name + ' ×2', price: Math.round(b.price * 10 * Math.pow(8, tier)) }));
    }
    economy.setup({ id: this.opts.id, items, startCoins: 0 });
    this.wrap = document.createElement('div');
    this.wrap.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;background:#1c1917;color:#fafaf9;font:500 16px ' + FONT + ';touch-action:manipulation';
    this.root.style.position = this.root.style.position || 'relative';
    this.root.appendChild(this.wrap);
    this.build();
    const saved = this.readSave();
    this.taps = saved?.taps ?? 0;
    const off = saved ? offlineEarnings(saved.lastSeen, Date.now(), this.ratePerSecond(), this.opts.offlineCapHours, this.opts.offlineRate) : { coins: 0, seconds: 0 };
    if (off.coins > 0) this.showWelcomeBack(off.coins, off.seconds);
    this.lastTick = performance.now();
    this.timer = window.setInterval(() => this.tick(), 100);
    const hide = () => { if (document.hidden) this.save(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', hide);
    this.cleanups.push(() => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', hide); });
    this.render();
    this.installHook();
  }

  // ── The screen ────────────────────────────────────────────────────────────
  private build(): void {
    const head = document.createElement('div');
    head.style.cssText = 'padding:14px 16px 6px;text-align:center';
    const title = document.createElement('div');
    title.style.cssText = 'font:700 18px ' + FONT + ';opacity:.8';
    title.textContent = this.opts.title;
    this.coinsEl = document.createElement('div');
    this.coinsEl.style.cssText = 'font:800 40px ' + FONT + ';color:#fbbf24;margin-top:4px';
    this.rateEl = document.createElement('div');
    this.rateEl.style.cssText = 'font:600 15px ' + FONT + ';opacity:.8';
    head.append(title, this.coinsEl, this.rateEl);

    const tapWrap = document.createElement('div');
    tapWrap.style.cssText = 'display:grid;place-items:center;padding:8px 0 12px';
    this.tapBtn = document.createElement('button');
    this.tapBtn.type = 'button';
    this.tapBtn.setAttribute('aria-label', 'Earn coins');
    this.tapBtn.style.cssText = 'width:120px;height:120px;border-radius:50%;border:6px solid #f59e0b;background:radial-gradient(circle at 35% 30%,#fde68a,#f59e0b 60%,#b45309);font-size:56px;cursor:pointer;box-shadow:0 8px 0 #92400e;transition:transform .05s';
    // A drawn coin with the rupee sign (emoji fonts differ between phones; the coin emoji can show as a bank or a box).
    this.tapBtn.innerHTML = '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><circle cx="32" cy="32" r="27" fill="#fde047" stroke="#a16207" stroke-width="4"/><circle cx="32" cy="32" r="19" fill="none" stroke="#ca8a04" stroke-width="3"/><path d="M25 20l7 12 7-12M25 34h14M25 40h14M32 32v14" fill="none" stroke="#854d0e" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    this.tapBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); this.tap(); this.tapBtn.style.transform = 'translateY(4px) scale(.97)'; });
    const up = () => { this.tapBtn.style.transform = ''; };
    this.tapBtn.addEventListener('pointerup', up);
    this.tapBtn.addEventListener('pointerleave', up);
    this.tapBtn.addEventListener('keydown', (e) => { if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); this.tap(); } });
    tapWrap.appendChild(this.tapBtn);

    this.listEl = document.createElement('div');
    this.listEl.style.cssText = 'flex:1;overflow-y:auto;padding:0 10px 12px;display:flex;flex-direction:column;gap:8px';
    for (const b of this.businesses) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:44px 1fr auto;gap:10px;align-items:center;background:#292524;border-radius:14px;padding:10px';
      const icon = document.createElement('div');
      icon.style.cssText = 'font-size:32px;text-align:center';
      icon.textContent = b.icon;
      const info = document.createElement('div');
      const name = document.createElement('div');
      name.style.cssText = 'font:700 17px ' + FONT;
      name.textContent = b.name + ' ';
      const count = document.createElement('span');
      count.style.cssText = 'font:600 14px ' + FONT + ';color:#fbbf24';
      name.appendChild(count);
      const rate = document.createElement('div');
      rate.style.cssText = 'font:500 13px ' + FONT + ';opacity:.75';
      info.append(name, rate);
      const btns = document.createElement('div');
      btns.style.cssText = 'display:flex;flex-direction:column;gap:6px;align-items:stretch';
      const buy = document.createElement('button');
      buy.type = 'button';
      buy.style.cssText = 'font:700 15px ' + FONT + ';padding:9px 14px;border-radius:10px;border:0;cursor:pointer;min-width:110px';
      buy.addEventListener('click', () => { economy.buy(b.id); this.save(); this.render(); });
      const upg = document.createElement('button');
      upg.type = 'button';
      upg.style.cssText = 'font:700 13px ' + FONT + ';padding:6px 10px;border-radius:10px;border:0;cursor:pointer;background:#7c3aed;color:#fff';
      upg.addEventListener('click', () => { const tier = this.nextUpgradeTier(b.id); if (tier >= 0) economy.buy(upgradeId(b.id, tier)); this.save(); this.render(); });
      btns.append(buy, upg);
      row.append(icon, info, btns);
      this.listEl.appendChild(row);
      this.rows.set(b.id, { row, count, rate, buy, up: upg });
    }
    this.wrap.append(head, tapWrap, this.listEl);
  }

  // ── Rules that read the economy ───────────────────────────────────────────
  owned(businessId: string): number { return economy.level(businessId); }

  /** Multiplier of a business from its ×2 upgrades (1, 2, 4, 8, 16). */
  multiplier(businessId: string): number {
    let m = 1;
    UPGRADE_AT.forEach((_, tier) => { if (economy.owns(upgradeId(businessId, tier))) m *= 2; });
    return m;
  }

  /** Coins per second from every business. */
  ratePerSecond(): number {
    return this.businesses.reduce((s, b) => s + this.owned(b.id) * b.rate * this.multiplier(b.id), 0);
  }

  /** Coins one tap gives: the tap value plus 1% of the per-second rate (tapping stays useful later). */
  tapAmount(): number { return this.opts.tapValue + this.ratePerSecond() * 0.01; }

  private nextUpgradeTier(businessId: string): number {
    for (let tier = 0; tier < UPGRADE_AT.length; tier++) {
      if (!economy.owns(upgradeId(businessId, tier))) return this.owned(businessId) >= UPGRADE_AT[tier] ? tier : -1;
    }
    return -1;
  }

  tap(): void {
    const amount = this.tapAmount();
    this.fraction += amount;
    const whole = Math.floor(this.fraction);
    if (whole > 0) { economy.earn(whole); this.fraction -= whole; }
    this.taps++;
    this.floatText('+' + formatCoins(amount));
    this.render();
  }

  private floatText(text: string): void {
    const el = document.createElement('div');
    el.textContent = text;
    const r = this.tapBtn.getBoundingClientRect(), w = this.wrap.getBoundingClientRect();
    el.style.cssText = 'position:absolute;left:' + (r.left - w.left + r.width / 2 + (Math.random() * 40 - 20)) + 'px;top:' + (r.top - w.top + 10) + 'px;font:800 22px ' + FONT + ';color:#fde68a;pointer-events:none;transition:transform .7s ease-out,opacity .7s;z-index:3';
    this.wrap.appendChild(el);
    requestAnimationFrame(() => { el.style.transform = 'translateY(-60px)'; el.style.opacity = '0'; });
    window.setTimeout(() => el.remove(), 750);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(5, Math.max(0, (now - this.lastTick) / 1000));
    this.lastTick = now;
    this.fraction += this.ratePerSecond() * dt;
    const whole = Math.floor(this.fraction);
    if (whole > 0) { economy.earn(whole); this.fraction -= whole; }
    if (Date.now() - this.lastSaved > SAVE_EVERY_MS) this.save();
    this.render();
  }

  private render(): void {
    const rate = this.ratePerSecond();
    if (!this.coinsEl.childElementCount) {
      const c = document.createElement('span');
      c.innerHTML = '<svg viewBox="0 0 64 64" width="34" height="34" aria-hidden="true" style="vertical-align:-6px"><circle cx="32" cy="32" r="27" fill="#fde047" stroke="#a16207" stroke-width="4"/><circle cx="32" cy="32" r="19" fill="none" stroke="#ca8a04" stroke-width="3"/><path d="M25 20l7 12 7-12M25 34h14M25 40h14M32 32v14" fill="none" stroke="#854d0e" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      this.coinsEl.append(c, document.createElement('span'));
    }
    (this.coinsEl.lastElementChild as HTMLElement).textContent = ' ' + formatCoins(economy.coins);
    this.rateEl.textContent = formatCoins(rate) + ' per second';
    for (const b of this.businesses) {
      const r = this.rows.get(b.id);
      if (!r) continue;
      const owned = this.owned(b.id), mult = this.multiplier(b.id);
      r.count.textContent = owned > 0 ? '× ' + owned : '';
      r.rate.textContent = formatCoins(b.rate * mult) + ' / s each' + (mult > 1 ? '  (×' + mult + ')' : '');
      const price = economy.priceOf(b.id);
      const canBuy = price !== null && economy.coins >= price;
      r.buy.textContent = price === null ? 'Max' : 'Buy · ' + formatCoins(price) + ' coins';
      r.buy.disabled = !canBuy;
      r.buy.style.background = canBuy ? '#16a34a' : '#44403c';
      r.buy.style.color = canBuy ? '#fff' : '#a8a29e';
      const tier = this.nextUpgradeTier(b.id);
      if (tier < 0) { r.up.style.display = 'none'; continue; }
      r.up.style.display = '';
      const upPrice = economy.priceOf(upgradeId(b.id, tier)) ?? 0;
      const canUp = economy.coins >= upPrice;
      r.up.textContent = '×2 · ' + formatCoins(upPrice) + ' coins';
      r.up.disabled = !canUp;
      r.up.style.opacity = canUp ? '1' : '.55';
    }
  }

  // ── Saving and offline progress ───────────────────────────────────────────
  private readSave(): IdleSave | null {
    try {
      const p = JSON.parse(localStorage.getItem(this.saveKey) || 'null');
      if (!p || typeof p !== 'object') return null;
      return { lastSeen: typeof p.lastSeen === 'number' ? p.lastSeen : 0, taps: typeof p.taps === 'number' ? p.taps : 0 };
    } catch { return null; }
  }

  save(): void {
    this.lastSaved = Date.now();
    try { localStorage.setItem(this.saveKey, JSON.stringify({ lastSeen: this.lastSaved, taps: this.taps })); } catch { /* blocked storage: play on */ }
  }

  private showWelcomeBack(coins: number, seconds: number): void {
    const m = document.createElement('div');
    m.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:#000a;z-index:6;padding:20px';
    const box = document.createElement('div');
    box.style.cssText = 'background:#292524;border-radius:18px;padding:24px;max-width:340px;text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center';
    const h = document.createElement('div');
    h.style.cssText = 'font:800 26px ' + FONT;
    h.textContent = 'Welcome back!';
    const away = document.createElement('div');
    away.style.cssText = 'opacity:.8';
    const mins = Math.round(seconds / 60);
    away.textContent = 'You were away ' + (mins >= 120 ? Math.round(mins / 60) + ' hours' : mins + (mins === 1 ? ' minute' : ' minutes')) + '.';
    const earned = document.createElement('div');
    earned.style.cssText = 'font:800 30px ' + FONT + ';color:#fbbf24';
    earned.textContent = formatCoins(coins) + ' coins';
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Collect';
    b.style.cssText = 'font:700 20px ' + FONT + ';padding:12px 32px;border-radius:12px;border:0;cursor:pointer;background:#f59e0b;color:#111';
    b.addEventListener('click', () => { economy.earn(coins); m.remove(); this.modal = null; this.save(); this.render(); });
    box.append(h, away, earned, b);
    m.appendChild(box);
    this.wrap.appendChild(m);
    this.modal = m;
    window.setTimeout(() => b.focus(), 0);
  }

  private installHook(): void {
    const game = this;
    const hook = {
      state: () => ({
        status: 'playing', score: economy.coins, level: null, health: null, lives: null,
        player: null, vehicle: null, actors: [], enemies: 0, lap: null, wave: null, ball: null,
        idle: { coins: economy.coins, perSecond: Number(game.ratePerSecond().toFixed(3)), taps: game.taps, businesses: Object.fromEntries(game.businesses.map((b) => [b.id, game.owned(b.id)])), welcomeBack: !!game.modal },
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
    this.save();
    window.clearInterval(this.timer);
    for (const c of this.cleanups) c();
    this.wrap.remove();
  }
}

export function mountIdleGame(root: HTMLElement, options: IdleGameOptions = {}): IdleGame {
  return new IdleGame(root, options);
}
`;

/** The idle starter as a recipe output, so the kit history (scripts/gameKitHistory.mjs) records every version it writes. */
export function generateIdleStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [IDLE_STARTER_PATH]: IDLE_STARTER }, dependencies: [], instructions: '' };
}
