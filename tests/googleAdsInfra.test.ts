import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  ADS_TXT_PATH,
  GOOGLE_ADS_CERT_ID,
  googleAdsEnabled,
  parseAdSensePublisherId,
  adSenseClientId,
  adsTxtBody,
  adSenseVerificationMeta,
  googleAdsPublicConfig,
} from '../src/server/lib/googleAdsConfig';
import { registerSiteIndexRoutes } from '../src/server/routes/siteIndex';
import { spaFallbackShouldDefer } from '../src/server/lib/spaFallback';
import { spaHeadFor } from '../src/server/lib/spaHead';
import { STATIC_PAGE_CSP, PUBLIC_AD_PAGE_CSP, usePublicAdPageCsp, securityHeadersConfig } from '../src/server/lib/securityHeaders';
import { googleConsentState } from '../src/lib/consent';

const VALID_PUB = 'pub-1234567890123456';

describe('googleAdsConfig — inert when unset, default-ON with =off kill switch', () => {
  it('stays completely inert when ADSENSE_PUBLISHER_ID is unset or malformed', () => {
    expect(googleAdsEnabled({})).toBe(true);
    expect(parseAdSensePublisherId(undefined)).toBeNull();
    expect(parseAdSensePublisherId('not-a-pub-id')).toBeNull();
    expect(parseAdSensePublisherId('pub-123')).toBeNull();
    expect(adSenseClientId({})).toBeNull();
    expect(adsTxtBody({})).toBeNull();
    expect(adSenseVerificationMeta({})).toBe('');
    expect(googleAdsPublicConfig({})).toMatchObject({
      enabled: true,
      adsenseClientId: null,
      slots: { seoBanner: null, martTile: null, homeBanner: null },
      vignetteAfterVisits: 5,
    });
  });

  it('normalizes valid pub- and ca-pub- IDs and generates exact ads.txt and verification meta', () => {
    expect(parseAdSensePublisherId(VALID_PUB)).toBe(VALID_PUB);
    expect(parseAdSensePublisherId('ca-' + VALID_PUB)).toBe(VALID_PUB);
    expect(adSenseClientId({ ADSENSE_PUBLISHER_ID: VALID_PUB })).toBe('ca-' + VALID_PUB);
    expect(adsTxtBody({ ADSENSE_PUBLISHER_ID: VALID_PUB })).toBe(`google.com, ${VALID_PUB}, DIRECT, ${GOOGLE_ADS_CERT_ID}\n`);
    expect(adSenseVerificationMeta({ ADSENSE_PUBLISHER_ID: VALID_PUB })).toBe(`<meta name="google-adsense-account" content="ca-${VALID_PUB}">`);
  });

  it('kill switch NAVBHARAT_GOOGLE_ADS=off disables everything even when IDs are set', () => {
    const env = { ADSENSE_PUBLISHER_ID: VALID_PUB, NAVBHARAT_GOOGLE_ADS: 'off', ADSENSE_SLOT_SEO_BANNER: '1234567890' };
    expect(googleAdsEnabled(env)).toBe(false);
    expect(adSenseClientId(env)).toBeNull();
    expect(adsTxtBody(env)).toBeNull();
    expect(adSenseVerificationMeta(env)).toBe('');
    expect(googleAdsPublicConfig(env).enabled).toBe(false);
    expect(googleAdsPublicConfig(env).adsenseClientId).toBeNull();
  });
});

describe('/ads.txt route and SPA fallback', () => {
  let server: Server;
  let base = '';
  const prev = process.env.ADSENSE_PUBLISHER_ID;

  beforeAll(async () => {
    const app = express();
    registerSiteIndexRoutes(app);
    await new Promise<void>((res) => { server = app.listen(0, '127.0.0.1', () => res()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    if (prev === undefined) delete process.env.ADSENSE_PUBLISHER_ID; else process.env.ADSENSE_PUBLISHER_ID = prev;
    await new Promise<void>((res) => server.close(() => res()));
  });

  it('SPA fallback defers /ads.txt to the server handler', () => {
    expect(spaFallbackShouldDefer(ADS_TXT_PATH)).toBe(true);
  });

  it('returns 404 when unconfigured and 200 text/plain when configured', async () => {
    delete process.env.ADSENSE_PUBLISHER_ID;
    const r404 = await fetch(`${base}/ads.txt`);
    expect(r404.status).toBe(404);

    process.env.ADSENSE_PUBLISHER_ID = VALID_PUB;
    const r200 = await fetch(`${base}/ads.txt`);
    expect(r200.status).toBe(200);
    expect(r200.headers.get('content-type')).toContain('text/plain');
    expect(await r200.text()).toBe(`google.com, ${VALID_PUB}, DIRECT, ${GOOGLE_ADS_CERT_ID}\n`);
  });
});

describe('CSP, SPA head meta, and Consent Mode v2', () => {
  it('app CSP allows Google ad script domains while keeping COEP off', () => {
    const directives = (securityHeadersConfig.contentSecurityPolicy as any).directives;
    expect(directives.scriptSrc).toContain('https://pagead2.googlesyndication.com');
    expect(directives.scriptSrc).toContain('https://securepubads.g.doubleclick.net');
    expect(securityHeadersConfig.crossOriginEmbedderPolicy).toBe(false);
  });

  it('usePublicAdPageCsp keeps STATIC_PAGE_CSP when unconfigured and switches to PUBLIC_AD_PAGE_CSP when configured', () => {
    const h1: Record<string, string> = {};
    usePublicAdPageCsp({ setHeader: (k, v) => { h1[k] = v; } }, {});
    expect(h1['Content-Security-Policy']).toBe(STATIC_PAGE_CSP);

    const h2: Record<string, string> = {};
    usePublicAdPageCsp({ setHeader: (k, v) => { h2[k] = v; } }, { ADSENSE_PUBLISHER_ID: VALID_PUB });
    expect(h2['Content-Security-Policy']).toBe(PUBLIC_AD_PAGE_CSP);
    expect(PUBLIC_AD_PAGE_CSP).toContain('https://pagead2.googlesyndication.com');
  });

  it('spaHeadFor injects AdSense verification meta only when configured', () => {
    const shell = '<html><head><title>Nav</title></head><body></body></html>';
    expect(spaHeadFor('/', shell, 'https://navbharatai.com', {})).toBe(shell);
    expect(spaHeadFor('/', shell, 'https://navbharatai.com', { ADSENSE_PUBLISHER_ID: VALID_PUB })).toContain(`name="google-adsense-account" content="ca-${VALID_PUB}"`);
  });

  it('googleConsentState defaults to all denied and grants all four Consent Mode v2 signals only on explicit grant', () => {
    expect(googleConsentState(null)).toEqual({
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    });
    expect(googleConsentState('denied')).toEqual({
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    });
    expect(googleConsentState('granted')).toEqual({
      ad_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted',
      analytics_storage: 'granted',
    });
  });
});
