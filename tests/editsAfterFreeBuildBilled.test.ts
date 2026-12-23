import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decideBuildCreditScope } from '../src/server/lib/buildCreditScope';
import { evaluateFreeFirstBuild } from '../src/server/lib/OnboardingCreditStore';

describe('Option D — edits after free/reward builds bill the wallet; failed builds/edits stay ₹0', () => {
  it('allows free/reward credits ONLY on successful new builds with positive bill', () => {
    expect(decideBuildCreditScope({ resultOk: true, isEditMode: false, effectiveBilledUsd: 0.12 })).toEqual({
      action: 'eligible_for_free_credit',
      chargeWallet: false,
      mayUseFreeCredit: true,
    });
  });

  it('ALWAYS bills the wallet for successful edits and NEVER consumes a free/reward credit', () => {
    expect(decideBuildCreditScope({ resultOk: true, isEditMode: true, effectiveBilledUsd: 0.05 })).toEqual({
      action: 'bill_wallet_edit',
      chargeWallet: true,
      mayUseFreeCredit: false,
    });
    expect(
      evaluateFreeFirstBuild({
        freeBuildsUsed: 0,
        limit: 1,
        isNewBuild: false,
        phoneVerified: true,
        deviceAlreadyClaimed: false,
        powerLevel: 'normal',
        realCostUsd: 0.02,
        maxCostUsd: 0.25,
        dailySpentUsd: 0,
        dailyBudgetUsd: 5,
      }),
    ).toEqual({ eligible: false, reason: 'edits_are_paid' });
  });

  it('keeps failed builds AND failed edits at ₹0 without burning any free/reward credit', () => {
    expect(decideBuildCreditScope({ resultOk: false, isEditMode: false, effectiveBilledUsd: 0.10 })).toEqual({
      action: 'zero_failed',
      chargeWallet: false,
      mayUseFreeCredit: false,
    });
    expect(decideBuildCreditScope({ resultOk: false, isEditMode: true, effectiveBilledUsd: 0.10 })).toEqual({
      action: 'zero_failed',
      chargeWallet: false,
      mayUseFreeCredit: false,
    });
  });

  it('routes/agentv3.ts passes isNewBuild: !isEditMode into consumeFreeBuild', () => {
    const src = readFileSync(join(process.cwd(), 'src/server/routes/agentv3.ts'), 'utf8');
    expect(src).toContain('isNewBuild: !isEditMode');
  });
});
