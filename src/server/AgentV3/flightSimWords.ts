/**
 * ✈️ The flight simulator family's words (game-maker plan P5, E5 #8). A LEAF module (no imports), so the kit seed and the
 * genre registry read the same list without an import cycle.
 */
export const FLIGHT_SIM_WORDS =
  /\b(?:flight|flying|plane|airplane|aeroplane|aircraft|jet)\b[^.!?\n]{0,30}\b(?:simulator|simulation|sim|pilot)\b|\b(?:pilot)\b[^.!?\n]{0,20}\b(?:plane|flight|aircraft)\b|फ्लाइट\s*(?:सिम्युलेटर|सिमुलेटर)|फ़्लाइट\s*(?:सिम्युलेटर|सिमुलेटर)|उड़ान\s*(?:सिम्युलेटर|सिमुलेटर)|(?:हवाई\s*जहाज|विमान)\s*(?:सिम्युलेटर|सिमुलेटर|उड़ाने|चलाने)/i;

/** Does the request name a flight simulator game? PURE. */
export function namesFlightSim(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  return !!text.trim() && FLIGHT_SIM_WORDS.test(text);
}
