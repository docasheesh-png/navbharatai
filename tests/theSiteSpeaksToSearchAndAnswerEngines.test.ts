// "Bharat ka AI" — the public site tells search engines and AI assistants what NavBharatAI is
// (admin 2026-12-10: "koi bharat ka ai, indian ai search kare, navbharatai pahle dikhe").
//
// What code can do for ranking: say the right words in the places engines read (title, h1, description),
// state the visible FAQ as FAQPage (AEO), and publish /llms.txt (GEO/AIO). Every statement is DERIVED
// from the same records the pages render, so structured data can never say more than the page.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INDIAN_AI_ASSISTANT_PAGE, MARKETING_PAGES } from '../src/content/marketing';
import { renderMarketingPage } from '../src/server/lib/marketingPages';
import { llmsTxt, LLMS_PATH } from '../src/server/lib/siteIndex';
import { SERVER_ROUTE_EXACT } from '../src/server/lib/spaFallback';
import { plainText, organizationJsonLd } from '../src/server/lib/siteSchema';

const ORIGIN = 'https://navbharatai.com';
function jsonLdOf(html: string): any[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
}

describe('the words people search for are where engines read them', () => {
  it('the homepage title and the Indian AI page say "Bharat ka AI"', () => {
    const index = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    expect(index).toMatch(/<title>[^<]*Bharat ka AI[^<]*<\/title>/);
    expect(INDIAN_AI_ASSISTANT_PAGE.title).toContain('Bharat ka AI');
    expect(INDIAN_AI_ASSISTANT_PAGE.title).toContain('Indian AI');
    expect(INDIAN_AI_ASSISTANT_PAGE.h1).toContain('Bharat ka AI');
    // The no-JavaScript fallback is the text a crawler sees before rendering.
    expect(index).toMatch(/<noscript>[\s\S]*<h1>[^<]*Bharat ka AI[^<]*<\/h1>/);
  });
  it('the Organization carries the tagline, in the served data and its static copy', () => {
    expect(organizationJsonLd().slogan).toBe('Bharat ka AI');
    expect(readFileSync(join(process.cwd(), 'index.html'), 'utf8')).toContain('"slogan": "Bharat ka AI"');
  });
  it('titles and descriptions stay inside what a result shows', () => {
    for (const p of MARKETING_PAGES) {
      expect(p.title.length, p.path).toBeLessThanOrEqual(60);
      expect(p.description.length, p.path).toBeLessThanOrEqual(160);
    }
  });
  it('no page claims a model of our own', () => {
    const all = JSON.stringify(MARKETING_PAGES);
    expect(all).not.toMatch(/our own (foundation )?model\b(?! of its own)/i);
    expect(llmsTxt(ORIGIN)).toContain('does not claim to have trained its own foundation model');
  });
});

describe('FAQPage — exactly the questions the page shows (AEO)', () => {
  it('every product page with a FAQ states it, question for question', () => {
    for (const page of MARKETING_PAGES.filter((p) => p.faq?.length)) {
      const html = renderMarketingPage(page, ORIGIN);
      const faq = jsonLdOf(html).flatMap((d) => d['@graph'] ?? []).find((n: any) => n['@type'] === 'FAQPage');
      expect(faq, page.path).toBeTruthy();
      expect(faq.mainEntity.map((q: any) => q.name)).toEqual(page.faq!.map((f) => plainText(f.q)));
    }
  });
  it('answers carry no Markdown', () => {
    expect(plainText('See **Pricing** and [About](/about), `x`.')).toBe('See Pricing and About, x.');
  });
});

describe('/llms.txt (GEO / AIO)', () => {
  const txt = llmsTxt(ORIGIN);
  it('names every product page with its own title and description', () => {
    for (const p of MARKETING_PAGES) expect(txt).toContain(`- [${p.title}](${ORIGIN}${p.path}): ${p.description}`);
  });
  it('starts with the site name and a summary, as the convention asks', () => {
    expect(txt.startsWith('# NavBharatAI\n\n> ')).toBe(true);
    expect(txt).toContain('Bharat ka AI');
  });
  it('is served as a file, never swallowed by the app shell', () => {
    expect(SERVER_ROUTE_EXACT).toContain(LLMS_PATH);
    expect(readFileSync(join(process.cwd(), 'src/server/routes/siteIndex.ts'), 'utf8')).toContain('app.get(LLMS_PATH');
  });
});

