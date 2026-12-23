/**
 * Single source of truth for which builds a free-build credit (Option C first-build OR
 * Option B rewarded-ad credit) may waive.
 *
 * Owner Model D (locked):
 *   1. Free / reward build credits apply ONLY to a successful brand-new app build (isNewBuild === true).
 *   2. Edits / changes after a build (isEditMode === true) ALWAYS bill the wallet — they never
 *      consume a free-first-build or reward-build credit.
 *   3. Failed builds and failed edits remain ₹0 (resultOk === false never charges the wallet AND
 *      never burns a free/reward credit).
 */
export interface BuildCreditDecisionInput {
  resultOk: boolean;
  isEditMode: boolean;
  effectiveBilledUsd: number;
}

export type BuildCreditDecision =
  | { action: 'zero_failed'; chargeWallet: false; mayUseFreeCredit: false }
  | { action: 'bill_wallet_edit'; chargeWallet: true; mayUseFreeCredit: false }
  | { action: 'eligible_for_free_credit'; chargeWallet: false; mayUseFreeCredit: true }
  | { action: 'zero_already'; chargeWallet: false; mayUseFreeCredit: false };

/** Pure invariant deciding whether a settled build may use a free/reward credit or must bill the wallet. */
export function decideBuildCreditScope(input: BuildCreditDecisionInput): BuildCreditDecision {
  if (!input.resultOk) {
    return { action: 'zero_failed', chargeWallet: false, mayUseFreeCredit: false };
  }
  if (!(input.effectiveBilledUsd > 0)) {
    return { action: 'zero_already', chargeWallet: false, mayUseFreeCredit: false };
  }
  if (input.isEditMode) {
    return { action: 'bill_wallet_edit', chargeWallet: true, mayUseFreeCredit: false };
  }
  return { action: 'eligible_for_free_credit', chargeWallet: false, mayUseFreeCredit: true };
}
