import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { isSafeWebAdPath, shouldAllowWebVignette, recordWebVisit } from '../src/lib/googleAdsClient';
import { adSenseSeoBannerHtml } from '../src/server/lib/googleAdsConfig';
import { registerHouseAdRoutes } from '../src/server/routes/houseAds';

describe('Safe-surface policy and 5-visit vignette grace', () => {
  it('blocks every NO-ad surface and allows safe public/browse surfaces', () => {
    for (const blocked of ['/chat', '/pro', '/builder/123', '/game', '/preview/abc', '/map', '/billing', '/wallet', '/settings', '/privacy', '/terms', '/refund', '/status', '/pwa/my-app', '/admin']) {
      expect(isSafeWebAdPath(blocked)).toBe(false);
    }
    for (const safe of ['/', '/store', '/pricing', '/about', '/hi/app-kaise-banaye']) {
      expect(isSafeWebAdPath(safe)).toBe(true);
    }
  });

  it('never allows web vignette on visits 1..5, allows from 6th visit onward', () => {
    for (const v of [0, 1, 2, 3, 4, 5]) expect(shouldAllowWebVignette(v, 5)).toBe(false);
    expect(shouldAllowWebVignette(6, 5)).toBe(true);
    expect(shouldAllowWebVignette(20, 5)).toBe(true);
  });

  it('recordWebVisit increments once per session and persists across sessions', () => {
    const ls = new Map<string, string>();
    const s1 = new Map<string, string>();
    const s2 = new Map<string, string>();
    const wrap = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } });
    expect(recordWebVisit(wrap(ls), wrap(s1))).toBe(1);
    expect(recordWebVisit(wrap(ls), wrap(s1))).toBe(1); // same session
    expect(recordWebVisit(wrap(ls), wrap(s2))).toBe(2); // new session
  });

  it('adSenseSeoBannerHtml is empty when unconfigured or killed, and renders slot when configured', () => {
    expect(adSenseSeoBannerHtml({})).toBe('');
    expect(adSenseSeoBannerHtml({ ADSENSE_PUBLISHER_ID: 'pub-1234567890123456' })).toBe('');
    expect(adSenseSeoBannerHtml({ ADSENSE_PUBLISHER_ID: 'pub-1234567890123456', ADSENSE_SLOT_SEO_BANNER: '1234567890', NAVBHARAT_GOOGLE_ADS: 'off' })).toBe('');
    const html = adSenseSeoBannerHtml({ ADSENSE_PUBLISHER_ID: 'pub-1234567890123456', ADSENSE_SLOT_SEO_BANNER: '1234567890' });
    expect(html).toContain('data-ad-client="ca-pub-1234567890123456"');
    expect(html).toContain('data-ad-slot="1234567890"');
  });
});

describe('GET /api/ads/audience route', () => {
  let server: Server;
  let base = '';
  beforeAll(async () => {
    const app = express();
    registerHouseAdRoutes(app);
    await new Promise<void>((res) => { server = app.listen(0, '127.0.0.1', () => res()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise<void>((res) => server.close(() => res()));
  });

  it('returns ads for anonymous visitor and fails closed (ad-free) for invalid Bearer token', async () => {
    const anon = await (await fetch(`${base}/api/ads/audience`)).json();
    expect(anon).toEqual({ audience: 'ads' });

    const badToken = await (await fetch(`${base}/api/ads/audience`, { headers: { Authorization: 'Bearer invalid.jwt.here' } })).json();
    expect(badToken).toEqual({ audience: 'ad-free' });
  });
});
