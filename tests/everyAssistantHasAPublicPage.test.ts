// Every specialist assistant that is switched on has ONE public page a search engine can read, and that
// page opens the assistant (owner 2026-12-14: "indian user jo jo search kar sakte hai, woh sab banao").
//
// The CLASS this locks: a real feature with no page that can be found, and its mirror, a page for a
// feature that does not exist (a doorway page). Both are caught by the census below.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ASSISTANT_GROUPS, ASSISTANT_INDEX_PATH, ASSISTANT_PAGES, ASSISTANT_PAGE_EXCLUDED, ASSISTANT_TITLE_MAX,
  assertAssistantCatalog, assistantBySlug, assistantOpenHref, assistantPath, assistantTitle,
} from '../src/server/lib/assistantCatalog';
import {
  ASSISTANT_ALLOWANCE_EN, BHARAT_KA_AI_HI_FAQS, BHARAT_KA_AI_HI_PATH, assistantFaqs,
  renderAssistantIndex, renderAssistantMissing, renderAssistantPage, renderBharatKaAiHiPage,
} from '../src/server/lib/assistantPages';
import { llmsTxt, publicSitePaths, sitemapXml } from '../src/server/lib/siteIndex';
import { spaFallbackShouldDefer } from '../src/server/lib/spaFallback';
import { getProfessional } from '../src/server/professionals/registry';
import { PROFESSIONAL_CHATS } from '../src/components/professionals/professionalConfigs';
import { MEDICAL_PROFESSIONAL_IDS } from '../src/lib/playCompliance';
import { PRICING_PAGE } from '../src/content/marketing';
import { readAssistantRequest, withoutAssistantRequest } from '../src/lib/assistantEntry';

const ORIGIN = 'https://navbharatai.com';
const VENDORS = /\b(OpenAI|ChatGPT|GPT-\d|Anthropic|Claude|Gemini|Qwen|DeepSeek|GLM|Z\.ai|Zhipu|Kimi|Mistral|Llama|Sarvam|Qubax|Mitrify|Surplus|CheaperInference|OpenRouter|Groq|Moonshot|Nemotron|NVIDIA)\b/;
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

