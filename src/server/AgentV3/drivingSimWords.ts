/**
 * 🚌 The bus-driving simulator family's words (game-maker plan P5, E5 #8). A LEAF module (no imports), so the kit seed and
 * the genre registry read the same list without an import cycle.
 */
export const BUS_DRIVING_WORDS =
  /\bbus\b[^.!?\n]{0,30}\b(?:driving|driver|simulator|simulation|sim)\b|\b(?:driving|driver)\b[^.!?\n]{0,20}\bbus\b|\bcity\s+bus\b|बस\s*(?:ड्राइविंग|चलाने|ड्राइवर)|ड्राइविंग\s*बस/i;

/** Does the request name a bus driving game? PURE. */
export function namesBusDriving(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  return !!text.trim() && BUS_DRIVING_WORDS.test(text);
}
