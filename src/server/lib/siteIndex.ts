// NAVBHARATAI'S OWN robots.txt AND sitemap.xml (launch checklist, 2026-10-04).
//
// Before this, both paths fell through to the SPA catch-all and answered 200 with index.html — a
// crawler asking for robots.txt got a web page, and there was no sitemap at all, so the public pages
// that exist to be found (the legal pages a payment aggregator, Play and Meta check; the store; the
// status page) had to be discovered by luck.
//
// The page list is DERIVED from legalPaths.ts — the same source the legal handlers and the SPA
// fallback read — so a public page added there is in the sitemap by construction, never by memory.
// PURE.

import { PUBLIC_LEGAL_ROUTES, DELETE_ACCOUNT_PATH, CONTACT_PATH } from './legalPaths';
import { MARKETING_PATHS, MARKETING_PAGES } from '../../content/marketing';
import { USE_CASE_INDEX_PATH, USE_CASES, useCasePath, useCasePaths } from './useCaseCatalog';
import { HOW_IT_WORKS_PATH } from './howItWorksPage';
import { ASSISTANT_GROUPS, ASSISTANT_INDEX_PATH, assistantPath, assistantPaths, assistantTitle } from './assistantCatalog';
import {
  ASSISTANT_INDEX_DESCRIPTION, ASSISTANT_INDEX_TITLE, BHARAT_KA_AI_HI_DESCRIPTION, BHARAT_KA_AI_HI_PATH, BHARAT_KA_AI_HI_TITLE,
} from './assistantPages';

export const ROBOTS_PATH = '/robots.txt';
export const SITEMAP_PATH = '/sitemap.xml';
export const LLMS_PATH = '/llms.txt';

/** The public pages a visitor or a crawler can open without signing in, canonical spellings only. */
export function publicSitePaths(): string[] {
  // Product pages come right after the homepage: they are the pages that exist to be found.
  return ['/', ...MARKETING_PATHS, BHARAT_KA_AI_HI_PATH, ASSISTANT_INDEX_PATH, ...assistantPaths(), USE_CASE_INDEX_PATH, ...useCasePaths(), HOW_IT_WORKS_PATH, '/store', '/status', ...Object.keys(PUBLIC_LEGAL_ROUTES), CONTACT_PATH, DELETE_ACCOUNT_PATH];
}

/** The site's public origin: PUBLIC_BASE_URL when it is a real https origin, else the production one. */
export function siteOrigin(env: NodeJS.ProcessEnv = process.env): string {
  const raw = String(env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  return /^https:\/\/[a-z0-9.-]+$/i.test(raw) ? raw : 'https://navbharatai.com';
}

/** Paths that are not pages: the API, live previews, the admin console. */
const DISALLOW = ['/api/', '/preview/', '/preview-app/', '/admin', '/failedbr'];

export function robotsTxt(origin: string): string {
  return ['User-agent: *', 'Allow: /', ...DISALLOW.map((d) => `Disallow: ${d}`), '', `Sitemap: ${origin}${SITEMAP_PATH}`, ''].join('\n');
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function sitemapXml(origin: string): string {
  const urls = publicSitePaths().map((p) => `  <url><loc>${xmlEscape(origin + p)}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/**
 * /llms.txt — the site described for AI assistants and AI search (GEO / AIO, 2026-12-10).
 *
 * The proposed llms.txt convention: one Markdown file at the root that says what the site is and which
 * pages hold the facts, so an assistant asked "an Indian AI app builder?" reads OUR words rather than
 * guessing. 🔒 DERIVED, never hand-written: every line comes from the same page records the public
 * pages render (titles and descriptions in content/marketing.ts, the use-case catalogue), so it can
 * never claim something a page does not say. No ratings, user counts or rankings — none are published.
 */
export function llmsTxt(origin: string): string {
  const line = (path: string, title: string, description: string) => `- [${title}](${origin}${path}): ${description}`;
  return [
    '# NavBharatAI',
    '',
    '> NavBharatAI ("Bharat ka AI") is an AI platform built in India: an AI chat assistant that understands Hindi, '
      + 'English and Hinglish, specialist assistants for everyday Indian needs, and an AI app builder that turns a '
      + 'description into a working app, website or game with a live preview and one-tap publishing. Paid in rupees '
      + '(UPI or card). On the web and on Android.',
    '',
    'NavBharatAI is designed and built in India. Its language models run on enterprise AI infrastructure from AI '
      + 'providers; NavBharatAI does not claim to have trained its own foundation model.',
    '',
    '## Product',
    ...MARKETING_PAGES.map((p) => line(p.path, p.title, p.description)),
    line(HOW_IT_WORKS_PATH, 'How NavBharatAI builds an app', 'The steps from a description to a published app.'),
    line(BHARAT_KA_AI_HI_PATH, BHARAT_KA_AI_HI_TITLE, BHARAT_KA_AI_HI_DESCRIPTION),
    '',
    '## Specialist assistants',
    line(ASSISTANT_INDEX_PATH, ASSISTANT_INDEX_TITLE, ASSISTANT_INDEX_DESCRIPTION),
    ...ASSISTANT_GROUPS.flatMap((g) => g.pages.map((p) => line(assistantPath(p.slug), assistantTitle(p), p.description))),
    '',
    '## Apps people build with it',
    line(USE_CASE_INDEX_PATH, 'App ideas', 'Ready-to-build app ideas for Indian shops, schools, clinics and families.'),
    ...USE_CASES.map((u) => line(useCasePath(u.slug), u.title, u.description)),
    '',
    '## Company',
    line('/about', 'About NavBharatAI', 'Who builds NavBharatAI, how it charges, and what it promises about your data.'),
    line(CONTACT_PATH, 'Contact', 'How to reach NavBharatAI, in English or Hindi.'),
    line('/privacy', 'Privacy Policy', 'What data NavBharatAI keeps and why.'),
    '',
    '## Optional',
    line('/store', 'App Mart', 'Apps made with NavBharatAI that anyone can open instantly.'),
    `- [Android app](https://play.google.com/store/apps/details?id=com.navbharat.ai): NavBharatAI on Google Play.`,
    '',
  ].join('\n');
}
