import type { Express, Request, Response } from 'express';
import { ROBOTS_PATH, SITEMAP_PATH, LLMS_PATH, robotsTxt, sitemapXml, llmsTxt, siteOrigin } from '../lib/siteIndex';
import { ADS_TXT_PATH, APP_ADS_TXT_PATH, adsTxtBody, appAdsTxtBody } from '../lib/googleAdsConfig';

/** NavBharatAI's own robots.txt and sitemap.xml (launch checklist 2026-10-04). See lib/siteIndex.ts. */
export function registerSiteIndexRoutes(app: Express): void {
  app.get(ROBOTS_PATH, (_req: Request, res: Response) => {
    res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(robotsTxt(siteOrigin()));
  });
  app.get(SITEMAP_PATH, (_req: Request, res: Response) => {
    res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(sitemapXml(siteOrigin()));
  });
  // For AI assistants and AI search (GEO / AIO). See llmsTxt in lib/siteIndex.ts.
  app.get(LLMS_PATH, (_req: Request, res: Response) => {
    res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(llmsTxt(siteOrigin()));
  });
  // Authorized Digital Sellers (/ads.txt) — served from ADSENSE_PUBLISHER_ID; honest 404 when unconfigured.
  app.get(ADS_TXT_PATH, (_req: Request, res: Response) => {
    const body = adsTxtBody();
    if (!body) {
      res.status(404).type('text/plain').set('Cache-Control', 'no-cache').send('Not configured');
      return;
    }
    res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(body);
  });

  // Authorized sellers for apps (/app-ads.txt, IAB app-ads.txt) — AdMob verifies the app against the
  // developer website listed on Google Play. Served from ADMOB_PUBLISHER_ID (fallback ADSENSE_PUBLISHER_ID);
  // honest 404 when unconfigured, exactly like /ads.txt.
  app.get(APP_ADS_TXT_PATH, (_req: Request, res: Response) => {
    const body = appAdsTxtBody();
    if (!body) {
      res.status(404).type('text/plain').set('Cache-Control', 'no-cache').send('Not configured');
      return;
    }
    res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(body);
  });
}
