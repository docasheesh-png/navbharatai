import { describe, it, expect, afterEach } from 'vitest';
import {
  onboardingEligible,
  freeOnboardingLimit,
  freeFirstBuildEnabled,
  freeBuildMaxCostUsd,
  freeBuildDailyBudgetUsd,
  evaluateFreeFirstBuild,
  hashDeviceId,
  DEFAULT_FREE_ONBOARDING_BUILDS,
  DEFAULT_FREE_BUILD_MAX_COST_USD,
  DEFAULT_FREE_BUILD_DAILY_BUDGET_USD,
} from '../src/server/lib/OnboardingCreditStore';

describe('onboardingEligible (P9 — pure free-build policy)', () => {
  it('returns false when limit is 0 or negative', () => {
    expect(onboardingEligible(0, 0)).toBe(false);
    expect(onboardingEligible(0, -1)).toBe(false);
  });

  it('allows builds up to limit and blocks once reached', () => {
    expect(onboardingEligible(0, 1)).toBe(true);
    expect(onboardingEligible(1, 1)).toBe(false);
    expect(onboardingEligible(0, 3)).toBe(true);
    expect(onboardingEligible(2, 3)).toBe(true);
    expect(onboardingEligible(3, 3)).toBe(false);
  });

  it('handles undefined used count and non-finite limits safely', () => {
    expect(onboardingEligible(undefined, 1)).toBe(true);
    expect(onboardingEligible(0, NaN)).toBe(false);
    expect(onboardingEligible(0, Infinity)).toBe(false);
  });
});

describe('freeOnboardingLimit & kill switch (Option C)', () => {
  const prevLimit = process.env.AGENTV3_FREE_ONBOARDING_BUILDS;
  const prevFlag = process.env.NAVBHARAT_FREE_FIRST_BUILD;

  afterEach(() => {
    if (prevLimit === undefined) delete process.env.AGENTV3_FREE_ONBOARDING_BUILDS;
    else process.env.AGENTV3_FREE_ONBOARDING_BUILDS = prevLimit;
    if (prevFlag === undefined) delete process.env.NAVBHARAT_FREE_FIRST_BUILD;
    else process.env.NAVBHARAT_FREE_FIRST_BUILD = prevFlag;
  });

  it('defaults to 1 free build when unset (default-ON)', () => {
    delete process.env.AGENTV3_FREE_ONBOARDING_BUILDS;
    delete process.env.NAVBHARAT_FREE_FIRST_BUILD;
    expect(freeFirstBuildEnabled()).toBe(true);
    expect(freeOnboardingLimit()).toBe(DEFAULT_FREE_ONBOARDING_BUILDS);
  });

  it('kill switch NAVBHARAT_FREE_FIRST_BUILD=off disables even if limit env is set', () => {
    process.env.NAVBHARAT_FREE_FIRST_BUILD = 'off';
    process.env.AGENTV3_FREE_ONBOARDING_BUILDS = '3';
    expect(freeFirstBuildEnabled()).toBe(false);
    expect(freeOnboardingLimit()).toBe(0);
  });

  it('respects explicit AGENTV3_FREE_ONBOARDING_BUILDS=0 and positive integers', () => {
    delete process.env.NAVBHARAT_FREE_FIRST_BUILD;
    process.env.AGENTV3_FREE_ONBOARDING_BUILDS = '0';
    expect(freeOnboardingLimit()).toBe(0);
    process.env.AGENTV3_FREE_ONBOARDING_BUILDS = '-2';
    expect(freeOnboardingLimit()).toBe(0);
    process.env.AGENTV3_FREE_ONBOARDING_BUILDS = '3';
    expect(freeOnboardingLimit()).toBe(3);
  });

  it('uses conservative cost & daily budget defaults when unset', () => {
    expect(freeBuildMaxCostUsd({})).toBe(DEFAULT_FREE_BUILD_MAX_COST_USD);
    expect(freeBuildDailyBudgetUsd({})).toBe(DEFAULT_FREE_BUILD_DAILY_BUDGET_USD);
    expect(freeBuildDailyBudgetUsd({ AGENTV3_FREE_BUILD_DAILY_BUDGET_USD: '25' })).toBe(25);
  });
});

describe('evaluateFreeFirstBuild — Option C guardrails', () => {
  const base = {
    freeBuildsUsed: 0,
    limit: 1,
    isNewBuild: true,
    phoneVerified: true,
    deviceAlreadyClaimed: false,
    powerLevel: 'normal',
    realCostUsd: 0.08,
    maxCostUsd: 0.25,
    dailySpentUsd: 1.0,
    dailyBudgetUsd: 5.0,
  };

  it('approves a mobile-OTP-verified user on their 1st small new build on cheap tier', () => {
    expect(evaluateFreeFirstBuild(base)).toEqual({ eligible: true });
  });

  it('rejects edits (edits after a build are paid from wallet)', () => {
    expect(evaluateFreeFirstBuild({ ...base, isNewBuild: false })).toEqual({ eligible: false, reason: 'edits_are_paid' });
  });

  it('rejects unverified phone accounts', () => {
    expect(evaluateFreeFirstBuild({ ...base, phoneVerified: false })).toEqual({ eligible: false, reason: 'phone_not_verified' });
  });

  it('rejects already-claimed Android devices', () => {
    expect(evaluateFreeFirstBuild({ ...base, deviceAlreadyClaimed: true })).toEqual({ eligible: false, reason: 'device_already_claimed' });
  });

  it('rejects expensive/Opus power tiers', () => {
    expect(evaluateFreeFirstBuild({ ...base, powerLevel: 'powerful' })).toEqual({ eligible: false, reason: 'tier_not_eligible' });
    expect(evaluateFreeFirstBuild({ ...base, powerLevel: 'full_team' })).toEqual({ eligible: false, reason: 'tier_not_eligible' });
  });

  it('rejects builds above per-build cost cap or global daily budget cap', () => {
    expect(evaluateFreeFirstBuild({ ...base, realCostUsd: 0.50 })).toEqual({ eligible: false, reason: 'cost_exceeds_cap' });
    expect(evaluateFreeFirstBuild({ ...base, dailySpentUsd: 4.95 })).toEqual({ eligible: false, reason: 'daily_budget_exhausted' });
  });

  it('hashes device IDs safely and ignores short/empty values', () => {
    expect(hashDeviceId('')).toBeNull();
    expect(hashDeviceId('short')).toBeNull();
    const h = hashDeviceId('android-device-1234567890');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
  });
});
