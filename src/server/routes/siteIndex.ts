import type { Express, Request, Response } from 'express';
import { ROBOTS_PATH, SITEMAP_PATH, LLMS_PATH, robotsTxt, sitemapXml, llmsTxt, siteOrigin } from '../lib/siteIndex';
import { ADS_TXT_PATH, adsTxtBody } from '../lib/googleAdsConfig';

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
}
