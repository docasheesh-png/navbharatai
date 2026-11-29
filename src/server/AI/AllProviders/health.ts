// Health / medical turns stay EXACTLY as they are (owner 2026-11-29): no added rung, no race, no expensive model.
// Doctor AI (routes/sda.ts) is not wired to ALL_PROVIDERS at all; this covers Chat and the Professionals.

/** The Free Chat health-turn test (FreeChain/requestContext.ts uses this same pattern). */
export const HEALTH_TURN_PATTERN = /\b(doctor|patient|diagnos\w*|symptom\w*|medicine|dose|pregnan\w*|medical|health)\b|दवा|बीमारी|मरीज़|मरीज|डॉक्टर|स्वास्थ्य|रोग/u;

export function isHealthMessage(message: string): boolean {
  return HEALTH_TURN_PATTERN.test(String(message ?? '').toLowerCase());
}

/** Professionals whose whole subject is health or care: every turn with them is a health turn. */
export const HEALTH_PROFESSIONAL_IDS: readonly string[] = Object.freeze([
  'pharmacist_ai', 'firstaid_ai', 'maternity_ai', 'nutritionist_ai', 'eldercare_ai', 'fitness_ai', 'wellness_ai', 'yoga_ai',
  'hygiene_ai', 'vet_ai', 'disability_ai', 'doctor_ai', 'sda',
]);

export function isHealthProfessionalTurn(professionalId: string, message: string): boolean {
  return HEALTH_PROFESSIONAL_IDS.includes(professionalId) || /doctor|medic|health|pharma|nurse|therap|psych|dental/i.test(professionalId) || isHealthMessage(message);
}
