/**
 * ABOUT US — the page's real content, and the one place it is written.
 *
 * 🔴 WHY THIS FILE EXISTS (admin 2026-09-20, asked what About Us should contain).
 *
 * The page carried FOUR short lines — a headline, one sentence, "Built with ❤️ by a passionate
 * developer", and "To make Bharat a global leader in AI". Nothing a person could use to decide
 * whether to trust an app that takes their money: not what it does, not who made it, not what
 * happens to their data, not how to reach anybody.
 *
 * 🔒 EVERY CLAIM HERE IS ANCHORED IN SOMETHING THIS REPO CAN SHOW.
 * - The promises come from the Privacy Policy's own "What we do NOT do" paragraph, deliberately in
 *   ITS words, so the two pages can never say different things. `tests/aboutUsTellsTheTruth.test.ts`
 *   asserts that against the real policy text — the same discipline `privacyPolicyTruth.test.ts`
 *   already applies to the Meta pixel.
 * - "A failed build is free" is a real billing rule (`zeroBillForFailedBuild`), not a slogan. A build the
 *   USER stops is a different rule (`decideCancelledBuildBill`, cancelledBuildBilling.ts) and is not
 *   always free — so this page must never say "no working app, no charge" (SEO verification 2026-10-18).
 * - The founder text is the admin's OWN wording, not a story invented here.
 *
 * ⚠️ WHAT MUST NEVER BE ADDED: a team size, a user count, an investor, a certification, an award, or
 * a company name before one legally exists. About Us looks like marketing and is in fact a PUBLIC
 * CLAIM by a business that charges money — and this account has already taken one Play policy strike.
 * A sentence nobody can prove does not belong on this page.
 *
 * ⚠️ ENGLISH ONLY, and the reason is the admin's own (2026-09-14): *"south india wale kaise padhenge
 * isko??"* Devanagari is not a national script. Romanised Hindi in a brand line ("Bharat Ka Apna AI")
 * is fine and is not what that rule forbids.
 */

/** The parts an admin may change from inside the app without a deploy. */
export interface AboutOverrides {
  logoUrl?: string;
  headline?: string;
  description?: string;
  team?: string;
  vision?: string;
  contactEmail?: string;
}

export interface AboutPromise {
  title: string;
  body: string;
}

export interface AboutContent {
  logoUrl: string;
  headline: string;
  tagline: string;
  description: string;
  whatWeBuildHeading: string;
  whatWeBuild: string[];
  indiaFirstHeading: string;
  indiaFirst: string[];
  teamHeading: string;
  team: string;
  visionHeading: string;
  vision: string;
  promisesHeading: string;
  promises: AboutPromise[];
  honestyHeading: string;
  honesty: string;
  contactHeading: string;
  contactEmail: string;
  contactIntroduction?: string;
  copyright?: string;
  ctaLabel: string;
}

/** The longest an override may be. Past this it is not a headline or a paragraph, it is a payload. */
export const ABOUT_FIELD_LIMITS: Record<keyof AboutOverrides, number> = {
  logoUrl: 500,
  headline: 80,
  description: 400,
  team: 800,
  vision: 500,
  contactEmail: 120,
};

