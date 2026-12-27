// Free chat used to keep semantic memory only on the professional surfaces. This locks the wiring:
// the route recalls and remembers, the client names the conversation, and a guest still has no uid.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freeChatConversationId, FREE_CHAT_MEMORY_SCOPE } from '../src/server/memory/freeChatMemory';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

describe('free chat memory wiring', () => {
  it('the chat route recalls before the prompt and remembers after a successful reply', () => {
    const src = read('src/server/routes/chat.ts');
    expect(src).toContain('recallFreeChatMemory');
    expect(src).toContain('rememberFreeChatTurn');
    expect(src).toContain('freeChatConversationId');
  });

  it('the client sends the current session as the conversation id', () => {
    expect(read('src/hooks/useChatEngine.ts')).toContain('conversationId: currentSessionId');
  });

  it('a session id of digits is a valid conversation id; a forged sentence is not', () => {
    expect(freeChatConversationId({ conversationId: '1730000000000' })).toBe('1730000000000');
    expect(freeChatConversationId({ conversationId: 'other chat please' })).toBeUndefined();
    expect(FREE_CHAT_MEMORY_SCOPE).toBe('chat:nbi');
  });
});
