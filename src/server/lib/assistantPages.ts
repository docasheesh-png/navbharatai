// Server-rendered public pages for the specialist assistants (catalogue: assistantCatalog.ts), plus the
// Hindi "Bharat ka AI" page. Same contract as the use-case pages: a crawler that runs no JavaScript gets
// the whole page, the only script is JSON-LD, and no AI vendor is named.

import { escapeHtml } from './legalMarkdown';
import { breadcrumbJsonLd, ORGANIZATION_ID, WEBSITE_ID } from './siteSchema';
import { publicHindiPageShell } from './useCasePages';
import {
  ASSISTANT_GROUPS, ASSISTANT_INDEX_PATH, ASSISTANT_PAGES, assistantGroupOf, assistantOpenHref,
  assistantPath, assistantTitle, type AssistantPage,
} from './assistantCatalog';

const esc = escapeHtml;

export const ASSISTANT_INDEX_CRUMB = 'AI assistants';
export const BHARAT_KA_AI_HI_PATH = '/bharat-ka-ai';

/**
 * The chat allowance, in the same words as the Pricing page (content/marketing.ts) and in Hindi. ONE
 * sentence for every assistant page, so no page can promise a different price.
 */
export const ASSISTANT_ALLOWANCE_EN =
  'AI chat has a daily usage allowance. Eligible use beyond that allowance is paid from your wallet at the displayed rate; guests must sign in to continue.';
const ALLOWANCE_HI =
  'हर दिन एक तय सीमा तक जवाब बिना पैसे के मिलते हैं। उसके बाद का इस्तेमाल आपके वॉलेट से, स्क्रीन पर दिखाई गई दर पर कटता है। बिना लॉगिन वाले व्यक्ति को आगे बढ़ने के लिए साइन-इन करना होता है।';
const CAUTION_HI =
  'AI के जवाब गलत हो सकते हैं। सेहत, कानून, टैक्स या पैसे का कोई भी फ़ैसला लेने से पहले किसी जानकार से पुष्टि ज़रूर करें।';
const CAUTION_EN =
  'AI answers can be wrong. For health, legal, tax or money decisions, treat it as a starting point and confirm with a qualified professional.';

interface Faq { q: string; a: string }

/** The questions each assistant page shows. The first is the page's own; the rest are the shared rules. */
export function assistantFaqs(p: AssistantPage): Faq[] {
  return [
    { q: `${p.hiName} क्या करता है?`, a: p.hi },
    { q: `क्या ${p.hiName} से हिंदी में पूछ सकते हैं?`, a: 'हाँ। आप हिंदी, अंग्रेज़ी या हिंग्लिश (अंग्रेज़ी अक्षरों में हिंदी) में लिख सकते हैं, और जवाब किस भाषा में चाहिए यह भी बता सकते हैं।' },
    { q: `क्या ${p.hiName} मुफ़्त है?`, a: ALLOWANCE_HI },
    { q: 'क्या इसके जवाब पर पूरा भरोसा कर सकते हैं?', a: CAUTION_HI },
  ];
}

