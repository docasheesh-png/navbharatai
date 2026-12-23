import type { Express, Request, Response } from 'express';
import { noteWebsiteVisit } from '../lib/ownAudience';
import { siteOrigin } from '../lib/siteIndex';
import { usePublicAdPageCsp } from '../lib/securityHeaders';
import { ASSISTANT_INDEX_PATH, assistantBySlug } from '../lib/assistantCatalog';
import {
  BHARAT_KA_AI_HI_PATH, renderAssistantIndex, renderAssistantMissing, renderAssistantPage, renderBharatKaAiHiPage,
} from '../lib/assistantPages';

function countVisit(req: Request): void {
  noteWebsiteVisit({
    path: req.path,
    ip: req.ip || '',
    userAgent: String(req.headers['user-agent'] ?? ''),
    headers: req.headers as Record<string, unknown>,
    nowMs: Date.now(),
  });
}

/**
 * Public pages for the specialist assistants, and the Hindi page about NavBharatAI. Every path is
 * declared in lib/spaFallback.ts so the SPA catch-all defers to these handlers.
 */
export function registerAssistantPageRoutes(app: Express): void {
  app.get(ASSISTANT_INDEX_PATH, (req: Request, res: Response) => {
    countVisit(req);
    res.set('Cache-Control', 'public, max-age=600');
    usePublicAdPageCsp(res);
    res.type('html').send(renderAssistantIndex(siteOrigin()));
  });

  app.get(`${ASSISTANT_INDEX_PATH}/:slug`, (req: Request, res: Response) => {
    const page = assistantBySlug(String(req.params.slug || ''));
    res.set('Cache-Control', page ? 'public, max-age=600' : 'no-store');
    usePublicAdPageCsp(res);
    if (!page) {
      res.status(404).type('html').send(renderAssistantMissing(siteOrigin()));
      return;
    }
    countVisit(req);
    res.type('html').send(renderAssistantPage(page, siteOrigin()));
  });

  app.get(BHARAT_KA_AI_HI_PATH, (req: Request, res: Response) => {
    countVisit(req);
    res.set('Cache-Control', 'public, max-age=600');
    usePublicAdPageCsp(res);
    res.type('html').send(renderBharatKaAiHiPage(siteOrigin()));
  });
}
