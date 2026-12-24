// Google Ads (AdSense / Ad Manager / AdMob) runtime configuration — single source of truth.
//
// 🔒 INERT UNTIL CONFIGURED: when ADSENSE_PUBLISHER_ID (or GAM / AdMob IDs) are unset or malformed,
// every helper returns null / empty string so no ad script, meta tag, or ads.txt line is emitted.
// Never invents placeholder IDs.
//
// Kill switches (all default ON when IDs are configured):
//   - NAVBHARAT_GOOGLE_ADS=off       disables all Google ads (web + native)
//   - NAVBHARAT_ADMOB=off            disables all native AdMob ads
//   - NAVBHARAT_ADMOB_APP_OPEN=off   disables native App Open ads only

import { parseEnvFlag } from './envFlag';

export const ADS_TXT_PATH = '/ads.txt';
/** IAB app-ads.txt — AdMob app verification, at the root of the developer website listed on Google Play. */
export const APP_ADS_TXT_PATH = '/app-ads.txt';
/** Google's IAB certification authority ID (fixed across all Google AdSense / Ad Manager accounts). */
export const GOOGLE_ADS_CERT_ID = 'f08c47fec0942fa0';
/** Default number of visits/opens before showing a vignette (web) or App Open ad (mobile). */
export const DEFAULT_AD_GRACE_VISITS = 5;
export const DEFAULT_APP_OPEN_GRACE_LAUNCHES = 5;

const PUB_ID_RE = /^(?:ca-)?(pub-\d{16})$/;
const SLOT_ID_RE = /^\d{6,16}$/;
const GAM_NET_RE = /^\d{4,16}$/;
const GAM_UNIT_RE = /^\/[A-Za-z0-9_./-]{2,120}$/;
const ADMOB_UNIT_RE = /^ca-app-pub-\d{16}\/\d{10}$/;

/** Default ON; set NAVBHARAT_GOOGLE_ADS=off to disable all Google ads instantly. */
export function googleAdsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return parseEnvFlag(env.NAVBHARAT_GOOGLE_ADS) !== false;
}

/** Default ON; set NAVBHARAT_ADMOB=off (or NAVBHARAT_GOOGLE_ADS=off) to disable native AdMob ads. */
export function adMobEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return googleAdsEnabled(env) && parseEnvFlag(env.NAVBHARAT_ADMOB) !== false;
}

/** Default ON; set NAVBHARAT_ADMOB_APP_OPEN=off to disable native App Open ads only. */
export function adMobAppOpenEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return adMobEnabled(env) && parseEnvFlag(env.NAVBHARAT_ADMOB_APP_OPEN) !== false;
}

/** Normalize a raw publisher ID ('pub-...' or 'ca-pub-...') to 'pub-XXXXXXXXXXXXXXXX', or null. */
export function parseAdSensePublisherId(raw: string | undefined | null): string | null {
  const m = String(raw ?? '').trim().match(PUB_ID_RE);
  return m ? m[1] : null;
}

/** Full AdSense client ID ('ca-pub-XXXXXXXXXXXXXXXX') when enabled and valid, else null. */
export function adSenseClientId(env: NodeJS.ProcessEnv = process.env): string | null {
  if (!googleAdsEnabled(env)) return null;
  const pub = parseAdSensePublisherId(env.ADSENSE_PUBLISHER_ID);
  return pub ? `ca-${pub}` : null;
}

/** Clean slot id (digits only) or null. */
export function parseAdSlotId(raw: string | undefined | null): string | null {
  const s = String(raw ?? '').trim();
  return SLOT_ID_RE.test(s) ? s : null;
}

/** Clean GAM network code (digits) or null. */
export function parseGamNetworkCode(raw: string | undefined | null): string | null {
  const s = String(raw ?? '').trim();
  return GAM_NET_RE.test(s) ? s : null;
}

/** Clean GAM rewarded ad unit path (e.g. /12345678/navbharat_rewarded) or null. */
export function parseGamUnitPath(raw: string | undefined | null): string | null {
  const s = String(raw ?? '').trim();
  return GAM_UNIT_RE.test(s) ? s : null;
}

