/**
 * Q-3518 (found 2026-11-26 while registering the game follow-ups): the keyword intent pass read "<thing> daalo" — the commonest
 * Hindi way to say "put X into the game" — as CHAT. "game me enemy daalo", "game me coins daalo" were answered with a chat reply
 * whenever the intention reader was not consulted. "daalo / dalo / daal do" now mark an edit of what exists. A question in the
 * first person ("daalu?", "daale?") stays chat, and a refusal ("mat daalo") stays low so the intention reader decides.
 */
import { describe, expect, it } from 'vitest';
import { classifyIntentWithConfidence } from '../src/server/AgentV3/IntentClassifier';

const intent = (m: string) => classifyIntentWithConfidence(m);

describe('Q-3518: "<thing> daalo" is an order to change the game, not chat', () => {
  it('the reported orders reach work, high', () => {
    for (const m of ['game me enemy daalo', 'game me coins daalo', 'police daal do', 'game me 10 zombie dalo', 'ek police car daal dijiye']) {
      expect(intent(m), m).toMatchObject({ intent: 'edit_existing', confidence: 'high' });
    }
  });
  it('a first-person question stays chat; a refusal is left to the intention reader', () => {
    for (const m of ['kya main enemy daalu?', 'enemy kaise daale?']) expect(intent(m).intent, m).toBe('chat');
    expect(intent('enemy mat daalo').confidence).toBe('low');
  });
});
