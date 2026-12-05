/**
 * 🚆 The train simulator family's words (game-maker plan P5, E5 #8). A LEAF module (no imports), so the kit seed and the
 * genre registry read the same list without an import cycle.
 */
export const TRAIN_SIM_WORDS =
  /\b(?:train|railway|rail|metro|locomotive)\b[^.!?\n]{0,30}\b(?:simulator|simulation|sim|driving|driver)\b|\b(?:driving|driver)\b[^.!?\n]{0,20}\b(?:train|railway|metro)\b|ट्रेन\s*(?:सिम्युलेटर|सिमुलेटर|चलाने|ड्राइविंग)|रेल\s*(?:गाड़ी\s*)?(?:सिम्युलेटर|सिमुलेटर|चलाने)/i;

/** Does the request name a train simulator game? PURE. */
export function namesTrainSim(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  return !!text.trim() && TRAIN_SIM_WORDS.test(text);
}
