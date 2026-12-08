/**
 * ⚔️ The RTS family's words (game-maker plan P5, E5 #10). A LEAF module (no imports), so the kit seed and the
 * genre registry read the same list without an import cycle.
 */
export const RTS_WORDS =
  /\brts\b|\breal[\s-]?time\s+strategy\b|\bstrategy\s+(?:game|battle)\b|आरटीएस|रणनीति\s*(?:गेम|खेल)/i;

/** Does the request name an RTS / real-time strategy game? PURE. */
export function namesRts(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  return !!text.trim() && RTS_WORDS.test(text);
}
