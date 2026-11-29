// One streaming call to one added rung: OpenAI-compatible chat/completions or Anthropic Messages, both over SSE.
// Abortable (the race aborts its losers), time-bounded, and honest about emptiness: a reply with no visible text
// (a reasoning model that spent its whole budget thinking) is a FAILURE, so the chain skips that rung.

import { assertLegacyInferenceAllowed } from '../inferencePolicy';
import { anthropicTotalInput } from '../../lib/anthropicUsage';
import type { ExtraRung } from './rungs';

export interface RungRequest {
  system: string;
  prompt: string;
  maxTokens: number;
  signal: AbortSignal;
  /** Each piece of VISIBLE answer text, in order. Reasoning/thinking text is never passed here. */
  onDelta?: (text: string) => void;
}

export interface RungResult {
  content: string;
  model: string;
  usage: { inputTokens: number; outputTokens: number } | null;
  latencyMs: number;
}

export class RungFailure extends Error {
  constructor(message: string, readonly kind: 'http' | 'empty' | 'timeout' | 'aborted' | 'network' | 'policy', readonly status?: number, readonly partial = '') {
    super(message);
    this.name = 'RungFailure';
  }
}

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;
let fetchImpl: FetchLike = (input, init) => fetch(input, init);
/** TEST ONLY: swap the network for a fake. Returns the previous implementation. */
export function __setRungFetchForTests(next: FetchLike | null): FetchLike {
  const prev = fetchImpl;
  fetchImpl = next ?? ((input, init) => fetch(input, init));
  return prev;
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
function envMs(name: string, fallback: number, min: number, max: number): number {
  const n = Number(process.env[name]);
  return process.env[name]?.trim() && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function body(rung: ExtraRung, req: RungRequest): string {
  if (rung.wire === 'anthropic') {
    return JSON.stringify({ model: rung.model, max_tokens: req.maxTokens, stream: true, system: req.system, messages: [{ role: 'user', content: req.prompt }] });
  }
  // `stream_options` only where the provider is known to accept it; an unknown field can be a 400 elsewhere.
  return JSON.stringify({ model: rung.model, max_tokens: req.maxTokens, stream: true, ...(rung.streamUsage ? { stream_options: { include_usage: true } } : {}),
    messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.prompt }] });
}

function headers(rung: ExtraRung): Record<string, string> {
  return rung.wire === 'anthropic'
    ? { 'content-type': 'application/json', 'x-api-key': rung.apiKey, 'anthropic-version': '2023-06-01' }
    : { 'content-type': 'application/json', authorization: `Bearer ${rung.apiKey}` };
}

/** Pull visible text and usage out of one SSE `data:` payload. */
function readEvent(rung: ExtraRung, data: string, usage: { input: number; output: number; seen: boolean }): string {
  let json: any;
  try { json = JSON.parse(data); } catch { return ''; }
  if (rung.wire === 'anthropic') {
    if (json?.type === 'message_start') { usage.input = anthropicTotalInput(json.message?.usage); usage.output = num(json.message?.usage?.output_tokens); usage.seen = true; }
    if (json?.type === 'message_delta' && json.usage) { usage.output = num(json.usage.output_tokens) || usage.output; usage.seen = true; }
    if (json?.type === 'content_block_delta' && json.delta?.type === 'text_delta') return String(json.delta.text ?? '');
    if (json?.type === 'error') throw new RungFailure(String(json.error?.type ?? 'provider-error'), 'http');
    return '';
  }
  // Usage at the top level (OpenAI style) or on the final choice (Moonshot style).
  const u = json?.usage ?? json?.choices?.[0]?.usage;
  if (u) { usage.input = num(u.prompt_tokens) || usage.input; usage.output = num(u.completion_tokens) || usage.output; usage.seen = true; }
  if (json?.error) throw new RungFailure('provider-error', 'http');
  const delta = json?.choices?.[0]?.delta;
  // `reasoning_content` / `reasoning` are the model thinking out loud — never shown, never counted as an answer.
  return typeof delta?.content === 'string' ? delta.content : '';
}

/** Call one rung and stream its visible text. Throws RungFailure on any failure, including an empty answer. */
export async function callRung(rung: ExtraRung, req: RungRequest): Promise<RungResult> {
  const started = Date.now();
  const local = new AbortController();
  const stop = (kind: 'timeout' | 'aborted') => { if (!local.signal.aborted) local.abort(kind); };
  const onParent = () => stop('aborted');
  if (req.signal.aborted) throw new RungFailure('aborted', 'aborted');
  // The same pre-dispatch policy every other direct text provider obeys (free-answer quota, strict-free, canary,
  // gateway selection, Surplus build scope). Refused ⇒ nothing is sent; the chain skips this rung.
  try { assertLegacyInferenceAllowed('direct-text-provider'); } catch { throw new RungFailure('policy', 'policy'); }
  req.signal.addEventListener('abort', onParent, { once: true });
  // No first byte within FIRST_BYTE ⇒ give up; no new bytes for IDLE once streaming ⇒ give up; never past TOTAL.
  const firstByteMs = envMs('ALL_PROVIDERS_FIRST_BYTE_MS', 20_000, 2_000, 120_000);
  const idleMs = envMs('ALL_PROVIDERS_IDLE_MS', 30_000, 2_000, 120_000);
  const totalMs = envMs('ALL_PROVIDERS_TOTAL_MS', 90_000, 5_000, 300_000);
  let timedOut = false;
  let idle: ReturnType<typeof setTimeout> = setTimeout(() => { timedOut = true; stop('timeout'); }, firstByteMs);
  const total = setTimeout(() => { timedOut = true; stop('timeout'); }, totalMs);
  const bump = () => { clearTimeout(idle); idle = setTimeout(() => { timedOut = true; stop('timeout'); }, idleMs); };
  let content = '';
  const usage = { input: 0, output: 0, seen: false };
  try {
    let res: Response;
    try {
      res = await fetchImpl(rung.url, { method: 'POST', headers: headers(rung), body: body(rung, req), signal: local.signal });
    } catch {
      throw new RungFailure(timedOut ? 'timeout' : req.signal.aborted ? 'aborted' : 'network', timedOut ? 'timeout' : req.signal.aborted ? 'aborted' : 'network');
    }
    if (!res.ok || !res.body) {
      try { await res.body?.cancel(); } catch { /* ignore */ }
      throw new RungFailure(`http-${res.status}`, 'http', res.status);
    }
    bump();
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bump();
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, nl).replace(/\r$/, '');
          buffer = buffer.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          const text = readEvent(rung, data, usage);
          if (text) { content += text; req.onDelta?.(text); }
        }
      }
    } catch (error) {
      try { await reader.cancel(); } catch { /* ignore */ }
      if (error instanceof RungFailure) throw new RungFailure(error.message, error.kind, error.status, content);
      const kind = timedOut ? 'timeout' : req.signal.aborted ? 'aborted' : 'network';
      throw new RungFailure(kind, kind, undefined, content);
    }
    if (!content.trim()) throw new RungFailure('empty', 'empty');
    return { content, model: rung.model, usage: usage.seen ? { inputTokens: usage.input, outputTokens: usage.output } : null, latencyMs: Date.now() - started };
  } finally {
    clearTimeout(idle);
    clearTimeout(total);
    req.signal.removeEventListener('abort', onParent);
  }
}