function faqLd(url: string, faqs: readonly Faq[]) {
  return {
    '@type': 'FAQPage',
    '@id': `${url}#faq`,
    inLanguage: 'hi-IN',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

function webPageLd(url: string, name: string, description: string) {
  return {
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    url, name, description,
    inLanguage: ['hi-IN', 'en-IN'],
    isPartOf: { '@id': WEBSITE_ID },
    publisher: { '@id': ORGANIZATION_ID },
    breadcrumb: { '@id': `${url}#breadcrumb` },
  };
}

export function renderAssistantPage(page: AssistantPage, origin: string): string {
  const url = `${origin}${assistantPath(page.slug)}`;
  const title = assistantTitle(page);
  const group = assistantGroupOf(page);
  const siblings = group.pages.filter((p) => p.id !== page.id);
  const faqs = assistantFaqs(page);
  const open = esc(assistantOpenHref(page.id));
  const body = [
    `<h1>${esc(page.hiName)} — ${esc(page.label)}</h1>`,
    `<p>${esc(page.hi)}</p>`,
    `<a class="cta" href="${open}">${esc(page.hiName)} अभी खोलें<small>Open ${esc(page.label)} in NavBharatAI</small></a>`,
    `<h2>आप क्या पूछ सकते हैं</h2>`,
    `<ul>${page.asks.map((a) => `<li>“${esc(a)}”</li>`).join('')}</ul>`,
    `<p class="note">ये सिर्फ़ उदाहरण हैं। आप अपनी बात अपने शब्दों में, हिंदी, अंग्रेज़ी या हिंग्लिश में लिख सकते हैं।</p>`,
    `<h2>What ${esc(page.label)} does</h2>`,
    `<p lang="en">${esc(page.about)}</p>`,
    `<p lang="en">It is one of the specialist assistants inside NavBharatAI, an AI platform built in India. Ask in Hindi, English or Hinglish. In the app: open <strong>Professionals</strong> and choose <strong>${esc(page.label)}</strong>.</p>`,
    `<h2>ध्यान रखें</h2>`,
    `<p>${esc(CAUTION_HI)}</p>`,
    `<p lang="en">${esc(CAUTION_EN)}</p>`,
    `<h2>कीमत</h2>`,
    `<p>${esc(ALLOWANCE_HI)}</p>`,
    `<p lang="en">${esc(ASSISTANT_ALLOWANCE_EN)} See <a href="/pricing">Pricing</a>.</p>`,
    `<h2>अक्सर पूछे जाने वाले सवाल</h2>`,
    ...faqs.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`),
    `<a class="cta" href="${open}">${esc(page.hiName)} अभी खोलें<small>Open ${esc(page.label)}</small></a>`,
    `<h2>${esc(group.hi)} — और AI</h2>`,
    `<ul>${siblings.map((s) => `<li><a href="${esc(assistantPath(s.slug))}">${esc(s.hiName)} — ${esc(s.label)}</a></li>`).join('')}<li><a href="${ASSISTANT_INDEX_PATH}">सभी AI सहायक</a></li></ul>`,
  ].join('\n');
  return publicHindiPageShell({
    origin, path: assistantPath(page.slug), title, description: page.description, body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        webPageLd(url, title, page.description),
        faqLd(url, faqs),
        breadcrumbJsonLd(url, [
          { name: ASSISTANT_INDEX_CRUMB, url: `${origin}${ASSISTANT_INDEX_PATH}` },
          { name: page.label, url },
        ]),
      ],
    },
  });
}

export const ASSISTANT_INDEX_TITLE = 'AI सहायक हिंदी में — Indian AI Assistants | NavBharatAI';
export const ASSISTANT_INDEX_DESCRIPTION =
  'Specialist AI assistants in Hindi and English: Kisan, CA and tax, sarkari yojana, legal, career, study, recipes and more, inside NavBharatAI.';

export function renderAssistantIndex(origin: string): string {
  const url = `${origin}${ASSISTANT_INDEX_PATH}`;
  const body = [
    `<h1>AI सहायक — हर काम के लिए अलग AI</h1>`,
    `<p>NavBharatAI में अलग-अलग काम के लिए अलग AI सहायक हैं: किसान, टैक्स, सरकारी योजना, कानून, पढ़ाई, करियर, रसोई और बहुत कुछ। हर सहायक हिंदी, अंग्रेज़ी और हिंग्लिश समझता है। नीचे सूची में से चुनिए; हर पेज बताता है कि वह AI क्या करता है, उससे क्या पूछ सकते हैं और उसकी सीमा क्या है।</p>`,
    `<p lang="en">NavBharatAI has a separate specialist assistant for each kind of everyday need. There are ${ASSISTANT_PAGES.length} listed here. Each page says what that assistant does, what you can ask it, and where it stops. ${esc(CAUTION_EN)}</p>`,
    ...ASSISTANT_GROUPS.flatMap((g) => [
      `<h2>${esc(g.hi)} <small lang="en">· ${esc(g.en)}</small></h2>`,
      `<ul class="cards">${g.pages.map((p) => `<li><a href="${esc(assistantPath(p.slug))}">${esc(p.hiName)} — ${esc(p.label)}</a><br><span lang="en">${esc(p.description)}</span></li>`).join('\n')}</ul>`,
    ]),
    `<p>ऐप बनवाना है? <a href="/ai-app-builder">AI app builder</a> और <a href="/apps">दुकानों के लिए ऐप के उदाहरण</a> देखिए। NavBharatAI के बारे में हिंदी में: <a href="${BHARAT_KA_AI_HI_PATH}">भारत का AI</a>।</p>`,
  ].join('\n');
  return publicHindiPageShell({
    origin, path: ASSISTANT_INDEX_PATH, title: ASSISTANT_INDEX_TITLE, description: ASSISTANT_INDEX_DESCRIPTION, body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [{
        '@type': 'CollectionPage',
        '@id': `${url}#webpage`,
        url, name: ASSISTANT_INDEX_TITLE, description: ASSISTANT_INDEX_DESCRIPTION,
        inLanguage: ['hi-IN', 'en-IN'],
        isPartOf: { '@id': WEBSITE_ID },
        publisher: { '@id': ORGANIZATION_ID },
        breadcrumb: { '@id': `${url}#breadcrumb` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: ASSISTANT_PAGES.length,
          itemListElement: ASSISTANT_PAGES.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${origin}${assistantPath(p.slug)}`, name: `${p.hiName} — ${p.label}` })),
        },
      }, breadcrumbJsonLd(url, [{ name: ASSISTANT_INDEX_CRUMB, url }])],
    },
  });
}

export function renderAssistantMissing(origin: string): string {
  const body = [
    `<h1>यह पेज नहीं मिला</h1>`,
    `<p>इस नाम का कोई AI सहायक सूची में नहीं है। <a href="${ASSISTANT_INDEX_PATH}">सभी AI सहायक देखिए</a>।</p>`,
    `<p lang="en">There is no assistant page with this name. <a href="${ASSISTANT_INDEX_PATH}">See every assistant</a>.</p>`,
  ].join('\n');
  const html = publicHindiPageShell({
    origin, path: `${ASSISTANT_INDEX_PATH}/not-found`, title: 'AI assistant not found — NavBharatAI',
    description: 'This address is not one of NavBharatAI\'s assistant pages.',
    body, jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Not found' },
  });
  return html.replace('</title>', '</title>\n<meta name="robots" content="noindex">');
}

// ── "भारत का AI" — the Hindi-script page about NavBharatAI itself ─────────────────────────────────────
// For a person who types the search in Devanagari. Every statement repeats one already made, in English,
// on /indian-ai-assistant, /pricing or the Privacy Policy; nothing new is claimed here.

export const BHARAT_KA_AI_HI_TITLE = 'भारत का AI — NavBharatAI | हिंदी में AI चैट और ऐप बिल्डर';
export const BHARAT_KA_AI_HI_DESCRIPTION =
  'NavBharatAI, Bharat ka AI: an AI platform built in India. Chat in Hindi, use specialist AI assistants, and build apps, websites and games by describing them.';

export const BHARAT_KA_AI_HI_FAQS: readonly Faq[] = [
  { q: '“भारत का AI” क्या है?', a: 'यह NavBharatAI का परिचय है: भारत में, भारतीय उपयोगकर्ताओं के लिए बनाया गया AI प्लेटफ़ॉर्म। यह हिंदी, अंग्रेज़ी और हिंग्लिश में जवाब देता है, रुपये में भुगतान लेता है और आपके बताने पर ऐप, वेबसाइट या गेम भी बनाता है। इसके नीचे के भाषा-मॉडल AI प्रदाताओं के हैं; NavBharatAI ने अपना फ़ाउंडेशन मॉडल नहीं बनाया है।' },
  { q: 'क्या NavBharatAI भारतीय ऐप है?', a: 'हाँ। NavBharatAI भारत में एक भारतीय संस्थापक ने बनाया है। यह Google Play पर और किसी भी ब्राउज़र में चलता है।' },
  { q: 'क्या मैं हिंदी में लिख सकता हूँ?', a: 'हाँ। देवनागरी में हिंदी, अंग्रेज़ी अक्षरों में हिंदी (हिंग्लिश) या अंग्रेज़ी — तीनों चलते हैं। ऐप के बटन और मेन्यू अंग्रेज़ी में हैं ताकि पूरे भारत में पढ़े जा सकें; आपकी बातचीत हिंदी में हो सकती है।' },
  { q: 'क्या NavBharatAI मुफ़्त है?', a: `${ALLOWANCE_HI} ऐप बनाना और दूसरी सशुल्क सुविधाएँ भी उसी वॉलेट से चलती हैं।` },
  { q: 'पैसे कैसे देने होते हैं?', a: 'कोई अनिवार्य मासिक सदस्यता नहीं है। आप UPI या कार्ड से वॉलेट में रुपये डालते हैं और उतने ही काम का पैसा देते हैं जितना आपने इस्तेमाल किया।' },
];

export function renderBharatKaAiHiPage(origin: string): string {
  const url = `${origin}${BHARAT_KA_AI_HI_PATH}`;
  const groups = ASSISTANT_GROUPS.map((g) => `<li><strong>${esc(g.hi)}:</strong> ${g.pages.slice(0, 4).map((p) => `<a href="${esc(assistantPath(p.slug))}">${esc(p.hiName)}</a>`).join(', ')} और अन्य।</li>`).join('\n');
  const body = [
    `<h1>भारत का AI — NavBharatAI</h1>`,
    `<p>NavBharatAI भारत में बना AI प्लेटफ़ॉर्म है। इसमें तीन चीज़ें एक साथ हैं: आपकी भाषा में बात करने वाला AI चैट, रोज़मर्रा के कामों के लिए अलग-अलग AI सहायक, और एक AI ऐप बिल्डर जो आपके बताने भर से ऐप, वेबसाइट या गेम बना देता है। यह वेब पर और Android फ़ोन पर चलता है।</p>`,
    `<a class="cta" href="/">NavBharatAI खोलें<small>Open NavBharatAI</small></a>`,
    `<h2>जैसे आप बोलते हैं, वैसे लिखिए</h2>`,
    `<p>भारत में ज़्यादातर लोग न शुद्ध हिंदी लिखते हैं, न शुद्ध अंग्रेज़ी। NavBharatAI तीनों समझता है: देवनागरी में हिंदी, अंग्रेज़ी अक्षरों में हिंदी (“Mujhe GST samjhao”), और अंग्रेज़ी। आप यह भी कह सकते हैं कि जवाब किस भाषा में चाहिए।</p>`,
    `<h2>हर काम के लिए अलग AI सहायक</h2>`,
    `<ul>${groups}</ul>`,
    `<p><a href="${ASSISTANT_INDEX_PATH}">सभी ${ASSISTANT_PAGES.length} AI सहायक देखिए</a>।</p>`,
    `<h2>बोलकर ऐप बनवाइए</h2>`,
    `<p>“Ek attendance app banao jisme students ke naam aur date ho” — इतना लिखना काफ़ी है। NavBharatAI ऐप की योजना बनाता है, उसे लिखता है, चलता हुआ दिखाता है और एक लिंक पर प्रकाशित कर देता है। देखिए: <a href="/ai-app-builder">AI app builder</a>, <a href="/how-it-works">यह कैसे काम करता है</a> और <a href="/apps">दुकानों के लिए ऐप के उदाहरण</a>।</p>`,
    `<h2>भुगतान भारत के तरीके से</h2>`,
    `<p>कोई अनिवार्य मासिक सदस्यता नहीं है। आप UPI या कार्ड से वॉलेट में रुपये डालते हैं और जितना इस्तेमाल करते हैं उतना ही देते हैं। अगर कोई बिल्ड फ़ेल हो जाए तो उसका पैसा नहीं लगता। पूरी जानकारी <a href="/pricing">Pricing</a> पेज पर है।</p>`,
    `<h2>“भारत में बना” का मतलब</h2>`,
    `<p>NavBharatAI का पूरा प्रोडक्ट — ऐप, बिल्डर, सहायक, बिलिंग और होस्टिंग — भारत में डिज़ाइन और तैयार किया गया है। ज़्यादातर AI प्रोडक्ट की तरह, इसके नीचे के भाषा-मॉडल AI प्रदाताओं के एंटरप्राइज़ ढाँचे पर चलते हैं। NavBharatAI ने अपना फ़ाउंडेशन मॉडल नहीं बनाया है और ऐसा दावा भी नहीं करता।</p>`,
    `<h2>आपका डेटा</h2>`,
    `<p>हम आपका निजी डेटा नहीं बेचते, और आपकी निजी चैट, फ़ाइलों या ऐप की सामग्री से किसी AI मॉडल को प्रशिक्षित नहीं करते। पूरी बात <a href="/privacy">Privacy Policy</a> में है।</p>`,
    `<h2>ध्यान रखें</h2>`,
    `<p>${esc(CAUTION_HI)}</p>`,
    `<h2>अक्सर पूछे जाने वाले सवाल</h2>`,
    ...BHARAT_KA_AI_HI_FAQS.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`),
    `<p lang="en">This page is the Hindi version of <a href="/indian-ai-assistant">Bharat ka AI: an AI assistant built in India</a>. See also <a href="/hindi-ai-assistant">Hindi AI assistant</a> and <a href="/about">About NavBharatAI</a>.</p>`,
  ].join('\n');
  return publicHindiPageShell({
    origin, path: BHARAT_KA_AI_HI_PATH, title: BHARAT_KA_AI_HI_TITLE, description: BHARAT_KA_AI_HI_DESCRIPTION, body,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        webPageLd(url, BHARAT_KA_AI_HI_TITLE, BHARAT_KA_AI_HI_DESCRIPTION),
        faqLd(url, BHARAT_KA_AI_HI_FAQS),
        breadcrumbJsonLd(url, [{ name: 'भारत का AI', url }]),
      ],
    },
  });
}
