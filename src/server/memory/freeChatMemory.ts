// Free-chat semantic memory — the same gated recall professionals already use, scoped to ONE chat.
//
// SEMANTIC_MEMORY stays the master switch (default off). A guest has no verified user id, so nothing
// is read or written. A conversation id keeps one chat's words out of another. Every failure is
// swallowed except a selected-gateway terminal denial, which conversationMemory already propagates.

import { retrieveMemoryBlock, rememberTurn } from './conversationMemory';
import { conversationIdFromBody } from '../professionals/conversationId';

export const FREE_CHAT_MEMORY_SCOPE = 'chat:nbi';

export function freeChatConversationId(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const row = body as { conversationId?: unknown; sessionId?: unknown };
  return conversationIdFromBody(row.conversationId) ?? conversationIdFromBody(row.sessionId);
}

export async function recallFreeChatMemory(
  userId: string | undefined | null,
  conversationId: string | undefined,
  message: string,
  history: unknown,
): Promise<string> {
  const recent: string[] = [];
  if (Array.isArray(history)) {
    for (const turn of history) {
      if (!turn || typeof turn !== 'object') continue;
      const text = (turn as { text?: unknown; content?: unknown }).text
        ?? (turn as { content?: unknown }).content;
      if (typeof text === 'string' && text.trim()) recent.push(text);
    }
  }
  return retrieveMemoryBlock(userId, FREE_CHAT_MEMORY_SCOPE, message, recent, conversationId);
}

export async function rememberFreeChatTurn(
  userId: string | undefined | null,
  conversationId: string | undefined,
  userText: string,
  assistantText: string,
): Promise<void> {
  if (!assistantText.trim()) return;
  await rememberTurn(userId, FREE_CHAT_MEMORY_SCOPE, userText, assistantText, conversationId);
}
