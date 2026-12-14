// STRUCTURED DATA (schema.org JSON-LD) for NavBharatAI's own site — SEO audit 2026-10-18.
//
// ONE builder, used by the server-rendered public pages and pinned against the static copy in
// index.html by tests/theSiteHasOneIdentity.test.ts, so the homepage and /about can never describe
// two different organisations. PURE.
//
// 🔒 ONLY FACTS: name, URL, logo, the published contact address, the founder as About Us names him,
// and official profiles (sameAs) that exist. No rating, no review, no award, no user count — Google
// treats invented structured data as spam, and it would be a false public claim besides.

import {
  ANDROID_APPLICATION_ID, OFFICIAL_NAME, OFFICIAL_ALT_NAMES, OFFICIAL_SITE_URL, OFFICIAL_LOGO_URL,
  OFFICIAL_CONTACT_EMAIL, PLAY_LISTING_URL, officialSameAs,
} from '../../content/marketing';

export const ORGANIZATION_ID = `${OFFICIAL_SITE_URL}#organization`;
export const WEBSITE_ID = `${OFFICIAL_SITE_URL}#website`;
export const MOBILE_APPLICATION_ID = `${OFFICIAL_SITE_URL}#android-app`;

export function organizationJsonLd(): Record<string, unknown> {
  return {
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: OFFICIAL_NAME,
    alternateName: [...OFFICIAL_ALT_NAMES],
    url: OFFICIAL_SITE_URL,
    // The tagline people search with (admin 2026-12-10). Kept identical in index.html's static copy.
    slogan: 'Bharat ka AI',
    logo: OFFICIAL_LOGO_URL,
    email: OFFICIAL_CONTACT_EMAIL,
    founder: { '@type': 'Person', name: 'Dr. Asheesh' },
    contactPoint: [{
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: OFFICIAL_CONTACT_EMAIL,
      availableLanguage: ['English', 'Hindi'],
      areaServed: 'IN',
    }],
    sameAs: officialSameAs(),
  };
}

export function websiteJsonLd(): Record<string, unknown> {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: OFFICIAL_NAME,
    alternateName: [...OFFICIAL_ALT_NAMES],
    url: OFFICIAL_SITE_URL,
    inLanguage: 'en-IN',
    publisher: { '@id': ORGANIZATION_ID },
  };
}

/**
 * Facts about the Android app are separate from the Organization profile: this
 * avoids implying ratings, price, or features that the public listing cannot
 * substantiate. The package and download URL share the marketing constants.
 */
export function mobileApplicationJsonLd(): Record<string, unknown> {
  return {
    '@type': 'MobileApplication',
    '@id': MOBILE_APPLICATION_ID,
    name: OFFICIAL_NAME,
    operatingSystem: 'Android',
    applicationCategory: 'ProductivityApplication',
    downloadUrl: PLAY_LISTING_URL,
    applicationSuite: OFFICIAL_NAME,
    publisher: { '@id': ORGANIZATION_ID },
    identifier: { '@type': 'PropertyValue', propertyID: 'Google Play package', value: ANDROID_APPLICATION_ID },
  };
}

/** The homepage graph: the WebSite, Organization and published Android application. */
export function homeJsonLd(): Record<string, unknown> {
  return { '@context': 'https://schema.org', '@graph': [websiteJsonLd(), organizationJsonLd(), mobileApplicationJsonLd()] };
}

/** A public sub-page: its WebPage (or AboutPage), tied to the same WebSite and Organization. */
export function pageJsonLd(input: {
  url: string; name: string; description: string; type?: 'WebPage' | 'AboutPage';
  /** The page's own visible FAQ. Stated as FAQPage so answer engines can quote it (AEO, 2026-12-10). */
  faq?: ReadonlyArray<{ q: string; a: string }>;
  /**
   * The short name of this page in the trail a search result shows ("NavBharatAI › Pricing"). REQUIRED, so
   * a new public page cannot be added without one (2026-12-14).
   */
  crumb: string;
}): Record<string, unknown> {
  const graph: Record<string, unknown>[] = [{
    '@type': input.type ?? 'WebPage',
    '@id': `${input.url}#webpage`,
    url: input.url,
    name: input.name,
    description: input.description,
    inLanguage: 'en-IN',
    isPartOf: { '@id': WEBSITE_ID },
    publisher: { '@id': ORGANIZATION_ID },
    breadcrumb: { '@id': `${input.url}#breadcrumb` },
    ...(input.type === 'AboutPage' ? { about: { '@id': ORGANIZATION_ID } } : {}),
  }, breadcrumbJsonLd(input.url, [{ name: input.crumb, url: input.url }])];
  // The Organization node itself is stated once per page that is ABOUT it; elsewhere it is referenced.
  if (input.type === 'AboutPage') graph.push(organizationJsonLd(), websiteJsonLd());
  // 🔒 ONLY THE QUESTIONS THE PAGE SHOWS. Structured data that says more than the visible page is the
  // thing search engines penalise, so the FAQ is read from the same array the HTML renders.
  if (input.faq?.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${input.url}#faq`,
      isPartOf: { '@id': `${input.url}#webpage` },
      inLanguage: 'en-IN',
      mainEntity: input.faq.map((f) => ({
        '@type': 'Question',
        name: plainText(f.q),
        acceptedAnswer: { '@type': 'Answer', text: plainText(f.a) },
      })),
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

/**
 * The trail from the homepage to a page. `trail` is every step AFTER the homepage, in order; the last one is
 * the page itself. ONE builder for every server-rendered public page, so the trail cannot be written two ways.
 */
export function breadcrumbJsonLd(pageUrl: string, trail: ReadonlyArray<{ name: string; url: string }>): Record<string, unknown> {
  const steps = [{ name: OFFICIAL_NAME, url: OFFICIAL_SITE_URL }, ...trail];
  return {
    '@type': 'BreadcrumbList',
    '@id': `${pageUrl}#breadcrumb`,
    itemListElement: steps.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.name, item: s.url })),
  };
}

/** The inline Markdown subset the pages use (**bold**, *italic*, `code`, [text](url)) as plain text. */
export function plainText(md: string): string {
  return String(md ?? '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Serialise for an inline `<script type="application/ld+json">`. `<` is escaped so no string inside
 * the data — an admin-edited About field, say — can close the script element early.
 */
export function jsonLdScript(data: unknown): string {
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<script type="application/ld+json">${json}</script>`;
}