// SXO 2026-12-13: the homepage the app renders (what Google indexes after running the JavaScript) says the
// slogan in its heading, and its hero is painted the moment it renders. A fade from opacity 0 is not counted
// as painted, so it pushed the Largest Contentful Paint ~0.9 s past the render on a throttled phone.
describe('the homepage hero', () => {
  const home = readFileSync(join(process.cwd(), 'src/components/home/HomeView.tsx'), 'utf8');
  const hero = home.slice(home.indexOf('{/* ── Hero ── */}'), home.indexOf('</h1>') + 5);
  it('carries the slogan inside its h1', () => {
    expect(hero).toMatch(/<h1[\s\S]*Bharat ka AI[\s\S]*<\/h1>$/);
    expect(organizationJsonLd().slogan).toBe('Bharat ka AI');
  });
  it('does not start invisible', () => {
    expect(hero.length).toBeGreaterThan(200);
    expect(hero).not.toMatch(/initial=\{\{[^}]*opacity:\s*0/);
  });
});

// 2026-12-14: every server-rendered public page states its trail from the homepage, built by ONE function,
// and the Pricing page answers the questions people ask about money.
describe('every public page states where it sits in the site', () => {
  it('each page has a BreadcrumbList that starts at the homepage and ends at the page', async () => {
    const { renderAboutPage } = await import('../src/server/lib/marketingPages');
    const { renderUseCasePage, renderUseCaseIndex } = await import('../src/server/lib/useCasePages');
    const { renderHowItWorksPage } = await import('../src/server/lib/howItWorksPage');
    const { USE_CASES, useCasePath, USE_CASE_INDEX_PATH } = await import('../src/server/lib/useCaseCatalog');
    const { HOW_IT_WORKS_PATH } = await import('../src/server/lib/howItWorksPage');
    const pages: Array<[string, string, number]> = [
      ...MARKETING_PAGES.map((p): [string, string, number] => [p.path, renderMarketingPage(p, ORIGIN), 2]),
      ['/about', renderAboutPage(ORIGIN), 2],
      [HOW_IT_WORKS_PATH, renderHowItWorksPage(ORIGIN), 2],
      [USE_CASE_INDEX_PATH, renderUseCaseIndex(ORIGIN), 2],
      ...USE_CASES.map((u): [string, string, number] => [useCasePath(u.slug), renderUseCasePage(u, ORIGIN), 3]),
    ];
    for (const [path, html, depth] of pages) {
      const crumbs = jsonLdOf(html).flatMap((d) => d['@graph'] ?? [d]).filter((n: any) => n['@type'] === 'BreadcrumbList');
      expect(crumbs.length, path).toBe(1);
      const items = crumbs[0].itemListElement;
      expect(items.length, path).toBe(depth);
      expect(items[0].item, path).toBe('https://navbharatai.com/');
      expect(items[items.length - 1].item, path).toBe(`${ORIGIN}${path}`);
      expect(items.map((i: any) => i.position), path).toEqual(items.map((_: unknown, i: number) => i + 1));
      for (const i of items) expect(String(i.name).length, path).toBeGreaterThan(2);
    }
  });
  it('the legal pages state their trail too, and still run no script (Codex review on #4756)', async () => {
    const { renderLegalPageHtml } = await import('../src/server/lib/legalMarkdown');
    const routes = readFileSync(join(process.cwd(), 'src/server/routes/legal.ts'), 'utf8');
    // Every legal route hands the renderer its canonical URL, which is what switches the page data on.
    expect(routes.match(/renderLegalPageHtml\(\{/g)!.length).toBe(routes.match(/url: `\$\{siteOrigin\(\)\}\$\{[A-Za-z_]+\}`/g)!.length);
    const html = renderLegalPageHtml({ title: 'Privacy Policy', updated: '1 January 2026', body: '# Privacy Policy\n\nHello.', url: `${ORIGIN}/privacy` });
    const crumbs = jsonLdOf(html).flatMap((d) => d['@graph'] ?? []).filter((n: any) => n['@type'] === 'BreadcrumbList');
    expect(crumbs.length).toBe(1);
    expect(crumbs[0].itemListElement.map((i: any) => i.item)).toEqual(['https://navbharatai.com/', `${ORIGIN}/privacy`]);
    expect(crumbs[0].itemListElement[1].name).toBe('Privacy Policy');
    expect(html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')).not.toContain('<script');
  });
  it('no page writes its own trail: BreadcrumbList is built in one place', () => {
    const { readdirSync } = require('node:fs') as typeof import('node:fs');
    const dir = join(process.cwd(), 'src/server/lib');
    const owners = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .filter((f) => readFileSync(join(dir, f), 'utf8').includes("'BreadcrumbList'"));
    expect(owners).toEqual(['siteSchema.ts']);
  });
  it('the Pricing page answers money questions, and only with what the page itself says', () => {
    const pricing = MARKETING_PAGES.find((p) => p.path === '/pricing')!;
    expect(pricing.faq!.length).toBeGreaterThanOrEqual(5);
    const html = renderMarketingPage(pricing, ORIGIN);
    const faq = jsonLdOf(html).flatMap((d) => d['@graph'] ?? []).find((n: any) => n['@type'] === 'FAQPage');
    expect(faq.mainEntity.map((q: any) => q.name)).toEqual(pricing.faq!.map((f) => plainText(f.q)));
    expect(JSON.stringify(pricing.faq)).not.toMatch(/guarantee|unlimited|always free/i);
  });
});
