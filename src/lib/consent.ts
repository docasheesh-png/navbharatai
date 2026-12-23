// P-UX.1 — Privacy / analytics consent (EU GDPR + India DPDP).
//
// Non-essential telemetry (product analytics events and Core Web Vitals) must NOT fire until the
// user has actively consented. This module is the single source of truth for that decision: the
// banner writes the choice, and trackEvent() / the web-vitals observers read it before sending
// anything. Operational crash/error logging is treated as essential (legitimate-interest, no PII)
// and is intentionally NOT gated here.
//
// The pure decision helpers (consentAllowsAnalytics / shouldShowBanner) take the raw stored value
// so they are unit-testable without a DOM; the thin localStorage wrappers handle the I/O.

export type ConsentValue = 'granted' | 'denied';

export interface GoogleConsentV2State {
  ad_storage: ConsentValue;
  ad_user_data: ConsentValue;
  ad_personalization: ConsentValue;
  analytics_storage: ConsentValue;
}

/** Pure: map our consent choice to Google Consent Mode v2 flags (defaults to all 'denied'). */
export function googleConsentState(value: ConsentValue | null | undefined): GoogleConsentV2State {
  const granted: ConsentValue = value === 'granted' ? 'granted' : 'denied';
  return {
    ad_storage: granted,
    ad_user_data: granted,
    ad_personalization: granted,
    analytics_storage: granted,
  };
}

/** Push Consent Mode v2 command into window.dataLayer without loading any external script. */
export function syncGoogleConsentMode(value: ConsentValue | null, mode: 'default' | 'update' = 'update'): void {
  try {
    const w = window as unknown as { dataLayer?: unknown[] };
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push(['consent', mode, googleConsentState(value)]);
  } catch {
    /* SSR / tests without window */
  }
}

/** Initialize Consent Mode v2 defaults from stored consent (denied until explicit grant). */
export function initGoogleConsentDefaults(): void {
  syncGoogleConsentMode(getConsent(), 'default');
}

/** localStorage key holding the user's choice ('granted' | 'denied'); absent until they decide. */
export const CONSENT_KEY = 'navbharat_consent';
/** Window event dispatched when the choice changes, so late-initialized telemetry can start. */
export const CONSENT_EVENT = 'nb-consent-change';

/** Pure: may non-essential analytics fire, given the raw stored value? Only on explicit grant. */
export function consentAllowsAnalytics(raw: string | null | undefined): boolean {
  return raw === 'granted';
}

/** Pure: should the consent banner be shown? Only while no valid choice has been recorded yet. */
export function shouldShowBanner(raw: string | null | undefined): boolean {
  return raw !== 'granted' && raw !== 'denied';
}

function readRaw(): string | null {
  try {
    return localStorage.getItem(CONSENT_KEY);
  } catch {
    return null;
  }
}

/** The user's recorded choice, or null if they have not decided. */
export function getConsent(): ConsentValue | null {
  const raw = readRaw();
  return raw === 'granted' || raw === 'denied' ? raw : null;
}

/** True only when the user has explicitly granted analytics consent. */
export function hasAnalyticsConsent(): boolean {
  return consentAllowsAnalytics(readRaw());
}

/** True while no choice has been made yet (banner should be visible). */
export function needsConsentDecision(): boolean {
  return shouldShowBanner(readRaw());
}

/** Persist the user's choice and notify listeners (so late-initialized telemetry can start). */
export function setConsent(value: ConsentValue): void {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    /* storage unavailable — the in-memory dispatch below still drives this session */
  }
  syncGoogleConsentMode(value, 'update');
  try {
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: value }));
  } catch {
    /* no window (SSR/tests) — nothing to notify */
  }
}
