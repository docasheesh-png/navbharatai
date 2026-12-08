/**
 * 🕯️ The horror family's words (game-maker plan P5, E5 #11). A LEAF module (no imports), so the kit seed and the genre
 * registry read the same list without an import cycle.
 */
export const HORROR_WORDS =
  /\bhorror\b|\bscary\b|\bhaunted\b|\bbhutiya\b|\bbhoot\s*(?:wala\s*|wali\s*)?(?:game|khel)\b|\bdara+(?:[vw]a?)?n[ai]\b|हॉरर|डरावना|भूतिया|भूत\s*(?:वाला\s*)?(?:गेम|खेल)/i;

/** Does the request name horror? PURE. */
export function namesHorror(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  return !!text.trim() && HORROR_WORDS.test(text);
}
