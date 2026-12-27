// Native-script Hindi questions used to miss every Roman question rule, so a long Devanagari
// question could hard-lock as a build. The Devanagari cap already sent mixed script to the reader;
// this locks the question detector itself.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readsAsQuestion, readerlessIntent } from '../src/server/AgentV3/IntentClassifier';

describe('a Hindi question in native script is a question', () => {
  it.each([
    'यह ऐप कैसे खोलूँ',
    'क्या मैं प्रॉम्प्ट डालूँ',
    'कैसे बनाऊँ',
    'yeh app kaise kholu',
    'eppadi advertise panrathu',
    'ela cheyali ee app',
  ])('%s', (msg) => {
    expect(readsAsQuestion(msg.toLowerCase())).toBe(true);
  });

  it('a Devanagari build order is not turned into a question', () => {
    expect(readsAsQuestion('एक टूडू ऐप बनाओ')).toBe(false);
  });

  it('when the reader cannot answer, a Devanagari question falls to chat', () => {
    expect(readerlessIntent('यह ऐप कैसे खोलूँ')).toBe('chat');
  });

  it('the intention reader is shown Indian-language examples', () => {
    const src = readFileSync(join(process.cwd(), 'src/server/AgentV3/IntentClassifier.ts'), 'utf8');
    expect(src).toContain('यह ऐप कैसे खोलूँ');
    expect(src).toContain('usme login add karo');
  });
});
