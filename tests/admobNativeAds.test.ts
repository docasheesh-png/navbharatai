import { describe, it, expect } from 'vitest';
import {
  DEFAULT_APP_OPEN_GRACE_LAUNCHES,
  adMobEnabled,
  adMobAppOpenEnabled,
  appOpenGraceLaunches,
  parseAdMobUnitId,
  googleAdsPublicConfig,
} from '../src/server/lib/googleAdsConfig';
import {
  recordNativeLaunch,
  resolvePlatformAdMobUnitId,
  shouldShowAppOpenAd,
} from '../src/lib/admobNative';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    clearSession: () => { m.delete('nb_admob_launch_counted_v1'); },
  };
}

describe('AdMob native config & kill switches (PR 8)', () => {
  it('stays completely inert (all null) when ADMOB_* env vars are unset', () => {
    const cfg = googleAdsPublicConfig({});
    expect(cfg.admob.enabled).toBe(true);
    expect(cfg.admob.appOpenEnabled).toBe(true);
    expect(cfg.admob.appOpenAfterLaunches).toBe(DEFAULT_APP_OPEN_GRACE_LAUNCHES);
    expect(cfg.admob.androidAppOpenId).toBeNull();
    expect(cfg.admob.iosAppOpenId).toBeNull();
    expect(cfg.admob.androidRewardedId).toBeNull();
    expect(cfg.admob.iosRewardedId).toBeNull();
  });

  it('validates AdMob unit IDs and honours NAVBHARAT_ADMOB=off / NAVBHARAT_ADMOB_APP_OPEN=off / NAVBHARAT_GOOGLE_ADS=off', () => {
    const validOpen = 'ca-app-pub-1234567890123456/1111111111';
    const validReward = 'ca-app-pub-1234567890123456/2222222222';
    expect(parseAdMobUnitId(validOpen)).toBe(validOpen);
    expect(parseAdMobUnitId('ca-app-pub-bad')).toBeNull();
    expect(parseAdMobUnitId('')).toBeNull();

    const full = googleAdsPublicConfig({
      ADMOB_ANDROID_APP_OPEN_ID: validOpen,
      ADMOB_ANDROID_REWARDED_ID: validReward,
    });
    expect(full.admob.androidAppOpenId).toBe(validOpen);
    expect(full.admob.androidRewardedId).toBe(validReward);

    // App Open kill switch keeps rewarded working
    const noOpen = googleAdsPublicConfig({
      NAVBHARAT_ADMOB_APP_OPEN: 'off',
      ADMOB_ANDROID_APP_OPEN_ID: validOpen,
      ADMOB_ANDROID_REWARDED_ID: validReward,
    });
    expect(noOpen.admob.appOpenEnabled).toBe(false);
    expect(noOpen.admob.androidAppOpenId).toBeNull();
    expect(noOpen.admob.androidRewardedId).toBe(validReward);

    // Master AdMob kill switch disables both
    expect(adMobEnabled({ NAVBHARAT_ADMOB: 'off' })).toBe(false);
    expect(adMobAppOpenEnabled({ NAVBHARAT_ADMOB: 'off' })).toBe(false);
    expect(adMobEnabled({ NAVBHARAT_GOOGLE_ADS: 'off' })).toBe(false);
    expect(appOpenGraceLaunches({})).toBe(5);
    expect(appOpenGraceLaunches({ ADMOB_APP_OPEN_AFTER_LAUNCHES: '7' })).toBe(7);
  });
});

describe('Native App Open 5-launch grace & hosting-plan ad-free enforcement', () => {
  const unit = 'ca-app-pub-1234567890123456/1111111111';

  it('never shows App Open on launches 1..5, and shows on launch 6+ for unpaid users', () => {
    const local = memoryStorage();
    for (let launch = 1; launch <= 5; launch++) {
      const sess = memoryStorage();
      const count = recordNativeLaunch(local, sess);
      expect(count).toBe(launch);
      // Re-reading in same session does not double-increment
      expect(recordNativeLaunch(local, sess)).toBe(launch);
      expect(
        shouldShowAppOpenAd({
          isNative: true,
          enabled: true,
          appOpenEnabled: true,
          adUnitId: unit,
          launchCount: count,
          graceLaunches: 5,
          audience: 'ads',
        }),
      ).toBe(false);
    }

    // 6th launch → allowed for 'ads' audience
    const sixth = recordNativeLaunch(local, memoryStorage());
    expect(sixth).toBe(6);
    expect(
      shouldShowAppOpenAd({
        isNative: true,
        enabled: true,
        appOpenEnabled: true,
        adUnitId: unit,
        launchCount: sixth,
        graceLaunches: 5,
        audience: 'ads',
      }),
    ).toBe(true);
  });

  it('NEVER shows App Open to active hosting-plan users, on web, or when unconfigured/disabled', () => {
    // Active hosting plan ('ad-free') → NEVER even on launch 100
    expect(
      shouldShowAppOpenAd({
        isNative: true,
        enabled: true,
        appOpenEnabled: true,
        adUnitId: unit,
        launchCount: 100,
        graceLaunches: 5,
        audience: 'ad-free',
      }),
    ).toBe(false);

    // Web → NEVER
    expect(
      shouldShowAppOpenAd({
        isNative: false,
        enabled: true,
        appOpenEnabled: true,
        adUnitId: unit,
        launchCount: 10,
        graceLaunches: 5,
        audience: 'ads',
      }),
    ).toBe(false);

    // Missing unit ID → NEVER
    expect(
      shouldShowAppOpenAd({
        isNative: true,
        enabled: true,
        appOpenEnabled: true,
        adUnitId: null,
        launchCount: 10,
        graceLaunches: 5,
        audience: 'ads',
      }),
    ).toBe(false);

    expect(resolvePlatformAdMobUnitId('android', unit, null)).toBe(unit);
    expect(resolvePlatformAdMobUnitId('ios', unit, null)).toBeNull();
    expect(resolvePlatformAdMobUnitId('web', unit, unit)).toBeNull();
  });
});