/** Clean AdMob ad unit ID (ca-app-pub-XXXXXXXXXXXXXXXX/YYYYYYYYYY) or null. */
export function parseAdMobUnitId(raw: string | undefined | null): string | null {
  const s = String(raw ?? '').trim();
  return ADMOB_UNIT_RE.test(s) ? s : null;
}

/** Grace visits before web vignette (default 5; env ADS_VIGNETTE_AFTER_VISITS). */
export function vignetteGraceVisits(env: NodeJS.ProcessEnv = process.env): number {
  const n = parseInt(String(env.ADS_VIGNETTE_AFTER_VISITS ?? '').trim(), 10);
  return Number.isSafeInteger(n) && n >= 0 && n <= 100 ? n : DEFAULT_AD_GRACE_VISITS;
}

/** Grace launches before native App Open ad (default 5 → 6th launch+; env ADMOB_APP_OPEN_AFTER_LAUNCHES). */
export function appOpenGraceLaunches(env: NodeJS.ProcessEnv = process.env): number {
  const n = parseInt(String(env.ADMOB_APP_OPEN_AFTER_LAUNCHES ?? '').trim(), 10);
  return Number.isSafeInteger(n) && n >= 0 && n <= 100 ? n : DEFAULT_APP_OPEN_GRACE_LAUNCHES;
}

/** Authorized Digital Sellers (/ads.txt) content, or null when publisher ID is unset/disabled. */
export function adsTxtBody(env: NodeJS.ProcessEnv = process.env): string | null {
  if (!googleAdsEnabled(env)) return null;
  const pub = parseAdSensePublisherId(env.ADSENSE_PUBLISHER_ID);
  if (!pub) return null;
  const lines = [`google.com, ${pub}, DIRECT, ${GOOGLE_ADS_CERT_ID}`];
  const extra = String(env.ADSENSE_EXTRA_ADS_TXT ?? '').trim();
  if (extra) {
    for (const raw of extra.split(/\r?\n/)) {
      const line = raw.trim();
      if (line && !line.startsWith('<') && line.length <= 200) lines.push(line);
    }
  }
  return lines.join('\n') + '\n';
}

/** Publisher ID for /app-ads.txt: ADMOB_PUBLISHER_ID when set, else ADSENSE_PUBLISHER_ID (same Google account is common). */
export function appAdsPublisherId(env: NodeJS.ProcessEnv = process.env): string | null {
  const admob = String(env.ADMOB_PUBLISHER_ID ?? '').trim();
  // An explicitly set but malformed ADMOB_PUBLISHER_ID is an error, not a reason to silently publish another ID.
  if (admob) return parseAdSensePublisherId(admob);
  return parseAdSensePublisherId(env.ADSENSE_PUBLISHER_ID);
}

/**
 * Authorized sellers for apps (/app-ads.txt, IAB app-ads.txt spec), or null when no publisher ID is
 * configured/valid or all Google ads are killed. Same kill-switch semantics as adsTxtBody: only
 * NAVBHARAT_GOOGLE_ADS=off hides it; NAVBHARAT_ADMOB=off stops showing ads but keeps app verification valid.
 */
export function appAdsTxtBody(env: NodeJS.ProcessEnv = process.env): string | null {
  if (!googleAdsEnabled(env)) return null;
  const pub = appAdsPublisherId(env);
  if (!pub) return null;
  const lines = [`google.com, ${pub}, DIRECT, ${GOOGLE_ADS_CERT_ID}`];
  const extra = String(env.ADMOB_EXTRA_APP_ADS_TXT ?? '').trim();
  if (extra) {
    for (const raw of extra.split(/\r?\n/)) {
      const line = raw.trim();
      if (line && !line.startsWith('<') && line.length <= 200) lines.push(line);
    }
  }
  return lines.join('\n') + '\n';
}