/** The cards on the Professionals screen, read from the screen's own source. */
function cards(): Array<{ id: string; label: string; description: string; active: boolean }> {
  const src = read('src/components/professionals/ProfessionalsView.tsx');
  const re = /\{ id: '([a-z_]+)', label: '((?:[^'\\]|\\.)*)', description: '((?:[^'\\]|\\.)*)', icon: \w+, active: (true|false)/g;
  const un = (s: string) => s.replace(/\\'/g, "'");
  return [...src.matchAll(re)].map((m) => ({ id: m[1], label: un(m[2]), description: un(m[3]), active: m[4] === 'true' }));
}
const ld = (html: string): any[] =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => {
    const d = JSON.parse(m[1]);
    return d['@graph'] ?? [d];
  });
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

describe('the catalogue is the Professionals screen, no more and no less', () => {
  it('reads the screen: the parser finds the cards', () => {
    expect(cards().length).toBeGreaterThan(70);
  });
  it('every active card has a page or a stated reason for having none', () => {
    const listed = new Set(ASSISTANT_PAGES.map((p) => p.id));
    const homeless = cards().filter((c) => c.active && !listed.has(c.id) && !(c.id in ASSISTANT_PAGE_EXCLUDED)).map((c) => c.id);
    expect(homeless).toEqual([]);
  });
  it('every page is an active card, with the card\'s own label and description', () => {
    const byId = new Map(cards().map((c) => [c.id, c]));
    for (const p of ASSISTANT_PAGES) {
      const c = byId.get(p.id);
      expect(c, p.id).toBeTruthy();
      expect(c!.active, p.id).toBe(true);
      expect(p.label, p.id).toBe(c!.label);
      expect(p.about, p.id).toBe(c!.description);
    }
  });
  it('every page names an assistant the app can open and the server can answer for', () => {
    for (const p of ASSISTANT_PAGES) {
      expect(PROFESSIONAL_CHATS[p.id], p.id).toBeTruthy();
      expect(getProfessional(p.id), p.id).toBeTruthy();
    }
  });
  it('no medical assistant has a public page, and each says why', () => {
    for (const id of MEDICAL_PROFESSIONAL_IDS) {
      expect(ASSISTANT_PAGES.some((p) => p.id === id), id).toBe(false);
      expect(ASSISTANT_PAGE_EXCLUDED[id], id).toMatch(/Medical/);
    }
  });
  it('the catalogue is well formed: unique, long enough, Hindi where it says Hindi', () => {
    expect(assertAssistantCatalog()).toEqual([]);
    expect(ASSISTANT_PAGES.length).toBeGreaterThanOrEqual(60);
  });
});

describe('each assistant page', () => {
  it('is complete, opens its own assistant, and says only what it shows', () => {
    for (const p of ASSISTANT_PAGES) {
      const html = renderAssistantPage(p, ORIGIN);
      const url = `${ORIGIN}${assistantPath(p.slug)}`;
      expect(html, p.id).toContain(`<link rel="canonical" href="${url}">`);
      expect(html, p.id).toContain('<html lang="hi">');
      expect(html, p.id).not.toContain('noindex');
      expect(html.match(/<h1>/g)?.length, p.id).toBe(1);
      expect(unescape(html), p.id).toContain(p.about);
      expect(html, p.id).toContain(`href="/?assistant=${p.id}&amp;source=seo"`);
      expect(assistantTitle(p).length, p.id).toBeLessThanOrEqual(ASSISTANT_TITLE_MAX);
      expect(html, p.id).not.toMatch(VENDORS);
      const graph = ld(html);
      const faq = graph.find((n) => n['@type'] === 'FAQPage');
      expect(faq.mainEntity.map((q: any) => q.name), p.id).toEqual(assistantFaqs(p).map((f) => f.q));
      for (const f of assistantFaqs(p)) expect(unescape(html), p.id).toContain(`<h3>${f.q}</h3>`);
      const crumbs = graph.filter((n) => n['@type'] === 'BreadcrumbList');
      expect(crumbs.length, p.id).toBe(1);
      expect(crumbs[0].itemListElement.map((i: any) => i.item), p.id).toEqual(['https://navbharatai.com/', `${ORIGIN}${ASSISTANT_INDEX_PATH}`, url]);
    }
  });
  it('promises no price of its own: the allowance sentence is the Pricing page\'s', () => {
    expect(JSON.stringify(PRICING_PAGE.sections)).toContain(ASSISTANT_ALLOWANCE_EN);
    const html = renderAssistantPage(ASSISTANT_PAGES[0], ORIGIN);
    expect(unescape(html)).toContain(ASSISTANT_ALLOWANCE_EN);
    for (const p of ASSISTANT_PAGES) {
      expect(`${p.hi} ${p.description}`, p.id).not.toMatch(/guarantee|100%|#1|number one|गारंटी|पक्का मुनाफ़ा दिलाता/i);
    }
  });
  it('an unknown address is a 404 page that is not indexed', () => {
    expect(assistantBySlug('no-such-assistant')).toBeNull();
    expect(assistantBySlug('../etc')).toBeNull();
    expect(renderAssistantMissing(ORIGIN)).toContain('<meta name="robots" content="noindex">');
  });
});

describe('the pages can be found', () => {
  it('the index lists every assistant, by group', () => {
    const html = renderAssistantIndex(ORIGIN);
    for (const p of ASSISTANT_PAGES) expect(html, p.id).toContain(`href="${assistantPath(p.slug)}"`);
    for (const g of ASSISTANT_GROUPS) expect(html).toContain(g.hi);
    expect(ld(html).find((n) => n['@type'] === 'CollectionPage').mainEntity.numberOfItems).toBe(ASSISTANT_PAGES.length);
    expect(html).not.toMatch(VENDORS);
  });
  it('the sitemap and llms.txt carry the index, every page and the Hindi page', () => {
    const paths = publicSitePaths();
    const xml = sitemapXml(ORIGIN);
    const llms = llmsTxt(ORIGIN);
    for (const path of [ASSISTANT_INDEX_PATH, BHARAT_KA_AI_HI_PATH, ...ASSISTANT_PAGES.map((p) => assistantPath(p.slug))]) {
      expect(paths, path).toContain(path);
      expect(xml, path).toContain(`<loc>${ORIGIN}${path}</loc>`);
      expect(llms, path).toContain(`(${ORIGIN}${path})`);
    }
    expect(new Set(paths).size).toBe(paths.length);
  });
  it('the server answers them, never the app shell; the product page next door is untouched', () => {
    expect(spaFallbackShouldDefer(ASSISTANT_INDEX_PATH)).toBe(true);
    expect(spaFallbackShouldDefer(assistantPath(ASSISTANT_PAGES[0].slug))).toBe(true);
    expect(spaFallbackShouldDefer(`${ASSISTANT_INDEX_PATH}/no-such-assistant`)).toBe(true);
    expect(spaFallbackShouldDefer(BHARAT_KA_AI_HI_PATH)).toBe(true);
    expect(spaFallbackShouldDefer('/ai-app-builder')).toBe(true);
    expect(read('server.ts')).toContain('registerAssistantPageRoutes(app);');
  });
  it('the homepage, the footer and the no-JavaScript fallback link to the index', () => {
    expect(read('index.html')).toMatch(/<noscript>[\s\S]*href="\/ai"[\s\S]*href="\/bharat-ka-ai"[\s\S]*<\/noscript>/);
    expect(read('src/server/lib/legalMarkdown.ts')).toContain("['/ai', 'AI Assistants']");
    expect(read('src/components/home/HomeView.tsx')).toContain("['/ai', 'AI Assistants']");
  });
});

describe('the Hindi page about NavBharatAI', () => {
  const html = renderBharatKaAiHiPage(ORIGIN);
  it('says the search words in Hindi script, in the title and the heading', () => {
    expect(html).toMatch(/<title>भारत का AI[^<]*<\/title>/);
    expect(html).toMatch(/<h1>भारत का AI[^<]*<\/h1>/);
  });
  it('states the FAQ it shows, and claims no model of its own', () => {
    const faq = ld(html).find((n) => n['@type'] === 'FAQPage');
    expect(faq.mainEntity.map((q: any) => q.name)).toEqual(BHARAT_KA_AI_HI_FAQS.map((f) => f.q));
    expect(html).toContain('अपना फ़ाउंडेशन मॉडल नहीं बनाया');
    expect(html).not.toMatch(VENDORS);
    expect(html).not.toMatch(/नंबर 1|नंबर वन|सबसे अच्छा/);
  });
});

describe('the link on a page opens that assistant in the app', () => {
  const known = new Set(Object.keys(PROFESSIONAL_CHATS));
  it('reads only an assistant the app has', () => {
    for (const p of ASSISTANT_PAGES) {
      expect(readAssistantRequest(assistantOpenHref(p.id).slice(1), known), p.id).toBe(p.id);
    }
    expect(readAssistantRequest('?assistant=admin', known)).toBeNull();
    expect(readAssistantRequest('?assistant=kisan_ai%27%3B', known)).toBeNull();
    expect(readAssistantRequest('?assistant=', known)).toBeNull();
    expect(readAssistantRequest('', known)).toBeNull();
  });
  it('clears the request from the address, keeping everything else', () => {
    expect(withoutAssistantRequest('https://navbharatai.com/?assistant=kisan_ai&source=seo')).toBe('/');
    expect(withoutAssistantRequest('https://navbharatai.com/?ref=abc&assistant=kisan_ai&source=seo#x')).toBe('/?ref=abc#x');
  });
  it('is wired into the app through toggleTab, the one path every tab-open takes', () => {
    expect(read('src/App.tsx')).toContain('useAssistantEntry({ loadingUser, toggleTab });');
    expect(read('src/hooks/useAssistantEntry.ts')).toMatch(/opts\.toggleTab\(id as ViewType\)/);
  });
});
