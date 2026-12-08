/**
 * ❓ THE QUIZ STARTER (game-maker plan, remaining canonical games: quiz).
 *
 * A ready quiz game, written by generate_game_runtime ONLY for a quiz / GK / trivia request: a start screen, one question
 * at a time with four answers, a countdown for each question (a time-out counts as wrong), the right answer shown after
 * each tap, a score and a streak bonus, and an end screen with the score, the best score and Play again. The questions are
 * a built-in bilingual bank (English and Hindi side by side) the builder can extend or replace through options.
 * Plain DOM, big tap targets, readable on a phone.
 *
 * The file is source text for the user's project. Plain TypeScript inside a template string (no backticks, no
 * dollar-brace).
 */

export const QUIZ_STARTER_PATH = 'src/game/quiz/QuizGame.ts';

export const QUIZ_STARTER = String.raw`// ❓ THE QUIZ STARTER — a ready quiz game. Start, then one question at a time with four answers and a countdown for each
// question (a time-out counts as wrong). After each tap the right answer is shown. Score, streak bonus, and an end screen
// with the score, the best score and Play again. The built-in questions are bilingual (English and Hindi); pass your own
// through options.questions. Plain DOM (no canvas): big tap targets, readable on a phone.
export interface QuizQuestion {
  en: string;
  hi?: string;
  /** Four answers, English. */
  options: [string, string, string, string];
  /** The same four answers in Hindi (same order). */
  optionsHi?: [string, string, string, string];
  /** Index of the right answer, 0–3. */
  answer: 0 | 1 | 2 | 3;
}

export interface QuizGameOptions {
  title?: string;
  questions?: QuizQuestion[];
  /** Questions in one game. Default 10. */
  perGame?: number;
  /** Seconds for each question. Default 15. */
  seconds?: number;
  /** 'both' (default) shows English and Hindi; 'en' or 'hi' shows one. */
  language?: 'both' | 'en' | 'hi';
  id?: string;
}

const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
const POINTS = 10;
const STREAK_BONUS = 5;

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  { en: 'What is the capital of India?', hi: 'भारत की राजधानी क्या है?', options: ['Mumbai', 'New Delhi', 'Kolkata', 'Chennai'], optionsHi: ['मुंबई', 'नई दिल्ली', 'कोलकाता', 'चेन्नई'], answer: 1 },
  { en: 'Which is the largest planet in our solar system?', hi: 'हमारे सौरमंडल का सबसे बड़ा ग्रह कौन सा है?', options: ['Earth', 'Mars', 'Jupiter', 'Saturn'], optionsHi: ['पृथ्वी', 'मंगल', 'बृहस्पति', 'शनि'], answer: 2 },
  { en: 'How many players are on the field for one cricket team?', hi: 'क्रिकेट में एक टीम के कितने खिलाड़ी मैदान पर होते हैं?', options: ['9', '10', '11', '12'], optionsHi: ['9', '10', '11', '12'], answer: 2 },
  { en: 'Which gas do plants take in from the air?', hi: 'पौधे हवा से कौन सी गैस लेते हैं?', options: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], optionsHi: ['ऑक्सीजन', 'नाइट्रोजन', 'कार्बन डाइऑक्साइड', 'हाइड्रोजन'], answer: 2 },
  { en: 'Which is the longest river in India?', hi: 'भारत की सबसे लंबी नदी कौन सी है?', options: ['Yamuna', 'Ganga', 'Godavari', 'Narmada'], optionsHi: ['यमुना', 'गंगा', 'गोदावरी', 'नर्मदा'], answer: 1 },
  { en: 'How many sides does a hexagon have?', hi: 'षट्भुज की कितनी भुजाएँ होती हैं?', options: ['5', '6', '7', '8'], optionsHi: ['5', '6', '7', '8'], answer: 1 },
  { en: 'Which is the national animal of India?', hi: 'भारत का राष्ट्रीय पशु कौन सा है?', options: ['Lion', 'Elephant', 'Tiger', 'Peacock'], optionsHi: ['शेर', 'हाथी', 'बाघ', 'मोर'], answer: 2 },
  { en: 'What is the chemical symbol for gold?', hi: 'सोने का रासायनिक प्रतीक क्या है?', options: ['Ag', 'Au', 'Gd', 'Go'], optionsHi: ['Ag', 'Au', 'Gd', 'Go'], answer: 1 },
  { en: 'Which planet is known as the Red Planet?', hi: 'किस ग्रह को लाल ग्रह कहा जाता है?', options: ['Venus', 'Mars', 'Mercury', 'Neptune'], optionsHi: ['शुक्र', 'मंगल', 'बुध', 'वरुण'], answer: 1 },
  { en: 'How many continents are there on Earth?', hi: 'पृथ्वी पर कितने महाद्वीप हैं?', options: ['5', '6', '7', '8'], optionsHi: ['5', '6', '7', '8'], answer: 2 },
  { en: 'Which vitamin do we get from sunlight?', hi: 'धूप से हमें कौन सा विटामिन मिलता है?', options: ['Vitamin A', 'Vitamin B', 'Vitamin C', 'Vitamin D'], optionsHi: ['विटामिन A', 'विटामिन B', 'विटामिन C', 'विटामिन D'], answer: 3 },
  { en: 'Who wrote the Indian national anthem?', hi: 'भारत का राष्ट्रगान किसने लिखा?', options: ['Bankim Chandra Chatterjee', 'Rabindranath Tagore', 'Sarojini Naidu', 'Premchand'], optionsHi: ['बंकिम चंद्र चट्टोपाध्याय', 'रबींद्रनाथ टैगोर', 'सरोजिनी नायडू', 'प्रेमचंद'], answer: 1 },
  { en: 'What is the largest ocean on Earth?', hi: 'पृथ्वी का सबसे बड़ा महासागर कौन सा है?', options: ['Atlantic', 'Indian', 'Pacific', 'Arctic'], optionsHi: ['अटलांटिक', 'हिंद', 'प्रशांत', 'आर्कटिक'], answer: 2 },
  { en: 'How many hours are there in three days?', hi: 'तीन दिनों में कितने घंटे होते हैं?', options: ['48', '60', '72', '84'], optionsHi: ['48', '60', '72', '84'], answer: 2 },
  { en: 'Which organ pumps blood in our body?', hi: 'हमारे शरीर में कौन सा अंग खून पंप करता है?', options: ['Lungs', 'Heart', 'Liver', 'Kidney'], optionsHi: ['फेफड़े', 'हृदय', 'यकृत', 'गुर्दा'], answer: 1 },
  { en: 'Which is the smallest prime number?', hi: 'सबसे छोटी अभाज्य संख्या कौन सी है?', options: ['0', '1', '2', '3'], optionsHi: ['0', '1', '2', '3'], answer: 2 },
];

/** Shuffle a copy (Fisher–Yates). PURE given rng. */
export function shuffled<T>(list: readonly T[], rng: () => number = Math.random): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = out[i]; out[i] = out[j]; out[j] = t;
  }
  return out;
}

export class QuizGame {
  private readonly root: HTMLElement;
  private readonly bank: QuizQuestion[];
  private readonly perGame: number;
  private readonly seconds: number;
  private readonly language: 'both' | 'en' | 'hi';
  private readonly bestKey: string;
  private readonly wrap: HTMLDivElement;
  private round: QuizQuestion[] = [];
  private index = 0;
  private score = 0;
  private streak = 0;
  private right = 0;
  private best = 0;
  private left = 0;
  private answered = false;
  private phase: 'start' | 'question' | 'end' = 'start';
  private timer = 0;
  private nextTimer = 0;
  private disposed = false;

  constructor(root: HTMLElement, options: QuizGameOptions = {}) {
    this.root = root;
    this.bank = (options.questions && options.questions.length ? options.questions : QUIZ_QUESTIONS).filter((q) => q && q.options && q.options.length === 4);
    this.perGame = Math.max(1, Math.min(this.bank.length, Math.floor(options.perGame ?? 10)));
    this.seconds = Math.max(3, Math.floor(options.seconds ?? 15));
    this.language = options.language ?? 'both';
    this.bestKey = 'nb-quiz-best:' + (options.id ?? 'quiz');
    try { this.best = Number(localStorage.getItem(this.bestKey)) || 0; } catch { this.best = 0; }
    this.wrap = document.createElement('div');
    this.wrap.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;overflow-y:auto;background:#0f172a;color:#f8fafc;font:500 16px ' + FONT + ';touch-action:manipulation';
    this.root.style.position = this.root.style.position || 'relative';
    this.root.appendChild(this.wrap);
    this.title = options.title ?? 'Quiz';
    this.showStart();
    this.installHook();
  }

  private title: string;

  private button(text: string, bg = '#2563eb'): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.style.cssText = 'font:700 18px ' + FONT + ';padding:14px 18px;border-radius:12px;border:0;cursor:pointer;background:' + bg + ';color:#fff;text-align:left;width:100%';
    return b;
  }

  private showStart(): void {
    this.phase = 'start';
    this.wrap.innerHTML = '';
    const box = document.createElement('div');
    box.style.cssText = 'margin:auto;display:flex;flex-direction:column;gap:16px;align-items:center;padding:24px;text-align:center;max-width:420px';
    const h = document.createElement('div');
    h.style.cssText = 'font:800 34px ' + FONT;
    h.textContent = this.title;
    const info = document.createElement('div');
    info.style.cssText = 'opacity:.85';
    info.textContent = this.perGame + ' questions · ' + this.seconds + ' seconds each';
    const best = document.createElement('div');
    best.style.cssText = 'color:#fbbf24;font-weight:700';
    best.textContent = this.best > 0 ? 'Best: ' + this.best : '';
    const start = this.button('Start · शुरू करें', '#16a34a');
    start.style.textAlign = 'center';
    start.addEventListener('click', () => this.startRound());
    box.append(h, info, best, start);
    this.wrap.appendChild(box);
  }

  private startRound(): void {
    this.round = shuffled(this.bank).slice(0, this.perGame);
    if (!this.round.length) { this.showStart(); return; } // an empty question list: stay on the start screen
    this.index = 0;
    this.score = 0;
    this.streak = 0;
    this.right = 0;
    this.showQuestion();
  }

  private text(en: string, hi?: string): string {
    if (this.language === 'en' || !hi) return en;
    if (this.language === 'hi') return hi;
    return en + ' · ' + hi;
  }

  private showQuestion(): void {
    this.phase = 'question';
    this.answered = false;
    window.clearTimeout(this.nextTimer);
    const q = this.round[this.index];
    this.wrap.innerHTML = '';
    const top = document.createElement('div');
    top.style.cssText = 'display:flex;justify-content:space-between;padding:12px 16px;font-weight:700';
    const prog = document.createElement('span');
    prog.textContent = 'Question ' + (this.index + 1) + ' / ' + this.round.length;
    const sc = document.createElement('span');
    sc.textContent = 'Score ' + this.score + (this.streak >= 2 ? ' · 🔥 ' + this.streak : '');
    top.append(prog, sc);
    const bar = document.createElement('div');
    bar.style.cssText = 'height:8px;margin:0 16px;background:#1e293b;border-radius:4px;overflow:hidden';
    const fill = document.createElement('div');
    fill.style.cssText = 'height:100%;width:100%;background:#22c55e;transition:width .2s linear';
    bar.appendChild(fill);
    const qt = document.createElement('div');
    qt.style.cssText = 'padding:22px 16px;font:700 22px ' + FONT + ';text-align:center';
    qt.textContent = this.text(q.en, q.hi);
    const list = document.createElement('div');
    list.style.cssText = 'display:flex;flex-direction:column;gap:10px;padding:0 16px 20px;max-width:560px;width:100%;margin:0 auto;box-sizing:border-box';
    const buttons: HTMLButtonElement[] = [];
    for (let i = 0; i < 4; i++) {
      const b = this.button(String.fromCharCode(65 + i) + '.  ' + this.text(q.options[i], q.optionsHi ? q.optionsHi[i] : undefined), '#1e293b');
      b.addEventListener('click', () => this.answer(i, buttons));
      buttons.push(b);
      list.appendChild(b);
    }
    this.wrap.append(top, bar, qt, list);
    this.left = this.seconds;
    window.clearInterval(this.timer);
    const started = performance.now();
    this.timer = window.setInterval(() => {
      const gone = (performance.now() - started) / 1000;
      this.left = Math.max(0, this.seconds - gone);
      fill.style.width = (this.left / this.seconds * 100) + '%';
      fill.style.background = this.left < this.seconds * 0.3 ? '#ef4444' : '#22c55e';
      if (this.left <= 0) this.answer(-1, buttons);
    }, 200);
  }

  private answer(choice: number, buttons: HTMLButtonElement[]): void {
    if (this.answered || this.phase !== 'question') return;
    this.answered = true;
    window.clearInterval(this.timer);
    const q = this.round[this.index];
    const ok = choice === q.answer;
    if (ok) {
      this.streak++;
      this.right++;
      this.score += POINTS + (this.streak >= 3 ? STREAK_BONUS : 0);
    } else {
      this.streak = 0;
    }
    buttons.forEach((b, i) => {
      b.disabled = true;
      if (i === q.answer) b.style.background = '#16a34a';
      else if (i === choice) b.style.background = '#dc2626';
    });
    const note = document.createElement('div');
    note.style.cssText = 'text-align:center;font:700 18px ' + FONT + ';padding:0 16px 18px;color:' + (ok ? '#86efac' : '#fca5a5');
    note.textContent = ok ? 'Correct! · सही!' : choice < 0 ? 'Time up! · समय समाप्त!' : 'Wrong · गलत';
    this.wrap.appendChild(note);
    this.nextTimer = window.setTimeout(() => {
      this.index++;
      if (this.index >= this.round.length) this.showEnd();
      else this.showQuestion();
    }, 1200);
  }

  private showEnd(): void {
    this.phase = 'end';
    if (this.score > this.best) {
      this.best = this.score;
      try { localStorage.setItem(this.bestKey, String(this.best)); } catch { /* no storage: no best kept */ }
    }
    this.wrap.innerHTML = '';
    const box = document.createElement('div');
    box.style.cssText = 'margin:auto;display:flex;flex-direction:column;gap:14px;align-items:center;padding:24px;text-align:center';
    const h = document.createElement('div');
    h.style.cssText = 'font:800 30px ' + FONT;
    h.textContent = 'Quiz over · क्विज़ समाप्त';
    const s = document.createElement('div');
    s.style.cssText = 'font:800 44px ' + FONT + ';color:#fbbf24';
    s.textContent = String(this.score);
    const r = document.createElement('div');
    r.textContent = this.right + ' of ' + this.round.length + ' right · Best ' + this.best;
    const again = this.button('Play again · फिर खेलें', '#16a34a');
    again.style.textAlign = 'center';
    again.addEventListener('click', () => this.startRound());
    box.append(h, s, r, again);
    this.wrap.appendChild(box);
  }

  private installHook(): void {
    const game = this;
    const hook = {
      state: () => ({
        status: game.phase === 'end' ? 'won' : 'playing', score: game.score, level: game.index + 1, health: null, lives: null,
        player: null, vehicle: null, actors: [], enemies: 0, lap: null, wave: null, ball: null,
        quiz: { question: game.index + 1, total: game.round.length, right: game.right, streak: game.streak },
      }),
      report: () => { /* the starter knows its own state */ },
    };
    const w = window as unknown as { __nbGame?: unknown };
    if (!w.__nbGame) w.__nbGame = hook;
    this.cleanups.push(() => { if (w.__nbGame === hook) delete w.__nbGame; });
  }

  private readonly cleanups: Array<() => void> = [];

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.clearInterval(this.timer);
    window.clearTimeout(this.nextTimer);
    for (const c of this.cleanups) c();
    this.wrap.remove();
  }
}

export function mountQuizGame(root: HTMLElement, options: QuizGameOptions = {}): QuizGame {
  return new QuizGame(root, options);
}
`;

export function generateQuizStarter(): { files: Record<string, string>; dependencies: Array<{ name: string; version: string }>; instructions: string } {
  return { files: { [QUIZ_STARTER_PATH]: QUIZ_STARTER }, dependencies: [], instructions: '' };
}