/** Below-fold AdSense slot HTML for server-rendered public SEO pages, or '' when unconfigured/disabled. */
export function adSenseSeoBannerHtml(env: NodeJS.ProcessEnv = process.env): string {
  const client = adSenseClientId(env);
  const slot = client ? parseAdSlotId(env.ADSENSE_SLOT_SEO_BANNER) : null;
  if (!client || !slot) return '';
  return `<aside aria-label="Advertisement" style="margin:24px auto;max-width:728px;text-align:center"><div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#64748b;margin-bottom:6px">Advertisement</div><ins class="adsbygoogle" style="display:block" data-ad-client="${client}" data-ad-slot="${slot}" data-ad-format="auto" data-full-width-responsive="true"></ins><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}" crossorigin="anonymous"></script><script>(adsbygoogle = window.adsbygoogle || []).push({});</script></aside>`;
}

/** AdSense ownership verification <meta> tag, or '' when unconfigured/disabled. */
export function adSenseVerificationMeta(env: NodeJS.ProcessEnv = process.env): string {
  const client = adSenseClientId(env);
  return client ? `<meta name="google-adsense-account" content="${client}">` : '';
}

export interface AdMobPublicConfig {
  enabled: boolean;
  appOpenEnabled: boolean;
  appOpenAfterLaunches: number;
  androidAppOpenId: string | null;
  iosAppOpenId: string | null;
  androidRewardedId: string | null;
  iosRewardedId: string | null;
}

export interface GoogleAdsPublicConfig {
  enabled: boolean;
  adsenseClientId: string | null;
  slots: {
    seoBanner: string | null;
    martTile: string | null;
    homeBanner: string | null;
  };
  vignetteAfterVisits: number;
  gamNetworkCode: string | null;
  gamRewardedUnitPath: string | null;
  admob: AdMobPublicConfig;
}

/** Non-secret runtime config served by GET /api/public-config (inert when IDs are unset). */
export function googleAdsPublicConfig(env: NodeJS.ProcessEnv = process.env): GoogleAdsPublicConfig {
  const enabled = googleAdsEnabled(env);
  const nativeOn = adMobEnabled(env);
  const appOpenOn = adMobAppOpenEnabled(env);
  const admob: AdMobPublicConfig = nativeOn
    ? {
        enabled: true,
        appOpenEnabled: appOpenOn,
        appOpenAfterLaunches: appOpenGraceLaunches(env),
        androidAppOpenId: appOpenOn ? parseAdMobUnitId(env.ADMOB_ANDROID_APP_OPEN_ID) : null,
        iosAppOpenId: appOpenOn ? parseAdMobUnitId(env.ADMOB_IOS_APP_OPEN_ID) : null,
        androidRewardedId: parseAdMobUnitId(env.ADMOB_ANDROID_REWARDED_ID),
        iosRewardedId: parseAdMobUnitId(env.ADMOB_IOS_REWARDED_ID),
      }
    : {
        enabled: false,
        appOpenEnabled: false,
        appOpenAfterLaunches: appOpenGraceLaunches(env),
        androidAppOpenId: null,
        iosAppOpenId: null,
        androidRewardedId: null,
        iosRewardedId: null,
      };

  if (!enabled) {
    return {
      enabled: false,
      adsenseClientId: null,
      slots: { seoBanner: null, martTile: null, homeBanner: null },
      vignetteAfterVisits: vignetteGraceVisits(env),
      gamNetworkCode: null,
      gamRewardedUnitPath: null,
      admob,
    };
  }
  const client = adSenseClientId(env);
  return {
    enabled: true,
    adsenseClientId: client,
    slots: {
      seoBanner: client ? parseAdSlotId(env.ADSENSE_SLOT_SEO_BANNER) : null,
      martTile: client ? parseAdSlotId(env.ADSENSE_SLOT_MART_TILE) : null,
      homeBanner: client ? parseAdSlotId(env.ADSENSE_SLOT_HOME_BANNER) : null,
    },
    vignetteAfterVisits: vignetteGraceVisits(env),
    gamNetworkCode: parseGamNetworkCode(env.GAM_NETWORK_CODE),
    gamRewardedUnitPath: parseGamUnitPath(env.GAM_REWARDED_AD_UNIT_PATH),
    admob,
  };
}