export const DEFAULT_ABOUT: AboutContent = {
  logoUrl: '',
  headline: 'About NavBharatAI',

  // Company information and wording supplied by the owner on 18 November 2026.
  // Kept in the existing field shape so installed native clients also receive the facts.
  tagline: 'Empowering Ideas with Artificial Intelligence',
  description:
    'NavBharatAI is an Indian artificial intelligence platform operated by NAVBHARATAI PRIVATE LIMITED, a company incorporated under the Companies Act, 2013.\n\n'
    + 'Founded with a vision to make advanced AI technology accessible, practical, and affordable, NavBharatAI brings powerful AI capabilities together in one platform.',

  whatWeBuildHeading: 'What We Offer',
  whatWeBuild: [
    'AI Chat: AI-powered assistance for everyday questions, learning, writing, research, and productivity.',
    'Professional AI: Specialized AI assistants designed to support professional workflows.',
    'NavBharatAI Pro: An AI-powered app builder that helps users transform ideas into applications, websites, and interactive experiences.',
    'AI-Powered Development: Tools for coding, application development, and creative projects.',
  ],

  indiaFirstHeading: 'Company Information',
  indiaFirst: [
    'Legal Name: NAVBHARATAI PRIVATE LIMITED',
    'Brand: NavBharatAI',
    'Incorporated: 18 November 2026',
    'CIN: U62010UP2026PTC254952',
    'Registered Office: Ektanagar, Budaun City, Budaun – 243601, Uttar Pradesh, India',
    'Country: India',
  ],

  teamHeading: 'Who builds it',
  // The admin's own words — not a story invented here.
  team:
    'NavBharatAI is built by Dr. Asheesh, a doctor by profession, who started building it alone and '
    + 'through sheer hard work — because India deserved an AI app builder made for India, not a '
    + 'translated copy of a tool built somewhere else. It is still built with that same care, in India.',

  visionHeading: 'Our Mission',
  vision:
    'To empower individuals, students, professionals, developers, startups, and businesses through accessible and innovative artificial intelligence.',

  promisesHeading: 'What we promise you',
  promises: [
    {
      title: 'A failed build is free',
      body: 'If a build fails, you are not charged for it. That is a rule inside the engine, not a goodwill gesture. If you stop a build yourself (Stop, unsending your message or typing "stop"), you pay only for work you keep: nothing if none of your own app had been written yet and no app had been seen running, and otherwise nothing, part or all of the work done so far depending on what you keep, never more. The Pricing page has the exact rule.',
    },
    {
      title: 'You pay what it really cost',
      body: 'Your bill is built from the real work your build actually used. No hidden charge, no monthly subscription you forgot to cancel.',
    },
    {
      title: 'Your app belongs to you',
      body: 'Export the full source code of anything you build, whenever you like. We never hold your work hostage.',
    },
    {
      title: 'Your data is not for sale',
      body: 'We do not sell your personal data, we never use the private content of your chats, your files or your apps to train any AI model, and we never show ads inside your chats, builder or published apps. Accounts with an active hosting plan are ad-free.',
    },
  ],

  honestyHeading: 'We are early, and we say so',
  honesty:
    'NavBharatAI is young and improves every week. Some things are not perfect yet, and when something '
    + 'does not work we would rather tell you plainly than hide it behind a green tick. If a build '
    + 'struggles, the app says so — and we fix the cause, not the message.',

  contactHeading: 'Contact & Support',
  contactIntroduction: 'For assistance, business inquiries, or grievances, please contact our official support team through the contact details provided on our website.',
  copyright: '© 2026 NAVBHARATAI PRIVATE LIMITED. All rights reserved.',
  // ⚠️ THE ADDRESS THE PRODUCT ALREADY PUBLISHES, not a new one. The first draft of this file invented
  // `support@navbharatai.com`; a grep of the legal pages shows `info@navbharatai.com` in fourteen
  // places and that one nowhere. An About page carrying a mailbox nobody reads is worse than no
  // address at all — it looks like a way to reach a human and is not one.
  contactEmail: 'info@navbharatai.com',
  ctaLabel: 'Start building',
};

/** A string that is present and not just whitespace — an empty override must never blank a field. */
function usable(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

/**
 * The code copy, with the admin's saved overrides applied on top. PURE.
 *
 * 🔒 An override can only REPLACE a field that exists here — it can never add one, and a blank or
 * missing value falls back to the shipped copy rather than emptying the page. So a half-saved or
 * corrupt record degrades to the good default instead of showing a user an empty screen.
 */
export function aboutContent(overrides?: AboutOverrides | null): AboutContent {
  const o = overrides && typeof overrides === 'object' ? overrides : {};
  return {
    ...DEFAULT_ABOUT,
    logoUrl: usable(o.logoUrl, ABOUT_FIELD_LIMITS.logoUrl) ?? DEFAULT_ABOUT.logoUrl,
    headline: usable(o.headline, ABOUT_FIELD_LIMITS.headline) ?? DEFAULT_ABOUT.headline,
    description: usable(o.description, ABOUT_FIELD_LIMITS.description) ?? DEFAULT_ABOUT.description,
    team: usable(o.team, ABOUT_FIELD_LIMITS.team) ?? DEFAULT_ABOUT.team,
    vision: usable(o.vision, ABOUT_FIELD_LIMITS.vision) ?? DEFAULT_ABOUT.vision,
    contactEmail: usable(o.contactEmail, ABOUT_FIELD_LIMITS.contactEmail) ?? DEFAULT_ABOUT.contactEmail,
  };
}

/** Keep only the fields an admin may set, trimmed and bounded. Anything else is dropped. */
export function sanitizeAboutOverrides(input: unknown): AboutOverrides {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const out: AboutOverrides = {};
  for (const key of Object.keys(ABOUT_FIELD_LIMITS) as (keyof AboutOverrides)[]) {
    const value = usable(src[key], ABOUT_FIELD_LIMITS[key]);
    if (value !== null) out[key] = value;
  }
  return out;
}
