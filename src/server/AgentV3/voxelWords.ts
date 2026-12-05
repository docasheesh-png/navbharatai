/**
 * 🧱 The voxel sandbox family's words (game-maker plan P5, E5 #9). A LEAF module (no imports), so the kit seed and the
 * genre registry read the same list without an import cycle.
 */
export const VOXEL_WORDS =
  /\bvoxel\b|\bminecraft\b|\bblock\s*(?:building|builder|sandbox|world|craft)\b|\bcrafting\s*(?:and\s*building\s*)?(?:game|sandbox)\b|वॉक्सेल|ब्लॉक\s*(?:बनाने|वाला\s*गेम)/i;

/** Does the request name a voxel / block sandbox game? PURE. */
export function namesVoxel(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  return !!text.trim() && VOXEL_WORDS.test(text);
}
