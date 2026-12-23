// Client-side Google Ads loader, safe-surface policy, and 5-visit vignette grace counter.
//
// 🔒 INERT WHEN UNCONFIGURED: never injects any Google script until /api/public-config returns
//    enabled === true AND a valid adsenseClientId AND /api/ads/audience confirms 'ads'.
// 🔒 STRICT NO-AD SURFACES: AI chat, Pro builder, game maker, live preview, maps, billing,
//    wallet, settings, legal/support/status, admin, and user-published /pwa/ apps NEVER load ads.
// 🔒 ACTIVE HOSTING PLAN = AD-FREE: fails closed on any auth/network uncertainty.

import { initGoogleConsentDefaults } from './consent';

export type GoogleAdSlotKey = 'seoBanner' | 'martTile' | 'homeBanner';

export interface ClientGoogleAdsConfig {
  enabled: boolean;
  adsenseClientId: string | null;
  slots: Record<GoogleAdSlotKey, string | null>;
  vignetteAfterVisits: number;
  gamNetworkCode: string | null;
  gamRewardedUnitPath: string | null;
  admob?: {
    enabled: boolean;
    appOpenEnabled: boolean;
    appOpenAfterLaunches: number;
    androidAppOpenId: string | null;
    iosAppOpenId: string | null;
    androidRewardedId: string | null;
    iosRewardedId: string | null;
  };
}

const VISIT_KEY = 'nb_ads_visit_count_v1';
const SESSION_MARK = 'nb_ads_visit_counted_v1';

const BLOCKED_PREFIXES = [
  '/chat',
  '/pro',
  '/builder',
  '/engineer',
  '/game',
  '/preview',
  '/map',
  '/billing',
  '/wallet',
  '/settings',
  '/privacy',
  '/terms',
  '/refund',
  '/dpa',
  '/grievance',
  '/security',
  '/contact',
  '/delete-account',
  '/status',
  '/support',
  '/pwa',
  '/admin',
];

/** Pure: returns false on every NO-ad surface (chat, builder, preview, maps, billing, legal, pwa, admin). */
export function isSafeWebAdPath(pathname: string): boolean {
  const p = String(pathname || '/').toLowerCase().trim();
  for (const prefix of BLOCKED_PREFIXES) {
    if (p === prefix || p.startsWith(prefix + '/')) return false;
  }
  return true;
}

/** Pure: web vignette/interstitial only allowed AFTER the first N visits (default 5 → 6th visit+). */
export function shouldAllowWebVignette(visitCount: number, graceVisits = 5): boolean {
  return Number.isFinite(visitCount) && visitCount > Math.max(0, graceVisits);
}

/** Increment and return the persistent visit count (at most once per browser session). */
export function recordWebVisit(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
  session: Pick<Storage, 'getItem' | 'setItem'> | null = typeof sessionStorage !== 'undefined' ? sessionStorage : null,
): number {
  if (!storage) return 1;
  try {
    const prev = Math.max(0, parseInt(storage.getItem(VISIT_KEY) || '0', 10) || 0);
    if (session && session.getItem(SESSION_MARK) === '1') return Math.max(1, prev);
    const next = prev + 1;
    storage.setItem(VISIT_KEY, String(next));
    session?.setItem(SESSION_MARK, '1');
    return next;
  } catch {
    return 1;
  }
}

let cachedConfig: Promise<ClientGoogleAdsConfig | null> | null = null;
let scriptInjected = false;

export function fetchGoogleAdsConfig(fetchImpl: typeof fetch = fetch): Promise<ClientGoogleAdsConfig | null> {
  if (!cachedConfig) {
    cachedConfig = fetchImpl('/api/public-config', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: any) => (j && j.googleAds ? (j.googleAds as ClientGoogleAdsConfig) : null))
      .catch(() => null);
  }
  return cachedConfig;
}

export async function fetchAdAudience(token: string | null, fetchImpl: typeof fetch = fetch): Promise<'ads' | 'ad-free'> {
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = await fetchImpl('/api/ads/audience', { headers });
    if (!r.ok) return 'ad-free';
    const j = (await r.json().catch(() => null)) as { audience?: unknown } | null;
    return j?.audience === 'ads' ? 'ads' : 'ad-free';
  } catch {
    return 'ad-free';
  }
}

/** Inject the AdSense script at most once, only after Consent Mode v2 defaults are set. */
export function ensureAdSenseScript(clientId: string, allowVignette: boolean): void {
  if (scriptInjected || typeof document === 'undefined') return;
  if (!/^ca-pub-\d{16}$/.test(clientId)) return;
  initGoogleConsentDefaults();
  scriptInjected = true;
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  if (!allowVignette) s.setAttribute('data-overlays', 'bottom');
  document.head.appendChild(s);
}
