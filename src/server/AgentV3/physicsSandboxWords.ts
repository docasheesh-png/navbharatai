/**
 * 🧱 The physics-sandbox family's words (game-maker plan P5, E5 #12). A LEAF module (no imports), so the kit seed, the
 * genre registry and the map reader can all read the same list without an import cycle.
 */
export const PHYSICS_SANDBOX_WORDS =
  /\bphysics[\s-]*(?:based\s+)?(?:sandbox|playground|toy|simulation\s+sandbox)\b|\bragdoll\s+(?:sandbox|playground|physics)\b|\bsandbox\s+(?:physics|with\s+physics)\b|फिजिक्स\s*सैंडबॉक्स|फ़िज़िक्स\s*सैंडबॉक्स/i;

/** Does the request ask for a physics sandbox GAME? Only a game, never one the request says is 2D. PURE. */
export function namesPhysicsSandbox(request: string | null | undefined): boolean {
  const text = String(request ?? '');
  return !!text.trim() && PHYSICS_SANDBOX_WORDS.test(text);
}
