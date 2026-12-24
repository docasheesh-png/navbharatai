// Native phone app AdMob integration (Option B & App Open 5-launch grace).
//
// 🔒 INERT ON WEB AND UNTIL CONFIGURED:
//    - Guarded by isNativeApp(); @capacitor-community/admob is dynamically imported so 0 bytes
//      load on the web first-paint path.
//    - App Open ads NEVER show during the first 5 app launches (starts on 6th launch+).
//    - Google controls skip timing and UI on App Open ads.
//    - Active hosting-plan users NEVER see App Open ads (server /api/ads/audience fails closed).
//    - Rewarded ads pass ssv: { userId, customData: userId } to feed the same /api/ads/rewarded/ssv
//      ledger as web GAM rewarded ads.

import { fetchAdAudience, fetchGoogleAdsConfig } from './googleAdsClient';
import { isNativeApp, nativePlatformName } from './mobileNative';
// Static on purpose: firebase is already in the startup graph, so import('./firebase') would split nothing (Q-625).
// This module itself is only loaded lazily, inside the installed phone app.
import { auth } from './firebase';

const LAUNCH_COUNT_KEY = 'nb_admob_launch_count_v1';
const LAUNCH_SESSION_MARK = 'nb_admob_launch_counted_v1';

/** Pure: increment and return persistent native launch count (at most once per app launch session). */
export function recordNativeLaunch(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
  session: Pick<Storage, 'getItem' | 'setItem'> | null = typeof sessionStorage !== 'undefined' ? sessionStorage : null,
): number {
  if (!storage) return 1;
  try {
    const prev = Math.max(0, parseInt(storage.getItem(LAUNCH_COUNT_KEY) || '0', 10) || 0);
    if (session && session.getItem(LAUNCH_SESSION_MARK) === '1') return Math.max(1, prev);
    const next = prev + 1;
    storage.setItem(LAUNCH_COUNT_KEY, String(next));
    session?.setItem(LAUNCH_SESSION_MARK, '1');
    return next;
  } catch {
    return 1;
  }
}

/** Pure: pick the platform-appropriate AdMob unit ID (Android or iOS), or null. */
export function resolvePlatformAdMobUnitId(
  platform: string,
  androidId: string | null | undefined,
  iosId: string | null | undefined,
): string | null {
  if (platform === 'android') return androidId || null;
  if (platform === 'ios') return iosId || null;
  return null;
}

/**
 * Pure: decide whether to show a native App Open ad.
 *   - First N launches (default 5) are ALWAYS ad-free → starts on the 6th launch (launchCount > graceLaunches).
 *   - Active hosting-plan users ('ad-free') NEVER see App Open ads.
 *   - Inert on web, when kill switch is off, or when adUnitId is unset.
 */
export function shouldShowAppOpenAd(input: {
  isNative: boolean;
  enabled: boolean;
  appOpenEnabled: boolean;
  adUnitId: string | null;
  launchCount: number;
  graceLaunches: number;
  audience: 'ads' | 'ad-free';
}): boolean {
  if (!input.isNative) return false;
  if (!input.enabled || !input.appOpenEnabled || !input.adUnitId) return false;
  if (input.audience !== 'ads') return false;
  if (!Number.isFinite(input.launchCount)) return false;
  return input.launchCount > Math.max(0, input.graceLaunches);
}

let admobInitialized = false;
let appOpenAttempted = false;

async function getAdMobPlugin() {
  const mod = await import('@capacitor-community/admob');
  if (!admobInitialized) {
    await mod.AdMob.initialize({});
    admobInitialized = true;
  }
  return mod.AdMob;
}

/**
 * Called once on native app launch. Counts every launch (1..5 ad-free), then from the 6th launch
 * shows an AdMob App Open ad ONLY if configured, enabled, and the user is NOT on an active hosting plan.
 */
async function signedInIdToken(): Promise<string | null> {
  return auth.currentUser ? await auth.currentUser.getIdToken() : null;
}

export async function maybeShowNativeAppOpenAd(
  getToken: () => Promise<string | null> = signedInIdToken,
): Promise<boolean> {
  if (!isNativeApp() || appOpenAttempted) return false;
  appOpenAttempted = true;
  try {
    const launchCount = recordNativeLaunch();
    const cfg = await fetchGoogleAdsConfig();
    const admob = cfg?.admob;
    const platform = nativePlatformName();
    const adUnitId = resolvePlatformAdMobUnitId(platform, admob?.androidAppOpenId, admob?.iosAppOpenId);
    const graceLaunches = admob?.appOpenAfterLaunches ?? 5;

    // Fast path: still within first 5 launches or unconfigured → skip audience call & SDK init.
    if (
      !shouldShowAppOpenAd({
        isNative: true,
        enabled: Boolean(cfg?.enabled && admob?.enabled),
        appOpenEnabled: Boolean(admob?.appOpenEnabled),
        adUnitId,
        launchCount,
        graceLaunches,
        audience: 'ads',
      })
    ) {
      return false;
    }

    const token = await getToken().catch(() => null);
    const audience = await fetchAdAudience(token);
    if (
      !shouldShowAppOpenAd({
        isNative: true,
        enabled: Boolean(cfg?.enabled && admob?.enabled),
        appOpenEnabled: Boolean(admob?.appOpenEnabled),
        adUnitId,
        launchCount,
        graceLaunches,
        audience,
      })
    ) {
      return false;
    }

    const AdMob = await getAdMobPlugin();
    await AdMob.loadAppOpen({ adId: adUnitId! });
    await AdMob.showAppOpen();
    return true;
  } catch {
    return false;
  }
}

/**
 * Show a native AdMob Rewarded ad with SSV user_id so Google's SSV callback credits the same
 * /api/ads/rewarded/ssv ledger (20 verified views = 1 free small new app build).
 */
export async function showNativeRewardedAd(input: { adUnitId: string; userId: string }): Promise<boolean> {
  if (!isNativeApp() || !input.adUnitId || !input.userId) return false;
  const AdMob = await getAdMobPlugin();
  await AdMob.prepareRewardVideoAd({
    adId: input.adUnitId,
    ssv: { userId: input.userId, customData: input.userId },
  });
  await AdMob.showRewardVideoAd();
  return true;
}
