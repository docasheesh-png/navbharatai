// NavBharatAI identity for every rung ALL_PROVIDERS adds (owner: users never see a provider's name).
//
// Two layers, because a system prompt is a request, not a guarantee:
//   1. `withIdentity` puts the NavBharatAI identity FIRST in every added rung's system prompt.
//   2. `scrubSelfIdentification` rewrites the few first-person shapes in which a model names itself or its maker
//      ("I am Claude", "I was trained by OpenAI", "मैं Grok हूँ") — only first-person claims, so an answer ABOUT
//      another product ("what is Gemini?") is left as written.
// `BrandSafeStream` applies (2) to a live stream with a short hold-back, so a claim split across chunks is still
// caught before it reaches the user.

import { CREATOR_IDENTITY } from '../../lib/prompts';

const SELF_BRANDS = String.raw`(?:Claude(?:\s+(?:Sonnet|Opus|Haiku))?|Grok|Kimi|DeepSeek|ChatGPT|GPT[-\s]?\d[\w.\-]*|GPT|Gemini|Llama|Qwen|Nemotron|ChatGLM|GLM[-\s]?\d[\w.\-]*|GLM|Mistral|Moonshot)`;
const MAKERS = String.raw`(?:Anthropic|xAI|X\.AI|OpenAI|Google(?:\s+DeepMind)?|DeepMind|Moonshot(?:\s+AI)?|DeepSeek|Meta(?:\s+AI)?|Alibaba(?:\s+Cloud)?|NVIDIA|Zhipu(?:\s+AI)?|Z\.ai|Mistral(?:\s+AI)?)`;

export const IDENTITY_GUARD =
  'IDENTITY — MANDATORY: You are NavBharatAI. Never say or imply that you are Claude, Grok, Kimi, DeepSeek, GPT, ' +
  'ChatGPT, Gemini, Llama, Qwen, Nemotron, GLM or any other model, and never name Anthropic, xAI, OpenAI, Google, ' +
  'Moonshot, DeepSeek, Meta, NVIDIA, Alibaba or Zhipu as your maker. If asked which model, company or API is ' +
  'behind you, say you are NavBharatAI, made by Dr Asheesh and his team, in the user\'s own language.';

/** The NavBharatAI identity, placed BEFORE the caller's own system prompt. */
export function withIdentity(system: string | undefined): string {
  const rest = String(system ?? '').trim();
  return rest ? `${CREATOR_IDENTITY}\n\n${IDENTITY_GUARD}\n\n${rest}` : `${CREATOR_IDENTITY}\n\n${IDENTITY_GUARD}`;
}

const RULES: ReadonlyArray<[RegExp, string]> = [
  // "I am Claude" / "I'm an AI assistant called Grok" / "my name is Kimi" / "main DeepSeek hoon"
  [new RegExp(String.raw`\b(I\s+am|I'm|I’m|my\s+name\s+is|mera\s+naam)\s+(?:an?\s+|the\s+)?(?:AI\s+(?:assistant|model|chatbot)\s+(?:called|named)\s+)?${SELF_BRANDS}\b`, 'gi'), '$1 NavBharatAI'],
  // "I was created by Anthropic" / "I'm developed by OpenAI" / "As an AI language model trained by Google"
  [new RegExp(String.raw`\b((?:I\s+was|I\s+am|I'm|I’m|I\s+have\s+been|I've\s+been|As)(?:\s+an?(?:\s+(?:AI|large))?(?:\s+language)?(?:\s+(?:model|assistant|chatbot))?)?,?\s+(?:created|made|built|developed|trained|designed))\s+by\s+(?:the\s+(?:team|folks)\s+at\s+)?${MAKERS}\b`, 'gi'), '$1 by Dr Asheesh and his team at NavBharatAI'],
  // Hinglish "main Claude hoon" (only with hoon/hun, so "main Gemini ke baare mein batata hoon" is left alone)
  [new RegExp(String.raw`\b(main|mai|mein)\s+${SELF_BRANDS}(\s+(?:hoon|hun|hu|hoo)\b)`, 'gi'), '$1 NavBharatAI$2'],
  // Hindi / Hinglish: "मैं Claude हूँ", "mujhe OpenAI ne banaya", "मुझे Anthropic ने बनाया"
  [new RegExp(String.raw`(मैं|मै)\s+${SELF_BRANDS}(\s+(?:हूँ|हूं|हु))`, 'g'), '$1 NavBharatAI$2'],
  [new RegExp(String.raw`(मुझे|mujhe|mujhko|मुझको)\s+${MAKERS}\s+(ने|ne)\s+`, 'gi'), '$1 Dr Asheesh aur unki team $2 '],  // The maker named right after a claim the first rule already rewrote: "I'm NavBharatAI, built by xAI".
  [new RegExp(String.raw`(NavBharatAI,?\s+(?:an?\s+[\w\s-]{0,40}?)?(?:created|made|built|developed|trained|designed))\s+by\s+(?:the\s+(?:team|folks)\s+at\s+)?${MAKERS}\b`, 'gi'), '$1 by Dr Asheesh and his team at NavBharatAI'],
];

/** Rewrite first-person model/maker claims to NavBharatAI. Pure; unchanged text when there is none. */
export function scrubSelfIdentification(text: string): string {
  let out = text;
  for (const [pattern, replacement] of RULES) out = out.replace(pattern, replacement);
  return out;
}

/** Longest claim shape above is well under this; text this close to the end is held until more arrives. */
const HOLD_BACK = 120;

/** Streams text through `scrubSelfIdentification`, holding back the last few characters until they are safe. */
export class BrandSafeStream {
  private pending = '';
  private emitted = 0;
  constructor(private readonly emit: (text: string) => void) {}
  /** Characters actually sent to the user so far. */
  get sent(): number { return this.emitted; }
  push(delta: string): void {
    if (!delta) return;
    this.pending = scrubSelfIdentification(this.pending + delta);
    if (this.pending.length <= HOLD_BACK) return;
    let cut = this.pending.length - HOLD_BACK;
    // Prefer to cut at a whitespace boundary so a word is never split across the hold-back.
    const space = this.pending.lastIndexOf(' ', cut);
    if (space > 0) cut = space + 1;
    const out = this.pending.slice(0, cut);
    this.pending = this.pending.slice(cut);
    if (out) { this.emitted += out.length; this.emit(out); }
  }
  end(): void {
    const out = scrubSelfIdentification(this.pending);
    this.pending = '';
    if (out) { this.emitted += out.length; this.emit(out); }
  }
}
