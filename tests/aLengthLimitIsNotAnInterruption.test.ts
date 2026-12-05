/**
 * User report 2026-12-05 ("False or misleading"): a Hindi Free Chat answer about differentiation formulas stopped after
 * its heading and the first symbols of a formula, then said "The response was interrupted. Please try again."
 *
 * Class: an answer that stopped at its own length limit (finish_reason "length") was reported like a provider that went
 * quiet, with advice that cannot work — asking again sends the same question under the same cap. And the two suppliers
 * that pick their model at run time (Mitrify, Qubax), which may spend hidden reasoning tokens first, still got the bare
 * 250-token reply cap that the fixed reasoning rungs were exempted from. See src/server/AI/FreeChain/lengthLimit.ts.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  LENGTH_LIMIT_CODES, LENGTH_LIMIT_NOTICE, LENGTH_LIMIT_STREAM_NOTE, RUNTIME_PICKED_SUPPLIER_MAX_TOKENS, runtimePickedSupplierMaxTokens,
} from '../src/server/AI/FreeChain/lengthLimit';

const read = (p: string) => readFileSync(p, 'utf8');

describe('the length-limit notice', () => {
  it('says what happened and what works, and never "try again"', () => {
    expect(LENGTH_LIMIT_NOTICE).toMatch(/length limit/);
    expect(LENGTH_LIMIT_NOTICE).toMatch(/continue/);
    expect(LENGTH_LIMIT_NOTICE).not.toMatch(/interrupted|try again|went quiet/i);
    expect(LENGTH_LIMIT_STREAM_NOTE).toContain(LENGTH_LIMIT_NOTICE);
  });
  it('names no provider (White-Label Law)', () => {
    expect(`${LENGTH_LIMIT_NOTICE} ${LENGTH_LIMIT_STREAM_NOTE}`).not.toMatch(/mitrify|qubax|deepseek|llama|gemini|groq|openai|glm|claude/i);
  });
});

describe('a run-time-picked supplier gets room to think', () => {
  it('never the bare 250 reply cap, and never less than a raised one', () => {
    expect(runtimePickedSupplierMaxTokens({ features: { replyMaxTokens: 250 } } as never)).toBe(RUNTIME_PICKED_SUPPLIER_MAX_TOKENS);
    expect(runtimePickedSupplierMaxTokens({ features: { replyMaxTokens: 2000 } } as never)).toBe(2000);
  });
  it('Mitrify and Qubax are sent that budget, not replyMaxTokens', () => {
    const runtime = read('src/server/AI/FreeChain/runtime.ts');
    expect(runtime).not.toContain('max_tokens: cfg.features.replyMaxTokens');
    expect(runtime.match(/max_tokens: runtimePickedSupplierMaxTokens\(cfg\)/g)).toHaveLength(2);
  });
});

describe('CENSUS: every length stop is named apart from a dropped stream, everywhere it can happen', () => {
  it('both run-time-picked suppliers raise a length code on finish_reason "length"', () => {
    expect(read('src/server/lib/mitrify.ts')).toContain("if (choice?.finish_reason === 'length') throw new MitrifyError('MITRIFY_LENGTH_LIMIT'");
    expect(read('src/server/lib/qubax.ts')).toContain("if (choice?.finish_reason === 'length') throw new QubaxError('QUBAX_LENGTH_LIMIT');");
    expect([...LENGTH_LIMIT_CODES].sort()).toEqual(['MITRIFY_LENGTH_LIMIT', 'QUBAX_LENGTH_LIMIT']);
  });
  it('the free chain never pairs a length stop with the "interrupted" wording', () => {
    const runtime = read('src/server/AI/FreeChain/runtime.ts');
    // The literal lives in exactly one constant; a new copy pasted at a new site fails here.
    expect(runtime.match(/The response was interrupted\. Please try again\./g)).toHaveLength(1);
    const lengthSite = runtime.slice(runtime.indexOf("response.finishReason === 'length'"), runtime.indexOf("attempt.reason = 'served';", runtime.indexOf("response.finishReason === 'length'")));
    expect(lengthSite).toContain('LENGTH_LIMIT_NOTICE');
    expect(lengthSite).toContain('truncated: true');
    expect(lengthSite).not.toContain('INTERRUPTED_NOTICE');
    for (const supplier of ["trace.rung = 'mitrify'; return done({ content: input.onChunk", "trace.rung = 'qubax'; return done({ content: input.onChunk"]) {
      const at = runtime.indexOf(supplier);
      expect(at, supplier).toBeGreaterThan(0);
      expect(runtime.slice(at - 200, at + 400)).toMatch(/LENGTH_LIMIT_CODES\.has\(error\.code\)[\s\S]*truncated \? LENGTH_LIMIT_NOTICE : INTERRUPTED_NOTICE/);
    }
  });
  it('the streaming chat route says "length limit", not "the engine went quiet", for a truncated answer', () => {
    expect(read('src/server/routes/chat.ts')).toContain('c: outcome.truncated ? LENGTH_LIMIT_STREAM_NOTE :');
  });
});
